-- =====================================================================
-- Spec 0024, leva A2 (RF-IN12, RF-IN13, RF-IN15, C13 e C14 do G1): o
-- formato da nota, a nota formatada, editar e excluir a própria nota.
--
-- O banco grava o texto e o formato; o HTML só nasce na leitura, no
-- servidor. `markdown_nota` é recusado a quem não atende o registro por
-- uma política restritiva só de inclusão: a Data API grava a coluna
-- direto. `editar_nota` e `excluir_nota` são `security definer` porque a
-- sessão não tem `update` nas tabelas de nota; a guarda vem escrita no
-- começo. Linhas que as provas trocam têm forma fixa e não se repetem
-- neste cabeçalho.
--
-- O portão de nota privada em saída (REV-031) passa a ignorar as marcas
-- de formatação dos dois lados (CT-IN12): texto copiado sem os asteriscos
-- também é barrado.
--
-- R10: coluna com padrão, funções novas; o código da 0.26.0 continua
-- usando `adicionar_nota`. Idempotente.
-- =====================================================================

alter table public.notas_publicas add column if not exists formato text not null default 'texto';
alter table public.notas_privadas add column if not exists formato text not null default 'texto';
alter table public.notas_publicas drop constraint if exists ck_notas_publicas_formato;
alter table public.notas_publicas add constraint ck_notas_publicas_formato check (formato in ('texto', 'markdown_nota'));
alter table public.notas_privadas drop constraint if exists ck_notas_privadas_formato;
alter table public.notas_privadas add constraint ck_notas_privadas_formato check (formato in ('texto', 'markdown_nota'));
grant insert (formato) on public.notas_publicas to authenticated;
grant insert (formato) on public.notas_privadas to authenticated;

drop policy if exists notas_publicas_formato on public.notas_publicas;
create policy notas_publicas_formato on public.notas_publicas as restrictive
  for insert to authenticated
  with check (formato = 'texto' or privado.pode_escrever_interno(tarefa_id));

