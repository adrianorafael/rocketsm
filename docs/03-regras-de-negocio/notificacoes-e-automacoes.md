# Notificações e automações

Este documento define quais eventos geram notificação no FeedSM, para quem, por quais canais (e-mail, Slack, Microsoft Teams e dentro do app, D-005), como a pessoa ajusta suas preferências, como o sistema agrupa mensagens e evita excesso, o idioma e os modelos de mensagem. A segunda parte descreve as automações "quando X, então Y", que ficam para a fase 2 (P-010); no MVP existem só as regras de notificação configuráveis e as ações automáticas fixas dos workflows. Faixa de IDs: RN-450 a RN-499. Detalhes técnicos de cada canal (provedor de e-mail, APIs de Slack e Teams, webhooks de saída) estão em RN-580 a RN-599, em `07-integracoes/`.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Textos de mensagem são propostas, a revisar na pesquisa de linguagem da spec.

## 1. Eventos e canais

### RN-450. Catálogo de eventos (MVP)

**Regra.** Eventos que geram notificação, com destinatários e canais ligados de fábrica:

| Evento | Destinatários | No app | E-mail | Slack ou Teams |
| --- | --- | --- | --- | --- |
| Registro criado | Solicitante (confirmação); grupo atribuído | Sim | Solicitante: sim. Grupo: não | Canal do grupo, se configurado |
| Registro atribuído | Responsável novo; grupo novo quando sem responsável | Sim | Sim | Mensagem direta, se vinculado |
| Nota pública | Solicitante, beneficiário, pessoas em cópia, responsável (quando o autor não é ele) | Sim | Sim | Mensagem direta ao responsável, se vinculado |
| Nota interna para o time | Responsável e mencionados | Sim, com trecho | Só aviso sem conteúdo (RN-356) | Só aviso sem conteúdo |
| Mudança de estado | Solicitante e beneficiário (estados visíveis a eles); responsável | Sim | Solicitante: só resolvido, concluído, rejeitado, cancelado, em espera aguardando usuário. Responsável: não | Não |
| Aprovação pedida | Aprovador e delegados | Sim | Sim, com botões (RN-424) | Sim, com botões (RN-426) |
| Aprovação decidida | Solicitante, responsável | Sim | Sim | Não |
| SLA em risco (75%) ou violado | Responsável, coordenador (RN-323 a RN-327) | Sim | Sim | Mensagem direta |
| SLA a 50% | Responsável ou grupo | Sim | Não | Não |
| Mencionado | Pessoa mencionada | Sim | Sim | Mensagem direta |
| Incidente grave declarado | Ver RN-175 | Sim | Sim | Sim, sem agrupamento |

Eventos de lote de demonstração não saem do app (RN-658).

**Aceite.** **Dado** uma pessoa sem nenhuma preferência alterada, **Quando** é designada aprovadora da APR0003310, **Então** recebe a notificação no app e o e-mail com os botões "Aprovar" e "Rejeitar".

### RN-451. Canais (MVP)

**Regra.** Canais do MVP: dentro do app (sino e feed), e-mail, Slack e Teams (D-005). O Slack entrega para mensagem direta à pessoa que vinculou a própria conta (RN-468) e para o canal do grupo; o Teams, no MVP, entrega só para o canal do grupo, pelo fluxo do app Workflows (P-022), e a mensagem direta no Teams chega com o bot, na Fase 2. Os canais de grupo são configurados pelo administrador por grupo. WhatsApp e SMS são fase 3.

**Aceite.** **Dado** o grupo "Infraestrutura" com o canal "#infra-chamados" configurado, **Quando** um INC é atribuído ao grupo sem responsável, **Então** a mensagem aparece no canal com número, título, prioridade e link.

### RN-452. Preferências do usuário (MVP)

**Regra.** Cada pessoa liga ou desliga, por evento e por canal, as notificações que recebe, numa grade em "Perfil > Notificações". O administrador define o padrão da instalação. As exceções obrigatórias estão em RN-453.

