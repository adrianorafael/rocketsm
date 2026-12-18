-- =====================================================================
-- Versão 0.20.3 (PEND-296, PEND-263 e PEND-285): os avisos de segurança
-- da conta que as RPCs mandam (papéis, segundo fator cadastrado, bloqueado
-- e desbloqueado) saem por privado.avisar_seguranca_por_tipo
-- (20261222100000), com texto fixo e a janela de 10 minutos por
-- destinatário, pessoa afetada e tipo em privado.janelas_de_aviso (AVS01
-- em diante).
--   AVS01: o texto fixo, com o modelo aviso_conta_email neutralizado pelo
--     dono (o que a sessão da administração faz sem reautenticação).
--   AVS02: um tipo não segura outro (o desbloqueio não suprime o bloqueio
--     seguinte nem o cadastro do fator, PEND-263).
--   AVS03: o desbloqueio sem tentativa removida não manda e-mail nem abre
--     janela (PEND-285).
--   AVS04: o reenvio de um e-mail antigo não move a janela (R0021-46).
--   AVS05: a função nova recusa tipo desconhecido e não é executável por
--     ninguém além do dono (R0020-21); nenhuma função do banco chama as
--     duas funções antigas, pelo texto da definição (nome com ou sem aspas)
--     nem pela dependência do corpo begin atomic (AVS05c, R0203-03 e,
--     desde a PEND-349, R0207-06), também com comentário entre o nome e o
--     parêntese (PEND-352, R0210-03). Olha só public, privado e o pg_temp
--     da sessão (os controles).
--   AVS06: a vez é tomada num comando só: duas chamadas simultâneas, por
--     duas conexões de verdade pelo dblink, mandam um e-mail só para o
--     mesmo destinatário, pessoa e tipo, e um cada para tipos diferentes
--     (R0203-01); a espera vista é a da linha, com a conexão 1 em
--     pg_blocking_pids da 2 (PEND-349; revisão da 0.20.7, seção 5.1).
--   AVS07: o estouro do teto do dia avisa também cada administrador ativo
--     menos a própria pessoa (PEND-232), com texto fixo e janela própria.
-- A Prova 64 remove as cópias dos chamadores (20261222100100 a
-- 20261222100400) e espera as AVS01 a AVS04, a AVS05c (os chamadores
-- antigos voltam) e a PRV09i (desde a emenda da PEND-232, também as AVS07,
-- porque remove também 20261223200100); a 65 lê a janela de
-- fila_envios.criado_em (AVS04a, AVS06a e AVS06b); a 66 tira a janela
-- (AVS06a, AVS06b, AVS07a, AVS07b, LIM17a, LIM17b e ENT06c); as 36 e 48 também trazem de volta um chamador antigo
-- (AVS05c); a 25, sem a isenção, faz a AVS06d nascer retida; a 70 decide a vez antes de gravar a janela, em dois comandos
-- (a sabotagem C da revisão da 0.20.3: AVS06a e AVS06b); a 71 cria uma
-- função nova que chama a função antiga do aviso (AVS05c), a 74 a mesma com
-- corpo begin atomic e a 75 com o schema e o nome entre aspas (a sabotagem
-- S7 da revisão da 0.20.7; AVS05c), e a 78 a mesma em plpgsql com um
-- comentário entre o nome e o parêntese (a SB1 da revisão da 0.20.10;
-- AVS05c).
-- Roda depois de administracao-telas.sql e antes de configuracao.sql, só
-- com a migração 20261222100000. Não roda o tique: as pessoas daqui não
-- recebem os avisos de texto fixo do relógio dos fatores nem da senha.
-- Fixtures próprias, com o prefixo c2200000 nos UUIDs. Devolve o modelo
-- aviso_conta_email como estava.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm1  'c2200000-0000-0000-0000-000000000001'
\set adm2  'c2200000-0000-0000-0000-000000000002'
\set alvo  'c2200000-0000-0000-0000-000000000003'
\set alvo2 'c2200000-0000-0000-0000-000000000004'
\set alvo3 'c2200000-0000-0000-0000-000000000005'
\set alvo4 'c2200000-0000-0000-0000-000000000006'
\set alvo5 'c2200000-0000-0000-0000-000000000007'
\set alvo6 'c2200000-0000-0000-0000-000000000008'
\set alvo7 'c2200000-0000-0000-0000-000000000009'
\set alvo8 'c2200000-0000-0000-0000-00000000000a'

reset role;
select set_config('request.jwt.claims', '', false);

insert into auth.users (id, email)
select u::uuid, 'avs' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'adm1', :'adm2', :'alvo', :'alvo2', :'alvo3', :'alvo4', :'alvo5', :'alvo6', :'alvo7', :'alvo8']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa AVS ' || right(u, 2), 'avs' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'adm1', :'adm2', :'alvo', :'alvo2', :'alvo3', :'alvo4', :'alvo5', :'alvo6', :'alvo7', :'alvo8']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'adm1', 'administrador'), (:'adm2', 'administrador');

-- O modelo neutralizado: assunto e corpo sem as variáveis do aviso.
select set_config('avs.modelo', coalesce((select jsonb_build_object('assunto', assunto, 'corpo', corpo)::text
                                            from public.modelos_mensagem where codigo = 'aviso_conta_email'), ''), false);
