# Estratégia de testes

Este documento define como o FeedSM é testado do primeiro commit ao release: a pirâmide de testes, o que cada camada cobre, quem escreve cada tipo (R19 da skill: unitário pelo desenvolvedor, integração e ponta a ponta pelo QA, adversarial pela segurança), o que roda em cada push e em cada pull request, os testes de RLS por tabela e por papel, o isolamento de notas privadas em todos os canais (R-001), carga, acessibilidade, segurança, migração, dados de teste, o roteiro para o Claude Cowork (R11) e os critérios de saída de cada release. Itens usam a faixa **SD-150 a SD-199** (usados SD-150 a SD-197) e são todos **MVP**, salvo marca de fase na própria linha. Casos de teste concretos recebem `CT-nnn` na Fase 5; aqui ficam as obrigações e as metas.

Base: skill `development-pattern-for-web-apps` (`roteiro-de-testes-cowork.md`, `squad-multiagente.md`, `assets/agents/qa.md`, `sql-e-acesso-a-dados.md` seção 7, `migracoes-e-rollback.md` seção 6, `linha-de-base-de-seguranca.md`, `interface-usavel-e-acessivel.md` seções 3 e 5), `02-requisitos/requisitos-nao-funcionais.md` (RNF-001 a RNF-014, RNF-022, RNF-026, RNF-039, RNF-058 a RNF-070, RNF-093 a RNF-105), `09-seguranca/controles-e-lgpd.md` seção 9, `08-processos/processos-de-atendimento.md` (PA-01 a PA-09), `01-produto/personas-e-jornadas.md` (J-01 a J-05) e [filas-jobs-e-sla.md](filas-jobs-e-sla.md).

## 1. Pirâmide (SD-150)

| Camada | Ferramenta | Onde roda | Quantidade esperada no MVP | Tempo alvo | Quem escreve (R19) |
| --- | --- | --- | --- | --- | --- |
| Unitário de domínio puro | Vitest | Node, sem banco | 600 a 900 casos | Menos de 60 s | Desenvolvedor |
| Contrato SQL e TypeScript (SLA, prioridade) | Vitest com Supabase local | Banco local | Os mesmos casos das fixtures (cerca de 80) | Menos de 30 s | Desenvolvedor escreve as fixtures; QA confere contra as regras |
| Integração (Server Actions, Route Handlers, acesso a dados, jobs) | Vitest com Supabase local | Banco local (`npx supabase start`) | 250 a 400 casos | Menos de 6 min | QA |
| RLS por tabela e papel | SQL dentro de transação (`set local role`) e REST com a publishable key | Banco local | Pelo menos 2 casos por tabela e papel aplicável (cerca de 1.500 asserções) | Menos de 4 min | QA; segurança lê o resultado |
| Isolamento de nota privada por canal | Vitest e Playwright | Banco local e build local | 1 caso por canal (12 canais) mais variações | Menos de 3 min | QA; segurança faz a versão adversarial |
| Ponta a ponta | Playwright (Chromium, Firefox, WebKit) | Build local ou preview | PA-01 a PA-09 mais fumaça | PR: menos de 10 min em Chromium; noturno: 3 navegadores | QA |
| Acessibilidade automatizada | `@axe-core/playwright` (pacote a conferir antes de instalar, R12) | Dentro do E2E | Uma varredura por tela visitada | Somado ao E2E | QA |
| Carga | k6 (ou equivalente; versão a conferir) | Ambiente de carga dedicado | 6 cenários | 30 a 60 min por rodada | QA, com o arquiteto nas metas |
| Segurança adversarial | Scanners da skill, `npm audit`, `security-audit` da Cloudflare, testes de CTRL | CI e Fase 4 | Seção 9 de `controles-e-lgpd.md` | Scanners em segundos | Segurança |
| Roteiro manual e Cowork | `qa/roteiro-de-testes.md` | Preview | Fumaça, funcional, integração, segurança, interface, regressão | 1 a 2 dias por release maior | QA escreve; Cowork, QA ou o Product Owner executa |

Regra de ouro: cada regra de negócio com cálculo (SLA, prioridade, estado derivado) é provada no unitário; cada fronteira (banco, provedor, navegador) é provada na integração ou no E2E; nenhum E2E testa o que um unitário cobre.

## 2. Unitários de domínio (SD-151 a SD-154)

Código de domínio em `lib/dominio/`, sem importar Supabase, Next.js nem `fetch` (R20). Cobertura de linhas de pelo menos 85% no domínio e 70% no projeto (RNF-102).