**Aceite.** **Dado** o agente Lucas que desligou o e-mail de "Registro atribuído", **Quando** um INC é atribuído a ele, **Então** ele recebe só a notificação no app e no Slack.

### RN-453. Notificações que não se desligam (MVP)

**Regra.** Não podem ser desligadas: no app, todas; por pelo menos um canal fora do app, "Aprovação pedida", "Incidente grave declarado" (para quem é destinatário) e, para o solicitante, a confirmação de criação e a resolução do registro. A grade mostra esses itens com a explicação "Obrigatória: você precisa saber disso para o pedido andar."

**Aceite.** **Dado** Rodrigo tentando desligar e-mail e Slack de "Aprovação pedida", **Quando** desliga o último canal, **Então** recebe "Mantenha pelo menos um canal para aprovações." e o canal continua ligado.

### RN-454. Quem causou o evento não é notificado (MVP)

**Regra.** A pessoa que causou o evento não recebe notificação dele (quem escreveu a nota, quem se atribuiu, quem aprovou). Exceção: confirmação de criação para o solicitante que abriu pelo portal ou e-mail.

**Aceite.** **Dado** Lucas que assume o INC0004512, **Quando** a atribuição é gravada, **Então** Lucas não recebe "Registro atribuído a você".

### RN-455. Notificação de nota pública (MVP)

**Regra.** A notificação de nota pública leva o texto inteiro da nota (até 5.000 caracteres; acima, trecho e link), os anexos como links autenticados (nunca o arquivo anexado ao e-mail) e o cabeçalho de resposta que permite responder por e-mail (RN-353). É enviada 60 segundos depois da criação (RN-365).

**Aceite.** **Dado** uma nota pública com um PDF, **Quando** o e-mail é enviado ao solicitante, **Então** o PDF aparece como link que exige login, e não como anexo do e-mail.

### RN-456. Menção (MVP)

**Regra.** Ser mencionado gera notificação imediata (fora do agrupamento de RN-462), respeitando as regras de quem pode ser mencionado (RN-362, RN-363) e o aviso sem conteúdo para nota interna (RN-356).

**Aceite.** **Dado** Juliana mencionada numa nota pública do INC0004512, **Quando** a nota é gravada, **Então** Juliana recebe "Lucas Ferreira mencionou você no INC0004512" com o trecho da nota.

### RN-457. Conteúdo mínimo de toda notificação (MVP)

**Regra.** Toda notificação contém: número e tipo do registro, título (exceto registro sensível em canal compartilhado, RN-031), o que aconteceu em uma frase, quem fez, quando (no fuso do destinatário, RN-014) e um link direto que exige login. Nunca contém: nota interna (RN-355), variáveis marcadas como dado pessoal (RN-066), senhas ou tokens.

**Aceite.** **Dado** o RITM0001340 sensível, **Quando** a notificação de atribuição vai para o canal do grupo no Teams, **Então** contém "RITM0001340 atribuído a RH Operações" e o link, sem o título.

### RN-459 a RN-461. Reservadas

## 2. Agrupamento e anti-spam

### RN-462. Agrupamento por registro (MVP)

**Regra.** Eventos do mesmo registro para o mesmo destinatário e o mesmo canal fora do app, ocorridos em até 2 minutos, são enviados numa única mensagem com a lista ("INC0004512: 3 atualizações"), conforme RN-599. Não são agrupados: aprovação pedida, menção, incidente grave e SLA violado. No app, cada evento aparece separado.

**Aceite.** **Dado** um agente que muda estado, prioridade e escreve uma nota pública no INC0004512 em 90 segundos, **Quando** os eventos são processados, **Então** o solicitante recebe um único e-mail com a nota pública e a mudança de estado visível a ele.

### RN-463. Limite por destinatário (MVP)

**Regra.** Cada destinatário recebe no máximo 20 e-mails por hora do FeedSM. Acima disso, os eventos seguintes da hora são reunidos num resumo enviado ao fim da hora ("Você tem 14 atualizações em 9 registros"). Aprovações e incidente grave não contam no limite.

