-- ---------------------------------------------------------------------
-- 20261205120500_cria_funcoes_de_rls_e_gancho_de_token.sql
-- Funções auxiliares de RLS (privado), funções da revisão independente e do papel de integração, e o Custom Access Token Hook.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 22, 22.1, 22.2 e 23, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 22. Funções auxiliares de RLS (detalhes em politicas-rls.md, seção 3)
-- ---------------------------------------------------------------------
-- Todas STABLE, security definer (leem tabelas que o usuário não lê
-- direto), search_path vazio, e chamadas nas políticas dentro de
-- (select ...) para o Postgres avaliar uma vez por consulta.

create or replace function privado.usuario_ativo() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid()) and p.ativo and p.anonimizado_em is null
  );
$$;

-- Perfil do lote de demonstração numa instalação mista (REV-014, RN-657,
-- RN-665): só alcança dado do lote.
create or replace function privado.perfil_demo_isolado() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis p
                  where p.id = (select auth.uid()) and p.lote_demo_id is not null)
     and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false);
$$;

-- Lote do perfil isolado (REV-029): preenche lote_demo_id do que o perfil do
-- lote grava em instalação mista; nulo para todos os demais.
create or replace function privado.meu_lote_demo() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.lote_demo_id from public.perfis p
   where p.id = (select auth.uid()) and privado.perfil_demo_isolado();
$$;

create or replace function privado.papeis_atuais() returns text[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::text[]
    else array['solicitante']::text[] || coalesce(
      (select array_agg(pu.papel order by pu.papel) from public.papeis_usuario pu
        where pu.usuario_id = (select auth.uid()) and pu.papel <> 'solicitante'
          -- REV-029, RN-666: em instalação mista, o perfil do lote não exerce
          -- administrador nem auditor; os papéis de atendimento seguem valendo.
          and not (pu.papel in ('administrador', 'auditor') and privado.perfil_demo_isolado())), '{}')
  end;
$$;

create or replace function privado.tem_papel(p_papel text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_papel = any (privado.papeis_atuais());
$$;

-- Atendente: agente, coordenador ou gestor de mudanças.
create or replace function privado.eh_atendente() returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.papeis_atuais() && array['agente', 'coordenador', 'gestor_de_mudancas']::text[];
$$;

-- Quem coordena o grupo (membros_grupo.eh_coordenador), ativo. Usada pela
-- RLS da configuração do kanban por grupo (RN-717).
create or replace function privado.coordena_grupo(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.membros_grupo m
    where m.usuario_id = (select auth.uid()) and m.grupo_id = p_grupo_id and m.eh_coordenador
  );
$$;

create or replace function privado.eh_membro_do_grupo(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.membros_grupo m
    where m.usuario_id = (select auth.uid()) and m.grupo_id = p_grupo_id
  );
$$;

-- Grupos cujos registros a pessoa vê: os seus e os filhos marcados como
-- visíveis ao pai (P-017, um nível).
create or replace function privado.meus_grupos() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::bigint[] else coalesce(array_agg(distinct g), '{}') end
  from (
    select m.grupo_id as g from public.membros_grupo m
     where m.usuario_id = (select auth.uid())
    union
    select f.id from public.grupos f
      join public.membros_grupo m on m.grupo_id = f.pai_id
     where m.usuario_id = (select auth.uid()) and f.visivel_para_grupo_pai
  ) x;
$$;

-- Só os grupos de que a pessoa é membro direto, sem herança (RF-330: a lista
-- de acesso sensível prevalece sobre a hierarquia).
create or replace function privado.meus_grupos_diretos() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::bigint[]
    else coalesce((select array_agg(m.grupo_id) from public.membros_grupo m
                    where m.usuario_id = (select auth.uid())), '{}') end;
$$;

-- Nível efetivo do grupo no tipo (RF-327), em número para comparar:
-- 0 nenhum, 1 ler_atribuidos, 2 atender_atribuidos (padrão sem linha),
-- 3 ler_todos (lê todos e atende os atribuídos).
create or replace function privado.nivel_grupo_tipo(p_grupo_id bigint, p_tipo text) returns smallint
language sql stable security definer set search_path = ''
as $$
  select case coalesce((select a.nivel from public.acessos_grupo_tipo a
                         where a.grupo_id = p_grupo_id and a.tipo = p_tipo), 'atender_atribuidos')
           when 'nenhum' then 0 when 'ler_atribuidos' then 1
           when 'atender_atribuidos' then 2 when 'ler_todos' then 3 end::smallint;
$$;

-- Pares "grupo:tipo" que a pessoa alcança nos registros atribuídos ao
-- grupo, com o nível mínimo pedido ('ler' ou 'atender'). Uma lista pequena
-- (grupos x 10 tipos), calculada uma vez por consulta quando chamada dentro
-- de (select ...).
create or replace function privado.acessos_atribuidos(p_minimo text default 'ler') returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(g::text || ':' || t.tipo), '{}')
  from unnest(privado.meus_grupos()) as g
  cross join (values ('requisicao'), ('item_requisicao'), ('tarefa_catalogo'), ('incidente'),
                     ('tarefa_incidente'), ('problema'), ('tarefa_problema'), ('mudanca'),
                     ('tarefa_mudanca'), ('artigo')) as t (tipo)
  where privado.nivel_grupo_tipo(g, t.tipo) >= case p_minimo when 'atender' then 2 else 1 end;
$$;

-- Tipos que algum grupo da pessoa lê por inteiro (nível ler_todos).
create or replace function privado.tipos_ler_todos() returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct a.tipo), '{}')
  from public.acessos_grupo_tipo a
  where a.grupo_id = any (privado.meus_grupos()) and a.nivel = 'ler_todos';
