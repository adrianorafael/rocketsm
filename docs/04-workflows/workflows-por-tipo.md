# Workflows por tipo de registro

Este documento descreve, para cada tipo de registro do FeedSM, o ciclo de vida completo: diagrama de estados, tabela de transições (de, para, quem pode, guarda, ação automática e efeito no SLA) e o mapeamento dos estados para as colunas do kanban. Os estados são exatamente os canônicos do [glossário](../00-controle/glossario.md), fixos no MVP; o administrador muda apenas rótulos e motivos de espera (P-002, RN-043). Workflow configurável pelo administrador (estados e transições próprios) fica para a fase 3. Este documento não cria regras novas: cada guarda e ação cita a regra de negócio que a define, nos documentos de `03-regras-de-negocio/`.

Convenções:

- "Sistema" é uma ação automática fixa do workflow, registrada na auditoria com o nome da regra (RN-003).
- "Agente do grupo" é agente membro do grupo atribuído ao registro; "coordenador" é o coordenador desse grupo.
- Toda transição é validada no servidor com controle de versão otimista (RN-018), seja pela tela, pelo kanban, pela API ou pelo chat.
- Efeitos no SLA conforme [prioridade-sla-escalonamento.md](../03-regras-de-negocio/prioridade-sla-escalonamento.md): "resposta para" (RN-312), "resolução para" (RN-313), "pausa conforme motivo" (RN-314), "retoma" (RN-315, RN-316).
- As colunas do kanban são proposta inicial, a validar na pesquisa de linguagem e de UX da Fase 3 (regra R17 da skill de desenvolvimento). As regras de comportamento do quadro (colunas normalizadas, janelas de terminais, WIP, arrasto, tempo real) estão em RN-700 a RN-716.

## 1. Requisição (REQ): estado derivado

A REQ não tem transições manuais (RN-100). O estado é recalculado a cada mudança de estado de um RITM (RN-101, RN-102).

```mermaid
stateDiagram-v2
    [*] --> aberta : submissao do carrinho
    aberta --> concluida : todos os RITM terminais e ao menos um concluido ou nao concluido
    aberta --> cancelada : todos os RITM rejeitados ou cancelados
    concluida --> aberta : RITM reaberto
    cancelada --> [*]
    concluida --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `aberta` | Sistema, na submissão | Carrinho com ao menos uma linha válida (RN-080) | Cria RITM, APR e SCTASK da primeira etapa | Não se aplica: REQ não tem relógio (RN-309) |
| `aberta` | `concluida` | Sistema | Nenhum RITM não terminal e ao menos um `concluido` ou `nao_concluido` (RN-101) | Notifica o solicitante com o resumo (RN-102) | Não se aplica |
| `aberta` | `cancelada` | Sistema | Todos os RITM em `rejeitado` ou `cancelado` (RN-101) | Notifica o solicitante | Não se aplica |
| `concluida` | `aberta` | Sistema | Um RITM foi reaberto (RN-012, RN-122) | Registra auditoria | Não se aplica |

`cancelada` é final: RITM `rejeitado` ou `cancelado` não reabre. A tabela-verdade das 15 combinações de estados terminais está em RN-101.

**Kanban:** a REQ não aparece no kanban; os cartões são os RITM, com a visão "por pai" agrupando-os pela REQ.

## 2. Item da requisição (RITM)

```mermaid
stateDiagram-v2
    [*] --> aguardando_aprovacao : item com aprovacao
    [*] --> aberto : item sem aprovacao
    aguardando_aprovacao --> aberto : aprovacoes concedidas
    aguardando_aprovacao --> rejeitado : aprovacao rejeitada
    aguardando_aprovacao --> cancelado : cancelamento
    aberto --> em_atendimento : primeira tarefa iniciada ou agente assume
    aberto --> em_espera : espera com motivo
    em_atendimento --> em_espera : espera com motivo
    em_espera --> em_atendimento : retomada
    aberto --> concluido : tarefas obrigatorias concluidas
    em_atendimento --> concluido : tarefas obrigatorias concluidas
    em_espera --> concluido : tarefas obrigatorias concluidas
    aberto --> nao_concluido : tarefa obrigatoria nao concluida
    em_atendimento --> nao_concluido : tarefa obrigatoria nao concluida
    em_espera --> nao_concluido : tarefa obrigatoria nao concluida
    aberto --> cancelado : cancelamento
    em_atendimento --> cancelado : cancelamento
    em_espera --> cancelado : cancelamento
    concluido --> em_atendimento : reabertura em ate 5 dias uteis
    nao_concluido --> em_atendimento : reabertura pelo coordenador
    rejeitado --> [*]
    cancelado --> [*]
    concluido --> [*]
    nao_concluido --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `aguardando_aprovacao` | Sistema, na submissão | Item com regras de aprovação (RN-103) | Cria APR do primeiro nível | Relógios não começam (RN-311) |
