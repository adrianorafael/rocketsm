# Aprovações e delegação

Este documento define como o FeedSM pede, registra e aplica aprovações (APR), que são uma entidade própria ligável a qualquer registro, e como uma pessoa delega temporariamente suas aprovações. Cobre as regras que escolhem o aprovador, aprovação em série e em paralelo, rejeição, efeito no registro, prazos e lembretes, delegação, decisão por e-mail, Slack e Teams, e a proibição de autoaprovação. Faixa de IDs: RN-400 a RN-449. "Aprovador" não é papel (P-013): é quem foi designado numa APR.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Números e nomes são fictícios.

## 1. A aprovação como entidade

### RN-400. APR é registro próprio (MVP)

**Regra.** Cada APR tem: número (`APR0003310`), registro aprovado (qualquer tipo da tabela base), aprovador designado (uma pessoa), regra que a gerou, nível (para série), conjunto a que pertence e modo do conjunto (RN-405), estado (`pendente`, `aprovada`, `rejeitada`, `cancelada`), prazo, decisão (quem decidiu, em nome de quem, quando, por qual canal), comentário e motivo da rejeição. Uma APR tem sempre um único aprovador; regras de grupo geram uma APR por pessoa (RN-402).

**Aceite.** **Dado** o RITM0001311 com aprovação do gestor, **Quando** a APR0003310 é criada, **Então** ela aparece na lista "Minhas aprovações" de Rodrigo Pires, com o número do RITM, o item, o beneficiário e o prazo.

### RN-401. Aprovação por item de catálogo (MVP)

**Regra.** O item de catálogo define suas regras de aprovação: zero ou mais níveis, cada nível com uma ou mais regras (RN-402) e um modo (RN-405). As aprovações são criadas na submissão, com a versão das regras vigente nela (RN-097). Mudanças normais e emergenciais usam regras próprias, por tipo e risco, descritas em [mudancas.md](mudancas.md) (RN-265 a RN-268).

**Exemplo.** "Acesso ao ERP": nível 1, gestor do beneficiário; nível 2, dono do serviço "ERP Protheus".

**Aceite.** **Dado** o item "Acesso ao ERP" com dois níveis, **Quando** o RITM0001311 é submetido, **Então** só a APR de nível 1 é criada `pendente`; a de nível 2 é criada quando o nível 1 for satisfeito.

### RN-402. Regras que escolhem o aprovador (MVP)

**Regra.** As regras disponíveis são:

| Regra | Quem é designado |
| --- | --- |
| Gestor do beneficiário | O gestor imediato do beneficiário no cadastro de usuários |
| Gestor do solicitante | O gestor imediato do solicitante |
| Dono do serviço | O dono do serviço indicado no item ou no serviço principal do registro (RN-028) |
| Grupo | Todos os membros ativos do grupo indicado, uma APR por pessoa |
| Pessoa fixa | A pessoa indicada no item |

A regra é resolvida na criação da APR. Se o aprovador resolvido não existe (beneficiário sem gestor, serviço sem dono), vale o aprovador substituto do item; sem substituto, o coordenador do grupo padrão do item; sem coordenador, a APR não é criada e a submissão é recusada com "Não encontramos quem aprove este pedido. Fale com o Service Desk." e um alerta para os administradores.

**Aceite.** **Dado** o beneficiário Diego Lopes sem gestor cadastrado e o item com aprovador substituto Fernanda Rocha, **Quando** o RITM é submetido, **Então** a APR é criada para Fernanda, com a observação "Designada como substituta: beneficiário sem gestor cadastrado".

### RN-403. Aprovador vê o necessário para decidir (MVP)

**Regra.** O aprovador, mesmo sem outro acesso ao registro, lê: número, título, item, solicitante, beneficiário, respostas do formulário (inclusive as marcadas como dado pessoal, RN-066), notas públicas, anexos do formulário e o histórico das outras aprovações do registro. Não lê notas privadas nem tarefas. O acesso dura enquanto a APR existir. Vale também para registros sensíveis (RN-030).

**Aceite.** **Dado** Rodrigo Pires, sem papel de agente, designado na APR0003310 do RITM0001311, **Quando** ele abre a aprovação, **Então** vê o formulário e as notas públicas do RITM0001311 e não vê as notas privadas nem a SCTASK.

## 2. Série, paralelo e decisão

### RN-404. Aprovação em série (MVP)