$$;

create or replace function privado.tipo_tarefa(p_tarefa_id bigint) returns text
language sql stable security definer set search_path = ''
as $$
  select t.tipo from public.tarefas t where t.id = p_tarefa_id;
$$;

-- ---------------------------------------------------------------------
-- 22.2 Funções da revisão independente (REV-001 a REV-014)
-- ---------------------------------------------------------------------
-- Sensibilidade atual do registro, lida sem RLS (REV-001, REV-018). Nenhuma
-- política nega com "not exists" sobre tabela com RLS: quem não enxerga a
-- linha faria o "not exists" virar verdadeiro.
create or replace function privado.tarefa_sensivel(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select t.sensivel from public.tarefas t where t.id = p_tarefa_id), false);
$$;


-- Público do portal (RN-530, REV-005): sem linha em publico_portal, todo
-- logado ativo; com linhas, só os grupos listados; administrador sempre.
create or replace function privado.alcanca_portal(p_portal_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.portais p
     where p.id = p_portal_id and p.ativo
       and ( privado.tem_papel('administrador')
          or not exists (select 1 from public.publico_portal pp where pp.portal_id = p.id)
          or exists (select 1 from public.publico_portal pp
                      where pp.portal_id = p.id and pp.grupo_id = any (privado.meus_grupos())) ));
$$;

-- Item de catálogo visível (RN-530, REV-004, REV-005): publicado, num portal
-- que a pessoa alcança e, se tiver restrição em acessos_item_catalogo, com
-- pode_ver para um grupo dela. Lê as tabelas sem RLS.
create or replace function privado.pode_ver_item(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and (
    privado.tem_papel('administrador')
    or exists (
      select 1 from public.itens_catalogo i
       where i.id = p_item_id and i.publicado
         and exists (select 1 from public.itens_catalogo_portais ip
                      where ip.item_catalogo_id = i.id and privado.alcanca_portal(ip.portal_id))
         and ( not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)
            or exists (select 1 from public.acessos_item_catalogo a
                        where a.item_catalogo_id = i.id and a.pode_ver
                          and a.grupo_id = any (privado.meus_grupos())) )));
$$;

-- Pessoa é solicitante ou beneficiária do registro (RN-415, RN-416, RN-420).
create or replace function privado.envolvido_no_registro(p_tarefa_id bigint, p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_usuario_id is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id
       and ( t.solicitante_id = p_usuario_id
          or exists (select 1 from public.itens_requisicao ir
                      where ir.id = t.id and ir.beneficiario_id = p_usuario_id)
          or exists (select 1 from public.participantes_tarefa pt
                      where pt.tarefa_id = t.id and pt.usuario_id = p_usuario_id
                        and pt.papel in ('solicitante', 'beneficiario')) ));
$$;

