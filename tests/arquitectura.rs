//! As regras de dependência como teste: `cargo test` falha no momento em que um
//! módulo puxa na direcção errada.
//!
//! - O núcleo (`trabalho`, `recursos`, `plateia`) é lógica pura: nada de HTTP, seiva,
//!   tokio nem dos outros módulos da app.
//! - Ninguém fora do transporte (`httpapi`) e da página (`web`) monta rotas
//!   axum; a página não conhece o resto.

use std::path::Path;

/// `(ficheiro do módulo, fragmentos de `use` proibidos)`.
const REGRAS: &[(&str, &[&str])] = &[
    (
        "trabalho.rs",
        &[
            "crate::",
            "use axum",
            "use reqwest",
            "use seiva",
            "use tokio",
        ],
    ),
    (
        "recursos.rs",
        &[
            "crate::",
            "use axum",
            "use reqwest",
            "use seiva",
            "use tokio",
        ],
    ),
    (
        "relato.rs",
        &["crate::httpapi", "crate::painel", "crate::web", "use axum"],
    ),
    (
        "gerador.rs",
        &["crate::httpapi", "crate::painel", "crate::web", "use axum"],
    ),
    (
        "cliente.rs",
        &["crate::httpapi", "crate::painel", "crate::web", "use axum"],
    ),
    (
        "painel.rs",
        &["crate::httpapi", "crate::web", "use axum", "use reqwest"],
    ),
    (
        "plateia.rs",
        &[
            "crate::",
            "use axum",
            "use reqwest",
            "use seiva",
            "use tokio",
        ],
    ),
    (
        "entrada.rs",
        &["crate::httpapi", "crate::painel", "crate::web", "use axum"],
    ),
    ("web.rs", &["crate::"]),
];

#[test]
fn a_direccao_das_dependencias_mantem_se() {
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    for (ficheiro, proibidos) in REGRAS {
        let texto = std::fs::read_to_string(src.join(ficheiro))
            .unwrap_or_else(|e| panic!("{ficheiro}: {e}"));
        // Só o código, não os testes do próprio módulo nem os comentários.
        let codigo = texto.split("#[cfg(test)]").next().unwrap_or(&texto);
        for linha in codigo
            .lines()
            .map(str::trim)
            .filter(|l| !l.starts_with("//"))
        {
            for p in *proibidos {
                assert!(
                    !linha.contains(p),
                    "{ficheiro} não pode depender de `{p}`, mas tem: {linha}"
                );
            }
        }
    }
}

#[test]
fn todos_os_modulos_estao_nas_regras_ou_sao_a_composicao() {
    // Um módulo novo tem de entrar nas regras (ou ser explicitamente transporte).
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let livres = ["lib.rs", "main.rs", "httpapi.rs", "config.rs"];
    for entrada in std::fs::read_dir(src).unwrap() {
        let nome = entrada.unwrap().file_name().into_string().unwrap();
        if nome.ends_with(".rs") && !livres.contains(&nome.as_str()) {
            assert!(
                REGRAS.iter().any(|(f, _)| *f == nome),
                "src/{nome} não está em REGRAS"
            );
        }
    }
}
