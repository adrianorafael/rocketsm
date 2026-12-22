#!/usr/bin/env bash
# Roda as provas de provar-regressao.sh em processos independentes: cada prova
# é um `PROVA_UNICA=N bash provar-regressao.sh` com a própria pasta temporária
# e, dentro dela, o próprio Postgres (o rodar.sh só escuta no socket da pasta).
# A saída de cada prova sai inteira quando ela termina; no fim vem o resumo.
# O código de saída é 1 se qualquer prova falhar.
#
# Variáveis: PARALELO (processos; padrão min(4, núcleos/2), no mínimo 1),
# PROVAS ("104 105 300": só essas), PROVAS_DESDE (commit: só as provas ligadas
# ao que mudou desde ele; na dúvida, todas), RESULTADOS (arquivo que recebe
# uma linha "número estado verificações" por prova).
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
SCRIPT="$AQUI/provar-regressao.sh"

# Modo interno, chamado pelo xargs: uma prova.
if [ "${1:-}" = --uma ]; then
  n="$2"
  mkdir -m 755 "$BASE/$n"
  inicio=$SECONDS
  estado=ok
  TMPDIR="$BASE/$n" PROVA_UNICA="$n" bash "$SCRIPT" >"$BASE/$n.log" 2>&1 || estado=falhou
  # Sem a linha de sucesso, a prova não rodou até o fim.
  grep -q '^✅' "$BASE/$n.log" || estado=falhou
  rm -rf "${BASE:?}/$n"
  falhas="$(sed -n 's/.*, falharam: \(.*\)$/\1/p' "$BASE/$n.log" | tail -1)"
  echo "$n $estado ${falhas:-nenhuma}" >"$BASE/$n.res"
  {
    command -v flock >/dev/null 2>&1 && flock 9
    if [ "$estado" = falhou ]; then echo "❌ Prova $n ($((SECONDS - inicio)) s)"; else echo "Prova $n ($((SECONDS - inicio)) s)"; fi
    cat "$BASE/$n.log"
  } 9>"$BASE/trava"
  exit 0
fi

# Modo interno: o mapa de uma prova (arquivos que toca e o que espera).
if [ "${1:-}" = --mapear ]; then
  n="$2"
  mkdir -m 755 "$BASE/mapa-$n"
  TMPDIR="$BASE/mapa-$n" PROVA_UNICA="$n" PROVA_MAPA="$BASE/$n.mapa" bash "$SCRIPT" >"$BASE/$n.mapa.log" 2>&1 || true
  rm -rf "${BASE:?}/mapa-$n"
  exit 0
fi

if [ -n "${PROVAS:-}" ] && [ -n "${PROVAS_DESDE:-}" ]; then
  echo "use PROVAS ou PROVAS_DESDE, não os dois" >&2
  exit 2
fi
nucleos="$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)"
padrao=$((nucleos / 2))
[ "$padrao" -le 4 ] || padrao=4
[ "$padrao" -ge 1 ] || padrao=1
PARALELO="${PARALELO:-$padrao}"
[[ "$PARALELO" =~ ^[1-9][0-9]*$ ]] || { echo "PARALELO precisa ser um número a partir de 1" >&2; exit 2; }

# Caminho curto: o socket do Postgres não passa de 107 bytes.
BASE="$(mktemp -d "${TMPDIR:-/tmp}/fr.XXXXXX")"
chmod 755 "$BASE"
trap 'rm -rf "$BASE"' EXIT
export BASE

TODAS=()
while IFS= read -r n; do TODAS+=("$n"); done < <(PROVA_UNICA=listar bash "$SCRIPT")
[ "${#TODAS[@]}" -gt 0 ] || { echo "nenhuma prova encontrada" >&2; exit 2; }
repetidas="$(printf '%s\n' "${TODAS[@]}" | sort | uniq -d | tr '\n' ' ')"
[ -z "$repetidas" ] || { echo "número de prova repetido: $repetidas" >&2; exit 2; }

ESCOLHIDAS=("${TODAS[@]}")
if [ -n "${PROVAS:-}" ]; then
  ESCOLHIDAS=()
  for n in $PROVAS; do
    printf '%s\n' "${TODAS[@]}" | grep -qx "$n" || { echo "não existe a Prova $n" >&2; exit 2; }
    ESCOLHIDAS+=("$n")
  done
elif [ -n "${PROVAS_DESDE:-}" ]; then
  source "$AQUI/regressao-desde.sh"
  escolher_desde "$PROVAS_DESDE"
fi

if [ -n "${SO_LISTAR:-}" ]; then
  echo "provas escolhidas (${#ESCOLHIDAS[@]} de ${#TODAS[@]}): ${ESCOLHIDAS[*]-}"
  exit 0
fi
if [ "${#ESCOLHIDAS[@]}" -eq 0 ]; then
  echo "nenhuma prova a rodar"
  exit 0
fi
echo "regressão: ${#ESCOLHIDAS[@]} de ${#TODAS[@]} provas, $PARALELO em paralelo"

inicio=$SECONDS
printf '%s\n' "${ESCOLHIDAS[@]}" | xargs -P "$PARALELO" -I{} bash "$AQUI/regressao-paralela.sh" --uma {}

passaram=0
falharam=()
: >"$BASE/resultados"
for n in "${ESCOLHIDAS[@]}"; do
  if [ -f "$BASE/$n.res" ]; then cat "$BASE/$n.res" >>"$BASE/resultados"; else echo "$n falhou sem resultado" >>"$BASE/resultados"; fi
  if grep -q "^$n ok " "$BASE/resultados"; then passaram=$((passaram + 1)); else falharam+=("$n"); fi
done
[ -z "${RESULTADOS:-}" ] || cp "$BASE/resultados" "$RESULTADOS"

echo
echo "Resumo da regressão: $passaram de ${#ESCOLHIDAS[@]} provas passaram em $((SECONDS - inicio)) s ($PARALELO em paralelo)"
if [ "${#falharam[@]}" -gt 0 ]; then
  for n in "${falharam[@]}"; do
    echo "❌ $(grep "^$n " "$BASE/resultados" | sed 's/^\([0-9]*\) falhou /Prova \1 falhou; verificações: /')"
  done
  exit 1
fi
echo "✅ todas as provas escolhidas passaram"
