//! As rotas HTTP. O `main.rs` monta-as dentro de
//! `seiva_http::router_with_modules`, que lhes põe à volta as camadas do seiva
//! (request-id, cabeçalhos de segurança, limite de corpo, timeout).
//!
//! Trabalhador:
//! - `GET /api/v1/pedido?custo=20` — gasta CPU e diz que pod serviu. A origem
//!   do pedido é o IP do cliente (ver [`trabalho::origem_do_pedido`]).
//!
//! Painel:
//! - `POST /api/v1/relato` — um trabalhador relata;
//! - `GET /api/v1/eventos` — SSE: um `inicio` com a árvore toda, depois um
//!   `quadro` a cada 500 ms;
//! - `GET|PUT /api/v1/carga`, `POST /api/v1/carga/rajada` — a carga pedida;
//! - `POST /api/v1/cliente` — um pod `cliente` entrega a amostra e recebe a
//!   taxa que lhe cabe;
//! - `POST /api/v1/arvore/limpar` — recomeçar a árvore;
//! - `POST /api/v1/toque` — um toque da plateia: 202 (na fila), 429 (acima do
//!   tecto) ou 503 (fila cheia). Ver [`crate::entrada`];
//! - `GET /api/v1/eu` — o que o painel vê de quem pergunta (IP, operadora,
//!   aparelho), para a página da plateia o mostrar;
//! - `GET|POST /api/v1/espectaculo` — a fase do palco; mudá-la pede a chave;
//! - `GET /api/v1/qr.svg?texto=…` — o QR code de um URL;
//! - `/`, `/plateia`, `/app.js`, … — as páginas.
//!
//! Com `CHAVE_PAINEL` definida, as rotas que MUDAM o gerador ou a árvore pedem o
//! cabeçalho `X-Chave` (a página lê-a de `?chave=` no endereço). Sem ela, quem
//! chega ao painel manda na carga — chega para um cluster local de palestra, não
//! para um painel exposto na Internet.

