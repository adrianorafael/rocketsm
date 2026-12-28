-- =====================================================================
-- Spec 0030, fase C: o sino (CSN17 a CSN27). Migrações 20270105300000 e
-- 300100. Roda antes do configuracao.sql, só com a migração na pasta.
-- Fixtures próprias, com o prefixo c2c20000 nos UUIDs e "CSN" nos nomes;
-- troca e devolve demo_dedicada e mfa_obrigatorio_papeis.
--
-- Provas (qa/banco/provar-regressao.sh): 390 a 399 e 480 a 482; as CSN25 e
-- CSN27 entram também nas Provas 13 e 77.
--
-- 1 agente (A), 2 agente (B), 3 solicitante, 4 só administrador, 5 só
-- auditor, 6 observador, 7 aprovador, 8 outro dono, 9 gestor de mudanças,
-- 10 demo (agente, lote; grupos D do lote e E real), 11 agente (R,
-- restrito), 12 agente (L, lê todos os incidentes), 13 agente responsável,
-- 14 agente (S, grupos sensíveis), 15 beneficiária, 16 sai do grupo, 17
-- perde o interno, 18 muitos avisos, 19 janela, 20 sessão cortada, 21
-- conta desativada.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('csn.dedicada', (select demo_dedicada::text from public.instalacao), false);
select set_config('csn.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false, mfa_obrigatorio_papeis = '{}';

create function teste.csn_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2c20000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.csn_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = 'CSN ' || p_titulo;
$$;
create function teste.csn_numero(p_titulo text) returns text
language sql security definer set search_path = '' as $$
  select t.numero from public.tarefas t where t.titulo = 'CSN ' || p_titulo;
$$;
-- Aviso gravado pelo dono. p_idade em minutos atrás.
create function teste.csn_aviso(p_para int, p_registro text, p_titulo text, p_interna boolean default false,
                                p_idade int default 1, p_lida boolean default false) returns bigint
language sql security definer set search_path = '' as $$
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto, interna, criado_em, lida_em)
  values (teste.csn_uid(p_para), case when p_registro is not null then teste.csn_id(p_registro) end, p_titulo,
          'Texto de ' || p_titulo, p_interna, now() - make_interval(mins => p_idade),
          case when p_lida then now() end)
  returning id;
$$;
create function teste.csn_titulos() returns text[] language sql as $$
  select coalesce(array_agg(x ->> 'titulo' order by x ->> 'titulo'), '{}')
    from jsonb_array_elements(public.listar_minhas_notificacoes() -> 'itens') x;
$$;
create function teste.csn_abre(p_id bigint) returns text language plpgsql as $$
begin
  return public.abrir_notificacao(p_id)::text;
exception when others then
  return sqlstate;
end $$;
create function teste.csn_destino(p_para int, p_registro text) returns jsonb language plpgsql security definer as $$
declare v_id bigint; v jsonb;
begin
  v_id := teste.csn_aviso(p_para, p_registro, 'destino ' || coalesce(p_registro, 'sem registro'));
  perform teste.como(teste.csn_uid(p_para)::text, 'aal2');
  v := public.abrir_notificacao(v_id);
  perform set_config('request.jwt.claims', '', false);
  return v;
end $$;
grant execute on function teste.csn_uid(int), teste.csn_id(text), teste.csn_numero(text),
  teste.csn_aviso(int, text, text, boolean, int, boolean), teste.csn_titulos(), teste.csn_abre(bigint) to public;

insert into public.lotes_demo (id, descricao, estado) values (teste.csn_uid(901), 'Lote CSN', 'ativo');
insert into auth.users (id, email) select teste.csn_uid(n), teste.em('csn' || n) from generate_series(1, 21) n;
insert into public.perfis (id, nome, email)
select teste.csn_uid(n), 'Pessoa CSN ' || n, teste.em('csn' || n) from generate_series(1, 21) n;
update public.perfis set lote_demo_id = teste.csn_uid(901) where id = teste.csn_uid(10);
insert into public.papeis_usuario (usuario_id, papel)
select teste.csn_uid(n), p from (values (1, 'agente'), (2, 'agente'), (4, 'administrador'), (5, 'auditor'),
  (9, 'gestor_de_mudancas'), (10, 'agente'), (11, 'agente'), (12, 'agente'), (13, 'agente'), (14, 'agente'),
  (16, 'agente'), (17, 'agente')) v (n, p);
