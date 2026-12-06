//! A carga: o que o operador pede ([`Comando`]) e quem dispara ([`Motor`]).
//!
//! # A origem é o IP
//!
//! O trabalhador conta cada pedido pelo IP de onde veio. Para a árvore ter vários
//! ramos, a carga tem de sair de VÁRIOS IPs reais:
//!
//! - **no cluster**, cada pod do StatefulSet `cliente` é um IP; o painel reparte a
//!   taxa pedida entre os clientes vivos com pesos de Zipf (o `cliente-0` pede
//!   mais, e o ramo dele cresce mais depressa). `kubectl scale sts/cliente` muda
//!   o número de ramos;
//! - **na máquina** (modo `tudo`), o motor embutido abre a ligação de cada origem
//!   a partir de um endereço de loopback diferente (`127.0.0.2`, `127.0.0.3`, …):
//!   o Linux aceita todo o `127.0.0.0/8`, e o trabalhador vê IPs distintos.
//!
//! # Malha aberta
//!
//! Os pedidos partem a uma TAXA fixa, quer os anteriores tenham respondido quer
//! não — é assim que chegam utilizadores reais. Um gerador em malha fechada (N
//! clientes que esperam a resposta) abranda sozinho quando o servidor satura e
//! esconde a saturação; este não: quando o pod não aguenta, a fila cresce e a
//! latência dispara, que é o que se quer ver antes de escalar. Um tecto de
//! pedidos em voo ([`MAX_EM_VOO`]) protege quem dispara; o excesso é descartado.
//!
//! # Porque o cliente HTTP é trocado de 2 em 2 segundos
//!
//! O Service do Kubernetes reparte LIGAÇÕES, não pedidos: uma ligação keep-alive
//! fica presa ao pod onde abriu. Com um pool estável, depois de um `scale` tudo
//! continuaria a ir para os pods antigos e os novos ficariam parados. Trocar o
//! cliente ([`RODAR_CLIENTE`]) obriga a abrir ligações novas, que o kube-proxy
//! reparte pelos pods que existem agora.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::sync::watch;

use crate::trabalho::RespostaPedido;

/// O máximo de origens do motor embutido (endereços de loopback).
pub const MAX_ORIGENS: usize = 12;
/// O máximo de pedidos em voo por motor; acima disto descarta em vez de enviar.
pub const MAX_EM_VOO: u32 = 4_000;
/// A taxa máxima aceite, em pedidos por segundo (antes da rajada).
pub const TAXA_MAX: u32 = 5_000;
/// O factor máximo de uma rajada.
pub const RAJADA_MAX: f64 = 10.0;
/// De quanto em quanto tempo o cliente HTTP é trocado (ver o topo do módulo).
pub const RODAR_CLIENTE: Duration = Duration::from_secs(2);
/// O tempo máximo de um pedido.
pub const TEMPO_MAX: Duration = Duration::from_secs(10);
/// As amostras de latência guardadas por pod e por janela.
const MAX_AMOSTRAS: usize = 4_096;

fn travar<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

// ------------------------------------------------------------- matemática

/// Os pesos de Zipf de `n` origens com expoente `s`, normalizados até somar 1.
#[must_use]
pub fn pesos(n: usize, s: f64) -> Vec<f64> {
    let brutos: Vec<f64> = (1..=n.max(1)).map(|k| 1.0 / (k as f64).powf(s)).collect();
    let total: f64 = brutos.iter().sum();
    brutos.into_iter().map(|p| p / total).collect()
}

/// Os mesmos pesos, cumulativos (o último é 1).
#[must_use]
pub fn cumulativos(pesos: &[f64]) -> Vec<f64> {
    let mut acc = 0.0;
    pesos
        .iter()
        .map(|p| {
            acc += p;
            acc
        })
        .collect()
}

/// O índice que um número `u` em [0, 1) escolhe nos pesos cumulativos.
#[must_use]
pub fn escolher(cumulativos: &[f64], u: f64) -> usize {
    cumulativos
        .partition_point(|&c| c <= u)
        .min(cumulativos.len().saturating_sub(1))
}

