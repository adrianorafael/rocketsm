-- ---------------------------------------------------------------------
-- 20261205120900_cria_politicas_rls.sql
-- Privilégios explícitos e políticas RLS de public, inclusive MFA, registros, notas, aprovações, perfis, catálogo e o portal público (anon).
--
-- Origem: docs/05-dados/politicas-rls.md, blocos sql 1 a 18 (seções 4 a 6), copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- Leitura geral para logados (a política decide as linhas).
grant select on public.requisicoes, public.itens_requisicao, public.tarefas_catalogo,
  public.incidentes, public.problemas, public.mudancas, public.tarefas_mudanca,
  public.participantes_tarefa, public.vinculos_tarefas, public.notas_publicas, public.notas_privadas,
  public.anexos, public.versoes_notas_privadas, public.aprovacoes, public.eventos_atividade, public.relogios_sla, public.violacoes_sla,
  public.notificacoes_app, public.visoes_salvas, public.carrinhos, public.itens_carrinho,
  public.estados_por_tipo, public.motivos_espera, public.matriz_prioridade, public.codigos_resolucao,
  public.motivos_cancelamento, public.categorias_registro, public.servicos, public.portais,
  public.categorias_catalogo, public.itens_catalogo, public.itens_catalogo_portais, public.acessos_item_catalogo,
  public.versoes_formulario, public.artigos, public.artigos_portais, public.categorias_conhecimento,
  public.auditoria, public.perfis, public.papeis_usuario, public.membros_grupo, public.acessos_grupo_tipo,
  public.solicitacoes_titular, public.definicoes_sla, public.calendarios, public.horarios_expediente,
  public.feriados, public.execucoes_job
  to authenticated;
-- tarefas: grant por coluna (RN-035, REV-011). Prioridade, impacto e o motivo
-- do ajuste de prioridade ficam fora: o solicitante e o beneficiário nunca os
-- leem, nem pela API REST. Quem atende lê essas colunas pela visão
-- public.tarefas_internas, abaixo.
revoke select on public.tarefas from authenticated;
grant select (id, numero, tipo, pai_id, estado, motivo_espera, titulo, descricao, urgencia, solicitante_id,
              aberto_por_id, grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
              canal_abertura, origem_integracao_id, portal_id, sensivel, grupo_restrito_id, reatribuicoes,
              reaberturas, motivo_cancelamento_id, observacao_cancelamento, lote_demo_id, versao,
              resolvido_em, fechado_em, criado_em, atualizado_em, busca)
  on public.tarefas to authenticated;
-- Colunas internas para atendentes, administrador e auditor. A visão roda com
-- os direitos do dono (ignora a RLS de tarefas), por isso o filtro inteiro
-- está nela: MFA, papel e pode_ver_tarefa linha a linha. security_barrier
-- impede que um filtro do chamador rode antes e vaze linhas por erro.
create or replace view public.tarefas_internas with (security_barrier = true) as
  select t.id, t.prioridade, t.impacto, t.prioridade_ajustada, t.motivo_ajuste_prioridade
    from public.tarefas t
   where (select privado.mfa_satisfeito())
     and ( (select privado.eh_atendente())
        or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[] )
     and privado.pode_ver_tarefa(t.id);
revoke all on public.tarefas_internas from public, anon, authenticated;
grant select on public.tarefas_internas to authenticated;

-- Grupo sem a URL cifrada do Teams (segredo recuperável, CTRL-018).
grant select (id, nome, descricao, finalidade, email, pai_id, visivel_para_grupo_pai, restrito, atribuicao,
              calendario_id, definicao_sla_padrao_id, canal_chat, canal_slack_id, ativo, criado_em, atualizado_em)
  on public.grupos to authenticated;

-- Configuração visível sem login (tela de entrada, portal público, política de privacidade).
grant select (id, nome_exibido, logo_caminho, favicon_caminho, cor_primaria, cor_secundaria,
              login_senha_ativo, login_google_ativo, login_microsoft_ativo, login_saml_ativo,
              dpo_nome, dpo_email)
  on public.instalacao to anon, authenticated;

-- Escrita pelo usuário, coluna a coluna.
grant insert (tipo, pai_id, estado, titulo, descricao, impacto, urgencia, prioridade, solicitante_id,
              aberto_por_id, grupo_atribuido_id, responsavel_id, categoria_id, servico_id,
              sistemas_afetados, canal_abertura, portal_id, sensivel, grupo_restrito_id)
  on public.tarefas to authenticated;
grant update (estado, motivo_espera, titulo, descricao, impacto, urgencia, prioridade,
              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
              resolvido_em, fechado_em)
  on public.tarefas to authenticated;
grant insert on public.incidentes, public.problemas, public.mudancas, public.tarefas_mudanca,
  public.tarefas_catalogo to authenticated;
grant update (incidente_grave, codigo_resolucao, notas_resolucao, resolvido_por_id, confirmacao_prazo_em)
  on public.incidentes to authenticated;
