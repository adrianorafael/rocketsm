-- =====================================================================
-- Spec 0035, entrega A: revisões do artigo com selo, rever até e
-- avaliação (migração 20270115100000). Verificações BCN.
--
--   BCN01 revisões a cada gravação (criação, gravação, sem mudança não
--   anexa, comentário); BCN02 publicação aponta a revisão no ar, também
--   pela restauração de versão antiga (spec 0029); BCN03 restaurar revisão;
--   BCN04 selos (conferir e a quebra); BCN05 imutável também para o dono;
--   BCN06 rever até; BCN07 avaliação e extras; BCN08 quem não lê;
--   BCN09 meu trabalho; BCN10 anonimização limpa o comentário.
--   Entrega B (migração 20270115100100, só quando ela existe): BCN11
--   citações gravadas na publicação; BCN12 "citado por"; BCN13 destinos dos
--   links.
--
-- Roda depois do conhecimento-atendimento.sql e antes do configuracao.sql.
-- Fixtures com o prefixo c3500000.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'c3500000-0000-0000-0000-000000000001'
\set ag     'c3500000-0000-0000-0000-000000000002'
\set agx    'c3500000-0000-0000-0000-000000000003'
\set sol    'c3500000-0000-0000-0000-000000000004'

select to_regclass('public.referencias_artigo') is not null as bcn_tem_referencias \gset
select to_regclass('public.imagens_artigo') is not null as bcn_tem_imagens \gset
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('bcn.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao limit 1), false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

insert into auth.users (id, email)
select u::uuid, 'bcn' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'ag', :'agx', :'sol']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa BCN ' || right(u, 2), 'bcn' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'ag', :'agx', :'sol']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'ag', 'agente'), (:'agx', 'agente'), (:'sol', 'solicitante');
insert into public.grupos (nome) values ('BCN Redes'), ('BCN Outro');
select set_config('bcn.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('a', 'BCN Redes'), ('b', 'BCN Outro')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('bcn.g_a')::bigint, :'ag', false), (current_setting('bcn.g_b')::bigint, :'agx', false);
insert into public.categorias_conhecimento (nome, grupo_id) values ('BCN Cat Redes', current_setting('bcn.g_a')::bigint);
select set_config('bcn.cat', (select id::text from public.categorias_conhecimento where nome = 'BCN Cat Redes'), false);

-- ---------------------------------------------------------------------
-- BCN01: criar, gravar duas vezes, gravar igual, gravar com comentário
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag');
select set_config('bcn.a', (public.criar_artigo('BCN artigo', 'corpo um', null, current_setting('bcn.cat')::bigint) ->> 'id'), false);
select public.salvar_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 'BCN artigo', 'corpo dois',
  p_categoria_id => current_setting('bcn.cat')::bigint);
select public.salvar_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 'BCN artigo', 'corpo dois',
  p_categoria_id => current_setting('bcn.cat')::bigint);
select public.salvar_artigo_com_comentario(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 'BCN artigo', 'corpo três',
  'troquei o passo', p_categoria_id => current_setting('bcn.cat')::bigint);
reset role;
select teste.ok('BCN01a criação, duas gravações com mudança e a igual não anexa',
  (select array_agg(origem order by numero) from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint)
  = array['criacao', 'gravacao', 'gravacao']);
select teste.ok('BCN01b o comentário fica na revisão',
  (select comentario from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint and numero = 3) = 'troquei o passo');
select teste.ok('BCN01c autor é quem gravou',
  (select bool_and(autor_id = :'ag') from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint));

-- ---------------------------------------------------------------------
-- BCN02: publicar, gravar e publicar de novo, restaurar a versão 1
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag');
select public.publicar_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint));
select public.salvar_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 'BCN artigo', 'corpo quatro',
  p_categoria_id => current_setting('bcn.cat')::bigint);
select public.publicar_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint));
select set_config('bcn.h1', public.ler_historico_artigo(current_setting('bcn.a')::bigint)::text, false);
select public.restaurar_versao_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 1);
select set_config('bcn.h2', public.ler_historico_artigo(current_setting('bcn.a')::bigint)::text, false);
reset role;
select teste.ok('BCN02a a versão publicada aponta a revisão do conteúdo',
  (select array_agg(v.revisao order by v.numero_versao) from public.versoes_artigo v where v.artigo_id = current_setting('bcn.a')::bigint)
  = array[3, 4, 5]);
select teste.ok('BCN02b a restauração de versão anexa a revisão de restauração da 3',
  (select origem = 'restauracao' and restaurada_de = 3 and corpo = 'corpo três'
     from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint and numero = 5));