| (início) | `aberto` | Sistema, na submissão | Item sem aprovação (RN-106) | Cria SCTASK pelo modelo (RN-107) | Resposta e resolução começam |
| `aguardando_aprovacao` | `aberto` | Sistema | Conjunto de APR aprovado (RN-104, RN-405) | Cria SCTASK pelo modelo da versão da submissão (RN-097) | Resposta e resolução começam |
| `aguardando_aprovacao` | `rejeitado` | Sistema | Conjunto de APR rejeitado (RN-105) | Nota pública com o motivo; APR pendentes canceladas | Não se aplica: relógio não começou |
| `aguardando_aprovacao` | `cancelado` | Solicitante; agente do grupo; coordenador | Motivo obrigatório (RN-118) | APR pendentes canceladas (RN-120) | Não se aplica |
| `aberto` | `em_atendimento` | Sistema (primeira SCTASK em `em_atendimento`); agente do grupo ao assumir | Grupo preenchido (RN-005) | Nenhuma | Resposta para |
| `aberto` ou `em_atendimento` | `em_espera` | Agente do grupo | `motivo_espera` obrigatório (RN-110) | Nenhuma; tarefas não mudam | Resolução pausa conforme motivo |
| `em_espera` | `em_atendimento` | Agente do grupo; sistema, ao receber nota pública do solicitante com `aguardando_usuario` (RN-315) | Nenhuma | Notifica o responsável | Resolução retoma |
| `aberto`, `em_atendimento` ou `em_espera` | `concluido` | Sistema, quando a última SCTASK fica terminal; agente do grupo, se não há SCTASK obrigatória não terminal (RN-111, RN-117) | Nenhuma obrigatória em `nao_concluida`; o sistema só conclui se ao menos uma tarefa terminou `concluida` (RN-111) | Nota pública de conclusão; derivação da REQ; notifica solicitante e beneficiário | Resolução para |
| `aberto`, `em_atendimento` ou `em_espera` | `nao_concluido` | Sistema (RN-111, RN-113); agente do grupo em RITM sem tarefas, com motivo (RN-117) | Ao menos uma obrigatória `nao_concluida` e todas terminais | Derivação da REQ; notifica | Resolução para |
| `aberto`, `em_atendimento` ou `em_espera` | `cancelado` | Solicitante só em `aberto` sem SCTASK em atendimento; agente do grupo e coordenador em qualquer um (RN-118) | Motivo obrigatório | Cancela SCTASK não terminais e APR pendentes (RN-120); derivação da REQ | Relógios marcados "Cancelado" |
| `concluido` | `em_atendimento` | Solicitante ou beneficiário ("Informar que não foi atendido"); agente do grupo | Até 5 dias úteis da conclusão; nota obrigatória (RN-012, RN-122) | REQ volta a `aberta`; `reaberturas` + 1 | Resolução retoma de onde parou |
| `nao_concluido` | `em_atendimento` | Coordenador | Até 5 dias úteis (RN-012) | REQ volta a `aberta` | Resolução retoma |

**Kanban do RITM:**

| Coluna | Estados |
| --- | --- |
| Aguardando aprovação | `aguardando_aprovacao` |
| Novo | `aberto` |
| Em atendimento | `em_atendimento` |
| Em espera | `em_espera` (cartão mostra o motivo) |
| Concluído | `concluido`, `nao_concluido` (selo distinto), últimos 7 dias (RN-704) |
| Encerrado sem atendimento | `rejeitado`, `cancelado` (coluna oculta por padrão) |

Arrastar para "Aguardando aprovação" e para fora dela não é permitido (transições do sistema). Arrastar para "Concluído" só é aceito nos casos da tabela; caso contrário, o cartão volta e mostra a mensagem da guarda.

## 3. Tarefas (SCTASK, ITASK, PTASK, CTASK)

As quatro tarefas compartilham o mesmo workflow. Diferenças: `pendente` só é usado por SCTASK (etapas do modelo, RN-108) e por CTASK (fases, RN-276); ITASK e PTASK nascem sempre `aberta` (RN-159, RN-211).

