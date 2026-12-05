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
| SLA | Valores do SLA padrão ITIL de fábrica (D-007, RN-303), contados no calendário "Expediente padrão" (RN-318). A tabela da seção 1.1 copia esses valores e é a referência dos exemplos. |
| Nomes de tabela e coluna | Os de `05-dados/esquema-sql-inicial.sql`. |

### 1.1 SLA padrão usado nos exemplos (RN-303)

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
| SCTASK | P1 a P4 | não se aplica | 4 h, 8 h, 20 h, 40 h | úteis |
| ITASK | P1 | não se aplica | 2 h | corridas |
| ITASK | P2 a P4 | não se aplica | 4 h, 16 h, 32 h | úteis |
| PRB | P1 a P4 | 4 h, 8 h, 20 h, 40 h (sair de `novo`) | não se aplica | úteis |
| PTASK, CTASK, CHG, REQ | todas | não se aplica | não se aplica | não se aplica |

"Úteis" conta no calendário "Expediente padrão": segunda a sexta, 08h00 às 18h00, dia útil de 10 horas, com os feriados cadastrados (RN-318, RN-319; ver [provisionamento-por-empresa.md](provisionamento-por-empresa.md), seção 8.1). O item de catálogo e o modelo de tarefa podem apontar SLA próprio (RN-094, RN-096, RN-330). CHG é governada pela janela planejada (RN-255), não por SLA.

Regra transversal de visibilidade: o solicitante e o beneficiário veem o SLA do pedido (RITM, INC); o time vê o SLA da tarefa (RF-228, RF-229). Nota privada nunca sai por e-mail, Slack, Teams, webhook, feed ou exportação (RF-182, RN-355, RN-580, R-001).

### 1.2 Mapa dos fluxos

Os RF e as RN de cada fluxo, com IDs exatos, estão na linha **Requisitos e regras** da própria seção. É dessa linha que a matriz de rastreabilidade tira a coluna "Processos".

| ID | Fluxo | Fase | Seção |
| --- | --- | --- | --- |
| PA-01 | Acesso ao ERP para três pessoas pelo carrinho | MVP | 2 |
| PA-02 | Incidente aberto por e-mail | MVP | 3 |
| PA-03 | Incidente grave P1 a partir do Alertmanager | MVP | 4 |
| PA-04 | Problema até erro conhecido e mudança | MVP | 5 |
| PA-05 | Mudança normal com CAB | MVP | 6 |
| PA-06 | Mudança padrão | MVP | 7 |
| PA-07 | Mudança emergencial | MVP | 8 |
| PA-08 | Configuração de conector de monitoramento | MVP (Alertmanager e Grafana), Fase 2 (demais, P-009) | 9 |
| PA-09 | Apresentação com o modo demonstração | MVP | 10 |

## 2. PA-01: acesso ao ERP para três pessoas pelo carrinho (MVP)

**Requisitos e regras.** RF-001, RF-004, RF-008, RF-009, RF-010, RF-011, RF-050, RF-051, RF-052, RF-053, RF-055, RF-056, RF-057, RF-058, RF-062, RF-065, RF-066, RF-067, RF-160, RF-164, RF-165, RF-167, RF-200, RF-228, RF-229, RF-384. RN-068, RN-069, RN-070, RN-071, RN-077, RN-079, RN-080, RN-090, RN-091, RN-096, RN-100, RN-101, RN-102, RN-103, RN-104, RN-105, RN-107, RN-108, RN-109, RN-111, RN-115, RN-311, RN-329, RN-330, RN-367, RN-401, RN-402, RN-409, RN-426.

**Gatilho.** A gestora de Compras, Juliana Martins Rocha, precisa que três analistas recém-contratados acessem o ERP (módulo Compras).

**Atores.**

| Ator | Papel no FeedSM | Responsabilidade |
| --- | --- | --- |
| Juliana Martins Rocha | `solicitante` | Monta o carrinho e submete |
| Diego Alves, Fernanda Costa Lima, Rafael Nunes | `solicitante` (beneficiários) | Recebem o acesso, acompanham o próprio item |
| Ricardo Teixeira (diretor de Suprimentos, gestor da Juliana) | aprovador designado (não é papel, P-013) | Aprova ou rejeita cada item |
| Grupo "Acessos e Identidade" | `agente` | Cria a conta no diretório e no ERP |
| Grupo "Sistemas Corporativos" | `agente` | Atribui o perfil de Compras no ERP |

