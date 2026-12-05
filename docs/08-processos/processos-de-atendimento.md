# Processos de atendimento ponta a ponta

Este documento descreve, de ponta a ponta, os nove fluxos operacionais que o FeedSM precisa sustentar no dia a dia de um Service Desk: requisição pelo carrinho, incidente por e-mail, incidente grave a partir de monitoramento, gestão de problema, os três tipos de mudança, configuração de conector de monitoramento e apresentação com o modo demonstração. Cada fluxo diz o gatilho, os atores, os passos com o papel responsável, os registros criados (com números de exemplo), as notificações enviadas, os relógios de SLA que correm e o resultado esperado. Ele serve de roteiro para quem escreve requisitos, regras, workflows e casos de teste: os IDs RF e RN citados são as faixas do [README](../00-controle/README.md), e o comportamento detalhado de cada regra fica no documento dono da faixa.

Fase de entrega de cada fluxo: marcada no título. Estados, papéis e tipos de vínculo usam exatamente os nomes do [glossário](../00-controle/glossario.md).

## 1. Convenções deste documento

| Item | Convenção |
| --- | --- |
| Identificador do fluxo | `PA-nn` (processo de atendimento). Prefixo local deste arquivo, sem faixa no README: ver "Nova lacuna" no relatório da Fase 1. |
| Números de registro | Formato P-005, com sete dígitos. Os números são exemplos coerentes entre si. |
| Pessoas | Fictícias. Empresa fictícia: Metalúrgica Paranaense S.A., instalação `metalpar`, fuso `America/Sao_Paulo` (P-014). |
| Horários | Horário de Brasília. O banco grava em UTC (`timestamptz`). |
| SLA | Valores do SLA padrão ITIL proposto (D-007), detalhado em RN-300 a RN-349. A tabela da seção 1.1 é a referência usada nos exemplos. |
| "Nome provisório" | Campo ou tabela que outro documento ainda não definiu. O nome final vem de `05-dados/modelo-de-dados.md`. |

### 1.1 SLA padrão usado nos exemplos (proposta, conferir em RN-300 a RN-349)

| Tipo | Prioridade | Resposta | Resolução | Calendário |
| --- | --- | --- | --- | --- |
| INC | P1 | 15 min | 4 h | 24x7 |
| INC | P2 | 30 min | 8 h úteis | Expediente comercial |
| INC | P3 | 4 h úteis | 3 dias úteis | Expediente comercial |
| INC | P4 | 8 h úteis | 5 dias úteis | Expediente comercial |
| RITM | conforme item | 4 h úteis | definido no item (ex.: 3 dias úteis) | Expediente comercial |
| SCTASK, ITASK | herdada do pai | 4 h úteis | definida no modelo de tarefas | Expediente comercial |

Expediente comercial de exemplo: segunda a sexta, 8h às 18h, com feriados nacionais (ver [provisionamento-por-empresa.md](provisionamento-por-empresa.md), seção 8.1).

Regra transversal de visibilidade: o solicitante e o beneficiário veem o SLA do pedido (RITM, INC); o time vê o SLA da tarefa (RF-220 a RF-249). Nota privada nunca sai por e-mail, Slack, Teams, webhook, feed ou exportação (RN-350 a RN-399, R-001).

### 1.2 Mapa dos fluxos

| ID | Fluxo | Fase | RF principais | RN principais |
| --- | --- | --- | --- | --- |
| PA-01 | Acesso ao ERP para três pessoas pelo carrinho | MVP | RF-001 a RF-049, RF-050 a RF-079, RF-160 a RF-179 | RN-050 a RN-099, RN-100 a RN-149, RN-400 a RN-449 |
| PA-02 | Incidente aberto por e-mail | MVP | RF-080 a RF-109, RF-370 a RF-399 | RN-150 a RN-199, RN-550 a RN-599 |
| PA-03 | Incidente grave P1 a partir do Alertmanager | MVP | RF-080 a RF-109, RF-370 a RF-399, RF-250 a RF-279 | RN-150 a RN-199, RN-550 a RN-599, RN-450 a RN-499 |
| PA-04 | Problema até erro conhecido e mudança | MVP | RF-110 a RF-129, RF-280 a RF-299 | RN-200 a RN-249 |
| PA-05 | Mudança normal com CAB | MVP | RF-130 a RF-159, RF-160 a RF-179 | RN-250 a RN-299, RN-400 a RN-449 |
| PA-06 | Mudança padrão | MVP | RF-130 a RF-159 | RN-250 a RN-299 |
| PA-07 | Mudança emergencial | MVP | RF-130 a RF-159 | RN-250 a RN-299 |
| PA-08 | Configuração de conector de monitoramento | MVP (Alertmanager e Grafana), Fase 2 (demais, P-009) | RF-370 a RF-399, RF-320 a RF-369 | RN-550 a RN-599, RN-500 a RN-549 |
| PA-09 | Apresentação com o modo demonstração | MVP | RF-400 a RF-419 | RN-650 a RN-699 |

## 2. PA-01: acesso ao ERP para três pessoas pelo carrinho (MVP)

**Gatilho.** A gestora de Compras, Juliana Martins Rocha, precisa que três analistas recém-contratados acessem o ERP (módulo Compras).

**Atores.**

| Ator | Papel no FeedSM | Responsabilidade |
| --- | --- | --- |
| Juliana Martins Rocha | `solicitante` | Monta o carrinho e submete |
| Diego Alves, Fernanda Costa Lima, Rafael Nunes | `solicitante` (beneficiários) | Recebem o acesso, acompanham o próprio item |
| Ricardo Teixeira (diretor de Suprimentos, gestor da Juliana) | aprovador designado (não é papel, P-013) | Aprova ou rejeita cada item |
| Grupo "Acessos e Identidade" | `agente` | Cria a conta no diretório e no ERP |
| Grupo "Sistemas Corporativos" | `agente` | Atribui o perfil de Compras no ERP |

**Item de catálogo.** "Acesso ao ERP", portal "Portal do Colaborador", categoria "Acessos". Variáveis: `modulo` (lista, obrigatória), `perfil` (lista condicional ao módulo, obrigatória), `justificativa` (texto, obrigatória), `data_inicio` (data, opcional). Aprovação: gestor do solicitante. SLA de resolução do item: 3 dias úteis. Modelo de tarefas sequencial: tarefa 1 para "Acessos e Identidade", tarefa 2 para "Sistemas Corporativos" (P-002, RN-050 a RN-099).

