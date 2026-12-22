-- =====================================================================
-- Spec 0025 (terceira leva do portal), CT-O08: as funções do solicitante
-- no banco (20261227100000 a 20261227100300).
--
--   POR01 a POR07: public.relatar_problema (sessão, portal, entradas,
--     INC criado, grupo elegível, lote, relacionado, limite RN-772 e duas
--     conexões pelo dblink, a segunda esperando a trava consultiva do
--     limite);
--   POR08 a POR12: public.ler_incidente_do_solicitante (quem lê, notas e
--     nomes, andamento com texto fixo, prazo de um relógio só);
--   POR13: public.previa_do_cancelamento_do_pedido (guardas e paridade com
--     cancelar_minha_requisicao);
--   POR14 e POR15: public.buscar_no_portal e listar_artigos_do_portal;
--   POR16: public.modo_demonstracao_ativo;
--   POR17: grants;
--   POR18 a POR22: as guardas que a revisão da 0.22.0 achou sem
--     verificação (R0220-02).
--
-- As provas desta leva (qa/banco/provar-regressao.sh): a 107 tira a posse
-- da leitura do INC (POR08b); a 108 o alcance do portal no relato
-- (POR02b); a 109 o limite (POR06c e POR07a); a 110 a função da prévia
-- (POR13a e POR13d); a 111 o filtro das notas ocultas e excluídas (POR09a e POR09c); a 112 o
-- estado do relacionado (POR05c); a 113 o texto fixo do andamento
-- (POR11a e POR11b); a 114 o prazo vencido (POR12c e POR12d); a 130 o papel em
-- privado.nome_de_quem_atende (POR10e); a 131 o lote e pode_ver_tarefa na leitura do INC
-- (POR08f); a 132 a posse na prévia (POR13b); a 133 a posse do
-- relacionado (POR05a); a 134 o MFA da leitura do INC (POR08g); a 135 o
-- lote do grupo (POR04j e POR04n); a 136 a relação em nome_de_quem_atende (POR10f); as 300 a 309, uma
-- guarda cada (POR18a a POR22b e POR18c).
-- As provas antigas que alcançam este arquivo: a 33 (a reserva do limite
-- sem a trava consultiva: POR07a) e a 77 (usuario_ativo sem a conta
-- ativa: POR01b, POR08e e POR16d).
--
-- Roda depois de ultimo-administrador.sql e antes de configuracao.sql.
-- Fixtures próprias com o prefixo c2500000; devolve a instalação como
-- estava (grupo padrão, MFA por papel e os lotes de demonstração ativos).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set sol    'c2500000-0000-0000-0000-000000000001'
\set outro  'c2500000-0000-0000-0000-000000000002'
\set ag     'c2500000-0000-0000-0000-000000000003'
\set agobs  'c2500000-0000-0000-0000-000000000004'
\set agex   'c2500000-0000-0000-0000-000000000005'
\set membro 'c2500000-0000-0000-0000-000000000006'
\set adm    'c2500000-0000-0000-0000-000000000007'
\set inat   'c2500000-0000-0000-0000-000000000008'
\set demo   'c2500000-0000-0000-0000-000000000009'
\set benef  'c2500000-0000-0000-0000-00000000000a'
\set lim    'c2500000-0000-0000-0000-00000000000b'
\set dbl    'c2500000-0000-0000-0000-00000000000c'
\set lote   'c2500000-0000-0000-0000-0000000000f1'

reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
select set_config('por.padrao_antes', coalesce((select grupo_padrao_atendimento_id::text from public.instalacao limit 1), ''), false);
select set_config('por.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao limit 1), false);
insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote POR', 'carregando');
insert into auth.users (id, email)
select u::uuid, teste.em('por' || right(u, 2))
  from unnest(array[:'sol', :'outro', :'ag', :'agobs', :'agex', :'membro', :'adm', :'inat', :'demo', :'benef',
                    :'lim', :'dbl']) u;
insert into public.perfis (id, nome, nome_exibicao, email)
select u::uuid, 'Pessoa POR ' || right(u, 2), 'Exibe POR ' || right(u, 2), teste.em('por' || right(u, 2))
  from unnest(array[:'sol', :'outro', :'ag', :'agobs', :'agex', :'membro', :'adm', :'inat', :'demo', :'benef',
                    :'lim', :'dbl']) u;
update public.perfis set ativo = false where id = :'inat';
update public.perfis set lote_demo_id = :'lote' where id = :'demo';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'ag', 'agente'), (:'agobs', 'agente'), (:'agex', 'agente'), (:'adm', 'administrador');

insert into public.grupos (nome, finalidade, ativo) values
 ('POR atende', 'atendimento', true), ('POR le todos', 'atendimento', true), ('POR le atribuidos', 'atendimento', true),
 ('POR nenhum', 'atendimento', true), ('POR aprovacao', 'aprovacao', true), ('POR inativo', 'atendimento', false),
 ('POR restrito', 'atendimento', true);
insert into public.grupos (nome, finalidade, ativo, lote_demo_id) values ('POR lote', 'atendimento', true, :'lote');
select set_config('por.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('ok', 'POR atende'), ('lt', 'POR le todos'), ('la', 'POR le atribuidos'), ('nada', 'POR nenhum'),
               ('apr', 'POR aprovacao'), ('inat', 'POR inativo'), ('rest', 'POR restrito'), ('lote', 'POR lote')) x (k, n);
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel) values
 (current_setting('por.g_lt')::bigint, 'incidente', 'ler_todos'),
 (current_setting('por.g_la')::bigint, 'incidente', 'ler_atribuidos'),
 (current_setting('por.g_nada')::bigint, 'incidente', 'nenhum');
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('por.g_ok')::bigint, :'membro'), (current_setting('por.g_rest')::bigint, :'outro');

insert into public.servicos (nome, grupo_suporte_id, ativo, dono_id) values
 ('POR servico ok', current_setting('por.g_ok')::bigint, true, null),
 ('POR servico lt', current_setting('por.g_lt')::bigint, true, null),
 ('POR servico la', current_setting('por.g_la')::bigint, true, null),
 ('POR servico nada', current_setting('por.g_nada')::bigint, true, null),
 ('POR servico inativo', current_setting('por.g_ok')::bigint, false, null),
 ('POR servico lote', current_setting('por.g_lote')::bigint, true, null),
 ('POR servico dono real', current_setting('por.g_ok')::bigint, true, :'ag');
-- O gatilho do serviço recusa grupo inativo ou de aprovação: as duas
-- fixtures que provam a recusa do relato entram sem os gatilhos.
set session_replication_role = replica;
insert into public.servicos (nome, grupo_suporte_id, ativo) values
 ('POR servico apr', current_setting('por.g_apr')::bigint, true),
 ('POR servico grupo inativo', current_setting('por.g_inat')::bigint, true);
set session_replication_role = origin;
select set_config('por.s_' || x.k, (select id::text from public.servicos where nome = x.n), false)
  from (values ('ok', 'POR servico ok'), ('lt', 'POR servico lt'), ('la', 'POR servico la'),
               ('nada', 'POR servico nada'), ('apr', 'POR servico apr'), ('ginat', 'POR servico grupo inativo'),
               ('inat', 'POR servico inativo'), ('lote', 'POR servico lote'), ('dono', 'POR servico dono real')) x (k, n);

insert into public.portais (slug, nome) values ('por-central', 'POR Central'), ('por-outro', 'POR Outro'),
  ('por-restrito', 'POR Restrito');
insert into public.portais (slug, nome, ativo) values ('por-inativo', 'POR Inativo', false);
insert into public.portais (slug, nome, lote_demo_id) values ('por-lote', 'POR Lote', :'lote');
select set_config('por.p_' || x.k, (select id::text from public.portais where slug = x.n), false)
  from (values ('c', 'por-central'), ('o', 'por-outro'), ('r', 'por-restrito'), ('i', 'por-inativo'),
               ('l', 'por-lote')) x (k, n);
insert into public.publico_portal (portal_id, grupo_id)
values (current_setting('por.p_r')::bigint, current_setting('por.g_rest')::bigint);
update public.instalacao set grupo_padrao_atendimento_id = null;

\set p_c  '(current_setting(''por.p_c'')::bigint)'
\set p_o  '(current_setting(''por.p_o'')::bigint)'
\set p_r  '(current_setting(''por.p_r'')::bigint)'
\set p_i  '(current_setting(''por.p_i'')::bigint)'
\set p_l  '(current_setting(''por.p_l'')::bigint)'