**Regra.** Níveis correm em série: as APR do nível 2 só são criadas quando o nível 1 é satisfeito. Rejeição em um nível encerra o conjunto inteiro (RN-408) e os níveis seguintes não são criados.

**Aceite.** **Dado** o RITM0001311 com nível 1 aprovado, **Quando** a aprovação de nível 1 é gravada, **Então** a APR de nível 2 nasce `pendente` para a dona do serviço Fernanda Rocha, com novo prazo.

### RN-405. Aprovação em paralelo: todos, qualquer um (MVP) e maioria (Fase 2)

**Regra.** Dentro de um nível, as APR correm em paralelo e o nível é satisfeito conforme o modo:

| Modo | Nível aprovado quando | Nível rejeitado quando |
| --- | --- | --- |
| Todos | Todas as APR do nível estão `aprovada` | Qualquer APR é `rejeitada` |
| Qualquer um | Uma APR é `aprovada` | Todas as APR são `rejeitada` |
| Maioria (Fase 2, P-048) | Aprovações maior que a metade do total do nível | Não há mais como alcançar a maioria (RN-406) |

Modo padrão: "Todos" para regras de pessoa única e "Qualquer um" para regra de grupo. No MVP a configuração do item oferece só "Todos" e "Qualquer um"; os níveis em série dão o modo sequencial. O esquema já aceita `maioria` em `niveis_aprovacao.modo` e `aprovacoes.modo`, mas a tela não oferece o valor até a Fase 2.

**Aceite.** **Dado** o nível com regra de grupo "Comitê de Segurança" (3 pessoas) em modo "Qualquer um", **Quando** Sérgio Almeida aprova, **Então** o nível está aprovado e as outras duas APR vão a `cancelada` (RN-407).

### RN-406. Cálculo da maioria (Fase 2)

**Regra.** Com N APR no nível, a maioria é atingida quando o número de aprovadas é maior que N/2. O nível é rejeitado quando o número de aprovadas somado ao de pendentes não pode mais passar de N/2. APR canceladas por desativação do aprovador saem de N (RN-417).

**Exemplo.** N = 4: aprova com 3 aprovações; rejeita com 2 rejeições (no máximo 2 aprovações possíveis, que não passam de 2). N = 5: aprova com 3; rejeita com 3 rejeições.

**Aceite.** **Dado** um nível de maioria com 4 APR, 1 aprovada e 1 rejeitada, **Quando** a segunda rejeição é gravada, **Então** o nível é rejeitado e a APR pendente restante vai a `cancelada`.

### RN-407. APR que perdem o sentido são canceladas (MVP)

**Regra.** Quando um nível é decidido (aprovado ou rejeitado), as APR ainda pendentes daquele nível vão a `cancelada` com o motivo "Decisão do nível já tomada". Quando o registro é cancelado, todas as APR pendentes vão a `cancelada` (RN-120). APR canceladas notificam o aprovador só se ele já tinha aberto a aprovação.

**Aceite.** **Dado** o RITM0001312 com APR pendente para Rodrigo, **Quando** a solicitante cancela o RITM, **Então** a APR vai a `cancelada` e some da lista "Minhas aprovações" de Rodrigo.

### RN-408. Rejeição exige motivo (MVP)

**Regra.** Rejeitar exige motivo em texto (mínimo 10 caracteres). No RITM, o motivo vai para o solicitante e o beneficiário como nota pública automática e por notificação (RN-105). Na CHG, vira nota privada e notificação ao responsável (RN-271). Na aprovação avulsa, vira nota privada e notificação a quem pediu (RN-410). Aprovar aceita comentário opcional, que fica na APR e não vira nota pública.

**Aceite.** **Dado** a APR0003310 aberta por Rodrigo, **Quando** ele clica em "Rejeitar" sem motivo, **Então** a tela pede "Explique o motivo da rejeição. O solicitante vai ler este texto." e a decisão não é gravada.

### RN-409. Efeito no registro (MVP)

**Regra.** O efeito do conjunto de aprovações depende do tipo:

| Registro | Conjunto aprovado | Conjunto rejeitado |
| --- | --- | --- |
| RITM | `aguardando_aprovacao` para `aberto` (RN-104) | Para `rejeitado` (RN-105) |
| CHG normal ou emergencial | `aguardando_aprovacao` para `agendada` (RN-270) | Volta para `rascunho` com o motivo (RN-271) |
| Aprovação avulsa (RN-410) | Nenhuma mudança de estado; notifica quem pediu | Nenhuma mudança de estado; notifica quem pediu |

