-- Spec 0031 (condições C1 a C3 do G1, docs/09-seguranca/revisao-spec-0031.md):
-- cópias inteiras das definições vigentes (20261211100100 e 20261213100100),
-- mesma assinatura (R10), com:
--   C1 explicar_acesso recusa com 28S01 quem não passa a trava do registro
--      sensível, omite o item sensível de REQ comum que quem pergunta não
--      alcança e grava `acesso.explicado` na trilha;
--   C2 incluir_membro_grupo avisa também quando o grupo abre registro
--      sensível sem a marca "Restrito", e os administradores quando não há
--      coordenador;
--   C3 sem instalação dedicada, recusa com 22023 (detail `lote`) pessoa e
--      grupo de lotes diferentes em incluir_membro_grupo, grupos do convite,
--      grupo pai, grupo restrito da categoria e grupo e dono do serviço.
-- As linhas que as Provas 402 a 419 trocam terminam com um comentário de
-- marca; mantenha a forma.

-- C2 (G0031-02): o grupo abre registro sensível por alguma origem da trava
-- (privado.passa_trava_sensivel), não só pela marca "Restrito". Cada origem
-- numa linha, para a prova de cada uma.
create or replace function privado.grupo_abre_sensivel(p_grupo bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select false
      or exists (select 1 from public.categorias_registro c where c.sensivel and c.ativo and c.grupo_restrito_id = p_grupo) -- origem categoria
      or exists (select 1 from public.itens_catalogo i where i.sensivel and i.grupo_restrito_id = p_grupo) -- origem item
      or exists (select 1 from public.grupos_acesso_sensivel s where s.grupo_id = p_grupo) -- origem lista
      or exists (select 1 from public.tarefas t where t.sensivel and (t.grupo_restrito_id = p_grupo or t.grupo_atribuido_id = p_grupo)) -- origem registro
      or exists (select 1 from public.grupos_sensiveis_tarefa gs join public.tarefas t on t.id = gs.tarefa_id where gs.grupo_id = p_grupo and t.sensivel) -- origem lista do registro
      ;
$$;

revoke execute on function privado.grupo_abre_sensivel(bigint) from public, anon, authenticated, service_role;

create or replace function privado.grupos_do_convite(p_grupos jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_grupos is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_grupos) <> 'array' or jsonb_array_length(p_grupos) > 50
     or exists (select 1 from jsonb_array_elements(p_grupos) e
                 where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'grupo_id') <> 'number') then
    raise exception 'grupos inválidos' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('grupo_id', g, 'coordenador', c) order by g), '[]') into v
    from (select (e ->> 'grupo_id')::bigint as g, bool_or(coalesce((e ->> 'coordenador')::boolean, false)) as c
            from jsonb_array_elements(p_grupos) e group by 1) x;
  if exists (select 1 from jsonb_array_elements(v) e
              where not exists (select 1 from public.grupos g where g.id = (e ->> 'grupo_id')::bigint and g.ativo)) then
    raise exception 'grupo inválido' using errcode = '22023';
  end if;
  -- C3 (G0031-03): o convite é de pessoa real; grupo do lote de demonstração
  -- só numa instalação dedicada.
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from jsonb_array_elements(v) e join public.grupos g on g.id = (e ->> 'grupo_id')::bigint where g.lote_demo_id is not null) then -- lote do convite
    raise exception 'grupo de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  return v;
end;
$$;