update public.modelos_mensagem set assunto = 'FeedSM', corpo = 'Mensagem automática do FeedSM.' where codigo = 'aviso_conta_email';

-- O e-mail mais recente de um tipo (de qualquer um, com p_aviso nulo) para a pessoa.
create function pg_temp.ultimo(p_dest uuid, p_afetado uuid, p_aviso text) returns public.fila_envios
language sql as $$
  select f.* from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca' and f.destinatario_id = p_dest
     and f.detalhes ->> 'pessoa_afetada' = p_afetado::text
     and (p_aviso is null or coalesce(f.detalhes ->> 'aviso', '') = p_aviso)
   order by f.id desc limit 1;
$$;

-- ---------------------------------------------------------------------
-- O bloqueio, o desbloqueio e o bloqueio seguinte da mesma pessoa.
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'alvo' from generate_series(1, 50);
select teste.como(:'alvo', 'aal1');
set role authenticated;
select set_config('avs.b1', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d1', public.desbloquear_segundo_fator_usuario(:'alvo') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01a o e-mail do bloqueio sai com o texto fixo, com o modelo neutralizado',
  current_setting('avs.b1') = 'true'
  and (select count(*) > 0 and bool_and(f.estado = 'pendente' and f.assunto = 'Verificação em duas etapas bloqueada hoje'
                                         and f.corpo like 'Houve muitas tentativas de código%ficou bloqueada.%'
                                         and f.corpo like '%Mensagem automática do FeedSM.')
         from public.fila_envios f
        where f.destinatario_id = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado'),
  current_setting('avs.b1'));
select teste.ok('AVS01b o e-mail do desbloqueio sai com o texto fixo, logo depois do bloqueio',
  current_setting('avs.d1')::integer = 50
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_desbloqueado')).estado = 'pendente'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_desbloqueado')).corpo
        like 'O bloqueio da verificação em duas etapas da sua conta foi retirado por quem administra%',
  current_setting('avs.d1'));

-- Passados os 10 minutos do bloqueio (a janela e a fila recuam 11 minutos),
-- um bloqueio novo, minutos depois do desbloqueio.
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes'
 where afetado_id = :'alvo' and aviso = 'segundo_fator_bloqueado';
update public.fila_envios set criado_em = criado_em - interval '11 minutes'
 where destinatario_id = :'alvo' and detalhes ->> 'aviso' = 'segundo_fator_bloqueado';
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'alvo' from generate_series(1, 50);
select teste.como(:'alvo', 'aal1');
set role authenticated;
select set_config('avs.b2', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS02a o desbloqueio recente não suprime o e-mail do bloqueio seguinte (PEND-263)',
  current_setting('avs.b2') = 'true'
  and (select count(*) from public.fila_envios f
        where f.destinatario_id = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado') = 2
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_bloqueado')).estado = 'pendente'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_bloqueado')).criado_em > now() - interval '1 minute',
  current_setting('avs.b2'));

-- O cadastro do fator, logo depois do desbloqueio e do bloqueio (R0020-17).
select set_config('session_replication_role', 'replica', false);
insert into auth.mfa_factors (user_id, factor_type, status, created_at) values (:'alvo', 'totp', 'verified', now() - interval '1 minute');
select set_config('session_replication_role', 'origin', false);
select set_config('request.jwt.claims', json_build_object('sub', :'alvo', 'role', 'authenticated', 'aal', 'aal2',
  'session_id', 'c2200000-5e55-0000-0000-000000000001',
  'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - 5)))::text, false);
set role authenticated;
select set_config('avs.c1', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01c o e-mail do cadastro do fator sai com o texto fixo',
  current_setting('avs.c1') = 'true'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).assunto = 'Verificação em duas etapas ativada'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).corpo
        like 'Um aplicativo autenticador foi cadastrado na sua conta.%',
  current_setting('avs.c1'));
select teste.ok('AVS02b o desbloqueio e o bloqueio recentes não suprimem o e-mail do cadastro do fator (R0020-17)',
  (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).estado = 'pendente'
  and (select count(*) from privado.janelas_de_aviso
        where destinatario_id = :'alvo' and afetado_id = :'alvo'
          and ultimo_email_em > now() - interval '10 minutes') = 3);

-- ---------------------------------------------------------------------
-- O aviso dos papéis: a conta pelo e-mail, nunca pelo nome.
-- ---------------------------------------------------------------------
update public.perfis set nome = 'Nome Trocado AVS' where id = :'alvo3';
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo3', array['auditor'], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01d o e-mail dos papéis sai com o texto fixo, com o e-mail da conta e sem o nome',
  (select count(*) > 0 and bool_and(f.estado = 'pendente' and f.assunto = 'Papéis de administração alterados'
                                     and f.corpo like 'Os papéis da conta ' || (select email from public.perfis where id = :'alvo3')
                                                      || ' agora são: auditor.%'
                                     and f.corpo not like '%Nome Trocado AVS%')
     from public.fila_envios f
    where f.destinatario_id = :'adm2' and f.detalhes ->> 'pessoa_afetada' = :'alvo3')
  and not exists (select 1 from public.fila_envios f
                   where f.destinatario_id = :'adm1' and f.detalhes ->> 'pessoa_afetada' = :'alvo3'));

