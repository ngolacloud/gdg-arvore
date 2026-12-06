# Arquitectura

## Os módulos

```
src/
  trabalho.rs   núcleo: o trabalho de CPU, a origem (IP) de um pedido, a contagem por origem
  recursos.rs   núcleo: CPU do processo, tecto e throttling do cgroup v2, memória
  relato.rs     o relato trabalhador → painel (4×/s) e o ciclo que o envia
  gerador.rs    a carga: Comando (o que o operador pede) e Motor (quem dispara, malha aberta)
  cliente.rs    o ciclo de um pod `cliente`: entrega a amostra, recebe a sua fatia da taxa
  plateia.rs    núcleo: aparelho pelo User-Agent, IP → operadora, o balde de admissão, o público, as fases do palco
  entrada.rs    a entrada da plateia: admissão (429), fila com tecto (202/503), despacho com concorrência fixa
  painel.rs     o agregador: pods, árvore (origem × pod), plateia, quadros de 500 ms, repartição pelos clientes
  web.rs        as páginas embutidas, o seu CSP e o QR code em SVG
  httpapi.rs    as rotas axum de cada modo
  config.rs     a configuração da app (a do seiva é lida pelo seiva)
  main.rs       a composição: monta as rotas do modo dentro das camadas do seiva e serve
```

## O fluxo

```
 cliente-0 ─┐                                  ┌─ arvore-…-a ─┐
 cliente-1 ─┼─ GET /api/v1/pedido ─ Service ──┼─ arvore-…-b ─┼─ POST /api/v1/relato ─┐
 cliente-N ─┘  (um IP por pod)    (kube-proxy) └─ arvore-…-c ─┘   (4×/s, por IP)       │
     ▲                                                                                 ▼
     └──── POST /api/v1/cliente (2×/s: amostra → plano) ─────────────────────────── painel
                                                                                       │
                                               browser ◄── SSE /api/v1/eventos ────────┘
```

A plateia entra pelo painel, nunca directamente pelos trabalhadores:

```
 telemóvel ── QR ── /plateia ── POST /api/v1/toque ──► painel
   (N toques sorteados,                                 │ balde: ≤ 10 000/s, senão 429
    8 em paralelo)        ◄── 202 logo ─────────────────┤ fila: ≤ 200 000, senão 503
                                                        │ despacho: ≤ 64 em voo
                                                        ▼
                           GET /api/v1/pedido + X-Origem-Plateia: <IP de quem tocou>
                                                        │
                                                Service arvore ─► pods
```

O trabalhador só aceita o `X-Origem-Plateia` de um par interno (loopback ou
rede privada), por isso a bola na árvore é a do telemóvel e não a do painel.
Ver [ADR 0004](docs/adr/0004-a-entrada-da-plateia.md).

- Os trabalhadores **empurram** relatos para o painel, e o painel não pergunta a
  ninguém. Por isso não precisa de descobrir pods: um pod novo começa a relatar
  e aparece; um pod que morre deixa de relatar e murcha
  (vivo → perdido aos 3 s → removido aos 20 s).
- Os clientes não decidem nada: o painel dá a cada um a sua fatia da taxa (Zipf
  pelo ordinal do StatefulSet). Se o painel não responde, o cliente pára.
- A latência mostrada é a que os **clientes** mediram (do pedido à resposta,
  fila incluída), por pod, com a p95 do pior cliente.

## A direcção das dependências

`tests/arquitectura.rs` falha se:

- `trabalho`, `recursos` ou `plateia` importarem algo da app, `axum`,
  `reqwest`, o seiva ou o tokio (o núcleo é lógica pura);
- `relato`, `gerador`, `cliente`, `entrada` ou `painel` importarem o transporte
  (`httpapi`), a página (`web`) ou o `axum`;
- aparecer um módulo novo que não esteja nas regras.

## O que vem do seiva

- `seiva_server::ServerConfig`: `PORT`/`SEIVA_HTTP_ADDR`, o drain
  (`SEIVA_SHUTDOWN_DRAIN_SECS`, 5 s em produção), a segurança HTTP e o guarda de
  produção.
- `seiva_http::router_with_modules`: as rotas da app ficam DENTRO das camadas
  do seiva (request-id, cabeçalhos de segurança, limite de corpo, timeout de 30 s).
  Um `.merge` depois das camadas deixá-las-ia de fora.
- `seiva_server::serve_router_with_drain`: pronto quando o socket está vivo,
  prontidão a 503 no SIGTERM, drain, fecho ordenado. Os streams SSE fecham no
  mesmo sinal, para o drain não ficar à espera deles.
- O limitador de taxa do seiva fica desligado, salvo
  `SEIVA_RATE_LIMIT_MAX_REQUESTS`, porque esconderia a saturação que a app
  existe para mostrar.