**Por quê.** Integração mal configurada ou atribuição em massa não podem inundar a caixa de ninguém.

**Aceite.** **Dado** um coordenador que recebeu 20 e-mails entre 10h00 e 10h40, **Quando** surgem mais 5 eventos até 11h00, **Então** ele recebe um único resumo às 11h00 com os 5 eventos.

### RN-464. Proteção contra laço de e-mail (MVP)

**Regra.** Mensagens recebidas com sinais de resposta automática não geram nota nem notificação nova, e o FeedSM nunca responde a elas. Os cabeçalhos e limites que identificam esses e-mails estão em RN-579 (`07-integracoes/entrada-api-webhooks-email.md`).

**Aceite.** **Dado** o solicitante com resposta automática de férias ligada, **Quando** recebe uma notificação e a resposta automática volta ao FeedSM, **Então** nenhuma nota é criada e nenhum novo e-mail é enviado.

## 3. Idioma e modelos de mensagem

### RN-458. Idioma (MVP)

**Regra.** Notificações são em português do Brasil (P-016), com textos externalizados para i18n. Na fase 3, o idioma segue a preferência do destinatário (inglês e espanhol).

**Aceite.** **Dado** qualquer notificação do MVP, **Quando** é gerada, **Então** os textos vêm do arquivo de mensagens pt-BR, não de texto fixo no código.

### RN-465. Modelos de mensagem (MVP)

**Regra.** Cada evento e canal tem um modelo de mensagem de fábrica, editável pelo administrador (assunto e corpo), com variáveis da lista permitida: `{{numero}}`, `{{tipo}}`, `{{titulo}}`, `{{estado}}`, `{{autor}}`, `{{quando}}`, `{{link}}`, `{{nota_publica}}`, `{{previsao}}`, `{{portal}}`, `{{solicitante}}`, `{{beneficiario}}`. Não existem variáveis de nota interna, de auditoria ou de dados pessoais do formulário; o editor recusa variável fora da lista. O modelo é renderizado com escape de saída. "Restaurar modelo de fábrica" desfaz edições.

**Aceite.** **Dado** o administrador editando o modelo de "Nota pública", **Quando** insere `{{nota_interna}}`, **Então** o editor recusa com "Variável inexistente. Use uma das variáveis da lista."

### RN-466. Identidade visual do e-mail (MVP)

**Regra.** O e-mail usa o nome e o logotipo do portal de origem do registro (ou do portal principal) e o remetente configurado na instalação. O texto segue a regra R17 da skill: sem travessão, botões com verbo ("Ver incidente", "Aprovar pedido").

**Aceite.** **Dado** um RITM do portal "RH", **Quando** a confirmação é enviada, **Então** o e-mail mostra o logotipo do portal RH.

## 4. Slack e Teams

### RN-467. Canal de grupo (MVP)

**Regra.** O administrador associa a cada grupo um canal de Slack ou Teams (opcional) e escolhe os eventos enviados ao canal entre: registro criado no grupo, registro atribuído ao grupo sem responsável, SLA em risco, SLA violado, incidente grave. Mensagens de canal respeitam RN-031 (sensível) e RN-457. No Teams, o MVP publica no canal pelo fluxo do app Workflows cadastrado para o grupo (RF-383, P-022); bot com mensagem proativa fica para a Fase 2. Como cada plataforma publica em canal é "a verificar": Slack em https://api.slack.com/messaging e Workflows do Teams em https://learn.microsoft.com/microsoftteams/platform/.

**Aceite.** **Dado** o grupo "Redes" com canal no Teams e só o evento "SLA violado" ligado, **Quando** um INC do grupo é criado, **Então** nada é enviado ao canal.

### RN-468. Vínculo da conta de chat (MVP)

**Regra.** A pessoa vincula a própria conta de Slack nas preferências, por um fluxo de autorização iniciado no FeedSM. Sem vínculo, não recebe mensagem direta nem decide aprovação pelo chat. No Teams, o MVP não tem mensagem direta nem vínculo de conta: os cartões vão aos canais dos grupos e os botões abrem páginas do FeedSM com login (P-022); vínculo e mensagem direta no Teams chegam com o bot, na Fase 2. O administrador não vincula conta de outra pessoa, mas pode remover qualquer vínculo, com auditoria (RN-589). Desvincular é imediato. O fluxo de vínculo está em RN-588.