insert into public.grupos (nome) values ('CSN A'), ('CSN B'), ('CSN R'), ('CSN S'), ('CSN L'), ('CSN G'), ('CSN E'), ('CSN X');
insert into public.grupos (nome, lote_demo_id) values ('CSN D', teste.csn_uid(901));
select set_config('csn.g_' || lower(right(g.nome, 1)), g.id::text, false) from public.grupos g where g.nome like 'CSN _';
insert into public.membros_grupo (grupo_id, usuario_id)
select current_setting('csn.g_' || v.g)::bigint, teste.csn_uid(v.n)
  from (values ('a', 1), ('b', 2), ('g', 9), ('d', 10), ('e', 10), ('r', 11), ('a', 11), ('l', 12), ('s', 14), ('b', 14), ('a', 16),
               ('a', 17)) v (g, n);
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('csn.g_l')::bigint, 'incidente', 'ler_todos'),
       (current_setting('csn.g_r')::bigint, 'incidente', 'ler_todos');

insert into public.portais (slug, nome) values ('csn-portal', 'Portal CSN'), ('csn-restrito', 'Portal CSN restrito');
insert into public.publico_portal (portal_id, grupo_id)
select p.id, current_setting('csn.g_x')::bigint from public.portais p where p.slug = 'csn-restrito';
select set_config('csn.portal', id::text, false) from public.portais where slug = 'csn-portal';
select set_config('csn.restrito', id::text, false) from public.portais where slug = 'csn-restrito';

-- ---------------------------------------------------------------------
-- Registros. Incidentes: (título, grupo, sensível, responsável,
-- solicitante, portal). Os sensíveis restritos ao grupo R.
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, sensivel, grupo_restrito_id, responsavel_id,
                            solicitante_id, portal_id, lote_demo_id)
select v.tipo, v.estado, 'CSN ' || v.n, current_setting('csn.g_' || v.g)::bigint, v.s,
       case when v.s then current_setting('csn.g_r')::bigint end,
       case when v.r is not null then teste.csn_uid(v.r) end,
       case when v.sol is not null then teste.csn_uid(v.sol) end,
       case v.p when 'p' then current_setting('csn.portal')::bigint when 'r' then current_setting('csn.restrito')::bigint end,
       case when v.lote then teste.csn_uid(901) end
  from (values
    ('incidente', 'novo', 'inc a', 'a', false, null::int, 3, 'p', false),
    ('incidente', 'novo', 'inc sem portal', 'a', false, null, 3, null, false),
    ('incidente', 'novo', 'inc restrito', 'a', false, null, 3, 'r', false),
    ('incidente', 'novo', 'inc obs', 'b', false, null, 3, 'p', false),
    ('incidente', 'novo', 'inc apr', 'b', false, null, 8, 'p', false),
    ('incidente', 'novo', 'inc sensivel', 'a', true, null, 3, 'p', false),
    ('incidente', 'novo', 'inc sens resp', 'b', true, 13, 8, 'p', false),
    ('incidente', 'novo', 'inc sens gs', 'b', true, null, 8, 'p', false),
    ('incidente', 'novo', 'inc sens part', 'b', true, null, 8, 'p', false),
    ('incidente', 'novo', 'inc sens filha', 'b', true, null, 8, 'p', false),
    ('incidente', 'novo', 'inc filha', 'b', false, null, 3, 'p', false),
    ('problema', 'novo', 'prb', 'a', false, null, null, null, false),
    ('mudanca', 'rascunho', 'chg', 'a', false, null, null, null, false),
    ('incidente', 'novo', 'demo fora', 'd', false, null, null, null, false),
    ('incidente', 'novo', 'demo resp fora', 'd', false, 1, 10, null, true),
    ('incidente', 'novo', 'demo dentro', 'd', false, 10, 10, null, true),
    ('incidente', 'novo', 'demo grupo fora', 'e', false, null, 10, null, true),
    ('incidente', 'novo', 'demo sol fora', 'd', false, null, 3, null, true)
  ) v (tipo, estado, n, g, s, r, sol, p, lote);
insert into public.incidentes (id) select t.id from public.tarefas t where t.titulo like 'CSN inc%' or t.titulo like 'CSN demo%';
insert into public.problemas (id) values (teste.csn_id('prb'));
insert into public.mudancas (id, tipo_mudanca) values (teste.csn_id('chg'), 'normal');
-- Tarefas filhas: ITASK de outro grupo sob o incidente, PTASK e CTASK.
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
select v.tipo, teste.csn_id(v.pai), 'aberta', 'CSN ' || v.n, current_setting('csn.g_' || v.g)::bigint
  from (values ('tarefa_incidente', 'inc sens filha', 'itask sensivel', 'a'),
               ('tarefa_incidente', 'inc filha', 'itask filha', 'a'),
               ('tarefa_incidente', 'inc a', 'itask b', 'b'),
               ('tarefa_problema', 'prb', 'ptask', 'b'),
               ('tarefa_mudanca', 'chg', 'ctask', 'b')) v (tipo, pai, n, g);