```mermaid
stateDiagram-v2
    [*] --> pendente : etapa ou fase futura
    [*] --> aberta : etapa ou fase em curso
    pendente --> aberta : predecessoras concluidas
    pendente --> cancelada : cascata ou etapa anterior nao concluida
    aberta --> em_atendimento : agente assume
    em_atendimento --> em_espera : espera com motivo
    em_espera --> em_atendimento : retomada
    aberta --> concluida : conclusao com nota
    em_atendimento --> concluida : conclusao com nota
    em_espera --> concluida : conclusao com nota
    aberta --> nao_concluida : encerramento com motivo
    em_atendimento --> nao_concluida : encerramento com motivo
    em_espera --> nao_concluida : encerramento com motivo
    aberta --> cancelada : cancelamento
    em_atendimento --> cancelada : cancelamento
    em_espera --> cancelada : cancelamento
    concluida --> em_atendimento : reabertura pelo coordenador
    nao_concluida --> em_atendimento : reabertura pelo coordenador
    concluida --> [*]
    nao_concluida --> [*]
    cancelada --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `pendente` | Sistema | SCTASK de etapa futura (RN-107, RN-108); CTASK de fase futura (RN-276) | Nenhuma | Sem relógio (RN-329) |
| (início) | `aberta` | Sistema (modelo); agente que cria a tarefa manual (RN-116, RN-159, RN-211) | Pai em estado que aceita tarefa | Notifica o grupo da tarefa | Relógio da tarefa começa, se houver definição (RN-303) |
| `pendente` | `aberta` | Sistema | Obrigatórias da etapa anterior terminais e nenhuma `nao_concluida` (RN-108); CHG entrou no estado da fase (RN-276) | Notifica o grupo | Relógio começa |
| `pendente` | `cancelada` | Sistema; agente do grupo do pai | Obrigatória anterior `nao_concluida` (RN-113); pai cancelado (RN-120); mudança revertida (RN-283) | Registra o motivo | Não se aplica |
| `aberta` | `em_atendimento` | Agente do grupo da tarefa ao assumir | Nenhuma | SCTASK: pode levar o RITM a `em_atendimento` (RN-109) | Nenhum (tarefa não tem relógio de resposta) |
| `em_atendimento` | `em_espera` | Agente do grupo da tarefa | `motivo_espera` obrigatório | SCTASK com `aguardando_usuario`: oferece nota pública no RITM (RN-110) | Pausa conforme motivo |
| `em_espera` | `em_atendimento` | Agente do grupo da tarefa | Nenhuma | Nenhuma | Retoma |
| `aberta`, `em_atendimento` ou `em_espera` | `concluida` | Agente do grupo da tarefa | Nota de conclusão obrigatória (RN-114) | Abre a próxima etapa (RN-108); pode concluir o RITM (RN-111) | Resolução para |
| `aberta`, `em_atendimento` ou `em_espera` | `nao_concluida` | Agente do grupo da tarefa | Motivo obrigatório (RN-113) | Se obrigatória: cancela pendentes seguintes, notifica o coordenador do pai | Resolução para |
| `aberta`, `em_atendimento` ou `em_espera` | `cancelada` | Agente do grupo da tarefa; agente do grupo do pai; sistema em cascata (RN-120, RN-160, RN-212, RN-277) | Motivo obrigatório | Notifica o grupo da tarefa | Relógio "Cancelado" |
| `concluida` ou `nao_concluida` | `em_atendimento` | Coordenador do grupo da tarefa | Pai não terminal (RN-012, RN-123) | Tarefas canceladas por ela não voltam | Resolução retoma |

**Kanban das tarefas:**

| Coluna | Estados |
| --- | --- |
| Pendente | `pendente` (coluna oculta por padrão, cartão sem ação) |
| Novo | `aberta` |
| Em atendimento | `em_atendimento` |
| Em espera | `em_espera` |
| Concluído | `concluida`, `nao_concluida` (selo distinto), últimos 7 dias (RN-704) |
| Cancelado | `cancelada` (oculta por padrão) |

A visão "por pai" agrupa as tarefas pelo RITM, INC, PRB ou CHG; para o agente com acesso só à SCTASK, o pai mostra só o que RN-115 permite.

## 4. Incidente (INC)

```mermaid
stateDiagram-v2
    [*] --> novo
    novo --> em_atendimento : agente assume
    novo --> em_espera : espera com motivo
    em_atendimento --> em_espera : espera com motivo
    em_espera --> em_atendimento : retomada ou resposta do solicitante
    novo --> resolvido : resolucao no primeiro contato
    em_atendimento --> resolvido : resolucao com codigo e solucao
    em_espera --> resolvido : resolucao com codigo e solucao
    resolvido --> em_atendimento : nao foi resolvido
    resolvido --> fechado : confirmacao ou prazo de 3 dias uteis
    novo --> fechado : marcado como duplicado
    em_atendimento --> fechado : marcado como duplicado
    em_espera --> fechado : marcado como duplicado
    novo --> cancelado : cancelamento
    em_atendimento --> cancelado : cancelamento
    em_espera --> cancelado : cancelamento
    fechado --> [*]
    cancelado --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `novo` | Solicitante (portal, e-mail); agente; integração (RN-150) | Campos da base (RN-005); deduplicação de alerta (RN-180) | Grupo inicial (RN-157); confirmação ao solicitante; incidente grave se P1 (RN-175) | Resposta e resolução começam |
