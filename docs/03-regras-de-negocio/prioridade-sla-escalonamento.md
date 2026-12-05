# Prioridade, SLA e escalonamento

Este documento define como o FeedSM calcula a prioridade de um registro, quais acordos de nível de serviço (SLA) se aplicam, como o relógio de cada SLA corre, pausa e para, e o que acontece quando um prazo se aproxima do vencimento ou vence. É a fonte única dos números de prazo: os demais documentos de regras citam estas regras e não repetem os valores. Faixa de IDs: RN-300 a RN-349. Premissas usadas: D-007 (SLA padrão mais SLAs do administrador), P-002 (estados fixos), P-014 (fuso e calendário).

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Os números de registro e nomes são fictícios.

## 1. Prioridade

### RN-300. Matriz impacto x urgência (MVP)

**Regra.** A prioridade de INC, RITM, PRB e das tarefas é calculada pela matriz abaixo a partir de `impacto` e `urgencia`. O valor calculado é gravado no registro (`prioridade`) e recalculado sempre que impacto ou urgência mudam.

| Impacto \ Urgência | `alta` | `media` | `baixa` |
| --- | --- | --- | --- |
| `alto` | P1 (crítica) | P2 (alta) | P3 (média) |
| `medio` | P2 (alta) | P3 (média) | P4 (baixa) |
| `baixo` | P3 (média) | P4 (baixa) | P4 (baixa) |

**Por quê.** Matriz 3x3 é a forma ITIL mais conhecida e cabe num teste de tabela.

**Exemplo.** O ERP fora do ar para o faturamento inteiro (impacto `alto`) com fechamento do mês hoje (urgência `alta`) vira P1.

**Aceite.** **Dado** o INC0004512 com impacto `medio` e urgência `media` (P3), **Quando** o agente Lucas Ferreira muda a urgência para `alta`, **Então** a prioridade passa a P2, a mudança aparece na auditoria com valor anterior e novo, e os relógios de SLA são recalculados conforme RN-321.

### RN-301. Quem informa impacto e urgência (MVP)

**Regra.** No portal, o solicitante informa só a urgência, por uma pergunta em linguagem simples ("Isso impede seu trabalho agora?" com as respostas "Sim, estou parado", "Consigo trabalhar com dificuldade", "Não atrapalha agora", que mapeiam para `alta`, `media`, `baixa`). O impacto nasce `baixo` para registros do portal e e-mail, e `medio` para registros criados por agente, e o agente ajusta na triagem. Registros vindos de integração recebem impacto e urgência do mapeamento da origem (ver RN-561). Itens de catálogo têm prioridade padrão própria (RN-330).

**Por quê.** O solicitante sabe quanto aquilo o atrapalha; quem mede o alcance no negócio é o time.

**Exemplo.** Mariana Costa abre pelo portal "Impressora do 3º andar não imprime" e responde "Consigo trabalhar com dificuldade": urgência `media`, impacto `baixo`, P4.

**Aceite.** **Dado** um incidente aberto pelo portal com a resposta "Sim, estou parado", **Quando** o registro é criado, **Então** ele nasce com urgência `alta`, impacto `baixo` e prioridade P3.

### RN-302. Ajuste manual de prioridade fora da matriz (MVP)

**Regra.** Só `coordenador` e `gestor_de_mudancas` (este apenas em CHG e CTASK) podem fixar uma prioridade diferente da calculada. O ajuste exige motivo em texto (mínimo 10 caracteres), marca o campo `prioridade_ajustada = true` e é registrado na auditoria. Enquanto o ajuste estiver ativo, mudanças de impacto ou urgência não recalculam a prioridade; o botão "Voltar à prioridade calculada" desfaz o ajuste.

**Por quê.** Há casos legítimos (diretoria, evento externo), mas eles precisam ficar visíveis em relatório.