insert into public.tarefas_mudanca (id, fase) values (teste.csn_id('ctask'), 'planejamento');
-- Requisições: a REQ de 3 (item atendido por A, etapa por B; 15 é
-- beneficiária), a REQ de 8 (item de B, etapa de A), REQ em portal fora do
-- alcance e REQ sem portal.
insert into public.tarefas (tipo, estado, titulo, solicitante_id, portal_id)
select 'requisicao', 'aberta', 'CSN ' || v.n, teste.csn_uid(v.sol),
       case v.p when 'p' then current_setting('csn.portal')::bigint when 'r' then current_setting('csn.restrito')::bigint end
  from (values ('req', 3, 'p'), ('req outra', 8, 'p'), ('req restrita', 3, 'r'), ('req sem portal', 3, null)) v (n, sol, p);
insert into public.requisicoes (id) select t.id from public.tarefas t where t.titulo like 'CSN req%';
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, grupo_atribuido_id)
select 'item_requisicao', teste.csn_id(v.pai), 'aberto', 'CSN ' || v.n, teste.csn_uid(v.sol),
       current_setting('csn.g_' || v.g)::bigint
  from (values ('req', 'ritm', 3, 'a'), ('req outra', 'ritm outro', 8, 'b'), ('req restrita', 'ritm restrito', 3, 'a'),
               ('req sem portal', 'ritm sem portal', 3, 'a')) v (pai, n, sol, g);
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas, fluxo)
select t.id, x.item_catalogo_id, x.versao_formulario_id,
       case when t.titulo = 'CSN ritm' then teste.csn_uid(15) else t.solicitante_id end, '{}'::jsonb,
       '{"niveis":[]}'::jsonb
  from public.tarefas t
 cross join (select item_catalogo_id, versao_formulario_id from public.itens_requisicao order by id limit 1) x
 where t.titulo like 'CSN ritm%';
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
select 'tarefa_catalogo', teste.csn_id(v.pai), 'aberta', 'CSN ' || v.n, current_setting('csn.g_' || v.g)::bigint
  from (values ('ritm', 'sctask', 'b'), ('ritm outro', 'sctask a', 'a')) v (pai, n, g);
insert into public.tarefas_catalogo (id, ordem) select t.id, 1 from public.tarefas t where t.titulo like 'CSN sctask%';
commit;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
select teste.csn_id(v.n), teste.csn_uid(v.u), v.papel
  from (values ('inc obs', 6, 'observador'), ('inc apr', 7, 'aprovador'), ('inc sens part', 6, 'observador'),
               ('ritm', 15, 'beneficiario'), ('inc a', 17, 'observador'), ('itask b', 6, 'observador')) v (n, u, papel)
on conflict do nothing;
insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
values (teste.csn_id('inc sens gs'), current_setting('csn.g_s')::bigint);

-- ---------------------------------------------------------------------
-- CSN23: a paridade de visibilidade_dos_registros com a RLS de tarefas e
-- com pode_ler_interno, pessoa a pessoa, sobre os registros acima.
-- ---------------------------------------------------------------------
do $csn$
declare
  v_ids bigint[];
  v_n int;
  v_ve bigint[];
  v_int bigint[];
  v_rls bigint[];
  v_rls_int bigint[];
  v_erros text := '';
  v_sem_ver text := '';
  v_sem_negativo text := '';
begin
  select array_agg(id order by id) into v_ids from public.tarefas where titulo like 'CSN %';
  foreach v_n in array array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17] loop
    perform teste.como(teste.csn_uid(v_n)::text, 'aal2');
    select coalesce(array_agg(v.id order by v.id), '{}'), coalesce(array_agg(v.id order by v.id) filter (where v.interno), '{}')
      into v_ve, v_int from privado.visibilidade_dos_registros(v_ids) v where v.ve;
    execute 'set local role authenticated';
    select coalesce(array_agg(t.id order by t.id), '{}') into v_rls from public.tarefas t where t.id = any (v_ids);
    select coalesce(array_agg(x order by x), '{}') into v_rls_int from unnest(v_rls) x where privado.pode_ler_interno(x);
    execute 'reset role';
    if v_ve is distinct from v_rls or v_int is distinct from v_rls_int then
      v_erros := v_erros || ' pessoa ' || v_n || ': ve ' || v_ve::text || ' rls ' || v_rls::text
        || ' interno ' || v_int::text || ' rls ' || v_rls_int::text;
    end if;
    if cardinality(v_rls) = 0 then v_sem_ver := v_sem_ver || ' ' || v_n; end if;
    -- O auditor vê tudo: não tem controle negativo.
    if v_n <> 5 and cardinality(v_rls) = cardinality(v_ids) then v_sem_negativo := v_sem_negativo || ' ' || v_n; end if;
  end loop;
  perform set_config('request.jwt.claims', '', false);
  perform teste.ok('CSN23a paridade da visibilidade com a RLS de tarefas e com pode_ler_interno', v_erros = '', v_erros);
  perform teste.ok('CSN23b cada pessoa vê algum registro', v_sem_ver = '', v_sem_ver);
  perform teste.ok('CSN23c cada pessoa, salvo o auditor, deixa de ver algum', v_sem_negativo = '', v_sem_negativo);
