# Observabilidade e operação

Este documento define como uma instalação do FeedSM é observada e operada: o formato dos logs e o que nunca entra neles, a correlação por identificador de requisição, as métricas (inclusive Vercel Custom Metrics para resultado e latência das operações críticas), os alertas e o caminho por onde chegam, a verificação de saúde `/api/saude`, o painel do operador que acompanha várias instalações sem misturar dados, o rastreamento opcional com OpenTelemetry, a auditoria de operações administrativas e a ligação com os runbooks de [operacao-e-runbooks.md](../08-processos/operacao-e-runbooks.md). Atende RNF-085 a RNF-092 e CTRL-031 e CTRL-032. Itens usam a faixa `SD-080` a `SD-099`; cada um leva a marca MVP, Fase 2 ou Fase 3. Arquitetura geral: [visao-de-arquitetura.md](visao-de-arquitetura.md). Jobs e filas: [filas-jobs-e-sla.md](filas-jobs-e-sla.md) (ADR 0020).

Atualizado em 2026-12-05, Fase 2.

## 1. Logs estruturados

### SD-080: formato e campos (MVP)

Um evento por linha, JSON, escrito por `lib/observabilidade/log.ts` em `stdout` ou `stderr` (a Vercel coleta a saída das funções como log de runtime). Nenhum `console.log` solto no código de produção: o lint proíbe fora de `lib/observabilidade`.

| Campo | Tipo | Exemplo | Obrigatório |
| --- | --- | --- | --- |
| `ts` | ISO 8601 UTC | `2026-12-05T13:42:07.118Z` | Sim |
| `nivel` | `debug`, `info`, `aviso`, `erro` | `info` | Sim |
| `evento` | Nome estável, `modulo.acao` | `registro.estado_alterado` | Sim |
| `instalacao` | `FEEDSM_INSTALACAO_SLUG` | `metalpar` | Sim |
| `versao` | Versão SemVer do `package.json` e SHA curto | `1.2.0+a1b2c3d` | Sim |
| `id_correlacao` | UUID (SD-081) | `0b9e6c1e-...` | Sim |
| `rota` | Modelo da rota, nunca a URL com valores | `/incidentes/[numero]` | Sim em requisição |
| `metodo`, `status`, `duracao_ms` | HTTP | `POST`, `200`, `184` | Sim em requisição |
| `ator_tipo` | `usuario`, `integracao`, `sistema`, `anonimo` | `usuario` | Sim |
| `usuario_id` | UUID do perfil, nunca nome nem e-mail | `5b1e...` | Quando houver |
| `origem_id` | Id de `origens_integracao` | `12` | Quando houver |
| `tarefa_id` | Id interno do registro | `48211` | Quando houver |
| `job`, `execucao_id` | Job e linha de `execucoes_job` | `sla`, `9131` | Em job |
| `codigo_erro` | Código de `ErroDeDominio` ou de dependência | `conflito_de_versao` | Em erro |
| `pilha` | Pilha da exceção | Só em `erro`, só no servidor | Em defeito |

O número legível do registro (`INC0004512`) pode aparecer no campo `tarefa_numero` só em nível `aviso` e `erro`, para o operador achar o caso; o título nunca.

### SD-081: correlação de ponta a ponta (MVP no app; Fase 2 até a saída)

- O `proxy.ts` aceita `x-feedsm-correlacao` de entrada só se for UUID válido; senão gera um. O valor vai no cabeçalho da requisição para as páginas, ações e rotas, e volta no cabeçalho da resposta.
- Toda linha de outbox (`fila_envios`, `entregas_webhook`) e de `eventos_recebidos` guarda o `id_correlacao` de quem a criou (coluna a acrescentar ao modelo de dados, nova premissa no relatório); o job que a processa registra o próprio `id_correlacao` e o de origem (`id_correlacao_origem`). Assim um alerta do Alertmanager é seguido até o e-mail enviado e o webhook de saída (RNF-092).
- O `id_correlacao` vai para a auditoria e para `acessos_dado_pessoal` (CTRL-030).
- A página de erro mostra os 8 primeiros caracteres para o suporte (SD-011).
- O `requestId` que a Vercel atribui fica nos metadados do próprio log de runtime e da métrica; o FeedSM não depende dele para correlação fora da Vercel.

