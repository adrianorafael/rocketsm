-- =====================================================================
-- Spec 0024, leva B, entrega B1 (seção 17): registrar incidente no
-- atendimento, mudança recente do serviço e tomar de outra pessoa.
-- Verificações AIB, prefixo c2a00000. Cada recusa confere também o caminho
-- legítimo; ataque vai por teste.ain (desfeito sempre).
--
-- Provas (qa/banco/provar-regressao.sh): 250 a 257, 328 a 331 e 338.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
reset role;
select set_config('request.jwt.claims', '', false);
create extension if not exists dblink;

create function pg_temp.aib_id(p_n int) returns uuid language sql immutable as $$
  select ('c2a00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
grant execute on function pg_temp.aib_id(int) to public;
create function pg_temp.aib_como(p_n int, p_aal text default 'aal2') returns void language sql as $$
  select teste.como(pg_temp.aib_id(p_n)::text, p_aal);
$$;

-- ---------------------------------------------------------------------
-- Fixtures: 1 Rafaela (agente, A e grupo do lote), 2 Joana (agente, A),
-- 3 Otávio (agente, B), 4 Carla (solicitante), 5 Lia (agente, A, segunda
-- conexão), 6 Demo (agente, A, perfil isolado), 7 Solicitante do lote,
-- 8 Paulo (agente, só do grupo pai P, que enxerga o filho F).
-- ---------------------------------------------------------------------
insert into public.lotes_demo (id, descricao, estado) values (pg_temp.aib_id(900), 'Lote AIB', 'ativo');
insert into auth.users (id, email)
select pg_temp.aib_id(n), teste.em('aib' || n) from generate_series(1, 8) n;
insert into public.perfis (id, nome, email)
select pg_temp.aib_id(n),
       (array['Rafaela AIB', 'Joana AIB', 'Otávio AIB', 'Carla AIB', 'Lia AIB', 'Demo AIB', 'Lote AIB', 'Paulo AIB'])[n],
       teste.em('aib' || n)
  from generate_series(1, 8) n;
update public.perfis set lote_demo_id = pg_temp.aib_id(900) where id in (pg_temp.aib_id(6), pg_temp.aib_id(7));
insert into public.papeis_usuario (usuario_id, papel)
select pg_temp.aib_id(n), 'agente' from unnest(array[1, 2, 3, 5, 6, 8]) n;
insert into public.grupos (nome) values ('AIB A'), ('AIB B'), ('AIB P'), ('AIB sem acesso');
insert into public.grupos (nome, lote_demo_id) values ('AIB lote', pg_temp.aib_id(900));
select set_config('aib.ga', (select id::text from public.grupos where nome = 'AIB A'), false),
       set_config('aib.gb', (select id::text from public.grupos where nome = 'AIB B'), false),
       set_config('aib.gp', (select id::text from public.grupos where nome = 'AIB P'), false),
       set_config('aib.gl', (select id::text from public.grupos where nome = 'AIB lote'), false),
       set_config('aib.gx', (select id::text from public.grupos where nome = 'AIB sem acesso'), false);
insert into public.grupos (nome, pai_id, visivel_para_grupo_pai) values ('AIB F', current_setting('aib.gp')::bigint, true);
select set_config('aib.gf', (select id::text from public.grupos where nome = 'AIB F'), false);
insert into public.membros_grupo (grupo_id, usuario_id)
select current_setting(g)::bigint, pg_temp.aib_id(n)
  from (values ('aib.ga', 1), ('aib.ga', 2), ('aib.ga', 5), ('aib.ga', 6), ('aib.gb', 3), ('aib.gf', 2),
               ('aib.gp', 8), ('aib.gl', 1), ('aib.gl', 6)) m (g, n);
insert into public.categorias_registro (tipo, nome) values ('incidente', 'AIB');
insert into public.categorias_registro (tipo, nome, sensivel, grupo_restrito_id)
values ('incidente', 'AIB sensível', true, current_setting('aib.ga')::bigint);
select set_config('aib.cat', (select id::text from public.categorias_registro where nome = 'AIB'), false),
       set_config('aib.cs', (select id::text from public.categorias_registro where nome = 'AIB sensível'), false);
insert into public.servicos (nome) values ('AIB portal'), ('AIB correio'), ('AIB janela'), ('AIB sensivel'), ('AIB lote');
select set_config('aib.s1', (select id::text from public.servicos where nome = 'AIB portal'), false),
       set_config('aib.s2', (select id::text from public.servicos where nome = 'AIB correio'), false),
       set_config('aib.s3', (select id::text from public.servicos where nome = 'AIB janela'), false),
       set_config('aib.s4', (select id::text from public.servicos where nome = 'AIB sensivel'), false),
       set_config('aib.s5', (select id::text from public.servicos where nome = 'AIB lote'), false);

-- Mudança avulsa no estado dado; fechada com fechado_em há p_horas.
create function pg_temp.aib_mudanca(p_titulo text, p_estado text, p_servico bigint, p_horas int default 1,
                                    p_grupo bigint default null, p_sensivel boolean default false,
                                    p_lote uuid default null)
returns bigint language plpgsql as $$
declare v bigint; v_g bigint := coalesce(p_grupo, current_setting('aib.ga')::bigint);
begin
  insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, servico_id, sensivel, grupo_restrito_id, lote_demo_id)
  values ('mudanca', 'rascunho', p_titulo, v_g, p_servico, p_sensivel, case when p_sensivel then v_g end, p_lote)
  returning id into v;
  insert into public.mudancas (id, tipo_mudanca) values (v, 'emergencial');
  set local session_replication_role = replica;
  update public.tarefas set estado = p_estado,
         fechado_em = case when p_estado = 'fechada' then now() - make_interval(hours => p_horas) end where id = v;
  set local session_replication_role = origin;
  return v;
