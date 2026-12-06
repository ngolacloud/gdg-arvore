# Contribuir

## O ciclo

```sh
make check        # cargo fmt --check + cargo clippy -D warnings + cargo test
make dev          # a app na máquina, a servir web/ do disco
```

`make check` é exactamente o que a CI corre (`.github/workflows/ci.yml` e
`.gitlab-ci.yml`, iguais).

## Regras que são testes

- **A direcção das dependências:** `tests/arquitectura.rs` falha se o núcleo
  importar HTTP, seiva ou tokio, se um módulo de domínio importar o transporte,
  ou se aparecer um módulo novo fora das regras. Ver `ARCHITECTURE.md`.
- **A API:** `tests/api.rs` monta as rotas dentro das camadas do seiva e prova
  a origem por IP, o tecto do custo, o CSP da página, a chave do painel, a
  repartição pelos clientes e o arranque do SSE.

## Mensagens de commit

[Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`,
`docs:`, `refactor:`, `test:`, `chore:`; `!` ou `BREAKING CHANGE:` quando a API
muda.

## Convenções

- A lógica pura vai para o núcleo; o que fala HTTP fica em `httpapi`, `relato`
  e `cliente`.
- O frontend não tem build: ES modules servidos tal como estão. Depois de
  mexer, `node --check web/*.js` e uma vista no browser (a consola tem de ficar
  sem erros de CSP).
