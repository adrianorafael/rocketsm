-- =====================================================================
-- Spec 0023 (console do atendimento, primeira leva) e a emenda do G1: as
-- quatro leituras do console e as duas gravações novas (20261226200000 e
-- 20261226200100). Prefixo c2400000; e-mails por teste.em.
--
--   ATD01: ordem e cursor das cinco ordenações, nos dois sentidos, com
--     chaves nulas (prazo e prioridade): a página de 2 em 2 junta é a lista
--     inteira, a lista inteira é a da referência do dono e o desc é o
--     inverso exato; o resumo conta o que a fila mostra;
--   ATD02: outro grupo (fila, registro, atividade e assumir não veem nada);
--   ATD02b: perfil de demonstração isolado e incidente sensível (a RLS da
--     pessoa decide, as leituras são invoker);
--   ATD02c: quem lê o tipo inteiro (`ler_todos`) não abre a fila de um grupo
--     de que não é membro, embora a RLS deixe ler as linhas;
--   ATD02d: a sessão sem papel de atendimento recebe 42501 nas quatro;
--   ATD03: ordem, sentido, filtros, cursor e limite fora da forma, 22023;
--   ATD04: o agente que é só o solicitante lê a atividade pública, sem nota
--     privada nem evento interno; ATD04c: a nota excluída ou oculta sai sem
--     o corpo;
--   ATD05: o registro de quem não lê o interno sai cortado;
--   ATD06: dois agentes assumem ao mesmo tempo por duas conexões do dblink:
--     a segunda espera a linha e recebe `ja_assumido` com o primeiro;
--   ATD07: o membro do grupo pai, que atende o subgrupo, não assume (42501);
--     ATD07b: sem grupo, 22023; ATD07c: encerrado, 23514; ATD07d: o sinal
--     `pode_assumir` do registro;
--   ATD08: classificar (versão, tipo, encerrado, título, categoria, serviço,
--     nada mudou, nulo apaga); ATD08b: categoria sensível, 22023;
--   ATD09: as seis funções são invoker e só `authenticated` as executa;
--   ATD11: a categoria sensível não entra por update direto em registro que
--     não é sensível, nem pelo dono (20261226200200, R0231-04);
--   ATD12: as seis funções recusam a sessão em aal1 com o segundo fator
--     exigido (R0231-05);
--   ATD13: na fila, quem lê sem o interno não recebe prioridade nem entra no
--     filtro de SLA (R0231-05);
--   ATD10: a fila e o resumo com 200 registros num grupo custam até 5 e 3
--     passadas de pode_ler_interno nas mesmas linhas (tempos na observação).
-- Provas (qa/banco/provar-regressao.sh): 104 e 105 (definer), 106 (ordem),
-- 115 e 116 (assumir), 117 (grupo), 118 (versão), 119 (sensível), 120
-- (corte), 121 (corpo), 122 (fila do grupo), 123 (guarda), 124 (categoria
-- sensível), 125 (segundo fator), 126 (prioridade) e 127 (filtro de SLA).
-- =====================================================================

reset role;
select set_config('request.jwt.claims', '', false);
create extension if not exists dblink;

create function pg_temp.atd_id(p_n int) returns uuid language sql immutable as $$
  select ('c2400000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
-- 1 Rafaela (agente, A), 2 Débora (agente, A), 3 Otávio (agente, B),
-- 4 Joana (coordenadora, P, pai de F), 5 Carla (sem papel),
-- 6 Luís (agente, L, que lê todo incidente), 7 Demo (agente, A, isolada),
-- 8 Bruno (agente, B, solicitante do a5).
insert into public.lotes_demo (id, descricao, estado) values (pg_temp.atd_id(900), 'Lote ATD', 'ativo');
insert into auth.users (id, email)
select pg_temp.atd_id(n), teste.em('atd' || n) from generate_series(1, 8) n;
insert into public.perfis (id, nome, email)
select pg_temp.atd_id(n),
       (array['Rafaela Costa', 'Débora Martins', 'Otávio Lima', 'Joana Prado', 'Carla Mendes', 'Luís Souza',
              'Demo ATD', 'Bruno Alves'])[n],
       teste.em('atd' || n)
  from generate_series(1, 8) n;
update public.perfis set lote_demo_id = pg_temp.atd_id(900) where id = pg_temp.atd_id(7);
insert into public.papeis_usuario (usuario_id, papel)
select pg_temp.atd_id(n), case n when 4 then 'coordenador' else 'agente' end
  from unnest(array[1, 2, 3, 4, 6, 7, 8]) n;

insert into public.grupos (nome) values ('ATD A'), ('ATD B'), ('ATD P'), ('ATD L'), ('ATD R'), ('ATD carga');
insert into public.grupos (nome, pai_id, visivel_para_grupo_pai)
select 'ATD F', id, true from public.grupos where nome = 'ATD P';
select set_config('atd.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('a', 'ATD A'), ('b', 'ATD B'), ('p', 'ATD P'), ('l', 'ATD L'), ('r', 'ATD R'), ('f', 'ATD F'),
               ('carga', 'ATD carga')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
  (current_setting('atd.g_a')::bigint, pg_temp.atd_id(1), false),
  (current_setting('atd.g_a')::bigint, pg_temp.atd_id(2), false),
  (current_setting('atd.g_a')::bigint, pg_temp.atd_id(7), false),
  (current_setting('atd.g_b')::bigint, pg_temp.atd_id(3), false),
  (current_setting('atd.g_b')::bigint, pg_temp.atd_id(8), false),
  (current_setting('atd.g_p')::bigint, pg_temp.atd_id(4), true),
  (current_setting('atd.g_l')::bigint, pg_temp.atd_id(6), false);
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('atd.g_l')::bigint, 'incidente', 'ler_todos')
on conflict (grupo_id, tipo) do update set nivel = excluded.nivel;

-- Incidentes do grupo A (a1 a a6, a6 cancelado), do subgrupo F (f1 comum,
-- f2 sensível) e a ITASK sem grupo do a1.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, prioridade, solicitante_id,
                            grupo_atribuido_id, criado_em)
values
  ('incidente', 'novo', 'ATD a1', 'Impressora parada', 'medio', 'media', 'P3', pg_temp.atd_id(5),
   current_setting('atd.g_a')::bigint, now() - interval '60 minutes'),
  ('incidente', 'novo', 'ATD a2', 'Sem rede no andar', 'alto', 'alta', 'P1', pg_temp.atd_id(5),
   current_setting('atd.g_a')::bigint, now() - interval '50 minutes'),
  ('incidente', 'novo', 'ATD a3', 'Lentidão no sistema', 'alto', 'media', 'P2', pg_temp.atd_id(5),
   current_setting('atd.g_a')::bigint, now() - interval '40 minutes'),
  ('incidente', 'novo', 'ATD a4', 'Mouse quebrado', 'baixo', 'baixa', 'P4', pg_temp.atd_id(5),
   current_setting('atd.g_a')::bigint, now() - interval '30 minutes'),
  ('incidente', 'novo', 'ATD a5', 'Monitor piscando', 'medio', 'media', 'P3', pg_temp.atd_id(8),
   current_setting('atd.g_a')::bigint, now() - interval '20 minutes'),
  ('incidente', 'novo', 'ATD a6', 'Teclado travado', 'medio', 'media', 'P3', pg_temp.atd_id(5),
   current_setting('atd.g_a')::bigint, now() - interval '10 minutes'),
  ('incidente', 'novo', 'ATD f1', 'Cadeira quebrada', 'baixo', 'baixa', 'P4', pg_temp.atd_id(5),
   current_setting('atd.g_f')::bigint, now() - interval '9 minutes');
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, sensivel,
                            grupo_restrito_id)
