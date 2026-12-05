# Requisitos não funcionais do FeedSM

Este documento define como o FeedSM precisa se comportar, independentemente da funcionalidade: velocidade, disponibilidade, recuperação, segurança, LGPD, auditoria, acessibilidade, responsividade, idioma, retenção, observabilidade, escala, compatibilidade, manutenção, replicação por instalação e limites de anexos. Cada requisito (`RNF-nnn`) tem meta mensurável, forma de verificação e fase. As metas foram dimensionadas para o porte de referência D-003 (10 a 50 agentes, 200 a 2.000 usuários finais, cerca de 100 usuários simultâneos por instalação) e para o nível de segurança N3 (P-001). Os requisitos funcionais estão em [requisitos-funcionais.md](requisitos-funcionais.md).

Atualizado em 2026-12-05, Fase 1. Contrato de referência: [lacunas-e-premissas.md](../00-controle/lacunas-e-premissas.md).

## Como ler

- Os grupos usam blocos de numeração; números livres dentro de um bloco ficam reservados para o mesmo grupo. ID nunca é reaproveitado.
- **Verificação** diz quem prova e com quê: teste automatizado na CI, teste de carga, roteiro do QA no preview (Cowork, R11 da skill), medição depois do deploy, revisão de configuração ou revisão humana.
- Limites de plano e comportamento de Vercel e Supabase que não foram conferidos na documentação oficial nesta fase estão marcados como "a verificar" com o link. A conferência completa fica em `limites-e-custos.md` (Fase 2, R-008).
- Números de "bom" dos Core Web Vitals e critérios WCAG vêm da referência `interface-usavel-e-acessivel.md` da skill de desenvolvimento.

## Resumo

| Grupo | Faixa usada | Quantidade | MVP | Fase 2 | Fase 3 |
| --- | --- | --- | --- | --- | --- |
| Desempenho | RNF-001 a RNF-014 | 14 | 14 | 0 | 0 |
| Disponibilidade e recuperação | RNF-015 a RNF-022 | 8 | 8 | 0 | 0 |
| Segurança | RNF-025 a RNF-044 | 20 | 19 | 1 | 0 |
| LGPD | RNF-045 a RNF-051 | 7 | 7 | 0 | 0 |
| Auditoria | RNF-053 a RNF-056 | 4 | 3 | 1 | 0 |
| Acessibilidade | RNF-058 a RNF-069 | 12 | 12 | 0 | 0 |
| Responsividade | RNF-070 a RNF-073 | 4 | 4 | 0 | 0 |
| Internacionalização | RNF-075 a RNF-078 | 4 | 3 | 0 | 1 |
| Retenção e backup | RNF-079 a RNF-084 | 6 | 6 | 0 | 0 |
| Observabilidade | RNF-085 a RNF-092 | 8 | 7 | 1 | 0 |
| Escalabilidade | RNF-093 a RNF-097 | 5 | 5 | 0 | 0 |
| Compatibilidade | RNF-098 a RNF-100 | 3 | 3 | 0 | 0 |
| Manutenibilidade | RNF-101 a RNF-108 | 8 | 8 | 0 | 0 |
| Portabilidade e replicação por instalação | RNF-109 a RNF-115 | 7 | 6 | 1 | 0 |
| Anexos | RNF-120 a RNF-124 | 5 | 5 | 0 | 0 |
| **Total** | RNF-001 a RNF-124 | **115** | **110** | **4** | **1** |

## 1. Desempenho (RNF-001 a RNF-014)

