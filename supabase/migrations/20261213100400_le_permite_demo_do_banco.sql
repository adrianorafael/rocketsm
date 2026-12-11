-- ---------------------------------------------------------------------
-- 20261213100400_le_permite_demo_do_banco.sql
-- Spec 0013 (RF-353; desvio 4 resolvido): o checklist de go-live lê
-- "permite demonstração" de public.instalacao.permite_demo
-- (20261213100300), não do parâmetro de quem chama. Antes, um
-- administrador pela Data API chamava public.concluir_go_live(false) e
-- passava pelo item "demonstracao_bloqueada" numa instalação que permite
-- demonstração.
--
-- O parâmetro p_permite_demo fica na assinatura de privado.fatos_go_live,
-- public.ler_checklist_go_live e public.concluir_go_live (R10: o código da
-- 0.12.0 ainda o manda), mas não tem efeito.
--
-- Migração própria para a Prova 16 (qa/banco/provar-regressao.sh): sem
-- ela, o parâmetro volta a valer e falha exatamente a CFG12.
--
-- R10: só a função privada recriada, mesma assinatura. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.fatos_go_live(p_permite_demo boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  -- p_permite_demo é ignorado de propósito: a fonte é a coluna.
  select jsonb_build_object(
    'nome_configurado', btrim(i.nome_empresa) <> 'Empresa não configurada',
    'bootstrap_concluido', i.bootstrap_concluido_em is not null,
    'administradores_ativos', (select count(distinct p.id) from public.perfis p
                                 join public.papeis_usuario u on u.usuario_id = p.id and u.papel = 'administrador'
                                where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null),
    'mfa_administradores', 'administrador' = any (i.mfa_obrigatorio_papeis),
    'permite_demo', coalesce(i.permite_demo, true),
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
