#!/usr/bin/env bash
# Ensaio do banco: sobe um Postgres local temporário, aplica as migrações de
# supabase/migrations/ em ordem (duas vezes, para conferir que reexecutam),
# roda a bateria e os ataques da revisão independente e devolve código de
# saída diferente de zero se qualquer passo falhar ou se qualquer verificação
# ficar falsa.
#
# Uso: qa/banco/rodar.sh [--sem-ataques] [--manter] [--docs]
#   --sem-ataques  roda só a bateria
#   --manter       não apaga a pasta temporária (para inspecionar o log)
#   --docs         modo histórico: aplica docs/05-dados/esquema-sql-inicial.sql
#                  e os blocos sql de politicas-rls.md em vez das migrações
# Variáveis opcionais: PG_BIN (pasta do initdb e do pg_ctl), PG_PORTA,
# MIGRACOES (outra pasta de migrações), ESQUEMA e POLITICAS (outros arquivos,
# por exemplo uma versão anterior; qualquer um dos dois liga o modo histórico),
# CONFERENCIA_DA_INSTALACAO (outra cópia de
# scripts/provisionar/conferir-instalacao.ts, de onde sai a consulta da
# leitura sob RLS que a PRV13 roda; a Prova 72 passa uma cópia sabotada).
set -euo pipefail
# C17 (spec 0024): as security definer que gravam em tarefas, incidentes ou
# vínculos. Função nova que grave entra aqui no mesmo commit, com o motivo.
# public.cancelar_pedido_pelo_agente (spec 0028): cancela itens de requisição
# que a pessoa atende (nunca incidente, nem vínculo).
LISTA_C17="public.submeter_carrinho,privado.registrar_violacao_sla,privado.escalonar_marco,privado.avancar_item_requisicao,public.cancelar_meu_item,privado.efeitos_avanco_mudanca,privado.aplicar_decisao_aprovacao_mudanca,public.relatar_problema,privado.efeitos_do_duplicado,privado.sincronizar_sensivel_filhas,privado.recalcular_estado_requisicao,public.assumir_pelo_chat,privado.cancelar_filhas_abertas,public.responder_solucao_incidente,public.cancelar_meu_incidente,privado.criar_tarefas_item,privado.aplicar_decisao_aprovacao,privado.encerrar_abaixo_do_item,public.cancelar_minha_requisicao,public.informar_nao_atendido,privado.anonimizar_registro,public.reverter_mudanca,privado.carimbar_resolucao,public.desfazer_vinculo,privado.fechar_incidentes_confirmados,public.cancelar_pedido_pelo_agente,public.submeter_pedido_em_nome,public.ajustar_prioridade,public.voltar_prioridade_calculada,public.alterar_impacto_e_urgencia,public.escalar_registro,public.definir_incidente_grave,public.justificar_sem_analise_de_causa,privado.zerar_sem_analise_na_reabertura,public.responder_aos_filhos,public.resolver_com_filhos"

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
MODO=migracoes
if [ -n "${ESQUEMA:-}" ] || [ -n "${POLITICAS:-}" ]; then MODO=docs; fi
ESQUEMA="${ESQUEMA:-$RAIZ/docs/05-dados/esquema-sql-inicial.sql}"
POLITICAS="${POLITICAS:-$RAIZ/docs/05-dados/politicas-rls.md}"
MIGRACOES="${MIGRACOES:-$RAIZ/supabase/migrations}"
CONFERENCIA_DA_INSTALACAO="${CONFERENCIA_DA_INSTALACAO:-$RAIZ/scripts/provisionar/conferir-instalacao.ts}"
ATAQUES=1
MANTER=0
for a in "$@"; do
  case "$a" in
    --sem-ataques) ATAQUES=0 ;;
    --manter) MANTER=1 ;;
    --docs) MODO=docs ;;
    *) echo "argumento desconhecido: $a" >&2; exit 2 ;;
  esac
done

if [ -z "${PG_BIN:-}" ]; then
  if command -v pg_config >/dev/null 2>&1 && [ -x "$(pg_config --bindir)/initdb" ]; then
    PG_BIN="$(pg_config --bindir)"
  else
    PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
  fi
fi
[ -x "$PG_BIN/initdb" ] || { echo "initdb não encontrado; defina PG_BIN" >&2; exit 2; }
command -v psql >/dev/null || { echo "psql não encontrado" >&2; exit 2; }
if [ "$MODO" = docs ]; then
  command -v python3 >/dev/null || { echo "python3 não encontrado" >&2; exit 2; }
fi

PORTA="${PG_PORTA:-$(( 40000 + RANDOM % 20000 ))}"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-qa-banco.XXXXXX")"
chmod 755 "$TMP"

# O initdb não roda como root: nesse caso o cluster é do usuário postgres.
COMO=()
if [ "$(id -u)" -eq 0 ]; then
  id postgres >/dev/null 2>&1 || { echo "rodando como root sem usuário postgres" >&2; exit 2; }
  chown postgres "$TMP"
  COMO=(runuser -u postgres --)
