-- =====================================================================
-- Spec 0010: base de conhecimento no servidor (KB01 em diante). Artigos,
-- versões, próxima versão, visibilidade por portal e pelo visitante,
-- busca e sugestão, erro conhecido ligado ao PRB, vínculos e categorias.
-- Migrações 20261210100000 a 20261210100200. Roda depois de lgpd.sql, só no
-- modo de migrações e só se as migrações existem. Recebe
-- tests/fixtures/conhecimento-casos.json (conhecimento_casos), o mesmo
-- arquivo do Vitest. Fixtures próprias, com o prefixo cb000000 nos UUIDs.
--
-- Prova 12 (provar-regressao.sh, CT-K21) espera que, com o filtro de
-- visibilidade e de portal da política artigos_select de 20261210100100
-- tirado (todo publicado vale para qualquer pessoa logada), falhem daqui
-- só KB07a e KB07d (e, dos outros arquivos, as do REV-005).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'cb000000-0000-0000-0000-000000000001'
\set aud    'cb000000-0000-0000-0000-000000000002'
\set coord  'cb000000-0000-0000-0000-000000000003'
\set ag     'cb000000-0000-0000-0000-000000000004'
\set ag2    'cb000000-0000-0000-0000-000000000005'
\set agro   'cb000000-0000-0000-0000-000000000006'
\set sol    'cb000000-0000-0000-0000-000000000007'
\set sol2   'cb000000-0000-0000-0000-000000000008'
\set coordp 'cb000000-0000-0000-0000-000000000009'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('kb.casos', :'conhecimento_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- Paridade com a porta TypeScript (CT-K13). Texto longo vem como
-- {repetir, vezes}.
-- ---------------------------------------------------------------------
create function pg_temp.texto(p jsonb) returns text language sql immutable as $$
  select case jsonb_typeof(p) when 'object' then repeat(p ->> 'repetir', (p ->> 'vezes')::integer)
                              when 'null' then null else p #>> '{}' end;
$$;
create function pg_temp.palavras_ok(p_entrada jsonb, p_esperado jsonb) returns boolean language plpgsql as $$
declare v text[];
begin
  v := privado.normalizar_palavras_chave(array(select pg_temp.texto(x) from jsonb_array_elements(p_entrada) x));
  return jsonb_typeof(p_esperado) = 'array' and v = array(select pg_temp.texto(x) from jsonb_array_elements(p_esperado) x);
exception when sqlstate '22023' then
  return jsonb_typeof(p_esperado) = 'null';
end $$;
create function pg_temp.campos_ok(c jsonb) returns boolean language plpgsql as $$
begin
  perform privado.conferir_campos_artigo(btrim(pg_temp.texto(c -> 'titulo')),
    privado.normalizar_texto_artigo(pg_temp.texto(c -> 'corpo')), privado.normalizar_texto_artigo(pg_temp.texto(c -> 'resumo')),
    privado.normalizar_texto_artigo(pg_temp.texto(c -> 'sintomas')), privado.normalizar_texto_artigo(pg_temp.texto(c -> 'causa')),
    privado.normalizar_texto_artigo(pg_temp.texto(c -> 'contorno')));
  return (c ->> 'valido')::boolean;
exception when sqlstate '22023' then
  return not (c ->> 'valido')::boolean;
end $$;

select teste.ok('KB01.t' || n || ' transição ' || (c ->> 'de') || ' -> ' || (c ->> 'para'),
  privado.transicao_artigo_valida(c ->> 'de', c ->> 'para') = (c ->> 'valida')::boolean)
  from jsonb_array_elements(current_setting('kb.casos')::jsonb -> 'transicoes') with ordinality as x (c, n);
select teste.ok('KB01.x' || n || ' texto: ' || (c ->> 'nome'),
  privado.normalizar_texto_artigo(c ->> 'entrada') is not distinct from (c ->> 'esperado'),
  privado.normalizar_texto_artigo(c ->> 'entrada'))
  from jsonb_array_elements(current_setting('kb.casos')::jsonb -> 'textos') with ordinality as x (c, n);
select teste.ok('KB01.p' || n || ' palavras: ' || (c ->> 'nome'), pg_temp.palavras_ok(c -> 'entrada', c -> 'esperado'))
  from jsonb_array_elements(current_setting('kb.casos')::jsonb -> 'palavras') with ordinality as x (c, n);
select teste.ok('KB01.b' || n || ' termo: ' || (c ->> 'nome'),
  privado.termo_de_busca(pg_temp.texto(c -> 'entrada'), (c ->> 'minimo')::integer)
    is not distinct from pg_temp.texto(c -> 'esperado'))
  from jsonb_array_elements(current_setting('kb.casos')::jsonb -> 'termos') with ordinality as x (c, n);
select teste.ok('KB01.c' || n || ' campos: ' || (c ->> 'nome'), pg_temp.campos_ok(c))
  from jsonb_array_elements(current_setting('kb.casos')::jsonb -> 'campos') with ordinality as x (c, n);

select teste.ok('KB02a slug sem acento, minúsculo e com hífens',
  privado.slug_do_titulo('  Ação na VPN: passo 1!  ') = 'acao-na-vpn-passo-1');
select teste.ok('KB02b slug vazio vira "artigo" e o longo para em 80',
  privado.slug_do_titulo('!!!') = 'artigo' and char_length(privado.slug_do_titulo(repeat('ab ', 60))) <= 80);
select teste.ok('KB02c consulta de prefixo põe cada palavra entre aspas (sem injeção de tsquery)',
  privado.consulta_de_prefixo('vpn'' | !x', false)::text = '''vpn'':* & ''x'':*');

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos, portais, categorias, serviço e registros
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'kb' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'coord', :'ag', :'ag2', :'agro', :'sol', :'sol2', :'coordp']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa KB ' || right(u, 2), 'kb' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'coord', :'ag', :'ag2', :'agro', :'sol', :'sol2', :'coordp']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'coord', 'coordenador'), (:'ag', 'agente'), (:'ag2', 'agente'),
 (:'agro', 'agente'), (:'coordp', 'coordenador');
insert into public.grupos (nome) values ('Rede KB'), ('Outro KB'), ('Leitura KB'), ('Problemas KB'), ('RH KB');
select set_config('kb.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('rede', 'Rede KB'), ('outro', 'Outro KB'), ('leitura', 'Leitura KB'), ('prob', 'Problemas KB'),
               ('rh', 'RH KB')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('kb.g_rede')::bigint, :'coord', true), (current_setting('kb.g_rede')::bigint, :'ag', false),
 (current_setting('kb.g_rede')::bigint, :'coordp', false),
 (current_setting('kb.g_outro')::bigint, :'ag2', false), (current_setting('kb.g_leitura')::bigint, :'agro', false),
 (current_setting('kb.g_prob')::bigint, :'coordp', true), (current_setting('kb.g_prob')::bigint, :'ag', false),
 (current_setting('kb.g_rh')::bigint, :'sol2', false);
-- RF-327: o grupo Leitura só lê artigos das categorias dele.
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel) values (current_setting('kb.g_leitura')::bigint, 'artigo', 'ler_atribuidos');
insert into public.portais (slug, nome, publico) values ('ti-kb', 'TI KB', true);
insert into public.portais (slug, nome) values ('rh-kb', 'RH KB');
insert into public.publico_portal (portal_id, grupo_id)
select id, current_setting('kb.g_rh')::bigint from public.portais where slug = 'rh-kb';
select set_config('kb.p_ti', (select id::text from public.portais where slug = 'ti-kb'), false);
select set_config('kb.p_rh', (select id::text from public.portais where slug = 'rh-kb'), false);
insert into public.categorias_conhecimento (nome, grupo_id) values
 ('Rede KB', current_setting('kb.g_rede')::bigint), ('Outro KB', current_setting('kb.g_outro')::bigint),
 ('Leitura KB', current_setting('kb.g_leitura')::bigint), ('Vazia KB', current_setting('kb.g_rede')::bigint);
select set_config('kb.c_' || x.k, (select id::text from public.categorias_conhecimento where nome = x.n), false)
  from (values ('rede', 'Rede KB'), ('outro', 'Outro KB'), ('leitura', 'Leitura KB'), ('vazia', 'Vazia KB')) x (k, n);
insert into public.categorias_conhecimento_portais (categoria_id, portal_id) values
 (current_setting('kb.c_rede')::bigint, current_setting('kb.p_ti')::bigint),
 (current_setting('kb.c_vazia')::bigint, current_setting('kb.p_ti')::bigint);
insert into public.servicos (nome) values ('VPN KB'), ('Email KB');
select set_config('kb.s_vpn', (select id::text from public.servicos where nome = 'VPN KB'), false);
select set_config('kb.s_email', (select id::text from public.servicos where nome = 'Email KB'), false);

begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id)
values ('incidente', 'novo', 'INC KB do Sol', 'VPN caindo KB', 'P3', :'sol', current_setting('kb.g_rede')::bigint, :'ag');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'INC KB do Sol';
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, grupo_atribuido_id, servico_id)
values ('problema', 'novo', 'PRB KB VPN', 'A VPN desconecta a cada hora', 'P3', current_setting('kb.g_prob')::bigint,
        current_setting('kb.s_vpn')::bigint),
       ('problema', 'novo', 'PRB KB cancelado', 'Problema que sera cancelado', 'P3', current_setting('kb.g_prob')::bigint, null);
insert into public.problemas (id, causa_raiz, solucao_contorno, solucao_definitiva, justificativa_sem_mudanca, justificativa_fechamento)
select id, 'Certificado do concentrador expira a cada hora e derruba a sessao', 'Reconectar pelo cliente',
       'Renovar o certificado com validade de um ano no concentrador', 'Ajuste de configuracao sem CHG',
       'Observado em producao sem novas quedas'
  from public.tarefas where titulo = 'PRB KB VPN';
insert into public.problemas (id) select id from public.tarefas where titulo = 'PRB KB cancelado';
commit;
select set_config('kb.' || x.k, (select id::text from public.tarefas where titulo = x.t), false)
  from (values ('inc', 'INC KB do Sol'), ('prb', 'PRB KB VPN'), ('prb_c', 'PRB KB cancelado')) x (k, t);
\set inc   '(current_setting(''kb.inc'')::bigint)'
\set prb   '(current_setting(''kb.prb'')::bigint)'
\set prb_c '(current_setting(''kb.prb_c'')::bigint)'
\set p_ti  '(current_setting(''kb.p_ti'')::bigint)'
\set p_rh  '(current_setting(''kb.p_rh'')::bigint)'
\set c_rede '(current_setting(''kb.c_rede'')::bigint)'

-- ---------------------------------------------------------------------
-- Criação e rascunho (RF-K01, RF-280; CT-K15)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'sol');
select teste.erro('KB03a solicitante não cria artigo',
  $q$select public.criar_artigo('Titulo valido', 'corpo')$q$, '42501');
select teste.como(:'aud');
select teste.erro('KB03b auditor não cria artigo', $q$select public.criar_artigo('Titulo valido', 'corpo')$q$, '42501');
select teste.como(:'ag');
select set_config('kb.a_sem', (public.criar_artigo('Rascunho sem categoria', 'Texto') ->> 'id'), false);
select teste.ok('KB03c agente cria rascunho interno sem categoria, versão 1 e slug provisório',
  (select estado = 'rascunho' and visibilidade = 'interno' and versao = 1 and slug = lower(numero) and categoria_id is null
     from public.artigos where id = current_setting('kb.a_sem')::bigint));
select teste.erro('KB03d agente não escolhe categoria de grupo que não atende',
  $q$select public.criar_artigo('Titulo valido', 'corpo', null, current_setting('kb.c_outro')::bigint)$q$, '42501');
select teste.erro('KB03e título curto recusado pelo banco', $q$select public.criar_artigo('abc', 'corpo')$q$, '22023');
select teste.erro('KB03f erro conhecido sem problema recusado',
  $q$select public.criar_artigo('Titulo valido', 'corpo', p_erro_conhecido => true)$q$, '22023');
select set_config('kb.a_int', (public.criar_artigo('VPN desconecta ao trocar de rede', E'Passo 1\r\nPasso 2',
  'Resumo da VPN', current_setting('kb.c_rede')::bigint, current_setting('kb.s_vpn')::bigint,
  array[' VPN ', 'vpn', 'Rede']) ->> 'id'), false);
select teste.ok('KB03g texto e palavras-chave normalizados na gravação',
  (select corpo = E'Passo 1\nPasso 2' and palavras_chave = array['vpn', 'rede'] from public.artigos
    where id = current_setting('kb.a_int')::bigint));

-- Data API: a sessão não escreve na base nem lê as colunas de bastidor.
select teste.erro('KB04a insert direto em artigos recusado',
  $q$insert into public.artigos (numero, titulo, corpo) values ('KB', 'Titulo valido', 'x')$q$, '42501');
select teste.erro('KB04b update direto em artigos recusado',
  $q$update public.artigos set titulo = 'Trocado direto' where id = current_setting('kb.a_int')::bigint$q$, '42501');
select teste.erro('KB04c sessão não lê problema_id nem autor_id', $q$select problema_id, autor_id from public.artigos$q$, '42501');
select teste.erro('KB04d insert direto em versoes_artigo recusado',
  $q$insert into public.versoes_artigo (artigo_id, numero_versao, titulo, corpo) values (1, 1, 'x', 'x')$q$, '42501');
select teste.erro('KB04e insert direto em vinculos_artigo recusado',
  $q$insert into public.vinculos_artigo (artigo_id, tarefa_id) values (1, 1)$q$, '42501');

-- ---------------------------------------------------------------------
-- Publicação e versões (RF-K03, RF-K07; RN-720, RN-721)
-- ---------------------------------------------------------------------
select teste.erro('KB05a sem categoria não publica (RN-720)',
  $q$select public.publicar_artigo(current_setting('kb.a_sem')::bigint, 1)$q$, '42501');
select teste.como(:'ag2');
select teste.erro('KB05b agente de outro grupo não alcança o rascunho para publicar (404)',
  $q$select public.publicar_artigo(current_setting('kb.a_int')::bigint, 1)$q$, 'P0002');
select teste.como(:'ag');
select teste.erro('KB05c versão desatualizada', $q$select public.publicar_artigo(current_setting('kb.a_int')::bigint, 9)$q$, '40001');
select set_config('kb.r', public.publicar_artigo(current_setting('kb.a_int')::bigint, 1)::text, false);
select teste.ok('KB05d publicado: versão 1, slug do título, uma versão imutável',
  (select estado = 'publicado' and versao_publicada = 1 and slug = 'vpn-desconecta-ao-trocar-de-rede' and publicado_em is not null
     from public.artigos where id = current_setting('kb.a_int')::bigint)
  and (select count(*) = 1 from public.versoes_artigo where artigo_id = current_setting('kb.a_int')::bigint),
  current_setting('kb.r'));
reset role;
select teste.erro('KB05e versão publicada não muda nem como dono',
  $q$update public.versoes_artigo set titulo = 'trocado' where artigo_id = current_setting('kb.a_int')::bigint$q$, null);
select teste.erro('KB05f publicado não volta a rascunho nem pelo dono do banco (transição)',
  $q$update public.artigos set estado = 'rascunho' where id = current_setting('kb.a_int')::bigint$q$, '23514');
set role authenticated;

-- Artigos de portal: um no portal de TI (público, só logado), um público
-- no portal de TI e um no portal restrito de RH.
select teste.como(:'ag');
select set_config('kb.a_portal', (public.criar_artigo('VPN desconecta no Wi-Fi da sede', 'Desligue e ligue o Wi-Fi',
  null, current_setting('kb.c_rede')::bigint, current_setting('kb.s_vpn')::bigint) ->> 'id'), false);
select teste.erro('KB06a portal sem portal escolhido',
  $q$select public.definir_visibilidade_artigo(current_setting('kb.a_portal')::bigint, 1, 'portal', '{}')$q$, '22023');
select public.definir_visibilidade_artigo(current_setting('kb.a_portal')::bigint, 1, 'portal', array[:p_ti]);
select public.publicar_artigo(current_setting('kb.a_portal')::bigint, 2);
select set_config('kb.a_pub', (public.criar_artigo('Como trocar a senha do email', 'Acesse o portal de senhas',
  null, current_setting('kb.c_rede')::bigint, current_setting('kb.s_email')::bigint) ->> 'id'), false);
select teste.erro('KB06b tornar público pede confirmação (RN-723)',
  $q$select public.definir_visibilidade_artigo(current_setting('kb.a_pub')::bigint, 1, 'publico', array[current_setting('kb.p_ti')::bigint])$q$, '22023');
select teste.erro('KB06c agente não torna público: só o coordenador do grupo da categoria',
  $q$select public.definir_visibilidade_artigo(current_setting('kb.a_pub')::bigint, 1, 'publico', array[current_setting('kb.p_ti')::bigint], true)$q$, '42501');
select teste.como(:'coord');
select public.definir_visibilidade_artigo(current_setting('kb.a_pub')::bigint, 1, 'publico', array[:p_ti], true);
select public.publicar_artigo(current_setting('kb.a_pub')::bigint, 2);
reset role;
select teste.ok('KB06d visibilidade gravada na trilha com os portais',
  exists (select 1 from public.auditoria where acao = 'artigo.visibilidade' and registro_id = current_setting('kb.a_pub')
            and depois ->> 'visibilidade' = 'publico' and depois -> 'portais' = to_jsonb(array[:p_ti])));
set role authenticated;
select teste.como(:'ag');
select set_config('kb.a_rh', (public.criar_artigo('Ferias e licencas', 'Regras de ferias', null,
  current_setting('kb.c_rede')::bigint) ->> 'id'), false);
select public.definir_visibilidade_artigo(current_setting('kb.a_rh')::bigint, 1, 'portal', array[:p_rh]);
select public.publicar_artigo(current_setting('kb.a_rh')::bigint, 2);

-- ---------------------------------------------------------------------
-- Leitura pela RLS (RF-K06, RF-283; RN-722, RN-530; CT-K19)
-- ---------------------------------------------------------------------
select teste.como(:'sol');
select teste.ok('KB07a solicitante não lê o artigo interno publicado',
  not exists (select 1 from public.artigos where id = current_setting('kb.a_int')::bigint));
select teste.ok('KB07b portal do solicitante não devolve o artigo interno pelo slug',
  public.ler_artigo_do_portal('ti-kb', 'vpn-desconecta-ao-trocar-de-rede') is null);
select teste.ok('KB07c solicitante lê o artigo de portal que alcança',
  public.ler_artigo_do_portal('ti-kb', (select slug from public.artigos where id = current_setting('kb.a_portal')::bigint))
    ->> 'situacao' = 'publicado');
select teste.ok('KB07d solicitante fora do público do portal de RH não lê o artigo de lá',
  not exists (select 1 from public.artigos where id = current_setting('kb.a_rh')::bigint)
  and public.ler_artigo_do_portal('rh-kb', 'ferias-e-licencas') is null);
select teste.ok('KB07e solicitante não lê rascunho, versões, próxima versão nem vínculos',
  not exists (select 1 from public.artigos where id = current_setting('kb.a_sem')::bigint)
  and not exists (select 1 from public.versoes_artigo) and not exists (select 1 from public.rascunhos_artigo)
  and not exists (select 1 from public.vinculos_artigo));
select teste.erro('KB07f solicitante não abre a ficha interna (404)',
  $q$select public.ler_artigo((select numero from public.artigos where id = current_setting('kb.a_portal')::bigint))$q$, 'P0002');
select teste.como(:'sol2');
select teste.ok('KB07g membro do público de RH lê o artigo de lá',
  public.ler_artigo_do_portal('rh-kb', 'ferias-e-licencas') ->> 'titulo' = 'Ferias e licencas');
select teste.como(:'ag2');
select teste.ok('KB07h agente de outro grupo lê o publicado interno, não o rascunho alheio',
  exists (select 1 from public.artigos where id = current_setting('kb.a_int')::bigint)
  and not exists (select 1 from public.artigos where id = current_setting('kb.a_sem')::bigint));
select teste.como(:'aud');
select teste.ok('KB07i auditor lê o rascunho', exists (select 1 from public.artigos where id = current_setting('kb.a_sem')::bigint));

reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.ok('KB08a visitante lê o artigo público do portal público',
  public.ler_artigo_do_portal('ti-kb', 'como-trocar-a-senha-do-email') ->> 'situacao' = 'publicado');
select teste.ok('KB08b visitante diante do artigo só de portal: exige login (RN-722)',
  public.ler_artigo_do_portal('ti-kb', 'vpn-desconecta-no-wi-fi-da-sede') = '{"situacao": "exige_login"}'::jsonb);
select teste.ok('KB08c visitante: interno, inexistente e portal fechado dão o mesmo nulo',
  public.ler_artigo_do_portal('ti-kb', 'vpn-desconecta-ao-trocar-de-rede') is null
  and public.ler_artigo_do_portal('ti-kb', 'nao-existe') is null and public.ler_artigo_do_portal('rh-kb', 'ferias-e-licencas') is null);
select teste.ok('KB08d visitante só vê o artigo público pela Data API (dos desta categoria)',
  (select array_agg(titulo order by titulo) from public.artigos where categoria_id = :c_rede)
    = array['Como trocar a senha do email']);
select teste.erro('KB08e visitante não lê colunas de bastidor', $q$select autor_id from public.artigos$q$, '42501');
select teste.erro('KB08f visitante não chama a escrita', $q$select public.criar_artigo('Titulo valido', 'x')$q$, '42501');
select teste.ok('KB08g busca do visitante só traz o público',
  (select array_agg(x ->> 'titulo') from jsonb_array_elements(public.buscar_artigos('senha email', :p_ti)) x)
    = array['Como trocar a senha do email']
  and jsonb_array_length(public.buscar_artigos('wi-fi sede', :p_ti)) = 0);
select teste.ok('KB08h categorias do portal só com artigo legível (a vazia não aparece)',
  (select array_agg(x ->> 'nome') from jsonb_array_elements(public.categorias_do_portal(:p_ti)) x) = array['Rede KB']);
reset role;

-- ---------------------------------------------------------------------
-- Busca e sugestão (RF-K15, RF-K16; RN-726, RN-760; CT-K10)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'sol');
select teste.ok('KB09a busca do solicitante no portal: portal e público, nunca o interno',
  (select array_agg(x ->> 'titulo' order by x ->> 'titulo') from jsonb_array_elements(public.buscar_artigos('vpn', :p_ti)) x)
    = array['VPN desconecta no Wi-Fi da sede']);
select teste.ok('KB09b prefixo: "descon" acha "desconecta"', jsonb_array_length(public.buscar_artigos('descon', :p_ti)) = 1);
select teste.ok('KB09c sugestão com "vpn caindo" acha "VPN desconecta" (qualquer palavra, RN-726)',
  public.sugerir_artigos('vpn caindo', :p_ti) -> 0 ->> 'titulo' = 'VPN desconecta no Wi-Fi da sede');
select teste.erro('KB09d termo de um caractere recusado (RN-760)', $q$select public.buscar_artigos('a', 1)$q$, '22023');
select teste.erro('KB09e sugestão com dois caracteres recusada (RN-726)', $q$select public.sugerir_artigos('vp')$q$, '22023');
select teste.ok('KB09f só palavra vazia ou de parada devolve lista vazia, sem erro',
  public.buscar_artigos('de a', :p_ti) = '[]'::jsonb);
select teste.ok('KB09g aspas e operadores no termo viram texto', public.buscar_artigos($t$vpn' | !x:*$t$, :p_ti) = '[]'::jsonb);
select teste.erro('KB09h lista interna é do atendimento', $q$select public.listar_artigos()$q$, '42501');
select teste.ok('KB09i navegação por categoria sem termo',
  jsonb_array_length(public.buscar_artigos(null, :p_ti, :c_rede)) = 2);
select teste.como(:'ag');
select teste.ok('KB09j agente acha o interno pela busca sem portal',
  exists (select 1 from jsonb_array_elements(public.buscar_artigos('trocar rede')) x where x ->> 'visibilidade' = 'interno'));
select teste.ok('KB09k lista interna filtra rascunhos',
  (select bool_and(x ->> 'estado' = 'rascunho') and count(*) >= 1 from jsonb_array_elements(public.listar_artigos(p_estado => 'rascunho')) x));

-- ---------------------------------------------------------------------
-- Próxima versão, restauração e conflito (RF-K02, RF-K07; RF-287)
-- ---------------------------------------------------------------------
select set_config('kb.v', (select versao::text from public.artigos where id = current_setting('kb.a_portal')::bigint), false);
select public.salvar_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.v')::integer,
  'VPN desconecta no Wi-Fi da sede', 'Texto novo em revisao', null, :c_rede, current_setting('kb.s_vpn')::bigint);
select teste.ok('KB10a salvar o publicado grava a próxima versão sem mudar o que o leitor vê',
  (select corpo = 'Desligue e ligue o Wi-Fi' from public.artigos where id = current_setting('kb.a_portal')::bigint)
  and (select corpo = 'Texto novo em revisao' from public.rascunhos_artigo where artigo_id = current_setting('kb.a_portal')::bigint));
select teste.erro('KB10b salvar com a versão antiga dá conflito',
  $q$select public.salvar_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.v')::integer, 'Titulo valido', 'x')$q$, '40001');
select teste.como(:'sol');
select teste.ok('KB10c o leitor do portal continua com o texto publicado',
  public.ler_artigo_do_portal('ti-kb', 'vpn-desconecta-no-wi-fi-da-sede') ->> 'corpo' = 'Desligue e ligue o Wi-Fi');
select teste.como(:'ag');
select public.publicar_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.v')::integer + 1);
select teste.ok('KB10d publicar a próxima versão: versão 2, rascunho some, slug fica',
  (select corpo = 'Texto novo em revisao' and versao_publicada = 2 and slug = 'vpn-desconecta-no-wi-fi-da-sede'
     from public.artigos where id = current_setting('kb.a_portal')::bigint)
  and not exists (select 1 from public.rascunhos_artigo where artigo_id = current_setting('kb.a_portal')::bigint)
  and (select count(*) = 2 from public.versoes_artigo where artigo_id = current_setting('kb.a_portal')::bigint));
select set_config('kb.v', (select versao::text from public.artigos where id = current_setting('kb.a_portal')::bigint), false);
select teste.erro('KB10e publicar sem próxima versão: nada a publicar',
  $q$select public.publicar_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.v')::integer)$q$, '23514');
select public.restaurar_versao_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.v')::integer, 1);
select teste.ok('KB10f restaurar a versão 1 publica de novo como versão 3',
  (select corpo = 'Desligue e ligue o Wi-Fi' and versao_publicada = 3 from public.artigos where id = current_setting('kb.a_portal')::bigint)
  and (select restaurada_de = 1 from public.versoes_artigo where artigo_id = current_setting('kb.a_portal')::bigint and numero_versao = 3));
select teste.ok('KB10g histórico com as três versões, da mais nova à mais antiga',
  (select array_agg((x ->> 'numero_versao')::integer) from jsonb_array_elements(public.versoes_do_artigo(current_setting('kb.a_portal')::bigint)) x)
    = array[3, 2, 1]);
reset role;
insert into public.artigos (numero, titulo, corpo, categoria_id, autor_id)
values ('KB', 'Rascunho da Leitura KB', 'Texto', current_setting('kb.c_leitura')::bigint, :'ag2');
select set_config('kb.a_leit', (select id::text from public.artigos where titulo = 'Rascunho da Leitura KB'), false);
set role authenticated;
select teste.como(:'agro');
select teste.ok('KB10h grupo que só lê a categoria vê o rascunho dela (RF-327)',
  exists (select 1 from public.artigos where id = current_setting('kb.a_leit')::bigint));
select teste.erro('KB10i e não salva', $q$select public.salvar_artigo(current_setting('kb.a_leit')::bigint, 1, 'Titulo valido', 'x')$q$, '42501');

-- ---------------------------------------------------------------------
-- Arquivamento e duplicação (RF-K04; RN-729)
-- ---------------------------------------------------------------------
select teste.como(:'coord');
select set_config('kb.v', (select versao::text from public.artigos where id = current_setting('kb.a_pub')::bigint), false);
select teste.como(:'ag2');
select teste.erro('KB11a agente que não é autor nem coordenador não arquiva',
  $q$select public.arquivar_artigo(current_setting('kb.a_pub')::bigint, current_setting('kb.v')::integer)$q$, '42501');
select teste.como(:'coord');
select public.arquivar_artigo(current_setting('kb.a_pub')::bigint, current_setting('kb.v')::integer);
select teste.ok('KB11b arquivado sai da busca e da sugestão',
  public.buscar_artigos('senha email', :p_ti) = '[]'::jsonb and public.sugerir_artigos('senha', :p_ti) = '[]'::jsonb);
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.ok('KB11c visitante no endereço do arquivado lê "arquivado" (RN-729)',
  public.ler_artigo_do_portal('ti-kb', 'como-trocar-a-senha-do-email') = '{"situacao": "arquivado"}'::jsonb);
reset role;
select teste.erro('KB11d arquivado não muda nem pelo dono do banco',
  $q$update public.artigos set titulo = 'Trocado no arquivo' where id = current_setting('kb.a_pub')::bigint$q$, '23514');
set role authenticated;
select teste.como(:'coord');
select teste.erro('KB11e arquivado não volta a publicado',
  $q$select public.publicar_artigo(current_setting('kb.a_pub')::bigint, current_setting('kb.v')::integer + 1)$q$, '23514');
select set_config('kb.a_dup', (public.duplicar_artigo(current_setting('kb.a_pub')::bigint) ->> 'id'), false);
select teste.ok('KB11f duplicar cria rascunho interno, sem portal, apontando a origem',
  (select estado = 'rascunho' and visibilidade = 'interno' and titulo = 'Como trocar a senha do email'
     from public.artigos where id = current_setting('kb.a_dup')::bigint)
  and not exists (select 1 from public.artigos_portais where artigo_id = current_setting('kb.a_dup')::bigint)
  and public.ler_artigo((select numero from public.artigos where id = current_setting('kb.a_dup')::bigint)) ->> 'duplicado_de'
    = (select numero from public.artigos where id = current_setting('kb.a_pub')::bigint));

-- ---------------------------------------------------------------------
-- Erro conhecido ligado ao PRB (RF-K10, RF-K11; RF-284; RN-725, RN-207)
-- ---------------------------------------------------------------------
select teste.como(:'sol');
select teste.erro('KB12a solicitante não gera erro conhecido', $q$select public.gerar_erro_conhecido(current_setting('kb.prb')::bigint)$q$, 'P0002');
select teste.como(:'ag');
select set_config('kb.a_ec', (public.gerar_erro_conhecido(:prb) ->> 'id'), false);
select teste.ok('KB12b rascunho de erro conhecido com sintomas, causa e contorno do PRB',
  (select erro_conhecido and titulo = 'Erro conhecido: PRB KB VPN' and corpo like '## Sintomas%## Causa%## Solução de contorno%'
          and contorno = 'Reconectar pelo cliente' and servico_id = current_setting('kb.s_vpn')::bigint
     from public.artigos where id = current_setting('kb.a_ec')::bigint));
select public.salvar_artigo(current_setting('kb.a_ec')::bigint, 1, 'Erro conhecido: PRB KB VPN', 'Reconecte pelo cliente',
  null, :c_rede, current_setting('kb.s_vpn')::bigint, '{}', true, :prb);
select teste.erro('KB12c agente não publica o erro conhecido: só o coordenador do grupo do PRB',
  $q$select public.publicar_artigo(current_setting('kb.a_ec')::bigint, 2)$q$, '42501');
select teste.como(:'coordp');
select set_config('kb.estado_prb', (select estado from public.tarefas where id = current_setting('kb.prb')::bigint), false);
select public.publicar_artigo(current_setting('kb.a_ec')::bigint, 2);
select teste.ok('KB12d coordenador do PRB publica; o PRB não muda de estado (spec 0009, divergência 4)',
  (select estado = 'publicado' from public.artigos where id = current_setting('kb.a_ec')::bigint)
  and (select estado = current_setting('kb.estado_prb') from public.tarefas where id = current_setting('kb.prb')::bigint));
select set_config('kb.a_ec2', (public.gerar_erro_conhecido(:prb) ->> 'id'), false);
select public.salvar_artigo(current_setting('kb.a_ec2')::bigint, 1, 'Segundo erro conhecido', 'Texto', null, :c_rede,
  null, '{}', true, :prb);
select teste.erro('KB12e um só erro conhecido publicado por PRB',
  $q$select public.publicar_artigo(current_setting('kb.a_ec2')::bigint, 2)$q$, '23505');
select teste.ok('KB12f ficha do erro conhecido mostra o PRB a quem o abre',
  public.ler_artigo((select numero from public.artigos where id = current_setting('kb.a_ec2')::bigint)) -> 'problema'
    ->> 'erro_conhecido_publicado' = (select numero from public.artigos where id = current_setting('kb.a_ec')::bigint));
select teste.erro('KB12g o problema do erro conhecido publicado não muda',
  $q$select public.salvar_artigo(current_setting('kb.a_ec')::bigint, (select versao from public.artigos where id = current_setting('kb.a_ec')::bigint), 'Erro conhecido: PRB KB VPN', 'x', null, current_setting('kb.c_rede')::bigint, null, '{}', true, current_setting('kb.prb_c')::bigint)$q$, '22023');
select set_config('kb.a_ec3', (public.gerar_erro_conhecido(:prb_c) ->> 'id'), false);
select public.salvar_artigo(current_setting('kb.a_ec3')::bigint, 1, 'Erro do cancelado', 'Texto', null, :c_rede, null, '{}', true, :prb_c);
reset role;
update public.tarefas set estado = 'cancelado' where id = :prb_c;
set role authenticated;
select teste.como(:'coordp');
select teste.erro('KB12h PRB cancelado não recebe erro conhecido publicado',
  $q$select public.publicar_artigo(current_setting('kb.a_ec3')::bigint, 2)$q$, '23514');
select teste.erro('KB12i PRB encerrado não gera rascunho', $q$select public.gerar_erro_conhecido(current_setting('kb.prb_c')::bigint)$q$, '23514');

-- PRB fechado pede revisão ao autor (RF-K11, RF-284).
reset role;
update public.tarefas set estado = 'em_analise' where id = :prb;
update public.tarefas set estado = 'causa_identificada' where id = :prb;
update public.tarefas set estado = 'resolvido' where id = :prb;
update public.tarefas set estado = 'fechado' where id = :prb;
select teste.ok('KB12j PRB fechado: revisão pedida e aviso ao autor do erro conhecido',
  (select revisao_pedida_em is not null from public.artigos where id = current_setting('kb.a_ec')::bigint)
  and exists (select 1 from public.notificacoes_app n where n.destinatario_id = :'ag' and n.tarefa_id = :prb
                and n.titulo = 'O problema ' || (select numero from public.tarefas where id = :prb)
                               || ' foi fechado. Revise o erro conhecido '
                               || (select numero from public.artigos where id = current_setting('kb.a_ec')::bigint)));
select teste.ok('KB12k só o erro conhecido publicado recebe o aviso (não o rascunho)',
  (select revisao_pedida_em is null from public.artigos where id = current_setting('kb.a_ec2')::bigint));
set role authenticated;
select teste.como(:'ag');
select teste.ok('KB12l com o PRB fechado, o autor arquiva o erro conhecido',
  (public.ler_artigo((select numero from public.artigos where id = current_setting('kb.a_ec')::bigint)) -> 'permissoes' ->> 'arquivar')::boolean);

-- ---------------------------------------------------------------------
-- Vínculos e links em nota pública (RF-K12, RF-K13; RN-728; CT-K17)
-- ---------------------------------------------------------------------
select teste.erro('KB13a rascunho não se vincula',
  $q$select public.vincular_artigo(current_setting('kb.a_sem')::bigint, current_setting('kb.inc')::bigint)$q$, '23514');
select public.vincular_artigo(current_setting('kb.a_int')::bigint, :inc, false);
select set_config('kb.r', public.vincular_artigo(current_setting('kb.a_int')::bigint, :inc, true)::text, false);
select teste.ok('KB13b vincular de novo atualiza a marca, sem repetir',
  (current_setting('kb.r')::jsonb ->> 'usos')::integer = 1
  and (select usado_na_resolucao from public.vinculos_artigo where artigo_id = current_setting('kb.a_int')::bigint));
select teste.ok('KB13c ficha conta os usos e os usados na resolução',
  (select (j ->> 'usos')::integer = 1 and (j ->> 'usos_na_resolucao')::integer = 1
     from (select public.ler_artigo((select numero from public.artigos where id = current_setting('kb.a_int')::bigint)) j) x));
select teste.ok('KB13d nota pública: interno e desconhecido barram, o de portal passa',
  public.artigos_ilegiveis_no_registro(:inc, array[(select numero from public.artigos where id = current_setting('kb.a_int')::bigint),
    'vpn-desconecta-no-wi-fi-da-sede', 'KB9999999'])
    = array[(select numero from public.artigos where id = current_setting('kb.a_int')::bigint), 'KB9999999']);
select teste.erro('KB13e mais de vinte referências',
  $q$select public.artigos_ilegiveis_no_registro(current_setting('kb.inc')::bigint, array(select 'KB' || g from generate_series(1, 21) g))$q$, '22023');
select teste.como(:'sol');
select teste.erro('KB13f solicitante não vincula artigo (404)',
  $q$select public.vincular_artigo(current_setting('kb.a_portal')::bigint, current_setting('kb.inc')::bigint)$q$, 'P0002');

-- ---------------------------------------------------------------------
-- Categorias (RF-K09; RF-282)
-- ---------------------------------------------------------------------
select teste.como(:'ag');
select teste.erro('KB14a agente não cria categoria',
  $q$select public.salvar_categoria_conhecimento(null, 'Nova KB', null, 0, null, current_setting('kb.g_rede')::bigint)$q$, '42501');
select teste.como(:'coord');
select set_config('kb.c_sub', (public.salvar_categoria_conhecimento(null, 'Sub KB', :c_rede, 1, 'wifi',
  current_setting('kb.g_rede')::bigint, array[:p_ti]) ->> 'id'), false);
select teste.ok('KB14b coordenador do grupo cria subcategoria ligada ao portal',
  exists (select 1 from public.categorias_conhecimento where id = current_setting('kb.c_sub')::bigint and pai_id = :c_rede));
select teste.erro('KB14c terceiro nível recusado',
  $q$select public.salvar_categoria_conhecimento(null, 'Neta KB', current_setting('kb.c_sub')::bigint, 0, null, current_setting('kb.g_rede')::bigint)$q$, '23514');
select teste.erro('KB14d coordenador não mexe em categoria de outro grupo',
  $q$select public.salvar_categoria_conhecimento(current_setting('kb.c_outro')::bigint, 'Outro KB', null, 0, null, current_setting('kb.g_rede')::bigint)$q$, '42501');
reset role;

-- MFA exigido do papel e sessão em aal1: a escrita recusa (RN-504).
update public.instalacao set mfa_obrigatorio_papeis = array['agente'];
set role authenticated;
select teste.como(:'ag', 'aal1');
select teste.erro('KB16a agente em aal1 com MFA exigido não grava',
  $q$select public.criar_artigo('Titulo valido', 'corpo')$q$, '42501');
select teste.como(:'ag', 'aal2');
select teste.ok('KB16b em aal2 grava', (public.criar_artigo('Artigo em aal2', 'corpo') ->> 'id') is not null);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

select teste.ok('KB15a escrita da base vai para a trilha sem o corpo',
  exists (select 1 from public.auditoria where tabela = 'artigos' and registro_id = current_setting('kb.a_int'))
  and not exists (select 1 from public.auditoria where tabela = 'artigos' and (depois ? 'corpo' or antes ? 'corpo')));
select teste.ok('KB15b tabelas novas com RLS ligada',
  (select bool_and(c.relrowsecurity) from pg_class c
    where c.oid in ('public.versoes_artigo'::regclass, 'public.rascunhos_artigo'::regclass, 'public.vinculos_artigo'::regclass,
                    'public.categorias_conhecimento_portais'::regclass)));
select set_config('request.jwt.claims', '', false);
