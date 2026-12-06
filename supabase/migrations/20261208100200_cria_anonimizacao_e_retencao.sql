-- ---------------------------------------------------------------------
-- 20261208100200_cria_anonimizacao_e_retencao.sql
-- Spec 0008: anonimização do titular e do registro vencido, execução da
-- retenção, pendências externas, pedidos do titular e a administração da
-- política e da base legal (RF-L02 a RF-L10, RF-L14, RF-L15).
--
--   1. Apoio: pseudônimo, corte da retenção, fuso, máscara da carga antiga
--      da trilha (ADR 0033 proposta) e a linha ACAO da LGPD.
--   2. Anonimização do titular (RN-612, RN-616) e do registro (RN-615,
--      RN-617, retencao-e-lgpd.md seção 6.2). A ordem importa: a marca
--      anonimizado_em é gravada primeiro, para a auditoria redigir (migração
--      20261208100100) e o formulário deixar zerar as respostas.
--   3. Execução da retenção em lotes, com limite, idempotente (SD-128).
--   4. Pendências do Auth Admin e do Storage, reservadas pelo tique.
--   5. RPCs: alterar a política, registrar a base legal, pedir, listar e
--      atender pedidos, anonimizar pelo administrador (aal2 no JWT, RN-626).
--
-- Tempo: as funções do job recebem p_agora (o ensaio passa uma data futura;
-- carimbar_transicao regrava fechado_em em toda atualização, então não dá
-- para envelhecer o registro). As RPCs usam now().
--
-- R10: aditiva. Funções novas; validar_respostas_item recriada com a mesma
-- assinatura e o mesmo contrato, salvo para o registro anonimizado.
-- Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Apoio
-- ---------------------------------------------------------------------
-- RN-612: "Pessoa anonimizada 4F2A", com os 4 primeiros caracteres do MD5
-- do id, para distinguir pessoas diferentes nos relatórios. É pseudônimo
-- (art. 13, § 4): quem tem o id chega ao mesmo texto, e é isso que mantém
-- a trilha legível sem o nome.
create or replace function privado.pseudonimo(p_id uuid) returns text
language sql
immutable
set search_path = ''
as $$
  select 'Pessoa anonimizada ' || upper(left(md5(p_id::text), 4));
$$;
revoke execute on function privado.pseudonimo(uuid) from public, anon, authenticated;

-- RF-L04: instante antes do qual o dado da categoria venceu. Anos e dias
-- contados em UTC; ano a menos em 29/02 cai em 28/02, como no Postgres e na
-- porta lib/dominio/lgpd/retencao.ts (fixtures tests/fixtures/lgpd-casos.json).
-- Categoria inativa ou inexistente: nulo, e nenhuma comparação casa.
create or replace function privado.corte_por_prazo(p_agora timestamptz, p_unidade text, p_prazo integer)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select ((p_agora at time zone 'UTC')
          - case p_unidade when 'anos' then make_interval(years => p_prazo) else make_interval(days => p_prazo) end)
         at time zone 'UTC';
$$;
revoke execute on function privado.corte_por_prazo(timestamptz, text, integer) from public, anon, authenticated;

create or replace function privado.corte_retencao(p_categoria text, p_agora timestamptz) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select privado.corte_por_prazo(p_agora, p.unidade, p.prazo)
    from public.politicas_retencao p
   where p.categoria = p_categoria and p.ativo;
$$;
revoke execute on function privado.corte_retencao(text, timestamptz) from public, anon, authenticated;

create or replace function privado.fuso_da_instalacao() returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select i.fuso from public.instalacao i limit 1), 'America/Sao_Paulo');
$$;
revoke execute on function privado.fuso_da_instalacao() from public, anon, authenticated;

