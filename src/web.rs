//! A página do painel, embutida no binário.
//!
//! Embutir em vez de ler do disco deixa a imagem com UM ficheiro (o binário) e
//! funciona na runtime distroless sem directório de estáticos. Para editar o
//! JavaScript sem recompilar, `WEB_DIR=web` serve os mesmos ficheiros do disco.
//!
//! Sem CDN nem fontes externas: numa sala de palestra a rede falha, e o CSP abaixo
//! só deixa carregar o que vem deste servidor. O dxjs foi escrito para correr sob
//! um CSP assim — sem `eval`, sem handlers inline.

use std::path::PathBuf;

use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

/// O CSP da página: só este servidor, nada inline.
pub const CSP: &str = "default-src 'none'; script-src 'self'; style-src 'self'; \
img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; \
frame-ancestors 'none'";

/// `(caminho servido, ficheiro em web/, tipo, conteúdo embutido)`.
pub const FICHEIROS: &[(&str, &str, &str, &[u8])] = &[
    (
        "/",
        "index.html",
        "text/html; charset=utf-8",
        include_bytes!("../web/index.html"),
    ),
    (
        "/estilo.css",
        "estilo.css",
        "text/css; charset=utf-8",
        include_bytes!("../web/estilo.css"),
    ),
    (
        "/app.js",
        "app.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/app.js"),
    ),
    (
        "/arvore.js",
        "arvore.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/arvore.js"),
    ),
    (
        "/timeline.js",
        "timeline.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/timeline.js"),
    ),
    (
        "/natal.js",
        "natal.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/natal.js"),
    ),
    (
        "/plateia",
        "plateia.html",
        "text/html; charset=utf-8",
        include_bytes!("../web/plateia.html"),
    ),
    (
        "/plateia.css",
        "plateia.css",
        "text/css; charset=utf-8",
        include_bytes!("../web/plateia.css"),
    ),
    (
        "/plateia.js",
        "plateia.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/plateia.js"),
    ),
    (
        "/vendor/dxjs.js",
        "vendor/dxjs.js",
        "text/javascript; charset=utf-8",
        include_bytes!("../web/vendor/dxjs.js"),
    ),
];

/// Serve um dos [`FICHEIROS`] — embutido, ou do disco com `dir`.
pub async fn servir(caminho: &'static str, dir: Option<PathBuf>) -> Response {
    let Some((_, nome, tipo, embutido)) = FICHEIROS.iter().find(|(c, ..)| *c == caminho) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let corpo: Vec<u8> = match dir {
        // `nome` vem da tabela acima, nunca do pedido: não há caminho a escapar.
        Some(d) => match tokio::fs::read(d.join(nome)).await {
            Ok(b) => b,
            Err(_) => return StatusCode::NOT_FOUND.into_response(),
        },
        None => embutido.to_vec(),
    };
    let mut r = corpo.into_response();
    let h = r.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_static(tipo));
    h.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(CSP),
    );
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    r
}

/// O tamanho máximo do texto de um QR code (um URL; mais do que isto dá um
/// código que um telemóvel não lê da última fila da sala).
pub const QR_MAX: usize = 256;

/// O QR code de `texto` em SVG, preto sobre branco, com margem. `None` se o
/// texto estiver vazio ou passar de [`QR_MAX`].
#[must_use]
pub fn qr_svg(texto: &str) -> Option<String> {
    use qrcode::render::svg;
    if texto.is_empty() || texto.len() > QR_MAX {
        return None;
    }
    let codigo = qrcode::QrCode::with_error_correction_level(texto, qrcode::EcLevel::M).ok()?;
    Some(
        codigo
            .render::<svg::Color<'_>>()
            .min_dimensions(320, 320)
            .quiet_zone(true)
            .dark_color(svg::Color("#0b1d13"))
            .light_color(svg::Color("#ffffff"))
            .build(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn o_qr_e_um_svg_e_o_texto_tem_tecto() {
        let svg = qr_svg("https://exemplo.trycloudflare.com/plateia").unwrap();
        assert!(svg.contains("<svg"), "{svg}");
        assert!(qr_svg("").is_none());
        assert!(qr_svg(&"x".repeat(QR_MAX + 1)).is_none());
    }
}
