//! A API HTTP, montada como o `main.rs` a monta: as rotas da app DENTRO das
//! camadas do seiva (`router_with_modules`). Sem porta nem rede: `oneshot`.

use std::net::SocketAddr;
use std::sync::Arc;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use axum::Router;
use gdg_arvore::entrada::{Entrada, Tectos};
use gdg_arvore::gerador::{Comando, Plano};
use gdg_arvore::httpapi::{self, EstadoPainel, EstadoTrabalhador};
use gdg_arvore::painel::Painel;
use gdg_arvore::trabalho::{Contador, RespostaPedido};
use http_body_util::BodyExt;
use seiva_http::{AuthConfig, Health, HttpSecurity};
use serde_json::{json, Value};
use tokio::sync::{watch, Semaphore};
use tower::ServiceExt;

struct App {
    router: Router,
    contador: Arc<Contador>,
    painel: Arc<Painel>,
    _parar: watch::Sender<bool>,
}

fn app(confiar_proxy: bool, chave: Option<&str>) -> App {
    let contador = Arc::new(Contador::new());
    let entrada = Arc::new(Entrada::new(
        "http://127.0.0.1:1".into(),
        Tectos {
            taxa_max: 3,
            fila_max: 2,
            concorrencia: 1,
            arvore_s: 120,
            pai_natal_s: 30,
        },
    ));
    let painel = Arc::new(Painel::new(Arc::new(Comando::new(100)), None, entrada));
    let (parar_tx, parar_rx) = watch::channel(false);
    let rotas = httpapi::rotas_trabalhador(Arc::new(EstadoTrabalhador {
        pod: "arvore-abc-x1".into(),
        contador: Arc::clone(&contador),
        custo_padrao: 1,
        custo_max: 5,
        vagas: Arc::new(Semaphore::new(2)),
        confiar_proxy,
    }))
    .merge(httpapi::rotas_painel(Arc::new(EstadoPainel {
        painel: Arc::clone(&painel),
        chave: chave.map(str::to_owned),
        parar: parar_rx,
        web_dir: None,
        confiar_proxy,
        url_publico: Some("https://gdg.exemplo/".into()),
    })));
    let seguranca = HttpSecurity {
        rate_limit: None,
        ..HttpSecurity::default()
    };
    let health = Health::starting();
    health.set_ready();
    App {
        router: seiva_http::router_with_modules(health, &seguranca, AuthConfig::none(), rotas),
        contador,
        painel,
        _parar: parar_tx,
    }
}

fn get(uri: &str) -> Request<Body> {
    Request::get(uri).body(Body::empty()).unwrap()
}

fn de(ip: &str, mut r: Request<Body>) -> Request<Body> {
    let par: SocketAddr = format!("{ip}:40000").parse().unwrap();
    r.extensions_mut().insert(ConnectInfo(par));
    r
}

fn json_req(metodo: &str, uri: &str, corpo: Value) -> Request<Body> {
    Request::builder()
        .method(metodo)
        .uri(uri)
        .header("content-type", "application/json")
        .body(Body::from(corpo.to_string()))
        .unwrap()
}

async fn corpo(r: axum::response::Response) -> Vec<u8> {
    r.into_body().collect().await.unwrap().to_bytes().to_vec()
}

#[tokio::test]
async fn a_origem_do_pedido_e_o_ip_do_par() {
    let a = app(false, None);
    let r = a
        .router
        .clone()
        .oneshot(de("10.244.0.9", get("/api/v1/pedido?custo=1")))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    // As camadas do seiva estão à volta da rota da app.
    assert!(r.headers().contains_key("x-request-id"));
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(resposta.pod, "arvore-abc-x1");
    assert_eq!(resposta.origem, "10.244.0.9");
    assert_eq!(a.contador.esvaziar()["10.244.0.9"].n, 1);
}

#[tokio::test]
async fn sem_proxy_de_confianca_o_x_forwarded_for_nao_conta() {
    let a = app(false, None);
    let mut pedido = get("/api/v1/pedido?custo=1");
    pedido
        .headers_mut()
        .insert("x-forwarded-for", "41.63.1.9".parse().unwrap());
    let r = a.router.oneshot(de("10.0.0.1", pedido)).await.unwrap();
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(resposta.origem, "10.0.0.1");
}

#[tokio::test]
async fn com_proxy_de_confianca_vale_o_cliente_real() {
    let a = app(true, None);
    let mut pedido = get("/api/v1/pedido?custo=1");
    // O cliente mandou um X-Forwarded-For forjado; o proxy acrescentou o real.
    pedido
        .headers_mut()
        .insert("x-forwarded-for", "8.8.8.8, 41.63.1.9".parse().unwrap());
    let r = a.router.oneshot(de("10.0.0.1", pedido)).await.unwrap();
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(resposta.origem, "41.63.1.9");
}

