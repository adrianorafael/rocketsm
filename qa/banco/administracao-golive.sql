-- =====================================================================
-- Spec 0034, entrega A: identificação da instalação, revogação da leitura
-- direta da trilha (C1) e quem confirmou a base legal (C3). ADG01 a ADG05,
-- prefixo c3100000. Antes do configuracao.sql (não conclui o go-live pela
-- RPC); guarda e devolve a linha de instalacao. Recebe
-- tests/fixtures/identificacao-casos.json, o mesmo do Vitest (CT-AD07).
-- Provas 460 a 462 e 490 a 492 (provar-regressao.sh).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm  'c3100000-0000-0000-0000-000000000001'
\set aud  'c3100000-0000-0000-0000-000000000002'
\set age  'c3100000-0000-0000-0000-000000000003'
\set sol  'c3100000-0000-0000-0000-000000000004'
\set ina  'c3100000-0000-0000-0000-000000000005'
\set iso  'c3100000-0000-0000-0000-000000000006'
\set lote 'c3100000-0000-0000-0000-0000000000d0'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('adg.instalacao', (select to_jsonb(i)::text from public.instalacao i), false);
select set_config('adg.casos', :'identificacao_casos', false);
update public.instalacao set demo_dedicada = false, mfa_obrigatorio_papeis = '{}', go_live_concluido_em = null;

insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote ADG', 'ativo');
insert into auth.users (id, email) values
 (:'adm', 'adm.adg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'aud', 'aud.adg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'age', 'age.adg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.adg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ina', 'ina.adg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'iso', 'iso.adg@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email)
select id, 'ADG ' || split_part(email, '.', 1), email from auth.users where id::text like 'c3100000-%';
update public.perfis set ativo = false where id = :'ina';
update public.perfis set lote_demo_id = :'lote' where id = :'iso';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'age', 'agente'), (:'sol', 'solicitante'),
 (:'ina', 'administrador'), (:'iso', 'administrador');

create or replace function teste.adg_versao() returns text
language sql security definer set search_path = '' as $$
  select to_jsonb(i.atualizado_em) #>> '{}' from public.instalacao i;
$$;
create or replace function teste.adg_salvar(p_nome text, p_dpo text, p_email text, p_versao text default null) returns text
language plpgsql set search_path = '' as $$
begin
  perform public.salvar_identificacao_da_instalacao(p_nome, p_dpo, p_email,
    coalesce(p_versao, teste.adg_versao())::timestamptz, 'c3100000-0000-0000-0000-00000000c0de');
  return 'ok';
exception when others then
  return sqlstate;
end $$;
create or replace function teste.adg_ler() returns text
language plpgsql set search_path = '' as $$
begin
  return public.ler_identificacao_da_instalacao() ->> 'nome_empresa';
exception when others then
  return sqlstate;
end $$;
grant execute on function teste.adg_versao(), teste.adg_salvar(text, text, text, text), teste.adg_ler() to public;

-- ---------------------------------------------------------------------
-- ADG01: gravação, trilha, conflito, formato e os fatos do checklist
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal2'); set role authenticated;
select set_config('adg.r1', teste.adg_salvar(' Aurora ADG ', 'Ana ADG', 'dpo.adg@exemplo.invalid'), false); -- scan-secrets:allow (fixture fictícia)
select teste.ok('ADG01a administrador grava a identificação e lê de volta, sem os espaços das pontas',
  current_setting('adg.r1') = 'ok' and teste.adg_ler() = 'Aurora ADG');
select teste.ok('ADG01b conflito de versão: 40001',
  teste.adg_salvar('Outra ADG', '', '', '2000-01-01T00:00:00Z') = '40001');
-- Versão velha de propósito: o formato é conferido antes dela, e sem a
-- conferência a resposta seria 40001, sem gravar nada (Prova 492).
select set_config('adg.r2', teste.adg_salvar('Au' || chr(8238) || 'rora', '', '', '2000-01-01T00:00:00Z'), false);
select teste.ok('ADG01c caractere de direção recusado pela RPC: 22023', current_setting('adg.r2') = '22023');
reset role;
select teste.ok('ADG01d os fatos do go-live passam a verdadeiros',
  (select (f ->> 'nome_configurado')::boolean and (f ->> 'encarregado')::boolean
     from privado.fatos_go_live(false) f));
select teste.ok('ADG01e a trilha grava a mudança com autor e correlação',
  exists (select 1 from public.auditoria where tabela = 'instalacao' and ator_id = :'adm'
             and id_correlacao = 'c3100000-0000-0000-0000-00000000c0de' and depois ->> 'nome_empresa' = 'Aurora ADG'));
do $$
declare
  c jsonb;
  v_ok boolean;
  v_erradas text := '';
  n integer := 0;
