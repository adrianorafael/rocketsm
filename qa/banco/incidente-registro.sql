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

-- =====================================================================
-- Entrega B2 (seção 17): ajuste de prioridade, impacto e urgência,
-- escalonamento e incidente grave. Provas 258 a 269, 318, 320, 321, 323 a
-- 327 e 332 a 337. Pessoas novas: 10 Cora (coordenadora de A), 11 Celso
-- (coordenador de N2, o grupo de suporte do serviço), 12 Ada
-- (administradora), 13 Lúcio (coordenador de A e do grupo do lote, do
-- lote), 14 Admin do lote, 15 Caio (coordenador de A), 16 Isa (perfil
-- isolado, coordenadora de A).
-- =====================================================================
insert into auth.users (id, email)
select pg_temp.aib_id(n), teste.em('aib' || n) from generate_series(10, 16) n;
insert into public.perfis (id, nome, email)
select pg_temp.aib_id(n),
       (array['Cora AIB', 'Celso AIB', 'Ada AIB', 'Lúcio AIB', 'Admin lote AIB', 'Caio AIB', 'Isa AIB'])[n - 9],
       teste.em('aib' || n)
  from generate_series(10, 16) n;
update public.perfis set lote_demo_id = pg_temp.aib_id(900) where id in (pg_temp.aib_id(13), pg_temp.aib_id(14), pg_temp.aib_id(16));
insert into public.papeis_usuario (usuario_id, papel)
select pg_temp.aib_id(n), p from (values (10, 'coordenador'), (11, 'coordenador'), (12, 'administrador'),
                                         (13, 'coordenador'), (14, 'administrador'), (15, 'coordenador'),
                                         (16, 'coordenador')) x (n, p);
insert into public.grupos (nome) values ('AIB N2'), ('AIB N2 sem incidente');
insert into public.grupos (nome, finalidade) values ('AIB N2 aprovação', 'aprovacao');
insert into public.grupos (nome, lote_demo_id) values ('AIB N2 lote', pg_temp.aib_id(900));
select set_config('aib.n2', (select id::text from public.grupos where nome = 'AIB N2'), false),
       set_config('aib.n2si', (select id::text from public.grupos where nome = 'AIB N2 sem incidente'), false),
       set_config('aib.n2ap', (select id::text from public.grupos where nome = 'AIB N2 aprovação'), false),
       set_config('aib.n2lt', (select id::text from public.grupos where nome = 'AIB N2 lote'), false);
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('aib.n2si')::bigint, 'incidente', 'ler_atribuidos');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select current_setting(g)::bigint, pg_temp.aib_id(n), true
  from (values ('aib.ga', 10), ('aib.ga', 13), ('aib.ga', 15), ('aib.ga', 16), ('aib.n2', 11), ('aib.gl', 13),
               ('aib.n2si', 11), ('aib.n2ap', 11), ('aib.n2lt', 13)) m (g, n);
update public.servicos set grupo_suporte_id = current_setting('aib.n2')::bigint where id = current_setting('aib.s1')::bigint;

-- Incidente do dono com impacto, urgência e, opcionalmente, estado, piso e grave.
create function pg_temp.aib_inc(p_titulo text, p_impacto text default 'medio', p_urgencia text default 'media',
                                p_estado text default 'em_atendimento', p_resp int default 1, p_grupo text default 'aib.ga',
                                p_grave boolean default false, p_piso text default null, p_sensivel boolean default false,
                                p_solicitante int default 4)
returns bigint language plpgsql as $$
declare v bigint; v_g bigint := current_setting(p_grupo)::bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, responsavel_id, impacto, urgencia,
                              categoria_id, servico_id, sensivel, grupo_restrito_id, lote_demo_id)
  values ('incidente', 'novo', p_titulo, pg_temp.aib_id(p_solicitante), v_g, case when p_resp is not null then pg_temp.aib_id(p_resp) end,
          p_impacto, p_urgencia, current_setting('aib.cat')::bigint, current_setting('aib.s1')::bigint,
          p_sensivel, case when p_sensivel then v_g end,
          (select g.lote_demo_id from public.grupos g where g.id = v_g))
  returning id into v;
  insert into public.incidentes (id) values (v);
  set local session_replication_role = replica;
  update public.tarefas set estado = p_estado, piso_de_prioridade = coalesce(p_piso, piso_de_prioridade),
         prioridade = coalesce(p_piso, prioridade),
         resolvido_em = case when p_estado = 'resolvido' then now() end
   where id = v;
  update public.incidentes set incidente_grave = p_grave,
         codigo_resolucao = case when p_estado = 'resolvido' then 'resolvido_definitivo' end,
         notas_resolucao = case when p_estado = 'resolvido' then 'Solução completa e bem detalhada' end
   where id = v;
  set local session_replication_role = origin;
  return v;
end $$;
create function pg_temp.aib_v(p_id text) returns int language sql stable security definer as $$
  select versao from public.tarefas where id = current_setting(p_id)::bigint;
$$;
grant execute on function pg_temp.aib_v(text) to public;
create function pg_temp.aib_campo(p_id text, p_campo text) returns text language plpgsql stable security definer as $$
declare r text;
begin
  execute format('select (to_jsonb(t) || to_jsonb(i)) ->> %L from public.tarefas t join public.incidentes i using (id) where t.id = %s',
                 p_campo, current_setting(p_id)) into r;
  return r;
end $$;
grant execute on function pg_temp.aib_campo(text, text) to public;
select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'privado' and p.proname = 'avisar_pessoas_com_tipo') as aib_tem_aviso \gset