create or replace function public.adicionar_nota_formatada(
  p_tarefa_id bigint, p_corpo text, p_privada boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v_estado text;
  v_tipo   text;
  v_id     bigint;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.estado, t.tipo into v_estado, v_tipo from public.tarefas t where t.id = p_tarefa_id;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if p_privada then
    insert into public.notas_privadas (tarefa_id, corpo, formato) values (p_tarefa_id, p_corpo, 'markdown_nota') returning id into v_id;
  else
    -- RN-011: registro encerrado não recebe nota pública.
    if privado.estado_terminal(v_tipo, v_estado) then
      raise exception 'registro encerrado' using errcode = '23514';
    end if;
    insert into public.notas_publicas (tarefa_id, corpo, formato) values (p_tarefa_id, p_corpo, 'markdown_nota') returning id into v_id;
  end if;
  return jsonb_build_object('id', v_id, 'tarefa_id', p_tarefa_id, 'privada', p_privada);
end;
$$;
revoke execute on function public.adicionar_nota_formatada(bigint, text, boolean, uuid) from public, anon, service_role;
grant execute on function public.adicionar_nota_formatada(bigint, text, boolean, uuid) to authenticated;

create or replace function public.editar_nota(
  p_nota_id bigint, p_privada boolean, p_corpo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n record;
  t record;
  v_quando timestamptz := now();
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_privada then
    select x.id, x.tarefa_id, x.autor_id, x.origem, x.corpo, x.criado_em, x.excluida_em, x.oculta_em
      into n from public.notas_privadas x where x.id = p_nota_id for no key update;
  else
    select x.id, x.tarefa_id, x.autor_id, x.origem, x.corpo, x.criado_em, x.excluida_em, x.oculta_em
      into n from public.notas_publicas x where x.id = p_nota_id for no key update;
  end if;
  if not found then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if n.autor_id is distinct from auth.uid() then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if not privado.pode_ver_tarefa(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if p_privada and not privado.pode_escrever_interno(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  select x.tipo, x.estado into t from public.tarefas x where x.id = n.tarefa_id;
  if n.origem <> 'app' or n.excluida_em is not null or n.oculta_em is not null then
    raise exception 'nota que não se altera' using errcode = '23514';
  end if;
  if not p_privada and t.tipo = 'incidente' and n.corpo like 'Solução: %' then
    raise exception 'a solução não se altera' using errcode = '23514';
  end if;
  if privado.estado_terminal(t.tipo, t.estado) then
    raise exception 'registro encerrado' using errcode = '23514';
  end if;
  if n.criado_em <= now() - make_interval(mins => privado.janela_da_nota()) then
    raise exception 'prazo de edição encerrado' using errcode = '23514';
  end if;
  if p_corpo is null or char_length(btrim(p_corpo)) < 1 or char_length(p_corpo) > 20000 then
    raise exception 'texto fora do tamanho' using errcode = '22023';
  end if;
  if p_privada then
    update public.notas_privadas set corpo = p_corpo, editada_em = v_quando where id = n.id;
  else
    update public.notas_publicas set corpo = p_corpo, editada_em = v_quando where id = n.id;
  end if;
  return jsonb_build_object('id', n.id, 'editada_em', v_quando);
end;
$$;
revoke execute on function public.editar_nota(bigint, boolean, text, uuid) from public, anon, service_role;
grant execute on function public.editar_nota(bigint, boolean, text, uuid) to authenticated;

create or replace function public.excluir_nota(
  p_nota_id bigint, p_privada boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n record;
  t record;
  v_quando timestamptz := now();
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_privada then
    select x.id, x.tarefa_id, x.autor_id, x.origem, x.corpo, x.criado_em, x.excluida_em, x.oculta_em
      into n from public.notas_privadas x where x.id = p_nota_id for no key update;
  else
    select x.id, x.tarefa_id, x.autor_id, x.origem, x.corpo, x.criado_em, x.excluida_em, x.oculta_em
      into n from public.notas_publicas x where x.id = p_nota_id for no key update;
  end if;
  if not found then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if n.autor_id is distinct from auth.uid() then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if not privado.pode_ver_tarefa(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if p_privada and not privado.pode_escrever_interno(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(n.tarefa_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;
  select x.tipo, x.estado into t from public.tarefas x where x.id = n.tarefa_id;
  if n.origem <> 'app' or n.excluida_em is not null or n.oculta_em is not null then
    raise exception 'nota que não se altera' using errcode = '23514';
  end if;
  if not p_privada and t.tipo = 'incidente' and n.corpo like 'Solução: %' then
    raise exception 'a solução não se altera' using errcode = '23514';
  end if;
  if privado.estado_terminal(t.tipo, t.estado) then
    raise exception 'registro encerrado' using errcode = '23514';
  end if;
  if n.criado_em <= now() - make_interval(mins => privado.janela_da_nota()) then
    raise exception 'prazo de edição encerrado' using errcode = '23514';
  end if;
  if p_privada then
    update public.notas_privadas set excluida_em = v_quando where id = n.id;
  else
    update public.notas_publicas set excluida_em = v_quando where id = n.id;
  end if;
  return jsonb_build_object('id', n.id, 'excluida_em', v_quando);
end;
$$;
revoke execute on function public.excluir_nota(bigint, boolean, uuid) from public, anon, service_role;
grant execute on function public.excluir_nota(bigint, boolean, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Portão de nota privada em saída (REV-031, CT-IN12): a nota formatada é
-- comparada como foi escrita e também sem as marcas.
-- ---------------------------------------------------------------------
create or replace function privado.sem_marcas_de_nota(p_texto text) returns text
language sql immutable set search_path = ''
as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(coalesce(p_texto, ''), '\[([^\[\]]*)\]\([^()\s]*\)', '\1', 'g'),
             '[*`]', '', 'g'),
           '(^|\n)[ \t]*(-|[0-9]{1,9}[.)])[ \t]+', '\1', 'g');
$$;
revoke execute on function privado.sem_marcas_de_nota(text) from public, anon, authenticated;

create or replace function privado.recusar_nota_privada_na_saida() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto  text;
  v_motivo text;
begin
  if new.tarefa_id is null then
    return new;
  end if;
  -- REV-031: linha bloqueada não volta para a fila. Só pode ser descartada
  -- (painel técnico); qualquer outra mudança de estado é ignorada.
  if tg_op = 'UPDATE' and old.estado = 'bloqueada_nota_privada' then
    if new.estado <> 'descartado' then
      new.estado := old.estado;
    end if;
    new.motivo_bloqueio := old.motivo_bloqueio;
    if tg_table_name = 'fila_envios' then
      new.corpo := old.corpo; new.assunto := old.assunto;
    else
      new.carga := old.carga;
    end if;
    return new;
  end if;
  -- Troca só de estado (despachante marcando enviando, enviado, falhou) não
  -- compara de novo: a linha já passou pelo gatilho quando o conteúdo foi
  -- gravado, e uma nota privada escrita depois não pode reescrever o que já
  -- saiu.
  if tg_op = 'UPDATE' then
    if tg_table_name = 'fila_envios' then
      if new.corpo is not distinct from old.corpo and new.assunto is not distinct from old.assunto then
        return new;
      end if;
    elsif new.carga is not distinct from old.carga then
      return new;
    end if;
  end if;
  -- Um ramo por tabela: em plpgsql, uma expressão só que citasse
  -- new.assunto e new.carga falharia na tabela que não tem a coluna.
  if tg_table_name = 'fila_envios' then
    v_texto := coalesce(new.assunto, '') || ' ' || new.corpo;
  else
    -- REV-028: além do JSON serializado, os valores de texto da carga sem
    -- aspas nem escapes (\" e \n viram o texto original).
    v_texto := new.carga::text || ' ' || coalesce((
      select string_agg(x #>> '{}', ' ')
        from jsonb_path_query(new.carga, 'strict $.**') as x
       where jsonb_typeof(x) = 'string'), '');
  end if;
  v_texto := privado.normalizar_texto_saida(v_texto);
  -- REV-028: a árvore inteira do registro (raiz, filhas e netas, o que
  -- inclui as irmãs de uma SCTASK) e os registros vinculados a ela.
  -- Nota de registro sem parentesco nem vínculo não é comparada: a prova
  -- de isolamento é o teste por canal (CTRL-004, politicas-rls.md 11.2).
  with recursive subida as (
    select t.id, t.pai_id from public.tarefas t where t.id = new.tarefa_id
    union all
    select p.id, p.pai_id from public.tarefas p join subida s on p.id = s.pai_id
  ), arvore as (
    select s.id from subida s where s.pai_id is null
    union
    select f.id from public.tarefas f join arvore a on f.pai_id = a.id
  ), alvo as (
    select a.id from arvore a
    union select new.tarefa_id
    union select v.destino_id from public.vinculos_tarefas v join arvore a on a.id = v.origem_id
    union select v.origem_id from public.vinculos_tarefas v join arvore a on a.id = v.destino_id
  ), textos as (
    select 'nota privada ' || n.id as ref, privado.normalizar_texto_saida(n.corpo) as x
      from public.notas_privadas n join alvo on alvo.id = n.tarefa_id
    union all
    select 'versão anterior da nota privada ' || v.nota_id, privado.normalizar_texto_saida(v.corpo_anterior)
      from public.versoes_notas_privadas v join alvo on alvo.id = v.tarefa_id
    union all
    -- Spec 0024: a nota formatada também vale sem as marcas (texto copiado
    -- do que a tela mostra).
    select 'nota privada ' || n.id, privado.normalizar_texto_saida(privado.sem_marcas_de_nota(n.corpo))
      from public.notas_privadas n join alvo on alvo.id = n.tarefa_id
     where n.formato = 'markdown_nota'
    union all
    select 'versão anterior da nota privada ' || v.nota_id,
           privado.normalizar_texto_saida(privado.sem_marcas_de_nota(v.corpo_anterior))
      from public.versoes_notas_privadas v join alvo on alvo.id = v.tarefa_id
      join public.notas_privadas n on n.id = v.nota_id
     where n.formato = 'markdown_nota'
  )
  select ref into v_motivo from textos where char_length(x) >= 12 and strpos(v_texto, x) > 0
   order by ref limit 1;
  if v_motivo is not null then
    -- REV-031: a recusa nunca desfaz a ação de quem gerou o evento. A linha
    -- fica na fila, bloqueada, sem nova tentativa (o índice de pendentes não
    -- inclui o estado), com o motivo pelo id da nota, nunca pelo texto. O
    -- conteúdo é substituído para que o texto da nota não fique copiado numa
    -- tabela lida pelo painel técnico. O alerta ao coordenador sai pelo
    -- gatilho de depois (privado.alertar_bloqueio_saida).
    new.estado := 'bloqueada_nota_privada';
    new.motivo_bloqueio := left('conteúdo continha texto da ' || v_motivo || ' (registro ' || new.tarefa_id || ')', 300);
    if tg_table_name = 'fila_envios' then
      new.assunto := null;
      new.corpo := '[conteúdo retido: bloqueado por conter texto de nota privada]';
    else
      new.carga := jsonb_build_object('retido', true, 'motivo', 'bloqueada_nota_privada');
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.recusar_nota_privada_na_saida() from public, anon, authenticated;
-- ---------------------------------------------------------------------
-- A janela do autor em minutos (RN-364, parâmetro
-- nota_janela_edicao_minutos). A sessão não lê os parâmetros; a linha do
-- tempo precisa do número para dizer o que ainda se altera.
-- ---------------------------------------------------------------------
create or replace function privado.janela_da_nota() returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce((select (p.valor #>> '{}')::integer
                     from public.parametros p where p.chave = 'nota_janela_edicao_minutos'), 15);
$$;
revoke execute on function privado.janela_da_nota() from public, anon, service_role;
grant execute on function privado.janela_da_nota() to authenticated;