| ID | Módulo | O que provar | Casos obrigatórios | Fase |
| --- | --- | --- | --- | --- |
| SD-151 | SLA (`lib/dominio/sla/`) | `somarMinutosUteis`, `minutosUteisEntre`, eventos do relógio, próximo marco | RN-304 (24x7 em feriado), RN-311 (início fora do expediente), RN-314 (pausa às 14h00, retomada às 09h30, prazo às 13h30), RN-316 (reabertura), RN-318 (sexta 16h00 mais 4 h dá segunda 10h00), RN-319 (feriado novo), RN-321 (reclassificação, inclusive "violado por reclassificação"), RN-322, RN-329 (tarefa pendente sem relógio), virada de ano, calendário com dois intervalos no dia, calendário sem expediente (erro), fuso `America/Manaus` na exibição (RN-320) | MVP |
| SD-152 | Prioridade (`matriz.ts`) | Matriz 3x3 de RN-300, ajuste manual de RN-302 | Teste de tabela com as 9 combinações; ajuste ativo ignora mudança de impacto | MVP |
| SD-153 | Estado derivado da REQ | `calcularEstadoRequisicao(itens)` igual a `privado.calcular_estado_requisicao` | Todos os itens terminais com pelo menos um concluído: `concluida`; todos cancelados ou rejeitados: `cancelada`; qualquer não terminal: `aberta`; REQ com um item (fronteira) | MVP |
| SD-154 | Transições de workflow, mapeador de payload, regras de aprovação, modelo de tarefas, atraso de nova tentativa, serializador | Tabela de transições por tipo (`04-workflows`), com guarda; mapeador declarativo (ADR 0016) com as predefinições Alertmanager e Grafana e as cargas maliciosas de CTRL-010 a CTRL-012; série e paralelo de aprovação; sequência e paralelismo de tarefas; `proximaTentativa` com aleatório injetado; serializador nunca devolve campo de nota privada (teste de propriedade: objeto com qualquer campo extra marcado `privado` não aparece na saída) | Transição proibida devolve erro de domínio, não exceção genérica | MVP |

**Fixtures compartilhadas.** `tests/fixtures/sla-casos.json` (entrada: calendário, início, minutos, eventos; saída: prazo e marcos em UTC) e `tests/fixtures/prioridade-casos.json` são lidas pelo Vitest contra a porta TypeScript e pelo teste de integração contra as funções SQL (SD-111 de `filas-jobs-e-sla.md`). Divergência entre as duas reprova o pull request (SD-184).

**Testes de propriedade** (biblioteca a conferir antes de instalar, por exemplo `fast-check`): para qualquer calendário válido, `minutosUteisEntre(a, somarMinutosUteis(a, m)) = m`; somar em duas etapas é igual a somar de uma vez; o prazo nunca cai em feriado nem fora do expediente.

**Aceite.** **Dado** a fixture "RN-314" com início em 2026-12-07T13:00:00Z, meta de 480 minutos, pausa em 2026-12-07T17:00:00Z e retomada em 2026-12-08T12:30:00Z no "Expediente padrão", **Quando** roda `npm test`, **Então** a porta TypeScript devolve prazo 2026-12-08T16:30:00Z e, no `npm run test:integration`, `privado.somar_minutos_uteis` devolve o mesmo valor.

## 3. Integração com o Supabase local (SD-155 a SD-158)

| ID | Tema | Como | Fase |
| --- | --- | --- | --- |
| SD-155 | Ambiente | `npx supabase start` e `npm run db:reset:local` antes da suíte; seed `--referencia` e `--exemplos`; cada teste roda numa transação desfeita no fim quando possível, ou em dados com prefixo próprio apagados no `afterAll`. Nunca banco de produção nem de demonstração | MVP |
| SD-156 | Server Actions e Route Handlers | Chamados como funções com sessão simulada de cada papel (cliente Supabase autenticado com usuário de teste); conferem resposta, linha gravada, auditoria, `eventos_atividade` e 404 para registro sem acesso (RNF-027) | MVP |
| SD-157 | Jobs e filas | `privado.avaliar_slas` com relógio fictício (`momento` injetado), `fechamento_automatico`, despacho com provedor simulado (`ProvedorEmail` falso que grava em memória; servidor HTTP local para Slack, Teams e webhook), reserva concorrente (duas conexões chamando a reserva de SD-109 ao mesmo tempo: nenhuma linha repetida), nova tentativa com 503, dead-letter, desativação depois de 20 falhas (RN-597), reentrega do mesmo `executionId` (nada repetido), agrupamento de RN-599, fila de entrada com 600 entradas | MVP |
| SD-158 | Papel `feedsm_integracao` e pooler | O teste do papel com `set_config('feedsm.origem_id', ..., true)` roda no local; a prova com o pooler em modo transação (P-021, ADR 0008) roda no projeto de preview, porque o comportamento do pooler local é **a verificar** | MVP |

## 4. RLS por tabela e por papel (SD-159 a SD-162)

Meta: **100% das tabelas** do schema `public` com teste de RLS (RNF-103), cada uma com pelo menos um caso positivo e um negativo por papel aplicável.

### SD-159. Duas formas de testar, as duas obrigatórias

| Forma | Como | Pega o quê |
| --- | --- | --- |
| SQL com troca de papel | Dentro de uma transação: `set local role authenticated; select set_config('request.jwt.claims', '{"sub":"<uuid do usuário>","role":"authenticated"}', true);` e então `select`, `insert`, `update`, `delete` na tabela; `rollback` no fim. Para visitante: `set local role anon`. Para integração: conexão com o papel `feedsm_integracao` e `set_config('feedsm.origem_id', ...)`. A ferramenta pode ser pgTAP com `npx supabase test db` (**a verificar** na versão do CLI) ou Vitest com o driver `postgres` | A política em si, rápido, por tabela |
| REST com a publishable key | `curl` ou `fetch` na API REST do Supabase com o token de cada usuário de teste (CT-SEC-031 e CT-SEC-032 da skill) | O caminho real que um atacante usa, inclusive grants |