begin;
select set_config('aib.p7', pg_temp.aib_inc('AIB ajuste')::text, false),
       set_config('aib.p7r', pg_temp.aib_inc('AIB ajuste resolvido', p_estado => 'resolvido')::text, false),
       set_config('aib.p7rv', pg_temp.aib_inc('AIB volta resolvido', p_estado => 'resolvido')::text, false),
       set_config('aib.p8', pg_temp.aib_inc('AIB ajuste do dono')::text, false),
       set_config('aib.p9a', pg_temp.aib_inc('AIB impacto')::text, false),
       set_config('aib.p9c', pg_temp.aib_inc('AIB piso', p_piso => 'P2')::text, false),
       set_config('aib.p9d', pg_temp.aib_inc('AIB sem piso')::text, false),
       set_config('aib.p9e', pg_temp.aib_inc('AIB impacto resolvido', p_estado => 'resolvido')::text, false);
commit;
set session_replication_role = replica;
update public.tarefas set prioridade = 'P1', prioridade_ajustada = true, motivo_ajuste_prioridade = 'Ajuste antigo de teste'
 where id = current_setting('aib.p7rv')::bigint;
set session_replication_role = origin;

-- =====================================================================
-- AIB07: ajustar e voltar à calculada (258, 334)
-- =====================================================================
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB07b o agente do grupo não ajusta a prioridade',
  teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''Cliente estratégico parado'')', current_setting('aib.p7'), pg_temp.aib_v('aib.p7'))) = '42501');
reset role;
select pg_temp.aib_como(10);
set role authenticated;
select teste.ok('AIB07f motivo curto, igual à calculada e versão velha são recusados',
  teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''curto'')', current_setting('aib.p7'), pg_temp.aib_v('aib.p7'))) = '22023'
  and teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P3'', ''Cliente estratégico parado'')', current_setting('aib.p7'), pg_temp.aib_v('aib.p7'))) = '22023'
  and teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''Cliente estratégico parado'')', current_setting('aib.p7'), pg_temp.aib_v('aib.p7') - 1)) = '40001'
  and teste.ain(format('perform public.voltar_prioridade_calculada(%s, %s)', current_setting('aib.p7'), pg_temp.aib_v('aib.p7'))) = '22023');
select set_config('aib.r7', public.ajustar_prioridade(current_setting('aib.p7')::bigint, pg_temp.aib_v('aib.p7'), 'P1',
  'Cliente estratégico parado')::text, false);
select teste.ok('AIB07d ajustar é recusado em resolvido',
  teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''Cliente estratégico parado'')', current_setting('aib.p7r'), pg_temp.aib_v('aib.p7r'))) = '23514');
