-- ---------------------------------------------------------------------
-- 20261205121000_cria_politicas_do_papel_de_integracao.sql
-- Grants e políticas do papel feedsm_integracao (ADR 0008).
--
-- Origem: docs/05-dados/politicas-rls.md, bloco sql 19 (seção 8.3), copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- Privilégios do papel de integração, coluna a coluna.
grant select on public.tarefas, public.incidentes, public.requisicoes, public.itens_requisicao,
  public.notas_publicas, public.notas_privadas, public.anexos, public.entregas_recebidas,
  public.eventos_recebidos, public.chaves_idempotencia, public.mensagens_email
  to feedsm_integracao;
grant select (id, nome) on public.grupos to feedsm_integracao;
grant insert (tipo, pai_id, estado, titulo, descricao, impacto, urgencia, prioridade, solicitante_id,
              grupo_atribuido_id, categoria_id, servico_id, sistemas_afetados, canal_abertura,
              origem_integracao_id, portal_id)
  on public.tarefas to feedsm_integracao;
grant update (estado, motivo_espera, descricao, impacto, urgencia, prioridade, resolvido_em)
  on public.tarefas to feedsm_integracao;
grant insert (id, chave_correlacao) on public.incidentes to feedsm_integracao;
grant update (codigo_resolucao, notas_resolucao, chave_correlacao, ocorrencias, ultima_ocorrencia_em)
  on public.incidentes to feedsm_integracao;
grant insert (id) on public.requisicoes to feedsm_integracao;
grant insert (id, item_catalogo_id, versao_formulario_id, beneficiario_id, quantidade, respostas)
  on public.itens_requisicao to feedsm_integracao;
grant insert (tarefa_id, corpo, origem, origem_integracao_id) on public.notas_publicas, public.notas_privadas
  to feedsm_integracao;
grant insert (tarefa_id, nota_publica_id, nota_privada_id, visibilidade, caminho, nome_original, mime,
              tamanho, sha256, origem_integracao_id)
  on public.anexos to feedsm_integracao;
grant insert, update on public.entregas_recebidas, public.eventos_recebidos, public.chaves_idempotencia
  to feedsm_integracao;
grant insert on public.mensagens_email to feedsm_integracao;
grant usage on all sequences in schema public to feedsm_integracao;

-- Registros.
drop policy if exists tarefas_select_integracao on public.tarefas;
create policy tarefas_select_integracao on public.tarefas
  for select to feedsm_integracao
  using (
    not sensivel
    and (
      -- O que a própria origem criou (necessário também para o RETURNING do insert).
      ( origem_integracao_id = (select privado.origem_atual())
        and ( (tipo = 'incidente' and ((select privado.origem_tem_escopo('incidentes:ler'))
                                       or (select privado.origem_tem_escopo('incidentes:escrever'))))
           or (tipo in ('requisicao', 'item_requisicao') and ((select privado.origem_tem_escopo('requisicoes:ler'))
                                                             or (select privado.origem_tem_escopo('requisicoes:escrever')))) ) )
      -- INC de grupo alcançado.
      or ( tipo = 'incidente'
           and grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[])
           and ((select privado.origem_tem_escopo('incidentes:ler'))
                or (select privado.origem_tem_escopo('incidentes:escrever'))) )
    )
  );

drop policy if exists tarefas_insert_integracao on public.tarefas;
create policy tarefas_insert_integracao on public.tarefas
  for insert to feedsm_integracao
  with check (
    origem_integracao_id = (select privado.origem_atual())
    and not sensivel and responsavel_id is null and aberto_por_id is null
    and solicitante_id is not null
    and canal_abertura in ('api', 'webhook', 'monitoramento', 'email')
    and (grupo_atribuido_id is null or grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[]))
    and ( (tipo = 'incidente' and pai_id is null and (select privado.origem_tem_escopo('incidentes:escrever')))
       or (tipo = 'requisicao' and pai_id is null and (select privado.origem_tem_escopo('requisicoes:escrever')))
       -- REV-016: RITM só sob REQ que a própria origem criou.
       or (tipo = 'item_requisicao' and (select privado.origem_tem_escopo('requisicoes:escrever'))
           and privado.integracao_criou(pai_id)) )
  );

drop policy if exists tarefas_update_integracao on public.tarefas;
create policy tarefas_update_integracao on public.tarefas
  for update to feedsm_integracao
  using (tipo = 'incidente' and (select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id))
  with check (tipo = 'incidente' and not sensivel
              and (origem_integracao_id = (select privado.origem_atual())
                   or grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[])));