**Exemplo.** O coordenador Rafael Souza sobe o INC0004520 de P3 para P2 com o motivo "Afeta a apresentação do diretor às 15h".

**Aceite.** **Dado** o INC0004520 em P3 calculada, **Quando** o agente sem papel de coordenador tenta mudar a prioridade para P2 sem alterar impacto ou urgência, **Então** o servidor recusa com a mensagem "Só o coordenador do grupo pode ajustar a prioridade fora da matriz. Altere o impacto ou a urgência, ou peça ao coordenador." e nada é gravado.

## 2. SLA padrão e SLAs do administrador

### RN-303. SLA padrão ITIL proposto (MVP)

**Regra.** Toda instalação nasce com as definições de SLA abaixo, ativas e editáveis pelo administrador (D-007). "Úteis" significa contado no calendário de expediente padrão (RN-318), em que um dia útil tem 10 horas (08h00 às 18h00); "corridas" significa 24 horas por dia, 7 dias por semana.

| Tipo | Prioridade | Resposta | Resolução | Contagem |
| --- | --- | --- | --- | --- |
| INC | P1 | 15 min | 4 h | corridas |
| INC | P2 | 30 min | 8 h | úteis |
| INC | P3 | 4 h | 30 h (3 dias úteis) | úteis |
| INC | P4 | 8 h | 50 h (5 dias úteis) | úteis |
| RITM | P1 | 1 h | 8 h | úteis |
| RITM | P2 | 4 h | 20 h (2 dias úteis) | úteis |
| RITM | P3 | 8 h | 50 h (5 dias úteis) | úteis |
| RITM | P4 | 16 h | 100 h (10 dias úteis) | úteis |
| SCTASK | P1 | não se aplica | 4 h | úteis |
| SCTASK | P2 | não se aplica | 8 h | úteis |
| SCTASK | P3 | não se aplica | 20 h (2 dias úteis) | úteis |
| SCTASK | P4 | não se aplica | 40 h (4 dias úteis) | úteis |
| ITASK | P1 | não se aplica | 2 h | corridas |
| ITASK | P2 | não se aplica | 4 h | úteis |
| ITASK | P3 | não se aplica | 16 h | úteis |
| ITASK | P4 | não se aplica | 32 h | úteis |
| PRB | P1 | 4 h | não se aplica | úteis |
| PRB | P2 | 8 h | não se aplica | úteis |
| PRB | P3 | 20 h | não se aplica | úteis |
| PRB | P4 | 40 h | não se aplica | úteis |
| PTASK, CTASK, CHG, REQ | todas | não se aplica | não se aplica | não se aplica |

Para PRB, "resposta" é o prazo para sair de `novo` (início da análise). CHG é governada pela janela planejada (RN-255, RN-272 a RN-275), não por SLA. REQ não tem relógio próprio (RN-309). O prazo de decisão de uma aprovação não é SLA: está em RN-412.

**Por quê.** D-007 pede uma proposta pronta. Os valores seguem a prática comum de Service Desk interno no porte D-003 e devem ser validados pelo Product Owner no portão da fase.

**Exemplo.** Um RITM P3 aberto numa segunda às 9h tem resolução prevista para a segunda seguinte às 9h, se não houver feriado nem pausa.

**Aceite.** **Dado** uma instalação recém-provisionada, **Quando** o administrador abre "Administração > SLA", **Então** vê as 28 definições da tabela acima (uma por tipo, prioridade e métrica) com o selo "Padrão FeedSM", todas ativas.

### RN-304. Horas corridas e horas úteis (MVP)

**Regra.** Cada definição de SLA diz se conta em horas corridas (calendário `24x7`) ou úteis (um calendário de expediente nomeado). P1 de INC e ITASK conta em horas corridas por padrão; todo o resto, em horas úteis. Metas são guardadas em minutos.

**Por quê.** Indisponibilidade crítica não espera a segunda-feira; pedido de acesso espera.

