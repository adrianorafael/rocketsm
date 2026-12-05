# Glossário e vocabulário canônico

Este glossário é a fonte única dos nomes usados em documentos, banco de dados, interface e código. O nome técnico (coluna `Técnico`) é o identificador em `snake_case` usado no banco e no código. O rótulo (coluna `Rótulo na interface`) é o texto que a pessoa lê.

## 1. Tipos de registro

| Prefixo | Técnico | Rótulo na interface | Pai | Descrição |
| --- | --- | --- | --- | --- |
| (base) | `tarefa` | Registro | | Tabela base com número, estado, prioridade, grupo, responsável, SLA, auditoria e vínculos. Todo tipo abaixo herda dela. |
| REQ | `requisicao` | Requisição | | Contêiner do carrinho. Não tem workflow próprio: o estado é derivado dos itens. |
| RITM | `item_requisicao` | Item da requisição | REQ | Um item de catálogo pedido, com solicitante, beneficiário e respostas do formulário. |
| SCTASK | `tarefa_catalogo` | Tarefa de atendimento | RITM | Ação de atendimento do item, feita por um grupo ou pessoa. |
| INC | `incidente` | Incidente | | Interrupção ou degradação de um serviço. |
| ITASK | `tarefa_incidente` | Tarefa de incidente | INC | Ação delegada a outro grupo durante o atendimento do incidente. |
| PRB | `problema` | Problema | | Causa de um ou mais incidentes. |
| PTASK | `tarefa_problema` | Tarefa de problema | PRB | Ação de investigação ou correção. |
| CHG | `mudanca` | Mudança | | Adição, alteração ou remoção que pode afetar serviços. |
| CTASK | `tarefa_mudanca` | Tarefa de mudança | CHG | Etapa de planejamento, implementação, teste ou revisão. |
| APR | `aprovacao` | Aprovação | qualquer registro | Decisão de uma pessoa sobre um registro. Entidade própria. |
| KB | `artigo` | Artigo de conhecimento | | Artigo da base de conhecimento. Pode ser marcado como erro conhecido. |

## 2. Estados canônicos (MVP, P-002)

Os estados são fixos por tipo no MVP. O administrador muda rótulos e motivos de espera, não a lista. Detalhes de transições e guardas ficam em `04-workflows/workflows-por-tipo.md`.

| Tipo | Estados (técnico) | Terminais |
| --- | --- | --- |
| REQ (derivado) | `aberta`, `concluida`, `cancelada` | `concluida`, `cancelada` |
| RITM | `aguardando_aprovacao`, `aberto`, `em_atendimento`, `em_espera`, `concluido`, `nao_concluido`, `rejeitado`, `cancelado` | `concluido`, `nao_concluido`, `rejeitado`, `cancelado` |
| SCTASK, ITASK, PTASK, CTASK | `pendente`, `aberta`, `em_atendimento`, `em_espera`, `concluida`, `nao_concluida`, `cancelada` | `concluida`, `nao_concluida`, `cancelada` |
| INC | `novo`, `em_atendimento`, `em_espera`, `resolvido`, `fechado`, `cancelado` | `fechado`, `cancelado` |
| PRB | `novo`, `em_analise`, `causa_identificada`, `erro_conhecido`, `resolvido`, `fechado`, `cancelado` | `fechado`, `cancelado` |
| CHG | `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`, `cancelada` | `fechada`, `cancelada` |
| APR | `pendente`, `aprovada`, `rejeitada`, `cancelada` | `aprovada`, `rejeitada`, `cancelada` |
| KB | `rascunho`, `publicado`, `arquivado` | `arquivado` |

Notas:

- Reabertura de estados terminais (RN-012): RITM `concluido` reabre em até 5 dias úteis pelo solicitante, beneficiário ou agente; RITM `nao_concluido` reabre em até 5 dias úteis pelo coordenador; tarefas `concluida` e `nao_concluida` reabrem pelo coordenador enquanto o pai não for terminal; INC `resolvido` volta a `em_atendimento` (não é terminal). CHG, APR, KB e os estados `fechado`, `fechada`, `cancelado`, `cancelada` e `rejeitado` nunca reabrem: resposta a registro fechado cria registro novo vinculado (RN-011).

- `pendente` numa tarefa significa que ela aguarda a conclusão de uma predecessora (sequência do modelo de tarefas). Não conta SLA.
- `resolvido` no incidente conta prazo de confirmação; vai a `fechado` automaticamente depois do prazo configurado (padrão 3 dias úteis) ou quando o solicitante confirma.
- O resultado da mudança é um campo à parte (`resultado`: `sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`), preenchido em `em_revisao`.
- Motivos de espera (`motivo_espera`): `aguardando_usuario`, `aguardando_fornecedor`, `aguardando_mudanca`, `aguardando_aprovacao`, `outro`. Configuráveis quanto ao rótulo e à pausa de SLA.

## 3. Papéis de fábrica (P-013)

