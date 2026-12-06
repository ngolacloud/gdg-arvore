//! O relato: o que um trabalhador conta ao painel quatro vezes por segundo, e o
//! ciclo que o envia.
//!
//! O trabalhador EMPURRA para o painel (em vez de o painel perguntar a cada pod)
//! porque assim o painel não precisa de descobrir pods: um pod novo começa a
//! relatar e aparece na árvore; um pod que morre deixa de relatar e murcha. É o
//! que torna a escala horizontal visível sem tocar na API do Kubernetes.

use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::sync::watch;

use crate::recursos::{self, Recursos};
use crate::trabalho::{Contador, Soma};

/// De quanto em quanto tempo o trabalhador relata.
pub const INTERVALO: Duration = Duration::from_millis(250);

/// O que uma origem fez desde o relato anterior.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PorOrigem {
    /// O nome da origem.
    pub origem: String,
    /// Pedidos servidos.
    pub n: u64,
    /// Soma das durações no servidor, em ms.
    pub soma_ms: f64,
}

/// Um relato de um trabalhador.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Relato {
    /// O nome do pod.
    pub pod: String,
    /// Quando o processo arrancou (ms Unix) — a idade do pod.
    pub arranque_ms: u64,
    /// Pedidos a ser servidos no momento do relato.
    pub em_curso: u32,
    /// O pod recebeu SIGTERM e está a drenar.
    pub a_drenar: bool,
    /// Os pedidos desde o relato anterior, por origem.
    pub por_origem: Vec<PorOrigem>,
    /// Os recursos do processo (cumulativos).
    pub recursos: Recursos,
}

/// O estado de um trabalhador que o ciclo de relato lê.
pub struct Fonte {
    /// O nome do pod.
    pub pod: String,
    /// Quando arrancou (ms Unix).
    pub arranque_ms: u64,
    /// A contagem dos pedidos.
    pub contador: Arc<Contador>,
}

impl Fonte {
    /// Monta um relato, esvaziando a janela do contador.
    #[must_use]
    pub fn relato(&self, a_drenar: bool, recursos: Recursos) -> Relato {
        let mut por_origem: Vec<PorOrigem> = self
            .contador
            .esvaziar()
            .into_iter()
            .map(|(origem, s)| PorOrigem {
                origem,
                n: s.n,
                soma_ms: s.soma_ms,
            })
            .collect();
        por_origem.sort_by(|a, b| a.origem.cmp(&b.origem));
        Relato {
            pod: self.pod.clone(),
            arranque_ms: self.arranque_ms,
            em_curso: self.contador.em_curso(),
            a_drenar,
            por_origem,
            recursos,
        }
    }

    /// Devolve à janela um relato que não chegou ao painel, para os pedidos dele
    /// entrarem no relato seguinte em vez de se perderem.
    pub fn devolver(&self, relato: Relato) {
        for o in relato.por_origem {
            self.contador.juntar(
                &o.origem,
                Soma {
                    n: o.n,
                    soma_ms: o.soma_ms,
                },
            );
        }
    }
}

/// Relata ao painel em `base_url` até `parar` ficar `true`, e manda um último
/// relato depois disso. `a_drenar` diz quando o pod está a drenar.
pub async fn relatar(
    fonte: Fonte,
    base_url: String,
    a_drenar: impl Fn() -> bool + Send + 'static,
    mut parar: watch::Receiver<bool>,
) {
    let url = format!("{base_url}/api/v1/relato");
    let cliente = match reqwest::Client::builder()
        .timeout(Duration::from_secs(1))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            tracing::error!(error = %e, "não consegui criar o cliente HTTP do relato");
            return;
        }
    };
    // O primeiro tique só depois de um intervalo: o servidor (que no modo `tudo` é
    // também o painel) ainda está a fazer bind quando esta tarefa arranca.
    let mut tique = tokio::time::interval_at(tokio::time::Instant::now() + INTERVALO, INTERVALO);
    tique.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    let mut falhas_seguidas = 0u32;
    loop {
        let acabou = tokio::select! {
            _ = tique.tick() => false,
            _ = parar.wait_for(|p| *p) => true,
        };
        let relato = fonte.relato(a_drenar() || acabou, recursos::ler());
        match cliente.post(&url).json(&relato).send().await {
            Ok(r) if r.status().is_success() => {
                if falhas_seguidas > 0 {
                    tracing::info!(falhas = falhas_seguidas, "o painel voltou a responder");
                }
                falhas_seguidas = 0;
            }
            resultado => {
                if falhas_seguidas == 0 {
                    match resultado {
                        Ok(r) => {
                            tracing::warn!(status = %r.status(), %url, "o painel recusou o relato")
                        }
                        Err(e) => tracing::warn!(error = %e, %url, "o painel não responde"),
                    }
                }
                falhas_seguidas += 1;
                fonte.devolver(relato);
            }
        }
        if acabou {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fonte() -> Fonte {
        Fonte {
            pod: "arvore-1".into(),
            arranque_ms: 1,
            contador: Arc::new(Contador::new()),
        }
    }

    #[test]
    fn o_relato_esvazia_e_ordena() {
        let f = fonte();
        f.contador.registar("viana", 1.0);
        f.contador.registar("cazenga", 3.0);
        let r = f.relato(false, Recursos::default());
        let nomes: Vec<_> = r.por_origem.iter().map(|o| o.origem.as_str()).collect();
        assert_eq!(nomes, ["cazenga", "viana"]);
        assert!(f.relato(false, Recursos::default()).por_origem.is_empty());
    }

    #[test]
    fn um_relato_devolvido_entra_no_seguinte() {
        let f = fonte();
        f.contador.registar("viana", 1.0);
        let perdido = f.relato(false, Recursos::default());
        f.contador.registar("viana", 2.0);
        f.devolver(perdido);
        let r = f.relato(false, Recursos::default());
        assert_eq!(r.por_origem.len(), 1);
        assert_eq!(r.por_origem[0].n, 2);
        assert!((r.por_origem[0].soma_ms - 3.0).abs() < 1e-9);
    }

    #[test]
    fn o_relato_viaja_em_json() {
        let f = fonte();
        f.contador.registar("maianga", 1.5);
        let r = f.relato(true, Recursos::default());
        let ida: Relato = serde_json::from_str(&serde_json::to_string(&r).unwrap()).unwrap();
        assert_eq!(ida, r);
    }
}
