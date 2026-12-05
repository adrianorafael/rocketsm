# Lacunas, premissas e decisões de abertura

Este arquivo registra tudo o que foi respondido na abertura, o que foi assumido e o que ainda está em aberto. Todo agente do squad lê este arquivo antes de escrever qualquer documento. Quando um documento depender de algo marcado como premissa, ele cita o ID (`P-nnn`, `L-nnn`, `R-nnn`).

Atualizado em 2026-12-05, Fase 1.

## 1. Respostas da abertura (decisões do Product Owner)

| ID | Tema | Decisão | Origem |
| --- | --- | --- | --- |
| D-001 | Repositório | Privado e renomeado para `feedsm`. A mudança de visibilidade e o renome são feitos pelo dono no GitHub; nenhum push acontece antes de o repositório ficar privado (R2). | Resposta 1 |
| D-002 | Plano do Supabase | Free em desenvolvimento, demonstração e piloto. Pro quando a instalação vira produção. Enquanto estiver no Free, a R10 exige `supabase db dump` agendado. | Resposta 2 |
| D-003 | Porte de referência | De 10 a 50 agentes, de 200 a 2.000 usuários finais, cerca de 100 usuários simultâneos por instalação. Empresas médias com TI interna. | Resposta 3 |
| D-004 | Autenticação | Padrão de fábrica: e-mail e senha. SSO (Google, Microsoft Entra ID, SAML), MFA e convites ficam disponíveis e são ligados pelo administrador de cada instalação. | Resposta 4 |
| D-005 | Canais de saída no MVP | E-mail, Slack, Microsoft Teams e notificação dentro do app. WhatsApp e SMS ficam para a fase 3. | Resposta 5 |
| D-006 | E-mail para ticket | Entra no MVP. Provedor de envio e de recebimento "a verificar", comparado num ADR. | Resposta 6 |
| D-007 | SLA | O produto vem com uma proposta padrão ITIL e o administrador cria, edita e desativa as próprias definições de SLA. | Resposta 7 |
| D-008 | QA e revisão | QA do squad, roteiro para o Claude Cowork e o próprio Product Owner. O Product Owner é o revisor humano exigido pelo nível N3. Como o projeto tem uma pessoa só nesse papel, a revisão pelo próprio autor do pedido fica registrada como risco aceito (R-004). | Resposta 8 |
| D-009 | Modo demonstração | Precisa existir uma versão de demonstração, ativável e desativável, com dados fictícios realistas, para o Product Owner fazer apresentações. | Resposta 9 |
| D-010 | Portais de serviço | O portal é o diferencial comercial. Uma instalação pode ter um ou mais portais, cada um com catálogo, identidade e público próprios. Portais podem ser públicos para navegação, mas toda submissão exige autenticação. | Resposta 10 |
| D-011 | Feed do usuário | Cada pessoa tem um feed com as atualizações dos seus registros, interações e comentários. A página inicial é escolhida pela pessoa: feed, painéis (dashboards) ou o portal. | Resposta 11 |

## 2. Decisões herdadas do prompt mestre (não reabrir)

| ID | Decisão |
| --- | --- |
| D-020 | Nome do produto: FeedSM. |
| D-021 | Stack: Next.js (App Router, TypeScript) na Vercel; Supabase (Postgres, Auth, Storage, Realtime, RLS). MongoDB descartado. |
| D-022 | Single-tenant por empresa: conta Vercel, projeto Supabase, domínio, segredos e dados próprios. Sem `tenant_id`. Replicável a partir de um repositório-template. |
| D-023 | Português do Brasil, interface preparada para i18n, aderência à LGPD. |
| D-024 | Diante de "completo" ou "simples", escolher simples e registrar o adiado. |
| D-025 | Skill `development-pattern-for-web-apps` obrigatória; em conflito de segurança e processo, a skill prevalece e o conflito vira ADR. |

## 3. Premissas assumidas pelo squad

Premissa é uma decisão tomada sem confirmação explícita. Pode ser revista no portão da fase.