-- INC fechados da Carla (sol), do outro e o real do perfil de demonstração,
-- e um INC aberto da Carla.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, grupo_atribuido_id) values
 ('incidente', 'novo', 'POR fechado da sol', 'x', :'sol', current_setting('por.g_ok')::bigint),
 ('incidente', 'novo', 'POR fechado do outro', 'x', :'outro', current_setting('por.g_ok')::bigint),
 ('incidente', 'novo', 'POR fechado do demo real', 'x', :'demo', current_setting('por.g_ok')::bigint),
 ('incidente', 'novo', 'POR aberto da sol', 'x', :'sol', current_setting('por.g_ok')::bigint),
 ('incidente', 'novo', 'POR da inativa', 'x', :'inat', current_setting('por.g_ok')::bigint);
insert into public.incidentes (id)
select id from public.tarefas where titulo in ('POR fechado da sol', 'POR fechado do outro', 'POR fechado do demo real',
                                              'POR aberto da sol', 'POR da inativa');
commit;
update public.tarefas set estado = 'resolvido'
 where titulo in ('POR fechado da sol', 'POR fechado do outro', 'POR fechado do demo real');
update public.tarefas set estado = 'fechado'
 where titulo in ('POR fechado da sol', 'POR fechado do outro', 'POR fechado do demo real');
select set_config('por.' || x.k, (select numero from public.tarefas where titulo = x.t), false)
  from (values ('fech_sol', 'POR fechado da sol'), ('fech_outro', 'POR fechado do outro'),
               ('fech_demo', 'POR fechado do demo real'), ('aberto_sol', 'POR aberto da sol'),
               ('da_inat', 'POR da inativa')) x (k, t);

-- A REQ da Carla (três RITM nos dois casos da prévia) e a REQ 2 (um RITM).
select set_config('por.item', (select min(i.id)::text from public.itens_catalogo i
                                 where exists (select 1 from public.versoes_formulario v where v.item_catalogo_id = i.id)), false);
select set_config('por.versao', (select min(v.id)::text from public.versoes_formulario v
                                   where v.item_catalogo_id = current_setting('por.item')::bigint), false);
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, portal_id) values
 ('requisicao', 'aberta', 'POR REQ', :'sol', :p_c), ('requisicao', 'aberta', 'POR REQ 2', :'sol', :p_c);
insert into public.requisicoes (id) select id from public.tarefas where titulo in ('POR REQ', 'POR REQ 2');
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id)
select 'item_requisicao', r.id, x.estado, x.titulo, :'sol'
  from public.tarefas r,
       (values ('POR REQ', 'aguardando_aprovacao', 'POR RITM 1'), ('POR REQ', 'aberto', 'POR RITM 2'),
               ('POR REQ', 'aberto', 'POR RITM 3'), ('POR REQ 2', 'aguardando_aprovacao', 'POR RITM 4')) x (req, estado, titulo)
 where r.titulo = x.req;
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select t.id, current_setting('por.item')::bigint, current_setting('por.versao')::bigint,
       case when t.titulo = 'POR RITM 2' then :'benef'::uuid else :'sol'::uuid end
  from public.tarefas t where t.titulo in ('POR RITM 1', 'POR RITM 2', 'POR RITM 3', 'POR RITM 4');
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
select 'tarefa_catalogo', r.id, 'aberta', 'POR SCTASK de ' || r.titulo, current_setting('por.g_ok')::bigint
  from public.tarefas r where r.titulo in ('POR RITM 2', 'POR RITM 3');
insert into public.tarefas_catalogo (id, ordem) select id, 1 from public.tarefas where titulo like 'POR SCTASK de %';
commit;
update public.tarefas set estado = 'em_atendimento' where titulo = 'POR SCTASK de POR RITM 3';
select set_config('por.req', (select id::text from public.tarefas where titulo = 'POR REQ'), false);
select set_config('por.req2', (select id::text from public.tarefas where titulo = 'POR REQ 2'), false);
-- ---------------------------------------------------------------------
-- POR01 a POR07: relatar_problema
-- ---------------------------------------------------------------------
set role authenticated;
select teste.erro('POR01a sem sessão: 42501',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'')', :p_c), '42501');
select teste.como(:'inat');
select teste.erro('POR01b conta inativa: 42501',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'')', :p_c), '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante'];
set role authenticated;
select teste.como(:'sol');
select teste.erro('POR01c sem o MFA exigido: 42501',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'')', :p_c), '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('por.mfa_antes')::text[];
set role authenticated;
select teste.como(:'sol');
select teste.erro('POR02a portal inativo: P0002',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'')', :p_i), 'P0002');
select teste.ok('POR02b portal fora do alcance: P0002',
  teste.ataque(format('perform public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'')', :p_r)) = 'P0002');
select teste.erro('POR02c portal inexistente: P0002',
  'select public.relatar_problema(-1, ''Titulo POR'', ''Descricao POR'', ''media'')', 'P0002');
select teste.erro('POR03a título vazio: 22023',
  format('select public.relatar_problema(%s, ''   '', ''Descricao POR'', ''media'')', :p_c), '22023');
select teste.erro('POR03b título com 201 caracteres: 22023',
  format('select public.relatar_problema(%s, repeat(''a'', 201), ''Descricao POR'', ''media'')', :p_c), '22023');
select teste.erro('POR03c urgência inválida: 22023',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''critica'')', :p_c), '22023');
select teste.erro('POR03d serviço inativo: 22023',
  format('select public.relatar_problema(%s, ''Titulo POR'', ''Descricao POR'', ''media'', %s)', :p_c,
         current_setting('por.s_inat')), '22023');
