//! A plateia, em lógica pura: sem rede, sem tokio, e sem relógio próprio (o
//! `Instant` entra por argumento, para os testes o controlarem).
//!
//! - [`dispositivo`]: telemóvel, tablet ou PC, pelo `User-Agent`;
//! - [`Operadoras`]: de que operadora é um IP, pela base pública do
//!   [iptoasn.com](https://iptoasn.com) (domínio público, PDDL);
//! - [`Balde`]: a admissão. Aceita até N toques por segundo e recusa o resto;
//! - [`Publico`]: quem tocou, de que IP, com que aparelhos;
//! - [`Espectaculo`]: as fases do palco (espera → árvore → Pai Natal → obrigado).

use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read};
use std::net::IpAddr;
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

// ----------------------------------------------------------------- aparelhos

/// Que aparelho fez o pedido.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Dispositivo {
    /// Um telemóvel.
    Telemovel,
    /// Um tablet.
    Tablet,
    /// Um computador.
    Pc,
}

/// O aparelho, pelo `User-Agent`, pelo `Sec-CH-UA-Mobile` (o Chrome manda `?1`
/// num telemóvel) e por `toque`, que a página da plateia manda quando o ecrã é
/// táctil. Desde o iPadOS 13, o Safari de um iPad diz ser um Mac, e só o ecrã
/// táctil o distingue.
#[must_use]
pub fn dispositivo(user_agent: &str, ch_mobile: Option<&str>, toque: bool) -> Dispositivo {
    if ch_mobile.map(str::trim) == Some("?1") {
        return Dispositivo::Telemovel;
    }
    let ua = user_agent.to_ascii_lowercase();
    let android = ua.contains("android");
    if ua.contains("ipad")
        || ua.contains("tablet")
        || (android && !ua.contains("mobile"))
        || (ua.contains("macintosh") && toque)
    {
        return Dispositivo::Tablet;
    }
    if android || ua.contains("mobi") || ua.contains("iphone") || ua.contains("ipod") {
        return Dispositivo::Telemovel;
    }
    Dispositivo::Pc
}

// ---------------------------------------------------------------- operadoras

/// Um IP que não está na Internet pública: o da própria máquina.
pub const ESTA_MAQUINA: &str = "esta máquina";
/// Um IP de rede privada (Wi-Fi da sala, pod do cluster, CGNAT).
pub const REDE_LOCAL: &str = "rede local";
/// Um IP público que a base não conhece (ou não há base).
pub const DESCONHECIDA: &str = "desconhecida";

/// Os nomes por que a plateia conhece as operadoras de Angola. A base traz a
/// razão social («UNITEL SA - UNITEL SA»), que num ecrã de palco é comprida.
const NOMES_CONHECIDOS: &[(u32, &str)] = &[
    (37119, "Unitel"),
    (37081, "Movicel"),
    (328_943, "Africell"),
    (36907, "TV Cabo"),
    (11259, "Angola Telecom"),
    (37011, "Startel"),
    (36881, "Multitel"),
    (17400, "MSTelcom"),
    (32717, "SNET"),
    (37645, "ZAP (Finstar)"),
    (37468, "Angola Cables"),
    (13335, "Cloudflare"),
];

/// O nome curto de um sistema autónomo, com 32 caracteres no máximo: o da
/// tabela; senão, o da descrição do iptoasn.com, que vem de duas formas:
///
/// - `PEGA - Organização` (RIPE, ARIN, APNIC): fica a organização;
/// - `Nome - Nome`, o nome repetido e cortado (AFRINIC, e por isso quase todos
///   os de Angola). O nome pode ter ele próprio « - » (`Finstar - Sociedade de
///   Investimento…`): fica a primeira parte dele, a marca (`Finstar`).
#[must_use]
pub fn nome_curto(asn: u32, descricao: &str) -> String {
    if let Some((_, n)) = NOMES_CONHECIDOS.iter().find(|(a, _)| *a == asn) {
        return (*n).to_owned();
    }
    let d = descricao.trim();
    let repetido = d.match_indices(" - ").find_map(|(i, _)| {
        let (nome, resto) = (&d[..i], &d[i + 3..]);
        let igual = !resto.is_empty() && (resto.starts_with(nome) || nome.starts_with(resto));
        igual.then_some(nome)
    });
    let nome = match repetido {
        Some(nome) => nome.split(" - ").next().unwrap_or(nome),
        None => match d.split_once(" - ") {
            Some((_, org)) if !org.trim().is_empty() => org,
            _ => d,
        },
    };
    nome.trim()
        .chars()
        .take(32)
        .collect::<String>()
        .trim_end()
        .to_owned()
}