| Técnico | Rótulo | Resumo |
| --- | --- | --- |
| `solicitante` | Solicitante | Usa o portal, abre e acompanha os próprios registros e os de que é beneficiário, aprova quando designado. Todo usuário tem este papel. |
| `agente` | Agente | Atende registros dos grupos de que faz parte. Vê e escreve notas privadas. |
| `coordenador` | Coordenador de grupo | Agente que distribui o trabalho do grupo, ajusta prioridade e escala. |
| `gestor_de_mudancas` | Gestor de mudanças | Avalia, aprova e agenda mudanças; conduz o comitê de mudanças. |
| `administrador` | Administrador | Configura a instalação: usuários, grupos, catálogo, portais, SLA, integrações, marca. |
| `auditor` | Auditor | Leitura de registros e da trilha de auditoria, sem alterar nada. |

Aprovador não é papel: é quem foi designado numa aprovação. Conta de integração não é usuário: é uma `origem_integracao` com token próprio.

## 4. Termos do domínio

| Termo | Definição |
| --- | --- |
| Acordo de nível de serviço (SLA) | Compromisso de prazo para resposta ou resolução, por tipo, prioridade e nível. No FeedSM, cada definição de SLA gera um relógio por registro. |
| Beneficiário | Pessoa para quem o item é pedido. Pode ser diferente do solicitante. Ex.: a gestora pede acesso ao ERP para três pessoas do time. |
| Calendário de expediente | Dias e horários em que o relógio de SLA corre, com feriados. |
| Carrinho | Lista de itens de catálogo escolhidos antes de submeter. Ao submeter, vira uma REQ com um RITM por item. |
| Catálogo | Conjunto de itens de serviço oferecidos num portal, organizados por categoria. |
| Comitê de mudanças (CAB) | Grupo que avalia mudanças normais. Termo em inglês: Change Advisory Board. |
| Coordenador | Ver papéis. |
| Erro conhecido | Problema com causa e solução de contorno documentadas, publicadas como artigo. |
| Escalonamento | Ação automática ou manual quando um SLA se aproxima do vencimento ou vence: notificar, reatribuir, subir prioridade. |
| Feed | Linha do tempo pessoal com atualizações dos registros em que a pessoa está envolvida (D-011). Respeita a visibilidade: o solicitante nunca vê nota privada no feed. |
| Fila | Lista de registros atribuídos a um grupo ou a uma pessoa, ordenada por prioridade e prazo. |
| Grupo de atendimento | Time que recebe e atende registros. Ex.: "Service Desk N1", "Infraestrutura", "Acessos e Identidade". |
| Impacto | Quanto o problema afeta o negócio: `alto`, `medio`, `baixo`. |
| Item de catálogo | Serviço que pode ser pedido, com formulário de variáveis, SLA, grupo padrão e modelo de tarefas. |
| Kanban | Visão em colunas derivadas dos estados do workflow, por equipe, tipo ou pai. |
| Modelo de tarefas | Lista de tarefas que um item de catálogo cria ao ser pedido, em sequência ou em paralelo. |
| Modo demonstração | Lote de dados fictícios carregável e removível para apresentações (D-009, P-008). |
| MTTR | Tempo médio de resolução. |
| Mudança emergencial | Mudança que precisa ser feita antes do próximo comitê para restaurar serviço; aprovação reduzida e revisão obrigatória. |
| Mudança normal | Mudança avaliada e aprovada pelo comitê. |
| Mudança padrão | Mudança pré-aprovada, de baixo risco, feita a partir de um modelo. |
| Nota privada | Comentário visível só para agentes com acesso ao registro. Nunca sai por e-mail, webhook ou feed do solicitante. |
| Nota pública | Comentário que faz parte da conversa com o solicitante e o beneficiário. Gera notificação. |
| Portal de serviços | Site de autoatendimento com catálogo, base de conhecimento e acompanhamento. Uma instalação pode ter vários (D-010). |
| Prioridade | Resultado da matriz impacto x urgência: `P1` (crítica), `P2` (alta), `P3` (média), `P4` (baixa). |
| Registro | Qualquer instância da tabela base (REQ, RITM, tarefa, INC, PRB, CHG). |
| Solicitante | Quem abre o registro. |
| Urgência | Quão rápido o negócio precisa da solução: `alta`, `media`, `baixa`. |
| Variável | Campo do formulário dinâmico de um item de catálogo. |
| Vínculo | Relação entre registros: `causado_por` (a origem é causada pelo destino: INC causado por PRB, que é o vínculo de vários incidentes a um problema, e INC causado por CHG), `resolve` (CHG resolve PRB), `duplicado_de`, `relacionado`, `pai_filho` (incidente grave e incidentes filhos). Tabela `vinculos_tarefas`. A hierarquia REQ, RITM e SCTASK e a de cada tarefa com seu pai usam `tarefas.pai_id`, não vínculo. |
