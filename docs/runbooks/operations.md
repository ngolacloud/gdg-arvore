# Operação

## Saúde
- `GET /health/live`: o processo responde. É o que o `HEALTHCHECK` da imagem
  (`gdg-arvore healthcheck`) e a liveness do k8s sondam.
- `GET /health/ready`: 200 pronto; 503 a arrancar ou a drenar. A readiness do
  k8s aponta aqui.

## Configuração
Variáveis de ambiente (ver `.env.example`). Um valor errado pára o arranque e
lista todos os problemas de uma vez no stderr.

## Sintomas

| O que se vê | Porquê | O que fazer |
|---|---|---|
| Painel «a religar…» | O SSE caiu (painel reiniciou) | O browser religa sozinho; a árvore recomeça vazia, porque o estado vive no pod do painel |
| Nenhum pod no painel | Os trabalhadores não chegam a `RELATO_URL` | `kubectl -n gdg logs deploy/arvore`: «o painel não responde» |
| Carga ligada mas 0 pedidos/s | Sem pods `cliente` vivos (no cluster) | `kubectl -n gdg get sts/cliente`; os clientes param se o painel não responde |
| Pods novos sem tráfego depois de escalar | Ligações keep-alive presas aos pods antigos | Os clientes trocam de ligação de 2 em 2 s; um cliente externo (`hey`, `oha`) tem de fazer o mesmo |
| Tudo vem do mesmo IP | NodePort com `externalTrafficPolicy: Cluster`, ou um proxy à frente | `Local` no Service; atrás de um proxy de confiança, `SEIVA_TRUST_FORWARDED_FOR=true` |
| Erros «HTTP 408» | O pedido esperou mais de 30 s (timeout do seiva) | Pod saturado: escalar ou baixar a taxa |
| HPA em `<unknown>` | Sem metrics-server | Ver o README, secção «O HPA» |

## Encerrar
SIGTERM → prontidão a 503 → 5 s a servir (drain) → fecha o listener → acaba os
pedidos em curso → manda um último relato `a_drenar` → sai.
`terminationGracePeriodSeconds: 20` dá folga a isto.
