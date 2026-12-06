//! O painel: junta os relatos de todos os trabalhadores e as amostras de quem dispara
//! num QUADRO a cada [`INTERVALO`], e espalha-o a todos os browsers ligados.
//!
//! O ciclo de vida de um pod visto daqui:
//!
//! - **vivo** — relatou há menos de [`PERDIDO_APOS`];
//! - **a-drenar** — o próprio pod diz que recebeu SIGTERM (scale down, rollout);
//! - **perdido** — deixou de relatar; a árvore murcha-lhe o raminho;
//! - removido — passado [`REMOVIDO_APOS`] sem relatar, sai da árvore.

use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tokio::sync::{broadcast, watch};

use crate::entrada::{Entrada, EntradaVista};
use crate::gerador::{pesos, Amostra, Carga, ClientePod, Comando, Motor, Plano};
use crate::recursos::Recursos;
use crate::relato::Relato;
use crate::trabalho::OUTRAS;

/// De quanto em quanto tempo sai um quadro.
pub const INTERVALO: Duration = Duration::from_millis(500);
/// Um pod que não relata há este tempo passa a perdido.
pub const PERDIDO_APOS: Duration = Duration::from_secs(3);
/// Um pod perdido há este tempo sai da árvore.
pub const REMOVIDO_APOS: Duration = Duration::from_secs(20);
/// O máximo de origens distintas na árvore; as seguintes contam como `outras`.
pub const MAX_ORIGENS: usize = 48;
/// O máximo de pods guardados (um tecto contra relatos forjados).
pub const MAX_PODS: usize = 64;
/// O máximo de pods `cliente` atendidos.
pub const MAX_CLIENTES: usize = 64;
/// A última latência medida num pod vale por este tempo: as amostras dos
/// clientes chegam de 500 em 500 ms, desalinhadas com os quadros, e sem isto a
/// p95 de um pod piscaria entre um valor e «—».
pub const LATENCIA_VALE: Duration = Duration::from_millis(1500);
/// Um cliente que não aparece há este tempo deixa de contar na repartição.
pub const CLIENTE_PERDIDO_APOS: Duration = Duration::from_secs(3);

/// O estado de um pod como o painel o vê.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum EstadoPod {
    /// Relata normalmente.
    Vivo,
    /// Recebeu SIGTERM e está a drenar.
    ADrenar,
    /// Deixou de relatar.
    Perdido,
}

#[derive(Debug)]
struct Pod {
    arranque_ms: u64,
    visto: Instant,
    estado: EstadoPod,
    em_curso: u32,
    anterior: Option<(Instant, Recursos)>,
    cpu: f64,
    throttle: f64,
    limite: Option<f64>,
    mem_bytes: u64,
    janela_n: u64,
    janela_ms: f64,
    total: u64,
}

/// Uma aresta da árvore: quantos pedidos de uma origem um pod serviu.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Fluxo {
    /// A origem.
    pub origem: String,
    /// O pod.
    pub pod: String,
    /// Pedidos (no quadro: desde o anterior; no início: desde sempre).
    pub n: u64,
}

/// Algo que aconteceu a um pod, para a timeline.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Evento {
    /// Quando (ms Unix).
    pub t: u64,
    /// `entrou`, `a-drenar`, `perdido`, `voltou` ou `removido`.
    pub tipo: &'static str,
    /// O pod.
    pub pod: String,
}

/// Um pod num quadro.
#[derive(Debug, Clone, Serialize)]
pub struct PodVista {
    /// O nome do pod.
    pub pod: String,
    /// Segundos desde que arrancou.
    pub idade_s: f64,
    /// Vivo, a drenar ou perdido.
    pub estado: EstadoPod,
    /// Pedidos por segundo servidos na janela.
    pub rps: f64,
    /// O tempo médio no servidor, em ms.
    pub ms_servidor: f64,
    /// Pedidos em curso no último relato.
    pub em_curso: u32,
    /// Núcleos de CPU em uso.
    pub cpu: f64,
    /// O tecto de CPU em núcleos, se houver.
    pub limite: Option<f64>,
    /// A fracção do tempo em que o cgroup esteve travado.
    pub throttle: f64,
    /// Memória residente em MiB.
    pub mem_mb: f64,
    /// Pedidos servidos desde que o painel o conhece.
    pub total: u64,
    /// A latência que o gerador mediu neste pod, se lhe mandou pedidos.
    pub cliente: Option<ClientePod>,
}

