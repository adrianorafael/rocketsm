# Documentação do FeedSM

O FeedSM é um sistema de gerenciamento de serviços de TI (ITSM) focado em Service Desk e nos processos ITIL de requisição, incidente, problema e mudança. Esta pasta reúne o planejamento completo antes de qualquer código de produção.

Estado atual: **Fase 1 consolidada, Fase 2 (system design) em andamento**. Ver o andamento em [registro-de-aprovacoes.md](registro-de-aprovacoes.md).

## Como navegar

| Pasta | Conteúdo | Comece por |
| --- | --- | --- |
| [00-controle](.) | Índice, glossário, premissas, decisões (ADR), aprovações, rastreabilidade | [lacunas-e-premissas.md](lacunas-e-premissas.md) |
| [01-produto](../01-produto/) | Visão, escopo, personas, jornadas, roadmap e backlog | [visao-e-escopo.md](../01-produto/visao-e-escopo.md) |
| [02-requisitos](../02-requisitos/) | Requisitos funcionais por módulo e não funcionais | [requisitos-funcionais.md](../02-requisitos/requisitos-funcionais.md) |
| [03-regras-de-negocio](../03-regras-de-negocio/) | Regras de negócio por processo | [regras-gerais.md](../03-regras-de-negocio/regras-gerais.md) |
| [04-workflows](../04-workflows/) | Estados, transições e guardas de cada tipo de registro | [workflows-por-tipo.md](../04-workflows/workflows-por-tipo.md) |
| [05-dados](../05-dados/) | Modelo de dados, DDL inicial, políticas RLS, retenção e LGPD | [modelo-de-dados.md](../05-dados/modelo-de-dados.md) |
| [06-acessos-e-administracao](../06-acessos-e-administracao/) | Autenticação, papéis, grupos, painel de administração, primeiro administrador | [autenticacao-e-papeis.md](../06-acessos-e-administracao/autenticacao-e-papeis.md) |
| [07-integracoes](../07-integracoes/) | Entrada (API, webhooks, e-mail) e saída (e-mail, Slack, Teams, webhooks) | [entrada-api-webhooks-email.md](../07-integracoes/entrada-api-webhooks-email.md) |
| [08-processos](../08-processos/) | Processos de atendimento, provisionamento por empresa (passo a passo técnico em [provisionamento.md](../provisionamento.md)), atualização, operação | [processos-de-atendimento.md](../08-processos/processos-de-atendimento.md) |
| [09-seguranca](../09-seguranca/) | Modelo de ameaças e controles | [modelo-de-ameacas.md](../09-seguranca/modelo-de-ameacas.md) |

## Convenções de identificadores

Todo requisito, regra e história tem um ID estável. Um ID nunca é reaproveitado: item removido fica marcado como `removido` com a data. As faixas abaixo evitam colisão entre documentos escritos em paralelo.

### Requisitos funcionais (`RF-nnn`), em `02-requisitos/requisitos-funcionais.md`

| Faixa | Módulo |
| --- | --- |
| RF-001 a RF-049 | Portais de serviço e catálogo |
| RF-050 a RF-079 | Carrinho e requisições (REQ, RITM, SCTASK) |
| RF-080 a RF-109 | Incidentes |
| RF-110 a RF-129 | Problemas |
| RF-130 a RF-159 | Mudanças e calendário de mudanças |
| RF-160 a RF-179 | Tarefas e aprovações |
| RF-180 a RF-199 | Notas, atividade e feed do usuário |
| RF-200 a RF-219 | Kanban e filas |
| RF-220 a RF-249 | Prioridade, SLA e escalonamento |
| RF-250 a RF-279 | Notificações e automações |
| RF-280 a RF-299 | Base de conhecimento e erros conhecidos |
| RF-300 a RF-319 | Relatórios e painéis |
| RF-320 a RF-369 | Administração, acessos, usuários e grupos |
| RF-370 a RF-399 | Integrações de entrada e de saída |
| RF-400 a RF-419 | Modo demonstração |
| RF-420 a RF-439 | Busca global, perfil, preferências e página inicial |

### Regras de negócio (`RN-nnn`)

| Faixa | Documento |
| --- | --- |
| RN-001 a RN-049 | `03-regras-de-negocio/regras-gerais.md` |
| RN-050 a RN-099 | `03-regras-de-negocio/catalogo-e-carrinho.md` |
| RN-100 a RN-149 | `03-regras-de-negocio/requisicoes-itens-e-tarefas.md` |
| RN-150 a RN-199 | `03-regras-de-negocio/incidentes.md` |
| RN-200 a RN-249 | `03-regras-de-negocio/problemas.md` |
| RN-250 a RN-299 | `03-regras-de-negocio/mudancas.md` |
| RN-300 a RN-349 | `03-regras-de-negocio/prioridade-sla-escalonamento.md` |
| RN-350 a RN-399 | `03-regras-de-negocio/notas-publicas-e-privadas.md` |
| RN-400 a RN-449 | `03-regras-de-negocio/aprovacoes-e-delegacao.md` |
| RN-450 a RN-499 | `03-regras-de-negocio/notificacoes-e-automacoes.md` |
| RN-500 a RN-549 | `06-acessos-e-administracao/` (acessos, papéis, grupos) |
| RN-550 a RN-599 | `07-integracoes/` |
| RN-600 a RN-649 | `05-dados/retencao-e-lgpd.md` |
| RN-650 a RN-699 | Modo demonstração (`03-regras-de-negocio/regras-gerais.md`, seção própria) |
| RN-700 a RN-719 | `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`: kanban e filas |
| RN-720 a RN-739 | Mesmo arquivo: base de conhecimento |
| RN-740 a RN-759 | Mesmo arquivo: relatórios e painéis |
| RN-760 a RN-779 | Mesmo arquivo: busca, perfil, preferências e página inicial |
| RN-780 a RN-799 | `07-integracoes/` (extensão da faixa RN-550 a RN-599, esgotada) |

