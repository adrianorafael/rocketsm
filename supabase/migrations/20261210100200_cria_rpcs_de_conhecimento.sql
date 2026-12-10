-- ---------------------------------------------------------------------
-- 20261210100200_cria_rpcs_de_conhecimento.sql
-- Spec 0010: RPCs da base de conhecimento (RF-K01 a RF-K18) e o aviso ao
-- autor do erro conhecido quando o PRB fecha (RF-K11).
--
-- Gravação: security definer, com auth.uid(), conta ativa, MFA, isolamento
-- do lote de demonstração e a permissão de privado.pode_* conferidos; a
-- sessão não tem insert nem update nas tabelas da base (ADR 0035
-- proposta). As guardas de dados de 20261210100000 valem por baixo.
-- Leitura: security invoker sob a RLS (busca, sugestão, lista, portal,
-- versões, vínculos, categorias), salvo ler_artigo (definer: devolve ao
-- atendente o PRB, o autor e a contagem de usos, colunas que a sessão não
-- lê) e privado.situacao_artigo_no_portal (definer: "arquivado" e "entre
-- para ler" sem confirmar artigo interno).
--
-- SQLSTATE (lib/dados/conhecimento.ts traduz): P0002 não encontrado;
-- 40001 versão; 22023 entrada inválida; 23514 regra do banco; 23505 erro
-- conhecido já publicado para o PRB; 42501 permissão.
--
-- R10: só funções e um gatilho novos. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Apoio
-- ---------------------------------------------------------------------
-- Texto do artigo normalizado (R6): quebra de linha única e sem caractere
-- de controle; o domínio faz o mesmo (lib/dominio/conhecimento/artigo.ts).
-- A saída é escapada na leitura (markdown.ts): nenhum HTML gravado vale.
create or replace function privado.normalizar_texto_artigo(p_texto text) returns text
language sql immutable set search_path = ''
as $$
  select nullif(btrim(regexp_replace(replace(replace(p_texto, E'\r\n', E'\n'), E'\r', E'\n'),
                                     '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'), E' \n\t'), '');
$$;

-- Palavras-chave: aparadas, minúsculas, sem repetição, até 20 de 1 a 40.
create or replace function privado.normalizar_palavras_chave(p_palavras text[]) returns text[]
language plpgsql immutable set search_path = ''
as $$
declare
  v text[];
begin
  select coalesce(array_agg(p order by ordem), '{}') into v
    from (select p, min(o) as ordem
            from unnest(coalesce(p_palavras, '{}')) with ordinality as x (bruta, o),
                 lateral (select lower(btrim(bruta)) as p) y
           where p <> '' group by p) z;
  if cardinality(v) > 20 or exists (select 1 from unnest(v) p where char_length(p) > 40) then
    raise exception 'palavras-chave inválidas' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- Entrada comum da gravação: sessão ativa, MFA e correlação.
create or replace function privado.entrar_na_base(p_id_correlacao uuid) returns uuid
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  return auth.uid();
end;
$$;

-- Artigo alcançável para leitura interna, com trava e isolamento do lote.
create or replace function privado.artigo_para_gravar(p_artigo_id bigint) returns public.artigos
language plpgsql set search_path = ''
as $$
declare
  v public.artigos;
begin
  select * into v from public.artigos a where a.id = p_artigo_id for update;
  if not found or not privado.pode_ler_artigo_interno(v.id)
     or (privado.perfil_demo_isolado() and v.lote_demo_id is null) then
    raise exception 'artigo não encontrado' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- Campos do artigo validados (o domínio confere antes, com as mensagens).
create or replace function privado.conferir_campos_artigo(
  p_titulo text, p_corpo text, p_resumo text, p_sintomas text, p_causa text, p_contorno text) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if char_length(coalesce(p_titulo, '')) not between 5 and 200
     or char_length(coalesce(p_corpo, '')) not between 1 and 100000
     or char_length(p_resumo) > 500
     or char_length(p_sintomas) > 10000 or char_length(p_causa) > 10000 or char_length(p_contorno) > 10000 then
    raise exception 'campos do artigo inválidos' using errcode = '22023';
  end if;
end;
$$;

-- Categoria escolhida: existe, ativa, e a pessoa atende KB pelo grupo
-- dela (ou é administradora).
create or replace function privado.conferir_categoria_do_artigo(p_categoria_id bigint) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_categoria_id is null then
    return;
  end if;
  if not exists (select 1 from public.categorias_conhecimento c where c.id = p_categoria_id and c.ativo) then
    raise exception 'categoria inexistente' using errcode = '22023';
  end if;
  if not privado.tem_papel('administrador') and privado.nivel_artigo_na_categoria(p_categoria_id) < 2 then
    raise exception 'sem permissão na categoria' using errcode = '42501';
  end if;
end;
$$;

-- Problema do erro conhecido: um PRB que a pessoa vê (RN-725).
create or replace function privado.conferir_problema_do_artigo(p_erro_conhecido boolean, p_problema_id bigint) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(p_erro_conhecido, false) and p_problema_id is null then
    raise exception 'erro conhecido sem problema' using errcode = '22023';
  end if;
  if p_problema_id is not null and (not coalesce(p_erro_conhecido, false)
     or not exists (select 1 from public.tarefas t where t.id = p_problema_id and t.tipo = 'problema')
     or not privado.pode_ver_tarefa(p_problema_id)) then
    raise exception 'problema inválido' using errcode = '22023';
  end if;
end;
$$;

-- Fotografia da versão publicada (RN-721).
create or replace function privado.gravar_versao_artigo(p_artigo_id bigint, p_restaurada_de integer) returns void
language sql security definer set search_path = ''
as $$
  insert into public.versoes_artigo (artigo_id, numero_versao, titulo, resumo, corpo, palavras_chave, sintomas,
                                     causa, contorno, categoria_id, visibilidade, autor_id, restaurada_de)
  select a.id, a.versao_publicada, a.titulo, a.resumo, a.corpo, a.palavras_chave, a.sintomas, a.causa, a.contorno,
         a.categoria_id, a.visibilidade, auth.uid(), p_restaurada_de
    from public.artigos a where a.id = p_artigo_id;
$$;

revoke execute on function privado.normalizar_texto_artigo(text), privado.normalizar_palavras_chave(text[]),
  privado.entrar_na_base(uuid), privado.artigo_para_gravar(bigint),
  privado.conferir_campos_artigo(text, text, text, text, text, text), privado.conferir_categoria_do_artigo(bigint),
  privado.conferir_problema_do_artigo(boolean, bigint), privado.gravar_versao_artigo(bigint, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Gravação
-- ---------------------------------------------------------------------
-- Criar rascunho (RF-K01, RN-720): número KB na criação, padrão interno.
create or replace function public.criar_artigo(
  p_titulo text, p_corpo text, p_resumo text default null, p_categoria_id bigint default null,
  p_servico_id bigint default null, p_palavras_chave text[] default '{}', p_erro_conhecido boolean default false,
  p_problema_id bigint default null, p_sintomas text default null, p_causa text default null,
  p_contorno text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos;
begin
  if not privado.eh_atendente() and not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.conferir_campos_artigo(btrim(p_titulo), privado.normalizar_texto_artigo(p_corpo),
    privado.normalizar_texto_artigo(p_resumo), privado.normalizar_texto_artigo(p_sintomas),
    privado.normalizar_texto_artigo(p_causa), privado.normalizar_texto_artigo(p_contorno));
  perform privado.conferir_categoria_do_artigo(p_categoria_id);
  perform privado.conferir_problema_do_artigo(p_erro_conhecido, p_problema_id);
  insert into public.artigos (numero, titulo, corpo, resumo, categoria_id, servico_id, palavras_chave,
                              erro_conhecido, problema_id, sintomas, causa, contorno, autor_id)
  values ('KB', btrim(p_titulo), privado.normalizar_texto_artigo(p_corpo), privado.normalizar_texto_artigo(p_resumo),
          p_categoria_id, p_servico_id, privado.normalizar_palavras_chave(p_palavras_chave),
          coalesce(p_erro_conhecido, false), p_problema_id, privado.normalizar_texto_artigo(p_sintomas),
          privado.normalizar_texto_artigo(p_causa), privado.normalizar_texto_artigo(p_contorno), v_uid)
  returning * into v;
  return jsonb_build_object('id', v.id, 'numero', v.numero, 'slug', v.slug, 'versao', v.versao);
end;
$$;

-- Salvar (RF-K02, RN-721): o rascunho nunca publicado muda no lugar; o
-- publicado ganha (ou atualiza) a próxima versão em rascunhos_artigo, e os
-- leitores continuam na versão publicada.
create or replace function public.salvar_artigo(
  p_artigo_id bigint, p_versao integer, p_titulo text, p_corpo text, p_resumo text default null,
  p_categoria_id bigint default null, p_servico_id bigint default null, p_palavras_chave text[] default '{}',
  p_erro_conhecido boolean default false, p_problema_id bigint default null, p_sintomas text default null,
  p_causa text default null, p_contorno text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
begin
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not privado.pode_editar_artigo(v.id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.conferir_campos_artigo(btrim(p_titulo), privado.normalizar_texto_artigo(p_corpo),
    privado.normalizar_texto_artigo(p_resumo), privado.normalizar_texto_artigo(p_sintomas),
    privado.normalizar_texto_artigo(p_causa), privado.normalizar_texto_artigo(p_contorno));
  if p_categoria_id is distinct from v.categoria_id then
    perform privado.conferir_categoria_do_artigo(p_categoria_id);
  end if;
  if v.estado = 'rascunho' then
    perform privado.conferir_problema_do_artigo(p_erro_conhecido, p_problema_id);
    update public.artigos
       set titulo = btrim(p_titulo), corpo = privado.normalizar_texto_artigo(p_corpo),
           resumo = privado.normalizar_texto_artigo(p_resumo), categoria_id = p_categoria_id,
           servico_id = p_servico_id, palavras_chave = privado.normalizar_palavras_chave(p_palavras_chave),
           erro_conhecido = coalesce(p_erro_conhecido, false), problema_id = p_problema_id,
           sintomas = privado.normalizar_texto_artigo(p_sintomas), causa = privado.normalizar_texto_artigo(p_causa),
           contorno = privado.normalizar_texto_artigo(p_contorno), versao = versao + 1
     where id = v.id;
    return jsonb_build_object('id', v.id, 'versao', v.versao + 1, 'proxima_versao', null);
  end if;
  -- Publicado: o vínculo do erro conhecido não muda depois de publicado.
  if coalesce(p_erro_conhecido, false) <> v.erro_conhecido or p_problema_id is distinct from v.problema_id then
    raise exception 'erro conhecido não muda depois de publicado' using errcode = '22023';
  end if;
  insert into public.rascunhos_artigo (artigo_id, titulo, resumo, corpo, palavras_chave, sintomas, causa, contorno,
                                       categoria_id, servico_id, editado_por_id, atualizado_em)
  values (v.id, btrim(p_titulo), privado.normalizar_texto_artigo(p_resumo), privado.normalizar_texto_artigo(p_corpo),
          privado.normalizar_palavras_chave(p_palavras_chave), privado.normalizar_texto_artigo(p_sintomas),
          privado.normalizar_texto_artigo(p_causa), privado.normalizar_texto_artigo(p_contorno),
          p_categoria_id, p_servico_id, v_uid, now())
  on conflict (artigo_id) do update
     set titulo = excluded.titulo, resumo = excluded.resumo, corpo = excluded.corpo,
         palavras_chave = excluded.palavras_chave, sintomas = excluded.sintomas, causa = excluded.causa,
         contorno = excluded.contorno, categoria_id = excluded.categoria_id, servico_id = excluded.servico_id,
         editado_por_id = excluded.editado_por_id, atualizado_em = excluded.atualizado_em;
  update public.artigos set versao = versao + 1 where id = v.id;
  return jsonb_build_object('id', v.id, 'versao', v.versao + 1, 'proxima_versao', v.versao_publicada + 1);
end;
$$;

-- Visibilidade (RF-K05, RN-722, RN-723): interno sem portais; portal ou
-- público com 1 a 20 portais ativos. Público só com a confirmação e pelo
-- coordenador do grupo da categoria ou o administrador. A trilha recebe a
-- ação com de qual para qual (o gatilho de auditoria grava também a linha).
create or replace function public.definir_visibilidade_artigo(
  p_artigo_id bigint, p_versao integer, p_visibilidade text, p_portais bigint[] default '{}',
  p_confirmacao boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
  v_portais bigint[] := array(select distinct x from unnest(coalesce(p_portais, '{}')) x where x is not null order by x);
  v_antes bigint[];
begin
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado = 'arquivado' then
    raise exception 'artigo arquivado' using errcode = '23514';
  end if;
  if not privado.pode_editar_artigo(v.id) or (v.estado = 'publicado' and not privado.pode_publicar_artigo(v.id)) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_visibilidade is null or p_visibilidade not in ('interno', 'portal', 'publico') then
    raise exception 'visibilidade inválida' using errcode = '22023';
  end if;
  if p_visibilidade = 'interno' then
    v_portais := '{}';
  elsif cardinality(v_portais) not between 1 and 20
     or (select count(*) from public.portais p where p.id = any (v_portais) and p.ativo) <> cardinality(v_portais) then
    raise exception 'portais inválidos' using errcode = '22023';
  end if;
  if p_visibilidade = 'publico' and v.visibilidade <> 'publico' then
    if not coalesce(p_confirmacao, false) then
      raise exception 'tornar público exige confirmação' using errcode = '22023';
    end if;
    if not privado.tem_papel('administrador')
       and not privado.coordena_grupo((select c.grupo_id from public.categorias_conhecimento c where c.id = v.categoria_id)) then
      raise exception 'só o coordenador torna público' using errcode = '42501';
    end if;
  end if;
  select coalesce(array_agg(ap.portal_id order by ap.portal_id), '{}') into v_antes
    from public.artigos_portais ap where ap.artigo_id = v.id;
  delete from public.artigos_portais ap where ap.artigo_id = v.id and not (ap.portal_id = any (v_portais));
  insert into public.artigos_portais (artigo_id, portal_id) select v.id, x from unnest(v_portais) x
  on conflict do nothing;
  update public.artigos set visibilidade = p_visibilidade, versao = versao + 1 where id = v.id;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, antes, depois,
                                lote_demo_id, id_correlacao)
  values (v_uid, 'usuario', 'artigos', v.id::text, 'ACAO', 'artigo.visibilidade',
          jsonb_build_object('numero', v.numero, 'visibilidade', v.visibilidade, 'portais', to_jsonb(v_antes)),
          jsonb_build_object('numero', v.numero, 'visibilidade', p_visibilidade, 'portais', to_jsonb(v_portais)),
          v.lote_demo_id, privado.id_correlacao_atual());
  return jsonb_build_object('id', v.id, 'versao', v.versao + 1, 'visibilidade', p_visibilidade);
end;
$$;

-- Publicar (RF-K03, RN-720, RN-721, RN-725): primeira publicação ou a
-- próxima versão em edição. Cada publicação grava uma versão imutável.
-- Na primeira, o slug sai do título (com o número, se já houver igual).
create or replace function public.publicar_artigo(p_artigo_id bigint, p_versao integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
  r public.rascunhos_artigo;
  v_slug text;
begin
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado = 'arquivado' then
    raise exception 'artigo arquivado' using errcode = '23514';
  end if;
  if v.visibilidade <> 'interno' and not exists (select 1 from public.artigos_portais ap where ap.artigo_id = v.id) then
    raise exception 'visibilidade sem portal' using errcode = '23514';
  end if;
  if v.estado = 'rascunho' then
    if not privado.pode_publicar_artigo(v.id) then
      raise exception 'sem permissão' using errcode = '42501';
    end if;
    v_slug := v.slug;
    if v.versao_publicada is null then
      v_slug := privado.slug_do_titulo(v.titulo);
      if exists (select 1 from public.artigos a where a.slug = v_slug and a.id <> v.id) then
        v_slug := left(v_slug, 110) || '-' || lower(v.numero);
      end if;
    end if;
    update public.artigos
       set estado = 'publicado', publicado_em = coalesce(publicado_em, now()), revisado_em = now(),
           versao_publicada = coalesce(versao_publicada, 0) + 1, slug = v_slug, versao = versao + 1
     where id = v.id;
  else
    select * into r from public.rascunhos_artigo where artigo_id = v.id;
    if not found then
      raise exception 'nada a publicar' using errcode = '23514';
    end if;
    update public.artigos
       set titulo = r.titulo, resumo = r.resumo, corpo = r.corpo, palavras_chave = r.palavras_chave,
           sintomas = r.sintomas, causa = r.causa, contorno = r.contorno, categoria_id = r.categoria_id,
           servico_id = r.servico_id, revisado_em = now(), versao_publicada = versao_publicada + 1, versao = versao + 1
     where id = v.id;
    -- A permissão vale para o artigo como fica (categoria nova inclusive).
    if not privado.pode_publicar_artigo(v.id) then
      raise exception 'sem permissão' using errcode = '42501';
    end if;
    delete from public.rascunhos_artigo where artigo_id = v.id;
  end if;
  perform privado.gravar_versao_artigo(v.id, null);
  return (select jsonb_build_object('id', a.id, 'numero', a.numero, 'slug', a.slug, 'versao', a.versao,
                                    'versao_publicada', a.versao_publicada)
            from public.artigos a where a.id = v.id);
end;
$$;

-- Arquivar ou descartar o rascunho (RF-K04, RN-729): terminal; vínculos,
-- versões e o estado do PRB não mudam.
create or replace function public.arquivar_artigo(p_artigo_id bigint, p_versao integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
begin
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado = 'arquivado' then
    raise exception 'artigo arquivado' using errcode = '23514';
  end if;
  if not privado.pode_arquivar_artigo(v.id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update public.artigos
     set estado = 'arquivado', arquivado_em = now(), arquivado_por_id = v_uid, versao = versao + 1
   where id = v.id;
  return jsonb_build_object('id', v.id, 'versao', v.versao + 1);
end;
$$;

-- Duplicar como rascunho (RF-K04, RN-729): artigo novo, número novo,
-- interno e sem portais; a categoria só vem se a pessoa atende por ela.
create or replace function public.duplicar_artigo(p_artigo_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos;
  n public.artigos;
begin
  select * into v from public.artigos a where a.id = p_artigo_id;
  if not found or not privado.pode_ler_artigo_interno(v.id)
     or (privado.perfil_demo_isolado() and v.lote_demo_id is null) then
    raise exception 'artigo não encontrado' using errcode = 'P0002';
  end if;
  if not privado.eh_atendente() and not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  insert into public.artigos (numero, titulo, corpo, resumo, categoria_id, servico_id, palavras_chave, erro_conhecido,
                              problema_id, sintomas, causa, contorno, autor_id, duplicado_de_id)
  values ('KB', v.titulo, v.corpo, v.resumo,
          case when privado.tem_papel('administrador') or privado.nivel_artigo_na_categoria(v.categoria_id) >= 2
               then v.categoria_id end,
          v.servico_id, v.palavras_chave, v.erro_conhecido and v.problema_id is not null, v.problema_id,
          v.sintomas, v.causa, v.contorno, v_uid, v.id)
  returning * into n;
  return jsonb_build_object('id', n.id, 'numero', n.numero, 'versao', n.versao);
end;
$$;

-- Restaurar uma versão (RF-K07, RF-287): publica uma versão nova com o
-- conteúdo da antiga, marcada "restaurada da versão n". A próxima versão
-- em edição, se houver, continua como estava.
create or replace function public.restaurar_versao_artigo(
  p_artigo_id bigint, p_versao integer, p_numero_versao integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
  o public.versoes_artigo;
begin
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'publicado' then
    raise exception 'só artigo publicado restaura versão' using errcode = '23514';
  end if;
  if not privado.pode_publicar_artigo(v.id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select * into o from public.versoes_artigo x where x.artigo_id = v.id and x.numero_versao = p_numero_versao;
  if not found then
    raise exception 'versão não encontrada' using errcode = 'P0002';
  end if;
  update public.artigos
     set titulo = o.titulo, resumo = o.resumo, corpo = o.corpo, palavras_chave = o.palavras_chave,
         sintomas = o.sintomas, causa = o.causa, contorno = o.contorno, revisado_em = now(),
         versao_publicada = versao_publicada + 1, versao = versao + 1
   where id = v.id;
  perform privado.gravar_versao_artigo(v.id, p_numero_versao);
  return jsonb_build_object('id', v.id, 'versao', v.versao + 1, 'versao_publicada', v.versao_publicada + 1,
                            'restaurada_de', p_numero_versao);
end;
$$;

-- Gerar o artigo de erro conhecido do PRB (RF-K10, RN-207): rascunho
-- interno "Erro conhecido: <título>", com sintomas (descrição do PRB),
-- causa e contorno, ligado ao PRB. Quem atende o PRB gera.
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
  select x.id, x.tipo, x.estado, x.titulo, x.descricao, x.servico_id, p.causa_raiz, p.solucao_contorno into t
    from public.tarefas x left join public.problemas p on p.id = x.id
   where x.id = p_problema_id;
  if not found or t.tipo <> 'problema' or not privado.pode_ver_tarefa(t.id) then
    raise exception 'problema não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(t.id) then
    raise exception 'sem permissão' using errcode = '42501';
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

-- Vincular artigo publicado a INC, RITM ou PRB (RF-K12, RN-728), com a
-- marca "usado na resolução". Quem atende o registro vincula; repetir
-- atualiza a marca.
create or replace function public.vincular_artigo(
  p_artigo_id bigint, p_tarefa_id bigint, p_usado_na_resolucao boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v public.artigos;
  v_tipo text;
  v_id bigint;
begin
  select * into v from public.artigos a where a.id = p_artigo_id;
  if not found or not privado.pode_ler_artigo_interno(v.id)
     or (privado.perfil_demo_isolado() and v.lote_demo_id is null) then
    raise exception 'artigo não encontrado' using errcode = 'P0002';
  end if;
  select t.tipo into v_tipo from public.tarefas t where t.id = p_tarefa_id;
  if v_tipo is null or not privado.pode_ver_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v_tipo not in ('incidente', 'item_requisicao', 'problema') then
    raise exception 'tipo de registro não vincula artigo' using errcode = '22023';
  end if;
  if v.estado <> 'publicado' then
    raise exception 'só artigo publicado se vincula' using errcode = '23514';
  end if;
  insert into public.vinculos_artigo (artigo_id, tarefa_id, usado_na_resolucao, vinculado_por_id)
  values (v.id, p_tarefa_id, coalesce(p_usado_na_resolucao, false), v_uid)
  on conflict (artigo_id, tarefa_id) do update set usado_na_resolucao = excluded.usado_na_resolucao
  returning id into v_id;
  return jsonb_build_object('id', v_id,
    'usos', (select count(*) from public.vinculos_artigo x where x.artigo_id = v.id));
end;
$$;

-- Links de artigo numa nota pública (RF-K13, RN-728): devolve as
-- referências (número KB ou slug) que o solicitante ou o beneficiário do
-- registro não abririam. Referência que não existe também volta.
create or replace function public.artigos_ilegiveis_no_registro(p_tarefa_id bigint, p_referencias text[])
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pessoas uuid[];
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.pode_ver_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if cardinality(coalesce(p_referencias, '{}')) > 20 then
    raise exception 'referências demais' using errcode = '22023';
  end if;
  select array_remove(array[t.solicitante_id, ir.beneficiario_id], null) into v_pessoas
    from public.tarefas t left join public.itens_requisicao ir on ir.id = t.id
   where t.id = p_tarefa_id;
  return coalesce((
    select array_agg(r order by o)
      from unnest(coalesce(p_referencias, '{}')) with ordinality as x (r, o)
     where not exists (
       select 1 from public.artigos a
        where (a.numero = upper(btrim(r)) or a.slug = lower(btrim(r)))
          and not exists (select 1 from unnest(v_pessoas) u where not privado.artigo_legivel_por(a.id, u)))), '{}');
end;
$$;

-- Categoria (RF-K08, RF-282): administrador, ou o coordenador do grupo
-- dono (o atual e o novo). Dois níveis pelo gatilho; portais substituídos.
create or replace function public.salvar_categoria_conhecimento(
  p_id bigint, p_nome text, p_pai_id bigint default null, p_ordem integer default 0, p_icone text default null,
  p_grupo_id bigint default null, p_portais bigint[] default '{}', p_ativo boolean default true,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(p_id_correlacao);
  v_adm boolean := privado.tem_papel('administrador');
  v_antigo bigint;
  v_id bigint := p_id;
  v_portais bigint[] := array(select distinct x from unnest(coalesce(p_portais, '{}')) x where x is not null);
begin
  if p_id is not null then
    select c.grupo_id into v_antigo from public.categorias_conhecimento c where c.id = p_id for update;
    if not found then
      raise exception 'categoria não encontrada' using errcode = 'P0002';
    end if;
  end if;
  if not v_adm and (p_grupo_id is null or not privado.coordena_grupo(p_grupo_id)
                    or (p_id is not null and (v_antigo is null or not privado.coordena_grupo(v_antigo)))) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 1 and 80 or coalesce(p_ordem, -1) not between 0 and 10000
     or (p_icone is not null and (p_icone !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_icone) > 40))
     or cardinality(v_portais) > 50
     or (select count(*) from public.portais p where p.id = any (v_portais)) <> cardinality(v_portais)
     or (p_pai_id is not null and not exists (select 1 from public.categorias_conhecimento c where c.id = p_pai_id)) then
    raise exception 'categoria inválida' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.categorias_conhecimento (nome, pai_id, ordem, icone, grupo_id, ativo)
    values (btrim(p_nome), p_pai_id, p_ordem, p_icone, p_grupo_id, coalesce(p_ativo, true))
    returning id into v_id;
  else
    update public.categorias_conhecimento
       set nome = btrim(p_nome), pai_id = p_pai_id, ordem = p_ordem, icone = p_icone, grupo_id = p_grupo_id,
           ativo = coalesce(p_ativo, true)
     where id = p_id;
  end if;
  delete from public.categorias_conhecimento_portais cp where cp.categoria_id = v_id and not (cp.portal_id = any (v_portais));
  insert into public.categorias_conhecimento_portais (categoria_id, portal_id) select v_id, x from unnest(v_portais) x
  on conflict do nothing;
  return jsonb_build_object('id', v_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Leitura
-- ---------------------------------------------------------------------
-- Artigo para o atendente (RF-K14; TELA-128): conteúdo, estado, versões,
-- próxima versão, portais, PRB (só para quem abre o PRB, RN-724), selo
-- "corrigido" (RN-218), contagem de usos (só agentes, RN-728) e as
-- permissões, que o domínio usa para escolher a mensagem.
create or replace function public.ler_artigo(p_numero text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.artigos;
  r public.rascunhos_artigo;
  v_prb jsonb := null;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select * into v from public.artigos a where a.numero = upper(btrim(p_numero));
  if not found or not privado.pode_ler_artigo_interno(v.id)
     or (privado.perfil_demo_isolado() and v.lote_demo_id is null) then
    raise exception 'artigo não encontrado' using errcode = 'P0002';
  end if;
  select * into r from public.rascunhos_artigo x where x.artigo_id = v.id;
  if v.problema_id is not null then
    if privado.pode_ver_tarefa(v.problema_id) then
      select jsonb_build_object(
               'visivel', true, 'id', t.id, 'numero', t.numero, 'estado', t.estado, 'resolvido_em', t.resolvido_em,
               'fechado_em', t.fechado_em,
               'mudanca', (select c.numero from public.vinculos_tarefas vt join public.tarefas c on c.id = vt.origem_id
                            where vt.destino_id = t.id and vt.tipo = 'resolve' order by c.id desc limit 1),
               'erro_conhecido_publicado', (select a.numero from public.artigos a
                                             where a.problema_id = t.id and a.erro_conhecido and a.estado = 'publicado'
                                               and a.id <> v.id limit 1))
        into v_prb
        from public.tarefas t where t.id = v.problema_id;
    else
      v_prb := jsonb_build_object('visivel', false);
    end if;
  end if;
  return jsonb_build_object(
    'id', v.id, 'numero', v.numero, 'slug', v.slug, 'titulo', v.titulo, 'resumo', v.resumo, 'corpo', v.corpo,
    'palavras_chave', to_jsonb(v.palavras_chave), 'estado', v.estado, 'visibilidade', v.visibilidade,
    'erro_conhecido', v.erro_conhecido, 'sintomas', v.sintomas, 'causa', v.causa, 'contorno', v.contorno,
    'versao', v.versao, 'versao_publicada', v.versao_publicada, 'publicado_em', v.publicado_em,
    'revisado_em', v.revisado_em, 'arquivado_em', v.arquivado_em, 'revisao_pedida_em', v.revisao_pedida_em,
    'categoria', (select jsonb_build_object('id', c.id, 'nome', c.nome) from public.categorias_conhecimento c where c.id = v.categoria_id),
    'servico', (select jsonb_build_object('id', s.id, 'nome', s.nome) from public.servicos s where s.id = v.servico_id),
    'autor', (select jsonb_build_object('id', p.id, 'nome', p.nome) from public.perfis p where p.id = v.autor_id),
    'duplicado_de', (select d.numero from public.artigos d where d.id = v.duplicado_de_id),
    'portais', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'slug', p.slug, 'publico', p.publico)
                                          order by p.nome)
                           from public.artigos_portais ap join public.portais p on p.id = ap.portal_id
                          where ap.artigo_id = v.id), '[]'::jsonb),
    'proxima_versao', case when r.artigo_id is null then null else jsonb_build_object(
        'numero_versao', v.versao_publicada + 1, 'atualizado_em', r.atualizado_em,
        'conteudo', case when privado.le_bastidores_artigo(v.id) then jsonb_build_object(
            'titulo', r.titulo, 'resumo', r.resumo, 'corpo', r.corpo, 'palavras_chave', to_jsonb(r.palavras_chave),
            'sintomas', r.sintomas, 'causa', r.causa, 'contorno', r.contorno, 'categoria_id', r.categoria_id,
            'servico_id', r.servico_id) end) end,
    'problema', v_prb,
    'usos', (select count(*) from public.vinculos_artigo x where x.artigo_id = v.id),
    'usos_na_resolucao', (select count(*) from public.vinculos_artigo x where x.artigo_id = v.id and x.usado_na_resolucao),
    'permissoes', jsonb_build_object(
        'editar', privado.pode_editar_artigo(v.id), 'publicar', privado.pode_publicar_artigo(v.id),
        'arquivar', privado.pode_arquivar_artigo(v.id),
        'tornar_publico', privado.tem_papel('administrador')
                          or privado.coordena_grupo((select c.grupo_id from public.categorias_conhecimento c where c.id = v.categoria_id))));
end;
$$;

-- Situação do artigo que a pessoa não lê pelo portal (RN-722, RN-729):
-- 'exige_login' para o visitante diante de artigo só de portal;
-- 'arquivado' para quem leria o artigo antes de ser arquivado. Artigo
-- interno ou rascunho nunca: o chamador recebe nulo (404).
create or replace function privado.situacao_artigo_no_portal(p_portal_id bigint, p_slug text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when auth.uid() is null then
      case when not exists (select 1 from public.portais p where p.id = p_portal_id and p.publico and p.ativo) then null
           when a.visibilidade = 'portal' then 'exige_login'
           when a.estado = 'arquivado' then 'arquivado' end
    when privado.alcanca_portal(p_portal_id) and a.estado = 'arquivado' then 'arquivado'
  end
  from public.artigos a
  join public.artigos_portais ap on ap.artigo_id = a.id and ap.portal_id = p_portal_id
  where a.slug = p_slug and a.visibilidade <> 'interno' and a.estado in ('publicado', 'arquivado')
  limit 1;
$$;
revoke execute on function privado.situacao_artigo_no_portal(bigint, text) from public;
grant execute on function privado.situacao_artigo_no_portal(bigint, text) to anon, authenticated;

-- Artigo no portal (RF-K06, RF-017): só o publicado em portal ou público,
-- ligado ao portal, pela RLS da pessoa (ou do visitante). Nunca o interno.
create or replace function public.ler_artigo_do_portal(p_portal_slug text, p_artigo_slug text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_portal bigint;
  v jsonb;
begin
  select p.id into v_portal from public.portais p where p.slug = lower(btrim(p_portal_slug)) and p.ativo;
  if v_portal is null then
    return null;
  end if;
  select jsonb_build_object(
           'situacao', 'publicado', 'numero', a.numero, 'slug', a.slug, 'titulo', a.titulo, 'resumo', a.resumo,
           'corpo', a.corpo, 'palavras_chave', to_jsonb(a.palavras_chave), 'erro_conhecido', a.erro_conhecido,
           'sintomas', a.sintomas, 'causa', a.causa, 'contorno', a.contorno, 'categoria_id', a.categoria_id,
           'publicado_em', a.publicado_em, 'revisado_em', a.revisado_em)
    into v
    from public.artigos a
    join public.artigos_portais ap on ap.artigo_id = a.id and ap.portal_id = v_portal
   where a.slug = lower(btrim(p_artigo_slug)) and a.estado = 'publicado' and a.visibilidade in ('portal', 'publico');
  if v is not null then
    return v;
  end if;
  return (select jsonb_build_object('situacao', s)
            from privado.situacao_artigo_no_portal(v_portal, lower(btrim(p_artigo_slug))) s where s is not null);
end;
$$;

-- Busca (RF-K15, RF-285, RN-760): publicados legíveis, todas as palavras
-- com prefixo, por relevância. Com portal: só os ligados a ele e nunca os
-- internos. Sem termo, a navegação por categoria.
create or replace function public.buscar_artigos(
  p_termo text default null, p_portal_id bigint default null, p_categoria_id bigint default null,
  p_limite integer default 10, p_deslocamento integer default 0)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_termo text := privado.termo_de_busca(p_termo, 2);
  q tsquery;
begin
  if (nullif(btrim(coalesce(p_termo, '')), '') is not null and v_termo is null)
     or (v_termo is null and p_categoria_id is null)
     or coalesce(p_limite, 0) not between 1 and 50 or coalesce(p_deslocamento, -1) not between 0 and 1000 then
    raise exception 'busca inválida' using errcode = '22023';
  end if;
  if v_termo is not null then
    q := privado.consulta_de_prefixo(v_termo, false);
    if q is null or numnode(q) = 0 then
      return '[]'::jsonb;
    end if;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'slug', x.slug, 'titulo', x.titulo,
                                        'resumo', x.resumo, 'erro_conhecido', x.erro_conhecido,
                                        'visibilidade', x.visibilidade, 'categoria_id', x.categoria_id,
                                        'revisado_em', x.revisado_em) order by x.ordem)
      from (select a.id, a.numero, a.slug, a.titulo, a.resumo, a.erro_conhecido, a.visibilidade, a.categoria_id,
                   a.revisado_em,
                   row_number() over (order by case when q is null then 0 else ts_rank(a.busca_texto, q) end desc,
                                               a.revisado_em desc nulls last, a.id desc) as ordem
              from public.artigos a
             where a.estado = 'publicado'
               and (q is null or a.busca_texto @@ q)
               and (p_portal_id is null
                    or (a.visibilidade in ('portal', 'publico')
                        and exists (select 1 from public.artigos_portais ap where ap.artigo_id = a.id and ap.portal_id = p_portal_id)))
               and (p_categoria_id is null or a.categoria_id = p_categoria_id
                    or a.categoria_id in (select c.id from public.categorias_conhecimento c where c.pai_id = p_categoria_id))
             order by ordem
             limit p_limite offset p_deslocamento) x), '[]'::jsonb);
end;
$$;

-- Sugestão (RF-K16, RN-726): até 5 publicados legíveis, a partir de 3
-- caracteres, qualquer palavra com prefixo no título, nas palavras-chave e
-- no resumo; erro conhecido do mesmo serviço primeiro.
create or replace function public.sugerir_artigos(
  p_termo text, p_portal_id bigint default null, p_servico_id bigint default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_termo text := privado.termo_de_busca(p_termo, 3);
  q tsquery;
begin
  if v_termo is null then
    raise exception 'termo curto ou longo' using errcode = '22023';
  end if;
  q := privado.consulta_de_prefixo(v_termo, true, 'ABC');
  if q is null or numnode(q) = 0 then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'slug', x.slug, 'titulo', x.titulo,
                                        'resumo', x.resumo, 'erro_conhecido', x.erro_conhecido) order by x.ordem)
      from (select a.id, a.numero, a.slug, a.titulo, a.resumo, a.erro_conhecido,
                   row_number() over (order by (a.erro_conhecido and p_servico_id is not null
                                                and a.servico_id = p_servico_id) desc,
                                               ts_rank(a.busca_texto, q) desc, a.revisado_em desc nulls last,
                                               a.id desc) as ordem
              from public.artigos a
             where a.estado = 'publicado' and a.busca_texto @@ q
               and (p_portal_id is null
                    or (a.visibilidade in ('portal', 'publico')
                        and exists (select 1 from public.artigos_portais ap where ap.artigo_id = a.id and ap.portal_id = p_portal_id)))
             order by ordem
             limit 5) x), '[]'::jsonb);
end;
$$;

-- Lista da base interna (RF-K17; TELA-126): filtros por estado,
-- categoria, visibilidade e erro conhecido, só para quem atende, o
-- administrador e o auditor. A RLS decide os bastidores.
create or replace function public.listar_artigos(
  p_termo text default null, p_estado text default null, p_categoria_id bigint default null,
  p_visibilidade text default null, p_erro_conhecido boolean default null,
  p_limite integer default 20, p_deslocamento integer default 0)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_termo text := privado.termo_de_busca(p_termo, 2);
  q tsquery;
begin
  if not privado.eh_atendente() and not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if (nullif(btrim(coalesce(p_termo, '')), '') is not null and v_termo is null)
     or (p_estado is not null and p_estado not in ('rascunho', 'publicado', 'arquivado'))
     or (p_visibilidade is not null and p_visibilidade not in ('interno', 'portal', 'publico'))
     or coalesce(p_limite, 0) not between 1 and 100 or coalesce(p_deslocamento, -1) not between 0 and 10000 then
    raise exception 'filtro inválido' using errcode = '22023';
  end if;
  if v_termo is not null then
    q := privado.consulta_de_prefixo(v_termo, false);
    if q is null or numnode(q) = 0 then
      return '[]'::jsonb;
    end if;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'titulo', x.titulo, 'estado', x.estado,
                                        'visibilidade', x.visibilidade, 'erro_conhecido', x.erro_conhecido,
                                        'categoria_id', x.categoria_id, 'atualizado_em', x.atualizado_em,
                                        'tem_proxima_versao', x.tem_proxima_versao) order by x.ordem)
      from (select a.id, a.numero, a.titulo, a.estado, a.visibilidade, a.erro_conhecido, a.categoria_id, a.atualizado_em,
                   exists (select 1 from public.rascunhos_artigo r where r.artigo_id = a.id) as tem_proxima_versao,
                   row_number() over (order by a.atualizado_em desc, a.id desc) as ordem
              from public.artigos a
             where (q is null or a.busca_texto @@ q)
               and (p_estado is null or a.estado = p_estado)
               and (p_categoria_id is null or a.categoria_id = p_categoria_id)
               and (p_visibilidade is null or a.visibilidade = p_visibilidade)
               and (p_erro_conhecido is null or a.erro_conhecido = p_erro_conhecido)
             order by ordem
             limit p_limite offset p_deslocamento) x), '[]'::jsonb);
end;
$$;

-- Versões (RF-K07): a lista, sem o corpo, e uma versão inteira.
create or replace function public.versoes_do_artigo(p_artigo_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero_versao', v.numero_versao, 'titulo', v.titulo,
                                               'autor', p.nome, 'publicado_em', v.publicado_em,
                                               'restaurada_de', v.restaurada_de) order by v.numero_versao desc), '[]'::jsonb)
    from public.versoes_artigo v left join public.perfis p on p.id = v.autor_id
   where v.artigo_id = p_artigo_id;