/// A tabela IP → operadora: intervalos ordenados, procurados por bissecção.
#[derive(Debug, Default)]
pub struct Operadoras {
    v4: Vec<(u32, u32, u32)>,
    v6: Vec<(u128, u128, u32)>,
    nomes: Vec<String>,
}

impl Operadoras {
    /// Lê o TSV do iptoasn.com (`início fim asn país descrição`). As linhas com
    /// AS 0 («Not routed») e as que não se percebem ficam de fora.
    ///
    /// # Errors
    ///
    /// Um erro de leitura.
    pub fn ler(r: impl Read) -> io::Result<Self> {
        let mut ops = Operadoras::default();
        let mut indice: HashMap<String, u32> = HashMap::new();
        for linha in BufReader::new(r).lines() {
            let linha = linha?;
            let mut c = linha.split('\t');
            let (Some(a), Some(b), Some(asn), Some(_pais), Some(desc)) =
                (c.next(), c.next(), c.next(), c.next(), c.next())
            else {
                continue;
            };
            let Ok(asn) = asn.parse::<u32>() else {
                continue;
            };
            if asn == 0 {
                continue;
            }
            let nome = nome_curto(asn, desc);
            let proximo = u32::try_from(ops.nomes.len()).unwrap_or(u32::MAX);
            let i = *indice.entry(nome.clone()).or_insert_with(|| {
                ops.nomes.push(nome);
                proximo
            });
            match (a.parse::<IpAddr>(), b.parse::<IpAddr>()) {
                (Ok(IpAddr::V4(a)), Ok(IpAddr::V4(b))) => ops.v4.push((a.into(), b.into(), i)),
                (Ok(IpAddr::V6(a)), Ok(IpAddr::V6(b))) => ops.v6.push((a.into(), b.into(), i)),
                _ => {}
            }
        }
        ops.v4.sort_unstable();
        ops.v6.sort_unstable();
        Ok(ops)
    }

    /// Abre a base do disco; `.gz` é descomprimido pelo caminho.
    ///
    /// # Errors
    ///
    /// O ficheiro não abre ou não se lê.
    pub fn abrir(caminho: &Path) -> io::Result<Self> {
        let f = std::fs::File::open(caminho)?;
        if caminho.extension().is_some_and(|e| e == "gz") {
            Self::ler(flate2::read::MultiGzDecoder::new(f))
        } else {
            Self::ler(f)
        }
    }

    /// Quantos intervalos tem.
    #[must_use]
    pub fn len(&self) -> usize {
        self.v4.len() + self.v6.len()
    }

    /// Está vazia?
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// A operadora de um IP público, se a base o tiver.
    #[must_use]
    pub fn procurar(&self, ip: IpAddr) -> Option<&str> {
        fn em<T: Ord + Copy>(tabela: &[(T, T, u32)], x: T) -> Option<u32> {
            let i = tabela.partition_point(|r| r.0 <= x).checked_sub(1)?;
            let (_, fim, nome) = tabela[i];
            (x <= fim).then_some(nome)
        }
        let i = match ip.to_canonical() {
            IpAddr::V4(a) => em(&self.v4, u32::from(a)),
            IpAddr::V6(a) => em(&self.v6, u128::from(a)),
        }?;
        self.nomes.get(i as usize).map(String::as_str)
    }
}

