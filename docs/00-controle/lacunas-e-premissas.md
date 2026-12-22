# Lacunas, premissas e decisões de abertura

Este arquivo registra tudo o que foi respondido na abertura, o que foi assumido e o que ainda está em aberto. Todo agente do squad lê este arquivo antes de escrever qualquer documento. Quando um documento depender de algo marcado como premissa, ele cita o ID (`P-nnn`, `L-nnn`, `R-nnn`).

Atualizado em 2026-12-05, consolidação da Fase 1.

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
| D-012 | Plano da Vercel | O desenvolvimento usa o plano Hobby e o ambiente local. O Product Owner assina o plano Pro no fim do desenvolvimento, antes da primeira demonstração a cliente e de qualquer produção. Restrições de uso comercial do Hobby não bloqueiam o trabalho até lá. | Mensagem de 2026-12-05 |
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
| P-020 | **Ambientes** (revista na consolidação): desenvolvimento com Supabase local (CLI); um projeto Supabase Free para a instalação de demonstração; um projeto Supabase Free para preview e QA. O Free permite dois projetos por pessoa dona (limite conferido em `10-system-design/limites-e-custos.md`), então cada instalação de cliente usa a organização Supabase do próprio cliente ou o plano Pro. | D-002, limite de projetos Free. |