end
$csn$;

-- ---------------------------------------------------------------------
-- CSN17: o dono. 1 tem 3 avisos; 8 tem 5.
-- ---------------------------------------------------------------------
select teste.csn_aviso(1, 'inc a', 'um ' || n) from generate_series(1, 3) n;
select set_config('csn.de8', teste.csn_aviso(8, null, 'de oito')::text, false);
select teste.csn_aviso(8, null, 'de oito ' || n) from generate_series(1, 4) n;
set role authenticated;
select teste.como(teste.csn_uid(1)::text, 'aal2');
select teste.ok('CSN17a a contagem é só dos próprios', (public.contar_minhas_notificacoes() ->> 'nao_lidas')::int = 3);
select teste.ok('CSN17b a lista é só dos próprios', teste.csn_titulos() = array['um 1', 'um 2', 'um 3'],
                teste.csn_titulos()::text);
select teste.ok('CSN17c abrir aviso alheio responde como inexistente',
  teste.csn_abre(current_setting('csn.de8')::bigint) = 'P0002' and teste.csn_abre(999999999) = 'P0002');
select public.marcar_notificacoes_lidas(9000000000);
reset role;
select teste.ok('CSN17d marcar todas não alcança os avisos de outra pessoa',
  (select count(*) from public.notificacoes_app where destinatario_id = teste.csn_uid(8) and lida_em is null) = 5
  and (select count(*) from public.notificacoes_app where destinatario_id = teste.csn_uid(1) and lida_em is null) = 0);

-- ---------------------------------------------------------------------
-- CSN18: o registro que a pessoa deixou de ver (saiu do grupo, 16; o
-- sensível, 12, que lê todos os incidentes).
-- ---------------------------------------------------------------------
select set_config('csn.saiu', teste.csn_aviso(16, 'inc a', 'do grupo')::text, false);
select teste.csn_aviso(16, null, 'controle 16');
select set_config('csn.sens', teste.csn_aviso(12, 'inc sensivel', 'sensivel')::text, false);
select teste.csn_aviso(12, 'inc obs', 'controle 12');
set role authenticated;
select teste.como(teste.csn_uid(16)::text, 'aal2');
select set_config('csn.antes16', (public.contar_minhas_notificacoes() ->> 'nao_lidas'), false);
reset role;
delete from public.membros_grupo where usuario_id = teste.csn_uid(16);
set role authenticated;
select teste.como(teste.csn_uid(16)::text, 'aal2');
select set_config('csn.c16', public.contar_minhas_notificacoes() ->> 'nao_lidas', false),
       set_config('csn.l16', teste.csn_titulos()::text, false),
       set_config('csn.a16', teste.csn_abre(current_setting('csn.saiu')::bigint), false);
select teste.como(teste.csn_uid(12)::text, 'aal2');
select set_config('csn.c12', public.contar_minhas_notificacoes() ->> 'nao_lidas', false),
       set_config('csn.l12', teste.csn_titulos()::text, false),
       set_config('csn.a12', teste.csn_abre(current_setting('csn.sens')::bigint), false);
reset role;
select teste.ok('CSN18a o invisível não conta (controle: antes de sair contava)',
  current_setting('csn.antes16') = '2' and current_setting('csn.c16') = '1' and current_setting('csn.c12') = '1');
select teste.ok('CSN18b o invisível não aparece na lista',
  current_setting('csn.l16') = '{"controle 16"}' and current_setting('csn.l12') = '{"controle 12"}',
  current_setting('csn.l16') || current_setting('csn.l12'));
select teste.ok('CSN18c abrir o invisível responde como inexistente, e nada é marcado',
  current_setting('csn.a16') = 'P0002' and current_setting('csn.a12') = 'P0002'
  and not exists (select 1 from public.notificacoes_app where id in (current_setting('csn.saiu')::bigint,
        current_setting('csn.sens')::bigint) and lida_em is not null));

-- ---------------------------------------------------------------------
-- CSN19: o aviso interno exige a leitura interna.
-- ---------------------------------------------------------------------
select set_config('csn.int6', teste.csn_aviso(6, 'inc obs', 'interno', true)::text, false);
select teste.csn_aviso(6, 'inc obs', 'publico');
set role authenticated;
select teste.como(teste.csn_uid(6)::text, 'aal2');
select set_config('csn.c6', public.contar_minhas_notificacoes() ->> 'nao_lidas', false),
       set_config('csn.l6', teste.csn_titulos()::text, false),
       set_config('csn.a6', teste.csn_abre(current_setting('csn.int6')::bigint), false);