select teste.ok('AIB07e voltar é recusado em resolvido',
  teste.ain(format('perform public.voltar_prioridade_calculada(%s, %s)', current_setting('aib.p7rv'), pg_temp.aib_v('aib.p7rv'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB07a a coordenadora ajusta: P1 marcado, com motivo, sem piso, e o evento sem o motivo',
  current_setting('aib.r7')::jsonb @> '{"prioridade":"P1","calculada":"P3"}'
  and pg_temp.aib_campo('aib.p7', 'prioridade') = 'P1' and pg_temp.aib_campo('aib.p7', 'prioridade_ajustada') = 'true'
  and pg_temp.aib_campo('aib.p7', 'motivo_ajuste_prioridade') = 'Cliente estratégico parado'
  and pg_temp.aib_campo('aib.p7', 'piso_de_prioridade') is null
  and exists (select 1 from public.eventos_atividade e where e.tarefa_id = current_setting('aib.p7')::bigint
               and e.tipo_evento = 'prioridade_alterada' and e.visibilidade = 'interna'
               and e.dados = '{"de":"P3","para":"P1","ajuste":true}'::jsonb and e.ator_id = pg_temp.aib_id(10)),
  current_setting('aib.r7'));

-- =====================================================================
-- AIB08: o registro ajustado pela Data API e pelo dono (259, 324)
-- =====================================================================
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB08a a volta à matriz pelo PATCH é recusada no registro ajustado',
  teste.ain(format('update public.tarefas set prioridade = ''P3'' where id = %s', current_setting('aib.p7'))) = '23514');
select teste.ok('AIB07c o agente não volta à calculada',
  teste.ain(format('perform public.voltar_prioridade_calculada(%s, %s)', current_setting('aib.p7'), pg_temp.aib_v('aib.p7'))) = '42501');
reset role;
select pg_temp.aib_como(10);
set role authenticated;
select public.ajustar_prioridade(current_setting('aib.p8')::bigint, pg_temp.aib_v('aib.p8'), 'P2', 'Diretoria aguardando resposta') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set prioridade = 'P1' where id = current_setting('aib.p8')::bigint;
select teste.ok('AIB08b a escrita do dono na prioridade apaga a marca e o motivo',
  pg_temp.aib_campo('aib.p8', 'prioridade') = 'P1' and pg_temp.aib_campo('aib.p8', 'prioridade_ajustada') = 'false'
  and pg_temp.aib_campo('aib.p8', 'motivo_ajuste_prioridade') is null);
select pg_temp.aib_como(10);
set role authenticated;
select set_config('aib.r7v', public.voltar_prioridade_calculada(current_setting('aib.p7')::bigint, pg_temp.aib_v('aib.p7'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB07g voltar à calculada: P3 pela matriz, sem marca nem motivo, com o evento',
  pg_temp.aib_campo('aib.p7', 'prioridade') = 'P3' and pg_temp.aib_campo('aib.p7', 'prioridade_ajustada') = 'false'
  and pg_temp.aib_campo('aib.p7', 'motivo_ajuste_prioridade') is null
  and exists (select 1 from public.eventos_atividade e where e.tarefa_id = current_setting('aib.p7')::bigint
               and e.dados = '{"de":"P1","para":"P3","ajuste":false}'::jsonb),
  current_setting('aib.r7v'));

-- =====================================================================
-- AIB09: impacto e urgência (260, 264, 334)
-- =====================================================================
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB09c baixar a urgência não leva abaixo do piso',
  (select public.alterar_impacto_e_urgencia(current_setting('aib.p9c')::bigint, pg_temp.aib_v('aib.p9c'), 'medio', 'baixa') ->> 'prioridade') = 'P2');
-- A chamada e a conferência do piso em comandos separados: a leitura stable
-- no mesmo comando não veria o efeito do update.
select set_config('aib.r9d', public.alterar_impacto_e_urgencia(current_setting('aib.p9d')::bigint, pg_temp.aib_v('aib.p9d'), 'alto', 'alta') ->> 'prioridade', false);
select teste.ok('AIB09d subir pela matriz não cria piso',
  current_setting('aib.r9d') = 'P1' and pg_temp.aib_campo('aib.p9d', 'piso_de_prioridade') is null,
  coalesce(pg_temp.aib_campo('aib.p9d', 'piso_de_prioridade'), 'sem piso'));
select teste.ok('AIB09e impacto e urgência recusados em resolvido',
  teste.ain(format('perform public.alterar_impacto_e_urgencia(%s, %s, ''alto'', ''alta'')', current_setting('aib.p9e'), pg_temp.aib_v('aib.p9e'))) = '23514');
select teste.ok('AIB09f nada mudou é 22023',
  teste.ain(format('perform public.alterar_impacto_e_urgencia(%s, %s, ''medio'', ''media'')', current_setting('aib.p9a'), pg_temp.aib_v('aib.p9a'))) = '22023');
reset role;
select pg_temp.aib_como(10);
set role authenticated;
select public.ajustar_prioridade(current_setting('aib.p9a')::bigint, pg_temp.aib_v('aib.p9a'), 'P2', 'Evento da diretoria hoje') \g /dev/null
reset role;
select pg_temp.aib_como(1);
set role authenticated;
select public.alterar_impacto_e_urgencia(current_setting('aib.p9a')::bigint, pg_temp.aib_v('aib.p9a'), 'baixo', 'baixa') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB09a/b o piso e o ajuste ficam; a matriz não desfaz nenhum dos dois',
  pg_temp.aib_campo('aib.p9c', 'piso_de_prioridade') = 'P2' and pg_temp.aib_campo('aib.p9c', 'urgencia') = 'baixa'
  and pg_temp.aib_campo('aib.p9d', 'piso_de_prioridade') is null
  and pg_temp.aib_campo('aib.p9a', 'prioridade') = 'P2' and pg_temp.aib_campo('aib.p9a', 'prioridade_ajustada') = 'true'
  and pg_temp.aib_campo('aib.p9a', 'impacto') = 'baixo');

-- =====================================================================
-- AIB10 e AIB11: escalar (261, 262, 318, 320, 321, 325, 326, 334 a 337)
-- =====================================================================
begin;
select set_config('aib.e10', pg_temp.aib_inc('AIB escalar')::text, false),
       set_config('aib.e10s', pg_temp.aib_inc('AIB escalar sensível', p_sensivel => true)::text, false),
       set_config('aib.e10h', pg_temp.aib_inc('AIB hierárquico')::text, false),
       set_config('aib.e10r', pg_temp.aib_inc('AIB escalar resolvido', p_estado => 'resolvido')::text, false),
       set_config('aib.e10l', pg_temp.aib_inc('AIB limite', p_resp => 5)::text, false),
       set_config('aib.e11', pg_temp.aib_inc('AIB de fora', p_resp => 3)::text, false),
       set_config('aib.e11l', pg_temp.aib_inc('AIB escalar do lote', p_grupo => 'aib.gl', p_resp => 6, p_solicitante => 7)::text, false);
commit;
create function pg_temp.aib_func(p_id text, p_grupo text) returns text language sql as $$
  select teste.ain(format('perform public.escalar_registro(%s, %s, ''funcional'', ''Precisa do time de banco de dados'', %s, ''N2'')',
                          current_setting(p_id), pg_temp.aib_v(p_id), current_setting(p_grupo)));
$$;
grant execute on function pg_temp.aib_func(text, text) to public;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB10b o funcional recusa registro sensível (e aceita o comum)',
  pg_temp.aib_func('aib.e10s', 'aib.n2') = '23514' and pg_temp.aib_func('aib.e10', 'aib.n2') = 'aceito');
select teste.ok('AIB10c destino de outro lote é recusado', pg_temp.aib_func('aib.e10', 'aib.n2lt') = '22023');
select teste.ok('AIB10d destino de outra finalidade é recusado', pg_temp.aib_func('aib.e10', 'aib.n2ap') = '22023');
select teste.ok('AIB10e destino que não atende incidente é recusado', pg_temp.aib_func('aib.e10', 'aib.n2si') = '22023');
select teste.ok('AIB10i escalar é recusado em resolvido', pg_temp.aib_func('aib.e10r', 'aib.n2') = '23514');
select set_config('aib.r10', public.escalar_registro(current_setting('aib.e10')::bigint, pg_temp.aib_v('aib.e10'), 'funcional',
  'Precisa do time de banco de dados', current_setting('aib.n2')::bigint, 'N2')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB10a o funcional muda o grupo, solta o responsável de fora, avisa a coordenação do destino e registra',
  pg_temp.aib_campo('aib.e10', 'grupo_atribuido_id') = current_setting('aib.n2')
  and pg_temp.aib_campo('aib.e10', 'responsavel_id') is null
  and (current_setting('aib.r10')::jsonb ->> 'avisados')::int = 1
  and exists (select 1 from public.notificacoes_app n where n.tarefa_id = current_setting('aib.e10')::bigint
               and n.destinatario_id = pg_temp.aib_id(11))
  and exists (select 1 from public.escalonamentos e where e.tarefa_id = current_setting('aib.e10')::bigint
               and e.tipo = 'funcional' and e.nivel = 'N2' and e.autor_id = pg_temp.aib_id(1)
               and e.grupo_de_id = current_setting('aib.ga')::bigint and e.grupo_para_id = current_setting('aib.n2')::bigint)
  and exists (select 1 from public.eventos_atividade e where e.tarefa_id = current_setting('aib.e10')::bigint
               and e.tipo_evento = 'escalado' and e.visibilidade = 'interna' and not e.dados ? 'motivo')
  and exists (select 1 from public.notas_privadas n where n.tarefa_id = current_setting('aib.e10')::bigint
               and n.corpo = 'Escalado (funcional, N2): Precisa do time de banco de dados'),
  current_setting('aib.r10'));
-- O hierárquico pela coordenadora: ela não é avisada; Caio sim; Lúcio e Isa, do lote, não.
select pg_temp.aib_como(10);
set role authenticated;
select set_config('aib.r10h', public.escalar_registro(current_setting('aib.e10h')::bigint, pg_temp.aib_v('aib.e10h'),
  'hierarquico', 'Cliente cobrando o diretor')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB10g o hierárquico não avisa a autora coordenadora (e avisa o outro coordenador)',
  not exists (select 1 from public.notificacoes_app n where n.tarefa_id = current_setting('aib.e10h')::bigint
               and n.destinatario_id = pg_temp.aib_id(10))
  and exists (select 1 from public.notificacoes_app n where n.tarefa_id = current_setting('aib.e10h')::bigint
               and n.destinatario_id = pg_temp.aib_id(15)),
  current_setting('aib.r10h'));
select teste.ok('AIB10h o hierárquico não avisa coordenador de outro lote',
  not exists (select 1 from public.notificacoes_app n where n.tarefa_id = current_setting('aib.e10h')::bigint
               and n.destinatario_id in (pg_temp.aib_id(13), pg_temp.aib_id(16)))
  and pg_temp.aib_campo('aib.e10h', 'grupo_atribuido_id') = current_setting('aib.ga'));
-- Limite: dez por hora passam, o 11º é 54000 (Lia, só neste caso).
create function pg_temp.aib_dez() returns int language plpgsql as $$
declare v_n int := 0;
begin
  for i in 1..10 loop
    perform public.escalar_registro(current_setting('aib.e10l')::bigint, pg_temp.aib_v('aib.e10l'),
                                    'hierarquico', 'Cliente cobrando o diretor');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
grant execute on function pg_temp.aib_dez() to public;
select pg_temp.aib_como(5);
set role authenticated;
select pg_temp.aib_dez() as aib_dez \gset
select teste.ok('AIB10f o 11º escalonamento na hora é 54000',
  :aib_dez = 10
  and teste.ain(format('perform public.escalar_registro(%s, %s, ''hierarquico'', ''Cliente cobrando o diretor'')',
                       current_setting('aib.e10l'), pg_temp.aib_v('aib.e10l'))) = '54000');
reset role;
select pg_temp.aib_como(3);
set role authenticated;
select teste.ok('AIB11a o responsável que não é do grupo não escala',
  teste.ain(format('perform public.escalar_registro(%s, %s, ''hierarquico'', ''Cliente cobrando o diretor'')',
                   current_setting('aib.e11'), pg_temp.aib_v('aib.e11'))) = '42501');
reset role;
select pg_temp.aib_como(6);
set role authenticated;
select public.escalar_registro(current_setting('aib.e11l')::bigint, pg_temp.aib_v('aib.e11l'), 'hierarquico',
  'Cliente do lote cobrando') \g /dev/null
select teste.ok('AIB11e o perfil isolado lê o escalonamento do lote e não o do registro real',
  (select count(*) from public.escalonamentos where tarefa_id = current_setting('aib.e11l')::bigint) = 1
  and (select count(*) from public.escalonamentos where tarefa_id = current_setting('aib.e10h')::bigint) = 0);
reset role;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB11b ninguém grava em escalonamentos pela Data API',
  teste.ain(format('insert into public.escalonamentos (tarefa_id, tipo) values (%s, ''hierarquico'')', current_setting('aib.e10h'))) = '42501'
  and (select count(*) from public.escalonamentos where tarefa_id = current_setting('aib.e10h')::bigint) = 1);