$$;

create or replace function public.ler_versao_artigo(p_artigo_id bigint, p_numero_versao integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('numero_versao', v.numero_versao, 'titulo', v.titulo, 'resumo', v.resumo,
                            'corpo', v.corpo, 'palavras_chave', to_jsonb(v.palavras_chave), 'sintomas', v.sintomas,
                            'causa', v.causa, 'contorno', v.contorno, 'visibilidade', v.visibilidade,
                            'autor', p.nome, 'publicado_em', v.publicado_em, 'restaurada_de', v.restaurada_de)
    from public.versoes_artigo v left join public.perfis p on p.id = v.autor_id
   where v.artigo_id = p_artigo_id and v.numero_versao = p_numero_versao;
$$;

-- Vínculos que a pessoa abre (RN-724): número, tipo, estado e a marca.
create or replace function public.vinculos_do_artigo(p_artigo_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('tarefa_id', t.id, 'numero', t.numero, 'tipo', t.tipo,
                                               'estado', t.estado, 'titulo', t.titulo,
                                               'usado_na_resolucao', v.usado_na_resolucao,
                                               'criado_em', v.criado_em) order by v.criado_em desc, v.id desc), '[]'::jsonb)
    from public.vinculos_artigo v join public.tarefas t on t.id = v.tarefa_id
   where v.artigo_id = p_artigo_id;