| `novo` | `em_atendimento` | Agente do grupo ao assumir | Grupo preenchido (RN-005) | Nenhuma | Resposta para |
| `novo` ou `em_atendimento` | `em_espera` | Agente do grupo | `motivo_espera`; com `aguardando_mudanca`, vínculo com a CHG (RN-158) | Lembretes de `aguardando_usuario` (RN-158) | Resolução pausa conforme motivo |
| `em_espera` | `em_atendimento` | Agente do grupo; sistema, ao receber nota pública do solicitante (RN-315) | Nenhuma | Notifica o responsável | Resolução retoma |
| `novo`, `em_atendimento` ou `em_espera` | `resolvido` | Agente do grupo e coordenador (RN-164); sistema por auto-resolução (RN-181) ou por resolução do pai (RN-025) | Código, solução e categoria (RN-162); sem ITASK aberta (RN-160); grave exige PRB ou justificativa (RN-177); `solucao_contorno` exige PRB | Nota pública da solução; e-mail com "Confirmar solução" e "Não foi resolvido" | Resolução para; prazo de fechamento começa |
| `resolvido` | `em_atendimento` | Solicitante ("Não foi resolvido", com motivo); agente do grupo; sistema por novo alerta da mesma chave dentro da janela de reincidência (RN-180, RN-572) | Antes do fechamento (RN-166) | `reaberturas` + 1; aviso ao coordenador na 2ª (RN-167) | Resolução retoma de onde parou |
| `resolvido` | `fechado` | Solicitante ("Confirmar solução"); sistema após 3 dias úteis (RN-165, RN-170) | Nenhuma | Lembrete 1 dia útil antes | Não se aplica (já parado) |
| `novo`, `em_atendimento` ou `em_espera` | `fechado` | Agente ao marcar duplicado (RN-024) | Original do mesmo tipo e não terminal | Código `duplicado`; nota pública ao solicitante; cancela ITASK | Resolução para |
| `novo`, `em_atendimento` ou `em_espera` | `cancelado` | Agente do grupo; solicitante (RN-161) | Motivo obrigatório | Cancela ITASK abertas | Relógios "Cancelado" |

INC em `fechado` ou `cancelado` não reabre por nenhum canal: resposta por portal ou e-mail e alerta reincidente fora da janela criam um INC novo com vínculo `relacionado` ao anterior (RN-011, RN-572).

**Kanban do INC:**

| Coluna | Estados |
| --- | --- |
| Novo | `novo` |
| Em atendimento | `em_atendimento` |
| Em espera | `em_espera` |
| Resolvido | `resolvido` (cartão mostra a data do fechamento automático) |
| Concluído | `fechado`, últimos 7 dias (RN-704) |
| Cancelado | `cancelado` (oculta por padrão) |

## 5. Problema (PRB)