### SD-160. Papéis e sujeitos de teste

| Sujeito | Usuário de teste (seed `--exemplos`) |
| --- | --- |
| Visitante anônimo | sem sessão |
| Solicitante | `usuario.a@example.com` (Marina Costa) |
| Outro solicitante | `usuario.b@example.com` (João Pereira) |
| Beneficiário de RITM de outra pessoa | `beneficiario@example.com` (Ana Ribeiro) |
| Agente do grupo atribuído | `agente.n1@example.com` (Lucas Ferreira, Service Desk N1) |
| Agente de outro grupo | `agente.infra@example.com` (Carlos Mendes, Infraestrutura) |
| Agente de grupo com item sensível | `agente.rh@example.com` (grupo Gente e Gestão) |
| Coordenador | `coordenador@example.com` (Rafael Souza) |
| Gestor de mudanças | `gestor.mudancas@example.com` (Juliana Prates) |
| Administrador | `admin@example.com` |
| Auditor | `auditor@example.com` |
| Usuário desativado | `desativado@example.com` |
| Integração com escopo | origem "Alertmanager produção" com `incidentes:escrever` |
| Integração sem escopo ou de outra origem | origem "Grafana teste" |

Senha única de teste em `QA_SENHA_DE_TESTE` (nunca em produção, `assets/agents/qa.md`).

### SD-161. Casos obrigatórios (RNF-103 e `controles-e-lgpd.md` seção 9)

| Caso | Esperado |
| --- | --- |
| Item sensível (RF-007) | Agente fora do grupo restrito não lê `itens_requisicao` nem `respostas_sensiveis` do RITM; administrador também não lê `respostas_sensiveis` sem o caminho de revelação auditado |
| SCTASK sem os outros itens (RF-062, P-031) | Agente de Infraestrutura lê a SCTASK0002047 e o RITM0001311, não lê o RITM0001312 da mesma REQ0001024 |
| Nota privada (RF-182) | Solicitante e beneficiário recebem zero linhas de `notas_privadas` em `select`, inclusive com filtro por `tarefa_id` do próprio registro |
| Solicitante e beneficiário | Leem o próprio registro; não leem o de outro solicitante (404 na tela e `[]` na REST) |
| Visitante anônimo | Lê só item e artigo publicados no portal público (P-007); não lê nada de `tarefas` |
| Auditor | Lê, não altera nada (`update` e `delete` dão zero linhas ou erro) |
| Auditoria | `update` e `delete` em `auditoria` falham para todos os papéis (RNF-053) |
| Tabelas só de servidor | `eventos_limite`, `execucoes_job`, `entregas_recebidas`, `lembretes_enviados`, `fila_envios`, `chaves_idempotencia`: `authenticated` e `anon` recebem erro de permissão ou zero linhas |
| Integração | Sem escopo `notas_privadas:ler`, a origem não lê `notas_privadas`; origem B não altera INC criado pela origem A fora dos grupos alcançados |
| Realtime | Assinatura de tópico privado de outro grupo é recusada (ADR 0015) |
| Storage | Usuário A não lista, não baixa e não grava em `tarefas/<id de B>/` |

### SD-162. Cobertura verificada por máquina

Um teste lê `pg_tables where schemaname = 'public'` (sem as partições de `auditoria`, que herdam a política da tabela pai) e compara com o manifesto `tests/rls/cobertura.json` (tabela, papéis testados, arquivo do teste). Tabela nova sem entrada no manifesto reprova a CI. Outro teste reprova se alguma tabela tiver `rowsecurity = false` (RNF-026).

**Aceite.** **Dado** uma migração nova que cria a tabela `visoes_compartilhadas` com RLS ligada, **Quando** o pull request chega sem entrada em `tests/rls/cobertura.json`, **Então** a CI falha com "Tabela public.visoes_compartilhadas sem teste de RLS" e o merge fica bloqueado.

## 5. Isolamento de notas privadas em todos os canais (SD-163 e SD-164)

Cada release roda a suíte inteira (ADR 0006, RNF-039). O registro de teste INC0004600 tem uma nota privada com o marcador `MARCADOR-PRIVADO-7f3a` no corpo e um anexo interno chamado `anexo-privado-7f3a.pdf`. O teste procura o marcador (e o nome do anexo) em toda saída visível a quem não é atendente com acesso.

### SD-163. Um caso por canal