values ('incidente', 'novo', 'ATD f2', 'Denúncia', 'P2', pg_temp.atd_id(5), current_setting('atd.g_f')::bigint, true,
        current_setting('atd.g_r')::bigint);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'ATD %';
commit;
select set_config('atd.' || lower(split_part(titulo, ' ', 2)), id::text, false)
  from public.tarefas where titulo like 'ATD %';
select set_config('atd.n_' || lower(split_part(titulo, ' ', 2)), numero, false)
  from public.tarefas where titulo like 'ATD %';
update public.tarefas set estado = 'cancelado' where id = current_setting('atd.a6')::bigint;
insert into public.tarefas (tipo, pai_id, estado, titulo)
values ('tarefa_incidente', current_setting('atd.a1')::bigint, 'aberta', 'ATD t1 sem grupo');
select set_config('atd.t1', (select id::text from public.tarefas where titulo = 'ATD t1 sem grupo'), false);

-- Relógios fixos: o a1 vence em 2 horas, o a2 em 30 minutos (na próxima
-- hora), o a3 venceu, o a5 está pausado; a4 e a6 sem relógio em curso.
insert into public.calendarios (nome, vinte_quatro_sete) values ('ATD 24x7', true);
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id)
select 'ATD resolução', 'incidente', 'pedido', 'resolucao', 240, id from public.calendarios where nome = 'ATD 24x7';
delete from public.relogios_sla where tarefa_id in (select id from public.tarefas where titulo like 'ATD %');
insert into public.relogios_sla (tarefa_id, definicao_sla_id, estado, prazo_em, pausado_desde, meta_minutos,
                                 ultimo_alerta_percentual)
select current_setting('atd.' || x.k)::bigint, d.id, x.estado, now() + x.prazo, x.pausado, 240, x.alerta
  from (values ('a1', 'em_curso', interval '2 hours', null::timestamptz, 50),
               ('a2', 'em_curso', interval '30 minutes', null, 75),
               ('a3', 'em_curso', interval '-10 minutes', null, 100),
               ('a5', 'pausado', interval '3 hours', now() - interval '5 minutes', 0)) x (k, estado, prazo, pausado, alerta),
       public.definicoes_sla d
 where d.nome = 'ATD resolução';

-- Notas do a5: pública, privada, pública excluída e pública oculta.
insert into public.notas_publicas (tarefa_id, autor_id, corpo)
values (current_setting('atd.a5')::bigint, pg_temp.atd_id(1), 'Estamos olhando o monitor.');
insert into public.notas_privadas (tarefa_id, autor_id, corpo)
values (current_setting('atd.a5')::bigint, pg_temp.atd_id(1), 'Segredo interno ATD.');
insert into public.notas_publicas (tarefa_id, autor_id, corpo, excluida_em)
values (current_setting('atd.a5')::bigint, pg_temp.atd_id(1), 'Texto excluído ATD.', now());
insert into public.notas_publicas (tarefa_id, autor_id, corpo, oculta_em, oculta_por, motivo_ocultar)
values (current_setting('atd.a5')::bigint, pg_temp.atd_id(1), 'Texto oculto ATD.', now(), pg_temp.atd_id(1), 'Dado pessoal');

-- Categorias e serviços para classificar.
insert into public.categorias_registro (tipo, nome) values ('incidente', 'ATD Hardware'), ('problema', 'ATD Problema');
insert into public.categorias_registro (tipo, nome, ativo) values ('incidente', 'ATD Inativa', false);
insert into public.categorias_registro (tipo, nome, sensivel, grupo_restrito_id)
values ('incidente', 'ATD Sensível', true, current_setting('atd.g_r')::bigint);
insert into public.servicos (nome) values ('ATD E-mail');
insert into public.servicos (nome, ativo) values ('ATD Desligado', false);
select set_config('atd.c_' || x.k, (select id::text from public.categorias_registro where nome = x.n), false)
  from (values ('hw', 'ATD Hardware'), ('prb', 'ATD Problema'), ('inativa', 'ATD Inativa'),
               ('sens', 'ATD Sensível')) x (k, n);
select set_config('atd.s_' || x.k, (select id::text from public.servicos where nome = x.n), false)
  from (values ('email', 'ATD E-mail'), ('off', 'ATD Desligado')) x (k, n);

-- Auxiliares do ensaio, no schema teste (pg_temp não é visível para
-- authenticated), invoker: rodam com a sessão de quem chama.
create function teste.atd_fila(p_fila text, p_grupo bigint, p_ordem text, p_sentido text, p_limite int,
                               p_cursor jsonb default null, p_filtros jsonb default '{"estado": "todos"}')
returns jsonb language sql as $$
  select public.ler_fila_do_atendimento(p_fila, p_grupo, p_filtros, p_ordem, p_sentido, p_cursor, p_limite);
$$;
-- Os números da fila inteira, de 2 em 2 pelo cursor.
create function teste.atd_paginas(p_ordem text, p_sentido text) returns text[] language plpgsql as $$
declare
  v_cursor jsonb;
  v jsonb;
  v_numeros text[] := '{}';
  v_voltas int := 0;
begin
  loop
    v := public.ler_fila_do_atendimento('do_meu_grupo', null, '{"estado": "todos"}', p_ordem, p_sentido, v_cursor, 2);
    v_numeros := v_numeros || array(select l ->> 'numero' from jsonb_array_elements(v -> 'linhas') l);
    v_cursor := v -> 'cursor';
    v_voltas := v_voltas + 1;
    exit when v_cursor is null or jsonb_typeof(v_cursor) = 'null' or v_voltas > 20;
  end loop;
  return v_numeros;
end $$;
create function teste.atd_numeros(p jsonb) returns text[] language sql as $$
  select coalesce(array(select l ->> 'numero' from jsonb_array_elements(p -> 'linhas') l), '{}');
$$;
grant execute on all functions in schema teste to public;

-- A referência do dono: os registros do grupo A, com a chave de cada ordem
-- montada sem o texto da RPC.
create temp table atd_ref as
  select t.id, t.numero, t.estado, t.prioridade, t.criado_em, t.atualizado_em,
         (select r.prazo_em from public.relogios_sla r where r.tarefa_id = t.id and r.estado = 'em_curso') as prazo
    from public.tarefas t
   where t.grupo_atribuido_id = current_setting('atd.g_a')::bigint;
create function pg_temp.atd_ordem_ref(p_ordem text) returns text[] language sql as $$
  select array_agg(numero order by
           case when p_ordem = 'prazo' then coalesce(prazo, 'infinity') end,
           case when p_ordem in ('prazo', 'prioridade') then coalesce(prioridade, 'P9') end collate "C",
           case when p_ordem = 'prioridade' then coalesce(prazo, 'infinity') end,
           case when p_ordem = 'numero' then numero end collate "C",
           case when p_ordem = 'estado' then estado end collate "C",
           case when p_ordem = 'atualizado' then atualizado_em end,
           case when p_ordem in ('prazo', 'prioridade', 'estado') then criado_em end,
           id)
    from atd_ref;
