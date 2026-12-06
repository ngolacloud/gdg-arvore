//! A raiz da composição: lê a configuração, monta as rotas do modo pedido dentro
//! das camadas do seiva, arranca as tarefas de fundo e serve com o ciclo de vida
//! do seiva (pronto → SIGTERM → a drenar → fecho ordenado).

use std::process::ExitCode;
use std::sync::Arc;

use gdg_arvore::cliente;
use gdg_arvore::config::{self, Config, Modo};
use gdg_arvore::entrada::{Entrada, Tectos};
use gdg_arvore::gerador::{fontes_para, Comando, Motor};
use gdg_arvore::httpapi::{self, EstadoPainel, EstadoTrabalhador};
use gdg_arvore::painel::Painel;
use gdg_arvore::plateia::Operadoras;
use gdg_arvore::relato::{self, Fonte};
use gdg_arvore::trabalho::Contador;
use seiva_http::{AuthConfig, Health, HealthState};
use seiva_server::ServerConfig;
use tokio::sync::{watch, Semaphore};

#[tokio::main]
async fn main() -> ExitCode {
    // `gdg-arvore healthcheck`: o HEALTHCHECK do contentor. A runtime distroless
    // não tem shell nem curl, por isso o binário sonda a própria vivacidade.
    if std::env::args().nth(1).as_deref() == Some("healthcheck") {
        return healthcheck();
    }
    seiva_server::observability::init();

    let mut servidor = match ServerConfig::from_process_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("configuração do seiva: {e}");
            return ExitCode::FAILURE;
        }
    };
    // O limitador de taxa do seiva vem ligado por omissão. Aqui ele esconderia o
    // que se quer ver (a saturação do contentor), por isso só fica ligado se for
    // pedido explicitamente com SEIVA_RATE_LIMIT_MAX_REQUESTS.
    if std::env::var_os("SEIVA_RATE_LIMIT_MAX_REQUESTS").is_none() {
        servidor.security.rate_limit = None;
    }
    let cfg = match config::load(|k| std::env::var(k).ok(), servidor.http_addr.port()) {
        Ok(c) => c,
        Err(problemas) => {
            eprintln!("configuração:");
            for p in problemas {
                eprintln!("  - {p}");
            }
            return ExitCode::FAILURE;
        }
    };
    seiva_http::problem::set_expose_error_details(servidor.expose_error_details);

    // Um só sinal de paragem, ouvido por todos: o servidor, o relato, o gerador,
    // o painel e os streams SSE.
    let (parar_tx, parar_rx) = watch::channel(false);
    let health = Health::starting();
    let mut rotas = axum::Router::new();
    let mut tarefas = Vec::new();

    if cfg.modo.trabalha() {
        let contador = Arc::new(Contador::new());
        let vagas = EstadoTrabalhador::vagas_por_omissao();
        rotas = rotas.merge(httpapi::rotas_trabalhador(Arc::new(EstadoTrabalhador {
            pod: cfg.pod.clone(),
            contador: Arc::clone(&contador),
            custo_padrao: cfg.custo_padrao,
            custo_max: cfg.custo_max,
            vagas: Arc::new(Semaphore::new(vagas)),
            confiar_proxy: servidor.security.trust_forwarded_for,
        })));
        if let Some(url) = cfg.relato_url.clone() {
            let fonte = Fonte {
                pod: cfg.pod.clone(),
                arranque_ms: gdg_arvore::agora_ms(),
                contador,
            };
            let h = health.clone();
            let a_drenar = move || h.state() == HealthState::Draining;
            tarefas.push(tokio::spawn(relato::relatar(
                fonte,
                url,
                a_drenar,
                parar_rx.clone(),
            )));
        }
        tracing::info!(pod = %cfg.pod, vagas, "trabalhador pronto");
    }

    if cfg.modo.pinta() {
        let comando = Arc::new(Comando::new(cfg.custo_max));
        // Só no modo `tudo` a carga sai do próprio painel (com um endereço de
        // loopback por origem); no cluster sai dos pods `cliente`, um IP cada.
        let motor = match (cfg.modo, cfg.alvo_url.clone()) {
            (Modo::Tudo, Some(alvo)) => {
                let fontes = fontes_para(&alvo);
                Some(Arc::new(Motor::new(alvo, fontes)))
            }
            _ => None,
        };
        // A config garante o ALVO_URL nos modos que pintam.
        let alvo = cfg.alvo_url.clone().unwrap_or_default();
        let entrada = Arc::new(Entrada::new(
            alvo,
            Tectos {
                taxa_max: cfg.plateia_taxa_max,
                fila_max: cfg.plateia_fila_max,
                concorrencia: cfg.plateia_concorrencia,
                arvore_s: cfg.arvore_s,
                pai_natal_s: cfg.pai_natal_s,
            },
        ));
        ler_operadoras(&cfg, Arc::clone(&entrada));
        let c = Arc::clone(&comando);
        tarefas.push(tokio::spawn(
            Arc::clone(&entrada).correr(move || c.carga().custo, parar_rx.clone()),
        ));
        let painel = Arc::new(Painel::new(Arc::clone(&comando), motor.clone(), entrada));
        rotas = rotas.merge(httpapi::rotas_painel(Arc::new(EstadoPainel {
            painel: Arc::clone(&painel),
            chave: cfg.chave.clone(),
            parar: parar_rx.clone(),
            web_dir: cfg.web_dir.clone(),
            confiar_proxy: servidor.security.trust_forwarded_for,
            url_publico: cfg.url_publico.clone(),
        })));
        tarefas.push(tokio::spawn(painel.correr(parar_rx.clone())));
        if let Some(m) = motor {
            tracing::info!(origens = m.fontes(), "o painel também dispara (modo tudo)");
            tarefas.push(tokio::spawn(Arc::clone(&m).correr(parar_rx.clone())));
            let mut parar = parar_rx.clone();
            tarefas.push(tokio::spawn(async move {
                let mut tique = tokio::time::interval(std::time::Duration::from_millis(200));
                loop {
                    tokio::select! {
                        _ = tique.tick() => m.planear(comando.plano_embutido(m.fontes())),
                        _ = parar.wait_for(|p| *p) => return,
                    }
                }
            }));
        }
        tracing::info!(
            protegido = cfg.chave.is_some(),
            taxa_max = cfg.plateia_taxa_max,
            fila_max = cfg.plateia_fila_max,
            concorrencia = cfg.plateia_concorrencia,
            "painel pronto"
        );
    }

    if cfg.modo == Modo::Cliente {
        if let (Some(alvo), Some(painel)) = (cfg.alvo_url.clone(), cfg.relato_url.clone()) {
            // A ligação sai do IP do pod. No pod é o único IP e isto não muda nada;
            // na máquina dá a cada cliente o seu IP de loopback (127.0.0.x).
            let origem = cfg.pod_ip.as_deref().and_then(|ip| ip.parse().ok());
            let motor = Arc::new(Motor::new(alvo, vec![origem]));
            tarefas.push(tokio::spawn(Arc::clone(&motor).correr(parar_rx.clone())));
            tarefas.push(tokio::spawn(cliente::seguir(
                motor,
                painel,
                cfg.pod.clone(),
                cfg.pod_ip.clone(),
                parar_rx.clone(),
            )));
            tracing::info!(pod = %cfg.pod, ip = ?cfg.pod_ip, "cliente pronto");
        }
    }

    let app = seiva_http::router_with_modules(
        health.clone(),
        &servidor.security,
        AuthConfig::none(),
        rotas,
    );
    tracing::info!(
        addr = %servidor.http_addr,
        modo = ?cfg.modo,
        drain_s = servidor.shutdown_drain.as_secs(),
        "a servir"
    );

    // O seiva espera por este futuro para começar a drenar; o sinal de paragem
    // propaga-se às tarefas no mesmo instante.
    let sinal = async move {
        seiva_server::shutdown_signal().await;
        let _ = parar_tx.send(true);
    };
    let servido = seiva_server::serve_router_with_drain(
        servidor.http_addr,
        app,
        health,
        servidor.shutdown_drain,
        sinal,
    )
    .await;
    for t in tarefas {
        let _ = t.await;
    }
    match servido {
        Ok(()) => {
            tracing::info!("parado");
            ExitCode::SUCCESS
        }
        Err(e) => {
            tracing::error!(error = %e, "o servidor falhou");
            ExitCode::FAILURE
        }
    }
}