| Canal | Como o teste observa a saída | Quem não pode ver | Nível |
| --- | --- | --- | --- |
| Tela do registro (portal e console) | Playwright lê o HTML renderizado e o payload RSC da página | Solicitante, beneficiário, agente de outro grupo | E2E |
| API REST pública `/api/v1/` | Chamada com chave sem `notas_privadas:ler` | Integração sem escopo | Integração |
| API REST do Supabase | `GET /rest/v1/notas_privadas` com token do solicitante | Solicitante | RLS |
| E-mail | `ProvedorEmail` falso captura assunto, texto e HTML de toda mensagem gerada | Solicitante, beneficiário e qualquer destinatário | Integração |
| Slack | Servidor HTTP local captura o corpo enviado, inclusive para canal de grupo de agentes (RN-580: só "Nova nota privada em INC0004600" com link) | Todos os canais | Integração |
| Teams | Idem, para a URL do Workflows | Todos | Integração |
| Webhook de saída | Receptor local captura o corpo; não existe evento de nota privada | Todo receptor | Integração |
| Exportação CSV e exportação do titular (P-028) | Arquivo gerado lido pelo teste | Solicitante; titular sem complemento manual | Integração |
| Busca | `buscar_registros('MARCADOR-PRIVADO-7f3a')` como solicitante devolve vazio; como agente do grupo, devolve com trecho marcado "Nota privada" | Solicitante, agente de outro grupo | Integração |
| Feed e `notificacoes_app` | Feed do solicitante e caixa de notificações sem o marcador; `eventos_atividade.resumo` sem o corpo | Solicitante, beneficiário | Integração e E2E |
| Realtime | Cliente assinado no tópico do grupo recebe só tipo, id e versão; o marcador nunca aparece no payload (ADR 0015) | Todos, inclusive atendentes | Integração |
| Logs e auditoria | Logs estruturados do teste e linhas de `auditoria` sem o corpo da nota (RNF-085, colunas omitidas pelo gatilho) | Todos | Integração |

### SD-164. Versão adversarial da segurança

A segurança tenta, sem ler o código do desenvolvedor: forçar `?campos=corpo` na API, filtrar por `tarefa_id` via REST do Supabase, responder por e-mail citando a nota, abrir a exportação com parâmetros alterados, assinar tópico Realtime de outro grupo e usar o `ts_headline` da busca para vazar trecho. Cada achado vira `DEF-nnn` e depois `CT-REG-nnn`.

**Aceite.** **Dado** o INC0004600 com a nota privada `MARCADOR-PRIVADO-7f3a` e uma nota pública posterior, **Quando** a suíte de isolamento roda, **Então** o marcador aparece apenas na tela do agente do grupo atribuído e na busca dele, e os 12 canais da tabela registram zero ocorrência para os demais sujeitos.

## 6. Ponta a ponta com Playwright (SD-165 a SD-167)

### SD-165. Fluxos críticos

As jornadas J-01 a J-05 (RNF-104) ficam cobertas pelos processos PA-01 a PA-09:

| E2E | Processo | Jornada | Papéis em cena | Asserções principais |
| --- | --- | --- | --- | --- |
| `pa01-carrinho-erp` | PA-01 Acesso ao ERP para três pessoas pelo carrinho | J-01 | Carla (solicitante), aprovador, agentes de SCTASK | REQ com 3 RITM e beneficiários distintos; aprovação; SCTASK por grupo; agente da SCTASK não vê os outros RITM; estado derivado da REQ vira `concluida` |
| `pa02-incidente-email` | PA-02 Incidente aberto por e-mail | J-02 | Remetente, agente | Entrada simulada pelo adaptador de e-mail cria INC; resposta com `In-Reply-To` vira nota pública; resposta automática descartada |
| `pa03-p1-alertmanager` | PA-03 Incidente grave P1 a partir do Alertmanager | J-02 | Integração, agente, coordenador | 202 rápido; um INC para o fingerprint repetido; notificação P1 imediata; auto-resolução sem intervenção humana |
| `pa04-problema-erro-conhecido` | PA-04 Problema até erro conhecido e mudança | J-02 | Agente, gestor de mudanças | Vínculo de vários INC ao PRB; artigo de erro conhecido; CHG `resolve` PRB |
| `pa05-mudanca-normal-cab` | PA-05 Mudança normal com CAB | J-03 | Juliana (gestora), CAB | Aprovação em série; conflito no calendário de mudanças; janela agendada |
| `pa06-mudanca-padrao` | PA-06 Mudança padrão | J-03 | Agente | Modelo pré-aprovado vai a `agendada` sem CAB |
| `pa07-mudanca-emergencial` | PA-07 Mudança emergencial | J-03 | Agente, gestor | Aprovação reduzida; revisão obrigatória |
| `pa08-conector-monitoramento` | PA-08 Configuração de conector de monitoramento | J-04 | Marcos (administrador) | Origem criada; token exibido uma vez; mapeamento recusa caminho proibido; teste de entrega |
| `pa09-modo-demonstracao` | PA-09 Apresentação com o modo demonstração | J-05 | Operador | Carga do lote só com `FEEDSM_PERMITE_DEMO=true`; reset limpa as mudanças do dia; faixa de demonstração visível |

Mais a suíte de fumaça (CT-SMK) e um teste de tempo real com dois navegadores (RNF-009: evento visível em até 5 s no p95).

