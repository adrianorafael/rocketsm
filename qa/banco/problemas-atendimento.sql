-- =====================================================================
-- Spec 0027: problemas no atendimento e configuração de mudanças (APB).
-- Migrações 20261230100000 a 100600. Roda depois do ensaio das mudanças do
-- atendimento e antes do configuracao.sql, só com as migrações na pasta.
-- Fixtures próprias, com o prefixo c2800000 nos UUIDs.
--
-- Provas (qa/banco/provar-regressao.sh): 190 a 209 e 270 a 279.
--
-- Fixtures de estado (CHG em implementação, PRB resolvido) entram pelo dono
-- com session_replication_role = replica, só para o update.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);

create function teste.apb_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2800000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.apb_versao(p_id bigint) returns integer
language sql security definer set search_path = '' as $$
  select t.versao from public.tarefas t where t.id = p_id;
$$;
create function teste.apb_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
create function teste.apb_estado(p_id bigint) returns text
language sql security definer set search_path = '' as $$
  select t.estado from public.tarefas t where t.id = p_id;
$$;
grant execute on function teste.apb_uid(int), teste.apb_versao(bigint), teste.apb_id(text), teste.apb_estado(bigint) to public;
-- Como teste.erro, mas o ataque que passar é desfeito (raise na mesma
-- subtransação): com uma guarda sabotada pela prova, só a verificação dela cai.
create function teste.apb_erro(p_nome text, p_sql text, p_estado text default '42501') returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception 'executou sem erro' using errcode = 'P0001';
  exception when others then
    perform teste.ok(p_nome, sqlstate like p_estado, sqlstate || ' ' || sqlerrm);
  end;
end $$;
grant execute on function teste.apb_erro(text, text, text) to public;

-- 1 ag (agente, A), 2 coord (coordena A), 3 ob (agente, B), 4 sol (sem papel),
-- 5 adm (administrador e agente, coordena B), 6 ges (agente e gestor),
-- 7 demo (agente e gestor, lote), 8 coordb (A, e coordena B), 9 solag (agente
-- sem grupo), 10 kb (agente sem a categoria).
insert into public.lotes_demo (id, descricao, estado) values (teste.apb_uid(900), 'Lote APB', 'ativo');
insert into auth.users (id, email)
select teste.apb_uid(n), teste.em('apb' || n) from generate_series(1, 10) n;
insert into public.perfis (id, nome, email)
select teste.apb_uid(n),
       (array['Ag APB', 'Coord APB', 'Ob APB', 'Sol APB', 'Adm APB', 'Ges APB', 'Demo APB', 'CoordB APB', 'SolAg APB',
              'Kb APB'])[n], teste.em('apb' || n)
  from generate_series(1, 10) n;
update public.perfis set lote_demo_id = teste.apb_uid(900) where id = teste.apb_uid(7);
insert into public.papeis_usuario (usuario_id, papel)
select teste.apb_uid(n), p from (values (1, 'agente'), (2, 'agente'), (3, 'agente'), (5, 'agente'), (5, 'administrador'),
  (6, 'agente'), (6, 'gestor_de_mudancas'), (7, 'agente'), (7, 'gestor_de_mudancas'), (8, 'agente'), (9, 'agente'),
  (10, 'agente')) v (n, p);
insert into public.grupos (nome) values ('APB A'), ('APB B'), ('APB R'), ('APB KB');
select set_config('apb.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('a', 'APB A'), ('b', 'APB B'), ('r', 'APB R'), ('kb', 'APB KB')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select current_setting('apb.g_' || v.g)::bigint, teste.apb_uid(v.n), v.c
  from (values ('a', 1, false), ('a', 2, true), ('b', 3, false), ('b', 5, true), ('a', 5, false), ('a', 6, false),
               ('a', 7, false), ('a', 8, false), ('b', 8, true), ('r', 1, false), ('kb', 2, false), ('kb', 10, false)) v (g, n, c);
insert into public.servicos (nome) values ('APB ERP');
select set_config('apb.s', (select id::text from public.servicos where nome = 'APB ERP'), false);
insert into public.categorias_registro (tipo, nome) values ('incidente', 'APB cat INC'), ('problema', 'APB cat PRB');
insert into public.categorias_registro (tipo, nome, sensivel, grupo_restrito_id)
values ('problema', 'APB cat restrita', true, current_setting('apb.g_r')::bigint);
select set_config('apb.cat_inc', (select id::text from public.categorias_registro where nome = 'APB cat INC'), false);
select set_config('apb.cat_prb', (select id::text from public.categorias_registro where nome = 'APB cat PRB'), false);
select set_config('apb.cat_sens', (select id::text from public.categorias_registro where nome = 'APB cat restrita'), false);
insert into public.motivos_cancelamento (tipo, rotulo, uso) values ('problema', 'APB motivo', 'agente');
select set_config('apb.motivo', (select id::text from public.motivos_cancelamento where rotulo = 'APB motivo'), false);
insert into public.categorias_conhecimento (nome, grupo_id) values ('APB conhecimento', current_setting('apb.g_a')::bigint);
select set_config('apb.kbcat', (select id::text from public.categorias_conhecimento where nome = 'APB conhecimento'), false);

-- ---------------------------------------------------------------------
-- Incidentes: i1 (A), i2 (A), oculto (B), sensível (A, visível a ag),
-- leitura (B, ag só observa), i3 e i4 (A).
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, grupo_atribuido_id, servico_id, categoria_id,
                            solicitante_id, aberto_por_id)