use std::convert::Infallible;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Query, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{Stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::sync::broadcast::error::RecvError;
use tokio::sync::{watch, Semaphore};

use crate::entrada::{Recusa, Toque};
use crate::gerador::{Amostra, Carga, MAX_ORIGENS, RAJADA_MAX, TAXA_MAX};
use crate::painel::Painel;
use crate::plateia::{self, Fase};
use crate::relato::Relato;
use crate::trabalho::{self, Contador, RespostaPedido};
use crate::web;

// ---------------------------------------------------------------- trabalhador

/// O que as rotas do trabalhador partilham.
pub struct EstadoTrabalhador {
    /// O nome deste pod.
    pub pod: String,
    /// A contagem que o relato esvazia.
    pub contador: Arc<Contador>,
    /// O custo de um pedido sem `?custo=`.
    pub custo_padrao: u32,
    /// O tecto do `?custo=`.
    pub custo_max: u32,
    /// Quantos pedidos gastam CPU ao mesmo tempo; os restantes esperam na fila.
    pub vagas: Arc<Semaphore>,
    /// Ler a origem do `X-Forwarded-For` (o `SEIVA_TRUST_FORWARDED_FOR` do
    /// seiva): só atrás de um ingress ou túnel de confiança.
    pub confiar_proxy: bool,
}

impl EstadoTrabalhador {
    /// As vagas por omissão: o dobro dos núcleos que o processo pode usar. O Rust
    /// lê o `cpu.max` do cgroup, logo num pod com `limits.cpu: 250m` isto dá 2.
    #[must_use]
    pub fn vagas_por_omissao() -> usize {
        std::thread::available_parallelism().map_or(2, |n| n.get() * 2)
    }
}

/// Os parâmetros de `GET /api/v1/pedido`.
#[derive(Debug, Deserialize)]
pub struct PedidoQuery {
    /// O custo (milhares de rondas SHA-256).
    pub custo: Option<u32>,
}

/// As rotas do trabalhador.
pub fn rotas_trabalhador(estado: Arc<EstadoTrabalhador>) -> Router {
    Router::new()
        .route("/api/v1/pedido", get(pedido))
        .with_state(estado)
}

async fn pedido(
    State(t): State<Arc<EstadoTrabalhador>>,
    pedido: Request,
) -> Result<Json<RespostaPedido>, StatusCode> {
    let _em_curso = t.contador.entrar();
    let inicio = Instant::now();
    let q = Query::<PedidoQuery>::try_from_uri(pedido.uri())
        .map_err(|_| StatusCode::BAD_REQUEST)?
        .0;
    // O par TCP vem do seiva (`into_make_service_with_connect_info`); um teste que
    // chama o router directamente não o tem, e a origem fica `desconhecida`.
    let par = pedido
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|c| c.0.ip());
    let xff = pedido
        .headers()
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok());
    // Um pedido da fila da plateia traz a origem de quem tocou; só vale vindo de
    // dentro (o painel), nunca de fora.
    let reencaminhada = pedido
        .headers()
        .get(trabalho::CABECALHO_ORIGEM)
        .and_then(|v| v.to_str().ok());
    let origem = trabalho::origem_reencaminhada(reencaminhada, par)
        .unwrap_or_else(|| trabalho::origem_do_pedido(xff, t.confiar_proxy, par));
    let custo = q.custo.unwrap_or(t.custo_padrao).min(t.custo_max);

    // O trabalho é CPU puro: corre no pool de bloqueio, para não prender os
    // threads do runtime — assim as sondas de saúde respondem mesmo com o pod a
    // 100%. O semáforo limita quantos correm ao mesmo tempo; os outros esperam
    // aqui, e essa espera é a fila que se vê na latência.
    let vaga = Arc::clone(&t.vagas)
        .acquire_owned()
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    let o = origem.clone();
    let resumo = tokio::task::spawn_blocking(move || {
        let _vaga = vaga;
        trabalho::trabalhar(&o, custo)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let ms = inicio.elapsed().as_secs_f64() * 1000.0;
    t.contador.registar(&origem, ms);
    Ok(Json(RespostaPedido {
        pod: t.pod.clone(),
        origem,
        custo,
        ms,
        resumo,
    }))
}

// --------------------------------------------------------------------- painel

/// O que as rotas do painel partilham.
pub struct EstadoPainel {
    /// O agregador (com o gerador dentro).
    pub painel: Arc<Painel>,
    /// A chave das rotas que mudam coisas (`CHAVE_PAINEL`), se houver.
    pub chave: Option<String>,
    /// Fica `true` no SIGTERM: fecha os streams SSE para o drain não esperar
    /// por eles.
    pub parar: watch::Receiver<bool>,
    /// Servir a página do disco (`WEB_DIR`).
    pub web_dir: Option<PathBuf>,
    /// Ler o IP de quem toca do `X-Forwarded-For` (atrás de um túnel).
    pub confiar_proxy: bool,
    /// O endereço que o QR code leva (`URL_PUBLICO`), se houver.
    pub url_publico: Option<String>,
}

/// As rotas do painel, página incluída.
pub fn rotas_painel(estado: Arc<EstadoPainel>) -> Router {
    let mut r = Router::new()
        .route("/api/v1/relato", post(relato))
        .route("/api/v1/eventos", get(eventos))
        .route("/api/v1/carga", get(ver_carga).put(definir_carga))
        .route("/api/v1/carga/rajada", post(rajada))
        .route("/api/v1/cliente", post(cliente))
        .route("/api/v1/arvore/limpar", post(limpar))
        .route("/api/v1/toque", post(toque))
        .route("/api/v1/eu", get(eu))
        .route("/api/v1/espectaculo", get(ver_palco).post(mudar_palco))
        .route("/api/v1/qr.svg", get(qr));
    for (caminho, ..) in web::FICHEIROS {
        let dir = estado.web_dir.clone();
        r = r.route(caminho, get(move || web::servir(caminho, dir.clone())));
    }
    r.with_state(estado)
}

fn erro(status: StatusCode, mensagem: impl Into<String>) -> Response {
    (status, Json(json!({ "erro": mensagem.into() }))).into_response()
}

fn autorizar(p: &EstadoPainel, headers: &HeaderMap) -> Result<(), Response> {
    let Some(chave) = &p.chave else {
        return Ok(());
    };
    let dada = headers.get("x-chave").and_then(|v| v.to_str().ok());
    if dada == Some(chave.as_str()) {
        Ok(())
    } else {
        Err(erro(
            StatusCode::UNAUTHORIZED,
            "falta a chave do painel (X-Chave)",
        ))
    }
}

async fn relato(State(p): State<Arc<EstadoPainel>>, Json(r): Json<Relato>) -> StatusCode {
    p.painel.receber(r);
    StatusCode::NO_CONTENT
}

#[derive(Serialize)]
struct Inicio {
    arvore: Vec<crate::painel::Fluxo>,
}

async fn eventos(
    State(p): State<Arc<EstadoPainel>>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let rx = p.painel.subscrever();
    let inicio = serde_json::to_string(&Inicio {
        arvore: p.painel.arvore(),
    })
    .unwrap_or_else(|_| "{\"arvore\":[]}".to_owned());
    let primeiro =
        futures_util::stream::once(
            async move { Ok(Event::default().event("inicio").data(inicio)) },
        );
    let quadros = futures_util::stream::unfold(rx, |mut rx| async move {
        loop {
            match rx.recv().await {
                Ok(json) => return Some((Ok(Event::default().event("quadro").data(&*json)), rx)),
                // Um browser lento perde quadros; o seguinte traz tudo de novo.
                Err(RecvError::Lagged(_)) => continue,
                Err(RecvError::Closed) => return None,
            }
        }
    });
    let mut parar = p.parar.clone();
    let fim = async move {
        let _ = parar.wait_for(|v| *v).await;
    };
    Sse::new(primeiro.chain(quadros).take_until(fim)).keep_alive(KeepAlive::default())
}

async fn ver_carga(State(p): State<Arc<EstadoPainel>>) -> Json<serde_json::Value> {
    let c = p.painel.comando();
    Json(json!({
        "carga": c.carga(),
        "origens_max": p.painel.motor().map_or(MAX_ORIGENS, |m| m.fontes()),
        "embutido": p.painel.motor().is_some(),
        "taxa_max": TAXA_MAX,
        "custo_max": c.custo_max(),
        "rajada_max": RAJADA_MAX,
        "protegido": p.chave.is_some(),
        "url_publico": p.url_publico,
    }))
}

async fn definir_carga(
    State(p): State<Arc<EstadoPainel>>,
    headers: HeaderMap,
    Json(c): Json<Carga>,
) -> Response {
    if let Err(r) = autorizar(&p, &headers) {
        return r;
    }
    match p.painel.comando().definir(c) {
        Ok(c) => {
            tracing::info!(
                ativo = c.ativo,
                taxa = c.taxa,
                custo = c.custo,
                "carga mudou"
            );
            Json(c).into_response()
        }
        Err(m) => erro(StatusCode::UNPROCESSABLE_ENTITY, m),
    }
}

/// O corpo de `POST /api/v1/carga/rajada`.
#[derive(Debug, Deserialize)]
pub struct PedidoRajada {
    /// Multiplica a taxa por isto.
    pub fator: f64,
    /// Durante estes segundos.
    pub segundos: f64,
}

async fn rajada(
    State(p): State<Arc<EstadoPainel>>,
    headers: HeaderMap,
    Json(r): Json<PedidoRajada>,
) -> Response {
    if let Err(resp) = autorizar(&p, &headers) {
        return resp;
    }
    match p.painel.comando().rajada(r.fator, r.segundos) {
        Ok(()) => StatusCode::NO_CONTENT.into_response(),
        Err(m) => erro(StatusCode::UNPROCESSABLE_ENTITY, m),
    }
}

/// O corpo de `POST /api/v1/cliente`.
#[derive(Debug, Deserialize)]
pub struct PedidoCliente {
    /// O nome do pod (`cliente-0`, …): o ordinal decide a fatia.
    pub nome: String,
    /// O IP do pod, para o painel pôr o nome ao lado do IP na árvore.
    #[serde(default)]
    pub ip: String,
    /// O que fez desde a última vez.
    #[serde(default)]
    pub amostra: Amostra,
}

async fn cliente(State(p): State<Arc<EstadoPainel>>, Json(c): Json<PedidoCliente>) -> Response {
    let nome: String = c
        .nome
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || *ch == '-')
        .take(63)
        .collect();
    if nome.is_empty() {
        return erro(StatusCode::UNPROCESSABLE_ENTITY, "nome: vazio");
    }
    let ip =
        c.ip.parse::<std::net::IpAddr>()
            .map(|i| i.to_string())
            .unwrap_or_default();
    Json(p.painel.cliente(nome, ip, c.amostra)).into_response()
}