reset role;
select teste.ok('CSN19a quem vê e não lê o interno não conta, não lista nem abre o aviso interno',
  current_setting('csn.c6') = '1' and current_setting('csn.l6') = '{publico}' and current_setting('csn.a6') = 'P0002',
  current_setting('csn.c6') || current_setting('csn.l6') || current_setting('csn.a6'));

-- CSN19b: o despacho grava interna só para quem lê o interno. 17 é agente
-- do grupo do incidente e observa; 4 (só administrador) não lê o interno.
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
values (teste.csn_id('inc a'), 'atribuido', 'interna', 'Evento CSN');
select privado.gravar_despacho(
  (select max(id) from public.eventos_atividade where resumo = 'Evento CSN'), '[]'::jsonb,
  jsonb_build_array(
    jsonb_build_object('destinatario_id', teste.csn_uid(17), 'titulo', 'despacho 17', 'texto', 't'),
    jsonb_build_object('destinatario_id', teste.csn_uid(4), 'titulo', 'despacho 4', 'texto', 't')));
set role authenticated;
select teste.como(teste.csn_uid(17)::text, 'aal2');
select set_config('csn.antes17', teste.csn_titulos()::text, false);
reset role;
delete from public.membros_grupo where usuario_id = teste.csn_uid(17);
set role authenticated;
select teste.como(teste.csn_uid(17)::text, 'aal2');
select set_config('csn.depois17', teste.csn_titulos()::text, false);
select teste.como(teste.csn_uid(4)::text, 'aal2');
select set_config('csn.l4', teste.csn_titulos()::text, false);
reset role;
select teste.ok('CSN19b o despacho marca interna: quem perde o interno deixa de ver; o administrador segue vendo',
  current_setting('csn.antes17') = '{"despacho 17"}' and current_setting('csn.depois17') = '{}'
  and current_setting('csn.l4') = '{"despacho 4"}'
  and (select interna from public.notificacoes_app where titulo = 'despacho 17')
  and not (select interna from public.notificacoes_app where titulo = 'despacho 4'),
  current_setting('csn.antes17') || current_setting('csn.depois17') || current_setting('csn.l4'));

-- ---------------------------------------------------------------------
-- CSN20: a restritiva de demonstração, para o perfil isolado (10).
-- ---------------------------------------------------------------------
create function teste.csn_demo(p_titulo text) returns text language plpgsql as $$
declare v_id bigint; v_c int; v_l text[]; v_a text; v_api int; v_up bigint;
begin
  delete from public.notificacoes_app where destinatario_id = teste.csn_uid(10);
  v_id := teste.csn_aviso(10, p_titulo, 'demo');
  execute 'set local role authenticated';
  perform teste.como(teste.csn_uid(10)::text, 'aal2');
  v_c := (public.contar_minhas_notificacoes() ->> 'nao_lidas')::int;
  v_l := teste.csn_titulos();
  select count(*) into v_api from public.notificacoes_app where id = v_id;
  v_up := teste.exec(format('update public.notificacoes_app set lida_em = null where id = %s', v_id));
  v_a := teste.csn_abre(v_id);
  execute 'reset role';
  perform set_config('request.jwt.claims', '', false);
  return v_c || ' ' || cardinality(v_l) || ' ' || v_api || ' ' || v_up || ' ' || (v_a = 'P0002')::int;
end $$;
select set_config('csn.d20a', teste.csn_demo('demo fora') || ' | ' || teste.csn_demo('demo sol fora') || ' | '
  || teste.csn_demo('demo grupo fora'), false);
select set_config('csn.d20b', teste.csn_demo('demo resp fora'), false);
select set_config('csn.d20c', teste.csn_demo('demo dentro'), false);
select teste.ok('CSN20a fora do lote, com solicitante ou grupo de fora: não aparece em caminho nenhum',
  current_setting('csn.d20a') = '0 0 0 0 1 | 0 0 0 0 1 | 0 0 0 0 1', current_setting('csn.d20a'));
select teste.ok('CSN20b registro do lote com responsável de fora: não aparece',
  current_setting('csn.d20b') = '0 0 0 0 1', current_setting('csn.d20b'));
select teste.ok('CSN20c controle: registro do lote com responsável do lote aparece',
  current_setting('csn.d20c') = '1 1 1 1 0', current_setting('csn.d20c'));

-- CSN28 (PEND-603): o despacho (no app e por e-mail) aplica ao perfil
-- isolado a mesma restritiva. O 10 atende o grupo D e vê os três registros
-- de fora pela RLS comum; o 3, pessoa real, continua recebendo o próprio.
select set_config('csn.d28', concat_ws(' ',
  privado.destinatario_pode(teste.csn_uid(10), teste.csn_id('demo resp fora'), false),
  privado.destinatario_pode(teste.csn_uid(10), teste.csn_id('demo sol fora'), false),
  privado.destinatario_pode(teste.csn_uid(10), teste.csn_id('demo grupo fora'), true)), false);