select 'incidente', 'novo', 'APB ' || v.n, 'Texto de ' || v.n, 'alto', 'media', current_setting('apb.g_' || v.g)::bigint,
       current_setting('apb.s')::bigint, current_setting('apb.cat_inc')::bigint, teste.apb_uid(4), teste.apb_uid(v.a)
  from (values ('i1', 'a', 2), ('i2', 'a', 1), ('oculto', 'b', 3), ('leitura', 'b', 3), ('i3', 'a', 1), ('i4', 'a', 1),
               ('i5', 'a', 1)) v (n, g, a);
insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, grupo_atribuido_id, servico_id, categoria_id,
                            solicitante_id, sensivel, grupo_restrito_id)
values ('incidente', 'novo', 'APB segredo', 'Texto restrito', 'medio', 'alta', current_setting('apb.g_a')::bigint,
        current_setting('apb.s')::bigint, current_setting('apb.cat_inc')::bigint, teste.apb_uid(4), true,
        current_setting('apb.g_r')::bigint);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'APB %' and tipo = 'incidente';
commit;
select set_config('apb.' || split_part(titulo, ' ', 2), id::text, false) from public.tarefas where titulo like 'APB %' and tipo = 'incidente';
select set_config('apb.n_' || split_part(titulo, ' ', 2), numero, false) from public.tarefas where titulo like 'APB %' and tipo = 'incidente';
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
values (current_setting('apb.leitura')::bigint, teste.apb_uid(1), 'observador');

-- ---------------------------------------------------------------------
-- Problemas do dono: p (A, causa identificada), psens (restrito sem ag),
-- plote (lote de demonstração), psol (B, ag só solicitante).
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, grupo_atribuido_id, servico_id, aberto_por_id)
select 'problema', 'novo', 'APB PRB ' || v.n, 'Descrição do ' || v.n, 'medio', 'media', current_setting('apb.g_' || v.g)::bigint,
       current_setting('apb.s')::bigint, teste.apb_uid(v.a)
  from (values ('p', 'a', 1), ('t', 'a', 1), ('t2', 'a', 1), ('d', 'a', 1), ('sol', 'b', 9), ('ec', 'a', 1),
               ('nsens', 'a', 1)) v (n, g, a);
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, servico_id, aberto_por_id, sensivel, grupo_restrito_id)
values ('problema', 'novo', 'APB PRB sens', current_setting('apb.g_kb')::bigint, current_setting('apb.s')::bigint,
        teste.apb_uid(3), true, current_setting('apb.g_b')::bigint),
       ('problema', 'novo', 'APB PRB sensvisto', current_setting('apb.g_a')::bigint, current_setting('apb.s')::bigint,
        teste.apb_uid(1), true, current_setting('apb.g_r')::bigint);
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, aberto_por_id, lote_demo_id)
values ('problema', 'novo', 'APB PRB lote', current_setting('apb.g_a')::bigint, teste.apb_uid(7), teste.apb_uid(900));
insert into public.problemas (id, origem_problema)
select id, 'proativo' from public.tarefas where titulo like 'APB PRB %';
commit;
select set_config('apb.prb_' || split_part(titulo, ' ', 3), id::text, false) from public.tarefas where titulo like 'APB PRB %';
select set_config('apb.nprb_' || split_part(titulo, ' ', 3), numero, false) from public.tarefas where titulo like 'APB PRB %';
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
values (current_setting('apb.prb_sol')::bigint, teste.apb_uid(9), 'solicitante');
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select current_setting('apb.' || v.i)::bigint, current_setting('apb.prb_p')::bigint, 'causado_por'
  from (values ('i1'), ('i2'), ('oculto')) v (i);
set session_replication_role = replica;
update public.tarefas set estado = 'causa_identificada' where id = current_setting('apb.prb_p')::bigint;
update public.problemas set causa_raiz = 'Índice ausente na tabela de pedidos, varredura completa', solucao_contorno = 'Reiniciar'
 where id in (current_setting('apb.prb_p')::bigint, current_setting('apb.prb_ec')::bigint, current_setting('apb.prb_nsens')::bigint,
              current_setting('apb.prb_sensvisto')::bigint);
update public.tarefas set estado = 'causa_identificada'
 where id in (current_setting('apb.prb_ec')::bigint, current_setting('apb.prb_nsens')::bigint);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, ator_id, resumo, dados)
values (current_setting('apb.prb_p')::bigint, 'estado_alterado', privado.visibilidade_do_tipo('problema'), teste.apb_uid(2), 'Causa identificada', '{"para":"causa_identificada"}');
set session_replication_role = origin;

-- PTASK visível e PTASK restrita (ag não vê).
begin;
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
values ('tarefa_problema', current_setting('apb.prb_p')::bigint, 'aberta', 'APB tp visivel', current_setting('apb.g_a')::bigint);
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id, sensivel, grupo_restrito_id)
values ('tarefa_problema', current_setting('apb.prb_p')::bigint, 'aberta', 'APB tp restrita',
        current_setting('apb.g_b')::bigint, true, current_setting('apb.g_b')::bigint);
commit;

-- Mudanças: ca (A, visível), co (B restrita), cp (B, ag só observa).
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, servico_id, aberto_por_id, sensivel, grupo_restrito_id)
select 'mudanca', 'rascunho', 'APB CHG ' || v.n, current_setting('apb.g_' || v.g)::bigint, current_setting('apb.s')::bigint,
       teste.apb_uid(3), v.s, case when v.s then current_setting('apb.g_b')::bigint end
  from (values ('ca', 'a', false), ('co', 'b', true), ('cp', 'b', false), ('causa', 'a', false), ('resolve', 'a', false)) v (n, g, s);