| ID | Premissa | Justificativa |
| --- | --- | --- |
| P-001 | **Nível de segurança N3** (skill, R7): dados pessoais de terceiros e dados de infraestrutura. Squad completo de oito papéis e revisor humano no portão de release. | Um ITSM guarda nomes, e-mails, telefones, cargos, gestores, pedidos de RH e acessos, e detalhes de servidores e vulnerabilidades. |
| P-002 | **Estados fixos por tipo de registro no MVP**, com rótulos e motivos de espera configuráveis. Workflow configurável (estados e transições criados pelo administrador) fica para a fase 3. O que é configurável no MVP é o **modelo de tarefas** de cada item de catálogo (sequência, paralelismo, grupo, condição simples). | Simplicidade (D-024), testes de RLS e de SLA previsíveis. |
| P-003 | **Herança da Task**: tabela base `tarefas` com as colunas comuns e uma tabela de extensão por tipo (chave primária compartilhada, relação 1:1). A arquiteta confirma ou substitui no ADR de herança. | Permite fila, kanban, SLA e busca sobre a base, sem colunas esparsas em excesso. |
| P-004 | **Notas privadas fisicamente separadas das públicas** (tabelas distintas, ou uma tabela com RLS por visibilidade mais visão segura): decisão final no ADR de notas privadas. Em qualquer caso a privacidade é garantida por RLS e por toda saída (API, notificação, webhook, exportação, busca, feed). | Defesa em profundidade, regra do prompt mestre. |
| P-005 | **Numeração legível** por tipo, com prefixo e sete dígitos: `REQ0001024`, `RITM0001311`, `SCTASK0002047`, `INC0004512`, `ITASK0000120`, `PRB0000087`, `PTASK0000033`, `CHG0000412`, `CTASK0000981`, `APR0003310`, `KB0000150`. Sequência por tipo, sem lacuna garantida. | Convenção conhecida pelo mercado e fácil de falar ao telefone. |
| P-006 | **MFA desligado de fábrica** (D-004), mas a tela de configuração recomenda ligar para agentes e administradores, e o checklist de go-live pergunta isso. | Respeita D-004 sem esconder o risco (R-002). |
| P-007 | **Portal público**: visitante anônimo navega no catálogo e lê artigos marcados como públicos daquele portal. Ao clicar em "Solicitar" ou "Adicionar ao carrinho", é levado ao login e volta ao item. Itens e artigos são privados por padrão; tornar público é ato explícito por item. | D-010 com o menor risco de exposição. |
| P-008 | **Modo demonstração em dois formatos**: (a) instalação dedicada de demonstração com reset agendado, recomendada; (b) carga de um lote de dados fictícios numa instalação qualquer, permitida só quando a variável de ambiente `FEEDSM_PERMITE_DEMO=true` estiver ligada, com remoção total por lote. Produção de cliente nasce com a variável desligada. | D-009 sem misturar dado fictício com dado real (R-005). |
| P-009 | **Canais no MVP** conforme D-005. Conectores específicos de monitoramento (Zabbix, Grafana, Alertmanager, Datadog, CloudWatch, UptimeRobot) entram como **predefinições** do mapeador genérico de webhook: o MVP traz o mapeador e duas predefinições (Alertmanager e Grafana); as demais na fase 2. CI/CD para mudança na fase 2. | Um motor, várias predefinições, menos código. |
| P-010 | **Automações "quando X, então Y"** na fase 2. No MVP há regras de notificação configuráveis e ações automáticas fixas dos workflows. | Simplicidade. |
| P-011 | **Base de conhecimento** no MVP com artigos, categorias, visibilidade por portal e público, e marcação de erro conhecido ligada a problema. Fluxo de revisão e aprovação de artigo na fase 2. | Problema sem erro conhecido perde metade do valor. |
| P-012 | **Relatórios**: painel operacional no MVP (fila, backlog, SLA em risco, volume); painel gerencial (MTTR, reincidência, taxa de sucesso de mudança, incidentes causados por mudança) na fase 2. | Simplicidade. |
| P-013 | **Papéis de fábrica**: `solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. "Aprovador" não é papel: é qualquer pessoa designada numa aprovação. Contas de integração são entidades próprias, não usuários. | Matriz de permissão pequena e testável. |
| P-014 | **Fuso e calendário**: cada instalação tem um fuso padrão (padrão `America/Sao_Paulo`) e calendários de expediente com feriados. Datas gravadas em UTC (`timestamptz`). | Correção de SLA. |
| P-015 | **Anexos**: Storage privado, URL assinada de curta duração, limite de 25 MB por arquivo no MVP, lista de tipos permitidos, verificação antivírus antes de liberar o download (provedor "a verificar"). | R7 e prompt mestre. |
| P-016 | **Idioma**: interface em pt-BR no MVP, com textos externalizados para i18n. Inglês e espanhol na fase 3. | D-023. |
| P-017 | **Hierarquia de grupos** opcional, um nível de pai por grupo, herança de visibilidade de cima para baixo apenas quando marcada. | Pedido do prompt, sem árvore complexa. |
| P-018 | **Busca** no MVP com Postgres full text (`tsvector`, dicionário `portuguese`) respeitando RLS. Motor externo de busca descartado no MVP. | Volume de referência (D-003) cabe no Postgres. |
| P-019 | **Slug do repositório e do pacote**: `feedsm`. Versão inicial `0.1.0`. | D-001 e skill. |
| P-020 | **Ambiente de preview**: projeto Supabase separado para preview e demonstração enquanto no plano Free (Branching exige plano pago, a verificar). | D-002. |

## 4. Lacunas (perguntas ainda sem resposta)

| ID | Lacuna | Impacto | Quem decide | Prazo |
| --- | --- | --- | --- | --- |
| L-001 | Provedor de e-mail transacional e de recebimento (entrada por e-mail) | Contrato da entrada por e-mail, custo, threading | Product Owner, com ADR da arquiteta | Fase 2 |
| L-002 | Provedor de antivírus para anexos | Custo e latência do upload | Arquiteta e Segurança | Fase 2 |
| L-003 | Política de retenção padrão (quantos anos manter tickets fechados e auditoria) | LGPD, custo de storage | Product Owner | Portão da Fase 1 |
| L-004 | Se usuários externos (clientes do cliente, terceirizados) entram no MVP | Modelo de papéis e portal | Product Owner | Portão da Fase 1 |
| L-005 | Domínio e marca da primeira instalação e da instalação de demonstração | Provisionamento, e-mail, SSO | Product Owner | Fase 2 |
| L-006 | Se o FeedSM é licenciado, vendido como serviço gerenciado ou os dois | Procedimento de atualização em várias instalações e acesso do fornecedor às instalações | Product Owner | Portão da Fase 1 |

## 5. Riscos registrados

| ID | Risco | Probabilidade | Impacto | Tratamento |
| --- | --- | --- | --- | --- |
| R-001 | Vazamento de nota privada por um caminho que não passa pela RLS (chave secreta, exportação, webhook, e-mail, busca, feed) | Média | Alto | Separação física (P-004), testes obrigatórios de isolamento por canal, revisão de segurança em todo caminho de saída |
| R-002 | Instalação em produção sem MFA para administradores (D-004) | Alta | Alto | Aviso persistente no painel, item do checklist de go-live, recomendação documentada |
| R-003 | Plano Free do Supabase em uso real sem backup automático e com pausa por inatividade | Média | Alto | Dump agendado (R10), bloqueio de go-live sem plano Pro ou dump verificado |
| R-004 | Revisor humano único, que também é quem pede a mudança | Alta | Médio | Risco aceito pelo Product Owner; checklist de revisão escrito e revisão de segurança independente por agente |
| R-005 | Dado fictício do modo demonstração misturado a dado real | Baixa | Alto | Variável de ambiente que bloqueia a carga, lote marcado, remoção total por lote, instalação dedicada recomendada |
| R-006 | Portal público expondo item ou artigo interno | Média | Médio | Privado por padrão, ato explícito de publicação, teste de acesso anônimo por item |
| R-007 | Divergência entre instalações (versões e migrações) | Média | Alto | Procedimento de atualização em várias instalações, migrações expandir, migrar, contrair, inventário de versões |
| R-008 | Limites do plano da Vercel e do Supabase (conexões, Realtime, Edge Functions) no porte D-003 | Média | Médio | Verificação na Fase 2 em `limites-e-custos.md` |
| R-009 | Skill de desenvolvimento escrita para "apps pessoais" aplicada a produto replicável | Certa | Baixo | ADR 0002 registra a adaptação |

## 6. O que ficou para depois (adiado conscientemente)

| Item | Fase | Motivo |
| --- | --- | --- |
| Workflow configurável pelo administrador | 3 | P-002 |
| Automações "quando X, então Y" | 2 | P-010 |
| Painel gerencial | 2 | P-012 |
| Conectores de monitoramento além de Alertmanager e Grafana; CI/CD para mudança | 2 | P-009 |
| WhatsApp e SMS | 3 | D-005 |
| CMDB completo | Fora do escopo inicial | Prompt mestre |
| Revisão e aprovação de artigos de conhecimento | 2 | P-011 |
| Inglês e espanhol | 3 | P-016 |