```mermaid
stateDiagram-v2
    [*] --> novo
    novo --> em_analise : agente assume
    em_analise --> causa_identificada : causa raiz registrada
    causa_identificada --> em_analise : revisar causa
    causa_identificada --> erro_conhecido : contorno e artigo publicado
    causa_identificada --> resolvido : solucao definitiva
    erro_conhecido --> resolvido : solucao definitiva
    resolvido --> em_analise : recorrencia
    resolvido --> fechado : fim da observacao
    novo --> cancelado : cancelamento
    em_analise --> cancelado : cancelamento
    causa_identificada --> cancelado : cancelamento
    erro_conhecido --> cancelado : cancelamento
    novo --> fechado : marcado como duplicado
    em_analise --> fechado : marcado como duplicado
    causa_identificada --> fechado : marcado como duplicado
    erro_conhecido --> fechado : marcado como duplicado
    fechado --> [*]
    cancelado --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `novo` | Agente; coordenador (RN-200, RN-201) | Campos da base | Vincula o INC de origem, se houver | Resposta começa (RN-303) |
| `novo` | `em_analise` | Agente do grupo | Serviço principal (RN-202) | Nenhuma | Resposta para (RN-204) |
| `em_analise` | `causa_identificada` | Agente do grupo | Causa raiz com 30 caracteres (RN-205) | Nota privada nos INC vinculados | Não se aplica: PRB sem SLA de resolução |
| `causa_identificada` | `em_analise` | Agente do grupo | Nota privada com motivo | Nenhuma | Não se aplica |
| `causa_identificada` | `erro_conhecido` | Coordenador | Causa, contorno e KB publicado marcado como erro conhecido (RN-207) | Contorno visível nos INC vinculados (RN-206) | Não se aplica |
| `causa_identificada` ou `erro_conhecido` | `resolvido` | Agente do grupo | Solução definitiva e CHG `resolve` fechada com sucesso ou justificativa (RN-213); sem PTASK aberta (RN-212) | Propõe resolver INC vinculados (RN-215); marca o artigo como corrigido (RN-218) | Não se aplica |
| `resolvido` | `em_analise` | Coordenador | Nota privada de motivo (RN-219) | `reaberturas` + 1 | Não se aplica |
| `resolvido` | `fechado` | Coordenador | Fim da observação de 10 dias úteis ou justificativa (RN-217) | Nenhuma | Não se aplica |
| `novo`, `em_analise`, `causa_identificada` ou `erro_conhecido` | `cancelado` | Coordenador (RN-220) | Motivo | Cancela PTASK abertas; nota privada nos INC | Relógio de resposta "Cancelado", se em curso |
| `novo`, `em_analise`, `causa_identificada` ou `erro_conhecido` | `fechado` | Coordenador ao marcar duplicado (RN-024, RN-220) | Original não terminal | Código `duplicado`; INC passam ao original | Relógio de resposta para |

**Kanban do PRB:**

| Coluna | Estados |
| --- | --- |
| Novo | `novo` |
| Em análise | `em_analise`, `causa_identificada` (selo "Causa identificada") |
| Erro conhecido | `erro_conhecido` |
| Resolvido | `resolvido` (cartão mostra os dias de observação restantes) |
| Concluído | `fechado`, últimos 30 dias (RN-704) |
| Cancelado | `cancelado` (oculta por padrão) |

## 6. Mudança (CHG)

Os três tipos usam os mesmos estados canônicos; padrão e emergencial pulam estados do fluxo normal, sem acrescentar nenhum (RN-250). CHG não tem SLA: o compromisso é a janela planejada (RN-255, RN-303). Por isso as tabelas abaixo têm a coluna "Efeito na janela" e mantêm "Efeito no SLA" como "não se aplica".

### 6.1 Mudança padrão

```mermaid
stateDiagram-v2
    [*] --> rascunho : criada a partir de modelo ativo
    rascunho --> agendada : janela escolhida
    agendada --> em_implementacao : inicio dentro da janela
    em_implementacao --> em_revisao : concluir ou reverter
    em_revisao --> fechada : resultado registrado
    rascunho --> cancelada : descartar
    agendada --> cancelada : cancelamento
    fechada --> [*]
    cancelada --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito na janela | Efeito no SLA |
| --- | --- | --- | --- | --- | --- | --- |
| (início) | `rascunho` | Agente | Modelo ativo, não suspenso (RN-252, RN-254) | Copia planos, risco `baixo` e CTASK do modelo | Não se aplica | Não se aplica (RN-303) |
| `rascunho` | `agendada` | Responsável ("Agendar mudança") | Janela dentro do máximo do modelo (RN-253); sem congelamento (RN-263); conflito com justificativa (RN-262); CTASK de planejamento terminais (RN-277) | Registra a pré-aprovação do modelo | Entra no calendário | Não se aplica (RN-303) |
| `agendada` | `agendada` (reprogramar) | Responsável | Mesmas checagens de janela (RN-272) | Recalcula conflitos | Janela muda | Não se aplica (RN-303) |
| `agendada` | `em_implementacao` | Responsável; gestor de mudanças | De 15 min antes do início até o fim da janela; fora disso só o gestor, com justificativa (RN-273) | Abre CTASK de implementação e teste (RN-276) | Alerta no fim da janela (RN-275) | Não se aplica (RN-303) |
| `em_implementacao` | `em_revisao` | Responsável; gestor | Concluir: CTASK de implementação e teste terminais. Reverter: motivo (RN-277, RN-283) | Abre CTASK de revisão; reverter cancela CTASK abertas | Não se aplica | Não se aplica (RN-303) |
| `em_revisao` | `fechada` | Responsável; gestor | Resultado (RN-278); todas as CTASK terminais (RN-279) | Propostas a PRB vinculados (RN-022); avalia suspensão do modelo (RN-254) | Sai do calendário ativo | Não se aplica (RN-303) |
| `rascunho` ou `agendada` | `cancelada` | Responsável; gestor | Motivo (RN-280) | Cancela CTASK abertas | Sai do calendário | Não se aplica (RN-303) |