begin
  for c in select * from jsonb_array_elements(current_setting('adg.casos')::jsonb) loop
    begin
      perform privado.conferir_identificacao(c ->> 'nome_empresa', c ->> 'dpo_nome', c ->> 'dpo_email');
      v_ok := true;
    exception when invalid_parameter_value then
      v_ok := false;
    end;
    n := n + 1;
    if v_ok is distinct from (c ->> 'valido')::boolean then
      v_erradas := v_erradas || (c ->> 'caso') || '; ';
    end if;
  end loop;
  perform teste.ok('ADG01f o formato do banco segue as fixtures do Vitest', n >= 20 and v_erradas = '', v_erradas);
end $$;

-- ---------------------------------------------------------------------
-- ADG02: quem lê e quem grava
-- ---------------------------------------------------------------------
select teste.ok('ADG02a anon não executa nenhuma das duas',
  not has_function_privilege('anon', 'public.ler_identificacao_da_instalacao()', 'execute')
  and not has_function_privilege('anon', 'public.salvar_identificacao_da_instalacao(text, text, text, timestamptz, uuid)', 'execute'));
select teste.como(:'aud', 'aal2'); set role authenticated;
select teste.ok('ADG02b auditor lê (controle) e não grava',
  teste.adg_ler() = 'Aurora ADG' and teste.adg_salvar('Auditor ADG', '', '') = '42501');
reset role;
select teste.como(:'sol', 'aal2'); set role authenticated;
select set_config('adg.sol', teste.adg_ler() || ' ' || teste.adg_salvar('Sol ADG', '', ''), false);
reset role;
select teste.como(:'age', 'aal2'); set role authenticated;
select set_config('adg.age', teste.adg_ler() || ' ' || teste.adg_salvar('Age ADG', '', ''), false);
reset role;
select teste.como(:'ina', 'aal2'); set role authenticated;
select set_config('adg.ina', teste.adg_ler() || ' ' || teste.adg_salvar('Ina ADG', '', ''), false);
reset role;
select teste.ok('ADG02c solicitante, agente e administrador inativo recusados nas duas',
  current_setting('adg.sol') = '42501 42501' and current_setting('adg.age') = '42501 42501'
  and current_setting('adg.ina') = '42501 42501',
  concat_ws(' | ', current_setting('adg.sol'), current_setting('adg.age'), current_setting('adg.ina')));