reset role;
select pg_temp.aib_como(4);
set role authenticated;
select teste.ok('AIB11c a solicitante não lê os escalonamentos do próprio incidente',
  (select count(*) from public.escalonamentos where tarefa_id = current_setting('aib.e10h')::bigint) = 0
  and exists (select 1 from public.tarefas where id = current_setting('aib.e10h')::bigint));
reset role;
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente', 'coordenador'] where id;
select pg_temp.aib_como(1, 'aal1');
set local role authenticated;
select (select count(*) from public.escalonamentos where tarefa_id = current_setting('aib.e10h')::bigint) as aib_semmfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB11d sessão sem o segundo fator exigido não lê escalonamentos', :aib_semmfa = 0, :'aib_semmfa');

-- =====================================================================
-- AIB12: o tipo novo nos consumidores de eventos
-- =====================================================================
select teste.ok('AIB12a o evento escalado não vai ao webhook nem ao canal do grupo',
  privado.evento_de_webhook('incidente', 'escalado', '{}'::jsonb) is null
  and not exists (select 1 from public.eventos_atividade e
                   where e.tipo_evento = 'escalado' and e.visibilidade <> 'interna'));

-- =====================================================================
-- AIB13: P1 não nasce grave e resolve sem problema (D-B12)
-- =====================================================================
begin;
select set_config('aib.p13', pg_temp.aib_inc('AIB P1 pela urgência')::text, false),
       set_config('aib.p13d', pg_temp.aib_inc('AIB P1 do dono')::text, false);