| P-021 | **Integrações acessam o banco por um papel Postgres dedicado** `feedsm_integracao`, sem `BYPASSRLS`, com a origem identificada por configuração local da transação (`feedsm.origem_id`) e políticas RLS por origem. Escopos de chave de API no vocabulário de `07-integracoes` (`incidentes:escrever`, `notas_privadas:ler`). Funcionamento com o pooler em modo transação a provar na Fase 2. | Menor privilégio; a secret key nunca é usada por rota de integração. |
| P-022 | **Teams no MVP por Workflows** com Adaptive Card e botão que abre a página de confirmação no FeedSM (`Action.OpenUrl`). Ação sem sair do Teams exige bot registrado no Entra ID do cliente e fica para a Fase 2. Slack tem botões interativos no MVP. Cada empresa cria o próprio app do Slack a partir de um manifesto. | Conectores O365 do Teams foram aposentados (fonte em `07-integracoes`). |
| P-023 | **Remetente de e-mail desconhecido vai para quarentena** e nunca recebe resposta automática; o administrador pode liberar domínios. | Evita spam virar chamado e laço de e-mail. |
| P-024 | **Solicitante padrão por origem de webhook**: usuário real, obrigatório para ativar a origem. | Todo registro precisa de solicitante. |
| P-025 | **Dados de referência**: papéis, estados, tipos de vínculo e matriz de prioridade entram por migração; SLA padrão, calendários, feriados, catálogo inicial e grupos de exemplo entram por `npm run db:seed -- --referencia`, idempotente e permitido em produção. | R9 e R10. |
| P-026 | **Primeiro administrador** pelo seed com convite por e-mail (o segredo de produção marcado como Sensitive não volta no `vercel env pull`). Nenhuma rota de cadastro aberta. | Ver `06-acessos-e-administracao/bootstrap-do-primeiro-admin.md`. |
| P-027 | **Retenção padrão proposta** (L-003): registros 5 anos após o fechamento, auditoria 5 anos, eventos de atividade 2 anos, feed exibe 90 dias, corpo das entregas de integração 7 dias. Configurável por instalação. | Proposta de `05-dados/retencao-e-lgpd.md`, aguardando o Product Owner. |
| P-028 | **Exportação do titular (LGPD) sem notas privadas por padrão**; a encarregada de dados complementa manualmente, com auditoria. | Notas privadas citam terceiros e análises internas. |
| P-029 | **Auditoria do lote de demonstração não é apagada**: as linhas de auditoria levam `lote_demo_id` e são filtradas da interface; a remoção do lote apaga os dados de negócio, não a trilha. A instalação dedicada de demonstração (P-008a) é o caminho recomendado. | A auditoria é imutável (ADR 0011); substitui a exceção proposta em RN-004. |
| P-030 | **Bucket `marca` com leitura pública** só para logotipos e imagens de capa dos portais, sem dado pessoal, com SVG sanitizado. Todo outro arquivo fica em bucket privado. | Portal público anônimo precisa mostrar a marca (ADR 0012). |
| P-031 | **Visibilidade do agente da SCTASK** (RN-115, RN-367): vê o RITM pai inteiro; das tarefas irmãs vê só número, título, grupo, estado e etapa; da REQ vê só número, solicitante e data; não vê os outros RITM. Implementado por visão restrita ou função `security definer`, porque RLS sozinha não restringe colunas. | Mínimo de dado de terceiros. |
| P-032 | **Plano da Vercel nas instalações de cliente**: Pro. Região das funções `gru1`, próxima do Supabase `sa-east-1`. | D-012 e `limites-e-custos.md`. |
| P-033 | **E-mail do Supabase Auth por SMTP próprio** desde a primeira instalação (o SMTP embutido envia poucas mensagens por hora e só para a equipe do projeto). | Convites e recuperação de senha (D-004). |
| P-034 | **Volumes de referência de ITSM**: 1,5 registro por usuário por mês, 10 e-mails por registro, 35% dos registros com anexo de 0,8 MB em média. Revisar após 30 dias de piloto. | Estimativa de custo e de banco. |
| P-035 | **Rotas decididas a partir das telas (etapa 3B-1)**: lista da base de conhecimento do portal em `/portais/<slug>/artigos`; página `/manutencao` servida pelo proxy; 403 renderizado na própria rota pedida; confirmação de envio como estado do carrinho com redirecionamento ao detalhe da REQ; `/primeiro-acesso` não existe (RN-545), a troca de senha no primeiro login usa `/trocar-senha`. | Mapa de rotas de `10-system-design/estrutura-do-repositorio.md` e telas TELA-001 a 036. |
| P-036 | **Acesso e sistema na página `05 Portal do Usuário`** do Figma, em grupos próprios (Acesso, Portal do usuário, Sistema), e não na página `04 Padrões`. Nome de quadro: `TELA-nnn \| Nome \| rota \| largura modo \| estado`. | Organização do arquivo Figma. |
| P-037 | **`/feed`, `/aprovacoes` e `/meu-perfil` com o cabeçalho do portal** para quem só usa o portal; para quem atende, o cabeçalho do Atendimento (definido na etapa 3B-2). | Consistência de navegação por perfil. |
| P-038 | **Lacunas da biblioteca de componentes corrigidas na etapa 3B-3**: CabecalhoPortal (item atual, contagem do carrinho, visitante, avatar em 360), Botao com ícone, token de véu de modal, EditorNota só pública, UploadAnexo com 25 MB e 10 arquivos, ajuste a 328 px. Telas ainda faltantes do portal (`/configurar-segundo-fator`, `/trocar-senha`, `/meu-perfil/seguranca`, linha indisponível RN-075, aviso de limite RN-070, próximos passos por item RN-082, ações de itens concluídos RF-021 e RF-069) entram na mesma etapa. | Relatório da designer da etapa 3B-1. |
| P-039 | **Perfil de demonstração em instalação mista não exerce `administrador` nem `auditor`** (REV-029). Agente, coordenador e gestor de mudanças valem, com leitura e escrita presas ao lote. Na instalação de demonstração dedicada (`demo_dedicada = true`) os papéis valem por inteiro. | Contas demo têm senha conhecida da apresentação (RN-657). |
| P-040 | **Portal com público restrito não pode ser público** (observação do REV-005). O banco recusa `publico = true` em portal com público restrito. | Evita que o anônimo veja artigos de um portal restrito. |
| P-041 | **Sem códigos de recuperação de MFA no MVP.** Quem perde o aplicativo autenticador pede ao administrador a remoção do fator (RN-504) e cadastra de novo. O link "Usar um código de recuperação" da TELA-002 vira "Perdeu o acesso ao aplicativo? Fale com o administrador". Códigos de recuperação ficam para a Fase 2. | Lacuna da etapa 3B-3a. |
| P-042 | **Segurança da conta pela própria pessoa (TELA-026)**: troca do aplicativo autenticador com nova verificação; remoção do fator só quando a política da instalação não o exige; lista de sessões com navegador, sistema, cidade aproximada e últimos 30 dias; "Sair dos outros dispositivos" encerra as demais sessões (RF-429). Rota canônica `/meu-perfil/seguranca`. | Divergência entre RF-429, RN-510 e o mapa de rotas. |
| P-043 | **Troca de senha no primeiro login não pede a senha atual** (a sessão veio do convite ou da senha temporária). | TELA-008. |
| P-044 | **Limite do carrinho: 20 linhas ou 50 itens**, com aviso também na página do item (TELA-014). O texto da RN-070 é corrigido para citar os dois limites. | Divergência na RN-070. |
| P-045 | **Regras de comportamento dos padrões de interface** (no máximo três toasts, filtros e aba refletidos no endereço, formulário de três a cinco etapas com revisão final) valem como padrão de interface, listadas em `11-design/padroes.md`, seção 9. Mensagem opcional ao informar item não atendido (RF-069). Na NavLateral, detalhes de INC, RITM, SCTASK e PRB marcam Filas; CHG marca Mudanças. | Relatório da etapa 3B-3a. |
| P-046 | **Painel operacional também para o agente**, limitado aos grupos dele (RF-300, RF-303). | Divergência entre RF-300 e o mapa de rotas. |
| P-047 | **Importação de usuários por CSV limitada a 2.000 linhas** (RF-323, RN-513). | Divergência com `painel-de-administracao.md`. |
| P-048 | **Aprovação por maioria fica na Fase 2** (emendada por P-060: no MVP, só no nível CAB da CHG). No MVP, os modos são todos, qualquer um e sequencial, conforme 03. | Só aparecia em `painel-de-administracao.md`. |
| P-049 | **Kanban configurado em dois níveis**: o administrador cuida das visões globais em `/administracao/kanban` (TELA-223), e o coordenador das visões do próprio grupo, pela tela do kanban. Rotas novas: `/administracao/integracoes/entrada/nova` e `/administracao/integracoes/canais`. Na administração, a NavLateral fica recolhida e há uma subnavegação de 224 px. | Etapa 3B-3b. |
| P-050 | **Fases 4 e 5 começam antes do fechamento do G3.** Com a Designer parada por cota até 2026-12-08, segue o que não depende de decisão visual: a base da Fase 5 sem interface (bootstrap, migrações a partir do esquema, `qa/banco` no CI, specs de fundação) e o trabalho documental da 3B-4, marcado "a conferir pela designer". O G3 continua aguardando. O G4 só fecha depois da revisão de fidelidade pela Designer. Tela com conteúdo sabidamente errado no Figma é construída com o conteúdo decidido e registrada no relatório de fidelidade como divergência pendente no Figma. | Instrução do Product Owner de trabalhar sem parar (G1). |
| P-051 | **Divergências de rota do mapa de telas.** `/atendimento` é a visão geral do atendente (TELA-100), e não redireciona para a fila. A área `/administracao` responde 404 a quem não é administrador (RN-532, esconder a existência), como exceção à regra geral do 403 renderizado na própria rota (P-035). A criação rápida de incidente (TELA-112) é um diálogo que também tem rota própria, `/incidentes/registrar-incidente`, aberta como página quando acessada direto. `/aprovacoes` tem duas molduras, portal e atendimento, conforme o perfil (P-037). | `11-design/mapa-de-telas.md`, seção 2. |
| P-052 | **Divergências decididas na spec 0004** (seção 7): duplicado vai a `fechado` com código `duplicado` (RN-024 e workflow), e não a `cancelado` (RF-088); o solicitante cancela o próprio incidente enquanto ele não está `resolvido` (RN-161); as transições do INC seguem `workflows-por-tipo.md` (sem `resolvido` para `cancelado`; `novo` e `em_espera` podem ir a `resolvido`); INC para PRB é o vínculo `causado_por`, não uma coluna `problema_id`. RF-088, RF-081, RF-093 e RN-020 devem ser alinhados no próximo passe de documentação. | Spec 0004. |
| P-053 | **Designer no Opus para o que restou da Fase 3.** O Fable atingiu o limite de uso em 2026-12-05; o Product Owner autorizou em 2026-12-06 o Opus no papel exclusivo de Designer para as etapas 3B-4a, 3B-4b e 3B-4c e para a revisão de fidelidade da Fase 4. O papel continua separado: quem desenha não revisa, e a revisão do G3 é de outro papel. Os itens marcados "a conferir pela designer" são conferidos pela designer no Opus. | Pedido do Product Owner em 2026-12-06; fecha a PEND-020. |
| P-054 | **Dia de referência dos dados fictícios das telas.** Todo o arquivo Figma trata como "agora" a sexta-feira, 4 de dezembro de 2026, às 14:12 (dia útil, para que relógio de SLA, filas e selos de risco façam sentido). Prazos, datas relativas e selos derivam dessa referência e das metas da RN-303; o RITM0001311 (aberto em 30/11 às 11:17, meta de 50 h úteis) aparece "SLA em risco" com 7 h 05 min restantes. | Pendência 1 da etapa 3B-4a; a página 06 misturava 04/12 e 05/12 (sábado). |
| P-055 | **Dias úteis do prazo de reabertura.** Contam os dias depois do término até hoje que têm expediente e não são feriado, no fuso do calendário do RITM; calendário 24x7 conta todos os dias. | Spec 0007, RF-C19; fecha a PEND-027. |
| P-056 | **Divergências decididas na spec 0007** (seção 7), pela regra mais específica: (1) condições do formulário só com E (RN-062, não RF-010); (2) beneficiário inativo torna só a linha indisponível e o resto segue, mas formulário inválido aborta o envio inteiro (RN-075 e RN-077, não RF-055); (3) a quantidade conta nos 50 itens, com máximo de 50 por linha (RN-070, não os 99 da RN-072); (4) grupo da tarefa por variável fica na Fase 2 (RN-093, não RF-161); (5) prazo de reabertura pelo calendário (PEND-027 sobre RN-012); (6) rejeição exige motivo de pelo menos 10 caracteres (RN-408); (7) a submissão valida contra a versão vigente do formulário e o RITM guarda essa versão (RN-064); (8) nível com modos misturados é avaliado como `todos`. RF-010, RF-055, RF-161 e RN-012 e RN-072 devem ser alinhados no próximo passe de documentação. | Spec 0007. |
| P-057 | **Decisões da etapa 3B-4c.** Aceitas as rotas `/requisicoes/registrar-pedido`, `/administracao/estrutura-organizacional`, `/administracao/notificacoes/entregas` (com `?aba=entregas`) e `/administracao/modo-demonstracao/caixa-de-saida`; ação de ajustar prioridade some para quem não tem permissão; TELA-125 também como página própria (P-051); vínculo do Slack pedido em Integrações e confirmado por mensagem direta; Meu perfil com cinco abas (seleção em 360); item "Estrutura organizacional" na navegação da administração; seleção da TELA-122 vale entre páginas carregadas. Esperas de nova tentativa seguem o RF-258 inteiro (1, 5, 15, 60 e 240 minutos). RF-408: senha de conta de apresentação nunca é exibida; o administrador gera uma senha nova mostrada uma única vez, com aviso. A TELA-115 passa a usar um incidente próprio ainda sem responsável, para não contradizer o INC0004512. Larguras de 320, 560 e 640 viram variáveis de layout. | Relatório da etapa 3B-4c em 2026-12-06. |
| P-058 | **Divergências decididas na spec 0008** (seção 7, quinze itens), pela regra mais específica. Entre elas: pseudônimo pela RN-612; `acessos_dado_pessoal` retido 5 anos (RN-618); agenda da retenção como etapa diária do tique (ADR 0030); prazo do pedido do titular de 15 dias corridos (RN-608); pedido do titular só pela RPC. Lista completa na spec. | Spec 0008. |
| P-059 | **Decisões da etapa 3B-4d.** Abas rolam na horizontal em 360 nas TELA-222, 236 e 242 (PADRAO-03, regra 4); a seleção no lugar das abas fica só para Meu perfil. TELA-253 segue o RF-304 ao pé da letra (sem "série diária" nem "todos os registros do período"). Escuro da página 06 provado por captura nas TELA-100, 101, 105 e 106; as demais herdam pelas variáveis. RF-258: "até 5" conta as novas tentativas depois do primeiro envio (até seis envios). Aba do Teams em `?aba=teams`. TELA-238: em 360 a senha nova aparece uma vez no próprio cartão. TELA-017: "Sem prazo correndo" para pedido aguardando aprovação. TELA-247 sem o campo "assinatura de resposta" no MVP. | Relatório da etapa 3B-4d em 2026-12-06. |
| P-060 | **Maioria só no nível CAB da CHG (emenda a P-048).** RN-265, RN-266 e RF-134 pedem `maioria` no nível do CAB no MVP: vale só para a aprovação de mudança. O RITM continua avaliando `maioria` como `todos` (spec 0007); `maioria` em níveis de item de catálogo segue na Fase 2. | Spec 0009, divergência 6. |
| P-061 | **Gestores de mudança pelo papel.** O nível "gestores" vai a cada pessoa ativa com o papel `gestor_de_mudancas` (P-013); o CAB é o grupo da CHG (`grupo_cab_id`) ou `instalacao.grupo_cab_padrao_id`. O plano de aprovação é a tabela fixa da RN-265; `niveis_aprovacao` de mudança não é lido no MVP. | Spec 0009, divergência 7. |
| P-062 | **Divergências decididas na spec 0009** (seção 8, quatorze itens), pela regra mais específica, além de P-060 e P-061. | Relatório da spec 0009 em 2026-12-10. |
| P-063 | **Exceção da J-01 à P-054.** O REQ0001024 foi enviado em 30/11/2026 às 10:12 e aprovado (APR0003310, Henrique) em 30/11 às 11:17; o resto do protótipo segue o "agora" de 04/12/2026 às 14:12. O RITM0001314 (VPN, promessa de 1 dia útil) é o exemplo de "Atrasado" do RF-228. | Etapa 3B-5, achado 1 do G3. |
| P-064 | **Selo "Sem prazo: aguardando aprovação".** RITM cujo relógio ainda não começou mostra a variante `IndicadorSLA estado=sem-prazo`, neutra. | Etapa 3B-5, achado 4 do G3. |
| P-065 | **Contexto da J-01.** Carla é de Vendas; o acesso ao ERP é perfil Consulta, centro de custo 3120, sem data de término; Henrique aprova como gestor do centro de custo 3120 Vendas. Na página 07 ele segue no departamento de TI e como dono do ERP: o gestor do centro de custo é papel no item, não lotação (a conferir na revisão humana). A promessa do ERP no catálogo é 5 dias úteis, prazo ao solicitante maior que o SLA interno de 20 h da RN-306, sem contradição. | Etapa 3B-5, achados 2 e 5 do G3. |
| P-066 | **Empresa e domínios fictícios.** A empresa de exemplo é sempre a Aurora Alimentos; domínios só em `aurora.example` e `.invalid` (RFC 2606). | Etapa 3B-5, achado 7 do G3. |
| P-070 | **Divergências decididas na spec 0010** (seção 8, quinze itens), pela regra mais específica. Entre elas: interno, rascunho e artigo de outro portal são 404 para anônimo, e `portal` pede login; rascunho lido pelo autor, pelo nível 1 ou mais do grupo da categoria, pelo administrador e pelo auditor; categoria sem grupo só o administrador publica; a cópia nasce `interno` e sem portais; publicar o erro conhecido não move o PRB (spec 0009); o autor é avisado quando o PRB vai a `fechado`; RN-727 fica para a spec das telas do portal. | Spec 0010, seção 8. |
| P-071 | **Três visibilidades no servidor.** O servidor aceita `interno`, `portal` e `publico` (RN-722, RF-283). A TELA-127 mostra só interno e portal; a tela decide como oferecer o `publico`. | Spec 0010, divergência 6. |
| P-072 | **Coordenador torna público e publica o erro conhecido.** `publico` só pelo coordenador do grupo da categoria ou pelo administrador (R-006); o erro conhecido é publicado pelo coordenador do grupo do PRB ou pelo administrador, e o agente gera e edita o rascunho. | Spec 0010, divergências 1 e 2. |
| P-073 | **Slug estável do artigo.** Vem do título na primeira publicação (minúsculas, sem acento, hífens, até 80 caracteres), com o sufixo do número na colisão, e não muda depois, para não quebrar links (RF-017). | Spec 0010, divergência 12. |
| P-080 | **Fidelidade medida a 1280 px.** A comparação de pixels da Fase 4 usa 1280 px no tema claro; 1440 serve só para conferir que o layout não quebra. | Relatório da Fase 4 (`11-design/fidelidade-fase-4.md`). |
| P-081 | **Diálogo nativo centralizado e Toast fixo.** O protótipo usa `<dialog>` centralizado na janela e o Toast fixo no canto inferior direito; a posição desenhada no Figma é ilustração. | Relatório da Fase 4, D-01. |
| P-082 | **Abas do protótipo são links.** Abas que trocam de quadro no Figma viram links entre arquivos no protótipo HTML. | Relatório da Fase 4. |
| P-090 | **Pessoas, grupos e papéis só por função definer.** As RPCs conferem conta ativa, MFA, lote de demonstração e papel; a sessão grava só as próprias preferências em `perfis` (ADR 0036). | Spec 0011. |
| P-091 | **Sempre há um administrador ativo.** O banco recusa revogar, desativar ou anonimizar o último. | Spec 0011. |
| P-092 | **Encerrar sessões por marca no perfil.** Desativação, troca de papel e pedido do administrador (RF-349) gravam `perfis.sessoes_encerradas_em`; sessão iniciada antes para na próxima consulta por `privado.usuario_ativo()`, que fecha na falha. | Spec 0011. |
| P-093 | **Cadastro por convite desligado por padrão** em instalação nova (D-004); instalação existente não muda. | Spec 0011. |
| P-100 | **Repasse da APR de quem é desativado.** Vai ao delegado vigente que cobre a APR; depois, pela RN-415, ao gestor, ao aprovador substituto do item e ao coordenador do grupo padrão; numa CHG, aos gestores de mudança. Ficam fora o solicitante, o beneficiário e quem já aprova o nível. Sem substituto, a APR segue pendente e os administradores são avisados. | Spec 0012, divergências 1 a 3. |
| P-101 | **Troca de e-mail e MFA.** O link `email_change_new` do Auth vai ao endereço novo pelo provedor da instalação e o perfil segue o Auth por gatilho. Redefinir o MFA da própria conta é recusado; o banco exige aal2 e a reautenticação recente é da tela. | Spec 0012, divergências 4 a 6. |
| P-102 | **Importação por CSV.** Colunas do painel 3.1 em qualquer ordem, até 2.000 linhas e 512 KiB, só UTF-8. O modo da conta segue `convites_ativos` (RF-322); "criar e atualizar" muda nome, cargo, departamento, localização e gestor; papel amplo só com confirmação; arquivo com erro só entra com "só válidas"; os convites ficam retidos até a liberação. | Spec 0012, divergências 7 a 11. |
| P-103 | **Categoria de retenção `convites_encerrados`, de 30 dias.** | Spec 0012, divergência 12. |
| P-120 | **Cargo de Juliana Prado.** No atendimento ela aparece como "Coordenadora de grupo"; a forma curta "Coordenadora" vale onde há menos espaço. | Correções do G4 no Figma. |
| P-121 | **Calendário de mudanças em 360.** Sem `Semana` (a agenda substitui a grade); `Filtros` na linha de navegação e `Registrar mudança` na largura toda logo abaixo. | Correções do G4 no Figma (`55:16856`). |
| P-122 | **Diálogo em 360 abre em tela cheia** (quadro de 360 x 760). | Correções do G4 no Figma (`45:13966`). |
| P-123 | **Crachá do carrinho** segue sempre `carrinho-contagem` e `com-contagem` e some com o carrinho vazio. | Correções do G4 no Figma (`CabecalhoPortal`). |
| P-124 | **Fechamento automático do INC.** `incidente_dias_confirmacao` de 1 a 10 dias úteis (RN-170), não 1 a 30 do painel. | Spec 0013, divergência 1. |
| P-125 | **Níveis de categoria.** Até três níveis (painel 3.6); o INC segue com categoria e subcategoria na tela. | Spec 0013, divergência 2. |
| P-126 | **Trava das listas.** `atualizado_em` aditivo nas seis tabelas editadas linha a linha; hash só para a matriz de prioridade. | Spec 0013, divergência 3. |
| P-127 | **Histórico da matriz.** Uma linha por gravação com a matriz inteira, autor e data; a de fábrica é a versão 1 (RF-350). | Spec 0013, divergência 4. |
| P-128 | **Códigos fixos e novos.** Estados e motivos de espera só mudam rótulo, ativação e pausa; códigos de resolução e motivos de cancelamento ganham linhas novas; código existente nunca muda. | Spec 0013, divergência 5. |
| P-129 | **Nada se apaga pelo painel.** Toda configuração se desativa; a linha fica para o histórico e a trilha. | Spec 0013, divergência 6. |
| P-130 | **Retenção no checklist do go-live.** Item manual "Prazos de retenção revisados com o encarregado de dados". | Spec 0013, divergência 7. |
| P-131 | **Política de privacidade publicada.** Encarregado com nome e e-mail e todas as bases legais confirmadas (RN-607). | Spec 0013, divergência 8. |
| P-132 | **Segundo administrador.** Item automático do checklist: ao menos dois administradores ativos (RN-548). | Spec 0013, divergência 9. |
| P-133 | **Modo demonstração no go-live.** O banco lê `instalacao.permite_demo`, gravada só pelo provisionamento; o valor de quem chama não conta. | Spec 0013, divergência 10. |
| P-134 | **Tipos de anexo e faixas.** 1 a 50 tipos MIME, sem repetição e sem tipos de conteúdo ativo; carrinho de 1 a 90 dias; janela da nota de 1 a 60 minutos (a confirmar pelo Product Owner). | Spec 0013, divergência 11. |
| P-135 | **Item manual depois do go-live.** A confirmação pode ser desfeita; a data de conclusão fica e a leitura mostra o item reprovado. | Spec 0013, divergência 12. |
| P-136 | **Destino do Teams.** Só `https`, sem credenciais, porta 443, sem `localhost` nem IP privado, de loopback, de enlace local ou reservado, até 2.048 caracteres; a resolução do nome fica com o envio. | Spec 0013, divergência 13. |
| P-137 | **Segredo exibido.** Só os quatro últimos caracteres, em coluna aditiva; o resto nunca sai do servidor. | Spec 0013, divergência 14. |
| P-138 | **Categoria sensível.** Exige grupo de atendimento ativo, como o item sensível da spec 0011. | Spec 0013, divergência 15. |
| P-139 | **Desativar categoria com filhas.** Recusado enquanto houver subcategoria ativa. | Spec 0013, divergência 16. |
| P-140 | **Grupo do serviço na abertura.** A tela sugere; a atribuição automática fica para a spec do atendimento (PEND-091). | Spec 0013, divergência 17. |
| P-141 | **Calendário do serviço.** Fora da spec 0013 (PEND-092). | Spec 0013, divergência 18. |
| P-150 | **Payload da entrega a 360.** Cada cartão da TELA-245 tem um botão "Ver payload" visível (terciário, 44 px) que abre o payload em tela cheia (`216:24514`); o cartão inteiro como link fica só como solução provisória do HTML. | Decisão de design da PEND-098 (Figma). |
| P-151 | **Remover pessoa numa ficha.** O X tem alvo de 32 x 32 e as fichas ficam a 12 px umas das outras, o que dá 44 px de área efetiva (`SeletorPessoa`, variante `selecionado-varios`). | Decisão de design da PEND-089 (Figma). |
| P-160 | Variáveis dos modelos na forma com ponto, limitadas a `registro.numero`, `registro.tipo`, `registro.titulo`, `registro.estado`, `registro.prioridade`, `evento.frase` e `link`; as demais ficam para a spec 0016. | Spec 0014, divergência 1. |
| P-161 | Mensagens de variável: "Variável não permitida para este destinatário." para nome com `priv` ou `intern`; "Variável inexistente. Use uma das variáveis da lista." para o resto. | Spec 0014, divergência 2. |
| P-162 | O webhook de saída usa a escada da RN-596 (sete degraus até 24 h); o e-mail segue a SD-120. | Spec 0014, divergência 3. |
| P-163 | O AAD do segredo do webhook usa o `identificador` UUID gerado antes do insert; o segredo anterior mantém o AAD com que nasceu. | Spec 0014, divergência 4. |
| P-164 | Falha definitiva de entrega: 3xx, 4xx (fora 408 e 429), destino não público e segredo que não decifra. | Spec 0014, divergência 5. |
| P-165 | O mapa do outbox para o catálogo de eventos é o da divergência 6 da spec 0014. | Spec 0014, divergência 6. |
| P-166 | Registro sensível e de lote de demonstração não geram webhook. | Spec 0014, divergência 7. |
| P-167 | Nem o modelo nem a carga do webhook levam texto de nota. | Spec 0014, divergência 8. |
| P-168 | Nenhuma regra de notificação de fábrica vem ligada; a decisão fica no portão (PEND-102). | Spec 0014, divergência 9. |
| P-169 | O modelo é o do evento e do canal; `regras_notificacao.modelo_id` fica sem efeito até a spec 0016. | Spec 0014, divergência 10. |
| P-170 | `desativada_em` e `desativada_por` ficam na regra e são limpas ao reativar. | Spec 0014, divergência 11. |
| P-171 | O reenvio é uma tentativa a mais, sem nova escada. | Spec 0014, divergência 12. |
| P-172 | O destino de saída aceita só a porta 443. | Spec 0014, divergência 13. |
| P-180 | Itens e categorias do portal são endereçados por id numérico; slugs ficam para depois (PEND-123). | Spec 0015. |
| P-181 | As páginas do portal exigem sessão; a visão de visitante (TELA-011) fica para depois. | Spec 0015. |
| P-182 | Nesta versão o solicitante pede só para si (PEND-120). | Spec 0015. |
| P-183 | Sem "Solicitar agora" e sem anexos no pedido (PEND-121). | Spec 0015. |
| P-184 | A CSP com nonce bloqueia em produção, preview e `next start`; só é Report-Only em `next dev` (ADR 0040). | Spec 0015. |
| P-185 | A `cor_primaria` do portal não é aplicada nesta versão. | Spec 0015. |
| P-186 | Os cartões da lista não mostram prazo nem marca de aprovação (PEND-124). | Spec 0015. |
| P-187 | `portal.solicitacao` abre uma página "em construção" até a TELA-018 existir. | Spec 0015. |
| P-188 | A confirmação (TELA-016) é um estado da rota do carrinho. | Spec 0015. |
| P-189 | A chave de idempotência do envio do carrinho é gerada no servidor a cada renderização do carrinho. | Spec 0015. |
| P-190 | O tema vem do cookie `feedsm-tema` ou, sem cookie, do sistema, sem script. | Spec 0015. |
| P-200 | Mapa de eventos do canal: `criado` vira `registro_criado`; `atribuido` sem responsável vira `atribuido_sem_responsavel`; `sla_alerta` e `sla_violado` seguem; `criado`, `estado_alterado`, `atribuido` ou `prioridade_alterada` num INC marcado `incidente_grave` viram `incidente_grave`; uma linha por grupo. | Spec 0016, divergência 1. |
| P-201 | O canal é o do grupo atribuído ao registro na hora do despacho. | Spec 0016, divergência 2. |
| P-202 | Registro sensível vai ao canal sem título, descrição nem variáveis (RN-031). | Spec 0016, divergência 3. |
| P-203 | Nada do lote de demonstração sai da instalação pelo canal. | Spec 0016, divergência 4. |
| P-204 | O canal usa a escada de novas tentativas da fila (SD-120), não a da RN-470. | Spec 0016, divergência 5. |
| P-205 | Limite de 3 por segundo por URL do Teams com chave no SHA-256 da URL; linha sem vez volta sem gastar tentativa. | Spec 0016, divergência 6. |
| P-206 | Cartão do Teams sem botões até a PEND-100. | Spec 0016, divergência 7. |
| P-207 | Teams pessoal continua `sem_destino` (P-022). | Spec 0016, divergência 8. |
| P-208 | Aviso de desativação vai aos coordenadores do grupo, ou aos administradores quando não há coordenador ativo; a pessoa desativada não é avisada. | Spec 0016, divergência 9. |
| P-209 | Famílias de variáveis `aviso_` (`aviso.titulo`, `aviso.texto`) e `conta_` com `pessoa.nome`. | Spec 0016, divergência 10. |
| P-210 | O aviso é montado no banco, com duas portas provadas pelas mesmas fixtures. | Spec 0016, divergência 11. |
| P-211 | Com provedor de e-mail, convite e link de senha saem por `generateLink` e pelo modelo, no lugar de `inviteUserByEmail`. | Spec 0016, divergência 12. |
| P-212 | AAD de chave composta: `respostas_sensiveis:valor_cifrado:<item_requisicao_id>:<nome_tecnico>`. | Spec 0016, divergência 13. |
| P-213 | A recifragem dos dados tem etapa e funções próprias (`dados_cifrados`). | Spec 0016, divergência 14. |
| P-220 | O limite de 20 e-mails conta por hora cheia UTC, pela criação da linha; o resumo sai no primeiro tique depois da virada. Na virada podem sair até 40 e-mails em poucos minutos (risco aceito). | Spec 0017, seção 8. |
| P-221 | Conta no limite toda linha de e-mail da fila (eventos, avisos da administração e de SLA). Convite e link de senha pelo Auth ficam fora. | Spec 0017, seção 8. |
| P-222 | Isentos do limite: aprovação pedida, decidida e lembrete; incidente grave na inserção; o resumo; o teste. Avisos de segurança da conta contam (pergunta ao PO). | Spec 0017, seção 8. |
| P-223 | O retido de destinatário inativo, anonimizado ou de demonstração vira `suprimida` (`destinatario_inativo`), sem resumo. | Spec 0017, seção 8. |
| P-224 | Condições da regra: E entre as chaves, OU dentro da lista; registro sem o campo não casa; até 50 valores por condição. | Spec 0017, seção 8. |
| P-225 | Destinatários extras: até 50 pessoas, até 20 grupos (membros) e o dono do serviço, com a mesma permissão de leitura; regra de nota privada não aceita extras. | Spec 0017, seção 8. |
| P-226 | No despacho de SLA, só os canais das regras que casam; sem regra, `app` e `email`. Os extras das regras de SLA que casam também recebem. | Spec 0017, seção 8. |
| P-227 | "Com problema" é uma marca em `privado.canais_com_problema`, lida pela administração; nada deixa de ser enviado por causa dela. | Spec 0017, seção 8. |
| P-228 | O teste de webhook usa o evento `feedsm.teste` (não assinável, carga sintética); o teste do modelo vai só ao e-mail de quem chama. Limite de 5 por hora por pessoa. | Spec 0017, seção 8. |
| P-229 | O SSO (RF-346) foi só desenhado: provedor SAML do Supabase Auth com o gancho "Before User Created" exigindo convite, a verificar. | Spec 0017, seção 8. |
| P-230 | O aviso de segurança da conta (RN-517, `conta.seguranca`) e a "Nova aprovação" do repasse (`aprovacao.repassada`) ficam fora do limite de 20 e-mails por hora (decisão do squad, confirmação na PEND-184). | Correção da revisão da spec 0017 (versão 0.16.1). |
| P-231 | A trava do limite de e-mail é tentada por até 1 s, uma vez por transação; sem ela, ou fora de READ COMMITTED, a linha fica `limite_trava_ocupada` e o tique decide de novo. | Correção da revisão da spec 0017 (versão 0.16.1). |
| P-232 | O reenvio de e-mail confere de novo o destinatário, move `criado_em` para agora e passa pelo limite; quem não pode mais receber leva a linha a `suprimida` e a `reenviado: false`. | Correção da revisão da spec 0017 (versão 0.16.1). |
| P-233 | O limite de testes conta as ações `modelo_testado` e `webhook_testado` do próprio ator em janela móvel de 1 h, juntas, e recusa com `54000`. | Correção da revisão da spec 0017 (versão 0.16.1). |
| P-234 | O canal só fica "com problema" por falha atribuível ao endereço (hoje o 400 `validation_error` do Resend); o resto conta como falha do provedor. | Correção da revisão da spec 0017 (versão 0.16.1). |
| P-235 | O reenvio trata a mensagem como interna se o evento da linha ou qualquer evento de `detalhes.eventos` for interno; `detalhes.eventos` que não seja lista vale como vazio. | Correção da reconferência da spec 0017 (versão 0.17.1). |
| P-236 | `conta.seguranca` fica isento do limite por hora, mas manda no máximo um e-mail por destinatário e pessoa afetada em janela móvel de 10 minutos; os seguintes ficam `suprimida` (`seguranca_na_janela`) e o aviso no app sai sempre (confirmação na PEND-184). | Correção da reconferência da spec 0017 (versão 0.17.1). |
| P-237 | A janela da P-236 conta só os e-mails que foram para envio; numa rajada contínua sai um e-mail a cada 10 minutos. | Correção da reconferência da spec 0017 (versão 0.17.1). |
| P-238 | Fora de READ COMMITTED, duas transações simultâneas podem mandar um e-mail de segurança cada; a Data API roda em READ COMMITTED e a trava do perfil serializa as chamadas. | Correção da reconferência da spec 0017 (versão 0.17.1). |
| P-239 | A prova de uma correção que recria função já removida por outra prova remove as duas migrações; cada correção tem prova própria. | Correção da reconferência da spec 0017 (versão 0.17.1). |
| P-240 | Depois de entrar, do segundo fator e das trocas de senha, o destino padrão é `/`, que abre o portal da pessoa; o primeiro administrador continua indo a `/administracao`. | Spec 0018. |
| P-241 | O endereço de volta (RF-004) vai na URL como `?voltar=`; só vale caminho interno com uma barra inicial, sem barra invertida nem caractere de controle, até 2.000 caracteres e fora das telas de entrada; o resto vira `/` (`destinoDeVolta`). | Spec 0018. |
| P-242 | As mensagens de erro do login e do código são as dos quadros 33:274 e 33:431, únicas e sem revelar o campo errado (CTRL-026). | Spec 0018. |
| P-243 | O painel da marca das telas de entrada mostra só o logotipo e a política, sem nome do portal nem da empresa (sem sessão; `nome_empresa` fora do grant de `anon`). | Spec 0018. |
| P-244 | Item que sempre pede usuário, grupo ou anexo mostra aviso no lugar do formulário; exigência por condição barra o envio no navegador com o mesmo aviso, até existirem seletor e anexo. | Spec 0018. |
| P-245 | O endereço de volta precisa sair igual quando conferido de novo (ponto fixo); barra codificada (`%2F`, `%5C`) é recusada. | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-246 | A lista e o detalhe de Minhas solicitações filtram pelo `portal_id` do portal e por solicitante ou beneficiário, além da RLS. | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-247 | A sessão de recuperação só redefine a senha com `recovery` no `amr` nos últimos 15 minutos, com 60 s de tolerância de relógio. | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-248 | O GET de `/confirmar-acesso` só desenha "Continuar"; a troca do link por sessão é um POST (Server Action). | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-249 | `redirectType` de `exchangeCodeForSession` é só indício; quem decide é o `amr` assinado. | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-250 | Acesso negado (403) tem página própria em português nas telas do app e nas de entrada (`app/forbidden.tsx` e `app/(acesso)/forbidden.tsx`). | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-251 | O limite da senha é de 72 bytes UTF-8, não de 72 caracteres; a mensagem avisa que letra acentuada conta como dois ou mais. | Correção da revisão da spec 0018 (versão 0.17.2). |
| P-260 | O limite do login por IP conta só falhas: 30 em 15 minutos; o acerto não zera. | Spec 0019. |
| P-261 | O limite de códigos do segundo fator é de 10 em 15 minutos por pessoa, na confirmação e no cadastro; zera no acerto e falha fechada sem o contador. | Spec 0019. |
| P-262 | O aceite da política de privacidade fica na auditoria, gravado antes da senha; se ele falhar, a senha não muda. | Spec 0019. |
| P-263 | O primeiro administrador vai a `/` depois de aceitar o convite, não a `/administracao` (emenda a P-240). | Spec 0019. |
| P-264 | O limite do login por IP é de 100 falhas em 15 minutos; IPv6 chaveado por /64; sem cabeçalho de IP, o limite por IP não se aplica e o fato vai ao log. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-265 | O limite reserva a tentativa e conta no mesmo passo (`privado.reservar_tentativa_de_limite`); o login reserva antes do Auth e devolve no acerto ou quando o limite por e-mail barra. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-266 | Teto de 50 códigos do segundo fator em 24 horas por pessoa, que o acerto não zera. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-267 | No banco, a janela do `amr` do convite é de 960 s mais 60 s adiante, aceitando `invite` ou `recovery`. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-268 | A TELA-006 tem a caixa da política, que o quadro 33:949 não tem (divergência 9 da spec 0019). | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-269 | O QR do segundo fator é claro também no tema escuro (divergência 10). | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-270 | O cadastro do segundo fator começa por um botão "Começar" (POST), não na carga da página (divergência 11). | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-271 | O aceite da política grava IP nulo: o `p_ip` de quem chama não é confiável. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-272 | `primeiro_administrador` vale só para conta de origem `seed`. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-273 | Cadastrar o segundo fator exige aal2 com `totp` recente, grava uma linha de trilha por sessão e avisa por `conta.seguranca`. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-274 | A reserva do limite espera a trava no máximo 2 s e só roda em READ COMMITTED. | Correção da revisão da spec 0019 (versão 0.18.1). |
| P-275 | O registro do cadastro do segundo fator exige fator TOTP verificado da própria pessoa criado na última hora; uma linha de trilha por fator. | Correção da reconferência da spec 0019 (versão 0.18.2). |
| P-276 | A tentativa barrada pela janela curta não conta no teto diário de códigos. | Correção da reconferência da spec 0019 (versão 0.18.2). |
| P-277 | O estouro do teto grava `segundo_fator_bloqueado` e avisa a pessoa e, pelo tipo próprio, cada administrador ativo menos ela (`conta.seguranca`, texto fixo, janela de 10 minutos por destinatário, pessoa e tipo), uma vez a cada 24 horas ou até o desbloqueio; o banco confere a chave cheia, nada vem de quem chama. A PEND-232 fica resolvida; a PEND-151, a PEND-217 e a PEND-233 também, pelas evidências acima; a PEND-234 fica coberta com resíduo, e fechá-la ou reescrevê-la é decisão do controle. (revista em 2026-12-18, PEND-232) | Correção da reconferência da spec 0019 (versão 0.18.2). |
| P-278 | O desbloqueio do segundo fator é do administrador em aal2, nunca da própria conta, e apaga as duas chaves do limite. | Correção da reconferência da spec 0019 (versão 0.18.2). |
| P-279 | O aceite da política exige o mesmo link recente da definição de senha, e o bootstrap só conclui pela origem `seed`. | Correção da reconferência da spec 0019 (versão 0.18.2). |
| P-280 | O link do primeiro acesso sai num arquivo 0600 fora do repositório, nunca no terminal nem por e-mail do Auth. | Spec 0020. |
| P-281 | O reenvio do primeiro acesso pelo seed (`--reenviar-convite`) é um link `recovery`. | Spec 0020. |
| P-282 | O seed não usa o provedor de e-mail da instalação; o operador entrega o link. | Spec 0020. |
| P-283 | O seed só retoma a conta que ele mesmo criou (metadado `feedsm_origem` e senha vazia). | Spec 0020. |
| P-284 | "Nada alterado" sai com código 0 e recusa com 1; conta de outra origem nunca é promovida. | Spec 0020. |
| P-285 | O espelho `instalacao.permite_demo` é gravado pelo seed, não pelo tique. | Spec 0020. |
| P-286 | A conferência da instalação usa a `POSTGRES_URL`; o seed, a `POSTGRES_URL_NON_POOLING`. | Spec 0020. |
| P-287 | O seed não imprime o `ADMIN_EMAIL`; mostra só o host do projeto e o `VERCEL_ENV`. | Spec 0020. |
| P-288 | O único administrador bloqueado no segundo fator espera a janela de 24 horas ou é desbloqueado pelo operador, com chamado e trilha. | Spec 0020. |
| P-289 | A conta do Auth criada pelo seed é reconhecida por `raw_app_meta_data.feedsm_origem = 'seed'` (gravado pelo seed com `updateUserById`), `invited_at` preenchido, `last_sign_in_at` vazio e senha vazia; o metadado de usuário não decide nada, e a conta sem a marca não é retomada. Substitui o critério da P-283. | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-290 | O provisionamento do primeiro administrador só roda em READ COMMITTED; fora dele, recusa (25000). | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-291 | O seed e a conferência rodam com `env -i` e recusam variável do shell que diverge do arquivo de `--env-file`; Auth e Postgres são comparados pelo ref do projeto e, fora das formas conhecidas, ficam a verificar. | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-292 | Link do primeiro acesso perdido é tratado como vazado; o reenvio não é revogação. | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-293 | O desbloqueio do segundo fator pelo operador avisa a pessoa (`conta.seguranca`). | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-294 | O seed exige a `POSTGRES_URL_NON_POOLING`, sem recuo (reforça a P-286). | Correções da 0.19.1 (revisão R19 da spec 0020). |
| P-295 | O `--projeto` do seed vem do inventário da instalação, nunca do próprio `seed.env`. | Correções da 0.19.2. |
| P-296 | O desbloqueio do segundo fator tem janela própria de e-mail, de 10 minutos por pessoa afetada; o aviso no app sai sempre. | Correções da 0.19.2. |
| P-297 | O item GL-31 (`npm run instalacao:conferir`) fica só no checklist do operador até uma spec com design para o checklist do banco. | Correções da 0.19.2. |
| P-298 | Com `--env-file`, variável exigida que vem só do shell é erro. | Correções da 0.19.2. |
| P-299 | `engine-strict=true` no repositório, com Node mínimo 22.18.0. | Correções da 0.19.2. |
| P-300 | Primeira leva da administração (spec 0021): moldura reduzida, TELA-202 Usuários, TELA-203 Usuário e TELA-204 Convidar usuário; o resto fica para levas seguintes. | Spec 0021. |
| P-301 | A moldura e a subnavegação da administração só mostram o que existe. | Spec 0021. |
| P-302 | Só o administrador entra na administração; o auditor recebe 404. | Spec 0021. |
| P-303 | Conceder ou retirar administrador e redefinir ou desbloquear o segundo fator exigem `totp` no `amr` há até 600 s, conferido nas Server Actions; quem não tem fator não concede administrador. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. Texto revisto pela segunda emenda (R0021-30 a 36): vale a redação da spec 0021. | Spec 0021. |
| P-304 | "Salvar alterações" da TELA-203 é único e não atômico: dados, papéis e e-mail nessa ordem, parando na primeira falha. | Spec 0021. |
| P-305 | Listas da administração com 20 por página (o quadro mostra 25). | Spec 0021. |
| P-306 | Desbloquear o segundo fator é um quarto botão no cartão "Acesso e sessões", visível só com a pessoa bloqueada, sujeito ao aceite da Designer. | Spec 0021. |
| P-307 | Desativar e cancelar convite pedem confirmação em diálogo. | Spec 0021. |
| P-308 | O menu da linha da TELA-202 muda conforme a situação da pessoa. | Spec 0021. |
| P-309 | O convite não atribui coordenação nem auditor; com convites desligados, a TELA-204 cadastra. | Spec 0021. |
| P-310 | A ficha mostra só o número de sessões ativas, sem o dispositivo. | Spec 0021. |
| P-311 | Textos da administração sem marca de gênero. | Spec 0021. |
| P-312 | O 404 da administração é o da raiz; sem sessão, vai para o login. | Spec 0021. |
| P-313 | Filtros por GET com botão "Filtrar" visível, sem navegação por setas entre linhas. | Spec 0021. |
| P-314 | A reautenticação recente (`totp` no `amr` há até 600 s) é conferida também no banco por `privado.exigir_reautenticacao()` (SQLSTATE 28R01) nas RPCs de `public` das ações privilegiadas; jobs e dono não passam por ela. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. Texto revisto pela segunda emenda (R0021-30 a 36): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-315 | Conta privilegiada é quem tem `administrador` ou `auditor`; a lista fechada do RF-D20 (spec 0021) pede reautenticação. Decisão do orquestrador, questão aberta ao Product Owner. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-316 | A reconfirmação vale para qualquer sessão com fator verificado, em aal1 ou aal2. | Spec 0021 corrigida (revisão R0021). |
| P-317 | A reconfirmação acontece num diálogo dentro da ficha e do convite (`mfa.challengeAndVerify`); a TELA-002 com `reconfirmar=1` é reserva. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-318 | "Salvar alterações" leva os papéis e o e-mail carregados e recusa com conflito se mudaram, na ação (antes do código) e no banco (sob a trava da linha do perfil); cada RPC só roda se a parte mudou. A PEND-283 fica resolvida por esta emenda. (revista em 2026-12-18, PEND-283) | Spec 0021 corrigida (revisão R0021). |
| P-319 | As ações do cartão "Acesso e sessões" avisam quando há edição não salva. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-320 | A caixa VIP é visível na ficha. | Spec 0021 corrigida (revisão R0021). |
| P-321 | A ficha mostra a data do convite e os textos de vazio do quadro. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-322 | O e-mail repetido do convite é conferido por comparação exata no TypeScript. | Spec 0021 corrigida (revisão R0021). |
| P-323 | Plano B do CT-D13: se o Auth não renovar o `totp` numa sessão aal2, reconfirmar é sair e entrar de novo com senha e código. Texto emendado pela reconferência (R0021-18 a R0021-29): vale a redação da spec 0021. Texto revisto pela segunda emenda (R0021-30 a 36): vale a redação da spec 0021. | Spec 0021 corrigida (revisão R0021). |
| P-324 | A lista ganha o filtro "Anonimizados"; o filtro de Origem fica fora. | Spec 0021 corrigida (revisão R0021). |
| P-325 | As ações da lista do RF-D20 exigem fator estabelecido: exatamente um fator TOTP verificado, criado há 24 h ou mais (`created_at` de `auth.mfa_factors`); recusa com SQLSTATE 28R02 antes do 28R01; quem acabou de cadastrar o fator, teve o fator redefinido ou é o primeiro administrador espera o prazo; o plano B não encurta. Questão 3 ao Product Owner. Texto revisto pela segunda emenda (R0021-30 a 36): vale a redação da spec 0021. | Spec 0021 emendada (reconferência R0021). |
| P-326 | A lista do RF-D20 inclui `anonimizar_titular` de pessoa com `administrador` ou `auditor` e `reenviar_convite` de convite com um dos dois; de `anonimizar_titular` só o invólucro de `public` é recriado (a Prova 14 fica intacta). | Spec 0021 emendada (reconferência R0021). |
| P-327 | "Salvar alterações" confere o conflito dos papéis antes de pedir o código e, depois da última gravação, relê a ficha e adota a trava relida só se os dados relidos forem a base do formulário. | Spec 0021 emendada (reconferência R0021). |
| P-328 | A Server Action confere o `totp` com 540 s, 60 s a menos que o banco (600 s). | Spec 0021 emendada (reconferência R0021). |
| P-329 | Resíduos aceitos da reautenticação (seção 9 da spec 0021): os 600 s depois de uma reconfirmação legítima, o fator cadastrado sem verificar e verificado 24 h depois (até a PEND-291) e a falha fechada sem a leitura de `auth.mfa_factors`. Texto revisto pela segunda emenda (R0021-30 a 36): vale a redação da spec 0021. Texto revisto pela terceira emenda: vale a redação da spec 0021. Texto revisto pela quarta emenda (reação do RB-15: desativar, redefinir o fator, reativar e só então a dona troca a senha): vale a redação da spec 0021. | Spec 0021 emendada (reconferência R0021). |
| P-330 | Ação privilegiada exige prova recente do segredo do fator estabelecido, na sessão que chama, lida do estado vivo do Auth (`auth.sessions` e `auth.mfa_amr_claims` pelo claim `session_id`); o `amr` do JWT fica só como pré-conferência. | Spec 0021, segunda emenda (conferência R0021-30 a 36). |
| P-331 | Relógio do conjunto de fatores em `privado.fatores_conhecidos` (impressão e `mudou_em`), mantido por gatilho em `auth.mfa_factors` e pela etapa `fatores` do tique; impressão divergente ou ausente recusa (28R02); carga inicial pelo maior `created_at`/`updated_at`. Texto revisto pela terceira emenda: vale a redação da spec 0021. | Spec 0021, segunda emenda (conferência R0021-30 a 36). |
| P-332 | Toda mudança no conjunto de fatores avisa a pessoa e, se a conta é privilegiada, os outros administradores, com trilha e janela própria de 10 minutos (`privado.avisar_seguranca_em_texto_fixo`, terceira emenda); o cadastro legítimo também avisa. Texto revisto pela terceira emenda: vale a redação da spec 0021. | Spec 0021, segunda emenda (conferência R0021-30 a 36). |
| P-333 | O fator estabelecido conta a lista crua: fator a mais (não verificado, de outro tipo ou situação desconhecida) recusa como mais de um. | Spec 0021, segunda emenda (conferência R0021-30 a 36). |
| P-334 | Tabela fechada de ataques na seção 9 da spec 0021; operação nova do Auth entra nela antes de qualquer mudança na guarda. Texto revisto pela terceira emenda: vale a redação da spec 0021. | Spec 0021, segunda emenda (conferência R0021-30 a 36). |
| P-335 | Avisos de segurança da spec 0021 (fatores e senha) saem por `privado.avisar_seguranca_em_texto_fixo`, com texto fixo fora de `modelos_mensagem`; o e-mail é o sinal (o app é complemento), isento do limite de 20 por hora com teto próprio; a janela de 10 minutos adia e nunca descarta; aos administradores a conta é identificada pelo `perfis.email`, não pelo nome. Texto revisto pela quarta emenda (reação do RB-15: desativar, redefinir o fator, reativar e só então a dona troca a senha): vale a redação da spec 0021. | Spec 0021, terceira emenda (conferência R0021-37 a 43). |
| P-336 | Os gatilhos em `auth.mfa_factors` e `auth.users` só marcam e nunca esperam (`pg_try_advisory_xact_lock`, sem `for update` em `perfis`, sem `fila_envios`); o aviso sai pela etapa `fatores` do tique com `skip locked` e `id_evento` determinístico. Texto revisto pela quarta emenda (reação do RB-15: desativar, redefinir o fator, reativar e só então a dona troca a senha): vale a redação da spec 0021. | Spec 0021, terceira emenda (conferência R0021-37 a 43). |
| P-337 | Troca de senha detectada por `trg_auth_users_registrar_troca_de_senha` e avisada sempre, com texto neutro. Reação do RB-15 (quarta emenda): outra administradora desativa a conta e redefine o segundo fator, reativa quando o tique concluir, e só então a dona troca a senha pelo link do e-mail e cadastra o fator; vale a redação da spec 0021. | Spec 0021, terceira emenda (conferência R0021-37 a 43). |
| P-338 | O `amr` do JWT é a barreira contra o token de acesso antigo da mesma sessão (Prova 57); o horário da linha `totp` de `auth.mfa_amr_claims` vale entre `now() - 600 s` e `now() + 60 s`. | Spec 0021, terceira emenda (conferência R0021-37 a 43). |
| P-339 | A janela de 10 minutos dos avisos de texto fixo lê `privado.janelas_de_aviso` (último e-mail por destinatário, pessoa afetada e aviso), gravada só pelo tique; o reenvio não a move. | Spec 0021, quarta emenda (conferência R0021-45 a 50). |
| P-340 | Sem a trava consultiva da pessoa, a marca da troca de senha vai por insert só de acréscimo em `privado.trocas_de_senha_pendentes`, que o tique consolida e avisa. | Spec 0021, quarta emenda (conferência R0021-45 a 50). |
| P-341 | O IP de quem chama nunca vai à trilha pelas RPCs da sessão: `concluir_definicao_de_senha`, `registrar_evento_de_acesso` e `registrar_aceite_da_politica` gravam IP nulo; o IP do login fica nos logs do Auth (RB-09). | Spec 0022 (IP e limites de taxa), proposta. |
| P-342 | O bloqueio por falhas de credencial da API e do webhook reserva a vaga antes da credencial e a devolve quando o banco autentica; mais de 20 requisições simultâneas de um IP esperando autenticação recebem 429 transitório. | Spec 0022 (IP e limites de taxa), proposta. |
| P-343 | Sem IP conhecido, nenhum limite por IP se aplica (login, recuperar acesso, tique, saúde, API e webhook) e o fato vai ao log; nunca o balde comum. | Spec 0022 (IP e limites de taxa), proposta. |
| P-344 | Trava de linha de `perfis` para gravar é `for no key update`; `for update` só onde a função muda a chave ou apaga a linha. Ressalva (0.21.3): a troca para `for no key update` só vale junto com a trava consultiva da invariante do último administrador (P-348). | Spec 0021, emenda da PEND-353 (revisão da 0.21.0). |
| P-345 | Recuperar acesso conta o IP antes do e-mail; o e-mail só conta quando o IP coube. | Spec 0022, emenda (revisão da 0.21.0). |
| P-346 | O 429 da reserva barrada da integração diz o caso: `Retry-After: 300` quando as vagas com mais de 30 s enchem o teto (falhas), `Retry-After: 2` quando não (vagas em voo) ou quando a trava do limite cai em `55P03` (falha fechada). | Spec 0022, emenda (revisão da 0.21.0). |
| P-347 | `ipDoCliente` recusa endereço com zona; o cabeçalho conta como sem IP. | Spec 0022, emenda (revisão da 0.21.0). |
| P-348 | Invariante entre linhas diferentes (sempre um administrador ativo) tem trava consultiva própria, tomada no começo de toda função que pode quebrá-la, antes da guarda de quem age e de qualquer trava de linha; o gatilho só tenta a mesma trava e recusa sem esperar. | Spec 0021, emenda da PEND-358 (revisão da 0.21.2). |
| P-349 | Quem não vê o registro recebe 404 no console, também onde o design desenha "sem permissão"; o estado "sem permissão" é só de quem vê e não pode agir (divergência 1). | Spec 0023 (console do atendimento), 0.23.0. |
| P-350 | A moldura do console mostra só o que existe na leva; busca, sino e "Novo incidente" entram com as telas deles (divergência 2). | Spec 0023 (console do atendimento), 0.23.0. |
| P-351 | `/` leva quem tem papel de atendimento a `/atendimento` até a página inicial escolhida (divergência 3). | Spec 0023 (console do atendimento), 0.23.0. |
| P-352 | Detalhes sem tela respondem com "Esta página chega na próxima versão." e o resumo do registro (divergência 4). | Spec 0023 (console do atendimento), 0.23.0. |
| P-353 | O rascunho do editor de nota fica só em memória da página (divergência 8). | Spec 0023 (console do atendimento), 0.23.0. |
| P-354 | "Em risco" no filtro e nas contagens pela marca do tique; o texto da tela pela porta TypeScript (divergência 15). | Spec 0023 (console do atendimento), 0.23.0. |
| P-355 | O INC do portal recebe o grupo de suporte do serviço escolhido e, sem serviço ou sem grupo ativo de atendimento, o grupo padrão de atendimento da instalação; sem os dois, nasce sem grupo (triagem). A sessão nunca escolhe o grupo: grava a `security definer` `relatar_problema`. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-356 | Toda leitura do portal que precisa de nome de outra pessoa ou de relógio de SLA é RPC `security definer` de forma fixa, que devolve `null` para qualquer recusa e é lida por esquema Zod estrito. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-357 | O motivo do cancelamento do pedido pelo solicitante é escolhido na lista de `motivos_cancelamento`, com detalhe livre; o motivo do cancelamento do INC pelo solicitante é escolhido pelo servidor. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-358 | Termo, tipo, página, categoria e o número de "Relatar de novo" vão na URL como estado de busca, conferidos por esquema, na linha da P-241. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-359 | Imagem externa do artigo vira link no portal enquanto a CSP só aceita imagem do próprio site e do Supabase. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-360 | O solicitante vê o prazo do INC só como previsão de atendimento ou pausa (RN-310); violação e atraso nunca saem da função de leitura. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-361 | O andamento do registro para o solicitante usa texto fixo por tipo de evento, numa lista fechada; o `resumo` livre dos eventos é interno. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-362 | A tentativa sobre registro sensível não vai para a trilha nesta leva (G0023-05). | Spec 0023 (console do atendimento), 0.23.0. |
| P-363 | Ordem padrão da fila: prazo em curso, depois prioridade; sem relógio, o fim da fila (divergência 19). | Spec 0023 (console do atendimento), 0.23.0. |
| P-364 | "Do meu grupo" e "Sem responsável" só com os grupos diretos da pessoa (G0023-13). | Spec 0023 (console do atendimento), 0.23.0. |
| P-365 | O e-mail ao solicitante continua com o link do portal; o resolvedor é só do console (G0023-16). | Spec 0023 (console do atendimento), 0.23.0. |
| P-375 | O INC do portal só cai em grupo do mesmo lote de demonstração que ele (o real em grupo real, o do lote em grupo do lote) e de nível pelo menos `atender_atribuidos` em incidente; fora disso, nasce sem grupo. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-376 | O solicitante vê o nome de quem atende só quando a pessoa atende ESTE registro (responsável atual, membro do grupo atribuído ou já responsável); quem tem papel e não atende sai como "Atendimento", sem nome. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-377 | A URL do Markdown é classificada pela origem depois de resolvida; barra invertida, `%5C` e caractere de controle nunca viram atributo. | Spec 0025 (terceira leva do portal), 0.22.0. |
| P-500 | A spec 0023 é implementada antes e mantém os nomes de rota, de ação e de RPC aqui citados | Spec 0024 (resto do incidente, leva A1), 0.26.0. |
| P-501 | O parâmetro `incidente_dias_confirmacao` conta dias úteis do calendário do grupo do registro; sem calendário, segunda a sexta no fuso da instalação | Spec 0024 (resto do incidente, leva A1), 0.26.0. |
| P-502 | 15 minutos de edição são fixos (RN-364), sem parâmetro | Spec 0024 (resto do incidente, leva A1), 0.26.0. |
| P-503 | O mesmo limitador de taxa vale para as escritas novas | Spec 0024 (resto do incidente, leva A1), 0.26.0. |
| P-504 | Não há anexo até o antivírus existir | Spec 0024 (resto do incidente, leva A1), 0.26.0. |
| P-540 | A pessoa delegada lê o registro só pela função de forma fixa da aprovação. O aprovador titular é participante e mantém o que a RLS já dá, inclusive depois de a APR ser cancelada ou repassada; a tela dele é a mesma função. A RLS de `tarefas` não muda. | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-541 | A tela do atendimento nunca informa a quantidade nem a existência de itens do mesmo pedido que a pessoa não vê (RN-115, P-031). | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-542 | Canal de decisão é `app` enquanto não houver link assinado de e-mail ou cartão do Teams. | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-543 | Quem abre em nome de outra pessoa é envolvido no registro para fins de aprovação (D-7). | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-544 | O pedido em nome tem um item por envio; o solicitante, não o agente, define o que pode ser pedido. | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-545 | A pessoa delegada não lê nem decide aprovação de registro sensível (lista, leitura, decisão, `minhas_aprovacoes` e chat). | Spec 0028 (requisições e aprovações), 0.24.0. |
| P-560 | A edição de artigo existente tem a rota `/conhecimento/<numero>/editar`. | Spec 0029 (conhecimento do atendimento), 0.25.0. |
| P-561 | O editor salva só por comando da pessoa; sem salvamento automático nesta leva. | Spec 0029 (conhecimento do atendimento), 0.25.0. |
| P-562 | O editor mostra as três visibilidades do servidor. | Spec 0029 (conhecimento do atendimento), 0.25.0. |
| P-563 | A contagem por grupo da busca para em 100 ("100+"). | Spec 0029 (conhecimento do atendimento), 0.25.0. |
| P-564 | Resultado de busca não traz trecho de texto nenhum, só onde casou. | Spec 0029 (conhecimento do atendimento), 0.25.0. |
| P-565 | Quem não vê o artigo recebe 404. | Spec 0029 (conhecimento do atendimento), 0.25.0. |

