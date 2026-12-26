-- ---------------------------------------------------------------------
-- Spec 0028, entrega C (TELA-118, RF-RA27 a RA31, emenda E7): o agente ou o
-- coordenador abre um pedido em nome de outra pessoa.
--
-- Tudo o que submeter_carrinho e a tela do portal conferem para quem pede
-- vale aqui para o SOLICITANTE, por uma segunda porta (privado.*_de e
-- privado.motivo_do_pedido_em_nome), provada por paridade no ensaio. As
-- funções do catálogo que usam auth.uid() não mudam.
--
-- Quem pede também precisa estar no mesmo lote de demonstração de quem
-- recebe, do item e do portal: o carimbo do lote é o de quem chama.
--
-- O que o agente não vê não aparece por nome quando o solicitante também
-- não pode pedir; item sensível só aparece a quem o agente vê.
--
-- As linhas que as provas 220, 221 e 383 a 385 trocam têm forma fixa
-- (AGENTS.md); este cabeçalho não as repete.
--
-- R10: só cria funções. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.grupos_de(p_usuario uuid) returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct x.g), '{}')
    from (
      select m.grupo_id as g from public.membros_grupo m where m.usuario_id = p_usuario
      union
      select f.id from public.grupos f join public.membros_grupo m on m.grupo_id = f.pai_id
       where m.usuario_id = p_usuario and f.visivel_para_grupo_pai
    ) x
   where exists (select 1 from public.perfis p where p.id = p_usuario and p.ativo and p.anonimizado_em is null);
$$;
revoke execute on function privado.grupos_de(uuid) from public, anon, authenticated;

-- O atalho de administrador dos papéis de quem pede (o perfil de
-- demonstração em instalação mista não o exerce, RN-666).
create or replace function privado.administrador_de(p_usuario uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
                  where pu.usuario_id = p_usuario and pu.papel = 'administrador' and p.ativo
                    and (p.lote_demo_id is null
                         or coalesce((select i.demo_dedicada from public.instalacao i limit 1), false)));
$$;
revoke execute on function privado.administrador_de(uuid) from public, anon, authenticated;

-- A porta de privado.alcanca_portal para outra pessoa.
create or replace function privado.portal_ao_alcance_de(p_usuario uuid, p_portal_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.portais p
     where p.id = p_portal_id and p.ativo
       and ( privado.administrador_de(p_usuario)
          or not exists (select 1 from public.publico_portal pp where pp.portal_id = p.id)
          or exists (select 1 from public.publico_portal pp
                      where pp.portal_id = p.id and pp.grupo_id = any (privado.grupos_de(p_usuario))) ));
$$;
revoke execute on function privado.portal_ao_alcance_de(uuid, bigint) from public, anon, authenticated;

-- A porta de privado.pode_ver_item para outra pessoa (item publicado; o
-- "rascunho visível ao administrador" não é pedido).
create or replace function privado.item_visivel_para(p_usuario uuid, p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.administrador_de(p_usuario) or (
       exists (select 1 from public.itens_catalogo_portais ip
                where ip.item_catalogo_id = p_item_id and privado.portal_ao_alcance_de(p_usuario, ip.portal_id))
   and ( not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = p_item_id)
      or exists (select 1 from public.acessos_item_catalogo a
                  where a.item_catalogo_id = p_item_id and a.pode_ver
                    and a.grupo_id = any (privado.grupos_de(p_usuario))) ));
$$;
revoke execute on function privado.item_visivel_para(uuid, bigint) from public, anon, authenticated;

-- Quem pede e o que se pede estão no lote de demonstração de quem chama (ou
-- todos fora dele). Na instalação dedicada à demonstração não se separa.
create or replace function privado.no_lote_de_quem_chama(p_lote uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select i.demo_dedicada from public.instalacao i limit 1), false)
      or p_lote is not distinct from (select p.lote_demo_id from public.perfis p where p.id = auth.uid()); -- lote do pedido em nome