end $$;
-- Incidente do grupo, pelo dono, com responsável opcional.
create function pg_temp.aib_incidente(p_titulo text, p_resp int default null, p_grupo bigint default null)
returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, responsavel_id)
  values ('incidente', 'novo', p_titulo, pg_temp.aib_id(4), coalesce(p_grupo, current_setting('aib.ga')::bigint),
          case when p_resp is not null then pg_temp.aib_id(p_resp) end)
  returning id into v;
  insert into public.incidentes (id) values (v);
  return v;
end $$;
-- Os dados do registro, com as chaves sobrepostas por p_extra.
create function pg_temp.aib_dados(p_extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('solicitante_id', pg_temp.aib_id(4), 'canal', 'telefone', 'titulo', 'AIB registrado',
           'descricao', 'Sem acesso', 'impacto', 'medio', 'urgencia', 'media',
           'grupo_id', current_setting('aib.ga')::bigint) || p_extra;
$$;
grant execute on function pg_temp.aib_dados(jsonb) to public;
-- A chamada como texto, para teste.ain (desfeito).
create function pg_temp.aib_reg(p_extra jsonb default '{}'::jsonb) returns text language sql as $$
  select teste.ain(format('perform public.registrar_incidente_atendimento(%L::jsonb)', pg_temp.aib_dados(p_extra)));
$$;
grant execute on function pg_temp.aib_reg(jsonb) to public;
-- O insert direto da Data API, com a extensão na mesma transação.
create function pg_temp.aib_direto(p_categoria text, p_grupo text, p_solicitante int, p_canal text default 'agente',
                                   p_aberto int default 1) returns text language sql as $$
  select teste.ain(format(
    'insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, grupo_atribuido_id, categoria_id, canal_abertura, impacto, urgencia) '
    || 'values (''incidente'', ''novo'', ''AIB direto'', %L, %L, %s, %s, %L, ''medio'', ''media''); '
    || 'insert into public.incidentes (id) values (currval(pg_get_serial_sequence(''public.tarefas'', ''id'')))',
    pg_temp.aib_id(p_solicitante), pg_temp.aib_id(p_aberto), p_grupo, p_categoria, p_canal));
$$;
grant execute on function pg_temp.aib_direto(text, text, int, text, int) to public;

-- =====================================================================
-- AIB01: o registro pela RPC
-- =====================================================================
select pg_temp.aib_como(1);
set role authenticated;
select set_config('aib.r1', public.registrar_incidente_atendimento(pg_temp.aib_dados(
  jsonb_build_object('categoria_id', current_setting('aib.cat')::bigint, 'servico_id', current_setting('aib.s1')::bigint,
                     'impacto', 'alto', 'urgencia', 'alta', 'sistemas_afetados', ' VPN ')))::text, false);
reset role;
select teste.ok('AIB01a o incidente nasce P1, novo, telefone, sem grave nem causa',
  current_setting('aib.r1')::jsonb @> '{"prioridade":"P1","estado":"novo","incidente_grave":false,"causa":null}'
  and (select canal_abertura = 'telefone' and prioridade = 'P1' and sistemas_afetados = 'VPN'
         and aberto_por_id = pg_temp.aib_id(1) and solicitante_id = pg_temp.aib_id(4)
         from public.tarefas where id = (current_setting('aib.r1')::jsonb ->> 'id')::bigint)
  and exists (select 1 from public.incidentes where id = (current_setting('aib.r1')::jsonb ->> 'id')::bigint),
  current_setting('aib.r1'));
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB01b os cinco canais são aceitos e o sexto (portal) não',
  (select bool_and(pg_temp.aib_reg(jsonb_build_object('canal', c)) = 'aceito')
     from unnest(array['telefone', 'email', 'chat', 'presencial', 'agente']) c)
  and pg_temp.aib_reg('{"canal":"portal"}') = '22023' and pg_temp.aib_reg('{"canal":"api"}') = '22023');