**Exemplo.** INC P1 aberto na sexta-feira 25/12/2026 às 22h vence no sábado 26/12/2026 às 2h, mesmo sendo feriado.

**Aceite.** **Dado** o INC0004530 P1 aberto em 25/12/2026 às 22h00, **Quando** o relógio de resolução é criado, **Então** o prazo gravado é 26/12/2026 às 02h00 (horário de Brasília).

### RN-305. SLA criado pelo administrador (MVP)

**Regra.** O administrador cria, edita, duplica e desativa definições de SLA. Cada definição tem: nome, tipo de registro, métrica (`resposta` ou `resolucao`), meta em minutos, calendário (`24x7` ou um calendário de expediente), condições de aplicação (RN-306), motivos de espera que pausam (padrão herdado de RN-314), ordem de avaliação (número inteiro) e situação (ativa ou inativa). Definições nunca são excluídas fisicamente: desativar é o caminho.

**Exemplo.** "Diretoria: INC resolução 4 h úteis", tipo INC, métrica resolução, condição "solicitante no grupo Diretoria", ordem 10.

**Aceite.** **Dado** a definição "Diretoria: INC resolução 4 h úteis" ativa, **Quando** o administrador clica em "Desativar definição", **Então** a definição deixa de ser escolhida para novos relógios, os relógios já criados com ela continuam até parar, e a auditoria registra quem desativou e quando.

### RN-306. Condições de aplicação (MVP)

**Regra.** As condições de uma definição combinam, sempre com E, um ou mais destes campos: prioridade (lista), grupo atribuído, item de catálogo, categoria, serviço afetado, portal de origem, grupo do solicitante, sinal de item sensível. Condição em branco significa "qualquer valor". Combinações com OU são feitas criando duas definições.

**Por quê.** Só E mantém a avaliação previsível e testável (D-024).

**Exemplo.** Definição "RITM Acessos ERP P3: 20 h" com condições item = "Acesso ao ERP" e prioridade = P3.

**Aceite.** **Dado** a definição com condições item = "Acesso ao ERP" e prioridade = P3, **Quando** é criado o RITM0001311 do item "Acesso ao ERP" com prioridade P4, **Então** essa definição não se aplica e o relógio usa a próxima definição compatível.

### RN-307. Prioridade entre definições (MVP)

**Regra.** Para cada registro e cada métrica, no máximo uma definição fica ativa por vez. A escolha percorre as definições ativas do tipo e da métrica cujas condições são todas atendidas, nesta ordem: (1) menor número de ordem; (2) em empate, a que tem mais condições preenchidas; (3) em novo empate, a criada mais recentemente. As definições "Padrão FeedSM" têm ordem 1000, então qualquer definição do administrador com ordem menor vence. Se nenhuma se aplica, o registro fica sem aquela métrica e o painel mostra "Sem SLA de resolução".

**Exemplo.** O RITM0001311 (item "Acesso ao ERP", P3) atende "RITM Acessos ERP P3: 20 h" (ordem 50) e "RITM P3 padrão: 50 h" (ordem 1000): vale a de 20 h.

**Aceite.** **Dado** duas definições compatíveis com ordem 50 e 1000, **Quando** o RITM0001311 entra em `aberto`, **Então** é criado um único relógio de resolução com meta de 20 horas úteis, e o campo `definicao_sla_id` aponta para a de ordem 50.

### RN-308. Alteração de definição não é retroativa (MVP)

**Regra.** Editar a meta, o calendário ou as condições de uma definição afeta só relógios criados depois da gravação. Relógios em curso mantêm a meta com que nasceram, exceto no recálculo por mudança de prioridade (RN-321), que reavalia a definição com as regras vigentes.

**Por quê.** Mudar o passado invalida relatórios de cumprimento já apresentados.

**Aceite.** **Dado** o INC0004512 com relógio de resolução de 8 h úteis em curso, **Quando** o administrador muda a definição INC P2 para 6 h úteis, **Então** o relógio do INC0004512 continua com 8 h e um INC P2 criado depois nasce com 6 h.

