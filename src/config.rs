//! A configuração própria da app, lida do ambiente (12-factor).
//!
//! A porta, o drain e a segurança HTTP vêm do seiva (`SEIVA_*`, `PORT`, lidos por
//! `seiva_server::ServerConfig`); aqui fica só o que é desta app. A leitura recebe
//! uma função `get` em vez de tocar no ambiente do processo, para os testes
//! passarem o seu próprio ambiente sem `set_var`.

use std::path::PathBuf;

/// Em que papel corre o processo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Modo {
    /// Trabalhador + painel no mesmo processo (a máquina, sem cluster).
    Tudo,
    /// Agrega os relatos, gera carga e serve a página (1 réplica no k8s).
    Painel,
    /// Responde aos pedidos e relata ao painel (N réplicas no k8s).
    Trabalhador,
    /// Dispara pedidos com o seu próprio IP, à taxa que o painel lhe dá (um pod
    /// do StatefulSet `cliente` = uma origem na árvore).
    Cliente,
}

impl Modo {
    /// Este modo serve `GET /api/v1/pedido`?
    #[must_use]
    pub fn trabalha(self) -> bool {
        matches!(self, Modo::Tudo | Modo::Trabalhador)
    }

    /// Este modo agrega, guarda a carga pedida e serve a página?
    #[must_use]
    pub fn pinta(self) -> bool {
        matches!(self, Modo::Tudo | Modo::Painel)
    }
}

/// A configuração validada.
#[derive(Debug, Clone)]
pub struct Config {
    /// O papel do processo (`MODO`).
    pub modo: Modo,
    /// O nome deste pod (`POD_NAME`, senão `HOSTNAME`, senão `local`).
    pub pod: String,
    /// O painel, para onde trabalhadores e clientes relatam (`RELATO_URL`, base
    /// sem caminho).
    pub relato_url: Option<String>,
    /// Contra quem se dispara (`ALVO_URL`, base sem caminho): o Service dos
    /// trabalhadores.
    pub alvo_url: Option<String>,
    /// O IP deste pod (`POD_IP`, pela downward API), para o painel pôr o nome do
    /// cliente ao lado do IP na árvore.
    pub pod_ip: Option<String>,
    /// Servir a página deste directório em vez da embutida (`WEB_DIR`) — para
    /// editar o JavaScript e recarregar sem recompilar.
    pub web_dir: Option<PathBuf>,
    /// O custo por omissão de um pedido sem `?custo=` (`CUSTO_PADRAO`, em
    /// milhares de rondas SHA-256).
    pub custo_padrao: u32,
    /// O tecto do `?custo=` aceite (`CUSTO_MAX`), para um cliente não pedir uma
    /// hora de CPU num pedido.
    pub custo_max: u32,
    /// A chave que as rotas que mudam o gerador pedem (`CHAVE_PAINEL`), se houver.
    pub chave: Option<String>,
    /// O endereço que o QR code leva (`URL_PUBLICO`, sem `/plateia`), se não for
    /// o que o browser do painel vê.
    pub url_publico: Option<String>,
    /// A base IP→operadora do iptoasn.com (`ASN_DB`, `.tsv` ou `.tsv.gz`).
    pub asn_db: Option<PathBuf>,
    /// Quantos toques da plateia por segundo o painel aceita
    /// (`PLATEIA_TAXA_MAX`); acima disto responde 429.
    pub plateia_taxa_max: u32,
    /// Quantos toques cabem na fila (`PLATEIA_FILA_MAX`); cheia, responde 503.
    pub plateia_fila_max: u32,
    /// Quantos pedidos da fila estão nos trabalhadores ao mesmo tempo
    /// (`PLATEIA_CONCORRENCIA`).
    pub plateia_concorrencia: u32,
    /// Segundos de árvore antes do Pai Natal (`ESPECTACULO_ARVORE_S`).
    pub arvore_s: u32,
    /// Segundos de Pai Natal antes do obrigado (`ESPECTACULO_PAI_NATAL_S`).
    pub pai_natal_s: u32,
}

