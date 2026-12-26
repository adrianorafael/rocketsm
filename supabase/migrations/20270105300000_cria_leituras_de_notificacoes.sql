-- ---------------------------------------------------------------------
-- 20270105300000_cria_leituras_de_notificacoes.sql
-- Spec 0030, fase C (sino, TELA-114): coluna notificacoes_app.interna,
-- índice dos avisos recentes, cópia de privado.gravar_despacho,
-- privado.visibilidade_dos_registros e as quatro RPCs do sino (E1, E5,
-- E11). A numeração 20270105100400 da spec virou 20270105300000 para não
-- colidir com as fases A e B.
--
-- privado.visibilidade_dos_registros é mais uma porta de pode_ver_tarefa
-- (com passa_trava_sensivel), da restritiva tarefas_demo_isolado e de
-- pode_ler_interno: mudar qualquer uma exige mudar esta função (e o
-- pré-filtro de buscar_global). A paridade é a CDP23
-- (qa/banco/sino.sql). As Provas 390 a 399 e 480 a 482
-- (provar-regressao.sh) trocam linhas inteiras deste arquivo.
--
-- R10: a coluna é aditiva; a cópia de gravar_despacho (de 20261206120000)
-- mantém assinatura e retorno; o código anterior não grava nem lê a coluna.
-- Idempotente.
-- ---------------------------------------------------------------------

-- As linhas que já existem nascem verdadeiras (falha fechada); daqui em
-- diante o padrão é falso. A reexecução não as reescreve.
alter table public.notificacoes_app add column if not exists interna boolean not null default true;
alter table public.notificacoes_app alter column interna set default false;
create index if not exists idx_notificacoes_app_recentes on public.notificacoes_app (destinatario_id, criado_em desc, id desc);

create or replace function privado.gravar_despacho(p_evento_id bigint, p_linhas jsonb, p_avisos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev         record;
  l          jsonb;
  a          jsonb;
  v_existente_id  bigint;
  v_existente_det jsonb;
  v_numero   text;
  v_tipo     text;
  v_novas    integer := 0;
  v_agrupadas integer := 0;
  v_app      integer := 0;
  v_n        integer;
  v_interna  boolean;
begin
  select x.id, x.id_evento, x.tarefa_id, x.tipo_evento, x.visibilidade, x.lote_demo_id, x.despachado_em
    into ev from public.eventos_atividade x where x.id = p_evento_id;
  if not found then
    raise exception 'evento inexistente' using errcode = 'P0002';
  end if;
  if ev.despachado_em is not null then
    return jsonb_build_object('novas', 0, 'agrupadas', 0, 'app', 0, 'ja_despachado', true);
  end if;
  select t.numero, t.tipo into v_numero, v_tipo from public.tarefas t where t.id = ev.tarefa_id;

  for a in select * from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) loop
    -- Exige leitura interna: o evento é interno e o destinatário lê o
    -- interno agora (RN-326: o administrador avisado por falta de
    -- coordenador não lê, e o aviso dele continua aparecendo).
    v_interna := false;
    v_interna := ev.visibilidade = 'interna' and privado.destinatario_pode((a ->> 'destinatario_id')::uuid, ev.tarefa_id, true); -- gravar interna
    insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto, interna)
    values ((a ->> 'destinatario_id')::uuid, ev.tarefa_id, left(a ->> 'titulo', 200), left(a ->> 'texto', 1000), v_interna);
    v_app := v_app + 1;
  end loop;

  for l in select * from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) loop
    v_existente_id := null;
    v_existente_det := null;
    if not coalesce((l ->> 'imediato')::boolean, false) then
      select f.id, f.detalhes into v_existente_id, v_existente_det
        from public.fila_envios f
       where f.tarefa_id = ev.tarefa_id and f.canal = l ->> 'canal' and f.destino = l ->> 'destino'
         and f.estado = 'pendente' and f.tentativas = 0 and f.proxima_tentativa_em > now()
       order by f.id limit 1
       for update skip locked;
    end if;
    if v_existente_id is not null then
      v_n := coalesce(jsonb_array_length(v_existente_det -> 'eventos'), 1) + 1;
      update public.fila_envios f
         set detalhes = jsonb_set(f.detalhes, '{eventos}',
                                  coalesce(f.detalhes -> 'eventos', '[]'::jsonb) || to_jsonb(ev.id_evento::text)),
             assunto = left(v_n || ' atualizações em ' || coalesce(v_numero, 'registro'), 300),
             corpo = left(f.corpo || E'\n\n---\n\n' || (l ->> 'corpo'), 50000)
       where f.id = v_existente_id;
      v_agrupadas := v_agrupadas + 1;
    else
      insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, tarefa_id,
                                      assunto, corpo, proxima_tentativa_em, lote_demo_id, detalhes)
      values (ev.id_evento, v_tipo || '.' || ev.tipo_evento, l ->> 'canal', l ->> 'destino',
              (l ->> 'destinatario_id')::uuid, ev.tarefa_id, left(l ->> 'assunto', 300), left(l ->> 'corpo', 50000),
              case when coalesce((l ->> 'imediato')::boolean, false) then now() else now() + interval '2 minutes' end,
              ev.lote_demo_id, jsonb_build_object('eventos', jsonb_build_array(ev.id_evento::text)))
      on conflict (id_evento, canal, destino) do nothing;
      if found then
        v_novas := v_novas + 1;
      end if;
    end if;
  end loop;

  update public.eventos_atividade set despachado_em = now() where id = p_evento_id;
  return jsonb_build_object('novas', v_novas, 'agrupadas', v_agrupadas, 'app', v_app, 'ja_despachado', false);
