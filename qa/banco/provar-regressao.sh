#!/usr/bin/env bash
# Prova de que os testes de ataque pegam o furo que a migração corrige.
#
# Roda qa/banco/rodar.sh com as migrações ATÉ a anterior à correção e exige
# que falhem exatamente as verificações do ataque, nem mais nem menos. Se
# passarem lá, o teste não prova nada; se falhar outra, o ensaio quebrou por
# outro motivo.
#
# Uso: qa/banco/provar-regressao.sh
# Hoje cobre o risco residual 1 da spec 0003: sem
# 20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql, quem chama
# a RPC direto zera a marca de troca de senha sem trocar a senha, conclui o
# bootstrap e forja eventos de login.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
CORRECAO="20261205140000"
# AUT42 também falha lá: a tabela privado.senhas_conhecidas nem existe.
ESPERADAS="AUT31 AUT32 AUT33 AUT36 AUT37 AUT38 AUT39 AUT40 AUT42"

PASTA="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao.XXXXXX")"
trap 'rm -rf "$PASTA"' EXIT
chmod 755 "$PASTA"
for f in "$RAIZ"/supabase/migrations/*.sql; do
  n="$(basename "$f")"
  [[ "$n" < "$CORRECAO" ]] && cp "$f" "$PASTA/$n"
done
chmod 644 "$PASTA"/*.sql

set +e
SAIDA="$(MIGRACOES="$PASTA" bash "$AQUI/rodar.sh" 2>&1)"
CODIGO=$?
set -e

FALHAS="$(printf '%s\n' "$SAIDA" | sed -n 's/^FALHOU: \(AUT[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS="$(printf '%s\n' "$SAIDA" | grep '^FALHOU: ' | grep -v '^FALHOU: AUT' || true)"
echo "$SAIDA" | grep -E '^(migrações:|TOTAL=)' || true
echo "sem $CORRECAO, falharam: ${FALHAS:-nenhuma}"

if [ "$CODIGO" -eq 0 ] || [ "$FALHAS" != "$ESPERADAS" ] || [ -n "$OUTRAS" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS" >&2
  [ -n "$OUTRAS" ] && echo "$OUTRAS" >&2
  exit 1
fi
echo "✅ os ataques passam sem a correção e são barrados com ela"