select teste.ok('AIB01c chave fora da lista, prioridade e valor inválido são 22023',
  pg_temp.aib_reg('{"prioridade":"P1"}') = '22023' and pg_temp.aib_reg('{"estado":"resolvido"}') = '22023'
  and pg_temp.aib_reg('{"impacto":"enorme"}') = '22023' and pg_temp.aib_reg('{"titulo":"  "}') = '22023'
  and pg_temp.aib_reg('{"grupo_id":"abc"}') = '22023' and pg_temp.aib_reg() = 'aceito');
select teste.ok('AIB01d solicitante, categoria e serviço inválidos são 22023',
  pg_temp.aib_reg(jsonb_build_object('solicitante_id', pg_temp.aib_id(999))) = '22023'
  and pg_temp.aib_reg('{"categoria_id":999999999}') = '22023'
  and pg_temp.aib_reg('{"servico_id":999999999}') = '22023');
select teste.ok('AIB01e grupo que a pessoa não atende e responsável fora do grupo são recusados',
  pg_temp.aib_reg(jsonb_build_object('grupo_id', current_setting('aib.gb')::bigint)) = '42501'
  and pg_temp.aib_reg(jsonb_build_object('responsavel_id', pg_temp.aib_id(3))) = '22023'
  and pg_temp.aib_reg(jsonb_build_object('responsavel_id', pg_temp.aib_id(2))) = 'aceito');
select teste.ok('AIB01f a registrar_incidente anterior continua',
  teste.ain(format('perform public.registrar_incidente(''AIB antiga'', ''d'', %L, ''baixo'', ''baixa'', %s)',
                   pg_temp.aib_id(4), current_setting('aib.ga'))) = 'aceito');
reset role;
select pg_temp.aib_como(4);
set role authenticated;
select teste.ok('AIB01g solicitante sem papel de atendimento não registra pela RPC', pg_temp.aib_reg() = '42501');
reset role;

-- =====================================================================
-- AIB02: categoria sensível e lote de demonstração (250, 251, 328, 329, 331)
-- =====================================================================
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB02a categoria sensível é recusada pela RPC',
  pg_temp.aib_reg(jsonb_build_object('categoria_id', current_setting('aib.cs')::bigint)) = '23514'
  and pg_temp.aib_reg(jsonb_build_object('categoria_id', current_setting('aib.cat')::bigint)) = 'aceito');
select teste.ok('AIB02b e pelo insert direto da Data API',
  pg_temp.aib_direto(current_setting('aib.cs'), current_setting('aib.ga'), 4) = '23514'
  and pg_temp.aib_direto(current_setting('aib.cat'), current_setting('aib.ga'), 4) = 'aceito');