Carga de referência para os testes: 100 usuários simultâneos (70 agentes e coordenadores, 30 solicitantes no portal), 20 requisições por segundo sustentadas por 30 minutos, pico de 60 requisições por segundo por 5 minutos, base com 200.000 registros, 1 milhão de notas e 2.000 usuários. Tempos medidos no servidor, sem a rede do cliente, exceto os Core Web Vitals.

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-001 | Tempo de resposta das páginas internas (fila, registro, kanban, painel), renderização no servidor | p95 até 800 ms e p99 até 1,5 s na carga de referência | Teste de carga com k6 ou ferramenta equivalente no preview com a base de referência; medição contínua pelos logs de duração da Vercel | MVP |
| RNF-002 | Tempo de resposta das páginas do portal (catálogo, item, minhas solicitações) | p95 até 600 ms; páginas públicas cacheáveis servidas do cache em até 200 ms no p95 | Teste de carga; inspeção dos cabeçalhos de cache das páginas públicas | MVP |
| RNF-003 | Tempo de resposta da API e das Server Actions | Leitura: p95 até 400 ms. Gravação simples (nota, mudança de estado): p95 até 700 ms. Submissão de carrinho com 3 itens: p95 até 1,5 s | Teste de carga dos endpoints `/api/v1/` e das ações mais usadas | MVP |
| RNF-004 | Busca global e busca do portal | p95 até 1 s com 200.000 registros e 1 milhão de notas, respeitando RLS | Teste de carga dedicado com termos frequentes e raros; `EXPLAIN ANALYZE` das consultas na revisão | MVP |
| RNF-005 | LCP (maior conteúdo visível) | Até 2,5 s no percentil 75 das visitas reais, separando celular e computador | Laboratório no preview (trace do Chrome DevTools em modo celular) como indicador antes do deploy; percentil 75 pelo Speed Insights da Vercel depois do deploy | MVP |
| RNF-006 | INP (resposta à interação) | Até 200 ms no percentil 75 | Somente depois do deploy, pelo Speed Insights; não é declarado no preview (exige interação real) | MVP |
| RNF-007 | CLS (estabilidade do layout) | Até 0,1 no percentil 75; itens que chegam em tempo real (feed, notificações, kanban) não deslocam o conteúdo sob o cursor | Laboratório no preview; percentil 75 depois do deploy; caso de teste do feed (RF-189) | MVP |
| RNF-008 | Peso do JavaScript inicial | Portal: até 170 KB comprimidos na primeira carga; console interno: até 300 KB. Componentes pesados (editor de formulário, calendário, gráficos) carregados sob demanda | Relatório de build na CI com limite que reprova o pull request | MVP |
| RNF-009 | Atualização em tempo real | Evento visível ao destinatário (feed, kanban, notificação no app) em até 5 s no p95; regra de negócio do quadro em RN-710 | Teste automatizado de ponta a ponta com dois navegadores | MVP |
| RNF-010 | Kanban com muitos cartões | Quadro com 300 cartões abre em até 2 s e o arrasto responde em até 100 ms por quadro de animação | Teste no preview com base de referência; perfil de desempenho do navegador | MVP |
| RNF-011 | Processamento de SLA | Cruzamento de limiar detectado e notificado em até 2 minutos; vencimento calculado com erro zero contra o calendário | Testes unitários do cálculo com casos de feriado, fuso e pausa; teste de integração de `privado.avaliar_slas` pelo `pg_cron` e pelo tique (ADR 0020) | MVP |
| RNF-012 | Entrega de notificações externas | E-mail entregue ao provedor em até 2 minutos no p95; Slack e Teams em até 30 s no p95, fora de indisponibilidade do provedor; o agrupamento de eventos do mesmo registro por até 2 minutos (RN-599) soma-se a esses tempos, exceto P1 e aprovação | Métrica da fila de envio (RNF-088) | MVP |
| RNF-013 | Webhook e API de entrada | Resposta 202 do webhook em até 300 ms no p95; registro criado em até 30 s no p95 depois do recebimento | Teste de carga com 600 alertas por minuto numa origem | MVP |
| RNF-014 | Exportação CSV | Arquivo no limite de RN-752 (10.000 linhas) gerado em até 30 s sem bloquear outras requisições | Teste de integração com a base de referência | MVP |

## 2. Disponibilidade e recuperação (RNF-015 a RNF-024)

