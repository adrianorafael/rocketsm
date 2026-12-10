# Spec: API REST pública e webhooks de entrada, sem telas

| | |
| --- | --- |
| **Spec** | `0006-api-e-webhooks-de-entrada` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-06 |
| **Versão alvo** | 0.5.0 |
| **Stack** | Next.js 16.5.0 (Route Handlers com `params: Promise<...>`, conferido em `node_modules/next/dist/docs/app/api-reference/file-conventions/route.md`), postgres 3.4.10, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Sistemas de fora passam a abrir e acompanhar incidentes sem a interface: a API REST pública `/api/v1` autenticada por chave com escopos, e o webhook de entrada por origem, com o mapeador declarativo (ADR 0016), a predefinição do Prometheus Alertmanager, a deduplicação, a correlação e a auto-resolução (RF-370 a RF-377, RF-386, RF-387; J-04). Toda gravação passa pelo papel Postgres `feedsm_integracao`, sob a RLS, com a origem provada na transação (ADR 0008, REV-008); a chave secreta do Supabase nunca é usada. Sem telas, à espera do design (P-050): o que a tela de integrações vai chamar (criar a origem e ver o token uma vez, testar o mapeamento com um payload colado) fica pronto como caso de uso.

## 2. Fora de escopo

- Telas de integrações, registro de chamadas (RF-385) e alerta de pico de 401 ao administrador (CTRL-032): só o log `integracao.*` com `codigo_erro`.
- `GET /api/v1/incidentes` (listagem com cursor), `PATCH /api/v1/incidentes/{numero}` (atualização com `If-Match`), `POST /api/v1/requisicoes`, catálogo pela API, `GET /api/v1/erros/<codigo>` e `GET /api/openapi.yaml`: ficam para a spec seguinte da API. As rotas não existem; o Next responde 405 ao método sem handler nas rotas que existem.
- Webhook com HMAC (predefinição Grafana, RN-566) e Basic: dependem da cifragem de `lib/cifragem.ts` (ADR 0023), que ainda não existe. A origem com esses modos responde 401.
- Fila assíncrona de entregas e etapa `entradas` do tique: ver o desvio 1.
- Vínculo `relacionado` entre o INC novo e o anterior na reincidência fora da janela (RN-572): o papel de integração não grava `vinculos_tarefas`; a nota privada de abertura cita o número anterior.
- Concessão de `notas_privadas:*` na criação da origem (RN-558, segundo administrador): a RPC de criação recusa esses escopos.
- E-mail para ticket (RF-378 a RF-380) e webhooks de saída (RF-381).

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-I01 | Chave de API no formato `fsm_<ambiente>_<PREFIXO>_<segredo>` (07, seção 2.2): ambiente `[a-z]{2,10}`, prefixo `[A-Z0-9]{8}`, segredo de 40 caracteres base62 por CSPRNG. Só por `Authorization: Bearer`; chave em query string (`chave`, `api_key`, `token`, `access_token`) é recusada com 401 (RN-554). |
| RF-I02 | Autenticação da API: `public.integracao_autenticar_api(prefixo, chave, ip)` localiza pela combinação do prefixo com o SHA-256 da chave inteira, exige `tipo = 'api_rest'`, `modo_autenticacao = 'chave_api'`, estado `ativa`, validade e IP permitido (RN-556), e grava `feedsm.origem_id` e `feedsm.origem_prova` com `set_config(..., true)` na transação. Token de webhook, origem suspensa, revogada, vencida ou fora do IP: 401 igual ao de chave inexistente. |
| RF-I03 | Escopos conferidos no servidor antes de qualquer leitura de registro (403 `sem_escopo` antes de 404), lidos de `public.integracao_configuracao()`, e de novo pela RLS. |
| RF-I04 | `POST /api/v1/incidentes` (`incidentes:escrever`): corpo `NovoIncidente` do OpenAPI de 07 validado por Zod com `strict` (campo desconhecido, inclusive `prioridade`, é 422, RN-561); `solicitante_email` de pessoa ativa, senão 422 no campo (RN-562); `grupo` pelo nome entre os grupos alcançados, senão o grupo padrão da origem; impacto e urgência ausentes valem `medio` e `media` (RN-561); prioridade pela matriz; canal `api`. 201 com o `Incidente` e `Location`. |
| RF-I05 | Idempotência (RN-559, RN-560): `Idempotency-Key` de 1 a 128 `[A-Za-z0-9_-]`; obrigatória no `POST /incidentes` quando a origem tem `exige_idempotencia` (422 no cabeçalho sem ela). Mesma chave e mesmo corpo em 24 h devolvem a resposta guardada com `Idempotent-Replayed: true`; corpo diferente, 422 `idempotencia_conflito`. Vale também nos `POST` de nota. |
| RF-I06 | `GET /api/v1/incidentes/{numero}` (`incidentes:ler`): INC alcançado (criado pela origem ou de grupo alcançado, não sensível). Fora do alcance ou inexistente: 404 igual (CTRL-005). |
| RF-I07 | `GET /api/v1/incidentes/{numero}/notas` (`incidentes:ler`): notas públicas visíveis, mais as privadas só com `notas_privadas:ler`, sem campo que revele as privadas a quem não tem o escopo. Até 100, mais recentes primeiro. |
| RF-I08 | `POST /api/v1/incidentes/{numero}/notas-publicas` (`notas_publicas:escrever`) e `POST .../notas-privadas` (`notas_privadas:escrever`): `NovaNota` com `texto` de 1 a 20.000; 201 com a `Nota`. |
| RF-I09 | `GET /api/v1/registros/{numero}/status` (`registros:status`): número no padrão do OpenAPI; resposta `StatusRegistro` por `public.integracao_status_registro`. |
| RF-I10 | Erros em `application/problem+json` com `type`, `title`, `status`, `codigo`, `id_correlacao` e, no 422, `erros` por campo (07, seção 2.6). Nenhum detalhe técnico. |
| RF-I11 | Limites (RF-386, CTRL-009, contador em `eventos_limite`): leitura 120 e escrita 60 por minuto por origem; 20 respostas 401 em 5 minutos por IP bloqueiam esse IP com 429 até a janela esvaziar; webhook 600 por minuto por identificador. 429 com `Retry-After`. Corpo da API até 256 KB, do webhook até 1 MB, contados nos bytes lidos (não no `Content-Length`): acima, 413. |
| RF-I12 | Webhook `POST /api/v1/webhooks/entrada/{identificador}` (RN-564, RN-565): identificador `whk_` mais 10 a 32 alfanuméricos; token só no cabeçalho (`Authorization: Bearer` ou `X-FeedSM-Token`); `public.integracao_autenticar_webhook(identificador, token, ip)` exige tipo de webhook e modo `token_cabecalho`. Token de outra origem, de chave de API, origem suspensa: 401 sem corpo explicativo (RN-567). |
| RF-I13 | A entrega é gravada em `entregas_recebidas` numa transação própria antes do processamento (corpo até 64 KB; acima, só o tamanho e a marca de truncado), e processada em seguida: 202 com `{"recebido": true, "id_entrega": "<uuid>"}` (RN-568). Falha no mapeamento ou no processamento marca a entrega `erro` com o código, e nada é criado. Até 500 alertas por entrega; acima, 413. |
| RF-I14 | Mapeador (ADR 0016, CTRL-011, 07 seção 3.3): subconjunto de JSONPath com raiz `$` (item) e `$$` (mensagem), filho por ponto e por colchete com aspas simples, índice não negativo, curinga `[*]` só em `iterar_em`; sem filtro, descida recursiva, fatia, função, aspas duplas nem escape. Caminho até 256 caracteres, profundidade até 16, valor truncado em 20.000. Descida só por propriedade própria (`Object.hasOwn`), também nas tabelas de conversão. Modelo `{{ caminho }}` em passada única: valor extraído nunca é expandido de novo. Saída validada pelo esquema do payload genérico (07, seção 3.2); fora do enum vira o `padrao`; sem padrão, erro. |
| RF-I15 | Predefinição `alertmanager` igual ao mapeamento da seção 3.3 de 07, sobre o corpo `version` `"4"` do `webhook_config` (conferido em https://prometheus.io/docs/alerting/latest/configuration/#webhook_config em 2026-12-06: `version`, `groupKey`, `truncatedAlerts`, `status`, `receiver`, `groupLabels`, `commonLabels`, `commonAnnotations`, `externalURL`, `notification_reason` e `alerts[]` com `status`, `labels`, `annotations`, `startsAt`, `endsAt`, `generatorURL`, `fingerprint`). A predefinição `generico` aceita o payload nativo de 07 (seção 3.2) sem mapeamento. |
| RF-I16 | Deduplicação (RN-571), pelo índice único parcial `uq_eventos_recebidos_disparado`, num `insert ... on conflict do update`: o primeiro disparo cria o evento; o repetido só soma `ocorrencias` e `visto_em` (no evento e no INC) e não cria INC, nota nem notificação. |
| RF-I17 | Reincidência (RN-572): disparo novo de uma chave cujo último evento resolvido aponta para INC `resolvido` há no máximo `janela_reincidencia_horas` reabre o INC (`resolvido` para `em_atendimento`) com a nota privada "Alerta voltou a disparar às HH:MM". Fora da janela, ou com o INC terminal, nasce INC novo, com o número anterior citado na nota privada de abertura. |
| RF-I18 | Correlação (RN-573): disparo novo cuja `chave_correlacao` casa com a de um evento da mesma origem ligado a INC não terminal criado há no máximo `janela_correlacao_minutos` (0 desliga) é anexado a esse INC com nota privada do resumo; a prioridade sobe se a do alerta for maior, nunca desce. |
| RF-I19 | Auto-resolução (RN-574 a RN-576): alerta `resolvido` fecha o evento disparado da chave; se todos os eventos do INC estão resolvidos, a origem tem `auto_resolver` e nenhum humano agiu no INC (evento de atividade com ator pessoa depois da criação, `public.integracao_houve_intervencao`), o INC vai a `resolvido` com `codigo_resolucao = resolvido_pela_origem` e a nota pública padrão; com intervenção, só a nota privada de RN-575. Resolvido sem disparo aberto (repetido, ou sem disparo anterior) não faz nada. |
| RF-I20 | Teste do mapeamento (J-04 passo 2, RF-373, RN-570): `testarMapeamento` recebe a predefinição ou as regras e o payload colado e devolve, por alerta, o incidente que seria criado (título, descrição, impacto, urgência, prioridade pela matriz, grupo pedido, chaves) ou os erros. Função pura: não abre conexão nem grava nada. |
| RF-I21 | Criação de origem (J-04 passos 1 e 3, RN-553, RN-565): `criarOrigemIntegracao` gera a credencial no servidor (chave de API, ou identificador `whk_` e token de 32 bytes base64url com prefixo próprio), grava só prefixo e SHA-256 por `public.criar_origem_integracao` (administrador com MFA, `security definer`), aplica a predefinição em `mapeamentos_integracao` e devolve a credencial em claro uma única vez. Escopo sensível recusado (seção 2). |

## 4. Requisitos não funcionais

- `lib/dominio/integracoes/` coberto a 100% (linhas, ramos, funções) por `npm run test:cobertura`, sem banco e sem rede.
- Mapeador linear no tamanho do caminho e do payload; nenhuma expressão regular com retrocesso aplicada a valor recebido (a leitura do caminho é um analisador por caractere).
- Log só pela lista fechada da SD-080: `integracao.api`, `integracao.webhook`, com `origem_id`, `status`, `codigo_erro`; nunca chave, token, corpo, título nem e-mail.
- Uma conexão por instância sobre `FEEDSM_INTEGRACAO_POSTGRES_URL` (`prepare: false`, `max: 1`), como as de `lib/dados/limite.ts` e `lib/dados/filas.ts`.

## 5. Modelo de dados

Migração `20261206140000_cria_funcoes_da_api_e_dos_webhooks.sql`, só aditiva (R10): funções novas, nenhuma tabela nem coluna. `public.integracao_autenticar(prefixo, chave)` continua como está (nenhum código chama); a API usa a função nova, que exige o tipo.

| Função | Segurança | Uso |
| --- | --- | --- |
| `public.integracao_autenticar_api(prefixo, chave, ip)` | definer, só `feedsm_integracao` | RF-I02 |
| `public.integracao_autenticar_webhook(identificador, token, ip)` | definer, só `feedsm_integracao` | RF-I12 |
| `public.integracao_configuracao()` | definer, só `feedsm_integracao` | Escopos, tipo, janelas, `auto_resolver`, `exige_idempotencia`, grupo e solicitante padrão e o mapeamento ativo da origem provada; nulo sem origem |
| `public.integracao_houve_intervencao(tarefa)` | definer, só `feedsm_integracao` | RN-575, só para INC que a origem criou |
| `public.integracao_criar_incidente(dados jsonb)` | invoker | RF-I04, sob a RLS do papel |
| `public.integracao_ler_incidente(numero)` | invoker | RF-I06 |
| `public.integracao_listar_notas(numero, limite)` | invoker | RF-I07 |
| `public.integracao_adicionar_nota(numero, texto, privada)` | invoker | RF-I08 |
| `public.integracao_idempotencia_iniciar(chave, hash)` e `..._concluir(chave, status, corpo)` | invoker | RF-I05, em `chaves_idempotencia` |
| `public.integracao_registrar_entrega(corpo, tamanho, ip)` e `..._concluir_entrega(id, estado, erro)` | invoker | RF-I13 |
| `public.integracao_processar_alerta(alerta jsonb, entrega)` | invoker | RF-I16 a RF-I19 |
| `public.criar_origem_integracao(...)` | definer, só `authenticated` administrador com MFA | RF-I21 |

As funções invoker gravam como `feedsm_integracao`: a RLS e os grants por coluna da migração 20261205121000 continuam sendo a segunda trava. Inserção que a política de leitura não releria usa `currval`, nunca `returning` (armadilha do AGENTS.md).

## 6. Telas e rotas

Nenhuma tela. Rotas técnicas (SD-058, SD-059), todas sem cookie, sem CORS e sem conferência de `Origin` (RN-552):

| Rota | Escopo |
| --- | --- |
| `POST /api/v1/incidentes` | `incidentes:escrever` |
| `GET /api/v1/incidentes/[numero]` | `incidentes:ler` |
| `GET /api/v1/incidentes/[numero]/notas` | `incidentes:ler` (privadas com `notas_privadas:ler`) |
| `POST /api/v1/incidentes/[numero]/notas-publicas` | `notas_publicas:escrever` |
| `POST /api/v1/incidentes/[numero]/notas-privadas` | `notas_privadas:escrever` |
| `GET /api/v1/registros/[numero]/status` | `registros:status` |
| `POST /api/v1/webhooks/entrada/[identificador]` | token da origem |

## 7. Regras de negócio

RN-550 a RN-576 (trechos fora desta spec na seção 2), RN-011, RN-300; REV-006, REV-007, REV-008, REV-016, REV-025.

## 8. Segurança

- Ordem de cada requisição: tamanho do corpo e formato da credencial; bloqueio por falhas do IP; autenticação no banco; escopo; limite da origem; validação; efeito. Nenhum passo devolve o motivo da recusa de credencial.
- Credencial: o servidor nunca lê `hash_chave` (o papel não tem `select` em `origens_integracao`, i27); a igualdade é entre o SHA-256 da chave enviada e o guardado, no banco (desvio 2).
- Token de webhook não autentica na API, e chave de API não autentica no webhook (as duas funções exigem o tipo); a prova de outra origem não vale (REV-008, R008a).
- REV-016: nota e leitura só em registro alcançado; INC de outra origem fora dos grupos é 404; a política barra mesmo se o servidor errar.
- Mapeador: sem execução de código, sem acesso a protótipo, sem reexpansão de modelo, limites de caminho, profundidade, número de alertas e tamanho.
- Valor do payload só em parâmetro vinculado; título, descrição e notas são texto, nunca HTML (CTRL-012).
- Replay: a deduplicação é a proteção do modo `token_cabecalho` (RN-566); a mesma entrega repetida soma ocorrências e não cria nada.

## 8b. Dados pessoais

`solicitante_email` é comparado com `perfis.email` e não é gravado em outro lugar. O corpo da entrega (até 64 KB) fica em `entregas_recebidas` por 7 dias (P-027, job de limpeza de outra spec) e pode conter nomes de host e rótulos; sem cabeçalho de autenticação.

## 9. Critérios de aceite

1. **Dado** a chave "Monitoramento" com `incidentes:escrever` e o grupo Infraestrutura, **Quando** envia `POST /api/v1/incidentes` com título, `solicitante_email` de pessoa ativa, impacto `medio` e urgência `alta`, **Então** recebe 201 com `INC`, estado `novo`, prioridade P2, canal `api`, e o INC tem a origem.
2. **Dado** o mesmo corpo com `"prioridade": "P1"`, **Então** 422 com o campo em `erros`, e nada é criado.
3. **Dado** a mesma `Idempotency-Key` e o mesmo corpo duas vezes, **Então** a segunda devolve o mesmo número com `Idempotent-Replayed: true`; com outro corpo, 422.
4. **Dado** uma chave só com `incidentes:ler`, **Quando** chama `POST .../notas-privadas`, **Então** 403 `sem_escopo`; **Quando** chama `GET .../notas` de INC com notas privadas, **Então** só as públicas.
5. **Dado** um INC de grupo não alcançado, criado por outra origem, **Quando** a chave lê ou anota, **Então** 404 igual ao de número inexistente.
6. **Dado** o token da origem Alertmanager, **Quando** é usado como chave da API, **Então** 401; **Quando** o token de outra origem é enviado ao webhook, **Então** 401.
7. **Dado** o payload Alertmanager de 07 (seção 3.4), **Quando** chega pela primeira vez, **Então** 202, nasce um INC P1 no grupo Banco de Dados com canal `monitoramento` e nota privada de abertura; **Quando** chega mais 39 vezes, **Então** continua um INC, com 40 ocorrências.
8. **Dado** o mesmo INC sem ação humana, **Quando** chega o alerta `resolved`, **Então** o INC vai a `resolvido` com `resolvido_pela_origem` e a nota pública padrão; com uma nota de pessoa antes, só a nota privada de RN-575.
9. **Dado** um corpo de 2 MB no webhook ou de 300 KB na API, **Então** 413 e nada gravado.
10. **Dado** o payload colado no teste do mapeamento, **Então** o resultado mostra o incidente que seria criado e nenhuma linha muda no banco.

## 10. Casos de teste

| Caso | Onde | O quê |
| --- | --- | --- |
| CT-I01 a CT-I20 | `tests/unit/integracoes-jsonpath.test.ts`, `tests/unit/integracoes-mapeador.test.ts` | Caminhos válidos e proibidos (filtro, `..`, fatia, função, aspas duplas, `__proto__`, `constructor`), profundidade, tamanho, curinga fora de `iterar_em`, modelo sem reexpansão, conversão por propriedade própria, padrão, truncamento, payload Alertmanager de 07, genérico, mais de 500 alertas |
| CT-I21 a CT-I26, CT-I30 | `tests/unit/integracoes-credenciais.test.ts` | Formato e leitura da chave, token e identificador gerados, alfabeto sem viés, escopo exigido por operação, problema no formato de 07 |
| CT-I27 a CT-I29 | `tests/unit/integracoes-escopos.test.ts` | `NovoIncidente` estrito (prioridade e campo desconhecido 422 por campo), mensagens em pt-BR, número de INC e de registro (7 a 12 dígitos), chave de idempotência |
| CT-I31 a CT-I50 | `tests/unit/integracoes-api.test.ts` (repositório falso em `tests/unit/apoio/integracao-falsa.ts`) | 401 igual para toda recusa, token de webhook na API, chave na query, bloqueio do IP por falhas, falha aberta do contador, 403 antes de 404, chave de outra origem (REV-016), número fora do padrão, notas com e sem escopo, 42501 do banco vira 403, 201 com `Location`, 422 com `erros`, 400, 413, 415, limite de escrita, idempotência (replay, conflito, em andamento, obrigatória), status, 500 e 503 sem detalhe |
| CT-I51 a CT-I59 | `tests/unit/integracoes-webhook.test.ts` | 202 com `id_entrega`, replay só soma ocorrências, token de outra origem e chave de API no webhook, 413, 400, 415, mapeamento com JSONPath proibido (422 e entrega `erro`), mais de 500 alertas, falha no processamento desfeita, corpo acima de 64 KB guardado só como tamanho, limite do identificador, origem desativada entre as transações, teste do mapeamento sem gravar (regras maliciosas) |
| CT-I60 a CT-I62 | `tests/unit/integracoes-http.test.ts` | Corpo contado em bytes no stream (sem confiar no `Content-Length`), 415, credencial na query, problem+json; repositório SQL (autentica antes, nada roda sem credencial, JSON como `::text::jsonb`); criação de origem (credencial em claro uma vez, banco recebe só prefixo e hash, escopo sensível e origem de webhook sem solicitante recusados) |
| CT-I63, CT-I64 | `tests/unit/rota-api-v1.test.ts` | As sete rotas com as dependências trocadas: número, `Idempotency-Key`, IP e query chegam ao caso de uso; `Location`, `Idempotent-Replayed`, problem+json; webhook com `X-FeedSM-Token` |
| CT-A27 (acréscimo) | `tests/unit/limite.test.ts` | `bloqueado` só lê: conta as falhas e não gasta o balde |
| INT01 em diante | `qa/banco/integracoes.sql` | As funções novas como `feedsm_integracao`: autenticação por tipo, IP, suspensa; chave de outra origem; criação com grupo, solicitante e prioridade; escopo de nota; REV-016; idempotência; deduplicação, replay, reincidência, correlação, auto-resolução com e sem intervenção; criação de origem como administrador e recusa para os demais |
| Prova 5 | `qa/banco/provar-regressao.sh` | Com a função de autenticação da API sabotada para aceitar qualquer tipo, falham exatamente as verificações do token cruzado |
| Prova 6 | `qa/banco/provar-regressao.sh` | Sem a migração 20261206150000, a autenticação genérica antiga continua no banco e falha exatamente INT45 |

## 11. Impacto na documentação e no release

- Versão 0.5.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`: número de verificações e armadilhas novas; `qa/banco/README.md`.
- `docs/00-controle` (pendências, ADR nova, matriz), `docs/07-integracoes` (desvios), `docs/10-system-design` (SD-058, SD-122): texto proposto no relatório da entrega, sem edição aqui (AGENTS.md).

## 12. Evidências

- Unitários: 355 testes em 38 arquivos (0.5.1) (`npm test`), domínio de integrações a 100% de linhas, ramos e funções (`npm run test:cobertura`).
- Banco: `npm run db:ensaio` com 848 verificações (0.5.1), 49 delas em `qa/banco/integracoes.sql` (INT44: origem criada por `criar_origem_integracao` com os argumentos do caso de uso grava a entrega e cria o INC como `feedsm_integracao`); `npm run db:ensaio:regressao` com as Provas 5 e 6.
- Driver real: `lib/dados/integracao.ts` rodou com postgres.js 3.4.10 contra o Postgres do ensaio, logado como `feedsm_integracao` (LOGIN só no cluster descartável): `Buffer` para `bytea`, `::text::jsonb`, `null::inet`, criação, leitura, nota, lista, status, idempotência, entrega e deduplicação. Script descartado depois (não versionado).
- Build: as sete rotas aparecem como dinâmicas (`ƒ`) no `next build`.
- Formato do Alertmanager conferido em https://prometheus.io/docs/alerting/latest/configuration/#webhook_config em 2026-12-06 (RF-I15).

## 13. Questões em aberto

- A verificar no primeiro projeto Supabase: `set_config(..., true)` com o pooler em modo transação (07, seção 8), e o papel `feedsm_integracao` com `LOGIN` e senha na URL própria.
- A verificar no primeiro deploy: corpo lido em fluxo no Route Handler da Vercel com o limite de 1 MB (o limite da plataforma para o corpo de função é outro número).
- A verificar no primeiro projeto Supabase: o hash da criação de origem vai pelo PostgREST como texto `\x<hex>` para o parâmetro `bytea` (lib/dados/origens.ts).
- Resolvido em 0.5.1: entrega presa em `processando` há mais de 15 minutos vira `erro` com o motivo pela etapa `entregas_presas` do tique (`privado.fechar_entregas_presas`, migração 20261206160000; INT46 a INT49, CT-S61), sem reprocessar.
- Resolvido em 0.5.1: a função antiga `public.integracao_autenticar(prefixo, chave)` foi removida (migração 20261206150000; INT45 e Prova 6). As verificações da bateria que a usavam passam por `teste.autenticar`, que chama a função vigente.
- Resolvido em 0.5.1: docs/07-integracoes alinhado à implementação (itens marcados "ajustado pela spec 0006").

## Aprovação

| Portão | Quem | Data | Situação |
| --- | --- | --- | --- |
| G1 (spec) | Product Owner e revisor humano | | pendente (P-050) |

## Desvios na implementação

1. **Webhook processado na própria requisição, não na fila assíncrona** (RN-568, SD-122, ADR 0020). `privado.origem_atual()` só aceita a origem com a prova da credencial na mesma transação (REV-008), e o token não fica guardado em claro: o tique, mais tarde, não tem como provar a origem pelo papel de integração, e usar a conexão privilegiada para isso desfaria a ADR 0008. A entrega é gravada numa transação própria e o processamento roda logo depois, na mesma requisição, com o token ainda em memória; a resposta continua 202 com `id_entrega`, e a falha fica em `entregas_recebidas` com `erro`. Custo: a origem espera o processamento (até 500 alertas). ADR nova proposta no relatório.
2. **Comparação da credencial sem tempo constante no servidor** (CTRL-007, pedido da tarefa). O papel de integração não lê `hash_chave` nem `hash_prova` (REV-008, i27, R008d), e trazer o hash para o Node aumentaria a superfície. A igualdade fica no banco, entre o SHA-256 da credencial enviada e o guardado: o tempo dela não revela nada útil sobre uma credencial de 238 bits (REV-025, RN-555). O tempo constante continua valendo para o segredo HMAC, quando ele existir, e para o `CRON_SECRET`.
3. **`servico_afetado` e `referencia_externa` aceitos e guardados na nota privada de abertura**, não em coluna: `tarefas` não tem referência externa e o papel não lê `servicos`. O `Incidente` devolvido não traz esses dois campos, nem `responsavel_nome`, `sla_vence_em` e `url` (o papel não lê `perfis` nem `relogios_sla`, e a tela do registro não existe). Pedido de esquema no relatório.
4. **Id da nota é o número da linha em texto**, não `uuid` como no rascunho do OpenAPI: as tabelas de notas usam `bigint`.
5. **Bloqueio por falhas de autenticação por IP aproximado**: 20 respostas 401 em 5 minutos bloqueiam até a janela de 5 minutos esvaziar, não por 15 minutos fixos (o limitador conta numa janela deslizante, sem estado de bloqueio). O contador fica em `eventos_limite` pela conexão `POSTGRES_URL` (lib/dados/limite.ts, como pede a regra do projeto), não pelo papel de integração.
6. **Número do registro de 7 a 12 dígitos**, não exatamente 7 como o padrão `NumeroIncidente` do OpenAPI de 07: `privado.gerar_numero` usa "no mínimo sete" (depois de INC9999999 vem INC10000000). Com o padrão de 07, um INC acima de 9.999.999 viraria 404 para sempre.
7. **Origem de webhook nasce com `incidentes:escrever` e exige solicitante padrão**: a política `tarefas_insert_integracao` pede o escopo e um solicitante para o INC do alerta. Sem os dois, toda entrega daria 500.
8. **As rotas de nota privada existem, mas nenhuma origem criada pelo produto as usa hoje**: `criarOrigemIntegracao` e `criar_origem_integracao` recusam `notas_privadas:*` (escopo sensível, seção 2). Só uma origem cadastrada à mão pelo dono do banco teria o escopo.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-I01 a RF-I11 | RF-370 | parcial | Criar e ler INC, listar e criar notas, status do registro, erros em `problem+json`, prioridade nunca aceita na entrada. Listar e atualizar INC, criar RITM e listar o catálogo ficam para a spec seguinte da API (seção 2). |
| RF-I02, RF-I12, RF-I21 | RF-371 | parcial (servidor; tela pendente) | Origem como entidade com escopos, estado e solicitante padrão exigido no webhook; origem suspensa ou revogada responde 401. O tipo e-mail e a tela das contas ficam pendentes. |
| RF-I12, RF-I13 | RF-372 | parcial | Token no cabeçalho, identificador `whk_`, limites e resposta 202. HMAC e Basic dependem da cifragem (seção 2); processamento na própria requisição (desvio 1); alerta ao administrador e registro de chamadas pendentes. |
| RF-I14, RF-I20 | RF-373 | parcial (servidor; tela pendente) | Mapeador declarativo e testador puro, sem gravar. O editor do mapeamento espera o design. |
| RF-I15 | RF-374 | parcial | Predefinição do Alertmanager. A do Grafana depende do HMAC (seção 2). |
| RF-I16, RF-I17 | RF-375 | parcial | Deduplicação e reabertura dentro da janela, com a nota privada. Fora da janela, o INC novo cita o anterior na nota privada, sem o vínculo `relacionado` (seção 2). |
| RF-I18 | RF-376 | total | Anexa ao INC não terminal dentro da janela da origem (0 desliga), com nota privada do resumo; a prioridade só sobe (INT25). A janela de 0 a 240 minutos é limitada pelo `check` da tabela de origens. |
| RF-I19 | RF-377 | parcial | Auto-resolução sem intervenção humana e só nota privada com intervenção. A notificação ao responsável sai pelo despacho da spec 0005 e não foi conferida para esse caso. |
| RF-I11 | RF-386 | parcial | Leitura, escrita, webhook e 401 por IP contados em `eventos_limite`, com 429 e `Retry-After`. O bloqueio dura a janela deslizante, não 15 minutos fixos (desvio 5); limites configuráveis por origem e a marca no registro de chamadas ficam pendentes. |
| RF-I05 | RF-387 | parcial | Chave obrigatória quando a origem exige, repetição com `Idempotent-Replayed`, 422 com outro corpo e 409 em andamento. A criação de requisição pela API não existe. |
| RF-I01 a RF-I03, RF-I21 | RF-342 | parcial (servidor; tela pendente) | Formato da chave, só prefixo e SHA-256 guardados, exibida uma vez, escopos conferidos no servidor e na RLS, 401 para revogada. Escopos sensíveis recusados na criação (sem o segundo administrador); revogação e último uso pela tela pendentes. |
| RF-I04, RF-I13, RF-I16 a RF-I18 | RF-092 | parcial | INC por API e webhook com canal e origem, deduplicação e correlação. O identificador externo vai na nota privada de abertura, não em coluna (desvio 3); e-mail de entrada fora. |