### SD-166. Navegadores e larguras

Pull request: Chromium em 1280 px. Noturno e release: Chromium, Firefox e WebKit (RNF-098), com o portal em 360 px (RNF-071) e o console em 768 e 1024 px (RNF-072). Testes visuais nas cinco larguras de RNF-070 só para as telas principais.

### SD-167. Tempo e jobs no E2E

O E2E não espera o Schedule: dispara o job pela rota interna de teste disponível só no build de teste (variável `FEEDSM_MODO_TESTE`, recusada por `lib/env.ts` quando `VERCEL_ENV=production`) ou por `vercel schedules invoke tique --local`. O relógio do SLA é avançado chamando `avaliar_slas` com `momento` injetado, nunca alterando o relógio do sistema.

## 7. Carga (SD-168 a SD-170)

### SD-168. Ambiente

Projeto Supabase descartável com o compute do porte em teste (Small para D-003 médio, Medium para o grande e para 3 vezes), Vercel Pro com deploy de preview em `gru1`, base gerada por SQL (`generate_series` com a fábrica de SD-180). Nunca produção, nunca a demonstração. Custo do compute por hora fica no plano de teste (`limites-e-custos.md` 2.2). Os provedores externos são substituídos por servidores simulados.

### SD-169. Cenários e metas

| Cenário | Carga | Meta |
| --- | --- | --- |
| C1 Porte D-003 | 100 usuários simultâneos (70% solicitantes no portal, 30% agentes no console), base de 200 mil registros e 1 milhão de notas | RNF-001 (p95 até 800 ms, p99 até 1,5 s), RNF-002 (p95 até 600 ms), RNF-003 (leitura p95 até 400 ms, gravação p95 até 700 ms, carrinho com 3 itens p95 até 1,5 s); taxa de erro abaixo de 0,5% |
| C2 Três vezes D-003 (RNF-093) | 300 simultâneos, 600 mil registros | Mesmas metas; nenhum esgotamento do pooler (RNF-094) |
| C3 Busca | 30 buscas por segundo com termos frequentes e raros, com e sem acento | RNF-004: p95 até 1 s |
| C4 Tempestade de alertas | 600 alertas por minuto numa origem por 10 min | RNF-013: 202 p95 até 300 ms; registro em até 30 s no p95; nenhuma entrada pendente 2 min depois |
| C5 Tempo real | 300 clientes conectados no kanban e no feed | RNF-009 e RNF-095: entrega em até 5 s no p95; pico de conexões dentro da cota do plano |
| C6 Fila de saída | 5 mil eventos em 10 min (fechamento em massa) | RNF-012 e RNF-011: atraso do despacho e dos marcos de SLA no p95 |

### SD-170. Quando roda e critério

Antes do primeiro release de produção (obrigatório por RNF-093) e a cada release que mexe em consulta de fila, busca, RLS ou filas. Reprovação em qualquer meta bloqueia o release até correção ou risco aceito por escrito pelo Product Owner. O relatório guarda os números brutos (p50, p95, p99, erros, conexões, CPU do banco) e o `EXPLAIN ANALYZE` das cinco consultas mais lentas (RNF-096).

## 8. Acessibilidade e Core Web Vitals (SD-171 a SD-173)

| ID | Tema | Como | Meta | Fase |
| --- | --- | --- | --- | --- |
| SD-171 | Automatizado | Varredura axe em cada tela visitada pelo E2E, com regras WCAG 2.2 A e AA; `lighthouse_audit` do Chrome DevTools MCP (acessibilidade, não desempenho) nas telas principais | Zero violação AA (RNF-058); exceção só com `DEF-nnn` aberto | MVP |
| SD-172 | Manual | Roteiro só com teclado nas jornadas J-01 a J-05 (RNF-059), inclusive kanban, calendário de mudanças e editor de formulário; leitor de tela NVDA no Windows e VoiceOver no macOS e iOS em J-01 a J-03 (RNF-064); zoom de 200% e reflow em 320 px (RNF-068); preferência de movimento reduzido (RNF-065). Casos `CT-UI-nnn` no roteiro | Jornadas concluídas sem ajuda visual | MVP |
| SD-173 | Desempenho percebido | LCP e CLS em laboratório no preview, em modo celular, com `performance_start_trace` do Chrome DevTools MCP (indicador, não percentil 75); peso do JavaScript inicial na CI (RNF-008: portal até 170 KB, console até 300 KB); INP e percentil 75 só depois do deploy, pelo Speed Insights (RNF-005 a RNF-007) | LCP até 2,5 s e CLS até 0,1 em laboratório; fora do limite é defeito com caso de teste (`interface-usavel-e-acessivel.md` seção 5) | MVP |

## 9. Segurança (SD-174 a SD-176)