/// O que sai para os browsers a cada [`INTERVALO`].
#[derive(Debug, Clone, Serialize)]
pub struct Quadro {
    /// Quando (ms Unix).
    pub t: u64,
    /// Segundos cobertos por este quadro.
    pub dt: f64,
    /// Os pods.
    pub pods: Vec<PodVista>,
    /// Os pedidos desde o quadro anterior, por origem e pod.
    pub fluxos: Vec<Fluxo>,
    /// O que aconteceu aos pods desde o quadro anterior.
    pub eventos: Vec<Evento>,
    /// A carga: o que foi pedido e o que quem dispara fez.
    pub gerador: GeradorVista,
    /// Pedidos servidos desde que o painel arrancou.
    pub total: u64,
    /// A plateia: o palco, quem tocou, a fila.
    pub plateia: EntradaVista,
}

/// Um pod `cliente` num quadro.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ClienteVista {
    /// O nome do pod (`cliente-0`, …).
    pub nome: String,
    /// O IP com que aparece na árvore.
    pub ip: String,
    /// A taxa que lhe coube, em pedidos/s.
    pub taxa: f64,
}

/// A carga num quadro.
#[derive(Debug, Clone, Serialize)]
pub struct GeradorVista {
    /// A carga configurada.
    pub carga: Carga,
    /// A taxa total agora (com a rajada).
    pub taxa_efectiva: f64,
    /// Segundos de rajada que faltam.
    pub rajada_restante_s: f64,
    /// A carga sai do próprio painel (modo `tudo`) e não de pods `cliente`.
    pub embutido: bool,
    /// Quantas origens o motor embutido consegue imitar.
    pub fontes: usize,
    /// Os pods `cliente` vivos e a taxa de cada um.
    pub clientes: Vec<ClienteVista>,
    /// Pedidos enviados na janela, somando todos.
    pub enviados: u64,
    /// Pedidos descartados (em voo a mais).
    pub descartados: u64,
    /// Erros na janela, por tipo.
    pub erros: Vec<(String, u64)>,
    /// Pedidos em voo.
    pub em_voo: u32,
}

#[derive(Debug)]
struct Cliente {
    ip: String,
    visto: Instant,
    taxa: f64,
    amostras: Vec<Amostra>,
}

/// A ordem de repartição: pelo ordinal do StatefulSet (`cliente-0` primeiro),
/// depois pelo nome.
fn ordem_cliente(nome: &str) -> (u64, String) {
    let ordinal = nome
        .rsplit('-')
        .next()
        .and_then(|n| n.parse().ok())
        .unwrap_or(u64::MAX);
    (ordinal, nome.to_owned())
}

/// Junta as amostras de vários motores: contagens somadas, latência de cada pod
/// pelo PIOR cliente (os percentis não se somam).
fn juntar(amostras: Vec<Amostra>) -> (Amostra, HashMap<String, ClientePod>) {
    let mut total = Amostra::default();
    let mut erros: HashMap<String, u64> = HashMap::new();
    let mut por_pod: HashMap<String, ClientePod> = HashMap::new();
    for a in amostras {
        total.enviados += a.enviados;
        total.descartados += a.descartados;
        total.em_voo += a.em_voo;
        for (tipo, n) in a.erros {
            *erros.entry(tipo).or_default() += n;
        }
        for c in a.por_pod {
            match por_pod.get_mut(&c.pod) {
                Some(j) => {
                    j.n += c.n;
                    j.p50 = j.p50.max(c.p50);
                    j.p95 = j.p95.max(c.p95);
                    j.p99 = j.p99.max(c.p99);
                }
                None => {
                    por_pod.insert(c.pod.clone(), c);
                }
            }
        }
    }
    total.erros = erros.into_iter().collect();
    total.erros.sort();
    (total, por_pod)
}

