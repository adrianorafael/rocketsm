-- ---------------------------------------------------------------------
-- 20261208100300_cria_exportacao_do_titular.sql
-- Spec 0008: exportação dos próprios dados (RF-L12, RF-L13; RN-611,
-- RN-753, RN-771, RF-428, CT-LGPD-003).
--
-- Sem parâmetro de identidade: tudo filtrado por auth.uid(). Não é security
-- invoker com a RLS (RN-611) porque a RLS de quem também é agente alcança
-- filas inteiras: a função lê só o que é do titular (divergência 7 da spec).
-- Nunca lê notas_privadas, versoes_notas_privadas nem respostas_sensiveis.
-- Cada objeto é montado por lista de colunas, nunca por to_jsonb(linha).
--
-- Terceiros (divergência 6): nota recebida sai sem o autor; beneficiário e
-- solicitante que não são o titular saem como 'outra_pessoa'; respostas só
-- quando o titular é o beneficiário, e variável `usuario` de outra pessoa
-- vira 'outra_pessoa'; acesso de terceiro sai sem o leitor.
--
-- Limite (RN-753): 3 por titular em 24 horas, contado nas linhas de
-- acessos_dado_pessoal (somente inclusão), sob trava consultiva: vale também
-- pela Data API. Acima: 54000.
--
-- Migração própria para a Prova 9 (qa/banco/provar-regressao.sh), que
-- sabota o filtro do titular e espera falharem as verificações de
-- terceiros.
--
-- R10: aditiva (função nova). Idempotente.
-- ---------------------------------------------------------------------