| ID | Item | Quando | Critério |
| --- | --- | --- | --- |
| SD-174 | Scanners da skill copiados para `scripts/scan/`: `scan-secrets.sh`, `scan-sql-injection.sh`, `scan-linguagem.sh`, `scan-doc-sync.sh` | Hook de pre-commit e todo push na CI (RNF-108) | Limpos |
| SD-175 | `npm audit --omit=dev` e Dependabot (npm e GitHub Actions, semanal) | Todo pull request e antes de cada release | Nenhuma vulnerabilidade crítica ou alta em release (RNF-041) |
| SD-176 | `security-audit` da Cloudflare (`cloudflare/security-audit-skill`, obrigatório em N3) e SkillSpector nas skills de terceiros; testes por controle da seção 9 de `controles-e-lgpd.md` (RLS por papel, IDOR, chave de API, webhook com HMAC e timestamp, Slack, injeção por integração, e-mail spoofing e loop, anexo, SSRF, enumeração, portal público, admin, auditoria, CSRF, cabeçalhos, modo demo, erro genérico); limite de taxa por rota (CTRL-009) com rajada acima do limite | Fase 4 em modo de orientação no diff; auditoria completa antes do primeiro release e a cada mudança de autenticação, autorização, RLS, webhook ou integração (RNF-042) | Relatório de segurança gravado no release; nenhum achado alto aberto sem risco aceito; teste de intrusão externo antes do primeiro cliente pagante (RNF-044, Fase 2) |

## 10. Migrações (SD-177 a SD-179)

| ID | Item | Como |
| --- | --- | --- |
| SD-177 | Casos CT-MIG-001 a CT-MIG-009 e CT-MIG-011 da skill (`migracoes-e-rollback.md` seção 6) | Banco vazio, banco com dados (dump restaurado em projeto descartável), nada pendente, falha no meio, arquivo aplicado não editado, backup existe, preview isolado, restauração ensaiada (trimestral, RNF-084) |
| SD-178 | Compatibilidade com a versão anterior do código (RNF-022, R10) | Job de CI `compat-anterior`: aplica as migrações do ramo num banco local, faz checkout da tag do release anterior em outra pasta e roda a fumaça e a suíte de integração dessa tag contra o banco migrado. Falha reprova o pull request. Vale para as três etapas de expandir, migrar e contrair: a contração só passa quando a tag anterior já não usa o que sai |
| SD-179 | Jobs do `pg_cron` e funções SQL de SLA | A migração que cria ou altera `cron.schedule` tem teste que confere `cron.job` (nome, expressão, comando) depois de `db:reset:local`; mudança na assinatura de função chamada pelo tique segue expandir e contrair (função nova, código passa a chamar a nova, a antiga sai no release seguinte) |

**Aceite.** **Dado** o release 0.4.0 que acrescenta `relogios_sla.proximo_marco_em` (expandir), **Quando** o job `compat-anterior` roda a suíte da tag 0.3.2 contra o banco migrado, **Então** a fumaça e a integração da 0.3.2 passam e o pull request pode seguir.

## 11. Dados de teste e fábrica (SD-180 a SD-182)

| ID | Item | Detalhe |
| --- | --- | --- |
| SD-180 | Fábrica em `tests/fabrica/` | Construtores TypeScript com padrão válido e sobrescrita por campo: `fabricarIncidente({ prioridade: 'P1' })`, `fabricarRitm({ itemSensivel: true })`, `fabricarCalendario({ feriados: ['2027-01-25'] })`. Gravam pelo caminho real (Server Action ou função SQL), nunca por `insert` que pula gatilho, salvo nos testes de RLS que precisam de linha pronta. Nomes brasileiros fictícios e e-mails `@example.com` |
| SD-181 | Seeds | `npm run db:seed -- --referencia` (P-025, idempotente, permitido em produção), `npm run db:seed:exemplos` (usuários de SD-160 e registros de exemplo; recusado quando `VERCEL_ENV=production`), base de carga por script SQL com `generate_series` (SD-168). O lote de demonstração (ADR 0010) é reutilizado pelo E2E de PA-09 |
| SD-182 | Proibições | Nenhum dado real em teste, preview ou carga (R-005); nenhum teste lê produção; dump de produção só entra no CT-MIG-002 em projeto descartável apagado no mesmo dia (RB-03) |

## 12. CI (SD-183 a SD-186)

Plataforma: GitHub Actions no repositório upstream (ADR 0018); executores com Docker para `npx supabase start`. Vercel CI é alternativa a avaliar (skill `vercel:vercel-ci`), sem decisão nesta fase.

| ID | Evento | O que roda | Tempo alvo |
| --- | --- | --- | --- |
| SD-183 | Todo push em qualquer ramo | Lint, `tsc --noEmit`, unitários com cobertura (limites de RNF-102), scanners (SD-174), build com orçamento de JavaScript (RNF-008), procura de texto literal em componentes (RNF-075) | Até 6 min |
| SD-184 | Pull request para `main` | Tudo de SD-183, mais: `db:reset:local`, contrato SQL e TypeScript, integração, RLS com cobertura (SD-162), isolamento de nota privada, `compat-anterior` (SD-178), E2E em Chromium com axe, `npm audit --omit=dev` | Até 20 min (jobs paralelos) |
| SD-185 | Noturno no `main` | E2E em Chromium, Firefox e WebKit nas larguras de SD-166, teste de tempo real com dois navegadores, cenário C3 reduzido de busca contra base de 50 mil registros | Até 45 min |
| SD-186 | Candidato a release | Carga C1 a C6 quando aplicável (SD-170), `security-audit` completo, roteiro do Cowork no preview, LCP e CLS em laboratório, CT-MIG-002 e CT-MIG-007 | 1 a 2 dias |