select teste.erro('POR03e descrição vazia: 22023',
  format('select public.relatar_problema(%s, ''Titulo POR'', '''', ''media'')', :p_c), '22023');

-- Um relato válido com o serviço VPN (grupo elegível sem linha de acesso).
select set_config('por.r1', public.relatar_problema(:p_c, '  Senha expirada POR  ', 'Não consigo entrar POR',
  'media', current_setting('por.s_ok')::bigint)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('POR04a INC nasce no portal: novo, canal portal, impacto nulo, urgência pedida, prioridade da matriz, extensão',
  (select t.tipo = 'incidente' and t.estado = 'novo' and t.canal_abertura = 'portal' and t.impacto is null
          and t.urgencia = 'media' and t.prioridade = privado.prioridade_matriz('baixo', 'media')
          and t.portal_id = current_setting('por.p_c')::bigint and t.titulo = 'Senha expirada POR'
          and t.solicitante_id = :'sol' and t.aberto_por_id = :'sol' and t.responsavel_id is null and not t.sensivel
          and t.servico_id = current_setting('por.s_ok')::bigint and t.lote_demo_id is null
          and exists (select 1 from public.incidentes i where i.id = t.id)
     from public.tarefas t where t.id = (current_setting('por.r1')::jsonb ->> 'id')::bigint),
  current_setting('por.r1'));
select teste.ok('POR04b grupo do serviço (sem linha em acessos_grupo_tipo, RF-014)',
  (select grupo_atribuido_id = current_setting('por.g_ok')::bigint from public.tarefas
    where id = (current_setting('por.r1')::jsonb ->> 'id')::bigint));
select teste.ok('POR04c devolve id, número, estado, versão, primeira resposta e fuso, sem chave a mais',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('por.r1')::jsonb) k)
    = array['estado', 'fuso', 'id', 'numero', 'primeira_resposta_em', 'versao']
  and current_setting('por.r1')::jsonb ->> 'numero' like 'INC%'
  and (current_setting('por.r1')::jsonb ->> 'primeira_resposta_em')::timestamptz is not distinct from
      (select r.prazo_em from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
        where r.tarefa_id = (current_setting('por.r1')::jsonb ->> 'id')::bigint and d.nivel = 'pedido'
          and d.metrica = 'resposta' order by r.iniciado_em desc, r.id desc limit 1),
  current_setting('por.r1'));

-- O grupo, serviço por serviço (sem grupo padrão), e o padrão da instalação.
create function pg_temp.por_grupo(p_quem text, p_portal bigint, p_servico bigint) returns text
language plpgsql as $$
declare v jsonb;
begin
  perform teste.como(p_quem);
  set local role authenticated;
  v := public.relatar_problema(p_portal, 'Grupo POR', 'Descricao do grupo POR', 'baixa', p_servico);
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return coalesce((select t.grupo_atribuido_id::text from public.tarefas t where t.id = (v ->> 'id')::bigint), 'nulo');
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return sqlstate;
end $$;
select teste.ok('POR04d ler_todos recebe o INC', pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_lt')::bigint)
  = current_setting('por.g_lt'));
select teste.ok('POR04e ler_atribuidos não recebe', pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_la')::bigint) = 'nulo');
select teste.ok('POR04f nenhum não recebe', pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_nada')::bigint) = 'nulo');
select teste.ok('POR04g finalidade aprovação não recebe', pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_apr')::bigint) = 'nulo');
select teste.ok('POR04h grupo inativo não recebe', pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_ginat')::bigint) = 'nulo');
select teste.ok('POR04i sem serviço e sem grupo padrão: nulo (triagem)', pg_temp.por_grupo(:'sol', :p_c, null) = 'nulo');
update public.instalacao set grupo_padrao_atendimento_id = current_setting('por.g_lt')::bigint;
select teste.ok('POR04k sem serviço: o grupo padrão da instalação', pg_temp.por_grupo(:'sol', :p_c, null) = current_setting('por.g_lt'));
select teste.ok('POR04l serviço com grupo inelegível cai no grupo padrão',
  pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_nada')::bigint) = current_setting('por.g_lt'));
update public.instalacao set grupo_padrao_atendimento_id = null;
-- Lote (G0025-01).
select teste.ok('POR04j perfil isolado com serviço de grupo real: INC sem grupo real',
  pg_temp.por_grupo(:'demo', :p_l, current_setting('por.s_ok')::bigint) = 'nulo');
select teste.ok('POR04m perfil isolado com serviço do grupo do lote: o grupo do lote',
  pg_temp.por_grupo(:'demo', :p_l, current_setting('por.s_lote')::bigint) = current_setting('por.g_lote'));
select teste.ok('POR04n INC real nunca cai em grupo do lote',
  pg_temp.por_grupo(:'sol', :p_c, current_setting('por.s_lote')::bigint) = 'nulo');
select teste.ok('POR04o perfil isolado com serviço de dono real: 22023',
  pg_temp.por_grupo(:'demo', :p_l, current_setting('por.s_dono')::bigint) = '22023');
select teste.ok('POR04p perfil isolado em portal sem lote: P0002',
  pg_temp.por_grupo(:'demo', :p_c, null) = 'P0002');
select teste.ok('POR04q INC do perfil isolado nasce no lote',
  (select t.lote_demo_id = :'lote' from public.tarefas t
    where t.solicitante_id = :'demo' and t.titulo = 'Grupo POR' order by t.id desc limit 1));

-- Relacionado ("Relatar de novo").
set role authenticated;
select teste.como(:'adm');
select teste.ok('POR05a relacionado de outra pessoa, por quem o lê: P0002',
  teste.ataque(format('perform public.relatar_problema(%s, ''Retorno POR'', ''Descricao POR'', ''media'', null, %L)',
                      :p_c, current_setting('por.fech_outro'))) = 'P0002');
select teste.como(:'sol');
select teste.erro('POR05b relacionado de outra pessoa: P0002',
  format('select public.relatar_problema(%s, ''Retorno POR'', ''Descricao POR'', ''media'', null, %L)',
         :p_c, current_setting('por.fech_outro')), 'P0002');
select teste.ok('POR05c relacionado não fechado: 23514',
  teste.ataque(format('perform public.relatar_problema(%s, ''Retorno POR'', ''Descricao POR'', ''media'', null, %L)',
                      :p_c, current_setting('por.aberto_sol'))) = '23514');
select teste.como(:'demo');
select teste.erro('POR05e relacionado de fora do lote para o perfil isolado: P0002',
  format('select public.relatar_problema(%s, ''Retorno POR'', ''Descricao POR'', ''media'', null, %L)',
         :p_l, current_setting('por.fech_demo')), 'P0002');
select teste.como(:'sol');
select set_config('por.r_rel', public.relatar_problema(:p_c, 'Retorno de POR', 'Voltou POR', 'alta', null,
  lower(current_setting('por.fech_sol')))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('POR05f vínculo relacionado do INC novo ao antigo',
  exists (select 1 from public.vinculos_tarefas v
           where v.origem_id = (current_setting('por.r_rel')::jsonb ->> 'id')::bigint
             and v.destino_id = (select id from public.tarefas where numero = current_setting('por.fech_sol'))
             and v.tipo = 'relacionado'));
set role authenticated;
select teste.como(:'sol');
select teste.erro('POR05d relacionado que é REQ: P0002',
  format('select public.relatar_problema(%s, ''Retorno POR'', ''Descricao POR'', ''media'', null, %L)',
         :p_c, (select t.numero from public.tarefas t where t.titulo = 'POR REQ')),
  'P0002');
reset role;

-- Limite RN-772: 30 por minuto; relato recusado não gasta a vaga.
set role authenticated;
select teste.como(:'lim');
select teste.erro('POR06a relato recusado (título vazio)',
  format('select public.relatar_problema(%s, '''', ''Descricao POR'', ''media'')', :p_c), '22023');
reset role;
select teste.ok('POR06b relato recusado não gasta a vaga',
  (select count(*) from public.eventos_limite where chave = 'submissao:' || :'lim') = 0);
insert into public.eventos_limite (chave) select 'submissao:' || :'lim' from generate_series(1, 29);
set role authenticated;
select teste.como(:'lim');
select set_config('por.r30', teste.estado(format('select public.relatar_problema(%s, ''Trigesimo POR'', ''Descricao POR'', ''media'')', :p_c)), false);
select teste.ok('POR06c a 30ª passa e a 31ª no minuto recebe 54000',
  current_setting('por.r30') = 'ok'
  and teste.ataque(format('perform public.relatar_problema(%s, ''Trigesimo primeiro POR'', ''Descricao POR'', ''media'')', :p_c)) = '54000',
  current_setting('por.r30'));
reset role;
select set_config('request.jwt.claims', '', false);

-- Insert direto pela Data API sem a extensão continua falhando.
set role authenticated;
select teste.como(:'sol');
select teste.erro('POR06d insert direto do INC do portal sem a extensão: 23514',
  format($q$do $d$ begin set constraints all immediate;
    insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura, portal_id, urgencia)
    values ('incidente', 'novo', 'Direto POR', %L, %L, 'portal', %s, 'media'); end $d$$q$, :'sol', :'sol', :p_c), '23514');
reset role;
select set_config('request.jwt.claims', '', false);

-- Duas conexões da mesma pessoa (G0025-11): a segunda espera a trava
-- consultiva do limite, nunca a linha, e as duas terminam.
create extension if not exists dblink;
select set_config('por.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('por_c1', current_setting('por.conexao'));
select dblink_connect('por_c2', current_setting('por.conexao'));
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['por_c1', 'por_c2']) c;
select dblink_exec(c, format('do $d$ begin perform teste.como(%L); end $d$', :'dbl')) from unnest(array['por_c1', 'por_c2']) c;
select dblink_exec(c, 'set role authenticated') from unnest(array['por_c1', 'por_c2']) c;
select set_config('por.pid1', (select pid::text from dblink('por_c1', 'select pg_backend_pid()') as t (pid int)), false);
select set_config('por.pid2', (select pid::text from dblink('por_c2', 'select pg_backend_pid()') as t (pid int)), false);
create function pg_temp.por_duas(p_portal bigint) returns text language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_espera text := 'livre';
  v_pid1 int := current_setting('por.pid1')::int;
  v_pid2 int := current_setting('por.pid2')::int;
  v_ate timestamptz := clock_timestamp() + interval '5 seconds';
  v_sql text := format('select public.relatar_problema(%s, %L, %L, %L)::text', p_portal, 'Paralelo POR', 'Descricao POR', 'media');
begin
  perform dblink_exec('por_c1', 'begin');
  select t.r into v_r1 from dblink('por_c1', v_sql, false) as t (r text);
  perform dblink_exec('por_c2', 'begin');
  perform dblink_send_query('por_c2', v_sql);
  loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity a
                where a.pid = v_pid2 and a.wait_event_type = 'Lock' and a.wait_event in ('transactionid', 'tuple')) then
      v_espera := 'linha';
      exit;
    end if;
    if exists (select 1 from pg_stat_activity a
                where a.pid = v_pid2 and a.wait_event_type = 'Lock' and a.wait_event = 'advisory'
                  and v_pid1 = any (pg_blocking_pids(v_pid2))) then
      v_espera := 'consultiva';
      exit;
    end if;
    exit when dblink_is_busy('por_c2') = 0;
    if clock_timestamp() > v_ate then
      v_espera := 'ocupada';
      exit;
    end if;
    perform pg_sleep(0.01);
  end loop;
  perform dblink_exec('por_c1', 'commit');
  select t.r into v_r2 from dblink_get_result('por_c2', false) as t (r text);
  perform 1 from dblink_get_result('por_c2', false) as t (r text);
  perform dblink_exec('por_c2', 'commit');
  return coalesce(v_r1, '?') || ' | ' || coalesce(v_r2, '?') || ' | ' || v_espera;