async fn limpar(State(p): State<Arc<EstadoPainel>>, headers: HeaderMap) -> Response {
    if let Err(r) = autorizar(&p, &headers) {
        return r;
    }
    p.painel.limpar();
    StatusCode::NO_CONTENT.into_response()
}

// -------------------------------------------------------------------- plateia

/// O que o painel sabe de quem fez este pedido: o IP (pelo par ou pelo túnel),
/// o aparelho e o id que a página gerou.
struct Quem {
    ip: String,
    aparelho: String,
    tipo: plateia::Dispositivo,
}

fn quem(p: &EstadoPainel, pedido: &Request) -> Quem {
    let h = pedido.headers();
    let texto = |k: &str| h.get(k).and_then(|v| v.to_str().ok());
    let par = pedido
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|c| c.0.ip());
    let ip = trabalho::origem_do_pedido(texto("x-forwarded-for"), p.confiar_proxy, par);
    let tipo = plateia::dispositivo(
        texto("user-agent").unwrap_or(""),
        texto("sec-ch-ua-mobile"),
        texto("x-toque") == Some("1"),
    );
    let aparelho = texto("x-dispositivo")
        .unwrap_or("")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .take(40)
        .collect();
    Quem { ip, aparelho, tipo }
}

async fn toque(State(p): State<Arc<EstadoPainel>>, pedido: Request) -> Response {
    let q = quem(&p, &pedido);
    let resultado = p.painel.entrada().tocar(Toque {
        ip: &q.ip,
        aparelho: &q.aparelho,
        tipo: q.tipo,
    });
    match resultado {
        Ok(fila) => (StatusCode::ACCEPTED, Json(json!({ "fila": fila }))).into_response(),
        Err(recusa) => {
            let (status, espera, mensagem) = match recusa {
                Recusa::Taxa => (
                    StatusCode::TOO_MANY_REQUESTS,
                    "1",
                    "a sala passou do tecto de toques por segundo",
                ),
                Recusa::Cheia => (StatusCode::SERVICE_UNAVAILABLE, "2", "a fila está cheia"),
            };
            let mut r = erro(status, mensagem);
            r.headers_mut()
                .insert(header::RETRY_AFTER, HeaderValue::from_static(espera));
            r
        }
    }
}