select teste.ok('CSN28a o perfil isolado não recebe aviso de registro do lote com pessoa ou grupo de fora',
  current_setting('csn.d28') = 'f f f', current_setting('csn.d28'));
select teste.ok('CSN28b controle: o isolado recebe o do lote inteiro e a pessoa real, o próprio',
  privado.destinatario_pode(teste.csn_uid(10), teste.csn_id('demo dentro'), false)
  and privado.destinatario_pode(teste.csn_uid(3), teste.csn_id('demo sol fora'), false));

-- ---------------------------------------------------------------------
-- CSN21: a política pela Data API (12, o sensível continua fora).
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(teste.csn_uid(12)::text, 'aal2');
select set_config('csn.api', (select coalesce(array_agg(titulo order by titulo), '{}')::text
  from public.notificacoes_app where titulo in ('sensivel', 'controle 12', 'de oito')), false);
select set_config('csn.up1', teste.exec(format('update public.notificacoes_app set lida_em = now() where id = %s',
  current_setting('csn.sens')))::text, false),
  set_config('csn.up2', teste.exec($q$update public.notificacoes_app set lida_em = now() where titulo = 'controle 12'$q$)::text, false);
reset role;
select teste.ok('CSN21 pela Data API: só os próprios, e nada do registro que a pessoa não vê',
  current_setting('csn.api') = '{"controle 12"}' and current_setting('csn.up1') = '0' and current_setting('csn.up2') = '1',
  current_setting('csn.api') || current_setting('csn.up1') || current_setting('csn.up2'));

-- ---------------------------------------------------------------------
-- CSN22: contagem e lista, teto, janela, marcar até p_ate e os limites.
-- ---------------------------------------------------------------------
select teste.csn_aviso(18, null, 'muitos ' || n, false, n) from generate_series(1, 7) n;
select teste.csn_aviso(18, null, 'lida ' || n, false, n, true) from generate_series(1, 2) n;
set role authenticated;
select teste.como(teste.csn_uid(18)::text, 'aal2');
select teste.ok('CSN22a a contagem e a lista partem do mesmo conjunto',
  (public.contar_minhas_notificacoes() ->> 'nao_lidas')::int = 7
  and (public.listar_minhas_notificacoes() ->> 'nao_lidas')::int = 7
  and jsonb_array_length(public.listar_minhas_notificacoes() -> 'itens') = 9
  and (public.listar_minhas_notificacoes() ->> 'ate')::bigint =
      (select max((x ->> 'id')::bigint) from jsonb_array_elements(public.listar_minhas_notificacoes() -> 'itens') x));
reset role;
select teste.csn_aviso(19, null, 'janela velha', false, 10000);
select teste.csn_aviso(19, null, 'janela lida ' || n, false, n, true) from generate_series(1, 200) n;
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select teste.ok('CSN22b só os 200 avisos mais recentes entram; a lista para em 50',
  (public.contar_minhas_notificacoes() ->> 'nao_lidas')::int = 0
  and jsonb_array_length(public.listar_minhas_notificacoes() -> 'itens') = 50
  and not ('janela velha' = any (teste.csn_titulos()))
  -- Só os da própria pessoa: sem isto, a verificação dependia de quantos avisos
  -- os arquivos anteriores criaram no último minuto (Prova 392).
  and (select bool_and(t like 'janela lida %') from unnest(teste.csn_titulos()) t));
reset role;
select teste.csn_aviso(19, null, 'cem ' || n, false, 0) from generate_series(1, 150) n;
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select teste.ok('CSN22c a contagem para em 100',
  (public.contar_minhas_notificacoes() ->> 'nao_lidas')::int = 100
  and (public.listar_minhas_notificacoes() ->> 'nao_lidas')::int = 100);
select set_config('csn.ate', public.listar_minhas_notificacoes() ->> 'ate', false);
reset role;
select set_config('csn.novo', teste.csn_aviso(19, null, 'chegou depois', false, 0)::text, false);
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select public.marcar_notificacoes_lidas(current_setting('csn.ate')::bigint);
reset role;
select teste.ok('CSN22d marcar todas para no que o painel mostrou',
  (select count(*) from public.notificacoes_app where destinatario_id = teste.csn_uid(19) and lida_em is null) = 1
  and (select lida_em from public.notificacoes_app where id = current_setting('csn.novo')::bigint) is null);
