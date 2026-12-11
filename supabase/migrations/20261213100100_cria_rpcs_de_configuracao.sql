-- ---------------------------------------------------------------------
-- 20261213100100_cria_rpcs_de_configuracao.sql
-- Spec 0013: RPCs da configuração da instalação e do processo (RF-W01 a
-- RF-W16): parâmetros e fuso, matriz de prioridade com versões, rótulos e
-- motivos, códigos de resolução, motivos de cancelamento, categorias,
-- serviços, checklist de go-live e o canal do Teams por grupo.
--
-- Gravação e leitura: security definer; confere auth.uid(), conta ativa,
-- MFA satisfeito e o papel administrador (privado.entrar_na_administracao,
-- spec 0011, que já exclui o perfil do lote em instalação mista). A
-- sessão não tem escrita direta em nenhuma tabela daqui. As guardas de
-- dado de 20261213100000 e 20261213100200 valem por baixo.
--
-- SQLSTATE (lib/dados/configuracao.ts traduz): P0002 não encontrado; 40001
-- trava; 22023 entrada inválida; 23505 nome ou código repetido; 23514
-- regra do banco; 42501 permissão.
--
-- R10: só funções novas. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Parâmetros gerais e fuso (RF-W01, RF-W02, RF-W11)
-- ---------------------------------------------------------------------
create or replace function public.ler_parametros() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return (select jsonb_build_object(
    'parametros', coalesce((select jsonb_agg(jsonb_build_object('chave', p.chave, 'valor', p.valor, 'descricao', p.descricao,
                                                                 'atualizado_em', p.atualizado_em) order by p.chave)
                              from public.parametros p), '[]'::jsonb),
    'fuso', i.fuso, 'idioma', i.idioma, 'atualizado_em', i.atualizado_em)
    from public.instalacao i);
end;
$$;

