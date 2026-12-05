# Visão e escopo do FeedSM

Este documento diz o que o FeedSM é, para quem, o que entra no MVP, o que fica para as fases 2 e 3 e o que está fora do escopo. Toda discussão de escopo começa aqui; quando uma decisão muda o escopo, este arquivo muda no mesmo commit.

## 1. Visão

Empresas médias com TI interna precisam de um Service Desk que organize pedidos, incidentes, problemas e mudanças sem a complexidade e o custo das plataformas corporativas. O FeedSM entrega um ITSM com o modelo de dados das grandes plataformas (tarefa base, requisição com itens e tarefas, aprovações, SLA), uma interface feita para trabalho diário e um portal de serviços que o cliente configura e mostra com orgulho para os próprios usuários.

O nome orienta o produto: **feed** é o fluxo contínuo de informação e retorno entre quem pede e quem atende; **SM** é Service Management. Toda tela responde a duas perguntas: "o que mudou?" e "o que eu faço agora?".

### Frase de posicionamento

Para equipes de TI de empresas médias que atendem de 200 a 2.000 pessoas, o FeedSM é um sistema de gerenciamento de serviços que une portal de autoatendimento configurável, atendimento ITIL completo e um feed de acompanhamento, instalado de forma isolada para cada empresa.

### Diferenciais

| Diferencial | O que significa na prática | Onde está detalhado |
| --- | --- | --- |
| Portais de serviço configuráveis | Vários portais por instalação (ex.: "Central de TI" e "Portal do Colaborador RH"), cada um com catálogo, marca e público próprios; navegação pública opcional | D-010, RF-001 a RF-049 |
| Carrinho com beneficiários | Pedir o mesmo item para várias pessoas numa submissão, com aprovação e atendimento por item | RF-050 a RF-079 |
| Feed pessoal | Linha do tempo com o que mudou nos meus registros, sem precisar abrir um por um | D-011, RF-180 a RF-199 |
| Kanban de primeira classe | Fila e quadro sobre os mesmos dados, por equipe, tipo ou pai | RF-200 a RF-219 |
| Notas privadas garantidas no banco | A conversa interna do time nunca vaza por e-mail, webhook, busca ou exportação | P-004, R-001 |
| Instalação isolada por empresa | Banco, domínio e segredos próprios; nenhum dado de um cliente perto de outro | D-022 |

## 2. Para quem

Perfil de referência (D-003): empresa média, TI interna de 10 a 50 agentes, de 200 a 2.000 usuários finais, cerca de 100 usuários simultâneos. Personas detalhadas em [personas-e-jornadas.md](personas-e-jornadas.md).

| Persona | Papel no sistema | O que mais importa |
| --- | --- | --- |
| Carla, analista financeira | `solicitante` | Pedir rápido, saber em que pé está, não repetir informação |
| Rafael, analista de Service Desk N1 | `agente` | Fila clara, triagem rápida, poucos cliques por registro |
| Juliana, coordenadora de Infraestrutura | `coordenador`, `gestor_de_mudancas` | Distribuir trabalho, ver SLA em risco, aprovar mudanças sem conflito |
| Marcos, gerente de TI | `administrador` e leitor de painéis | Configurar sem depender de fornecedor, mostrar resultado para a diretoria |
| Patrícia, encarregada de dados (DPO) | `auditor` | Trilha de auditoria, atender titulares, retenção |
| Operador FeedSM (Product Owner) | Fora da aplicação | Provisionar, atualizar e demonstrar instalações |

## 3. Escopo por fase

### MVP (primeira instalação em produção)

| Módulo | No MVP |
| --- | --- |
| Acesso | E-mail e senha; recuperação; convites; SSO Google e Microsoft e MFA TOTP disponíveis e desligados de fábrica (D-004, P-006); primeiro administrador por seed |
| Portais e catálogo | Vários portais; portal público para navegação; categorias; itens com formulário dinâmico (variáveis condicionais); visibilidade de quem vê e quem pede |
| Carrinho e requisições | Carrinho com vários itens e beneficiários; REQ, RITM e SCTASK; modelo de tarefas sequencial e paralelo; estado derivado; cancelamento em cascata |
| Incidentes | Abertura por portal, agente, e-mail e integração; ITASK; resolução e confirmação; vínculos |
| Problemas | Registro, análise, solução de contorno, erro conhecido, PTASK, vínculo com incidentes e mudanças |
| Mudanças | Padrão, normal e emergencial; avaliação de risco simples; aprovação; CTASK; calendário com conflito; resultado |
| Aprovações | Entidade própria; série e paralelo; delegação; aprovação pelo app, e-mail, Slack e Teams |
| Notas | Públicas e privadas com isolamento garantido em todos os canais; menções; anexos |
| Feed e página inicial | Feed pessoal; escolha da página inicial (feed, painel ou portal) |
| Kanban e filas | Fila por equipe e pessoal; kanban por equipe, tipo e pai; raias; WIP opcional |
| SLA | Matriz impacto x urgência; SLA padrão ITIL e SLAs do administrador; calendário de expediente; pausa; escalonamento |
| Notificações | E-mail, Slack, Teams e no app; regras por evento; preferências |
| Conhecimento | Artigos por portal, público ou interno; erro conhecido ligado a problema |
| Relatórios | Painel operacional |
| Integrações | API REST v1; webhooks de entrada com mapeador e predefinições Alertmanager e Grafana; e-mail para ticket; webhooks de saída |
| Administração | Usuários, grupos, papéis, portais, catálogo, SLA, calendários, notificações, integrações, chaves de API, auditoria, marca, parâmetros, retenção |
| Modo demonstração | Lote de dados fictícios carregável e removível (P-008) |
| Operação | Repositório-template, script de provisionamento, procedimento de atualização em várias instalações |

### Fase 2

Automações "quando X, então Y"; painel gerencial (MTTR, reincidência, taxa de sucesso de mudança, incidentes causados por mudança); conectores Zabbix, Datadog, CloudWatch, UptimeRobot; CI/CD para mudança; SAML; usuários externos (L-004); revisão e aprovação de artigos; atribuição round-robin; pesquisa de satisfação.

### Fase 3

Workflow configurável pelo administrador; WhatsApp e SMS; SCIM; inglês e espanhol; aplicativo instalável (PWA com notificação push).

### Fora do escopo

CMDB completo com descoberta e relacionamentos; gestão de ativos e contratos; faturamento e cobrança entre áreas; chat ao vivo com o usuário; multi-tenancy no mesmo banco (D-022); aplicativo nativo de celular.

## 4. Critérios de sucesso do MVP

| Métrica | Meta | Como medir |
| --- | --- | --- |
| Tempo para pedir um item comum no portal | Menos de 2 minutos do login à confirmação | Teste com 5 usuários reais no piloto |
| Tempo para provisionar uma nova empresa | Menos de 1 dia útil, incluindo DNS e e-mail | Cronometrar a segunda instalação |
| Vazamento de nota privada | Zero, verificado por testes automatizados em todos os canais | Suíte de RLS e de saída (RNF de segurança) |
| SLA calculado corretamente | 100% dos casos de teste do calendário e da pausa | Testes unitários e de integração |
| Acessibilidade | WCAG 2.2 AA nas telas do MVP | Auditoria automatizada e revisão manual |

## 5. Restrições

- Stack fixa (D-021) e padrão de desenvolvimento da skill (D-025).
- Instalação isolada por empresa (D-022): nada de recurso que dependa de um banco compartilhado entre clientes.
- Planos Free durante desenvolvimento, demonstração e piloto; Pro em produção (D-002).