async fn eu(State(p): State<Arc<EstadoPainel>>, pedido: Request) -> Json<serde_json::Value> {
    let q = quem(&p, &pedido);
    let operadora = p.painel.entrada().operadora(&q.ip);
    Json(json!({ "ip": q.ip, "operadora": operadora, "aparelho": q.tipo }))
}

async fn ver_palco(State(p): State<Arc<EstadoPainel>>) -> Json<plateia::Palco> {
    Json(p.painel.entrada().palco())
}

/// O corpo de `POST /api/v1/espectaculo`.
#[derive(Debug, Deserialize)]
pub struct PedidoPalco {
    /// Para que fase saltar (`espera` recomeça).
    pub fase: Fase,
}

async fn mudar_palco(
    State(p): State<Arc<EstadoPainel>>,
    headers: HeaderMap,
    Json(m): Json<PedidoPalco>,
) -> Response {
    if let Err(r) = autorizar(&p, &headers) {
        return r;
    }
    tracing::info!(fase = ?m.fase, "o palco mudou de fase");
    Json(p.painel.entrada().mudar(m.fase)).into_response()
}

/// Os parâmetros de `GET /api/v1/qr.svg`.
#[derive(Debug, Deserialize)]
pub struct PedidoQr {
    /// O texto (um URL).
    pub texto: String,
}

async fn qr(Query(q): Query<PedidoQr>) -> Response {
    match web::qr_svg(&q.texto) {
        Some(svg) => {
            let mut r = svg.into_response();
            r.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("image/svg+xml"),
            );
            r
        }
        None => erro(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("texto: entre 1 e {} caracteres", web::QR_MAX),
        ),
    }
}
