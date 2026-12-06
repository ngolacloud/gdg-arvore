//! gdg-arvore — a árvore de pedidos.
//!
//! Uma app para explorar a carga de um contentor num cluster Kubernetes e o
//! efeito de o escalar horizontalmente. O mesmo binário corre em quatro modos
//! ([`config::Modo`]):
//!
//! - **trabalhador** — responde a `GET /api/v1/pedido` gastando CPU de propósito
//!   ([`trabalho`]) e relata ao painel, quatro vezes por segundo, quantos pedidos
//!   serviu por origem e quanto CPU gastou ([`relato`], [`recursos`]);
//! - **painel** — junta os relatos de todos os pods ([`painel`]), guarda a carga
//!   pedida pelo operador ([`gerador`]) e serve a página dxjs ([`web`]) que
//!   desenha a árvore em tempo real por SSE;
//! - **cliente** — dispara pedidos com o IP do seu pod, à taxa que o painel lhe
//!   dá ([`cliente`]); cada pod do StatefulSet `cliente` é um ramo da árvore;
//! - **tudo** — trabalhador e painel no mesmo processo, para correr na máquina
//!   sem cluster; a carga sai de vários endereços de loopback.
//!
//! A plateia entra pelo QR code: a página `/plateia` tem um botão que dispara
//! um número sorteado de toques. O painel admite-os até um tecto, guarda-os
//! numa fila e despacha-os aos trabalhadores ao ritmo que eles aguentam
//! ([`entrada`]); sabe de que aparelho e de que operadora vêm ([`plateia`]).
//!
//! **A origem de um pedido é o IP do cliente** ([`trabalho::origem_do_pedido`]).
//!
//! # A direcção das dependências (verificada por `tests/arquitectura.rs`)
//!
//! O núcleo (`trabalho`, `recursos`) não conhece HTTP nem o seiva: é lógica
//! pura, testável sem porta nem relógio. O transporte (`httpapi`) e a
//! composição (`main.rs`) são os únicos que montam rotas e servem.

pub mod cliente;
pub mod config;
pub mod entrada;
pub mod gerador;
pub mod httpapi;
pub mod painel;
pub mod plateia;
pub mod recursos;
pub mod relato;
pub mod trabalho;
pub mod web;

/// Milissegundos desde a época Unix, para carimbar relatos e quadros.
#[must_use]
pub fn agora_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}