```mermaid
sequenceDiagram
    autonumber
    actor J as Juliana (solicitante)
    participant P as Portal do Colaborador
    participant F as FeedSM
    actor R as Ricardo (aprovador)
    participant AI as Grupo Acessos e Identidade
    participant SC as Grupo Sistemas Corporativos
    J->>P: adiciona 3x "Acesso ao ERP" ao carrinho (um por beneficiário)
    J->>P: submete o carrinho
    P->>F: cria REQ0001024 e RITM0001311, RITM0001312, RITM0001313
    F->>R: cria APR0003310, APR0003311, APR0003312 e notifica
    R->>F: aprova os três itens
    F->>AI: libera SCTASK0002047, SCTASK0002049, SCTASK0002051
    AI->>F: conclui as três tarefas de conta
    F->>SC: libera SCTASK0002048, SCTASK0002050, SCTASK0002052
    SC->>F: conclui as três tarefas de perfil
    F->>J: RITMs concluídos, REQ0001024 concluída
```

**Passos.**

| # | Quem | Ação | Efeito no sistema |
| --- | --- | --- | --- |
| 1 | Juliana | Abre o item no portal, preenche as variáveis com beneficiário "Diego Alves" e clica em "Adicionar ao carrinho". Repete para Fernanda e Rafael. | Carrinho com três linhas, cada uma com beneficiário próprio (RF-050 a RF-079). |
| 2 | Juliana | Revisa o carrinho e clica em "Enviar pedido" às 09:12 de segunda-feira. | Cria REQ0001024 (estado derivado `aberta`) e um RITM por linha: RITM0001311 (Diego), RITM0001312 (Fernanda), RITM0001313 (Rafael), todos em `aguardando_aprovacao`. |
| 3 | FeedSM | Resolve o aprovador: gestor da solicitante no cadastro. Cria uma APR por RITM, ligada ao RITM (RN-400 a RN-449). | APR0003310, APR0003311, APR0003312 em `pendente`. |
| 4 | Ricardo | Recebe e-mail e notificação no app; aprova pelo app ou pelo botão do Slack (ação bidirecional, RF-370 a RF-399) às 10:40. | As três APR vão a `aprovada`; os RITMs vão a `aberto`. O modelo de tarefas é instanciado. |
| 5 | FeedSM | Cria as tarefas do modelo para cada RITM. A tarefa 1 fica `aberta`, a tarefa 2 fica `pendente` (aguarda a predecessora, não conta SLA). | Diego: SCTASK0002047 (`aberta`, Acessos e Identidade), SCTASK0002048 (`pendente`, Sistemas Corporativos). Fernanda: SCTASK0002049 e SCTASK0002050. Rafael: SCTASK0002051 e SCTASK0002052. |
| 6 | Coordenador de Acessos e Identidade | Atribui as três tarefas a Marcos Vieira (`agente`). | Fila e kanban do grupo atualizados (RF-200 a RF-219). |
| 7 | Marcos | Cria as contas, registra nota privada com o identificador interno da conta e nota pública "Conta criada, aguarde o perfil no ERP". Conclui as três tarefas às 14:05. | SCTASK0002047, 0002049, 0002051 em `concluida`. As predecessoras liberam SCTASK0002048, 0002050, 0002052 para `aberta`. RITMs vão a `em_atendimento`. |
| 8 | Agente de Sistemas Corporativos, Patrícia Gomes | Atribui o perfil "Compras: Analista" a cada usuário e conclui as tarefas na terça às 11:20. | As três tarefas em `concluida`. Cada RITM vai a `concluido` quando todas as suas tarefas terminam (RN-100 a RN-149). |
| 9 | FeedSM | Recalcula o estado derivado da REQ. | REQ0001024 em `concluida` (todos os itens em estado terminal). |

**Visibilidade (caso especial).** Patrícia vê SCTASK0002050 e o RITM0001312 de que ela é filha, mas não vê os outros RITMs da REQ0001024 se o grupo dela não tiver acesso a eles (RN-500 a RN-549). Diego vê o RITM0001311 (é beneficiário) e não vê os itens de Fernanda e Rafael.

**Registros criados.** 1 REQ, 3 RITM, 3 APR, 6 SCTASK. Total de 13 registros, mais as notas e a trilha de auditoria.

**Notificações.**

| Momento | Destinatário | Canal | Conteúdo |
| --- | --- | --- | --- |
| Passo 2 | Juliana | E-mail, app | "Recebemos o seu pedido REQ0001024 com 3 itens" |
| Passo 2 | Diego, Fernanda, Rafael | E-mail, app | "Juliana pediu Acesso ao ERP para você (RITM0001311)" |
| Passo 3 | Ricardo | E-mail, app, Slack | "Aprovação pendente: Acesso ao ERP para Diego Alves" com botões Aprovar e Rejeitar |
| Passo 5 | Fila de Acessos e Identidade | App, Teams (canal do grupo) | "3 novas tarefas: SCTASK0002047, ..." |
| Passo 7 | Beneficiários e Juliana | E-mail, app | A nota pública. A nota privada não sai. |
| Passo 8 | Beneficiários e Juliana | E-mail, app | "Seu item RITM0001311 foi concluído" |

**SLA que corre.** Para o solicitante: SLA de resolução do RITM (3 dias úteis), que começa quando o RITM vai a `aberto` (depois da aprovação; o tempo em `aguardando_aprovacao` não conta, a confirmar em RN-300 a RN-349). Para o time: SLA de cada SCTASK, que começa quando a tarefa vai a `aberta`; tarefa `pendente` não conta.

**Resultado.** Três acessos entregues em pouco mais de um dia útil, com aprovação registrada por item e trilha de quem fez o quê.

**Critérios de aceite.**

> **Dado** o carrinho de Juliana com três linhas de "Acesso ao ERP" para Diego, Fernanda e Rafael,
> **Quando** ela envia o pedido,
> **Então** o sistema cria REQ0001024 com RITM0001311, RITM0001312 e RITM0001313, cada um com beneficiário distinto e em `aguardando_aprovacao`, e uma aprovação `pendente` para Ricardo por item.