/// O custo por omissão: ~2 ms de CPU num portátil com SHA-NI (o painel mostra o
/// valor medido em cada pod).
pub const CUSTO_PADRAO: u32 = 20;
/// O tecto por omissão do `?custo=`.
pub const CUSTO_MAX: u32 = 2_000;
/// Toques por segundo aceites, por omissão.
pub const PLATEIA_TAXA_MAX: u32 = 10_000;
/// O tamanho da fila, por omissão: 20 s a 10 000/s.
pub const PLATEIA_FILA_MAX: u32 = 200_000;
/// Pedidos da fila em voo, por omissão.
pub const PLATEIA_CONCORRENCIA: u32 = 64;

/// Lê e valida a configuração. `porta` é a porta onde este processo escuta (a
/// do seiva): no modo `tudo` o relato e o alvo apontam para o próprio processo.
///
/// # Errors
///
/// Devolve todos os problemas juntos, um por variável mal escrita.
pub fn load(get: impl Fn(&str) -> Option<String>, porta: u16) -> Result<Config, Vec<String>> {
    let val = |k: &str| {
        get(k)
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
    };
    let mut problemas = Vec::new();

    let modo = match val("MODO").as_deref() {
        None | Some("tudo") => Modo::Tudo,
        Some("painel") => Modo::Painel,
        Some("trabalhador") => Modo::Trabalhador,
        Some("cliente") => Modo::Cliente,
        Some(outro) => {
            problemas.push(format!(
                "MODO={outro}: use tudo, painel, trabalhador ou cliente"
            ));
            Modo::Tudo
        }
    };

    let pod = val("POD_NAME")
        .or_else(|| val("HOSTNAME"))
        .unwrap_or_else(|| "local".to_owned());

    let proprio = format!("http://127.0.0.1:{porta}");
    let url = |k: &str, problemas: &mut Vec<String>| -> Option<String> {
        let v = val(k)?;
        if v.starts_with("http://") || v.starts_with("https://") {
            Some(v.trim_end_matches('/').to_owned())
        } else {
            problemas.push(format!("{k}={v}: tem de começar por http:// ou https://"));
            None
        }
    };
    let mut relato_url = url("RELATO_URL", &mut problemas);
    let mut alvo_url = url("ALVO_URL", &mut problemas);
    if modo == Modo::Tudo {
        relato_url.get_or_insert_with(|| proprio.clone());
        alvo_url.get_or_insert_with(|| proprio.clone());
    }
    if matches!(modo, Modo::Trabalhador | Modo::Cliente) && relato_url.is_none() {
        problemas.push("RELATO_URL: este modo precisa de saber onde está o painel".into());
    }
    if matches!(modo, Modo::Cliente | Modo::Painel) && alvo_url.is_none() {
        problemas.push("ALVO_URL: este modo precisa do Service dos trabalhadores".into());
    }
    let url_publico = url("URL_PUBLICO", &mut problemas);

    let numero = |k: &str, padrao: u32, problemas: &mut Vec<String>| -> u32 {
        match val(k) {
            None => padrao,
            Some(v) => v.parse().unwrap_or_else(|_| {
                problemas.push(format!("{k}={v}: não é um número inteiro"));
                padrao
            }),
        }
    };
    let custo_padrao = numero("CUSTO_PADRAO", CUSTO_PADRAO, &mut problemas);
    let custo_max = numero("CUSTO_MAX", CUSTO_MAX, &mut problemas);
    let mut entre = |k: &str, padrao: u32, min: u32, max: u32| -> u32 {
        let v = numero(k, padrao, &mut problemas);
        if (min..=max).contains(&v) {
            v
        } else {
            problemas.push(format!("{k}={v}: tem de estar entre {min} e {max}"));
            padrao
        }
    };
    let plateia_taxa_max = entre("PLATEIA_TAXA_MAX", PLATEIA_TAXA_MAX, 1, 100_000);
    let plateia_fila_max = entre("PLATEIA_FILA_MAX", PLATEIA_FILA_MAX, 1, 2_000_000);
    let plateia_concorrencia = entre("PLATEIA_CONCORRENCIA", PLATEIA_CONCORRENCIA, 1, 1_024);
    let arvore_s = entre("ESPECTACULO_ARVORE_S", 120, 5, 3_600);
    let pai_natal_s = entre("ESPECTACULO_PAI_NATAL_S", 30, 5, 600);

    if problemas.is_empty() {
        Ok(Config {
            modo,
            pod,
            relato_url,
            alvo_url,
            pod_ip: val("POD_IP"),
            web_dir: val("WEB_DIR").map(PathBuf::from),
            custo_padrao: custo_padrao.min(custo_max),
            custo_max,
            chave: val("CHAVE_PAINEL"),
            url_publico,
            asn_db: val("ASN_DB").map(PathBuf::from),
            plateia_taxa_max,
            plateia_fila_max,
            plateia_concorrencia,
            arvore_s,
            pai_natal_s,
        })
    } else {
        Err(problemas)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env<'a>(pares: &'a [(&'a str, &'a str)]) -> impl Fn(&str) -> Option<String> + 'a {
        move |k| {
            pares
                .iter()
                .find(|(n, _)| *n == k)
                .map(|(_, v)| (*v).to_owned())
        }
    }

    #[test]
    fn sem_nada_corre_tudo_contra_si_proprio() {
        let c = load(env(&[]), 8001).unwrap();
        assert_eq!(c.modo, Modo::Tudo);
        assert_eq!(c.pod, "local");
        assert_eq!(c.relato_url.as_deref(), Some("http://127.0.0.1:8001"));
        assert_eq!(c.alvo_url.as_deref(), Some("http://127.0.0.1:8001"));
    }

    #[test]
    fn trabalhador_sem_painel_recusa_o_arranque() {
        let e = load(env(&[("MODO", "trabalhador")]), 8000).unwrap_err();
        assert!(e.iter().any(|p| p.starts_with("RELATO_URL")), "{e:?}");
    }

    #[test]
    fn cliente_precisa_do_painel_e_do_alvo() {
        let e = load(env(&[("MODO", "cliente")]), 8000).unwrap_err();
        assert_eq!(e.len(), 2, "{e:?}");
    }

    #[test]
    fn junta_todos_os_problemas() {
        let e = load(env(&[("MODO", "jardim"), ("CUSTO_MAX", "muito")]), 8000).unwrap_err();
        assert_eq!(e.len(), 2, "{e:?}");
    }

    #[test]
    fn pod_name_ganha_ao_hostname_e_a_barra_final_cai() {
        let c = load(
            env(&[
                ("MODO", "trabalhador"),
                ("POD_NAME", "arvore-abc"),
                ("HOSTNAME", "outro"),
                ("RELATO_URL", "http://painel:8000/"),
            ]),
            8000,
        )
        .unwrap();
        assert_eq!(c.pod, "arvore-abc");
        assert_eq!(c.relato_url.as_deref(), Some("http://painel:8000"));
    }

    #[test]
    fn o_painel_precisa_do_alvo_para_despachar_a_fila() {
        let e = load(
            env(&[("MODO", "painel"), ("RELATO_URL", "http://x:1")]),
            8000,
        )
        .unwrap_err();
        assert!(e.iter().any(|p| p.starts_with("ALVO_URL")), "{e:?}");
    }

    #[test]
    fn os_tectos_da_plateia_tem_limites() {
        let c = load(env(&[]), 8000).unwrap();
        assert_eq!(c.plateia_taxa_max, PLATEIA_TAXA_MAX);
        assert_eq!(c.arvore_s, 120);
        let e = load(
            env(&[("PLATEIA_CONCORRENCIA", "0"), ("ESPECTACULO_ARVORE_S", "1")]),
            8000,
        )
        .unwrap_err();
        assert_eq!(e.len(), 2, "{e:?}");
    }
}
