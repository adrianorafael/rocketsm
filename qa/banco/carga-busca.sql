-- ---------------------------------------------------------------------
-- Medição da busca global com volume (spec 0029, seção 6.2; RNF-004):
-- 200 mil registros, 1 milhão de notas, 5 mil pessoas e 2 mil artigos.
-- Fora da CI. Rode num banco descartável, já com os stubs e as migrações:
--   psql -d <banco> -v ON_ERROR_STOP=1 -f qa/banco/carga-busca.sql
-- Grava como dono, sem gatilhos (session_replication_role = replica), e
-- mede o EXPLAIN ANALYZE e o p95 de public.buscar_global para quatro
-- personas (sem alcance, vê tudo, auditor, solicitante com papel de agente)
-- e os termos frequente, raro, só em invisíveis, número, pessoa e só em
-- antigos, com o tempo de relógio e o de CPU (pg_read_file, superusuário, em
-- Linux). Nunca num projeto real.
-- ---------------------------------------------------------------------
\set ON_ERROR_STOP 1
\pset pager off
\timing off
set session_replication_role = replica;
select setseed(0.29);

insert into auth.users (id, email)
select ('f0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'carga' || n || chr(64) || 'exemplo.invalid'
  from generate_series(1, 5000) n;
insert into public.perfis (id, nome, email, departamento)
select id, 'Pessoa Carga ' || right(id::text, 4), email, 'Departamento ' || (random() * 20)::int
  from auth.users where id::text like 'f0000000-%';
insert into public.grupos (nome) select 'Carga ' || n from generate_series(1, 50) n;
-- 1 a 4: as personas. sem alcance (grupo vazio), vê tudo (ler_todos),
-- auditor e solicitante com papel de agente.
insert into public.papeis_usuario (usuario_id, papel)
select ('f0000000-0000-0000-0000-' || lpad(x.n::text, 12, '0'))::uuid, x.p
  from (values (1, 'agente'), (2, 'agente'), (3, 'auditor'), (4, 'agente')) x (n, p);
insert into public.grupos (nome) values ('Carga Vazio'), ('Carga Total'), ('Carga Solicitante');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select g.id, ('f0000000-0000-0000-0000-' || lpad(x.n::text, 12, '0'))::uuid, false
  from (values (1, 'Carga Vazio'), (2, 'Carga Total'), (4, 'Carga Solicitante')) x (n, g)
  join public.grupos g on g.nome = x.g;
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
select id, 'incidente', 'ler_todos' from public.grupos where nome = 'Carga Total';

-- Registros: termo frequente "conexao" em um terço, raro "zumbido" em 40,
-- "oculto" só nos registros dos grupos de carga (invisíveis a quem não os
-- atende), e 5% sensíveis.
insert into public.tarefas (numero, tipo, estado, titulo, descricao, grupo_atribuido_id, grupo_restrito_id,
                            sensivel, solicitante_id, atualizado_em, criado_em)
select 'INC' || lpad(n::text, 7, '0'), 'incidente', 'em_atendimento',
       'Chamado ' || n || case when n % 3 = 0 then ' falha de conexao' else ' pedido comum' end
         || case when n % 5000 = 7 then ' zumbido' else '' end,
       'texto do chamado numero ' || n || ' oculto',
       g.id, case when n % 20 = 0 then g.id end, n % 20 = 0,
       ('f0000000-0000-0000-0000-' || lpad((case when n % 4000 = 1 then 4 else 10 + n % 4900 end)::text, 12, '0'))::uuid,
       now() - (n || ' seconds')::interval, now() - (n || ' seconds')::interval
  from generate_series(1, 200000) n
  join lateral (select id from public.grupos where nome = 'Carga ' || (1 + n % 50)) g on true;

-- 800 mil notas públicas e 200 mil privadas.
insert into public.notas_publicas (tarefa_id, corpo, criado_em)
select t.id, 'nota publica ' || s.n || case when s.n % 3 = 0 then ' conexao instavel' else ' sem novidade' end
         || case when s.n % 20000 = 11 then ' zumbido' else '' end, now()
  from (select n, 1 + (n * 7919::bigint) % 200000 as alvo from generate_series(1, 800000) n) s
  join (select id, row_number() over (order by id) as pos from public.tarefas where numero like 'INC%') t on t.pos = s.alvo;
insert into public.notas_privadas (tarefa_id, corpo, criado_em)
select t.id, 'nota interna ' || s.n || case when s.n % 3 = 0 then ' conexao do cliente' else ' segue' end, now()
  from (select n, 1 + (n * 104729::bigint) % 200000 as alvo from generate_series(1, 200000) n) s
  join (select id, row_number() over (order by id) as pos from public.tarefas where numero like 'INC%') t on t.pos = s.alvo;

insert into public.categorias_conhecimento (nome, grupo_id) select 'Carga', min(id) from public.grupos;
insert into public.artigos (numero, titulo, corpo, categoria_id, estado, visibilidade, slug, busca_texto)
select 'KB' || lpad(n::text, 7, '0'), 'Artigo ' || n || case when n % 3 = 0 then ' de conexao' else '' end,
       'corpo', c.id, 'publicado', 'interno', 'carga-' || n,
       to_tsvector('public.feedsm_portugues', 'Artigo ' || n || case when n % 3 = 0 then ' de conexao' else '' end)
  from generate_series(1, 2000) n cross join public.categorias_conhecimento c where c.nome = 'Carga';

-- Termo gravado só nas notas dos registros mais antigos: o pior caso do
-- percurso por atualização.
insert into public.notas_publicas (tarefa_id, corpo)
select id, 'assunto arcaico' from public.tarefas order by atualizado_em asc limit 6000;
reset session_replication_role;
vacuum analyze;
-- Sem processos paralelos, para o tempo de CPU do processo valer pela busca.
set max_parallel_workers_per_gather = 0;

create or replace function pg_temp.como(n int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub',
    'f0000000-0000-0000-0000-' || lpad(n::text, 12, '0'), 'aal', 'aal2', 'role', 'authenticated')::text, false);