## 3. Níveis do SLA

### RN-309. O SLA do pedido e o SLA da tarefa (MVP)

**Regra.** Cada registro tem os próprios relógios. O solicitante e o beneficiário veem só os relógios do registro que abriram ou de que são beneficiários: RITM (nunca a REQ, que não tem relógio) e INC. O time vê, na tarefa, o relógio da tarefa e, como informação de contexto, o prazo do pai. Os relógios do pai e das tarefas são independentes: a tarefa vencer não viola o pai, e o pai vencer não viola a tarefa.

**Por quê.** O compromisso com o usuário é o do pedido; o compromisso interno entre times é o da tarefa (D-007 e prompt mestre).

**Exemplo.** O RITM0001311 tem resolução até 14/12/2026 às 9h; a SCTASK0002047 de "Criar usuário no ERP" tem resolução própria de 20 h úteis.

**Aceite.** **Dado** o RITM0001311 com a SCTASK0002047 vencida há 2 horas e o próprio prazo ainda a 3 dias, **Quando** a solicitante Ana Ribeiro abre o RITM no portal, **Então** ela vê "Previsão de atendimento: 14/12/2026 às 09h00" e nenhuma informação da tarefa vencida.

### RN-310. O que o solicitante vê do SLA (MVP)

**Regra.** No portal, o solicitante vê só a previsão de resolução, em data e hora no fuso dele, com os textos "Previsão de atendimento: <data e hora>", "Pausado: aguardando sua resposta" (quando o motivo for `aguardando_usuario`) ou "Pausado" (demais motivos). Não vê porcentagem, metas, nome da definição nem violação.

**Por quê.** Previsão ajuda o usuário a planejar; métrica interna gera discussão sem ajudar ninguém.

**Aceite.** **Dado** o INC0004512 em `em_espera` com motivo `aguardando_usuario`, **Quando** o solicitante abre o registro, **Então** vê "Pausado: aguardando sua resposta" no lugar da previsão.

## 4. Relógio

### RN-311. Início do relógio (MVP)

**Regra.** O relógio de resposta e o de resolução começam:

| Tipo | Início |
| --- | --- |
| INC | Na criação do registro |
| RITM | Quando o RITM entra em `aberto` (depois da aprovação, ou na criação se não houver aprovação) |
| Tarefas | Quando a tarefa entra em `aberta` (nunca em `pendente`, RN-329) |
| PRB | Na criação do registro |

Se o início cai fora do expediente de uma definição em horas úteis, o relógio fica criado e começa a contar no próximo minuto de expediente.

**Exemplo.** RITM aprovado às 19h40 de uma terça começa a contar na quarta às 8h.

**Aceite.** **Dado** o RITM0001320 em `aguardando_aprovacao` desde segunda às 10h, **Quando** a aprovação é concedida na terça às 15h, **Então** os relógios de resposta e resolução começam na terça às 15h e o tempo em aprovação não é contado.

### RN-312. Parada do relógio de resposta (MVP)

**Regra.** O relógio de resposta para no primeiro destes eventos: o registro passa para `em_atendimento` (agente assumiu) ou um agente registra a primeira nota pública. Atribuir a um grupo ou a uma pessoa não para o relógio. O relógio de resposta não pausa.

**Por quê.** Resposta é contato real com o solicitante ou início real do trabalho.

**Aceite.** **Dado** o INC0004540 P2 criado às 10h00 com resposta de 30 min, **Quando** o agente escreve uma nota pública às 10h12 sem mudar o estado, **Então** o relógio de resposta para com 12 minutos decorridos e situação "Cumprido".

### RN-313. Parada do relógio de resolução (MVP)