/// O nome a mostrar para a origem `ip` (o texto de um IP, como a árvore o tem):
/// a própria máquina, uma rede privada, a operadora, ou desconhecida.
#[must_use]
pub fn operadora(base: Option<&Operadoras>, ip: &str) -> String {
    let Ok(ip) = ip.parse::<IpAddr>() else {
        return DESCONHECIDA.to_owned();
    };
    let ip = ip.to_canonical();
    let (local, privado) = match ip {
        IpAddr::V4(a) => {
            let o = a.octets();
            (
                a.is_loopback() || a.is_unspecified(),
                a.is_private() || a.is_link_local() || (o[0] == 100 && (o[1] & 0xc0) == 64),
            )
        }
        IpAddr::V6(a) => {
            let s = a.segments()[0];
            (
                a.is_loopback() || a.is_unspecified(),
                (s & 0xfe00) == 0xfc00 || (s & 0xffc0) == 0xfe80,
            )
        }
    };
    if local {
        ESTA_MAQUINA.to_owned()
    } else if privado {
        REDE_LOCAL.to_owned()
    } else {
        base.and_then(|b| b.procurar(ip))
            .unwrap_or(DESCONHECIDA)
            .to_owned()
    }
}

// ------------------------------------------------------------------ admissão

/// Um balde de fichas: enche à `taxa` por segundo até `capacidade`, e cada
/// toque aceite leva uma. Com a capacidade igual à taxa, aguenta um segundo de
/// rajada e depois segura a média na taxa.
#[derive(Debug, Clone)]
pub struct Balde {
    taxa: f64,
    capacidade: f64,
    fichas: f64,
    ultimo: Instant,
}

impl Balde {
    /// Um balde cheio que aceita `taxa` toques por segundo.
    #[must_use]
    pub fn new(taxa: u32, agora: Instant) -> Self {
        let taxa = f64::from(taxa.max(1));
        Self {
            taxa,
            capacidade: taxa,
            fichas: taxa,
            ultimo: agora,
        }
    }

    /// Tira uma ficha, se houver.
    pub fn tirar(&mut self, agora: Instant) -> bool {
        let dt = agora.saturating_duration_since(self.ultimo).as_secs_f64();
        self.ultimo = self.ultimo.max(agora);
        self.fichas = (self.fichas + dt * self.taxa).min(self.capacidade);
        if self.fichas >= 1.0 {
            self.fichas -= 1.0;
            true
        } else {
            false
        }
    }

    /// A taxa aceite, em toques por segundo.
    #[must_use]
    pub fn taxa(&self) -> f64 {
        self.taxa
    }
}

// -------------------------------------------------------------------- público

/// Quantos IPs se guardam (um tecto contra uma sala inteira de IPv6).
pub const MAX_IPS: usize = 4_096;
/// Quantos aparelhos se contam, no total.
pub const MAX_APARELHOS: usize = 100_000;

#[derive(Debug)]
struct Origem {
    ip: Arc<str>,
    operadora: String,
    aceites: u64,
    recusados: u64,
    aparelhos: HashMap<String, Dispositivo>,
}

/// Contagens por tipo de aparelho.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Aparelhos {
    /// Telemóveis.
    pub telemoveis: u32,
    /// Tablets.
    pub tablets: u32,
    /// Computadores.
    pub pcs: u32,
}

impl Aparelhos {
    fn contar<'a>(tipos: impl Iterator<Item = &'a Dispositivo>) -> Self {
        let mut a = Aparelhos::default();
        for t in tipos {
            match t {
                Dispositivo::Telemovel => a.telemoveis += 1,
                Dispositivo::Tablet => a.tablets += 1,
                Dispositivo::Pc => a.pcs += 1,
            }
        }
        a
    }
}

/// Um IP da plateia, num quadro.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct OrigemVista {
    /// O IP (é a origem na árvore).
    pub ip: String,
    /// A operadora.
    pub operadora: String,
    /// Os aparelhos distintos atrás deste IP.
    pub aparelhos: Aparelhos,
    /// Toques aceites.
    pub aceites: u64,
    /// Toques recusados (tecto ou fila cheia).
    pub recusados: u64,
}

/// Uma operadora, num quadro.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct OperadoraVista {
    /// O nome.
    pub nome: String,
    /// Toques aceites.
    pub aceites: u64,
    /// IPs distintos.
    pub ips: u32,
}

