#!/usr/bin/env bash
# Ponto de controle (a cada duas ou três integrações e antes do release): o
# e2e completo e a regressão completa do banco em paralelo, um depois do
# outro. O segundo roda mesmo que o primeiro falhe, e o resumo diz os dois.
# Uso: npm run teste:ponto-de-controle (NODE_PATH com o Playwright; PARALELO
# vale para a regressão). O e2e refaz o build e sobrescreve .next/.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 2
# Aqui roda sempre tudo: os recortes do ambiente não valem.
# Por prefixo, para a área nova não encolher o e2e "completo" sem aviso.
for v in E2E_SEM_BUILD $(compgen -v E2E_SO_); do unset "$v"; done
unset PROVAS PROVAS_DESDE SO_LISTAR
# A máquina é só deste comando: quatro processos, se houver quatro núcleos.
export PARALELO="${PARALELO:-$(( $(nproc) < 4 ? $(nproc) : 4 ))}"

resumo=()
codigo=0
etapa() {
  local nome="$1" inicio=$SECONDS
  shift
  if "$@"; then
    resumo+=("✅ $nome ($((SECONDS - inicio)) s)")
  else
    resumo+=("❌ $nome ($((SECONDS - inicio)) s)")
    codigo=1
  fi
}

etapa "e2e completo" npm run test:e2e
etapa "regressão completa do banco" npm run db:ensaio:regressao

printf '\nPonto de controle:\n'
printf '  %s\n' "${resumo[@]}"
exit "$codigo"