insert into public.mudancas (id, tipo_mudanca) select id, 'normal' from public.tarefas where titulo like 'APB CHG %';
commit;
select set_config('apb.' || split_part(titulo, ' ', 3), id::text, false) from public.tarefas where titulo like 'APB CHG %';
select set_config('apb.n_' || split_part(titulo, ' ', 3), numero, false) from public.tarefas where titulo like 'APB CHG %';
set session_replication_role = replica;
update public.tarefas set estado = 'em_implementacao'
 where id in (current_setting('apb.ca')::bigint, current_setting('apb.causa')::bigint);
update public.mudancas set resultado = 'sucesso' where id in (current_setting('apb.ca')::bigint, current_setting('apb.cp')::bigint);
set session_replication_role = origin;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
values (current_setting('apb.cp')::bigint, teste.apb_uid(1), 'observador');
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select current_setting('apb.prb_p')::bigint, current_setting('apb.' || v.c)::bigint, 'causado_por' from (values ('ca'), ('co')) v (c);
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
values (current_setting('apb.cp')::bigint, current_setting('apb.prb_p')::bigint, 'resolve');

-- ---------------------------------------------------------------------
-- APB01 a APB03: leituras
-- ---------------------------------------------------------------------
select teste.como(teste.apb_uid(4)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB01a solicitante nao le o problema',
  format($q$select public.ler_problema_do_atendimento(%L)$q$, current_setting('apb.nprb_p')));
select teste.apb_erro('APB01a2 solicitante nao prepara',
  format($q$select public.preparar_problema(array[%L])$q$, current_setting('apb.n_i1')));
reset role;
select set_config('apb.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = array['agente'];
select teste.como(teste.apb_uid(1)::text, 'aal1'); set role authenticated;
select teste.apb_erro('APB01b leitura em aal1', format($q$select public.ler_problema_do_atendimento(%L)$q$, current_setting('apb.nprb_p')));
select teste.apb_erro('APB01b2 previa em aal1', format($q$select public.preparar_problema(array[%L])$q$, current_setting('apb.n_i1')));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('apb.mfa_antes')::text[];

select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select teste.ok('APB01c problema restrito que a pessoa nao ve e nulo',
  public.ler_problema_do_atendimento(current_setting('apb.nprb_sens')) is null);
select set_config('apb.l', public.ler_problema_do_atendimento(current_setting('apb.nprb_p'))::text, false);
select teste.ok('APB03a o incidente oculto so entra na contagem',
  jsonb_array_length(current_setting('apb.l')::jsonb -> 'incidentes') = 2
  and (current_setting('apb.l')::jsonb ->> 'incidentes_ocultos')::int = 1
  and position(current_setting('apb.n_oculto') in current_setting('apb.l')) = 0, current_setting('apb.l'));
-- Quem lê o pai pelo grupo vê toda PTASK (RN-366); quem o lê só pela própria
-- PTASK (pessoa 3, grupo B) não vê a do grupo A.
reset role;
select teste.como(teste.apb_uid(3)::text, 'aal2'); set role authenticated;
select set_config('apb.l3', public.ler_problema_do_atendimento(current_setting('apb.nprb_p'))::text, false);
reset role;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select teste.ok('APB03b tarefa e mudanca ocultas fora, as visiveis dentro',
  (select count(*) from jsonb_array_elements(current_setting('apb.l')::jsonb -> 'tarefas') x
    where x ->> 'titulo' = 'APB tp visivel') = 1
  and position('APB tp restrita' in current_setting('apb.l3')) > 0
  and position('APB tp visivel' in current_setting('apb.l3')) = 0
  and position(current_setting('apb.n_ca') in current_setting('apb.l')) > 0
  and position(current_setting('apb.n_co') in current_setting('apb.l')) = 0, current_setting('apb.l'));
select teste.ok('APB03f resultado so para quem le o interno da mudanca',
  (select x ->> 'resultado' from jsonb_array_elements(current_setting('apb.l')::jsonb -> 'mudancas_causadoras') x
    where x ->> 'numero' = current_setting('apb.n_ca')) = 'sucesso'
  and (select x ->> 'resultado' is null from jsonb_array_elements(current_setting('apb.l')::jsonb -> 'mudancas_que_resolvem') x
        where x ->> 'numero' = current_setting('apb.n_cp')), current_setting('apb.l'));
select teste.ok('APB03g causa identificada com autor, permissoes e categorias',
  current_setting('apb.l')::jsonb -> 'causa_identificada' ->> 'por' = 'Coord APB'
  and (current_setting('apb.l')::jsonb ->> 'coordena')::boolean is false
  and (current_setting('apb.l')::jsonb ->> 'pode_atender')::boolean, current_setting('apb.l'));
select set_config('apb.c', public.contexto_de_problema(current_setting('apb.prb_p')::bigint)::text, false);
select teste.ok('APB03c o contexto traz so os incidentes visiveis',
  (select count(*) from jsonb_array_elements(current_setting('apb.c')::jsonb -> 'incidentes') x
    where (x ->> 'id')::bigint = current_setting('apb.i1')::bigint) = 1
  and not exists (select 1 from jsonb_array_elements(current_setting('apb.c')::jsonb -> 'incidentes') x
                   where (x ->> 'id')::bigint = current_setting('apb.oculto')::bigint), current_setting('apb.c'));
select set_config('apb.pv', public.preparar_problema(array[current_setting('apb.n_oculto'), 'INC9999999'])::text, false);
select teste.ok('APB03d oculto responde como inexistente, sem copia',
  (current_setting('apb.pv')::jsonb -> 'itens' -> 0) - 'numero' = (current_setting('apb.pv')::jsonb -> 'itens' -> 1) - 'numero'
  and current_setting('apb.pv')::jsonb -> 'copia' = 'null'::jsonb, current_setting('apb.pv'));
select set_config('apb.pv', public.preparar_problema(array[current_setting('apb.n_segredo'), current_setting('apb.n_i1')])::text, false);
select teste.ok('APB03e restrito visivel nao copia texto nem servico',
  current_setting('apb.pv')::jsonb -> 'itens' -> 0 ->> 'sensivel' = 'true'
  and current_setting('apb.pv')::jsonb -> 'copia' ->> 'titulo' is null
  and current_setting('apb.pv')::jsonb -> 'copia' ->> 'descricao' is null
  and current_setting('apb.pv')::jsonb -> 'copia' ->> 'servico_id' is null
  and current_setting('apb.pv')::jsonb -> 'copia' ->> 'impacto' = 'medio', current_setting('apb.pv'));
select set_config('apb.pv', public.preparar_problema(array[current_setting('apb.n_leitura')])::text, false);
select teste.ok('APB11a incidente so de leitura nao pode vincular',
  (current_setting('apb.pv')::jsonb -> 'itens' -> 0 ->> 'encontrado')::boolean
  and (current_setting('apb.pv')::jsonb -> 'itens' -> 0 ->> 'pode_vincular')::boolean is false, current_setting('apb.pv'));
select teste.apb_erro('APB11b registrar com ele e recusado',
  format($q$select public.registrar_problema('APB com leitura', null, 'medio', 'media', %s, p_incidentes => array[%s]::bigint[])$q$,
    current_setting('apb.g_a'), current_setting('apb.leitura')), '42501');
select teste.apb_erro('APB11c mais de 50 numeros', $q$select public.preparar_problema(array_fill('INC9999999'::text, array[51]))$q$, '22023');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB11d nenhum problema ficou do registro recusado',
  not exists (select 1 from public.tarefas where titulo = 'APB com leitura'));

