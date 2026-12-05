# Requisições, itens e tarefas

Este documento define o comportamento da hierarquia de atendimento de pedidos de serviço: a requisição (REQ), que é só o contêiner do carrinho e tem estado derivado; o item da requisição (RITM), que passa por aprovação e é atendido; e as tarefas de atendimento (SCTASK), criadas pelo modelo de tarefas do item. Cobre a derivação do estado da REQ, a aprovação antes do atendimento, a criação e a sequência das tarefas, a conclusão, o cancelamento em cascata, a reabertura e o caso especial de visibilidade do agente de uma SCTASK. Faixa de IDs: RN-100 a RN-149. Catálogo, carrinho e submissão estão em [catalogo-e-carrinho.md](catalogo-e-carrinho.md) (RN-050 a RN-099); prazos em [prioridade-sla-escalonamento.md](prioridade-sla-escalonamento.md); estados e transições em [workflows-por-tipo.md](../04-workflows/workflows-por-tipo.md).

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Números e nomes são fictícios.

Exemplo usado ao longo do documento: Ana Ribeiro, coordenadora administrativa, submete a REQ0001024 com três itens: RITM0001311 "Acesso ao ERP" para Bruno Carvalho, RITM0001312 "Acesso ao ERP" para Camila Duarte e RITM0001313 "Notebook para novo colaborador" para Camila Duarte. Bruno e Camila têm Rodrigo Pires como gestor imediato no cadastro; Ana não é gestora deles, então a regra de autoaprovação (RN-415) não se aplica neste exemplo.

## 1. Requisição (REQ)

### RN-100. REQ não tem workflow próprio (MVP)

**Regra.** A REQ não recebe transição manual de estado, não tem grupo atribuído, responsável, prioridade nem relógio de SLA. Seu estado (`aberta`, `concluida`, `cancelada`) é sempre derivado dos RITM (RN-101). A REQ guarda: número, solicitante, portal de origem, data de submissão, comentário geral do pedido e a lista de RITM. Uma REQ tem pelo menos um RITM, porque a submissão exige item (RN-080) e RITM nunca é excluído (RN-016).

**Aceite.** **Dado** a REQ0001024 em `aberta`, **Quando** um agente chama a API para mudar o estado da REQ para `concluida`, **Então** a API recusa com "O estado da requisição é calculado a partir dos itens."

### RN-101. Tabela-verdade da derivação (MVP)

**Regra.** O estado da REQ é calculado assim:

1. Se existe ao menos um RITM em estado não terminal (`aguardando_aprovacao`, `aberto`, `em_atendimento`, `em_espera`), a REQ está `aberta`, sejam quais forem os demais.
2. Se todos os RITM estão em estado terminal e ao menos um está em `concluido` ou `nao_concluido`, a REQ está `concluida`.
3. Se todos os RITM estão em `rejeitado` ou `cancelado`, a REQ está `cancelada`.

Tabela completa para o caso 2 e 3, com C = `concluido`, N = `nao_concluido`, R = `rejeitado`, K = `cancelado` (combinação = conjunto de estados presentes entre os RITM, todos terminais):

| # | Estados presentes | REQ |
| --- | --- | --- |
| 1 | C | `concluida` |
| 2 | N | `concluida` |
| 3 | R | `cancelada` |
| 4 | K | `cancelada` |
| 5 | C, N | `concluida` |
| 6 | C, R | `concluida` |
| 7 | C, K | `concluida` |
| 8 | N, R | `concluida` |
| 9 | N, K | `concluida` |
| 10 | R, K | `cancelada` |
| 11 | C, N, R | `concluida` |
| 12 | C, N, K | `concluida` |
| 13 | C, R, K | `concluida` |
| 14 | N, R, K | `concluida` |
| 15 | C, N, R, K | `concluida` |

Qualquer combinação com pelo menos um estado não terminal cai na regra 1 (`aberta`). A tela da REQ mostra, ao lado do estado, o resumo por item ("3 itens: 2 concluídos, 1 rejeitado").

**Por quê.** A REQ tem só três estados (glossário). `concluida` significa "o pedido foi processado até o fim", mesmo que parte não tenha dado certo; o detalhe fica no item. `cancelada` fica reservada para "nada do que foi pedido foi atendido por decisão de alguém" (rejeição ou cancelamento). Os casos 2, 8, 9 e 14 (só `nao_concluido` como resultado de atendimento) são escolha do squad, registrada como premissa no relatório.