**Aceite.** **Dado** Rodrigo sem conta de Slack vinculada, **Quando** uma APR é criada para ele, **Então** nenhuma mensagem direta é enviada no Slack e ele recebe o e-mail.

### RN-469. Ações pelo chat (MVP)

**Regra.** No Slack, pela mensagem direta ou pelo cartão do canal, a pessoa vinculada pode: "Assumir" um registro do seu grupo, "Aprovar" e "Rejeitar" (RN-426) e "Abrir no FeedSM". No Teams, no MVP, os mesmos botões abrem a página de confirmação do FeedSM (P-022). Cada ação é revalidada no servidor do FeedSM com as permissões atuais da pessoa, como se viesse da tela.

**Aceite.** **Dado** Lucas que saiu do grupo "Service Desk N1" depois de receber a mensagem, **Quando** clica em "Assumir", **Então** a ação é recusada e a mensagem é atualizada para "Você não faz mais parte do grupo deste registro."

### RN-470. Falha de entrega (MVP)

**Regra.** Falha temporária de entrega é tentada de novo até 5 vezes com intervalo crescente (1, 5, 15, 60 e 240 minutos). Falha definitiva (endereço inexistente, conta desvinculada) registra o erro e marca o canal da pessoa como "com problema" nas preferências, sem tentar de novo. A notificação no app sempre existe, independente dos outros canais.

**Aceite.** **Dado** o Slack fora do ar por 10 minutos, **Quando** uma mensagem falha às 10h00, **Então** é tentada às 10h01 e às 10h06, e entregue na tentativa que encontrar o serviço disponível.

## 5. Regras de notificação no MVP

### RN-471. Regras de notificação configuráveis (MVP)

**Regra.** No MVP, o administrador cria regras de notificação adicionais com: evento do catálogo (RN-450), condição simples (tipo de registro, prioridade, grupo, serviço, item de catálogo, combinadas com E) e destinatário (pessoa, grupo, coordenador do grupo, dono do serviço, canal de grupo). Essas regras só notificam: não mudam registros. É a ponte para as automações da fase 2.

**Exemplo.** "Quando um INC P1 do serviço ERP Protheus for criado, notificar a dona do serviço Fernanda Rocha."

**Aceite.** **Dado** a regra do exemplo, **Quando** nasce um INC P1 com serviço "ERP Protheus", **Então** Fernanda recebe a notificação pelos canais de preferência dela, e um INC P2 do mesmo serviço não a notifica.

### RN-472. Horário silencioso (Fase 2)

**Regra.** A pessoa define um horário sem notificações fora do app (ex.: 20h às 7h), exceto incidente grave e aprovação emergencial.

### RN-473 a RN-479. Reservadas

## 6. Automações "quando X, então Y" (Fase 2)

### RN-480. Conceito de automação (Fase 2)

**Regra.** Uma automação tem nome, tipo de registro, gatilho (RN-481), condições (RN-482), ações (RN-483), situação (ativa ou inativa) e ordem de execução. Só o administrador cria e edita. As ações automáticas fixas dos workflows do MVP (derivação da REQ, cascata, fechamento automático, escalonamento de SLA) continuam fora do editor e não podem ser desligadas por automação.

**Aceite.** **Dado** o administrador na fase 2, **Quando** cria uma automação, **Então** escolhe entre os gatilhos, condições e ações listados nas regras seguintes, sem campo de código livre.

### RN-481. Gatilhos (Fase 2)

**Regra.** Gatilhos disponíveis: registro criado; campo alterado (estado, prioridade, grupo, responsável, serviço); nota pública recebida do solicitante; aprovação decidida; SLA atingiu percentual; registro parado no estado por N horas úteis; horário agendado (diário ou semanal, para varreduras).