grant insert (tarefa_id, corpo) on public.notas_publicas to authenticated;
grant insert (tarefa_id, corpo) on public.notas_privadas to authenticated;
grant insert (tarefa_id, nota_publica_id, nota_privada_id, visibilidade, caminho, nome_original, mime, tamanho, sha256)
  on public.anexos to authenticated;
grant insert (origem_id, destino_id, tipo) on public.vinculos_tarefas to authenticated;
grant update (lida_em) on public.notificacoes_app to authenticated;
grant insert, update, delete on public.visoes_salvas, public.carrinhos, public.itens_carrinho to authenticated;
-- Quadro do grupo (RN-717): a política decide quem lê e quem grava.
grant select, insert, update, delete on public.limites_wip, public.configuracoes_kanban_grupo to authenticated;
grant update (telefone, nome_exibicao, foto_caminho, pagina_inicial, painel_inicial, portal_inicial_id, tema, densidade, fuso)
  on public.perfis to authenticated;
grant insert (tipo, justificativa, prazo_em) on public.solicitacoes_titular to authenticated;

-- Identidade gerada (identity) exige uso da sequência implícita só para quem insere.
grant usage on all sequences in schema public to authenticated;

do $$
declare
  v_tabela text;
begin
  for v_tabela in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and c.relname not in ('eventos_limite')
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
  end loop;
end;
$$;