**Aceite.** **Dado** a REQ0001024 com RITM0001311 `concluido`, RITM0001312 `rejeitado` e RITM0001313 `em_atendimento`, **Quando** a derivação roda, **Então** a REQ está `aberta`. **Quando** o RITM0001313 é cancelado, **Então** a REQ passa a `concluida` (linha 13). **Dado** uma REQ com os dois RITM `rejeitado`, **Então** a REQ está `cancelada` (linha 3).

### RN-102. Quando a derivação roda (MVP)

**Regra.** A derivação roda na mesma transação de qualquer mudança de estado de um RITM da REQ (inclusive reabertura, RN-012), com a checagem de versão da RN-018. A mudança de estado da REQ gera evento de auditoria com autor "sistema: derivação da requisição" e notifica o solicitante quando a REQ termina ("Sua requisição REQ0001024 foi concluída: 2 itens atendidos, 1 rejeitado.").

**Aceite.** **Dado** a REQ0001024 em `concluida`, **Quando** o RITM0001311 é reaberto, **Então** a REQ volta a `aberta` na mesma transação e a auditoria registra a mudança.

## 2. Aprovação do item

### RN-103. Aprovação antes do atendimento (MVP)

**Regra.** Se o item de catálogo tem regras de aprovação (RN-401), o RITM nasce em `aguardando_aprovacao` e as aprovações (APR) são criadas na submissão. Nenhuma SCTASK é criada enquanto o RITM estiver nesse estado e o relógio de SLA não corre (RN-311). O agente do grupo do item vê o RITM na fila "Aguardando aprovação", sem ação de atendimento disponível além de nota privada e cancelamento.

**Aceite.** **Dado** o item "Acesso ao ERP" com aprovação do gestor do beneficiário, **Quando** a REQ0001024 é submetida, **Então** o RITM0001311 nasce em `aguardando_aprovacao`, a APR0003310 é criada para o gestor de Bruno e não existe SCTASK do RITM0001311.

### RN-104. Aprovação concedida (MVP)

**Regra.** Quando o conjunto de aprovações do RITM é satisfeito (série e paralelo conforme RN-404 e RN-405), o RITM passa para `aberto`, o relógio de SLA começa e as SCTASK são criadas (RN-107).

**Aceite.** **Dado** o RITM0001311 em `aguardando_aprovacao` com uma aprovação única, **Quando** o gestor aprova, **Então** o RITM passa a `aberto`, o relógio começa e as tarefas da primeira etapa nascem `aberta`.

### RN-105. Aprovação rejeitada (MVP)

**Regra.** Uma rejeição que torne impossível satisfazer o conjunto de aprovações leva o RITM a `rejeitado` (terminal), com o motivo da rejeição copiado como nota pública automática ("Seu pedido foi rejeitado por Rodrigo Pires: Acesso ao ERP só para o time financeiro."). As demais APR pendentes do RITM vão a `cancelada`. Os outros RITM da mesma REQ não são afetados.

**Aceite.** **Dado** a REQ0001024 com RITM0001311 e RITM0001312 aguardando aprovação de gestores diferentes, **Quando** o gestor de Bruno rejeita a APR do RITM0001311, **Então** o RITM0001311 vai a `rejeitado`, o RITM0001312 continua em `aguardando_aprovacao` e a REQ continua `aberta`.

### RN-106. Item sem aprovação (MVP)

**Regra.** Item sem regra de aprovação gera RITM direto em `aberto`, com tarefas criadas na submissão.

**Aceite.** **Dado** o item "Mouse sem fio" sem aprovação, **Quando** é submetido, **Então** o RITM nasce `aberto` e a SCTASK "Entregar mouse" nasce `aberta` no grupo "Suporte de Campo".

## 3. Tarefas de atendimento (SCTASK)

### RN-107. Criação das SCTASK pelo modelo (MVP)

**Regra.** Quando o RITM entra em `aberto`, o FeedSM cria as SCTASK definidas no modelo de tarefas do item (RN-090 a RN-094), na mesma transação: cada uma com título, descrição (pode citar variáveis do formulário, ex.: "Criar usuário para {{beneficiario}} no perfil {{perfil_erp}}"), grupo, etapa, indicação de obrigatória ou opcional e SLA. Tarefas cuja condição (RN-092) é falsa não são criadas. A prioridade da SCTASK é a do RITM no momento da criação.