select teste.ok('AIB02c atendente real não registra com solicitante do lote',
  pg_temp.aib_reg(jsonb_build_object('solicitante_id', pg_temp.aib_id(7))) = '23514'
  and pg_temp.aib_reg() = 'aceito');
select teste.ok('AIB02d atendente real não registra com grupo do lote',
  pg_temp.aib_reg(jsonb_build_object('grupo_id', current_setting('aib.gl')::bigint)) = '23514'
  and pg_temp.aib_reg() = 'aceito');
reset role;
select pg_temp.aib_como(4);
set role authenticated;
select teste.ok('AIB02e quem não insere recebe 42501, não a regra do lote',
  pg_temp.aib_direto(current_setting('aib.cat'), current_setting('aib.gl'), 4, 'agente', 4) = '42501');
reset role;
select set_config('aib.m', pg_temp.aib_incidente('AIB mover')::text, false);
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB02f atendente real não move o incidente para grupo do lote (PATCH e atribuir)',
  teste.ain(format('update public.tarefas set grupo_atribuido_id = %s where id = %s', current_setting('aib.gl'), current_setting('aib.m'))) = '23514'
  and teste.ain(format('perform public.atribuir_registro(%s, 1, %s, null, ''motivo de teste'')', current_setting('aib.m'), current_setting('aib.gl'))) = '23514');
select teste.ok('AIB02g e move para outro grupo real que atende',
  teste.ain(format('update public.tarefas set grupo_atribuido_id = %s where id = %s', current_setting('aib.gx'), current_setting('aib.m'))) = 'aceito');
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set demo_dedicada = true where id;
select pg_temp.aib_como(1);
set local role authenticated;
select pg_temp.aib_reg(jsonb_build_object('solicitante_id', pg_temp.aib_id(7))) as demo \gset
select teste.ain(format('update public.tarefas set grupo_atribuido_id = %s where id = %s', current_setting('aib.gl'), current_setting('aib.m'))) as mover \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB02h na demonstração dedicada registra e move', :'demo' = 'aceito' and :'mover' = 'aceito', :'demo' || ' ' || :'mover');

-- =====================================================================
-- AIB03: a prévia escolhe a mesma definição de SLA do banco (mesmas
-- fixtures de tests/unit/incidente-registro.test.ts)
-- =====================================================================
select set_config('aib.sla', :'sla_casos', false);
do $aib$
declare
  v_casos jsonb := current_setting('aib.sla')::jsonb;
  v_caso jsonb;
  v_def jsonb;
  v_id bigint;
  v_achado text;
  v_ok boolean := true;
  v_obs text := '';
  v_calendario bigint := (select calendario_id from public.definicoes_sla where tipo_registro = 'incidente' and ativo order by id limit 1);
  v_n integer := 0;
begin
  begin
    update public.definicoes_sla set ativo = false where tipo_registro = 'incidente';
    for v_def in select * from jsonb_array_elements(v_casos -> 'definicoes') loop
      insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id, ativo)
      values (v_def ->> 'nome', 'incidente', 'tarefa', v_def ->> 'metrica', v_def ->> 'prioridade',
              (v_def ->> 'duracao_minutos')::integer, v_calendario, (v_def ->> 'ativo')::boolean);
    end loop;
    for v_caso in select * from jsonb_array_elements(v_casos -> 'casos') loop
      insert into public.tarefas (tipo, estado, titulo, prioridade, grupo_atribuido_id)
      values ('incidente', 'novo', 'AIB sla', v_caso ->> 'prioridade', current_setting('aib.ga')::bigint) returning id into v_id;
      insert into public.incidentes (id) values (v_id);
      v_achado := (select d.nome from public.definicoes_sla d
                    where d.id = privado.definicao_sla_aplicavel(v_id, v_caso ->> 'metrica'));
      v_n := v_n + 1;
      if v_achado is distinct from v_caso ->> 'esperada' then
        v_ok := false;
        v_obs := v_obs || format('%s/%s: %s; ', v_caso ->> 'prioridade', v_caso ->> 'metrica', v_achado);
      end if;
    end loop;
    raise exception 'desfaz' using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then null;
  end;
  perform teste.ok('AIB03a a definição de SLA da prévia é a do banco', v_ok and v_n >= 4, v_obs);
end $aib$;