-- Extensões.
drop policy if exists incidentes_select_integracao on public.incidentes;
create policy incidentes_select_integracao on public.incidentes
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = incidentes.id));
drop policy if exists incidentes_insert_integracao on public.incidentes;
create policy incidentes_insert_integracao on public.incidentes
  for insert to feedsm_integracao
  with check (exists (select 1 from public.tarefas t
                       where t.id = incidentes.id and t.origem_integracao_id = (select privado.origem_atual())));
drop policy if exists incidentes_update_integracao on public.incidentes;
create policy incidentes_update_integracao on public.incidentes
  for update to feedsm_integracao
  using ((select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id))
  with check ((select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id));

drop policy if exists requisicoes_select_integracao on public.requisicoes;
create policy requisicoes_select_integracao on public.requisicoes
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = requisicoes.id));
drop policy if exists requisicoes_insert_integracao on public.requisicoes;
create policy requisicoes_insert_integracao on public.requisicoes
  for insert to feedsm_integracao
  with check (exists (select 1 from public.tarefas t
                       where t.id = requisicoes.id and t.origem_integracao_id = (select privado.origem_atual())));

drop policy if exists itens_requisicao_select_integracao on public.itens_requisicao;
create policy itens_requisicao_select_integracao on public.itens_requisicao
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = itens_requisicao.id));
drop policy if exists itens_requisicao_insert_integracao on public.itens_requisicao;
create policy itens_requisicao_insert_integracao on public.itens_requisicao
  for insert to feedsm_integracao
  with check (privado.item_disponivel_api(item_catalogo_id)
              and exists (select 1 from public.tarefas t
                           where t.id = itens_requisicao.id and t.origem_integracao_id = (select privado.origem_atual())));

-- Notas.
drop policy if exists notas_publicas_select_integracao on public.notas_publicas;
create policy notas_publicas_select_integracao on public.notas_publicas
  for select to feedsm_integracao
  using (oculta_em is null and excluida_em is null
         and exists (select 1 from public.tarefas t where t.id = notas_publicas.tarefa_id));

drop policy if exists notas_publicas_insert_integracao on public.notas_publicas;
create policy notas_publicas_insert_integracao on public.notas_publicas
  for insert to feedsm_integracao
  with check (
    autor_id is null and origem_integracao_id = (select privado.origem_atual())
    and ( (origem = 'api' and (select privado.origem_tem_escopo('notas_publicas:escrever')) and privado.integracao_alcanca(tarefa_id))
       -- REV-007: nota "de e-mail" só pela origem do tipo email.
       or (origem = 'email' and (select privado.origem_tipo()) = 'email' and privado.integracao_alcanca(tarefa_id))
       or (origem = 'sistema' and privado.integracao_criou(tarefa_id)) )
  );

drop policy if exists notas_privadas_select_integracao on public.notas_privadas;
create policy notas_privadas_select_integracao on public.notas_privadas
  for select to feedsm_integracao
  using ((select privado.origem_tem_escopo('notas_privadas:ler')) and privado.integracao_alcanca(tarefa_id));

drop policy if exists notas_privadas_insert_integracao on public.notas_privadas;
create policy notas_privadas_insert_integracao on public.notas_privadas
  for insert to feedsm_integracao
  with check (
    autor_id is null and origem_integracao_id = (select privado.origem_atual())
    and ( (origem = 'api' and (select privado.origem_tem_escopo('notas_privadas:escrever')) and privado.integracao_alcanca(tarefa_id))
       or (origem = 'sistema' and privado.integracao_criou(tarefa_id)) )
  );

-- Anexos.
drop policy if exists anexos_select_integracao on public.anexos;
create policy anexos_select_integracao on public.anexos
  for select to feedsm_integracao
  using (origem_integracao_id = (select privado.origem_atual())
         or (visibilidade = 'publica' and verificacao = 'limpo'
             and exists (select 1 from public.tarefas t where t.id = anexos.tarefa_id)));