create or replace function public.salvar_grupo(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_descricao text, p_finalidade text, p_email text,
  p_pai_id bigint, p_visivel_para_grupo_pai boolean, p_restrito boolean, p_calendario_id bigint,
  p_definicao_sla_padrao_id bigint, p_canal_chat text, p_canal_slack_id text, p_ativo boolean, p_confirmacao boolean,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.grupos;
  v_abertos integer := 0;
  v_canal text := coalesce(p_canal_chat, 'nenhum');
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if char_length(coalesce(btrim(p_nome), '')) not between 1 and 120
     or coalesce(p_finalidade, '') not in ('atendimento', 'aprovacao', 'cab')
     or v_canal not in ('nenhum', 'slack', 'teams')
     or (v_canal = 'slack' and coalesce(p_canal_slack_id, '') !~ '^[A-Z0-9]{8,20}$') then
    raise exception 'grupo inválido' using errcode = '22023';
  end if;
  if p_id is not null then
    select * into v from public.grupos g where g.id = p_id for update;
    if not found then
      raise exception 'grupo não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'grupo alterado' using errcode = '40001';
    end if;
  end if;
  -- Teams: a URL cifrada vem da tela de integrações (spec 0012); aqui só se mantém.
  if v_canal = 'teams' and (p_id is null or v.canal_chat <> 'teams') then
    raise exception 'canal do Teams pelas integrações' using errcode = '22023';
  end if;
  -- C3 (G0031-03): grupo pai do mesmo lote de demonstração.
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from public.grupos pai where pai.id = p_pai_id and pai.lote_demo_id is distinct from (case when p_id is null then null else v.lote_demo_id end)) then -- lote do pai
    raise exception 'grupo de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  -- Ligar "restrito" pede a confirmação (painel 3.2).
  if coalesce(p_restrito, false) and (p_id is null or not v.restrito) and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  if p_id is not null then
    -- Desativar com registros abertos pede a confirmação (RN-520).
    if v.ativo and not coalesce(p_ativo, true) then
      v_abertos := privado.registros_abertos_do_grupo(p_id);
      if v_abertos > 0 and not coalesce(p_confirmacao, false) then
        raise exception 'confirmação ausente' using errcode = '22023';
      end if;
    end if;
    if p_finalidade <> v.finalidade
       and (exists (select 1 from public.tarefas t where t.grupo_atribuido_id = p_id)
            or exists (select 1 from public.aprovacoes a where a.grupo_aprovacao_id = p_id)) then
      raise exception 'finalidade em uso' using errcode = '55000';
    end if;
  end if;
  if p_id is null then
    insert into public.grupos (nome, descricao, finalidade, email, pai_id, visivel_para_grupo_pai, restrito, calendario_id,
                               definicao_sla_padrao_id, canal_chat, canal_slack_id, ativo)
    values (btrim(p_nome), privado.texto_opcional(p_descricao, 500), p_finalidade, privado.texto_opcional(p_email, 254),
            p_pai_id, coalesce(p_visivel_para_grupo_pai, false), coalesce(p_restrito, false), p_calendario_id,
            p_definicao_sla_padrao_id, v_canal, case when v_canal = 'slack' then p_canal_slack_id end, coalesce(p_ativo, true))
    returning * into v;
  else
    update public.grupos
       set nome = btrim(p_nome), descricao = privado.texto_opcional(p_descricao, 500), finalidade = p_finalidade,
           email = privado.texto_opcional(p_email, 254), pai_id = p_pai_id,
           visivel_para_grupo_pai = coalesce(p_visivel_para_grupo_pai, false), restrito = coalesce(p_restrito, false),
           calendario_id = p_calendario_id, definicao_sla_padrao_id = p_definicao_sla_padrao_id, canal_chat = v_canal,
           canal_slack_id = case when v_canal = 'slack' then p_canal_slack_id else v.canal_slack_id end,
           ativo = coalesce(p_ativo, true)
     where id = p_id
    returning * into v;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em, 'registros_abertos', v_abertos);
end;
$$;