fi

parar() {
  if [ -f "$TMP/dados/postmaster.pid" ]; then
    ${COMO[@]+"${COMO[@]}"} "$PG_BIN/pg_ctl" -D "$TMP/dados" -m immediate -w stop >/dev/null 2>&1 || true
  fi
  if [ "$MANTER" -eq 1 ]; then
    echo "pasta mantida: $TMP"
  else
    rm -rf "$TMP"
  fi
}
trap parar EXIT

${COMO[@]+"${COMO[@]}"} "$PG_BIN/initdb" -D "$TMP/dados" -A trust -U postgres -E UTF8 --locale=C >"$TMP/initdb.log" 2>&1
${COMO[@]+"${COMO[@]}"} "$PG_BIN/pg_ctl" -D "$TMP/dados" -l "$TMP/postgres.log" -w \
  -o "-p $PORTA -k $TMP -c listen_addresses=" start >/dev/null

PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "$TMP" -p "$PORTA" -U postgres)

"${PSQL[@]}" -d postgres -c "create database t" >/dev/null
"${PSQL[@]}" -d t -f "$AQUI/stubs.sql" >/dev/null

if [ "$MODO" = migracoes ]; then
  # Fonte canônica: supabase/migrations/, na ordem do prefixo de data e hora,
  # que é a ordem em que o Supabase CLI aplica. Cada arquivo numa transação.
  ARQUIVOS=()
  while IFS= read -r f; do ARQUIVOS+=("$f"); done < <(find "$MIGRACOES" -maxdepth 1 -name '*.sql' | LC_ALL=C sort)
  [ "${#ARQUIVOS[@]}" -gt 0 ] || { echo "nenhuma migração em $MIGRACOES" >&2; exit 2; }
  echo "migrações: ${#ARQUIVOS[@]}"
  for i in 1 2; do
    for f in "${ARQUIVOS[@]}"; do
      "${PSQL[@]}" -d t --single-transaction -c "set client_min_messages = warning" -f "$f" \
        >"$TMP/migracao_$i.log" 2>&1 \
        || { echo "erro ao aplicar $(basename "$f") (vez $i):" >&2; tail -20 "$TMP/migracao_$i.log" >&2; exit 1; }
    done
    echo "migrações aplicadas (vez $i)"
  done
else
  # Modo histórico: o esquema de docs e os blocos ```sql de politicas-rls.md,
  # na ordem do documento.
  python3 - "$POLITICAS" "$TMP/politicas.sql" <<'PY'
import re, sys
texto = open(sys.argv[1], encoding='utf-8').read()
blocos = re.findall(r"```sql\n(.*?)```", texto, re.S)
open(sys.argv[2], 'w', encoding='utf-8').write("\n".join(blocos))
print('blocos sql de politicas-rls.md:', len(blocos))
PY
  for i in 1 2; do
    "${PSQL[@]}" -d t -c "set client_min_messages = warning" -f "$ESQUEMA" >"$TMP/esquema_$i.log" 2>&1 \
      || { echo "erro ao aplicar o esquema (vez $i):" >&2; tail -20 "$TMP/esquema_$i.log" >&2; exit 1; }
    "${PSQL[@]}" -d t -c "set client_min_messages = warning" -f "$TMP/politicas.sql" >"$TMP/politicas_$i.log" 2>&1 \
      || { echo "erro ao aplicar as políticas (vez $i):" >&2; tail -20 "$TMP/politicas_$i.log" >&2; exit 1; }
    echo "esquema e políticas aplicados (vez $i)"
  done
fi

# Bateria: helpers.sql cria o harness (schema teste); bateria.sql grava cada
# verificação em teste.r. ON_ERROR_STOP faz um erro de SQL abortar o ensaio.
PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
  -f "$AQUI/helpers.sql" -f "$AQUI/bateria.sql" >"$TMP/bateria.log" 2>&1 \
  || { echo "erro de SQL na bateria:" >&2; tail -20 "$TMP/bateria.log" >&2; exit 1; }
grep -E '^(TOTAL|FALHOU)' "$TMP/bateria.log" || true

if [ "$ATAQUES" -eq 1 ]; then
  for f in ataques ataques2 ataques3 ataques4; do
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/ataques/$f.sql" >"$TMP/$f.log" 2>&1 \
      || { echo "erro de SQL em ataques/$f.sql:" >&2; tail -20 "$TMP/$f.log" >&2; exit 1; }
  done
fi

