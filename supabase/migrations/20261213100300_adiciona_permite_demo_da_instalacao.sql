-- ---------------------------------------------------------------------
-- 20261213100300_adiciona_permite_demo_da_instalacao.sql
-- Spec 0013 (RF-353, item 5 do checklist de go-live; desvio 4 resolvido):
-- o banco guarda se a instalação permite demonstração, numa coluna que a
-- sessão não grava. O valor espelha FEEDSM_PERMITE_DEMO e é gravado só no
-- provisionamento, pelo papel de serviço ou pelo dono (como
-- instalacao.demo_dedicada, REV-014):
--
--   update public.instalacao set permite_demo = false where id;
--
-- O padrão true falha fechado: até o provisionamento gravar false, o item
-- "demonstracao_bloqueada" fica reprovado e o go-live não conclui.
--
-- Nenhum grant novo: authenticated e anon não leem nem gravam a coluna
-- (o grant de select de public.instalacao é coluna a coluna).
--
-- R10: só coluna nova com padrão. Idempotente.
-- ---------------------------------------------------------------------

alter table public.instalacao add column if not exists permite_demo boolean not null default true;

comment on column public.instalacao.permite_demo is
  'Espelho de FEEDSM_PERMITE_DEMO, gravado só no provisionamento (papel de serviço ou dono). '
  'Fonte do item demonstracao_bloqueada do checklist de go-live (spec 0013).';