commit;
update public.tarefas set prioridade = 'P1' where id = current_setting('aib.p13d')::bigint;
select pg_temp.aib_como(1);
set role authenticated;
select set_config('aib.r13', public.registrar_incidente_atendimento(pg_temp.aib_dados(
  jsonb_build_object('impacto', 'alto', 'urgencia', 'alta', 'categoria_id', current_setting('aib.cat')::bigint)))::text, false);
select public.alterar_impacto_e_urgencia(current_setting('aib.p13')::bigint, pg_temp.aib_v('aib.p13'), 'alto', 'alta') \g /dev/null
select teste.ok('AIB13 P1 por todas as portas sem marca de grave, e resolve sem problema',
  pg_temp.aib_campo('aib.p13', 'prioridade') = 'P1' and pg_temp.aib_campo('aib.p13', 'incidente_grave') = 'false'
  and pg_temp.aib_campo('aib.p13d', 'incidente_grave') = 'false'
  and (current_setting('aib.r13')::jsonb ->> 'incidente_grave') = 'false'
  and teste.ain(format('perform public.resolver_incidente(%s, %s, ''resolvido_definitivo'', ''Solução completa e bem detalhada'')',
                       current_setting('aib.p13'), pg_temp.aib_v('aib.p13'))) = 'aceito');
reset role;
select set_config('request.jwt.claims', '', false);

-- =====================================================================
-- AIB14 a AIB16: incidente grave (263, 265 a 268, 323, 327, 332 a 334)
-- =====================================================================
begin;
select set_config('aib.g14', pg_temp.aib_inc('AIB grave P2', 'alto', 'media', p_resp => null)::text, false),
       set_config('aib.g14p3', pg_temp.aib_inc('AIB grave P3')::text, false),
       set_config('aib.g14p1', pg_temp.aib_inc('AIB grave P1', 'alto', 'alta', p_grave => true)::text, false),
       set_config('aib.g14r', pg_temp.aib_inc('AIB grave resolvido', 'alto', 'media', 'resolvido')::text, false),
       set_config('aib.g16', pg_temp.aib_inc('AIB grave sem problema', 'alto', 'media', p_grave => true)::text, false),
       set_config('aib.g16d', pg_temp.aib_inc('AIB grave justificado', 'alto', 'media', p_grave => true)::text, false),
       set_config('aib.g16r', pg_temp.aib_inc('AIB grave resolvido sem justificar', 'alto', 'media', 'resolvido', p_grave => true)::text, false);
commit;
create function pg_temp.aib_grave(p_id text, p_grave boolean) returns text language sql as $$
  select teste.ain(format('perform public.definir_incidente_grave(%s, %s, %L, ''Parada geral do faturamento'')',
                          current_setting(p_id), pg_temp.aib_v(p_id), p_grave));
$$;
grant execute on function pg_temp.aib_grave(text, boolean) to public;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB14a o agente não declara incidente grave', pg_temp.aib_grave('aib.g14', true) = '42501');
select teste.ok('AIB16b o agente não justifica o encerramento sem análise de causa',
  teste.ain(format('perform public.justificar_sem_analise_de_causa(%s, %s, ''Falha pontual de energia no prédio'')',
                   current_setting('aib.g16d'), pg_temp.aib_v('aib.g16d'))) = '42501');
select teste.ok('AIB16a o grave sem problema vinculado não resolve',
  teste.ain(format('perform public.resolver_incidente(%s, %s, ''resolvido_definitivo'', ''Solução completa e bem detalhada'')',
                   current_setting('aib.g16'), pg_temp.aib_v('aib.g16'))) = '23514');
select teste.ok('AIB16c sem_analise_de_causa não nasce verdadeiro pela Data API',
  teste.ain(format('insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, grupo_atribuido_id, canal_abertura, impacto, urgencia) values (''incidente'', ''novo'', ''forjado'', %L, auth.uid(), %s, ''agente'', ''medio'', ''media''); insert into public.incidentes (id, sem_analise_de_causa) values (currval(pg_get_serial_sequence(''public.tarefas'', ''id'')), true)',
                   pg_temp.aib_id(4), current_setting('aib.ga'))) = '42501'
  and teste.ain(format('insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, grupo_atribuido_id, canal_abertura, impacto, urgencia) values (''incidente'', ''novo'', ''forjado'', %L, auth.uid(), %s, ''agente'', ''medio'', ''media''); insert into public.incidentes (id) values (currval(pg_get_serial_sequence(''public.tarefas'', ''id'')))',
                   pg_temp.aib_id(4), current_setting('aib.ga'))) = 'aceito');