> **Dado** que Ricardo aprovou APR0003311 e rejeitou APR0003312,
> **Quando** o sistema processa as decisões,
> **Então** RITM0001312 vai a `aberto` com as tarefas criadas, RITM0001313 vai a `rejeitado` sem tarefas, e a REQ0001024 só vai a `concluida` quando RITM0001311 e RITM0001312 terminarem.

> **Dado** a SCTASK0002050 atribuída a Patrícia, do grupo Sistemas Corporativos,
> **Quando** ela abre a REQ0001024 pelo link da tarefa,
> **Então** vê o RITM0001312 e as respostas do formulário dele, e não vê RITM0001311 nem RITM0001313.

## 3. PA-02: incidente aberto por e-mail (MVP)

**Gatilho.** Lucas Ferreira, analista financeiro, escreve para `suporte@metalpar.com.br` às 08:47: assunto "Pasta compartilhada do Financeiro não abre", corpo com o erro e um print anexado.

**Atores.** Lucas (`solicitante`); grupo "Service Desk N1" (`agente`, triagem); Camila Souza (`agente` do N1); grupo "Infraestrutura" (`agente`); André Barbosa (`agente` de Infraestrutura).

```mermaid
flowchart TD
    A["E-mail chega em suporte@metalpar.com.br"] --> B{"Remetente é usuário cadastrado?"}
    B -- "Sim" --> C{"Assunto contém número de registro existente?"}
    B -- "Não" --> X["Descarta ou responde orientando o portal, conforme RN-550 a RN-599"]
    C -- "Sim" --> D["Anexa como nota pública ao registro existente (threading)"]
    C -- "Não" --> E["Cria INC0004512 em novo, grupo Service Desk N1"]
    E --> F["N1 faz triagem: categoria, impacto, urgência, P3"]
    F --> G{"Resolve no N1?"}
    G -- "Sim" --> R["Resolve INC: resolvido"]
    G -- "Não" --> H["Cria ITASK0000120 para Infraestrutura"]
    H --> I["Infraestrutura corrige permissão e conclui a ITASK"]
    I --> R
    R --> S{"Solicitante confirma ou prazo de 3 dias úteis vence?"}
    S -- "Confirma ou vence" --> T["INC fechado"]
    S -- "Responde que não resolveu" --> U["INC volta a em_atendimento"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | FeedSM (entrada por e-mail) | Recebe a mensagem pelo provedor de entrada (L-001, a verificar), valida o remetente, verifica que o assunto não cita registro existente. | Cria INC0004512 em `novo`, canal `email`, grupo "Service Desk N1", descrição com o corpo do e-mail, anexo verificado antes de liberar download (P-015). |
| 2 | FeedSM | Responde ao remetente com o número no assunto: "[INC0004512] Pasta compartilhada do Financeiro não abre". | O identificador no assunto e o cabeçalho de mensagem permitem o threading das respostas (RN-550 a RN-599). |
| 3 | Camila (N1) | Assume o incidente às 08:55. Classifica: categoria "Arquivos e pastas", serviço afetado "Servidor de arquivos", impacto `medio` (um departamento), urgência `media`. | Prioridade calculada P3 pela matriz (RF-220 a RF-249). INC vai a `em_atendimento`. Relógio de resposta para (resposta registrada). |
| 4 | Camila | Testa o acesso remoto, confirma erro de permissão no grupo do diretório. Nota privada: "Grupo GG_FIN_LEITURA perdeu a ACL após a manutenção de sábado". Nota pública: "Identificamos a causa, a equipe de Infraestrutura vai corrigir". | Lucas recebe só a nota pública por e-mail. |
| 5 | Camila | Cria a ITASK0000120 para "Infraestrutura": "Restaurar ACL de \\\\arquivos\\financeiro para GG_FIN_LEITURA". | ITASK em `aberta`. O INC continua com Camila (dona do incidente). |
| 6 | André (Infraestrutura) | Assume a ITASK às 09:30, corrige a ACL, registra nota privada com o comando usado, conclui às 10:05. | ITASK0000120 em `concluida`. Camila recebe notificação. |
| 7 | Camila | Pede a Lucas que teste. Lucas responde ao e-mail "Funcionou, obrigado". | A resposta entra como nota pública no INC0004512 (threading). |
| 8 | Camila | Resolve o incidente: código de resolução "Correção de permissão", nota de resolução pública. | INC em `resolvido`. Começa o prazo de confirmação (padrão 3 dias úteis, glossário). |
| 9 | Lucas | Clica em "Confirmar solução" no e-mail ou no portal. | INC vai a `fechado`. Sem confirmação, vai a `fechado` sozinho depois do prazo. |

**Registros criados.** INC0004512, ITASK0000120, notas, anexo, eventos de auditoria.

**Notificações.**

| Momento | Destinatário | Canal |
| --- | --- | --- |
| Passo 2 | Lucas | E-mail (resposta automática com número) |
| Passo 1 | Fila do N1 | App, Teams |
| Passo 4 | Lucas | E-mail (nota pública) |
| Passo 5 | Fila de Infraestrutura | App, Teams |
| Passo 6 | Camila | App |
| Passo 8 | Lucas | E-mail com botões "Confirmar solução" e "Não resolveu" |

**SLA que corre.** INC P3: resposta 4 h úteis (cumprida às 08:55, 8 minutos), resolução 3 dias úteis (cumprida às 10:12). ITASK: SLA de tarefa definido para o grupo, visível só ao time. Se Camila pusesse o INC `em_espera` com motivo `aguardando_usuario`, o relógio de resolução pausaria (RN-300 a RN-349).

**Resultado.** Incidente resolvido em 1h25 sem que o solicitante precise entrar no portal; a causa técnica fica só nas notas privadas.

**Critérios de aceite.**

> **Dado** um e-mail de lucas.ferreira@metalpar.com.br com assunto "Pasta compartilhada do Financeiro não abre", sem número de registro,
> **Quando** a entrada por e-mail o processa,
> **Então** cria INC0004512 em `novo` no grupo "Service Desk N1" e responde a Lucas com "[INC0004512]" no assunto.

> **Dado** o INC0004512 com uma nota privada e uma nota pública,
> **Quando** Lucas recebe as notificações por e-mail,
> **Então** só o texto da nota pública aparece em alguma mensagem, e nenhum e-mail contém "GG_FIN_LEITURA".

> **Dado** o INC0004512 em `resolvido` desde quarta-feira às 10:12,
> **Quando** passam 3 dias úteis sem resposta de Lucas,
> **Então** o incidente vai a `fechado` sozinho e a trilha registra "Fechado automaticamente por prazo de confirmação".

## 4. PA-03: incidente grave P1 a partir de alerta do Alertmanager (MVP)

**Gatilho.** Às 02:14 de quinta-feira o Alertmanager envia ao webhook do FeedSM o alerta `ERPBancoIndisponivel` (severidade `critical`) para o serviço "ERP". Dois minutos depois chegam `ERPApiErro5xx` e `PortalFornecedoresLento`.

**Atores.** Origem de integração "Alertmanager produção" (conta de integração, não usuário, P-013); plantonista do "Service Desk N1", Thiago Ramos (`agente`); coordenadora de Infraestrutura, Beatriz Carvalho (`coordenador`), que assume o papel de gerente do incidente grave; grupo "Banco de Dados" (`agente`); gestor de mudanças, Paulo Henrique Dias (`gestor_de_mudancas`); comunicação aos usuários.

**Marcação de incidente grave.** Nome provisório: campo booleano `incidente_grave` no INC, ligado automaticamente quando a prioridade é P1 e o serviço está marcado como crítico, ou manualmente pelo `coordenador` (RN-150 a RN-199 definem a regra final).

```mermaid
sequenceDiagram
    autonumber
    participant AM as Alertmanager
    participant F as FeedSM
    actor T as Thiago (N1 plantão)
    actor B as Beatriz (coordenadora)
    participant BD as Grupo Banco de Dados
    participant U as Usuários do ERP
    AM->>F: POST webhook, alerta ERPBancoIndisponivel (firing)
    F->>F: valida token da origem, aplica mapeamento da predefinição
    F->>F: cria INC0004530 P1, incidente_grave, serviço ERP
    AM->>F: ERPApiErro5xx e PortalFornecedoresLento (firing)
    F->>F: correlação por serviço e janela de 10 min, agrega ao INC0004530
    F->>T: notificação P1 (app, Teams, e-mail)
    F->>B: escalonamento imediato de incidente grave
    T->>F: assume às 02:19
    B->>F: abre ITASK0000131 para Banco de Dados
    B->>U: nota pública e aviso no portal: ERP indisponível
    BD->>F: disco cheio no servidor de banco, libera espaço, conclui ITASK
    AM->>F: alertas resolved
    F->>B: sugere resolução (auto-resolução configurável)
    B->>F: resolve INC0004530 e cria PRB0000087 vinculado
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | FeedSM | Recebe o POST, valida o token por origem, aplica a predefinição Alertmanager (PA-08). Chave de deduplicação: `fingerprint` do alerta (campo do payload do Alertmanager, a verificar em prometheus.io/docs/alerting/latest/configuration/#webhook_config). | Cria INC0004530: impacto `alto`, urgência `alta`, P1, serviço "ERP", grupo "Infraestrutura", `incidente_grave` verdadeiro, canal `monitoramento`. |
| 2 | FeedSM | Correlação: os dois alertas seguintes citam o serviço "ERP" dentro da janela de 10 minutos configurada na origem. | Não cria INC novo; registra os alertas como eventos do INC0004530 (nome provisório: `eventos_integracao`). Alerta repetido com o mesmo `fingerprint` só incrementa contador (deduplicação, RN-550 a RN-599). |
| 3 | FeedSM | Dispara a regra de notificação de P1 e o escalonamento de incidente grave (RN-450 a RN-499). | Notifica plantonista, coordenadora e canal de Teams "Incidentes graves". |
| 4 | Thiago | Assume às 02:19 e registra nota privada com o primeiro diagnóstico. | Relógio de resposta P1 cumprido (5 min de 15). |
| 5 | Beatriz | Assume a gestão do incidente grave. Cria ITASK0000131 para "Banco de Dados". Liga a ponte de crise (fora do sistema) e registra o link em nota privada. | ITASK em `aberta`, prioridade herdada P1. |
| 6 | Beatriz | Comunicação: nota pública no INC0004530 e aviso de indisponibilidade no portal para o serviço "ERP" (RF-001 a RF-049). Atualizações a cada 30 minutos enquanto durar. | Usuários que abrirem INC sobre o ERP veem o aviso e podem se associar ao incidente em vez de abrir outro. |
| 7 | Service Desk N1 | Durante a crise chegam INC0004531 e INC0004532 por e-mail sobre o ERP. Thiago os vincula como `duplicado_de` INC0004530. | Os duplicados ficam `em_espera` e serão fechados junto com o principal, com a mesma nota de resolução pública. |
| 8 | Grupo Banco de Dados (Sérgio Lopes) | Identifica disco de log cheio, libera espaço, banco volta às 03:02. Conclui ITASK0000131. | ITASK em `concluida`. |
| 9 | FeedSM | Recebe os alertas com `status: resolved`. | Registra o evento. Com auto-resolução ligada na origem, propõe "Resolver incidente"; no MVP a proposta exige confirmação humana para incidente grave (decisão a confirmar em RN-550 a RN-599). |
| 10 | Beatriz | Resolve INC0004530 às 03:10. Cria PRB0000087 "Disco de log do banco do ERP enche sem alerta preventivo" e vincula INC0004530 (vínculo provisório `causado_por`: o INC é causado pelo PRB; tipo final em `05-dados`). | INC em `resolvido`; duplicados resolvidos em cascata; o PRB segue em PA-04. |
| 11 | Beatriz | Registra a revisão pós-incidente como nota privada estruturada (linha do tempo, impacto, ações). | Insumo do problema. Relatório formal de revisão pós-incidente: Fase 2. |

**Registros criados.** INC0004530 (principal), INC0004531 e INC0004532 (duplicados), ITASK0000131, PRB0000087, eventos de integração.

**Notificações.**

| Momento | Destinatário | Canal |
| --- | --- | --- |
| Passo 3 | Plantonista N1, coordenadora de Infraestrutura | App, Teams, e-mail. SMS e WhatsApp só na Fase 3 (D-005). |
| Passo 3 | Canal "Incidentes graves" | Teams e Slack |
| Passo 5 | Fila de Banco de Dados | App, Teams |
| Passo 6 | Solicitantes vinculados e aviso no portal | E-mail, app, portal |
| Passo 10 | Solicitantes dos três INC | E-mail com nota de resolução |

**SLA que corre.** INC P1 em calendário 24x7: resposta 15 min (cumprida em 5), resolução 4 h (cumprida em 56 min). Escalonamento automático a 50% e 75% do prazo de resolução, se não resolvido (RF-220 a RF-249).

**Resultado.** Um único incidente para três alertas e dois chamados de usuários, comunicação centralizada e um problema aberto para a causa raiz.

**Critérios de aceite.**

> **Dado** a origem "Alertmanager produção" com janela de correlação de 10 minutos por serviço,
> **Quando** chegam `ERPBancoIndisponivel` às 02:14 e `ERPApiErro5xx` às 02:16, ambos com `service="ERP"`,
> **Então** existe um único incidente, INC0004530, com os dois alertas registrados como eventos.

> **Dado** o alerta com o mesmo `fingerprint` enviado cinco vezes em 3 minutos,
> **Quando** o FeedSM processa os envios,
> **Então** nenhum incidente novo é criado e o contador de repetições do evento mostra 5.

> **Dado** o INC0004530 com `incidente_grave` verdadeiro,
> **Quando** o Alertmanager envia `resolved`,
> **Então** o incidente continua `em_atendimento` e a coordenadora recebe a sugestão "Alertas resolvidos: resolver o incidente?".

## 5. PA-04: gestão de problema até erro conhecido e mudança que resolve (MVP)

**Gatilho.** PRB0000087, aberto em PA-03, mais dois incidentes anteriores do mesmo tipo (INC0004100 e INC0004377) identificados por busca.

**Atores.** Coordenadora de problema: Beatriz Carvalho (`coordenador`); grupo "Banco de Dados" (`agente`); gestor de mudanças Paulo Henrique Dias.

```mermaid
stateDiagram-v2
    [*] --> novo: PRB0000087 criado a partir do INC0004530
    novo --> em_analise: Beatriz atribui ao grupo Banco de Dados
    em_analise --> causa_identificada: PTASK0000033 conclui a análise
    causa_identificada --> erro_conhecido: KB0000150 publicado com solução de contorno
    erro_conhecido --> resolvido: CHG0000412 fechada com sucesso
    resolvido --> fechado: 30 dias sem reincidência
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Beatriz | Vincula INC0004100 e INC0004377 ao PRB0000087. | Três INC ligados ao problema (vários INC para um PRB). |
| 2 | Beatriz | Atribui ao grupo "Banco de Dados" e cria PTASK0000033 "Análise de causa raiz: crescimento do log de transações". | PRB em `em_analise`; PTASK em `aberta`. |
| 3 | Sérgio Lopes | Conclui a análise: rotina de backup do log falha desde a troca de credencial de 12/10, e não há alerta preventivo de disco a 80%. Conclui a PTASK0000033. | PRB em `causa_identificada`, campo de causa raiz preenchido. |
| 4 | Sérgio | Escreve KB0000150 "ERP fora do ar por disco de log cheio: solução de contorno" com os passos de liberação de espaço. Marca como erro conhecido ligado ao PRB0000087, visível só para agentes (P-011). | KB publicado; PRB em `erro_conhecido`. Novos INC com o mesmo sintoma mostram o artigo como sugestão ao agente (RF-280 a RF-299). |
| 5 | Sérgio | Cria PTASK0000034 "Propor correção definitiva" e, a partir dela, a mudança CHG0000412 "Corrigir credencial do backup de log e criar alerta de disco a 80%". | CHG em `rascunho`, vínculo `resolve` (CHG0000412 resolve PRB0000087). Segue o PA-05. |
| 6 | FeedSM | Quando a CHG0000412 vai a `fechada` com resultado `sucesso`, notifica a coordenadora do problema. | Sugestão "A mudança que resolve este problema foi concluída". |
| 7 | Beatriz | Marca PRB0000087 como `resolvido`. | Começa o período de observação (proposta: 30 dias, configurável em RN-200 a RN-249). |
| 8 | FeedSM ou Beatriz | Sem reincidência no período, o problema vai a `fechado`. O KB0000150 é revisado para indicar "Corrigido pela CHG0000412". | PRB fechado. |

**Registros criados.** PTASK0000033, PTASK0000034, KB0000150, CHG0000412, vínculos.

**Notificações.** Atribuição ao grupo (app, Teams); conclusão de PTASK (app); publicação de erro conhecido (app, para os grupos de atendimento do serviço "ERP"); fechamento da mudança vinculada (app, e-mail para a coordenadora).

**SLA que corre.** Problema não tem SLA de resolução no SLA padrão proposto (prática comum, a confirmar em RN-300 a RN-349). As PTASKs têm prazo definido pela coordenadora, visível só ao time.

**Resultado.** Causa raiz documentada, contorno disponível para o N1 enquanto a correção não sai, e mudança rastreável ligada ao problema.

**Critérios de aceite.**

> **Dado** o PRB0000087 em `causa_identificada`,
> **Quando** Sérgio publica KB0000150 marcado como erro conhecido ligado a ele,
> **Então** o problema vai a `erro_conhecido` e um novo INC com serviço "ERP" e categoria "Indisponibilidade" mostra KB0000150 entre as sugestões do agente.

> **Dado** a CHG0000412 com vínculo `resolve` para PRB0000087,
> **Quando** a mudança vai a `fechada` com resultado `falha`,
> **Então** o problema continua em `erro_conhecido` e a coordenadora recebe "Mudança vinculada fechou com falha".

## 6. PA-05: mudança normal com avaliação de risco, CAB e CTASKs (MVP)

**Gatilho.** CHG0000412 criada em PA-04, tipo `normal`.

**Atores.** Solicitante da mudança: Sérgio Lopes (`agente`); gestor de mudanças: Paulo Henrique Dias (`gestor_de_mudancas`); CAB: Paulo, Beatriz Carvalho, Juliana Martins Rocha (dona do negócio de Compras, aprovadora designada); implementadores do grupo "Banco de Dados"; grupo "Monitoramento".

```mermaid
flowchart LR
    A["rascunho: Sérgio preenche plano, risco, plano de volta"] --> B["avaliacao: Paulo revisa risco e conflitos"]
    B --> C{"Conflito no calendário?"}
    C -- "Sim" --> B2["Reagenda janela"] --> B
    C -- "Não" --> D["aguardando_aprovacao: APR para o CAB"]
    D --> E{"CAB aprova?"}
    E -- "Não" --> X["cancelada ou volta a rascunho"]
    E -- "Sim" --> F["agendada: janela sábado 22h a 23h30"]
    F --> G["em_implementacao: CTASKs em sequência"]
    G --> H["em_revisao: resultado registrado"]
    H --> I["fechada"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Sérgio | Preenche descrição, justificativa, serviços afetados ("ERP", "Backup"), plano de implementação, plano de volta, plano de teste e janela proposta: sábado 19/12/2026, 22h00 a 23h30. | CHG0000412 em `rascunho`. |
| 2 | Sérgio | Responde o questionário de risco (proposta: 5 perguntas, como "Afeta serviço crítico?", "Já foi feita antes?", "Tem plano de volta testado?"). | Risco calculado: `medio` (RN-250 a RN-299 definem a fórmula). |
| 3 | Sérgio | Envia para avaliação. | CHG em `avaliacao`. Paulo é notificado. |
| 4 | FeedSM | Verifica conflitos no calendário de mudanças: mesma janela e mesmo serviço afetado, ou janela de congelamento (RF-130 a RF-159). | Encontra CHG0000409 "Atualização do sistema operacional do servidor do ERP" no mesmo sábado, 22h00 a 02h00. Mostra o alerta de conflito. |
| 5 | Paulo | Combina com Sérgio e move a janela para domingo 20/12/2026, 08h00 a 09h30. Nova verificação: sem conflito. | Janela gravada. |
| 6 | Paulo | Envia para aprovação do CAB. Regra do MVP: mudança normal de risco `medio` exige aprovação do gestor de mudanças e do dono do serviço (RN-400 a RN-449). | CHG em `aguardando_aprovacao`. APR0003320 (Paulo), APR0003321 (Juliana, dona do serviço de Compras no ERP). |
| 7 | CAB | Reunião semanal de terça às 15h. Paulo projeta a lista "Mudanças aguardando CAB". Juliana aprova pelo app, Paulo aprova. | APRs em `aprovada`. CHG em `agendada`. Aparece no calendário de mudanças. |
| 8 | FeedSM | Na aprovação, instancia as CTASKs do plano (sequenciais). | CTASK0000981 "Trocar credencial da rotina de backup do log" (Banco de Dados), CTASK0000982 "Criar alerta de disco a 80%" (Monitoramento, `pendente`), CTASK0000983 "Teste pós-implementação" (Banco de Dados, `pendente`). |
| 9 | Implementador | Domingo às 08h00 clica em "Iniciar implementação". | CHG em `em_implementacao`. Sistema registra horário real de início. |
| 10 | Implementadores | Concluem CTASK0000981 (08h20), CTASK0000982 (08h45) e CTASK0000983 (09h10). | Cada conclusão libera a próxima. |
| 11 | Sérgio | Com todas as CTASKs terminadas, registra o resultado `sucesso`. | CHG em `em_revisao`. |
| 12 | Paulo | Revisa evidências e fecha. Mudanças com resultado `falha` ou `revertida` exigem revisão no CAB seguinte. | CHG em `fechada`. O vínculo `resolve` dispara o passo 6 do PA-04. |

**Registros criados.** CHG0000412, APR0003320, APR0003321, CTASK0000981 a CTASK0000983.

**Notificações.** Envio para avaliação (Paulo, app e e-mail); conflito detectado (Sérgio e Paulo, app); aprovação pendente (CAB, e-mail, app, Slack ou Teams); mudança agendada (solicitante, implementadores, donos dos serviços afetados, e-mail); lembrete 24 h antes da janela (implementadores); início e fim da implementação (canal de Teams "Mudanças"); resultado (CAB).

**SLA que corre.** Mudança não tem SLA de resolução no padrão proposto; o controle é a janela. Alerta se a implementação não começar até 30 minutos depois do início da janela, ou se passar do fim da janela sem resultado (RN-250 a RN-299). CTASKs têm prazo igual ao fim da janela.

**Resultado.** Mudança aprovada por quem responde pelo risco, sem colisão no calendário, com execução e resultado registrados.

**Critérios de aceite.**

> **Dado** a CHG0000409 agendada para sábado 19/12/2026 das 22h00 às 02h00 com serviço afetado "ERP",
> **Quando** Paulo tenta agendar a CHG0000412 para o mesmo sábado, 19/12/2026, das 22h00 às 23h30 com serviço afetado "ERP",
> **Então** o sistema mostra o conflito com CHG0000409 e exige justificativa para manter a janela.

> **Dado** a CHG0000412 em `aguardando_aprovacao` com APR0003320 aprovada e APR0003321 pendente,
> **Quando** Juliana rejeita APR0003321 com o motivo "Fechamento contábil no domingo",
> **Então** a mudança volta a `rascunho` com o motivo visível para Sérgio, e nenhuma CTASK é criada.

## 7. PA-06: mudança padrão (MVP)

**Gatilho.** Agente de Infraestrutura precisa ampliar em 50 GB o disco de uma máquina virtual não crítica. Existe o modelo de mudança padrão "Ampliar disco de VM até 100 GB", pré-aprovado pelo CAB.

**Atores.** Agente solicitante e implementador: André Barbosa; gestor de mudanças (só acompanha).

```mermaid
flowchart LR
    A["André escolhe o modelo padrão pré-aprovado"] --> B["Campos de risco e plano de volta vêm bloqueados"]
    B --> C{"Conflito no calendário?"}
    C -- "Sim" --> B2["Escolhe outra janela"] --> C
    C -- "Não" --> D["agendada, sem aprovação"]
    D --> E["em_implementacao: CTASK0000990"]
    E --> F{"Resultado"}
    F -- "sucesso" --> G["fechada automaticamente"]
    F -- "falha" --> H["Fila do gestor de mudanças e modelo em revisão"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | André | Em "Nova mudança", escolhe o modelo padrão. Os campos de plano, risco (`baixo`) e plano de volta vêm preenchidos e bloqueados. | CHG0000415 tipo `padrao`. |
| 2 | André | Informa o servidor, o tamanho e a janela (terça, 12h00 a 12h30). | O sistema verifica conflitos de calendário como na normal. |
| 3 | André | Envia. | Proposta: a mudança padrão pula `avaliacao` e `aguardando_aprovacao` e vai direto a `agendada`, porque a aprovação é a do modelo (estados exatos a confirmar em `04-workflows/workflows-por-tipo.md`). |
| 4 | André | Na janela, inicia, conclui a CTASK única do modelo e registra o resultado `sucesso`. | `em_implementacao`, `em_revisao`. |
| 5 | FeedSM | Fecha automaticamente quando o resultado é `sucesso` (proposta). Resultado `falha` vai à fila do gestor de mudanças e marca o modelo para revisão. | CHG0000415 em `fechada`. |

**Registros.** CHG0000415, CTASK0000990. **Notificações.** Agendamento e fechamento no canal "Mudanças". **SLA.** Janela, como na normal. **Resultado.** Mudança rotineira registrada em minutos, sem passar pelo CAB.

> **Dado** o modelo padrão "Ampliar disco de VM até 100 GB",
> **Quando** André cria a CHG0000415 a partir dele e envia,
> **Então** a mudança vai a `agendada` sem criar aprovação, e os campos de risco e plano de volta não podem ser editados.

## 8. PA-07: mudança emergencial (MVP)

**Gatilho.** Durante o INC0004530 (PA-03), além de liberar espaço, a equipe precisa ampliar o disco de log do banco do ERP para o serviço não cair de novo antes da correção definitiva, fora de qualquer janela.

**Atores.** Sérgio Lopes (implementador); Paulo Henrique Dias (`gestor_de_mudancas`, aprovador único no MVP); CAB (revisão posterior).

```mermaid
flowchart LR
    A["INC0004530 P1 em atendimento"] --> B["Sérgio cria CHG0000411 emergencial"]
    B --> C["APR0003314 para o gestor de mudanças de plantão"]
    C --> D{"Aprovada?"}
    D -- "Não" --> X["cancelada"]
    D -- "Sim" --> E["agendada para agora, conflito só avisa"]
    E --> F["em_implementacao: CTASK0000979"]
    F --> G["em_revisao: resultado registrado"]
    G --> H["Pauta do próximo CAB"]
    H --> I["fechada pelo gestor de mudanças"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Sérgio | Cria CHG0000411 tipo `emergencial` a partir do INC0004530. Campos mínimos: descrição, justificativa, plano de volta. | Vínculo: INC0004530 `relacionado` a CHG0000411. |
| 2 | FeedSM | Cria APR0003314 para o gestor de mudanças de plantão, com notificação de alta prioridade. | CHG em `aguardando_aprovacao`. |
| 3 | Paulo | Aprova pelo app ou pelo Slack às 02:41. | CHG em `agendada` com janela "agora"; conflito de calendário é mostrado, mas não bloqueia. |
| 4 | Sérgio | Implementa e registra o resultado `sucesso` às 02:58. | `em_implementacao`, `em_revisao`. |
| 5 | FeedSM | Mudança emergencial nunca fecha sozinha: entra na pauta do próximo CAB (RN-250 a RN-299). | Lista "Revisão de emergenciais". |
| 6 | CAB | Revisa na terça e fecha. | CHG0000411 em `fechada`. |

**Registros.** CHG0000411, APR0003314, CTASK0000979. **Notificações.** Aprovação urgente (app, Slack, Teams, e-mail); início e fim no canal "Mudanças"; pauta do CAB. **SLA.** Sem SLA próprio; o tempo do INC continua correndo. **Resultado.** Restauração rápida sem perder o controle: a aprovação é registrada e a revisão é obrigatória.

> **Dado** a CHG0000411 emergencial com resultado `sucesso`,
> **Quando** passam 7 dias,
> **Então** ela continua em `em_revisao` até um `gestor_de_mudancas` fechá-la, e aparece na lista "Revisão de emergenciais".

## 9. PA-08: configuração de um conector de monitoramento (MVP)

**Gatilho.** A equipe de Infraestrutura quer que os alertas críticos do Alertmanager virem incidentes.

**Atores.** Administradora da instalação, Renata Moura (`administrador`); responsável pelo Alertmanager, Sérgio Lopes.

```mermaid
sequenceDiagram
    autonumber
    actor R as Renata (administrador)
    participant F as FeedSM
    actor S as Sérgio (Alertmanager)
    participant AM as Alertmanager
    R->>F: Nova origem, predefinição Alertmanager
    R->>F: grupo, mapeamento de severidade, deduplicação, correlação
    F-->>R: URL do webhook e token, exibido uma vez
    R->>S: entrega o token pelo cofre da equipe
    S->>AM: configura webhook_config com URL e token
    AM->>F: alerta de teste
    F-->>R: payload, mapeamento e INC simulado, sem criar
    R->>F: ativa a origem
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Renata | Em Administração, Integrações, Origens de entrada, clica em "Nova origem" e escolhe a predefinição "Alertmanager" (P-009). | Formulário com o mapeamento padrão da predefinição. |
| 2 | Renata | Define: nome "Alertmanager produção"; grupo padrão "Infraestrutura"; mapeamento de severidade (`critical` para impacto `alto` e urgência `alta`; `warning` para `medio` e `media`); rótulo que indica o serviço (`service`); chave de deduplicação (`fingerprint`); janela de correlação de 10 minutos; auto-resolução: "sugerir" (não "resolver") para P1. | Configuração salva em `origens_integracao` (nome provisório). |
| 3 | FeedSM | Gera o token da origem e mostra uma única vez, junto com a URL do webhook (ex.: `https://servicos.metalpar.com.br/api/integracoes/entrada/alertmanager-producao`, rota final em RF-370 a RF-399). O banco guarda só o hash do token. | Renata copia o token para o cofre da equipe, nunca para chat ou e-mail. |
| 4 | Sérgio | Configura o `webhook_config` do Alertmanager com a URL e o token no cabeçalho de autorização (campos do Alertmanager a verificar em prometheus.io/docs/alerting/latest/configuration/#webhook_config). | Alertmanager pronto para enviar. |
| 5 | Renata | Clica em "Enviar evento de teste" ou pede a Sérgio um alerta de teste. | O FeedSM mostra o payload recebido, o resultado do mapeamento e o INC que seria criado, sem criar (modo de teste, proposta). |
| 6 | Renata | Ativa a origem. | Origem `ativa`. Limite de requisições por origem aplicado (RN-550 a RN-599). |

**Registros.** Origem de integração, evento de auditoria "Origem criada por Renata Moura", eventos de teste. **Notificações.** Para os administradores: "Nova origem de integração ativada" (app, e-mail). **SLA.** Não se aplica. **Resultado.** Alertas viram incidentes com prioridade e grupo corretos, sem código novo.

> **Dado** a origem "Alertmanager produção" ativa,
> **Quando** chega um POST com token inválido,
> **Então** a resposta é 401, nenhum registro é criado e o evento entra no log de integração com o IP de origem.

> **Dado** a origem recém-criada,
> **Quando** Renata fecha a tela do token,
> **Então** o token não pode ser exibido de novo, só regenerado (o anterior deixa de valer).

## 10. PA-09: apresentação com o modo demonstração (MVP)

**Gatilho.** O Product Owner vai apresentar o FeedSM a um prospect na quinta às 14h.

**Atores.** Product Owner como `administrador` da instalação de demonstração; FeedSM.

**Formato recomendado (P-008 a).** Instalação dedicada de demonstração (`demo`), com `FEEDSM_PERMITE_DEMO=true`, reset agendado e nenhum dado real. O formato (b), lote numa instalação qualquer, só funciona com a variável ligada; produção de cliente nasce com ela desligada (R-005).

```mermaid
flowchart TD
    A["Verifica FEEDSM_PERMITE_DEMO=true na instalação demo"] --> B["Administração, Modo demonstração: Ligar"]
    B --> C["Carregar lote: escolhe cenário Indústria média, 90 dias de histórico"]
    C --> D["Lote LOTE-DEMO-2026-12-10 criado e marcado em todo registro"]
    D --> E["Apresenta: portal, carrinho, P1 do Alertmanager, kanban, calendário de mudanças, painel"]
    E --> F["Remover lote: apaga só registros e usuários do lote"]
    F --> G["Desligar o modo demonstração"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | PO | Na véspera, entra em `https://demo.feedsm.com.br` (domínio a definir, L-005). | Faixa permanente "Ambiente de demonstração: dados fictícios" no topo (RF-400 a RF-419). |
| 2 | PO | Administração, Modo demonstração, "Ligar". | Se a variável estiver desligada, o botão fica indisponível com a explicação (RN-650 a RN-699). |
| 3 | PO | "Carregar lote", cenário "Empresa Exemplo" (RN-652, RN-654). | Cria um lote identificado (ex.: `LOTE-DEMO-2026-12-10`) com 300 usuários fictícios (domínio `demo.feedsm.invalid`, RN-657), 12 grupos, catálogo e cerca de 900 registros entre REQ, RITM, INC, PRB e CHG, com datas relativas a hoje para os painéis de SLA fazerem sentido. Todo registro leva o identificador do lote. |
| 4 | PO | Apresenta usando roteiros prontos: (1) portal público e carrinho, refazendo o PA-01; (2) incidente grave disparado por um botão "Simular alerta do Alertmanager", refazendo o PA-03; (3) kanban do N1; (4) calendário de mudanças com um conflito; (5) feed pessoal de um solicitante mostrando que nota privada não aparece. | Os registros criados durante a apresentação também recebem o identificador do lote. |
| 5 | PO | Depois da reunião, "Remover lote". | Apaga todos os registros, notas, anexos, aprovações, vínculos e usuários do lote, e só eles; as linhas de auditoria do lote ficam no banco, fora da tela de auditoria (P-029). Mostra o resumo: "Lote Empresa Exemplo removido: 907 registros, 300 usuários, 12 grupos". |
| 6 | PO | "Desligar". Na instalação dedicada, o reset agendado (ver [operacao-e-runbooks.md](operacao-e-runbooks.md), RB-11) também recarrega um lote limpo toda madrugada. | Ambiente pronto para a próxima apresentação. |

**Registros.** Lote de demonstração e o que ele contém. **Notificações.** Durante o modo demonstração, e-mail, Slack, Teams e webhooks de saída ficam desviados para um registro interno, nunca saem para endereços reais (RN-650 a RN-699). **SLA.** Os relógios correm normalmente sobre os dados fictícios. **Resultado.** Apresentação realista, sem dado real e sem resíduo depois.

> **Dado** uma instalação com `FEEDSM_PERMITE_DEMO=false`,
> **Quando** o administrador abre Modo demonstração,
> **Então** os botões "Ligar" e "Carregar lote" ficam indisponíveis com a mensagem "Esta instalação não permite dados de demonstração".

> **Dado** o lote `LOTE-DEMO-2026-12-10` carregado e um INC real INC0004600 criado antes dele,
> **Quando** o administrador remove o lote,
> **Então** INC0004600 continua existindo e nenhum registro com o identificador do lote permanece.

## 11. Dependências deste documento

| Assunto | Documento dono | O que conferir |
| --- | --- | --- |
| Estados que a mudança padrão e a emergencial percorrem | `04-workflows/workflows-por-tipo.md` | PA-06 passo 3 e PA-07 |
| Regra de "incidente grave" e campo `incidente_grave` | `03-regras-de-negocio/incidentes.md` | PA-03 |
| Tipo de vínculo entre INC e PRB | `05-dados/modelo-de-dados.md` | PA-03 passo 10, PA-04 passo 1 |
| SLA padrão ITIL e início do relógio do RITM | `03-regras-de-negocio/prioridade-sla-escalonamento.md` | Seção 1.1, PA-01 |
| Desvio de notificações no modo demonstração | `03-regras-de-negocio/regras-gerais.md` (RN-650 a RN-699) | PA-09 |
| Auto-resolução de incidente grave | `07-integracoes/` (RN-550 a RN-599) | PA-03 passo 9 |