end;
$$;
revoke execute on function privado.gravar_despacho(bigint, jsonb, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Visibilidade em conjunto, uma vez por registro distinto: `ve` é o que a
-- RLS de public.tarefas mostra à pessoa da sessão; `interno` é `ve` com
-- privado.pode_ler_interno. Nunca um superconjunto. A condição de lote do
-- perfil isolado é uma só (a linha da demonstração); a trava do sensível
-- não repete a dela. Sem grant: só as RPCs abaixo a chamam.
-- ---------------------------------------------------------------------
create or replace function privado.visibilidade_dos_registros(p_ids bigint[])
returns table (id bigint, ve boolean, interno boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_papeis text[] := privado.papeis_atuais();
  v_total_ve boolean;
  v_auditor boolean;
  v_atendente boolean;
  v_gestor boolean;
  v_alcance text[];
  v_atender text[];
  v_tipos text[];
  v_diretos bigint[];
  v_demo boolean;
begin
  if v_uid is null or cardinality(v_papeis) = 0 or coalesce(cardinality(p_ids), 0) = 0 then
    return;
  end if;
  v_auditor := 'auditor' = any (v_papeis);
  v_total_ve := v_auditor or 'administrador' = any (v_papeis);
  v_atendente := privado.eh_atendente();
  v_gestor := 'gestor_de_mudancas' = any (v_papeis);
  v_alcance := privado.acessos_atribuidos('ler');
  v_atender := privado.acessos_atribuidos('atender');
  v_tipos := privado.tipos_ler_todos();
  v_diretos := privado.meus_grupos_diretos();
  v_demo := privado.perfil_demo_isolado();

  return query
  with visiveis as (
    select t.id, t.tipo, t.pai_id, t.grupo_atribuido_id, t.responsavel_id
      from public.tarefas t
     where t.id = any (p_ids)
       -- Restritiva de demonstração, a mesma de tarefas_demo_isolado.
       and (not v_demo or (t.lote_demo_id is not null and (t.grupo_atribuido_id is null or privado.grupo_do_lote(t.grupo_atribuido_id)) and (t.solicitante_id is null or privado.perfil_do_lote(t.solicitante_id)) and (t.responsavel_id is null or privado.perfil_do_lote(t.responsavel_id)))) -- demonstracao
       -- Trava do registro sensível, a mesma de privado.passa_trava_sensivel.
       and (not t.sensivel or v_auditor or t.responsavel_id = v_uid or t.grupo_restrito_id = any (v_diretos) or t.grupo_atribuido_id = any (v_diretos) or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid) or exists (select 1 from public.grupos_sensiveis_tarefa gs where gs.tarefa_id = t.id and gs.grupo_id = any (v_diretos)) or exists (select 1 from public.tarefas s where s.pai_id = t.id and s.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') and (s.grupo_atribuido_id = any (v_diretos) or s.responsavel_id = v_uid)) or (t.tipo <> 'item_requisicao' and exists (select 1 from public.tarefas pai where pai.id = t.pai_id and (pai.grupo_atribuido_id = any (v_diretos) or pai.responsavel_id = v_uid)))) -- sensivel
       -- Alcance, o mesmo de privado.pode_ver_tarefa.
       and (v_total_ve
            or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid and p.papel = 'aprovador')
            or (t.tipo in ('requisicao', 'item_requisicao', 'incidente') and t.solicitante_id = v_uid)
            or (t.tipo in ('requisicao', 'item_requisicao', 'incidente', 'problema', 'mudanca')
                and exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid
                              and p.papel in ('solicitante', 'beneficiario', 'observador')))
            or (v_atendente and (
                  (t.grupo_atribuido_id::text || ':' || t.tipo) = any (v_alcance)
                  or t.responsavel_id = v_uid
                  or t.tipo = any (v_tipos)
                  or (v_gestor and t.tipo in ('mudanca', 'tarefa_mudanca'))
                  or (t.tipo = 'item_requisicao' and exists (select 1 from public.tarefas f where f.pai_id = t.id and f.tipo = 'tarefa_catalogo'
                              and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                  or (t.tipo in ('incidente', 'problema', 'mudanca') and exists (select 1 from public.tarefas f where f.pai_id = t.id
                              and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                              and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                  or (t.tipo = 'requisicao' and exists (select 1 from public.tarefas f where f.pai_id = t.id
                              and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                  or (t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                      and exists (select 1 from public.tarefas pai where pai.id = t.pai_id
                              and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (v_alcance) or pai.responsavel_id = v_uid))))))
  )
  select t.id, true,
         -- O mesmo de privado.pode_ler_interno: atende o registro, atende uma
         -- SCTASK do item, uma ITASK ou PTASK dele, ou é auditor. A trava da
         -- tarefa filha é conferida na filha.
         v_auditor
         or (v_atendente and (
               (t.grupo_atribuido_id::text || ':' || t.tipo) = any (v_atender)
               or t.responsavel_id = v_uid
               or (v_gestor and t.tipo in ('mudanca', 'tarefa_mudanca'))
               or exists (select 1 from public.tarefas pai where pai.id = t.pai_id
                           and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (v_atender) or pai.responsavel_id = v_uid))
               or exists (select 1 from public.tarefas f where f.pai_id = t.id
                           and f.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema')
                           and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_atender) or f.responsavel_id = v_uid)
                           and (not (f.sensivel or v_demo) or privado.passa_trava_sensivel(f.id)))))
    from visiveis t;
end;
$$;
revoke execute on function privado.visibilidade_dos_registros(bigint[]) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- O sino (RF-CP27 a RF-CP32). Contagem e lista partem dos 200 avisos mais
-- recentes da pessoa, lidos ou não; a visibilidade é conferida uma vez por
-- registro distinto. Nenhuma função recebe id de pessoa.
-- ---------------------------------------------------------------------
create or replace function public.contar_minhas_notificacoes() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n integer;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  with recentes as materialized (
    select n.tarefa_id, n.interna, n.lida_em
      from public.notificacoes_app n
     where true
       and n.destinatario_id = v_uid -- dono
     order by n.criado_em desc, n.id desc
     limit 200
  ), registros as materialized (
    select * from privado.visibilidade_dos_registros(
      array(select distinct r.tarefa_id from recentes r where r.tarefa_id is not null))
  )
  select count(*) into v_n from (
    select 1
      from recentes c
      left join registros v on v.id = c.tarefa_id
     where c.lida_em is null
       and (c.tarefa_id is null or coalesce(v.ve, false)) -- visivel
       and (c.tarefa_id is null or not c.interna or coalesce(v.interno, false)) -- interno
     limit 100
  ) x;
  return jsonb_build_object('nao_lidas', v_n);
end;
$$;

create or replace function public.listar_minhas_notificacoes() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_resposta jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  with recentes as materialized (
    select n.id, n.tarefa_id, n.interna, n.titulo, n.texto, n.criado_em, n.lida_em
      from public.notificacoes_app n
     where true
       and n.destinatario_id = v_uid -- dono
     order by n.criado_em desc, n.id desc
     limit 200
  ), registros as materialized (
    select * from privado.visibilidade_dos_registros(
      array(select distinct r.tarefa_id from recentes r where r.tarefa_id is not null))
  ), visiveis as materialized (
    select c.*
      from recentes c
      left join registros v on v.id = c.tarefa_id
     where true
       and (c.tarefa_id is null or coalesce(v.ve, false)) -- visivel
       and (c.tarefa_id is null or not c.interna or coalesce(v.interno, false)) -- interno
  ), itens as (
    select * from visiveis order by criado_em desc, id desc limit 50
  )
  select jsonb_build_object(
    'nao_lidas', (select count(*) from (select 1 from visiveis x where x.lida_em is null limit 100) n),
    'ate', (select max(i.id) from itens i),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'titulo', i.titulo, 'texto', i.texto, 'criado_em', i.criado_em,
                 'lida', i.lida_em is not null) order by i.criado_em desc, i.id desc) from itens i), '[]'::jsonb))
    into v_resposta;
  return v_resposta;