-- Sequência de substituição da RN-415: gestor imediato do aprovador
-- original, aprovador substituto do item, coordenador do grupo padrão do
-- item; sempre pessoa ativa e fora da lista de excluídos. Nulo se ninguém.
create or replace function privado.substituto_aprovacao(p_original uuid, p_item_id bigint, p_excluidos uuid[])
returns uuid
language sql stable security definer set search_path = ''
as $$
  select x.id from (
    select 1 as ordem, p.gestor_id as id from public.perfis p where p.id = p_original
    union all
    select 2, i.aprovador_substituto_id from public.itens_catalogo i where i.id = p_item_id
    union all
    select 3, m.usuario_id from public.itens_catalogo i
      join public.membros_grupo m on m.grupo_id = i.grupo_padrao_id and m.eh_coordenador
     where i.id = p_item_id
  ) x
  join public.perfis pe on pe.id = x.id and pe.ativo and pe.anonimizado_em is null
  where x.id is not null and not (x.id = any (coalesce(p_excluidos, '{}')))
  order by x.ordem, x.id
  limit 1;
$$;

-- Vitrine anônima (REV-023): item publicado, público e não sensível; artigo
-- publicado e público. Usadas nas tabelas de ligação do portal público.
create or replace function privado.item_vitrine_anonima(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.itens_catalogo i
                  where i.id = p_item_id and i.publicado and i.publico_anonimo and not i.sensivel);
$$;
create or replace function privado.artigo_vitrine_anonima(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.artigos a
                  where a.id = p_artigo_id and a.estado = 'publicado' and a.visibilidade = 'publico');
$$;

-- Prioridade pela matriz (RN-300).
create or replace function privado.prioridade_matriz(p_impacto text, p_urgencia text) returns text
language sql stable security definer set search_path = ''
as $$
  select m.prioridade from public.matriz_prioridade m where m.impacto = p_impacto and m.urgencia = p_urgencia;
$$;

-- Segunda rodada da revisão (REV-005, REV-014). Leem sem RLS, por isso
-- servem às políticas sem recursão.
-- Artigo ligado a algum portal que a pessoa alcança (RN-051, público do portal).
create or replace function privado.artigo_alcanca_portal(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.artigos_portais ap
                  where ap.artigo_id = p_artigo_id and privado.alcanca_portal(ap.portal_id));
$$;

-- Linha do lote de demonstração, pela chave do registro, da pessoa ou do
-- grupo (RN-665): usadas pelas políticas restritivas *_demo_isolado.
create or replace function privado.tarefa_do_lote(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.tarefas t where t.id = p_tarefa_id and t.lote_demo_id is not null);
$$;

create or replace function privado.perfil_do_lote(p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis p where p.id = p_usuario_id and p.lote_demo_id is not null);
$$;

create or replace function privado.grupo_do_lote(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.grupos g where g.id = p_grupo_id and g.lote_demo_id is not null);
$$;

-- Trava extra de registro sensível (RN-030, RF-330). Passa quem é auditor,
-- participante (solicitante, beneficiário, aprovador, observador),
-- responsável, membro DIRETO do grupo restrito, de um grupo da lista
-- sensível do registro ou do grupo atribuído; e, no limite da RN-115 e das
-- regras de ITASK e PTASK, quem atende uma tarefa filha do registro ou o pai
-- da tarefa. "Ler todos do tipo",
-- herança de hierarquia e papel de administrador não passam.
create or replace function privado.passa_trava_sensivel(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (
    select (select auth.uid()) as uid, privado.meus_grupos_diretos() as diretos, privado.papeis_atuais() as papeis
  )
  select coalesce((
    select (t.lote_demo_id is not null or not privado.perfil_demo_isolado())
       and ( not t.sensivel
        or 'auditor' = any (eu.papeis)
        or t.responsavel_id = eu.uid
        or t.grupo_restrito_id = any (eu.diretos)
        or t.grupo_atribuido_id = any (eu.diretos)
        or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = eu.uid)
        or exists (select 1 from public.grupos_sensiveis_tarefa gs
                    where gs.tarefa_id = t.id and gs.grupo_id = any (eu.diretos))
        or exists (select 1 from public.tarefas s
                    where s.pai_id = t.id
                      and s.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                      and (s.grupo_atribuido_id = any (eu.diretos) or s.responsavel_id = eu.uid))
        or (t.pai_id is not null and t.tipo <> 'item_requisicao'
            and exists (select 1 from public.tarefas pai
                         where pai.id = t.pai_id
                           and (pai.grupo_atribuido_id = any (eu.diretos) or pai.responsavel_id = eu.uid))) )
    from public.tarefas t, eu where t.id = p_tarefa_id
  ), false);