### SD-082: o que nunca entra em log (MVP)

| Proibido | Motivo |
| --- | --- |
| Senha, token, chave de API, segredo HMAC, cabeçalho `Authorization`, cookie, `X-Slack-Signature`, URL do Workflows do Teams, URL assinada do Storage | Segredo (CTRL-031, skill R1) |
| Corpo de requisição de login, de formulário de item de catálogo, de nota, de e-mail recebido, de payload de webhook | Dado pessoal e conteúdo de nota privada (R-001) |
| Nome, e-mail, telefone, CPF, cargo | Dado pessoal; quando inevitável num erro de entrega, e-mail mascarado `ma***@acme.com.br` |
| Título e descrição de registro, texto de nota | Pode conter dado pessoal ou de infraestrutura |
| URL completa com query string | Pode trazer termo de busca com nome de pessoa |
| Mensagem bruta do Postgres com valores | Pode ecoar o dado da linha |

Verificação: teste de integração que roda as jornadas com o usuário de teste `usuario.a@example.com` e falha se o e-mail ou o título do registro aparecerem na saída de log capturada (RNF-085); revisão de segurança.

## 2. Métricas

### SD-083: Vercel Custom Metrics para resultado e latência (MVP no Pro com Observability Plus; a verificar por plano)

Fatos conferidos em https://vercel.com/docs/observability/custom-metrics (2026-12-05): `metric(name, value, attributes?)` de `@vercel/functions`; nome e atributos com menos de 64 bytes, ASCII, prefixo `vercel.` reservado; até 50 atributos por emissão e 100 métricas por invocação; metadados automáticos `deploymentId`, `requestId`, `functionRegion`; consulta pelo painel Observability, aba Query, ou `vercel metrics`; cada ponto conta como um evento de Observability, a US$ 1,20 por milhão. Segundo a skill `vercel:custom-metrics` do plugin da Vercel (não confirmado na página acima): disponível no Pro e Enterprise com Observability Plus, exige `@vercel/functions` 3.9.0 ou superior, e `metric()` é síncrono e não faz nada fora do runtime da Vercel (desenvolvimento local, Hobby sem o recurso). **A verificar:** disponibilidade no Hobby e preço base do Observability Plus em https://vercel.com/docs/plans/pro-plan.

Métricas do MVP (emitidas por `lib/observabilidade/metricas.ts`, que envolve `metric()`):

| Métrica | Valor | Atributos (valores permitidos) | Onde |
| --- | --- | --- | --- |
| `registro.criado` | 1 | `tipo` (`req`, `ritm`, `inc`, `prb`, `chg`, `tarefa`), `canal` (`portal`, `interface`, `api`, `webhook`, `email`), `resultado` (`ok`, `rejeitado`, `erro`) | Casos de uso de criação |
| `registro.criacao_ms` | duração | `tipo`, `canal` | Idem |
| `carrinho.submetido` | 1 | `resultado`, `itens` (`1`, `2-5`, `6+`) | `submeterCarrinho` |
| `envio.entregue` | 1 | `canal` (`email`, `slack`, `teams`, `webhook`), `resultado` (`entregue`, `falhou`, `suprimida`, `descartado`) | Despachante, por lote: um ponto por canal e resultado com o total do lote como valor |
| `envio.atraso_s` | segundos entre a criação na outbox e a entrega, do item mais antigo do lote | `canal` | Despachante |
| `webhook.recebido` | 1 | `origem_tipo` (`alertmanager`, `grafana`, `generico`), `resultado` (`aceito`, `auth_falha`, `limite`, `invalido`) | Rota de entrada |
| `webhook.processado` | total do lote | `resultado` (`criado`, `deduplicado`, `correlacionado`, `resolvido`, `erro`) | Consumidor |
| `email.recebido` | 1 | `resultado` (`nota`, `novo`, `quarentena`, `descartado`) | `receberEmail` |
| `slack.interacao` | 1 | `acao` (`assumir`, `aprovar`), `resultado` (`ok`, `sem_permissao`, `assinatura_invalida`, `ja_decidido`) | Rota de interações |
| `job.execucao` | 1 | `job` (nome de `execucoes_job.nome`, filas-jobs-e-sla.md SD-132: `tique`, `lembretes_aprovacao`, `expiracao_carrinho`, `retencao_lgpd`, `reset_demo`, `verificacao_cotas`), `etapa` do tique (`sla`, `fechamento`, `entradas`, `despacho`, `envios`, `entregas_presas`, `webhooks_saida`, `antivirus`, `retencao`, `contas`, `segredos`, `dados_cifrados`, `resumos_email`, `fatores`; `retencao` e `contas` entregam as filas da LGPD e dos pedidos de conta ao Auth Admin e ao Storage, specs 0008, 0011 e 0012; `webhooks_saida` entrega os webhooks de saída e `segredos` recifra o canal do Teams e os segredos dos webhooks com a chave atual, spec 0014; `dados_cifrados` recifra as respostas sensíveis com a chave de dados atual, spec 0016; `resumos_email` decide de novo os e-mails retidos por trava ocupada e junta os retidos de cada hora fechada num resumo, spec 0017; `fatores` regrava o relógio do conjunto de fatores, consolida as trocas de senha e enfileira os avisos de texto fixo, spec 0021; `fechamento` fecha os incidentes resolvidos com o prazo de confirmação vencido, spec 0024), `resultado` (`ok`, `parcial`, `erro`) | Toda função agendada, uma vez por etapa |
| `job.duracao_ms` | duração | `job`, `etapa` | Idem |
| `job.processados` | total | `job`, `etapa` | Idem |
| `sla.limiar_cruzado` | total do tick | `limiar` (`75`, `100`) | Job de SLA |

