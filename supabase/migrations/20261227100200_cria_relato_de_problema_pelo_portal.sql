-- ---------------------------------------------------------------------
-- 20261227100200_cria_relato_de_problema_pelo_portal.sql
-- Spec 0025 (terceira leva do portal), M3: relatar um problema pelo portal
-- (TELA-019, RF-014, RN-171, RN-301, RN-772).
--
-- public.relatar_problema é `security definer`: grava o INC e a extensão
-- `incidentes` na mesma transação (o gatilho trg_tarefas_extensao é adiado
-- para o fim dela, e duas chamadas da Data API seriam duas transações),
-- escolhe o grupo, chama o limite e cria o vínculo "Relatar de novo". Por
-- isso confere aqui tudo o que a política tarefas_insert conferiria.
--
-- Ordem:
--   1. sessão, conta ativa e MFA satisfeito (42501);
--   2. o limite de 30 submissões por minuto por pessoa (RN-772, 54000)
--      como PRIMEIRA trava, pela chave `submissao:<pessoa>` em
--      privado.reservar_tentativa_de_limite (trava consultiva por chave,
--      READ COMMITTED, lock_timeout de 2 s): sem excedente gravado, e a
--      reserva some se a transação desfaz (relato recusado não gasta vaga);
--   3. o portal: ativo, ao alcance (privado.alcanca_portal) e, para o
--      perfil de demonstração isolado, do lote; senão P0002;
--   4. título (1 a 200), descrição (1 a 20.000) e urgência; o serviço,
--      ativo e, para o perfil isolado, sem dono ou com dono do lote; 22023;
--   5. o relacionado ("Relatar de novo"): INC da própria pessoa, legível e,
--      para o perfil isolado, do lote (P0002), e fechado (23514);
--   6. o grupo: o de suporte do serviço e, sem ele, o padrão da instalação,
--      só quando elegível (ativo, de atendimento, nível de incidente de
--      atender_atribuidos para cima e do mesmo lote que o INC terá); senão
--      nenhum (triagem). Decisão 2: quem grava o grupo é esta função; a
--      política tarefas_insert não muda;
--   7. o INC em `novo`, canal `portal`, impacto nulo (a prioridade sai da
--      matriz com o impacto baixo de reserva, no gatilho), solicitante e
--      aberto por quem chama; o id por currval, sem `returning`;
--   8. o vínculo `relacionado` do INC novo ao antigo;
--   9. devolve id, número, estado, versão, o prazo da primeira resposta
--      (relógio de nível `pedido` e métrica `resposta`, criado pelo gatilho
--      do insert) e o fuso da pessoa ou da instalação.
--
-- Linhas de forma fixa (as Provas 108, 109, 112, 133 e 135 as trocam por
-- sed; o cabeçalho não as repete): a do alcance do portal, a da reserva do
-- limite, a do estado do relacionado, a da posse do relacionado e a do
-- lote do grupo.
--
-- R10: só cria função; o código da 0.21.3 não a chama. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.relatar_problema(
  p_portal_id bigint, p_titulo text, p_descricao text, p_urgencia text,
  p_servico_id bigint default null, p_relacionado_numero text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_cabe      boolean;
  v_titulo    text := btrim(coalesce(p_titulo, ''));
  v_descricao text := btrim(coalesce(p_descricao, ''));
  v_rel       record;
  v_rel_id    bigint;
  v_grupo_servico bigint;
  v_grupo_padrao  bigint;
  v_grupo     bigint;
  v_id        bigint;
  v_novo      record;
  v_resposta  timestamptz;
  v_fuso      text;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;

  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('submissao:' || v_uid::text, 60, 30, false) l;
  if not coalesce(v_cabe, false) then
    raise exception 'muitas submissões' using errcode = '54000';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);

  if not exists (select 1 from public.portais p
                  where p.id = p_portal_id and p.ativo
                    and (not privado.perfil_demo_isolado() or p.lote_demo_id is not null))
     or not privado.alcanca_portal(p_portal_id) then
    raise exception 'portal indisponível' using errcode = 'P0002';
  end if;

  if char_length(v_titulo) not between 1 and 200
     or char_length(v_descricao) not between 1 and 20000
     or p_urgencia is null or p_urgencia not in ('alta', 'media', 'baixa') then
    raise exception 'relato inválido' using errcode = '22023';
  end if;
  if p_servico_id is not null then
    select s.grupo_suporte_id into v_grupo_servico
      from public.servicos s
     where s.id = p_servico_id and s.ativo
       and (not privado.perfil_demo_isolado() or s.dono_id is null or privado.perfil_do_lote(s.dono_id));
    if not found then
      raise exception 'serviço inválido' using errcode = '22023';
    end if;
  end if;

  if p_relacionado_numero is not null then
    select t.id, t.tipo, t.estado, t.solicitante_id into v_rel
      from public.tarefas t where t.numero = upper(btrim(p_relacionado_numero));
    if not found or v_rel.tipo <> 'incidente'
       or v_rel.solicitante_id is distinct from v_uid
       or not privado.pode_ver_tarefa(v_rel.id)
       or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_rel.id)) then
      raise exception 'registro não encontrado' using errcode = 'P0002';
    end if;
    if v_rel.estado <> 'fechado' then
      raise exception 'o registro antigo não está encerrado' using errcode = '23514';
    end if;
    v_rel_id := v_rel.id;
  end if;

  select i.grupo_padrao_atendimento_id, coalesce(pf.fuso, i.fuso)
    into v_grupo_padrao, v_fuso
    from public.instalacao i
    left join public.perfis pf on pf.id = v_uid
   limit 1;
  select g.id into v_grupo
    from public.grupos g
   where g.id in (v_grupo_servico, v_grupo_padrao)
     and g.ativo and g.finalidade = 'atendimento'
     and privado.nivel_grupo_tipo(g.id, 'incidente') >= 2
     and g.lote_demo_id is not distinct from privado.meu_lote_demo()
   order by (g.id = v_grupo_servico) desc nulls last
   limit 1;

  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, servico_id, canal_abertura, portal_id)
  values ('incidente', 'novo', v_titulo, v_descricao, null, p_urgencia, v_uid, v_uid,
          v_grupo, p_servico_id, 'portal', p_portal_id);
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.incidentes (id) values (v_id);

  if v_rel_id is not null then
    insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (v_id, v_rel_id, 'relacionado');
  end if;

  select t.numero, t.estado, t.versao into v_novo from public.tarefas t where t.id = v_id;
  select r.prazo_em into v_resposta
    from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
   where r.tarefa_id = v_id and d.nivel = 'pedido' and d.metrica = 'resposta'
   order by r.iniciado_em desc, r.id desc
   limit 1;
  return jsonb_build_object('id', v_id, 'numero', v_novo.numero, 'estado', v_novo.estado, 'versao', v_novo.versao,
                            'primeira_resposta_em', v_resposta, 'fuso', coalesce(v_fuso, 'America/Sao_Paulo'));
end;
$$;
revoke execute on function public.relatar_problema(bigint, text, text, text, bigint, text, uuid) from public, anon;
grant execute on function public.relatar_problema(bigint, text, text, text, bigint, text, uuid) to authenticated;