$$;

-- Pode ver o registro? Fonte única para tabelas filhas (notas públicas,
-- anexos públicos, eventos públicos, vínculos, aprovações).
-- A política de public.tarefas repete parte desta lógica com initPlans por
-- desempenho; o teste de paridade (politicas-rls.md, seção 11) compara as duas.
create or replace function privado.pode_ver_tarefa(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with t as (
    select x.* from public.tarefas x where x.id = p_tarefa_id
  ), eu as (
    select (select auth.uid()) as uid, privado.papeis_atuais() as papeis,
           privado.acessos_atribuidos('ler') as alcance
  )
  select coalesce((
    select
      privado.passa_trava_sensivel(t.id)
      and cardinality(eu.papeis) > 0
      and (
        -- administrador e auditor leem tudo (o administrador para na trava acima)
        eu.papeis && array['administrador', 'auditor']::text[]
        -- aprovador designado vê o que aprova (RN-403)
        or exists (select 1 from public.participantes_tarefa p
                    where p.tarefa_id = t.id and p.usuario_id = eu.uid and p.papel = 'aprovador')
        -- solicitante, beneficiário e observador veem registros principais.
        -- A REQ inteira só para quem a pediu; o beneficiário de um RITM e o
        -- agente da SCTASK veem o cabeçalho pela função cabecalho_requisicao
        -- (RN-034, RN-115, P-031).
        or (t.tipo in ('requisicao', 'item_requisicao', 'incidente') and t.solicitante_id = eu.uid)
        or (t.tipo in ('requisicao', 'item_requisicao', 'incidente', 'problema', 'mudanca')
            and exists (select 1 from public.participantes_tarefa p
                         where p.tarefa_id = t.id and p.usuario_id = eu.uid
                           and p.papel in ('solicitante', 'beneficiario', 'observador')))
        -- atendentes: grupo atribuído com nível de leitura, responsável,
        -- tipo lido por inteiro, gestor de mudanças em CHG e CTASK
        or (eu.papeis && array['agente', 'coordenador', 'gestor_de_mudancas']::text[]
            and ( (t.grupo_atribuido_id::text || ':' || t.tipo) = any (eu.alcance)
               or t.responsavel_id = eu.uid
               or t.tipo = any (privado.tipos_ler_todos())
               or (t.tipo in ('mudanca', 'tarefa_mudanca') and 'gestor_de_mudancas' = any (eu.papeis))
               -- SCTASK: o agente vê o RITM pai inteiro, não os irmãos (RN-115)
               or (t.tipo = 'item_requisicao'
                   and exists (select 1 from public.tarefas s
                                where s.pai_id = t.id and s.tipo = 'tarefa_catalogo'
                                  and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (eu.alcance)
                                       or s.responsavel_id = eu.uid)))
               -- ITASK, PTASK e CTASK: o agente da tarefa lê o INC, o PRB ou a
               -- CHG pai (incidentes.md, ITASK; problemas.md, PTASK)
               or (t.tipo in ('incidente', 'problema', 'mudanca')
                   and exists (select 1 from public.tarefas f
                                where f.pai_id = t.id
                                  and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                                  and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance)
                                       or f.responsavel_id = eu.uid)))
               -- REQ inteira para quem atende um RITM dela (não para quem só
               -- tem a SCTASK neta)
               or (t.tipo = 'requisicao'
                   and exists (select 1 from public.tarefas r
                                where r.pai_id = t.id
                                  and ((r.grupo_atribuido_id::text || ':' || r.tipo) = any (eu.alcance)
                                       or r.responsavel_id = eu.uid)))
               -- tarefa filha: quem lê o pai pelo grupo vê as tarefas dele (RN-366)
               or (t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                   and exists (select 1 from public.tarefas pai
                                where pai.id = t.pai_id
                                  and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (eu.alcance)
                                       or pai.responsavel_id = eu.uid)))
            ))
      )
    from t, eu
  ), false);