#[tokio::test]
async fn o_custo_tem_tecto_e_um_custo_invalido_e_400() {
    let a = app(false, None);
    let r = a
        .router
        .clone()
        .oneshot(get("/api/v1/pedido?custo=999"))
        .await
        .unwrap();
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(resposta.custo, 5);
    let r = a
        .router
        .oneshot(get("/api/v1/pedido?custo=muito"))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_pagina_leva_um_csp_estrito() {
    let a = app(false, None);
    let r = a.router.clone().oneshot(get("/")).await.unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    let csp = r.headers()["content-security-policy"].to_str().unwrap();
    assert!(csp.contains("script-src 'self'"), "{csp}");
    assert!(!csp.contains("unsafe"), "{csp}");
    let r = a.router.oneshot(get("/vendor/dxjs.js")).await.unwrap();
    assert!(r.headers()["content-type"]
        .to_str()
        .unwrap()
        .starts_with("text/javascript"));
}

#[tokio::test]
async fn a_carga_e_validada_e_a_chave_e_pedida() {
    let a = app(false, Some("segredo"));
    let carga = json!({"ativo": true, "taxa": 50, "custo": 1, "origens": 3, "assimetria": 1.0});
    let r = a
        .router
        .clone()
        .oneshot(json_req("PUT", "/api/v1/carga", carga.clone()))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::UNAUTHORIZED);

    let mut com_chave = json_req("PUT", "/api/v1/carga", carga);
    com_chave
        .headers_mut()
        .insert("x-chave", "segredo".parse().unwrap());
    let r = a.router.clone().oneshot(com_chave).await.unwrap();
    assert_eq!(r.status(), StatusCode::OK);

    let mut absurda = json_req(
        "PUT",
        "/api/v1/carga",
        json!({"ativo": true, "taxa": 999_999, "custo": 1, "origens": 3, "assimetria": 1.0}),
    );
    absurda
        .headers_mut()
        .insert("x-chave", "segredo".parse().unwrap());
    let r = a.router.oneshot(absurda).await.unwrap();
    assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn um_cliente_recebe_a_sua_fatia_da_taxa() {
    let a = app(false, None);
    a.painel
        .comando()
        .definir(gdg_arvore::gerador::Carga {
            ativo: true,
            taxa: 200,
            ..Default::default()
        })
        .unwrap();
    let r = a
        .router
        .oneshot(json_req(
            "POST",
            "/api/v1/cliente",
            json!({"nome": "cliente-0", "ip": "10.244.0.20"}),
        ))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    let plano: Plano = serde_json::from_slice(&corpo(r).await).unwrap();
    assert!(plano.ativo);
    assert!((plano.taxa - 200.0).abs() < 1e-9, "{plano:?}");
}

#[tokio::test]
async fn o_sse_abre_com_a_arvore_inteira() {
    let a = app(false, None);
    let relato = json!({
        "pod": "arvore-abc-x1",
        "arranque_ms": 0,
        "em_curso": 0,
        "a_drenar": false,
        "por_origem": [{"origem": "10.244.0.20", "n": 7, "soma_ms": 14.0}],
        "recursos": {"cpu_s": 0.0, "limite_cores": 0.25, "throttled_s": 0.0, "mem_bytes": 0}
    });
    let r = a
        .router
        .clone()
        .oneshot(json_req("POST", "/api/v1/relato", relato))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::NO_CONTENT);

    let r = a.router.oneshot(get("/api/v1/eventos")).await.unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    assert!(r.headers()["content-type"]
        .to_str()
        .unwrap()
        .starts_with("text/event-stream"));
    let mut corpo = r.into_body();
    let primeiro = corpo.frame().await.unwrap().unwrap().into_data().unwrap();
    let texto = String::from_utf8(primeiro.to_vec()).unwrap();
    assert!(texto.starts_with("event: inicio"), "{texto}");
    assert!(
        texto.contains(r#"{"origem":"10.244.0.20","pod":"arvore-abc-x1","n":7}"#),
        "{texto}"
    );
}

const ANDROID: &str = "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 \
    (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

fn toque(ip: &str, aparelho: &str) -> Request<Body> {
    de(
        ip,
        Request::post("/api/v1/toque")
            .header("user-agent", ANDROID)
            .header("x-dispositivo", aparelho)
            .body(Body::empty())
            .unwrap(),
    )
}

#[tokio::test]
async fn um_toque_entra_na_fila_e_o_excesso_e_recusado() {
    // Tectos do teste: 3 toques por segundo, fila de 2.
    let a = app(false, None);
    for esperado in [1, 2] {
        let r = a
            .router
            .clone()
            .oneshot(toque("41.63.1.9", "tel-1"))
            .await
            .unwrap();
        assert_eq!(r.status(), StatusCode::ACCEPTED);
        let v: Value = serde_json::from_slice(&corpo(r).await).unwrap();
        assert_eq!(v["fila"], esperado);
    }
    let r = a
        .router
        .clone()
        .oneshot(toque("41.63.1.9", "tel-1"))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::SERVICE_UNAVAILABLE, "fila cheia");
    assert_eq!(r.headers()["retry-after"], "2");
    let r = a
        .router
        .clone()
        .oneshot(toque("41.63.1.9", "tel-2"))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::TOO_MANY_REQUESTS, "acima do tecto");
    assert_eq!(r.headers()["retry-after"], "1");

    let q = a.painel.quadro();
    let o = &q.plateia.publico.origens[0];
    assert_eq!(o.ip, "41.63.1.9");
    assert_eq!(o.aceites, 2);
    assert_eq!(o.recusados, 2);
    assert_eq!(o.aparelhos.telemoveis, 2, "tel-1 e tel-2");
    assert_eq!(
        serde_json::to_value(q.plateia.palco).unwrap()["fase"],
        "arvore"
    );
}