drop policy if exists tarefas_select on public.tarefas;
create policy tarefas_select on public.tarefas
  for select to authenticated
  using (
    -- Atalho 1: atendente, registro não sensível atribuído a um grupo seu com
    -- nível de leitura no tipo (RF-327).
    -- Os atalhos repetem o isolamento do lote de demonstração em instalação
    -- mista (REV-014), que pode_ver_tarefa faz em passa_trava_sensivel.
    ( not sensivel
      and (grupo_atribuido_id::text || ':' || tipo) = any ((select privado.acessos_atribuidos('ler'))::text[])
      and (select privado.eh_atendente())
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Atalho 2: administrador ou auditor, registro não sensível.
    or ( not sensivel
      and (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Atalho 3 (REV-013): o próprio solicitante de INC, REQ e RITM, pela
    -- coluna. Sem ele, o RETURNING do insert do portal falha, porque o
    -- participante só nasce no gatilho after e pode_ver_tarefa lê o
    -- instantâneo anterior ao comando. SCTASK fica de fora (REV-019).
    or ( not sensivel
      and tipo in ('incidente', 'requisicao', 'item_requisicao')
      and solicitante_id = (select auth.uid())
      and (select privado.usuario_ativo())
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Regra completa (sensível, participante, SCTASK e RITM pai, hierarquia).
    or privado.pode_ver_tarefa(id)
  );

drop policy if exists tarefas_insert on public.tarefas;
create policy tarefas_insert on public.tarefas
  for insert to authenticated
  with check (
    (select privado.usuario_ativo())
    and aberto_por_id = (select auth.uid())
    and origem_integracao_id is null
    -- Tarefa filha herda sensivel e grupo_restrito_id do pai no gatilho
    -- antes_inserir_tarefa (REV-003); quem atende o pai sensível cria a filha.
    and (not sensivel
         or grupo_restrito_id = any ((select privado.meus_grupos_diretos())::bigint[])
         or (pai_id is not null and privado.pode_atender_tarefa(pai_id)))
    and (
      -- Portal: o próprio solicitante abre incidente em 'novo', sem escolher
      -- grupo, responsável, impacto nem prioridade (REV-010). A prioridade
      -- vem da matriz pelo gatilho, com a urgência que ele respondeu (RN-301).
      ( tipo = 'incidente' and solicitante_id = (select auth.uid())
        and canal_abertura = 'portal' and responsavel_id is null and not sensivel
        and estado = 'novo' and pai_id is null and grupo_atribuido_id is null and impacto is null
        and prioridade = privado.prioridade_matriz('baixo', coalesce(urgencia, 'media')) )
      -- Atendente: abre registro para um grupo em que atende o tipo.
      or ( (select privado.eh_atendente())
           and tipo in ('incidente', 'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca')
           and ( (grupo_atribuido_id::text || ':' || tipo) = any ((select privado.acessos_atribuidos('atender'))::text[])
              or (tipo in ('mudanca', 'tarefa_mudanca') and (select privado.tem_papel('gestor_de_mudancas')))
              or (pai_id is not null and privado.pode_atender_tarefa(pai_id)) ) )
    )
  );
-- REQ, RITM e SCTASK nascem só pela função submeter_carrinho (security definer),
-- que valida acesso ao item, gera aprovações, as tarefas do modelo e copia a
-- lista de grupos sensíveis do item para grupos_sensiveis_tarefa.

drop policy if exists tarefas_update on public.tarefas;
create policy tarefas_update on public.tarefas
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (
    -- Atenção: no with check, função que relê a linha pelo id enxerga a versão
    -- ANTERIOR (instantâneo do comando). Por isso aqui só colunas da linha nova.
    (select privado.eh_atendente())
    and (not sensivel
         or grupo_restrito_id = any ((select privado.meus_grupos_diretos())::bigint[])
         or grupo_atribuido_id = any ((select privado.meus_grupos_diretos())::bigint[]))
  );
-- Transferir para outro grupo é permitido (escalonamento funcional); depois da
-- transferência o agente deixa de ver o registro, salvo se for o responsável.
-- sensivel e grupo_restrito_id não têm grant de update: só a função do
-- administrador ou do coordenador muda (RN-030).
-- Sem política de delete: registro não se apaga, se cancela.

drop policy if exists incidentes_select on public.incidentes;
create policy incidentes_select on public.incidentes
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists incidentes_insert on public.incidentes;
create policy incidentes_insert on public.incidentes
  for insert to authenticated
  with check (exists (select 1 from public.tarefas t
                       where t.id = incidentes.id and t.aberto_por_id = (select auth.uid())
                         and t.criado_em > now() - interval '1 minute')
              -- Quem não atende abre INC sem marca de grave nem resolução (REV-010).
              and ( (select privado.eh_atendente())
                 or (not incidente_grave and codigo_resolucao is null and notas_resolucao is null
                     and resolvido_por_id is null and confirmacao_prazo_em is null) ));

drop policy if exists incidentes_update on public.incidentes;
create policy incidentes_update on public.incidentes
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (privado.pode_atender_tarefa(id));

drop policy if exists itens_requisicao_select on public.itens_requisicao;
create policy itens_requisicao_select on public.itens_requisicao
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists requisicoes_select on public.requisicoes;
create policy requisicoes_select on public.requisicoes
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists tarefas_catalogo_select on public.tarefas_catalogo;
create policy tarefas_catalogo_select on public.tarefas_catalogo
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists problemas_select on public.problemas;
create policy problemas_select on public.problemas
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists mudancas_select on public.mudancas;
create policy mudancas_select on public.mudancas
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists tarefas_mudanca_select on public.tarefas_mudanca;
create policy tarefas_mudanca_select on public.tarefas_mudanca
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists participantes_select on public.participantes_tarefa;
create policy participantes_select on public.participantes_tarefa
  for select to authenticated
  using (usuario_id = (select auth.uid()) or privado.pode_ver_tarefa(tarefa_id));

drop policy if exists vinculos_select on public.vinculos_tarefas;
create policy vinculos_select on public.vinculos_tarefas
  for select to authenticated
  using (privado.pode_ver_tarefa(origem_id) and privado.pode_ver_tarefa(destino_id));

drop policy if exists vinculos_insert on public.vinculos_tarefas;
create policy vinculos_insert on public.vinculos_tarefas
  for insert to authenticated
  with check (privado.pode_atender_tarefa(origem_id) and privado.pode_ver_tarefa(destino_id));

drop policy if exists notas_publicas_select on public.notas_publicas;
create policy notas_publicas_select on public.notas_publicas
  for select to authenticated
  using (
    privado.pode_ver_tarefa(tarefa_id)
    and ((oculta_em is null and excluida_em is null) or privado.pode_ler_interno(tarefa_id))
  );

drop policy if exists notas_publicas_insert on public.notas_publicas;
create policy notas_publicas_insert on public.notas_publicas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and origem_integracao_id is null
    and privado.pode_ver_tarefa(tarefa_id)
    -- Tarefas filhas só têm nota privada (RN-368).
    and privado.tipo_tarefa(tarefa_id) not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
  );
-- Sem update e sem delete diretos. Editar e excluir na janela (RN-364, RN-371):
-- funções public.editar_nota e public.excluir_nota. Ocultar: public.ocultar_nota
-- (administrador, motivo obrigatório).

drop policy if exists notas_privadas_select on public.notas_privadas;
create policy notas_privadas_select on public.notas_privadas
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id));

drop policy if exists versoes_notas_privadas_select on public.versoes_notas_privadas;
create policy versoes_notas_privadas_select on public.versoes_notas_privadas
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id));

drop policy if exists notas_privadas_insert on public.notas_privadas;
create policy notas_privadas_insert on public.notas_privadas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and origem_integracao_id is null
    and privado.pode_escrever_interno(tarefa_id)
  );

