-- =====================================================================
-- Spec 0027 (RF-PB33): problema restrito não gera nem publica artigo de
-- erro conhecido. Cópias de public.gerar_erro_conhecido (20261210100200) e
-- de privado.conferir_artigo (20261210100000, também para o dono).
-- =====================================================================

create or replace function public.gerar_erro_conhecido(p_problema_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  t record;
  n public.artigos;
  v_corpo text;
begin
  select x.id, x.tipo, x.estado, x.sensivel, x.titulo, x.descricao, x.servico_id, p.causa_raiz, p.solucao_contorno into t
    from public.tarefas x left join public.problemas p on p.id = x.id
   where x.id = p_problema_id;
  if not found or t.tipo <> 'problema' or not privado.pode_ver_tarefa(t.id) then
    raise exception 'problema não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(t.id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if t.sensivel then
    raise exception 'problema restrito não gera artigo' using errcode = '23514';
  end if;
  if t.estado in ('fechado', 'cancelado') then
    raise exception 'problema encerrado' using errcode = '23514';
  end if;
  v_corpo := concat_ws(E'\n\n',
    '## Sintomas', coalesce(privado.normalizar_texto_artigo(t.descricao), 'A descrever.'),
    '## Causa', coalesce(privado.normalizar_texto_artigo(t.causa_raiz), 'A descrever.'),
    '## Solução de contorno', coalesce(privado.normalizar_texto_artigo(t.solucao_contorno), 'A descrever.'));
  insert into public.artigos (numero, titulo, corpo, servico_id, erro_conhecido, problema_id, sintomas, causa,
                              contorno, autor_id)
  values ('KB', left('Erro conhecido: ' || t.titulo, 200), left(v_corpo, 100000), t.servico_id, true, t.id,
          left(privado.normalizar_texto_artigo(t.descricao), 10000), left(privado.normalizar_texto_artigo(t.causa_raiz), 10000),
          left(privado.normalizar_texto_artigo(t.solucao_contorno), 10000), v_uid)
  returning * into n;
  return jsonb_build_object('id', n.id, 'numero', n.numero, 'versao', n.versao);
end;
$$;
revoke execute on function public.gerar_erro_conhecido(bigint, uuid) from public, anon;
grant execute on function public.gerar_erro_conhecido(bigint, uuid) to authenticated;

create or replace function privado.conferir_artigo() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_prb record;
begin
  if tg_op = 'UPDATE' and old.estado = 'arquivado'
     and (new.estado, new.titulo, new.corpo, new.resumo, new.palavras_chave, new.categoria_id, new.servico_id,
          new.visibilidade, new.erro_conhecido, new.problema_id, new.sintomas, new.causa, new.contorno, new.slug)
         is distinct from
         (old.estado, old.titulo, old.corpo, old.resumo, old.palavras_chave, old.categoria_id, old.servico_id,
          old.visibilidade, old.erro_conhecido, old.problema_id, old.sintomas, old.causa, old.contorno, old.slug) then
    raise exception 'artigo arquivado não muda' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado
     and not privado.transicao_artigo_valida(old.estado, new.estado) then
    raise exception 'transição de artigo inválida' using errcode = '23514';
  end if;
  if new.problema_id is not null and (tg_op = 'INSERT' or new.problema_id is distinct from old.problema_id) then
    select t.tipo, t.estado into v_prb from public.tarefas t where t.id = new.problema_id;
    if v_prb.tipo is distinct from 'problema' then
      raise exception 'erro conhecido só se liga a problema' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.estado = 'publicado'
     and (old.estado <> 'publicado' or new.versao_publicada is distinct from old.versao_publicada) then
    if new.categoria_id is null or btrim(new.titulo) = '' or btrim(new.corpo) = '' then
      raise exception 'publicar exige título, corpo e categoria' using errcode = '23514';
    end if;
    if new.erro_conhecido then
      select t.estado into v_prb from public.tarefas t where t.id = new.problema_id;
      if v_prb.estado is null or v_prb.estado = 'cancelado' then
        raise exception 'erro conhecido exige problema não cancelado' using errcode = '23514';
      end if;
      if exists (select 1 from public.tarefas t where t.id = new.problema_id and t.sensivel) then
        raise exception 'problema restrito não publica erro conhecido' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_artigo() from public, anon, authenticated;