select teste.ok('BCN02c no ar antes e depois da restauração',
  (select (r ->> 'numero')::int from jsonb_array_elements(current_setting('bcn.h1')::jsonb -> 'revisoes') r where (r ->> 'no_ar')::boolean) = 4
  and (select (r ->> 'numero')::int from jsonb_array_elements(current_setting('bcn.h2')::jsonb -> 'revisoes') r where (r ->> 'no_ar')::boolean) = 5);
select teste.ok('BCN02d publicada marca as três',
  (select count(*) from jsonb_array_elements(current_setting('bcn.h2')::jsonb -> 'revisoes') r where (r ->> 'publicada')::boolean) = 3);

-- ---------------------------------------------------------------------
-- BCN03: restaurar a revisão 2 no rascunho
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag');
select public.restaurar_revisao_artigo(current_setting('bcn.a')::bigint, (select versao from public.artigos where id = current_setting('bcn.a')::bigint), 2);
reset role;
select teste.ok('BCN03a a restauração de revisão vira revisão nova com a origem',
  (select origem = 'restauracao' and restaurada_de = 2 and corpo = 'corpo dois'
     from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint and numero = 6));
select teste.ok('BCN03b o publicado não mudou',
  (select corpo from public.artigos where id = current_setting('bcn.a')::bigint) = 'corpo três');

-- ---------------------------------------------------------------------
-- BCN04: selos. Só o administrador em aal2; a quebra aponta a revisão.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.ok('BCN04a os selos conferem',
  public.conferir_selos_artigo(current_setting('bcn.a')::bigint) = jsonb_build_object('revisoes', 6, 'quebrada_em', null));
select teste.como(:'adm', 'aal1');
do $x$ begin
  perform public.conferir_selos_artigo(current_setting('bcn.a')::bigint);
  perform teste.ok('BCN04b em aal1 recusa', false);
exception when insufficient_privilege then perform teste.ok('BCN04b em aal1 recusa', true);
end $x$;
select teste.como(:'ag');
do $x$ begin
  perform public.conferir_selos_artigo(current_setting('bcn.a')::bigint);
  perform teste.ok('BCN04c quem não administra recusa', false);
exception when insufficient_privilege then perform teste.ok('BCN04c quem não administra recusa', true);
end $x$;
reset role;
-- A quebra: o dono troca o texto com o gatilho desligado (simula alteração fora do sistema).
begin;
set local session_replication_role = replica;
update public.revisoes_artigo set corpo = 'adulterado' where artigo_id = current_setting('bcn.a')::bigint and numero = 4;
set local session_replication_role = origin;
set local role authenticated;
select teste.como(:'adm', 'aal2');
select coalesce(public.conferir_selos_artigo(current_setting('bcn.a')::bigint) ->> 'quebrada_em', 'nenhuma') as bcn_quebra \gset
rollback;
select teste.ok('BCN04d a revisão alterada quebra o selo', :'bcn_quebra' = '4');

-- ---------------------------------------------------------------------
-- BCN05: imutável, também para o dono
-- ---------------------------------------------------------------------
do $x$ begin
  update public.revisoes_artigo set comentario = 'x' where artigo_id = current_setting('bcn.a')::bigint and numero = 1;
  perform teste.ok('BCN05a update recusa', false);
exception when sqlstate '55000' then perform teste.ok('BCN05a update recusa', true);
end $x$;
do $x$ begin
  delete from public.revisoes_artigo where artigo_id = current_setting('bcn.a')::bigint and numero = 1;
  perform teste.ok('BCN05b delete com o artigo vivo recusa', false);
exception when sqlstate '55000' then perform teste.ok('BCN05b delete com o artigo vivo recusa', true);
end $x$;
select teste.ok('BCN05c a sessão não lê a tabela',
  not has_table_privilege('authenticated', 'public.revisoes_artigo', 'select')
  and not has_table_privilege('authenticated', 'public.avaliacoes_artigo', 'select'));

-- ---------------------------------------------------------------------
-- BCN06: rever até
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag');
select teste.ok('BCN06d a data no futuro grava',
  public.definir_rever_ate_artigo(current_setting('bcn.a')::bigint, current_date + 30) ->> 'rever_ate' = (current_date + 30)::text);
do $x$ begin
  perform public.definir_rever_ate_artigo(current_setting('bcn.a')::bigint, current_date - 1);
  perform teste.ok('BCN06e a data passada recusa', false);
exception when sqlstate '22023' then perform teste.ok('BCN06e a data passada recusa', true);
end $x$;
reset role;
update public.artigos set rever_ate = current_date - 1 where id = current_setting('bcn.a')::bigint;
set role authenticated;
select teste.como(:'ag');
do $x$ begin
  perform public.definir_rever_ate_artigo(current_setting('bcn.a')::bigint, current_date + 1200);
  perform teste.ok('BCN06a mais de três anos recusa', false);