$$;
create function pg_temp.atd_inverso(p text[]) returns text[] language sql as $$
  select array_agg(x order by n desc) from unnest(p) with ordinality u (x, n);
$$;

-- ---------------------------------------------------------------------
-- ATD01: ordem, cursor e resumo (como a Rafaela, do grupo A)
-- ---------------------------------------------------------------------
select teste.ok('ATD01z a referência tem os seis registros do grupo A', (select count(*) from atd_ref) = 6);
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
create temp table atd_ordens as
  select o, s,
         teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, o, s, 100)) as inteira,
         teste.atd_paginas(o, s) as paginada
    from unnest(array['prazo', 'prioridade', 'numero', 'atualizado', 'estado']) o,
         unnest(array['asc', 'desc']) s;
select set_config('atd.fila_a1', teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100)::text, false);
select set_config('atd.resumo1', public.resumo_do_atendimento()::text, false);
reset role;
select teste.ok('ATD01a ' || o || ' ' || s || ': a fila de 2 em 2 é a fila inteira', paginada = inteira,
                array_to_string(paginada, ',') || ' | ' || array_to_string(inteira, ','))
  from atd_ordens;
select teste.ok('ATD01b ' || o || ' asc: a ordem é a da referência', inteira = pg_temp.atd_ordem_ref(o),
                array_to_string(inteira, ',') || ' | ' || array_to_string(pg_temp.atd_ordem_ref(o), ','))
  from atd_ordens where s = 'asc';
select teste.ok('ATD01g ' || o || ' desc: o inverso exato do asc',
                inteira = pg_temp.atd_inverso((select x.inteira from atd_ordens x where x.o = a.o and x.s = 'asc')))
  from atd_ordens a where s = 'desc';
select teste.ok('ATD01c prazo asc: o que vence primeiro antes, o sem prazo no fim',
  (select inteira[1] = current_setting('atd.n_a3') and inteira[2] = current_setting('atd.n_a2')
          and inteira[3] = current_setting('atd.n_a1')
     from atd_ordens where o = 'prazo' and s = 'asc'));
select teste.ok('ATD01d o total e as chaves da linha',
  (select (v ->> 'total')::int = 6 and not (v ->> 'total_limitado')::boolean and not (v ->> 'fora_do_grupo')::boolean
          and jsonb_typeof(v -> 'cursor') = 'null'
          and (select l ->> 'prioridade' = 'P2' and (l ->> 'pode_ler_interno')::boolean and l ->> 'grupo_nome' = 'ATD A'
                      and l -> 'relogio' ->> 'estado' = 'em_curso'
                 from jsonb_array_elements(v -> 'linhas') l where l ->> 'numero' = current_setting('atd.n_a3'))
     from (select current_setting('atd.fila_a1')::jsonb as v) x), current_setting('atd.fila_a1'));
select teste.ok('ATD01e o resumo conta a fila (5 abertos, 5 sem responsável, 1 vence na hora, 1 violado)',
  (select (v ->> 'do_meu_grupo')::int = 5 and (v ->> 'sem_responsavel')::int = 5 and (v ->> 'atribuidos_a_mim')::int = 0
          and (v ->> 'minhas_tarefas')::int = 0 and (v ->> 'vencem_na_proxima_hora')::int = 1
          and (v ->> 'sla_violado')::int = 1
     from (select current_setting('atd.resumo1')::jsonb as v) x), current_setting('atd.resumo1'));

-- Filtros: SLA, prioridade e estado.
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select set_config('atd.f_sla', array_to_string(teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, 'numero', 'asc', 100,
  null, '{"sla": ["violado", "em_risco"]}')), ','), false);
select set_config('atd.f_prio', array_to_string(teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, 'numero', 'asc', 100,
  null, '{"prioridades": ["P1", "P2"], "estado": "todos"}')), ','), false);
select set_config('atd.f_enc', array_to_string(teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, 'numero', 'asc', 100,
  null, '{"estado": "encerrados"}')), ','), false);
reset role;
select teste.ok('ATD01f filtros de SLA, prioridade e estado',
  current_setting('atd.f_sla') = (select string_agg(n, ',' order by n collate "C")
                                    from unnest(array[current_setting('atd.n_a2'), current_setting('atd.n_a3')]) n)
  and current_setting('atd.f_prio') = (select string_agg(n, ',' order by n collate "C")
                                         from unnest(array[current_setting('atd.n_a2'), current_setting('atd.n_a3')]) n)
  and current_setting('atd.f_enc') = current_setting('atd.n_a6'),
  current_setting('atd.f_sla') || ' | ' || current_setting('atd.f_prio') || ' | ' || current_setting('atd.f_enc'));

-- ---------------------------------------------------------------------
-- ATD02: outro grupo; ATD02b: demonstração e sensível; ATD02c: ler_todos
-- ---------------------------------------------------------------------
select teste.como(pg_temp.atd_id(3)::text, 'aal2');
set role authenticated;
select teste.ok('ATD02a quem é do grupo B não abre a fila do grupo A',
  (teste.atd_fila('grupo', current_setting('atd.g_a')::bigint, 'prazo', 'asc', 50) ->> 'fora_do_grupo')::boolean);
select teste.ok('ATD02g o registro do grupo A é nulo para o grupo B',
  public.ler_registro_do_atendimento(current_setting('atd.n_a1')) is null);
select teste.ok('ATD02h a atividade do grupo A é nula para o grupo B',
  public.ler_atividade_do_registro(current_setting('atd.a1')::bigint, 'tudo', null, 20) is null);
select teste.ok('ATD02i nenhum registro do grupo A na fila do grupo B',
  not exists (select 1 from jsonb_array_elements(teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100) -> 'linhas') l
               where (l ->> 'grupo_id')::bigint = current_setting('atd.g_a')::bigint));
select teste.erro('ATD02e assumir do grupo A pelo grupo B',
  format('select public.assumir_registro(%s)', current_setting('atd.a1')), 'P0002');
reset role;

select teste.como(pg_temp.atd_id(7)::text, 'aal2');
set role authenticated;
select teste.ok('ATD02b o perfil isolado do grupo A não vê os registros de fora do lote',
  (teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100) ->> 'total')::int = 0
  and public.ler_registro_do_atendimento(current_setting('atd.n_a1')) is null
  and public.ler_atividade_do_registro(current_setting('atd.a5')::bigint, 'tudo', null, 50) is null
  and (public.resumo_do_atendimento() ->> 'do_meu_grupo')::int = 0);
reset role;
select teste.como(pg_temp.atd_id(4)::text, 'aal2');
set role authenticated;
select teste.ok('ATD02s a coordenadora do grupo pai lê o subgrupo, sem o incidente sensível',
  (select current_setting('atd.n_f1') = any (teste.atd_numeros(v)) and not current_setting('atd.n_f2') = any (teste.atd_numeros(v))
     from (select teste.atd_fila('grupo', current_setting('atd.g_f')::bigint, 'prazo', 'asc', 100) as v) x)
  and public.ler_registro_do_atendimento(current_setting('atd.n_f2')) is null);
reset role;