-- O valor é conferido pelo gatilho trg_parametros_conferir (20261213100200),
-- que vale também para o dono: esta função não repete a regra.
create or replace function public.salvar_parametro(p_chave text, p_valor jsonb, p_atualizado_em timestamptz,
                                                   p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.parametros;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into v from public.parametros p where p.chave = p_chave for update;
  if not found then
    raise exception 'parâmetro não encontrado' using errcode = 'P0002';
  end if;
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'parâmetro alterado' using errcode = '40001';
  end if;
  update public.parametros set valor = p_valor where chave = p_chave returning * into v;
  return jsonb_build_object('chave', v.chave, 'valor', v.valor, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.salvar_fuso_padrao(p_fuso text, p_atualizado_em timestamptz,
                                                     p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.instalacao;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_fuso) then
    raise exception 'fuso desconhecido' using errcode = '22023';
  end if;
  select * into v from public.instalacao i where i.id for update;
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'instalação alterada' using errcode = '40001';
  end if;
  update public.instalacao set fuso = p_fuso where id returning * into v;
  return jsonb_build_object('fuso', v.fuso, 'atualizado_em', v.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Matriz de prioridade (RF-W03, RF-W12)
-- ---------------------------------------------------------------------
create or replace function public.ler_matriz_prioridade() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return jsonb_build_object(
    'celulas', coalesce((select jsonb_agg(jsonb_build_object('impacto', m.impacto, 'urgencia', m.urgencia,
                                                              'prioridade', m.prioridade) order by m.impacto, m.urgencia)
                           from public.matriz_prioridade m), '[]'::jsonb),
    'hash', privado.hash_matriz_prioridade(),
    'versoes', coalesce((select jsonb_agg(jsonb_build_object('versao', x.versao, 'celulas', x.celulas,
                                                              'criado_em', x.criado_em, 'autor', x.autor) order by x.versao desc)
                           from (select row_number() over (order by v.id) as versao, v.id, v.celulas, v.criado_em,
                                        (select p.nome from public.perfis p where p.id = v.criado_por) as autor
                                   from public.versoes_matriz_prioridade v
                                  order by v.id desc limit 20) x), '[]'::jsonb));
end;
$$;

-- Troca a matriz inteira com a trava pelo hash; cada gravação com mudança
-- vira uma versão. Vale para o cálculo seguinte (RN-300).
create or replace function public.definir_matriz_prioridade(p_celulas jsonb, p_hash text,
                                                            p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ator uuid;
  v_alteradas integer := 0;
begin
  v_ator := privado.entrar_na_administracao(p_id_correlacao);
  if not privado.matriz_prioridade_valida(p_celulas) then
    raise exception 'matriz incompleta' using errcode = '22023';
  end if;
  lock table public.matriz_prioridade in share row exclusive mode;
  if privado.hash_matriz_prioridade() is distinct from p_hash then
    raise exception 'matriz alterada' using errcode = '40001';
  end if;
  with nova as (
    select c ->> 'impacto' as impacto, c ->> 'urgencia' as urgencia, c ->> 'prioridade' as prioridade
      from jsonb_array_elements(p_celulas) c),
  feitas as (
    update public.matriz_prioridade m set prioridade = n.prioridade
      from nova n
     where m.impacto = n.impacto and m.urgencia = n.urgencia and m.prioridade <> n.prioridade
    returning 1)
  select count(*) into v_alteradas from feitas;
  if v_alteradas > 0 then
    insert into public.versoes_matriz_prioridade (celulas, criado_por)
    select jsonb_agg(jsonb_build_object('impacto', m.impacto, 'urgencia', m.urgencia, 'prioridade', m.prioridade)
                     order by m.impacto, m.urgencia), v_ator
      from public.matriz_prioridade m;
  end if;
  return jsonb_build_object('alteradas', v_alteradas, 'hash', privado.hash_matriz_prioridade(),
                            'versoes', (select count(*) from public.versoes_matriz_prioridade));
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Estados, motivos de espera, códigos de resolução e motivos de
--    cancelamento (RF-W04 a RF-W06, RF-W13)
-- ---------------------------------------------------------------------
create or replace function public.ler_estados_e_motivos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return jsonb_build_object(
    'estados', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'estado', e.estado, 'rotulo', e.rotulo,
                                                              'terminal', e.terminal, 'ordem', e.ordem, 'atualizado_em', e.atualizado_em)
                                          order by e.tipo, e.ordem) from public.estados_por_tipo e), '[]'::jsonb),
    'motivos_espera', coalesce((select jsonb_agg(jsonb_build_object('codigo', m.codigo, 'rotulo', m.rotulo, 'pausa_sla', m.pausa_sla,
                                                                     'ativo', m.ativo, 'atualizado_em', m.atualizado_em)
                                                 order by m.codigo) from public.motivos_espera m), '[]'::jsonb),
    'codigos_resolucao', coalesce((select jsonb_agg(jsonb_build_object('codigo', c.codigo, 'tipo', c.tipo, 'rotulo', c.rotulo,
                                                                        'de_sistema', c.de_sistema, 'ativo', c.ativo, 'ordem', c.ordem,
                                                                        'atualizado_em', c.atualizado_em)
                                                    order by c.tipo, c.ordem, c.codigo) from public.codigos_resolucao c), '[]'::jsonb),
    'motivos_cancelamento', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'rotulo', m.rotulo, 'uso', m.uso,
                                                                           'exige_texto', m.exige_texto, 'ativo', m.ativo, 'ordem', m.ordem,
                                                                           'atualizado_em', m.atualizado_em)
                                                       order by m.tipo, m.ordem, m.id) from public.motivos_cancelamento m), '[]'::jsonb));
end;
$$;

create or replace function privado.rotulo_valido(p_rotulo text, p_maximo integer) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_rotulo, ''));
begin
  if char_length(v) not between 1 and p_maximo then
    raise exception 'rótulo inválido' using errcode = '22023';
  end if;
  return v;
end;
$$;