/// O público, num quadro.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PublicoVista {
    /// Toques aceites por segundo, na janela.
    pub aceites_s: f64,
    /// Toques recusados por segundo, na janela.
    pub recusados_s: f64,
    /// Toques aceites desde o início.
    pub aceites: u64,
    /// Toques recusados desde o início.
    pub recusados: u64,
    /// Aparelhos distintos, por tipo.
    pub aparelhos: Aparelhos,
    /// IPs distintos.
    pub ips: usize,
    /// Os IPs que mais tocaram.
    pub origens: Vec<OrigemVista>,
    /// As operadoras que mais tocaram.
    pub operadoras: Vec<OperadoraVista>,
}

/// Quem tocou.
#[derive(Debug, Default)]
pub struct Publico {
    ips: HashMap<Arc<str>, Origem>,
    aparelhos: HashMap<String, Dispositivo>,
    aceites: u64,
    recusados: u64,
    janela_aceites: u64,
    janela_recusados: u64,
}

/// Guarda o tipo de um aparelho. Um aparelho já conhecido não aloca nada (isto
/// corre a cada toque, até 10 000 vezes por segundo); um novo só entra abaixo
/// de [`MAX_APARELHOS`].
fn anotar(mapa: &mut HashMap<String, Dispositivo>, aparelho: &str, tipo: Dispositivo) {
    if aparelho.is_empty() {
        return;
    }
    if let Some(t) = mapa.get_mut(aparelho) {
        *t = tipo;
    } else if mapa.len() < MAX_APARELHOS {
        mapa.insert(aparelho.to_owned(), tipo);
    }
}

impl Publico {
    /// Conta um toque de `aparelho` (um id que a página gera) do tipo `tipo`
    /// vindo de `ip`. A operadora só se procura da primeira vez que o IP
    /// aparece. Devolve o IP partilhado, para a fila não o copiar a cada toque.
    pub fn registar(
        &mut self,
        ip: &str,
        operadora: impl FnOnce() -> String,
        aparelho: &str,
        tipo: Dispositivo,
        aceite: bool,
    ) -> Arc<str> {
        if aceite {
            self.aceites += 1;
            self.janela_aceites += 1;
        } else {
            self.recusados += 1;
            self.janela_recusados += 1;
        }
        anotar(&mut self.aparelhos, aparelho, tipo);
        if !self.ips.contains_key(ip) && self.ips.len() < MAX_IPS {
            let chave: Arc<str> = Arc::from(ip);
            self.ips.insert(
                Arc::clone(&chave),
                Origem {
                    ip: chave,
                    operadora: operadora(),
                    aceites: 0,
                    recusados: 0,
                    aparelhos: HashMap::new(),
                },
            );
        }
        let Some(o) = self.ips.get_mut(ip) else {
            return Arc::from(ip);
        };
        if aceite {
            o.aceites += 1;
        } else {
            o.recusados += 1;
        }
        anotar(&mut o.aparelhos, aparelho, tipo);
        Arc::clone(&o.ip)
    }

    /// Fecha a janela de `dt` segundos e devolve os `top` IPs e operadoras que
    /// mais tocaram.
    pub fn vista(&mut self, dt: f64, top: usize) -> PublicoVista {
        let dt = dt.max(0.001);
        let mut origens: Vec<OrigemVista> = self
            .ips
            .values()
            .map(|o| OrigemVista {
                ip: o.ip.to_string(),
                operadora: o.operadora.clone(),
                aparelhos: Aparelhos::contar(o.aparelhos.values()),
                aceites: o.aceites,
                recusados: o.recusados,
            })
            .collect();
        origens.sort_by(|a, b| b.aceites.cmp(&a.aceites).then_with(|| a.ip.cmp(&b.ip)));
        let mut por_operadora: HashMap<&str, (u64, u32)> = HashMap::new();
        for o in self.ips.values() {
            let e = por_operadora.entry(o.operadora.as_str()).or_default();
            e.0 += o.aceites;
            e.1 += 1;
        }
        let mut operadoras: Vec<OperadoraVista> = por_operadora
            .into_iter()
            .map(|(nome, (aceites, ips))| OperadoraVista {
                nome: nome.to_owned(),
                aceites,
                ips,
            })
            .collect();
        operadoras.sort_by(|a, b| b.aceites.cmp(&a.aceites).then_with(|| a.nome.cmp(&b.nome)));
        operadoras.truncate(8);
        let ips = origens.len();
        origens.truncate(top);
        let v = PublicoVista {
            aceites_s: self.janela_aceites as f64 / dt,
            recusados_s: self.janela_recusados as f64 / dt,
            aceites: self.aceites,
            recusados: self.recusados,
            aparelhos: Aparelhos::contar(self.aparelhos.values()),
            ips,
            origens,
            operadoras,
        };
        self.janela_aceites = 0;
        self.janela_recusados = 0;
        v
    }