insert into public.notificacoes_app (destinatario_id, titulo, texto, interna)
select teste.csn_uid(19), 'lote ' || n, 't', false from generate_series(1, 5003) n;
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select public.marcar_notificacoes_lidas(9000000000);
reset role;
select teste.ok('CSN22e no máximo 5.000 por chamada, as mais novas primeiro',
  (select count(*) from public.notificacoes_app where destinatario_id = teste.csn_uid(19) and lida_em is null) = 4
  and (select lida_em from public.notificacoes_app where id = current_setting('csn.novo')::bigint) is null);
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select teste.erro('CSN22f marcar sem o limite do painel é recusado',
  'select public.marcar_notificacoes_lidas(null)', '22023');
reset role;
insert into public.eventos_limite (chave) select 'sino_abrir:' || teste.csn_uid(19)::text from generate_series(1, 60);
insert into public.eventos_limite (chave) select 'sino_marcar:' || teste.csn_uid(19)::text from generate_series(1, 30);
set role authenticated;
select teste.como(teste.csn_uid(19)::text, 'aal2');
select teste.erro('CSN22g abrir tem limite por pessoa',
  format('select public.abrir_notificacao(%s)', current_setting('csn.novo')), '54000');
select teste.erro('CSN22h marcar tem limite por pessoa', 'select public.marcar_notificacoes_lidas(1)', '54000');
reset role;

-- ---------------------------------------------------------------------
-- CSN24: o destino, linha a linha da tabela da E5.
-- ---------------------------------------------------------------------
create function teste.csn_registro(p_titulo text) returns jsonb language sql security definer as $$
  select jsonb_build_object('destino', jsonb_build_object('tela', 'registro', 'numero', teste.csn_numero(p_titulo), 'portal', null), 'motivo', null);
$$;
create function teste.csn_solicitacao(p_titulo text, p_portal text) returns jsonb language sql security definer as $$
  select jsonb_build_object('destino', jsonb_build_object('tela', 'solicitacao', 'numero', teste.csn_numero(p_titulo), 'portal', p_portal), 'motivo', null);
$$;
create function teste.csn_sem(p_motivo text) returns jsonb language sql as $$
  select jsonb_build_object('destino', null, 'motivo', p_motivo);
$$;
select teste.ok('CSN24a linha 1: aviso sem registro', teste.csn_destino(1, null) = teste.csn_sem('sem_tela'));
select teste.ok('CSN24b linha 2: atende e lê o interno (incidente, problema, item)',
  teste.csn_destino(1, 'inc a') = teste.csn_registro('inc a')
  and teste.csn_destino(1, 'prb') = teste.csn_registro('prb')
  and teste.csn_destino(1, 'ritm') = teste.csn_registro('ritm')
  and teste.csn_destino(2, 'itask b') = teste.csn_registro('itask b'));
select teste.ok('CSN24c linha 3: atende, não é o solicitante e não lê o interno',
  teste.csn_destino(2, 'chg') = teste.csn_registro('chg'));
select teste.ok('CSN24d linha 4: participante aprovador',
  teste.csn_destino(7, 'inc apr') = jsonb_build_object('destino', jsonb_build_object('tela', 'aprovacoes', 'numero', null, 'portal', null), 'motivo', null));
-- O portal de entrada é o que lerPortalDeEntrada devolveria (RLS da pessoa).
set role authenticated;
select teste.como(teste.csn_uid(3)::text, 'aal2');
select set_config('csn.entrada', (select slug from public.portais where ativo order by padrao desc, nome limit 1), false);
reset role;
select teste.ok('CSN24e linha 5: solicitante do incidente, no portal dele ou no de entrada',
  teste.csn_destino(3, 'inc a') = teste.csn_solicitacao('inc a', 'csn-portal')
  and teste.csn_destino(3, 'inc sem portal') = teste.csn_solicitacao('inc sem portal', current_setting('csn.entrada')));
select teste.ok('CSN24f linha 6: solicitante do pedido e do item (abre a requisição)',
  teste.csn_destino(3, 'req') = teste.csn_solicitacao('req', 'csn-portal')
  and teste.csn_destino(3, 'ritm') = teste.csn_solicitacao('req', 'csn-portal'));
select teste.ok('CSN24g linha 7: portal fora do alcance ou pedido sem portal',
  teste.csn_destino(3, 'inc restrito') = teste.csn_sem('portal_inalcancavel')
  and teste.csn_destino(3, 'req restrita') = teste.csn_sem('portal_inalcancavel')
  and teste.csn_destino(3, 'ritm sem portal') = teste.csn_sem('portal_inalcancavel'));
select teste.ok('CSN24h1 linha 8: observador e beneficiária',
  teste.csn_destino(6, 'inc obs') = teste.csn_sem('sem_tela')
  and teste.csn_destino(15, 'ritm') = teste.csn_sem('sem_tela'));
select teste.ok('CSN24h2 linha 8: auditor sem papel de atendimento, que lê o interno',
  teste.csn_destino(5, 'prb') = teste.csn_sem('sem_tela'));
