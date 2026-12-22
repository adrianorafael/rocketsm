# Carregado por regressao-paralela.sh. escolher_desde <commit> troca
# ESCOLHIDAS pelas provas ligadas ao que mudou desde o commit (inclui o que
# ainda não foi commitado). É uma heurística: na dúvida roda tudo, e o ponto
# de controle roda tudo de qualquer jeito. Usa AQUI, RAIZ, SCRIPT, BASE,
# PARALELO e TODAS.

tudo() {
  echo "PROVAS_DESDE: $1; rodando todas as provas"
  ESCOLHIDAS=("${TODAS[@]}")
}

# Linhas de código do script, sem comentários nem linhas em branco.
codigo_do_script() { grep -vE '^[[:space:]]*(#|$)' || true; }

escolher_desde() {
  local desde="$1" mudou f n
  git -C "$RAIZ" rev-parse --verify --quiet "$desde^{commit}" >/dev/null \
    || { echo "PROVAS_DESDE: commit desconhecido: $desde" >&2; exit 2; }
  mudou="$( { git -C "$RAIZ" diff --name-only --no-renames "$desde" --; git -C "$RAIZ" ls-files --others --exclude-standard; } | LC_ALL=C sort -u)"

  local migracoes=() ensaios=() novas=()
  while IFS= read -r f; do
    case "$f" in
      supabase/migrations/*.sql) migracoes+=("${f##*/}") ;;
      scripts/provisionar/conferir-instalacao.ts) ensaios+=("qa/banco/provisionamento.sql") ;;
      qa/banco/README.md) ;;
      qa/banco/stubs.sql | qa/banco/helpers.sql | qa/banco/bateria.sql) tudo "mudou $f, base de todo o ensaio"; return ;;
      qa/banco/provar-regressao.sh)
        local antes depois
        antes="$(git -C "$RAIZ" show "$desde:$f" | codigo_do_script)"
        depois="$(codigo_do_script <"$RAIZ/$f")"
        # Só acréscimo no fim dá para mapear: as provas novas.
        [ "${depois:0:${#antes}}" = "$antes" ] || { tudo "o código de $f mudou além de provas novas no fim"; return; }
        while IFS= read -r n; do novas+=("$n"); done \
          < <(printf '%s\n' "${depois:${#antes}}" | sed -n 's/^provar_sem \([0-9][0-9]*\) .*/\1/p')
        ;;
      qa/banco/*.sql) ensaios+=("$f") ;;
      qa/banco/*) tudo "mudou $f, parte da máquina do ensaio"; return ;;
      tests/fixtures/*casos.json | tests/fixtures/*formatos.json) tudo "mudou a fixture $f, lida pelo ensaio"; return ;;
    esac
  done <<<"$mudou"

  if [ "$((${#migracoes[@]} + ${#ensaios[@]} + ${#novas[@]}))" -eq 0 ]; then
    echo "PROVAS_DESDE: nada que o ensaio do banco leia mudou desde $desde"
    ESCOLHIDAS=()
    return
  fi

  printf '%s\n' "${TODAS[@]}" | xargs -P "$PARALELO" -I{} bash "$AQUI/regressao-paralela.sh" --mapear {}

  local marcadas="$BASE/marcadas" m
  : >"$marcadas"
  for n in ${novas[@]+"${novas[@]}"}; do echo "$n" >>"$marcadas"; done
  for n in "${TODAS[@]}"; do
    # Sem mapa não há como saber o que a prova toca: entra.
    grep -q '^E ' "$BASE/$n.mapa" 2>/dev/null || echo "$n" >>"$marcadas"
  done

  for m in ${migracoes[@]+"${migracoes[@]}"}; do
    local coberta=0
    for n in "${TODAS[@]}"; do
      if grep -qx "M $m" "$BASE/$n.mapa" 2>/dev/null; then
        echo "$n" >>"$marcadas"
        # Prova que tira dezenas de migrações (a 1) não conta como cobertura.
        [ "$(grep -c '^M ' "$BASE/$n.mapa")" -gt 10 ] || coberta=1
      fi
    done
    # Função recriada por uma migração alterada: toda prova que mexe num
    # arquivo que a define pode ter passado a valer sobre a cópia antiga.
    if [ -f "$RAIZ/supabase/migrations/$m" ]; then
      local funcao
      while IFS= read -r funcao; do
        local definem
        definem="$(grep -liE "create (or replace )?function +${funcao//./\\.} *\(" "$RAIZ"/supabase/migrations/*.sql | sed 's|.*/|M |' || true)"
        for n in "${TODAS[@]}"; do
          [ -f "$BASE/$n.mapa" ] || continue
          [ "$(grep -c '^M ' "$BASE/$n.mapa")" -le 10 ] || continue
          if grep -qxF "$definem" "$BASE/$n.mapa"; then
            echo "$n" >>"$marcadas"
            coberta=1
          fi
        done
      done < <(grep -oiE 'create (or replace )?function +[a-z_]+\.[a-z_0-9]+' "$RAIZ/supabase/migrations/$m" | awk '{print $NF}' | LC_ALL=C sort -u)
    fi
    [ "$coberta" -eq 1 ] || { tudo "nenhuma prova cita a migração $m nem uma função dela"; return; }
  done

  for f in ${ensaios[@]+"${ensaios[@]}"}; do
    for n in "${TODAS[@]}"; do
      local codigo
      for codigo in $(sed -n 's/^E //p' "$BASE/$n.mapa" 2>/dev/null); do
        # A verificação esperada mora no arquivo alterado, ou em nenhum (nome
        # montado no SQL): a prova entra.
        if grep -qE "'$codigo([ ']|\$)" "$RAIZ/$f" 2>/dev/null \
          || ! grep -rqE "'$codigo([ ']|\$)" "$AQUI" --include='*.sql'; then
          echo "$n" >>"$marcadas"
          break
        fi
      done
    done
  done

  ESCOLHIDAS=()
  for n in "${TODAS[@]}"; do
    if grep -qx "$n" "$marcadas"; then ESCOLHIDAS+=("$n"); fi
  done
  echo "PROVAS_DESDE: ${#ESCOLHIDAS[@]} de ${#TODAS[@]} provas ligadas ao que mudou desde $desde"
}