$$;

-- Categorias do portal (RF-K09, RF-282, RN-053): as ativas ligadas ao
-- portal que têm ao menos um artigo legível nele (nelas ou nas filhas).
create or replace function public.categorias_do_portal(p_portal_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visiveis as (
    select a.categoria_id from public.artigos a
      join public.artigos_portais ap on ap.artigo_id = a.id and ap.portal_id = p_portal_id
     where a.estado = 'publicado' and a.visibilidade in ('portal', 'publico')
  ), contadas as (
    select c.id, c.nome, c.pai_id, c.ordem, c.icone,
           (select count(*) from visiveis v
             where v.categoria_id = c.id
                or v.categoria_id in (select f.id from public.categorias_conhecimento f where f.pai_id = c.id)) as artigos
      from public.categorias_conhecimento c
      join public.categorias_conhecimento_portais cp on cp.categoria_id = c.id and cp.portal_id = p_portal_id
     where c.ativo
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'pai_id', pai_id, 'ordem', ordem,
                                               'icone', icone, 'artigos', artigos) order by ordem, nome), '[]'::jsonb)
    from contadas where artigos > 0;
$$;

-- ---------------------------------------------------------------------
-- 4. Efeito: PRB fechado pede revisão do erro conhecido (RF-K11, RF-284)
-- ---------------------------------------------------------------------
create or replace function privado.avisar_erro_conhecido_fechado() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
begin
  for a in select x.id, x.numero, x.autor_id from public.artigos x
            where x.problema_id = new.id and x.erro_conhecido and x.estado = 'publicado'
  loop
    update public.artigos set revisao_pedida_em = now() where id = a.id;
    if a.autor_id is not null then
      insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
      values (a.autor_id, new.id,
              'O problema ' || new.numero || ' foi fechado. Revise o erro conhecido ' || a.numero,
              'Atualizar ou Arquivar');
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function privado.avisar_erro_conhecido_fechado() from public, anon, authenticated;
create or replace trigger trg_tarefas_erro_conhecido_fechado after update of estado on public.tarefas
  for each row when (new.tipo = 'problema' and new.estado = 'fechado' and old.estado is distinct from 'fechado')
  execute function privado.avisar_erro_conhecido_fechado();