**Regra.** O relógio de resolução para quando o registro chega a: INC em `resolvido`, `fechado` ou `cancelado`; RITM em qualquer terminal; tarefa em qualquer terminal. Registro cancelado tem o relógio marcado como "Cancelado" e fica fora do cálculo de cumprimento.

**Aceite.** **Dado** o INC0004512 com relógio de resolução em curso, **Quando** o agente o resolve, **Então** o relógio para, guarda o tempo útil decorrido e a situação "Cumprido" ou "Violado".

### RN-314. Pausa por motivo de espera (MVP)

**Regra.** O relógio de resolução pausa quando o registro entra em `em_espera` com um motivo marcado como "pausa SLA". Padrão de fábrica:

| `motivo_espera` | Pausa o SLA? | Justificativa |
| --- | --- | --- |
| `aguardando_usuario` | Sim | A espera depende do solicitante |
| `aguardando_aprovacao` | Sim | A decisão está fora do time |
| `aguardando_mudanca` | Sim | Depende de janela de mudança aprovada |
| `aguardando_fornecedor` | Não | O fornecedor faz parte do compromisso do time |
| `outro` | Não | Evita uso da espera para esconder atraso |

O administrador muda o padrão da instalação e cada definição de SLA pode sobrescrever a lista. Entrar em `em_espera` exige motivo; `outro` exige texto.

**Exemplo.** O INC0004512 (P2, 8 h úteis), aberto na segunda 07/12/2026 às 10h00, vai para `em_espera` com `aguardando_usuario` às 14h00 (4 h consumidas). O usuário responde na terça 08/12/2026 às 09h30 e o registro volta para `em_atendimento`. Restam 4 h úteis: novo prazo terça 08/12/2026 às 13h30.

**Aceite.** **Dado** o INC0004512 com prazo original 07/12/2026 às 18h00, **Quando** é pausado às 14h00 com `aguardando_usuario` e retomado em 08/12/2026 às 09h30, **Então** o novo prazo é 08/12/2026 às 13h30 e o painel mostrou "Pausado desde 14:00" durante a espera.

### RN-315. Retomada (MVP)

**Regra.** O relógio retoma quando o registro sai de `em_espera` ou quando o motivo muda para um que não pausa. Uma nota pública do solicitante num registro em `aguardando_usuario` muda o estado para `em_atendimento` e retoma o relógio automaticamente.

**Aceite.** **Dado** o INC0004512 em `em_espera` com `aguardando_usuario`, **Quando** o solicitante responde o e-mail de notificação, **Então** a resposta vira nota pública, o estado passa a `em_atendimento`, o relógio retoma e o responsável recebe a notificação "Resposta do solicitante".

### RN-316. Retomada na reabertura (MVP)

**Regra.** Quando um INC volta de `resolvido` para `em_atendimento`, ou um RITM ou tarefa é reaberto (RN-012), o relógio de resolução retoma de onde parou. O tempo entre a resolução e a reabertura não conta.

**Exemplo.** INC resolvido com 5 h de 8 h consumidas e reaberto dois dias depois tem 3 h restantes a partir da reabertura.

**Aceite.** **Dado** o INC0004550 resolvido com 5 h úteis consumidas de 8, **Quando** o solicitante clica em "Não foi resolvido" dois dias depois, **Então** o relógio retoma com 3 h úteis restantes a partir daquele momento.

### RN-317. Situações do relógio (MVP)

**Regra.** Cada relógio tem uma situação (coluna `relogios_sla.estado`) entre: `em_curso`, `pausado`, `cumprido`, `violado`, `cancelado`. `violado` é atribuído no momento em que o tempo decorrido ultrapassa a meta, mesmo com o relógio em curso, e não volta atrás. Um relógio violado continua contando até parar, para medir o atraso.

**Aceite.** **Dado** um relógio com meta de 8 h úteis e 8 h01 decorridas, **Quando** a avaliação de SLA (`privado.avaliar_slas`, pelo `pg_cron` ou pelo tique) roda, **Então** a situação passa a `violado`, o horário da violação fica gravado e o registro entra na lista "SLA violado" da fila.