create or replace function public.incluir_membro_grupo(
  p_grupo bigint, p_usuario uuid, p_coordenador boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_grupo public.grupos;
  v_novo boolean;
  v_nome text;
  v_avisados uuid[];
begin
  perform privado.entrar_nos_membros(p_grupo, p_usuario, p_coordenador, p_id_correlacao);
  select * into v_grupo from public.grupos g where g.id = p_grupo;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if not v_grupo.ativo
     or not exists (select 1 from public.perfis p where p.id = p_usuario and p.ativo and p.anonimizado_em is null) then
    raise exception 'grupo inativo ou pessoa inativa' using errcode = '22023';
  end if;
  -- C3 (G0031-03): pessoa e grupo do mesmo lote de demonstração.
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from public.perfis p where p.id = p_usuario and p.lote_demo_id is distinct from v_grupo.lote_demo_id) then -- lote do membro
    raise exception 'pessoa de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  v_novo := not exists (select 1 from public.membros_grupo m where m.grupo_id = p_grupo and m.usuario_id = p_usuario);
  insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
  values (p_grupo, p_usuario, coalesce(p_coordenador, false))
  on conflict (grupo_id, usuario_id) do update set eh_coordenador = excluded.eh_coordenador
   where public.membros_grupo.eh_coordenador is distinct from excluded.eh_coordenador;
  -- RN-531 e C2 (G0031-02): a inclusão em grupo que abre registro sensível
  -- avisa os coordenadores dele; sem coordenador além de quem age e de quem
  -- entra, os demais administradores ativos.
  if v_novo and (v_grupo.restrito or privado.grupo_abre_sensivel(p_grupo)) then -- grupo sensivel no aviso
    select p.nome into v_nome from public.perfis p where p.id = p_usuario;
    v_avisados := array(select m.usuario_id from public.membros_grupo m
                         where m.grupo_id = p_grupo and m.eh_coordenador and m.usuario_id not in (p_usuario, auth.uid()));
    if cardinality(v_avisados) = 0 then -- administradores sem coordenador
      v_avisados := array(select pu.usuario_id from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
                           where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null
                             and p.lote_demo_id is null
                             and pu.usuario_id not in (p_usuario, auth.uid()));
    end if;
    perform privado.avisar_pessoas(v_avisados,
      'Nova pessoa em grupo restrito', format('%s foi incluída no grupo restrito %s.', v_nome, v_grupo.nome));
  end if;
  return jsonb_build_object('grupo_id', p_grupo, 'usuario_id', p_usuario, 'coordenador', coalesce(p_coordenador, false));
end;
$$;

create or replace function public.explicar_acesso(p_pessoa uuid, p_numero text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_claims text := current_setting('request.jwt.claims', true);
  t public.tarefas;
  v_mostra_titulo boolean;
  v_ve boolean;
  v_atende boolean;
  v_motivos jsonb;
  v_ocultos text[];
begin
  perform privado.exigir_consulta_de_pessoas();
  select * into t from public.tarefas x where x.numero = upper(btrim(p_numero));
  if not found or not exists (select 1 from public.perfis p where p.id = p_pessoa) then
    raise exception 'pessoa ou registro não encontrado' using errcode = 'P0002';
  end if;
  -- RN-525: o administrador vê só número, tipo e estado do sensível que não alcança.
  v_mostra_titulo := privado.passa_trava_sensivel(t.id);
  -- C1 (G0031-01): quem não passa a trava do registro sensível não sabe quem
  -- o abriu nem quem participa (RN-525). O auditor passa a trava.
  if t.sensivel and not v_mostra_titulo then -- recusa do sensivel
    raise exception 'registro sensível' using errcode = '28S01';
  end if;
  -- O item sensível de uma REQ comum que quem pergunta não alcança sai dos motivos.
  v_ocultos := array(select r.numero from public.tarefas r
                      where r.pai_id = t.id and r.sensivel and not privado.passa_trava_sensivel(r.id));
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_pessoa, 'role', 'authenticated', 'aal', 'aal2',
                       'amr', jsonb_build_array(jsonb_build_object('method', 'password',
                                                                   'timestamp', extract(epoch from now()))))::text, true);
  v_ve := privado.pode_ver_tarefa(t.id);
  v_atende := privado.pode_atender_tarefa(t.id);
  v_motivos := privado.motivos_de_acesso(t.id);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  v_motivos := coalesce((select jsonb_agg(m order by o) from jsonb_array_elements(v_motivos) with ordinality x (m, o) where not (m ->> 'regra' = 'item_da_requisicao' and m ->> 'registro' = any (v_ocultos))), '[]'::jsonb); -- omite item sensivel
  perform privado.registrar_acao_de_pessoas('acesso.explicado', 'tarefas', t.id::text, jsonb_build_object('pessoa', p_pessoa, 'numero', t.numero)); -- trilha da explicacao
  return jsonb_build_object('numero', t.numero, 'tipo', t.tipo, 'estado', t.estado, 'sensivel', t.sensivel,
                            'titulo', case when v_mostra_titulo then t.titulo end,
                            've', v_ve, 'atende', v_atende, 'motivos', v_motivos);
end;
$$;