$$;

-- Pode atender (alterar o registro e escrever nota privada nele)? Exige papel
-- de atendente, a trava sensível e nível atender_atribuidos (ou ler_todos) no
-- grupo atribuído, ou ser responsável, ou gestor de mudanças em CHG e CTASK,
-- ou atender o pai. Participação não basta. Atender a SCTASK não dá direito
-- de alterar o RITM pai (RN-115): ver atende_sctask_do_ritm.
create or replace function privado.pode_atender_tarefa(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select coalesce((
    select privado.eh_atendente()
      and privado.passa_trava_sensivel(t.id)
      and ( (t.grupo_atribuido_id::text || ':' || t.tipo) = any (eu.alcance)
         or t.responsavel_id = eu.uid
         or (t.tipo in ('mudanca', 'tarefa_mudanca') and privado.tem_papel('gestor_de_mudancas'))
         or exists (select 1 from public.tarefas pai
                     where pai.id = t.pai_id
                       and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (eu.alcance)
                            or pai.responsavel_id = eu.uid)) )
    from public.tarefas t, eu where t.id = p_tarefa_id
  ), false);
$$;

-- Caso especial da SCTASK (RN-115, RN-367): a pessoa atende uma SCTASK
-- filha deste RITM. Libera ler as notas privadas do RITM pai e escrever
-- notas nele; não libera alterar o RITM.
create or replace function privado.atende_sctask_do_ritm(p_ritm_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas s, eu
     where s.pai_id = p_ritm_id and s.tipo = 'tarefa_catalogo'
       and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (eu.alcance) or s.responsavel_id = eu.uid)
       and privado.passa_trava_sensivel(s.id)
  );
$$;

-- ITASK e PTASK: o agente da tarefa filha lê o INC ou o PRB pai inteiro,
-- inclusive notas privadas (incidentes.md, ITASK; problemas.md, PTASK). Não
-- altera o pai nem escreve nota privada nele. CTASK lê a CHG pela regra de
-- visibilidade, sem as notas privadas dela.
create or replace function privado.atende_tarefa_filha(p_pai_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas f, eu
     where f.pai_id = p_pai_id and f.tipo in ('tarefa_incidente', 'tarefa_problema')
       and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance) or f.responsavel_id = eu.uid)
       and privado.passa_trava_sensivel(f.id)
  );
$$;

-- Leitura de nota privada, anexo interno e evento interno: quem atende,
-- quem atende uma SCTASK do RITM (RN-367), uma ITASK ou PTASK do registro,
-- ou auditor (sensível incluso).
create or replace function privado.pode_ler_interno(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.pode_atender_tarefa(p_tarefa_id)
      or privado.atende_sctask_do_ritm(p_tarefa_id)
      or privado.atende_tarefa_filha(p_tarefa_id)
      or (privado.tem_papel('auditor') and exists (select 1 from public.tarefas t where t.id = p_tarefa_id));
$$;

-- Escrita de nota privada e de anexo interno.
create or replace function privado.pode_escrever_interno(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.pode_atender_tarefa(p_tarefa_id) or privado.atende_sctask_do_ritm(p_tarefa_id);
$$;

-- Delegação vigente: a pessoa logada responde pelas aprovações de p_titular.
create or replace function privado.eh_delegado_de(p_titular uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.delegacoes d
    where d.delegado_id = (select auth.uid()) and d.delegante_id = p_titular
      and now() between d.inicio_em and d.fim_em
  );
$$;

-- MFA por papel (P-006): se algum papel da pessoa está em
-- instalacao.mfa_obrigatorio_papeis, a sessão precisa estar em aal2.
create or replace function privado.mfa_satisfeito() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from public.instalacao i
        where i.mfa_obrigatorio_papeis && privado.papeis_atuais()
      );
$$;

-- ---------------------------------------------------------------------
-- 22.1 Funções do papel de integração (P-021, politicas-rls.md, seção 8)
-- ---------------------------------------------------------------------
-- A rota de integração autentica a credencial no servidor e, na mesma
-- transação, grava set_config('feedsm.origem_id', <id>, true). Estas funções
-- leem esse valor e falham fechado: valor vazio, não numérico, origem que não
-- existe, não está 'ativa' ou venceu dão nulo, e toda política nega.
create or replace function privado.origem_atual() returns bigint
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_txt   text := nullif(btrim(current_setting('feedsm.origem_id', true)), '');
  v_prova text := nullif(current_setting('feedsm.origem_prova', true), '');
  v_id    bigint;
begin
  if v_txt is null or v_txt !~ '^[0-9]{1,18}$' or v_prova is null then
    return null;
  end if;
  -- REV-008: a origem só vale com a prova da credencial na mesma transação.
  select o.id into v_id from public.origens_integracao o
   where o.id = v_txt::bigint and o.estado = 'ativa'
     and (o.validade_ate is null or o.validade_ate > now())
     and sha256(convert_to(v_prova, 'UTF8'))
         = case when o.modo_autenticacao in ('chave_api', 'token_cabecalho') then o.hash_chave else o.hash_prova end;
  return v_id;
end;
$$;

create or replace function privado.origem_tem_escopo(p_escopo text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p_escopo = any (o.escopos) from public.origens_integracao o
                    where o.id = privado.origem_atual()), false);
