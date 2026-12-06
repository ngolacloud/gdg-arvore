//! O trabalho que um pedido custa, e a contagem que o trabalhador relata.
//!
//! Lógica pura: nada de HTTP nem de relógio de parede além de `Instant`.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;

use sha2::{Digest, Sha256};

/// Rondas de SHA-256 por unidade de `custo`.
pub const RONDAS_POR_UNIDADE: u32 = 1_000;

/// O máximo de origens distintas numa janela de relato; as seguintes contam como
/// [`OUTRAS`], para um cliente não encher a memória do pod com nomes inventados.
pub const MAX_ORIGENS: usize = 64;
/// A origem onde caem as que passam de [`MAX_ORIGENS`].
pub const OUTRAS: &str = "outras";
/// A origem de um pedido cujo IP não se conhece (sem ligação TCP, como nos
/// testes que chamam o router directamente).
pub const DESCONHECIDA: &str = "desconhecida";

/// Gasta CPU de propósito: `custo` × [`RONDAS_POR_UNIDADE`] rondas de SHA-256
/// encadeadas a partir da origem. Devolve os primeiros 8 bytes do resumo final em
/// hexadecimal — o resultado entra na resposta, para o compilador não poder
/// apagar o ciclo.
#[must_use]
pub fn trabalhar(origem: &str, custo: u32) -> String {
    let mut estado: [u8; 32] = Sha256::digest(origem.as_bytes()).into();
    for _ in 0..u64::from(custo) * u64::from(RONDAS_POR_UNIDADE) {
        estado = Sha256::digest(estado).into();
    }
    estado[..8].iter().map(|b| format!("{b:02x}")).collect()
}

/// A origem de um pedido: o IP do cliente.
///
/// - Sem proxy de confiança, é o IP do par TCP (`par`) — não se pode forjar.
/// - Com `confiar_proxy` (o `SEIVA_TRUST_FORWARDED_FOR` do seiva, para quando há
///   um ingress ou um túnel à frente), é o ÚLTIMO salto de `X-Forwarded-For`:
///   o que o proxy acrescentou. Os anteriores vieram do cliente, que escreve lá
///   o que quiser — a Cloudflare acrescenta o IP real DEPOIS do cabeçalho que o
///   cliente mandou (medido pelo túnel). Se o último não for um IP válido, volta
///   ao par; nunca se recua para os anteriores.
///
/// Um IPv4 dentro de IPv6 (`::ffff:10.0.0.1`) sai na forma IPv4.
#[must_use]
pub fn origem_do_pedido(xff: Option<&str>, confiar_proxy: bool, par: Option<IpAddr>) -> String {
    if confiar_proxy {
        let ultimo = xff
            .and_then(|v| v.rsplit(',').next())
            .and_then(|s| s.trim().parse::<IpAddr>().ok());
        if let Some(ip) = ultimo {
            return ip.to_canonical().to_string();
        }
    }
    par.map_or_else(
        || DESCONHECIDA.to_owned(),
        |ip| ip.to_canonical().to_string(),
    )
}

/// O cabeçalho com que a fila da plateia diz ao trabalhador de quem é o pedido
/// que despacha: o pedido chega do painel, mas a origem é o IP de quem tocou.
pub const CABECALHO_ORIGEM: &str = "x-origem-plateia";

/// A origem que o painel reencaminha em [`CABECALHO_ORIGEM`], aceite só quando
/// o par TCP é interno: loopback (o modo `tudo`) ou rede privada (outro pod do
/// cluster). Um pedido de fora não consegue assim fingir outra origem. Fora
/// disso, ou sem um IP válido no cabeçalho, `None`.
#[must_use]
pub fn origem_reencaminhada(cabecalho: Option<&str>, par: Option<IpAddr>) -> Option<String> {
    let interno = match par?.to_canonical() {
        IpAddr::V4(a) => a.is_loopback() || a.is_private() || a.is_link_local(),
        IpAddr::V6(a) => {
            let s = a.segments()[0];
            a.is_loopback() || (s & 0xfe00) == 0xfc00 || (s & 0xffc0) == 0xfe80
        }
    };
    if !interno {
        return None;
    }
    let ip: IpAddr = cabecalho?.trim().parse().ok()?;
    Some(ip.to_canonical().to_string())
}

/// A resposta de `GET /api/v1/pedido`: quem serviu, a quem, e quanto custou.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct RespostaPedido {
    /// O pod que serviu o pedido.
    pub pod: String,
    /// A origem, já limpa.
    pub origem: String,
    /// O custo aplicado (milhares de rondas SHA-256).
    pub custo: u32,
    /// O tempo no servidor, fila incluída, em ms.
    pub ms: f64,
    /// O resumo final do trabalho (prova de que foi feito).
    pub resumo: String,
}

/// O que uma origem fez numa janela: pedidos e a soma das durações.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Soma {
    /// Pedidos servidos.
    pub n: u64,
    /// Soma das durações no servidor, em ms.
    pub soma_ms: f64,
}

impl Soma {
    fn juntar(&mut self, outra: Soma) {
        self.n += outra.n;
        self.soma_ms += outra.soma_ms;
    }
}

/// A contagem de um trabalhador entre dois relatos.
#[derive(Debug, Default)]
pub struct Contador {
    janela: Mutex<HashMap<String, Soma>>,
    em_curso: AtomicU32,
}

/// Mantém um pedido contado em [`Contador::em_curso`] enquanto vive.
pub struct EmCurso<'a>(&'a AtomicU32);

impl Drop for EmCurso<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

