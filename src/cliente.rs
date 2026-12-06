//! O ciclo de um pod `cliente`: de meio em meio segundo entrega ao painel o que
//! disparou e recebe o plano seguinte (a fatia da taxa que lhe cabe).
//!
//! O cliente não decide nada: se o painel não responde, PÁRA de disparar — um
//! gerador órfão a martelar o cluster sem ninguém a ver é o pior resultado
//! possível numa demonstração.

use std::sync::Arc;
use std::time::Duration;

use serde_json::json;
use tokio::sync::watch;

use crate::gerador::{Motor, Plano};

/// De quanto em quanto tempo o cliente fala com o painel.
pub const INTERVALO: Duration = Duration::from_millis(500);

/// Segue o painel em `painel_url` até `parar`.
pub async fn seguir(
    motor: Arc<Motor>,
    painel_url: String,
    nome: String,
    ip: Option<String>,
    mut parar: watch::Receiver<bool>,
) {
    let url = format!("{painel_url}/api/v1/cliente");
    let http = match reqwest::Client::builder()
        .timeout(Duration::from_secs(1))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            tracing::error!(error = %e, "não consegui criar o cliente HTTP");
            return;
        }
    };
    let mut tique = tokio::time::interval(INTERVALO);
    tique.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    let mut falhas = 0u32;
    loop {
        tokio::select! {
            _ = tique.tick() => {}
            _ = parar.wait_for(|p| *p) => {
                motor.planear(Plano::parado());
                return;
            }
        }
        let corpo =
            json!({ "nome": nome, "ip": ip.as_deref().unwrap_or(""), "amostra": motor.amostra() });
        let plano = match http.post(&url).json(&corpo).send().await {
            Ok(r) if r.status().is_success() => r.json::<Plano>().await.ok(),
            _ => None,
        };
        match plano {
            Some(p) => {
                if falhas > 0 {
                    tracing::info!(falhas, "o painel voltou a responder");
                }
                falhas = 0;
                motor.planear(p);
            }
            None => {
                if falhas == 0 {
                    tracing::warn!(%url, "o painel não responde; paro de disparar");
                }
                falhas += 1;
                motor.planear(Plano::parado());
            }
        }
    }
}