select teste.como(:'adm', 'aal1'); set role authenticated;
select teste.ok('ADG02d em aal1, com a lista de MFA vazia, o administrador lê e não grava',
  teste.adg_ler() = 'Aurora ADG' and teste.adg_salvar('Aal1 ADG', '', '', '2000-01-01T00:00:00Z') = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
select teste.como(:'adm', 'aal1'); set role authenticated;
select teste.ok('ADG02e com o MFA exigido, nem a leitura em aal1', teste.adg_ler() = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
select teste.como(:'iso', 'aal2'); set role authenticated;
select teste.ok('ADG02f perfil isolado com o papel, em instalação mista, é recusado nas duas',
  teste.adg_ler() = '42501' and teste.adg_salvar('Iso ADG', '', '') = '42501');
reset role;
update public.instalacao set demo_dedicada = true;
select teste.como(:'iso', 'aal2'); set role authenticated;
select teste.ok('ADG02g o mesmo perfil, em instalação dedicada, lê (controle)', teste.adg_ler() = 'Aurora ADG');
reset role;
update public.instalacao set demo_dedicada = false;

-- ---------------------------------------------------------------------
-- ADG03: depois do go-live o encarregado muda, mas não se apaga
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal2'); set role authenticated;
select set_config('adg.antes', teste.adg_salvar('Aurora ADG', '', ''), false);
select set_config('adg.volta', teste.adg_salvar('Aurora ADG', 'Ana ADG', 'dpo.adg@exemplo.invalid'), false); -- scan-secrets:allow (fixture fictícia)
reset role;
select teste.ok('ADG03a antes do go-live o encarregado se apaga e volta',
  current_setting('adg.antes') = 'ok' and current_setting('adg.volta') = 'ok');
update public.instalacao set go_live_concluido_em = now();
select teste.como(:'adm', 'aal2'); set role authenticated;
select set_config('adg.apaga', teste.adg_salvar('Aurora ADG', '', ''), false);
select set_config('adg.troca', teste.adg_salvar('Aurora ADG', 'Bia ADG', 'dpo2.adg@exemplo.invalid'), false); -- scan-secrets:allow (fixture fictícia)
reset role;
select teste.ok('ADG03b depois do go-live não se apaga (23514)', current_setting('adg.apaga') = '23514', current_setting('adg.apaga'));
select teste.ok('ADG03c e ainda se troca (controle)', current_setting('adg.troca') = 'ok');

-- ---------------------------------------------------------------------
-- ADG04: a sessão não lê public.auditoria (C1)
-- ---------------------------------------------------------------------
select teste.ok('ADG04a sem select na trilha nem nas partições, por tabela e por coluna',
  (with recursive t as (
     select 'public.auditoria'::regclass::oid as oid
     union all
     select h.inhrelid from pg_catalog.pg_inherits h join t on h.inhparent = t.oid)
   select count(*) >= 5 and bool_and(not has_table_privilege('authenticated', t.oid, 'select')
                                      and not has_any_column_privilege('authenticated', t.oid, 'select')
                                      and not has_table_privilege('anon', t.oid, 'select'))
     from t));
select teste.como(:'aud', 'aal2'); set role authenticated;
select teste.erro('ADG04b o auditor não lê a trilha pela sessão', $q$select antes from public.auditoria limit 1$q$);
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.erro('ADG04c nem o administrador, nem só a contagem', $q$select count(*) from public.auditoria$q$);
select set_config('adg.r3', teste.adg_salvar('Trilha ADG', 'Bia ADG', 'dpo2.adg@exemplo.invalid'), false); -- scan-secrets:allow (fixture fictícia)
reset role;
select teste.ok('ADG04d a função security definer segue gravando na trilha (controle)',
  current_setting('adg.r3') = 'ok'
  and exists (select 1 from public.auditoria where tabela = 'instalacao' and depois ->> 'nome_empresa' = 'Trilha ADG'));

-- ---------------------------------------------------------------------
-- ADG05: quem confirmou a base legal não sai (C3)
-- ---------------------------------------------------------------------
select teste.ok('ADG05a anon e authenticated sem confirmada_por, com as outras colunas',
  not has_column_privilege('anon', 'public.finalidades_tratamento', 'confirmada_por', 'select')
  and not has_column_privilege('authenticated', 'public.finalidades_tratamento', 'confirmada_por', 'select')
  and has_column_privilege('anon', 'public.finalidades_tratamento', 'base_legal', 'select')
  and has_column_privilege('authenticated', 'public.finalidades_tratamento', 'confirmada_em', 'select'));
set role anon;
select teste.erro('ADG05b anon não lê confirmada_por', $q$select confirmada_por from public.finalidades_tratamento$q$);
select teste.ok('ADG05c anon lê a finalidade (controle)',
  (select count(*) from (select codigo, finalidade, base_legal_proposta, base_legal, confirmada_em
                           from public.finalidades_tratamento) x) >= 5);
reset role;

-- ---------------------------------------------------------------------
-- ADG06 (spec 0034, seção 19, CT-AD30): a política de privacidade lê, sem
-- sessão, o nome da empresa e o encarregado; nada mais da instalação que
-- não fosse público antes.
-- ---------------------------------------------------------------------
select teste.ok('ADG06a anon lê a empresa e o encarregado',
  has_column_privilege('anon', 'public.instalacao', 'nome_empresa', 'select')
  and has_column_privilege('anon', 'public.instalacao', 'dpo_nome', 'select')
  and has_column_privilege('anon', 'public.instalacao', 'dpo_email', 'select'));
set role anon;
select teste.ok('ADG06d anon lê a linha da instalação pela política',
  (select count(*) from (select dpo_nome, dpo_email from public.instalacao where id) x) = 1);
reset role;
select teste.ok('ADG06b anon não lê permite_demo, convites_ativos nem go_live_concluido_em',
  not has_column_privilege('anon', 'public.instalacao', 'permite_demo', 'select')
  and not has_column_privilege('anon', 'public.instalacao', 'convites_ativos', 'select')
  and not has_column_privilege('anon', 'public.instalacao', 'go_live_concluido_em', 'select'));
set role anon;
select teste.erro('ADG06c anon não lê convites_ativos', $q$select convites_ativos from public.instalacao$q$);
reset role;

-- ---------------------------------------------------------------------
-- Devolve a instalação e tira os papéis de administrador das fixtures
-- (o configuracao.sql conta administradores ativos).
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao i
   set nome_empresa = o.nome_empresa, dpo_nome = o.dpo_nome, dpo_email = o.dpo_email,
       demo_dedicada = o.demo_dedicada, mfa_obrigatorio_papeis = o.mfa_obrigatorio_papeis,
       go_live_concluido_em = o.go_live_concluido_em
  from jsonb_populate_record(null::public.instalacao, current_setting('adg.instalacao')::jsonb) o
 where i.id;
update public.lotes_demo set estado = 'removido' where id = :'lote';
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id::text like 'c3100000-%' and papel = 'administrador';
set session_replication_role = origin;
