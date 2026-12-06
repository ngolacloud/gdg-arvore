# ADR 0002 — A origem de um pedido é o IP do cliente

## Estado
Aceite (2026-12-06, pedido do dono).

## Contexto
A árvore agrupa os pedidos por origem, e «a origem que mais pede cresce mais
depressa». Uma origem declarada pelo cliente (`?origem=`, um cabeçalho) seria
inventada: qualquer um pode escrever lá o que quiser. O IP é o que o servidor
sabe de facto.

## Decisão
- A origem é o IP do par TCP, na forma canónica (`::ffff:a.b.c.d` vira
  `a.b.c.d`).
- Com `SEIVA_TRUST_FORWARDED_FOR=true` (a mesma variável com que o limitador do
  seiva passa a confiar no proxy), é o **último** salto de `X-Forwarded-For`, o
  que o proxy acrescentou, se for um IP válido; senão, o par. Usar só quando o
  ÚNICO caminho até à app é UM ingress ou túnel de confiança.
  - *Emenda de 2026-12-06:* até aqui era o primeiro salto. Pelo túnel da
    Cloudflare, um pedido com `X-Forwarded-For: 41.70.130.9` saiu como
    «41.70.130.9 · Movicel»: a Cloudflare acrescenta o IP real DEPOIS do que o
    cliente mandou, e o primeiro salto é o do cliente, que escreve lá o que
    quiser. O último é o único que o proxy garante. Com dois proxies em
    cadeia, o último seria o do primeiro proxy, e a regra teria de saber
    quantos saltar.
- Para haver vários IPs numa demonstração sem público:
  - no cluster, a carga sai de um StatefulSet `cliente`, um IP por pod; o painel
    reparte a taxa pelo ordinal com pesos de Zipf;
  - na máquina, o motor embutido abre cada origem num endereço de loopback
    diferente (`127.0.0.2…13`; o Linux aceita todo o `127.0.0.0/8`).
- O NodePort do painel (por onde entra a plateia) usa
  `externalTrafficPolicy: Local`; com `Cluster`, o SNAT do kube-proxy daria a
  todos o IP do nó. Os trabalhadores já não têm NodePort: a plateia entra pelo
  painel, que reencaminha a origem num cabeçalho interno (ver
  [ADR 0004](0004-a-entrada-da-plateia.md)).

## Consequências
- Atrás de um túnel sem `SEIVA_TRUST_FORWARDED_FOR`, tudo aparece como
  `127.0.0.1`: um ramo só.
- No macOS o loopback só tem `127.0.0.1`, por isso o modo `tudo` cai para uma
  origem.
- Os nomes dos clientes (`cliente-0`) aparecem por baixo do IP na árvore,
  porque o cliente diz ao painel o seu `POD_IP`. São só uma etiqueta: a origem
  continua a ser o IP.
