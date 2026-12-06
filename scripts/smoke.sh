#!/bin/sh
# Smoke test contra uma instância A CORRER (modo tudo, ou o painel + um
# trabalhador): saúde, um pedido, a carga, as páginas, um toque da plateia e o
# QR code. Pára na primeira falha.
#   ./scripts/smoke.sh http://localhost:8000
set -eu
BASE="${1:-http://localhost:8000}"
fail() { echo "smoke: FALHOU — $*" >&2; exit 1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code "$BASE/health/live")" = 200 ] || fail "live não é 200"
[ "$(code "$BASE/health/ready")" = 200 ] || fail "ready não é 200"
resposta=$(curl -sf "$BASE/api/v1/pedido?custo=1") || fail "o pedido falhou"
printf '%s' "$resposta" | grep -q '"origem":"' || fail "sem origem em $resposta"
[ "$(code "$BASE/api/v1/pedido?custo=nada")" = 400 ] || fail "custo inválido não deu 400"
[ "$(code "$BASE/api/v1/carga")" = 200 ] || fail "carga não é 200"
[ "$(code -X PUT "$BASE/api/v1/carga" -H 'Content-Type: application/json' \
  -d '{"ativo":true,"taxa":999999,"custo":1,"origens":1,"assimetria":0}')" = 422 ] \
  || fail "taxa absurda não foi recusada com 422"
curl -sfI "$BASE/" | grep -qi "content-security-policy: default-src 'none'; script-src 'self'" \
  || fail "a página não leva o CSP"
[ "$(code "$BASE/plateia")" = 200 ] || fail "a página da plateia não é 200"
[ "$(code -X POST "$BASE/api/v1/toque" -H 'x-dispositivo: smoke')" = 202 ] \
  || fail "um toque da plateia não entrou na fila (202)"
curl -sf "$BASE/api/v1/espectaculo" | grep -q '"fase":"' || fail "sem fase do palco"
curl -sf "$BASE/api/v1/qr.svg?texto=http%3A%2F%2Fx%2Fplateia" | grep -q '<svg' \
  || fail "o QR code não é SVG"
echo "smoke: OK ($BASE)"