Regras: nenhum atributo com id de usuário, número de registro, e-mail, IP ou URL (cardinalidade e dado pessoal); em lote, um ponto com o total, nunca um por item; o detalhe por caso fica no log com o `id_correlacao`.

Custo estimado com os volumes de [limites-e-custos.md](limites-e-custos.md) §4.1:

| Origem dos pontos | Pequeno | Médio | Grande |
| --- | --- | --- | --- |
| Criação de registro (2 pontos por registro e tarefa) | 1.080 | 4.320 | 10.800 |
| Envios (lote por minuto: até 8 pontos por execução com envio) | cerca de 20.000 | cerca de 60.000 | cerca de 120.000 |
| Webhooks (2 por entrega) | 2.000 | 10.000 | 30.000 |
| Tique por minuto (43.200 execuções; até 9 etapas com 3 métricas cada, ou seja, até 27 pontos por execução; teto calculado com todas as etapas emitindo sempre) | até 1.166.400 | até 1.166.400 | até 1.166.400 |
| **Total por mês (teto)** | **cerca de 1,19 milhão** | **cerca de 1,24 milhão** | **cerca de 1,33 milhão** |
| **Custo dos eventos (US$ 1,20 por milhão)** | **cerca de US$ 1,43** | **cerca de US$ 1,49** | **cerca de US$ 1,59** |

Para baixar o teto, a etapa sem trabalho e sem erro não emite métrica (a mesma regra que filas-jobs-e-sla.md SD-107 usa para gravar `execucoes_job`), e a prova de vida fica no batimento (SD-086). Com essa regra, o tique cai para a ordem de 100 mil a 200 mil pontos por mês, conforme o volume.

O peso maior é o dos jobs por minuto. Se o custo base do Observability Plus pesar mais que o valor da métrica, a alternativa é o painel técnico (SD-084), que mede o mesmo pelo banco sem custo da Vercel. Em instalação sem Observability Plus, `metric()` não registra nada e nada quebra.

### SD-084: métricas pelo banco e painel técnico do administrador (MVP)

O que precisa existir em toda instalação, inclusive no Hobby e no Free, vem do próprio banco e aparece em `/administracao/saude-tecnica` (RNF-088):