create or replace function public.salvar_rotulo_estado(p_tipo text, p_estado text, p_rotulo text, p_atualizado_em timestamptz,
                                                       p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.estados_por_tipo;
  v_rotulo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_rotulo := privado.rotulo_valido(p_rotulo, 60);
  select * into v from public.estados_por_tipo e where e.tipo = p_tipo and e.estado = p_estado for update;
  if not found then
    raise exception 'estado não encontrado' using errcode = 'P0002';
  end if;
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'estado alterado' using errcode = '40001';
  end if;
  update public.estados_por_tipo set rotulo = v_rotulo where tipo = p_tipo and estado = p_estado returning * into v;
  return jsonb_build_object('tipo', v.tipo, 'estado', v.estado, 'rotulo', v.rotulo, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.salvar_motivo_espera(p_codigo text, p_rotulo text, p_pausa_sla boolean, p_ativo boolean,
                                                       p_atualizado_em timestamptz, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.motivos_espera;
  v_rotulo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_rotulo := privado.rotulo_valido(p_rotulo, 60);
  select * into v from public.motivos_espera m where m.codigo = p_codigo for update;
  if not found then
    raise exception 'motivo não encontrado' using errcode = 'P0002';
  end if;
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'motivo alterado' using errcode = '40001';
  end if;
  update public.motivos_espera
     set rotulo = v_rotulo, pausa_sla = coalesce(p_pausa_sla, v.pausa_sla), ativo = coalesce(p_ativo, v.ativo)
   where codigo = p_codigo returning * into v;
  return jsonb_build_object('codigo', v.codigo, 'atualizado_em', v.atualizado_em);
end;
$$;

-- Cria (p_atualizado_em nulo) ou edita. Código e tipo não mudam; código de
-- sistema não é desativado (ck_codigos_resolucao_sistema, 23514).
create or replace function public.salvar_codigo_resolucao(p_codigo text, p_atualizado_em timestamptz, p_tipo text, p_rotulo text,
                                                          p_ativo boolean, p_ordem integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.codigos_resolucao;
  v_rotulo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_rotulo := privado.rotulo_valido(p_rotulo, 80);
  if coalesce(p_ordem, 0) not between 0 and 999 then
    raise exception 'ordem inválida' using errcode = '22023';
  end if;
  if p_atualizado_em is null then
    if coalesce(p_codigo, '') !~ '^[a-z][a-z0-9_]{2,59}$' or coalesce(p_tipo, '') not in ('incidente', 'problema') then
      raise exception 'código inválido' using errcode = '22023';
    end if;
    insert into public.codigos_resolucao (codigo, tipo, rotulo, ativo, ordem)
    values (p_codigo, p_tipo, v_rotulo, coalesce(p_ativo, true), coalesce(p_ordem, 0))
    returning * into v;
  else
    select * into v from public.codigos_resolucao c where c.codigo = p_codigo for update;
    if not found then
      raise exception 'código não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'código alterado' using errcode = '40001';
    end if;
    if p_tipo is distinct from v.tipo then
      raise exception 'tipo do código não muda' using errcode = '22023';
    end if;
    update public.codigos_resolucao
       set rotulo = v_rotulo, ativo = coalesce(p_ativo, v.ativo), ordem = coalesce(p_ordem, v.ordem)
     where codigo = p_codigo returning * into v;
  end if;
  return jsonb_build_object('codigo', v.codigo, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.salvar_motivo_cancelamento(p_id bigint, p_atualizado_em timestamptz, p_tipo text, p_rotulo text,
                                                             p_uso text, p_exige_texto boolean, p_ativo boolean, p_ordem integer,
                                                             p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.motivos_cancelamento;
  v_rotulo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v_rotulo := privado.rotulo_valido(p_rotulo, 80);
  if coalesce(p_uso, '') not in ('solicitante', 'agente', 'ambos') or coalesce(p_ordem, 0) not between 0 and 999 then
    raise exception 'motivo inválido' using errcode = '22023';
  end if;
  if p_id is null then
    if coalesce(p_tipo, '') not in ('requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
                                    'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca') then
      raise exception 'tipo inválido' using errcode = '22023';
    end if;
    insert into public.motivos_cancelamento (tipo, rotulo, uso, exige_texto, ativo, ordem)
    values (p_tipo, v_rotulo, p_uso, coalesce(p_exige_texto, false), coalesce(p_ativo, true), coalesce(p_ordem, 0))
    returning * into v;
  else
    select * into v from public.motivos_cancelamento m where m.id = p_id for update;
    if not found then
      raise exception 'motivo não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'motivo alterado' using errcode = '40001';
    end if;
    if p_tipo is distinct from v.tipo then
      raise exception 'tipo do motivo não muda' using errcode = '22023';
    end if;
    update public.motivos_cancelamento
       set rotulo = v_rotulo, uso = p_uso, exige_texto = coalesce(p_exige_texto, v.exige_texto),
           ativo = coalesce(p_ativo, v.ativo), ordem = coalesce(p_ordem, v.ordem)
     where id = p_id returning * into v;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Categorias e serviços (RF-W07, RF-W08, RF-W14)
-- ---------------------------------------------------------------------
create or replace function public.ler_categorias_e_servicos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return jsonb_build_object(
    'categorias', coalesce((
      with recursive arvore (id, nivel) as (
        select c.id, 1 from public.categorias_registro c where c.pai_id is null
        union all
        select c.id, a.nivel + 1 from public.categorias_registro c join arvore a on c.pai_id = a.id where a.nivel < 10)
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'tipo', c.tipo, 'nome', c.nome, 'pai_id', c.pai_id, 'nivel', a.nivel, 'sensivel', c.sensivel,
               'grupo_restrito_id', c.grupo_restrito_id, 'ativo', c.ativo, 'atualizado_em', c.atualizado_em,
               'em_uso', exists (select 1 from public.tarefas t where t.categoria_id = c.id))
             order by c.tipo, a.nivel, lower(c.nome))
        from public.categorias_registro c join arvore a on a.id = c.id), '[]'::jsonb),
    'servicos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'nome', s.nome, 'descricao', s.descricao, 'criticidade', s.criticidade,
               'grupo_suporte_id', s.grupo_suporte_id,
               'grupo_suporte', (select g.nome from public.grupos g where g.id = s.grupo_suporte_id),
               'dono_id', s.dono_id, 'dono', (select p.nome from public.perfis p where p.id = s.dono_id),
               'janela_manutencao', s.janela_manutencao, 'sistemas', to_jsonb(s.sistemas), 'ativo', s.ativo,
               'atualizado_em', s.atualizado_em)
             order by lower(s.nome))
        from public.servicos s), '[]'::jsonb));