**Aceite.** **Dado** o item "Notebook para novo colaborador" com modelo: etapa 1 "Separar equipamento" (Suporte de Campo) e "Criar conta de rede" (Acessos e Identidade); etapa 2 "Entregar e configurar" (Suporte de Campo), **Quando** o RITM0001313 entra em `aberto`, **Então** nascem as SCTASK0002050 e SCTASK0002051 em `aberta` e a SCTASK0002052 em `pendente`.

### RN-108. Pendente e aberta conforme a sequência (MVP)

**Regra.** Tarefas da etapa de menor número nascem `aberta`; as das etapas seguintes nascem `pendente`. Tarefas da mesma etapa correm em paralelo. Quando todas as tarefas obrigatórias de uma etapa chegam a estado terminal e nenhuma delas terminou em `nao_concluida`, as tarefas da etapa seguinte passam de `pendente` para `aberta` e seus relógios começam (RN-329). Tarefa opcional de uma etapa não segura a etapa seguinte.

**Aceite.** **Dado** o RITM0001313 com a SCTASK0002050 `concluida` e a SCTASK0002051 `em_atendimento`, ambas obrigatórias na etapa 1, **Quando** a SCTASK0002051 é concluída, **Então** a SCTASK0002052 passa de `pendente` para `aberta` e o grupo "Suporte de Campo" recebe a notificação.

### RN-109. RITM em atendimento (MVP)

**Regra.** O RITM passa de `aberto` para `em_atendimento` automaticamente quando a primeira SCTASK vai para `em_atendimento`, ou manualmente quando um agente do grupo do RITM o assume (RN-010). Esse momento para o relógio de resposta do RITM (RN-312).

**Aceite.** **Dado** o RITM0001313 `aberto`, **Quando** o agente Tiago Moreira assume a SCTASK0002050, **Então** o RITM passa para `em_atendimento`.

### RN-110. Espera no RITM e na tarefa (MVP)

**Regra.** RITM e SCTASK entram em `em_espera` de forma independente, sempre com `motivo_espera`. A espera de uma tarefa não muda o estado do RITM. Quando um agente coloca uma SCTASK em `em_espera` com `aguardando_usuario`, o FeedSM oferece escrever a pergunta como nota pública no RITM pai, que é onde o solicitante conversa; o agente da tarefa pode escrever essa nota (RN-115).

**Aceite.** **Dado** a SCTASK0002051 em `em_atendimento`, **Quando** a agente a coloca em `em_espera` com `aguardando_usuario` e aceita a sugestão, **Então** a tarefa pausa o próprio relógio, a pergunta vira nota pública no RITM0001313 e o solicitante recebe a notificação.

### RN-111. Conclusão do RITM (MVP)

**Regra.** Quando todas as SCTASK do RITM estão em estado terminal, o RITM vai automaticamente para: `concluido`, se nenhuma tarefa obrigatória terminou em `nao_concluida`; `nao_concluido`, se ao menos uma obrigatória terminou em `nao_concluida`. Tarefas canceladas não impedem a conclusão, desde que ao menos uma tarefa tenha terminado em `concluida`. Se todas as tarefas terminaram `cancelada`, o RITM não muda sozinho: o grupo do RITM é notificado ("Todas as tarefas do RITM0001313 foram canceladas. Conclua, cancele ou crie uma nova tarefa.") e decide. O agente não conclui manualmente um RITM que tem tarefa obrigatória em estado não terminal; o servidor recusa com "Conclua ou cancele as tarefas abertas antes de concluir o item." Ao concluir, o código de fechamento e a nota de conclusão da última tarefa são oferecidos como nota pública do RITM; sem nota escrita, vai o texto padrão do item ("Seu pedido foi atendido.").

**Aceite.** **Dado** o RITM0001313 com SCTASK0002050 e SCTASK0002051 `concluida` e SCTASK0002052 `em_atendimento`, **Quando** a SCTASK0002052 é concluída, **Então** o RITM0001313 vai a `concluido`, a solicitante e a beneficiária são notificadas e a derivação da REQ0001024 roda.

### RN-112. Tarefa opcional (MVP)

**Regra.** Tarefa marcada como opcional no modelo pode terminar em `nao_concluida` ou `cancelada` sem efeito no estado final do RITM e sem segurar a etapa seguinte.