| Indicador | Consulta de origem | Exibição |
| --- | --- | --- |
| Pendentes e idade do item mais antigo em `fila_envios` por canal | `estado = 'pendente'`, `min(criado_em)` | Número e "mais antigo há 3 min" |
| Falhas de envio nas últimas 24 h por canal | `estado = 'falhou'` | Número com link para a lista |
| Entregas de webhook de saída em falha e destinos desativados | `entregas_webhook`, `webhooks_saida` | Lista |
| Última execução e resultado de cada job | `execucoes_job` | "SLA: ok às 10:41:02" |
| Atraso do relógio de SLA | `now() - max(fim_em) from execucoes_job where nome = 'sla' and resultado = 'ok'` | Minutos |
| Eventos recebidos por origem e resultado nas últimas 24 h | `eventos_recebidos` | Tabela |
| Anexos em verificação há mais de 2 minutos | `anexos.verificacao = 'pendente'` | Número |
| Tamanho do banco e do Storage contra a cota do plano | Job `verificacao_cotas` (LC-13, filas-jobs-e-sla.md SD-131) | Percentual |
| Dump diário (enquanto Free) | Registro do job de dump | Data do último |

O painel lê por funções `security definer` que só devolvem contagens e datas, nunca conteúdo, liberadas a `administrador` e `auditor`.

### SD-091: desempenho percebido e erros do navegador (MVP)

Speed Insights ligado nas rotas principais para LCP, INP e CLS no percentil 75 (RNF-005 a RNF-007, RNF-090), com revisão mensal. Erros de JavaScript do navegador: `app/error.tsx` e um `reportError` que envia à rota `/api/erros-cliente` só `rota` (modelo), `versao`, `mensagem` truncada em 200 caracteres sem números e `id_correlacao`; sem dado pessoal (RNF-091). Ferramenta externa de captura de erros (Sentry ou similar) fica fora do MVP: seria um terceiro recebendo dados de cada instalação (LGPD, D-022).

## 3. Alertas

### SD-085: o que dispara, para quem, por qual canal (MVP)

Dois níveis, para reconciliar RNF-089 (limiar do contrato) com limites-e-custos §5.1 (limiar de acompanhamento): **aviso** no limiar menor, **crítico** no limiar do RNF.