select teste.como(teste.apb_uid(9)::text, 'aal2'); set role authenticated;
select set_config('apb.l', public.ler_problema_do_atendimento(current_setting('apb.nprb_sol'))::text, false);
select teste.ok('APB02a sem o interno, so as cinco chaves',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('apb.l')::jsonb) k)
    = array['estado', 'id', 'numero', 'pode_ler_interno', 'versao'], current_setting('apb.l'));
reset role;
begin;
-- Grupo do lote: desde a PEND-593, a lista só mostra o que a restritiva do
-- lote aceita (grupo, solicitante e responsável do lote).
insert into public.grupos (nome, lote_demo_id) values ('APB D', teste.apb_uid(900));
insert into public.membros_grupo (grupo_id, usuario_id)
select id, teste.apb_uid(7) from public.grupos where nome = 'APB D';
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id, responsavel_id, lote_demo_id)
select 'tarefa_problema', current_setting('apb.prb_lote')::bigint, 'aberta', 'APB tp lote ' || v.n, g.id, teste.apb_uid(v.r),
       teste.apb_uid(900)
  from (values ('real', 1), ('demo', 7)) v (n, r), public.grupos g where g.nome = 'APB D';
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, aberto_por_id, lote_demo_id)
select 'incidente', 'novo', 'APB inc lote', g.id, teste.apb_uid(1), teste.apb_uid(900)
  from public.grupos g where g.nome = 'APB D';
insert into public.incidentes (id) select id from public.tarefas where titulo = 'APB inc lote';
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select id, current_setting('apb.prb_lote')::bigint, 'causado_por' from public.tarefas where titulo = 'APB inc lote';
commit;
select teste.como(teste.apb_uid(7)::text, 'aal2'); set role authenticated;
select set_config('apb.l', public.ler_problema_do_atendimento(current_setting('apb.nprb_lote'))::text, false);
select teste.ok('APB02b no perfil isolado, o nome de pessoa real sai nulo, o do lote aparece e a tarefa de real nao sai',
  (select x ->> 'aberto_por' is null from jsonb_array_elements(current_setting('apb.l')::jsonb -> 'incidentes') x
    where x ->> 'titulo' = 'APB inc lote')
  and (select string_agg(x ->> 'titulo', ',') = 'APB tp lote demo' and bool_and(x ->> 'responsavel' = 'Demo APB')
         from jsonb_array_elements(current_setting('apb.l')::jsonb -> 'tarefas') x), current_setting('apb.l'));
select teste.ok('APB01d problema real para o perfil isolado e nulo',
  public.ler_problema_do_atendimento(current_setting('apb.nprb_p')) is null);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- APB05: texto restrito não é copiado; APB06: causado_por PRB para CHG
-- ---------------------------------------------------------------------
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB05a primeiro incidente restrito, sem titulo',
  format($q$select public.registrar_problema(null, null, 'medio', 'media', %s, p_incidentes => array[%s]::bigint[])$q$,
    current_setting('apb.g_a'), current_setting('apb.segredo')), '22023');
select set_config('apb.r', public.registrar_problema('APB digitado', null, 'medio', 'media', current_setting('apb.g_a')::bigint,
  p_incidentes => array[current_setting('apb.segredo')::bigint])::text, false);
select teste.apb_erro('APB05c categoria restrita recusada',
  format($q$select public.registrar_problema('APB categoria restrita', null, 'medio', 'media', %s, p_categoria_id => %s)$q$,
    current_setting('apb.g_a'), current_setting('apb.cat_sens')), '22023');