end;
$$;

-- Cria ou edita; a hierarquia e o grupo sensível são do gatilho
-- trg_categorias_registro_conferir (23514).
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

-- ---------------------------------------------------------------------
-- 5. Checklist de go-live (RF-W09, RF-W15)
-- ---------------------------------------------------------------------
-- Fatos do banco; o do ambiente (FEEDSM_PERMITE_DEMO) vem do servidor.
create or replace function privado.fatos_go_live(p_permite_demo boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'nome_configurado', btrim(i.nome_empresa) <> 'Empresa não configurada',
    'bootstrap_concluido', i.bootstrap_concluido_em is not null,
    'administradores_ativos', (select count(distinct p.id) from public.perfis p
                                 join public.papeis_usuario u on u.usuario_id = p.id and u.papel = 'administrador'
                                where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null),
    'mfa_administradores', 'administrador' = any (i.mfa_obrigatorio_papeis),
    'permite_demo', coalesce(p_permite_demo, true),
    'modo_demo_ativo', i.modo_demo_ativo,
    'lotes_demo_ativos', (select count(*) from public.lotes_demo l where l.estado in ('carregando', 'ativo', 'removendo')),
    'encarregado', coalesce(btrim(i.dpo_nome), '') <> '' and coalesce(btrim(i.dpo_email), '') <> '',
    'bases_legais_confirmadas', not exists (select 1 from public.finalidades_tratamento f where f.confirmada_em is null),
    'chaves_sem_validade', (select count(*) from public.origens_integracao o
                             where o.modo_autenticacao = 'chave_api' and o.estado = 'ativa' and o.validade_ate is null),
    'confirmados', coalesce((select jsonb_agg(c.item order by c.item) from public.confirmacoes_go_live c), '[]'::jsonb))
    from public.instalacao i;