## 5. Calendário

### RN-318. Calendário de expediente padrão (MVP)

**Regra.** Toda instalação nasce com o calendário "Expediente padrão": segunda a sexta, das 08h00 às 18h00, sem intervalo, no fuso da instalação (P-014). O administrador cria outros calendários (ex.: "Plantão 24x7", "Suporte de campo, 07h às 19h, segunda a sábado") e escolhe qual cada definição de SLA usa.

**Aceite.** **Dado** o calendário "Expediente padrão", **Quando** um relógio de 4 h úteis começa na sexta 11/12/2026 às 16h00, **Então** o prazo é segunda 14/12/2026 às 10h00.

### RN-319. Feriados (MVP)

**Regra.** Cada calendário tem uma lista de feriados (data e nome; dia inteiro). A instalação nasce com os feriados nacionais do ano corrente e do seguinte; feriados estaduais e municipais são cadastrados pelo administrador. Incluir ou remover um feriado recalcula os prazos dos relógios em curso que usam aquele calendário.

**Por quê.** Feriado municipal muda de cidade para cidade; o produto não tem como adivinhar.

**Aceite.** **Dado** um RITM com prazo em segunda 25/01/2027 às 12h00 calculado sem o feriado, **Quando** o administrador cadastra o feriado municipal "Aniversário de São Paulo" em 25/01/2027, **Então** o prazo é recalculado para terça 26/01/2027 às 12h00 e a auditoria do relógio registra o recálculo.

### RN-320. Fuso e exibição (MVP)

**Regra.** Prazos são gravados em UTC (`timestamptz`) e calculados no fuso do calendário. A tela mostra no fuso do perfil da pessoa, ou no fuso da instalação se o perfil não tiver um (detalhe em RN-014).

**Aceite.** **Dado** um prazo gravado como 2026-12-07T21:00:00Z num calendário de `America/Sao_Paulo`, **Quando** uma agente com perfil em `America/Manaus` abre o registro, **Então** vê "07/12/2026 17:00" e o colega em São Paulo vê "07/12/2026 18:00".

## 6. Recálculo

### RN-321. Recálculo ao mudar prioridade (MVP)

**Regra.** Quando a prioridade muda, o FeedSM reavalia a definição aplicável (RN-307) para os relógios ainda não parados. A nova meta vale a partir do início original, e o tempo já decorrido é mantido. Se o tempo decorrido já supera a nova meta, o relógio é marcado `violado` na hora da mudança, com o indicador "violado por reclassificação", que os relatórios separam das demais violações. Relógios de resposta já parados não mudam.

**Exemplo.** O INC0004560 P3 (30 h úteis) foi aberto na segunda 07/12/2026 às 09h00, com prazo na quinta 10/12/2026 às 09h00. Às 15h00 de segunda (6 h consumidas) a urgência sobe e ele vira P2 (8 h úteis): restam 2 h e o novo prazo é segunda às 17h00.

**Aceite.** **Dado** o INC0004560 P3 com 6 h úteis decorridas, **Quando** a prioridade passa a P2, **Então** a meta vira 8 h úteis, o prazo vira 07/12/2026 às 17h00 e a auditoria registra meta anterior e nova. **Dado** o mesmo INC com 9 h decorridas, **Quando** passa a P2, **Então** o relógio fica `violado` com o indicador "violado por reclassificação".

### RN-322. Recálculo por mudança de grupo, item ou serviço (MVP)

**Regra.** Mudanças em campos usados como condição (grupo, item, categoria, serviço) também reavaliam a definição, pelas mesmas regras de RN-321. Se a definição escolhida for a mesma, nada muda.

**Aceite.** **Dado** o INC0004561 com definição "INC P3 padrão: 30 h", **Quando** o serviço afetado muda para "ERP" e existe a definição "ERP: INC P3 12 h" com ordem 20, **Então** a meta passa a 12 h úteis contadas desde a criação.