reset role;
select pg_temp.aib_como(10);
set role authenticated;
select teste.ok('AIB14b declarar em P3 é recusado', pg_temp.aib_grave('aib.g14p3', true) = '23514');
select teste.ok('AIB14c a coordenadora não marca grave pelo update direto',
  teste.ain(format('update public.incidentes set incidente_grave = true where id = %s', current_setting('aib.g14'))) = '42501');
select teste.ok('AIB14d retirar de P1 é recusado', pg_temp.aib_grave('aib.g14p1', false) = '23514');
select teste.ok('AIB14e declarar em resolvido é recusado', pg_temp.aib_grave('aib.g14r', true) = '23514');
select teste.ok('AIB16f justificar em resolvido é recusado',
  teste.ain(format('perform public.justificar_sem_analise_de_causa(%s, %s, ''Falha pontual de energia no prédio'')',
                   current_setting('aib.g16r'), pg_temp.aib_v('aib.g16r'))) = '23514');
select public.justificar_sem_analise_de_causa(current_setting('aib.g16d')::bigint, pg_temp.aib_v('aib.g16d'),
  'Falha pontual de energia no prédio') \g /dev/null
reset role;
-- Justificado, resolve; reaberto, volta a exigir.
select pg_temp.aib_como(1);
set role authenticated;
select public.resolver_incidente(current_setting('aib.g16d')::bigint, pg_temp.aib_v('aib.g16d'), 'resolvido_definitivo',
  'Solução completa e bem detalhada') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select pg_temp.aib_campo('aib.g16d', 'estado') as aib_g16d_estado \gset
update public.tarefas set estado = 'em_atendimento' where id = current_setting('aib.g16d')::bigint;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB16d justificado resolve, e o reaberto volta a exigir problema ou justificativa',
  :'aib_g16d_estado' = 'resolvido' and pg_temp.aib_campo('aib.g16d', 'sem_analise_de_causa') = 'false'
  and teste.ain(format('perform public.resolver_incidente(%s, %s, ''resolvido_definitivo'', ''Solução completa e bem detalhada'')',
                       current_setting('aib.g16d'), pg_temp.aib_v('aib.g16d'))) = '23514',
  :'aib_g16d_estado');
reset role;
select set_config('request.jwt.claims', '', false);

\if :aib_tem_aviso
select pg_temp.aib_como(10);
set role authenticated;
select teste.ok('AIB14f retirar de P2 é aceito', pg_temp.aib_grave('aib.g16', false) = 'aceito');
select set_config('aib.r14', public.definir_incidente_grave(current_setting('aib.g14')::bigint, pg_temp.aib_v('aib.g14'), true,
  'Parada geral do faturamento')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select count(*) as aib_avisos from public.notificacoes_app n
 where n.titulo = (select numero from public.tarefas where id = current_setting('aib.g14')::bigint) || ' foi declarado incidente grave' \gset
select teste.ok('AIB15a declarar avisa a coordenação do grupo e do suporte e a administração, e atribui à coordenadora',
  pg_temp.aib_campo('aib.g14', 'incidente_grave') = 'true' and pg_temp.aib_campo('aib.g14', 'responsavel_id') = pg_temp.aib_id(10)::text
  and exists (select 1 from public.notas_privadas where tarefa_id = current_setting('aib.g14')::bigint
               and corpo = 'Incidente grave declarado: Parada geral do faturamento')
  and (select count(*) from public.notificacoes_app n
        where n.titulo = (select numero from public.tarefas where id = current_setting('aib.g14')::bigint) || ' foi declarado incidente grave'
          and n.destinatario_id in (pg_temp.aib_id(10), pg_temp.aib_id(11), pg_temp.aib_id(12), pg_temp.aib_id(15))) = 4
  and not exists (select 1 from public.notificacoes_app n
        where n.titulo = (select numero from public.tarefas where id = current_setting('aib.g14')::bigint) || ' foi declarado incidente grave'
          and n.destinatario_id = pg_temp.aib_id(1)),
  current_setting('aib.r14'));
select teste.ok('AIB15c coordenador e administrador de outro lote não são avisados',
  :aib_avisos > 0
  and not exists (select 1 from public.notificacoes_app n
        where n.titulo = (select numero from public.tarefas where id = current_setting('aib.g14')::bigint) || ' foi declarado incidente grave'
          and n.destinatario_id in (pg_temp.aib_id(13), pg_temp.aib_id(14), pg_temp.aib_id(16))));
select pg_temp.aib_como(10);
set role authenticated;
select pg_temp.aib_grave('aib.g14', true) as aib_de_novo \gset
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB15b declarar de novo é 22023 e não avisa outra vez',
  :'aib_de_novo' = '22023'
  and (select count(*) from public.notificacoes_app n
        where n.titulo = (select numero from public.tarefas where id = current_setting('aib.g14')::bigint) || ' foi declarado incidente grave') = :aib_avisos,
  :'aib_de_novo');
\endif

-- =====================================================================
-- AIB19: a guarda de sessão das seis funções de ação (13, 77, 269) e o
-- perfil isolado. Cada chamada seria aceita com a sessão válida.
-- =====================================================================
begin;
select set_config('aib.s19', pg_temp.aib_inc('AIB guarda', 'alto', 'media', p_resp => null)::text, false),
       set_config('aib.s19g', pg_temp.aib_inc('AIB guarda grave', 'alto', 'media', p_grave => true)::text, false);