$$;
revoke execute on function privado.fatos_go_live(boolean) from public, anon, authenticated;

create or replace function public.ler_checklist_go_live(p_permite_demo boolean) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return privado.avaliar_go_live(privado.fatos_go_live(p_permite_demo))
    || jsonb_build_object(
         'confirmacoes', coalesce((select jsonb_agg(jsonb_build_object(
                                     'item', c.item, 'confirmado_em', c.confirmado_em, 'observacao', c.observacao,
                                     'confirmado_por', (select p.nome from public.perfis p where p.id = c.confirmado_por))
                                     order by c.item) from public.confirmacoes_go_live c), '[]'::jsonb),
         'concluido_em', (select i.go_live_concluido_em from public.instalacao i));
end;
$$;

create or replace function public.confirmar_item_go_live(p_item text, p_confirmado boolean, p_observacao text,
                                                         p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ator uuid;
begin
  v_ator := privado.entrar_na_administracao(p_id_correlacao);
  if coalesce(p_item, '') not in ('backup_agendado', 'restauracao_ensaiada', 'dominio_de_email', 'gancho_de_token',
                                  'retencao_revisada', 'login_revisado') then
    raise exception 'item desconhecido' using errcode = '22023';
  end if;
  if coalesce(p_confirmado, false) then
    insert into public.confirmacoes_go_live (item, confirmado_por, confirmado_em, observacao)
    values (p_item, v_ator, now(), privado.texto_opcional(p_observacao, 300))
    on conflict (item) do update
      set confirmado_por = excluded.confirmado_por, confirmado_em = excluded.confirmado_em, observacao = excluded.observacao;
  else
    delete from public.confirmacoes_go_live where item = p_item;
  end if;
  return jsonb_build_object('item', p_item, 'confirmado', coalesce(p_confirmado, false));
end;
$$;

-- Conclui só com todos os itens aprovados (RF-353); a primeira data fica.
create or replace function public.concluir_go_live(p_permite_demo boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_avaliacao jsonb;
  v_concluido timestamptz;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  perform 1 from public.instalacao i where i.id for update;
  v_avaliacao := privado.avaliar_go_live(privado.fatos_go_live(p_permite_demo));
  if not (v_avaliacao ->> 'concluivel')::boolean then
    raise exception 'checklist incompleto' using errcode = '23514';
  end if;
  update public.instalacao set go_live_concluido_em = coalesce(go_live_concluido_em, now())
   where id
  returning go_live_concluido_em into v_concluido;
  return jsonb_build_object('concluido_em', v_concluido);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Canal do Teams por grupo (RF-W10, RF-W16; ADR 0023)
-- ---------------------------------------------------------------------
-- A URL chega cifrada pela aplicação (lib/cifragem.ts, AAD
-- grupos:canal_teams_url_cifrada:<id>); o banco nunca a vê em claro.
create or replace function public.ler_canal_teams_grupo(p_grupo bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.grupos;
begin
  perform privado.entrar_na_administracao(null);
  select * into g from public.grupos x where x.id = p_grupo;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', g.id, 'canal_chat', g.canal_chat, 'definido', g.canal_teams_url_cifrada is not null,
                            'final', g.canal_teams_url_final, 'versao_chave', g.canal_teams_versao_chave,
                            'atualizado_em', g.atualizado_em);
end;
$$;

create or replace function public.definir_canal_teams_grupo(p_grupo bigint, p_atualizado_em timestamptz, p_cifrada bytea,
                                                            p_nonce bytea, p_versao_chave smallint, p_final text,
                                                            p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  g public.grupos;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  -- Etiqueta de 16 bytes mais ao menos 8 de URL; nonce de 12 (ADR 0023).
  if p_cifrada is null or octet_length(p_cifrada) not between 24 and 4096 or octet_length(p_nonce) is distinct from 12
     or coalesce(p_versao_chave, 0) < 1 or coalesce(p_final, '') !~ '^[!-~]{4}$' then
    raise exception 'canal inválido' using errcode = '22023';
  end if;
  select * into g from public.grupos x where x.id = p_grupo for update;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if g.atualizado_em is distinct from p_atualizado_em then
    raise exception 'grupo alterado' using errcode = '40001';
  end if;
  update public.grupos
     set canal_chat = 'teams', canal_teams_url_cifrada = p_cifrada, canal_teams_url_nonce = p_nonce,
         canal_teams_versao_chave = p_versao_chave, canal_teams_url_final = p_final
   where id = p_grupo returning * into g;
  perform privado.registrar_acao_de_pessoas('canal_teams_definido', 'grupos', g.id::text,
                                            jsonb_build_object('versao_chave', p_versao_chave));
  return jsonb_build_object('id', g.id, 'atualizado_em', g.atualizado_em, 'final', g.canal_teams_url_final);
end;
$$;

create or replace function public.remover_canal_teams_grupo(p_grupo bigint, p_atualizado_em timestamptz,
                                                            p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  g public.grupos;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into g from public.grupos x where x.id = p_grupo for update;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if g.atualizado_em is distinct from p_atualizado_em then
    raise exception 'grupo alterado' using errcode = '40001';
  end if;
  update public.grupos
     set canal_chat = case when canal_chat = 'teams' then 'nenhum' else canal_chat end,
         canal_teams_url_cifrada = null, canal_teams_url_nonce = null, canal_teams_versao_chave = null,
         canal_teams_url_final = null
   where id = p_grupo returning * into g;
  perform privado.registrar_acao_de_pessoas('canal_teams_removido', 'grupos', g.id::text, '{}'::jsonb);
  return jsonb_build_object('id', g.id, 'atualizado_em', g.atualizado_em, 'final', null);
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Privilégios
-- ---------------------------------------------------------------------
revoke execute on function privado.rotulo_valido(text, integer) from public, anon, authenticated;

do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.ler_parametros()', 'public.salvar_parametro(text, jsonb, timestamptz, uuid)',
    'public.salvar_fuso_padrao(text, timestamptz, uuid)',
    'public.ler_matriz_prioridade()', 'public.definir_matriz_prioridade(jsonb, text, uuid)',
    'public.ler_estados_e_motivos()', 'public.salvar_rotulo_estado(text, text, text, timestamptz, uuid)',
    'public.salvar_motivo_espera(text, text, boolean, boolean, timestamptz, uuid)',
    'public.salvar_codigo_resolucao(text, timestamptz, text, text, boolean, integer, uuid)',
    'public.salvar_motivo_cancelamento(bigint, timestamptz, text, text, text, boolean, boolean, integer, uuid)',
    'public.ler_categorias_e_servicos()',
    'public.salvar_categoria(bigint, timestamptz, text, text, bigint, boolean, bigint, boolean, uuid)',
    'public.salvar_servico(bigint, timestamptz, text, text, text, bigint, uuid, text, text[], boolean, uuid)',
    'public.ler_checklist_go_live(boolean)', 'public.confirmar_item_go_live(text, boolean, text, uuid)',
    'public.concluir_go_live(boolean, uuid)',
    'public.ler_canal_teams_grupo(bigint)',
    'public.definir_canal_teams_grupo(bigint, timestamptz, bytea, bytea, smallint, text, uuid)',
    'public.remover_canal_teams_grupo(bigint, timestamptz, uuid)']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