/// Percentis 50, 95 e 99 (ordena as amostras no lugar). Vazio dá zeros.
#[must_use]
pub fn percentis(amostras: &mut [f32]) -> (f32, f32, f32) {
    if amostras.is_empty() {
        return (0.0, 0.0, 0.0);
    }
    amostras.sort_by(f32::total_cmp);
    let p = |q: f64| {
        let i = ((amostras.len() as f64 - 1.0) * q).round() as usize;
        amostras[i.min(amostras.len() - 1)]
    };
    (p(0.50), p(0.95), p(0.99))
}

/// Um gerador de números pseudo-aleatórios pequeno (xorshift64*).
#[derive(Debug, Clone)]
pub struct Sorteio(u64);

impl Sorteio {
    /// Um sorteio a partir de uma semente (0 vira 1).
    #[must_use]
    pub fn new(semente: u64) -> Self {
        Self(semente.max(1))
    }

    /// Um número em [0, 1).
    pub fn proximo(&mut self) -> f64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        let x = self.0.wrapping_mul(0x2545_F491_4F6C_DD1D);
        (x >> 11) as f64 / (1u64 << 53) as f64
    }
}

// ----------------------------------------------------------------- comando

/// A carga pedida pelo operador no painel.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Carga {
    /// A disparar ou parado.
    pub ativo: bool,
    /// Pedidos por segundo, somando todas as origens.
    pub taxa: u32,
    /// O custo de cada pedido (milhares de rondas SHA-256).
    pub custo: u32,
    /// Quantas origens usa o motor embutido (no cluster, quem manda é o número
    /// de pods `cliente`).
    pub origens: usize,
    /// O expoente de Zipf: 0 = todas iguais; 1.5 = a primeira domina.
    pub assimetria: f64,
}

impl Default for Carga {
    fn default() -> Self {
        Self {
            ativo: false,
            taxa: 40,
            custo: crate::config::CUSTO_PADRAO,
            origens: 6,
            assimetria: 1.2,
        }
    }
}

impl Carga {
    /// Valida os limites. `custo_max` é o tecto do trabalhador.
    ///
    /// # Errors
    ///
    /// A primeira regra violada, em texto para o operador.
    pub fn validar(&self, custo_max: u32) -> Result<(), String> {
        if self.taxa > TAXA_MAX {
            return Err(format!("taxa: no máximo {TAXA_MAX} pedidos/s"));
        }
        if self.custo > custo_max {
            return Err(format!("custo: no máximo {custo_max}"));
        }
        if !(1..=MAX_ORIGENS).contains(&self.origens) {
            return Err(format!("origens: entre 1 e {MAX_ORIGENS}"));
        }
        if !(0.0..=3.0).contains(&self.assimetria) {
            return Err("assimetria: entre 0 e 3".into());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Copy)]
struct Rajada {
    fim: Instant,
    fator: f64,
}

/// O que o operador pede: a carga e a rajada em curso. Vive no painel.
#[derive(Debug)]
pub struct Comando {
    custo_max: u32,
    carga: Mutex<Carga>,
    rajada: Mutex<Option<Rajada>>,
}

impl Comando {
    /// A carga por omissão, parada.
    #[must_use]
    pub fn new(custo_max: u32) -> Self {
        Self {
            custo_max,
            carga: Mutex::new(Carga::default()),
            rajada: Mutex::new(None),
        }
    }

    /// O tecto do custo por pedido.
    #[must_use]
    pub fn custo_max(&self) -> u32 {
        self.custo_max
    }

    /// A carga configurada.
    #[must_use]
    pub fn carga(&self) -> Carga {
        travar(&self.carga).clone()
    }

    /// Muda a carga.
    ///
    /// # Errors
    ///
    /// A regra violada, sem mudar nada.
    pub fn definir(&self, carga: Carga) -> Result<Carga, String> {
        carga.validar(self.custo_max)?;
        *travar(&self.carga) = carga.clone();
        if !carga.ativo {
            *travar(&self.rajada) = None;
        }
        Ok(carga)
    }