**Aceite.** **Dado** a SCTASK0002053 opcional "Instalar software adicional" terminada em `nao_concluida`, **Quando** as tarefas obrigatórias concluem, **Então** o RITM vai a `concluido`.

### RN-113. Tarefa obrigatória não concluída (MVP)

**Regra.** Encerrar uma tarefa em `nao_concluida` exige motivo (texto, mínimo 10 caracteres). Se a tarefa é obrigatória: as tarefas `pendente` das etapas seguintes são canceladas automaticamente com o motivo "Etapa anterior não concluída: SCTASK..."; as tarefas abertas da mesma etapa continuam até terminarem; o coordenador do grupo do RITM é notificado. Enquanto houver tarefa não terminal, o coordenador pode reabrir a tarefa não concluída (RN-012) ou um agente do grupo do RITM pode criar uma tarefa manual de correção (RN-116), o que evita o encerramento do RITM como `nao_concluido`.

**Exemplo.** "Criar conta de rede" termina `nao_concluida` com o motivo "CPF da beneficiária não consta no cadastro do RH".

**Aceite.** **Dado** o RITM0001313 com a SCTASK0002050 `em_atendimento`, a SCTASK0002051 obrigatória e a SCTASK0002052 `pendente`, **Quando** a SCTASK0002051 é encerrada como `nao_concluida`, **Então** a SCTASK0002052 vai a `cancelada`, a SCTASK0002050 continua, e quando ela concluir o RITM vai a `nao_concluido`.

### RN-114. Código de fechamento da tarefa (MVP)

**Regra.** Ao concluir uma tarefa, o agente escreve a nota de conclusão (privada, obrigatória, mínimo 10 caracteres). Ao encerrar como `nao_concluida`, o motivo cumpre esse papel. Variáveis de saída da tarefa (ex.: "login criado") são fase 2.

**Aceite.** **Dado** a SCTASK0002050 em `em_atendimento`, **Quando** o agente clica em "Concluir tarefa" sem nota, **Então** o formulário pede "Descreva o que foi feito para concluir a tarefa." e o estado não muda.

## 4. Caso especial de visibilidade

### RN-115. O agente da SCTASK vê o RITM pai, e só ele (MVP)

**Regra.** Um agente com acesso a uma SCTASK só por ser membro do grupo da tarefa (sem acesso geral a requisições nem ao grupo do RITM) vê:

| Objeto | O que vê |
| --- | --- |
| A própria SCTASK | Tudo, inclusive notas privadas e anexos |
| RITM pai | Campos, respostas do formulário (variáveis), anexos do formulário, notas públicas e notas privadas do RITM, aprovações e seu resultado |
| Outras SCTASK do mesmo RITM | Só um resumo: número, título, grupo, estado e etapa, para entender a sequência. Sem notas, sem anexos |
| REQ | Só número, solicitante e data de submissão |
| Outros RITM da mesma REQ | Nada: nem existência, nem contagem |

Pode escrever: notas e mudanças de estado na própria SCTASK; nota pública e nota privada no RITM pai (para conversar com o solicitante e registrar contexto). Não pode mudar campos, estado, grupo ou responsável do RITM. A regra é aplicada na RLS e em toda saída (API, busca, feed, exportação). Itens sensíveis (RN-030) seguem esta mesma tabela. As consequências para notas estão em RN-366 e RN-367; a matriz de acesso por grupo e tipo em RN-524 (grupos-e-times) e RF-327. A implementação usa visão restrita ou função `security definer`, porque a RLS sozinha não restringe colunas (P-031).

**Por quê.** O time de Acessos precisa do formulário para criar o usuário de Bruno, mas não tem por que ver o notebook pedido para Camila na mesma REQ.

**Aceite.** **Dado** a agente Débora Martins, só do grupo "Acessos e Identidade", com a SCTASK0002055 do RITM0001311, **Quando** ela abre a SCTASK, **Então** vê as variáveis e as notas do RITM0001311 e o cabeçalho da REQ0001024; **Quando** ela busca "RITM0001313" ou lista a REQ0001024 pela API, **Então** o RITM0001313 não aparece e a REQ mostra só o RITM0001311.

## 5. Tarefas manuais

### RN-116. Tarefa adicionada manualmente (MVP)

