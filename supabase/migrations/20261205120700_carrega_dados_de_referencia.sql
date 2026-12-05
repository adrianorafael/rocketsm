-- ---------------------------------------------------------------------
-- 20261205120700_carrega_dados_de_referencia.sql
-- Dados de referência idempotentes (P-025).
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seção 25, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 25. Dados de referência (idempotentes)
-- ---------------------------------------------------------------------
insert into public.estados_por_tipo (tipo, estado, rotulo, terminal, ordem) values
  ('requisicao', 'aberta', 'Aberta', false, 1),
  ('requisicao', 'concluida', 'Concluída', true, 2),
  ('requisicao', 'cancelada', 'Cancelada', true, 3),
  ('item_requisicao', 'aguardando_aprovacao', 'Aguardando aprovação', false, 1),
  ('item_requisicao', 'aberto', 'Aberto', false, 2),
  ('item_requisicao', 'em_atendimento', 'Em atendimento', false, 3),
  ('item_requisicao', 'em_espera', 'Em espera', false, 4),
  ('item_requisicao', 'concluido', 'Concluído', true, 5),
  ('item_requisicao', 'nao_concluido', 'Não concluído', true, 6),
  ('item_requisicao', 'rejeitado', 'Rejeitado', true, 7),
  ('item_requisicao', 'cancelado', 'Cancelado', true, 8),
  ('incidente', 'novo', 'Novo', false, 1),
  ('incidente', 'em_atendimento', 'Em atendimento', false, 2),
  ('incidente', 'em_espera', 'Em espera', false, 3),
  ('incidente', 'resolvido', 'Resolvido', false, 4),
  ('incidente', 'fechado', 'Fechado', true, 5),
  ('incidente', 'cancelado', 'Cancelado', true, 6),
  ('problema', 'novo', 'Novo', false, 1),
  ('problema', 'em_analise', 'Em análise', false, 2),
  ('problema', 'causa_identificada', 'Causa identificada', false, 3),
  ('problema', 'erro_conhecido', 'Erro conhecido', false, 4),
  ('problema', 'resolvido', 'Resolvido', false, 5),
  ('problema', 'fechado', 'Fechado', true, 6),
  ('problema', 'cancelado', 'Cancelado', true, 7),
  ('mudanca', 'rascunho', 'Rascunho', false, 1),
  ('mudanca', 'avaliacao', 'Avaliação', false, 2),
  ('mudanca', 'aguardando_aprovacao', 'Aguardando aprovação', false, 3),
  ('mudanca', 'agendada', 'Agendada', false, 4),
  ('mudanca', 'em_implementacao', 'Em implementação', false, 5),
  ('mudanca', 'em_revisao', 'Em revisão', false, 6),
  ('mudanca', 'fechada', 'Fechada', true, 7),
  ('mudanca', 'cancelada', 'Cancelada', true, 8)
on conflict (tipo, estado) do nothing;

-- Os quatro tipos de tarefa compartilham a mesma lista.
insert into public.estados_por_tipo (tipo, estado, rotulo, terminal, ordem)
select t.tipo, e.estado, e.rotulo, e.terminal, e.ordem
from (values ('tarefa_catalogo'), ('tarefa_incidente'), ('tarefa_problema'), ('tarefa_mudanca')) as t (tipo)
cross join (values
  ('pendente', 'Pendente', false, 1),
  ('aberta', 'Aberta', false, 2),
  ('em_atendimento', 'Em atendimento', false, 3),
  ('em_espera', 'Em espera', false, 4),
  ('concluida', 'Concluída', true, 5),
  ('nao_concluida', 'Não concluída', true, 6),
  ('cancelada', 'Cancelada', true, 7)
) as e (estado, rotulo, terminal, ordem)
on conflict (tipo, estado) do nothing;

insert into public.motivos_espera (codigo, rotulo, pausa_sla) values
  ('aguardando_usuario', 'Aguardando usuário', true),
  ('aguardando_fornecedor', 'Aguardando fornecedor', false),  -- RN-314: fornecedor não pausa
  ('aguardando_mudanca', 'Aguardando mudança', true),
  ('aguardando_aprovacao', 'Aguardando aprovação', true),
  ('outro', 'Outro', false)
on conflict (codigo) do nothing;

insert into public.matriz_prioridade (impacto, urgencia, prioridade) values
  ('alto', 'alta', 'P1'), ('alto', 'media', 'P2'), ('alto', 'baixa', 'P3'),
  ('medio', 'alta', 'P2'), ('medio', 'media', 'P3'), ('medio', 'baixa', 'P4'),
  ('baixo', 'alta', 'P3'), ('baixo', 'media', 'P4'), ('baixo', 'baixa', 'P4')
on conflict (impacto, urgencia) do nothing;

insert into public.codigos_resolucao (codigo, tipo, rotulo, de_sistema, ordem) values
  ('resolvido_definitivo', 'incidente', 'Resolvido com solução definitiva', false, 1),
  ('solucao_contorno', 'incidente', 'Resolvido com solução de contorno', false, 2),
  ('resolvido_pelo_usuario', 'incidente', 'Resolvido pelo próprio usuário', false, 3),
  ('sem_retorno_do_usuario', 'incidente', 'Encerrado por falta de retorno', true, 4),
  ('nao_reproduzido', 'incidente', 'Não foi possível reproduzir', false, 5),
  ('resolvido_pela_origem', 'incidente', 'Resolvido automaticamente pelo monitoramento', true, 6),
  ('duplicado', 'incidente', 'Duplicado', true, 7)
on conflict (codigo) do nothing;

insert into public.motivos_cancelamento (tipo, rotulo, uso, exige_texto, ordem)
select t.tipo, m.rotulo, m.uso, m.exige_texto, m.ordem
from (values ('requisicao'), ('item_requisicao'), ('incidente')) as t (tipo)
cross join (values ('Não preciso mais', 'solicitante', false, 1),
                   ('Pedi errado', 'solicitante', false, 2),
                   ('Aberto em duplicidade', 'agente', false, 3),
                   ('Outro', 'ambos', true, 9)) as m (rotulo, uso, exige_texto, ordem)
on conflict do nothing;

insert into public.parametros (chave, valor, descricao) values
  ('incidente_dias_confirmacao', '3', 'Dias úteis em "resolvido" antes de fechar sozinho'),
  ('carrinho_validade_dias', '30', 'RF-344: carrinho sem atividade é esvaziado depois deste prazo'),
  ('nota_janela_edicao_minutos', '15', 'RF-344, RN-364, RN-371: janela de edição e exclusão lógica da nota pelo autor'),
  ('anexo_tamanho_maximo_mb', '25', 'P-015'),
  ('anexo_tipos_permitidos', '["application/pdf","image/png","image/jpeg","text/plain","text/csv","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]', 'P-015'),
  ('itens_por_pagina', '25', 'Paginação padrão das listas')
on conflict (chave) do nothing;
-- Linha única da instalação. O nome real é preenchido pelo primeiro
-- administrador em /administracao/marca; o checklist de go-live confere.
insert into public.instalacao (id, nome_empresa) values (true, 'Empresa não configurada')
on conflict (id) do nothing;