end $$;
select set_config('por.duas', pg_temp.por_duas(:p_c), false);
select dblink_disconnect('por_c1');
select dblink_disconnect('por_c2');
select teste.ok('POR07a a segunda conexão espera a trava consultiva do limite, e as duas criam o INC',
  split_part(current_setting('por.duas'), ' | ', 1) like '%"numero": "INC%'
  and split_part(current_setting('por.duas'), ' | ', 2) like '%"numero": "INC%'
  and split_part(current_setting('por.duas'), ' | ', 3) = 'consultiva', current_setting('por.duas'));
select teste.ok('POR07b sem espera de linha',
  split_part(current_setting('por.duas'), ' | ', 3) <> 'linha', current_setting('por.duas'));

-- ---------------------------------------------------------------------
-- POR08 a POR12: ler_incidente_do_solicitante
-- ---------------------------------------------------------------------
-- O INC A da Carla: grupo POR atende (o membro sem papel está nele), o
-- agente ex-responsável passou por ele, o responsável atual é o agente.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, grupo_atribuido_id, servico_id, urgencia)
values ('incidente', 'novo', 'POR INC A', 'Descricao do INC A', :'sol', current_setting('por.g_ok')::bigint,
        current_setting('por.s_ok')::bigint, 'alta');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'POR INC A';
commit;
select set_config('por.a', (select id::text from public.tarefas where titulo = 'POR INC A'), false);
select set_config('por.a_num', (select numero from public.tarefas where titulo = 'POR INC A'), false);
\set inc_a '(current_setting(''por.a'')::bigint)'
update public.tarefas set responsavel_id = :'agex' where id = :inc_a;
update public.tarefas set responsavel_id = :'ag' where id = :inc_a;
update public.tarefas set estado = 'em_atendimento' where id = :inc_a;
update public.perfis set nome_exibicao = 'Atendente Ana POR' where id = :'ag';
insert into public.notas_publicas (tarefa_id, autor_id, corpo, origem, criado_em) values
 (:inc_a, :'sol', 'Nota da propria POR', 'app', now() - interval '10 minutes'),
 (:inc_a, :'ag', 'Nota do responsavel POR', 'app', now() - interval '9 minutes'),
 (:inc_a, :'agex', 'Nota do ex responsavel POR', 'app', now() - interval '8 minutes'),
 (:inc_a, :'agobs', 'Nota do observador POR', 'app', now() - interval '7 minutes'),
 (:inc_a, :'membro', 'Nota do membro sem papel POR', 'app', now() - interval '6 minutes'),
 (:inc_a, :'outro', 'Nota de outra pessoa POR', 'app', now() - interval '5 minutes'),
 (:inc_a, null, 'Nota do sistema POR', 'sistema', now() - interval '4 minutes');
insert into public.notas_publicas (tarefa_id, autor_id, corpo, oculta_em, motivo_ocultar) values
 (:inc_a, :'ag', 'NOTA-OCULTA-POR', now(), 'teste');
insert into public.notas_publicas (tarefa_id, autor_id, corpo, excluida_em) values
 (:inc_a, :'ag', 'NOTA-EXCLUIDA-POR', now());
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (:inc_a, :'ag', 'NOTA-PRIVADA-POR');

set role authenticated;
select teste.como(:'sol');
select set_config('por.l_sol', coalesce(public.ler_incidente_do_solicitante(lower(current_setting('por.a_num')))::text, 'nulo'), false);
select teste.ok('POR08a a solicitante lê o próprio INC (número sem diferenciar maiúsculas)',
  current_setting('por.l_sol') <> 'nulo'
  and current_setting('por.l_sol')::jsonb ->> 'numero' = current_setting('por.a_num')
  and (current_setting('por.l_sol')::jsonb ->> 'equipe') = 'POR atende'
  and (current_setting('por.l_sol')::jsonb ->> 'servico') = 'POR servico ok'
  and (current_setting('por.l_sol')::jsonb ->> 'urgencia') = 'alta'
  and (current_setting('por.l_sol')::jsonb -> 'acoes') = '{"pode_escrever": true, "pode_responder": false, "pode_cancelar": true, "pode_relatar_de_novo": false}'::jsonb,
  current_setting('por.l_sol'));
select teste.como(:'ag');
select teste.ok('POR08b o atendente responsável recebe nulo (a tela é do solicitante)',
  public.ler_incidente_do_solicitante(current_setting('por.a_num')) is null);
select teste.como(:'outro');
select teste.ok('POR08c outra pessoa recebe nulo', public.ler_incidente_do_solicitante(current_setting('por.a_num')) is null);
select teste.como(:'sol');
select teste.ok('POR08d número de REQ e inexistente recebem nulo',
  public.ler_incidente_do_solicitante((select numero from public.tarefas where titulo = 'POR REQ')) is null
  and public.ler_incidente_do_solicitante('INC9999999999') is null and public.ler_incidente_do_solicitante(null) is null);
select teste.como(:'inat');
select teste.ok('POR08e conta inativa recebe nulo (mesmo sendo a solicitante)',
  public.ler_incidente_do_solicitante(current_setting('por.da_inat')) is null);
select teste.como(:'demo');
select teste.ok('POR08f perfil isolado não lê o INC real de que é solicitante',
  public.ler_incidente_do_solicitante(current_setting('por.fech_demo')) is null);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante'];
set role authenticated;
select teste.como(:'sol');
select teste.ok('POR08g sem o MFA exigido recebe nulo', public.ler_incidente_do_solicitante(current_setting('por.a_num')) is null);
select teste.como(:'sol', 'aal2');
select teste.ok('POR08h com o MFA em aal2 lê', public.ler_incidente_do_solicitante(current_setting('por.a_num')) is not null);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('por.mfa_antes')::text[];
select set_config('request.jwt.claims', '', false);
set role authenticated;
select teste.ok('POR08i sem sessão recebe nulo', public.ler_incidente_do_solicitante(current_setting('por.a_num')) is null);
reset role;

-- Notas e nomes.
create function pg_temp.por_nota(p_corpo text) returns jsonb language sql as $$
  select n from jsonb_array_elements(current_setting('por.l_sol')::jsonb -> 'notas') n where n ->> 'corpo' = p_corpo;
$$;
select teste.ok('POR09a só notas públicas visíveis: sete, em ordem cronológica',
  jsonb_array_length(current_setting('por.l_sol')::jsonb -> 'notas') = 7
  and (current_setting('por.l_sol')::jsonb -> 'notas' -> 0 ->> 'corpo') = 'Nota da propria POR'
  and (current_setting('por.l_sol')::jsonb -> 'notas' -> 6 ->> 'corpo') = 'Nota do sistema POR');
select teste.ok('POR09b nota privada nunca sai', position('NOTA-PRIVADA-POR' in current_setting('por.l_sol')) = 0);
select teste.ok('POR09c nota oculta e excluída nunca saem',
  position('NOTA-OCULTA-POR' in current_setting('por.l_sol')) = 0
  and position('NOTA-EXCLUIDA-POR' in current_setting('por.l_sol')) = 0);
select teste.ok('POR09d nenhum e-mail nem id de outra pessoa no jsonb',
  position(chr(64) in current_setting('por.l_sol')) = 0
  and position(:'ag' in current_setting('por.l_sol')) = 0 and position(:'outro' in current_setting('por.l_sol')) = 0);
select teste.ok('POR10a a própria pessoa é "voce", sem nome',
  pg_temp.por_nota('Nota da propria POR') ->> 'autor' = 'voce' and pg_temp.por_nota('Nota da propria POR') -> 'nome' = 'null'::jsonb);
select teste.ok('POR10b o responsável atual sai "atendimento" com o nome de exibição',
  pg_temp.por_nota('Nota do responsavel POR') ->> 'autor' = 'atendimento'
  and pg_temp.por_nota('Nota do responsavel POR') ->> 'nome' = 'Atendente Ana POR'
  and current_setting('por.l_sol')::jsonb ->> 'responsavel' = 'Atendente Ana POR');
select teste.ok('POR10c quem já foi responsável sai com o nome',
  pg_temp.por_nota('Nota do ex responsavel POR') ->> 'autor' = 'atendimento'
  and pg_temp.por_nota('Nota do ex responsavel POR') ->> 'nome' = 'Exibe POR 05');
select teste.ok('POR10d outra pessoa sem papel sai "participante", sem nome',
  pg_temp.por_nota('Nota de outra pessoa POR') ->> 'autor' = 'participante'
  and pg_temp.por_nota('Nota de outra pessoa POR') -> 'nome' = 'null'::jsonb);