    /// Multiplica a taxa por `fator` durante `segundos`.
    ///
    /// # Errors
    ///
    /// Um factor ou uma duração fora dos limites.
    pub fn rajada(&self, fator: f64, segundos: f64) -> Result<(), String> {
        if !(1.0..=RAJADA_MAX).contains(&fator) {
            return Err(format!("fator: entre 1 e {RAJADA_MAX}"));
        }
        if !(1.0..=120.0).contains(&segundos) {
            return Err("segundos: entre 1 e 120".into());
        }
        *travar(&self.rajada) = Some(Rajada {
            fim: Instant::now() + Duration::from_secs_f64(segundos),
            fator,
        });
        Ok(())
    }

    /// A taxa total a disparar agora (0 parado, multiplicada durante uma rajada)
    /// e os segundos de rajada que faltam.
    pub fn taxa_agora(&self) -> (f64, f64) {
        let carga = self.carga();
        if !carga.ativo {
            return (0.0, 0.0);
        }
        let mut rajada = travar(&self.rajada);
        let agora = Instant::now();
        match *rajada {
            Some(r) if r.fim > agora => (
                f64::from(carga.taxa) * r.fator,
                (r.fim - agora).as_secs_f64(),
            ),
            Some(_) => {
                *rajada = None;
                (f64::from(carga.taxa), 0.0)
            }
            None => (f64::from(carga.taxa), 0.0),
        }
    }

    /// O plano do motor embutido, com `fontes` origens disponíveis.
    #[must_use]
    pub fn plano_embutido(&self, fontes: usize) -> Plano {
        let carga = self.carga();
        let (taxa, _) = self.taxa_agora();
        let n = carga.origens.min(fontes).max(1);
        Plano {
            ativo: taxa > 0.0,
            taxa,
            custo: carga.custo,
            pesos: cumulativos(&pesos(n, carga.assimetria)),
        }
    }
}

// -------------------------------------------------------------------- motor

/// O que um motor deve fazer agora.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Plano {
    /// A disparar ou parado.
    pub ativo: bool,
    /// Pedidos por segundo deste motor.
    pub taxa: f64,
    /// O custo de cada pedido.
    pub custo: u32,
    /// Os pesos cumulativos das fontes deste motor (um só no cluster).
    #[serde(default)]
    pub pesos: Vec<f64>,
}

impl Plano {
    /// Um plano parado.
    #[must_use]
    pub fn parado() -> Self {
        Self {
            ativo: false,
            taxa: 0.0,
            custo: 0,
            pesos: vec![1.0],
        }
    }
}

/// A latência que um pod deu a quem dispara, numa janela.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ClientePod {
    /// O nome do pod.
    pub pod: String,
    /// Respostas recebidas.
    pub n: u64,
    /// Latência mediana, em ms.
    pub p50: f32,
    /// Latência no percentil 95, em ms.
    pub p95: f32,
    /// Latência no percentil 99, em ms.
    pub p99: f32,
}

/// O que um motor fez numa janela — o motor embutido e cada pod `cliente`
/// entregam isto ao painel.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Amostra {
    /// Pedidos enviados.
    pub enviados: u64,
    /// Pedidos não enviados por haver [`MAX_EM_VOO`] em voo.
    pub descartados: u64,
    /// Pedidos que falharam, por tipo.
    pub erros: Vec<(String, u64)>,
    /// Pedidos em voo no fim da janela.
    pub em_voo: u32,
    /// A latência por pod.
    pub por_pod: Vec<ClientePod>,
}

#[derive(Debug, Default)]
struct Janela {
    enviados: u64,
    descartados: u64,
    erros: HashMap<String, u64>,
    latencias: HashMap<String, (u64, Vec<f32>)>,
}

