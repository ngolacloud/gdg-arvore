//! A entrada da plateia: cada toque de um telemóvel passa por três portas.
//!
//! 1. **Admissão.** Um [`Balde`] aceita até `taxa_max` toques por segundo
//!    (10 000 por omissão) e recusa o resto com 429.
//! 2. **Fila.** O toque aceite entra numa fila com tamanho (`fila_max`). O
//!    telemóvel recebe logo 202, por isso para a plateia parece que tudo
//!    aconteceu de uma vez. Com a fila cheia, a resposta é 503.
//! 3. **Despacho.** No máximo `concorrencia` pedidos da fila estão nos
//!    trabalhadores ao mesmo tempo (`GET /api/v1/pedido`, com a origem no
//!    [`CABECALHO_ORIGEM`]). A fila esvazia ao ritmo que os pods aguentam, e
//!    escalar o Deployment esvazia-a mais depressa.
//!
//! A máquina do apresentador fica protegida: nenhuma rajada da sala chega aos
//! pods mais depressa do que eles conseguem servir, e a memória da fila tem
//! tecto.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};

use serde::Serialize;
use tokio::sync::{mpsc, watch, Semaphore};

use crate::gerador::{novo_cliente, Amostra, Medidor, RODAR_CLIENTE};
use crate::plateia::{
    self, Balde, Dispositivo, Espectaculo, Fase, Operadoras, Palco, Publico, PublicoVista,
};
use crate::trabalho::CABECALHO_ORIGEM;

/// Quantos IPs da plateia vão em cada quadro.
pub const ORIGENS_NO_QUADRO: usize = 24;

fn travar<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Porque é que um toque não entrou.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Recusa {
    /// Acima de `taxa_max` toques por segundo (429).
    Taxa,
    /// A fila está cheia (503).
    Cheia,
}

/// Os tectos da entrada.
#[derive(Debug, Clone)]
pub struct Tectos {
    /// Toques aceites por segundo.
    pub taxa_max: u32,
    /// Toques à espera, no máximo.
    pub fila_max: u32,
    /// Pedidos da fila nos trabalhadores ao mesmo tempo.
    pub concorrencia: u32,
    /// Segundos de árvore antes do Pai Natal.
    pub arvore_s: u32,
    /// Segundos de Pai Natal antes do obrigado.
    pub pai_natal_s: u32,
}

/// Um toque.
#[derive(Debug, Clone, Copy)]
pub struct Toque<'a> {
    /// O IP de quem tocou (a origem na árvore).
    pub ip: &'a str,
    /// O id que a página da plateia gerou para o aparelho.
    pub aparelho: &'a str,
    /// Que aparelho é.
    pub tipo: Dispositivo,
}

/// A entrada, num quadro.
#[derive(Debug, Clone, Serialize)]
pub struct EntradaVista {
    /// O palco.
    pub palco: Palco,
    /// Quem tocou.
    pub publico: PublicoVista,
    /// Toques à espera agora.
    pub fila: usize,
    /// O tamanho da fila.
    pub fila_max: u32,
    /// Toques aceites por segundo, no máximo.
    pub taxa_max: u32,
    /// Pedidos da fila nos trabalhadores ao mesmo tempo, no máximo.
    pub concorrencia: u32,
    /// Pedidos despachados por segundo, na janela.
    pub despachados_s: f64,
    /// Pedidos despachados desde o início.
    pub despachados: u64,
    /// Pedidos da fila nos trabalhadores agora.
    pub em_voo: u32,
    /// Intervalos na base de operadoras (0 = sem base).
    pub base_operadoras: usize,
}

/// A entrada da plateia.
#[derive(Debug)]
pub struct Entrada {
    alvo: String,
    tectos: Tectos,
    balde: Mutex<Balde>,
    tx: mpsc::Sender<Arc<str>>,
    rx: Mutex<Option<mpsc::Receiver<Arc<str>>>>,
    medidor: Medidor,
    publico: Mutex<Publico>,
    operadoras: RwLock<Option<Arc<Operadoras>>>,
    espectaculo: Mutex<Espectaculo>,
    despachados: AtomicU64,
    janela_despachados: AtomicU64,
}

impl Entrada {
    /// Uma entrada vazia que despacha para `alvo` (base sem caminho). Só
    /// despacha depois de [`Entrada::correr`].
    #[must_use]
    pub fn new(alvo: String, tectos: Tectos) -> Self {
        let (tx, rx) = mpsc::channel(tectos.fila_max.max(1) as usize);
        Self {
            alvo,
            balde: Mutex::new(Balde::new(tectos.taxa_max, Instant::now())),
            espectaculo: Mutex::new(Espectaculo::new(
                Duration::from_secs(u64::from(tectos.arvore_s)),
                Duration::from_secs(u64::from(tectos.pai_natal_s)),
            )),
            tectos,
            tx,
            rx: Mutex::new(Some(rx)),
            medidor: Medidor::default(),
            publico: Mutex::new(Publico::default()),
            operadoras: RwLock::new(None),
            despachados: AtomicU64::new(0),
            janela_despachados: AtomicU64::new(0),
        }
    }