**Aceite.** **Dado** o gatilho "registro parado no estado por 48 horas úteis", **Quando** um INC fica 48 h úteis em `em_espera` com `aguardando_fornecedor`, **Então** a automação dispara uma vez para aquele registro.

### RN-482. Condições (Fase 2)

**Regra.** Condições sobre campos do registro (os mesmos de RN-306, mais categoria, canal de origem, motivo de espera e contadores de reabertura e reatribuição), combinadas com E e OU em até dois níveis.

**Aceite.** **Dado** a condição "prioridade é P1 OU serviço é ERP Protheus", **Quando** um INC P3 do ERP é criado, **Então** a condição é verdadeira.

### RN-483. Ações (Fase 2)

**Regra.** Ações disponíveis: atribuir grupo ou responsável; mudar prioridade (com o motivo "automação" na auditoria); adicionar nota interna; adicionar nota pública a partir de modelo; adicionar pessoa em cópia; notificar; criar tarefa filha a partir de modelo; mudar estado apenas por transições permitidas do workflow (P-002) e com as mesmas guardas; chamar webhook de saída. Uma automação nunca aprova, nunca muda visibilidade de nota, nunca tira a marca de sensível e nunca exclui.

**Aceite.** **Dado** uma automação com a ação "mudar estado para resolvido" num INC com ITASK aberta, **Quando** dispara, **Então** a guarda de RN-160 recusa a transição e a falha fica no log da automação.

### RN-484. Exemplos de automação (Fase 2)

| # | Quando | Se | Então |
| --- | --- | --- | --- |
| 1 | INC criado | Categoria é "Hardware > Impressora" e localidade do solicitante é "Matriz" | Atribuir ao grupo "Suporte de Campo Matriz" |
| 2 | INC em `em_espera` com `aguardando_usuario` há 3 dias úteis | Sem resposta do solicitante | Nota pública do modelo "Lembrete de retorno" |
| 3 | RITM concluído | Item é "Notebook para novo colaborador" | Criar RITM "Treinamento de integração" para o mesmo beneficiário |
| 4 | SLA atingiu 90% | Prioridade é P1 | Notificar o canal "#incidentes-graves" e adicionar o gerente de TI em cópia |
| 5 | INC criado por e-mail | Remetente é do domínio de um fornecedor cadastrado | Adicionar nota interna "Aberto por fornecedor" e atribuir ao grupo "Gestão de Fornecedores" |
| 6 | CHG fechada | Resultado é `falha` | Criar PRB a partir da CHG e notificar o gestor de mudanças |

### RN-485. Proteção contra laço (Fase 2)

**Regra.** Uma automação não dispara por mudança feita por ela mesma; uma cadeia de automações para depois de 5 execuções encadeadas no mesmo registro, registrando "Cadeia de automações interrompida" e notificando o administrador. Cada automação executa no máximo 100 vezes por hora; acima disso, é desativada e o administrador é avisado.

**Aceite.** **Dado** duas automações que se acionam mutuamente, **Quando** a cadeia chega a 5 execuções no INC0004512, **Então** a sexta não roda e o administrador recebe o aviso.

### RN-486. Automação respeita privacidade e auditoria (Fase 2)

**Regra.** Toda mudança feita por automação aparece na auditoria com autor "automação: <nome>". Notas públicas de automação usam só os modelos e variáveis de RN-465. Webhook de saída de automação segue RN-357 (sem notas internas).

**Aceite.** **Dado** a automação do exemplo 1, **Quando** atribui o INC, **Então** a auditoria mostra "Grupo: Service Desk N1 para Suporte de Campo Matriz, por automação: Impressoras da Matriz".

### RN-487. Simulação antes de ativar (Fase 2)

**Regra.** Antes de ativar, o administrador pode "Simular nos últimos 7 dias", que mostra quantos e quais registros teriam disparado a automação, sem alterar nada.

**Aceite.** **Dado** uma automação nova, **Quando** o administrador simula, **Então** vê "Teria disparado em 23 registros" com a lista, e nenhum registro é alterado.

### RN-488 a RN-499. Reservadas