/// Onde se procura a base de operadoras quando `ASN_DB` não diz: a do
/// repositório (`make asn`) e a da imagem.
const ASN_DB_CANDIDATOS: &[&str] = &[
    "dados/ip2asn-combined.tsv.gz",
    "/usr/local/share/gdg-arvore/ip2asn-combined.tsv.gz",
];

/// Lê a base IP→operadora em segundo plano (são ~700 mil linhas): o painel
/// arranca logo, e as operadoras aparecem quando ela estiver pronta. Sem base,
/// as origens públicas ficam «desconhecida».
fn ler_operadoras(cfg: &Config, entrada: Arc<Entrada>) {
    let caminho = cfg.asn_db.clone().or_else(|| {
        ASN_DB_CANDIDATOS
            .iter()
            .map(std::path::PathBuf::from)
            .find(|c| c.is_file())
    });
    let Some(caminho) = caminho else {
        tracing::warn!("sem base de operadoras (make asn, ou ASN_DB): ficam «desconhecida»");
        return;
    };
    tokio::task::spawn_blocking(move || {
        let inicio = std::time::Instant::now();
        match Operadoras::abrir(&caminho) {
            Ok(base) => {
                tracing::info!(
                    caminho = %caminho.display(),
                    intervalos = base.len(),
                    ms = inicio.elapsed().as_millis() as u64,
                    "base de operadoras lida"
                );
                entrada.usar_operadoras(base);
            }
            Err(e) => {
                tracing::warn!(caminho = %caminho.display(), error = %e, "a base de operadoras não abriu");
            }
        }
    });
}

/// Sonda `GET /health/live` no próprio processo e devolve o código de saída:
/// 0 para um 2xx, 1 de resto. HTTP/1.0 à mão sobre `TcpStream`, sem dependências,
/// para funcionar na runtime distroless.
fn healthcheck() -> ExitCode {
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::time::Duration;

    let porta: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(8000);
    let sonda = || -> std::io::Result<bool> {
        let mut s = TcpStream::connect(("127.0.0.1", porta))?;
        s.set_read_timeout(Some(Duration::from_secs(3)))?;
        s.set_write_timeout(Some(Duration::from_secs(3)))?;
        s.write_all(b"GET /health/live HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")?;
        let mut buf = [0u8; 64];
        let n = s.read(&mut buf)?;
        let cabeca = String::from_utf8_lossy(&buf[..n]);
        Ok(cabeca
            .split_whitespace()
            .nth(1)
            .and_then(|c| c.parse::<u16>().ok())
            .is_some_and(|c| (200..300).contains(&c)))
    };
    if matches!(sonda(), Ok(true)) {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