| Condição | Aviso | Crítico | Para quem | Canal | Runbook |
| --- | --- | --- | --- | --- | --- |
| `/api/saude` falha ou não responde | 2 falhas seguidas | 5 min fora | Operador | Monitor externo (SD-086) | RB-10, RB-03 |
| Item mais antigo de `fila_envios` | 10 min | 15 min | Operador e administrador da instalação | Canal externo do operador; painel técnico | RB-05 |
| Tique sem execução bem-sucedida | 3 min | 5 min | Operador | Batimento externo (SD-086) | RB-04 |
| Job de SLA do `pg_cron` sem execução (`cron.job_run_details`) | Não se aplica | 3 min | Operador | Envio direto pelo tique (vigia mútuo, filas-jobs-e-sla.md SD-108) | RB-04 |
| Webhook de saída desativado por falhas (RN-597) | Não se aplica | Ao desativar | Administrador da instalação | E-mail e notificação no app | RB-06 |
| Taxa de 5xx | 1% em 5 min | 2% em 5 min | Operador | Alerta da Vercel, se o plano oferecer (a verificar em https://vercel.com/docs/observability), senão painel do operador | RB-01, RB-02 |
| Dump diário (Free) | Atraso de 2 h | Falha ou arquivo vazio | Operador | Canal externo | RB-03 |
| Pico de 401 em API ou webhook, 10 falhas de assinatura em 5 min, nova chave de API, escopo de nota privada concedido (CTRL-032) | Não se aplica | Ao ocorrer | Administrador e responsável técnico | E-mail e notificação no app | RB-13, RB-08 |
| Cota de banco, Storage, egress ou Realtime | 70% | 90% | Operador e administrador | Canal externo e painel | LC-13 |
| Gasto da Vercel | 50% e 75% do orçamento | 100% | Donos da equipe e canal do operador | Spend Management e webhook `budget.reached` (LC-12) | Não se aplica |
| Aviso de pausa do projeto Free | Ao receber | Projeto pausado | Operador | E-mail do Supabase | RB-10 |
| Versão da instalação divergente do upstream há mais de 30 dias | Não se aplica | Ao completar 30 dias | Operador | Painel do operador (RNF-113) | Documento de atualização |

Regra de redação: o alerta diz instalação, condição, valor e link para o runbook, nunca dado de registro. Exemplo: "metalpar: fila de envios com item mais antigo há 16 min (canal email). RB-05."

### SD-086: caminho de alerta que não depende da própria instalação (MVP)

Alerta de "fila parada" não pode sair pela fila parada, e alerta de "SLA parado" não pode depender do job que parou. Por isso:

| Mecanismo | Como | Detecta |
| --- | --- | --- |
| Monitor externo de disponibilidade | Serviço do operador consulta `GET /api/saude` a cada minuto (RNF-015); escolha do serviço a fazer pelo operador (fora do produto) | Instalação fora do ar, banco inacessível |
| Batimento do tique (dead man's switch) | A cada execução bem-sucedida, o tique chama `FEEDSM_PULSO_URL` (serviço de batimento do operador); a ausência de batimento por 5 min gera o alerta no serviço externo | Agendador parado, função agendada com erro, deploy sem o `schedules` |
| Vigia mútuo (filas-jobs-e-sla.md SD-108) | O tique confere a última execução do SLA no `pg_cron`; `privado.avaliar_slas` confere a última execução `ok` do `tique` (que inclui a etapa `envios`). O batimento do tique não mede o SLA, porque o SLA também roda no `pg_cron` (SD-103 de lá) | SLA parado no banco com o tique vivo; envios parados com o banco vivo |
| Envio direto ao canal do operador | Alertas técnicos detectados pelo app (fila velha, cota) são enviados **diretamente** por HTTP para `FEEDSM_ALERTA_OPERADOR_URL` (por exemplo, webhook de entrada do canal de operação), sem passar por `fila_envios` | Fila parada, provedor de e-mail fora |

Se o tique e o `pg_cron` pararem juntos, o batimento ausente e o monitor de `/api/saude` cobrem. Os alertas enviados ao canal do operador seguem SD-082: só sinais técnicos. O serviço de monitor e o canal ficam no ambiente do fornecedor, fora das instalações (SD-088).

### SD-087: verificação de saúde `/api/saude` (MVP)

- Resposta `200` com `{"estado":"ok"}` e `503` só com `{"estado":"falha"}`. O monitor de disponibilidade de RNF-015 conta só o código HTTP; fila atrasada não é instalação fora do ar e é avisada pelo caminho do SD-086, não por esta rota (REV-027). Sem versão, sem nome de tabela, sem variável, sem contagem (RNF-087). `Cache-Control: no-store`.
- Verifica, com tempo limite total de 250 ms (meta de 300 ms do RNF-087): (1) o banco responde, por uma RPC `public.saude()` `security definer`, executável por `anon`, que devolve três booleanos: banco ok, fila sem item pendente há mais de 15 min, tick de SLA há menos de 5 min. Para `anon` e para quem não é administrador ou auditor com MFA, só `banco_ok` vem preenchido; os outros dois voltam nulos, para que um anônimo não saiba quando o despachante ou o SLA estão parados (REV-027); (2) nada mais. Provedor de e-mail, Slack e antivírus não entram: falha deles é degradação controlada (RNF-021) e não deve marcar a instalação como fora do ar.
- `falha` = banco não respondeu; `ok` = banco respondeu. A rota é anônima e por isso não recebe fila nem SLA: o atraso de fila ou de SLA só aparece no painel técnico (SD-084), lido com sessão de administrador, que chama a mesma RPC e recebe os três campos. Tique e SLA parados continuam cobertos pelo batimento ausente e pelo vigia mútuo (SD-086).
- Limite de taxa por IP igual ao do portal anônimo (CTRL-009), para não virar alvo de esgotamento do banco.
- A linha "Leitura" de filas-jobs-e-sla.md SD-107 segue esta regra: a rota é anônima e devolve só o estado; a idade da última execução `ok` de `tique` e `sla` fica no painel técnico (SD-084).

## 4. Operação de várias instalações

### SD-088: painel do operador fora das instalações (MVP mínimo; Fase 2 completo)

O operador acompanha todas as instalações a partir do inventário (RNF-112), **fora** delas, sem conexão de dados entre clientes (D-022).

| Fonte | O que traz | Dado pessoal |
| --- | --- | --- |
| Inventário de instalações (documento de atualização, seção 4) | Slug, domínio, região, plano, versão, última migração | Não |
| Monitor externo e batimentos (SD-086) | Disponibilidade, último tick de SLA | Não |
| Canal do operador (SD-086) | Alertas técnicos | Não |
| Painéis da Vercel por equipe e do Supabase por organização | Uso, gasto, logs | Logs de runtime podem conter ids; acesso com MFA |
| `vercel metrics` por projeto (SD-083) | Resultados e latências | Não |
| `npm run instalacao:conferir -- --slug metalpar` (PV-15) | Variáveis presentes, hook de token ativo, migrações em dia, bucket `anexos` privado | Não |

MVP: o painel é a planilha ou documento de inventário mais o canal de alertas e o monitor externo. Fase 2: um projeto separado do fornecedor que só lê o endpoint `/api/saude` e os batimentos de cada instalação e mostra uma linha por instalação. Ele nunca tem credencial de banco de cliente.

### SD-089: rastreamento distribuído com OpenTelemetry (Fase 2)

Opcional: `@vercel/otel` registrado em `instrumentation.ts` para spans de requisição, chamadas ao Supabase e ao provedor de e-mail, com o `id_correlacao` como atributo. Pacote, convenção de arquivo do Next 16 e sampling a verificar em https://vercel.com/docs/tracing e na documentação versionada do Next. Spans seguem SD-082 (sem corpo, sem query string). Fica na Fase 2 junto com RNF-092 porque o MVP já correlaciona por log.

### SD-090: auditoria de operações administrativas (MVP)

Duas trilhas, com papéis diferentes:

| Trilha | Onde | O que registra | Quem lê |
| --- | --- | --- | --- |
| Auditoria da aplicação | Tabela `auditoria` particionada, somente inserção (ADR 0011, CTRL-029) | Toda mudança de configuração pelo painel (usuários, papéis, grupos, SLA, catálogo, integrações, chaves de API, rotação de segredo sem o valor, ativação do modo demonstração), com ator, canal, IP, `id_correlacao`, antes e depois | `administrador`, `auditor` em `/administracao/auditoria` |
| Registro de operações do operador | INC na instalação interna do fornecedor (convenção dos runbooks) mais o histórico das plataformas | Migração aplicada, restauração, rotação de segredo, acesso ao SQL Editor de produção, execução de runbook | Product Owner, Segurança |

Operação do operador direto no banco (SQL Editor, `psql`) não passa pela auditoria da aplicação: por isso ela exige registro do INC antes de começar, MFA (PV-13) e, para escrita, um segundo par de olhos registrado no INC (R-011). Os registros de auditoria das plataformas (log de auditoria da equipe Vercel e da organização Supabase) ficam a verificar por plano em https://vercel.com/docs/observability/audit-log e https://supabase.com/docs/guides/platform/access-control.

### SD-092: retenção de logs e drains (Fase 2)

Logs de runtime da Vercel duram 1 dia no Pro e os do Supabase 7 dias no Pro (limites-e-custos §1.3 e §2.1). No MVP, o que precisa durar mora no banco: auditoria, `acessos_dado_pessoal`, `execucoes_job`, `eventos_recebidos` (corpo por 7 dias, RN-570). Drain de logs para destino com 30 a 90 dias quando o cliente exigir (LC-10, LC-18, RNF-086), com o destino escolhido pelo cliente no Modelo A e pelo fornecedor no Modelo B, e o mesmo filtro de SD-082.

### SD-093: diagnóstico só fora de produção (MVP)

Nenhuma rota de diagnóstico, despejo de estado ou teste existe em produção; o que existir responde 404 quando `VERCEL_ENV === 'production'` (skill `stack-nextjs-vercel.md` §7). Source maps do navegador desligados (`productionBrowserSourceMaps: false`).

## 5. Ligação com os runbooks

### SD-094: de sinal para runbook (MVP)

| Sinal | Onde aparece | Runbook |
| --- | --- | --- |
| Build com erro | Vercel, alerta de deploy | RB-01 |
| Migração falhou | Terminal do operador, `supabase migration list` | RB-02 |
| `/api/saude` em `falha` por mais de 5 min | Monitor externo | RB-03 (se banco perdido), RB-10 (se Free pausado) |
| Batimento de SLA ausente; `job.execucao{job=sla}` sem `ok`; atraso no painel técnico | Serviço de batimento, Custom Metrics, painel | RB-04 |
| `fila_envios` velha; `envio.entregue{resultado=falhou}` subindo | Canal do operador, painel | RB-05 |
| Destino de webhook desativado | E-mail ao administrador | RB-06 |
| `email.recebido` zerado em horário comercial; quarentena crescendo | Painel técnico | RB-07 |
| Suspeita de nota privada fora do lugar | Relato, teste de isolamento por canal | RB-08 |
| Logins falhos de administrador, chave de API criada fora do horário | Alerta CTRL-032 | RB-09 |
| Aviso de pausa do Supabase Free | E-mail | RB-10 |
| `job.execucao{job=reset_demo}` com erro | Canal do operador | RB-11 |
| Vazamento ou saída de pessoa com acesso | Processo de segurança | RB-12 |
| `webhook.recebido{resultado=limite}` ou `auth_falha` em pico | Custom Metrics, alerta CTRL-032 | RB-13 |

Os runbooks RB-04, RB-05 e RB-11 usam os nomes canônicos: tabelas `fila_envios`, `entregas_webhook`, `eventos_recebidos` e `execucoes_job` (com `gatilho`, `chave_execucao`, `restantes` e `detalhes`), e os jobs sem rota de SD-060 (`tique` e suas etapas, `sla` do `pg_cron`, `reset_demo`).

## 6. Critérios de aceite

> **Dado** a instalação `metalpar` com o despachante parado desde 10:20,
> **Quando** o item mais antigo de `fila_envios` completa 15 minutos às 10:35,
> **Então** o canal do operador recebe "metalpar: fila de envios com item mais antigo há 15 min (canal email). RB-05." por envio direto, sem passar por `fila_envios`, e `/api/saude` continua respondendo 200 com `{"estado":"ok"}`, porque a rota anônima não informa fila nem SLA (REV-027); o painel técnico mostra a fila atrasada.

> **Dado** a agente Juliana Prates abrindo o INC0004512 com a descrição "Senha do banco é Metal@2026",
> **Quando** a página é renderizada e um log `info` é gravado,
> **Então** a linha de log tem `rota` igual a `/incidentes/[numero]`, `usuario_id` e `tarefa_id`, e não tem o título, a descrição, o e-mail de Juliana nem a URL com valores.

> **Dado** o tique sem execução bem-sucedida desde 14:02 por erro na função agendada,
> **Quando** o serviço de batimento não recebe chamada até 14:07,
> **Então** o operador recebe o alerta crítico do serviço externo, mesmo com a instalação respondendo 200 nas páginas.

> **Dado** um lote do despachante que entregou 37 e-mails e falhou 2,
> **Quando** o lote termina,
> **Então** são emitidos dois pontos de `envio.entregue` (`canal=email,resultado=entregue` com valor 37 e `canal=email,resultado=falhou` com valor 2), e nenhum atributo contém e-mail ou número de registro.

> **Dado** uma consulta anônima a `/api/saude`,
> **Quando** o banco está acessível e os jobs em dia,
> **Então** a resposta é 200, `{"estado":"ok"}`, com `Cache-Control: no-store`, em até 300 ms, sem versão nem detalhe interno.

## 7. Itens a verificar

| Item | Onde conferir |
| --- | --- |
| Plano exigido pelas Custom Metrics (Pro com Observability Plus) e preço base do Observability Plus | https://vercel.com/docs/observability/custom-metrics e https://vercel.com/docs/plans/pro-plan |
| Alertas nativos da Vercel por taxa de erro | https://vercel.com/docs/observability |
| `@vercel/otel` e `instrumentation.ts` no Next 16 | https://vercel.com/docs/tracing e `node_modules/next/dist/docs` |
| `VERCEL_GIT_COMMIT_SHA` disponível em runtime | https://vercel.com/docs/environment-variables/system-environment-variables |
| Log de auditoria da equipe Vercel e da organização Supabase por plano | https://vercel.com/docs/observability/audit-log e https://supabase.com/docs/guides/platform/access-control |