$$;
revoke execute on function privado.no_lote_de_quem_chama(uuid) from public, anon, authenticated;

-- A pessoa pode ser o solicitante ou o beneficiário.
create or replace function privado.pessoa_para_pedido(p_usuario uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis p
                  where p.id = p_usuario and p.ativo and p.anonimizado_em is null
                    and privado.no_lote_de_quem_chama(p.lote_demo_id));
$$;
revoke execute on function privado.pessoa_para_pedido(uuid) from public, anon, authenticated;

-- O motivo de o solicitante não poder pedir o item neste portal para este
-- beneficiário, ou nulo (RN-059, RN-075, RF-C08).
create or replace function privado.motivo_do_pedido_em_nome(
  p_solicitante uuid, p_beneficiario uuid, p_portal_id bigint, p_item_id bigint) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  i record;
begin
  select x.id, x.publicado, x.aceita_outra_pessoa, x.versao_formulario_atual_id, x.lote_demo_id
    into i from public.itens_catalogo x where x.id = p_item_id;
  if not found or not privado.no_lote_de_quem_chama(i.lote_demo_id) then
    return 'inexistente';
  end if;
  if not i.publicado then
    return 'despublicado';
  end if;
  if not exists (select 1 from public.itens_catalogo_portais ip
                  where ip.item_catalogo_id = i.id and ip.portal_id = p_portal_id) then
    return 'fora_do_portal';
  end if;
  if not privado.item_visivel_para(p_solicitante, i.id) then
    return 'sem_acesso';
  end if;
  if exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)
     and not exists (select 1 from public.acessos_item_catalogo a
                      where a.item_catalogo_id = i.id and a.pode_solicitar
                        and a.grupo_id = any (privado.grupos_de(p_solicitante))) then -- quem pode solicitar é o solicitante
    return 'sem_permissao';
  end if;
  if exists (select 1 from public.niveis_aprovacao n where n.item_catalogo_id = i.id and n.ativo and n.modo = 'maioria') then
    return 'aprovacao_por_maioria';
  end if;
  if not exists (select 1 from public.versoes_formulario v where v.item_catalogo_id = i.id) then
    return 'sem_formulario';
  end if;
  if p_beneficiario <> p_solicitante then
    if not i.aceita_outra_pessoa then
      return 'outra_pessoa';
    end if;
    if not privado.pessoa_para_pedido(p_beneficiario) then
      return 'beneficiario_inativo';
    end if;
  end if;
  if exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)
     and not exists (select 1 from public.acessos_item_catalogo a
                      where a.item_catalogo_id = i.id and a.pode_ver
                        and a.grupo_id = any (privado.grupos_de(p_beneficiario))) then
    return 'beneficiario_sem_acesso';
  end if;
  return null;