## 7. Escalonamento

### RN-323. Escalonamento em 50% (MVP)

**Regra.** Ao atingir 50% da meta de resolução, o FeedSM notifica o responsável pelo registro; se não houver responsável, notifica os membros do grupo atribuído. Notificação pelos canais de preferência de cada pessoa (RN-452).

**Aceite.** **Dado** o INC0004512 P2 com meta de 8 h úteis e responsável Lucas Ferreira, **Quando** se completam 4 h úteis, **Então** Lucas recebe "INC0004512 atingiu 50% do prazo de resolução. Vence às 18:00." e o evento fica no histórico de SLA do registro.

### RN-324. Escalonamento em 75% (MVP)

**Regra.** Ao atingir 75% da meta de resolução, o FeedSM notifica o coordenador do grupo atribuído (e o responsável, de novo), e o registro ganha a marca "SLA em risco" na fila e no kanban.

**Aceite.** **Dado** o RITM0001325 com meta de 40 h úteis (definição específica), **Quando** se completam 30 h úteis, **Então** a coordenadora Patrícia Lima recebe a notificação de risco e o cartão do RITM no kanban mostra o selo "SLA em risco".

### RN-325. Escalonamento em 100% e registro de violação (MVP)

**Regra.** Ao atingir 100% da meta, o relógio passa a `violado` (RN-317), a violação é gravada em o registro de violações (tabela a definir em `05-dados/`; hoje o modelo tem `relogios_sla`) (registro, definição, meta, momento, responsável e grupo no momento) e o coordenador é notificado. Se o registro estiver sem responsável, ele é atribuído ao coordenador do grupo (RN-326). A violação não pode ser apagada nem editada, nem pelo administrador; pode receber uma justificativa em texto do coordenador, que aparece nos relatórios ao lado da violação.

**Por quê.** Indicador de SLA só tem valor se ninguém consegue maquiá-lo.

**Aceite.** **Dado** o INC0004570 sem responsável, no grupo "Service Desk N1" coordenado por Rafael Souza, **Quando** o prazo de resolução vence, **Então** o relógio fica `violado`, a violação é registrada, o responsável passa a ser Rafael Souza e ele recebe "INC0004570 violou o SLA de resolução e foi atribuído a você.".

### RN-326. Reatribuição ao coordenador (MVP)

**Regra.** A reatribuição automática ao coordenador acontece só em 100% e só quando não há responsável. Com responsável, o FeedSM apenas notifica. Cada definição de SLA pode desligar a reatribuição. Grupo sem coordenador: a notificação vai para os administradores e a reatribuição não acontece.

**Por quê.** Tirar o registro de quem está trabalhando nele no meio de um P1 atrapalha mais do que ajuda.

**Aceite.** **Dado** o INC0004571 com responsável Lucas Ferreira, **Quando** o SLA vence, **Então** o responsável continua sendo Lucas e o coordenador recebe a notificação de violação.

### RN-327. Escalonamento do relógio de resposta (MVP)

**Regra.** O relógio de resposta só escalona em 100%: notifica o coordenador e registra a violação de resposta, sem reatribuir.

**Aceite.** **Dado** o INC0004580 P1 sem resposta em 15 minutos, **Quando** o prazo de resposta vence, **Então** o coordenador do grupo recebe "INC0004580 está sem resposta há 15 minutos." e a violação de resposta é registrada.

### RN-328. Escalonamento manual (MVP)

**Regra.** O agente pode clicar em "Escalar para o coordenador" em qualquer registro do seu grupo, com motivo obrigatório. A ação notifica o coordenador, registra o evento e não muda prioridade nem responsável. O coordenador pode reatribuir ou subir a prioridade (RN-302).