**Aceite.** **Dado** a CHG0000412 em `aguardando_aprovacao`, **Quando** o conjunto é rejeitado com o motivo "Janela conflita com o fechamento contábil", **Então** a CHG volta para `rascunho` e o responsável recebe o motivo.

### RN-410. Aprovação avulsa em qualquer registro (MVP)

**Regra.** Um agente pode pedir uma aprovação avulsa em qualquer registro que atende (INC, PRB, tarefa, RITM já em atendimento), escolhendo a pessoa, o texto do pedido e o prazo. A APR avulsa não muda o estado do registro; o agente pode colocar o registro em `em_espera` com `aguardando_aprovacao`, o que pausa o SLA (RN-314). A decisão gera nota privada no registro e notifica o agente.

**Exemplo.** No INC0004512, o agente pede à gerente Helena Castro aprovação para reiniciar o servidor de arquivos em horário comercial.

**Aceite.** **Dado** o INC0004512 em `em_espera` com `aguardando_aprovacao` e a APR0003320 avulsa, **Quando** Helena aprova, **Então** o agente recebe a notificação, a decisão aparece como nota privada e o INC continua `em_espera` até o agente retomar.

### RN-411. Decisão é imutável (MVP)

**Regra.** Uma APR decidida (`aprovada` ou `rejeitada`) não muda mais, nem por quem decidiu. Errou ao aprovar: o caminho é o agente cancelar o registro ou, para mudança, o gestor de mudanças devolver para `rascunho`, o que cancela as APR pendentes e cria um conjunto novo na próxima submissão.

**Aceite.** **Dado** a APR0003310 `aprovada`, **Quando** Rodrigo tenta mudar para rejeitada, **Então** a tela mostra "Esta aprovação já foi decidida em 08/12/2026 às 10:14 e não pode ser alterada." sem botões de decisão.

## 3. Prazo e lembrete

### RN-412. Prazo da aprovação (MVP)

**Regra.** Toda APR tem prazo, por padrão 3 dias úteis no calendário de expediente padrão a partir da criação; o item ou a regra pode definir outro. Aprovações de mudança têm prazo que termina, no máximo, 1 dia útil antes do início da janela planejada (RN-267). O prazo de aprovação não é SLA e não aparece nos indicadores de SLA.

**Aceite.** **Dado** a APR0003310 criada na segunda 07/12/2026 às 10h00, **Quando** o prazo é calculado, **Então** vale até quinta 10/12/2026 às 10h00.

### RN-413. Lembretes (MVP)

**Regra.** O aprovador recebe lembrete quando falta 1 dia útil para o prazo e no vencimento, pelos canais de preferência dele. Depois do vencimento, um lembrete por dia útil, às 9h00, agrupando todas as aprovações vencidas dele numa única mensagem.

**Aceite.** **Dado** Rodrigo com 3 aprovações vencidas, **Quando** chega 9h00 do dia útil seguinte, **Então** ele recebe uma única mensagem "Você tem 3 aprovações vencidas" com os três números.

### RN-414. Efeito do vencimento (MVP)

**Regra.** Vencida, a APR continua `pendente` (nunca é aprovada automaticamente). O solicitante recebe "A aprovação de Rodrigo Pires está atrasada." e o coordenador do grupo padrão do item é notificado. O item pode ligar "Rejeitar automaticamente após N dias úteis vencida" (padrão desligado), que rejeita com o motivo "Prazo de aprovação esgotado".

**Por quê.** Aprovação automática por silêncio anula o controle.

**Aceite.** **Dado** o item com rejeição automática após 5 dias úteis vencida, **Quando** a APR completa 5 dias úteis após o prazo, **Então** ela vai a `rejeitada` com autor "sistema" e o motivo padrão, e o RITM vai a `rejeitado`.

## 4. Autoaprovação

### RN-415. Autoaprovação proibida (MVP)

**Regra.** Ninguém aprova registro em que é solicitante ou beneficiário, nem por delegação. Se a regra resolve como aprovador o próprio solicitante ou o beneficiário (caso típico: a gestora pede para si ou para o time e a regra é "gestor do beneficiário" ou "gestor do solicitante"), a APR é criada para o gestor imediato desse aprovador; sem gestor, para o aprovador substituto do item; sem substituto, para o coordenador do grupo padrão do item. A APR registra o motivo da troca.