$$;

-- Grupos alcançados pela origem atual (RN-556).
create or replace function privado.grupos_da_origem() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case
    when privado.origem_atual() is null then '{}'::bigint[]
    when (select o.todos_os_grupos from public.origens_integracao o where o.id = privado.origem_atual())
      then coalesce((select array_agg(g.id) from public.grupos g), '{}')
    else coalesce((select array_agg(go.grupo_id) from public.grupos_origem_integracao go
                    where go.origem_id = privado.origem_atual()), '{}')
  end;
$$;

-- A origem alcança o registro: só os tipos que a API expõe (matriz da seção
-- 2 de politicas-rls.md, REV-006). INC criado por ela ou atribuído a grupo
-- alcançado; REQ e RITM só os que ela criou. SCTASK, ITASK, PRB, CHG e as
-- demais tarefas filhas nunca. Registro sensível nunca (CTRL-046).
create or replace function privado.integracao_alcanca(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.origem_atual() is not null
       and not t.sensivel
       and ( (t.tipo = 'incidente'
              and (t.origem_integracao_id = privado.origem_atual()
                   or t.grupo_atribuido_id = any (privado.grupos_da_origem())))
          or (t.tipo in ('requisicao', 'item_requisicao')
              and t.origem_integracao_id = privado.origem_atual()) )
    from public.tarefas t where t.id = p_tarefa_id
  ), false);
$$;

-- Tipo da origem atual (REV-007: nota "de e-mail" só pela origem de e-mail).
create or replace function privado.origem_tipo() returns text
language sql stable security definer set search_path = ''
as $$
  select o.tipo from public.origens_integracao o where o.id = privado.origem_atual();
$$;

-- A origem atual criou o registro (notas automáticas do processador de
-- alertas, RN-572 a RN-575, no INC que a própria origem abriu).
create or replace function privado.integracao_criou(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.origem_atual() is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id and t.origem_integracao_id = privado.origem_atual() and not t.sensivel);
$$;

-- Item de catálogo que a API pode pedir (requisicoes:escrever).
create or replace function privado.item_disponivel_api(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.itens_catalogo i
                  where i.id = p_item_id and i.publicado and i.disponivel_api and not i.sensivel);
$$;

revoke execute on all functions in schema privado from public, anon;
grant execute on function privado.tarefa_sensivel(bigint), privado.perfil_demo_isolado(),
  privado.alcanca_portal(bigint), privado.pode_ver_item(bigint), privado.envolvido_no_registro(bigint, uuid),
  privado.prioridade_matriz(text, text), privado.artigo_alcanca_portal(bigint),
  privado.tarefa_do_lote(bigint), privado.perfil_do_lote(uuid), privado.grupo_do_lote(bigint)
  to authenticated;
grant execute on function privado.item_vitrine_anonima(bigint), privado.artigo_vitrine_anonima(bigint)
  to anon, authenticated;