create or replace function public.salvar_categoria(p_id bigint, p_atualizado_em timestamptz, p_tipo text, p_nome text,
                                                   p_pai_id bigint, p_sensivel boolean, p_grupo_restrito_id bigint, p_ativo boolean,
                                                   p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.categorias_registro;
  v_nome text;
  v_sensivel boolean := coalesce(p_sensivel, false);
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_nome := privado.rotulo_valido(p_nome, 80);
  if coalesce(p_tipo, '') not in ('incidente', 'problema', 'mudanca', 'item_requisicao')
     or (v_sensivel and p_grupo_restrito_id is null) then
    raise exception 'categoria inválida' using errcode = '22023';
  end if;
  -- C3 (G0031-03): o grupo restrito da categoria não é do lote de demonstração.
  if v_sensivel and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from public.grupos g where g.id = p_grupo_restrito_id and g.lote_demo_id is not null) then -- lote da categoria
    raise exception 'grupo de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  if p_id is null then
    insert into public.categorias_registro (tipo, nome, pai_id, sensivel, grupo_restrito_id, ativo)
    values (p_tipo, v_nome, p_pai_id, v_sensivel, case when v_sensivel then p_grupo_restrito_id end, coalesce(p_ativo, true))
    returning * into v;
  else
    select * into v from public.categorias_registro c where c.id = p_id for update;
    if not found then
      raise exception 'categoria não encontrada' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'categoria alterada' using errcode = '40001';
    end if;
    if p_tipo <> v.tipo then
      raise exception 'tipo da categoria não muda' using errcode = '22023';
    end if;
    update public.categorias_registro
       set nome = v_nome, pai_id = p_pai_id, sensivel = v_sensivel,
           grupo_restrito_id = case when v_sensivel then p_grupo_restrito_id end, ativo = coalesce(p_ativo, true)
     where id = p_id returning * into v;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.salvar_servico(p_id bigint, p_atualizado_em timestamptz, p_nome text, p_descricao text,
                                                 p_criticidade text, p_grupo_suporte_id bigint, p_dono_id uuid,
                                                 p_janela_manutencao text, p_sistemas text[], p_ativo boolean,
                                                 p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.servicos;
  v_nome text;
  v_sistemas text[];
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_nome := privado.rotulo_valido(p_nome, 120);
  if coalesce(p_criticidade, '') not in ('alta', 'media', 'baixa') then
    raise exception 'criticidade inválida' using errcode = '22023';
  end if;
  select coalesce(array_agg(btrim(s) order by n), '{}') into v_sistemas
    from unnest(coalesce(p_sistemas, '{}')) with ordinality x (s, n);
  if cardinality(v_sistemas) > 50
     or exists (select 1 from unnest(v_sistemas) s where char_length(s) not between 1 and 120)
     or (select count(distinct lower(s)) from unnest(v_sistemas) s) <> cardinality(v_sistemas) then
    raise exception 'sistemas inválidos' using errcode = '22023';
  end if;
  -- C3 (G0031-03): grupo de suporte e dono fora do lote de demonstração.
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from public.grupos g where g.id = p_grupo_suporte_id and g.lote_demo_id is not null) then -- lote do grupo do servico
    raise exception 'grupo de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) and exists (select 1 from public.perfis p where p.id = p_dono_id and p.lote_demo_id is not null) then -- lote do dono do servico
    raise exception 'pessoa de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  if p_id is null then
    insert into public.servicos (nome, descricao, criticidade, grupo_suporte_id, dono_id, janela_manutencao, sistemas, ativo)
    values (v_nome, privado.texto_opcional(p_descricao, 500), p_criticidade, p_grupo_suporte_id, p_dono_id,
            privado.texto_opcional(p_janela_manutencao, 200), v_sistemas, coalesce(p_ativo, true))
    returning * into v;
  else
    select * into v from public.servicos s where s.id = p_id for update;
    if not found then
      raise exception 'serviço não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'serviço alterado' using errcode = '40001';
    end if;
    update public.servicos
       set nome = v_nome, descricao = privado.texto_opcional(p_descricao, 500), criticidade = p_criticidade,
           grupo_suporte_id = p_grupo_suporte_id, dono_id = p_dono_id,
           janela_manutencao = privado.texto_opcional(p_janela_manutencao, 200), sistemas = v_sistemas,
           ativo = coalesce(p_ativo, true)
     where id = p_id returning * into v;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;