Falha intermitente (teste instável) não é ignorada: vai para quarentena marcada com `DEF-nnn` e prazo de 5 dias úteis; teste em quarentena não conta para os critérios de saída.

## 13. Roteiro para o Claude Cowork (SD-187 a SD-189)

| ID | Item | Detalhe |
| --- | --- | --- |
| SD-187 | Arquivo e estrutura | `qa/roteiro-de-testes.md` a partir do modelo da skill (`roteiro-de-testes.template.md`): contexto, matriz de rastreabilidade, fumaça (CT-SMK), funcional por módulo (CT), integração (CT-INT, CT-BOOT, CT-MIG), segurança (CT-SEC, CT-LGPD), interface e acessibilidade (CT-UI), regressão (CT-REG), registro de execução e defeitos (DEF). Um caso por critério de aceite das specs |
| SD-188 | Execução | No preview publicado pelo release com o sim do Product Owner, ou no build local com Supabase local; as dez regras de execução da skill no cabeçalho (não consertar durante o teste, bloqueado não é falha, console e rede contam). Casos que exigem terminal (marcados 🖥) incluem: disparar `vercel schedules invoke tique` no preview, consultar `execucoes_job`, conferir `fila_envios` depois de uma nota pública |
| SD-189 | Casos específicos do FeedSM | SLA com relógio avançado pela rota de teste (SD-167); isolamento de nota privada pela tela, e-mail capturado e Slack de teste; portal público com JavaScript desligado (RNF-100); modo demonstração ligado e desligado; webhook de entrada com assinatura inválida e repetida; acessibilidade só com teclado |

## 14. Quem escreve cada tipo (SD-190)

| Tipo | Escreve | Revisa ou confere | Não pode |
| --- | --- | --- | --- |
| Unitário e fixtures de domínio | Desenvolvedor (`tests/unit/`) | Revisor de código; QA confere as fixtures contra as RN | QA não edita `tests/unit/` |
| Integração, RLS, isolamento, E2E, carga, roteiro | QA (`tests/integration/`, `tests/rls/`, `tests/e2e/`, `qa/`) | Segurança lê RLS e isolamento; líder consolida | QA não edita `app/`, `lib/`, migrações: teste que só passa mudando código é defeito |
| Adversarial e auditoria | Segurança | Revisor humano (Product Owner, R-004) | Segurança não corrige código |
| Acessibilidade manual e revisão de tela | Designer de UX define; QA executa CT-UI | Líder | Não se aplica |
| Metas de carga | Arquiteta | QA executa | Não se aplica |

## 15. Critérios de saída por release (SD-191 a SD-193)

### SD-191. Bloqueiam o release

- Todos os testes de SD-183 e SD-184 passando no commit do release, sem teste em quarentena nos módulos alterados.
- 100% das tabelas com teste de RLS e nenhuma tabela com RLS desligada (RNF-026, RNF-103).
- Suíte de isolamento de nota privada com zero ocorrência nos 12 canais (RNF-039).
- Cobertura de linhas: domínio de pelo menos 85% e projeto de pelo menos 70% (RNF-102).
- `compat-anterior` passando (RNF-022).
- Zero violação AA nas telas do release (RNF-058).
- `npm audit --omit=dev` sem crítica ou alta; scanners limpos; relatório de segurança gravado (RNF-041, RNF-042).
- Nenhum `DEF-nnn` de severidade alta ou crítica aberto.
- Roteiro do Cowork executado no preview com registro de execução preenchido (R11).

### SD-192. Bloqueiam só o primeiro release de produção

- Carga C1 a C6 dentro das metas (RNF-093).
- Ensaio de restauração com tempo medido (RNF-084).
- Checklist de go-live de `controles-e-lgpd.md` completo, inclusive antivírus ativo ou risco aceito (ADR 0022).

### SD-193. Não bloqueiam, mas entram no relatório

INP e percentil 75 de Core Web Vitals (só depois do deploy), achados médios e baixos de segurança com prazo, testes noturnos instáveis com `DEF-nnn`.

**Aceite.** **Dado** o candidato 0.6.0 com um `DEF-212` de severidade alta aberto ("agente de outro grupo vê título de SCTASK na busca"), **Quando** o release apresenta o pacote ao Product Owner, **Então** o portão de push não é atravessado e o relatório lista o DEF como bloqueio.

## 16. Cobertura mínima onde faz sentido (SD-194)