end;
$$;

-- Abrir: confere dono e visibilidade do único registro (não depende da
-- janela de 200), marca como lido e diz o destino pela tabela da E5. Aviso
-- alheio, invisível ou inexistente: a mesma resposta.
create or replace function public.abrir_notificacao(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r record;
  t record;
  v_ve boolean;
  v_interno boolean;
  v_oculto boolean := false;
  v_papeis text[];
  v_atende boolean;
  v_tela text;
  v_numero text;
  v_portal text;
  v_motivo text;
  v_pedido record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not (select l.cabe from privado.reservar_tentativa_de_limite('sino_abrir:' || v_uid::text, 60, 60) l) then
    raise exception 'limite de aberturas' using errcode = '54000';
  end if;

  select n.id, n.tarefa_id, n.interna into r
    from public.notificacoes_app n
   where n.id = p_id
     and n.destinatario_id = v_uid -- dono
   ;
  if not found then
    raise exception 'aviso não encontrado' using errcode = 'P0002';
  end if;

  if r.tarefa_id is not null then
    select v.ve, v.interno into v_ve, v_interno
      from privado.visibilidade_dos_registros(array[r.tarefa_id]) v;
    v_oculto := v_oculto or not coalesce(v_ve, false); -- visivel
    v_oculto := v_oculto or (r.interna and not coalesce(v_interno, false)); -- interno
    if v_oculto then
      raise exception 'aviso não encontrado' using errcode = 'P0002';
    end if;
  end if;

  update public.notificacoes_app n set lida_em = now() where n.id = r.id and n.lida_em is null;

  if r.tarefa_id is null then
    return jsonb_build_object('destino', null, 'motivo', 'sem_tela');
  end if;

  select x.id, x.tipo, x.numero, x.solicitante_id, x.portal_id, x.pai_id into t
    from public.tarefas x where x.id = r.tarefa_id;
  v_papeis := privado.papeis_atuais();
  v_atende := v_papeis && array['agente', 'coordenador', 'gestor_de_mudancas']::text[];

  if true
     and v_atende -- atende 2
     and coalesce(v_interno, false)
     and t.tipo in ('incidente', 'tarefa_incidente', 'item_requisicao', 'problema', 'mudanca') then
    v_tela := 'registro';
    v_numero := t.numero;
  elsif true
     and v_atende -- atende 3
     and t.solicitante_id is distinct from v_uid
     and t.tipo in ('incidente', 'mudanca') then
    v_tela := 'registro';
    v_numero := t.numero;
  elsif exists (select 1 from public.participantes_tarefa p
                 where p.tarefa_id = t.id and p.usuario_id = v_uid and p.papel = 'aprovador') then
    v_tela := 'aprovacoes';
  else
    if t.tipo = 'incidente' and t.solicitante_id = v_uid then
      v_numero := t.numero;
      if t.portal_id is null then
        -- Aberto fora de um portal: o portal de entrada (a tela do incidente
        -- não filtra por portal).
        select p.slug into v_portal from public.portais p
         where p.ativo and privado.alcanca_portal(p.id)
           and (not privado.perfil_demo_isolado() or p.lote_demo_id is not null)
         order by p.padrao desc, p.nome limit 1;
      else
        select p.slug into v_portal from public.portais p
         where p.id = t.portal_id and p.ativo and privado.alcanca_portal(p.id)
           and (not privado.perfil_demo_isolado() or p.lote_demo_id is not null);
      end if;
      v_motivo := case when v_portal is null then 'portal_inalcancavel' end;
    else
      -- A requisição, ou o item (abre a requisição pai), só para quem a pediu.
      select x.numero, x.portal_id into v_pedido from public.tarefas x
       where x.id = case t.tipo when 'requisicao' then t.id when 'item_requisicao' then t.pai_id end
         and x.tipo = 'requisicao' and x.solicitante_id = v_uid;
      if found then
        v_numero := v_pedido.numero;
        select p.slug into v_portal from public.portais p
         where p.id = v_pedido.portal_id and p.ativo and privado.alcanca_portal(p.id)
           and (not privado.perfil_demo_isolado() or p.lote_demo_id is not null);
        v_motivo := case when v_portal is null then 'portal_inalcancavel' end;
      else
        v_motivo := 'sem_tela';
      end if;
    end if;
    if v_motivo is null then
      v_tela := 'solicitacao';
    end if;
  end if;

  return jsonb_build_object(
    'destino', case when v_tela is not null
                 then jsonb_build_object('tela', v_tela, 'numero', v_numero, 'portal', v_portal) end,
    'motivo', v_motivo);
end;
$$;

-- Marcar todas: as próprias não lidas até p_ate, no máximo 5.000, as mais
-- novas primeiro, sem conferir visibilidade e sem devolver contagem.
create or replace function public.marcar_notificacoes_lidas(p_ate bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_ate is null or p_ate < 1 then
    raise exception 'filtro inválido' using errcode = '22023';
  end if;
  if not (select l.cabe from privado.reservar_tentativa_de_limite('sino_marcar:' || v_uid::text, 60, 30) l) then
    raise exception 'limite de marcações' using errcode = '54000';
  end if;
  update public.notificacoes_app n set lida_em = now()
   where n.id = any (array(
           select x.id from public.notificacoes_app x
            where x.lida_em is null and x.id <= p_ate
              and x.destinatario_id = v_uid -- dono
            order by x.criado_em desc, x.id desc
            limit 5000));
  return '{}'::jsonb;
end;
$$;

revoke execute on function public.contar_minhas_notificacoes(), public.listar_minhas_notificacoes(),
  public.abrir_notificacao(bigint), public.marcar_notificacoes_lidas(bigint) from public, anon, service_role;
grant execute on function public.contar_minhas_notificacoes(), public.listar_minhas_notificacoes(),
  public.abrir_notificacao(bigint), public.marcar_notificacoes_lidas(bigint) to authenticated;