-- =====================================================================
-- AIB04: mudança recente do serviço (253, 254, 330)
-- =====================================================================
begin;
select set_config('aib.c1', pg_temp.aib_mudanca('AIB implementação', 'em_implementacao', current_setting('aib.s1')::bigint)::text, false),
       set_config('aib.c2', pg_temp.aib_mudanca('AIB afetada', 'em_revisao', null)::text, false),
       set_config('aib.c3', pg_temp.aib_mudanca('AIB rascunho', 'rascunho', current_setting('aib.s1')::bigint)::text, false),
       set_config('aib.f47', pg_temp.aib_mudanca('AIB 47h', 'fechada', current_setting('aib.s3')::bigint, 47)::text, false),
       set_config('aib.f49', pg_temp.aib_mudanca('AIB 49h', 'fechada', current_setting('aib.s3')::bigint, 49)::text, false),
       set_config('aib.cx', pg_temp.aib_mudanca('AIB sensível', 'em_implementacao', current_setting('aib.s4')::bigint, 1,
         current_setting('aib.gb')::bigint, true)::text, false),
       set_config('aib.cv', pg_temp.aib_mudanca('AIB visível', 'em_implementacao', current_setting('aib.s4')::bigint)::text, false),
       set_config('aib.cr', pg_temp.aib_mudanca('AIB real', 'em_implementacao', current_setting('aib.s5')::bigint)::text, false),
       set_config('aib.cl', pg_temp.aib_mudanca('AIB do lote', 'em_implementacao', current_setting('aib.s5')::bigint, 1,
         current_setting('aib.gl')::bigint, false, pg_temp.aib_id(900))::text, false);
set local session_replication_role = replica;
insert into public.servicos_mudanca (mudanca_id, servico_id) values (current_setting('aib.c2')::bigint, current_setting('aib.s1')::bigint);
set local session_replication_role = origin;
commit;
create function pg_temp.aib_ids(p_servico text) returns bigint[] language sql as $$
  select array(select (m ->> 'id')::bigint from jsonb_array_elements(
    public.ler_mudancas_recentes_do_servico(current_setting(p_servico)::bigint) -> 'mudancas') m order by 1);
$$;
grant execute on function pg_temp.aib_ids(text) to public;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB04a o serviço principal e o afetado entram; rascunho não',
  pg_temp.aib_ids('aib.s1') = array(select unnest(array[current_setting('aib.c1')::bigint, current_setting('aib.c2')::bigint]) order by 1),
  pg_temp.aib_ids('aib.s1')::text);
select teste.ok('AIB04b fechada há 47 horas entra, há 49 não',
  current_setting('aib.f47')::bigint = any (pg_temp.aib_ids('aib.s3'))
  and not current_setting('aib.f49')::bigint = any (pg_temp.aib_ids('aib.s3')), pg_temp.aib_ids('aib.s3')::text);
select teste.ok('AIB04c CHG sensível de outro grupo não aparece; a legível sim',
  pg_temp.aib_ids('aib.s4') = array[current_setting('aib.cv')::bigint], pg_temp.aib_ids('aib.s4')::text);
select teste.ok('AIB04d o atendente real não recebe a CHG do lote e recebe a real',
  current_setting('aib.cr')::bigint = any (pg_temp.aib_ids('aib.s5'))
  and not current_setting('aib.cl')::bigint = any (pg_temp.aib_ids('aib.s5')), pg_temp.aib_ids('aib.s5')::text);
reset role;
select pg_temp.aib_como(6);
set role authenticated;
select teste.ok('AIB04e o perfil isolado recebe a CHG do lote e não a real',
  current_setting('aib.cl')::bigint = any (pg_temp.aib_ids('aib.s5'))
  and not current_setting('aib.cr')::bigint = any (pg_temp.aib_ids('aib.s5')), pg_temp.aib_ids('aib.s5')::text);
reset role;
select pg_temp.aib_como(4);
set role authenticated;
select teste.erro('AIB04f solicitante não lê mudança recente',
  format('select public.ler_mudancas_recentes_do_servico(%s)', current_setting('aib.s1')), '42501');
reset role;