commit;
create function pg_temp.aib_seis() returns text[] language sql as $$
  select array[
    teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''Cliente estratégico parado'')', current_setting('aib.s19'), pg_temp.aib_v('aib.s19'))),
    teste.ain(format('perform public.ajustar_prioridade(%s, %s, ''P1'', ''Cliente estratégico parado''); perform public.voltar_prioridade_calculada(%s, (select versao from public.tarefas where id = %s))', current_setting('aib.s19'), pg_temp.aib_v('aib.s19'), current_setting('aib.s19'), current_setting('aib.s19'))),
    teste.ain(format('perform public.alterar_impacto_e_urgencia(%s, %s, ''alto'', ''alta'')', current_setting('aib.s19'), pg_temp.aib_v('aib.s19'))),
    teste.ain(format('perform public.escalar_registro(%s, %s, ''hierarquico'', ''Cliente cobrando o diretor'')', current_setting('aib.s19'), pg_temp.aib_v('aib.s19'))),
    teste.ain(format('perform public.definir_incidente_grave(%s, %s, false, ''Parada geral do faturamento'')', current_setting('aib.s19g'), pg_temp.aib_v('aib.s19g'))),
    teste.ain(format('perform public.justificar_sem_analise_de_causa(%s, %s, ''Falha pontual de energia no prédio'')', current_setting('aib.s19g'), pg_temp.aib_v('aib.s19g')))];
$$;
grant execute on function pg_temp.aib_seis() to public;
select pg_temp.aib_como(15);
set role authenticated;
select array_to_string(pg_temp.aib_seis(), ' ') as aib_validas \gset
reset role;
begin;
update public.perfis set ativo = false where id = pg_temp.aib_id(15);
select pg_temp.aib_como(15);
set local role authenticated;
select array_to_string(pg_temp.aib_seis(), ' ') as aib_inativa \gset
rollback;
reset role;
begin;
update public.perfis set sessoes_encerradas_em = now() where id = pg_temp.aib_id(15);
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.aib_id(15), 'role', 'authenticated', 'aal', 'aal2',
  'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now()) - 600)))::text, false);
set local role authenticated;
select array_to_string(pg_temp.aib_seis(), ' ') as aib_antiga \gset
rollback;
reset role;
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente', 'coordenador'] where id;
select pg_temp.aib_como(15, 'aal1');
set local role authenticated;
select r[1] as aib_m1, r[2] as aib_m2, r[3] as aib_m3, r[4] as aib_m4, r[5] as aib_m5, r[6] as aib_m6
  from (select pg_temp.aib_seis() r) x \gset
rollback;
reset role;
select pg_temp.aib_como(16);
set role authenticated;
select array_to_string(pg_temp.aib_seis(), ' ') as aib_isolada \gset
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIB19z com a sessão válida as seis aceitam', :'aib_validas' = 'aceito aceito aceito aceito aceito aceito', :'aib_validas');
select teste.ok('AIB19a conta inativa é recusada nas seis', :'aib_inativa' = '42501 42501 42501 42501 42501 42501', :'aib_inativa');
select teste.ok('AIB19b sessão anterior ao corte é recusada nas seis', :'aib_antiga' = '42501 42501 42501 42501 42501 42501', :'aib_antiga');
select teste.ok('AIB19c sem o segundo fator, ajustar_prioridade recusa', :'aib_m1' = '42501', :'aib_m1');
select teste.ok('AIB19d sem o segundo fator, voltar_prioridade_calculada recusa', :'aib_m2' = '42501', :'aib_m2');
select teste.ok('AIB19e sem o segundo fator, alterar_impacto_e_urgencia recusa', :'aib_m3' = '42501', :'aib_m3');
select teste.ok('AIB19f sem o segundo fator, escalar_registro recusa', :'aib_m4' = '42501', :'aib_m4');
select teste.ok('AIB19g sem o segundo fator, definir_incidente_grave recusa', :'aib_m5' = '42501', :'aib_m5');
select teste.ok('AIB19h sem o segundo fator, justificar_sem_analise_de_causa recusa', :'aib_m6' = '42501', :'aib_m6');
select teste.ok('AIB19i o perfil isolado, coordenador de grupo real, recebe P0002 nas seis',
  :'aib_isolada' = 'P0002 P0002 P0002 P0002 P0002 P0002', :'aib_isolada');

