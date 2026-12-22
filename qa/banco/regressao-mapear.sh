#!/usr/bin/env bash
# Fica no lugar do rodar.sh quando PROVAS_DESDE monta o mapa: em vez de subir
# o Postgres, grava em PROVA_MAPA as migrações que a prova removeu, trocou ou
# acrescentou (linhas "M arquivo") e as verificações que ela espera ver
# falhar (linha "E códigos").
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

nome="ESPERADAS$PROVA_UNICA"
[ "$PROVA_UNICA" != 1 ] || nome=ESPERADAS
echo "E ${PROVA_ESPERADAS:-${!nome:-}}" >>"$PROVA_MAPA"

{ diff -rq -x '*.ts' "$RAIZ/supabase/migrations" "$MIGRACOES" || true; } \
  | grep -oE '[0-9]{14}_[A-Za-z0-9_]+\.sql' | LC_ALL=C sort -u | sed 's/^/M /' >>"$PROVA_MAPA" || true

# A Prova 72 entrega uma cópia trocada do script de conferência.
original="$RAIZ/scripts/provisionar/conferir-instalacao.ts"
if [ -n "${CONFERENCIA_DA_INSTALACAO:-}" ] && ! cmp -s "$CONFERENCIA_DA_INSTALACAO" "$original"; then
  echo "C conferir-instalacao.ts" >>"$PROVA_MAPA"
fi
# Sai com erro: a prova não pode se dar por satisfeita sem ensaio.
exit 1