/// As fontes do motor embutido: endereços de loopback distintos quando o alvo
/// é local (o trabalhador vê um IP por origem); senão uma só fonte, o IP do
/// processo.
#[must_use]
pub fn fontes_para(alvo: &str) -> Vec<Option<IpAddr>> {
    let anfitriao = alvo
        .split("://")
        .nth(1)
        .unwrap_or(alvo)
        .split(['/', ':'])
        .next()
        .unwrap_or("");
    let local =
        anfitriao == "localhost" || anfitriao.parse::<IpAddr>().is_ok_and(|ip| ip.is_loopback());
    if local && cfg!(target_os = "linux") {
        (0..MAX_ORIGENS)
            .map(|k| Some(IpAddr::V4(Ipv4Addr::new(127, 0, 0, 2 + k as u8))))
            .collect()
    } else {
        vec![None]
    }
}

/// Mede pedidos aos trabalhadores: quantos foram, quantos falharam e porquê, a
/// latência por pod. O motor e a fila da plateia têm um cada um.
#[derive(Debug, Default)]
pub struct Medidor {
    em_voo: AtomicU32,
    janela: Mutex<Janela>,
}

/// Mantém um pedido contado em voo enquanto vive.
struct EmVoo<'a>(&'a AtomicU32);

impl Drop for EmVoo<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

impl Medidor {
    /// Pedidos em voo agora.
    #[must_use]
    pub fn em_voo(&self) -> u32 {
        self.em_voo.load(Ordering::Relaxed)
    }

    /// Conta um pedido em voo ANTES de o lançar (para quem limita o que está em
    /// voo não passar do tecto). O [`Medidor::medir`] desconta-o no fim.
    pub fn reservar(&self) {
        self.em_voo.fetch_add(1, Ordering::Relaxed);
    }

    /// Soma enviados e descartados à janela.
    pub fn contar(&self, enviados: u64, descartados: u64) {
        let mut j = travar(&self.janela);
        j.enviados += enviados;
        j.descartados += descartados;
    }

    /// Envia um pedido reservado com [`Medidor::reservar`] e regista o que lhe
    /// aconteceu.
    pub async fn medir(&self, pedido: reqwest::RequestBuilder) {
        let _voo = EmVoo(&self.em_voo);
        let inicio = Instant::now();
        let tipo = match pedido.send().await {
            Ok(r) if r.status().is_success() => match r.json::<RespostaPedido>().await {
                Ok(resposta) => {
                    self.resposta(&resposta.pod, inicio.elapsed().as_secs_f32() * 1000.0);
                    return;
                }
                Err(e) if e.is_timeout() => "tempo esgotado".to_owned(),
                Err(_) => "resposta inválida".to_owned(),
            },
            Ok(r) => format!("HTTP {}", r.status().as_u16()),
            Err(e) if e.is_timeout() => "tempo esgotado".to_owned(),
            Err(e) if e.is_connect() => "ligação recusada".to_owned(),
            Err(_) => "rede".to_owned(),
        };
        self.erro(&tipo);
    }

    /// Esvazia a janela e devolve o que se mediu nela.
    pub fn amostra(&self) -> Amostra {
        let janela = std::mem::take(&mut *travar(&self.janela));
        let mut por_pod: Vec<ClientePod> = janela
            .latencias
            .into_iter()
            .map(|(pod, (n, mut amostras))| {
                let (p50, p95, p99) = percentis(&mut amostras);
                ClientePod {
                    pod,
                    n,
                    p50,
                    p95,
                    p99,
                }
            })
            .collect();
        por_pod.sort_by(|a, b| a.pod.cmp(&b.pod));
        let mut erros: Vec<(String, u64)> = janela.erros.into_iter().collect();
        erros.sort();
        Amostra {
            enviados: janela.enviados,
            descartados: janela.descartados,
            erros,
            em_voo: self.em_voo(),
            por_pod,
        }
    }

    fn resposta(&self, pod: &str, ms: f32) {
        let mut j = travar(&self.janela);
        let (n, amostras) = j.latencias.entry(pod.to_owned()).or_default();
        *n += 1;
        if amostras.len() < MAX_AMOSTRAS {
            amostras.push(ms);
        }
    }

    fn erro(&self, tipo: &str) {
        *travar(&self.janela)
            .erros
            .entry(tipo.to_owned())
            .or_default() += 1;
    }
}