-- =====================================================================
-- AIB20: o que a tela lê pela Data API (`lerEstadoDaB2` e a justificativa
-- da resolução) chega à agente do grupo, sob a RLS e os grants dela. A
-- falha dessa leitura esconde as ações da B2 sem erro, por isso a prova.
-- =====================================================================
\if :aib_tem_aviso
begin;
select set_config('aib.l20', pg_temp.aib_inc('AIB leitura da tela', 'alto', 'media')::text, false);
commit;
select pg_temp.aib_como(10);
set role authenticated;
select public.ajustar_prioridade(current_setting('aib.l20')::bigint, pg_temp.aib_v('aib.l20'), 'P1', 'Recepção parada, cliente aguardando') \g /dev/null
select public.definir_incidente_grave(current_setting('aib.l20')::bigint, pg_temp.aib_v('aib.l20'), true, 'Recepção inteira sem atendimento') \g /dev/null
select public.justificar_sem_analise_de_causa(current_setting('aib.l20')::bigint, pg_temp.aib_v('aib.l20'), 'Falha pontual de energia no prédio') \g /dev/null
select public.escalar_registro(current_setting('aib.l20')::bigint, pg_temp.aib_v('aib.l20'), 'hierarquico', 'Cliente cobrando a diretoria') \g /dev/null
reset role;
select pg_temp.aib_como(1);
set role authenticated;
select teste.ok('AIB20a a agente lê a justificativa, a marca de sensível, o último ajuste, o escalonamento e o nome de quem ajustou',
  (select i.sem_analise_de_causa from public.incidentes i where i.id = current_setting('aib.l20')::bigint)
  and (select not t.sensivel from public.tarefas t where t.id = current_setting('aib.l20')::bigint)
  and (select (e.dados ->> 'ajuste')::boolean and e.ator_id = pg_temp.aib_id(10)
         from public.eventos_atividade e
        where e.tarefa_id = current_setting('aib.l20')::bigint and e.tipo_evento = 'prioridade_alterada'
        order by e.criado_em desc limit 1)
  and (select x.tipo = 'hierarquico' and x.nivel is null from public.escalonamentos x
        where x.tarefa_id = current_setting('aib.l20')::bigint order by x.criado_em desc limit 1)
  and (select p.nome = 'Cora AIB' from public.perfis p where p.id = pg_temp.aib_id(10)));
reset role;
select set_config('request.jwt.claims', '', false);
\endif

-- ---------------------------------------------------------------------
-- AIB21 (PEND-529): a anonimização do registro limpa os textos novos do
-- problema e da mudança e o autor do escalonamento. Numa transação desfeita:
-- um PRB, uma CHG e o INC escalado acima ganham os textos e fecham (com os
-- vinculados, o pai e as filhas, só para a condição da anonimização); o
-- resultado sai por \gset, porque o rollback apaga o resto.
-- ---------------------------------------------------------------------
begin;
select set_config('aib.p21', (select min(id)::text from public.tarefas where tipo = 'problema'), true),
       set_config('aib.m21', (select min(id)::text from public.tarefas where tipo = 'mudanca'), true),
       set_config('aib.e21', (select min(tarefa_id)::text from public.escalonamentos where autor_id is not null), true);
set local session_replication_role = replica;
update public.problemas
   set solucao_definitiva = 'AIB21 sd', justificativa_sem_mudanca = 'AIB21 jsm', justificativa_fechamento = 'AIB21 jf'
 where id = current_setting('aib.p21')::bigint;
update public.mudancas
   set justificativa_sem_teste = 'a', justificativa_risco = 'b', justificativa_emergencia = 'c', justificativa_conflito = 'd',
       justificativa_fora_do_prazo = 'e', justificativa_inicio = 'f', aviso_congelamento = 'g', excecao_congelamento = 'h',
       motivo_reversao = 'i', licoes = 'j', revisao_pos_implementacao = 'k',
       revisado_por_id = pg_temp.aib_id(10), excecao_congelamento_por_id = pg_temp.aib_id(10)
 where id = current_setting('aib.m21')::bigint;
with alvo (id) as (select unnest(array[current_setting('aib.p21'), current_setting('aib.m21'), current_setting('aib.e21')])::bigint)
update public.tarefas t set fechado_em = now() - interval '1 day'
 where t.fechado_em is null
   and (t.id in (select id from alvo) or t.pai_id in (select id from alvo)
        or t.id in (select x.pai_id from public.tarefas x where x.id in (select id from alvo))
        or t.id in (select case when v.origem_id = a.id then v.destino_id else v.origem_id end
                      from public.vinculos_tarefas v join alvo a on a.id in (v.origem_id, v.destino_id)));
set local session_replication_role = origin;
select privado.anonimizar_registro(current_setting('aib.p21')::bigint, now()) is not null as aib21_p,
       privado.anonimizar_registro(current_setting('aib.m21')::bigint, now()) is not null as aib21_m,
       privado.anonimizar_registro(current_setting('aib.e21')::bigint, now()) is not null as aib21_e \gset
select num_nonnulls(p.solucao_definitiva, p.justificativa_sem_mudanca, p.justificativa_fechamento) as aib21_pn
  from public.problemas p where p.id = current_setting('aib.p21')::bigint \gset
select num_nonnulls(m.justificativa_sem_teste, m.justificativa_risco, m.justificativa_emergencia, m.justificativa_conflito,
         m.justificativa_fora_do_prazo, m.justificativa_inicio, m.aviso_congelamento, m.excecao_congelamento,
         m.motivo_reversao, m.licoes, m.revisao_pos_implementacao, m.revisado_por_id, m.excecao_congelamento_por_id) as aib21_mn
  from public.mudancas m where m.id = current_setting('aib.m21')::bigint \gset
select count(*) filter (where x.autor_id is not null) as aib21_en, count(*) as aib21_et
  from public.escalonamentos x where x.tarefa_id = current_setting('aib.e21')::bigint \gset
rollback;
select teste.ok('AIB21a a anonimização limpa os textos novos do problema',
  :'aib21_p' and :aib21_pn = 0, 'anonimizou: ' || :'aib21_p' || ', sobraram ' || :aib21_pn);
select teste.ok('AIB21b a anonimização limpa os textos novos da mudança e quem revisou',
  :'aib21_m' and :aib21_mn = 0, 'anonimizou: ' || :'aib21_m' || ', sobraram ' || :aib21_mn);
select teste.ok('AIB21c a anonimização tira o autor do escalonamento',
  :'aib21_e' and :aib21_et > 0 and :aib21_en = 0, 'anonimizou: ' || :'aib21_e' || ', com autor ' || :aib21_en || ' de ' || :aib21_et);