**Por quê.** Quem pede não controla o próprio pedido; subir um nível na hierarquia é o comportamento esperado pelo negócio.

**Aceite.** **Dado** Helena Castro, gestora de Igor Santos, que pede "Acesso ao ERP" para Igor e para si mesma, **Quando** a submissão cria as aprovações, **Então** a regra "gestor do beneficiário" resolveria Helena para o RITM de Igor, mas ela é a solicitante; por isso as APR dos dois RITM vão para o gestor dela, Marcelo Viana, ambas com a nota "Aprovador original é o solicitante".

### RN-416. Grupo aprovador com o solicitante dentro (MVP)

**Regra.** Em regra de grupo, o solicitante e o beneficiário são excluídos da lista de APR. Se o grupo ficar vazio, aplica-se a sequência de substituição da RN-415.

**Aceite.** **Dado** o grupo aprovador "Comitê de Segurança" com Sérgio, Luana e Otávio, **Quando** Luana pede um item que exige aprovação desse grupo, **Então** só Sérgio e Otávio recebem APR.

### RN-417. Aprovador desativado ou ausente (MVP)

**Regra.** Se o aprovador de uma APR pendente for desativado, a APR vai a `cancelada` com o motivo "Aprovador desativado" e uma nova APR é criada pela sequência de substituição da RN-415 (para modos "Qualquer um" e "Maioria", só se o nível ficar sem nenhuma APR pendente). Ausência temporária é tratada por delegação (RN-418).

**Aceite.** **Dado** a APR0003310 pendente de Rodrigo, **Quando** Rodrigo é desativado, **Então** a APR vai a `cancelada` e nasce a APR0003330 para o gestor dele, com prazo novo.

## 5. Delegação

### RN-418. Delegação temporária com período (MVP)

**Regra.** Qualquer pessoa pode delegar suas aprovações a outra pessoa ativa, com data e hora de início e de fim (máximo de 90 dias). O administrador pode criar a delegação em nome de alguém (ex.: licença médica), ação auditada. Durante o período, novas APR do delegante aparecem também para o delegado. Fora do período, nada muda.

**Aceite.** **Dado** Rodrigo com delegação para Sílvia Prado de 14/12/2026 a 08/01/2027, **Quando** uma APR para Rodrigo é criada em 15/12/2026, **Então** ela aparece em "Minhas aprovações" de Rodrigo e de Sílvia, com a indicação "Delegada por Rodrigo Pires".

### RN-419. Escopo da delegação (MVP)

**Regra.** O escopo é "todas as aprovações" (padrão), "só requisições", "só mudanças" ou uma lista de itens de catálogo. Aprovações fora do escopo seguem só para o delegante.

**Aceite.** **Dado** a delegação de Rodrigo para Sílvia com escopo "só requisições", **Quando** chega uma APR de mudança para Rodrigo, **Então** ela aparece só para Rodrigo.

### RN-420. Limites do delegado (MVP)

**Regra.** O delegado não decide APR de registro em que ele é solicitante ou beneficiário (RN-415); essas ficam só com o delegante. Não há delegação em cadeia: se o delegado também delegou, as APR recebidas por delegação não passam adiante. Uma pessoa não delega para si mesma.

**Aceite.** **Dado** Sílvia como delegada de Rodrigo e solicitante do RITM0001380, **Quando** a APR do RITM0001380 é criada para Rodrigo, **Então** ela não aparece para Sílvia.

### RN-421. Decisão em nome de (MVP)

**Regra.** Quando o delegado decide, a APR registra "Aprovada por Sílvia Prado em nome de Rodrigo Pires", e a notificação ao solicitante mostra os dois nomes. O delegante continua podendo decidir enquanto a APR estiver pendente; vale a primeira decisão.

**Aceite.** **Dado** a APR pendente visível a Rodrigo e Sílvia, **Quando** os dois clicam em "Aprovar" quase ao mesmo tempo, **Então** só a primeira decisão é gravada (RN-018) e o segundo vê "Esta aprovação já foi decidida por Sílvia Prado."

### RN-422. Aprovações pendentes ao criar a delegação (MVP)

**Regra.** Ao criar a delegação, o delegante escolhe se as APR já pendentes no escopo também passam a aparecer para o delegado (padrão: sim). Ao terminar o período, APR ainda pendentes deixam de aparecer para o delegado.