select teste.como(pg_temp.atd_id(6)::text, 'aal2');
set role authenticated;
select teste.ok('ATD02k quem lê todo incidente vê as linhas do grupo A pela RLS',
  (select count(*) from public.tarefas t where t.grupo_atribuido_id = current_setting('atd.g_a')::bigint) > 0);
select teste.ok('ATD02c a fila do grupo A diz fora do grupo, sem linhas',
  (select (v ->> 'fora_do_grupo')::boolean and jsonb_array_length(v -> 'linhas') = 0 and (v ->> 'total')::int = 0
     from (select teste.atd_fila('grupo', current_setting('atd.g_a')::bigint, 'prazo', 'asc', 50) as v) x));
reset role;

select teste.como(pg_temp.atd_id(5)::text, 'aal2');
set role authenticated;
select teste.erro('ATD02d sem papel de atendimento',
  $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', null, 10)$q$, '42501');
select teste.erro('ATD02m sem papel de atendimento', 'select public.resumo_do_atendimento()', '42501');
select teste.erro('ATD02n sem papel de atendimento',
  format('select public.ler_registro_do_atendimento(%L)', current_setting('atd.n_a1')), '42501');
select teste.erro('ATD02o sem papel de atendimento',
  format($q$select public.ler_atividade_do_registro(%s, 'tudo', null, 10)$q$, current_setting('atd.a1')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
set role authenticated;
select teste.erro('ATD02p sem sessão', 'select public.resumo_do_atendimento()', '42501');
reset role;

-- ---------------------------------------------------------------------
-- ATD03: parâmetros fora da forma
-- ---------------------------------------------------------------------
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select teste.erro('ATD03' || x.k, x.sql, '22023')
  from (values
    ('a ordem fora da lista', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'titulo; drop', 'asc', null, 10)$q$),
    ('b ordem nula', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', null, 'asc', null, 10)$q$),
    ('c sentido', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'cima', null, 10)$q$),
    ('d limite zero', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', null, 0)$q$),
    ('e limite 101', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', null, 101)$q$),
    ('f fila', $q$select public.ler_fila_do_atendimento('todas', null, '{}', 'prazo', 'asc', null, 10)$q$),
    ('g grupo fora da fila de grupo', $q$select public.ler_fila_do_atendimento('do_meu_grupo', 1, '{}', 'prazo', 'asc', null, 10)$q$),
    ('h fila de grupo sem grupo', $q$select public.ler_fila_do_atendimento('grupo', null, '{}', 'prazo', 'asc', null, 10)$q$),
    ('i chave de filtro', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{"foo": 1}', 'prazo', 'asc', null, 10)$q$),
    ('j tipo', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{"tipos": ["artigo"]}', 'prazo', 'asc', null, 10)$q$),
    ('k estado', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{"estado": "x"}', 'prazo', 'asc', null, 10)$q$),
    ('l prioridade', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{"prioridades": ["P0"]}', 'prazo', 'asc', null, 10)$q$),
    ('m sla', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{"sla": ["x"]}', 'prazo', 'asc', null, 10)$q$),
    ('n cursor curto', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', '["a"]', 10)$q$),
    ('o cursor com número', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', '["a", "b", "c", 1]', 10)$q$),
    ('p cursor longo', format($q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', %L, 10)$q$,
                              jsonb_build_array(repeat('x', 65), 'b', 'c', 'd')::text)),
    ('q filtros fora de objeto', $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '[]', 'prazo', 'asc', null, 10)$q$),
    ('r atividade filtro', $q$select public.ler_atividade_do_registro(1, 'tudo; x', null, 10)$q$),
    ('s atividade limite', $q$select public.ler_atividade_do_registro(1, 'tudo', null, 51)$q$),
    ('t atividade cursor', $q$select public.ler_atividade_do_registro(1, 'tudo', '["a", "b"]', 10)$q$)
  ) x (k, sql);
select teste.ok('ATD03u número fora da forma devolve nulo, sem erro',
  public.ler_registro_do_atendimento('inc0000001') is null and public.ler_registro_do_atendimento('X') is null);
reset role;

-- ---------------------------------------------------------------------
-- ATD04 e ATD05: quem é só o solicitante
-- ---------------------------------------------------------------------
select teste.como(pg_temp.atd_id(8)::text, 'aal2');
set role authenticated;
select set_config('atd.ativ8', public.ler_atividade_do_registro(current_setting('atd.a5')::bigint, 'tudo', null, 50)::text, false);
select set_config('atd.reg8', public.ler_registro_do_atendimento(current_setting('atd.n_a5'))::text, false);
reset role;
select teste.ok('ATD04a o solicitante lê a nota pública',
  exists (select 1 from jsonb_array_elements(current_setting('atd.ativ8')::jsonb -> 'itens') i
           where i ->> 'tipo' = 'nota_publica' and i ->> 'corpo' = 'Estamos olhando o monitor.'),
  current_setting('atd.ativ8'));
select teste.ok('ATD04b sem nota privada nem o texto dela',
  not exists (select 1 from jsonb_array_elements(current_setting('atd.ativ8')::jsonb -> 'itens') i
               where i ->> 'tipo' = 'nota_privada')
  and position('Segredo interno' in current_setting('atd.ativ8')) = 0);
select teste.ok('ATD05a o registro sai cortado, com as chaves da identificação',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('atd.reg8')::jsonb) k)
    = array['eh_solicitante', 'estado', 'id', 'numero', 'pode_ler_interno', 'tipo', 'titulo']
  and not (current_setting('atd.reg8')::jsonb ->> 'pode_ler_interno')::boolean
  and (current_setting('atd.reg8')::jsonb ->> 'eh_solicitante')::boolean,
  current_setting('atd.reg8'));

select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select set_config('atd.ativ1', public.ler_atividade_do_registro(current_setting('atd.a5')::bigint, 'notas', null, 50)::text, false);
select set_config('atd.reg1', public.ler_registro_do_atendimento(current_setting('atd.n_a5'))::text, false);
reset role;
select teste.ok('ATD04c a nota excluída e a oculta saem sem o corpo',
  (select count(*) = 2 and bool_and(i -> 'corpo' = 'null'::jsonb)
     from jsonb_array_elements(current_setting('atd.ativ1')::jsonb -> 'itens') i
    where i ->> 'excluida_em' is not null or i ->> 'oculta_em' is not null)
  and position('Texto excluído' in current_setting('atd.ativ1')) = 0
  and position('Texto oculto' in current_setting('atd.ativ1')) = 0,
  current_setting('atd.ativ1'));
select teste.ok('ATD04d quem atende lê a nota privada no filtro de notas, sem eventos',
  exists (select 1 from jsonb_array_elements(current_setting('atd.ativ1')::jsonb -> 'itens') i where i ->> 'tipo' = 'nota_privada')
  and not exists (select 1 from jsonb_array_elements(current_setting('atd.ativ1')::jsonb -> 'itens') i where i ->> 'tipo' = 'evento'));
select teste.ok('ATD05b quem atende lê o registro inteiro',
  (current_setting('atd.reg1')::jsonb ->> 'pode_ler_interno')::boolean
  and current_setting('atd.reg1')::jsonb ->> 'prioridade' = 'P3'
  and jsonb_array_length(current_setting('atd.reg1')::jsonb -> 'relogios') = 1);

-- Paginação da atividade de 1 em 1: os mesmos itens da lista inteira.
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
do $$
declare
  v jsonb;
  v_antes jsonb;
  v_ids text[] := '{}';
  v_inteira text[];
  v_voltas int := 0;
begin
  v_inteira := array(select (i ->> 'tipo') || (i ->> 'id')
                       from jsonb_array_elements(public.ler_atividade_do_registro(current_setting('atd.a5')::bigint, 'tudo', null, 50) -> 'itens') i);
  loop
    v := public.ler_atividade_do_registro(current_setting('atd.a5')::bigint, 'tudo', v_antes, 1);
    v_ids := v_ids || array(select (i ->> 'tipo') || (i ->> 'id') from jsonb_array_elements(v -> 'itens') i);
    v_antes := v -> 'cursor';
    v_voltas := v_voltas + 1;
    exit when v_antes is null or jsonb_typeof(v_antes) = 'null' or v_voltas > 50;
  end loop;
  perform teste.ok('ATD04e a atividade de 1 em 1 é a lista inteira', v_ids = v_inteira and cardinality(v_inteira) >= 4,
                   array_to_string(v_ids, ',') || ' | ' || array_to_string(v_inteira, ','));
end $$;
reset role;

-- ---------------------------------------------------------------------
-- ATD06: corrida do assumir por duas conexões
-- ---------------------------------------------------------------------
select set_config('atd.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect(c, current_setting('atd.conexao')) from unnest(array['atd_c1', 'atd_c2']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['atd_c1', 'atd_c2']) c;
select set_config('atd.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false)
  from unnest(array['atd_c1', 'atd_c2']) c;
select dblink_exec('atd_c1', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.atd_id(1)));
select dblink_exec('atd_c2', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.atd_id(2)));
select dblink_exec(c, 'set role authenticated') from unnest(array['atd_c1', 'atd_c2']) c;

create function pg_temp.atd_espera() returns text language plpgsql as $$
declare
  v_pid int := current_setting('atd.pid_atd_c2')::int;
  v_bloq int := current_setting('atd.pid_atd_c1')::int;
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
  v_evento text;
begin
  loop
    perform pg_stat_clear_snapshot();
    select a.wait_event into v_evento from pg_stat_activity a where a.pid = v_pid and a.wait_event_type = 'Lock';
    if v_evento is not null then
      return v_evento || case when v_bloq = any (pg_blocking_pids(v_pid)) then '' else ' por outra' end;
    end if;
    if dblink_is_busy('atd_c2') = 0 then
      return 'livre';
    end if;
    if clock_timestamp() > v_ate then
      return 'ocupada';
    end if;
    perform pg_sleep(0.01);
  end loop;
end $$;

select dblink_exec('atd_c1', 'begin');
select set_config('atd.r1', (select r from dblink('atd_c1',
  format('select public.assumir_registro(%s)::text', current_setting('atd.a2'))) as t (r text)), false);
select dblink_exec('atd_c2', 'begin');
select dblink_send_query('atd_c2', format('select public.assumir_registro(%s)::text', current_setting('atd.a2')));
select set_config('atd.espera', pg_temp.atd_espera(), false);
select dblink_exec('atd_c1', 'commit');
select set_config('atd.r2', coalesce((select r from dblink_get_result('atd_c2', false) as t (r text)),
                                     'erro: ' || dblink_error_message('atd_c2')), false);
select 1 from dblink_get_result('atd_c2', false) as t (r text);
select dblink_exec('atd_c2', 'commit');
select dblink_disconnect(c) from unnest(array['atd_c1', 'atd_c2']) c;

select teste.ok('ATD06a a primeira assume', current_setting('atd.r1')::jsonb ->> 'resultado' = 'assumido'
  and current_setting('atd.r1')::jsonb ->> 'estado' = 'em_atendimento', current_setting('atd.r1'));
select teste.ok('ATD06b a segunda espera a linha da primeira', current_setting('atd.espera') in ('transactionid', 'tuple'),
  current_setting('atd.espera'));
select teste.ok('ATD06c a segunda recebe ja_assumido com a primeira',
  current_setting('atd.r2') like '{%'
  and current_setting('atd.r2')::jsonb ->> 'resultado' = 'ja_assumido'
  and (current_setting('atd.r2')::jsonb ->> 'responsavel_id')::uuid = pg_temp.atd_id(1)
  and current_setting('atd.r2')::jsonb ->> 'responsavel_nome' = 'Rafaela Costa', current_setting('atd.r2'));
select teste.ok('ATD06d o responsável gravado é a primeira, em atendimento',
  (select responsavel_id = pg_temp.atd_id(1) and estado = 'em_atendimento'
     from public.tarefas where id = current_setting('atd.a2')::bigint));

-- ---------------------------------------------------------------------
-- ATD07: quem assume
-- ---------------------------------------------------------------------
select teste.como(pg_temp.atd_id(4)::text, 'aal2');
set role authenticated;
select teste.ok('ATD07z a coordenadora do grupo pai atende o subgrupo',
  privado.pode_atender_tarefa(current_setting('atd.f1')::bigint));
select teste.erro('ATD07a o membro do grupo pai não assume',
  format('select public.assumir_registro(%s)', current_setting('atd.f1')), '42501');
select teste.ok('ATD07g o sinal pode_assumir é falso para o grupo pai',
  not (public.ler_registro_do_atendimento(current_setting('atd.n_f1')) ->> 'pode_assumir')::boolean);
reset role;
select teste.ok('ATD07h o incidente do subgrupo continua sem responsável',
  (select responsavel_id is null from public.tarefas where id = current_setting('atd.f1')::bigint));

select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select teste.ok('ATD07y a ITASK sem grupo é atendida pelo grupo do pai',
  privado.pode_atender_tarefa(current_setting('atd.t1')::bigint));
select teste.erro('ATD07b sem grupo', format('select public.assumir_registro(%s)', current_setting('atd.t1')), '22023');
select teste.erro('ATD07c encerrado', format('select public.assumir_registro(%s)', current_setting('atd.a6')), '23514');
select teste.ok('ATD07d o sinal pode_assumir: sem responsável sim; assumido não',
  (public.ler_registro_do_atendimento(current_setting('atd.n_a1')) ->> 'pode_assumir')::boolean
  and not (public.ler_registro_do_atendimento(current_setting('atd.n_a2')) ->> 'pode_assumir')::boolean
  and not (public.ler_registro_do_atendimento(current_setting('atd.n_a6')) ->> 'pode_assumir')::boolean);
select teste.ok('ATD07e assumir o que já é seu não muda nada',
  public.assumir_registro(current_setting('atd.a2')::bigint) ->> 'resultado' = 'ja_responsavel');
reset role;
select teste.ok('ATD07f o assumir gravou o evento de atribuição',
  exists (select 1 from public.eventos_atividade e
           where e.tarefa_id = current_setting('atd.a2')::bigint and e.tipo_evento in ('atribuido', 'estado_alterado')));

-- ---------------------------------------------------------------------
-- ATD08: classificar
-- ---------------------------------------------------------------------
select set_config('atd.v_a1', (select versao::text from public.tarefas where id = current_setting('atd.a1')::bigint), false);
create function teste.atd_classificar(p_id text, p_versao text, p_titulo text, p_descricao text, p_categoria text,
                                      p_servico text, p_sistemas text) returns text language sql as $$
  select format('select public.classificar_registro(%s, %s, %L, %L, %s, %s, %L)', p_id, p_versao, p_titulo, p_descricao,
                coalesce(p_categoria, 'null'), coalesce(p_servico, 'null'), p_sistemas);
$$;
grant execute on function teste.atd_classificar(text, text, text, text, text, text, text) to public;
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select teste.erro('ATD08a versão velha', teste.atd_classificar(current_setting('atd.a1'), (current_setting('atd.v_a1')::int - 1)::text,
  'ATD a1', 'Impressora parada', current_setting('atd.c_hw'), null, null), '40001');
select teste.erro('ATD08j só incidente', teste.atd_classificar(current_setting('atd.t1'), '1', 'ATD t1', null, null, null, null), '22023');
select teste.erro('ATD08c título vazio', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  '   ', 'Impressora parada', null, null, null), '22023');
select teste.erro('ATD08d categoria inativa', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1', 'Impressora parada', current_setting('atd.c_inativa'), null, null), '22023');
select teste.erro('ATD08e categoria de outro tipo', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1', 'Impressora parada', current_setting('atd.c_prb'), null, null), '22023');
select teste.erro('ATD08f serviço desligado', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1', 'Impressora parada', null, current_setting('atd.s_off'), null), '22023');
select teste.erro('ATD08g nada mudou', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1', 'Impressora parada', null, null, null), '22023');
select teste.erro('ATD08b categoria sensível', teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1', 'Impressora parada', current_setting('atd.c_sens'), null, null), '22023');
select teste.erro('ATD08h encerrado', teste.atd_classificar(current_setting('atd.a6'),
  (select versao::text from public.tarefas where id = current_setting('atd.a6')::bigint),
  'ATD a6', 'Teclado travado', current_setting('atd.c_hw'), null, null), '23514');
select set_config('atd.cl1', teste.estado(teste.atd_classificar(current_setting('atd.a1'), current_setting('atd.v_a1'),
  'ATD a1 impressora', null, current_setting('atd.c_hw'), current_setting('atd.s_email'), '  SAP  ')), false);
reset role;
select teste.ok('ATD08i classificar grava, apaga a descrição nula e sobe a versão',
  current_setting('atd.cl1') = 'ok'
  and (select titulo = 'ATD a1 impressora' and descricao is null and categoria_id = current_setting('atd.c_hw')::bigint
              and servico_id = current_setting('atd.s_email')::bigint and sistemas_afetados = 'SAP'
              and versao = current_setting('atd.v_a1')::int + 1
         from public.tarefas where id = current_setting('atd.a1')::bigint), current_setting('atd.cl1'));
select teste.ok('ATD08k a categoria sensível não ficou gravada',
  not exists (select 1 from public.tarefas where categoria_id = current_setting('atd.c_sens')::bigint));

-- ---------------------------------------------------------------------
-- ATD11: categoria sensível pelo update direto (R0231-04)
-- ---------------------------------------------------------------------
-- O ataque que passasse mudaria o estado: vai num do com raise no fim.
create function teste.atd_patch(p_id text, p_categoria text) returns text language sql as $fn$
  select format($f$do $x$ begin update public.tarefas set categoria_id = %s where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$f$, p_categoria, p_id);
$fn$;
grant execute on function teste.atd_patch(text, text) to public;
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select teste.erro('ATD11a o PATCH da atendente com categoria sensível é recusado',
  teste.atd_patch(current_setting('atd.a1'), current_setting('atd.c_sens')), '23514');
select teste.erro('ATD11b o mesmo PATCH sem categoria grava (controle)',
  teste.atd_patch(current_setting('atd.a1'), 'null'), 'P0001');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('ATD11c nem o dono grava categoria sensível em registro comum',
  teste.atd_patch(current_setting('atd.a1'), current_setting('atd.c_sens')), '23514');
select teste.erro('ATD11d o registro sensível recebe a categoria sensível',
  teste.atd_patch(current_setting('atd.f2'), current_setting('atd.c_sens')), 'P0001');

-- ---------------------------------------------------------------------
-- ATD12: segundo fator em cada uma das seis funções (R0231-05)
-- ---------------------------------------------------------------------
select set_config('atd.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = array['agente'];
select teste.como(pg_temp.atd_id(1)::text, 'aal1');
set role authenticated;
select teste.erro('ATD12a fila em aal1',
  $q$select public.ler_fila_do_atendimento('do_meu_grupo', null, '{}', 'prazo', 'asc', null, 10)$q$, '42501');
select teste.erro('ATD12b resumo em aal1', 'select public.resumo_do_atendimento()', '42501');
select teste.erro('ATD12c registro em aal1',
  format('select public.ler_registro_do_atendimento(%L)', current_setting('atd.n_a3')), '42501');
select teste.erro('ATD12d atividade em aal1',
  format($q$select public.ler_atividade_do_registro(%s, 'tudo', null, 10)$q$, current_setting('atd.a3')), '42501');
select teste.erro('ATD12e assumir em aal1', format('select public.assumir_registro(%s)', current_setting('atd.a3')), '42501');
select teste.erro('ATD12f classificar em aal1', teste.atd_classificar(current_setting('atd.a3'), '1',
  'ATD a3 em aal1', null, null, null, null), '42501');
reset role;
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
select teste.ok('ATD12g em aal2 a mesma sessão lê a fila, o resumo e o registro (controle)',
  (teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 10) ->> 'total')::int > 0
  and (public.resumo_do_atendimento() ->> 'do_meu_grupo')::int > 0
  and public.ler_registro_do_atendimento(current_setting('atd.n_a3')) is not null
  and public.ler_atividade_do_registro(current_setting('atd.a3')::bigint, 'tudo', null, 10) is not null);
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('atd.mfa_antes')::text[];

-- ---------------------------------------------------------------------
-- ATD13: na fila, quem lê sem o interno não recebe prioridade nem entra
-- no filtro de SLA (R0231-05). O grupo S só lê o incidente atribuído a ele
-- (ler_atribuidos), e o Luís é membro; a visão tarefas_internas entrega a
-- prioridade a ele (PEND-381), e quem corta é a fila.
-- ---------------------------------------------------------------------
insert into public.grupos (nome) values ('ATD S');
select set_config('atd.g_s', (select id::text from public.grupos where nome = 'ATD S'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values (current_setting('atd.g_s')::bigint, pg_temp.atd_id(6));
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('atd.g_s')::bigint, 'incidente', 'ler_atribuidos')
on conflict (grupo_id, tipo) do update set nivel = excluded.nivel;
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'ATD s1', 'Só leitura', 'P2', pg_temp.atd_id(5), current_setting('atd.g_s')::bigint);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'ATD s1';
commit;
select set_config('atd.s1', (select id::text from public.tarefas where titulo = 'ATD s1'), false);
select set_config('atd.n_s1', (select numero from public.tarefas where titulo = 'ATD s1'), false);
select teste.como(pg_temp.atd_id(6)::text, 'aal2');
set role authenticated;
select teste.ok('ATD13z o Luís não lê o interno, e a visão entrega a prioridade',
  not privado.pode_ler_interno(current_setting('atd.s1')::bigint)
  and (select prioridade from public.tarefas_internas where id = current_setting('atd.s1')::bigint) = 'P2');
select teste.ok('ATD13a a linha sai sem prioridade e sem relógio',
  (select not (l ->> 'pode_ler_interno')::boolean and l -> 'prioridade' = 'null'::jsonb and l -> 'relogio' = 'null'::jsonb
     from jsonb_array_elements(teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100) -> 'linhas') l
    where l ->> 'numero' = current_setting('atd.n_s1')));
select teste.ok('ATD13b o filtro de prioridade não a revela',
  not current_setting('atd.n_s1') = any (teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100,
    null, '{"prioridades": ["P2"]}'))));
select teste.ok('ATD13c o filtro de SLA não a traz como sem prazo',
  not current_setting('atd.n_s1') = any (teste.atd_numeros(teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 100,
    null, '{"sla": ["sem_prazo"]}'))));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ATD09: grants e modo das seis funções
-- ---------------------------------------------------------------------
create temp table atd_funcoes as
  select p.oid, p.proname, p.prosecdef, p.proacl
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('ler_fila_do_atendimento', 'resumo_do_atendimento', 'ler_registro_do_atendimento',
                       'ler_atividade_do_registro', 'assumir_registro', 'classificar_registro');
select teste.ok('ATD09z as seis funções existem', (select count(*) from atd_funcoes) = 6);
select teste.ok('ATD09a ' || proname || ': security invoker', not prosecdef) from atd_funcoes;
select teste.ok('ATD09b ' || proname || ': só authenticated executa',
  has_function_privilege('authenticated', oid, 'execute')
  and not has_function_privilege('anon', oid, 'execute')
  and not has_function_privilege('service_role', oid, 'execute')
  and not exists (select 1 from aclexplode(proacl) a where a.grantee = 0))
  from atd_funcoes;

-- ---------------------------------------------------------------------
-- ATD10: custo da fila e do resumo com 200 registros num grupo
-- ---------------------------------------------------------------------
-- O custo por linha é o das conferências de privado (pode_ler_interno, a
-- política de relogios_sla e a de tarefas_internas), que esta spec não muda.
-- A verificação é relativa, para não depender da máquina nem de outro ensaio
-- rodando junto: a fila custa no máximo 5 vezes uma passada de
-- pode_ler_interno nas mesmas linhas, e o resumo, 3 vezes; os tempos
-- absolutos vão para a observação (evidência da G0023-17).
insert into public.membros_grupo (grupo_id, usuario_id) values (current_setting('atd.g_carga')::bigint, pg_temp.atd_id(1));
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id)
select 'incidente', 'novo', 'ATDC ' || n, 'Carga', (array['P1', 'P2', 'P3', 'P4'])[1 + n % 4], pg_temp.atd_id(5),
       current_setting('atd.g_carga')::bigint
  from generate_series(1, 200) n;
insert into public.incidentes (id) select id from public.tarefas where titulo like 'ATDC %';
commit;
select teste.como(pg_temp.atd_id(1)::text, 'aal2');
set role authenticated;
-- Cada volta mede a calibração antes e depois da fila e do resumo e guarda as
-- razões daquela volta, que veem a mesma carga; vale a mediana das razões. Antes
-- valia o menor tempo de cada medida, de voltas diferentes: a calibração, umas
-- três vezes mais curta que a fila, achava uma janela livre que a fila não
-- achava, e a razão passava do limite sem mudança na regra (PEND-436). São cinco
-- voltas e, se a mediana ainda estiver acima do limite, até doze, com 2 s entre
-- elas, para atravessar um pico.
-- Sem paralelismo nem JIT: a calibração não usa nenhum dos dois, e a fila não
-- pode depender de sobrar núcleo na hora. Regra piorada encarece toda volta.
set jit = off;
set max_parallel_workers_per_gather = 0;
do $atd10$
declare
  t0 timestamptz; t1 timestamptz; t2 timestamptz; t3 timestamptz; t4 timestamptz;
  cals numeric[] := '{}'; filas numeric[] := '{}'; resumos numeric[] := '{}';
  r_filas numeric[] := '{}'; r_resumos numeric[] := '{}';
  c numeric; cal numeric; fila numeric; resumo numeric; r_fila numeric; r_resumo numeric;
begin
  for volta in 1..12 loop
    if volta > 5 then
      exit when (r_fila <= 7 or fila <= 0.5) and (r_resumo <= 3 or resumo <= 0.5);
      perform pg_sleep(2);
    end if;
    t0 := clock_timestamp();
    perform set_config('atd.cal', (select count(*) filter (where privado.pode_ler_interno(t.id))::text from public.tarefas t
                                    where t.grupo_atribuido_id = current_setting('atd.g_carga')::bigint), false);
    t1 := clock_timestamp();
    perform set_config('atd.carga', teste.atd_fila('do_meu_grupo', null, 'prazo', 'asc', 50, null, '{}')::text, false);
    t2 := clock_timestamp();
    perform set_config('atd.carga_resumo', public.resumo_do_atendimento()::text, false);
    t3 := clock_timestamp();
    perform set_config('atd.cal', (select count(*) filter (where privado.pode_ler_interno(t.id))::text from public.tarefas t
                                    where t.grupo_atribuido_id = current_setting('atd.g_carga')::bigint), false);
    t4 := clock_timestamp();
    c := (extract(epoch from t1 - t0) + extract(epoch from t4 - t3)) / 2;
    cals := cals || c;
    filas := filas || extract(epoch from t2 - t1);
    resumos := resumos || extract(epoch from t3 - t2);
    r_filas := r_filas || extract(epoch from t2 - t1) / c;
    r_resumos := r_resumos || extract(epoch from t3 - t2) / c;
    select percentile_cont(0.5) within group (order by v) into cal from unnest(cals) v;
    select percentile_cont(0.5) within group (order by v) into fila from unnest(filas) v;
    select percentile_cont(0.5) within group (order by v) into resumo from unnest(resumos) v;
    select percentile_cont(0.5) within group (order by v) into r_fila from unnest(r_filas) v;
    select percentile_cont(0.5) within group (order by v) into r_resumo from unnest(r_resumos) v;
  end loop;
  perform set_config('atd.tempo_cal', cal::text, false);
  perform set_config('atd.tempo_fila', fila::text, false);
  perform set_config('atd.tempo_resumo', resumo::text, false);
  perform set_config('atd.razao_fila', r_fila::text, false);
  perform set_config('atd.razao_resumo', r_resumo::text, false);
end
$atd10$;
reset jit;
reset max_parallel_workers_per_gather;
reset role;
create temp table atd_tempos as
  select current_setting('atd.tempo_cal')::numeric as cal,
         current_setting('atd.tempo_fila')::numeric as fila,
         current_setting('atd.tempo_resumo')::numeric as resumo,
         current_setting('atd.razao_fila')::numeric as r_fila,
         current_setting('atd.razao_resumo')::numeric as r_resumo;
-- Desde a 0.42.2 (PEND-421, em parte) a calibração, `pode_ler_interno`,
-- ficou cerca de três vezes mais barata, e a fila ainda paga `pode_ver_tarefa`
-- pela RLS em cada linha: com a máquina carregada a razão ficou entre 5,5 e 6
-- sem mudança de regra. O limite passou a 7. Uma regra piorada que dobra a
-- fila leva a razão para perto de 12 e continua sendo pega.
select teste.ok('ATD10a a fila com 200 registros custa até 7 passadas da conferência interna',
  (select r_fila <= 7 or fila <= 0.5 from atd_tempos)
  and current_setting('atd.cal') = '200'
  and (current_setting('atd.carga')::jsonb ->> 'total')::int = 205
  and jsonb_array_length(current_setting('atd.carga')::jsonb -> 'linhas') = 50,
  (select format('fila %s s (razão %s), resumo %s s, calibração %s s', round(fila, 3), round(r_fila, 2), round(resumo, 3), round(cal, 3)) from atd_tempos));
select teste.ok('ATD10b o resumo com 200 registros custa até 3 passadas da conferência interna',
  (select r_resumo <= 3 or resumo <= 0.5 from atd_tempos)
  and (current_setting('atd.carga_resumo')::jsonb ->> 'do_meu_grupo')::int = 205,
  (select format('resumo %s s (razão %s), calibração %s s', round(resumo, 3), round(r_resumo, 2), round(cal, 3)) from atd_tempos) || ' ' || current_setting('atd.carga_resumo'));

-- Fim: a carga sai do grupo da Rafaela.
delete from public.membros_grupo where grupo_id = current_setting('atd.g_carga')::bigint;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ATD14 (PEND-421): as conferências aceleradas em 20270114100100 dão o
-- mesmo resultado das versões anteriores. As antigas ficam aqui, em
-- pg_temp, com o corpo de 20261205120500 (só os nomes das chamadas
-- internas trocados pelas cópias antigas), e são comparadas com as novas
-- para as oito pessoas do arquivo, a pessoa isolada incluída, nos registros
-- do arquivo e em até 120 sensíveis, de demonstração ou com pai de outros
-- arquivos do ensaio.
-- ---------------------------------------------------------------------
create function pg_temp.v_acessos(p_minimo text) returns text[] language sql stable as $$
  select coalesce(array_agg(g::text || ':' || t.tipo), '{}')
  from unnest(privado.meus_grupos()) as g
  cross join (values ('requisicao'), ('item_requisicao'), ('tarefa_catalogo'), ('incidente'),
                     ('tarefa_incidente'), ('problema'), ('tarefa_problema'), ('mudanca'),
                     ('tarefa_mudanca'), ('artigo')) as t (tipo)
  where privado.nivel_grupo_tipo(g, t.tipo) >= case p_minimo when 'atender' then 2 else 1 end;
$$;
create function pg_temp.v_trava(p_tarefa_id bigint) returns boolean language sql stable as $$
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
create function pg_temp.v_atender(p_tarefa_id bigint) returns boolean language sql stable as $$
  with eu as (select (select auth.uid()) as uid, pg_temp.v_acessos('atender') as alcance)
  select coalesce((
    select privado.eh_atendente()
      and pg_temp.v_trava(t.id)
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
create function pg_temp.v_sctask(p_ritm_id bigint) returns boolean language sql stable as $$
  with eu as (select (select auth.uid()) as uid, pg_temp.v_acessos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas s, eu
     where s.pai_id = p_ritm_id and s.tipo = 'tarefa_catalogo'
       and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (eu.alcance) or s.responsavel_id = eu.uid)
       and pg_temp.v_trava(s.id));
$$;
create function pg_temp.v_filha(p_pai_id bigint) returns boolean language sql stable as $$
  with eu as (select (select auth.uid()) as uid, pg_temp.v_acessos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas f, eu
     where f.pai_id = p_pai_id and f.tipo in ('tarefa_incidente', 'tarefa_problema')
       and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance) or f.responsavel_id = eu.uid)
       and pg_temp.v_trava(f.id));
$$;
create function pg_temp.v_interno(p_tarefa_id bigint) returns boolean language sql stable as $$
  select pg_temp.v_atender(p_tarefa_id) or pg_temp.v_sctask(p_tarefa_id) or pg_temp.v_filha(p_tarefa_id)
      or (privado.tem_papel('auditor') and exists (select 1 from public.tarefas t where t.id = p_tarefa_id));
$$;
create temp table atd14_tarefas as
  select id from public.tarefas where titulo like 'ATD%' and titulo not like 'ATDC %'
  union all (select id from public.tarefas where titulo like 'ATDC %' order by id limit 10)
  union all (select id from public.tarefas
              where titulo not like 'ATD%' and (sensivel or lote_demo_id is not null or pai_id is not null
                    or exists (select 1 from public.tarefas f where f.pai_id = tarefas.id))
              order by md5(id::text) limit 120);
create temp table atd14_dif (pessoa int, tarefa bigint, funcao text);
create temp table atd14_pos (pessoa int, interno int, sensivel_visto int);
do $atd14$
declare n int;
begin
  for n in 1..8 loop
    perform teste.como(pg_temp.atd_id(n)::text, 'aal2');
    if (select string_agg(x, ',' order by x) from unnest(privado.acessos_atribuidos('atender')) x)
       is distinct from (select string_agg(x, ',' order by x) from unnest(pg_temp.v_acessos('atender')) x)
       or (select string_agg(x, ',' order by x) from unnest(privado.acessos_atribuidos('ler')) x)
       is distinct from (select string_agg(x, ',' order by x) from unnest(pg_temp.v_acessos('ler')) x) then
      insert into atd14_dif values (n, null, 'acessos_atribuidos');
    end if;
    insert into atd14_dif
    select n, t.id, f.nome
      from atd14_tarefas t
     cross join lateral (values
       ('passa_trava_sensivel', privado.passa_trava_sensivel(t.id) is distinct from pg_temp.v_trava(t.id)),
       ('pode_atender_tarefa', privado.pode_atender_tarefa(t.id) is distinct from pg_temp.v_atender(t.id)),
       ('atende_sctask_do_ritm', privado.atende_sctask_do_ritm(t.id) is distinct from pg_temp.v_sctask(t.id)),
       ('atende_tarefa_filha', privado.atende_tarefa_filha(t.id) is distinct from pg_temp.v_filha(t.id)),
       ('pode_ler_interno', privado.pode_ler_interno(t.id) is distinct from pg_temp.v_interno(t.id))) as f (nome, difere)
     where f.difere;
    insert into atd14_pos
    select n, count(*) filter (where privado.pode_ler_interno(t.id)),
           count(*) filter (where x.sensivel and privado.passa_trava_sensivel(t.id))
      from atd14_tarefas t join public.tarefas x on x.id = t.id;
  end loop;
end
$atd14$;
select set_config('request.jwt.claims', '', false);
select teste.ok('ATD14a as conferências aceleradas dão o mesmo resultado das anteriores',
  not exists (select 1 from atd14_dif) and (select count(*) from atd14_tarefas) > 100,
  (select string_agg(format('%s/%s/%s', pessoa, tarefa, funcao), ' ') from (select * from atd14_dif limit 10) d));
select teste.ok('ATD14b a comparação cobre registro sensível, filha e quem atende',
  exists (select 1 from atd14_tarefas a join public.tarefas t using (id) where t.sensivel)
  and exists (select 1 from atd14_tarefas a join public.tarefas t using (id) where t.pai_id is not null)
  and (select sum(interno) from atd14_pos) > 0 and (select sum(sensivel_visto) from atd14_pos) > 0
  and exists (select 1 from atd14_pos where interno = 0),
  (select string_agg(format('%s:%s/%s', pessoa, interno, sensivel_visto), ' ') from atd14_pos));
