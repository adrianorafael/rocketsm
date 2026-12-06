#!/usr/bin/env bash
# Prova de que os testes de ataque pegam o furo que a migração corrige.
#
# Roda qa/banco/rodar.sh com as migrações ATÉ a anterior à correção e exige
# que falhem exatamente as verificações do ataque, nem mais nem menos. Se
# passarem lá, o teste não prova nada; se falhar outra, o ensaio quebrou por
# outro motivo.
#
# Uso: qa/banco/provar-regressao.sh
# Prova 1, risco residual 1 da spec 0003: sem
# 20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql, quem chama
# a RPC direto zera a marca de troca de senha sem trocar a senha, conclui o
# bootstrap e forja eventos de login.
# Prova 2, spec 0004: com as migrações todas, mas sem os gatilhos que
# conferem a transição (removidos numa cópia da migração 20261205150000),
# falham exatamente as verificações REG que dependem do banco recusar a
# transição; com eles, passam.
#
# Prova 3, RN-021: sem a migração 20261206100000, falham exatamente as
# verificações REG que dependem do banco recusar o segundo problema.
#
# Prova 4, spec 0005 (REV-031): com a reserva de envios aceitando também
# bloqueada_nota_privada (cópia sabotada da migração 20261206120000), falham
# exatamente as verificações DSP que provam que a linha bloqueada nunca é
# reservada nem tentada; com o filtro, passam.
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

# Prova 2 (spec 0004).
GRAFO="20261205150000_cria_transicoes_e_acoes_de_registro.sql"
ESPERADAS2="REG01 REG02 REG06 REG26 REG54"
PASTA2="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao2.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2"' EXIT
chmod 755 "$PASTA2"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA2/"
printf '\n%s\n%s\n' 'drop trigger if exists trg_tarefas_transicao on public.tarefas;' \
  'drop trigger if exists trg_aprovacoes_transicao on public.aprovacoes;' >>"$PASTA2/$GRAFO"
chmod 644 "$PASTA2"/*.sql

set +e
SAIDA2="$(MIGRACOES="$PASTA2" bash "$AQUI/rodar.sh" 2>&1)"
CODIGO2=$?
set -e

FALHAS2="$(printf '%s\n' "$SAIDA2" | sed -n 's/^FALHOU: \(REG[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS2="$(printf '%s\n' "$SAIDA2" | grep '^FALHOU: ' | grep -v '^FALHOU: REG' || true)"
echo "$SAIDA2" | grep -E '^TOTAL=' | tail -1 || true
echo "sem os gatilhos de transição, falharam: ${FALHAS2:-nenhuma}"

if [ "$CODIGO2" -eq 0 ] || [ "$FALHAS2" != "$ESPERADAS2" ] || [ -n "$OUTRAS2" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS2" >&2
  [ -n "$OUTRAS2" ] && echo "$OUTRAS2" >&2
  printf '%s\n' "$SAIDA2" | tail -20 >&2
  exit 1
fi
echo "✅ o banco recusa a transição fora do grafo, e o ensaio prova"

# Prova 3 (RN-021).
LIMITE="20261206100000_limita_problema_por_incidente.sql"
ESPERADAS3="REG60 REG63 REG64"
PASTA3="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao3.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2" "$PASTA3"' EXIT
chmod 755 "$PASTA3"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA3/"
rm "$PASTA3/$LIMITE"
chmod 644 "$PASTA3"/*.sql

set +e
SAIDA3="$(MIGRACOES="$PASTA3" bash "$AQUI/rodar.sh" 2>&1)"
CODIGO3=$?
set -e

FALHAS3="$(printf '%s\n' "$SAIDA3" | sed -n 's/^FALHOU: \(REG[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS3="$(printf '%s\n' "$SAIDA3" | grep '^FALHOU: ' | grep -v '^FALHOU: REG' || true)"
echo "$SAIDA3" | grep -E '^TOTAL=' | tail -1 || true
echo "sem $LIMITE, falharam: ${FALHAS3:-nenhuma}"

if [ "$CODIGO3" -eq 0 ] || [ "$FALHAS3" != "$ESPERADAS3" ] || [ -n "$OUTRAS3" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS3" >&2
  [ -n "$OUTRAS3" ] && echo "$OUTRAS3" >&2
  printf '%s\n' "$SAIDA3" | tail -20 >&2
  exit 1
fi
echo "✅ o banco recusa o segundo problema do incidente, e o ensaio prova"

# Prova 4 (spec 0005, REV-031).
DESPACHO="20261206120000_cria_despacho_e_agenda_de_jobs.sql"
ESPERADAS4="DSP12 DSP13 DSP15 DSP16"
PASTA4="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao4.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2" "$PASTA3" "$PASTA4"' EXIT
chmod 755 "$PASTA4"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA4/"
sed -i "s/('pendente', 'falhou', 'enviando')/('pendente', 'falhou', 'enviando', 'bloqueada_nota_privada')/g" "$PASTA4/$DESPACHO"
chmod 644 "$PASTA4"/*.sql

set +e
SAIDA4="$(MIGRACOES="$PASTA4" bash "$AQUI/rodar.sh" 2>&1)"
CODIGO4=$?
set -e

FALHAS4="$(printf '%s\n' "$SAIDA4" | sed -n 's/^FALHOU: \(DSP[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS4="$(printf '%s\n' "$SAIDA4" | grep '^FALHOU: ' | grep -v '^FALHOU: DSP' || true)"
echo "$SAIDA4" | grep -E '^TOTAL=' | tail -1 || true
echo "com a reserva sabotada, falharam: ${FALHAS4:-nenhuma}"

if [ "$CODIGO4" -eq 0 ] || [ "$FALHAS4" != "$ESPERADAS4" ] || [ -n "$OUTRAS4" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS4" >&2
  [ -n "$OUTRAS4" ] && echo "$OUTRAS4" >&2
  printf '%s\n' "$SAIDA4" | tail -20 >&2
  exit 1
fi
echo "✅ a linha bloqueada por nota privada fica fora da reserva, e o ensaio prova"