select teste.ok('POR10e membro do grupo atribuído sem papel sai "participante", sem nome',
  pg_temp.por_nota('Nota do membro sem papel POR') ->> 'autor' = 'participante'
  and pg_temp.por_nota('Nota do membro sem papel POR') -> 'nome' = 'null'::jsonb,
  pg_temp.por_nota('Nota do membro sem papel POR')::text);
select teste.ok('POR10f agente observador (sem relação com o INC) sai "atendimento", sem nome',
  pg_temp.por_nota('Nota do observador POR') ->> 'autor' = 'atendimento'
  and pg_temp.por_nota('Nota do observador POR') -> 'nome' = 'null'::jsonb,
  pg_temp.por_nota('Nota do observador POR')::text);
select teste.ok('POR10g nota do sistema sai "sistema", sem nome',
  pg_temp.por_nota('Nota do sistema POR') ->> 'autor' = 'sistema' and pg_temp.por_nota('Nota do sistema POR') -> 'nome' = 'null'::jsonb);

-- Perfil isolado: nome de fora do lote nunca sai. O INC do lote do demo
-- com o agente real como responsável.
begin;
select teste.como(:'demo');
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, responsavel_id)
values ('incidente', 'novo', 'POR INC do lote', 'x', :'demo', :'ag');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'POR INC do lote';
commit;
select set_config('request.jwt.claims', '', false);
insert into public.notas_publicas (tarefa_id, autor_id, corpo)
select id, :'ag', 'Nota real no lote POR' from public.tarefas where titulo = 'POR INC do lote';
select set_config('por.lote_num', (select numero from public.tarefas where titulo = 'POR INC do lote'), false);
set role authenticated;
select teste.como(:'demo');
select set_config('por.l_demo', coalesce(public.ler_incidente_do_solicitante(current_setting('por.lote_num'))::text, 'nulo'), false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('POR10h perfil isolado lê o INC do lote, sem nome de quem é de fora do lote',
  current_setting('por.l_demo') <> 'nulo'
  and (current_setting('por.l_demo')::jsonb -> 'responsavel') = 'null'::jsonb
  and (current_setting('por.l_demo')::jsonb -> 'notas' -> 0 -> 'nome') = 'null'::jsonb
  and (current_setting('por.l_demo')::jsonb ->> 'demonstracao')::boolean
  and position('Atendente Ana POR' in current_setting('por.l_demo')) = 0,
  current_setting('por.l_demo') || ' ' || (select coalesce(lote_demo_id::text, 'sem lote') || ' ' || estado from public.tarefas where titulo = 'POR INC do lote'));

-- Andamento: texto fixo por tipo, nunca resumo, dados nem ator.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id)
values ('incidente', 'novo', 'POR INC andamento', 'x', :'sol');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'POR INC andamento';
commit;
select set_config('por.ev', (select id::text from public.tarefas where titulo = 'POR INC andamento'), false);
insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, criado_em)
select current_setting('por.ev')::bigint, :'ag', x.tipo, x.vis, x.resumo, x.dados::jsonb, now() + (x.n || ' seconds')::interval
  from (values
    (1, 'estado_alterado', 'publica', 'RESUMO-UNICO-POR', '{"para": "em_atendimento", "de": "novo", "reabertura": false}'),
    (2, 'estado_alterado', 'publica', 'r', '{"para": "em_espera", "motivo_espera": "aguardando_usuario", "reabertura": false}'),
    (3, 'estado_alterado', 'publica', 'r', '{"para": "em_espera", "motivo_espera": "aguardando_fornecedor", "reabertura": false}'),
    (4, 'estado_alterado', 'publica', 'r', '{"para": "resolvido", "reabertura": false}'),
    (5, 'estado_alterado', 'publica', 'r', '{"para": "em_atendimento", "reabertura": true}'),
    (6, 'estado_alterado', 'publica', 'r', '{"para": "fechado", "reabertura": false}'),
    (7, 'estado_alterado', 'publica', 'r', '{"para": "cancelado", "reabertura": false}'),
    (8, 'nota_publica', 'publica', 'r', '{}'),
    (9, 'prioridade_alterada', 'publica', 'ANEXO-POR', '{}'),
    (10, 'estado_alterado', 'publica', 'FORA-DA-LISTA-POR', '{"para": "aguardando_aprovacao", "reabertura": false}'),
    (11, 'estado_alterado', 'interna', 'INTERNO-POR', '{"para": "em_atendimento", "reabertura": false}')
  ) x (n, tipo, vis, resumo, dados);
set role authenticated;
select teste.como(:'sol');
select set_config('por.l_ev', public.ler_incidente_do_solicitante(
  (select numero from public.tarefas where id = current_setting('por.ev')::bigint))::text, false);
reset role;
select teste.ok('POR11a o resumo de texto único nunca sai',
  position('RESUMO-UNICO-POR' in current_setting('por.l_ev')) = 0
  and position('INTERNO-POR' in current_setting('por.l_ev')) = 0, current_setting('por.l_ev'));
select teste.ok('POR11b cada tipo da lista sai com o texto fixo, do mais recente ao mais antigo',
  (select array_agg(a ->> 'tipo' order by o) from jsonb_array_elements(current_setting('por.l_ev')::jsonb -> 'andamento')
     with ordinality x (a, o))
    = array['mensagem', 'cancelado', 'fechado', 'reaberto', 'resolvido', 'em_espera', 'aguardando_voce', 'em_atendimento', 'aberto']
  and (select array_agg(a ->> 'texto' order by o) from jsonb_array_elements(current_setting('por.l_ev')::jsonb -> 'andamento')
     with ordinality x (a, o))
    = array['Nova mensagem na conversa.', 'Registro cancelado.', 'Registro encerrado.', 'Registro reaberto.',
            'Solução registrada. Confirme se resolveu.', 'Atendimento em espera.', 'Aguardando sua resposta.',
            'A equipe está atendendo.', 'Registro aberto.'],
  current_setting('por.l_ev'));
select teste.ok('POR11c evento fora da lista e estado fora da lista não aparecem; nenhuma chave resumo, dados ou ator_id',
  position('ANEXO-POR' in current_setting('por.l_ev')) = 0 and position('FORA-DA-LISTA-POR' in current_setting('por.l_ev')) = 0
  and not exists (select 1 from jsonb_array_elements(current_setting('por.l_ev')::jsonb -> 'andamento') a
                   where a ? 'resumo' or a ? 'dados' or a ? 'ator_id' or (select count(*) from jsonb_object_keys(a)) <> 3)
  and jsonb_array_length(current_setting('por.l_ev')::jsonb -> 'andamento') > 0);

-- Prazo: um relógio só, o mais recente de nível pedido e métrica resolução.
insert into public.calendarios (nome, vinte_quatro_sete) values ('POR 24x7', true);
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id, ativo)
select x.nome, 'incidente', x.nivel, x.metrica, 60, (select id from public.calendarios where nome = 'POR 24x7'), false
  from (values ('POR pedido resolucao', 'pedido', 'resolucao'), ('POR tarefa resolucao', 'tarefa', 'resolucao'),
               ('POR pedido resolucao 2', 'pedido', 'resolucao')) x (nome, nivel, metrica);
create function pg_temp.por_relogios(p_tarefa bigint) returns void language sql as $$
  delete from public.relogios_sla where tarefa_id = p_tarefa;
$$;
create function pg_temp.por_relogio(p_tarefa bigint, p_def text, p_estado text, p_prazo timestamptz,
                                    p_pausado timestamptz, p_inicio timestamptz) returns void language sql as $$
  insert into public.relogios_sla (tarefa_id, definicao_sla_id, estado, prazo_em, pausado_desde, iniciado_em)
  values (p_tarefa, (select id from public.definicoes_sla where nome = p_def), p_estado, p_prazo, p_pausado, p_inicio);
$$;
create function pg_temp.por_prazo() returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform teste.como(current_setting('por.sol'));
  set local role authenticated;
  v := public.ler_incidente_do_solicitante(current_setting('por.a_num'));
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return v;
end $$;
select set_config('por.sol', :'sol', false);
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'em_curso', '2999-01-02 10:00+00', null, now() - interval '1 hour');
select pg_temp.por_relogio(:inc_a, 'POR tarefa resolucao', 'em_curso', '2999-05-05 10:00+00', null, now());
select set_config('por.pz1', pg_temp.por_prazo()::text, false);
select teste.ok('POR12a em curso: só o relógio de nível pedido, com a previsão',
  current_setting('por.pz1')::jsonb -> 'prazo'
    = jsonb_build_object('situacao', 'em_curso', 'previsto_em', '2999-01-02 10:00+00'::timestamptz, 'aguardando_voce', false),
  current_setting('por.pz1')::jsonb ->> 'prazo');