**Regra.** Agentes do grupo do RITM e coordenadores podem adicionar uma SCTASK manual a um RITM em `aberto`, `em_atendimento` ou `em_espera`, escolhendo grupo, título, obrigatória ou opcional e etapa (uma etapa existente ou uma nova ao final). A tarefa nasce `aberta` se a etapa já está em curso, ou `pendente` se a etapa é futura. Não se adiciona tarefa a RITM em `aguardando_aprovacao` nem terminal.

**Aceite.** **Dado** o RITM0001313 em `em_atendimento` na etapa 2, **Quando** o agente adiciona "Cadastrar CPF no RH" obrigatória na etapa 2, **Então** a SCTASK nasce `aberta` e o RITM só conclui depois dela.

### RN-117. RITM sem tarefas (MVP)

**Regra.** Item com modelo de tarefas vazio gera RITM atendido diretamente pelo grupo padrão do item: o agente assume, trabalha e conclui o próprio RITM (`concluido` ou `nao_concluido`, este com motivo).

**Aceite.** **Dado** o item "Dúvida sobre o sistema de ponto" sem tarefas, **Quando** o agente conclui o RITM0001370 com nota pública, **Então** o RITM vai a `concluido` sem nenhuma SCTASK.

## 6. Cancelamento

### RN-118. Quem cancela (MVP)

**Regra.**

| Quem | O que pode cancelar |
| --- | --- |
| Solicitante | A REQ inteira ou um RITM, enquanto o RITM estiver em `aguardando_aprovacao` ou em `aberto` sem nenhuma tarefa em `em_atendimento` |
| Solicitante, nos demais estados | Nada diretamente: "Pedir cancelamento" registra nota pública e notifica o grupo do RITM |
| Beneficiário | Nada diretamente; pode "Pedir cancelamento" do próprio RITM |
| Agente e coordenador do grupo do RITM | O RITM em qualquer estado não terminal, com motivo |
| Agente do grupo da tarefa | Só a própria SCTASK, com motivo; nunca o RITM |

Todo cancelamento exige motivo; o do solicitante vem de uma lista ("Não preciso mais", "Pedi errado", "Outro") com texto opcional.

**Aceite.** **Dado** o RITM0001313 em `em_atendimento`, **Quando** a solicitante Ana abre o RITM no portal, **Então** vê "Pedir cancelamento" e não vê "Cancelar item".

### RN-119. Cancelamento em cascata da REQ (MVP)

**Regra.** Cancelar a REQ cancela, na mesma transação, todos os RITM que quem cancela pode cancelar (RN-118), cada um com o motivo da REQ. RITM que não podem ser cancelados por aquela pessoa continuam, e a pessoa vê a lista: "2 itens cancelados. O item RITM0001313 já está em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado nele." A REQ segue a derivação (RN-101).

**Aceite.** **Dado** a REQ0001024 com RITM0001311 e RITM0001312 em `aguardando_aprovacao` e RITM0001313 em `em_atendimento`, **Quando** Ana cancela a REQ, **Então** os dois primeiros vão a `cancelado`, o RITM0001313 recebe a nota pública de pedido de cancelamento e a REQ continua `aberta`.

### RN-120. Cancelamento em cascata do RITM (MVP)

**Regra.** Cancelar um RITM, na mesma transação: cancela todas as SCTASK em `pendente`, `aberta`, `em_atendimento` ou `em_espera`, com o motivo "Item cancelado"; cancela as APR `pendente` do RITM; para os relógios de SLA do RITM e das tarefas com situação "Cancelado"; notifica os grupos das tarefas canceladas que estavam em `em_atendimento` ou `em_espera`.

**Aceite.** **Dado** o RITM0001313 com uma SCTASK `concluida`, uma `em_atendimento` e uma `pendente`, **Quando** o coordenador cancela o RITM, **Então** a concluída continua `concluida`, as outras duas vão a `cancelada` e o grupo da tarefa em atendimento é notificado.

### RN-121. O que não é cancelado (MVP)

**Regra.** O cancelamento em cascata nunca altera: tarefas em estado terminal (`concluida`, `nao_concluida`, `cancelada`); aprovações já decididas (`aprovada`, `rejeitada`), que ficam como histórico; RITM em estado terminal; notas e anexos; registros apenas vinculados (`relacionado`, INC que originou o RITM). Cancelar uma tarefa nunca cancela o RITM.

**Aceite.** **Dado** o RITM0001311 com a APR0003310 `aprovada`, **Quando** o RITM é cancelado, **Então** a APR0003310 continua `aprovada` e aparece no histórico do RITM.