drop policy if exists anexos_insert_integracao on public.anexos;
create policy anexos_insert_integracao on public.anexos
  for insert to feedsm_integracao
  with check (
    enviado_por is null and origem_integracao_id = (select privado.origem_atual())
    and verificacao = 'pendente'
    and caminho ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and split_part(caminho, '/', 2) = tarefa_id::text
    and privado.integracao_alcanca(tarefa_id)
    and ( (visibilidade = 'publica' and ((select privado.origem_tem_escopo('notas_publicas:escrever'))
                                        or (select privado.origem_tem_escopo('incidentes:escrever'))))
       or (visibilidade = 'interna' and (select privado.origem_tem_escopo('notas_privadas:escrever'))) )
  );

-- Filas de entrada da própria origem.
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['entregas_recebidas', 'eventos_recebidos', 'chaves_idempotencia', 'mensagens_email']
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_origem', v_tabela);
    execute format(
      'create policy %I on public.%I for all to feedsm_integracao '
      'using (origem_id = (select privado.origem_atual())) with check (origem_id = (select privado.origem_atual()))',
      v_tabela || '_origem', v_tabela);
  end loop;
end;
$$;

-- Autenticação por chave (RN-553 a RN-556). Recebe a chave em claro e grava
-- na transação a origem e a prova (REV-008): privado.origem_atual() confere o
-- hash da prova, de modo que gravar feedsm.origem_id à mão não basta.
drop function if exists public.integracao_autenticar(text, bytea);
create or replace function public.integracao_autenticar(p_prefixo text, p_chave text)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  select o.id into v_id from public.origens_integracao o
   where o.prefixo = p_prefixo and o.hash_chave = sha256(convert_to(coalesce(p_chave, ''), 'UTF8'))
     and o.modo_autenticacao in ('chave_api', 'token_cabecalho')
     and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now());
  if v_id is null then
    perform set_config('feedsm.origem_id', '', true);
    perform set_config('feedsm.origem_prova', '', true);
    return null;
  end if;
  perform set_config('feedsm.origem_id', v_id::text, true);
  perform set_config('feedsm.origem_prova', p_chave, true);
  update public.origens_integracao set ultimo_uso_em = now()
   where id = v_id and (ultimo_uso_em is null or ultimo_uso_em < now() - interval '1 minute');
  return v_id;
end;
$$;

-- Localiza webhook ou caixa de e-mail ativa; o servidor confere a assinatura.
create or replace function public.integracao_localizar_webhook(p_identificador text)
returns table (id bigint, tipo text, modo_autenticacao text, segredo_cifrado bytea, ips_permitidos cidr[])
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.tipo, o.modo_autenticacao, o.segredo_cifrado, o.ips_permitidos
  from public.origens_integracao o
  where (o.identificador_publico = p_identificador or lower(o.endereco_email) = lower(p_identificador))
    and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now());
$$;

-- Solicitante do registro: pessoa ativa pelo e-mail informado, senão o
-- solicitante padrão da origem (P-024, RN-551). Na origem de e-mail, só
-- remetente autenticado (DMARC pass alinhado, RN-578) vira a pessoa; os
-- demais ficam com o solicitante padrão e o endereço vai só como texto,
-- com o selo "remetente não verificado" (REV-015).
drop function if exists public.integracao_localizar_solicitante(text);
create or replace function public.integracao_localizar_solicitante(p_email text, p_remetente_verificado boolean)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.id from public.perfis p
      where lower(p.email) = lower(p_email) and p.ativo and p.anonimizado_em is null
        and (coalesce(p_remetente_verificado, false) or privado.origem_tipo() <> 'email')),
    (select o.solicitante_padrao_id from public.origens_integracao o where o.id = privado.origem_atual()))
  where privado.origem_atual() is not null;
$$;

-- registros:status: só estado, prioridade e datas.
create or replace function public.integracao_status_registro(p_numero text)
returns table (numero text, tipo text, estado text, prioridade text, criado_em timestamptz,
               atualizado_em timestamptz, resolvido_em timestamptz, fechado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.numero, t.tipo, t.estado, t.prioridade, t.criado_em, t.atualizado_em, t.resolvido_em, t.fechado_em
  from public.tarefas t
  where t.numero = upper(p_numero)
    and privado.origem_tem_escopo('registros:status') and privado.integracao_alcanca(t.id);
$$;

revoke execute on function public.integracao_autenticar(text, text), public.integracao_localizar_webhook(text),
  public.integracao_localizar_solicitante(text, boolean), public.integracao_status_registro(text)
  from public, anon, authenticated;
grant execute on function public.integracao_autenticar(text, text), public.integracao_localizar_webhook(text),
  public.integracao_localizar_solicitante(text, boolean), public.integracao_status_registro(text)
  to feedsm_integracao;