select teste.ok('APB06a problema causado por mudanca aceito',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('apb.prb_t'), current_setting('apb.causa'))) = 1);
select teste.apb_erro('APB06b mudanca causada por problema recusada',
  format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$, current_setting('apb.causa'), current_setting('apb.prb_t2')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB05b nada de descricao, servico ou categoria do restrito',
  (select t.descricao is null and t.servico_id is null and t.categoria_id is null and t.titulo = 'APB digitado'
     from public.tarefas t where t.id = (current_setting('apb.r')::jsonb ->> 'id')::bigint));
select teste.como(teste.apb_uid(6)::text, 'aal2'); set role authenticated;
select teste.ok('APB06c a mudanca nao conta o problema como incidente causado',
  (public.contexto_de_mudanca(current_setting('apb.causa')::bigint) ->> 'incidentes_causados')::int = 0);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- APB07: decisões do coordenador no banco
-- ---------------------------------------------------------------------
set session_replication_role = replica;
update public.tarefas set estado = 'resolvido' where id in (current_setting('apb.prb_d')::bigint);
update public.tarefas set estado = 'causa_identificada' where id = current_setting('apb.prb_t2')::bigint;
set session_replication_role = origin;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB07a agente nao registra erro conhecido',
  format($q$update public.tarefas set estado = 'erro_conhecido' where id = %s$q$, current_setting('apb.prb_ec')));
select teste.apb_erro('APB07b agente nao fecha',
  format($q$update public.tarefas set estado = 'fechado' where id = %s$q$, current_setting('apb.prb_d')));
select teste.apb_erro('APB07c agente nao cancela',
  format($q$select public.cancelar_registro(%1$s, teste.apb_versao(%1$s), %2$s)$q$,
    current_setting('apb.prb_t'), current_setting('apb.motivo')));
select teste.apb_erro('APB07d agente nao reabre',
  format($q$update public.tarefas set estado = 'em_analise' where id = %s$q$, current_setting('apb.prb_d')));
select teste.como(teste.apb_uid(2)::text, 'aal2');
select teste.ok('APB07e coordenador do grupo cancela',
  teste.exec(format($q$select public.cancelar_registro(%1$s, teste.apb_versao(%1$s), %2$s)$q$,
    current_setting('apb.prb_t'), current_setting('apb.motivo'))) = 1);
select teste.como(teste.apb_uid(8)::text, 'aal2');
select teste.apb_erro('APB07g quem coordena outro grupo nao transfere',
  format($q$update public.tarefas set grupo_atribuido_id = %s where id = %s$q$,
    current_setting('apb.g_b'), current_setting('apb.prb_t2')));
select teste.apb_erro('APB07g2 nem transfere e decide no mesmo comando',
  format($q$update public.tarefas set grupo_atribuido_id = %s, estado = 'erro_conhecido' where id = %s$q$,
    current_setting('apb.g_b'), current_setting('apb.prb_t2')));
select teste.como(teste.apb_uid(5)::text, 'aal2');
select teste.apb_erro('APB07h administrador que coordena so o novo nao transfere e decide junto',
  format($q$update public.tarefas set grupo_atribuido_id = %s, estado = 'erro_conhecido' where id = %s$q$,
    current_setting('apb.g_b'), current_setting('apb.prb_t2')));
select teste.ok('APB07h2 transferir sozinho o administrador pode',
  teste.exec(format($q$update public.tarefas set grupo_atribuido_id = %s where id = %s$q$,
    current_setting('apb.g_b'), current_setting('apb.prb_t2'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB07f o dono decide',
  teste.exec(format($q$update public.tarefas set estado = 'erro_conhecido' where id = %s$q$, current_setting('apb.prb_t2'))) <> 0);

-- ---------------------------------------------------------------------
-- APB12: erro conhecido pelo formulário da TELA-107
-- ---------------------------------------------------------------------
create function teste.apb_salvar(p_art bigint, p_prb bigint, p_cat bigint) returns jsonb language sql as $$
  select public.salvar_artigo(a.id, a.versao, a.titulo, a.corpo, a.resumo, p_cat, a.servico_id, a.palavras_chave, true, p_prb,
                              'Sintomas', 'Causa', 'Contorno')
    from public.artigos a where a.id = p_art;
$$;
grant execute on function teste.apb_salvar(bigint, bigint, bigint) to public;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.art', public.gerar_erro_conhecido(current_setting('apb.prb_ec')::bigint)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('apb.art_id', current_setting('apb.art')::jsonb ->> 'id', false);
select teste.como(teste.apb_uid(5)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB12a rascunho sem categoria nao publica nem pelo administrador',
  format($q$select public.publicar_artigo(%1$s, (select versao from public.artigos where id = %1$s))$q$, current_setting('apb.art_id')), '23514');
select teste.como(teste.apb_uid(1)::text, 'aal2');
select teste.ok('APB12b o autor completa com a categoria',
  teste.exec(format($q$select teste.apb_salvar(%s, %s, %s)$q$,
    current_setting('apb.art_id'), current_setting('apb.prb_ec'), current_setting('apb.kbcat'))) >= 0);
select teste.como(teste.apb_uid(2)::text, 'aal2');
select teste.ok('APB12b2 o coordenador publica, vincula e o problema vai a erro_conhecido',
  teste.exec(format($q$select public.publicar_artigo(%1$s, (select versao from public.artigos where id = %1$s))$q$, current_setting('apb.art_id'))) >= 0
  and teste.exec(format($q$select public.vincular_erro_conhecido(%1$s, teste.apb_versao(%1$s), %2$s)$q$,
        current_setting('apb.prb_ec'), current_setting('apb.art_id'))) >= 0
  and teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.apb_versao(%1$s), 'erro_conhecido')$q$,
        current_setting('apb.prb_ec'))) >= 0);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB12b3 estado final erro_conhecido', teste.apb_estado(current_setting('apb.prb_ec')::bigint) = 'erro_conhecido');