    /// Passa a usar esta base de operadoras (lida em segundo plano no arranque).
    pub fn usar_operadoras(&self, base: Operadoras) {
        *self.operadoras.write().unwrap_or_else(|e| e.into_inner()) = Some(Arc::new(base));
    }

    fn base(&self) -> Option<Arc<Operadoras>> {
        self.operadoras
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// A operadora de um IP (para a página da plateia dizer «estás na Unitel»).
    #[must_use]
    pub fn operadora(&self, ip: &str) -> String {
        plateia::operadora(self.base().as_deref(), ip)
    }

    /// Toques à espera agora.
    #[must_use]
    pub fn fila(&self) -> usize {
        self.tectos.fila_max as usize - self.tx.capacity()
    }

    /// Um toque bate à porta. Devolve quantos estão à frente dele na fila.
    ///
    /// # Errors
    ///
    /// [`Recusa`] quando passa do tecto ou a fila está cheia.
    pub fn tocar(&self, t: Toque<'_>) -> Result<usize, Recusa> {
        let agora = Instant::now();
        let admitido = travar(&self.balde).tirar(agora);
        let operadora = || plateia::operadora(self.base().as_deref(), t.ip);
        if !admitido {
            travar(&self.publico).registar(t.ip, operadora, t.aparelho, t.tipo, false);
            return Err(Recusa::Taxa);
        }
        // Reservar o lugar antes de contar: assim a contagem é a verdade da fila.
        let Ok(lugar) = self.tx.try_reserve() else {
            travar(&self.publico).registar(t.ip, operadora, t.aparelho, t.tipo, false);
            return Err(Recusa::Cheia);
        };
        let ip = travar(&self.publico).registar(t.ip, operadora, t.aparelho, t.tipo, true);
        lugar.send(ip);
        travar(&self.espectaculo).tocar(agora);
        Ok(self.fila())
    }

    /// Onde está o palco.
    #[must_use]
    pub fn palco(&self) -> Palco {
        travar(&self.espectaculo).palco(Instant::now())
    }

    /// O operador muda de fase.
    pub fn mudar(&self, fase: Fase) -> Palco {
        let agora = Instant::now();
        let mut e = travar(&self.espectaculo);
        e.mudar(fase, agora);
        e.palco(agora)
    }

    /// Esquece o público (a árvore recomeça).
    pub fn limpar(&self) {
        travar(&self.publico).limpar();
    }

    /// O que o despacho mediu desde a última amostra (latência por pod, erros).
    pub fn amostra(&self) -> Amostra {
        self.medidor.amostra()
    }

    /// Fecha a janela de `dt` segundos.
    pub fn vista(&self, dt: f64) -> EntradaVista {
        let janela = self.janela_despachados.swap(0, Ordering::Relaxed);
        EntradaVista {
            palco: self.palco(),
            publico: travar(&self.publico).vista(dt, ORIGENS_NO_QUADRO),
            fila: self.fila(),
            fila_max: self.tectos.fila_max,
            taxa_max: self.tectos.taxa_max,
            concorrencia: self.tectos.concorrencia,
            despachados_s: janela as f64 / dt.max(0.001),
            despachados: self.despachados.load(Ordering::Relaxed),
            em_voo: self.medidor.em_voo(),
            base_operadoras: self.base().map_or(0, |b| b.len()),
        }
    }

    /// Despacha a fila até `parar` ficar `true`: no máximo `concorrencia`
    /// pedidos nos trabalhadores, cada um ao custo que `custo` der na altura.
    /// Corre uma vez só (a segunda chamada volta logo).
    pub async fn correr<F>(self: Arc<Self>, custo: F, mut parar: watch::Receiver<bool>)
    where
        F: Fn() -> u32 + Send + 'static,
    {
        let Some(mut rx) = travar(&self.rx).take() else {
            return;
        };
        let vagas = Arc::new(Semaphore::new(self.tectos.concorrencia.max(1) as usize));
        // Um cliente trocado de RODAR_CLIENTE em RODAR_CLIENTE: o Service
        // reparte LIGAÇÕES, e sem trocar os pods novos não receberiam nada.
        let mut http: Option<(reqwest::Client, Instant)> = None;
        loop {
            let vaga = tokio::select! {
                v = Arc::clone(&vagas).acquire_owned() => match v {
                    Ok(v) => v,
                    Err(_) => return,
                },
                _ = parar.wait_for(|p| *p) => return,
            };
            let ip = tokio::select! {
                m = rx.recv() => match m {
                    Some(ip) => ip,
                    None => return,
                },
                _ = parar.wait_for(|p| *p) => return,
            };
            if http
                .as_ref()
                .is_none_or(|(_, desde)| desde.elapsed() >= RODAR_CLIENTE)
            {
                match novo_cliente(None) {
                    Ok(c) => http = Some((c, Instant::now())),
                    Err(e) => {
                        tracing::error!(error = %e, "não consegui criar o cliente HTTP");
                        continue;
                    }
                }
            }
            let Some((cliente, _)) = http.as_ref() else {
                continue;
            };
            let pedido = cliente
                .get(format!("{}/api/v1/pedido?custo={}", self.alvo, custo()))
                .header(CABECALHO_ORIGEM, &*ip);
            self.medidor.reservar();
            self.medidor.contar(1, 0);
            self.despachados.fetch_add(1, Ordering::Relaxed);
            self.janela_despachados.fetch_add(1, Ordering::Relaxed);
            let eu = Arc::clone(&self);
            tokio::spawn(async move {
                let _vaga = vaga;
                eu.medidor.medir(pedido).await;
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tectos(taxa_max: u32, fila_max: u32) -> Tectos {
        Tectos {
            taxa_max,
            fila_max,
            concorrencia: 4,
            arvore_s: 120,
            pai_natal_s: 30,
        }
    }

    fn toque(ip: &str) -> Toque<'_> {
        Toque {
            ip,
            aparelho: "a1",
            tipo: Dispositivo::Telemovel,
        }
    }

    #[tokio::test]
    async fn acima_do_tecto_e_429_e_com_a_fila_cheia_e_503() {
        let e = Entrada::new("http://127.0.0.1:1".into(), tectos(5, 3));
        assert_eq!(e.palco().fase, Fase::Espera);
        assert_eq!(e.tocar(toque("41.63.1.1")), Ok(1));
        assert_eq!(e.tocar(toque("41.63.1.1")), Ok(2));
        assert_eq!(e.tocar(toque("41.63.1.2")), Ok(3));
        assert_eq!(e.tocar(toque("41.63.1.2")), Err(Recusa::Cheia));
        assert_eq!(e.tocar(toque("41.63.1.2")), Err(Recusa::Cheia));
        assert_eq!(
            e.tocar(toque("41.63.1.2")),
            Err(Recusa::Taxa),
            "5 fichas gastas"
        );
        assert_eq!(
            e.palco().fase,
            Fase::Arvore,
            "o primeiro toque abre a árvore"
        );
        let v = e.vista(1.0);
        assert_eq!(v.fila, 3);
        assert_eq!(v.publico.aceites, 3);
        assert_eq!(v.publico.recusados, 3);
        assert_eq!(v.publico.ips, 2);
        assert_eq!(v.base_operadoras, 0);
        assert_eq!(v.publico.origens[0].operadora, plateia::DESCONHECIDA);
    }

    #[tokio::test]
    async fn o_despacho_leva_a_origem_e_respeita_a_concorrencia() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        // Um trabalhador de mentira que guarda os cabeçalhos e nunca responde
        // logo: os pedidos ficam em voo, e conta-se quantos entram.
        let escuta = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let alvo = format!("http://{}", escuta.local_addr().unwrap());
        let (vistos_tx, mut vistos) = mpsc::unbounded_channel::<String>();
        tokio::spawn(async move {
            loop {
                let (mut s, _) = escuta.accept().await.unwrap();
                let tx = vistos_tx.clone();
                tokio::spawn(async move {
                    let mut buf = vec![0u8; 4096];
                    let n = s.read(&mut buf).await.unwrap_or(0);
                    let _ = tx.send(String::from_utf8_lossy(&buf[..n]).to_lowercase());
                    tokio::time::sleep(Duration::from_secs(30)).await;
                    let _ = s.write_all(b"").await;
                });
            }
        });

        let e = Arc::new(Entrada::new(alvo, tectos(1_000, 100)));
        for _ in 0..10 {
            e.tocar(toque("41.63.1.9")).unwrap();
        }
        let (parar_tx, parar_rx) = watch::channel(false);
        tokio::spawn(Arc::clone(&e).correr(|| 7, parar_rx));
        let primeiro = tokio::time::timeout(Duration::from_secs(5), vistos.recv())
            .await
            .unwrap()
            .unwrap();
        assert!(
            primeiro.starts_with("get /api/v1/pedido?custo=7 "),
            "{primeiro}"
        );
        assert!(
            primeiro.contains("x-origem-plateia: 41.63.1.9"),
            "{primeiro}"
        );
        tokio::time::sleep(Duration::from_millis(300)).await;
        assert_eq!(e.medidor.em_voo(), 4, "a concorrência é o tecto");
        assert_eq!(e.fila(), 6, "o resto espera na fila");
        let _ = parar_tx.send(true);
    }
}