#[tokio::test]
async fn o_trabalhador_aceita_a_origem_da_fila_so_de_dentro() {
    let a = app(false, None);
    let pedido = |par: &str| {
        let mut r = get("/api/v1/pedido?custo=1");
        r.headers_mut()
            .insert("x-origem-plateia", "41.63.1.9".parse().unwrap());
        de(par, r)
    };
    let r = a
        .router
        .clone()
        .oneshot(pedido("10.244.0.3"))
        .await
        .unwrap();
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(resposta.origem, "41.63.1.9", "vindo do painel");
    let r = a.router.oneshot(pedido("105.170.0.1")).await.unwrap();
    let resposta: RespostaPedido = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(
        resposta.origem, "105.170.0.1",
        "vindo de fora, o cabeçalho não conta"
    );
}

#[tokio::test]
async fn o_palco_muda_com_a_chave_e_o_qr_e_svg() {
    let a = app(false, Some("segredo"));
    let r = a
        .router
        .clone()
        .oneshot(get("/api/v1/espectaculo"))
        .await
        .unwrap();
    let v: Value = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(v["fase"], "espera");

    let pedido = json_req("POST", "/api/v1/espectaculo", json!({"fase": "pai-natal"}));
    let r = a.router.clone().oneshot(pedido).await.unwrap();
    assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
    let mut pedido = json_req("POST", "/api/v1/espectaculo", json!({"fase": "pai-natal"}));
    pedido
        .headers_mut()
        .insert("x-chave", "segredo".parse().unwrap());
    let r = a.router.clone().oneshot(pedido).await.unwrap();
    let v: Value = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(v["fase"], "pai-natal");

    let r = a
        .router
        .clone()
        .oneshot(get(
            "/api/v1/qr.svg?texto=https%3A%2F%2Fgdg.exemplo%2Fplateia",
        ))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    assert_eq!(r.headers()["content-type"], "image/svg+xml");
    assert!(String::from_utf8(corpo(r).await).unwrap().contains("<svg"));
    let r = a
        .router
        .clone()
        .oneshot(get("/api/v1/qr.svg?texto="))
        .await
        .unwrap();
    assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);

    let r = a
        .router
        .clone()
        .oneshot(get("/api/v1/carga"))
        .await
        .unwrap();
    let v: Value = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(v["url_publico"], "https://gdg.exemplo/");

    let r = a.router.oneshot(get("/plateia")).await.unwrap();
    assert_eq!(r.status(), StatusCode::OK);
    assert!(r.headers()["content-security-policy"]
        .to_str()
        .unwrap()
        .contains("script-src 'self'"));
}

#[tokio::test]
async fn eu_diz_o_ip_e_o_aparelho() {
    let a = app(false, None);
    let r = a
        .router
        .oneshot(de(
            "192.168.1.20",
            Request::get("/api/v1/eu")
                .header("user-agent", ANDROID)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let v: Value = serde_json::from_slice(&corpo(r).await).unwrap();
    assert_eq!(v["ip"], "192.168.1.20");
    assert_eq!(v["operadora"], "rede local");
    assert_eq!(v["aparelho"], "telemovel");
}