## 4. Lacunas (perguntas ainda sem resposta)

| ID | Lacuna | Impacto | Quem decide | Prazo |
| --- | --- | --- | --- | --- |
| L-001 | Provedor de e-mail transacional e de recebimento (entrada por e-mail) | Contrato da entrada por e-mail, custo, threading | Product Owner, com ADR da arquiteta | Fase 2 |
| L-002 | Provedor de antivírus para anexos | Custo e latência do upload | Arquiteta e Segurança | Fase 2 |
| L-003 | Política de retenção padrão (quantos anos manter tickets fechados e auditoria) | LGPD, custo de storage | Product Owner | Portão da Fase 1 |
| L-004 | Se usuários externos (clientes do cliente, terceirizados) entram no MVP | Modelo de papéis e portal | Product Owner | Portão da Fase 1 |
| L-005 | Domínio e marca da primeira instalação e da instalação de demonstração | Provisionamento, e-mail, SSO | Product Owner | Fase 2 |
| L-007 | Cifragem dos segredos recuperáveis de integração (Supabase Vault ou cifragem no app com chave em variável de ambiente) | Segredos de Slack, Teams e HMAC | Arquiteta e Segurança | Fase 2 (ADR) |
| L-008 | Mecanismo de execução periódica e de filas (Vercel Cron ou Schedules, Vercel Queues, `pg_cron`, `pgmq`) | SLA, outbox, alertas | Arquiteta | Fase 2 (ADR) |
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
| R-010 | Hook de token do Supabase Auth é um passo manual fora dos três comandos da R9 | Média | Alto | Item do checklist de go-live e teste do seed que detecta o hook desligado |
| R-011 | Dono do banco consegue apagar partições de auditoria | Baixa | Alto | Acesso de dono restrito ao operador, MFA, registro de operações administrativas |
| R-012 | Auditoria da instalação de demonstração cresce a cada reset diário, porque as linhas do lote não são apagadas (P-029) | Certa | Baixo | A instalação de demonstração configura retenção curta de auditoria (90 dias), aplicada pelo DROP de partição como em qualquer instalação; volume medido no primeiro mês |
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