reset role;
update public.tarefas set estado = 'em_espera', motivo_espera = 'aguardando_usuario' where id = :inc_a;
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'pausado', '2999-01-02 10:00+00', now(), now() - interval '1 hour');
select set_config('por.pz2', pg_temp.por_prazo()::text, false);
select teste.ok('POR12b pausado por aguardando_usuario: aguardando_voce, sem data',
  current_setting('por.pz2')::jsonb -> 'prazo' = '{"situacao": "pausado", "previsto_em": null, "aguardando_voce": true}'::jsonb
  and current_setting('por.pz2')::jsonb ->> 'motivo_espera_do_solicitante' = 'aguardando_voce',
  current_setting('por.pz2')::jsonb ->> 'prazo');
update public.tarefas set estado = 'em_atendimento', motivo_espera = null where id = :inc_a;
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'em_curso', '2001-03-04 05:06+00', null, now() - interval '1 hour');
select set_config('por.pz3', pg_temp.por_prazo()::text, false);
select teste.ok('POR12c relógio em curso vencido: prazo nulo',
  current_setting('por.pz3')::jsonb -> 'prazo' = 'null'::jsonb, current_setting('por.pz3')::jsonb ->> 'prazo');
select teste.ok('POR12d nenhuma data vencida nem "atrasado" no jsonb',
  position('2001-03-04' in current_setting('por.pz3')) = 0 and position('atrasado' in lower(current_setting('por.pz3'))) = 0
  and current_setting('por.pz3') like '%"numero"%');
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'violado', '2001-03-04 05:06+00', now(), now() - interval '1 hour');
select set_config('por.pz4', pg_temp.por_prazo()::text, false);
select teste.ok('POR12e violado e pausado sai igual ao pausado (motivo que não é a pessoa)',
  current_setting('por.pz4')::jsonb -> 'prazo' = '{"situacao": "pausado", "previsto_em": null, "aguardando_voce": false}'::jsonb
  and position('2001-03-04' in current_setting('por.pz4')) = 0, current_setting('por.pz4')::jsonb ->> 'prazo');
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'violado', '2999-01-02 10:00+00', null, now() - interval '1 hour');
select set_config('por.pz5', pg_temp.por_prazo()::text, false);
select teste.ok('POR12f violado correndo: prazo nulo',
  current_setting('por.pz5')::jsonb -> 'prazo' = 'null'::jsonb, current_setting('por.pz5')::jsonb ->> 'prazo');
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'em_curso', '2999-01-02 10:00+00', null, now() - interval '2 hours');
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao 2', 'em_curso', '2999-07-08 10:00+00', null, now() - interval '1 hour');
select set_config('por.pz6', pg_temp.por_prazo()::text, false);
select teste.ok('POR12g com dois relógios de pedido, só o mais recente não concluído vale',
  (current_setting('por.pz6')::jsonb -> 'prazo' ->> 'previsto_em')::timestamptz = '2999-07-08 10:00+00',
  current_setting('por.pz6')::jsonb ->> 'prazo');
select pg_temp.por_relogios(:inc_a);

-- ---------------------------------------------------------------------
-- POR13: previa_do_cancelamento_do_pedido
-- ---------------------------------------------------------------------
select set_config('por.motivo', (select min(m.id)::text from public.motivos_cancelamento m
                                   where m.tipo = 'requisicao' and m.ativo and m.uso in ('solicitante', 'ambos')
                                     and not m.exige_texto), false);
set role authenticated;
select teste.como(:'sol');
select set_config('por.previa', public.previa_do_cancelamento_do_pedido(current_setting('por.req')::bigint)::text, false);
select teste.ok('POR13a a solicitante vê cada RITM não terminal, com para_voce e sera_cancelado',
  (current_setting('por.previa')::jsonb ->> 'aberta')::boolean
  and (select array_agg((i ->> 'titulo') || ':' || (i ->> 'para_voce') || ':' || (i ->> 'sera_cancelado') order by i ->> 'titulo')
         from jsonb_array_elements(current_setting('por.previa')::jsonb -> 'itens') i)
      = array['POR RITM 1:true:true', 'POR RITM 2:false:true', 'POR RITM 3:true:false'],
  current_setting('por.previa'));
select teste.como(:'adm');
select teste.ok('POR13b quem lê a REQ sem ser a solicitante (administrador) recebe nulo',
  public.previa_do_cancelamento_do_pedido(current_setting('por.req')::bigint) is null);
select teste.como(:'benef');
select teste.ok('POR13c a beneficiária recebe nulo',
  public.previa_do_cancelamento_do_pedido(current_setting('por.req')::bigint) is null);
select teste.como(:'sol');
select set_config('por.cancelou', public.cancelar_minha_requisicao(current_setting('por.req')::bigint,
  current_setting('por.motivo')::bigint, 'Projeto suspenso POR')::text, false);
select teste.ok('POR13d paridade: a prévia diz "será cancelado" exatamente para o que o cancelamento cancela',
  (select coalesce(array_agg(t.numero order by t.numero), '{}') from public.tarefas t
    where t.titulo in (select i ->> 'titulo' from jsonb_array_elements(current_setting('por.previa')::jsonb -> 'itens') i
                        where (i ->> 'sera_cancelado')::boolean))
  = (select coalesce(array_agg(c order by c), '{}') from jsonb_array_elements_text(current_setting('por.cancelou')::jsonb -> 'cancelados') c)
  and jsonb_array_length(current_setting('por.cancelou')::jsonb -> 'cancelados') > 0,
  current_setting('por.previa') || ' / ' || current_setting('por.cancelou'));
select set_config('por.cancelou2', public.cancelar_minha_requisicao(current_setting('por.req2')::bigint,
  current_setting('por.motivo')::bigint)::text, false);
select teste.ok('POR13e REQ encerrada: aberta falso e sem itens',
  public.previa_do_cancelamento_do_pedido(current_setting('por.req2')::bigint) = '{"aberta": false, "itens": []}'::jsonb,
  current_setting('por.cancelou2'));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- POR14: buscar_no_portal; POR15: listar_artigos_do_portal
-- ---------------------------------------------------------------------
insert into public.itens_catalogo (nome, descricao_curta, publicado) values
 ('Impressora POR zeta', 'Pedir toner POR', true), ('Impressora POR restrita', 'Restrita POR', true),
 ('Impressora POR outro portal', 'Outro POR', true);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select i.id, case when i.nome = 'Impressora POR outro portal' then :p_o else :p_c end
  from public.itens_catalogo i where i.nome like 'Impressora POR %';
insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
select i.id, current_setting('por.g_rest')::bigint, true, true from public.itens_catalogo i where i.nome = 'Impressora POR restrita';
insert into public.categorias_conhecimento (nome) values ('POR Assunto');
insert into public.artigos (numero, titulo, corpo, resumo, categoria_id, estado, visibilidade, slug, revisado_em)
select 'KB', x.titulo, x.corpo, 'Resumo POR', (select id from public.categorias_conhecimento where nome = 'POR Assunto'),
       x.estado, x.vis, x.slug, now()
  from (values ('Impressora POR guia', repeat('palavra ', 450), 'publicado', 'portal', 'impressora-por-guia'),
               ('Impressora POR interno', 'Corpo interno POR', 'publicado', 'interno', 'impressora-por-interno'),
               ('Impressora POR outro', 'Corpo outro POR', 'publicado', 'portal', 'impressora-por-outro')) x (titulo, corpo, estado, vis, slug);
insert into public.artigos_portais (artigo_id, portal_id)
select a.id, case when a.titulo = 'Impressora POR outro' then :p_o else :p_c end
  from public.artigos a where a.titulo like 'Impressora POR %';

create function pg_temp.por_busca(p_quem text, p_portal bigint, p_termo text, p_tipo text default null) returns text
language plpgsql as $$
declare v jsonb;
begin
  perform teste.como(p_quem);
  set local role authenticated;
  v := public.buscar_no_portal(p_portal, p_termo, p_tipo);
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return v::text;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return sqlstate;
end $$;
select set_config('por.b_sol', pg_temp.por_busca(:'sol', :p_c, 'impressora'), false);
select teste.ok('POR14a serviço invisível pela RLS e de outro portal não aparecem nem contam',
  current_setting('por.b_sol')::jsonb ->> 'total_servicos' = '1'
  and current_setting('por.b_sol')::jsonb -> 'servicos' -> 0 ->> 'nome' = 'Impressora POR zeta'
  and position('restrita' in current_setting('por.b_sol')) = 0, current_setting('por.b_sol'));