/// Quem dispara.
#[derive(Debug)]
pub struct Motor {
    alvo: String,
    fontes: Vec<Option<IpAddr>>,
    plano: Mutex<Plano>,
    medidor: Medidor,
}

impl Motor {
    /// Um motor parado que dispara contra `alvo` (base sem caminho) a partir de
    /// `fontes` (`None` = o endereço que o sistema escolher).
    #[must_use]
    pub fn new(alvo: String, fontes: Vec<Option<IpAddr>>) -> Self {
        Self {
            alvo,
            fontes: if fontes.is_empty() {
                vec![None]
            } else {
                fontes
            },
            plano: Mutex::new(Plano::parado()),
            medidor: Medidor::default(),
        }
    }

    /// Quantas origens este motor consegue imitar.
    #[must_use]
    pub fn fontes(&self) -> usize {
        self.fontes.len()
    }

    /// Muda o plano.
    pub fn planear(&self, plano: Plano) {
        *travar(&self.plano) = plano;
    }

    /// Esvazia a janela e devolve o que o motor fez nela.
    pub fn amostra(&self) -> Amostra {
        self.medidor.amostra()
    }

    /// Dispara conforme o plano até `parar` ficar `true`.
    pub async fn correr(self: Arc<Self>, mut parar: watch::Receiver<bool>) {
        let mut tique = tokio::time::interval(Duration::from_millis(20));
        tique.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        let mut sorteio = Sorteio::new(crate::agora_ms() ^ u64::from(std::process::id()));
        let mut acumulado = 0.0_f64;
        let mut ultimo = Instant::now();
        // Um cliente HTTP por fonte (o endereço de origem é do cliente), trocado
        // de RODAR_CLIENTE em RODAR_CLIENTE.
        let mut clientes: Vec<Option<(reqwest::Client, Instant)>> = vec![None; self.fontes.len()];
        loop {
            tokio::select! {
                _ = tique.tick() => {}
                _ = parar.wait_for(|p| *p) => return,
            }
            let agora = Instant::now();
            let dt = (agora - ultimo).as_secs_f64().min(0.2);
            ultimo = agora;

            let plano = travar(&self.plano).clone();
            if !plano.ativo || plano.taxa <= 0.0 {
                acumulado = 0.0;
                continue;
            }
            acumulado += plano.taxa * dt;
            let n = acumulado.floor();
            acumulado -= n;

            let mut enviados = 0u64;
            let mut descartados = 0u64;
            for _ in 0..n as u64 {
                if self.medidor.em_voo() >= MAX_EM_VOO {
                    descartados += 1;
                    continue;
                }
                let i = escolher(&plano.pesos, sorteio.proximo()).min(self.fontes.len() - 1);
                if clientes[i]
                    .as_ref()
                    .is_none_or(|(_, desde)| desde.elapsed() >= RODAR_CLIENTE)
                {
                    match novo_cliente(self.fontes[i]) {
                        Ok(c) => clientes[i] = Some((c, agora)),
                        Err(e) => {
                            tracing::error!(error = %e, "não consegui criar o cliente HTTP");
                            continue;
                        }
                    }
                }
                let Some((http, _)) = clientes[i].as_ref() else {
                    continue;
                };
                let url = format!("{}/api/v1/pedido?custo={}", self.alvo, plano.custo);
                self.medidor.reservar();
                enviados += 1;
                let pedido = http.get(url);
                let eu = Arc::clone(&self);
                tokio::spawn(async move { eu.medidor.medir(pedido).await });
            }
            self.medidor.contar(enviados, descartados);
        }
    }
}

