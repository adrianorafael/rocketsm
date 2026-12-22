# Carregado (source) por provar-regressao.sh, logo depois de AQUI e RAIZ.
# Sem PROVA_UNICA, entrega a execução a regressao-paralela.sh, que chama o
# provar-regressao.sh uma vez por prova. Com PROVA_UNICA=N, só a prova N
# roda; com PROVA_UNICA=listar, nenhuma roda e cada uma diz o seu número.
if [ -z "${PROVA_UNICA:-}" ]; then
  exec bash "$AQUI/regressao-paralela.sh" "$@"
fi

executar() {
  if [ "$PROVA_UNICA" = listar ]; then
    echo "$1"
    return 1
  fi
  [ "$PROVA_UNICA" = "$1" ]
}

# Mapa dos arquivos que cada prova toca (PROVAS_DESDE): no lugar do rodar.sh
# entra regressao-mapear.sh, sem Postgres; `set -a` entrega a ele as
# ESPERADAS das provas em linha.
RODAR="$AQUI/rodar.sh"
if [ -n "${PROVA_MAPA:-}" ]; then
  RODAR="$AQUI/regressao-mapear.sh"
  set -a
fi

# Os traps das provas em linha citam as pastas das anteriores, que numa
# execução de uma prova só não existem.
PASTA="" PASTA2="" PASTA3="" PASTA4=""