    /// Esquece tudo.
    pub fn limpar(&mut self) {
        *self = Publico::default();
    }
}

// --------------------------------------------------------------- espectáculo

/// A fase do palco.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Fase {
    /// Ainda ninguém da plateia tocou.
    Espera,
    /// A árvore cresce.
    Arvore,
    /// O Pai Natal distribui os presentes.
    PaiNatal,
    /// Obrigado!
    Obrigado,
}

/// O palco agora: a fase, há quanto tempo, e quanto falta para a seguinte.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Palco {
    /// A fase.
    pub fase: Fase,
    /// Segundos desde que a fase começou.
    pub decorrido_s: f64,
    /// Segundos até à fase seguinte, se ela vier sozinha.
    pub proxima_em_s: Option<f64>,
    /// Segundos de Pai Natal (para a página animar o trenó).
    pub pai_natal_s: f64,
}

/// As fases: espera até ao primeiro toque, depois `arvore` de árvore, depois
/// `pai_natal` de Pai Natal, depois obrigado. O operador pode saltar para
/// qualquer uma; pedir a árvore à mão deixa-a ficar (para continuar a demo
/// depois do obrigado sem o Pai Natal voltar).
#[derive(Debug, Clone)]
pub struct Espectaculo {
    arvore: Duration,
    pai_natal: Duration,
    /// Quando o relógio começou, e quanto já tinha andado nesse instante (um
    /// salto de fase avança o relógio sem subtrair a um `Instant`).
    inicio: Option<(Instant, Duration)>,
    fixa: Option<Instant>,
}

impl Espectaculo {
    /// Um espectáculo à espera.
    #[must_use]
    pub fn new(arvore: Duration, pai_natal: Duration) -> Self {
        Self {
            arvore,
            pai_natal,
            inicio: None,
            fixa: None,
        }
    }

    /// Um toque da plateia: o primeiro põe o relógio a andar.
    pub fn tocar(&mut self, agora: Instant) {
        if self.inicio.is_none() && self.fixa.is_none() {
            self.inicio = Some((agora, Duration::ZERO));
        }
    }

    /// O operador muda de fase.
    pub fn mudar(&mut self, fase: Fase, agora: Instant) {
        self.fixa = None;
        self.inicio = match fase {
            Fase::Espera => None,
            Fase::Arvore => {
                self.fixa = Some(agora);
                None
            }
            Fase::PaiNatal => Some((agora, self.arvore)),
            Fase::Obrigado => Some((agora, self.arvore + self.pai_natal)),
        };
    }