-- =====================================================================
-- AIB05: a causa no registro (252, 338)
-- =====================================================================
begin;
with p as (insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id)
           values ('problema', 'novo', 'AIB problema', current_setting('aib.ga')::bigint) returning id)
select set_config('aib.prb', id::text, false) from p;
insert into public.problemas (id) values (current_setting('aib.prb')::bigint);
commit;
select set_config('aib.r', '{}', false);
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB05a CHG legível e em estado que causa é vinculada',
  teste.exec(format('select set_config(''aib.r'', public.registrar_incidente_atendimento(%L::jsonb)::text, false)',
    pg_temp.aib_dados(jsonb_build_object('mudanca_id', current_setting('aib.c1')::bigint)))) = 1
  and current_setting('aib.r')::jsonb ->> 'causa' = 'vinculada');
reset role;
select teste.ok('AIB05a2 e o vínculo causado_por existe',
  exists (select 1 from public.vinculos_tarefas where origem_id = (current_setting('aib.r')::jsonb ->> 'id')::bigint
           and destino_id = current_setting('aib.c1')::bigint and tipo = 'causado_por'));
create function pg_temp.aib_falha(p_mudanca bigint) returns boolean language plpgsql as $$
declare v jsonb;
begin
  perform set_config('aib.r', '{}', false);
  perform teste.exec(format('select set_config(''aib.r'', public.registrar_incidente_atendimento(%L::jsonb)::text, false)',
    pg_temp.aib_dados(jsonb_build_object('mudanca_id', p_mudanca))));
  v := current_setting('aib.r')::jsonb;
  return coalesce(v ->> 'causa' = 'falhou', false)
    and exists (select 1 from public.tarefas where id = (v ->> 'id')::bigint)
    and not exists (select 1 from public.vinculos_tarefas where origem_id = (v ->> 'id')::bigint);
end $$;
grant execute on function pg_temp.aib_falha(bigint) to public;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB05b CHG que a pessoa não vê: o incidente existe e a causa falhou',
  pg_temp.aib_falha(current_setting('aib.cx')::bigint));
select teste.ok('AIB05c registro que não é CHG (um PRB) também falha, sem vínculo',
  pg_temp.aib_falha(current_setting('aib.prb')::bigint));
select teste.ok('AIB05d CHG do lote, legível, não vincula a registro real',
  pg_temp.aib_falha(current_setting('aib.cl')::bigint)
  and exists (select 1 from public.tarefas where id = current_setting('aib.cl')::bigint));
reset role;
select set_config('aib.d', pg_temp.aib_incidente('AIB vinculo direto', null)::text, false);
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB05e e o insert direto do vínculo entre lotes é 23514',
  teste.ain(format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''causado_por'')',
    current_setting('aib.d'), current_setting('aib.cl'))) = '23514'
  and teste.ain(format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''causado_por'')',
    current_setting('aib.d'), current_setting('aib.cr'))) = 'aceito');
reset role;

-- =====================================================================
-- AIB06: tomar de outra pessoa (255, 256, 257)
-- =====================================================================
select set_config('request.jwt.claims', '', false);
select set_config('aib.t', pg_temp.aib_incidente('AIB corrida', 2)::text, false),
       set_config('aib.n', pg_temp.aib_incidente('AIB aviso', 2)::text, false),
       set_config('aib.e', pg_temp.aib_incidente('AIB esperado', 2)::text, false),
       set_config('aib.v', pg_temp.aib_incidente('AIB vazio', null)::text, false),
       set_config('aib.f', pg_temp.aib_incidente('AIB filho', null, current_setting('aib.gf')::bigint)::text, false);
select set_config('aib.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect(c, current_setting('aib.conexao')) from unnest(array['aib_c1', 'aib_c2']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['aib_c1', 'aib_c2']) c;
select set_config('aib.pid_c2', (select pid::text from dblink('aib_c2', 'select pg_backend_pid()') as t (pid int)), false);
select dblink_exec('aib_c1', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.aib_id(1)));
select dblink_exec('aib_c2', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.aib_id(5)));
select dblink_exec(c, 'set role authenticated') from unnest(array['aib_c1', 'aib_c2']) c;
create function pg_temp.aib_aguarda() returns void language plpgsql as $$
declare v_ate timestamptz := clock_timestamp() + interval '5 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    exit when dblink_is_busy('aib_c2') = 0;
    exit when exists (select 1 from pg_stat_activity a
                       where a.pid = current_setting('aib.pid_c2')::int and a.wait_event_type = 'Lock');
    exit when clock_timestamp() > v_ate;
    perform pg_sleep(0.02);
  end loop;