select teste.como(teste.apb_uid(3)::text, 'aal2'); set role authenticated;
select set_config('apb.a3', (public.criar_artigo('APB rascunho alheio', 'Corpo'))::jsonb ->> 'id', false);
select teste.apb_erro('APB12c autor sem nivel na categoria nao grava nela',
  format($q$select public.salvar_artigo(%1$s, (select versao from public.artigos where id = %1$s), 'APB rascunho alheio', 'Corpo',
    null, %2$s, null, '{}', false, null, null, null, null)$q$, current_setting('apb.a3'), current_setting('apb.kbcat')));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.a1', public.gerar_erro_conhecido(current_setting('apb.prb_nsens')::bigint)::text, false);
select teste.como(teste.apb_uid(2)::text, 'aal2');
select set_config('apb.l', public.ler_problema_do_atendimento(current_setting('apb.nprb_nsens'))::text, false);
select teste.ok('APB12d o coordenador nao ve o rascunho alheio sem categoria e gera o proprio',
  jsonb_array_length(current_setting('apb.l')::jsonb -> 'artigos') = 0
  and (current_setting('apb.l')::jsonb ->> 'tem_rascunho_oculto')::boolean
  and teste.exec(format($q$select public.gerar_erro_conhecido(%s)$q$, current_setting('apb.prb_nsens'))) >= 0, current_setting('apb.l'));

-- ---------------------------------------------------------------------
-- APB13: problema restrito não vira artigo
-- ---------------------------------------------------------------------
select teste.como(teste.apb_uid(1)::text, 'aal2');
select teste.apb_erro('APB13a gerar de problema restrito recusado',
  format($q$select public.gerar_erro_conhecido(%s)$q$, current_setting('apb.prb_sensvisto')), '23514');
select set_config('apb.a2', (public.criar_artigo('APB ligado ao restrito', 'Corpo'))::jsonb ->> 'id', false);
select teste.exec(format($q$select teste.apb_salvar(%s, %s, %s)$q$,
  current_setting('apb.a2'), current_setting('apb.prb_sensvisto'), current_setting('apb.kbcat')));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB13b0 o rascunho ficou ligado ao problema restrito',
  (select a.problema_id = current_setting('apb.prb_sensvisto')::bigint and a.categoria_id is not null
     from public.artigos a where a.id = current_setting('apb.a2')::bigint));
select teste.como(teste.apb_uid(5)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB13b publicar artigo ligado a problema restrito recusado',
  format($q$select public.publicar_artigo(%1$s, (select versao from public.artigos where id = %1$s))$q$, current_setting('apb.a2')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB13c o problema nao restrito gerou e publicou',
  (select a.estado = 'publicado' from public.artigos a where a.id = current_setting('apb.art_id')::bigint));

-- ---------------------------------------------------------------------
-- APB04: resolução sem os incidentes ocultos
-- ---------------------------------------------------------------------
update public.tarefas set estado = 'cancelada' where titulo in ('APB tp visivel', 'APB tp restrita');
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.r', public.resolver_problema(current_setting('apb.prb_p')::bigint,
  teste.apb_versao(current_setting('apb.prb_p')::bigint), 'Índice criado na tabela de pedidos e estatísticas atualizadas',
  'Ajuste direto no banco', array[current_setting('apb.i1')::bigint], 'Resolvido pela correção do problema.')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB04c o oculto recebe a sugestao uma vez, sem voltar o id; o desmarcado nada recebe',
  (select count(*) from public.notas_privadas where tarefa_id = current_setting('apb.oculto')::bigint
     and corpo like '%Avalie resolver este incidente.') = 1
  and position(current_setting('apb.oculto') in (current_setting('apb.r')::jsonb -> 'pendentes')::text) = 0
  and not exists (select 1 from public.notas_privadas where tarefa_id = current_setting('apb.i2')::bigint
     and corpo like '%Avalie resolver este incidente.')
  and teste.apb_estado(current_setting('apb.i2')::bigint) = 'novo'
  and teste.apb_estado(current_setting('apb.i1')::bigint) = 'resolvido', current_setting('apb.r'));
-- Reabre pelo dono para os dois casos seguintes.
set session_replication_role = replica;
update public.tarefas set estado = 'causa_identificada' where id = current_setting('apb.prb_p')::bigint;
set session_replication_role = origin;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.r', public.resolver_problema(current_setting('apb.prb_p')::bigint,
  teste.apb_versao(current_setting('apb.prb_p')::bigint), 'Índice criado na tabela de pedidos e estatísticas atualizadas',
  'Ajuste direto no banco', array[current_setting('apb.oculto')::bigint], 'Resolvido pela correção do problema.')::text, false);
select teste.ok('APB04b oculto pedido pelo id responde nao_vinculado',
  current_setting('apb.r')::jsonb -> 'pendentes'
    = jsonb_build_array(jsonb_build_object('id', current_setting('apb.oculto')::bigint, 'motivo', 'nao_vinculado')),
  current_setting('apb.r'));
reset role;
set session_replication_role = replica;
update public.tarefas set estado = 'causa_identificada' where id = current_setting('apb.prb_p')::bigint;
set session_replication_role = origin;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.r', public.resolver_problema(current_setting('apb.prb_p')::bigint,
  teste.apb_versao(current_setting('apb.prb_p')::bigint), 'Índice criado na tabela de pedidos e estatísticas atualizadas',
  'Ajuste direto no banco', '{}'::bigint[])::text, false);
