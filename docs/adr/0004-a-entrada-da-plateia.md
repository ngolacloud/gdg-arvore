# ADR 0004 — A entrada da plateia: tecto, fila e despacho

## Estado
Aceite (2026-12-06, pedido do dono).

## Contexto
Na palestra, a plateia lê um QR code e cada telemóvel dispara um número
sorteado de pedidos (100 a 1500), como uma pequena rajada. Com uma sala cheia
podem ser dezenas de milhares de pedidos em poucos segundos, e o cluster corre
no portátil do apresentador: se a rajada chegasse aos pods toda de uma vez,
quem caía era o portátil.

O pedido do dono: aguentar até 10 000 pedidos por segundo e, a partir daí, uma
fila interna que os processa aos poucos, sem que a plateia sinta a espera. A
página deve dizer se o pedido vem de um telemóvel ou de um PC, e de que
operadora.

## Decisão
- A plateia entra só pelo painel: `POST /api/v1/toque`. Os trabalhadores
  deixaram de ter NodePort.
- **Admissão.** Um balde de fichas aceita até `PLATEIA_TAXA_MAX` toques por
  segundo (10 000), com um segundo de rajada. Acima disso, a resposta é **429**
  com `Retry-After: 1`, e a página volta a tentar.
- **Fila.** Cada toque aceite entra numa fila com tamanho
  (`PLATEIA_FILA_MAX`, 200 000, 20 s a 10 000/s) e recebe logo **202**. O
  telemóvel acaba depressa, e para a plateia tudo aconteceu de uma vez. Com a
  fila cheia, a resposta é **503** com `Retry-After: 2`. O lugar na fila é
  reservado antes de o toque ser contado, para a contagem ser a verdade da fila.
- **Despacho.** No máximo `PLATEIA_CONCORRENCIA` pedidos (64) estão nos
  trabalhadores ao mesmo tempo, em `GET /api/v1/pedido` contra o Service
  `arvore`. O cliente HTTP é trocado de 2 em 2 s, porque o Service reparte
  ligações e não pedidos, e sem isso os pods novos não receberiam nada. A fila
  esvazia ao ritmo que os pods aguentam, e escalar o Deployment esvazia-a mais
  depressa: é a demonstração.
- **A origem viaja num cabeçalho interno.** O pedido despachado chega ao
  trabalhador vindo do painel, mas a origem na árvore tem de ser o IP de quem
  tocou. O painel manda-a em `X-Origem-Plateia`, e o trabalhador só a aceita
  quando o par TCP é interno (loopback ou rede privada). De fora, o cabeçalho
  não conta.
- **O aparelho** sai do `User-Agent`, do `Sec-CH-UA-Mobile` e de um `X-Toque`
  que a página manda quando o ecrã é táctil (o Safari de um iPad diz ser um
  Mac). A página gera um id por aparelho (`X-Dispositivo`, guardado no
  `localStorage`), e o painel conta aparelhos distintos atrás de cada IP.
- **A operadora** sai da base pública do [iptoasn.com](https://iptoasn.com)
  (IP → sistema autónomo, domínio público, PDDL), lida do disco no arranque:
  sem pedidos a serviços de fora durante a palestra, e sem enviar os IPs da
  plateia a ninguém. Os nomes das operadoras angolanas são encurtados (Unitel,
  Movicel, Africell…). IPs privados aparecem como «rede local».
- **O palco tem fases**, guardadas no painel: espera → árvore (a partir do
  primeiro toque) → Pai Natal (aos 120 s, durante 30 s) → obrigado. O operador
  salta fases com a chave do painel, e pedir a árvore à mão deixa-a ficar.

## Consequências
- A fila vive em memória no pod do painel: um reinício do painel perde-a (e a
  árvore). Para uma palestra chega; não é uma fila durável.
- A latência medida pelo despacho é a do pedido ao trabalhador, sem o tempo na
  fila. O tempo na fila vê-se à parte (a profundidade e a estimativa
  «esvazia em»).
- **NAT e CGNAT juntam aparelhos num IP.** Pela Wi-Fi da sala, através de um
  túnel, a sala inteira é um IP só (o da operadora da sala). Pelos dados móveis,
  o CGNAT da Unitel ou da Africell junta vários telemóveis em poucos IPs. Por
  isso o painel conta aparelhos por IP, e isso também se mostra na palestra.
- Com `SEIVA_TRUST_FORWARDED_FOR=true` e o painel também alcançável sem o
  túnel, quem chega directamente pode escrever o `X-Forwarded-For` que quiser e
  aparecer com outro IP. Numa sala é aceitável; num painel exposto na Internet
  não seria.
- Sem a base (`make asn`), tudo continua a funcionar e as operadoras ficam
  «desconhecida».