select teste.ok('CSN24h3 linha 8: administrador sem papel de atendimento, fora da relação de solicitante',
  teste.csn_destino(4, 'inc a') = teste.csn_sem('sem_tela') and teste.csn_destino(4, 'chg') = teste.csn_sem('sem_tela'));

-- ---------------------------------------------------------------------
-- CSN25: sessão ativa na política (aviso sem registro, para a RLS de
-- tarefas não mascarar). CSN26: o interno na política.
-- ---------------------------------------------------------------------
select set_config('csn.n20', teste.csn_aviso(20, null, 'cortada')::text, false),
       set_config('csn.n21', teste.csn_aviso(21, null, 'inativa')::text, false),
       set_config('csn.n18', teste.csn_aviso(18, null, 'ativa')::text, false);
update public.perfis set sessoes_encerradas_em = now() - interval '1 minute' where id = teste.csn_uid(20);
update public.perfis set ativo = false, desativado_em = now() where id = teste.csn_uid(21);
create function teste.csn_api(p_id bigint) returns text language plpgsql as $$
begin
  return (select count(*) from public.notificacoes_app where id = p_id)::text || ' '
    || teste.exec(format('update public.notificacoes_app set lida_em = now() where id = %s', p_id))::text;
end $$;
grant execute on function teste.csn_api(bigint) to public;
set role authenticated;
select teste.como_sessao(teste.csn_uid(20)::text, extract(epoch from now() - interval '1 hour'));
select set_config('csn.r20', teste.csn_api(current_setting('csn.n20')::bigint), false);
select teste.como(teste.csn_uid(21)::text, 'aal2');
select set_config('csn.r21', teste.csn_api(current_setting('csn.n21')::bigint), false);
select teste.como(teste.csn_uid(18)::text, 'aal2');
select set_config('csn.r18', teste.csn_api(current_setting('csn.n18')::bigint), false);
reset role;
select teste.ok('CSN25a sessão cortada não lê nem marca o próprio aviso',
  current_setting('csn.r20') = '0 0', current_setting('csn.r20'));
select teste.ok('CSN25b conta desativada não lê nem marca o próprio aviso',
  current_setting('csn.r21') = '0 0', current_setting('csn.r21'));
select teste.ok('CSN25c controle: a sessão ativa lê e marca', current_setting('csn.r18') = '1 1', current_setting('csn.r18'));

set role authenticated;
select teste.como(teste.csn_uid(6)::text, 'aal2');
select set_config('csn.i6', (select coalesce(array_agg(titulo order by titulo), '{}')::text
  from public.notificacoes_app where titulo in ('interno', 'publico')), false);
reset role;
select teste.csn_aviso(11, 'inc sensivel', 'interno 11', true), teste.csn_aviso(11, 'inc sensivel', 'publico 11');
set role authenticated;
select teste.como(teste.csn_uid(11)::text, 'aal2');
select set_config('csn.i11', (select coalesce(array_agg(titulo order by titulo), '{}')::text
  from public.notificacoes_app where titulo like '% 11'), false);
reset role;
select teste.ok('CSN26 pela Data API, o aviso interno só aparece a quem lê o interno',
  current_setting('csn.i6') = '{publico}' and current_setting('csn.i11') = '{"interno 11","publico 11"}',
  current_setting('csn.i6') || current_setting('csn.i11'));

-- ---------------------------------------------------------------------
-- CSN27: a guarda comum das quatro funções.
-- ---------------------------------------------------------------------
create function teste.csn_guarda(p_nome text) returns void language plpgsql as $$
declare v_sql text; v_r text := '';
begin
  foreach v_sql in array array['select public.contar_minhas_notificacoes()', 'select public.listar_minhas_notificacoes()',
    'select public.abrir_notificacao(1)', 'select public.marcar_notificacoes_lidas(1)'] loop
    begin
      execute v_sql;
      v_r := v_r || ' executou';
    exception when others then
      v_r := v_r || ' ' || sqlstate;
    end;
  end loop;
  perform teste.ok(p_nome, v_r = ' 42501 42501 42501 42501', v_r);
end $$;
grant execute on function teste.csn_guarda(text) to public;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', false);
select teste.csn_guarda('CSN27a sem sessão');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(teste.csn_uid(4)::text, 'aal1');
select teste.csn_guarda('CSN27b sem o segundo fator exigido');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
set role authenticated;
select teste.como_sessao(teste.csn_uid(20)::text, extract(epoch from now() - interval '1 hour'));
select teste.csn_guarda('CSN27c sessão cortada');
select teste.como(teste.csn_uid(21)::text, 'aal2');
select teste.csn_guarda('CSN27d conta desativada');
reset role;

select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave like 'sino\_%';
update public.instalacao set demo_dedicada = current_setting('csn.dedicada')::boolean,
  mfa_obrigatorio_papeis = current_setting('csn.mfa')::text[];