impl Contador {
    /// Um contador vazio.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Marca um pedido como em curso até o guarda cair.
    pub fn entrar(&self) -> EmCurso<'_> {
        self.em_curso.fetch_add(1, Ordering::Relaxed);
        EmCurso(&self.em_curso)
    }

    /// Pedidos a ser servidos agora.
    #[must_use]
    pub fn em_curso(&self) -> u32 {
        self.em_curso.load(Ordering::Relaxed)
    }

    /// Conta um pedido servido.
    pub fn registar(&self, origem: &str, ms: f64) {
        self.juntar(origem, Soma { n: 1, soma_ms: ms });
    }

    /// Junta uma soma a uma origem — também o caminho por onde um relato que não
    /// chegou ao painel volta à janela seguinte, sem perder pedidos.
    pub fn juntar(&self, origem: &str, soma: Soma) {
        let mut janela = self.janela.lock().unwrap_or_else(|e| e.into_inner());
        let chave = if janela.contains_key(origem) || janela.len() < MAX_ORIGENS {
            origem
        } else {
            OUTRAS
        };
        janela.entry(chave.to_owned()).or_default().juntar(soma);
    }

    /// Esvazia a janela e devolve o que lá estava, por origem.
    pub fn esvaziar(&self) -> HashMap<String, Soma> {
        std::mem::take(&mut *self.janela.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn o_trabalho_e_determinista_e_depende_do_custo() {
        assert_eq!(trabalhar("viana", 1), trabalhar("viana", 1));
        assert_ne!(trabalhar("viana", 1), trabalhar("viana", 2));
        assert_ne!(trabalhar("viana", 1), trabalhar("cazenga", 1));
        assert_eq!(trabalhar("viana", 0).len(), 16);
    }

    #[test]
    fn a_origem_e_o_ip_do_par_sem_proxy() {
        let par: IpAddr = "10.244.0.7".parse().unwrap();
        // Sem confiar no proxy, o X-Forwarded-For é ignorado: não se forja.
        assert_eq!(
            origem_do_pedido(Some("1.2.3.4"), false, Some(par)),
            "10.244.0.7"
        );
        assert_eq!(origem_do_pedido(None, false, None), DESCONHECIDA);
    }

    #[test]
    fn com_proxy_vale_o_salto_que_o_proxy_acrescentou() {
        let par: IpAddr = "10.244.0.7".parse().unwrap();
        // Um só salto: o caso normal (o túnel com um cliente honesto).
        assert_eq!(
            origem_do_pedido(Some("102.130.1.9"), true, Some(par)),
            "102.130.1.9"
        );
        // O cliente forjou o cabeçalho; o proxy acrescentou o IP real no fim.
        assert_eq!(
            origem_do_pedido(Some("41.70.130.9, 102.130.1.9"), true, Some(par)),
            "102.130.1.9"
        );
        // O último não é um IP: volta ao par, sem aceitar o forjado de antes.
        assert_eq!(
            origem_do_pedido(Some("41.70.130.9, lixo"), true, Some(par)),
            "10.244.0.7"
        );
        assert_eq!(
            origem_do_pedido(Some("<script>"), true, Some(par)),
            "10.244.0.7"
        );
        assert_eq!(origem_do_pedido(None, true, Some(par)), "10.244.0.7");
    }

    #[test]
    fn a_origem_reencaminhada_so_vale_de_um_vizinho_interno() {
        let ip = |s: &str| Some(s.parse::<IpAddr>().unwrap());
        let cab = Some("41.63.1.9");
        assert_eq!(origem_reencaminhada(cab, ip("127.0.0.1")).as_deref(), cab);
        assert_eq!(origem_reencaminhada(cab, ip("10.244.0.5")).as_deref(), cab);
        assert_eq!(
            origem_reencaminhada(cab, ip("::ffff:10.244.0.5")).as_deref(),
            cab
        );
        assert_eq!(origem_reencaminhada(cab, ip("fd00::1")).as_deref(), cab);
        assert_eq!(origem_reencaminhada(cab, ip("41.63.7.7")), None, "de fora");
        assert_eq!(origem_reencaminhada(cab, None), None, "sem par");
        assert_eq!(origem_reencaminhada(None, ip("127.0.0.1")), None);
        assert_eq!(origem_reencaminhada(Some("lixo"), ip("127.0.0.1")), None);
        assert_eq!(
            origem_reencaminhada(Some(" ::ffff:41.63.1.9 "), ip("127.0.0.1")).as_deref(),
            cab
        );
    }

    #[test]
    fn ipv4_dentro_de_ipv6_sai_em_ipv4() {
        let par: IpAddr = "::ffff:127.0.0.3".parse().unwrap();
        assert_eq!(origem_do_pedido(None, false, Some(par)), "127.0.0.3");
    }

    #[test]
    fn a_janela_esvazia_e_soma() {
        let c = Contador::new();
        c.registar("viana", 2.0);
        c.registar("viana", 4.0);
        c.registar("maianga", 1.0);
        let j = c.esvaziar();
        assert_eq!(j["viana"], Soma { n: 2, soma_ms: 6.0 });
        assert_eq!(j["maianga"].n, 1);
        assert!(c.esvaziar().is_empty());
    }

    #[test]
    fn origens_a_mais_caem_em_outras() {
        let c = Contador::new();
        for i in 0..MAX_ORIGENS + 10 {
            c.registar(&format!("o{i}"), 1.0);
        }
        let j = c.esvaziar();
        assert_eq!(j.len(), MAX_ORIGENS + 1);
        assert_eq!(j[OUTRAS].n, 10);
    }

    #[test]
    fn em_curso_desce_quando_o_guarda_cai() {
        let c = Contador::new();
        {
            let _a = c.entrar();
            let _b = c.entrar();
            assert_eq!(c.em_curso(), 2);
        }
        assert_eq!(c.em_curso(), 0);
    }
}