Converter em mudança normal (RN-253) é troca de tipo em `rascunho`, sem mudar o estado.

### 6.2 Mudança normal

```mermaid
stateDiagram-v2
    [*] --> rascunho
    rascunho --> avaliacao : enviar para avaliacao
    avaliacao --> rascunho : devolver
    avaliacao --> aguardando_aprovacao : enviar para aprovacao
    aguardando_aprovacao --> agendada : aprovacoes concedidas
    aguardando_aprovacao --> rascunho : rejeicao ou devolucao
    agendada --> aguardando_aprovacao : reprogramar janela
    agendada --> rascunho : devolver por mudanca de escopo
    agendada --> em_implementacao : inicio dentro da janela
    em_implementacao --> em_revisao : concluir ou reverter
    em_revisao --> fechada : resultado registrado
    rascunho --> cancelada : descartar
    avaliacao --> cancelada : cancelamento
    aguardando_aprovacao --> cancelada : cancelamento
    agendada --> cancelada : cancelamento
    fechada --> [*]
    cancelada --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito na janela | Efeito no SLA |
| --- | --- | --- | --- | --- | --- | --- |
| (início) | `rascunho` | Agente; sistema a partir de PRB (RN-214) | Campos da base | Nenhuma | Não se aplica | Não se aplica (RN-303) |
| `rascunho` | `avaliacao` | Solicitante ou responsável | Campos obrigatórios, planos e questionário (RN-251, RN-257, RN-258); conflito com justificativa (RN-262) | Calcula o risco (RN-259) | Aparece no calendário | Não se aplica (RN-303) |
| `avaliacao` | `rascunho` | Gestor de mudanças | Motivo (RN-271) | Nota privada com o motivo | Sai do calendário | Não se aplica (RN-303) |
| `avaliacao` | `aguardando_aprovacao` | Gestor de mudanças | Antecedência de 3 dias úteis ou aceite fora do prazo (RN-256); sem congelamento ou com exceção (RN-263, RN-264); CTASK de planejamento terminais (RN-277) | Cria APR conforme o risco (RN-265); prazo das APR (RN-267) | Continua no calendário | Não se aplica (RN-303) |
| `aguardando_aprovacao` | `agendada` | Sistema | Conjunto de APR aprovado (RN-270); congelamento conferido de novo | Notifica o responsável | Janela confirmada | Não se aplica (RN-303) |
| `aguardando_aprovacao` | `rascunho` | Sistema na rejeição; gestor ao devolver (RN-271) | Motivo | APR pendentes canceladas; motivo como nota privada | Sai do calendário | Não se aplica (RN-303) |
| `agendada` | `aguardando_aprovacao` | Responsável ao reprogramar | Só a janela mudou (RN-272) | Uma APR para gestores de mudança | Janela nova pendente de aprovação | Não se aplica (RN-303) |
| `agendada` | `rascunho` | Gestor; responsável quando muda serviços, planos ou risco (RN-271, RN-272) | Motivo | APR pendentes canceladas | Sai do calendário | Não se aplica (RN-303) |
| `agendada` | `em_implementacao` | Responsável; gestor | Mesma regra da padrão (RN-273); janela não expirada (RN-274) | Abre CTASK de implementação e teste | Alerta no fim da janela (RN-275) | Não se aplica (RN-303) |
| `em_implementacao` | `em_revisao` | Responsável; gestor | Mesma regra da padrão (RN-277, RN-283) | Abre CTASK de revisão | Não se aplica | Não se aplica (RN-303) |
| `em_revisao` | `fechada` | Responsável; gestor | Resultado e CTASK terminais (RN-278, RN-279); INC `causado_por` faz o gestor revisar o resultado (RN-282) | Propostas a PRB; aviso a INC em `aguardando_mudanca` (RN-179) | Sai do calendário ativo | Não se aplica (RN-303) |
| `rascunho`, `avaliacao`, `aguardando_aprovacao` ou `agendada` | `cancelada` | Responsável; gestor | Motivo (RN-280) | Cancela APR pendentes e CTASK abertas | Sai do calendário | Não se aplica (RN-303) |

### 6.3 Mudança emergencial

```mermaid
stateDiagram-v2
    [*] --> rascunho
    rascunho --> aguardando_aprovacao : enviar para aprovacao emergencial
    aguardando_aprovacao --> agendada : aprovacao concedida
    aguardando_aprovacao --> rascunho : rejeicao
    agendada --> aguardando_aprovacao : reprogramar janela
    agendada --> rascunho : devolver por mudanca de escopo
    agendada --> em_implementacao : inicio dentro da janela
    em_implementacao --> em_revisao : concluir ou reverter
    em_revisao --> fechada : resultado e revisao pos implementacao
    rascunho --> cancelada : descartar
    aguardando_aprovacao --> cancelada : cancelamento
    agendada --> cancelada : cancelamento
    fechada --> [*]
    cancelada --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito na janela | Efeito no SLA |