-- ---------------------------------------------------------------------
-- 5. Privilégios
-- ---------------------------------------------------------------------
revoke execute on function
  public.criar_artigo(text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.salvar_artigo(bigint, integer, text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.definir_visibilidade_artigo(bigint, integer, text, bigint[], boolean, uuid),
  public.publicar_artigo(bigint, integer, uuid), public.arquivar_artigo(bigint, integer, uuid),
  public.duplicar_artigo(bigint, uuid), public.restaurar_versao_artigo(bigint, integer, integer, uuid),
  public.gerar_erro_conhecido(bigint, uuid), public.vincular_artigo(bigint, bigint, boolean, uuid),
  public.artigos_ilegiveis_no_registro(bigint, text[]),
  public.salvar_categoria_conhecimento(bigint, text, bigint, integer, text, bigint, bigint[], boolean, uuid),
  public.ler_artigo(text), public.listar_artigos(text, text, bigint, text, boolean, integer, integer),
  public.versoes_do_artigo(bigint), public.ler_versao_artigo(bigint, integer), public.vinculos_do_artigo(bigint),
  public.ler_artigo_do_portal(text, text), public.buscar_artigos(text, bigint, bigint, integer, integer),
  public.sugerir_artigos(text, bigint, bigint), public.categorias_do_portal(bigint)
  from public, anon;
grant execute on function
  public.criar_artigo(text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.salvar_artigo(bigint, integer, text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.definir_visibilidade_artigo(bigint, integer, text, bigint[], boolean, uuid),
  public.publicar_artigo(bigint, integer, uuid), public.arquivar_artigo(bigint, integer, uuid),
  public.duplicar_artigo(bigint, uuid), public.restaurar_versao_artigo(bigint, integer, integer, uuid),
  public.gerar_erro_conhecido(bigint, uuid), public.vincular_artigo(bigint, bigint, boolean, uuid),
  public.artigos_ilegiveis_no_registro(bigint, text[]),
  public.salvar_categoria_conhecimento(bigint, text, bigint, integer, text, bigint, bigint[], boolean, uuid),
  public.ler_artigo(text), public.listar_artigos(text, text, bigint, text, boolean, integer, integer),
  public.versoes_do_artigo(bigint), public.ler_versao_artigo(bigint, integer), public.vinculos_do_artigo(bigint)
  to authenticated;
-- O portal público lê, busca e navega sem login (RF-017, P-007).
grant execute on function
  public.ler_artigo_do_portal(text, text), public.buscar_artigos(text, bigint, bigint, integer, integer),
  public.sugerir_artigos(text, bigint, bigint), public.categorias_do_portal(bigint)
  to anon, authenticated;
-- Funções de apoio que as invoker chamam com a identidade da sessão.
grant execute on function privado.termo_de_busca(text, integer), privado.consulta_de_prefixo(text, boolean, text)
  to anon, authenticated;