drop policy if exists anexos_select on public.anexos;
create policy anexos_select on public.anexos
  for select to authenticated
  using (
    ( (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
      or (visibilidade = 'interna' and privado.pode_ler_interno(tarefa_id)) )
    -- Antes do antivírus, só quem enviou e quem atende veem os metadados.
    and (verificacao = 'limpo' or enviado_por = (select auth.uid()) or privado.pode_atender_tarefa(tarefa_id))
  );

drop policy if exists anexos_insert on public.anexos;
create policy anexos_insert on public.anexos
  for insert to authenticated
  with check (
    enviado_por = (select auth.uid())
    and origem_integracao_id is null
    and verificacao = 'pendente'
    and caminho ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and split_part(caminho, '/', 2) = tarefa_id::text
    and ( (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
       or (visibilidade = 'interna' and privado.pode_escrever_interno(tarefa_id)) )
    and (nota_privada_id is null or exists (select 1 from public.notas_privadas n
                                             where n.id = nota_privada_id and n.tarefa_id = anexos.tarefa_id))
    and (nota_publica_id is null or exists (select 1 from public.notas_publicas n
                                             where n.id = nota_publica_id and n.tarefa_id = anexos.tarefa_id))
  );
-- A coluna verificacao muda só pelo processo de antivírus (via 2, servidor).

drop policy if exists aprovacoes_select on public.aprovacoes;
create policy aprovacoes_select on public.aprovacoes
  for select to authenticated
  using (
    aprovador_id = (select auth.uid())
    -- RN-420: APR de registro em que o delegado é solicitante ou beneficiário
    -- não aparece para ele.
    or (privado.eh_delegado_de(aprovador_id) and not privado.envolvido_no_registro(tarefa_id, (select auth.uid())))
    or privado.pode_ver_tarefa(tarefa_id)
  );
-- Sem insert, update nem delete diretos. As linhas nascem de niveis_aprovacao
-- e regras_aprovacao (RN-400 a RN-405) pela função de submissão.

create or replace function public.decidir_aprovacao(p_aprovacao_id bigint, p_decisao text, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_aprovador uuid;
  v_tarefa bigint;
  v_justificativa boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovada', 'rejeitada') then
    raise exception 'decisão inválida' using errcode = '22023';
  end if;
  if p_decisao = 'rejeitada' and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'rejeição exige comentário' using errcode = '22023';
  end if;
  select a.aprovador_id, a.tarefa_id, a.exige_justificativa into v_aprovador, v_tarefa, v_justificativa
    from public.aprovacoes a
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and ( a.aprovador_id = v_uid
        or exists (select 1 from public.delegacoes d
                    where d.delegado_id = v_uid and d.delegante_id = a.aprovador_id
                      and now() between d.inicio_em and d.fim_em) )
     -- Só o nível corrente do conjunto decide (série, RN-401).
     and not exists (select 1 from public.aprovacoes b
                      where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                        and b.nivel < a.nivel and b.estado = 'pendente')
   for update;
  if not found then
    -- Mesmo erro para "não existe", "não é sua", "já decidida" e "nível futuro".
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415 e RN-420 (REV-002): quem decide e o titular nunca são solicitante
  -- nem beneficiário do registro. Mesmo erro, para não revelar nada.
  if privado.envolvido_no_registro(v_tarefa, v_uid) or privado.envolvido_no_registro(v_tarefa, v_aprovador) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- REV-029, RN-666: perfil do lote em instalação mista só decide APR de
  -- registro do lote (a função lê sem RLS).
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_tarefa) then
    raise exception 'aprovação fora do lote de demonstração' using errcode = '42501';
  end if;
  if v_justificativa and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'esta aprovação exige justificativa' using errcode = '22023';
  end if;
  update public.aprovacoes
     set estado = p_decisao, comentario = left(p_comentario, 2000), decidido_em = now(),
         canal_decisao = 'app',
         delegado_de_id = case when v_aprovador <> v_uid then v_aprovador end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
end;
$$;
revoke execute on function public.decidir_aprovacao(bigint, text, text) from public, anon;
grant execute on function public.decidir_aprovacao(bigint, text, text) to authenticated;

drop policy if exists eventos_atividade_select on public.eventos_atividade;
create policy eventos_atividade_select on public.eventos_atividade
  for select to authenticated
  using (
    (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
    or (visibilidade = 'interna' and privado.pode_ler_interno(tarefa_id))
  );

drop policy if exists relogios_sla_select on public.relogios_sla;
create policy relogios_sla_select on public.relogios_sla
  for select to authenticated using (privado.pode_ler_interno(tarefa_id));

drop policy if exists violacoes_sla_select on public.violacoes_sla;
create policy violacoes_sla_select on public.violacoes_sla
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id)
         -- Administrador: violações de registro não sensível. A sensibilidade
         -- vem de função security definer, nunca de "not exists" sobre
         -- tarefas, que passa pela RLS e some para quem não lê o registro
         -- (REV-001).
         or ((select privado.tem_papel('administrador')) and not privado.tarefa_sensivel(tarefa_id))
         -- Coordenador: violações dos grupos de que é membro (matriz: G).
         or ((select privado.tem_papel('coordenador'))
             and grupo_id = any ((select privado.meus_grupos())::bigint[])
             and not privado.tarefa_sensivel(tarefa_id)));
-- A justificativa (RN-325) é gravada pela função public.justificar_violacao,
-- que confere coordenador do grupo; o gatilho privado.proteger_violacao_sla
-- aceita uma justificativa só e recusa qualquer outra alteração.

-- Feed pessoal (D-011): eventos dos registros em que a pessoa participa ou que
-- atende. security invoker: a RLS acima vale dentro da função.
create or replace function public.meu_feed(p_antes timestamptz default null, p_limite integer default 30)
returns table (id bigint, tarefa_id bigint, numero text, tipo_evento text, visibilidade text,
               resumo text, ator_id uuid, criado_em timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.tarefa_id, t.numero, e.tipo_evento, e.visibilidade, e.resumo, e.ator_id, e.criado_em
  from public.eventos_atividade e
  join public.tarefas t on t.id = e.tarefa_id
  where (e.tarefa_id in (select p.tarefa_id from public.participantes_tarefa p where p.usuario_id = (select auth.uid()))
         or t.responsavel_id = (select auth.uid()))
    and (p_antes is null or e.criado_em < p_antes)
  order by e.criado_em desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;
revoke execute on function public.meu_feed(timestamptz, integer) from public, anon;
grant execute on function public.meu_feed(timestamptz, integer) to authenticated;

drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select privado.eh_atendente())
    or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
  );