end;
$$;
revoke execute on function privado.motivo_do_pedido_em_nome(uuid, uuid, bigint, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Leituras
-- ---------------------------------------------------------------------
create or replace function public.buscar_pessoas_para_pedido(p_termo text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_termo text := btrim(coalesce(p_termo, ''));
  v_cabe  boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- busca de pessoas
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('pedido_em_nome_pessoas:' || v_uid::text, 60, 60, false) l;
  if not coalesce(v_cabe, false) then
    raise exception 'muitas buscas' using errcode = '54000';
  end if;
  if char_length(v_termo) not between 3 and 80 then
    raise exception 'termo inválido' using errcode = '22023';
  end if;
  v_termo := '%' || replace(replace(replace(v_termo, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'departamento', x.departamento) order by x.nome, x.id)
      from (select p.id, p.nome, p.departamento from public.perfis p
             where p.nome ilike v_termo and p.id <> v_uid and privado.pessoa_para_pedido(p.id)
             order by p.nome, p.id limit 10) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.buscar_pessoas_para_pedido(text) from public, anon;
grant execute on function public.buscar_pessoas_para_pedido(text) to authenticated;

create or replace function public.listar_portais_para_solicitante(p_solicitante uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- portais do solicitante
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_solicitante = v_uid or not privado.pessoa_para_pedido(p_solicitante) then
    raise exception 'pessoa não encontrada' using errcode = 'P0002';
  end if;
  -- O nome vai junto para a tela não depender do que vier no endereço.
  return jsonb_build_object(
    'solicitante', (select x.nome from public.perfis x where x.id = p_solicitante),
    'portais', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome, p.id)
        from public.portais p
       where privado.no_lote_de_quem_chama(p.lote_demo_id)
         and privado.portal_ao_alcance_de(p_solicitante, p.id)), '[]'::jsonb));
end;
$$;
revoke execute on function public.listar_portais_para_solicitante(uuid) from public, anon;
grant execute on function public.listar_portais_para_solicitante(uuid) to authenticated;

create or replace function public.listar_itens_para_solicitante(
  p_solicitante uuid, p_portal_id bigint, p_busca text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_busca text := nullif(btrim(coalesce(p_busca, '')), '');
  v_cabe  boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- itens do solicitante
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('pedido_em_nome_itens:' || v_uid::text, 60, 60, false) l;
  if not coalesce(v_cabe, false) then
    raise exception 'muitas buscas' using errcode = '54000';
  end if;
  if char_length(v_busca) > 80 then
    raise exception 'busca longa demais' using errcode = '22023';
  end if;
  if p_solicitante = v_uid or not privado.pessoa_para_pedido(p_solicitante)
     or not exists (select 1 from public.portais p where p.id = p_portal_id and privado.no_lote_de_quem_chama(p.lote_demo_id))
     or not privado.portal_ao_alcance_de(p_solicitante, p_portal_id) then
    raise exception 'pessoa ou portal não encontrado' using errcode = 'P0002';
  end if;
  if v_busca is not null then
    v_busca := '%' || replace(replace(replace(v_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  -- Sem busca, só o que o solicitante pode pedir neste portal. Com busca,
  -- também o que não pode, com o motivo, se quem chama vê o item.
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'descricao_curta', x.descricao_curta,
                                        'motivo', x.motivo) order by (x.motivo is not null), x.nome, x.id)
      from (
        select i.id, i.nome, i.descricao_curta, m.motivo
          from public.itens_catalogo i
         cross join lateral (select privado.motivo_do_pedido_em_nome(p_solicitante, p_solicitante, p_portal_id, i.id)) m (motivo)
         where i.publicado and privado.no_lote_de_quem_chama(i.lote_demo_id)
           and (v_busca is null or i.nome ilike v_busca or i.descricao_curta ilike v_busca)
           and case
                 when m.motivo is null then not i.sensivel or privado.pode_ver_item(i.id) -- item sensível em nome
                 else v_busca is not null and privado.pode_ver_item(i.id) -- indisponível só a quem vê
               end
         order by (m.motivo is not null), i.nome, i.id
         limit 50) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.listar_itens_para_solicitante(uuid, bigint, text) from public, anon;
grant execute on function public.listar_itens_para_solicitante(uuid, bigint, text) to authenticated;

create or replace function public.formulario_do_item_para(
  p_item_id bigint, p_solicitante uuid, p_portal_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  i        record;
  v_versao record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- formulário em nome
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select x.* into i from public.itens_catalogo x where x.id = p_item_id;
  if not found or p_solicitante = v_uid or not privado.pessoa_para_pedido(p_solicitante)
     or not exists (select 1 from public.portais p where p.id = p_portal_id and privado.no_lote_de_quem_chama(p.lote_demo_id))
     or not privado.portal_ao_alcance_de(p_solicitante, p_portal_id)
     or privado.motivo_do_pedido_em_nome(p_solicitante, p_solicitante, p_portal_id, p_item_id) is not null
     or (i.sensivel and not privado.pode_ver_item(p_item_id)) then
    return null;
  end if;
  select v.id, v.versao, v.definicao into v_versao from public.versoes_formulario v
   where v.item_catalogo_id = p_item_id
   order by (v.id = i.versao_formulario_atual_id) desc, v.versao desc limit 1;
  return jsonb_build_object(
    'id', i.id, 'nome', i.nome, 'descricao_curta', i.descricao_curta, 'descricao', i.descricao,
    'por_pessoa', i.por_pessoa, 'aceita_outra_pessoa', i.aceita_outra_pessoa,
    'quantidade_maxima', i.quantidade_maxima,
    'versao_formulario_id', v_versao.id, 'versao', v_versao.versao,
    'definicao', coalesce(v_versao.definicao, '[]'::jsonb),
    'pode_solicitar', true,
    'prazo', privado.prazo_do_item(i.id),
    'hoje', privado.hoje_da_instalacao());
end;
$$;
revoke execute on function public.formulario_do_item_para(bigint, uuid, bigint) from public, anon;
grant execute on function public.formulario_do_item_para(bigint, uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Submissão (um item por envio, P-544)
-- ---------------------------------------------------------------------
create or replace function public.submeter_pedido_em_nome(
  p_solicitante uuid, p_beneficiario uuid, p_portal_id bigint, p_item_id bigint, p_respostas jsonb,
  p_chave uuid, p_comentario text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_benef      uuid := coalesce(p_beneficiario, p_solicitante);
  v_comentario text := nullif(btrim(p_comentario), '');
  v_cabe       boolean;
  v_motivo     text;
  v_rep        record;
  i            record;
  v_versao     record;
  v_val        jsonb;
  v_req_id     bigint;
  v_req_num    text;
  v_ritm_id    bigint;
  v_ritm_num   text;
  v_agente     text;
  v_pessoa     text;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- pedido em nome
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('submissao:' || v_uid::text, 60, 30, false) l; -- teto do pedido em nome
  if not coalesce(v_cabe, false) then
    raise exception 'muitas submissões' using errcode = '54000';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_chave is null or p_solicitante is null or p_respostas is null or jsonb_typeof(p_respostas) <> 'object'
     or char_length(v_comentario) > 2000 then
    raise exception 'pedido inválido' using errcode = '22023';
  end if;
  if p_solicitante = v_uid then
    raise exception 'peça para si pelo portal' using errcode = '22023';
  end if;
  if v_benef = v_uid then
    raise exception 'quem abre não é o beneficiário' using errcode = '22023'; -- beneficiário diferente de quem abre
  end if;
  -- RN-079: a trava do limite acima serializa os envios deste agente.
  select r.id, t.numero, t.solicitante_id, t.aberto_por_id into v_rep
    from public.requisicoes r join public.tarefas t on t.id = r.id where r.chave_envio = p_chave;
  if found then
    if v_rep.aberto_por_id is distinct from v_uid or v_rep.solicitante_id is distinct from p_solicitante then
      raise exception 'pedido não encontrado' using errcode = 'P0002'; -- chave de outro pedido
    end if;
    return jsonb_build_object('requisicao', v_rep.numero, 'repetido', true,
      'itens', coalesce((select jsonb_agg(t.numero order by t.id) from public.tarefas t
                          where t.pai_id = v_rep.id and t.tipo = 'item_requisicao'), '[]'::jsonb));
  end if;
  select x.* into i from public.itens_catalogo x where x.id = p_item_id;
  if not found or not privado.pessoa_para_pedido(p_solicitante)
     or not exists (select 1 from public.portais p where p.id = p_portal_id and privado.no_lote_de_quem_chama(p.lote_demo_id))
     or not privado.portal_ao_alcance_de(p_solicitante, p_portal_id) then
    raise exception 'pessoa, portal ou item não encontrado' using errcode = 'P0002';
  end if;
  v_motivo := privado.motivo_do_pedido_em_nome(p_solicitante, v_benef, p_portal_id, p_item_id);
  if (v_motivo is not null or i.sensivel) and not privado.pode_ver_item(p_item_id) then
    raise exception 'pessoa, portal ou item não encontrado' using errcode = 'P0002';
  end if;
  if v_motivo is not null then
    raise exception 'item indisponível para o solicitante' using errcode = '23514',
      detail = jsonb_build_object('motivo', v_motivo)::text;
  end if;
  select v.id, v.definicao into v_versao from public.versoes_formulario v
   where v.item_catalogo_id = p_item_id
   order by (v.id = i.versao_formulario_atual_id) desc, v.versao desc limit 1;
  v_val := privado.validar_respostas(v_versao.definicao, p_respostas, privado.hoje_da_instalacao(), true);
  if v_val ? 'codigo' then
    raise exception 'formulário inválido' using errcode = '22023',
      detail = jsonb_build_object('campo', v_val ->> 'campo', 'codigo', v_val ->> 'codigo')::text;
  end if;
  select p.nome into v_agente from public.perfis p where p.id = v_uid;
  select p.nome into v_pessoa from public.perfis p where p.id = p_solicitante;

  -- REV-026: a REQ não é sensível; o título é sempre o padrão.
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura, portal_id)
  values ('requisicao', 'aberta', 'Pedido com 1 item', p_solicitante, v_uid, 'agente', p_portal_id)
  returning id, numero into v_req_id, v_req_num;
  insert into public.requisicoes (id, chave_envio, comentario) values (v_req_id, p_chave, v_comentario);
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (v_req_id, v_uid, 'criado', 'publica',
          left(format('Pedido aberto por %s em nome de %s.', v_agente, v_pessoa), 300));

  insert into public.tarefas (tipo, pai_id, estado, titulo, prioridade, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, canal_abertura, portal_id, sensivel, grupo_restrito_id)
  values ('item_requisicao', v_req_id, 'aguardando_aprovacao', left(i.nome, 200), 'P3', p_solicitante, v_uid,
          i.grupo_padrao_id, 'agente', p_portal_id, i.sensivel, i.grupo_restrito_id)
  returning id, numero into v_ritm_id, v_ritm_num;
  insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, quantidade,
                                       respostas, fluxo)
  values (v_ritm_id, p_item_id, v_versao.id, v_benef, 1, v_val -> 'respostas', privado.fluxo_do_item(p_item_id));
  insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
  select v_ritm_id, g.grupo_id from public.grupos_acesso_sensivel g where g.item_catalogo_id = p_item_id
  on conflict do nothing;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (v_ritm_id, v_uid, 'criado', 'publica', 'Item ' || v_ritm_num || ' criado no pedido ' || v_req_num);
  if v_comentario is not null then
    insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (v_ritm_id, v_uid, v_comentario);
  end if;
  if privado.criar_aprovacoes_nivel(v_ritm_id, (select min((n ->> 'nivel')::smallint)
                                                   from public.itens_requisicao ir, jsonb_array_elements(ir.fluxo -> 'niveis') n
                                                  where ir.id = v_ritm_id)) = 0 then
    update public.tarefas set estado = 'aberto' where id = v_ritm_id;
    perform privado.criar_tarefas_item(v_ritm_id);
  end if;
  -- RF-RA30: o aviso não leva nome de item (pode ser sensível).
  perform privado.avisar_pessoas(array[p_solicitante], 'Pedido aberto em seu nome',
    format('%s abriu o pedido %s em seu nome.', v_agente, v_req_num)); -- aviso ao solicitante
  return jsonb_build_object('requisicao', v_req_num, 'itens', jsonb_build_array(v_ritm_num), 'repetido', false);
end;
$$;
revoke execute on function public.submeter_pedido_em_nome(uuid, uuid, bigint, bigint, jsonb, uuid, text, uuid) from public, anon;
grant execute on function public.submeter_pedido_em_nome(uuid, uuid, bigint, bigint, jsonb, uuid, text, uuid) to authenticated;