exception when sqlstate '22023' then perform teste.ok('BCN06a mais de três anos recusa', true);
end $x$;
select teste.ok('BCN06b a vencida aparece em a rever',
  exists (select 1 from jsonb_array_elements(public.ler_meu_trabalho_na_base() -> 'a_rever') r where r ->> 'titulo' = 'BCN artigo'));
select teste.como(:'agx');
do $x$ begin
  perform public.definir_rever_ate_artigo(current_setting('bcn.a')::bigint, current_date + 10);
  perform teste.ok('BCN06c quem não edita recusa', false);
exception when insufficient_privilege or sqlstate 'P0002' then perform teste.ok('BCN06c quem não edita recusa', true);
end $x$;

-- ---------------------------------------------------------------------
-- BCN07 e BCN08: avaliação, extras e quem não lê
-- ---------------------------------------------------------------------
select set_config('bcn.num', (select numero from public.artigos where id = current_setting('bcn.a')::bigint), false);
select teste.como(:'agx');
select public.avaliar_artigo(current_setting('bcn.num'), false, 'faltou o passo');
select teste.como(:'ag');
select public.avaliar_artigo(current_setting('bcn.num'), true, 'ignorado');
select set_config('bcn.ex', public.ler_extras_do_artigo(current_setting('bcn.num'))::text, false);
select teste.ok('BCN07a quem escreve vê a contagem e o comentário do não',
  (current_setting('bcn.ex')::jsonb -> 'avaliacoes') @> '{"sim": 1, "nao": 1}'
  and (current_setting('bcn.ex')::jsonb -> 'avaliacoes' -> 'comentarios' -> 0 ->> 'comentario') = 'faltou o passo');
select teste.ok('BCN07b o sim não guarda comentário',
  (current_setting('bcn.ex')::jsonb -> 'minha') = '{"ajudou": true, "comentario": null}'::jsonb);
select teste.como(:'agx');
select teste.ok('BCN07c quem lê e não escreve não vê as avaliações nem o rever',
  (public.ler_extras_do_artigo(current_setting('bcn.num')) -> 'avaliacoes') = 'null'::jsonb
  and (public.ler_extras_do_artigo(current_setting('bcn.num')) -> 'rever_ate') = 'null'::jsonb);
select teste.como(:'sol');
select teste.ok('BCN08a artigo interno: o solicitante não lê os extras nem o histórico',
  public.ler_extras_do_artigo(current_setting('bcn.num')) is null
  and public.ler_historico_artigo(current_setting('bcn.a')::bigint) is null);
do $x$ begin
  perform public.avaliar_artigo(current_setting('bcn.num'), true, null);
  perform teste.ok('BCN08b o solicitante não avalia o interno', false);
exception when sqlstate 'P0002' or insufficient_privilege then perform teste.ok('BCN08b o solicitante não avalia o interno', true);
end $x$;

-- ---------------------------------------------------------------------
-- BCN11 a BCN13 (entrega B): citações, "citado por" e destinos dos links.
-- O artigo b, publicado, cita o a (publicado) e um número que não existe; o
-- c, de outra categoria e só rascunho, cita o a (não entra: não publicado).
-- ---------------------------------------------------------------------
\if :bcn_tem_referencias
set role authenticated;
select teste.como(:'ag');
select set_config('bcn.b', (public.criar_artigo('BCN citante', 'veja [o artigo](' || lower(current_setting('bcn.num'))
  || ') e [o sumido](KB9999999)', null, current_setting('bcn.cat')::bigint) ->> 'id'), false);
select public.publicar_artigo(current_setting('bcn.b')::bigint,
  (select versao from public.artigos where id = current_setting('bcn.b')::bigint));
select set_config('bcn.c', (public.criar_artigo('BCN rascunho citante', 'ver [a](' || current_setting('bcn.num') || ')',
  null, current_setting('bcn.cat')::bigint) ->> 'id'), false);
reset role;
select teste.ok('BCN11a a publicação grava a citação, sem o número que não existe nem o rascunho',
  (select array_agg(artigo_id) from public.referencias_artigo where citado_id = current_setting('bcn.a')::bigint)
  = array[current_setting('bcn.b')::bigint]);
set role authenticated;
select teste.como(:'ag');
select teste.ok('BCN12a citado por lista o publicado que cita',
  public.ler_citado_por(current_setting('bcn.a')::bigint) = jsonb_build_array(jsonb_build_object(
    'numero', (select numero from public.artigos where id = current_setting('bcn.b')::bigint), 'titulo', 'BCN citante')));