select teste.ok('POR14b artigo interno e de outro portal não aparecem (solicitante)',
  current_setting('por.b_sol')::jsonb ->> 'total_artigos' = '1'
  and current_setting('por.b_sol')::jsonb -> 'artigos' -> 0 ->> 'slug' = 'impressora-por-guia'
  and current_setting('por.b_sol')::jsonb -> 'registro' = 'null'::jsonb, current_setting('por.b_sol'));
select teste.ok('POR14c nunca interno nem de outro portal, também como atendente e como administrador',
  pg_temp.por_busca(:'ag', :p_c, 'impressora', 'artigos')::jsonb ->> 'total_artigos' = '1'
  and pg_temp.por_busca(:'adm', :p_c, 'impressora', 'artigos')::jsonb ->> 'total_artigos' = '1'
  and position('interno' in pg_temp.por_busca(:'adm', :p_c, 'impressora', 'artigos')) = 0);
select teste.ok('POR14d com o tipo, o outro grupo vem vazio e com total 0',
  pg_temp.por_busca(:'sol', :p_c, 'impressora', 'servicos')::jsonb -> 'artigos' = '[]'::jsonb
  and pg_temp.por_busca(:'sol', :p_c, 'impressora', 'servicos')::jsonb ->> 'total_artigos' = '0');
select set_config('por.inc_curto', 'inc' || ltrim(substr(current_setting('por.a_num'), 4), '0'), false);
select teste.ok('POR14e "inc<n>" sem zeros acha o INC da pessoa',
  pg_temp.por_busca(:'sol', :p_c, current_setting('por.inc_curto'))::jsonb -> 'registro' ->> 'numero' = current_setting('por.a_num'),
  current_setting('por.inc_curto'));
select teste.ok('POR14f o RITM de que a pessoa é beneficiária acha',
  pg_temp.por_busca(:'benef', :p_c, (select lower(numero) from public.tarefas where titulo = 'POR RITM 2'))::jsonb -> 'registro' ->> 'numero'
    = (select numero from public.tarefas where titulo = 'POR RITM 2'));
select teste.ok('POR14g REQ de outra pessoa: registro nulo, também como atendente e como administrador',
  pg_temp.por_busca(:'outro', :p_c, (select numero from public.tarefas where titulo = 'POR REQ'))::jsonb -> 'registro' = 'null'::jsonb
  and pg_temp.por_busca(:'ag', :p_c, (select numero from public.tarefas where titulo = 'POR REQ'))::jsonb -> 'registro' = 'null'::jsonb
  and pg_temp.por_busca(:'adm', :p_c, (select numero from public.tarefas where titulo = 'POR REQ'))::jsonb -> 'registro' = 'null'::jsonb);
select teste.ok('POR14h REQ da própria pessoa em outro portal: registro nulo',
  pg_temp.por_busca(:'sol', :p_o, (select numero from public.tarefas where titulo = 'POR REQ'))::jsonb -> 'registro' = 'null'::jsonb
  and pg_temp.por_busca(:'sol', :p_c, (select numero from public.tarefas where titulo = 'POR REQ'))::jsonb -> 'registro' ->> 'numero'
      = (select numero from public.tarefas where titulo = 'POR REQ'));
select teste.ok('POR14i termo de 1 caractere, portal nulo e portal fora do alcance: 22023',
  pg_temp.por_busca(:'sol', :p_c, 'a') = '22023' and pg_temp.por_busca(:'sol', null, 'impressora') = '22023'
  and pg_temp.por_busca(:'sol', :p_r, 'impressora') = '22023' and pg_temp.por_busca(:'sol', :p_c, 'impressora', 'tudo') = '22023');

create function pg_temp.por_lista(p_quem text, p_portal bigint) returns text language plpgsql as $$
declare v jsonb;
begin
  perform teste.como(p_quem);
  set local role authenticated;
  v := public.listar_artigos_do_portal(p_portal);
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return v::text;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', false);
  return sqlstate;
end $$;
select set_config('por.lista', pg_temp.por_lista(:'sol', :p_c), false);
select teste.ok('POR15a sem critério: os publicados do portal, com total, assunto e tempo de leitura',
  current_setting('por.lista')::jsonb ->> 'total' = '1'
  and current_setting('por.lista')::jsonb -> 'artigos' -> 0 ->> 'categoria' = 'POR Assunto'
  and (current_setting('por.lista')::jsonb -> 'artigos' -> 0 ->> 'minutos_de_leitura')::int = 3
  and not (current_setting('por.lista')::jsonb -> 'artigos' -> 0 ? 'corpo'), current_setting('por.lista'));
select teste.ok('POR15b nunca interno, também como atendente e como administrador',
  pg_temp.por_lista(:'ag', :p_c)::jsonb ->> 'total' = '1' and pg_temp.por_lista(:'adm', :p_c)::jsonb ->> 'total' = '1');
select teste.ok('POR15c portal nulo (como atendente) e fora do alcance: 22023',
  pg_temp.por_lista(:'ag', null) = '22023' and pg_temp.por_lista(:'sol', :p_r) = '22023');

-- ---------------------------------------------------------------------
-- POR16: modo_demonstracao_ativo
-- ---------------------------------------------------------------------
select set_config('por.lotes_ativos', coalesce((select string_agg(id::text, ',') from public.lotes_demo where estado = 'ativo'), ''), false);
update public.lotes_demo set estado = 'carregando' where estado = 'ativo';
set role authenticated;
select teste.como(:'sol');
select teste.ok('POR16a sem lote ativo: falso', public.modo_demonstracao_ativo() = false);
reset role;
update public.lotes_demo set estado = 'ativo' where id = :'lote';
set role authenticated;
select teste.como(:'sol');
select teste.ok('POR16b com um lote ativo: verdadeiro', public.modo_demonstracao_ativo());
select set_config('request.jwt.claims', '', false);
select teste.ok('POR16c sem sessão: falso', not public.modo_demonstracao_ativo());
select teste.como(:'inat');
select teste.ok('POR16d conta inativa: falso', not public.modo_demonstracao_ativo());
reset role;
select set_config('request.jwt.claims', '', false);
update public.lotes_demo set estado = 'carregando' where id = :'lote';
update public.lotes_demo set estado = 'ativo'
 where current_setting('por.lotes_ativos') <> '' and id::text = any (string_to_array(current_setting('por.lotes_ativos'), ','));

-- ---------------------------------------------------------------------
-- POR18 a POR22 (R0220-02 da revisão da 0.22.0): uma verificação por
-- guarda que estava sem prova, cada uma com um só fato. Ficam depois de
-- POR14 a POR16, porque os artigos e itens novos entrariam nas contagens.
-- ---------------------------------------------------------------------
-- A REQ 3 da Carla (um RITM terminal e um aberto), a REQ real do perfil de
-- demonstração e uma REQ dele no lote.
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, portal_id) values
 ('requisicao', 'aberta', 'POR REQ 3', :'sol', :p_c), ('requisicao', 'aberta', 'POR REQ real do demo', :'demo', :p_c);
insert into public.requisicoes (id) select id from public.tarefas where titulo in ('POR REQ 3', 'POR REQ real do demo');
set local session_replication_role = replica;
insert into public.tarefas (tipo, pai_id, numero, estado, titulo, solicitante_id)
select 'item_requisicao', r.id, x.numero, x.estado, x.titulo, :'sol'
  from public.tarefas r,
       (values ('RITM9900001', 'concluido', 'POR RITM terminal'), ('RITM9900002', 'aberto', 'POR RITM vivo'))
       x (numero, estado, titulo)
 where r.titulo = 'POR REQ 3';
set local session_replication_role = origin;
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select t.id, current_setting('por.item')::bigint, current_setting('por.versao')::bigint, :'sol'
  from public.tarefas t where t.titulo in ('POR RITM terminal', 'POR RITM vivo');
commit;
begin;
select teste.como(:'demo');
insert into public.tarefas (tipo, estado, titulo, solicitante_id, portal_id)
values ('requisicao', 'aberta', 'POR REQ do lote', :'demo', :p_l);
insert into public.requisicoes (id) select id from public.tarefas where titulo = 'POR REQ do lote';
commit;
select set_config('request.jwt.claims', '', false);
select set_config('por.req3', (select id::text from public.tarefas where titulo = 'POR REQ 3'), false);
select set_config('por.req_real_demo', (select id::text from public.tarefas where titulo = 'POR REQ real do demo'), false);
select set_config('por.req_lote', (select id::text from public.tarefas where titulo = 'POR REQ do lote'), false);