end $$;
select dblink_exec('aib_c1', 'begin');
select * from dblink('aib_c1', format('select public.tomar_registro(%s, %L)::text', current_setting('aib.t'), pg_temp.aib_id(2)))
  as t (r text) \g /dev/null
select dblink_send_query('aib_c2', format('select public.tomar_registro(%s, %L)::text', current_setting('aib.t'), pg_temp.aib_id(2)));
select pg_temp.aib_aguarda();
select dblink_exec('aib_c1', 'commit');
select coalesce((select r from dblink_get_result('aib_c2', false) as t (r text)), '{}') as segunda \gset
select * from dblink_get_result('aib_c2', false) as t (r text) \g /dev/null
select teste.ok('AIB06a duas tomadas com o mesmo esperado: só a primeira grava',
  :'segunda'::jsonb ->> 'resultado' = 'ja_assumido'
  and (:'segunda'::jsonb ->> 'responsavel_id')::uuid = pg_temp.aib_id(1)
  and (select responsavel_id from public.tarefas where id = current_setting('aib.t')::bigint) = pg_temp.aib_id(1), :'segunda');
select dblink_disconnect(c) from unnest(array['aib_c1', 'aib_c2']) c;
select pg_temp.aib_como(1);
set role authenticated;
select set_config('aib.rn', public.tomar_registro(current_setting('aib.n')::bigint, pg_temp.aib_id(2))::text, false);
reset role;
select teste.ok('AIB06b a tomada grava e avisa o responsável anterior, só ele',
  current_setting('aib.rn')::jsonb ->> 'resultado' = 'assumido'
  and (select responsavel_id = pg_temp.aib_id(1) and estado = 'em_atendimento' from public.tarefas where id = current_setting('aib.n')::bigint)
  and (select count(*) = 1 and bool_and(destinatario_id = pg_temp.aib_id(2) and texto like 'Rafaela AIB assumiu%')
         from public.notificacoes_app where tarefa_id = current_setting('aib.n')::bigint and titulo like '%assumido por outra pessoa'),
  current_setting('aib.rn'));
select pg_temp.aib_como(1);
set role authenticated;
select set_config('aib.re', public.tomar_registro(current_setting('aib.e')::bigint, pg_temp.aib_id(5))::text, false);
reset role;
select teste.ok('AIB06c responsável diferente do esperado não grava e devolve quem está',
  current_setting('aib.re')::jsonb @> jsonb_build_object('resultado', 'ja_assumido', 'responsavel_id', pg_temp.aib_id(2),
    'responsavel_nome', 'Joana AIB')
  and (select responsavel_id from public.tarefas where id = current_setting('aib.e')::bigint) = pg_temp.aib_id(2),
  current_setting('aib.re'));
select pg_temp.aib_como(8);
set role authenticated;
select teste.ok('AIB06d quem atende só pelo grupo pai não toma',
  privado.pode_atender_tarefa(current_setting('aib.f')::bigint)
  and teste.ain(format('perform public.tomar_registro(%s, null)', current_setting('aib.f'))) = '42501');
reset role;
select pg_temp.aib_como(1);
set role authenticated;
select set_config('aib.rv', public.tomar_registro(current_setting('aib.v')::bigint, pg_temp.aib_id(2))::text, false);
reset role;
select teste.ok('AIB06e sem responsável e com esperado: ja_assumido com nulos, sem gravar',
  current_setting('aib.rv')::jsonb ->> 'resultado' = 'ja_assumido'
  and current_setting('aib.rv')::jsonb -> 'responsavel_id' = 'null'::jsonb
  and current_setting('aib.rv')::jsonb -> 'responsavel_nome' = 'null'::jsonb
  and (select responsavel_id is null from public.tarefas where id = current_setting('aib.v')::bigint),
  current_setting('aib.rv'));
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB06f sem responsável e sem esperado assume; o próprio responsável é ja_responsavel',
  teste.ain(format('perform public.tomar_registro(%s, null)', current_setting('aib.v'))) = 'aceito'
  and public.tomar_registro(current_setting('aib.n')::bigint, null) ->> 'resultado' = 'ja_responsavel'
  and teste.ain('perform public.tomar_registro(999999999, null)') = 'P0002');