    /// Onde está o palco.
    #[must_use]
    pub fn palco(&self, agora: Instant) -> Palco {
        let pai_natal_s = self.pai_natal.as_secs_f64();
        let palco = |fase, decorrido: Duration, proxima: Option<Duration>| Palco {
            fase,
            decorrido_s: decorrido.as_secs_f64(),
            proxima_em_s: proxima.map(|d| d.as_secs_f64()),
            pai_natal_s,
        };
        if let Some(desde) = self.fixa {
            return palco(Fase::Arvore, agora.saturating_duration_since(desde), None);
        }
        let Some((inicio, andado)) = self.inicio else {
            return palco(Fase::Espera, Duration::ZERO, None);
        };
        let t = agora.saturating_duration_since(inicio) + andado;
        if t < self.arvore {
            palco(Fase::Arvore, t, Some(self.arvore - t))
        } else if t < self.arvore + self.pai_natal {
            let t = t - self.arvore;
            palco(Fase::PaiNatal, t, Some(self.pai_natal - t))
        } else {
            palco(Fase::Obrigado, t - self.arvore - self.pai_natal, None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ANDROID: &str = "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 \
        (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    const IPHONE: &str = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) \
        AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    const TAB_ANDROID: &str = "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 \
        (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
    const MAC: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 \
        (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
    const LINUX: &str = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

    #[test]
    fn telemoveis_tablets_e_pcs() {
        assert_eq!(dispositivo(ANDROID, None, true), Dispositivo::Telemovel);
        assert_eq!(dispositivo(IPHONE, None, true), Dispositivo::Telemovel);
        assert_eq!(dispositivo(TAB_ANDROID, None, true), Dispositivo::Tablet);
        assert_eq!(dispositivo(LINUX, None, false), Dispositivo::Pc);
        assert_eq!(dispositivo(MAC, None, false), Dispositivo::Pc);
        // O iPad diz ser um Mac; só o ecrã táctil o denuncia.
        assert_eq!(dispositivo(MAC, None, true), Dispositivo::Tablet);
        // O Client Hint ganha ao User-Agent reduzido.
        assert_eq!(
            dispositivo(LINUX, Some("?1"), false),
            Dispositivo::Telemovel
        );
        assert_eq!(dispositivo("", None, false), Dispositivo::Pc);
    }

    const BASE: &str = "1.0.0.0\t1.0.0.255\t13335\tUS\tCLOUDFLARENET - Cloudflare, Inc.\n\
1.0.1.0\t1.0.3.255\t0\tNone\tNot routed\n\
41.63.0.0\t41.63.63.255\t37119\tAO\tUNITEL SA - UNITEL SA\n\
105.168.0.0\t105.175.255.255\t37081\tAO\tMovicel Telecomunicacoes S.A. - Movicel\n\
154.127.0.0\t154.127.255.255\t64500\tAO\tEXEMPLO-AS - Exemplo de Luanda, Lda\n\
linha estragada\n\
2c0f:f8f0::\t2c0f:f8f0:ffff:ffff:ffff:ffff:ffff:ffff\t37119\tAO\tUNITEL SA - UNITEL SA\n";

    #[test]
    fn a_base_le_ipv4_e_ipv6_e_salta_o_lixo() {
        let b = Operadoras::ler(BASE.as_bytes()).unwrap();
        assert_eq!(b.len(), 5, "o AS 0 e a linha estragada ficam de fora");
        let ip = |s: &str| s.parse::<IpAddr>().unwrap();
        assert_eq!(b.procurar(ip("41.63.12.7")), Some("Unitel"));
        assert_eq!(
            b.procurar(ip("41.63.0.0")),
            Some("Unitel"),
            "o início conta"
        );
        assert_eq!(
            b.procurar(ip("41.63.63.255")),
            Some("Unitel"),
            "o fim conta"
        );
        assert_eq!(b.procurar(ip("41.63.64.0")), None, "logo a seguir já não");
        assert_eq!(b.procurar(ip("105.170.1.1")), Some("Movicel"));
        assert_eq!(
            b.procurar(ip("154.127.9.9")),
            Some("Exemplo de Luanda, Lda")
        );
        assert_eq!(b.procurar(ip("1.0.2.1")), None, "não encaminhado");
        assert_eq!(b.procurar(ip("0.0.0.1")), None, "antes do primeiro");
        assert_eq!(b.procurar(ip("2c0f:f8f0::42")), Some("Unitel"));
        assert_eq!(b.procurar(ip("::ffff:41.63.1.1")), Some("Unitel"));
    }

    #[test]
    fn a_base_comprimida_abre_pelo_caminho() {
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("gdg-asn-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let caminho = dir.join("base.tsv.gz");
        let mut gz = flate2::write::GzEncoder::new(
            std::fs::File::create(&caminho).unwrap(),
            flate2::Compression::fast(),
        );
        gz.write_all(BASE.as_bytes()).unwrap();
        gz.finish().unwrap();
        let b = Operadoras::abrir(&caminho).unwrap();
        assert_eq!(b.len(), 5);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn redes_privadas_nao_vao_a_base() {
        let b = Operadoras::ler(BASE.as_bytes()).unwrap();
        assert_eq!(operadora(Some(&b), "41.63.1.1"), "Unitel");
        assert_eq!(operadora(Some(&b), "127.0.0.3"), ESTA_MAQUINA);
        assert_eq!(operadora(Some(&b), "::1"), ESTA_MAQUINA);
        assert_eq!(operadora(Some(&b), "192.168.1.20"), REDE_LOCAL);
        assert_eq!(operadora(Some(&b), "10.244.0.7"), REDE_LOCAL);
        assert_eq!(operadora(Some(&b), "100.72.3.4"), REDE_LOCAL, "CGNAT");
        assert_eq!(operadora(Some(&b), "fd00::5"), REDE_LOCAL);
        assert_eq!(operadora(Some(&b), "8.8.8.8"), DESCONHECIDA);
        assert_eq!(operadora(None, "41.63.1.1"), DESCONHECIDA, "sem base");
        assert_eq!(operadora(Some(&b), "outras"), DESCONHECIDA);
    }

    #[test]
    fn nomes_curtos() {
        assert_eq!(nome_curto(37119, "UNITEL SA - UNITEL SA"), "Unitel");
        assert_eq!(
            nome_curto(38803, "GTELECOM-AS-AP - Gtelecom Pty Ltd"),
            "Gtelecom Pty Ltd"
        );
        assert_eq!(nome_curto(1, "SÓ-UM-NOME"), "SÓ-UM-NOME");
        // AFRINIC: o nome repetido e cortado, às vezes com « - » no próprio nome.
        assert_eq!(nome_curto(36976, "Sonangol - Sonangol"), "Sonangol");
        assert_eq!(
            nome_curto(
                9,
                "Finstar - Sociedade de Investimento e Participacoes S.A - Finstar - Sociedade de Investimento e Participacoes S.A"
            ),
            "Finstar"
        );
        assert_eq!(
            nome_curto(
                329_782,
                "Vertical Telecom - Prestação de Serviços, LDA - Vertical Telecom - Prestação de Serviços, LD"
            ),
            "Vertical Telecom"
        );
        assert_eq!(
            nome_curto(328_509, "Speed Net Serviços, Lda - Speed Net Serviços, Lda"),
            "Speed Net Serviços, Lda"
        );
        assert_eq!(nome_curto(37645, "Finstar - …"), "ZAP (Finstar)");
        assert_eq!(nome_curto(2, &"x".repeat(80)).len(), 32);
    }

    #[test]
    fn o_balde_aceita_a_taxa_e_recusa_o_excesso() {
        let t0 = Instant::now();
        let mut b = Balde::new(100, t0);
        // Cheio: aguenta um segundo de rajada.
        let aceites = (0..150).filter(|_| b.tirar(t0)).count();
        assert_eq!(aceites, 100);
        // Meio segundo depois: 50 fichas novas.
        let t1 = t0 + Duration::from_millis(500);
        let aceites = (0..150).filter(|_| b.tirar(t1)).count();
        assert_eq!(aceites, 50);
        // Muito tempo depois: não passa da capacidade.
        let t2 = t1 + Duration::from_secs(60);
        let aceites = (0..1000).filter(|_| b.tirar(t2)).count();
        assert_eq!(aceites, 100);
        // Um relógio que anda para trás não dá fichas.
        assert!(!b.tirar(t0));
    }

    #[test]
    fn o_publico_conta_aparelhos_por_ip_e_procura_a_operadora_uma_vez() {
        let mut p = Publico::default();
        let mut procuras = 0;
        for (ip, aparelho, tipo) in [
            ("41.63.1.1", "a", Dispositivo::Telemovel),
            ("41.63.1.1", "a", Dispositivo::Telemovel),
            ("41.63.1.1", "b", Dispositivo::Pc),
            ("105.170.0.1", "c", Dispositivo::Telemovel),
        ] {
            p.registar(
                ip,
                || {
                    procuras += 1;
                    if ip.starts_with("41.") {
                        "Unitel"
                    } else {
                        "Movicel"
                    }
                    .to_owned()
                },
                aparelho,
                tipo,
                true,
            );
        }
        p.registar(
            "41.63.1.1",
            || unreachable!(),
            "a",
            Dispositivo::Telemovel,
            false,
        );
        assert_eq!(procuras, 2);
        let v = p.vista(0.5, 10);
        assert_eq!(v.aceites, 4);
        assert_eq!(v.recusados, 1);
        assert!((v.aceites_s - 8.0).abs() < 1e-9);
        assert_eq!(v.ips, 2);
        assert_eq!(
            v.aparelhos,
            Aparelhos {
                telemoveis: 2,
                tablets: 0,
                pcs: 1
            }
        );
        let primeiro = &v.origens[0];
        assert_eq!(primeiro.ip, "41.63.1.1");
        assert_eq!(primeiro.operadora, "Unitel");
        assert_eq!(primeiro.aceites, 3);
        assert_eq!(primeiro.recusados, 1);
        assert_eq!(primeiro.aparelhos.telemoveis, 1);
        assert_eq!(primeiro.aparelhos.pcs, 1);
        assert_eq!(v.operadoras[0].nome, "Unitel");
        // A janela fecha: a taxa recomeça, os totais ficam.
        let v = p.vista(1.0, 1);
        assert_eq!(v.aceites_s, 0.0);
        assert_eq!(v.aceites, 4);
        assert_eq!(v.origens.len(), 1, "o top corta");
        assert_eq!(v.ips, 2, "mas a contagem de IPs não");
    }

    #[test]
    fn as_fases_andam_sozinhas_depois_do_primeiro_toque() {
        let t0 = Instant::now();
        let s = |n: u64| Duration::from_secs(n);
        let mut e = Espectaculo::new(s(120), s(30));
        assert_eq!(e.palco(t0 + s(500)).fase, Fase::Espera);
        e.tocar(t0);
        e.tocar(t0 + s(10)); // só o primeiro conta
        let p = e.palco(t0 + s(100));
        assert_eq!(p.fase, Fase::Arvore);
        assert_eq!(p.proxima_em_s, Some(20.0));
        let p = e.palco(t0 + s(125));
        assert_eq!(p.fase, Fase::PaiNatal);
        assert_eq!(p.decorrido_s, 5.0);
        assert_eq!(p.pai_natal_s, 30.0);
        let p = e.palco(t0 + s(151));
        assert_eq!(p.fase, Fase::Obrigado);
        assert_eq!(p.proxima_em_s, None);
    }

    #[test]
    fn o_operador_salta_fases_e_a_arvore_a_mao_fica() {
        let t0 = Instant::now();
        let s = |n: u64| Duration::from_secs(n);
        let mut e = Espectaculo::new(s(120), s(30));
        e.mudar(Fase::PaiNatal, t0);
        assert_eq!(e.palco(t0).fase, Fase::PaiNatal);
        assert_eq!(e.palco(t0 + s(31)).fase, Fase::Obrigado);
        e.mudar(Fase::Arvore, t0 + s(40));
        assert_eq!(e.palco(t0 + s(4_000)).fase, Fase::Arvore, "fica");
        e.tocar(t0 + s(41));
        assert_eq!(
            e.palco(t0 + s(4_000)).fase,
            Fase::Arvore,
            "um toque não a solta"
        );
        e.mudar(Fase::Obrigado, t0 + s(50));
        assert_eq!(e.palco(t0 + s(50)).fase, Fase::Obrigado);
        e.mudar(Fase::Espera, t0 + s(60));
        assert_eq!(e.palco(t0 + s(60)).fase, Fase::Espera);
        e.tocar(t0 + s(61));
        assert_eq!(e.palco(t0 + s(62)).fase, Fase::Arvore, "recomeça");
    }
}