**Aceite.** **Dado** Rodrigo com 2 APR pendentes, **Quando** cria a delegação para Sílvia mantendo o padrão, **Então** Sílvia passa a ver as 2 APR.

### RN-423. Delegação de atendimento (Fase 2)

**Regra.** Delegar a fila ou os registros atribuídos (não aprovações) fica para a fase 2. No MVP, ausência de agente é tratada pelo coordenador com reatribuição.

## 6. Decisão fora da tela do FeedSM

### RN-424. Aprovação por e-mail com link assinado (MVP)

**Regra.** O e-mail de aprovação traz os botões "Aprovar" e "Rejeitar", cada um com um link assinado de uso único, vinculado à APR, à decisão e ao aprovador, com validade de 72 horas (ou até a APR deixar de estar pendente). O link nunca grava a decisão sozinho: abre a página de confirmação (RN-425). Responder ao e-mail com "aprovado" não decide.

**Por quê.** Leitores de e-mail e antivírus abrem links automaticamente; decisão por GET seria disparada sem a pessoa.

**Aceite.** **Dado** o e-mail da APR0003310, **Quando** o filtro antivírus do servidor de e-mail abre o link "Aprovar", **Então** nada é decidido e a APR continua `pendente`.

### RN-425. Página de confirmação (MVP)

**Regra.** A página de confirmação exige sessão autenticada do aprovador (sem sessão, login e retorno), confere que a pessoa logada é o aprovador ou um delegado válido, mostra o resumo do pedido e o botão da decisão ("Aprovar pedido RITM0001311" ou "Rejeitar pedido RITM0001311", este com o campo de motivo). Link vencido, já usado ou de outra pessoa mostra "Este link não é mais válido. Abra suas aprovações no FeedSM." com o link para a lista.

**Aceite.** **Dado** o link de aprovação da APR0003310 aberto por Bruno, logado com a própria conta, **Quando** a página carrega, **Então** ele vê a mensagem de link inválido e nenhuma informação do pedido.

### RN-426. Aprovação por Slack e Teams (MVP)

**Regra.** No Slack, se o aprovador tem a conta vinculada à conta do FeedSM (vínculo feito por ele mesmo nas preferências, RN-468), a mensagem de aprovação traz botões "Aprovar" e "Rejeitar". O clique abre uma confirmação no próprio chat (com campo de motivo para rejeitar) e só então grava, conferindo no servidor do FeedSM a identidade vinculada e a validade da APR. Sem conta vinculada, a mensagem traz só o link para o FeedSM. No Teams, no MVP (P-022), o cartão do canal traz botões que abrem URL (`Action.OpenUrl`) e levam à página de confirmação do FeedSM (RN-425), com login obrigatório; decidir sem sair do Teams exige bot registrado no Entra ID do cliente e fica para a Fase 2. Aprovações de mudança emergencial e as marcadas "exige justificativa" nunca têm botão de decisão no chat, só o link (RN-591). Como o Slack entrega a interação de botões e modais é "a verificar" em https://api.slack.com/interactivity; o formato do Adaptive Card do Teams, em https://learn.microsoft.com/microsoftteams/platform/task-modules-and-cards/what-are-cards. Detalhes técnicos em RN-588 a RN-594 (`07-integracoes/saida-chat-email-whatsapp-sms.md`).

**Aceite.** **Dado** Rodrigo com a conta de Slack vinculada, **Quando** clica em "Rejeitar" na mensagem e envia o motivo, **Então** a APR0003310 vai a `rejeitada` com canal "Slack" registrado e a mensagem é atualizada para "Rejeitada por você em 08/12/2026 10:14". **Dado** Rodrigo recebendo o cartão da mesma aprovação num canal do Teams, **Quando** clica em "Aprovar", **Então** abre a página `/aprovacoes/APR0003310` do FeedSM, que pede login e um clique de confirmação, e a APR registra canal "Teams".

### RN-427. Canal registrado (MVP)

**Regra.** Toda decisão registra o canal (`app`, `email`, `slack`, `teams`) e aparece no histórico do registro.

**Aceite.** **Dado** a APR0003310 aprovada pelo link de e-mail, **Quando** o agente abre o histórico do RITM0001311, **Então** lê "Aprovado por Rodrigo Pires pelo e-mail em 08/12/2026 10:14".

### RN-428 a RN-449. Reservadas