#[derive(Debug, Default)]
struct Estado {
    pods: BTreeMap<String, Pod>,
    arvore: HashMap<(String, String), u64>,
    origens: HashMap<String, ()>,
    fluxos: HashMap<(String, String), u64>,
    eventos: Vec<Evento>,
    total: u64,
}

impl Estado {
    fn evento(&mut self, tipo: &'static str, pod: &str) {
        self.eventos.push(Evento {
            t: crate::agora_ms(),
            tipo,
            pod: pod.to_owned(),
        });
    }

    fn origem(&mut self, origem: String) -> String {
        if self.origens.contains_key(&origem) {
            origem
        } else if self.origens.len() < MAX_ORIGENS {
            self.origens.insert(origem.clone(), ());
            origem
        } else {
            OUTRAS.to_owned()
        }
    }
}

/// O painel.
#[derive(Debug)]
pub struct Painel {
    estado: Mutex<Estado>,
    quadros: broadcast::Sender<Arc<str>>,
    comando: Arc<Comando>,
    motor: Option<Arc<Motor>>,
    entrada: Arc<Entrada>,
    clientes: Mutex<BTreeMap<String, Cliente>>,
    latencias: Mutex<HashMap<String, (Instant, ClientePod)>>,
    ultimo: Mutex<Instant>,
}