-- ---------------------------------------------------------------------
-- AVS03: desbloqueio sem tentativa removida (PEND-285).
-- ---------------------------------------------------------------------
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d2', public.desbloquear_segundo_fator_usuario(:'alvo2') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS03a sem tentativa removida: a trilha e o aviso no app, sem e-mail e sem janela',
  current_setting('avs.d2') = '0'
  and exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_desbloqueado_pelo_administrador'
                and a.registro_id = :'alvo2')
  and (select count(*) from public.notificacoes_app n
        where n.destinatario_id = :'alvo2' and n.titulo = 'Verificação em duas etapas desbloqueada') > 0
  and not exists (select 1 from public.fila_envios f where f.destinatario_id = :'alvo2')
  and not exists (select 1 from privado.janelas_de_aviso j where j.afetado_id = :'alvo2'),
  current_setting('avs.d2'));
insert into public.eventos_limite (chave) values ('segundo_fator:' || :'alvo2');
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d3', public.desbloquear_segundo_fator_usuario(:'alvo2') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS03b o desbloqueio seguinte, com tentativa removida, manda o e-mail',
  current_setting('avs.d3') = '1'
  and (select count(*) from public.fila_envios f where f.destinatario_id = :'alvo2') = 1
  and (pg_temp.ultimo(:'alvo2', :'alvo2', 'segundo_fator_desbloqueado')).estado = 'pendente',
  current_setting('avs.d3'));

-- ---------------------------------------------------------------------
-- AVS04: o reenvio não move a janela (R0021-46). O e-mail dos papéis de
-- alvo4 para adm2 falha de vez; 11 minutos depois, a administração o
-- reenvia (criado_em vira agora) e, em seguida, troca os papéis de novo.
-- ---------------------------------------------------------------------
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo4', array['auditor'], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('avs.r_id', coalesce((pg_temp.ultimo(:'adm2', :'alvo4', null)).id::text, '0'), false);
update public.fila_envios set estado = 'dead_letter', criado_em = criado_em - interval '11 minutes'
 where id = current_setting('avs.r_id')::bigint;
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes' where afetado_id = :'alvo4';
select set_config('avs.r_janela', (select ultimo_email_em::text from privado.janelas_de_aviso
                                    where destinatario_id = :'adm2' and afetado_id = :'alvo4' and aviso = 'papeis_alterados'), false);
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.reenviar_envio(t.x) is not null from (select nullif(current_setting('avs.r_id'), '0')::bigint as x) t where t.x is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('avs.r_ok', (
  (select estado from public.fila_envios where id = current_setting('avs.r_id')::bigint) not in ('falhou', 'dead_letter')
  and (select ultimo_email_em::text from privado.janelas_de_aviso
        where destinatario_id = :'adm2' and afetado_id = :'alvo4' and aviso = 'papeis_alterados') = current_setting('avs.r_janela'))::text,
  false);
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo4', '{}'::text[], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS04a o reenvio não move a janela, e a troca seguinte, 11 minutos depois do e-mail anterior, manda o e-mail',
  current_setting('avs.r_ok') = 'true'
  and (select count(*) from public.fila_envios f
        where f.destinatario_id = :'adm2' and f.detalhes ->> 'pessoa_afetada' = :'alvo4') = 2
  and (pg_temp.ultimo(:'adm2', :'alvo4', null)).id <> current_setting('avs.r_id')::bigint
  and (pg_temp.ultimo(:'adm2', :'alvo4', null)).estado = 'pendente',
  current_setting('avs.r_ok'));

-- ---------------------------------------------------------------------
-- AVS05: tipo fechado e nenhuma execução fora do dono (R0020-21).
-- ---------------------------------------------------------------------
select teste.erro('AVS05a tipo desconhecido é recusado',
  format('select privado.avisar_seguranca_por_tipo(%L, %L)', :'alvo', 'qualquer'), '22023');