| --- | --- | --- | --- | --- | --- | --- |
| (início) | `rascunho` | Agente | Campos da base | Nenhuma | Não se aplica | Não se aplica (RN-303) |
| `rascunho` | `aguardando_aprovacao` | Solicitante ou responsável | Campos obrigatórios (plano de teste pode ser "Não se aplica" com justificativa, RN-251); vínculo com INC ou justificativa (RN-268); sem antecedência mínima; congelamento gera aviso, não bloqueio (RN-263) | Uma APR para "Gestores de mudança", modo "Qualquer um", prazo de 4 h (RN-267, RN-268); notificação sem agrupamento | Aparece no calendário com selo "Emergencial" | Não se aplica (RN-303) |
| `aguardando_aprovacao` | `agendada` | Sistema | APR aprovada (RN-270) | Notifica o responsável | Janela pode começar imediatamente | Não se aplica (RN-303) |
| `aguardando_aprovacao` | `rascunho` | Sistema na rejeição (RN-271) | Motivo | Nota privada | Sai do calendário | Não se aplica (RN-303) |
| `agendada` | `aguardando_aprovacao` | Responsável ao reprogramar (RN-272) | Só a janela mudou | Nova APR para gestores | Janela nova pendente | Não se aplica (RN-303) |
| `agendada` | `rascunho` | Gestor; responsável quando muda serviços, planos ou risco (RN-271, RN-272) | Motivo | APR pendentes canceladas | Sai do calendário | Não se aplica (RN-303) |
| `agendada` | `em_implementacao` | Responsável; gestor | RN-273, RN-274 | Abre CTASK de implementação e teste | Alerta no fim da janela | Não se aplica (RN-303) |
| `em_implementacao` | `em_revisao` | Responsável; gestor | RN-277, RN-283 | Abre CTASK de revisão; lembrete da revisão pós-implementação em 5 dias úteis (RN-269) | Não se aplica | Não se aplica (RN-303) |
| `em_revisao` | `fechada` | Responsável; gestor | Resultado; CTASK terminais; revisão pós-implementação de um gestor (RN-269, RN-279) | Propostas a PRB; aviso a INC vinculados | Sai do calendário ativo | Não se aplica (RN-303) |
| `rascunho`, `aguardando_aprovacao` ou `agendada` | `cancelada` | Responsável; gestor | Motivo (RN-280) | Cancela APR e CTASK abertas | Sai do calendário | Não se aplica (RN-303) |

**Kanban da CHG (os três tipos):**

| Coluna | Estados |
| --- | --- |
| Rascunho | `rascunho` |
| Avaliação e aprovação | `avaliacao`, `aguardando_aprovacao` (selo com o estado) |
| Agendada | `agendada` (cartão mostra a janela e marcas de conflito e congelamento) |
| Em implementação | `em_implementacao` |
| Em revisão | `em_revisao` |
| Concluído | `fechada`, últimos 30 dias (RN-704), com o resultado |
| Cancelado | `cancelada` (oculta por padrão) |

Raia sugerida: por tipo (padrão, normal, emergencial). O calendário de mudanças (RN-261) é a visão principal das CHG; o kanban é complementar.

## 7. Aprovação (APR)