$$;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- Cada persona e termo: 20 execuções, com o limite zerado entre elas.
create temp table medidas (persona text, termo text, ms numeric, cpu numeric, registros int, mais boolean);
do $$
declare
  p record; termo text; i int; inicio timestamptz; r jsonb; c0 numeric;
begin
  for p in select * from (values (1, 'sem alcance'), (2, 've tudo'), (3, 'auditor'), (4, 'solicitante agente')) v (n, nome) loop
    perform pg_temp.como(p.n);
    foreach termo in array array['conexao', 'zumbido', 'oculto', 'pessoa carga', 'INC0000007', 'arcaico'] loop
      for i in 1..20 loop
        delete from public.eventos_limite;
        inicio := clock_timestamp();
        c0 := split_part(pg_read_file('/proc/self/schedstat'), ' ', 1)::numeric;
        r := public.buscar_global(termo);
        insert into medidas values (p.nome, termo, extract(epoch from clock_timestamp() - inicio) * 1000,
          (split_part(pg_read_file('/proc/self/schedstat'), ' ', 1)::numeric - c0) / 1e6,
          (r -> 'registros' ->> 'total')::int, (r -> 'registros' ->> 'mais')::boolean);
      end loop;
    end loop;
  end loop;
end;
$$;
select persona, termo, round(percentile_cont(0.95) within group (order by ms)::numeric, 1) as p95_ms,
       round(min(ms), 1) as min_ms, round(percentile_cont(0.95) within group (order by cpu)::numeric, 1) as p95_cpu_ms,
       max(registros) as registros, bool_or(mais) as mais
  from medidas group by 1, 2 order by 1, 2;

-- O plano das fontes de texto usa os índices GIN.
load 'auto_explain';
set auto_explain.log_min_duration = 0;
set auto_explain.log_analyze = on;
set auto_explain.log_nested_statements = on;
set auto_explain.log_level = notice;
set client_min_messages = notice;
select pg_temp.como(2);
delete from public.eventos_limite;
select length(public.buscar_global('conexao', 'registros')::text);
delete from public.eventos_limite;
select length(public.buscar_global('zumbido', 'registros')::text);