select teste.ok('BCN13a o destino resolve o legível e omite o inexistente',
  public.resolver_artigos_citados(array[lower(current_setting('bcn.num')), 'KB9999999'])
  = jsonb_build_array(jsonb_build_object('numero', current_setting('bcn.num'),
      'slug', (select slug from public.artigos where id = current_setting('bcn.a')::bigint))));
do $x$ begin
  perform public.resolver_artigos_citados(array(select 'KB' || lpad(g::text, 7, '0') from generate_series(1, 101) g));
  perform teste.ok('BCN13b mais de 100 números recusa', false);
exception when sqlstate '22023' then perform teste.ok('BCN13b mais de 100 números recusa', true);
end $x$;
select teste.como(:'sol');
select teste.ok('BCN12b quem não lê o artigo recebe nulo; o destino interno some',
  public.ler_citado_por(current_setting('bcn.a')::bigint) is null
  and public.resolver_artigos_citados(array[current_setting('bcn.num')]) = '[]'::jsonb);
select teste.ok('BCN13c no portal, o interno não resolve',
  public.resolver_artigos_citados(array[current_setting('bcn.num')], (select min(id) from public.portais)) = '[]'::jsonb);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('BCN11b a sessão não lê as citações',
  not has_table_privilege('authenticated', 'public.referencias_artigo', 'select'));
\endif

-- ---------------------------------------------------------------------
-- BCN14: imagens do artigo (entrega C)
-- ---------------------------------------------------------------------
\if :bcn_tem_imagens
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('BCN14a o tipo pelos bytes é o mesmo das fixtures do TypeScript',
  bool_and(privado.tipo_da_imagem(decode(c->>'hex', 'hex')) is not distinct from (c->>'tipo')))
  from jsonb_array_elements((:'imagens_casos')::jsonb -> 'casos') c;
select teste.ok('BCN14h a sessão não lê nem grava a tabela das imagens',
  not has_table_privilege('authenticated', 'public.imagens_artigo', 'select')
  and not has_table_privilege('authenticated', 'public.imagens_artigo', 'insert')
  and not has_function_privilege('anon', 'public.ler_imagem_artigo(uuid)', 'execute'));
select teste.como(:'ag');
select set_config('bcn.img', (public.anexar_imagem_artigo(current_setting('bcn.a')::bigint,
  encode('\x89504e470d0a1a0a0001'::bytea, 'base64')) ->> 'id'), false);
select teste.ok('BCN14b quem edita envia o PNG e lê a mesma imagem',
  (public.ler_imagem_artigo(current_setting('bcn.img')::uuid) ->> 'tipo') = 'image/png'
  and decode(public.ler_imagem_artigo(current_setting('bcn.img')::uuid) ->> 'base64', 'base64') = '\x89504e470d0a1a0a0001'::bytea);
do $x$ begin
  perform public.anexar_imagem_artigo(current_setting('bcn.a')::bigint, encode(convert_to('<svg xmlns="x"/>', 'UTF8'), 'base64'));
  perform teste.ok('BCN14c SVG é recusado', false);
exception when others then perform teste.ok('BCN14c SVG é recusado', sqlstate = '22023');
end $x$;
do $x$ begin
  perform public.anexar_imagem_artigo(current_setting('bcn.a')::bigint,
    encode('\x89504e470d0a1a0a'::bytea || convert_to(repeat('a', 3145728), 'UTF8'), 'base64'));
  perform teste.ok('BCN14d acima de 3 MB é recusado', false);
exception when others then perform teste.ok('BCN14d acima de 3 MB é recusado', sqlstate = '22023');
end $x$;
select teste.como(:'agx');
do $x$ begin
  perform public.anexar_imagem_artigo(current_setting('bcn.a')::bigint, encode('\x89504e470d0a1a0a0001'::bytea, 'base64'));
  perform teste.ok('BCN14e quem não edita o artigo não envia', false);
exception when others then perform teste.ok('BCN14e quem não edita o artigo não envia', sqlstate in ('42501', 'P0002'));
end $x$;
select teste.como(:'sol');
select teste.ok('BCN14f quem não lê o artigo recebe nulo, igual a inexistente',
  public.ler_imagem_artigo(current_setting('bcn.img')::uuid) is null
  and public.ler_imagem_artigo(gen_random_uuid()) is null);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('BCN14g sem sessão, nulo',
  public.ler_imagem_artigo(current_setting('bcn.img')::uuid) is null);
\endif

-- ---------------------------------------------------------------------
-- BCN10: anonimização limpa o comentário
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
update public.perfis set anonimizado_em = now() where id = :'agx';
select teste.ok('BCN10a o comentário da pessoa anonimizada some',
  (select comentario from public.avaliacoes_artigo where pessoa_id = :'agx') is null);

update public.instalacao set mfa_obrigatorio_papeis = current_setting('bcn.mfa_antes')::text[];