-- Respostas do RITM para a exportação: variável `usuario` vira 'voce' ou
-- 'outra_pessoa'; as demais saem como estão (sensível nunca está aqui,
-- validar_respostas_item recusa).
create or replace function privado.respostas_para_titular(p_respostas jsonb, p_definicao jsonb, p_titular uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(r.chave,
           case when (select d ->> 'tipo' from jsonb_array_elements(coalesce(p_definicao, '[]'::jsonb)) d
                       where d ->> 'nome_tecnico' = r.chave limit 1) = 'usuario'
                then to_jsonb(case when r.valor #>> '{}' = p_titular::text then 'voce' else 'outra_pessoa' end)
                else r.valor end), '{}'::jsonb)
    from jsonb_each(coalesce(p_respostas, '{}'::jsonb)) as r (chave, valor);
$$;
revoke execute on function privado.respostas_para_titular(jsonb, jsonb, uuid) from public, anon, authenticated;

create or replace function public.exportar_meus_dados(p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_perfil    jsonb;
  v_registros jsonb;
  v_total     integer;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  perform pg_advisory_xact_lock(hashtextextended('lgpd.exportar:' || v_uid::text, 0));
  if (select count(*) from public.acessos_dado_pessoal a
       where a.leitor_id = v_uid and a.titular_id = v_uid and a.recurso = 'direito_titular'
         and a.referencia = 'exportacao' and a.acessado_em > now() - interval '24 hours') >= 3 then
    raise exception 'limite de exportações' using errcode = '54000';
  end if;

  select jsonb_build_object(
           'id', p.id, 'nome', p.nome, 'email', p.email, 'telefone', p.telefone, 'cargo', p.cargo,
           'departamento', p.departamento, 'localidade', p.localidade, 'nome_exibicao', p.nome_exibicao,
           'tem_gestor', p.gestor_id is not null, 'vip', p.vip, 'criado_em', p.criado_em)
    into v_perfil
    from public.perfis p where p.id = v_uid;

  -- Registros do titular: solicitante de INC, REQ, RITM, PRB e CHG, ou
  -- beneficiário de RITM. Tarefas filhas são trabalho interno (RN-035).
  with meus as (
    select t.id, t.numero, t.tipo, t.estado, t.titulo, t.descricao, t.prioridade, t.criado_em, t.resolvido_em,
           t.fechado_em, t.solicitante_id, ir.beneficiario_id, ir.respostas, vf.definicao, ic.nome as item
      from public.tarefas t
      left join public.itens_requisicao ir on ir.id = t.id
      left join public.versoes_formulario vf on vf.id = ir.versao_formulario_id
      left join public.itens_catalogo ic on ic.id = ir.item_catalogo_id
     where t.anonimizado_em is null
       and t.tipo in ('incidente', 'requisicao', 'item_requisicao', 'problema', 'mudanca')
       and (t.solicitante_id = v_uid or ir.beneficiario_id = v_uid)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'numero', m.numero, 'tipo', m.tipo, 'estado', m.estado, 'titulo', m.titulo, 'descricao', m.descricao,
           'prioridade', m.prioridade, 'criado_em', m.criado_em, 'resolvido_em', m.resolvido_em,
           'fechado_em', m.fechado_em,
           'seu_papel', to_jsonb(array_remove(array[
               case when m.solicitante_id = v_uid then 'solicitante' end,
               case when m.beneficiario_id = v_uid then 'beneficiario' end], null)),
           'solicitante', case when m.solicitante_id = v_uid then 'voce' when m.solicitante_id is null then null
                               else 'outra_pessoa' end,
           'beneficiario', case when m.tipo <> 'item_requisicao' then null
                                when m.beneficiario_id = v_uid then 'voce' else 'outra_pessoa' end,
           'item', m.item,
           'respostas', case when m.beneficiario_id = v_uid
                             then privado.respostas_para_titular(m.respostas, m.definicao, v_uid) end,
           'notas_publicas', case when m.tipo in ('incidente', 'requisicao', 'item_requisicao') then coalesce((
               select jsonb_agg(jsonb_build_object(
                        'criado_em', n.criado_em, 'corpo', n.corpo,
                        'autoria', case when n.autor_id = v_uid then 'voce' else 'atendimento' end)
                      order by n.criado_em, n.id)
                 from public.notas_publicas n
                where n.tarefa_id = m.id and n.excluida_em is null and n.oculta_em is null), '[]'::jsonb)
             else '[]'::jsonb end)
         order by m.criado_em, m.numero), '[]'::jsonb), count(*)
    into v_registros, v_total
    from meus m;

  insert into public.acessos_dado_pessoal (leitor_id, titular_id, recurso, referencia, finalidade, id_correlacao)
  values (v_uid, v_uid, 'direito_titular', 'exportacao', 'Exportação dos próprios dados pelo titular (RN-611)',
          p_id_correlacao);
  perform privado.registrar_acao_lgpd('lgpd.exportar', 'perfis', v_uid::text,
    jsonb_build_object('registros', v_total));

  return jsonb_build_object(
    'formato', 'feedsm.meus-dados.v1',
    'gerado_em', now(),
    'perfil', v_perfil,
    'preferencias', (select jsonb_build_object('pagina_inicial', p.pagina_inicial, 'painel_inicial', p.painel_inicial,
                                               'tema', p.tema, 'densidade', p.densidade, 'fuso', p.fuso)
                       from public.perfis p where p.id = v_uid),
    'papeis', to_jsonb(privado.papeis_atuais()),
    'grupos', coalesce((select jsonb_agg(g.nome order by g.nome) from public.membros_grupo mg
                          join public.grupos g on g.id = mg.grupo_id where mg.usuario_id = v_uid), '[]'::jsonb),
    'registros', v_registros,
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object(
                                  'tipo', s.tipo, 'estado', s.estado, 'campos', s.campos,
                                  'justificativa', s.justificativa, 'resposta', s.resposta,
                                  'criado_em', s.criado_em, 'prazo_em', s.prazo_em, 'atendida_em', s.atendida_em)
                                order by s.id)
                           from public.solicitacoes_titular s where s.titular_id = v_uid), '[]'::jsonb),
    -- RN-609: acessos de terceiros ao seu dado nos últimos 12 meses, sem o
    -- leitor (o nome fica para a tela, RN-629); os próprios não entram.
    'acessos_de_terceiros', coalesce((select jsonb_agg(jsonb_build_object('recurso', a.recurso, 'acessado_em', a.acessado_em)
                                                       order by a.acessado_em desc, a.id desc)
                                        from public.acessos_dado_pessoal a
                                       where a.titular_id = v_uid and a.leitor_id is distinct from v_uid
                                         and a.acessado_em > now() - interval '12 months'), '[]'::jsonb));
end;
$$;
revoke execute on function public.exportar_meus_dados(uuid) from public, anon;
grant execute on function public.exportar_meus_dados(uuid) to authenticated;