**Aceite.** **Dado** o INC0004512 com responsável Lucas Ferreira, **Quando** ele escala com o motivo "Preciso de acesso de administrador ao firewall", **Então** o coordenador recebe a notificação com o motivo e o histórico registra "Escalado ao coordenador por Lucas Ferreira".

## 8. Casos particulares

### RN-329. Tarefa pendente não conta SLA (MVP)

**Regra.** Tarefas em `pendente` (aguardando predecessora no modelo de tarefas) não têm relógio em curso. O relógio é criado quando a tarefa passa para `aberta`.

**Aceite.** **Dado** a SCTASK0002048 em `pendente` atrás da SCTASK0002047 há dois dias, **Quando** a SCTASK0002047 é concluída, **Então** a SCTASK0002048 passa a `aberta` e só então seu relógio de 20 h úteis começa.

### RN-330. SLA e prioridade padrão do item de catálogo (MVP)

**Regra.** Cada item de catálogo tem prioridade padrão (padrão de fábrica P3) e pode apontar uma definição de SLA específica para o RITM e, no modelo de tarefas, para cada SCTASK. Sem definição específica, valem as regras de RN-307. O agente pode alterar a prioridade do RITM depois da criação, com recálculo (RN-321).

**Aceite.** **Dado** o item "Notebook para novo colaborador" com SLA específico "Notebook: 10 dias úteis" (100 h), **Quando** o RITM0001330 entra em `aberto`, **Então** o relógio de resolução usa 100 h úteis, mesmo que o RITM seja P3.

### RN-331. SLA em registro de item sensível (MVP)

**Regra.** Relógios de registros sensíveis (RN-030) seguem as mesmas regras, mas as notificações de escalonamento em canais de grupo (Slack ou Teams) levam só número, prazo e link, sem título nem descrição.

**Aceite.** **Dado** o RITM0001340 do item sensível "Desligamento de colaborador", **Quando** atinge 75% do prazo, **Então** a mensagem no canal do grupo diz "RITM0001340: SLA em risco, vence 15/12/2026 18:00" e o link, sem o título.

### RN-332. Indicador de cumprimento (MVP)

**Regra.** O percentual de cumprimento de SLA de um período é: relógios parados no período com situação `cumprido`, dividido por relógios parados no período com situação `cumprido` ou `violado`. Relógios `cancelado` ficam fora. Violações por reclassificação entram no total, com filtro para separá-las.

**Aceite.** **Dado** 200 relógios de resolução parados em novembro, 184 cumpridos, 14 violados e 2 cancelados, **Quando** o painel operacional calcula o cumprimento, **Então** mostra 92,9% (184 de 198).

### RN-333. Mudança de tipo de registro (MVP)

**Regra.** Um registro não muda de tipo. Converter um INC em pedido de serviço é feito criando um RITM novo a partir do INC (ação "Converter em requisição") e cancelando o INC com o motivo "convertido", com vínculo `relacionado` entre os dois. O novo RITM tem relógios novos.

**Por quê.** Tipo define tabela de extensão (P-003) e workflow; trocar no lugar quebra histórico e SLA.

**Aceite.** **Dado** o INC0004590 "Preciso de um monitor maior", **Quando** o agente usa "Converter em requisição" escolhendo o item "Monitor adicional", **Então** nasce a REQ0001050 com o RITM0001350, o INC0004590 fica `cancelado` com motivo "convertido em RITM0001350" e os dois aparecem vinculados.

## 9. Resumo das IDs

| Faixa | Tema |
| --- | --- |
| RN-300 a RN-302 | Prioridade |
| RN-303 a RN-308 | SLA padrão e SLAs do administrador |
| RN-309 e RN-310 | Níveis |
| RN-311 a RN-317 | Relógio |
| RN-318 a RN-320 | Calendário e fuso |
| RN-321 e RN-322 | Recálculo |
| RN-323 a RN-328 | Escalonamento |
| RN-329 a RN-333 | Casos particulares |
| RN-334 a RN-349 | Reservadas |