| Alvo | Meta | Como se mede |
| --- | --- | --- |
| Tabelas com teste de RLS | 100% | Manifesto de SD-162 |
| Canais de saída com teste de isolamento | 100% (12 de 12) | Tabela de SD-163 |
| Critérios de aceite das specs com caso no roteiro | 100% | Matriz de rastreabilidade do roteiro |
| Regras com exemplo numérico (RN-300 a RN-333, RN-596) com caso unitário | 100% | Fixture referencia o ID da regra |
| Linhas no domínio | 85% | Relatório do Vitest |
| Linhas no projeto | 70% | Relatório do Vitest |
| Rotas com teste de acesso negado por papel | 100% das páginas, Route Handlers e Server Actions | Inventário de rotas da skill (varredura de estranho, `roteiro-de-testes-cowork.md` seção 6.4) |
| Jobs da tabela de `filas-jobs-e-sla.md` seção 9 com teste de idempotência | 100% | Um teste por job: duas execuções seguidas, efeito único |

Cobertura de linhas na interface não tem meta própria: a interface é coberta pelo E2E e pela acessibilidade. Percentual não substitui caso de borda.

## 17. O que roda em cada momento (SD-195 a SD-197)

Aprovado pelo Product Owner depois da 0.25.0: a regressão do banco já passava de 150 provas, cada uma um ensaio inteiro (60 a 100 s), e rodá-la toda em série a cada entrega custava horas sem achar nada que o recorte não achasse.

| ID | Momento | O que roda | Comando |
| --- | --- | --- | --- |
| SD-195 | Cada entrega | Lint, tipos, unitários com a cobertura por camada, ensaio do banco, as provas novas ou ligadas ao que mudou e o e2e só da área | `npm run teste:entrega`; `PROVAS_DESDE=<commit> npm run db:ensaio:regressao`; `E2E_SO_<ÁREA>=1 npm run test:e2e` |
| SD-196 | Ponto de controle (a cada duas ou três integrações) | E2e completo e regressão completa | `npm run teste:ponto-de-controle` |
| SD-197 | Antes do release | Tudo: entrega, ponto de controle, build, scanners e audit, além dos critérios de SD-191 | os dois comandos acima e os de SD-183 |

**O trade-off.** Entre dois pontos de controle, um defeito fora do recorte fica sem ser visto: o custo é procurá-lo em duas ou três integrações, não em uma. O ensaio completo do banco continua em toda entrega (o recorte é só das provas de regressão, que conferem se os testes ainda pegam o furo, e das telas de outras áreas). `PROVAS_DESDE` é uma heurística: escolhe as provas pelas migrações que elas tocam, pelas funções que uma migração nova recria e pelos arquivos de ensaio das verificações que elas esperam; no script das provas, escolhe as provas novas ou mudadas; mudança na máquina do ensaio, nas fixtures, numa migração que nenhuma prova cita ou no código comum às provas (função de apoio ou linha solta) roda tudo. O que ela deixar passar, o ponto de controle pega. A CI continua rodando a regressão inteira.

**Regressão em paralelo.** Cada prova é um processo com o próprio Postgres e a própria pasta (`PARALELO`, padrão min(4, núcleos/2)). As verificações de desempenho ATD10a e ATD10b comparam, pela mediana das voltas, a fila e o resumo com a calibração medida antes e depois na mesma volta; ainda dependem de tempo de relógio.

**Tempos medidos** (4 núcleos, máquina livre, 2026-12-22, 186 provas e 2857 verificações): ensaio do banco 44 s; `teste:entrega` 75 s; e2e de uma área (aprovações) 32 s; e2e completo 11 min (664 s); regressão completa com 4 processos 34 min (2042 s); ponto de controle 45 min. Antes, a regressão em série levava cerca de 2 h 40 min (estimativa: 8 provas em 406 s; com a máquina nova, as mesmas 8 saem em 383 s com um processo, 187 s com dois e 90 s com quatro).

**Cobertura por camada** (`vitest.config.ts`, `npm run test:cobertura`): 100% em `lib/dominio/**` e em `lib/seguranca/**`, `lib/sessao.ts`, `lib/cifragem.ts`, `lib/env.ts` e `lib/rotas.ts`; no resto de `lib/` (`casos-de-uso`, `dados`, `http`, `integracoes`, `observabilidade`, `supabase`), o piso é 90% de linhas, 87% de ramos, 85% de funções e 90% de instruções; em `scripts/` e `proxy.ts`, 82%, 87%, 68% e 80% (medidos na 0.27.0, arredondados para baixo). `app/` e `components/` aparecem no relatório, mas não têm piso: o piso único da adoção, que somava as telas, caía a cada leva de telas nova, que o e2e da área prova. A interface segue coberta pelo e2e. Estes pisos substituem, na prática de hoje, as metas de linha de SD-194, que ficam como mínimo do release.

## 18. Itens a verificar

| Item | Onde conferir |
| --- | --- |
| `npx supabase test db` e pgTAP na versão do CLI | https://supabase.com/docs/guides/database/testing |
| Pooler em modo transação no Supabase local | https://supabase.com/docs/guides/local-development |
| Pacotes `@axe-core/playwright`, `fast-check`, `k6` (nome, versão, mantenedor) antes de instalar | `npm view` e repositório oficial de cada um (R12) |
| `vercel schedules invoke --local` na versão do CLI em uso | https://vercel.com/docs/schedules |