## 7. Reabertura

### RN-122. Reabertura do RITM (MVP)

**Regra.** O RITM reabre nas condições e prazos da RN-012. Ao reabrir: o RITM volta a `em_atendimento` com o mesmo grupo e sem responsável; as tarefas não são reabertas automaticamente; o grupo do RITM decide se cria uma tarefa nova (RN-116), se o coordenador reabre uma tarefa encerrada (RN-123) ou se trabalha no próprio RITM; a REQ volta a `aberta` (RN-102); o relógio de resolução retoma (RN-316).

**Aceite.** **Dado** o RITM0001311 `concluido` com duas tarefas `concluida`, **Quando** Bruno informa que não foi atendido dentro do prazo, **Então** o RITM fica `em_atendimento`, as duas tarefas continuam `concluida` e o grupo do RITM recebe "RITM0001311 foi reaberto pelo beneficiário".

### RN-123. Reabertura de tarefa (MVP)

**Regra.** O coordenador do grupo da tarefa pode reabrir uma SCTASK `concluida` ou `nao_concluida` enquanto o RITM não estiver em estado terminal (RN-012). A tarefa volta a `em_atendimento`; se ela era obrigatória e tinha causado o cancelamento de tarefas seguintes (RN-113), essas tarefas não voltam: o grupo do RITM cria tarefas novas se precisar.

**Aceite.** **Dado** a SCTASK0002051 `nao_concluida` e o RITM0001313 ainda `em_atendimento`, **Quando** a coordenadora a reabre, **Então** a tarefa volta a `em_atendimento` e a SCTASK0002052 continua `cancelada`.

## 8. Outras regras do item

### RN-124. Grupo do RITM (MVP)

**Regra.** O RITM nasce no grupo padrão do item de catálogo (RN-095). Esse grupo é o dono do item: acompanha a conclusão, conversa com o solicitante e cancela. Pode ser reatribuído como qualquer registro (RN-008).

**Aceite.** **Dado** o item "Acesso ao ERP" com grupo padrão "Acessos e Identidade", **Quando** o RITM0001311 é criado, **Então** o grupo atribuído do RITM é "Acessos e Identidade", mesmo que uma SCTASK seja do grupo "Sistemas Corporativos".

### RN-125. Correção de respostas do formulário depois da submissão (MVP)

**Regra.** Depois da submissão, o solicitante e o beneficiário não editam variáveis; corrigem por nota pública. Agentes do grupo do RITM podem corrigir uma variável enquanto o RITM não estiver terminal; a correção exige motivo, fica na auditoria com valor anterior e novo e gera nota pública automática ("O campo Perfil de acesso foi alterado de Consulta para Lançamento por Tiago Moreira."). Corrigir uma variável não recria nem reavalia as condições das tarefas já criadas, nem as aprovações já decididas.

**Por quê.** Reavaliar aprovação depois da decisão abriria brecha para trocar o que foi aprovado.

**Aceite.** **Dado** o RITM0001311 aprovado para o perfil "Consulta", **Quando** o agente altera a variável para "Lançamento", **Então** a mudança é registrada, o solicitante é avisado por nota pública e a aprovação continua `aprovada` com a indicação "Aprovado com perfil Consulta" no histórico.

### RN-126. Beneficiário desativado durante o atendimento (MVP)

**Regra.** Se o beneficiário for desativado com o RITM não terminal, o RITM recebe nota privada automática e o coordenador do grupo é notificado; o atendimento não é cancelado automaticamente.

**Aceite.** **Dado** o RITM0001312 em `em_atendimento` para Camila Duarte, **Quando** a conta de Camila é desativada, **Então** o RITM recebe a nota privada "Beneficiária desativada em 08/12/2026" e o coordenador é notificado.

### RN-127. Atualizações para o solicitante (MVP)

**Regra.** O solicitante e o beneficiário são notificados de: criação da REQ (resumo dos itens), RITM aguardando aprovação, aprovação decidida, nota pública, RITM concluído, não concluído, rejeitado ou cancelado, e REQ terminada (RN-102). Mudanças de tarefas nunca geram notificação para eles (RN-035).

**Aceite.** **Dado** a SCTASK0002050 concluída, **Quando** o RITM0001313 ainda tem tarefas abertas, **Então** nem a solicitante nem a beneficiária recebem notificação.

### RN-128 a RN-149. Reservadas