grant execute on function privado.usuario_ativo(), privado.papeis_atuais(), privado.tem_papel(text),
  privado.eh_atendente(), privado.eh_membro_do_grupo(bigint), privado.coordena_grupo(bigint), privado.meus_grupos(),
  privado.meus_grupos_diretos(), privado.nivel_grupo_tipo(bigint, text), privado.acessos_atribuidos(text),
  privado.tipos_ler_todos(), privado.tipo_tarefa(bigint), privado.passa_trava_sensivel(bigint),
  privado.pode_ver_tarefa(bigint), privado.pode_atender_tarefa(bigint), privado.atende_sctask_do_ritm(bigint),
  privado.atende_tarefa_filha(bigint),
  privado.pode_ler_interno(bigint), privado.pode_escrever_interno(bigint),
  privado.eh_delegado_de(uuid), privado.mfa_satisfeito()
  to authenticated;

-- REV-029: o que o perfil do lote grava em instalação mista nasce no lote.
-- Antes da checagem de RLS (with check), por isso a política restritiva
-- *_demo_isolado de politicas-rls.md 5.15 aceita a linha. Para os demais,
-- meu_lote_demo() é nulo e nada muda.
create or replace function privado.carimbar_lote_demo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.lote_demo_id is null then
    new.lote_demo_id := privado.meu_lote_demo();
  end if;
  return new;
end;
$$;
revoke execute on function privado.carimbar_lote_demo() from public, anon, authenticated;
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['tarefas', 'notas_publicas', 'notas_privadas', 'anexos', 'aprovacoes',
    'eventos_atividade', 'fila_envios', 'artigos', 'grupos', 'itens_catalogo', 'portais']
  loop
    execute format('create or replace trigger trg_%s_lote_demo before insert on public.%I '
                   'for each row execute function privado.carimbar_lote_demo()', v_tabela, v_tabela);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 23. Hook de token do Supabase Auth (Custom Access Token Hook)
-- ---------------------------------------------------------------------
-- Copia os papéis da tabela para app_metadata.papeis no JWT, para a
-- interface e o proxy. A RLS NÃO confia neste claim (lê as tabelas).
-- Ligado no painel do Supabase, Authentication > Hooks (passo manual,
-- autenticacao-e-papeis.md, RN-507).
-- Fonte: supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
create or replace function public.gancho_token_acesso(event jsonb) returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_papeis jsonb;
  v_ativo  boolean;
begin
  select coalesce(jsonb_agg(pu.papel order by pu.papel), '[]'::jsonb), bool_and(p.ativo)
    into v_papeis, v_ativo
  from public.perfis p
  left join public.papeis_usuario pu on pu.usuario_id = p.id
        -- RN-666 (REV-029): o mesmo filtro de privado.papeis_atuais, para a
        -- interface não oferecer ao perfil do lote o que o banco recusa.
        and not (pu.papel in ('administrador', 'auditor') and p.lote_demo_id is not null
                 and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false))
  where p.id = (event ->> 'user_id')::uuid
  group by p.id;

  if jsonb_typeof(v_claims -> 'app_metadata') is null then
    v_claims := jsonb_set(v_claims, '{app_metadata}', '{}'::jsonb);
  end if;
  v_claims := jsonb_set(v_claims, '{app_metadata,papeis}', coalesce(v_papeis, '[]'::jsonb));
  v_claims := jsonb_set(v_claims, '{app_metadata,ativo}', to_jsonb(coalesce(v_ativo, false)));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;
revoke execute on function public.gancho_token_acesso(jsonb) from public, anon, authenticated;
grant execute on function public.gancho_token_acesso(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
grant select on public.perfis, public.papeis_usuario to supabase_auth_admin;
grant select (demo_dedicada) on public.instalacao to supabase_auth_admin;
-- O papel do Auth não ignora a RLS: precisa de política própria de leitura,
-- como no exemplo da documentação (custom-claims-and-role-based-access-control-rbac).
drop policy if exists perfis_select_auth_admin on public.perfis;
create policy perfis_select_auth_admin on public.perfis
  for select to supabase_auth_admin using (true);
drop policy if exists papeis_select_auth_admin on public.papeis_usuario;
create policy papeis_select_auth_admin on public.papeis_usuario
  for select to supabase_auth_admin using (true);
drop policy if exists instalacao_select_auth_admin on public.instalacao;
create policy instalacao_select_auth_admin on public.instalacao
  for select to supabase_auth_admin using (true);