### Outros identificadores

| Prefixo | Uso | Onde |
| --- | --- | --- |
| `RNF-nnn` | Requisito não funcional | `02-requisitos/requisitos-nao-funcionais.md` |
| `US-nnn` | História de usuário | `01-produto/roadmap-e-backlog.md` |
| `EP-nn` | Épico | `01-produto/roadmap-e-backlog.md` |
| `TELA-nnn` | Tela (definida na Fase 3) | `11-design/mapa-de-telas.md` |
| `CT-nnn` | Caso de teste (Fase 5) | `qa/` e specs |
| `PA-nn` | Processo de atendimento ponta a ponta | `08-processos/processos-de-atendimento.md` |
| `PV-nn`, `GL-nn` | Passo de provisionamento, item do checklist de go-live | `08-processos/provisionamento-por-empresa.md` |
| `AT-nn` | Regra de atualização de versões | `08-processos/atualizacao-de-versoes-em-varias-instalacoes.md` |
| `RB-nn` | Runbook de operação | `08-processos/operacao-e-runbooks.md` |
| `LC-nn` | Gargalo ou recomendação de limites e custos | `10-system-design/limites-e-custos.md` |
| `SD-nnn` | Item do system design (Fase 2) | `10-system-design/` |
| `AM-nnn` | Ameaça | `09-seguranca/modelo-de-ameacas.md` |
| `CTRL-nnn` | Controle de segurança | `09-seguranca/controles-e-lgpd.md` |
| `D-nnn`, `P-nnn`, `L-nnn`, `R-nnn` | Decisão, premissa, lacuna, risco | [lacunas-e-premissas.md](lacunas-e-premissas.md) |
| `PEND-nnn` | Pendência que depende do Product Owner | [pendencias.md](pendencias.md) |
| `ADR nnnn` | Registro de decisão de arquitetura | [registro-de-decisoes/](registro-de-decisoes/) |

O modelo de dados (`05-dados/modelo-de-dados.md`) e as políticas RLS (`05-dados/politicas-rls.md`) não têm IDs próprios: são identificados pelo nome da tabela, da função ou da política, e citam as regras (RN) e os controles (CTRL) que implementam.

### Nomes canônicos de tabelas

O rascunho executável `05-dados/esquema-sql-inicial.sql` é a fonte canônica dos nomes de tabela e coluna. Documento que cite uma tabela usa o nome do esquema. Mapa de nomes antigos usados durante a escrita paralela:

| Nome antigo | Nome canônico |
| --- | --- |
| `eventos_saida`, `fila_notificacoes` | `fila_envios` (outbox de e-mail, Slack e Teams) |
| `entregas_saida` | `entregas_webhook` (entregas de webhooks de saída; configuração em `webhooks_saida`) |
| `eventos_integracao`, `alertas_integracao` | `eventos_recebidos` (eventos de entrada com `chave_deduplicacao`) |
| `canal_origem` | coluna `canal_abertura` de `tarefas` |
| `execucoes_job` | `execucoes_job` (tabela nova, acrescentada ao esquema na consolidação) |

### Marcação de fase de entrega

Todo requisito, regra e história leva uma das marcas: **MVP**, **Fase 2**, **Fase 3**. O que está fora do escopo é dito explicitamente.

### Critérios de aceite

Sempre no formato **Dado, Quando, Então**, com dados concretos (números de registro, nomes, prazos). Exemplo:

> **Dado** o incidente INC0004512 com prioridade P2 e SLA de resolução de 8 horas úteis,
> **Quando** o agente muda o estado para "Em espera" com o motivo "Aguardando usuário",
> **Então** o relógio de resolução pausa e o painel de SLA mostra "Pausado desde 14:32".

## Regras de escrita

1. Nenhum travessão (os caracteres de meia-risca e travessão). Use vírgula, dois-pontos, ponto ou parênteses. Antes de cada entrega roda `LC_ALL=C.UTF-8 grep -rnP "[\x{2014}\x{2013}]" docs/`.
2. Português do Brasil, vocabulário do domínio ITIL e de Service Desk.
3. Concreto: tabelas, SQL, diagramas Mermaid, exemplos de payload. Nada de texto promocional.
4. Nada de API inventada: o que não foi conferido na documentação oficial fica marcado como "a verificar" com o link de onde conferir.