-- ADR 0033 proposta, item 3: a carga antiga da trilha guarda o nome e o
-- e-mail até a partição vencer (RN-618). Quem lê a trilha passa por aqui:
-- perfil anonimizado sai com o pseudônimo; linha de registro anonimizado sai
-- sem o conteúdo. A linha guardada não muda.
create or replace function privado.mascarar_carga_auditoria(
  p_tabela text, p_registro text, p_tarefa bigint, p_carga jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_perfil  record;
  v_carga   jsonb := p_carga;
  v_campo   text;
begin
  if p_carga is null or jsonb_typeof(p_carga) <> 'object' then
    return p_carga;
  end if;
  if p_tarefa is not null
     and exists (select 1 from public.tarefas t where t.id = p_tarefa and t.anonimizado_em is not null) then
    return jsonb_build_object('lgpd', 'mascarado');
  end if;
  if p_tabela = 'perfis' and p_registro ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select p.nome, p.email, p.anonimizado_em into v_perfil from public.perfis p where p.id = p_registro::uuid;
    if v_perfil.anonimizado_em is not null then
      foreach v_campo in array array['telefone', 'cargo', 'departamento', 'localidade', 'gestor_id',
                                     'nome_exibicao', 'foto_caminho', 'fuso'] loop
        if v_carga ? v_campo then
          v_carga := jsonb_set(v_carga, array[v_campo], 'null'::jsonb);
        end if;
      end loop;
      if v_carga ? 'nome' then v_carga := jsonb_set(v_carga, '{nome}', to_jsonb(v_perfil.nome)); end if;
      if v_carga ? 'email' then v_carga := jsonb_set(v_carga, '{email}', to_jsonb(v_perfil.email)); end if;
    end if;
  end if;
  return v_carga;
end;
$$;
revoke execute on function privado.mascarar_carga_auditoria(text, text, bigint, jsonb) from public, anon, authenticated;

-- Linha ACAO da LGPD (lgpd.*, retencao.executar). Nunca leva nome, e-mail
-- nem conteúdo: só ids, pseudônimo, contagens e o motivo de quem pediu.
create or replace function privado.registrar_acao_lgpd(
  p_acao text, p_tabela text, p_registro text, p_depois jsonb, p_tarefa bigint default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, tarefa_id, operacao, acao, depois,
                                sensivel, canal, id_correlacao)
  values (auth.uid(), case when auth.uid() is null then 'sistema' else 'usuario' end, p_tabela, p_registro, p_tarefa,
          'ACAO', p_acao, p_depois,
          coalesce((select t.sensivel from public.tarefas t where t.id = p_tarefa), false),
          case when auth.uid() is null then 'sistema' else 'app' end, privado.id_correlacao_atual());
$$;
revoke execute on function privado.registrar_acao_lgpd(text, text, text, jsonb, bigint) from public, anon, authenticated;

-- aal2 sempre (RN-626), lido do JWT: privado.mfa_satisfeito só exige quando
-- a política da instalação pede.
create or replace function privado.sessao_aal2() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;
revoke execute on function privado.sessao_aal2() from public, anon, authenticated;

-- Administrador ativo em aal2: a porta das RPCs de administração da LGPD.
create or replace function privado.exigir_administrador_aal2() returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.tem_papel('administrador')
     or not privado.sessao_aal2() then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;
revoke execute on function privado.exigir_administrador_aal2() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Anonimização
-- ---------------------------------------------------------------------
-- RF-L08 (RN-612, RN-616). Recusa, sem mudar nada, quando a pessoa é
-- responsável por registro aberto ou aprovadora de APR pendente: devolve
-- {estado: 'bloqueado', registros: [números]}. O id continua: registros,
-- notas, aprovações e trilha passam a exibir o pseudônimo.
create or replace function privado.anonimizar_titular(
  p_titular uuid, p_agora timestamptz, p_origem text, p_pedido bigint default null, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v          record;
  v_bloqueio jsonb;
  v_pseudo   text;
  v_removidos jsonb := '{}'::jsonb;
  n          bigint;
begin
  select p.id, p.nome, p.foto_caminho, p.anonimizado_em into v from public.perfis p where p.id = p_titular for update;
  if not found then
    return jsonb_build_object('estado', 'nao_encontrado');
  end if;
  if v.anonimizado_em is not null then
    return jsonb_build_object('estado', 'ja_anonimizado', 'pseudonimo', v.nome);
  end if;
  select jsonb_agg(x.numero order by x.numero) into v_bloqueio
    from (select t.numero from public.tarefas t where t.responsavel_id = p_titular and t.fechado_em is null
          union
          select a.numero from public.aprovacoes a where a.aprovador_id = p_titular and a.estado = 'pendente') x;
  if v_bloqueio is not null then
    return jsonb_build_object('estado', 'bloqueado', 'registros', v_bloqueio);
  end if;

  v_pseudo := privado.pseudonimo(p_titular);
  -- anonimizado_em na mesma instrução: a linha da trilha já sai redigida.
  update public.perfis
     set nome = v_pseudo, email = 'anonimizado+' || p_titular::text || '@feedsm.invalid',
         telefone = null, cargo = null, departamento = null, localidade = null, gestor_id = null,
         nome_exibicao = null, foto_caminho = null, fuso = null, vip = false, ativo = false,
         desativado_em = coalesce(desativado_em, p_agora), anonimizado_em = p_agora
   where id = p_titular;

  delete from public.papeis_usuario where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('papeis', n);
  delete from public.membros_grupo where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('grupos', n);
  delete from public.identidades_externas where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('identidades_externas', n);
  delete from public.visoes_salvas where dono_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('visoes_salvas', n);
  delete from public.itens_carrinho where beneficiario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('linhas_de_carrinho', n);
  delete from public.carrinhos where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('carrinhos', n);
  -- RN-612: as delegações vigentes e futuras; as passadas ficam como histórico.
  delete from public.delegacoes where (delegante_id = p_titular or delegado_id = p_titular) and fim_em > p_agora;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('delegacoes', n);
  delete from public.respostas_sensiveis rs
   using public.itens_requisicao ir
   where rs.item_requisicao_id = ir.id and ir.beneficiario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('respostas_sensiveis', n);
  delete from public.notificacoes_app where destinatario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('notificacoes', n);
  delete from public.fila_envios where destinatario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('envios', n);

  -- Fora da transação: a conta no Auth (e-mail, banimento, fatores,
  -- sessões) e a foto. Ficam na fila até o adaptador concluir.
  insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
  values ('auth_anonimizar', null, p_titular::text)
  on conflict do nothing;
  if v.foto_caminho is not null then
    insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
    values ('storage_remover', null, v.foto_caminho)
    on conflict do nothing;
  end if;

  perform privado.registrar_acao_lgpd('lgpd.anonimizar_titular', 'perfis', p_titular::text,
    jsonb_build_object('pseudonimo', v_pseudo, 'origem', p_origem, 'pedido_id', p_pedido,
                       'motivo', nullif(btrim(p_motivo), ''), 'removidos', v_removidos));
  return jsonb_build_object('estado', 'anonimizado', 'pseudonimo', v_pseudo, 'removidos', v_removidos);
end;
$$;
revoke execute on function privado.anonimizar_titular(uuid, timestamptz, text, bigint, text) from public, anon, authenticated;

-- RF-L10: o registro só é anonimizado fechado, ainda não anonimizado, com o
-- pai e os filhos fechados e sem vínculo com registro aberto (seção 5 de
-- retencao-e-lgpd.md: "INC ligado a PRB aberto" espera o vínculo fechar).
create or replace function privado.registro_pode_anonimizar(p_tarefa bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select t.fechado_em is not null and t.anonimizado_em is null
       and (t.pai_id is null or exists (select 1 from public.tarefas p where p.id = t.pai_id and p.fechado_em is not null))
       and not exists (select 1 from public.tarefas f where f.pai_id = t.id and f.fechado_em is null)
       and not exists (select 1 from public.vinculos_tarefas v
                         join public.tarefas o on o.id = case when v.origem_id = t.id then v.destino_id else v.origem_id end
                        where (v.origem_id = t.id or v.destino_id = t.id) and o.fechado_em is null)
      from public.tarefas t where t.id = p_tarefa), false);
$$;
revoke execute on function privado.registro_pode_anonimizar(bigint) from public, anon, authenticated;

-- RF-L10 (RN-615, RN-617, seção 6.2). Mantém o que sustenta indicadores e
-- SLA: id, número, tipo, estado, prioridade, categoria, serviço, grupo,
-- datas, relógios e violações. Devolve nulo quando o registro não pode ser
-- anonimizado agora.
create or replace function privado.anonimizar_registro(p_tarefa bigint, p_agora timestamptz) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := '{}'::jsonb;
  n bigint;
begin
  perform 1 from public.tarefas t where t.id = p_tarefa for update;
  if not privado.registro_pode_anonimizar(p_tarefa) then
    return null;
  end if;
  -- Primeiro a marca: a partir daqui a trilha do registro sai redigida.
  update public.tarefas set anonimizado_em = p_agora where id = p_tarefa;

  -- Storage depois, pela pendência: o caminho fica guardado até a remoção.
  insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
  select 'storage_remover', 'anexos', a.caminho from public.anexos a where a.tarefa_id = p_tarefa
  on conflict do nothing;
  delete from public.anexos where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('anexos', n);
  delete from public.notas_publicas where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('notas_publicas', n);
  delete from public.notas_privadas where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('notas_privadas', n);
  delete from public.respostas_sensiveis where item_requisicao_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('respostas_sensiveis', n);
  delete from public.mensagens_email where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('mensagens_email', n);

  -- Ligações anuláveis ficam nulas (não há perfil técnico sem linha em
  -- auth.users, divergência 10); beneficiário e aprovador seguem até a
  -- anonimização da própria pessoa.
  update public.tarefas
     set titulo = 'Registro anonimizado', descricao = null, sistemas_afetados = null,
         observacao_cancelamento = null,
         motivo_ajuste_prioridade = case when prioridade_ajustada then 'Registro anonimizado' end,
         solicitante_id = null, aberto_por_id = null, responsavel_id = null
   where id = p_tarefa;
  update public.incidentes set notas_resolucao = null, resolvido_por_id = null, chave_correlacao = null
   where id = p_tarefa;
  update public.problemas set causa_raiz = null, solucao_contorno = null where id = p_tarefa;
  update public.mudancas set justificativa = null, plano_implementacao = null, plano_reversao = null, plano_teste = null
   where id = p_tarefa;
  update public.requisicoes set comentario = null where id = p_tarefa and comentario is not null;
  update public.itens_requisicao set respostas = '{}'::jsonb where id = p_tarefa and respostas <> '{}'::jsonb;
  update public.aprovacoes set comentario = null, observacao = null
   where tarefa_id = p_tarefa and (comentario is not null or observacao is not null);

  delete from public.participantes_tarefa where tarefa_id = p_tarefa;
  -- Por último: leva também o evento "atribuido" que a troca de responsável
  -- acabou de gerar, que assim nunca é despachado.
  delete from public.eventos_atividade where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos', n);
  return c;
end;
$$;
revoke execute on function privado.anonimizar_registro(bigint, timestamptz) from public, anon, authenticated;

create or replace function privado.validar_respostas_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_definicao jsonb;
  v_var       jsonb;
  v_chave     text;
begin
  -- Spec 0008 (RF-L10): o registro anonimizado zera as respostas, e o
  -- formulário não vale mais para ele.
  if exists (select 1 from public.tarefas t where t.id = new.id and t.anonimizado_em is not null) then
    return new;
  end if;
  select v.definicao into v_definicao from public.versoes_formulario v where v.id = new.versao_formulario_id;
  if v_definicao is null then
    raise exception 'versão de formulário inexistente' using errcode = '23503';
  end if;
  for v_var in select * from jsonb_array_elements(v_definicao) loop
    if coalesce((v_var ->> 'obrigatoria')::boolean, false)
       and v_var -> 'condicao_visibilidade' is null
       and coalesce((v_var ->> 'sensivel')::boolean, false) = false
       and coalesce(nullif(new.respostas ->> (v_var ->> 'nome_tecnico'), ''), null) is null then
      raise exception 'variável obrigatória sem resposta: %', v_var ->> 'nome_tecnico' using errcode = '23514';
    end if;
  end loop;
  for v_chave in select jsonb_object_keys(new.respostas) loop
    if not exists (select 1 from jsonb_array_elements(v_definicao) d where d ->> 'nome_tecnico' = v_chave) then
      raise exception 'variável fora do formulário: %', v_chave using errcode = '23514';
    end if;
    if exists (select 1 from jsonb_array_elements(v_definicao) d
               where d ->> 'nome_tecnico' = v_chave and coalesce((d ->> 'sensivel')::boolean, false)) then
      raise exception 'variável sensível não pode ir no jsonb comum: %', v_chave using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function privado.validar_respostas_item() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Execução da retenção (RF-L05, SD-128)
-- ---------------------------------------------------------------------
-- Um lote por tabela (até p_lote linhas), até p_limite_registros
-- registros e p_limite_titulares perfis por chamada, numa transação. Só
-- linha terminal sai; rodar de novo encontra só o que falta. Devolve as
-- contagens, `adiados` (registro ou perfil vencido que ainda não pode),
-- `restantes` (o que venceu e ficou para a próxima chamada), as partições
-- de auditoria vencidas e a contagem vencida de acessos_dado_pessoal (só
-- sinalizadas: RN-618, ADR 0011). Grava a linha ACAO retencao.executar.
create or replace function privado.executar_retencao(
  p_agora timestamptz, p_lote integer default 500, p_limite_registros integer default 100,
  p_limite_titulares integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lote      integer := least(greatest(coalesce(p_lote, 500), 1), 5000);
  v_lim_reg   integer := least(greatest(coalesce(p_limite_registros, 100), 0), 1000);
  v_lim_tit   integer := least(greatest(coalesce(p_limite_titulares, 50), 0), 500);
  c           jsonb := '{}'::jsonb;
  v_corte     timestamptz;
  v_corte2    timestamptz;
  n           bigint;
  v_restantes bigint := 0;
  v_feitos    integer;
  v_adiados   integer;
  r           record;
  v_res       jsonb;
  v_partes    jsonb;
begin
  -- Exclusões em lote. Cada bloco: apaga até v_lote e soma o que sobrou.
  v_corte := privado.corte_retencao('eventos_atividade', p_agora);
  delete from public.eventos_atividade e
   using (select x.id from public.eventos_atividade x
           where x.criado_em < v_corte and x.despachado_em is not null order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_atividade', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_atividade x
                                 where x.criado_em < v_corte and x.despachado_em is not null);

  v_corte := privado.corte_retencao('notificacoes', p_agora);
  delete from public.notificacoes_app e
   using (select x.id from public.notificacoes_app x where x.criado_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('notificacoes_app', n);
  v_restantes := v_restantes + (select count(*) from public.notificacoes_app x where x.criado_em < v_corte);
  delete from public.fila_envios e
   using (select x.id from public.fila_envios x
           where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('fila_envios', n);
  v_restantes := v_restantes + (select count(*) from public.fila_envios x
                                 where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou'));

  v_corte := privado.corte_retencao('integracoes', p_agora);
  delete from public.eventos_recebidos e
   using (select x.id from public.eventos_recebidos x where x.visto_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_recebidos', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_recebidos x where x.visto_em < v_corte);
  delete from public.entregas_webhook e
   using (select x.id from public.entregas_webhook x
           where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('entregas_webhook', n);
  v_restantes := v_restantes + (select count(*) from public.entregas_webhook x
                                 where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou'));

  v_corte := privado.corte_retencao('entregas_recebidas', p_agora);
  delete from public.entregas_recebidas e
   using (select x.id from public.entregas_recebidas x
           where x.recebida_em < v_corte and x.estado in ('processada', 'erro', 'descartada') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('entregas_recebidas', n);
  v_restantes := v_restantes + (select count(*) from public.entregas_recebidas x
                                 where x.recebida_em < v_corte and x.estado in ('processada', 'erro', 'descartada'));

  v_corte := privado.corte_retencao('eventos_limite', p_agora);
  delete from public.eventos_limite e
   using (select x.id from public.eventos_limite x where x.criado_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_limite', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_limite x where x.criado_em < v_corte);

  v_corte := privado.corte_retencao('lembretes_enviados', p_agora);
  delete from public.lembretes_enviados e
   using (select x.chave from public.lembretes_enviados x where x.enviado_em < v_corte order by x.chave limit v_lote) a
   where e.chave = a.chave;
  get diagnostics n = row_count; c := c || jsonb_build_object('lembretes_enviados', n);
  v_restantes := v_restantes + (select count(*) from public.lembretes_enviados x where x.enviado_em < v_corte);

  v_corte := privado.corte_retencao('execucoes_job', p_agora);
  delete from public.execucoes_job e
   using (select x.id from public.execucoes_job x
           where x.inicio_em < v_corte and x.resultado <> 'em_execucao' order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('execucoes_job', n);
  v_restantes := v_restantes + (select count(*) from public.execucoes_job x
                                 where x.inicio_em < v_corte and x.resultado <> 'em_execucao');

  v_corte := privado.corte_retencao('solicitacoes_titular', p_agora);
  delete from public.solicitacoes_titular e
   using (select x.id from public.solicitacoes_titular x
           where x.atendida_em < v_corte and x.estado in ('atendida', 'negada') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('solicitacoes_titular', n);
  v_restantes := v_restantes + (select count(*) from public.solicitacoes_titular x
                                 where x.atendida_em < v_corte and x.estado in ('atendida', 'negada'));

  -- Registros vencidos (RN-615). A janela de leitura é maior que o limite
  -- para o registro adiado não travar os que vêm depois dele.
  v_corte := privado.corte_retencao('registros_fechados', p_agora);
  v_feitos := 0; v_adiados := 0;
  for r in select t.id from public.tarefas t
            where t.fechado_em < v_corte and t.anonimizado_em is null
            order by t.fechado_em, t.id limit v_lim_reg * 5 loop
    exit when v_feitos >= v_lim_reg;
    v_res := privado.anonimizar_registro(r.id, p_agora);
    if v_res is null then v_adiados := v_adiados + 1; else v_feitos := v_feitos + 1; end if;
  end loop;
  c := c || jsonb_build_object('registros_anonimizados', v_feitos, 'registros_adiados', v_adiados);
  v_restantes := v_restantes + greatest((select count(*) from public.tarefas t
                                          where t.fechado_em < v_corte and t.anonimizado_em is null) - v_adiados, 0);

  -- Perfis desativados há mais que o prazo, sem registro aberto ligado (RN-616).
  v_corte := privado.corte_retencao('perfis_inativos', p_agora);
  v_feitos := 0; v_adiados := 0;
  for r in select p.id from public.perfis p
            where not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte and p.lote_demo_id is null
            order by p.desativado_em, p.id limit v_lim_tit * 5 loop
    exit when v_feitos >= v_lim_tit;
    if exists (select 1 from public.tarefas t
                where t.fechado_em is null and (t.solicitante_id = r.id or t.responsavel_id = r.id))
       or exists (select 1 from public.itens_requisicao ir join public.tarefas t on t.id = ir.id
                   where ir.beneficiario_id = r.id and t.fechado_em is null) then
      v_adiados := v_adiados + 1;
      continue;
    end if;
    v_res := privado.anonimizar_titular(r.id, p_agora, 'retencao');
    if v_res ->> 'estado' = 'anonimizado' then v_feitos := v_feitos + 1; else v_adiados := v_adiados + 1; end if;
  end loop;
  c := c || jsonb_build_object('titulares_anonimizados', v_feitos, 'titulares_adiados', v_adiados);
  v_restantes := v_restantes + greatest((select count(*) from public.perfis p
                                          where not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte
                                            and p.lote_demo_id is null) - v_adiados, 0);

  -- Só sinalizar (RN-618): partição anual inteira vencida e a contagem de
  -- acessos_dado_pessoal, que não é particionada e não aceita delete.
  v_corte := privado.corte_retencao('auditoria', p_agora);
  select coalesce(jsonb_agg(x.relname order by x.relname), '[]'::jsonb) into v_partes
    from (select c2.relname, pg_get_expr(c2.relpartbound, c2.oid) as limite
            from pg_catalog.pg_inherits i join pg_catalog.pg_class c2 on c2.oid = i.inhrelid
           where i.inhparent = 'public.auditoria'::regclass) x
   where x.limite like 'FOR VALUES FROM%'
     and substring(x.limite from 'TO \(''([^'']+)''\)')::timestamptz <= v_corte;
  v_corte2 := privado.corte_retencao('acessos_dado_pessoal', p_agora);
  c := c || jsonb_build_object('auditoria_particoes_vencidas', v_partes,
                               'acessos_dado_pessoal_vencidos',
                               (select count(*) from public.acessos_dado_pessoal a where a.acessado_em < v_corte2));
  c := c || jsonb_build_object('restantes', v_restantes);

  perform privado.registrar_acao_lgpd('retencao.executar', 'politicas_retencao', 'retencao', c);
  return c;
end;
$$;
revoke execute on function privado.executar_retencao(timestamptz, integer, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Pendências externas (RF-L07)
-- ---------------------------------------------------------------------
-- Reserva por tempo, sem gastar tentativa; dez falhas param a linha (fica
-- aberta, para o operador ver). Concluir só mexe em linha aberta.
create or replace function privado.reservar_pendencias_lgpd(p_lote integer, p_reserva_seg integer)
returns table (id bigint, tipo text, bucket text, alvo text, tentativas smallint)
language sql
security definer
set search_path = ''
as $$
  update public.pendencias_lgpd_externas p
     set reservada_ate = now() + make_interval(secs => greatest(coalesce(p_reserva_seg, 120), 10))
    from (select x.id from public.pendencias_lgpd_externas x
           where x.concluida_em is null and x.tentativas < 10 and (x.reservada_ate is null or x.reservada_ate < now())
           order by x.id limit least(greatest(coalesce(p_lote, 50), 1), 500)
           for update skip locked) a
   where p.id = a.id
  returning p.id, p.tipo, p.bucket, p.alvo, p.tentativas;
$$;
revoke execute on function privado.reservar_pendencias_lgpd(integer, integer) from public, anon, authenticated;

create or replace function privado.concluir_pendencia_lgpd(p_id bigint, p_resultado text, p_erro text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_resultado not in ('ok', 'falha', 'sem_adaptador') then
    raise exception 'resultado inválido' using errcode = '22023';
  end if;
  update public.pendencias_lgpd_externas
     set concluida_em = case when p_resultado = 'ok' then now() end,
         tentativas = tentativas + case when p_resultado = 'falha' then 1 else 0 end,
         ultimo_erro = case when p_resultado = 'falha' then left(p_erro, 200) else ultimo_erro end,
         reservada_ate = null
   where id = p_id and concluida_em is null;
  return found;
end;
$$;
revoke execute on function privado.concluir_pendencia_lgpd(bigint, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. RPCs
-- ---------------------------------------------------------------------
-- RF-L02: o prazo muda só dentro dos limites da categoria, pelo
-- administrador em aal2, com motivo. Auditada pelo gatilho da tabela e por
-- uma linha ACAO com o motivo.
create or replace function public.alterar_politica_retencao(
  p_categoria text, p_prazo integer, p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  perform privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  if char_length(v_motivo) not between 10 and 300 then
    raise exception 'motivo de 10 a 300 caracteres' using errcode = '22023';
  end if;
  select p.categoria, p.prazo, p.minimo, p.maximo, p.unidade into v
    from public.politicas_retencao p where p.categoria = p_categoria for update;
  if not found then
    raise exception 'categoria não encontrada' using errcode = 'P0002';
  end if;
  if p_prazo is null or p_prazo not between v.minimo and v.maximo then
    raise exception 'prazo fora dos limites da categoria' using errcode = '22023';
  end if;
  update public.politicas_retencao set prazo = p_prazo where categoria = p_categoria;
  perform privado.registrar_acao_lgpd('lgpd.alterar_retencao', 'politicas_retencao', p_categoria,
    jsonb_build_object('de', v.prazo, 'para', p_prazo, 'unidade', v.unidade, 'motivo', v_motivo));
  return jsonb_build_object('categoria', p_categoria, 'prazo', p_prazo, 'unidade', v.unidade);
end;
$$;
revoke execute on function public.alterar_politica_retencao(text, integer, text, uuid) from public, anon;
grant execute on function public.alterar_politica_retencao(text, integer, text, uuid) to authenticated;

-- RF-L03 (RN-607): a base legal escolhida pelo controlador.
create or replace function public.registrar_base_legal(
  p_codigo text, p_base_legal text, p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid;
  v_base  text := btrim(coalesce(p_base_legal, ''));
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  v_uid := privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  if char_length(v_base) not between 1 and 300 or char_length(v_motivo) not between 10 and 300 then
    raise exception 'base legal de 1 a 300 e motivo de 10 a 300 caracteres' using errcode = '22023';
  end if;
  update public.finalidades_tratamento
     set base_legal = v_base, confirmada_por = v_uid, confirmada_em = now()
   where codigo = p_codigo;
  if not found then
    raise exception 'finalidade não encontrada' using errcode = 'P0002';
  end if;
  perform privado.registrar_acao_lgpd('lgpd.registrar_base_legal', 'finalidades_tratamento', p_codigo,
    jsonb_build_object('motivo', v_motivo));
  return jsonb_build_object('codigo', p_codigo, 'base_legal', v_base);
end;
$$;
revoke execute on function public.registrar_base_legal(text, text, text, uuid) from public, anon;
grant execute on function public.registrar_base_legal(text, text, text, uuid) to authenticated;

-- RF-L14 (RN-608, RN-610, RN-613): titular e prazo vêm do banco; um pedido
-- aberto por tipo (o repetido devolve o existente).
create or replace function public.pedir_direito_titular(
  p_tipo text, p_campos jsonb default null, p_justificativa text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_just   text := nullif(btrim(coalesce(p_justificativa, '')), '');
  v_campos jsonb := null;
  v_chave  text;
  v_valor  jsonb;
  v        record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_tipo is null or p_tipo not in ('correcao', 'eliminacao') then
    raise exception 'tipo de pedido inválido' using errcode = '22023';
  end if;
  if char_length(v_just) > 2000 then
    raise exception 'justificativa longa' using errcode = '22023';
  end if;
  if p_tipo = 'correcao' then
    if p_campos is null or jsonb_typeof(p_campos) <> 'object' or p_campos = '{}'::jsonb then
      raise exception 'correção sem campos' using errcode = '22023';
    end if;
    v_campos := '{}'::jsonb;
    for v_chave, v_valor in select * from jsonb_each(p_campos) loop
      if v_chave not in ('nome', 'cargo', 'departamento', 'localidade') or jsonb_typeof(v_valor) <> 'string'
         or char_length(btrim(v_valor #>> '{}')) not between 1 and 120 then
        raise exception 'campo de correção inválido' using errcode = '22023';
      end if;
      v_campos := v_campos || jsonb_build_object(v_chave, btrim(v_valor #>> '{}'));
    end loop;
  elsif p_campos is not null and p_campos <> '{}'::jsonb then
    raise exception 'eliminação não leva campos' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('lgpd.pedido:' || v_uid::text || ':' || p_tipo, 0));
  select s.id, s.prazo_em into v from public.solicitacoes_titular s
   where s.titular_id = v_uid and s.tipo = p_tipo and s.estado in ('recebida', 'em_analise')
   order by s.id limit 1;
  if found then
    return jsonb_build_object('id', v.id, 'prazo_em', v.prazo_em, 'ja_existia', true);
  end if;
  insert into public.solicitacoes_titular (titular_id, tipo, campos, justificativa, prazo_em)
  values (v_uid, p_tipo, v_campos, v_just, now() + interval '15 days')
  returning id, prazo_em into v;
  perform privado.registrar_acao_lgpd('lgpd.pedido', 'solicitacoes_titular', v.id::text,
    jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('id', v.id, 'prazo_em', v.prazo_em, 'ja_existia', false);
end;
$$;
revoke execute on function public.pedir_direito_titular(text, jsonb, text, uuid) from public, anon;
grant execute on function public.pedir_direito_titular(text, jsonb, text, uuid) to authenticated;

-- RF-L15 (RN-608, RN-636): a fila aberta, por prazo, para o administrador e
-- o auditor (a encarregada lê com o papel auditor).
create or replace function public.fila_pedidos_titular()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'titular_id', s.titular_id, 'titular', p.nome, 'tipo', s.tipo, 'estado', s.estado,
             'campos', s.campos, 'justificativa', s.justificativa, 'prazo_em', s.prazo_em, 'criado_em', s.criado_em,
             'atrasado', s.prazo_em < now())
           order by s.prazo_em, s.id)
      from public.solicitacoes_titular s
      left join public.perfis p on p.id = s.titular_id
     where s.estado in ('recebida', 'em_analise')), '[]'::jsonb);
end;
$$;
revoke execute on function public.fila_pedidos_titular() from public, anon;
grant execute on function public.fila_pedidos_titular() to authenticated;

-- RF-L15: em análise, atendido ou negado; pedido fechado não muda; a
-- eliminação só fecha como atendida pela anonimização (RF-L09).
create or replace function public.atender_pedido_titular(
  p_id bigint, p_estado text, p_resposta text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid;
  v      record;
  v_resp text := nullif(btrim(coalesce(p_resposta, '')), '');
begin
  v_uid := privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_estado is null or p_estado not in ('em_analise', 'atendida', 'negada') then
    raise exception 'estado inválido' using errcode = '22023';
  end if;
  if char_length(v_resp) > 2000 or (p_estado <> 'em_analise' and coalesce(char_length(v_resp), 0) < 10) then
    raise exception 'resposta de 10 a 2000 caracteres para fechar' using errcode = '22023';
  end if;
  select s.id, s.tipo, s.estado into v from public.solicitacoes_titular s where s.id = p_id for update;
  if not found then
    raise exception 'pedido não encontrado' using errcode = 'P0002';
  end if;
  if v.estado in ('atendida', 'negada') then
    raise exception 'pedido já fechado' using errcode = '23514';
  end if;
  if v.tipo in ('eliminacao', 'anonimizacao') and p_estado = 'atendida' then
    raise exception 'eliminação fecha pela anonimização' using errcode = '23514';
  end if;
  update public.solicitacoes_titular
     set estado = p_estado, resposta = coalesce(v_resp, resposta),
         atendida_por = case when p_estado = 'em_analise' then atendida_por else v_uid end,
         atendida_em = case when p_estado = 'em_analise' then null else now() end
   where id = p_id;
  perform privado.registrar_acao_lgpd('lgpd.atender_pedido', 'solicitacoes_titular', p_id::text,
    jsonb_build_object('tipo', v.tipo, 'estado', p_estado));
  return jsonb_build_object('id', p_id, 'estado', p_estado);
end;
$$;
revoke execute on function public.atender_pedido_titular(bigint, text, text, uuid) from public, anon;
grant execute on function public.atender_pedido_titular(bigint, text, text, uuid) to authenticated;

-- RF-L09 (RN-626, RF-352): irreversível. Administrador em aal2, confirmação
-- pelo e-mail atual do titular, motivo; com pedido, fecha o pedido como
-- atendido com a resposta da RN-613. Bloqueio vira 23514 com os números no
-- detalhe (JSON).
create or replace function public.anonimizar_titular(
  p_titular uuid, p_confirmacao text, p_pedido_id bigint default null, p_motivo text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid;
  v_email  text;
  v_anon   timestamptz;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_res    jsonb;
begin
  v_uid := privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_titular is null or p_titular = v_uid then
    raise exception 'titular inválido' using errcode = '22023';
  end if;
  if char_length(v_motivo) not between 10 and 300 then
    raise exception 'motivo de 10 a 300 caracteres' using errcode = '22023';
  end if;
  select p.email, p.anonimizado_em into v_email, v_anon from public.perfis p where p.id = p_titular for update;
  if not found then
    raise exception 'titular não encontrado' using errcode = 'P0002';
  end if;
  if v_anon is not null then
    raise exception 'titular já anonimizado' using errcode = '23514';
  end if;
  if lower(btrim(coalesce(p_confirmacao, ''))) <> lower(v_email) then
    raise exception 'confirmação não confere' using errcode = '22023';
  end if;
  if p_pedido_id is not null then
    perform 1 from public.solicitacoes_titular s
     where s.id = p_pedido_id and s.titular_id = p_titular and s.tipo in ('eliminacao', 'anonimizacao')
       and s.estado in ('recebida', 'em_analise')
     for update;
    if not found then
      raise exception 'pedido não encontrado' using errcode = 'P0002';
    end if;
  end if;
  v_res := privado.anonimizar_titular(p_titular, now(), 'administrador', p_pedido_id, v_motivo);
  if v_res ->> 'estado' = 'bloqueado' then
    raise exception 'titular com registro aberto' using errcode = '23514', detail = (v_res -> 'registros')::text;
  end if;
  if p_pedido_id is not null then
    update public.solicitacoes_titular
       set estado = 'atendida', atendida_por = v_uid, atendida_em = now(),
           resposta = 'Pedido atendido por anonimização: os dados que identificam a pessoa foram trocados por um '
                      || 'pseudônimo. Os registros de atendimento ficam guardados pelo prazo da política de retenção '
                      || '(art. 16, I e II, da LGPD), sem identificar a pessoa.'
     where id = p_pedido_id;
  end if;
  return v_res;
end;
$$;
revoke execute on function public.anonimizar_titular(uuid, text, bigint, text, uuid) from public, anon;
grant execute on function public.anonimizar_titular(uuid, text, bigint, text, uuid) to authenticated;
