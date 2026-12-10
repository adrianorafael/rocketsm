-- ---------------------------------------------------------------------
-- 20261210100100_protege_leitura_de_artigos.sql
-- Spec 0010 (RF-K05, RF-K06, RN-722, RN-724; R-006): quem lê qual artigo,
-- e quais colunas.
--
--   1. artigos_select recriada: o leitor de portal lê só o publicado em
--      portal ou público, ligado a um portal que ele alcança; o atendente
--      lê todo publicado (inclusive interno) e os bastidores pelo grupo da
--      categoria (RF-327); administrador e auditor leem tudo. Antes, só o
--      autor lia o rascunho.
--   2. Leitura por coluna para a sessão: problema_id, autor_id e as
--      colunas de bastidor saem do grant de tabela (RN-724: o leitor do
--      portal não vê o PRB nem quem escreveu). O atendente lê esses dados
--      pela RPC ler_artigo (definer), em 20261210100200.
--   3. O visitante anônimo ganha as colunas novas de leitura; a política
--      anônima (publicado, público e num portal público e ativo) não muda.
--
-- Migração própria para a Prova 12 (qa/banco/provar-regressao.sh): com o
-- filtro de visibilidade sabotado aqui, o artigo interno vaza para a
-- solicitante e falham exatamente as verificações KB que provam o
-- contrário.
--
-- R10: nenhum código da versão anterior lê artigos (o portal e a base
-- interna não têm tela); a política e os grants são recriados.
-- Idempotente.
-- ---------------------------------------------------------------------

drop policy if exists artigos_select on public.artigos;
create policy artigos_select on public.artigos
  for select to authenticated
  using (
    (estado = 'publicado' and visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(id))
    or privado.pode_ler_artigo_interno(id)
  );

revoke select on public.artigos from authenticated;
grant select (id, numero, slug, titulo, resumo, corpo, palavras_chave, categoria_id, servico_id, estado,
              visibilidade, erro_conhecido, sintomas, causa, contorno, publicado_em, revisado_em,
              versao, versao_publicada, arquivado_em, criado_em, atualizado_em, busca, busca_texto)
  on public.artigos to authenticated;

grant select (id, numero, slug, titulo, resumo, corpo, palavras_chave, categoria_id, servico_id, estado,
              visibilidade, erro_conhecido, sintomas, causa, contorno, publicado_em, revisado_em, busca_texto)
  on public.artigos to anon;