/// Um cliente HTTP que sai de `origem` (`None` = o que o sistema escolher).
///
/// # Errors
///
/// O reqwest não consegue montar o cliente.
pub fn novo_cliente(origem: Option<IpAddr>) -> reqwest::Result<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(TEMPO_MAX)
        .connect_timeout(Duration::from_secs(2))
        .pool_max_idle_per_host(256)
        .local_address(origem)
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pesos_sem_assimetria_sao_iguais() {
        let c = cumulativos(&pesos(4, 0.0));
        for (i, v) in c.iter().enumerate() {
            assert!((v - (i + 1) as f64 / 4.0).abs() < 1e-9, "{c:?}");
        }
    }

    #[test]
    fn com_assimetria_a_primeira_domina() {
        let p = pesos(8, 1.5);
        assert!(p[0] > 0.5, "{p:?}");
        assert!((p.iter().sum::<f64>() - 1.0).abs() < 1e-9);
    }

    #[test]
    fn escolher_cobre_os_extremos() {
        let c = cumulativos(&pesos(3, 0.0));
        assert_eq!(escolher(&c, 0.0), 0);
        assert_eq!(escolher(&c, 0.5), 1);
        assert_eq!(escolher(&c, 0.999_999), 2);
        assert_eq!(escolher(&c, 1.0), 2);
    }

    #[test]
    fn o_sorteio_segue_os_pesos() {
        let c = cumulativos(&pesos(4, 1.0));
        let mut s = Sorteio::new(7);
        let mut contagem = [0u32; 4];
        for _ in 0..20_000 {
            let u = s.proximo();
            assert!((0.0..1.0).contains(&u));
            contagem[escolher(&c, u)] += 1;
        }
        assert!(
            contagem[0] > contagem[1] && contagem[1] > contagem[2] && contagem[2] > contagem[3]
        );
    }

    #[test]
    fn percentis_basicos() {
        let mut v: Vec<f32> = (1..=100).map(|x| x as f32).collect();
        let (p50, p95, p99) = percentis(&mut v);
        assert!((p50 - 50.0).abs() <= 1.0);
        assert!((p95 - 95.0).abs() <= 1.0);
        assert!((p99 - 99.0).abs() <= 1.0);
        assert_eq!(percentis(&mut []), (0.0, 0.0, 0.0));
    }

    #[test]
    fn a_carga_e_validada() {
        let c0 = Comando::new(100);
        let mut c = Carga {
            taxa: TAXA_MAX + 1,
            ..Carga::default()
        };
        assert!(c0.definir(c.clone()).is_err());
        c.taxa = 10;
        c.custo = 101;
        assert!(c0.definir(c.clone()).is_err());
        c.custo = 10;
        c.origens = 0;
        assert!(c0.definir(c.clone()).is_err());
        c.origens = 3;
        assert_eq!(c0.definir(c.clone()).unwrap(), c);
        assert!(c0.rajada(20.0, 10.0).is_err());
        assert!(c0.rajada(4.0, 10.0).is_ok());
    }

    #[test]
    fn a_rajada_multiplica_a_taxa_e_parado_e_zero() {
        let c0 = Comando::new(100);
        assert_eq!(c0.taxa_agora().0, 0.0);
        c0.definir(Carga {
            ativo: true,
            taxa: 100,
            ..Carga::default()
        })
        .unwrap();
        c0.rajada(3.0, 10.0).unwrap();
        let (taxa, resta) = c0.taxa_agora();
        assert!((taxa - 300.0).abs() < 1e-9);
        assert!(resta > 9.0);
    }

    #[test]
    fn o_plano_embutido_respeita_as_fontes() {
        let c0 = Comando::new(100);
        c0.definir(Carga {
            ativo: true,
            taxa: 50,
            origens: 8,
            ..Carga::default()
        })
        .unwrap();
        assert_eq!(c0.plano_embutido(3).pesos.len(), 3);
        assert_eq!(c0.plano_embutido(1).pesos, vec![1.0]);
    }

    #[test]
    fn fontes_de_loopback_so_para_alvos_locais() {
        let locais = fontes_para("http://127.0.0.1:8001");
        if cfg!(target_os = "linux") {
            assert_eq!(locais.len(), MAX_ORIGENS);
            assert_eq!(locais[0], Some("127.0.0.2".parse().unwrap()));
        }
        assert_eq!(fontes_para("http://arvore:8000"), vec![None]);
        assert_eq!(fontes_para("http://10.0.0.5:8000"), vec![None]);
    }
}