fn travar<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Painel {
    /// Um painel vazio. Com `motor` (modo `tudo`), a carga sai do próprio
    /// processo; sem ele, sai dos pods `cliente` que perguntam ao painel. Os
    /// toques da plateia entram pela `entrada`.
    #[must_use]
    pub fn new(comando: Arc<Comando>, motor: Option<Arc<Motor>>, entrada: Arc<Entrada>) -> Self {
        let (quadros, _) = broadcast::channel(32);
        Self {
            estado: Mutex::new(Estado::default()),
            quadros,
            comando,
            motor,
            entrada,
            clientes: Mutex::new(BTreeMap::new()),
            latencias: Mutex::new(HashMap::new()),
            ultimo: Mutex::new(Instant::now()),
        }
    }

    /// O que o operador pediu.
    #[must_use]
    pub fn comando(&self) -> &Arc<Comando> {
        &self.comando
    }

    /// A entrada da plateia.
    #[must_use]
    pub fn entrada(&self) -> &Arc<Entrada> {
        &self.entrada
    }

    /// O motor embutido, se houver.
    #[must_use]
    pub fn motor(&self) -> Option<&Arc<Motor>> {
        self.motor.as_ref()
    }

    /// Um pod `cliente` entrega a amostra da última janela e recebe o seu plano:
    /// a fatia da taxa pedida que lhe cabe, pelo peso de Zipf da sua posição
    /// entre os clientes vivos (o `cliente-0` leva a maior).
    pub fn cliente(&self, nome: String, ip: String, amostra: Amostra) -> Plano {
        let agora = Instant::now();
        let mut cs = travar(&self.clientes);
        cs.retain(|_, c| agora - c.visto < CLIENTE_PERDIDO_APOS);
        if !cs.contains_key(&nome) && cs.len() >= MAX_CLIENTES {
            return Plano::parado();
        }
        let c = cs.entry(nome.clone()).or_insert_with(|| Cliente {
            ip: String::new(),
            visto: agora,
            taxa: 0.0,
            amostras: Vec::new(),
        });
        c.ip = ip;
        c.visto = agora;
        if c.amostras.len() < 16 {
            c.amostras.push(amostra);
        }

        let mut vivos: Vec<(u64, String)> = cs.keys().map(|n| ordem_cliente(n)).collect();
        vivos.sort();
        let posicao = vivos.iter().position(|(_, n)| *n == nome).unwrap_or(0);
        let carga = self.comando.carga();
        let peso = pesos(vivos.len(), carga.assimetria)[posicao];
        let (taxa, _) = self.comando.taxa_agora();
        let minha = taxa * peso;
        if let Some(c) = cs.get_mut(&nome) {
            c.taxa = minha;
        }
        Plano {
            ativo: minha > 0.0,
            taxa: minha,
            custo: carga.custo,
            pesos: vec![1.0],
        }
    }

    /// Recebe o relato de um trabalhador.
    pub fn receber(&self, relato: Relato) {
        let agora = Instant::now();
        let mut e = travar(&self.estado);
        let Relato {
            pod: nome,
            arranque_ms,
            em_curso,
            a_drenar,
            por_origem,
            recursos,
        } = relato;

        if !e.pods.contains_key(&nome) {
            if e.pods.len() >= MAX_PODS {
                tracing::warn!(pod = %nome, "pods a mais; relato ignorado");
                return;
            }
            e.pods.insert(
                nome.clone(),
                Pod {
                    arranque_ms,
                    visto: agora,
                    estado: EstadoPod::Vivo,
                    em_curso: 0,
                    anterior: None,
                    cpu: 0.0,
                    throttle: 0.0,
                    limite: None,
                    mem_bytes: 0,
                    janela_n: 0,
                    janela_ms: 0.0,
                    total: 0,
                },
            );
            e.evento("entrou", &nome);
        }

        let mut servidos = 0u64;
        for o in por_origem {
            let origem = e.origem(o.origem);
            *e.fluxos.entry((origem.clone(), nome.clone())).or_default() += o.n;
            *e.arvore.entry((origem, nome.clone())).or_default() += o.n;
            servidos += o.n;
            if let Some(p) = e.pods.get_mut(&nome) {
                p.janela_ms += o.soma_ms;
            }
        }
        e.total += servidos;

        let novo_estado = if a_drenar {
            EstadoPod::ADrenar
        } else {
            EstadoPod::Vivo
        };
        let Some(p) = e.pods.get_mut(&nome) else {
            return;
        };
        let antes = p.estado;
        p.estado = novo_estado;
        p.visto = agora;
        p.arranque_ms = arranque_ms;
        p.em_curso = em_curso;
        p.janela_n += servidos;
        p.total += servidos;
        p.limite = recursos.limite_cores;
        p.mem_bytes = recursos.mem_bytes;
        if let Some((t0, r0)) = p.anterior {
            let dt = (agora - t0).as_secs_f64();
            if dt > 0.05 {
                // Média móvel exponencial: suaviza o serrilhado do CFS (o tecto
                // aplica-se em períodos de 100 ms) sem atrasar demasiado.
                let cpu = ((recursos.cpu_s - r0.cpu_s) / dt).max(0.0);
                let throttle = ((recursos.throttled_s - r0.throttled_s) / dt).clamp(0.0, 1.0);
                p.cpu = 0.6 * p.cpu + 0.4 * cpu;
                p.throttle = 0.6 * p.throttle + 0.4 * throttle;
            }
        }
        p.anterior = Some((agora, recursos));
        let tipo = match (antes, novo_estado) {
            (EstadoPod::ADrenar, EstadoPod::ADrenar) => None,
            (_, EstadoPod::ADrenar) => Some("a-drenar"),
            (EstadoPod::Perdido, EstadoPod::Vivo) => Some("voltou"),
            _ => None,
        };
        if let Some(tipo) = tipo {
            e.evento(tipo, &nome);
        }
    }

    /// Fecha a janela e monta o quadro (sem o espalhar).
    pub fn quadro(&self) -> Quadro {
        let agora = Instant::now();
        let dt = {
            let mut ultimo = travar(&self.ultimo);
            let dt = (agora - *ultimo).as_secs_f64().max(0.001);
            *ultimo = agora;
            dt
        };
        let mut amostras: Vec<Amostra> = self.motor.iter().map(|m| m.amostra()).collect();
        amostras.push(self.entrada.amostra());
        let plateia = self.entrada.vista(dt);
        let clientes = {
            let mut cs = travar(&self.clientes);
            cs.retain(|_, c| agora - c.visto < CLIENTE_PERDIDO_APOS);
            cs.iter_mut()
                .map(|(nome, c)| {
                    amostras.append(&mut c.amostras);
                    ClienteVista {
                        nome: nome.clone(),
                        ip: c.ip.clone(),
                        taxa: c.taxa,
                    }
                })
                .collect::<Vec<_>>()
        };
        let (soma, novas) = juntar(amostras);
        let mut cliente: HashMap<String, ClientePod> = {
            let mut lat = travar(&self.latencias);
            for (pod, c) in novas {
                lat.insert(pod, (agora, c));
            }
            lat.retain(|_, (t, _)| agora - *t < LATENCIA_VALE);
            lat.iter()
                .map(|(pod, (_, c))| (pod.clone(), c.clone()))
                .collect()
        };
        let (taxa_efectiva, rajada_restante_s) = self.comando.taxa_agora();
        let gerador = GeradorVista {
            carga: self.comando.carga(),
            taxa_efectiva,
            rajada_restante_s,
            embutido: self.motor.is_some(),
            fontes: self.motor.as_ref().map_or(0, |m| m.fontes()),
            clientes,
            enviados: soma.enviados,
            descartados: soma.descartados,
            erros: soma.erros,
            em_voo: soma.em_voo,
        };

        let mut e = travar(&self.estado);
        let agora_ms = crate::agora_ms();

        // Envelhecer: perdidos e removidos.
        let mut perdidos = Vec::new();
        let mut removidos = Vec::new();
        for (nome, p) in &mut e.pods {
            let silencio = agora - p.visto;
            if silencio >= REMOVIDO_APOS {
                removidos.push(nome.clone());
            } else if silencio >= PERDIDO_APOS && p.estado != EstadoPod::Perdido {
                p.estado = EstadoPod::Perdido;
                p.cpu = 0.0;
                p.em_curso = 0;
                perdidos.push(nome.clone());
            }
        }
        for nome in perdidos {
            e.evento("perdido", &nome);
        }
        for nome in removidos {
            e.pods.remove(&nome);
            e.arvore.retain(|(_, pod), _| pod != &nome);
            e.evento("removido", &nome);
        }

        let pods = e
            .pods
            .iter_mut()
            .map(|(nome, p)| {
                let vista = PodVista {
                    pod: nome.clone(),
                    idade_s: agora_ms.saturating_sub(p.arranque_ms) as f64 / 1000.0,
                    estado: p.estado,
                    rps: p.janela_n as f64 / dt,
                    ms_servidor: if p.janela_n > 0 {
                        p.janela_ms / p.janela_n as f64
                    } else {
                        0.0
                    },
                    em_curso: p.em_curso,
                    cpu: p.cpu,
                    limite: p.limite,
                    throttle: p.throttle,
                    mem_mb: p.mem_bytes as f64 / (1024.0 * 1024.0),
                    total: p.total,
                    cliente: cliente.remove(nome),
                };
                p.janela_n = 0;
                p.janela_ms = 0.0;
                vista
            })
            .collect();

        let mut fluxos: Vec<Fluxo> = std::mem::take(&mut e.fluxos)
            .into_iter()
            .map(|((origem, pod), n)| Fluxo { origem, pod, n })
            .collect();
        fluxos.sort_by(|a, b| (&a.origem, &a.pod).cmp(&(&b.origem, &b.pod)));

        Quadro {
            t: agora_ms,
            dt,
            pods,
            fluxos,
            eventos: std::mem::take(&mut e.eventos),
            gerador,
            total: e.total,
            plateia,
        }
    }

    /// A árvore inteira desde sempre: o que um browser acabado de ligar precisa
    /// para desenhar o que já cresceu.
    #[must_use]
    pub fn arvore(&self) -> Vec<Fluxo> {
        let e = travar(&self.estado);
        let mut v: Vec<Fluxo> = e
            .arvore
            .iter()
            .map(|((origem, pod), n)| Fluxo {
                origem: origem.clone(),
                pod: pod.clone(),
                n: *n,
            })
            .collect();
        v.sort_by(|a, b| (&a.origem, &a.pod).cmp(&(&b.origem, &b.pod)));
        v
    }

    /// Esquece a árvore (o botão «limpar»): os pods ficam, os ramos recomeçam.
    pub fn limpar(&self) {
        let mut e = travar(&self.estado);
        e.arvore.clear();
        e.origens.clear();
        e.fluxos.clear();
        e.total = 0;
        for p in e.pods.values_mut() {
            p.total = 0;
        }
        drop(e);
        self.entrada.limpar();
    }

    /// Subscreve os quadros (JSON já serializado, partilhado por todos).
    #[must_use]
    pub fn subscrever(&self) -> broadcast::Receiver<Arc<str>> {
        self.quadros.subscribe()
    }

    /// Monta e espalha um quadro a cada [`INTERVALO`] até `parar`.
    pub async fn correr(self: Arc<Self>, mut parar: watch::Receiver<bool>) {
        let mut tique = tokio::time::interval(INTERVALO);
        tique.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            tokio::select! {
                _ = tique.tick() => {}
                _ = parar.wait_for(|p| *p) => return,
            }
            let quadro = self.quadro();
            match serde_json::to_string(&quadro) {
                // Sem ninguém a ouvir o envio falha; não é um erro.
                Ok(json) => drop(self.quadros.send(Arc::from(json))),
                Err(e) => tracing::error!(error = %e, "quadro não serializa"),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::relato::PorOrigem;

    fn painel() -> Painel {
        Painel::new(
            Arc::new(Comando::new(100)),
            None,
            Arc::new(Entrada::new(
                "http://127.0.0.1:1".into(),
                crate::entrada::Tectos {
                    taxa_max: 100,
                    fila_max: 100,
                    concorrencia: 1,
                    arvore_s: 120,
                    pai_natal_s: 30,
                },
            )),
        )
    }

    #[test]
    fn a_taxa_reparte_se_pelos_clientes_por_ordinal() {
        let p = painel();
        p.comando()
            .definir(Carga {
                ativo: true,
                taxa: 300,
                assimetria: 0.0,
                ..Carga::default()
            })
            .unwrap();
        // Primeiro só um cliente: leva tudo.
        let so = p.cliente("cliente-1".into(), "10.0.0.2".into(), Amostra::default());
        assert!((so.taxa - 300.0).abs() < 1e-9);
        // Chegam mais dois: sem assimetria, um terço cada.
        p.cliente("cliente-0".into(), "10.0.0.1".into(), Amostra::default());
        let t = p.cliente("cliente-2".into(), "10.0.0.3".into(), Amostra::default());
        assert!((t.taxa - 100.0).abs() < 1e-9, "{t:?}");
        // Com assimetria, o cliente-0 leva mais do que o cliente-2.
        let mut c = p.comando().carga();
        c.assimetria = 1.5;
        p.comando().definir(c).unwrap();
        let zero = p.cliente("cliente-0".into(), "10.0.0.1".into(), Amostra::default());
        let dois = p.cliente("cliente-2".into(), "10.0.0.3".into(), Amostra::default());
        assert!(zero.taxa > 2.0 * dois.taxa, "{zero:?} {dois:?}");
        let q = p.quadro();
        let nomes: Vec<_> = q.gerador.clientes.iter().map(|c| c.nome.as_str()).collect();
        assert_eq!(nomes, ["cliente-0", "cliente-1", "cliente-2"]);
    }

    #[test]
    fn parado_da_taxa_zero_aos_clientes() {
        let p = painel();
        let plano = p.cliente("cliente-0".into(), "10.0.0.1".into(), Amostra::default());
        assert!(!plano.ativo);
    }

    #[test]
    fn as_amostras_juntam_se_pelo_pior_cliente() {
        let a = Amostra {
            enviados: 10,
            por_pod: vec![ClientePod {
                pod: "x".into(),
                n: 5,
                p50: 1.0,
                p95: 9.0,
                p99: 10.0,
            }],
            erros: vec![("HTTP 503".into(), 1)],
            ..Amostra::default()
        };
        let b = Amostra {
            enviados: 4,
            por_pod: vec![ClientePod {
                pod: "x".into(),
                n: 3,
                p50: 2.0,
                p95: 4.0,
                p99: 5.0,
            }],
            erros: vec![("HTTP 503".into(), 2)],
            ..Amostra::default()
        };
        let (soma, por_pod) = juntar(vec![a, b]);
        assert_eq!(soma.enviados, 14);
        assert_eq!(soma.erros, vec![("HTTP 503".to_owned(), 3)]);
        assert_eq!(por_pod["x"].n, 8);
        assert_eq!(por_pod["x"].p95, 9.0);
        assert_eq!(por_pod["x"].p50, 2.0);
    }

    fn relato(pod: &str, origens: &[(&str, u64)], cpu_s: f64) -> Relato {
        Relato {
            pod: pod.into(),
            arranque_ms: 0,
            em_curso: 1,
            a_drenar: false,
            por_origem: origens
                .iter()
                .map(|(o, n)| PorOrigem {
                    origem: (*o).into(),
                    n: *n,
                    soma_ms: *n as f64,
                })
                .collect(),
            recursos: Recursos {
                cpu_s,
                limite_cores: Some(0.25),
                ..Recursos::default()
            },
        }
    }

    #[test]
    fn um_pod_novo_entra_e_os_fluxos_somam() {
        let p = painel();
        p.receber(relato("a", &[("viana", 3), ("cazenga", 1)], 0.0));
        p.receber(relato("b", &[("viana", 2)], 0.0));
        p.receber(relato("a", &[("viana", 1)], 0.0));
        let q = p.quadro();
        assert_eq!(q.total, 7);
        assert_eq!(q.pods.len(), 2);
        let entrou: Vec<_> = q.eventos.iter().filter(|e| e.tipo == "entrou").collect();
        assert_eq!(entrou.len(), 2);
        let va = q
            .fluxos
            .iter()
            .find(|f| f.origem == "viana" && f.pod == "a")
            .unwrap();
        assert_eq!(va.n, 4);
        // O quadro seguinte só leva o que veio depois; a árvore guarda tudo.
        let q2 = p.quadro();
        assert!(q2.fluxos.is_empty() && q2.eventos.is_empty());
        let arvore = p.arvore();
        assert_eq!(arvore.iter().map(|f| f.n).sum::<u64>(), 7);
    }

    #[test]
    fn a_drenar_gera_um_evento_so_uma_vez() {
        let p = painel();
        p.receber(relato("a", &[], 0.0));
        let mut r = relato("a", &[], 0.0);
        r.a_drenar = true;
        p.receber(r.clone());
        p.receber(r);
        let q = p.quadro();
        let tipos: Vec<_> = q.eventos.iter().map(|e| e.tipo).collect();
        assert_eq!(tipos, ["entrou", "a-drenar"]);
        assert_eq!(q.pods[0].estado, EstadoPod::ADrenar);
    }

    #[test]
    fn origens_a_mais_caem_em_outras() {
        let p = painel();
        let nomes: Vec<String> = (0..MAX_ORIGENS + 5).map(|i| format!("o{i}")).collect();
        let pares: Vec<(&str, u64)> = nomes.iter().map(|n| (n.as_str(), 1)).collect();
        p.receber(relato("a", &pares, 0.0));
        let arvore = p.arvore();
        assert_eq!(arvore.len(), MAX_ORIGENS + 1);
        assert_eq!(arvore.iter().find(|f| f.origem == OUTRAS).unwrap().n, 5);
    }

    #[test]
    fn limpar_esquece_os_ramos_mas_nao_os_pods() {
        let p = painel();
        p.receber(relato("a", &[("viana", 3)], 0.0));
        p.limpar();
        assert!(p.arvore().is_empty());
        assert_eq!(p.quadro().pods.len(), 1);
    }

    #[test]
    fn pods_a_mais_sao_recusados() {
        let p = painel();
        for i in 0..MAX_PODS + 3 {
            p.receber(relato(&format!("p{i}"), &[("viana", 1)], 0.0));
        }
        assert_eq!(p.quadro().pods.len(), MAX_PODS);
    }
}