select teste.ok('AVS05b nenhuma execução para anon, authenticated nem service_role',
  to_regprocedure('privado.avisar_seguranca_por_tipo(uuid, text, boolean)') is not null
  and not has_function_privilege('anon', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute')
  and not has_function_privilege('service_role', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute'));

-- AVS05c (R0203-03, R0207-06, R0210-03, R0210c-08): privado.avisar_seguranca_da_conta
-- e privado.avisar_desbloqueio_do_segundo_fator continuam no banco sem
-- chamador vigente e leem o modelo editável. Nenhuma outra função dos três
-- schemas olhados (public, privado e o pg_temp desta sessão, onde moram só
-- os controles e a limpeza) as chama. Uma chamadora noutro schema (teste,
-- extensions, auth) fica de fora. Três buscas:
--   pelo texto: sem diferença de maiúsculas, no texto cru de
--     pg_get_functiondef, com o nome entre aspas ou não
--     ("privado"."avisar_seguranca_da_conta"( também casa), e, desde a
--     PEND-359 (R0212-03, spec 0022, RF-J18), o NOME SOZINHO (sem exigir o
--     parêntese, entre limites de palavra) no corpo sem os comentários: o
--     prosrc, sem o delimitador de fora (pg_get_functiondef no corpo begin
--     atomic, em que prosrc é vazio). Desde a emenda da revisão da
--     0.21.0 (spec 0022, RF-J17), a limpeza é uma passada só, da esquerda
--     para a direita (pg_temp.avs_sem_comentarios), como o lexer do
--     Postgres: fora de comentário, a primeira coisa que casa é um
--     comentário de linha (`--`, até o fim da linha, mesmo com `/*`
--     depois), a abertura de um comentário de bloco (aninhado, até fechar o
--     último), uma string entre aspas simples ou um identificador entre
--     aspas duplas (os dois guardados como estão, com o `--` e o `/*` de
--     dentro) e, desde a PEND-359, um literal entre `$tag$` (até o mesmo
--     `$tag$`, guardado como string). Antes da PEND-359 a limpeza lia
--     pg_get_functiondef e o corpo entre `$$` como código, e um `$q$'$q$`
--     ou um `$q$--$q$` no corpo abria uma string ou um comentário falsos
--     (a SB-A e a SB-A2 da revisão da 0.21.2). Antes da 0.21.1, os
--     comentários de bloco saíam primeiro, e um
--     `-- /*` de linha antes do parêntese, com o `*/` adiante, comia a
--     chamada (a SB1 da revisão da 0.21.0);
--   pelo identificador Unicode: todo `U&"` (ou `u&"`) numa função de public
--     ou privado é acusado, porque o nome escapado não casa com o texto
--     (a SB2 da revisão da 0.21.0) e nenhuma função o usa;
--   pela dependência: pg_depend de pg_proc para pg_proc, que o corpo
--     begin atomic grava para cada função que chama (o plpgsql não grava).
-- Fica de fora a chamada por SQL dinâmico com o nome montado em pedaços, a
-- de uma política ou visão, a string com barra invertida antes do apóstrofo
-- (E'\'', que a limpeza toma pelo fim da string; nenhuma função do banco a
-- usa) e o corpo entre `$tag$` dentro de outra string. O nome sozinho
-- também acusa uma função que só o tenha numa string (nenhuma vigente o
-- tem). A consulta não passa
-- no vazio: exige funções conferidas, o controle de que a busca pelo texto
-- acha as chamadas vigentes a privado.avisar_seguranca_por_tipo e sete
-- controles em pg_temp que chamam a mesma função: um begin atomic (achado
-- pela dependência), um plpgsql com o schema e o nome entre aspas (achado
-- pelo texto cru), um com um comentário de bloco aninhado e um de linha
-- entre o nome e o parêntese, um com `-- /*` antes do parêntese e o `*/`
-- adiante (os dois achados só pelo texto sem comentários) e um com o nome
-- em `U&"` (achado pelo identificador Unicode), e, desde a PEND-359, um
-- com `$q$'$q$` antes de um comentário de linha entre o nome e o parêntese
-- e um com `$q$--$q$` antes da chamada na mesma linha (os dois achados só
-- pelo nome no corpo limpo). As buscas são a mesma
-- expressão para o alvo antigo e para o controle. Vale com ou sem as
-- funções antigas no banco (as Provas 25, 30, 47 e 48 removem as
-- migrações delas). A limpeza não tem o nome das funções no corpo: a
-- consulta a acusaria. As Provas 71, 74, 75, 78, 92, 93, 99 e 100 criam
-- uma chamadora a mais, uma de cada forma (a 92 e a 93, a SB1 e a SB2 da
-- revisão da 0.21.0; a 99 e a 100, a SB-A e a SB-A2 da revisão da 0.21.2).
create function pg_temp.avs_sem_comentarios(p_texto text) returns text language plpgsql immutable as $f$
declare
  v_resto text := p_texto;
  v_saida text := '';
  v_nivel integer := 0;
  v_pedaco text;
  v_fim integer;
begin
  while v_resto <> '' loop
    if v_nivel > 0 then
      v_pedaco := (regexp_match(v_resto, '^(/\*|\*/|[^/*]+|.)'))[1];
      if v_pedaco = '/*' then
        v_nivel := v_nivel + 1;
      elsif v_pedaco = '*/' then
        v_nivel := v_nivel - 1;
        if v_nivel = 0 then
          v_saida := v_saida || ' ';
        end if;
      end if;
    else
      v_pedaco := (regexp_match(v_resto, '^(--[^\n]*|/\*|''(?:[^'']|'''')*''|"(?:[^"]|"")*"|\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$|[^-/''"$]+|.)'))[1];
      -- PEND-359 (R0212-03): um literal entre $tag$ é string até o mesmo
      -- $tag$ (ou até o fim, sem fechamento), guardado como está.
      if v_pedaco ~ '^\$([A-Za-z_][A-Za-z0-9_]*)?\$$' then
        v_fim := strpos(substr(v_resto, char_length(v_pedaco) + 1), v_pedaco);
        if v_fim = 0 then
          v_pedaco := v_resto;
        else
          v_pedaco := substr(v_resto, 1, 2 * char_length(v_pedaco) + v_fim - 1);
        end if;
      end if;
      if v_pedaco like '--%' then
        v_saida := v_saida || ' ';
      elsif v_pedaco = '/*' then
        v_nivel := 1;
      else
        v_saida := v_saida || v_pedaco;
      end if;
    end if;
    v_resto := substr(v_resto, char_length(v_pedaco) + 1);
  end loop;
  return v_saida;
end;
$f$;
create function pg_temp.avs_controle_atomico(p_afetado uuid) returns integer language sql
begin atomic
  select privado.avisar_seguranca_por_tipo(p_afetado, 'segundo_fator_cadastrado');
end;
create function pg_temp.avs_controle_com_aspas(p_afetado uuid) returns integer language plpgsql as $$
begin
  return "privado"."avisar_seguranca_por_tipo"(p_afetado, 'segundo_fator_cadastrado');
end;
$$;
create function pg_temp.avs_controle_com_comentario(p_afetado uuid) returns integer language plpgsql as $$
begin
  return privado.avisar_seguranca_por_tipo /* um /* aninhado */ dois */ -- e um de linha
    (p_afetado, 'segundo_fator_cadastrado');
end;
$$;
create function pg_temp.avs_controle_linha_e_bloco(p_afetado uuid) returns integer language plpgsql as $$
begin
  return privado.avisar_seguranca_por_tipo -- /*
    (p_afetado, 'segundo_fator_cadastrado'); -- */
end;
$$;
create function pg_temp.avs_controle_unicode(p_afetado uuid) returns integer language plpgsql as $$
begin
  return privado.U&"avisar\005Fseguranca_por_tipo"(p_afetado, 'segundo_fator_cadastrado');
end;
$$;
create function pg_temp.avs_controle_dolar_apostrofo(p_afetado uuid) returns integer language plpgsql as $$
declare
  v text := $q$'$q$;
begin
  return privado.avisar_seguranca_por_tipo -- x
    (p_afetado, 'segundo_fator_cadastrado');
end;
$$;
create function pg_temp.avs_controle_dolar_comentario(p_afetado uuid) returns integer language plpgsql as $$
declare
  v text;
begin
  v := $q$--$q$; return privado.avisar_seguranca_por_tipo /* c */ (p_afetado, 'segundo_fator_cadastrado');
end;
$$;
create temporary view avs_chamadas as
  with funcoes as (
    select p.oid, n.nspname, p.proname, p.pronamespace = pg_my_temp_schema() as controle,
           pg_get_functiondef(p.oid) as definicao,
           coalesce(nullif(p.prosrc, ''), pg_get_functiondef(p.oid)) as corpo
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname in ('public', 'privado') or p.pronamespace = pg_my_temp_schema())
       and p.prokind in ('f', 'p')
       and p.proname not in ('avisar_seguranca_da_conta', 'avisar_desbloqueio_do_segundo_fator')
  ), c as (
    select f.*, pg_temp.avs_sem_comentarios(f.corpo) as corpo_limpo,
           f.definicao ~* 'u&"' as unicode
      from funcoes f
  )
  select c.nspname, c.proname, c.controle, c.unicode, a.alvo, a.antiga,
         (c.definicao ~* ('"?' || a.alvo || '"?\s*\(')
          or c.corpo_limpo ~* ('\m' || a.alvo || '\M')) as pelo_texto,
         exists (select 1 from pg_depend d
                   join pg_proc r on r.oid = d.refobjid
                   join pg_namespace rn on rn.oid = r.pronamespace
                  where d.classid = 'pg_proc'::regclass and d.refclassid = 'pg_proc'::regclass
                    and d.objid = c.oid and rn.nspname = 'privado' and r.proname = a.alvo) as pela_dependencia
    from c
   cross join (values ('avisar_seguranca_da_conta', true), ('avisar_desbloqueio_do_segundo_fator', true),
                      ('avisar_seguranca_por_tipo', false)) a (alvo, antiga)
   where c.proname <> a.alvo;
select teste.ok('AVS05c nenhuma função chama as funções antigas do aviso de segurança, pelo texto nem pela dependência',
  (select count(*) filter (where not controle) > 0
          and count(*) filter (where not controle and not antiga and pelo_texto) > 0
          and count(*) filter (where controle and not antiga and pela_dependencia
                                 and proname = 'avs_controle_atomico') = 1
          and count(*) filter (where controle and not antiga and pelo_texto
                                 and proname = 'avs_controle_com_aspas') = 1
          and count(*) filter (where controle and not antiga and pelo_texto
                                 and proname = 'avs_controle_com_comentario') = 1
          and count(*) filter (where controle and not antiga and pelo_texto
                                 and proname = 'avs_controle_linha_e_bloco') = 1
          and count(*) filter (where controle and not antiga and unicode
                                 and proname = 'avs_controle_unicode') = 1
          and count(*) filter (where controle and not antiga and pelo_texto
                                 and proname = 'avs_controle_dolar_apostrofo') = 1
          and count(*) filter (where controle and not antiga and pelo_texto
                                 and proname = 'avs_controle_dolar_comentario') = 1
          and count(*) filter (where not controle and antiga and (pelo_texto or pela_dependencia or unicode)) = 0
     from avs_chamadas),
  (select coalesce(string_agg(nspname || '.' || proname || ' -> ' || alvo
                              || case when pelo_texto then ' (texto)' else '' end
                              || case when pela_dependencia then ' (dependência)' else '' end
                              || case when unicode then ' (U&)' else '' end,
                              ', ' order by nspname, proname, alvo), 'nenhuma chamadora')
     from avs_chamadas where not controle and antiga and (pelo_texto or pela_dependencia or unicode))
  || ' / controles: '
  || (select coalesce(string_agg(proname || ':' || pelo_texto::text || '/' || pela_dependencia::text || '/' || unicode::text,
                                 ', ' order by proname), 'nenhum')
        from avs_chamadas where controle and not antiga and proname like 'avs\_controle\_%'));
drop view avs_chamadas;
drop function pg_temp.avs_controle_atomico(uuid);
drop function pg_temp.avs_controle_com_aspas(uuid);
drop function pg_temp.avs_controle_com_comentario(uuid);
drop function pg_temp.avs_controle_linha_e_bloco(uuid);
drop function pg_temp.avs_controle_unicode(uuid);
drop function pg_temp.avs_controle_dolar_apostrofo(uuid);
drop function pg_temp.avs_controle_dolar_comentario(uuid);
drop function pg_temp.avs_sem_comentarios(text);

-- ---------------------------------------------------------------------
-- AVS06 (R0203-01): a vez por duas conexões de verdade, pelo dblink, como
-- o LIM14 e o PRV11. A conexão 1 abre a transação e chama
-- privado.avisar_seguranca_por_tipo; a 2 chama em seguida por
-- dblink_send_query. O ensaio guarda o pid das duas e espera, por até 5 s,
-- que pg_stat_activity mostre a 2 em espera de trava de linha
-- (wait_event_type = 'Lock', wait_event transactionid ou tuple) com o pid da
-- 1 em pg_blocking_pids da 2, como a PRV11a (PEND-349; revisão da 0.20.7,
-- seção 5.1), com pg_stat_clear_snapshot a cada volta; a última leitura vai
-- no detalhe das AVS06. Depois a 1 confirma ou desfaz.
-- lock_timeout de 10 s nas duas: a trava que nunca soltasse falharia a
-- verificação em vez de travar o ensaio. Só tipos cujo destinatário é a
-- própria pessoa (pelo dblink, auth.uid() é nulo, e o aviso dos papéis iria
-- a todo administrador ativo do ensaio). A espera aparece também com a vez
-- decidida antes de gravar (a 2 ainda espera no insert da janela): as
-- AVS06a e AVS06b falham pela contagem dos e-mails, não pela espera.
--   AVS06a: sem linha de janela, a 1 confirma: um pendente e um suprimido.
--   AVS06b: com a janela vencida, a 1 confirma: um pendente e um suprimido.
--   AVS06c: sem linha de janela, a 1 desfaz: a 2 manda, a janela não se perde.
--   AVS06d: tipos diferentes ao mesmo tempo: a 2 não espera trava nenhuma
--     (nem de linha nem outra) e cada um manda.
-- A Prova 70 (a sabotagem C da revisão), a 65 (a janela lida da fila) e a
-- 66 (sem janela) derrubam as AVS06a e AVS06b; a 25 (sem a isenção do
-- limite) derruba a AVS06d. dblink_error_message devolve OK quando a
-- conexão 2 termina sem erro.
-- ---------------------------------------------------------------------
create extension if not exists dblink;
select set_config('avs.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('avs_c1', current_setting('avs.conexao'));
select dblink_connect('avs_c2', current_setting('avs.conexao'));
select dblink_exec('avs_c1', 'set lock_timeout = ''10s''');
select dblink_exec('avs_c2', 'set lock_timeout = ''10s''');
select set_config('avs.pid_c1', (select pid::text from dblink('avs_c1', 'select pg_backend_pid()') as t (pid int)), false);
select set_config('avs.pid_c2', (select pid::text from dblink('avs_c2', 'select pg_backend_pid()') as t (pid int)), false);
create function pg_temp.esperou_trava(p_conexao text, p_pid int, p_bloqueador int) returns boolean language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '5 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    perform set_config('avs.bloqueadores', coalesce((select coalesce(a.wait_event_type, '-') || '/' || coalesce(a.wait_event, '-')
                                                            || ' por ' || pg_blocking_pids(p_pid)::text
                                                       from pg_stat_activity a where a.pid = p_pid), 'sem linha'), false);
    -- Qualquer espera de trava fica registrada (a AVS06d exige nenhuma).
    if exists (select 1 from pg_stat_activity a where a.pid = p_pid and a.wait_event_type = 'Lock') then
      perform set_config('avs.qualquer_espera', 'true', false);
    end if;
    -- A espera é a da linha (transactionid ou tuple) e quem bloqueia é a
    -- conexão 1, não outra trava qualquer (PEND-349).
    if exists (select 1 from pg_stat_activity a
                where a.pid = p_pid and a.wait_event_type = 'Lock' and a.wait_event in ('transactionid', 'tuple')
                  and p_bloqueador = any (pg_blocking_pids(p_pid))) then
      return true;
    end if;
    -- A 2 terminou sem esperar (tipos diferentes) ou o teto passou.
    if dblink_is_busy(p_conexao) = 0 or clock_timestamp() > v_ate then
      return false;
    end if;
    perform pg_sleep(0.01);
  end loop;
end;
$$;
create function pg_temp.resultado_avs(p_conexao text) returns text language plpgsql as $$
declare
  v text;
begin
  select t.r into v from dblink_get_result(p_conexao, false) as t (r text);
  perform 1 from dblink_get_result(p_conexao, false) as t (r text);
  return coalesce(v, '') || '|' || dblink_error_message(p_conexao);
end;
$$;
-- Uma corrida: devolve "espera vista / resultado da 1 / resultado da 2" e
-- guarda a última leitura da espera em avs.bloqueadores.
create function pg_temp.corrida(p_afetado uuid, p_aviso1 text, p_aviso2 text, p_fim text) returns text
language plpgsql as $$
declare
  v_r1 text;
  v_esperou boolean;
begin
  perform dblink_exec('avs_c1', 'begin');
  select t.r into v_r1 from dblink('avs_c1',
    format('select privado.avisar_seguranca_por_tipo(%L, %L)::text', p_afetado, p_aviso1)) as t (r text);
  perform dblink_send_query('avs_c2',
    format('select privado.avisar_seguranca_por_tipo(%L, %L)::text', p_afetado, p_aviso2));
  perform set_config('avs.bloqueadores', '', false);
  perform set_config('avs.qualquer_espera', 'false', false);
  v_esperou := pg_temp.esperou_trava('avs_c2', current_setting('avs.pid_c2')::int, current_setting('avs.pid_c1')::int);
  perform dblink_exec('avs_c1', p_fim);
  return v_esperou::text || ' / ' || coalesce(v_r1, '') || ' / ' || pg_temp.resultado_avs('avs_c2');
end;
$$;
-- Os e-mails de um tipo para a própria pessoa, por estado e motivo.
create function pg_temp.emails(p_afetado uuid, p_aviso text) returns text language sql as $$
  select coalesce(string_agg(f.estado || coalesce(':' || f.motivo_supressao, ''), ',' order by f.estado, f.id), '')
    from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca' and f.destinatario_id = p_afetado
     and f.detalhes ->> 'pessoa_afetada' = p_afetado::text and f.detalhes ->> 'aviso' = p_aviso;
$$;

select set_config('avs.c6a', pg_temp.corrida(:'alvo5', 'segundo_fator_cadastrado', 'segundo_fator_cadastrado', 'commit'), false);
select set_config('avs.b6a', current_setting('avs.bloqueadores'), false);
insert into privado.janelas_de_aviso (destinatario_id, afetado_id, aviso, ultimo_email_em)
values (:'alvo6', :'alvo6', 'segundo_fator_bloqueado', now() - interval '11 minutes');
select set_config('avs.c6b', pg_temp.corrida(:'alvo6', 'segundo_fator_bloqueado', 'segundo_fator_bloqueado', 'commit'), false);
select set_config('avs.b6b', current_setting('avs.bloqueadores'), false);
select set_config('avs.c6c', pg_temp.corrida(:'alvo7', 'segundo_fator_cadastrado', 'segundo_fator_cadastrado', 'rollback'), false);
select set_config('avs.b6c', current_setting('avs.bloqueadores'), false);
select set_config('avs.c6d', pg_temp.corrida(:'alvo8', 'segundo_fator_cadastrado', 'segundo_fator_bloqueado', 'commit'), false);
select set_config('avs.b6d', current_setting('avs.bloqueadores'), false);
select set_config('avs.q6d', current_setting('avs.qualquer_espera'), false);
select dblink_disconnect('avs_c1');
select dblink_disconnect('avs_c2');

select teste.ok('AVS06a duas chamadas simultâneas sem janela: a segunda espera e só a primeira manda o e-mail',
  current_setting('avs.c6a') = 'true / 1 / 0|OK'
  and pg_temp.emails(:'alvo5', 'segundo_fator_cadastrado') = 'pendente,suprimida:seguranca_na_janela',
  current_setting('avs.c6a') || ' / ' || pg_temp.emails(:'alvo5', 'segundo_fator_cadastrado')
    || ' (última leitura: ' || current_setting('avs.b6a') || '; conexão 1 ' || current_setting('avs.pid_c1') || ')');
select teste.ok('AVS06b duas chamadas simultâneas com a janela vencida: só a primeira manda o e-mail',
  current_setting('avs.c6b') = 'true / 1 / 0|OK'
  and pg_temp.emails(:'alvo6', 'segundo_fator_bloqueado') = 'pendente,suprimida:seguranca_na_janela'
  and (select ultimo_email_em > now() - interval '1 minute' from privado.janelas_de_aviso
        where destinatario_id = :'alvo6' and afetado_id = :'alvo6' and aviso = 'segundo_fator_bloqueado'),
  current_setting('avs.c6b') || ' / ' || pg_temp.emails(:'alvo6', 'segundo_fator_bloqueado')
    || ' (última leitura: ' || current_setting('avs.b6b') || '; conexão 1 ' || current_setting('avs.pid_c1') || ')');
select teste.ok('AVS06c a primeira desfaz: a segunda manda o e-mail e grava a janela',
  current_setting('avs.c6c') = 'true / 1 / 1|OK'
  and pg_temp.emails(:'alvo7', 'segundo_fator_cadastrado') = 'pendente'
  and exists (select 1 from privado.janelas_de_aviso
               where destinatario_id = :'alvo7' and afetado_id = :'alvo7' and aviso = 'segundo_fator_cadastrado'),
  current_setting('avs.c6c') || ' / ' || pg_temp.emails(:'alvo7', 'segundo_fator_cadastrado')
    || ' (última leitura: ' || current_setting('avs.b6c') || '; conexão 1 ' || current_setting('avs.pid_c1') || ')');
select teste.ok('AVS06d tipos diferentes ao mesmo tempo: a segunda não espera e cada tipo manda o seu e-mail',
  current_setting('avs.c6d') = 'false / 1 / 1|OK'
  and current_setting('avs.q6d') = 'false'
  and pg_temp.emails(:'alvo8', 'segundo_fator_cadastrado') = 'pendente'
  and pg_temp.emails(:'alvo8', 'segundo_fator_bloqueado') = 'pendente',
  current_setting('avs.c6d') || ' / ' || pg_temp.emails(:'alvo8', 'segundo_fator_cadastrado')
    || ' / ' || pg_temp.emails(:'alvo8', 'segundo_fator_bloqueado')
    || ' (última leitura: ' || current_setting('avs.b6d') || '; espera de trava qualquer ' || current_setting('avs.q6d') || ')');

-- ---------------------------------------------------------------------
-- AVS07 (PEND-232, spec 0019, emenda da PEND-232): o estouro do teto do
-- dia avisa também a administração (tipo
-- segundo_fator_bloqueado_na_administracao, pela cópia de
-- registrar_teto_do_segundo_fator em 20261223200100), com texto fixo e a
-- conta pelo e-mail, nunca pelo nome; uma janela por administrador,
-- pessoa e tipo; a própria pessoa bloqueada nunca recebe o aviso da
-- administração sobre si. Os dois bloqueios de alvo são os do começo do
-- arquivo (AVS01a e AVS02a); o de adm2 é daqui. A Prova 86 tira a chamada
-- e espera exatamente as AVS07; a 64 (remove a cópia do teto) também as
-- derruba, e a 66 (sem janela), a AVS07a e a AVS07b.
-- ---------------------------------------------------------------------
create function pg_temp.adm_emails(p_dest uuid, p_afetado uuid) returns text language sql as $$
  select coalesce(string_agg(f.estado || coalesce(':' || f.motivo_supressao, ''), ',' order by f.id), '')
    from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca' and f.destinatario_id = p_dest
     and f.detalhes ->> 'pessoa_afetada' = p_afetado::text
     and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado_na_administracao';
$$;
select teste.ok('AVS07a o bloqueio avisa cada administrador por e-mail e no app, com texto fixo e a conta pelo e-mail',
  (select count(*) = 2 and bool_and(f.assunto = 'Verificação em duas etapas bloqueada numa conta'
                                     and f.corpo like 'A verificação em duas etapas da conta '
                                                      || (select email from public.perfis where id = :'alvo')
                                                      || ' ficou bloqueada hoje%RB-15%'
                                     and f.corpo not like '%Pessoa AVS%'
                                     and f.corpo like '%Mensagem automática do FeedSM.')
     from public.fila_envios f
    where f.destinatario_id in (:'adm1', :'adm2') and f.estado = 'pendente'
      and f.detalhes ->> 'pessoa_afetada' = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado_na_administracao')
  and (select count(*) from public.notificacoes_app n
        where n.destinatario_id = :'adm1' and n.titulo = 'Verificação em duas etapas bloqueada numa conta') >= 1
  and not exists (select 1 from public.fila_envios f
                   where f.destinatario_id = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado_na_administracao'),
  pg_temp.adm_emails(:'adm1', :'alvo') || ' / ' || pg_temp.adm_emails(:'adm2', :'alvo'));
select teste.ok('AVS07b o segundo bloqueio da mesma pessoa em 10 minutos: aviso no app de novo, e-mail suprimido na janela',
  pg_temp.adm_emails(:'adm1', :'alvo') = 'pendente,suprimida:seguranca_na_janela'
  and pg_temp.adm_emails(:'adm2', :'alvo') = 'pendente,suprimida:seguranca_na_janela'
  and (select count(*) from public.notificacoes_app n
        where n.destinatario_id = :'adm1' and n.titulo = 'Verificação em duas etapas bloqueada numa conta') = 2,
  pg_temp.adm_emails(:'adm1', :'alvo') || ' / ' || pg_temp.adm_emails(:'adm2', :'alvo'));
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'adm2' from generate_series(1, 50);
select teste.como(:'adm2', 'aal1');
set role authenticated;
select set_config('avs.b7', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave = 'segundo_fator_dia:' || :'adm2';
select teste.ok('AVS07c o administrador bloqueado é avisado só como pessoa; os outros administradores, como administração',
  current_setting('avs.b7') = 'true'
  and pg_temp.adm_emails(:'adm1', :'adm2') = 'pendente'
  and pg_temp.adm_emails(:'adm2', :'adm2') = ''
  and (pg_temp.ultimo(:'adm2', :'adm2', 'segundo_fator_bloqueado')).estado = 'pendente',
  current_setting('avs.b7') || ' / ' || pg_temp.adm_emails(:'adm1', :'adm2') || ' / ' || pg_temp.adm_emails(:'adm2', :'adm2'));

-- O modelo de volta.
update public.modelos_mensagem set assunto = current_setting('avs.modelo')::jsonb ->> 'assunto',
                                   corpo = current_setting('avs.modelo')::jsonb ->> 'corpo'
 where codigo = 'aviso_conta_email' and current_setting('avs.modelo') <> '';