select teste.ok('APB04d lista vazia resolve so o problema',
  jsonb_array_length(current_setting('apb.r')::jsonb -> 'resolvidos') = 0
  and teste.apb_estado(current_setting('apb.prb_p')::bigint) = 'resolvido'
  and teste.apb_estado(current_setting('apb.i2')::bigint) = 'novo', current_setting('apb.r'));
reset role;
set session_replication_role = replica;
update public.tarefas set estado = 'causa_identificada' where id = current_setting('apb.prb_p')::bigint;
set session_replication_role = origin;
select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select set_config('apb.r', public.resolver_problema(current_setting('apb.prb_p')::bigint,
  teste.apb_versao(current_setting('apb.prb_p')::bigint), 'Índice criado na tabela de pedidos e estatísticas atualizadas',
  'Ajuste direto no banco')::text, false);
select teste.ok('APB04a a lista implicita nao traz o oculto em pendentes',
  position(current_setting('apb.oculto') in (current_setting('apb.r')::jsonb -> 'pendentes')::text) = 0, current_setting('apb.r'));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- APB08 a APB10: configuração de mudanças
-- ---------------------------------------------------------------------
create function teste.apb_modelo(p_nome text) returns jsonb language sql immutable as $$
  select jsonb_build_object('nome', p_nome, 'plano_implementacao', 'a', 'plano_teste', 'b', 'plano_reversao', 'c',
                            'tempo_reversao_minutos', 30, 'janela_maxima_minutos', 120);
$$;
create function teste.apb_congelamento(p_nome text) returns bigint
language sql security definer set search_path = '' as $$
  select max(c.id) from public.congelamentos_mudanca c where c.nome = p_nome;
$$;
create function teste.apb_modelo_id(p_nome text) returns bigint
language sql security definer set search_path = '' as $$
  select max(m.id) from public.modelos_mudanca m where m.nome = p_nome;
$$;
grant execute on function teste.apb_modelo(text), teste.apb_congelamento(text), teste.apb_modelo_id(text) to public;