-- REV-014: perfil do lote de demonstração em instalação mista só vê perfis
-- do lote e o próprio (restritiva: soma com E às permissivas).
drop policy if exists perfis_demo_isolado on public.perfis;
create policy perfis_demo_isolado on public.perfis
  as restrictive for select to authenticated
  using (lote_demo_id is not null or id = (select auth.uid()) or not (select privado.perfil_demo_isolado()));
-- Solicitante escolhe beneficiário pela função public.buscar_pessoas(termo),
-- security definer, que devolve só id, nome, departamento e cargo de perfis ativos.

drop policy if exists perfis_update_proprio on public.perfis;
create policy perfis_update_proprio on public.perfis
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists papeis_select on public.papeis_usuario;
create policy papeis_select on public.papeis_usuario
  for select to authenticated
  using (usuario_id = (select auth.uid())
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);
-- Conceder e revogar papel: função public.conceder_papel / revogar_papel,
-- que exige administrador com aal2 e impede o último administrador de se revogar.

drop policy if exists membros_grupo_select on public.membros_grupo;
create policy membros_grupo_select on public.membros_grupo
  for select to authenticated
  using (usuario_id = (select auth.uid())
         or (select privado.eh_atendente())
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists acessos_grupo_tipo_select on public.acessos_grupo_tipo;
create policy acessos_grupo_tipo_select on public.acessos_grupo_tipo
  for select to authenticated
  using (grupo_id = any ((select privado.meus_grupos())::bigint[])
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria
  for select to authenticated
  using ( (select privado.tem_papel('auditor'))
       -- sensivel é a fotografia da inclusão; o registro pode virar sensível
       -- depois (categoria sensível, RN-155), por isso vale também a
       -- sensibilidade atual (REV-018).
       or ((select privado.tem_papel('administrador')) and not sensivel
           and (tarefa_id is null or not privado.tarefa_sensivel(tarefa_id))) );
-- A tela de auditoria esconde por padrão as linhas com lote_demo_id preenchido
-- (P-029) e oferece o filtro "incluir demonstração"; as linhas nunca são apagadas.

drop policy if exists execucoes_job_select on public.execucoes_job;
create policy execucoes_job_select on public.execucoes_job
  for select to authenticated
  using ((select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists solicitacoes_titular_select on public.solicitacoes_titular;
create policy solicitacoes_titular_select on public.solicitacoes_titular
  for select to authenticated
  using (titular_id = (select auth.uid()) or (select privado.tem_papel('administrador')));

drop policy if exists solicitacoes_titular_insert on public.solicitacoes_titular;
create policy solicitacoes_titular_insert on public.solicitacoes_titular
  for insert to authenticated
  with check (titular_id = (select auth.uid()) and estado = 'recebida');

drop policy if exists itens_catalogo_select on public.itens_catalogo;
create policy itens_catalogo_select on public.itens_catalogo
  for select to authenticated
  -- REV-004: a restrição por grupo é lida sem RLS, dentro da função (o "not
  -- exists" sobre acessos_item_catalogo sumia para quem não é do grupo).
  -- REV-005: o item precisa estar num portal que a pessoa alcança.
  using (privado.pode_ver_item(id));

-- Portais e categorias: só os que a pessoa alcança (publico_portal, RN-530).
drop policy if exists portais_select on public.portais;
create policy portais_select on public.portais
  for select to authenticated using (privado.alcanca_portal(id));
drop policy if exists categorias_catalogo_select on public.categorias_catalogo;
create policy categorias_catalogo_select on public.categorias_catalogo
  for select to authenticated using (privado.alcanca_portal(portal_id));
drop policy if exists itens_catalogo_portais_select on public.itens_catalogo_portais;
create policy itens_catalogo_portais_select on public.itens_catalogo_portais
  for select to authenticated using (privado.alcanca_portal(portal_id) and privado.pode_ver_item(item_catalogo_id));

-- Ligação artigo e portal só dos portais que a pessoa alcança (REV-005).
drop policy if exists artigos_portais_select on public.artigos_portais;
create policy artigos_portais_select on public.artigos_portais
  for select to authenticated
  using (privado.alcanca_portal(portal_id) or (select privado.eh_atendente()));

drop policy if exists acessos_item_catalogo_select on public.acessos_item_catalogo;
create policy acessos_item_catalogo_select on public.acessos_item_catalogo
  for select to authenticated
  using (grupo_id = any ((select privado.meus_grupos())::bigint[]) or (select privado.tem_papel('administrador')));

drop policy if exists versoes_formulario_select on public.versoes_formulario;
create policy versoes_formulario_select on public.versoes_formulario
  for select to authenticated
  using (exists (select 1 from public.itens_catalogo i where i.id = item_catalogo_id));

drop policy if exists artigos_select on public.artigos;
create policy artigos_select on public.artigos
  for select to authenticated
  using (
    -- REV-005 (segunda rodada): portal e público só para quem alcança um
    -- portal ligado ao artigo (RN-051, kanban-conhecimento-relatorios-e-busca.md).
    (estado = 'publicado' and (select privado.eh_atendente()))
    or (estado = 'publicado' and visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(id))
    or (select privado.eh_atendente()) and autor_id = (select auth.uid())
    or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
  );

-- Tabelas de referência: leitura para qualquer logado ativo; escrita só pelas
-- funções do painel de administração.
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['estados_por_tipo', 'motivos_espera', 'matriz_prioridade',
    'codigos_resolucao', 'motivos_cancelamento', 'categorias_registro', 'servicos',
    'categorias_conhecimento',
    'definicoes_sla', 'calendarios', 'horarios_expediente', 'feriados', 'grupos']
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select_logado', v_tabela);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select privado.usuario_ativo()))',
      v_tabela || '_select_logado', v_tabela);
  end loop;
  -- portais, categorias_catalogo e itens_catalogo_portais têm política própria
  -- (público do portal, REV-005); a política genérica antiga sai.
  foreach v_tabela in array array['portais', 'categorias_catalogo', 'itens_catalogo_portais', 'artigos_portais'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select_logado', v_tabela);
  end loop;
end;
$$;

drop policy if exists instalacao_select_marca on public.instalacao;
create policy instalacao_select_marca on public.instalacao
  for select to anon, authenticated using (true);

drop policy if exists notificacoes_app_select on public.notificacoes_app;
create policy notificacoes_app_select on public.notificacoes_app
  for select to authenticated using (destinatario_id = (select auth.uid()));
drop policy if exists notificacoes_app_update on public.notificacoes_app;
create policy notificacoes_app_update on public.notificacoes_app
  for update to authenticated
  using (destinatario_id = (select auth.uid())) with check (destinatario_id = (select auth.uid()));

drop policy if exists visoes_salvas_select on public.visoes_salvas;
create policy visoes_salvas_select on public.visoes_salvas
  for select to authenticated
  using (dono_id = (select auth.uid())
         or compartilhada_grupo_id = any ((select privado.meus_grupos())::bigint[]));
drop policy if exists visoes_salvas_insert on public.visoes_salvas;
create policy visoes_salvas_insert on public.visoes_salvas
  for insert to authenticated with check (dono_id = (select auth.uid()));
drop policy if exists visoes_salvas_update on public.visoes_salvas;
create policy visoes_salvas_update on public.visoes_salvas
  for update to authenticated
  using (dono_id = (select auth.uid())) with check (dono_id = (select auth.uid()));
drop policy if exists visoes_salvas_delete on public.visoes_salvas;
create policy visoes_salvas_delete on public.visoes_salvas
  for delete to authenticated using (dono_id = (select auth.uid()));

-- Quadro do grupo (RN-717, P-049): WIP em limites_wip, raia padrão e colunas
-- em configuracoes_kanban_grupo. Membro do grupo (ou dos grupos que ele vê
-- por herança), administrador e auditor leem; grava quem coordena o grupo,
-- conferido no banco por privado.coordena_grupo, ou o administrador (visões
-- globais, /administracao/kanban). MFA pela restritiva da seção 5.1; lote
-- pela restritiva da seção 5.15 (forma "Do grupo").
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['limites_wip', 'configuracoes_kanban_grupo'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select', v_tabela);
    execute format('create policy %I on public.%I for select to authenticated using ('
      || 'grupo_id = any ((select privado.meus_grupos())::bigint[])'
      || ' or (select privado.papeis_atuais()) && array[''administrador'', ''auditor'']::text[])',
      v_tabela || '_select', v_tabela);
    execute format('drop policy if exists %I on public.%I', v_tabela || '_escrita', v_tabela);
    execute format('create policy %I on public.%I for all to authenticated'
      || ' using (privado.coordena_grupo(grupo_id) or (select privado.tem_papel(''administrador'')))'
      || ' with check (privado.coordena_grupo(grupo_id) or (select privado.tem_papel(''administrador'')))',
      v_tabela || '_escrita', v_tabela);
  end loop;
end;
$$;

drop policy if exists carrinhos_proprios on public.carrinhos;
create policy carrinhos_proprios on public.carrinhos
  for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

drop policy if exists itens_carrinho_proprios on public.itens_carrinho;
create policy itens_carrinho_proprios on public.itens_carrinho
  for all to authenticated
  using (exists (select 1 from public.carrinhos c where c.id = carrinho_id and c.usuario_id = (select auth.uid())))
  with check (exists (select 1 from public.carrinhos c where c.id = carrinho_id and c.usuario_id = (select auth.uid())));

create or replace function public.cabecalho_requisicao(p_requisicao_id bigint)
returns table (numero text, solicitante_id uuid, solicitante_nome text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.numero, r.solicitante_id, p.nome, r.criado_em
  from public.tarefas r
  left join public.perfis p on p.id = r.solicitante_id
  where r.id = p_requisicao_id and r.tipo = 'requisicao'
    and ( privado.pode_ver_tarefa(r.id)
       or exists (select 1 from public.tarefas i
                   where i.pai_id = r.id and i.tipo = 'item_requisicao' and privado.pode_ver_tarefa(i.id)) );
$$;

create or replace function public.resumo_tarefas_irmas(p_tarefa_id bigint)
returns table (numero text, titulo text, grupo_nome text, estado text, etapa smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.numero, s.titulo, g.nome, s.estado, tc.ordem
  from public.tarefas eu_t
  join public.tarefas s on s.pai_id = eu_t.pai_id and s.tipo = 'tarefa_catalogo' and s.id <> eu_t.id
  join public.tarefas_catalogo tc on tc.id = s.id
  left join public.grupos g on g.id = s.grupo_atribuido_id
  where eu_t.id = p_tarefa_id and eu_t.tipo = 'tarefa_catalogo'
    and privado.pode_ver_tarefa(eu_t.id)
  order by tc.ordem, s.numero;
$$;

revoke execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) from public, anon;
grant execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) to authenticated;

create or replace function public.resumo_registros_sensiveis()
returns table (numero text, tipo text, estado text, grupo_nome text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.numero, t.tipo, t.estado, g.nome, t.criado_em
  from public.tarefas t
  left join public.grupos g on g.id = t.grupo_atribuido_id
  where t.sensivel and privado.tem_papel('administrador') and privado.mfa_satisfeito();
$$;
revoke execute on function public.resumo_registros_sensiveis() from public, anon;
grant execute on function public.resumo_registros_sensiveis() to authenticated;

do $$
declare
  v_par text[];
  v_cond text;
  v_demo constant text := 'not (select privado.perfil_demo_isolado())';
begin
  foreach v_par slice 1 in array array[
    ['tarefas', 'tarefas'],
    ['grupos', 'lote'], ['itens_catalogo', 'lote'], ['artigos', 'lote'], ['portais', 'lote'],
    ['anexos', 'lote_tarefa'], ['aprovacoes', 'lote_tarefa'], ['auditoria', 'lote_tarefa'],
    ['eventos_atividade', 'lote_tarefa'], ['notas_privadas', 'lote_tarefa'], ['notas_publicas', 'lote_tarefa'],
    ['violacoes_sla', 'lote_tarefa'],
    ['relogios_sla', 'tarefa_id'], ['versoes_notas_privadas', 'tarefa_id'],
    ['incidentes', 'id'], ['requisicoes', 'id'], ['itens_requisicao', 'id'], ['problemas', 'id'],
    ['mudancas', 'id'], ['tarefas_catalogo', 'id'], ['tarefas_mudanca', 'id'], ['vinculos_tarefas', 'vinculo'],
    ['participantes_tarefa', 'tarefa_pessoa'], ['membros_grupo', 'pessoa_grupo'],
    ['papeis_usuario', 'usuario_id'], ['carrinhos', 'usuario_id'],
    ['notificacoes_app', 'destinatario_id'], ['visoes_salvas', 'dono_id'], ['solicitacoes_titular', 'nunca'],
    ['servicos', 'dono_opcional'],
    ['acessos_grupo_tipo', 'grupo_id'], ['acessos_item_catalogo', 'grupo_id'],
    ['limites_wip', 'grupo_id'], ['configuracoes_kanban_grupo', 'grupo_id'],
    ['execucoes_job', 'nunca']]
  loop
    v_cond := case v_par[2]
      when 'tarefas' then v_demo || ' or (lote_demo_id is not null'
                         || ' and (grupo_atribuido_id is null or privado.grupo_do_lote(grupo_atribuido_id))'
                         || ' and (solicitante_id is null or privado.perfil_do_lote(solicitante_id))'
                         || ' and (responsavel_id is null or privado.perfil_do_lote(responsavel_id)))'
      when 'lote' then 'lote_demo_id is not null or ' || v_demo
      when 'lote_tarefa' then 'lote_demo_id is not null or ' || v_demo
                              || ' or (tarefa_id is not null and privado.tarefa_do_lote(tarefa_id))'
      when 'tarefa_id' then v_demo || ' or privado.tarefa_do_lote(tarefa_id)'
      when 'id' then v_demo || ' or privado.tarefa_do_lote(id)'
      when 'vinculo' then v_demo || ' or (privado.tarefa_do_lote(origem_id) and privado.tarefa_do_lote(destino_id))'
      when 'tarefa_pessoa' then v_demo || ' or (privado.tarefa_do_lote(tarefa_id) and privado.perfil_do_lote(usuario_id))'
      when 'pessoa_grupo' then v_demo || ' or (privado.perfil_do_lote(usuario_id) and privado.grupo_do_lote(grupo_id))'
      when 'dono_opcional' then v_demo || ' or dono_id is null or privado.perfil_do_lote(dono_id)'
      when 'grupo_id' then v_demo || ' or privado.grupo_do_lote(grupo_id)'
      when 'nunca' then v_demo
      else v_demo || format(' or privado.perfil_do_lote(%I)', v_par[2])
    end;
    execute format('drop policy if exists %I on public.%I', v_par[1] || '_demo_isolado', v_par[1]);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      v_par[1] || '_demo_isolado', v_par[1], v_cond, v_cond);
  end loop;
end;
$$;

grant select (id, slug, nome, descricao, publico, ativo, logo_caminho, imagem_capa_caminho,
              cor_primaria, cor_secundaria, texto_boas_vindas)
  on public.portais to anon;
grant select (id, portal_id, nome, descricao, icone, ordem, ativo) on public.categorias_catalogo to anon;
grant select (id, nome, descricao_curta, descricao, categoria_id, imagem_caminho, publicado, publico_anonimo, sensivel)
  on public.itens_catalogo to anon;
grant select on public.itens_catalogo_portais to anon;
grant select (id, numero, titulo, corpo, categoria_id, estado, visibilidade, publicado_em) on public.artigos to anon;
grant select on public.artigos_portais to anon;

drop policy if exists portais_select_anon on public.portais;
create policy portais_select_anon on public.portais
  for select to anon using (publico and ativo);

drop policy if exists categorias_catalogo_select_anon on public.categorias_catalogo;
create policy categorias_catalogo_select_anon on public.categorias_catalogo
  for select to anon
  using (ativo and exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));

drop policy if exists itens_catalogo_portais_select_anon on public.itens_catalogo_portais;
create policy itens_catalogo_portais_select_anon on public.itens_catalogo_portais
  for select to anon
  -- REV-023: só a ligação de item de vitrine anônima. A conferência é por
  -- função: um exists sobre itens_catalogo voltaria a esta tabela pela
  -- política anônima de itens_catalogo (recursão).
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo)
         and privado.item_vitrine_anonima(item_catalogo_id));

drop policy if exists itens_catalogo_select_anon on public.itens_catalogo;
create policy itens_catalogo_select_anon on public.itens_catalogo
  for select to anon
  using (
    publicado and publico_anonimo and not sensivel
    and exists (select 1 from public.itens_catalogo_portais ip
                  join public.portais p on p.id = ip.portal_id
                 where ip.item_catalogo_id = itens_catalogo.id and p.publico and p.ativo)
  );

drop policy if exists artigos_select_anon on public.artigos;
create policy artigos_select_anon on public.artigos
  for select to anon
  using (
    estado = 'publicado' and visibilidade = 'publico'
    and exists (select 1 from public.artigos_portais ap
                  join public.portais p on p.id = ap.portal_id
                 where ap.artigo_id = artigos.id and p.publico and p.ativo)
  );

drop policy if exists artigos_portais_select_anon on public.artigos_portais;
create policy artigos_portais_select_anon on public.artigos_portais
  for select to anon
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo)
         and privado.artigo_vitrine_anonima(artigo_id));

-- Slug antigo (ADR 0026): a rota resolve /portais/<slug antigo> para 301.
-- anon só resolve slug de portal público e ativo; logado resolve qualquer um
-- (portais é legível para logados, seção 5.11). Escrita só pelo gatilho.
grant select on public.slugs_antigos_portal to anon, authenticated;
drop policy if exists slugs_antigos_portal_select_anon on public.slugs_antigos_portal;
create policy slugs_antigos_portal_select_anon on public.slugs_antigos_portal
  for select to anon
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));
drop policy if exists slugs_antigos_portal_select_logado on public.slugs_antigos_portal;
create policy slugs_antigos_portal_select_logado on public.slugs_antigos_portal
  for select to authenticated using ((select privado.usuario_ativo()));
