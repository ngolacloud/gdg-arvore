# Notas para agentes automáticos

Rust (seiva 0.2.6 + axum 0.8) no backend e dxjs v1.5.0 sem build no frontend.
Construir e verificar:

```sh
cargo build
make check            # fmt --check, clippy -D warnings, cargo test
```

Tudo corre offline: os testes chamam o router com `oneshot`, sem porta nem rede.

Regras antes de mudar alguma coisa:

- **A origem de um pedido é o IP do cliente** (ADR 0002). Não reintroduzir um
  parâmetro ou cabeçalho que deixe o cliente dizer de onde vem; o
  `X-Forwarded-For` só conta com `SEIVA_TRUST_FORWARDED_FOR`.
- **A direcção das dependências é um teste** (`tests/arquitectura.rs`): o
  núcleo (`trabalho`, `recursos`) não importa HTTP, seiva nem tokio. Ver
  `ARCHITECTURE.md`.
- **As rotas da app vão dentro das camadas do seiva**: `router_with_modules`,
  nunca `.merge` depois.
- **A página corre sob `script-src 'self'`**: nada de `eval`, `innerHTML` de
  dados, handlers inline nem atributos `style`. O dxjs liga eventos com `@evento`
  e o texto entra por `textContent`. Cores calculadas vão por CSSOM
  (`el.style.x = …` num `ref`).
- **Um ficheiro novo em `web/`** tem de entrar em `web::FICHEIROS`, senão não é
  servido.
- **A composição acontece só em `main.rs`.**