**Item de catálogo.** "Acesso ao ERP", portal "Portal do Colaborador", categoria "Acessos". Variáveis: `modulo` (lista, obrigatória), `perfil` (lista condicional ao módulo, obrigatória), `justificativa` (texto, obrigatória), `data_inicio` (data, opcional). Aprovação: gestor do solicitante (RN-401, RN-402). Prioridade padrão P2, com SLA de resolução do RITM de 20 h úteis, 2 dias úteis (RN-096, RN-303). Modelo de tarefas sequencial: tarefa 1 para "Acessos e Identidade", tarefa 2 para "Sistemas Corporativos" (P-002, RN-090, RN-091).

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
| 1 | Juliana | Abre o item no portal, preenche as variáveis com beneficiário "Diego Alves" e clica em "Adicionar ao carrinho". Repete para Fernanda e Rafael. | Carrinho com três linhas, cada uma com beneficiário próprio (RF-050, RF-051, RN-071). |
| 2 | Juliana | Revisa o carrinho e clica em "Enviar pedido" às 09:12 de segunda-feira. | Cria REQ0001024 (estado derivado `aberta`) e um RITM por linha: RITM0001311 (Diego), RITM0001312 (Fernanda), RITM0001313 (Rafael), todos em `aguardando_aprovacao`. |
| 3 | FeedSM | Resolve o aprovador: gestor da solicitante no cadastro. Cria uma APR por RITM, ligada ao RITM (RN-401, RN-402, RN-103). | APR0003310, APR0003311, APR0003312 em `pendente`. |
| 4 | Ricardo | Recebe e-mail e notificação no app; aprova pelo app ou pelo botão do Slack (RF-167, RF-384, RN-426) às 10:40. | As três APR vão a `aprovada`; os RITMs vão a `aberto`. O modelo de tarefas é instanciado. |
| 5 | FeedSM | Cria as tarefas do modelo para cada RITM. A tarefa 1 fica `aberta`, a tarefa 2 fica `pendente` (aguarda a predecessora, não conta SLA). | Diego: SCTASK0002047 (`aberta`, Acessos e Identidade), SCTASK0002048 (`pendente`, Sistemas Corporativos). Fernanda: SCTASK0002049 e SCTASK0002050. Rafael: SCTASK0002051 e SCTASK0002052. |
| 6 | Coordenador de Acessos e Identidade | Atribui as três tarefas a Marcos Vieira (`agente`). | Fila e kanban do grupo atualizados (RF-200). |
| 7 | Marcos | Cria as contas, registra nota privada com o identificador interno da conta e nota pública "Conta criada, aguarde o perfil no ERP". Conclui as três tarefas às 14:05. | SCTASK0002047, 0002049, 0002051 em `concluida`. As predecessoras liberam SCTASK0002048, 0002050, 0002052 para `aberta`. RITMs vão a `em_atendimento`. |
| 8 | Agente de Sistemas Corporativos, Patrícia Gomes | Atribui o perfil "Compras: Analista" a cada usuário e conclui as tarefas na terça às 11:20. | As três tarefas em `concluida`. Cada RITM vai a `concluido` quando todas as suas tarefas terminam (RN-111). |
| 9 | FeedSM | Recalcula o estado derivado da REQ. | REQ0001024 em `concluida` (todos os itens em estado terminal). |

**Visibilidade (caso especial).** Patrícia vê SCTASK0002050 e o RITM0001312 de que ela é filha, mas não vê os outros RITMs da REQ0001024 (RN-115, RF-062). Diego vê o RITM0001311 (é beneficiário) e não vê os itens de Fernanda e Rafael.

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

**SLA que corre.** Para o solicitante: SLA de resolução do RITM (20 h úteis, RN-096), que começa quando o RITM vai a `aberto`, depois da aprovação; o tempo em `aguardando_aprovacao` não conta (RN-311, RF-228). Para o time: SLA de cada SCTASK (P2: 8 h úteis, RN-303), que começa quando a tarefa vai a `aberta`; tarefa `pendente` não conta (RN-329, RF-229).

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

**Requisitos e regras.** RF-080, RF-081, RF-082, RF-083, RF-084, RF-085, RF-163, RF-180, RF-181, RF-182, RF-186, RF-220, RF-227, RF-229, RF-378, RF-379, RF-380. RN-153, RN-155, RN-156, RN-159, RN-160, RN-162, RN-165, RN-166, RN-170, RN-303, RN-312, RN-313, RN-314, RN-353, RN-355, RN-577, RN-578, RN-579, RN-585. Premissa P-023.

**Gatilho.** Lucas Ferreira, analista financeiro, escreve para `suporte@metalpar.com.br` às 08:47: assunto "Pasta compartilhada do Financeiro não abre", corpo com o erro e um print anexado.

**Atores.** Lucas (`solicitante`); grupo "Service Desk N1" (`agente`, triagem); Camila Souza (`agente` do N1); grupo "Infraestrutura" (`agente`); André Barbosa (`agente` de Infraestrutura).