select teste.como(teste.apb_uid(1)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB08a agente nao le a configuracao', 'select public.ler_configuracao_de_mudancas()');
select teste.apb_erro('APB09a agente nao grava congelamento',
  $q$select public.criar_congelamento('APB do agente', now(), now() + interval '1 day', '{}', 'motivo')$q$);
select teste.como(teste.apb_uid(5)::text, 'aal2');
select teste.ok('APB08b administrador le e gere congelamentos, sem editar modelos',
  (public.ler_configuracao_de_mudancas() ->> 'pode_editar_modelos')::boolean is false);
select teste.como(teste.apb_uid(6)::text, 'aal2');
select teste.ok('APB08h2 controle: o gestor real cria congelamento e modelo',
  teste.exec($q$select public.criar_congelamento('APB fim de ano', now() + interval '1 day', now() + interval '3 days', '{}', 'motivo')$q$) = 1
  and teste.exec(format($q$select public.salvar_modelo_conferido(null, null, teste.apb_modelo('APB modelo'),
        jsonb_build_array(jsonb_build_object('titulo', 'Preparar', 'fase', 'planejamento', 'grupo_id', %s)), null)$q$,
        current_setting('apb.g_a'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('apb.cong', teste.apb_congelamento('APB fim de ano')::text, false);
select set_config('apb.mod', teste.apb_modelo_id('APB modelo')::text, false);
select set_config('apb.mod_em', (select atualizado_em::text from public.modelos_mudanca where id = current_setting('apb.mod')::bigint), false);

select teste.como(teste.apb_uid(7)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB08c perfil isolado nao le a configuracao', 'select public.ler_configuracao_de_mudancas()');
select teste.apb_erro('APB08d perfil isolado nao cria congelamento',
  $q$select public.criar_congelamento('APB demo', now(), now() + interval '1 day', '{}', 'motivo')$q$);
select teste.apb_erro('APB08e perfil isolado nao salva modelo',
  $q$select public.salvar_modelo_mudanca(null, teste.apb_modelo('APB demo modelo'), null)$q$);
select teste.apb_erro('APB08f perfil isolado nao muda a situacao',
  format($q$select public.definir_situacao_modelo(%s, 'ativo')$q$, current_setting('apb.mod')));
select teste.apb_erro('APB08g perfil isolado nao altera congelamento',
  format($q$select public.alterar_congelamento(%s, 1, 'APB demo', now(), now() + interval '2 days', '{}', 'motivo')$q$, current_setting('apb.cong')));
select teste.apb_erro('APB08h perfil isolado nao remove congelamento',
  format($q$select public.remover_congelamento(%s, 1)$q$, current_setting('apb.cong')));
reset role;
select set_config('request.jwt.claims', '', false);

update public.instalacao set mfa_obrigatorio_papeis = array['agente'];
select teste.como(teste.apb_uid(6)::text, 'aal1'); set role authenticated;
select teste.apb_erro('APB08i leitura em aal1', 'select public.ler_configuracao_de_mudancas()');
select teste.apb_erro('APB08j modelo em aal1',
  $q$select public.salvar_modelo_conferido(null, null, teste.apb_modelo('APB aal1'), null, null)$q$);
select teste.apb_erro('APB08k alterar em aal1',
  format($q$select public.alterar_congelamento(%s, 1, 'APB aal1', now(), now() + interval '2 days', '{}', 'motivo')$q$, current_setting('apb.cong')));
select teste.apb_erro('APB08l remover em aal1', format($q$select public.remover_congelamento(%s, 1)$q$, current_setting('apb.cong')));
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('apb.mfa_antes')::text[];

select set_config('apb.aud', (select count(*)::text from public.auditoria where tabela in ('modelos_mudanca', 'congelamentos_mudanca')), false);
select teste.como(teste.apb_uid(6)::text, 'aal2'); set role authenticated;
select teste.ok('APB10a0 o primeiro gravador grava',
  teste.exec(format($q$select public.salvar_modelo_conferido(%s, %L, teste.apb_modelo('APB modelo 2'), null, null)$q$,
    current_setting('apb.mod'), current_setting('apb.mod_em'))) = 1);
select teste.apb_erro('APB10a o segundo recebe conflito',
  format($q$select public.salvar_modelo_conferido(%s, %L, teste.apb_modelo('APB modelo 3'), null, null)$q$,
    current_setting('apb.mod'), current_setting('apb.mod_em')), '40001');
select teste.apb_erro('APB09d versao antiga ao alterar',
  format($q$select public.alterar_congelamento(%s, 9, 'APB x', now(), now() + interval '2 days', '{}', 'motivo')$q$, current_setting('apb.cong')), '40001');
select teste.apb_erro('APB09d2 versao antiga ao remover', format($q$select public.remover_congelamento(%s, 9)$q$, current_setting('apb.cong')), '40001');
select teste.apb_erro('APB09e fim no passado',
  format($q$select public.alterar_congelamento(%s, 1, 'APB x', now() - interval '3 days', now() - interval '1 day', '{}', 'motivo')$q$,
    current_setting('apb.cong')), '22023');
select teste.como(teste.apb_uid(5)::text, 'aal2');
select teste.ok('APB09b0 administrador altera com um servico',
  teste.exec(format($q$select public.alterar_congelamento(%s, 1, 'APB fim de ano', now() + interval '1 day', now() + interval '3 days',
    array[%s]::bigint[], 'motivo')$q$, current_setting('apb.cong'), current_setting('apb.s'))) = 1);
reset role;
insert into public.servicos (nome) values ('APB CRM');
select set_config('apb.s2', (select id::text from public.servicos where nome = 'APB CRM'), false);
select set_config('apb.filhas', (select count(*)::text from public.auditoria where tabela = 'servicos_congelamento'), false);
select teste.como(teste.apb_uid(5)::text, 'aal2'); set role authenticated;
select teste.ok('APB09b alterar troca os servicos, nao soma',
  teste.exec(format($q$select public.alterar_congelamento(%s, 2, 'APB fim de ano', now() + interval '1 day', now() + interval '3 days',
    array[%s]::bigint[], 'motivo')$q$, current_setting('apb.cong'), current_setting('apb.s2'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB09b2 ficou so o servico novo',
  (select array_agg(servico_id) from public.servicos_congelamento where congelamento_id = current_setting('apb.cong')::bigint)
    = array[current_setting('apb.s2')::bigint]);
select teste.ok('APB10d alterar so os servicos deixa trilha nas filhas',
  (select count(*) from public.auditoria where tabela = 'servicos_congelamento') > current_setting('apb.filhas')::bigint);
select set_config('apb.filhas', (select count(*)::text from public.auditoria where tabela = 'tarefas_modelo_mudanca'), false);
select set_config('apb.mod_em', (select atualizado_em::text from public.modelos_mudanca where id = current_setting('apb.mod')::bigint), false);
select teste.como(teste.apb_uid(6)::text, 'aal2'); set role authenticated;
select teste.exec(format($q$select public.salvar_modelo_conferido(%s, %L, teste.apb_modelo('APB modelo 2'),
  jsonb_build_array(jsonb_build_object('titulo', 'Executar', 'fase', 'implementacao', 'grupo_id', %s)), null)$q$,
  current_setting('apb.mod'), current_setting('apb.mod_em'), current_setting('apb.g_a')));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB10c alterar so as tarefas deixa trilha nas filhas',
  (select count(*) from public.auditoria where tabela = 'tarefas_modelo_mudanca') > current_setting('apb.filhas')::bigint);
select teste.ok('APB10b modelo e congelamento deixam trilha',
  (select count(*) from public.auditoria where tabela in ('modelos_mudanca', 'congelamentos_mudanca')) > current_setting('apb.aud')::bigint);
-- Encerrado não muda nem se remove.
insert into public.congelamentos_mudanca (nome, inicio, fim, motivo) values ('APB passado', now() - interval '3 days', now() - interval '1 day', 'motivo');
select set_config('apb.velho', teste.apb_congelamento('APB passado')::text, false);
select set_config('apb.aud', (select count(*)::text from public.auditoria where tabela = 'congelamentos_mudanca'), false);
select teste.como(teste.apb_uid(5)::text, 'aal2'); set role authenticated;
select teste.apb_erro('APB09c encerrado nao muda',
  format($q$select public.alterar_congelamento(%s, 1, 'APB x', now(), now() + interval '2 days', '{}', 'motivo')$q$, current_setting('apb.velho')), '23514');
select teste.apb_erro('APB09c2 encerrado nao se remove', format($q$select public.remover_congelamento(%s, 1)$q$, current_setting('apb.velho')), '23514');
select teste.ok('APB09b3 administrador remove o que nao encerrou',
  teste.exec(format($q$select public.remover_congelamento(%s, 3)$q$, current_setting('apb.cong'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APB10e remover congelamento deixa trilha',
  (select count(*) from public.auditoria where tabela = 'congelamentos_mudanca') > current_setting('apb.aud')::bigint);