D-002 define dois regimes: plano Free do Supabase em desenvolvimento, demonstração e piloto; plano Pro em produção. As metas abaixo são do FeedSM e não podem ser maiores que as dos provedores. SLA contratual da Vercel e do Supabase: a verificar em https://vercel.com/legal/sla e https://supabase.com/legal/sla (ou página equivalente vigente).

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-015 | Disponibilidade mensal em produção (plano Pro) | 99,5% por mês, medido 24 horas por dia, 7 dias por semana (até cerca de 3 h 39 min fora do ar num mês de 730 horas), excluídas janelas de manutenção comunicadas com 48 h | Monitor externo de disponibilidade a cada 1 minuto em `/api/saude` e numa página do portal; relatório mensal | MVP |
| RNF-016 | Disponibilidade em piloto e demonstração (plano Free) | Sem meta contratual; o projeto Free pode ser pausado por inatividade (a verificar em https://supabase.com/docs/guides/platform/billing-on-supabase). O checklist de go-live (RF-353) impede declarar produção no Free sem dump verificado (R-003) | Revisão de configuração no checklist | MVP |
| RNF-017 | RPO no plano Pro | Banco: até 24 h com o backup diário do plano Pro; até 5 minutos se a instalação contratar recuperação a um ponto no tempo (PITR), complemento pago, disponibilidade e granularidade a verificar em https://supabase.com/docs/guides/platform/backups. Arquivos do Storage: até 7 dias, pela cópia semanal (RNF-083), enquanto não houver cópia diária | Ensaio de restauração trimestral (RNF-084) com registro do horário do último dado recuperado | MVP |
| RNF-018 | RPO no plano Free | Banco: até 24 h, pelo `supabase db dump` agendado diariamente (R-003) e guardado fora do projeto Supabase, cifrado. Arquivos do Storage: até 7 dias, pela cópia semanal (RNF-082) | Conferência diária automática de que o dump do dia existe e abre; ensaio de restauração antes de qualquer uso por piloto | MVP |
| RNF-019 | RTO no plano Pro | Até 4 h para restaurar o banco a partir do backup e voltar o serviço; até 15 minutos para reverter o código pela Vercel (promoção da versão anterior) | Ensaio trimestral cronometrado; ensaio de reversão de deploy a cada release maior | MVP |
| RNF-020 | RTO no plano Free | Até 8 h úteis, restaurando o dump num projeto novo e reapontando as variáveis de ambiente | Ensaio documentado no procedimento de operação | MVP |
| RNF-021 | Degradação controlada | Falha de Slack, Teams, e-mail ou antivírus não impede abrir, atender e fechar registros: a mensagem fica na fila (RF-258) e o anexo fica em "verificação pendente". Falha do Realtime cai para atualização periódica a cada 30 s | Testes de integração com o provedor simulado fora do ar | MVP |
| RNF-022 | Manutenção sem parada | Migrações aplicadas sem indisponibilidade, no padrão expandir, migrar, contrair; versão anterior do código continua funcionando com o schema novo | Teste na CI que roda a suíte da versão anterior contra o schema novo | MVP |

## 3. Segurança (RNF-025 a RNF-044)

Nível N3 (P-001): piso P1 a P18 da linha de base da skill e os acréscimos de N3 (criptografia de campos sensíveis, retenção e exclusão, exportação do titular, restauração trimestral, registro de acesso a dado pessoal e revisão humana).

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-025 | Nível de segurança | N3 confirmado em toda spec; nenhum item do piso P1 a P18 dispensado sem risco aceito por escrito pelo Product Owner | Checklist de segurança da skill antes de cada release | MVP |
| RNF-026 | RLS em toda tabela | 100% das tabelas do schema `public` com RLS ligada; tabelas só de servidor com RLS ligada e nenhuma política | Consulta automática na CI que reprova se alguma tabela tiver `rowsecurity = false`; testes de RLS (RNF-103) | MVP |
| RNF-027 | Autorização no servidor | Toda página, Server Action e Route Handler confere sessão e permissão por registro; nenhuma consulta confia só no id da URL | Revisão de segurança; testes de acesso negado por papel em cada rota (padrão 404 para registro que a pessoa não pode ver) | MVP |
| RNF-028 | SQL parametrizado e entrada validada | 100% das consultas parametrizadas; toda entrada validada por esquema no servidor; identificadores dinâmicos (ordenação) só por lista fechada | Scanner `scan-sql-injection.sh` limpo; testes de validação | MVP |
| RNF-029 | Saída escapada e conteúdo rico sanitizado | Nenhum HTML de usuário renderizado sem sanitização por lista de permissões (descrições, notas, artigos, modelos de e-mail) | Testes com cargas de XSS conhecidas em cada campo rico | MVP |
| RNF-030 | Autenticação pelo provedor | Senhas nunca guardadas pelo app; login, recuperação, convite, SSO e MFA pelo Supabase Auth; cadastro aberto desligado | Revisão de schema (nenhuma coluna de senha); revisão de configuração do Auth | MVP |
| RNF-031 | Bloqueio progressivo e limite de taxa no login | 5 tentativas por e-mail em 15 minutos, contadas em tabela do banco, além dos limites nativos do Auth por IP; resposta idêntica para e-mail existente ou não | Teste automatizado de bloqueio; teste de enumeração | MVP |
| RNF-032 | Limite de taxa nas rotas sensíveis | Submissões pela pessoa (pedido, incidente pelo portal, nota pública): limite de RN-772 (30 por minuto); recuperação de senha: limite do provedor; exportações: limites de RN-753 (3 por dia por titular, 20 por hora por agente); API e webhooks: RF-386 e RN-568. Contadores fora da memória do processo | Testes de limite por rota; revisão de código (nenhum contador em memória) | MVP |
| RNF-033 | MFA | Disponível para todos, desligado de fábrica (D-004), recomendado e exigível por papel; aviso persistente enquanto administradores não tiverem MFA obrigatório (R-002); item do checklist de go-live | Roteiro de QA; revisão do checklist | MVP |
| RNF-034 | Sessões | Sessão nova a cada login; troca de senha encerra as outras sessões; desativação de usuário encerra todas; validade do token de acesso e renovação seguem o padrão do provedor (1 hora, renovado pelo `proxy.ts`). Expiração por inatividade, se exigida, pela opção do Auth disponível no plano Pro (a verificar em https://supabase.com/docs/guides/auth/sessions), nunca implementada no app. O cookie do `@supabase/ssr` não é `HttpOnly` por projeto do pacote: não se exige nem se força | Testes de sessão; revisão de configuração | MVP |
| RNF-035 | Cabeçalhos de segurança | `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` e `Content-Security-Policy` presentes; `x-powered-by` ausente; CSP sem `'unsafe-inline'` em `script-src` (exceção registrada como débito se inevitável); `frame-ancestors 'none'` | `curl -sI` no preview e em produção a cada release | MVP |
| RNF-036 | HTTPS, CORS e CSRF | Somente HTTPS; nenhum `Access-Control-Allow-Origin: *`; Route Handlers que mudam estado conferem `Origin`, exceto entrada de máquina autenticada por token ou assinatura | Teste automatizado de cabeçalhos; revisão de rotas | MVP |
| RNF-037 | Criptografia de campos sensíveis em repouso | Cifrados na aplicação com AES-256-GCM e chave fora do banco, sem Supabase Vault (ADR 0023; `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` para segredos de integração e `FEEDSM_CHAVE_DADOS` para respostas sensíveis): tokens de Slack e Teams, segredos de webhooks de saída, credenciais de SMTP ou provedor, e respostas de variáveis de catálogo marcadas como "sensível" (ex.: dados de desligamento). Chaves de API e tokens de origem guardados só como hash | Revisão de schema; teste que lê a coluna diretamente e não encontra o texto em claro | MVP |
| RNF-038 | Segredos e configuração | Nenhum segredo no repositório nem em variável `NEXT_PUBLIC_`; ambiente validado por `lib/env.ts` com Zod no início; segredos de terceiros exibidos uma única vez | Scanner `scan-secrets.sh`; teste de inicialização com variável faltando | MVP |
| RNF-039 | Privacidade da nota privada | Zero ocorrência de texto de nota privada em saída para quem não tem acesso de time: API, notificação, e-mail, Slack, Teams, webhook, exportação, busca, feed, Realtime | Suíte de testes de isolamento por canal (um teste por saída), obrigatória na CI; revisão de segurança em todo caminho de saída novo (R-001) | MVP |
| RNF-040 | Erros sem detalhe técnico | Página de erro genérica com código de suporte; mensagens do banco e stack trace só no log; source maps do navegador desligados em produção; rotas de diagnóstico inexistentes em produção | Teste que provoca erro e confere a resposta; revisão de configuração | MVP |
| RNF-041 | Dependências | `npm audit --omit=dev` sem vulnerabilidade crítica ou alta em release; Dependabot ligado (npm e GitHub Actions, semanal) | CI | MVP |
| RNF-042 | Revisão humana e auditoria de segurança | Todo código de autenticação, autorização, RLS, dado sensível, webhook e integração lido por revisor humano antes do push (o Product Owner, com R-004 aceito); auditoria completa do `security-audit` antes do primeiro release e a cada mudança desses temas | Registro do revisor no portão; relatório de segurança anexado ao release | MVP |
| RNF-043 | Assinatura e anti-repetição em integrações | Webhooks de saída com HMAC SHA-256 e carimbo de tempo (janela de 5 minutos); requisições de Slack e Teams validadas conforme a documentação de cada plataforma (a verificar); destinos de saída em rede privada recusados | Testes de assinatura válida, inválida e repetida | MVP |
| RNF-044 | Teste de intrusão externo | Teste por terceiro antes do primeiro cliente pagante em produção | Relatório do teste e plano de correção | Fase 2 |

## 4. LGPD (RNF-045 a RNF-052)

Isto não é parecer jurídico. As bases legais abaixo são proposta técnica para validação pelo jurídico de cada empresa cliente, que é a controladora dos dados; o fornecedor do FeedSM atua como operador quando presta serviço gerenciado (L-006).

| Dado | Exemplo | Finalidade | Base legal proposta (a validar) |
| --- | --- | --- | --- |
| Identificação do colaborador | Nome, e-mail, matrícula, cargo, departamento, gestor | Autenticar, atribuir, aprovar, notificar | Execução de contrato de trabalho e legítimo interesse |
| Contato | Telefone | Retorno do atendimento | Legítimo interesse |
| Conteúdo de atendimento | Descrições, notas, anexos | Prestar o serviço de TI pedido | Legítimo interesse; execução de contrato |
| Dados de RH em itens sensíveis | Desligamento, afastamento | Executar o processo de RH pedido | Cumprimento de obrigação legal e execução de contrato; dado sensível só se o formulário pedir (evitar por padrão) |
| Registros técnicos | IP, data de acesso, agente do navegador | Segurança e auditoria | Legítimo interesse e cumprimento de obrigação legal |

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-045 | Minimização | Cada campo pessoal tem finalidade e retenção escritas no modelo de dados; nenhum campo sem finalidade. O produto não pede CPF, endereço residencial nem dado de saúde nos formulários de fábrica | Revisão do modelo de dados; caso de teste CT-LGPD de minimização | MVP |
| RNF-046 | Política de privacidade | Rota `/politica-de-privacidade` sem login, link no rodapé de toda página e nos e-mails, com canal de contato do encarregado da empresa cliente | Roteiro de QA | MVP |
| RNF-047 | Direitos do titular | Acesso e portabilidade (exportação JSON, RF-428 e RF-352), correção (perfil e administração), anonimização (RF-352) e informação sobre compartilhamento. Pedido atendido pela instalação em até 15 dias (prazo de referência do art. 19 da Lei 13.709/2018, a confirmar com o jurídico) | Testes das três operações; registro de pedidos com data de abertura e de atendimento | MVP |
| RNF-048 | Anonimização preservando indicadores | Anonimizar uma pessoa substitui identificadores em todas as tabelas e no Auth, apaga anexos de autoria dela e mantém os registros e métricas; a operação é irreversível e não deixa o nome original em auditoria, logs de integração ou índices de busca | Teste que procura o nome e o e-mail originais em todas as tabelas e no índice depois da anonimização | MVP |
| RNF-049 | Registro de acesso a dado pessoal | Cada visualização do cadastro completo de uma pessoa por terceiro, cada exportação e cada consulta a RITM de item sensível gera evento na auditoria com quem, quando, o quê e IP | Teste que abre o perfil e confere o evento | MVP |
| RNF-050 | Exclusão em backups | A tela de anonimização informa que os dados saem dos backups no fim do prazo de retenção deles (7 dias no backup diário do Pro, conforme a skill; prazo dos dumps próprios, RNF-082) | Revisão do texto da tela e da política | MVP |
| RNF-051 | Residência dos dados | Projeto Supabase de cada instalação criado em região escolhida no provisionamento, recomendada a região de São Paulo quando disponível (a verificar em https://supabase.com/docs/guides/platform/regions); a região fica no inventário de instalações | Revisão do provisionamento | MVP |

## 5. Auditoria (RNF-053 a RNF-056)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-053 | Trilha imutável | Tabela de auditoria só aceita inserção: nenhuma política de `UPDATE` ou `DELETE`, gatilho que recusa alteração mesmo pela conexão do servidor, e expurgo só pela rotina de retenção com registro próprio | Teste que tenta alterar e apagar com cada papel e com a conexão de servidor | MVP |
| RNF-054 | Cobertura de eventos | 100% dos eventos listados em RF-343 registrados com data (UTC), autor (pessoa ou conta de integração), alvo, valores antigo e novo dos campos alterados e IP; nenhum segredo, senha, token ou corpo completo de requisição com dado pessoal | Teste por tipo de evento; revisão de código dos registros | MVP |
| RNF-055 | Histórico de campos do registro | Toda mudança de campo de registro e de configuração fica na atividade (RF-183) ou na auditoria, sem lacuna | Teste de propriedade: altera campos aleatórios e confere a trilha | MVP |
| RNF-056 | Encadeamento verificável | Cada evento guarda o hash do anterior, e uma rotina diária confere a cadeia e alerta em quebra | Teste de adulteração em banco de teste | Fase 2 |

## 6. Acessibilidade (RNF-058 a RNF-069)

Padrão: WCAG 2.2 nível AA em todas as telas, portal e console interno (https://www.w3.org/TR/WCAG22/).

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-058 | Conformidade WCAG 2.2 AA | Zero violação AA nas telas de cada release | Revisão do designer de UX com a skill `web-design-guidelines`; auditoria automatizada (axe ou `lighthouse_audit` de acessibilidade); roteiro manual do QA (`CT-UI-nnn`) | MVP |
| RNF-059 | Teclado | Toda função por teclado, inclusive kanban (RF-210), calendário de mudanças, editor de formulário e modelo de tarefas; sem armadilha de foco; modais devolvem o foco e fecham com Esc | Roteiro manual só com teclado nas jornadas J-01 a J-05 | MVP |
| RNF-060 | Foco visível e não encoberto | Anel de foco com contraste 3:1; foco nunca totalmente escondido por cabeçalho fixo ou faixa de demonstração (2.4.11) | Roteiro manual; `scroll-padding-top` conferido | MVP |
| RNF-061 | Contraste | Texto 4,5:1 (texto grande 3:1); bordas de campo, ícones e estados 3:1; conferido nos temas claro e escuro e em toda cor de marca configurada (RF-002, RF-336) | Verificação automática ao salvar cores; teste dos tokens na CI | MVP |
| RNF-062 | Tamanho de alvo | Mínimo de 24 por 24 px CSS em todo alvo (WCAG 2.5.8); 44 px de altura nas ações principais em telas de toque (padrão da skill, `min-h-11`), inclusive na densidade compacta | Revisão de componentes; roteiro em 360 px | MVP |
| RNF-063 | Cor nunca sozinha | Prioridade, SLA, estado, conflito de mudança e nota privada sempre com texto ou ícone além da cor | Revisão de UX; teste em escala de cinza | MVP |
| RNF-064 | Leitor de tela | Jornadas J-01 a J-03 concluídas com NVDA no Windows e VoiceOver no macOS e no iOS; atualizações em tempo real e resultado de arrasto anunciados em região viva | Roteiro manual do QA | MVP |
| RNF-065 | Redução de movimento | Animações respeitam `prefers-reduced-motion`; nenhuma animação essencial para entender o estado | Teste com a preferência ligada no sistema | MVP |
| RNF-066 | Formulários acessíveis | Rótulo visível acima do campo, obrigatoriedade marcada, erro junto ao campo com texto, lista de erros que leva o foco, valores preservados após erro, `autocomplete` correto; vale para os formulários dinâmicos gerados do catálogo | Testes de componente do formulário dinâmico; roteiro | MVP |
| RNF-067 | Autenticação acessível | Login permite colar senha e gerenciador de senhas; nenhum teste cognitivo obrigatório (3.3.8) | Roteiro | MVP |
| RNF-068 | Ampliação e reflow | Conteúdo utilizável com zoom de 200% e reflow a 320 px CSS de largura sem rolagem horizontal, exceto kanban, calendário e tabelas largas, que têm alternativa em lista (1.4.10) | Roteiro | MVP |
| RNF-069 | Gráficos e painéis | Todo gráfico com título, resumo textual e tabela alternativa com os mesmos valores | Revisão de UX | MVP |

## 7. Responsividade (RNF-070 a RNF-073)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-070 | Larguras de referência | Layout verificado em 360, 768, 1024, 1280 e 1536 px, sem sobreposição, corte de texto essencial ou rolagem horizontal de página | Testes visuais automatizados nas cinco larguras para as telas principais; roteiro | MVP |
| RNF-071 | Portal completo no celular | Navegar, pedir (com carrinho e vários beneficiários), relatar problema, acompanhar, responder e aprovar funcionam em 360 px | Roteiro J-01 em 360 px | MVP |
| RNF-072 | Console interno | Filas, registro, notas e aprovações utilizáveis a partir de 768 px; kanban e calendário a partir de 1024 px, com alternativa em lista abaixo disso | Roteiro em 768 e 1024 px | MVP |
| RNF-073 | Densidade e telas largas | Em 1536 px o conteúdo usa largura máxima de leitura para textos (cerca de 75 caracteres por linha) e aproveita a largura em filas e kanban | Revisão de UX | MVP |

## 8. Internacionalização (RNF-075 a RNF-078)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-075 | Textos externalizados | 100% dos textos de interface, e-mail e mensagens de erro em arquivos de tradução; nenhum texto fixo em componente | Verificação automática na CI que procura texto literal em componentes | MVP |
| RNF-076 | Formatos | Datas, horas, números e durações formatados com `Intl` conforme o idioma e o fuso da pessoa (P-014); datas gravadas em UTC (`timestamptz`) | Testes unitários de formatação; teste de fuso | MVP |
| RNF-077 | Idioma pt-BR | Interface, e-mails e documentação de uso em português do Brasil no MVP; `lang="pt-BR"` em toda página | Revisão de texto pela regra R17 da skill (`scan-linguagem.sh`) | MVP |
| RNF-078 | Inglês e espanhol | Traduções completas e seletor de idioma por pessoa e padrão por instalação | Revisão de tradução | Fase 3 |

## 9. Retenção e backup (RNF-079 a RNF-084)

Proposta para L-003 (retenção padrão), sujeita à decisão do Product Owner no portão da Fase 1. Cada instalação pode ajustar dentro dos limites mínimos legais definidos pelo jurídico do cliente.

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-079 | Retenção de registros | Registros fechados ou cancelados, com notas e anexos: 5 anos depois do fechamento (proposta de RN-615, configurável de 1 a 20 anos), depois anonimizados ou apagados conforme configuração (RF-352) | Teste da rotina de retenção com datas simuladas | MVP |
| RNF-080 | Retenção de auditoria | 5 anos para auditoria e registro de acesso a dado pessoal (proposta de RN-618); expurgo por descarte de partição anual por migração revisada, nunca por exclusão de linhas | Teste da rotina | MVP |
| RNF-081 | Retenção de dados operacionais | Corpo das últimas 50 entregas de cada origem de integração: 7 dias, truncado em 64 KB (RN-570); metadados de chamadas: 90 dias; feed: 90 dias de exibição (RN-039) e 2 anos de eventos de atividade (RN-619); notificações no app e fila de envios: 180 dias, configurável (RN-620); fila de mortos de webhooks de saída: 30 dias (RN-598); eventos recebidos e entregas de webhook: 90 dias (RN-621); contadores de limite de taxa: 24 h; carrinhos: 30 dias | Testes das rotinas de limpeza (jobs `retencao_lgpd`, `limpeza_limites` e `limpeza_tecnica`, ADR 0020 e `10-system-design/filas-jobs-e-sla.md` SD-132) | MVP |
| RNF-082 | Backup no plano Free | `supabase db dump` diário (dados e schema), cifrado, guardado fora do projeto Supabase por 30 dias, com conferência automática de integridade; Storage copiado semanalmente | Alerta se o dump do dia falhar; ensaio de restauração | MVP |
| RNF-083 | Backup no plano Pro | Backup diário do provedor (7 dias no Pro, conforme a skill; a verificar em https://supabase.com/docs/guides/platform/backups) somado a dump lógico semanal próprio guardado por 90 dias, para independência do provedor; Storage com cópia semanal (o backup do banco não inclui os arquivos, a verificar) | Conferência semanal; ensaio | MVP |
| RNF-084 | Ensaio de restauração | Restauração completa (banco e arquivos) ensaiada a cada trimestre em projeto separado, com tempo medido contra o RTO e data anotada (N3) | Registro do ensaio no procedimento de operação; bloqueio de go-live sem ensaio | MVP |

## 10. Observabilidade (RNF-085 a RNF-092)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-085 | Logs estruturados | Logs de servidor em JSON com nível, rota, identificador de requisição, duração, identificador do usuário (não o nome ou e-mail) e código de resultado; nenhum dado pessoal em texto, senha, token ou corpo de requisição | Revisão de código; teste que procura e-mail de teste nos logs | MVP |
| RNF-086 | Retenção e exportação de logs | Logs de runtime da Vercel conforme o plano (retenção a verificar em https://vercel.com/docs/observability/runtime-logs); em produção, envio para destino externo com retenção de 30 dias quando o plano permitir (drains, a verificar) | Revisão de configuração | MVP |
| RNF-087 | Verificação de saúde | `/api/saude` responde 200 em até 300 ms com o estado do banco, sem versões, variáveis ou dados internos; o estado da fila e do SLA fica no painel técnico, com sessão de administrador (REV-027) | Monitor externo (RNF-015) | MVP |
| RNF-088 | Métricas de processos assíncronos | Painel técnico do administrador com: tamanho e idade da fila de notificações, falhas por canal, atraso do processamento de SLA, chamadas de integração por origem e falhas, dumps e verificações antivírus pendentes | Teste no preview com falhas simuladas | MVP |
| RNF-089 | Alertas técnicos | Alerta ao operador quando: disponibilidade cai, fila de notificações com item mais antigo que 15 minutos, webhook de saída desativado por falhas (RN-597), processamento de SLA atrasado mais de 5 minutos, dump diário falha, taxa de erro 5xx acima de 2% em 5 minutos | Teste de disparo de cada alerta | MVP |
| RNF-090 | Desempenho em produção | Speed Insights ligado nas rotas principais; revisão mensal de LCP, INP e CLS no percentil 75 | Relatório mensal | MVP |
| RNF-091 | Erros de cliente | Erros de JavaScript do navegador coletados com rota e versão, sem dado pessoal | Revisão de configuração | MVP |
| RNF-092 | Rastreamento distribuído | Identificador de requisição propagado de webhook de entrada até notificação e webhook de saída | Teste de ponta a ponta | Fase 2 |

## 11. Escalabilidade (RNF-093 a RNF-097)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-093 | Margem sobre o porte de referência | Metas de desempenho mantidas com 3 vezes D-003: 150 agentes, 6.000 usuários, 300 simultâneos, 600.000 registros | Teste de carga a 3 vezes antes do primeiro release de produção | MVP |
| RNF-094 | Conexões ao banco | Conexões de funções da Vercel pelo pooler do Supabase em modo transação; nenhum esgotamento na carga a 3 vezes. Limites de conexão por plano: a verificar em https://supabase.com/docs/guides/database/connecting-to-postgres e R-008 | Teste de carga com monitoramento de conexões | MVP |
| RNF-095 | Tempo real | Assinaturas de Realtime por pessoa limitadas às telas abertas (feed, registro, kanban); limites de conexões simultâneas e mensagens por plano a verificar em https://supabase.com/docs/guides/realtime/limits | Teste com 300 clientes conectados | MVP |
| RNF-096 | Consultas e índices | Toda consulta de fila, busca, painel e SLA com índice adequado; nenhuma varredura sequencial em tabela com mais de 10.000 linhas nas consultas do caminho principal | `EXPLAIN` na revisão; teste que falha com consulta lenta acima de 200 ms na base de referência | MVP |
| RNF-097 | Trabalho em lote | Rotinas (SLA, retenção, fechamento automático, reset de demonstração) processam em lotes de até 500 registros por execução e retomam de onde pararam | Teste com 50.000 registros elegíveis | MVP |

## 12. Compatibilidade (RNF-098 a RNF-100)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-098 | Navegadores | Duas últimas versões estáveis de Chrome, Edge, Firefox e Safari no computador; Safari no iOS e Chrome no Android, duas últimas versões. Internet Explorer fora | Testes de ponta a ponta em Chromium, Firefox e WebKit na CI | MVP |
| RNF-099 | Clientes de e-mail | E-mails legíveis no Outlook (aplicativo e web), Gmail (web e celular) e Apple Mail, com versão em texto puro | Teste de renderização antes do release | MVP |
| RNF-100 | Sem JavaScript no portal público | Catálogo público e artigos públicos legíveis com JavaScript desligado (renderização no servidor) | Teste automatizado com JavaScript desligado | MVP |

## 13. Manutenibilidade (RNF-101 a RNF-108)

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-101 | Código | TypeScript estrito, lint sem erros, camadas separadas (interface, ações, domínio, acesso a dados), padrões da skill (R20) | CI reprova com erro de tipo ou lint; revisão do revisor do squad | MVP |
| RNF-102 | Testes unitários | Cobertura de linhas de pelo menos 85% no domínio (cálculo de SLA, estado derivado da REQ, modelo de tarefas, regras de aprovação, matriz de prioridade, mapeador de webhook) e 70% no projeto | Relatório de cobertura na CI com limite | MVP |
| RNF-103 | Testes de RLS | 100% das tabelas com testes de RLS por papel de fábrica, cada uma com ao menos um caso positivo e um negativo; casos obrigatórios: RF-007 (sensível), RF-062 (SCTASK sem os outros itens), RF-182 (nota privada), solicitante e beneficiário, visitante anônimo | Suíte de RLS na CI contra banco local; nova tabela sem teste reprova | MVP |
| RNF-104 | Testes de ponta a ponta | Jornadas J-01 a J-05 automatizadas e roteiro do Cowork atualizado a cada release | CI e roteiro executado no preview | MVP |
| RNF-105 | Migrações | Toda migração no padrão expandir, migrar, contrair, compatível com a versão anterior do código, aplicada antes da promoção com backup, nunca no build | Revisão de migração; teste de compatibilidade (RNF-022) | MVP |
| RNF-106 | Documentação acompanha o código | Matriz da R13 cumprida: spec, ADR, modelo de dados, roteiro, CHANGELOG e manual de manutenção atualizados no mesmo ramo | Checklist do documentador no portão | MVP |
| RNF-107 | Versão | SemVer a partir de 0.1.0 (P-019); CHANGELOG por release; versão visível na administração | Revisão de release | MVP |
| RNF-108 | Scanners | Os quatro scanners da skill copiados para `scripts/scan/` (entre eles `scan-secrets.sh`, `scan-sql-injection.sh` e `scan-linguagem.sh`) limpos em todo push | Hook de pre-commit e CI | MVP |

## 14. Portabilidade e replicação por instalação (RNF-109 a RNF-119)

D-022: single-tenant por empresa, sem `tenant_id`, replicável a partir de um repositório-template.

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-109 | Isolamento por instalação | Cada empresa com conta ou projeto Vercel, projeto Supabase, domínio, segredos e dados próprios; nenhum dado, chave ou conexão compartilhada entre instalações | Revisão do provisionamento; inventário | MVP |
| RNF-110 | Provisionamento repetível | Instalação nova sobe do zero com `vercel env pull`, `npm run db:migrate` e `npm run db:seed`, por script idempotente, em menos de 1 dia útil incluindo o checklist de go-live (US-190) | Ensaio de provisionamento completo a cada release maior | MVP |
| RNF-111 | Configuração só por ambiente e banco | Nada específico de cliente no código; diferenças entre instalações ficam em variáveis de ambiente validadas por `lib/env.ts` e em configuração no banco | Revisão de código; teste que sobe duas instalações com o mesmo build | MVP |
| RNF-112 | Inventário de instalações | Registro fora das instalações com nome, domínio, região, plano, versão do código e última migração aplicada | Conferência no procedimento de atualização (R-007) | MVP |
| RNF-113 | Atualização em ordem | Atualização aplicada na demonstração, depois no piloto, depois nas demais, com a mesma versão e migrações; versões divergentes por mais de 30 dias geram alerta ao operador | Procedimento de atualização em várias instalações | MVP |
| RNF-114 | Independência de recursos pagos opcionais | O FeedSM funciona no plano Free e no Pro sem mudança de código; recursos que dependem do Pro (backup diário do provedor, expiração por inatividade, PITR) são detectados por configuração e documentados | Teste da suíte nos dois tipos de projeto | MVP |
| RNF-115 | Exportação completa da instalação | O cliente pode receber um pacote com dump do banco e arquivos do Storage para sair do serviço | Ensaio de exportação | Fase 2 |

## 15. Anexos (RNF-120 a RNF-124)

P-015 e L-002.

| ID | Requisito | Meta | Verificação | Fase |
| --- | --- | --- | --- | --- |
| RNF-120 | Tamanho e quantidade | Até 25 MB por arquivo, até 10 arquivos por envio e até 5 por variável de formulário (RN-013, RN-061); limite por arquivo configurável apenas para baixo (RF-344) | Testes de limite no servidor e no Storage | MVP |
| RNF-121 | Tipos permitidos e conferência dos bytes | Lista de permissões de fábrica de RN-013: pdf, png, jpg, jpeg, gif, txt, csv, log, docx, xlsx, pptx, odt, ods, zip, eml, msg; o administrador remove tipos e só acrescenta fora da lista de bloqueio fixa (executáveis, scripts, html, svg); tipo conferido pelos bytes iniciais do arquivo, não pela extensão nem pelo tipo declarado; nome do arquivo sanitizado | Testes com arquivos renomeados e conteúdo falso | MVP |
| RNF-122 | Armazenamento privado | Bucket privado, caminho gerado pelo servidor e guardado no banco, política de Storage por registro; download só por URL assinada válida por até 5 minutos, gerada após conferir o acesso | Teste de acesso com URL expirada e com pessoa sem acesso | MVP |
| RNF-123 | Antivírus antes do download | Todo arquivo fica "Em verificação" até o resultado limpo, mostrando só o nome; arquivo reprovado vai para quarentena, invisível para todos menos o administrador, o autor é avisado e o evento vai para a auditoria; provedor e latência a decidir (L-002), meta de verificação em até 2 minutos no p95 | Teste com arquivo EICAR quando o provedor estiver definido | MVP |
| RNF-124 | Consumo de armazenamento | Uso do Storage por instalação visível na administração, com alerta em 80% da cota do plano (a verificar em https://supabase.com/docs/guides/platform/billing-on-supabase) | Teste com cota simulada | MVP |