-- POR18: a prévia do cancelamento.
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante'];
set role authenticated;
select teste.como(:'sol');
select set_config('por.pv_aal1', coalesce(public.previa_do_cancelamento_do_pedido(current_setting('por.req3')::bigint)::text, 'nulo'), false);
select teste.como(:'sol', 'aal2');
select teste.ok('POR18a a prévia sem o MFA exigido recebe nulo (em aal2 lê)',
  current_setting('por.pv_aal1') = 'nulo'
  and public.previa_do_cancelamento_do_pedido(current_setting('por.req3')::bigint) is not null,
  current_setting('por.pv_aal1'));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('por.mfa_antes')::text[];
set role authenticated;
select teste.como(:'demo');
select teste.ok('POR18b o perfil isolado não vê a prévia do pedido real de que é solicitante (o do lote vê)',
  public.previa_do_cancelamento_do_pedido(current_setting('por.req_real_demo')::bigint) is null
  and public.previa_do_cancelamento_do_pedido(current_setting('por.req_lote')::bigint) is not null);
select teste.como(:'sol');
select teste.ok('POR18c a prévia não lista o item já terminado',
  (select array_agg(i ->> 'titulo') from jsonb_array_elements(
     public.previa_do_cancelamento_do_pedido(current_setting('por.req3')::bigint) -> 'itens') i) = array['POR RITM vivo']);
reset role;
select set_config('request.jwt.claims', '', false);

-- POR19: o número de registro de outra pessoa na busca, por quem o lê pela RLS.
select teste.ok('POR19a o INC de outra pessoa não é devolvido pelo número (a solicitante dele o acha)',
  pg_temp.por_busca(:'adm', :p_c, current_setting('por.fech_outro'))::jsonb -> 'registro' = 'null'::jsonb
  and pg_temp.por_busca(:'outro', :p_c, current_setting('por.fech_outro'))::jsonb -> 'registro' ->> 'numero'
      = current_setting('por.fech_outro'));
select teste.ok('POR19b o RITM de outra pessoa não é devolvido pelo número (a solicitante dele o acha)',
  pg_temp.por_busca(:'adm', :p_c, 'RITM9900002')::jsonb -> 'registro' = 'null'::jsonb
  and pg_temp.por_busca(:'sol', :p_c, 'RITM9900002')::jsonb -> 'registro' ->> 'numero' = 'RITM9900002');

-- POR20: a equipe real não aparece para o perfil isolado.
begin;
set local session_replication_role = replica;
insert into public.tarefas (tipo, numero, estado, titulo, descricao, solicitante_id, grupo_atribuido_id, lote_demo_id, prioridade)
values ('incidente', 'INC9900001', 'novo', 'POR INC do lote em grupo real', 'x', :'demo',
        current_setting('por.g_ok')::bigint, :'lote', 'P3');
insert into public.incidentes (id) select id from public.tarefas where numero = 'INC9900001';
commit;
set role authenticated;
select teste.como(:'demo');
select set_config('por.l_eq', coalesce(public.ler_incidente_do_solicitante('INC9900001')::text, 'nulo'), false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('POR20a o perfil isolado lê o INC do lote sem o nome do grupo real',
  current_setting('por.l_eq') <> 'nulo' and current_setting('por.l_eq')::jsonb -> 'equipe' = 'null'::jsonb
  and position('POR atende' in current_setting('por.l_eq')) = 0, current_setting('por.l_eq'));

-- POR21: rascunho e item não publicado fora da busca, também para quem os lê.
insert into public.artigos (numero, titulo, corpo, resumo, estado, visibilidade, slug, revisado_em)
select 'KB', x.titulo, 'Corpo POR', 'Resumo POR', x.estado, 'portal', x.slug, now()
  from (values ('Quimera POR no ar', 'publicado', 'quimera-por-no-ar'),
               ('Quimera POR rascunho', 'rascunho', 'quimera-por-rascunho')) x (titulo, estado, slug);
insert into public.artigos_portais (artigo_id, portal_id)
select a.id, :p_c from public.artigos a where a.titulo like 'Quimera POR %';
insert into public.itens_catalogo (nome, descricao_curta, publicado) values
 ('Grifo POR publicado', 'x', true), ('Grifo POR oculto', 'x', false);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select i.id, :p_c from public.itens_catalogo i where i.nome like 'Grifo POR %';
select set_config('por.b_quimera', pg_temp.por_busca(:'adm', :p_c, 'quimera', 'artigos'), false);
select teste.ok('POR21a artigo em rascunho fora da busca, também para o administrador',
  current_setting('por.b_quimera')::jsonb ->> 'total_artigos' = '1'
  and position('rascunho' in current_setting('por.b_quimera')) = 0, current_setting('por.b_quimera'));
select set_config('por.b_grifo', pg_temp.por_busca(:'adm', :p_c, 'grifo', 'servicos'), false);
select teste.ok('POR21b item não publicado fora da busca, também para o administrador',
  current_setting('por.b_grifo')::jsonb ->> 'total_servicos' = '1'
  and position('oculto' in current_setting('por.b_grifo')) = 0, current_setting('por.b_grifo'));

-- POR22: o prazo ignora o relógio concluído e o INC encerrado.
select pg_temp.por_relogios(:inc_a);
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao', 'em_curso', '2999-01-02 10:00+00', null, now() - interval '2 hours');
select pg_temp.por_relogio(:inc_a, 'POR pedido resolucao 2', 'cumprido', '2999-07-08 10:00+00', null, now() - interval '1 hour');
update public.relogios_sla set concluido_em = now() where tarefa_id = :inc_a and estado = 'cumprido';
select set_config('por.pz7', pg_temp.por_prazo()::text, false);
select teste.ok('POR22a o relógio concluído mais novo não vale: fica o aberto',
  (current_setting('por.pz7')::jsonb -> 'prazo' ->> 'previsto_em')::timestamptz = '2999-01-02 10:00+00',
  current_setting('por.pz7')::jsonb ->> 'prazo');
select pg_temp.por_relogios(:inc_a);
select set_config('por.fech_id', (select id::text from public.tarefas where numero = current_setting('por.fech_sol')), false);
select pg_temp.por_relogios(current_setting('por.fech_id')::bigint);
select pg_temp.por_relogio(current_setting('por.fech_id')::bigint, 'POR pedido resolucao', 'em_curso',
                           '2999-01-02 10:00+00', null, now());
set role authenticated;
select teste.como(:'sol');
select set_config('por.l_fech', public.ler_incidente_do_solicitante(current_setting('por.fech_sol'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('POR22b INC encerrado não mostra prazo, mesmo com relógio aberto',
  current_setting('por.l_fech')::jsonb -> 'prazo' = 'null'::jsonb
  and current_setting('por.l_fech')::jsonb ->> 'estado' = 'fechado', current_setting('por.l_fech')::jsonb ->> 'prazo');
select pg_temp.por_relogios(current_setting('por.fech_id')::bigint);

-- ---------------------------------------------------------------------
-- POR17: grants
-- ---------------------------------------------------------------------
select teste.ok('POR17a nenhuma função nova é executável por anon; todas por authenticated',
  not has_function_privilege('anon', 'public.buscar_no_portal(bigint, text, text, integer, integer)', 'execute')
  and not has_function_privilege('anon', 'public.listar_artigos_do_portal(bigint, text, bigint, integer, integer)', 'execute')
  and not has_function_privilege('anon', 'public.relatar_problema(bigint, text, text, text, bigint, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.ler_incidente_do_solicitante(text)', 'execute')
  and not has_function_privilege('anon', 'public.previa_do_cancelamento_do_pedido(bigint)', 'execute')
  and not has_function_privilege('anon', 'public.modo_demonstracao_ativo()', 'execute')
  and has_function_privilege('authenticated', 'public.buscar_no_portal(bigint, text, text, integer, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.listar_artigos_do_portal(bigint, text, bigint, integer, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.relatar_problema(bigint, text, text, text, bigint, text, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.ler_incidente_do_solicitante(text)', 'execute')
  and has_function_privilege('authenticated', 'public.previa_do_cancelamento_do_pedido(bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.modo_demonstracao_ativo()', 'execute'));
select teste.ok('POR17b o auxiliar dos nomes não é executável pela sessão nem por service_role',
  not has_function_privilege('anon', 'privado.nome_de_quem_atende(uuid, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.nome_de_quem_atende(uuid, bigint)', 'execute')
  and not has_function_privilege('service_role', 'privado.nome_de_quem_atende(uuid, bigint)', 'execute'));

-- Devolve a instalação como estava.
update public.instalacao
   set grupo_padrao_atendimento_id = nullif(current_setting('por.padrao_antes'), '')::bigint,
       mfa_obrigatorio_papeis = current_setting('por.mfa_antes')::text[];