```mermaid
stateDiagram-v2
    [*] --> pendente : criada por regra ou pedido avulso
    pendente --> aprovada : aprovador decide
    pendente --> rejeitada : aprovador decide com motivo
    pendente --> rejeitada : rejeicao automatica por prazo
    pendente --> cancelada : nivel decidido ou registro cancelado
    aprovada --> [*]
    rejeitada --> [*]
    cancelada --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `pendente` | Sistema (regras do item ou da CHG, RN-401, RN-265); agente em pedido avulso (RN-410) | Aprovador resolvido, nunca solicitante ou beneficiário (RN-402, RN-415) | Notificação com botões; prazo (RN-412) | O RITM e a CHG ficam em `aguardando_aprovacao`, sem relógio; avulsa não muda o registro |
| `pendente` | `aprovada` | Aprovador; delegado válido (RN-418 a RN-421) | Confirmação na tela, no e-mail ou no chat (RN-424 a RN-426) | Avalia o nível e o conjunto (RN-404 a RN-406); efeito no registro (RN-409) | RITM: relógios começam ao ir para `aberto` |
| `pendente` | `rejeitada` | Aprovador; delegado; sistema por rejeição automática por prazo, se ligada (RN-414) | Motivo obrigatório (RN-408) | Efeito no registro (RN-409); motivo em nota pública no RITM, nota privada na CHG e na avulsa (RN-408) | Não se aplica |
| `pendente` | `cancelada` | Sistema | Nível já decidido (RN-407); registro cancelado (RN-120); aprovador desativado (RN-417); CHG devolvida para rascunho (RN-271) | Remove da lista do aprovador | Não se aplica |

**Kanban:** aprovações não têm kanban; aparecem na lista "Minhas aprovações" (pendentes primeiro, por prazo) e no histórico do registro.

## 8. Artigo de conhecimento (KB)

Fluxo de revisão e aprovação de artigo fica para a fase 2 (P-011).

```mermaid
stateDiagram-v2
    [*] --> rascunho
    rascunho --> publicado : publicar
    rascunho --> arquivado : descartar rascunho
    publicado --> arquivado : arquivar
    arquivado --> [*]
```

| De | Para | Quem pode | Guarda | Ação automática | Efeito no SLA |
| --- | --- | --- | --- | --- | --- |
| (início) | `rascunho` | Agente; sistema ao gerar artigo de erro conhecido (RN-207) | Título e corpo | Nenhuma | Não se aplica |
| `rascunho` | `publicado` | Agente autor ou coordenador; visibilidade em portal público só coordenador ou administrador (RN-053); artigo de erro conhecido só coordenador (RN-207) | Categoria e visibilidade escolhidas | Indexa na busca conforme visibilidade; pode liberar PRB para `erro_conhecido` | Não se aplica |
| `rascunho` | `arquivado` | Autor; coordenador; administrador | Nenhuma | Nenhuma (nunca há exclusão física, RN-016) | Não se aplica |
| `publicado` | `arquivado` | Autor; coordenador; administrador | Artigo de erro conhecido de PRB não terminal exige o coordenador | Sai da busca e das sugestões | Não se aplica |

Editar um artigo `publicado` é feito no próprio estado, com histórico de versões; não há volta para `rascunho`. `arquivado` é terminal: para reaproveitar o conteúdo, cria-se um artigo novo a partir dele.

**Kanban:** artigos não têm kanban no MVP.

## 9. Regras transversais do kanban

| Regra | Referência |
| --- | --- |
| Colunas derivadas dos estados conforme as tabelas acima; o administrador muda o rótulo da coluna junto com o rótulo do estado (RN-043) | P-002 |
| Arrastar um cartão executa a mesma transição da tela, com as mesmas guardas; se a transição pede dado (motivo, código, solução), abre o formulário antes de gravar | RN-018, RN-708 |
| Durante o arraste, colunas sem transição permitida a partir do estado atual ficam desabilitadas, com a explicação ao soltar | RN-708 |
| Uma coluna que agrupa vários estados (ex.: "Avaliação e aprovação") não permite soltar cartões quando a transição seria ambígua; a mudança é feita pelo menu do cartão | Esta seção |
| Limite de WIP por coluna é opcional, configurado pelo coordenador por grupo, tipo e estado; ultrapassar mostra aviso e não bloqueia no MVP. Limite que bloqueia, com exceção para P1, é da Fase 2 | RN-706, RN-707, RF-206, RF-213 |
| Quadros com tipos mistos usam quatro colunas normalizadas, com o mapeamento de estados de RN-701 | RN-701 |
| Colunas de estados terminais mostram só os registros recentes: 7 dias para RITM, tarefas e INC; 30 dias para PRB e CHG | RN-704 |
| Mudanças de outras pessoas aparecem no quadro aberto em até 5 segundos, sem mover o cartão em arrasto | RN-710 |
| O kanban respeita a visibilidade do registro (RLS); cartões de registros sensíveis só aparecem para quem pode lê-los (RN-030) | RN-030, RN-115 |