# Spec 0003: autorização lida do banco. As funções vêm de uma migração nova,
# que o modo histórico (--docs) não aplica; por isso só no modo de migrações.
if [ "$MODO" = migracoes ]; then
  PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
    -f "$AQUI/autenticacao.sql" >"$TMP/autenticacao.log" 2>&1 \
    || { echo "erro de SQL em autenticacao.sql:" >&2; tail -20 "$TMP/autenticacao.log" >&2; exit 1; }
  # Spec 0004: grafo de estados, eventos e RPCs de registros. Só quando as
  # migrações da spec estão na pasta (provar-regressao.sh roda sem elas).
  if [ -f "$MIGRACOES/20261205150100_cria_rpcs_de_registro.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/registros.sql" >"$TMP/registros.log" 2>&1 \
      || { echo "erro de SQL em registros.sql:" >&2; tail -20 "$TMP/registros.log" >&2; exit 1; }
  fi
  # Spec 0005: SLA, despacho, envio e agenda. Recebe as fixtures de
  # tests/fixtures/sla-casos.json, as mesmas do Vitest (SD-111).
  if [ -f "$MIGRACOES/20261206120000_cria_despacho_e_agenda_de_jobs.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v sla_casos="$(cat "$RAIZ/tests/fixtures/sla-casos.json")" \
      -f "$AQUI/sla.sql" >"$TMP/sla.log" 2>&1 \
      || { echo "erro de SQL em sla.sql:" >&2; tail -20 "$TMP/sla.log" >&2; exit 1; }
  fi
  # Spec 0006: API e webhooks de entrada pelo papel feedsm_integracao.
  if [ -f "$MIGRACOES/20261206140000_cria_funcoes_da_api_e_dos_webhooks.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/integracoes.sql" >"$TMP/integracoes.log" 2>&1 \
      || { echo "erro de SQL em integracoes.sql:" >&2; tail -20 "$TMP/integracoes.log" >&2; exit 1; }
  fi
  # Spec 0007: catálogo, carrinho, aprovações e etapas. Recebe as fixtures do
  # formulário e do SLA, as mesmas do Vitest (CT-C13, CT-C26).
  if [ -f "$MIGRACOES/20261207100000_cria_catalogo_carrinho_e_fluxo.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v formulario_casos="$(cat "$RAIZ/tests/fixtures/formulario-casos.json")" \
      -v sla_casos="$(cat "$RAIZ/tests/fixtures/sla-casos.json")" \
      -f "$AQUI/catalogo.sql" >"$TMP/catalogo.log" 2>&1 \
      || { echo "erro de SQL em catalogo.sql:" >&2; tail -20 "$TMP/catalogo.log" >&2; exit 1; }
  fi
  # Spec 0009: problemas, mudanças e calendário. Recebe
  # tests/fixtures/mudancas-casos.json, o mesmo do Vitest (CT-P15). Antes de
  # lgpd.sql, que anonimiza o que os arquivos anteriores fecharam.
  if [ -f "$MIGRACOES/20261209100200_cria_efeitos_de_problemas_e_mudancas.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v mudancas_casos="$(cat "$RAIZ/tests/fixtures/mudancas-casos.json")" \
      -f "$AQUI/problemas-e-mudancas.sql" >"$TMP/problemas-e-mudancas.log" 2>&1 \
      || { echo "erro de SQL em problemas-e-mudancas.sql:" >&2; tail -20 "$TMP/problemas-e-mudancas.log" >&2; exit 1; }
  fi
  # Spec 0008: retenção, anonimização, pedidos e exportação do titular.
  # Recebe tests/fixtures/lgpd-casos.json, o mesmo do Vitest (CT-L07). Por
  # último: a retenção com o relógio adiantado anonimiza o que os arquivos
  # anteriores fecharam.
  if [ -f "$MIGRACOES/20261208100200_cria_anonimizacao_e_retencao.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v lgpd_casos="$(cat "$RAIZ/tests/fixtures/lgpd-casos.json")" \
      -f "$AQUI/lgpd.sql" >"$TMP/lgpd.log" 2>&1 \
      || { echo "erro de SQL em lgpd.sql:" >&2; tail -20 "$TMP/lgpd.log" >&2; exit 1; }
  fi
  # Spec 0010: base de conhecimento. Recebe tests/fixtures/conhecimento-casos.json,
  # o mesmo do Vitest (CT-K13). Depois de lgpd.sql: fixtures próprias (cb000000),
  # que a retenção com o relógio adiantado não alcança.
  if [ -f "$MIGRACOES/20261210100200_cria_rpcs_de_conhecimento.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v conhecimento_casos="$(cat "$RAIZ/tests/fixtures/conhecimento-casos.json")" \
      -f "$AQUI/conhecimento.sql" >"$TMP/conhecimento.log" 2>&1 \
      || { echo "erro de SQL em conhecimento.sql:" >&2; tail -20 "$TMP/conhecimento.log" >&2; exit 1; }
  fi
  # Spec 0011: pessoas, grupos, papéis e sessões. Recebe
  # tests/fixtures/administracao-casos.json, o mesmo do Vitest (CT-U08).
  # Por último: fixtures próprias (ad000000) e o corte de sessões.
  if [ -f "$MIGRACOES/20261211100100_cria_rpcs_de_pessoas_e_grupos.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v administracao_casos="$(cat "$RAIZ/tests/fixtures/administracao-casos.json")" \
      -f "$AQUI/administracao.sql" >"$TMP/administracao.log" 2>&1 \
      || { echo "erro de SQL em administracao.sql:" >&2; tail -20 "$TMP/administracao.log" >&2; exit 1; }
  fi
  # Spec 0012: contas no Auth, repasse, convite e importação. Por último:
  # fixtures próprias (ce000000) e a retenção com o relógio adiantado.
  if [ -f "$MIGRACOES/20261212100000_amplia_pedidos_de_conta.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/contas.sql" >"$TMP/contas.log" 2>&1 \
      || { echo "erro de SQL em contas.sql:" >&2; tail -20 "$TMP/contas.log" >&2; exit 1; }
  fi
  # Spec 0019: leitura do convite e aceite da política. Antes da
  # configuração: fixtures próprias (c1900000); devolve o bootstrap como
  # estava.
  if [ -f "$MIGRACOES/20261218100000_cria_leitura_do_convite_e_aceite_da_politica.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/convite.sql" >"$TMP/convite.log" 2>&1 \
      || { echo "erro de SQL em convite.sql:" >&2; tail -20 "$TMP/convite.log" >&2; exit 1; }
  fi
  # Revisão da spec 0019: a reserva do limite em série por chave (duas
  # conexões pelo dblink) e a trilha do cadastro do segundo fator. Antes da
  # configuração: fixtures próprias (e1900000).
  if [ -f "$MIGRACOES/20261218100300_cria_reserva_atomica_do_limite.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/entrada.sql" >"$TMP/entrada.log" 2>&1 \
      || { echo "erro de SQL em entrada.sql:" >&2; tail -20 "$TMP/entrada.log" >&2; exit 1; }
  fi
  # Spec 0020: provisionamento do primeiro administrador e espelho da
  # demonstração. Antes da configuração: fixtures próprias (c2000000); tira
  # e devolve os administradores, o bootstrap e o espelho como estavam.
  # PEND-335: a PRV13 roda a consulta da leitura sob RLS de lerFatos, lida do
  # próprio script (da linha `const [leitura] = await tx` com a crase até o
  # primeiro fim em crase e ponto e vírgula), nunca uma cópia à mão.
  if [ -f "$MIGRACOES/20261219100000_cria_provisionamento_do_primeiro_administrador.sql" ]; then
    awk '/^    const \[leitura\] = await tx`$/{dentro=1; next} dentro && /`;$/{sub(/`;$/, ""); print; exit} dentro{print}' \
      "$CONFERENCIA_DA_INSTALACAO" >"$TMP/leitura_sob_rls.sql"
    grep -q 'row_security_active(c.oid)' "$TMP/leitura_sob_rls.sql" && ! grep -q '[`$]' "$TMP/leitura_sob_rls.sql" \
      || { echo "consulta da leitura sob RLS não encontrada em $CONFERENCIA_DA_INSTALACAO" >&2; exit 1; }
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v leitura_sob_rls="$(cat "$TMP/leitura_sob_rls.sql")" \
      -f "$AQUI/provisionamento.sql" >"$TMP/provisionamento.log" 2>&1 \
      || { echo "erro de SQL em provisionamento.sql:" >&2; tail -20 "$TMP/provisionamento.log" >&2; exit 1; }
  fi
  # Spec 0014: notificações e integrações de saída. Recebe
  # tests/fixtures/saida-casos.json, o mesmo do Vitest (CT-X02). Antes da
  # configuração: fixtures próprias (ab000000).
  if [ -f "$MIGRACOES/20261214100000_amplia_notificacoes_e_webhooks_de_saida.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v saida_casos="$(cat "$RAIZ/tests/fixtures/saida-casos.json")" \
      -f "$AQUI/saida.sql" >"$TMP/saida.log" 2>&1 \
      || { echo "erro de SQL em saida.sql:" >&2; tail -20 "$TMP/saida.log" >&2; exit 1; }
  fi
  # Spec 0016: canal do Teams, recifragem da chave de dados e avisos de
  # conta. Recebe tests/fixtures/canais-casos.json, o mesmo do Vitest
  # (CT-Y02). Antes da configuração: fixtures próprias (ca000000).
  if [ -f "$MIGRACOES/20261216100200_cria_saida_ao_canal_recifragem_e_avisos.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v canais_casos="$(cat "$RAIZ/tests/fixtures/canais-casos.json")" \
      -f "$AQUI/canais.sql" >"$TMP/canais.log" 2>&1 \
      || { echo "erro de SQL em canais.sql:" >&2; tail -20 "$TMP/canais.log" >&2; exit 1; }
  fi
  # Spec 0017: limite de e-mails por hora, alcance das regras, filtro por
  # grupo, teste, reenvio e canal com problema. Recebe
  # tests/fixtures/regras-casos.json, o mesmo do Vitest (CT-Z02). Antes da
  # configuração: fixtures próprias (c7000000). Depende da parte 2, que
  # nenhuma prova remove (as Provas 19 e 20 tiram as partes 3 e 4; as
  # Provas 21 a 30 tiram ou trocam as correções da 0.16.1 e da 0.17.1). Abre duas
  # conexões pelo dblink (LIM14).
  if [ -f "$MIGRACOES/20261217100100_cria_resumo_alcance_teste_e_reenvio.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v regras_casos="$(cat "$RAIZ/tests/fixtures/regras-casos.json")" \
      -f "$AQUI/limites-e-regras.sql" >"$TMP/limites-e-regras.log" 2>&1 \
      || { echo "erro de SQL em limites-e-regras.sql:" >&2; tail -20 "$TMP/limites-e-regras.log" >&2; exit 1; }
  fi
  # Spec 0021: leituras de acesso da administração, reautenticação recente,
  # relógio dos fatores e aviso de texto fixo. Recebe
  # tests/fixtures/reautenticacao-casos.json, o mesmo do Vitest (CT-D14).
  # Antes da configuração: fixtures próprias (c2100000). Depende da
  # migração 2 da spec, que nenhuma prova remove (as Provas 53 a 60 e 63 trocam
  # linhas dela com sed). Abre conexões pelo dblink (TAD14l, TAD14m, TAD16e,
  # TAD18). A TAD17 roda de novo o bloco da carga inicial dessa migração, lido
  # da pasta de migrações em uso (a Prova 63 o sabota com sed), sobre fatores
  # que já existem (R020A-02).
  REAUT_MIGRACAO="$MIGRACOES/20261220100100_cria_reautenticacao_e_relogio_dos_fatores.sql"
  if [ -f "$REAUT_MIGRACAO" ]; then
    sed -n '/^do \$carga\$$/,/^\$carga\$;$/p' "$REAUT_MIGRACAO" >"$TMP/carga_dos_fatores.sql"
    grep -q '^\$carga\$;$' "$TMP/carga_dos_fatores.sql" \
      || { echo "bloco da carga inicial não encontrado em $(basename "$REAUT_MIGRACAO")" >&2; exit 1; }
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v reautenticacao_casos="$(cat "$RAIZ/tests/fixtures/reautenticacao-casos.json")" \
      -v carga_dos_fatores="$TMP/carga_dos_fatores.sql" \
      -f "$AQUI/administracao-telas.sql" >"$TMP/administracao-telas.log" 2>&1 \
      || { echo "erro de SQL em administracao-telas.sql:" >&2; tail -20 "$TMP/administracao-telas.log" >&2; exit 1; }
  fi
  # 0.20.3 (PEND-296, PEND-263, PEND-285): os avisos de segurança por tipo,
  # com texto fixo e janela própria. Depois de administracao-telas.sql (não
  # roda o tique) e antes da configuração: fixtures próprias (c2200000).
  # Abre duas conexões pelo dblink (AVS06, a vez com chamadas simultâneas).
  if [ -f "$MIGRACOES/20261222100000_cria_aviso_de_seguranca_por_tipo.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/avisos.sql" >"$TMP/avisos.log" 2>&1 \
      || { echo "erro de SQL em avisos.sql:" >&2; tail -20 "$TMP/avisos.log" >&2; exit 1; }
  fi
  # PEND-358 (spec 0021, emenda da PEND-358): sempre um administrador
  # ativo, também com chamadas paralelas (TAD23, prefixo c2300000). Depois
  # dos avisos e antes da configuração: tira os administradores dos arquivos
  # anteriores e os devolve no fim. Usa teste.estado e teste.em, do
  # administracao-telas.sql, e abre três conexões pelo dblink.
  if [ -f "$MIGRACOES/20261225100000_cria_trava_dos_administradores.sql" ] && [ -f "$REAUT_MIGRACAO" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/ultimo-administrador.sql" >"$TMP/ultimo-administrador.log" 2>&1 \
      || { echo "erro de SQL em ultimo-administrador.sql:" >&2; tail -20 "$TMP/ultimo-administrador.log" >&2; exit 1; }
  fi
  # Spec 0023: as leituras do console do atendimento, assumir e classificar
  # (ATD, prefixo c2400000). Antes da configuração. Usa teste.estado e
  # teste.em, do administracao-telas.sql, e abre duas conexões pelo dblink
  # (ATD06, a corrida do assumir).
  if [ -f "$MIGRACOES/20261226200100_cria_assumir_e_classificar.sql" ] && [ -f "$REAUT_MIGRACAO" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/atendimento.sql" >"$TMP/atendimento.log" 2>&1 \
      || { echo "erro de SQL em atendimento.sql:" >&2; tail -20 "$TMP/atendimento.log" >&2; exit 1; }
  fi
  # Spec 0025 (terceira leva do portal): as funções do solicitante (POR,
  # prefixo c2500000). Depois do ultimo-administrador.sql e antes da
  # configuração; usa teste.estado, teste.ataque e teste.em, do
  # administracao-telas.sql, e abre duas conexões pelo dblink.
  if [ -f "$MIGRACOES/20261227100300_cria_leituras_do_solicitante.sql" ] && [ -f "$REAUT_MIGRACAO" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/portal-solicitante.sql" >"$TMP/portal-solicitante.log" 2>&1 \
      || { echo "erro de SQL em portal-solicitante.sql:" >&2; tail -20 "$TMP/portal-solicitante.log" >&2; exit 1; }
  fi
  # Spec 0024, leva A1: guardas do incidente, duplicado e fechamento (AIN,
  # prefixo c2700000). Depois do portal-solicitante.sql e antes da
  # configuração; usa teste.em e as origens do integracoes.sql.
  if [ -f "$MIGRACOES/20261229100400_fechar_incidentes_sem_resposta.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t -v lista_c17="{$LISTA_C17}" \
      -f "$AQUI/incidente-atendimento.sql" >"$TMP/incidente-atendimento.log" 2>&1 \
      || { echo "erro de SQL em incidente-atendimento.sql:" >&2; tail -20 "$TMP/incidente-atendimento.log" >&2; exit 1; }
  fi
  # Spec 0028, entrega A: as leituras da central de aprovações e a decisão
  # (ARA, prefixo c2900000). Depois do portal-solicitante.sql e antes da
  # configuração; usa teste.estado, teste.ataque e teste.em e abre três
  # conexões pelo dblink.
  if [ -f "$REAUT_MIGRACAO" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/requisicoes-atendimento.sql" >"$TMP/requisicoes-atendimento.log" 2>&1 \
      || { echo "erro de SQL em requisicoes-atendimento.sql:" >&2; tail -20 "$TMP/requisicoes-atendimento.log" >&2; exit 1; }
  fi
  # Spec 0029: as leituras da base e a busca global (ACO, prefixo
  # c3000000). Depois do portal-solicitante.sql e antes da configuração.
  if [ -f "$MIGRACOES/20270101100000_cria_leituras_da_base_de_conhecimento.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v busca_casos="$(cat "$RAIZ/tests/fixtures/busca-casos.json")" \
      -f "$AQUI/conhecimento-atendimento.sql" >"$TMP/conhecimento-atendimento.log" 2>&1 \
      || { echo "erro de SQL em conhecimento-atendimento.sql:" >&2; tail -20 "$TMP/conhecimento-atendimento.log" >&2; exit 1; }
  fi
  # Spec 0035, entrega A: revisões, rever até e avaliação (BCN, prefixo
  # c3500000). Antes da configuração.
  if [ -f "$MIGRACOES/20270115100000_cria_revisoes_do_artigo.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v imagens_casos="$(cat "$RAIZ/tests/fixtures/imagens-casos.json")" \
      -f "$AQUI/base-wiki.sql" >"$TMP/base-wiki.log" 2>&1 \
      || { echo "erro de SQL em base-wiki.sql:" >&2; tail -20 "$TMP/base-wiki.log" >&2; exit 1; }
  fi
  # Spec 0026: mudanças no console de atendimento (AMU, prefixo c2600000).
  # Antes da configuração: troca e devolve demo_dedicada e
  # mfa_obrigatorio_papeis da instalação.
  if [ -f "$MIGRACOES/20261228100000_cria_leituras_de_mudanca_do_atendimento.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/atendimento-mudancas.sql" >"$TMP/atendimento-mudancas.log" 2>&1 \
      || { echo "erro de SQL em atendimento-mudancas.sql:" >&2; tail -20 "$TMP/atendimento-mudancas.log" >&2; exit 1; }
  fi
  # Spec 0027: problemas no atendimento e configuração de mudanças (APB).
  if [ -f "$MIGRACOES/20261230100000_cria_leituras_de_problema_do_atendimento.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/problemas-atendimento.sql" >"$TMP/problemas-atendimento.log" 2>&1 \
      || { echo "erro de SQL em problemas-atendimento.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/problemas-atendimento.log" >&2; exit 1; }
  fi
  # R0024B-13 (PEND-590): quem pode abrir tarefa filha (TFL, prefixo
  # c2b00000). Usa teste.em; antes da configuração.
  if [ -f "$MIGRACOES/20270103100000_exige_atender_o_pai_na_tarefa_filha.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/tarefas-filhas.sql" >"$TMP/tarefas-filhas.log" 2>&1 \
      || { echo "erro de SQL em tarefas-filhas.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/tarefas-filhas.log" >&2; exit 1; }
  fi
  # Correções da 0.32 (C32, prefixo c2d00000): filha sob pai encerrado,
  # restritiva do lote nas leituras de problema e versão nula. Antes da
  # configuração.
  if [ -f "$MIGRACOES/20270106100100_aplica_lote_nas_leituras_de_problema.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/correcoes-0-32.sql" >"$TMP/correcoes-0-32.log" 2>&1 \
      || { echo "erro de SQL em correcoes-0-32.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/correcoes-0-32.log" >&2; exit 1; }
  fi
  # Spec 0024, leva B (entrega B1): registro no atendimento, mudança recente
  # e tomar de outra pessoa (AIB, prefixo c2a00000). Antes da configuração.
  if [ -f "$MIGRACOES/20270104100200_assumir_de_outro.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v sla_casos="$(cat "$RAIZ/tests/fixtures/sla-previa-casos.json")" \
      -f "$AQUI/incidente-registro.sql" >"$TMP/incidente-registro.log" 2>&1 \
      || { echo "erro de SQL em incidente-registro.sql:" >&2; tail -20 "$TMP/incidente-registro.log" >&2; exit 1; }
  fi
  # Spec 0030, fase C: o sino (CSN17 a CSN27, prefixo c2c20000). Usa
  # teste.em e teste.como_sessao; antes da configuração.
  if [ -f "$MIGRACOES/20270105300000_cria_leituras_de_notificacoes.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/sino.sql" >"$TMP/sino.log" 2>&1 \
      || { echo "erro de SQL em sino.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/sino.log" >&2; exit 1; }
  fi
  # Spec 0030, fase B: acessos da conta e troca de senha própria (CSG,
  # prefixo c2c10000). Antes da configuração.
  if [ -f "$MIGRACOES/20270105200000_cria_acessos_e_troca_de_senha_propria.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/conta-seguranca.sql" >"$TMP/conta-seguranca.log" 2>&1 \
      || { echo "erro de SQL em conta-seguranca.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/conta-seguranca.log" >&2; exit 1; }
  fi
  # Spec 0030, fase A: perfil, preferências e despacho (CDP, prefixo
  # c2c00000). Recebe as fixtures do perfil; antes da configuração.
  if [ -f "$MIGRACOES/20270105100200_aplica_preferencias_no_despacho.sql" ] \
     && [ -f "$MIGRACOES/20261217100100_cria_resumo_alcance_teste_e_reenvio.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v conta_casos="$(cat "$RAIZ/tests/fixtures/conta-casos.json")" \
      -f "$AQUI/conta-da-pessoa.sql" >"$TMP/conta-da-pessoa.log" 2>&1 \
      || { echo "erro de SQL em conta-da-pessoa.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/conta-da-pessoa.log" >&2; exit 1; }
  fi
  # Spec 0034, entrega A (ADG, prefixo c3100000): identificação da
  # instalação, revogação da leitura direta da trilha e quem confirmou a
  # base legal. Antes da configuração: guarda e devolve a instalação.
  if [ -f "$MIGRACOES/20270113100000_cria_identificacao_da_instalacao.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v identificacao_casos="$(cat "$RAIZ/tests/fixtures/identificacao-casos.json")" \
      -f "$AQUI/administracao-golive.sql" >"$TMP/administracao-golive.log" 2>&1 \
      || { echo "erro de SQL em administracao-golive.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/administracao-golive.log" >&2; exit 1; }
  fi
  # Spec 0034, entrega B (ADB, prefixo c3200000): leitura da trilha de
  # auditoria pela sessão. Antes da configuração.
  if [ -f "$MIGRACOES/20270114101000_cria_leitura_da_trilha.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/administracao-auditoria.sql" >"$TMP/administracao-auditoria.log" 2>&1 \
      || { echo "erro de SQL em administracao-auditoria.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/administracao-auditoria.log" >&2; exit 1; }
  fi
  # Spec 0024, leva C1 (AIC, prefixo c3400000): aprovações do registro e
  # erro conhecido do serviço. Antes da configuração.
  if [ -f "$MIGRACOES/20270114101200_cria_leituras_da_leva_c.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v aic_tem_filhos="$([ -f "$MIGRACOES/20270114101400_cria_resposta_e_resolucao_aos_filhos.sql" ] && echo 1 || echo 0)" \
      -v aic_tem_copia="$([ -f "$MIGRACOES/20270114101300_cria_copia_do_incidente.sql" ] && echo 1 || echo 0)" \
      -f "$AQUI/incidente-comunicacao.sql" >"$TMP/incidente-comunicacao.log" 2>&1 \
      || { echo "erro de SQL em incidente-comunicacao.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/incidente-comunicacao.log" >&2; exit 1; }
  fi
  # Spec 0033: administração de processo, SLA, parâmetros e autenticação
  # (APS, prefixo c3300000). Antes da configuração.
  if [ -f "$MIGRACOES/20270112100200_retoma_relogio_pausado.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v sla_padrao="$(cat "$RAIZ/tests/fixtures/sla-padrao.json")" \
      -f "$AQUI/administracao-processo.sql" >"$TMP/administracao-processo.log" 2>&1 \
      || { echo "erro de SQL em administracao-processo.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/administracao-processo.log" >&2; exit 1; }
  fi
  # Spec 0032 (entrega A): administração do catálogo, dos modelos de tarefas
  # e dos portais (ADC). Recebe tests/fixtures/definicao-casos.json, o mesmo
  # do Vitest (CT-CA01). Guarda e devolve a instalação.
  if [ -f "$MIGRACOES/20270111100000_amplia_catalogo_para_administracao.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v definicao_casos="$(cat "$RAIZ/tests/fixtures/definicao-casos.json")" \
      -v marca_casos="$(cat "$RAIZ/tests/fixtures/marca-casos.json")" \
      -v adc_tem_marca="$([ -f "$MIGRACOES/20270114101700_cria_identidade_e_marca.sql" ] && echo 1 || echo 0)" \
      -f "$AQUI/catalogo-administracao.sql" >"$TMP/catalogo-administracao.log" 2>&1 \
      || { echo "erro de SQL em catalogo-administracao.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/catalogo-administracao.log" >&2; exit 1; }
  fi
  # Spec 0031: estrutura, grupos, categorias e serviços (AES, prefixo
  # c2e00000): a contagem de uso, a explicação de acesso sem o sensível, o
  # aviso do grupo que abre sensível e as guardas do lote. Guarda e devolve a
  # instalação.
  if [ -f "$MIGRACOES/20270110100000_cria_contagem_de_uso_de_categorias.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -f "$AQUI/administracao-estrutura.sql" >"$TMP/administracao-estrutura.log" 2>&1 \
      || { echo "erro de SQL em administracao-estrutura.sql:" >&2; grep -m3 -A3 "ERROR" "$TMP/administracao-estrutura.log" >&2; exit 1; }
  fi
  # Spec 0013: configuração da instalação e do processo. Recebe
  # tests/fixtures/configuracao-casos.json, o mesmo do Vitest (CT-W02). Por
  # último de todos: fixtures próprias (cf000000) e o go-live concluído, que
  # muda a instalação para sempre.
  if [ -f "$MIGRACOES/20261213100100_cria_rpcs_de_configuracao.sql" ]; then
    PGOPTIONS="-c client_min_messages=warning" "${PSQL[@]}" -d t \
      -v configuracao_casos="$(cat "$RAIZ/tests/fixtures/configuracao-casos.json")" \
      -f "$AQUI/configuracao.sql" >"$TMP/configuracao.log" 2>&1 \
      || { echo "erro de SQL em configuracao.sql:" >&2; tail -20 "$TMP/configuracao.log" >&2; exit 1; }
  fi
fi

RESUMO="$("${PSQL[@]}" -d t -At -c "select count(*) || ' ' || count(*) filter (where ok) || ' ' || count(*) filter (where not ok) from teste.r")"
read -r TOTAL PASSOU FALHOU <<<"$RESUMO"
POR_PREFIXO="$("${PSQL[@]}" -d t -At -F ' ' -c "select case when nome ~ '^[RST][0-9]' then 'ataques' when nome like 'AUT%' then 'autenticacao' when nome like 'REG%' then 'registros' when nome ~ '^(SLA|DSP)[0-9]' then 'sla' when nome ~ '^INT[0-9]' then 'integracoes' when nome ~ '^CAT[0-9]' then 'catalogo' when nome ~ '^LGP[0-9]' then 'lgpd' when nome ~ '^(PRB|MUD)[0-9]' then 'problemas_e_mudancas' when nome ~ '^KB[0-9]' then 'conhecimento' when nome ~ '^ADM[0-9]' then 'administracao' when nome ~ '^CNT[0-9]' then 'contas' when nome ~ '^CFG[0-9]' then 'configuracao' when nome ~ '^SAI[0-9]' then 'saida' when nome ~ '^CAN[0-9]' then 'canais' when nome ~ '^LIM[0-9]' then 'limites_e_regras' when nome ~ '^CNV[0-9]' then 'convite' when nome ~ '^ENT[0-9]' then 'entrada' when nome ~ '^PRV[0-9]' then 'provisionamento' when nome ~ '^TAD[0-9]' then 'administracao_telas' when nome ~ '^AVS[0-9]' then 'avisos' when nome ~ '^ATD[0-9]' then 'atendimento' when nome ~ '^POR[0-9]' then 'portal_solicitante' when nome ~ '^ARA[0-9]' then 'requisicoes_atendimento' when nome ~ '^ACO[0-9]' then 'conhecimento_atendimento' when nome ~ '^AIN[0-9]' then 'incidente_atendimento' when nome ~ '^AIB[0-9]' then 'incidente_registro' when nome ~ '^AMU[0-9]' then 'atendimento_mudancas' when nome ~ '^TFL[0-9]' then 'tarefas_filhas' when nome ~ '^CDP[0-9]' then 'conta_da_pessoa' when nome ~ '^CSG[0-9]' then 'conta_seguranca' when nome ~ '^C32[a-z]' then 'correcoes_0_32' when nome ~ '^CSN[0-9]' then 'sino' when nome ~ '^ADG[0-9]' then 'administracao_golive' when nome ~ '^ADB[0-9]' then 'administracao_auditoria' when nome ~ '^AIC[0-9]' then 'incidente_comunicacao' when nome ~ '^APS[0-9]' then 'administracao_processo' else 'bateria' end, count(*), count(*) filter (where ok) from teste.r group by 1 order by 1")"
echo "$POR_PREFIXO" | while read -r g t p; do echo "  $g: $p de $t"; done
"${PSQL[@]}" -d t -At -c "select 'FALHOU: ' || nome || ' | ' || coalesce(obs, '') from teste.r where not ok order by n"
echo "TOTAL=$TOTAL PASSOU=$PASSOU FALHOU=$FALHOU"
[ "$FALHOU" -eq 0 ] && [ "$TOTAL" -gt 0 ]