reset role;
select teste.ok('AIB06g quem assume o registro sem dono não gera aviso',
  not exists (select 1 from public.notificacoes_app where tarefa_id = current_setting('aib.v')::bigint));

-- =====================================================================
-- AIB17: a guarda de sessão das funções da entrega (13, 77)
-- =====================================================================
create function pg_temp.aib_tres() returns text language sql as $$
  select concat_ws(' ',
    teste.ain(format('perform public.registrar_incidente_atendimento(%L::jsonb)', pg_temp.aib_dados())),
    teste.ain(format('perform public.ler_mudancas_recentes_do_servico(%s)', current_setting('aib.s1'))),
    teste.ain(format('perform public.tomar_registro(%s, null)', current_setting('aib.v'))));
$$;
grant execute on function pg_temp.aib_tres() to public;
begin;
update public.perfis set ativo = false where id = pg_temp.aib_id(1);
select pg_temp.aib_como(1);
set local role authenticated;
select pg_temp.aib_tres() as inativa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB17a conta inativa é recusada nas três', :'inativa' = '42501 42501 42501', :'inativa');
begin;
update public.perfis set sessoes_encerradas_em = now() where id = pg_temp.aib_id(1);
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.aib_id(1), 'role', 'authenticated', 'aal', 'aal2',
  'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now()) - 600)))::text, false);
set local role authenticated;
select pg_temp.aib_tres() as antiga \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB17b sessão anterior ao corte é recusada nas três', :'antiga' = '42501 42501 42501', :'antiga');
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
select pg_temp.aib_como(1, 'aal1');
set local role authenticated;
select pg_temp.aib_tres() as semmfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB17c sem o segundo fator exigido é recusada nas três', :'semmfa' = '42501 42501 42501', :'semmfa');
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB17d e com a sessão válida as três respondem', pg_temp.aib_tres() = 'aceito aceito aceito', pg_temp.aib_tres());
reset role;
select set_config('request.jwt.claims', '', false);

-- AIB18: a forma das respostas que lib/dados/atendimento.ts lê com esquema
-- estrito. Chave nova ou a menos aqui exige o esquema e a fixture.
create function pg_temp.aib_chaves(p jsonb) returns text language sql immutable as $$
  select string_agg(k, ',' order by k) from jsonb_object_keys(p) k;
$$;
grant execute on function pg_temp.aib_chaves(jsonb) to public;
select set_config('aib.forma', pg_temp.aib_incidente('AIB forma', 2)::text, false);
select pg_temp.aib_como(1);
set role authenticated;
begin;
select pg_temp.aib_chaves(public.registrar_incidente_atendimento(pg_temp.aib_dados())) as f_registrar,
       pg_temp.aib_chaves(public.ler_mudancas_recentes_do_servico(current_setting('aib.s1')::bigint) -> 'mudancas' -> 0) as f_mudanca,
       pg_temp.aib_chaves(public.tomar_registro(current_setting('aib.forma')::bigint, pg_temp.aib_id(5))) as f_ja,
       pg_temp.aib_chaves(public.tomar_registro(current_setting('aib.forma')::bigint, pg_temp.aib_id(2))) as f_assumido \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB18a a resposta do registro', :'f_registrar' = 'causa,estado,id,incidente_grave,numero,prioridade,versao', :'f_registrar');
select teste.ok('AIB18b cada mudança recente', :'f_mudanca' = 'estado,fechada_em,id,numero,titulo', :'f_mudanca');
select teste.ok('AIB18c a tomada que mudou de mãos', :'f_ja' = 'id,numero,responsavel_id,responsavel_nome,resultado,versao', :'f_ja');
select teste.ok('AIB18d a tomada que grava', :'f_assumido' = 'estado,id,numero,resultado,versao', :'f_assumido');