```mermaid
flowchart TD
    A["E-mail chega em suporte@metalpar.com.br"] --> B{"Remetente é usuário cadastrado?"}
    B -- "Sim" --> C{"Assunto contém número de registro existente?"}
    B -- "Não" --> X["Quarentena, sem resposta ao remetente (P-023, RN-153)"]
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
| 1 | FeedSM (entrada por e-mail) | Recebe a mensagem pelo provedor de entrada (L-001, a verificar), valida o remetente (usuário ativo, SPF, DKIM e DMARC, RN-153, RN-578), descarta resposta automática (RN-579) e verifica que a mensagem não cita registro existente (RN-577). | Cria INC0004512 em `novo`, canal `email`, grupo "Service Desk N1", descrição com o corpo do e-mail, anexo verificado antes de liberar download (P-015). |
| 2 | FeedSM | Responde ao remetente com o número no assunto: "[INC0004512] Pasta compartilhada do Financeiro não abre". | O identificador no assunto e o cabeçalho de mensagem permitem o threading das respostas (RN-577, RN-585). |
| 3 | Camila (N1) | Assume o incidente às 08:55. Classifica: categoria "Arquivos e pastas", serviço afetado "Servidor de arquivos", impacto `medio` (um departamento), urgência `media`. | Prioridade calculada P3 pela matriz (RF-220, RN-156). INC vai a `em_atendimento`. Relógio de resposta para (RN-312). |
| 4 | Camila | Testa o acesso remoto, confirma erro de permissão no grupo do diretório. Nota privada: "Grupo GG_FIN_LEITURA perdeu a ACL após a manutenção de sábado". Nota pública: "Identificamos a causa, a equipe de Infraestrutura vai corrigir". | Lucas recebe só a nota pública por e-mail. |
| 5 | Camila | Cria a ITASK0000120 para "Infraestrutura": "Restaurar ACL de \\\\arquivos\\financeiro para GG_FIN_LEITURA". | ITASK em `aberta`, com a prioridade do INC (P3, RN-159). O INC continua com Camila (dona do incidente). |
| 6 | André (Infraestrutura) | Assume a ITASK às 09:30, corrige a ACL, registra nota privada com o comando usado, conclui às 10:05. | ITASK0000120 em `concluida`. Camila recebe notificação. |
| 7 | Camila | Pede a Lucas que teste. Lucas responde ao e-mail "Funcionou, obrigado". | A resposta entra como nota pública no INC0004512 (threading, RN-353). |
| 8 | Camila | Resolve o incidente: código de resolução "Correção de permissão", nota de resolução pública. | INC em `resolvido` (RN-162; sem ITASK aberta, RN-160). Começa o prazo de confirmação de 3 dias úteis (RN-170). |
| 9 | Lucas | Clica em "Confirmar solução" no e-mail ou no portal. | INC vai a `fechado` (RN-165). Sem confirmação, vai a `fechado` sozinho depois do prazo (RN-170); "Não resolveu" reabre (RN-166). |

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

**SLA que corre.** INC P3: resposta 4 h úteis (cumprida às 08:55, 8 minutos), resolução 30 h úteis, 3 dias úteis (cumprida às 10:12; RN-303, RN-313). ITASK P3: resolução 16 h úteis (RN-303), visível só ao time (RF-229). Se Camila pusesse o INC `em_espera` com motivo `aguardando_usuario`, o relógio de resolução pausaria (RN-314, RF-227).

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

**Requisitos e regras.** RF-016, RF-087, RF-088, RF-090, RF-092, RF-231, RF-232, RF-372, RF-374, RF-375, RF-376, RF-377. RN-024, RN-175, RN-176, RN-177, RN-178, RN-180, RN-181, RN-182, RN-303, RN-304, RN-312, RN-323, RN-324, RN-571, RN-573, RN-574, RN-575.

**Gatilho.** Às 02:14 de quinta-feira o Alertmanager envia ao webhook do FeedSM o alerta `ERPBancoIndisponivel` (severidade `critical`) para o serviço "ERP". Dois minutos depois chegam `ERPApiErro5xx` e `PortalFornecedoresLento`.

**Atores.** Origem de integração "Alertmanager produção" (conta de integração, não usuário, P-013); plantonista do grupo "Infraestrutura", Thiago Ramos (`agente`); coordenadora de Infraestrutura, Beatriz Carvalho (`coordenador`), que vira responsável e gerente do incidente grave; grupo "Banco de Dados" (`agente`); gestor de mudanças, Paulo Henrique Dias (`gestor_de_mudancas`); comunicação aos usuários.

**Marcação de incidente grave.** Todo INC P1 é incidente grave; o `coordenador` pode declarar grave um INC P2, com motivo (RN-175). A marca é a coluna `incidente_grave` do registro (`05-dados/esquema-sql-inicial.sql`).

```mermaid
sequenceDiagram
    autonumber
    participant AM as Alertmanager
    participant F as FeedSM
    actor T as Thiago (plantão Infraestrutura)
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
    T->>F: inicia o atendimento às 02:19
    B->>F: abre ITASK0000131 para Banco de Dados
    B->>U: nota pública e aviso no portal: ERP indisponível
    BD->>F: disco cheio no servidor de banco, libera espaço, conclui ITASK
    AM->>F: alertas resolved
    F->>B: nota privada: alertas normalizados (sem auto-resolução para grave)
    B->>F: cria PRB0000087 vinculado e resolve INC0004530
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | FeedSM | Recebe o POST, valida o token por origem, aplica a predefinição Alertmanager (PA-08, RF-372, RF-374). Chave de deduplicação: `fingerprint` do alerta (campo do payload do Alertmanager, a verificar em prometheus.io/docs/alerting/latest/configuration/#webhook_config). | Cria INC0004530: impacto `alto`, urgência `alta`, P1, serviço "ERP", grupo "Infraestrutura", `incidente_grave` verdadeiro, canal `monitoramento` (RF-092, RN-182). |
| 2 | FeedSM | Correlação: os dois alertas seguintes citam o serviço "ERP" dentro da janela de 10 minutos configurada na origem (correlação, RN-573, RF-376). | Não cria INC novo; registra os alertas em `eventos_recebidos`, ligados ao INC0004530 por `tarefa_id`. Alerta repetido com o mesmo `fingerprint` só incrementa `ocorrencias` (deduplicação, RN-180, RN-571, RF-375). |
| 3 | FeedSM | Aplica a declaração de incidente grave (RN-175, RF-087). | Notifica plantonista, coordenadora, administradores e canal de Teams "Incidentes graves" por todos os canais ativos, sem agrupamento. Beatriz, coordenadora do grupo, vira responsável do INC. O INC entra no painel "Incidentes graves". |
| 4 | Thiago | Às 02:19 leva o INC a `em_atendimento` e registra nota privada com o primeiro diagnóstico. | Relógio de resposta P1 cumprido, 5 min de 15 (RN-312). |
| 5 | Beatriz | Conduz o incidente grave como responsável. Cria ITASK0000131 para "Banco de Dados". Liga a ponte de crise (fora do sistema) e registra o link em nota privada. | ITASK em `aberta`, prioridade herdada P1. |
| 6 | Beatriz | Comunicação: nota pública no INC0004530 e aviso de indisponibilidade no portal para o serviço "ERP" (RN-176, RF-016). O FeedSM lembra de atualizar o aviso a cada 30 minutos enquanto durar. | Usuários que abrirem INC sobre o ERP veem o aviso no formulário e podem clicar em "Me avisar quando resolver", que cria um INC filho do grave. |
| 7 | Thiago | Durante a crise chegam INC0004531 e INC0004532 por e-mail sobre o ERP. Thiago os marca como `duplicado_de` INC0004530 (RN-024, RF-088). | Os duplicados vão a `fechado` com código `duplicado`, sem passar por confirmação. Os solicitantes recebem nota pública automática e passam a receber as notificações do INC0004530, sem ganhar acesso de leitura a ele. |
| 8 | Grupo Banco de Dados (Sérgio Lopes) | Identifica disco de log cheio, libera espaço, banco volta às 03:02. Conclui ITASK0000131. | ITASK em `concluida`. |
| 9 | FeedSM | Recebe os alertas com `status: resolved`. | Marca os alertas como `resolvido`. A auto-resolução nunca se aplica a incidente grave (RN-182), e o INC já teve intervenção humana (RN-574, RN-575): o INC continua `em_atendimento`, recebe nota privada "Alertas normalizados na origem" e a responsável decide (RN-181). |
| 10 | Beatriz | Cria PRB0000087 "Disco de log do banco do ERP enche sem alerta preventivo" a partir do INC0004530 (RN-178, RF-090), com vínculo `causado_por` (o INC é causado pelo PRB, `vinculos_tarefas.tipo`). Depois resolve o INC0004530 às 03:10. | INC grave só vai a `resolvido` vinculado a um PRB (RN-177). INC em `resolvido`; o código e o texto de solução são copiados como nota pública para INC0004531 e INC0004532 (RN-024); o PRB segue em PA-04. |
| 11 | Beatriz | Registra a revisão pós-incidente como nota privada estruturada (linha do tempo, impacto, ações). | Insumo do problema. Relatório formal de revisão pós-incidente: Fase 2. |

**Registros criados.** INC0004530 (principal), INC0004531 e INC0004532 (duplicados), ITASK0000131, PRB0000087, eventos de integração.

**Notificações.**

| Momento | Destinatário | Canal |
| --- | --- | --- |
| Passo 3 | Plantonista e coordenadora de Infraestrutura, administradores | App, Teams, e-mail. SMS e WhatsApp só na Fase 3 (D-005). |
| Passo 3 | Canal "Incidentes graves" | Teams e Slack |
| Passo 5 | Fila de Banco de Dados | App, Teams |
| Passo 6 | Solicitantes vinculados e aviso no portal | E-mail, app, portal |
| Passo 10 | Solicitantes dos três INC | E-mail com nota de resolução |

**SLA que corre.** INC P1 em horas corridas (RN-303, RN-304): resposta 15 min (cumprida em 5), resolução 4 h (cumprida em 56 min). Escalonamento automático a 50% e 75% do prazo de resolução, se não resolvido (RN-323, RN-324, RF-231, RF-232).

**Resultado.** Um único incidente para três alertas e dois chamados de usuários, comunicação centralizada e um problema aberto para a causa raiz.

**Critérios de aceite.**

> **Dado** a origem "Alertmanager produção" com janela de correlação de 10 minutos por serviço,
> **Quando** chegam `ERPBancoIndisponivel` às 02:14 e `ERPApiErro5xx` às 02:16, ambos com `service="ERP"`,
> **Então** existe um único incidente, INC0004530, com os dois alertas registrados como eventos.

> **Dado** o alerta com o mesmo `fingerprint` enviado cinco vezes em 3 minutos,
> **Quando** o FeedSM processa os envios,
> **Então** nenhum incidente novo é criado e `eventos_recebidos.ocorrencias` mostra 5.

> **Dado** o INC0004530 com `incidente_grave` verdadeiro,
> **Quando** o Alertmanager envia `resolved`,
> **Então** o incidente continua `em_atendimento`, recebe a nota privada "Alertas normalizados na origem" e só vai a `resolvido` por ação humana, com PRB vinculado ou a justificativa "Sem análise de causa".

## 5. PA-04: gestão de problema até erro conhecido e mudança que resolve (MVP)

**Requisitos e regras.** RF-091, RF-110, RF-111, RF-112, RF-113, RF-114, RF-115, RF-116, RF-117, RF-284. RN-021, RN-022, RN-205, RN-207, RN-210, RN-211, RN-213, RN-214, RN-216, RN-217, RN-300, RN-303, RN-725, RN-726.

**Gatilho.** PRB0000087, aberto em PA-03, mais dois incidentes anteriores do mesmo tipo (INC0004100 e INC0004377) identificados por busca.

**Atores.** Coordenadora de problema: Beatriz Carvalho (`coordenador`); grupo "Banco de Dados" (`agente`); gestor de mudanças Paulo Henrique Dias.

```mermaid
stateDiagram-v2
    [*] --> novo: PRB0000087 criado a partir do INC0004530
    novo --> em_analise: Beatriz atribui ao grupo Banco de Dados
    em_analise --> causa_identificada: PTASK0000033 conclui a análise
    causa_identificada --> erro_conhecido: KB0000150 publicado com solução de contorno
    erro_conhecido --> resolvido: CHG0000412 fechada com sucesso
    resolvido --> fechado: Beatriz fecha após 10 dias úteis sem reincidência
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Beatriz | Vincula INC0004100 e INC0004377 ao PRB0000087. | Três INC ligados ao problema (vários INC para um PRB, RN-021, RN-210, RF-112). |
| 2 | Beatriz | Atribui ao grupo "Banco de Dados" e cria PTASK0000033 "Análise de causa raiz: crescimento do log de transações". | PRB em `em_analise`; PTASK em `aberta` (RN-211, RF-115). |
| 3 | Sérgio Lopes | Conclui a análise: rotina de backup do log falha desde a troca de credencial de 12/10, e não há alerta preventivo de disco a 80%. Conclui a PTASK0000033. | PRB em `causa_identificada`, campo de causa raiz preenchido (RN-205, RF-113). |
| 4 | Sérgio | Escreve KB0000150 "ERP fora do ar por disco de log cheio: solução de contorno" com os passos de liberação de espaço. Marca como erro conhecido ligado ao PRB0000087, visível só para agentes (P-011). | KB publicado; PRB em `erro_conhecido`. A transição exige o artigo publicado (RN-207, RN-725, RF-114, RF-284). Novos INC com o mesmo sintoma mostram o artigo como sugestão ao agente (RN-726, RF-091). |
| 5 | Sérgio | Cria PTASK0000034 "Propor correção definitiva" e, a partir dela, a mudança CHG0000412 "Corrigir credencial do backup de log e criar alerta de disco a 80%". | CHG em `rascunho`, vínculo `resolve` (CHG0000412 resolve PRB0000087). Segue o PA-05 (RN-214, RN-216, RF-116). |
| 6 | FeedSM | Quando a CHG0000412 vai a `fechada` com resultado `sucesso`, notifica a coordenadora do problema. | Sugestão "A mudança que resolve este problema foi concluída" (RN-022). |
| 7 | Beatriz | Marca PRB0000087 como `resolvido`, com a solução definitiva e a CHG0000412 fechada com `sucesso` como evidência (RN-213). | Os INC vinculados recebem a proposta de resolução (RF-117). Começa o período de observação de 10 dias úteis, configurável (RN-217). |
| 8 | FeedSM e Beatriz | Ao completar 10 dias úteis sem novo INC vinculado, o FeedSM avisa Beatriz, que fecha o problema; não há fechamento automático (RN-217). O KB0000150 é revisado para indicar "Corrigido pela CHG0000412". | PRB em `fechado`. |

**Registros criados.** PTASK0000033, PTASK0000034, KB0000150, CHG0000412, vínculos.

**Notificações.** Atribuição ao grupo (app, Teams); conclusão de PTASK (app); publicação de erro conhecido (app, para os grupos de atendimento do serviço "ERP"); fechamento da mudança vinculada (app, e-mail para a coordenadora).

**SLA que corre.** PRB tem SLA de resposta (prazo para sair de `novo`) e não tem SLA de resolução (RN-303). Beatriz registra impacto `alto` e urgência `alta` no PRB0000087, P1 pela matriz (RN-300); ele tem 4 h úteis para sair de `novo`, cumpridas quando ela o leva a `em_analise`. PTASK não tem SLA no padrão (RN-303); o prazo é combinado pela coordenadora.

**Resultado.** Causa raiz documentada, contorno disponível para o N1 enquanto a correção não sai, e mudança rastreável ligada ao problema.

**Critérios de aceite.**

> **Dado** o PRB0000087 em `causa_identificada`,
> **Quando** Sérgio publica KB0000150 marcado como erro conhecido ligado a ele,
> **Então** o problema vai a `erro_conhecido` e um novo INC com serviço "ERP" e categoria "Indisponibilidade" mostra KB0000150 entre as sugestões do agente.

> **Dado** a CHG0000412 com vínculo `resolve` para PRB0000087,
> **Quando** a mudança vai a `fechada` com resultado `falha`,
> **Então** o problema continua em `erro_conhecido` e a coordenadora recebe "Mudança vinculada fechou com falha".

## 6. PA-05: mudança normal com avaliação de risco, CAB e CTASKs (MVP)

**Requisitos e regras.** RF-130, RF-131, RF-133, RF-134, RF-136, RF-137, RF-138, RF-140, RF-164, RF-166. RN-251, RN-255, RN-257, RN-258, RN-259, RN-262, RN-265, RN-266, RN-270, RN-271, RN-273, RN-274, RN-275, RN-276, RN-277, RN-278, RN-279, RN-404, RN-405, RN-406.

**Gatilho.** CHG0000412 criada em PA-04, tipo `normal`.

**Atores.** Solicitante e responsável da mudança: Sérgio Lopes (`agente`); gestor de mudanças: Paulo Henrique Dias (`gestor_de_mudancas`); dona do serviço principal "ERP": Fernanda Rocha (aprovadora de nível 1); CAB: Paulo, Beatriz Carvalho, Juliana Martins Rocha (aprovadores de nível 2); implementadores do grupo "Banco de Dados"; grupo "Monitoramento".

```mermaid
flowchart LR
    A["rascunho: Sérgio preenche plano, risco, plano de volta"] --> B["avaliacao: Paulo revisa risco e conflitos"]
    B --> C{"Conflito no calendário?"}
    C -- "Sim" --> B2["Reagenda janela"] --> B
    C -- "Não" --> D["aguardando_aprovacao: nível 1 dona do serviço, nível 2 CAB"]
    D --> E{"Os dois níveis aprovam?"}
    E -- "Não" --> X["volta a rascunho"]
    E -- "Sim" --> F["agendada: janela sábado 22h a 23h30"]
    F --> G["em_implementacao: CTASKs em sequência"]
    G --> H["em_revisao: resultado registrado"]
    H --> I["fechada"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Sérgio | Preenche descrição, justificativa, serviços afetados ("ERP", "Backup"), plano de implementação, plano de volta, plano de teste e janela proposta: sábado 19/12/2026, 22h00 a 23h30. | CHG0000412 em `rascunho` (RN-251, RN-255, RN-257). |
| 2 | Sérgio | Responde o questionário de risco (RN-258, RF-133). | Pontuação 13, risco calculado `alto` (faixa de 12 a 18, RN-259). |
| 3 | Sérgio | Envia para avaliação. | CHG em `avaliacao`. Paulo é notificado. |
| 4 | FeedSM | Verifica conflitos no calendário de mudanças: janelas sobrepostas com serviço em comum (RN-262, RF-137, RF-138). | Encontra CHG0000409 "Atualização do sistema operacional do servidor do ERP" no mesmo sábado, 22h00 a 02h00. Mostra o conflito nas duas CHG. Conflito não bloqueia: avançar com a janela mantida exigiria marcar "Ciente do conflito com CHG0000409" e justificar. |
| 5 | Paulo | Combina com Sérgio e move a janela para domingo 20/12/2026, 08h00 a 09h30. Nova verificação: sem conflito. | Janela gravada. |
| 6 | Paulo | Clica em "Enviar para aprovação". Risco `alto`: nível 1 é o dono do serviço principal; nível 2 é o CAB em modo "Maioria" (RN-265, RN-266, RF-134). | CHG em `aguardando_aprovacao`. Nasce APR0003320 para Fernanda Rocha. As APR do CAB só nascem quando o nível 1 é satisfeito (RN-404). |
| 7 | Fernanda e CAB | Fernanda aprova APR0003320 na segunda. Nascem APR0003321 (Paulo), APR0003322 (Beatriz) e APR0003323 (Juliana). Na reunião semanal de terça às 15h, Paulo projeta a pauta do CAB (RN-266); Paulo e Juliana aprovam. | Maioria atingida: 2 de 3 (RN-405, RN-406). CHG em `agendada` (RN-270). Aparece no calendário de mudanças. |
| 8 | FeedSM | Na aprovação, instancia as CTASKs do plano (sequenciais). | CTASK0000981 "Trocar credencial da rotina de backup do log" (Banco de Dados), CTASK0000982 "Criar alerta de disco a 80%" (Monitoramento, `pendente`), CTASK0000983 "Teste pós-implementação" (Banco de Dados, `pendente`) (RN-276, RF-136). |
| 9 | Implementador | Domingo às 08h00 clica em "Iniciar implementação". | CHG em `em_implementacao` (RN-273). Sistema registra horário real de início. |
| 10 | Implementadores | Concluem CTASK0000981 (08h20), CTASK0000982 (08h45) e CTASK0000983 (09h10). | Cada conclusão libera a próxima (RN-277). |
| 11 | Sérgio | Com todas as CTASKs terminadas, registra o resultado `sucesso` (RN-278, RF-140). | CHG em `em_revisao`. |
| 12 | Paulo | Revisa evidências e fecha (RN-279). | CHG em `fechada`. O vínculo `resolve` dispara o passo 6 do PA-04. |

**Registros criados.** CHG0000412, APR0003320 a APR0003323, CTASK0000981 a CTASK0000983.

**Notificações.** Envio para avaliação (Paulo, app e e-mail); conflito detectado (Sérgio e Paulo, app); aprovação pendente (Fernanda e depois o CAB, e-mail, app, Slack ou Teams); mudança agendada (solicitante, implementadores, donos dos serviços afetados, e-mail); lembrete 24 h antes da janela (implementadores); início e fim da implementação (canal de Teams "Mudanças"); resultado (CAB).

**SLA que corre.** CHG e CTASK não têm SLA (RN-303); o controle é a janela planejada (RN-255). Se a janela terminar com a CHG ainda em `agendada`, ela recebe a marca "Janela expirada" e só pode ser reprogramada ou cancelada (RN-274). Se continuar em `em_implementacao` depois do fim da janela, responsável e gestor recebem alerta a cada 30 minutos (RN-275).

**Resultado.** Mudança aprovada por quem responde pelo risco, sem colisão no calendário, com execução e resultado registrados.

**Critérios de aceite.**

> **Dado** a CHG0000409 agendada para sábado 19/12/2026 das 22h00 às 02h00 com serviço afetado "ERP",
> **Quando** Paulo tenta agendar a CHG0000412 para o mesmo sábado, 19/12/2026, das 22h00 às 23h30 com serviço afetado "ERP",
> **Então** o sistema mostra o conflito com CHG0000409 nas duas mudanças e, para avançar com a janela mantida, exige marcar "Ciente do conflito com CHG0000409" e escrever a justificativa.

> **Dado** a CHG0000412 em `aguardando_aprovacao` com APR0003320 (nível 1) pendente,
> **Quando** Fernanda rejeita APR0003320 com o motivo "Fechamento contábil no domingo",
> **Então** a mudança volta a `rascunho` com o motivo em nota privada e notificação a Sérgio, nenhuma APR do CAB é criada e nenhuma CTASK é criada.

## 7. PA-06: mudança padrão (MVP)

**Requisitos e regras.** RF-130, RF-131, RF-132, RF-138, RF-140. RN-252, RN-253, RN-254, RN-262, RN-279.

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
    F -- "sucesso" --> G["em_revisao: André fecha"]
    F -- "falha" --> H["Notifica o gestor; duas falhas em 90 dias suspendem o modelo"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | André | Em "Nova mudança", escolhe o modelo padrão. Os campos de plano, risco (`baixo`) e plano de volta vêm do modelo, só leitura (RN-252, RN-253, RF-132). | CHG0000415 tipo `padrao`. Alterar plano ou risco exigiria "Converter em mudança normal" (RN-253). |
| 2 | André | Informa o servidor, o tamanho e a janela (terça, 12h00 a 12h30). | O sistema verifica conflitos de calendário como na normal (RN-262, RF-138). |
| 3 | André | Clica em "Agendar mudança". | A CHG vai de `rascunho` direto a `agendada`, sem avaliação nem APR: a pré-aprovação é a ativação do modelo (RN-252). |
| 4 | André | Na janela, inicia, conclui a CTASK única do modelo e registra o resultado `sucesso` (RF-140). | `em_implementacao`, `em_revisao`. |
| 5 | André | Fecha a mudança: `em_revisao` vai a `fechada` pelo responsável ou pelo gestor, nunca sozinha (RN-279). Se o resultado fosse `falha` ou `revertida`, o gestor de mudanças seria notificado, e duas dessas em 90 dias suspendem o modelo (RN-254). | CHG0000415 em `fechada`. |

**Registros.** CHG0000415, CTASK0000990. **Notificações.** Agendamento e fechamento no canal "Mudanças". **SLA.** Janela, como na normal. **Resultado.** Mudança rotineira registrada em minutos, sem passar pelo CAB.

> **Dado** o modelo padrão "Ampliar disco de VM até 100 GB",
> **Quando** André cria a CHG0000415 a partir dele e envia,
> **Então** a mudança vai a `agendada` sem criar aprovação, e os campos de risco e plano de volta não podem ser editados.

## 8. PA-07: mudança emergencial (MVP)

**Requisitos e regras.** RF-130, RF-131, RF-135, RF-140. RN-262, RN-268, RN-269, RN-270, RN-271, RN-279.

**Gatilho.** Durante o INC0004530 (PA-03), além de liberar espaço, a equipe precisa ampliar o disco de log do banco do ERP para o serviço não cair de novo antes da correção definitiva, fora de qualquer janela.

**Atores.** Sérgio Lopes (implementador); grupo "Gestores de mudança", em que Paulo Henrique Dias (`gestor_de_mudancas`) está de plantão e aprova; Paulo também faz a revisão pós-implementação.

```mermaid
flowchart LR
    A["INC0004530 P1 em atendimento"] --> B["Sérgio cria CHG0000411 emergencial"]
    B --> C["aguardando_aprovacao: grupo Gestores de mudança, qualquer um"]
    C --> D{"Aprovada?"}
    D -- "Não" --> X["volta a rascunho"]
    D -- "Sim" --> E["agendada para agora"]
    E --> F["em_implementacao: CTASK0000979"]
    F --> G["em_revisao: resultado registrado"]
    G --> H["Revisão pós-implementação pelo gestor, até 5 dias úteis"]
    H --> I["fechada"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | Sérgio | Cria CHG0000411 tipo `emergencial` a partir do INC0004530. Campos mínimos: descrição, justificativa, plano de volta (RF-135). | Vínculo obrigatório com o INC que motivou a mudança: INC0004530 `relacionado` a CHG0000411 (RN-268). |
| 2 | FeedSM | Leva a CHG de `rascunho` direto a `aguardando_aprovacao`, sem `avaliacao`, com um único nível: grupo "Gestores de mudança", modo "Qualquer um" (RN-268). | CHG em `aguardando_aprovacao`; APR0003314 para Paulo, de plantão. Os gestores são notificados por todos os canais, sem agrupamento. |
| 3 | Paulo | Aprova pelo app ou pelo Slack às 02:41. | CHG em `agendada` com janela "agora" (RN-270). Se houver conflito de calendário, avançar exige "Ciente do conflito" e justificativa (RN-262). |
| 4 | Sérgio | Implementa e registra o resultado `sucesso` às 02:58. | `em_implementacao`, `em_revisao`. |
| 5 | FeedSM | Mudança emergencial só vai a `fechada` com a revisão pós-implementação de um `gestor_de_mudancas`, em até 5 dias úteis após o fim da implementação (RN-269, RF-140). | Lembrete ao gestor no prazo; vencido, o administrador é notificado. |
| 6 | Paulo | Preenche a revisão na terça (o que aconteceu, se a emergência se justificou, o que muda no processo) e fecha (RN-279). | CHG0000411 em `fechada`. |

**Registros.** CHG0000411, APR0003314, CTASK0000979. **Notificações.** Aprovação urgente (app, Slack, Teams, e-mail); início e fim no canal "Mudanças"; lembrete da revisão pós-implementação. **SLA.** Sem SLA próprio; o tempo do INC continua correndo. **Resultado.** Restauração rápida sem perder o controle: a aprovação é registrada e a revisão é obrigatória.

> **Dado** a CHG0000411 emergencial em `em_revisao` com resultado `sucesso` e sem revisão pós-implementação,
> **Quando** Paulo tenta fechá-la,
> **Então** o servidor recusa e a CHG continua em `em_revisao`; passados 5 dias úteis do fim da implementação sem a revisão, o administrador é notificado.

## 9. PA-08: configuração de um conector de monitoramento (MVP)

**Requisitos e regras.** RF-341, RF-371, RF-372, RF-373, RF-374, RF-375, RF-376, RF-377, RF-385, RF-386. RN-182, RN-551, RN-564, RN-565, RN-567, RN-568, RN-570, RN-571, RN-573, RN-576. Premissas P-009, P-024.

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
| 2 | Renata | Define: nome "Alertmanager produção"; grupo padrão "Infraestrutura"; mapeamento de severidade (`critical` para impacto `alto` e urgência `alta`; `warning` para `medio` e `media`); rótulo que indica o serviço (`service`); chave de deduplicação (`fingerprint`); janela de correlação de 10 minutos (RN-571, RN-573); auto-resolução ligada, que é o padrão das predefinições de monitoramento (RN-576) e nunca se aplica a incidente grave (RN-182); solicitante padrão Sérgio Lopes, usuário real, obrigatório para ativar a origem (P-024). | Configuração salva em `origens_integracao`, com tipo, escopos e grupos alcançados da conta de integração (RN-551, RF-371). |
| 3 | FeedSM | Gera o token da origem e mostra uma única vez, junto com a URL do webhook (`https://servicos.metalpar.com.br/api/v1/webhooks/entrada/whk_3mF8qL2zT9`, RF-372). O identificador `whk_...` sozinho não autentica e o segredo nunca vai na URL (RN-564). O banco guarda só o SHA-256 do token (RN-565). | Renata copia o token para o cofre da equipe, nunca para chat ou e-mail. |
| 4 | Sérgio | Configura o `webhook_config` do Alertmanager com a URL e o token no cabeçalho de autorização (campos do Alertmanager a verificar em prometheus.io/docs/alerting/latest/configuration/#webhook_config). | Alertmanager pronto para enviar. |
| 5 | Renata | Clica em "Enviar evento de teste" ou pede a Sérgio um alerta de teste. | O FeedSM mostra o payload recebido, o resultado do mapeamento e o INC que seria criado, sem criar ("Testar mapeamento", RN-570, RF-373). |
| 6 | Renata | Ativa a origem. | Origem `ativa`. Limite de 600 requisições por minuto por origem aplicado (RN-568, RF-386). |

**Registros.** Origem de integração, evento de auditoria "Origem criada por Renata Moura", eventos de teste. **Notificações.** Para os administradores: "Nova origem de integração ativada" (app, e-mail). **SLA.** Não se aplica. **Resultado.** Alertas viram incidentes com prioridade e grupo corretos, sem código novo.

> **Dado** a origem "Alertmanager produção" ativa,
> **Quando** chega um POST com token inválido,
> **Então** a resposta é 401 sem corpo explicativo, nenhum registro é criado, a falha conta para o alerta de 10 falhas em 5 minutos (RN-567) e a chamada entra no registro de integração com o IP de origem (RF-385).

> **Dado** a origem recém-criada,
> **Quando** Renata fecha a tela do token,
> **Então** o token não pode ser exibido de novo, só regenerado (o anterior deixa de valer).

## 10. PA-09: apresentação com o modo demonstração (MVP)

**Requisitos e regras.** RF-400, RF-401, RF-402, RF-403, RF-404, RF-405, RF-406, RF-407. RN-650, RN-651, RN-652, RN-653, RN-654, RN-655, RN-657, RN-658, RN-660, RN-661, RN-663.

**Gatilho.** O Product Owner vai apresentar o FeedSM a um prospect na quinta às 14h.

**Atores.** Product Owner como `administrador` da instalação de demonstração; FeedSM.

**Formato recomendado (P-008 a).** Instalação dedicada de demonstração (`demo`), com `FEEDSM_PERMITE_DEMO=true`, reset agendado e nenhum dado real. O formato (b), lote numa instalação qualquer, só funciona com a variável ligada; produção de cliente nasce com ela desligada (R-005).

```mermaid
flowchart TD
    A["Verifica FEEDSM_PERMITE_DEMO=true na instalação demo"] --> B["Administração, Modo demonstração: Ligar"]
    B --> C["Carregar lote: escolhe cenário Empresa Exemplo"]
    C --> D["Lote LOTE-DEMO-2026-12-10 criado e marcado em todo registro"]
    D --> E["Apresenta: portal, carrinho, P1 do Alertmanager, kanban, calendário de mudanças, painel"]
    E --> F["Remover lote: apaga só registros e usuários do lote"]
    F --> G["Desligar o modo demonstração"]
```

**Passos.**

| # | Quem | Ação | Efeito |
| --- | --- | --- | --- |
| 1 | PO | Na véspera, entra em `https://demo.feedsm.com.br` (domínio a definir, L-005). | Faixa permanente "Ambiente de demonstração: dados fictícios" no topo (RN-660, RF-404). |
| 2 | PO | Administração, Modo demonstração, "Ligar". | Se a variável estiver desligada, o botão fica indisponível com a explicação (RN-651, RF-400, RF-401). |
| 3 | PO | "Carregar lote", cenário "Empresa Exemplo" (RN-652, RN-654, RF-402, RF-406). | Cria um lote identificado (ex.: `LOTE-DEMO-2026-12-10`) com 300 usuários fictícios (domínio `demo.feedsm.invalid`, RN-657), 12 grupos, catálogo e cerca de 900 registros entre REQ, RITM, INC, PRB e CHG, com datas relativas a hoje para os painéis de SLA fazerem sentido (RN-655). Todo registro leva o identificador do lote (RN-653). |
| 4 | PO | Apresenta usando roteiros prontos: (1) portal público e carrinho, refazendo o PA-01; (2) incidente grave disparado por um botão "Simular alerta do Alertmanager", refazendo o PA-03; (3) kanban do N1; (4) calendário de mudanças com um conflito; (5) feed pessoal de um solicitante mostrando que nota privada não aparece. | Os registros criados durante a apresentação também recebem o identificador do lote. |
| 5 | PO | Depois da reunião, "Remover lote" (RN-661, RF-403). | Apaga todos os registros, notas, anexos, aprovações, vínculos e usuários do lote, e só eles; as linhas de auditoria do lote ficam no banco, fora da tela de auditoria (P-029). Mostra o resumo: "Lote Empresa Exemplo removido: 907 registros, 300 usuários, 12 grupos". |
| 6 | PO | "Desligar". Na instalação dedicada, o reset agendado (ver [operacao-e-runbooks.md](operacao-e-runbooks.md), RB-11) também recarrega um lote limpo toda madrugada (job `reset_demo`, RN-663, RF-405). | Ambiente pronto para a próxima apresentação. |

**Registros.** Lote de demonstração e o que ele contém. **Notificações.** Durante o modo demonstração, e-mail, Slack, Teams e webhooks de saída ficam desviados para um registro interno, nunca saem para endereços reais (RN-658, RF-407). **SLA.** Os relógios correm normalmente sobre os dados fictícios. **Resultado.** Apresentação realista, sem dado real e sem resíduo depois.

> **Dado** uma instalação com `FEEDSM_PERMITE_DEMO=false`,
> **Quando** o administrador abre Modo demonstração,
> **Então** os botões "Ligar" e "Carregar lote" ficam indisponíveis com a mensagem "Esta instalação não permite dados de demonstração".

> **Dado** o lote `LOTE-DEMO-2026-12-10` carregado e um INC real INC0004600 criado antes dele,
> **Quando** o administrador remove o lote,
> **Então** INC0004600 continua existindo e nenhum registro com o identificador do lote permanece.

## 11. Dependências deste documento

| Assunto | Documento dono | O que conferir |
| --- | --- | --- |
| Estados da mudança padrão e da emergencial | `04-workflows/workflows-por-tipo.md`, `03-regras-de-negocio/mudancas.md` (RN-252, RN-268) | PA-06 passo 3, PA-07 passo 2 |
| Incidente grave e coluna `incidente_grave` | `03-regras-de-negocio/incidentes.md` (RN-175, RN-177, RN-182), `05-dados/esquema-sql-inicial.sql` | PA-03 |
| Tipo de vínculo entre INC e PRB | `05-dados/esquema-sql-inicial.sql` (`vinculos_tarefas.tipo`) | PA-03 passo 10, PA-04 passo 1 |
| SLA padrão, calendário e início do relógio do RITM | `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-303, RN-311, RN-318) | Seção 1.1, PA-01 |
| Saídas desligadas no modo demonstração | `03-regras-de-negocio/regras-gerais.md` (RN-658) | PA-09 |
| Auto-resolução e incidente grave | `07-integracoes/entrada-api-webhooks-email.md` (RN-574 a RN-576), RN-182 | PA-03 passo 9, PA-08 passo 2 |
| Rota do webhook de entrada | `10-system-design/estrutura-do-repositorio.md` | PA-08 passo 3 |
