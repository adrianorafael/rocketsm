# Integrações de entrada: API REST, webhooks e e-mail para ticket

Este documento define como sistemas e pessoas de fora do aplicativo criam e atualizam registros no FeedSM sem usar a interface: a API REST pública versionada, os webhooks de entrada com token por origem (com o mapeador de payload e as predefinições de monitoramento), a deduplicação, a correlação e a auto-resolução de alertas, e a entrada por e-mail com threading. Ele é o contrato que as specs da Fase 2 vão detalhar e o QA vai testar. Regras de negócio desta área usam a faixa **RN-550 a RN-579** (a faixa RN-580 a RN-599 fica com [saida-chat-email-whatsapp-sms.md](saida-chat-email-whatsapp-sms.md)). Requisitos funcionais da área ficam em RF-370 a RF-399, em `02-requisitos/requisitos-funcionais.md`; este documento cita, não define. Ameaças e controles citados (`AM-nnn`, `CTRL-nnn`) estão em [../09-seguranca/modelo-de-ameacas.md](../09-seguranca/modelo-de-ameacas.md) e [../09-seguranca/controles-e-lgpd.md](../09-seguranca/controles-e-lgpd.md).

Documentação externa conferida em 2026-12-05 (o que não está nesta lista está marcado "a verificar" no texto):

| Fonte | URL | O que foi conferido |
| --- | --- | --- |
| Prometheus Alertmanager, configuração | https://prometheus.io/docs/alerting/latest/configuration/ | Campos do corpo do `webhook_config` (versão `"4"`), `http_config` com `authorization` (Bearer), `basic_auth`, `http_headers` |
| Grafana, contact point Webhook | https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/integrations/webhook-notifier/ | Campos do corpo, Basic, cabeçalho Authorization, assinatura HMAC-SHA256 em `X-Grafana-Alerting-Signature`, cabeçalho de timestamp opcional com `timestamp:corpo` |

Normas citadas e não relidas nesta fase (a verificar o detalhe antes da spec): RFC 9535, JSONPath (https://www.rfc-editor.org/rfc/rfc9535); RFC 9457, Problem Details (https://www.rfc-editor.org/rfc/rfc9457); RFC 3834, respostas automáticas e `Auto-Submitted` (https://www.rfc-editor.org/rfc/rfc3834); RFC 5322, `Message-ID`, `In-Reply-To`, `References` (https://www.rfc-editor.org/rfc/rfc5322); RFC 8601, `Authentication-Results` (https://www.rfc-editor.org/rfc/rfc8601); RFC 8594, `Sunset` (https://www.rfc-editor.org/rfc/rfc8594).

Estado do cabeçalho `Idempotency-Key`: rascunho do IETF (`draft-ietf-httpapi-idempotency-key-header`), não RFC, a verificar em https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/. O FeedSM adota o nome e a semântica básica sem depender do texto final.

---

## 1. Visão geral

```mermaid
flowchart LR
  subgraph Fora["Fora da instalação (não confiável)"]
    SIS["Sistema cliente da API"]
    AM["Prometheus Alertmanager"]
    GF["Grafana Alerting"]
    OUT["Outras origens (fase 2)"]
    MAIL["Remetente de e-mail"]
    PROV["Provedor de e-mail de entrada (L-001)"]
  end
  subgraph App["FeedSM na Vercel (Route Handlers)"]
    API["/api/v1/... (chave de API)"]
    WH["/api/v1/webhooks/entrada/{origem} (token ou HMAC)"]
    EM["/api/v1/webhooks/email-entrada (segredo do provedor)"]
    MAP["Mapeador de payload"]
    DED["Deduplicação, correlação, auto-resolução"]
    SRV["Serviço de registros (mesmas regras da interface)"]
  end
  DB[("Postgres com RLS")]
  ST[("Storage privado")]
  SIS --> API --> SRV
  AM --> WH
  GF --> WH
  OUT --> WH
  WH --> MAP --> DED --> SRV
  MAIL --> PROV --> EM --> SRV
  EM --> ST
  SRV --> DB
```

Princípio que vale para as três portas (RN-550): **toda entrada externa passa pelo mesmo serviço de registros que a interface usa**, com as mesmas validações de estado, prioridade e SLA. Nenhuma porta de integração grava direto numa tabela.

| ID | Regra | Fase |
| --- | --- | --- |
| RN-550 | Toda criação ou alteração vinda de API, webhook ou e-mail passa pelo serviço de registros e pelas guardas de workflow (`04-workflows/workflows-por-tipo.md`). A origem fica registrada no campo `tarefas.canal_abertura` (`api`, `webhook`, `monitoramento`, `email`, `portal`, `agente`) e na auditoria, com o `origem_integracao_id`. | MVP |
| RN-551 | Conta de integração não é usuário (P-013). Cada chave de API, origem de webhook e caixa de e-mail é uma linha de `origens_integracao` com tipo, escopos, grupos alcançados, estado (`ativa`, `suspensa`, `revogada`) e responsável humano. Origem de webhook tem também um **solicitante padrão**: um usuário real da instalação (por exemplo, a coordenadora do NOC ou uma caixa compartilhada cadastrada como usuário), que figura como solicitante dos INC criados por alerta e recebe as notas públicas automáticas. Sem solicitante padrão configurado, a origem não pode ser ativada. | MVP |
| RN-552 | Rotas de integração nunca leem o cookie de sessão. Autenticam só pela credencial da origem (chave, token, assinatura). Por isso não usam a conferência de `Origin` das rotas de sessão (CTRL-023) e não respondem a CORS. | MVP |

### 1.1 Como a rota de integração alcança o banco sem um usuário do Supabase

A chave de API e o token de webhook não são usuários do Supabase Auth: não há `auth.uid()`. Duas opções:

| Opção | Como | Risco |
| --- | --- | --- |
| A. Secret key (`service_role`) | Cliente administrativo, filtros no código | Ignora a RLS; um filtro esquecido vaza nota privada (R-001, AM-001) |
| B. Papel Postgres dedicado `feedsm_integracao`, sem `BYPASSRLS` | Conexão direta do servidor; a cada requisição, numa transação, `set local feedsm.origem_id = $1` (valor parametrizado com `set_config('feedsm.origem_id', $1, true)`) e a prova da credencial em `feedsm.origem_prova` (a chave, ou o segredo já conferido na assinatura; `privado.origem_atual()` só aceita a origem se o SHA-256 da prova bater com `hash_chave` ou `hash_prova`, REV-008); políticas RLS específicas desse papel leem a origem e os escopos de `origens_integracao` | Mais políticas para escrever e testar |

**Proposta: opção B** (candidata a ADR). A RLS continua sendo a segunda trava mesmo quando o código erra. A tabela de notas privadas só tem política de `select` para `feedsm_integracao` quando a origem tem o escopo `notas_privadas:ler` (CTRL-041, CTRL-002). O uso de `set_config` com `is_local = true` é recurso do Postgres (https://www.postgresql.org/docs/current/functions-admin.html); o comportamento com o pooler do Supabase em modo transação precisa ser conferido (a verificar em https://supabase.com/docs/guides/database/connecting-to-postgres).

---

## 2. API REST pública versionada (MVP)

### 2.1 Convenções

| Tema | Decisão |
| --- | --- |
| Base | `https://<dominio-da-instalacao>/api/v1/`. Exemplo: `https://servicos.acme.com.br/api/v1/incidentes` |
| Versão | Na URL (`v1`). Mudança incompatível cria `v2`; `v1` fica no ar por pelo menos 12 meses depois do anúncio, com cabeçalho `Deprecation` e `Sunset` (RFC 8594, a verificar o uso de `Deprecation`). Campo novo opcional não muda versão. |
| Nomes | Recursos em português, kebab-case no caminho (`notas-publicas`), `snake_case` no JSON, valores de estado e enums exatamente como no glossário (`em_atendimento`, `P2`). |
| Identificador | O número legível (`INC0004512`) é o identificador público na URL. O `uuid` interno não é exposto. |
| Formato | `application/json; charset=utf-8`. Datas em ISO 8601 UTC (`2026-12-05T14:32:00Z`). |
| Corpo | Máximo 256 KB por requisição (CTRL-010). Acima: 413. |
| Erros | `application/problem+json` (RFC 9457), mensagem em português, sem detalhe técnico (seção 2.6). |
| CORS | Nenhum cabeçalho CORS. A API é para servidor a servidor. Chave de API em navegador é proibida (RN-556). |

### 2.2 Autenticação por chave de API com hash e escopos

Formato da chave: `fsm_<ambiente>_<prefixo>_<segredo>`, por exemplo `fsm_prod_7KQ2M9XA_` seguido de 40 caracteres base62 gerados por CSPRNG (cerca de 238 bits). O valor acima é ilustrativo; nenhuma chave real aparece em documento.

| ID | Regra | Fase |
| --- | --- | --- |
| RN-553 | A chave aparece uma única vez, na criação, no painel de administração. O banco guarda só o `prefixo` (para localizar e exibir) e o `hash_chave` = SHA-256 da chave inteira. SHA-256 sem sal é adequado aqui porque o segredo tem alta entropia e é gerado pelo sistema; senha de pessoa nunca segue esse caminho (CTRL-006). | MVP |
| RN-554 | Envio só por `Authorization: Bearer <chave>`. Chave em query string é recusada com 401 e o evento vai para o alerta de segurança, porque query string vai parar em log. | MVP |
| RN-555 | A linha é localizada no banco pelo prefixo e pelo SHA-256 da chave, na mesma consulta (`public.integracao_autenticar(prefixo, chave)`). Não há comparação em tempo constante: o valor comparado é o hash de uma chave de alta entropia, e o tempo da igualdade não ajuda a adivinhar a chave (REV-025). Prefixo inexistente e hash diferente devolvem a mesma resposta 401. | MVP |
| RN-556 | Toda chave tem: nome, responsável humano, escopos, grupos alcançados (lista não vazia ou "todos os grupos" marcado explicitamente), validade (padrão 365 dias, máximo 730), `ultimo_uso_em`, IPs permitidos (opcional, CIDR). Chave vencida, revogada ou fora do IP devolve 401. | MVP |
| RN-557 | A chave atua como a conta de integração, nunca em nome de um agente. Registros criados por ela têm `origem_integracao_id` e o solicitante informado no corpo (seção 2.4). | MVP |

Escopos (allowlist fechada):

| Escopo | Permite | Observação |
| --- | --- | --- |
| `incidentes:ler` | `GET` de incidentes dos grupos alcançados e do que a origem criou | Sem notas privadas |
| `incidentes:escrever` | Criar e atualizar campos permitidos de incidente | Transições seguem o workflow |
| `notas_publicas:escrever` | Adicionar nota pública | Gera notificação ao solicitante |
| `notas_privadas:ler` | Ler notas privadas dos registros alcançados | Escopo sensível: exige marcação "equivalente a agente" e aprovação de um segundo administrador (RN-558) |
| `notas_privadas:escrever` | Adicionar nota privada | Mesmo cuidado. Ajustado pela spec 0006: os dois escopos de nota privada ainda não podem ser concedidos pelo produto (a criação de origem os recusa até existir a aprovação de RN-558), então as rotas de nota privada respondem 403 |
| `requisicoes:escrever` | Criar REQ com RITM a partir de item de catálogo marcado como "disponível pela API" | Item sensível (RH, segurança) nunca é disponível pela API no MVP |
| `requisicoes:ler` | Consultar REQ e RITM criados pela origem | Não vê SCTASK nem notas privadas |
| `registros:status` | `GET /registros/{numero}/status` para qualquer tipo alcançado | Só estado, prioridade e datas |

| ID | Regra | Fase |
| --- | --- | --- |
| RN-558 | Conceder `notas_privadas:ler` ou `notas_privadas:escrever` exige confirmação de um segundo administrador (ou, em instalação com um único administrador, reautenticação e aviso registrado na auditoria). A tela mostra em vermelho: "Esta chave poderá ler conversas internas dos grupos selecionados." | MVP |

**Critérios de aceite**

> **Dado** a chave "Integração ERP" com o escopo `incidentes:ler` e o grupo "Infraestrutura",
> **Quando** o sistema chama `GET /api/v1/incidentes/INC0004512/notas` e o incidente tem duas notas públicas e três privadas,
> **Então** a resposta 200 traz só as duas notas públicas, sem campo que indique a existência das privadas.

> **Dado** a mesma chave,
> **Quando** ela chama `GET /api/v1/incidentes/INC0004600`, atribuído ao grupo "Acessos e Identidade",
> **Então** a resposta é 404 com `"title": "Registro não encontrado."`, igual à de um número inexistente (CTRL-005, AM-007).

> **Dado** uma chave revogada às 10:00 por Juliana Prado,
> **Quando** ela é usada às 10:01,
> **Então** a resposta é 401 e o evento aparece em "Integrações > Atividade" com o prefixo `7KQ2M9XA` e o IP de origem.

### 2.3 Rate limit, idempotência e paginação

**Rate limit** (contador na tabela `eventos_limite`, nunca em memória do processo: CTRL-009).

| Chave do contador | Limite padrão | Configurável |
| --- | --- | --- |
| `api:leitura:<origem_id>` | 120 requisições por minuto | Sim, até 600 |
| `api:escrita:<origem_id>` | 60 requisições por minuto | Sim, até 300 |
| `api:auth_falha:<ip>` | 20 respostas 401 em 5 minutos, depois 429 por 15 minutos | Não |

Resposta ao estourar: 429 com `Retry-After` em segundos. Cabeçalhos informativos `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (nomes próprios; o padrão `RateLimit` do IETF ainda é rascunho, a verificar em https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/).

**Idempotência** (CTRL-043).

| ID | Regra | Fase |
| --- | --- | --- |
| RN-559 | Todo `POST` aceita `Idempotency-Key` (1 a 128 caracteres, `[A-Za-z0-9_-]`). O FeedSM guarda por 24 horas a tupla `(origem_id, chave, hash do corpo, status, corpo da resposta)`. Repetição com o mesmo corpo devolve a resposta original com `Idempotent-Replayed: true`. Repetição com corpo diferente devolve 422 `"title": "Chave de idempotência já usada com outro conteúdo."`. Requisição concorrente com a mesma chave ainda em processamento devolve 409. | MVP |
| RN-560 | Para `POST /incidentes` e `POST /requisicoes`, o `Idempotency-Key` é obrigatório quando a origem está marcada como "exige idempotência" (padrão ligado para chaves novas). | MVP |

**Paginação**: por cursor opaco. `GET /api/v1/incidentes?limite=50&cursor=eyJ...`. `limite` de 1 a 100, padrão 25. A resposta traz `proximo_cursor` (nulo no fim). Ordenação fixa por `atualizado_em desc, numero desc`; filtros por allowlist (`estado`, `prioridade`, `grupo`, `atualizado_desde`). Valor de filtro inválido devolve 422, não é ignorado, porque integração precisa saber que errou.

### 2.4 Contrato OpenAPI 3.1 (endpoints principais)

O arquivo definitivo será `docs/api/openapi.yaml` na Fase 2. O rascunho abaixo é o contrato desta fase.

```yaml
openapi: 3.1.0
info:
  title: FeedSM API
  version: 1.0.0
  description: >
    API REST pública do FeedSM. Autenticação por chave de API no cabeçalho
    Authorization. Notas privadas só aparecem para chaves com o escopo
    notas_privadas:ler. Erros em application/problem+json (RFC 9457).
servers:
  - url: https://servicos.acme.com.br/api/v1
    description: Exemplo de instalação
security:
  - chaveApi: []
tags:
  - name: incidentes
  - name: requisicoes
  - name: registros
paths:
  /incidentes:
    get:
      tags: [incidentes]
      summary: Lista incidentes alcançados pela chave
      operationId: listarIncidentes
      parameters:
        - $ref: '#/components/parameters/Limite'
        - $ref: '#/components/parameters/Cursor'
        - name: estado
          in: query
          schema:
            $ref: '#/components/schemas/EstadoIncidente'
        - name: atualizado_desde
          in: query
          schema:
            type: string
            format: date-time
      responses:
        '200':
          description: Página de incidentes
          content:
            application/json:
              schema:
                type: object
                required: [itens, proximo_cursor]
                properties:
                  itens:
                    type: array
                    items:
                      $ref: '#/components/schemas/Incidente'
                  proximo_cursor:
                    type: [string, 'null']
        '401': { $ref: '#/components/responses/NaoAutenticado' }
        '422': { $ref: '#/components/responses/Invalido' }
        '429': { $ref: '#/components/responses/MuitasRequisicoes' }
    post:
      tags: [incidentes]
      summary: Cria um incidente
      operationId: criarIncidente
      x-escopos: [incidentes:escrever]
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NovoIncidente'
            example:
              titulo: Lentidão no ERP na filial Campinas
              descricao: Usuários relatam mais de 20 segundos para abrir pedidos.
              solicitante_email: marina.costa@acme.com.br
              impacto: medio
              urgencia: alta
              servico_afetado: ERP
              grupo: Service Desk N1
              referencia_externa: ERP-ALERTA-88231
      responses:
        '201':
          description: Criado
          headers:
            Location:
              schema: { type: string }
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Incidente'
        '400': { $ref: '#/components/responses/JsonInvalido' }
        '401': { $ref: '#/components/responses/NaoAutenticado' }
        '403': { $ref: '#/components/responses/SemEscopo' }
        '409': { $ref: '#/components/responses/EmProcessamento' }
        '413': { $ref: '#/components/responses/CorpoGrande' }
        '422': { $ref: '#/components/responses/Invalido' }
        '429': { $ref: '#/components/responses/MuitasRequisicoes' }
  /incidentes/{numero}:
    parameters:
      - $ref: '#/components/parameters/NumeroIncidente'
    get:
      tags: [incidentes]
      summary: Consulta um incidente
      operationId: consultarIncidente
      x-escopos: [incidentes:ler]
      responses:
        '200':
          description: Incidente
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Incidente'
        '401': { $ref: '#/components/responses/NaoAutenticado' }
        '404': { $ref: '#/components/responses/NaoEncontrado' }
    patch:
      tags: [incidentes]
      summary: Atualiza campos permitidos e o estado de um incidente
      operationId: atualizarIncidente
      x-escopos: [incidentes:escrever]
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
        - name: If-Match
          in: header
          required: false
          description: ETag da última leitura; diferente do atual devolve 412.
          schema: { type: string }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/AtualizacaoIncidente'
            example:
              estado: em_espera
              motivo_espera: aguardando_fornecedor
      responses:
        '200':
          description: Atualizado
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Incidente'
        '401': { $ref: '#/components/responses/NaoAutenticado' }
        '403': { $ref: '#/components/responses/SemEscopo' }
        '404': { $ref: '#/components/responses/NaoEncontrado' }
        '409':
          description: Transição de estado não permitida pelo workflow
          content:
            application/problem+json:
              schema:
                $ref: '#/components/schemas/Problema'
        '412': { $ref: '#/components/responses/VersaoDesatualizada' }
        '422': { $ref: '#/components/responses/Invalido' }
  /incidentes/{numero}/notas:
    parameters:
      - $ref: '#/components/parameters/NumeroIncidente'
    get:
      tags: [incidentes]
      summary: Lista notas. Privadas só com o escopo notas_privadas:ler.
      operationId: listarNotas
      x-escopos: [incidentes:ler]
      parameters:
        - $ref: '#/components/parameters/Limite'
        - $ref: '#/components/parameters/Cursor'
      responses:
        '200':
          description: Notas visíveis para a chave
          content:
            application/json:
              schema:
                type: object
                required: [itens, proximo_cursor]
                properties:
                  itens:
                    type: array
                    items:
                      $ref: '#/components/schemas/Nota'
                  proximo_cursor:
                    type: [string, 'null']
        '404': { $ref: '#/components/responses/NaoEncontrado' }
  /incidentes/{numero}/notas-publicas:
    parameters:
      - $ref: '#/components/parameters/NumeroIncidente'
    post:
      tags: [incidentes]
      summary: Adiciona nota pública (vai ao solicitante)
      operationId: adicionarNotaPublica
      x-escopos: [notas_publicas:escrever]
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NovaNota'
            example:
              texto: O fornecedor confirmou a janela de correção para hoje às 18:00.
      responses:
        '201':
          description: Criada
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Nota'
        '403': { $ref: '#/components/responses/SemEscopo' }
        '404': { $ref: '#/components/responses/NaoEncontrado' }
        '422': { $ref: '#/components/responses/Invalido' }
  /incidentes/{numero}/notas-privadas:
    parameters:
      - $ref: '#/components/parameters/NumeroIncidente'
    post:
      tags: [incidentes]
      summary: Adiciona nota privada (só times)
      description: >-
        Ajustado pela spec 0006: exige o escopo sensível notas_privadas:escrever
        (RN-558), que o produto ainda não concede (a criação de origem recusa
        escopo sensível até existir a aprovação do segundo administrador).
        Hoje a rota responde 403 a toda origem criada pelo produto.
      operationId: adicionarNotaPrivada
      x-escopos: [notas_privadas:escrever]
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NovaNota'
      responses:
        '201':
          description: Criada
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Nota'
        '403': { $ref: '#/components/responses/SemEscopo' }
        '404': { $ref: '#/components/responses/NaoEncontrado' }
  /requisicoes:
    post:
      tags: [requisicoes]
      summary: Cria uma requisição com um ou mais itens de catálogo
      operationId: criarRequisicao
      x-escopos: [requisicoes:escrever]
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/NovaRequisicao'
            example:
              solicitante_email: renata.alves@acme.com.br
              itens:
                - item_catalogo: notebook-padrao
                  beneficiario_email: lucas.ferreira@acme.com.br
                  variaveis:
                    modelo: 14 polegadas
                    sistema_operacional: Windows 11
                    justificativa: Admissão em 08/12/2026
      responses:
        '201':
          description: Criada
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Requisicao'
        '403': { $ref: '#/components/responses/SemEscopo' }
        '422': { $ref: '#/components/responses/Invalido' }
  /registros/{numero}/status:
    parameters:
      - name: numero
        in: path
        required: true
        schema:
          type: string
          pattern: '^(REQ|RITM|SCTASK|INC|ITASK|PRB|PTASK|CHG|CTASK)[0-9]{7}$'
    get:
      tags: [registros]
      summary: Estado resumido de qualquer registro alcançado pela chave
      operationId: consultarStatus
      x-escopos: [registros:status]
      responses:
        '200':
          description: Estado
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/StatusRegistro'
              example:
                numero: RITM0001311
                tipo: item_requisicao
                estado: em_atendimento
                prioridade: P3
                atualizado_em: '2026-12-05T13:10:00Z'
                sla_vence_em: '2026-12-08T20:00:00Z'
        '404': { $ref: '#/components/responses/NaoEncontrado' }
components:
  securitySchemes:
    chaveApi:
      type: http
      scheme: bearer
      description: 'Chave no formato fsm_<ambiente>_<prefixo>_<segredo>.'
  parameters:
    NumeroIncidente:
      name: numero
      in: path
      required: true
      schema:
        type: string
        # Ajustado pela spec 0006: sete dígitos ou mais (privado.gerar_numero
        # passa de INC9999999 para INC10000000); a implementação aceita até 12.
        pattern: '^INC[0-9]{7,}$'
    Limite:
      name: limite
      in: query
      schema:
        type: integer
        minimum: 1
        maximum: 100
        default: 25
    Cursor:
      name: cursor
      in: query
      schema:
        type: string
        maxLength: 512
    IdempotencyKey:
      name: Idempotency-Key
      in: header
      required: false
      schema:
        type: string
        pattern: '^[A-Za-z0-9_-]{1,128}$'
  schemas:
    EstadoIncidente:
      type: string
      enum: [novo, em_atendimento, em_espera, resolvido, fechado, cancelado]
    Prioridade:
      type: string
      enum: [P1, P2, P3, P4]
    Nivel:
      type: string
      enum: [alto, medio, baixo]
    NivelUrgencia:
      type: string
      enum: [alta, media, baixa]
    NovoIncidente:
      type: object
      additionalProperties: false
      required: [titulo, solicitante_email]
      properties:
        titulo: { type: string, minLength: 1, maxLength: 200 }
        descricao: { type: string, maxLength: 20000 }
        solicitante_email: { type: string, format: email, maxLength: 254 }
        impacto: { $ref: '#/components/schemas/Nivel' }
        urgencia: { $ref: '#/components/schemas/NivelUrgencia' }
        # Ajustado pela spec 0006: servico_afetado e referencia_externa são
        # aceitos e guardados na nota privada de abertura ("Serviço afetado
        # informado pela integração: ...", "Referência externa: ..."), não em
        # coluna: tarefas não tem a referência e o papel não lê servicos.
        servico_afetado: { type: string, maxLength: 120 }
        grupo: { type: string, maxLength: 120 }
        referencia_externa: { type: string, maxLength: 200 }
    AtualizacaoIncidente:
      type: object
      additionalProperties: false
      minProperties: 1
      properties:
        estado: { $ref: '#/components/schemas/EstadoIncidente' }
        motivo_espera:
          type: string
          enum: [aguardando_usuario, aguardando_fornecedor, aguardando_mudanca, aguardando_aprovacao, outro]
        impacto: { $ref: '#/components/schemas/Nivel' }
        urgencia: { $ref: '#/components/schemas/NivelUrgencia' }
        grupo: { type: string, maxLength: 120 }
        codigo_resolucao: { type: string, maxLength: 60 }
        nota_resolucao: { type: string, maxLength: 5000 }
    Incidente:
      type: object
      required: [numero, titulo, estado, prioridade, criado_em, atualizado_em]
      properties:
        numero: { type: string, examples: [INC0004512] }
        titulo: { type: string }
        descricao: { type: string }
        estado: { $ref: '#/components/schemas/EstadoIncidente' }
        motivo_espera: { type: [string, 'null'] }
        impacto: { $ref: '#/components/schemas/Nivel' }
        urgencia: { $ref: '#/components/schemas/NivelUrgencia' }
        prioridade: { $ref: '#/components/schemas/Prioridade' }
        grupo: { type: [string, 'null'] }
        # Ajustado pela spec 0006: a resposta ainda não traz responsavel_nome,
        # servico_afetado, referencia_externa, sla_vence_em nem url (os dois
        # do meio ficam na nota de abertura; os outros dependem de leituras
        # que o papel de integração não tem e da tela do registro).
        responsavel_nome: { type: [string, 'null'] }
        servico_afetado: { type: [string, 'null'] }
        referencia_externa: { type: [string, 'null'] }
        canal_abertura: { type: string, enum: [api, webhook, monitoramento, email, portal, agente] }
        criado_em: { type: string, format: date-time }
        atualizado_em: { type: string, format: date-time }
        sla_vence_em: { type: [string, 'null'], format: date-time }
        url: { type: string, format: uri }
    NovaNota:
      type: object
      additionalProperties: false
      required: [texto]
      properties:
        texto: { type: string, minLength: 1, maxLength: 20000 }
    Nota:
      type: object
      required: [id, visibilidade, texto, criado_em]
      properties:
        # Ajustado pela spec 0006: o id é o número da linha (bigint) em texto,
        # por exemplo "35", não uuid; as tabelas de notas usam bigint.
        id: { type: string, examples: ['35'] }
        visibilidade: { type: string, enum: [publica, privada] }
        texto: { type: string }
        autor_nome: { type: string }
        criado_em: { type: string, format: date-time }
    NovaRequisicao:
      type: object
      additionalProperties: false
      required: [solicitante_email, itens]
      properties:
        solicitante_email: { type: string, format: email, maxLength: 254 }
        itens:
          type: array
          minItems: 1
          maxItems: 20
          items:
            type: object
            additionalProperties: false
            required: [item_catalogo]
            properties:
              item_catalogo: { type: string, maxLength: 120, description: Slug do item }
              beneficiario_email: { type: string, format: email, maxLength: 254 }
              quantidade: { type: integer, minimum: 1, maximum: 50, default: 1 }
              variaveis:
                type: object
                description: Validado contra o formulário dinâmico do item no servidor.
                additionalProperties: true
    Requisicao:
      type: object
      required: [numero, estado, itens]
      properties:
        numero: { type: string, examples: [REQ0001024] }
        estado: { type: string, enum: [aberta, concluida, cancelada] }
        itens:
          type: array
          items:
            type: object
            properties:
              numero: { type: string, examples: [RITM0001311] }
              item_catalogo: { type: string }
              estado: { type: string }
              beneficiario_email: { type: string }
    StatusRegistro:
      type: object
      required: [numero, tipo, estado, atualizado_em]
      properties:
        numero: { type: string }
        tipo: { type: string }
        estado: { type: string }
        prioridade: { type: [string, 'null'] }
        atualizado_em: { type: string, format: date-time }
        sla_vence_em: { type: [string, 'null'], format: date-time }
    Problema:
      type: object
      description: RFC 9457
      required: [type, title, status]
      properties:
        type: { type: string, format: uri }
        title: { type: string }
        status: { type: integer }
        detail: { type: string }
        instance: { type: string }
        codigo: { type: string }
        id_correlacao: { type: string }
        erros:
          type: object
          additionalProperties:
            type: array
            items: { type: string }
  responses:
    JsonInvalido:
      description: Corpo não é JSON
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    NaoAutenticado:
      description: Chave ausente, inválida, vencida ou revogada
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    SemEscopo:
      description: A chave não tem o escopo exigido
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    NaoEncontrado:
      description: Inexistente ou fora do alcance da chave (mesma resposta)
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    EmProcessamento:
      description: Requisição com a mesma Idempotency-Key em andamento
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    CorpoGrande:
      description: Corpo acima de 256 KB
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    VersaoDesatualizada:
      description: If-Match diferente do ETag atual
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    Invalido:
      description: Campos fora do esquema
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
    MuitasRequisicoes:
      description: Limite excedido
      headers:
        Retry-After:
          schema: { type: integer }
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problema' }
```

Regras do contrato:

| ID | Regra | Fase |
| --- | --- | --- |
| RN-561 | `prioridade` nunca é aceita na entrada: é derivada de `impacto` x `urgencia` pela matriz (ver RN-300 em diante). Sem `impacto` e `urgencia`, valem os padrões da origem (padrão `medio`/`media`, P3). | MVP |
| RN-562 | `solicitante_email` precisa ser de um usuário ativo da instalação. Desconhecido devolve 422 com `"erros": {"solicitante_email": ["Usuário não encontrado ou inativo."]}`. A API não cria usuário. Como a chave já é credencial privilegiada, essa resposta não é tratada como enumeração; mesmo assim conta no limite de escrita. | MVP |
| RN-563 | `variaveis` do RITM é validado no servidor contra o formulário dinâmico do item (obrigatórias, tipos, condicionais). Variável desconhecida é recusada (422), não ignorada. | MVP |

### 2.5 Exemplo de chamada

```bash
curl -sS -X POST "https://servicos.acme.com.br/api/v1/incidentes" \
  -H "Authorization: Bearer $FEEDSM_CHAVE_API" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: erp-88231" \
  -d '{"titulo":"Lentidão no ERP na filial Campinas","solicitante_email":"marina.costa@acme.com.br","impacto":"medio","urgencia":"alta","grupo":"Service Desk N1"}'
```

Resposta 201:

```json
{
  "numero": "INC0004512",
  "titulo": "Lentidão no ERP na filial Campinas",
  "estado": "novo",
  "impacto": "medio",
  "urgencia": "alta",
  "prioridade": "P2",
  "grupo": "Service Desk N1",
  "responsavel_nome": null,
  "canal_abertura": "api",
  "criado_em": "2026-12-05T14:32:00Z",
  "atualizado_em": "2026-12-05T14:32:00Z",
  "sla_vence_em": "2026-12-05T22:32:00Z",
  "url": "https://servicos.acme.com.br/incidentes/INC0004512"
}
```

### 2.6 Erros padronizados

| Status | `codigo` | `title` (pt-BR) |
| --- | --- | --- |
| 400 | `json_invalido` | JSON inválido. |
| 401 | `nao_autenticado` | Credencial ausente ou inválida. |
| 403 | `sem_escopo` | A chave não tem permissão para esta operação. |
| 404 | `nao_encontrado` | Registro não encontrado. |
| 409 | `transicao_invalida` | Esta mudança de estado não é permitida agora. |
| 409 | `idempotencia_em_andamento` | Uma requisição com esta chave de idempotência ainda está em processamento. |
| 412 | `versao_desatualizada` | O registro mudou desde a sua última leitura. |
| 413 | `corpo_grande` | O corpo da requisição passa de 256 KB. |
| 422 | `invalido` | Há campos inválidos. (com `erros` por campo) |
| 429 | `limite_excedido` | Muitas requisições. Tente de novo em alguns segundos. |
| 500 | `erro_interno` | Não foi possível concluir a operação. |

Todo erro traz `id_correlacao` (UUID), que também vai para o log, para o suporte achar o detalhe sem expô-lo (CTRL-045).

```json
{
  "type": "https://servicos.acme.com.br/api/v1/erros/transicao_invalida",
  "title": "Esta mudança de estado não é permitida agora.",
  "status": 409,
  "detail": "Incidente fechado não pode voltar para em_atendimento.",
  "codigo": "transicao_invalida",
  "id_correlacao": "5b1f3c6e-2a0d-4e57-9d8e-0c2f6a8b7e11"
}
```

---

## 3. Webhooks de entrada com token por origem (MVP)

### 3.1 Endereço e autenticação

Cada origem tem uma URL própria com um identificador público não sequencial e um segredo que **não** vai na URL:

`POST https://servicos.acme.com.br/api/v1/webhooks/entrada/whk_3mF8qL2zT9`

| Modo de autenticação | Como a origem envia | Quando usar |
| --- | --- | --- |
| `token_cabecalho` | `Authorization: Bearer <token>` (ou cabeçalho configurável `X-FeedSM-Token`) | Origens que só permitem cabeçalho fixo. Alertmanager (`http_config.authorization`, conferido na doc citada). |
| `hmac_sha256` | Assinatura HMAC-SHA256 do corpo (com timestamp quando a origem suporta) num cabeçalho configurável | Origens que assinam. Grafana (`X-Grafana-Alerting-Signature`, `timestamp:corpo`, conferido na doc citada). |
| `basic` | `Authorization: Basic` | Só quando a origem não oferece outro. Grafana e Alertmanager oferecem, mas não é o padrão do FeedSM. |

| ID | Regra | Fase |
| --- | --- | --- |
| RN-564 | O segredo da origem nunca vai na URL, porque URL aparece em log de proxy, histórico e captura de tela. O identificador `whk_...` sozinho não autentica. | MVP |
| RN-565 | Token de cabeçalho: gerado pelo FeedSM (32 bytes, base64url), exibido uma vez, guardado como SHA-256 (CTRL-007). Segredo HMAC: precisa ser recuperável para recalcular a assinatura, então é guardado cifrado (CTRL-018), nunca em texto claro. Ajustado pela spec 0006: a origem de webhook nasce com o escopo `incidentes:escrever` (a política de inserção em `tarefas` do papel de integração o exige para o INC do alerta) e a criação recusa origem de webhook sem solicitante padrão (RN-551). | MVP |
| RN-566 | Com HMAC e timestamp, mensagem com timestamp a mais de 5 minutos do relógio do servidor é recusada (proteção contra replay). Sem timestamp (origem que não envia), a deduplicação (seção 5) é a proteção contra replay. | MVP |
| RN-567 | Falha de autenticação devolve 401 sem corpo explicativo e conta em `webhook:auth_falha:<origem_id>`; 10 falhas em 5 minutos geram alerta ao administrador (CTRL-032). Origem `suspensa` devolve 401 igual, sem revelar o estado. | MVP |
| RN-568 | Limites por origem: 600 requisições por minuto, corpo até 1 MB, até 500 alertas por requisição; excedente devolve 429 ou 413. A resposta de sucesso é 202 com `{"recebido": true, "id_entrega": "<uuid>"}`: o processamento (mapeamento, deduplicação, criação) é assíncrono pela fila interna, para responder rápido à origem. Ajustado pela spec 0006: o processamento roda na própria requisição, logo depois de gravar a entrega, porque a prova da origem só vale na transação que autenticou (REV-008; ADR 0031); entrega presa em `processando` por mais de 15 minutos vira `erro` pelo tique e não é reprocessada. | MVP |

### 3.2 Payload genérico do FeedSM

Origem sem predefinição pode mandar direto o formato nativo, que não precisa de mapeamento:

```json
{
  "versao": "1",
  "evento": "alerta",
  "status": "disparado",
  "chave_deduplicacao": "zabbix:srv-db-01:disk_full",
  "chave_correlacao": "cluster-pagamentos",
  "titulo": "Disco acima de 95% em srv-db-01",
  "descricao": "Volume /var/lib/postgresql com 96,4% ocupado.",
  "impacto": "alto",
  "urgencia": "alta",
  "servico_afetado": "Pagamentos",
  "grupo": "Infraestrutura",
  "link_origem": "https://monitoramento.acme.com.br/host/srv-db-01",
  "ocorrido_em": "2026-12-05T03:12:44Z",
  "detalhes": { "host": "srv-db-01", "valor": 96.4 }
}
```

`status` aceita `disparado` e `resolvido`. `detalhes` é guardado como JSON (até 32 KB) e exibido como texto escapado na nota privada de abertura, nunca interpretado como HTML ou Markdown (CTRL-012).

### 3.3 Mapeador configurável de payload

**Decisão: subconjunto de JSONPath (RFC 9535) para extrair valores, mais um modelo de texto simples com marcadores `{{ caminho }}` para compor título e descrição, mais tabelas de conversão de valores.** Nada de linguagem de expressão com lógica (JavaScript, JSONata completo, Liquid).

| Opção | Prós | Contras |
| --- | --- | --- |
| JSONPath, subconjunto (escolhida) | Norma publicada (RFC 9535), conhecida de quem configura monitoramento, avaliação previsível, fácil de limitar | Sem lógica condicional; resolvido pelas tabelas de conversão |
| JSONata ou JMESPath completo | Expressivo | Superfície grande, custo de CPU imprevisível, mais difícil de testar |
| JavaScript configurável | Tudo é possível | Execução de código do administrador no servidor: inaceitável em N3 (AM-009) |

Subconjunto permitido (CTRL-011): raiz `$`, filho por ponto (`$.labels.alertname`) e por colchete com aspas (`$.labels['app.kubernetes.io/name']`), índice de lista (`$.alerts[0]`), curinga de lista (`$.alerts[*]`) apenas na expressão `iterar_em`. Proibido: filtros `?()`, descida recursiva `..`, fatias, funções. Limites: caminho até 256 caracteres, profundidade até 16, valor extraído truncado em 20.000 caracteres. A implementação é uma função própria pequena e testada, sem biblioteca que avalie expressões arbitrárias (escolha da biblioteca, se houver, a verificar pelo protocolo de verificação da skill).

Estrutura de um mapeamento (guardado em `mapeamentos_integracao`, versionado):

```json
{
  "nome": "Alertmanager padrão",
  "iterar_em": "$.alerts[*]",
  "campos": {
    "status":            { "caminho": "$.status", "converter": { "firing": "disparado", "resolved": "resolvido" } },
    "chave_deduplicacao":{ "modelo": "am:{{ $.fingerprint }}" },
    "chave_correlacao":  { "modelo": "am:{{ $$.groupKey }}" },
    "titulo":            { "modelo": "[{{ $.labels.severity }}] {{ $.labels.alertname }} em {{ $.labels.instance }}" },
    "descricao":         { "modelo": "{{ $.annotations.summary }}\n\n{{ $.annotations.description }}" },
    "impacto":           { "caminho": "$.labels.severity", "converter": { "critical": "alto", "warning": "medio", "info": "baixo" }, "padrao": "medio" },
    "urgencia":          { "caminho": "$.labels.severity", "converter": { "critical": "alta", "warning": "media", "info": "baixa" }, "padrao": "media" },
    "servico_afetado":   { "caminho": "$.labels.service", "padrao": "Não informado" },
    "grupo":             { "caminho": "$.labels.team", "converter": { "infra": "Infraestrutura", "dba": "Banco de Dados" }, "padrao": "Service Desk N1" },
    "link_origem":       { "caminho": "$.generatorURL" },
    "ocorrido_em":       { "caminho": "$.startsAt" }
  }
}
```

`$` é o item da iteração; `$$` é a raiz da mensagem. O resultado do mapeamento é validado com o mesmo esquema do payload genérico (seção 3.2) antes de chegar ao serviço de registros: valor fora do enum vira o `padrao`; sem padrão, a entrega vai para "Entregas com erro" com o motivo, e nada é criado.

| ID | Regra | Fase |
| --- | --- | --- |
| RN-569 | O valor extraído é sempre tratado como texto não confiável: entra em parâmetro vinculado, nunca em SQL, nome de tabela, caminho de arquivo, URL de destino ou HTML (CTRL-010, CTRL-012, AM-009). `grupo` só é aceito se casar com um grupo existente e permitido à origem; senão usa o grupo padrão da origem. | MVP |
| RN-570 | O painel de administração tem "Testar mapeamento": cola um payload de exemplo e mostra o resultado e os erros, sem criar registro. As últimas 50 entregas de cada origem ficam guardadas 7 dias (corpo truncado em 64 KB, sem cabeçalhos de autenticação) para depuração e reprocessamento. | MVP |

### 3.4 Predefinição Alertmanager (MVP)

Autenticação: `token_cabecalho`. Configuração no Alertmanager (formato de `webhook_config` e `http_config.authorization` conferidos na doc citada; o arquivo de credencial evita o token no YAML versionado):

```yaml
receivers:
  - name: feedsm
    webhook_configs:
      - url: https://servicos.acme.com.br/api/v1/webhooks/entrada/whk_3mF8qL2zT9
        send_resolved: true
        http_config:
          authorization:
            type: Bearer
            credentials_file: /etc/alertmanager/segredos/feedsm-token
```

Payload de exemplo. Montado a partir dos campos documentados (versão `"4"`; nomes dos campos conferidos na doc citada; valores fictícios). Não é cópia literal da documentação:

```json
{
  "version": "4",
  "groupKey": "{}:{alertname=\"PostgresReplicationLag\"}",
  "truncatedAlerts": 0,
  "status": "firing",
  "receiver": "feedsm",
  "groupLabels": { "alertname": "PostgresReplicationLag" },
  "commonLabels": { "alertname": "PostgresReplicationLag", "severity": "critical", "service": "Pagamentos", "team": "dba" },
  "commonAnnotations": { "summary": "Réplica atrasada mais de 60 s" },
  "externalURL": "https://alertmanager.acme.com.br",
  "alerts": [
    {
      "status": "firing",
      "labels": { "alertname": "PostgresReplicationLag", "severity": "critical", "instance": "srv-db-02:9187", "service": "Pagamentos", "team": "dba" },
      "annotations": { "summary": "Réplica atrasada mais de 60 s", "description": "Atraso atual de 184 segundos na réplica srv-db-02." },
      "startsAt": "2026-12-05T03:10:00Z",
      "endsAt": "0001-01-01T00:00:00Z",
      "generatorURL": "https://prometheus.acme.com.br/graph?g0.expr=pg_replication_lag%3E60",
      "fingerprint": "b7c1e2a94f3d0a11"
    }
  ]
}
```

A doc também lista o campo `notification_reason` no corpo; o mapeador ignora campos não mapeados. Mapeamento: o da seção 3.3. Resultado:

| Campo FeedSM | Valor |
| --- | --- |
| `titulo` | `[critical] PostgresReplicationLag em srv-db-02:9187` |
| `impacto` / `urgencia` / prioridade | `alto` / `alta` / P1 |
| `grupo` | Banco de Dados |
| `chave_deduplicacao` | `am:b7c1e2a94f3d0a11` |
| `chave_correlacao` | `am:{}:{alertname="PostgresReplicationLag"}` |

### 3.5 Predefinição Grafana (MVP)

Autenticação: `hmac_sha256`, cabeçalho `X-Grafana-Alerting-Signature`, cabeçalho de timestamp configurado como `X-Grafana-Alerting-Timestamp` (o nome do cabeçalho de timestamp é escolhido no Grafana; conferido que ele é opcional e entra na assinatura como `timestamp + ":" + corpo`). O FeedSM recalcula `hex(HMAC-SHA256(segredo, timestamp + ":" + corpo_bruto))` sobre os bytes recebidos, antes de qualquer `JSON.parse`, e compara em tempo constante. Se o cliente quiser não usar HMAC, o modo `token_cabecalho` (cabeçalho Authorization do Grafana) também é aceito.

Payload de exemplo. Montado a partir dos campos documentados; valores fictícios:

```json
{
  "receiver": "feedsm",
  "status": "firing",
  "orgId": 1,
  "alerts": [
    {
      "status": "firing",
      "labels": { "alertname": "Erro 5xx alto no checkout", "grafana_folder": "Loja", "severity": "warning", "service": "Checkout", "team": "infra" },
      "annotations": { "summary": "Taxa de 5xx em 7,2% nos últimos 5 minutos" },
      "startsAt": "2026-12-05T11:42:00Z",
      "endsAt": "0001-01-01T00:00:00Z",
      "values": { "B": 7.2 },
      "generatorURL": "https://grafana.acme.com.br/alerting/grafana/f3k9/view",
      "fingerprint": "4e2a91c07d55b3f8",
      "silenceURL": "https://grafana.acme.com.br/alerting/silence/new?alertmanager=grafana",
      "dashboardURL": "https://grafana.acme.com.br/d/loja-checkout",
      "panelURL": "https://grafana.acme.com.br/d/loja-checkout?viewPanel=4"
    }
  ],
  "groupLabels": { "alertname": "Erro 5xx alto no checkout" },
  "commonLabels": { "alertname": "Erro 5xx alto no checkout", "severity": "warning" },
  "commonAnnotations": {},
  "externalURL": "https://grafana.acme.com.br/",
  "version": "1",
  "groupKey": "{}/{}:{alertname=\"Erro 5xx alto no checkout\"}",
  "truncatedAlerts": 0,
  "title": "[FIRING:1] Erro 5xx alto no checkout",
  "state": "alerting",
  "message": "Taxa de 5xx em 7,2% nos últimos 5 minutos"
}
```

O valor exato de `version` enviado pelo Grafana não foi conferido (a verificar na página citada); o mapeador não depende dele.

Mapeamento Grafana (difere do Alertmanager em três campos):

```json
{
  "nome": "Grafana padrão",
  "iterar_em": "$.alerts[*]",
  "campos": {
    "status":             { "caminho": "$.status", "converter": { "firing": "disparado", "resolved": "resolvido" } },
    "chave_deduplicacao": { "modelo": "gf:{{ $.fingerprint }}" },
    "chave_correlacao":   { "modelo": "gf:{{ $$.groupKey }}" },
    "titulo":             { "modelo": "{{ $.labels.alertname }} ({{ $.labels.grafana_folder }})" },
    "descricao":          { "modelo": "{{ $.annotations.summary }}\nPainel: {{ $.panelURL }}" },
    "impacto":            { "caminho": "$.labels.severity", "converter": { "critical": "alto", "warning": "medio" }, "padrao": "medio" },
    "urgencia":           { "caminho": "$.labels.severity", "converter": { "critical": "alta", "warning": "media" }, "padrao": "media" },
    "servico_afetado":    { "caminho": "$.labels.service", "padrao": "Não informado" },
    "grupo":              { "caminho": "$.labels.team", "converter": { "infra": "Infraestrutura" }, "padrao": "Service Desk N1" },
    "link_origem":        { "caminho": "$.generatorURL" },
    "ocorrido_em":        { "caminho": "$.startsAt" }
  }
}
```

**Critérios de aceite**

> **Dado** a origem Grafana `whk_8pR2vN4kQ1` com segredo HMAC configurado,
> **Quando** chega uma entrega cuja assinatura foi calculada com outro segredo,
> **Então** a resposta é 401, nenhum registro é criado e a tela da origem mostra "1 falha de autenticação nas últimas 24 h".

> **Dado** a mesma origem,
> **Quando** chega uma entrega com assinatura válida e timestamp de 12 minutos atrás,
> **Então** a resposta é 401 (RN-566).

> **Dado** o payload Alertmanager da seção 3.4,
> **Quando** ele é recebido pela primeira vez,
> **Então** nasce o INC0004513 com prioridade P1, grupo "Banco de Dados", `canal_abertura = monitoramento`, e uma nota privada automática com os rótulos e o link do Prometheus.

### 3.6 Demais conectores (Fase 2)

Entram como predefinições do mesmo mapeador (P-009). Os formatos não foram conferidos nesta fase: cada um vira "a verificar" na spec da Fase 2.

| Origem | Autenticação provável | Chave de dedup provável | Onde conferir |
| --- | --- | --- | --- |
| Zabbix (media type Webhook) | Token em cabeçalho definido no script do media type | ID do evento de problema | https://www.zabbix.com/documentation/current/en/manual/config/notifications/media/webhook (a verificar) |
| Datadog (Webhooks integration) | Cabeçalho customizado configurável | ID do alerta mais escopo | https://docs.datadoghq.com/integrations/webhooks/ (a verificar) |
| Amazon CloudWatch via SNS | Assinatura da mensagem SNS e confirmação de assinatura (`SubscriptionConfirmation`) | `AlarmName` mais região | https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html (a verificar) |
| UptimeRobot | Cabeçalho ou parâmetro de alerta configurável | ID do monitor | https://uptimerobot.com/api/ (a verificar) |
| CI/CD (GitHub Actions, GitLab) para mudança | Assinatura do provedor (GitHub `X-Hub-Signature-256`, a verificar) | ID da execução | https://docs.github.com/en/webhooks (a verificar) |

O caso CI/CD cria ou atualiza CHG (mudança padrão a partir de modelo) e não INC; a regra de negócio fica com RN-250 em diante.

---

## 4. Fluxo de processamento de um alerta

```mermaid
sequenceDiagram
  participant O as Origem
  participant R as Rota /webhooks/entrada
  participant F as Fila interna
  participant P as Processador
  participant S as Serviço de registros
  O->>R: POST (corpo, credencial)
  R->>R: autentica, limita taxa e tamanho
  R->>F: grava entrega (corpo bruto, origem)
  R-->>O: 202 recebido
  F->>P: entrega pendente
  P->>P: mapeia e valida
  loop cada alerta
    P->>P: busca chave_deduplicacao
    alt já existe alerta aberto com a chave
      P->>S: incrementa ocorrências, atualiza visto_em
    else existe INC aberto com a chave_correlacao na janela
      P->>S: anexa alerta ao INC, nota privada
    else
      P->>S: cria INC e alerta
    end
    opt status resolvido
      P->>S: marca alerta resolvido e avalia auto-resolução
    end
  end
```

A fila interna é a tabela `entregas_recebidas` (estado e tentativas), com a mesma reserva por `for update skip locked` das filas de saída. Conforme a ADR 0020 ([filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md), SD-122 a SD-124), a rota grava o corpo bruto, responde 202 e processa no `after()`; a etapa `entradas` do tique processa as sobras a cada minuto no Pro.

---

## 5. Deduplicação, correlação e auto-resolução (MVP)

Tabela `eventos_recebidos` ([esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql)): `id`, `origem_id`, `chave_deduplicacao`, `chave_correlacao`, `tarefa_id`, `estado` (`disparado`, `resolvido`), `ocorrencias`, `primeiro_em`, `visto_em`, `resolvido_em`, `ultimo_payload` (JSON truncado), `ultima_entrega_id`. Índice único parcial em `(origem_id, chave_deduplicacao) where estado = 'disparado'`. A entrega bruta fica antes em `entregas_recebidas`.

| ID | Regra | Fase |
| --- | --- | --- |
| RN-571 | **Deduplicação.** Chave = `origem_id` + `chave_deduplicacao` (fingerprint do alerta nas predefinições). Se já existe alerta `disparado` com a chave, a nova ocorrência só incrementa `ocorrencias` e `visto_em`; nenhum INC novo e nenhuma notificação nova. Janela: enquanto o alerta estiver `disparado`, sem limite de tempo. | MVP |
| RN-572 | **Reincidência.** Alerta com a mesma chave que volta a disparar até 4 horas (configurável de 0 a 72) depois de o INC ir a `resolvido` reabre o INC, se o workflow permitir a transição `resolvido` para `em_atendimento` (confirmar em `04-workflows/`), com nota privada "Alerta voltou a disparar às 03:41". Se o INC já estiver `fechado`, ou passou da janela, nasce INC novo com vínculo `relacionado` ao anterior. | MVP |
| RN-573 | **Correlação.** Alerta novo (chave de dedup diferente) cuja `chave_correlacao` casa com a de um alerta ligado a INC não terminal, aberto há no máximo 30 minutos (configurável de 0 a 240; 0 desliga), é anexado a esse INC em vez de criar outro. O INC recebe nota privada com o resumo do alerta e a prioridade sobe se a do novo alerta for maior; nunca desce automaticamente. | MVP |
| RN-574 | **Auto-resolução sem intervenção humana.** Quando todos os alertas ligados ao INC estão `resolvido` e **nenhum humano interveio** no INC, ele vai a `resolvido` com `codigo_resolucao = resolvido_pela_origem` e nota pública padrão "Alerta normalizado na origem às 04:02. Se o problema continuar, responda a esta mensagem." Depois segue o prazo de confirmação normal (`resolvido` para `fechado`, glossário). | MVP |
| RN-575 | **Intervenção humana**, para a RN-574, é qualquer evento de auditoria com ator humano no INC depois da criação: nota pública ou privada, mudança de estado, de responsável, de grupo, de prioridade, de impacto ou urgência, vínculo com PRB ou CHG. Visualização não conta. Com intervenção, a resolução do alerta só gera nota privada "Todos os alertas ligados foram normalizados na origem às 04:02. Avalie a resolução." e notifica o responsável. | MVP |
| RN-576 | Origem pode desligar a auto-resolução (padrão ligado para predefinições de monitoramento, desligado para o payload genérico). | MVP |

**Critérios de aceite**

> **Dado** o INC0004513 criado pelo alerta `am:b7c1e2a94f3d0a11` às 03:10, sem nenhuma ação humana,
> **Quando** chega o mesmo alerta com `status: resolved` às 04:02,
> **Então** o INC vai a `resolvido` com `codigo_resolucao = resolvido_pela_origem`, o solicitante padrão da origem (RN-551) recebe a nota pública padrão, e o relógio de SLA de resolução para às 04:02.

> **Dado** o mesmo cenário, mas o agente Carlos Mendes adicionou uma nota privada às 03:25,
> **Quando** o alerta resolvido chega às 04:02,
> **Então** o INC continua `em_atendimento`, recebe a nota privada de RN-575, e Carlos recebe a notificação.

> **Dado** o INC0004513 aberto às 03:10 com chave de correlação `am:{}:{alertname="PostgresReplicationLag"}`,
> **Quando** às 03:20 chega um alerta com fingerprint diferente e a mesma chave de correlação,
> **Então** nenhum INC novo é criado, o INC0004513 passa a ter 2 alertas e uma nota privada nova.

> **Dado** 40 entregas idênticas do mesmo alerta em 10 minutos,
> **Quando** todas são processadas,
> **Então** existe um único INC, o alerta mostra `ocorrencias = 40` e o grupo recebeu uma única notificação.

---

## 6. E-mail para ticket (MVP, provedor a verificar: L-001)

### 6.1 Endereços

| Endereço (exemplo) | Destino |
| --- | --- |
| `servicedesk@suporte.acme.com.br` | Portal "Serviços de TI", INC no grupo Service Desk N1 |
| `rh@suporte.acme.com.br` | Portal "Gente e Gestão", restrição de item sensível ligada |
| `infra@suporte.acme.com.br` | Grupo Infraestrutura |

Cada endereço é uma linha de `origens_integracao` do tipo `email` com: portal, tipo de registro criado (INC por padrão; RITM de um item "Solicitação genérica por e-mail" opcional), grupo padrão, política de remetente desconhecido, e assinatura de resposta. Subdomínio próprio (`suporte.`) para o MX do provedor, sem mexer no e-mail corporativo do cliente.

### 6.2 Fluxo

```mermaid
flowchart TD
  A[Provedor recebe e chama /api/v1/webhooks/email-entrada] --> B{Credencial do provedor válida?}
  B -- não --> X[401, alerta]
  B -- sim --> C{Resposta automática ou loop? RN-579}
  C -- sim --> Q[Descarta e registra, sem resposta]
  C -- não --> D{Autenticação SPF/DKIM/DMARC RN-578}
  D -- falha DMARC --> QU[Quarentena]
  D -- ok --> E{Remetente é usuário ativo?}
  E -- não --> F{Política do endereço}
  F -- aceitar domínio permitido --> G
  F -- quarentena --> QU
  E -- sim --> G{Casa com registro existente? RN-577}
  G -- sim, remetente participa --> H[Nota pública no registro]
  G -- sim, remetente não participa --> I[Novo registro com vínculo relacionado]
  G -- não --> J[Novo registro]
```

### 6.3 Regras

| ID | Regra | Fase |
| --- | --- | --- |
| RN-577 | **Threading.** Ordem de busca: (1) `In-Reply-To` e depois cada item de `References` (RFC 5322) contra a tabela `mensagens_email`, que guarda o `Message-ID` de todo e-mail enviado e recebido por registro; (2) número legível no assunto entre colchetes (`[INC0004512]`, padrão `\[(REQ|RITM|INC|PRB|CHG)[0-9]{7}\]`). O casamento por assunto **só** vale se o remetente for participante do registro (solicitante, beneficiário, responsável ou membro do grupo atribuído). Caso contrário, nasce registro novo com vínculo `relacionado` e nota privada "E-mail cita INC0004512, mas o remetente não participa do registro." (CTRL-013, AM-012). Se o registro casado está em estado terminal, vale a RN-011: a resposta não reabre o registro nem vira nota pública nele; nasce registro novo com vínculo `relacionado` ao anterior. | MVP |
| RN-578 | **Autenticação do remetente.** O FeedSM lê o resultado de SPF, DKIM e DMARC informado pelo provedor (cabeçalho `Authentication-Results`, RFC 8601, ou campo equivalente do provedor, a verificar por provedor). DMARC `fail` vai para quarentena. Sem DMARC publicado no domínio do remetente e SPF/DKIM sem alinhamento, o e-mail pode abrir registro novo, mas em nome do solicitante padrão da caixa, nunca da pessoa do `From`: o endereço vai só como texto na descrição, com o selo "remetente não verificado", e nenhuma confirmação é enviada a ele (`integracao_localizar_solicitante(email, false)`, REV-015). Também nunca vira nota em registro existente, nem aprova nada. O resultado fica gravado na mensagem. | MVP |
| RN-579 | **Loop e resposta automática.** É descartado sem resposta (e registrado) o e-mail que tenha: `Auto-Submitted` diferente de `no` (RFC 3834); `Precedence: bulk`, `junk` ou `list`; `X-Autoreply`, `X-Autorespond` ou `X-Auto-Response-Suppress` presentes; `List-Id` ou `List-Unsubscribe`; remetente `MAILER-DAEMON`, `postmaster` ou `noreply`/`no-reply`; remetente igual a qualquer endereço de entrada da instalação. Limite: no máximo 10 mensagens por hora do mesmo remetente para o mesmo endereço e 20 por dia no mesmo registro; acima disso, quarentena e alerta. Todo e-mail enviado pelo FeedSM leva `Auto-Submitted: auto-generated` e `X-Auto-Response-Suppress: All` (CTRL-014, AM-013). | MVP |

Regras complementares (mesmas RN acima, detalhe de implementação):

- **Corpo:** prefere `text/plain`; se só houver HTML, converte para texto no servidor (biblioteca a verificar) e guarda o HTML original sanitizado por allowlist apenas para visualização em quadro isolado. Nunca renderiza HTML de e-mail com `dangerouslySetInnerHTML` sem sanitização (CTRL-012, AM-011). Texto citado da resposta anterior (abaixo de "Em ... escreveu:" e equivalentes) é recortado; o original completo fica disponível como anexo `.eml` para agentes.
- **Respostas viram nota pública** no registro, com autor = remetente. Resposta de agente por e-mail (agente responde a uma notificação) também vira nota pública; nota privada por e-mail não existe no MVP.
- **Anexos:** mesmas regras do upload (P-015, CTRL-015): até 25 MB por arquivo e 10 arquivos por mensagem, tipo conferido pelos bytes, antivírus antes de liberar (L-002), caminho gerado pelo servidor, Storage privado. Anexo recusado vira linha na nota privada "Anexo virus.exe recusado: tipo não permitido.". Imagens inline (`cid:`) são guardadas como anexos.
- **Remetente desconhecido:** política por endereço: `quarentena` (padrão) ou `aceitar_dominios` (lista de domínios, por exemplo `acme.com.br`, criando contato solicitante sem acesso ao portal até o convite, dependente de L-004). O FeedSM **não** responde a remetente desconhecido, para não virar refletor de spam nem confirmar endereço (AM-022). A quarentena é revisada pelo coordenador do grupo do endereço, que pode liberar (cria o registro) ou descartar; itens somem em 30 dias.
- **Tamanho:** mensagem acima de 35 MB é recusada pelo provedor ou pelo FeedSM (limite real do provedor a verificar).

**Critérios de aceite**

> **Dado** o e-mail de notificação do INC0004512 enviado a Marina Costa com `Message-ID: <inc0004512.n7.k2f9@suporte.acme.com.br>`,
> **Quando** Marina responde e o provedor entrega a mensagem com `In-Reply-To` igual a esse identificador,
> **Então** a resposta vira nota pública no INC0004512 com autora Marina Costa, sem o texto citado, e o relógio de espera `aguardando_usuario` é retomado conforme RN-300 em diante.

> **Dado** um e-mail de `paulo.souza@acme.com.br`, que não participa do INC0004512, com assunto "Re: [INC0004512] Lentidão no ERP",
> **Quando** ele chega sem `In-Reply-To` conhecido,
> **Então** nasce um INC novo com vínculo `relacionado` ao INC0004512 e nada é adicionado ao INC0004512.

> **Dado** uma resposta "Estou de férias até 06/01" com `Auto-Submitted: auto-replied`,
> **Quando** ela chega,
> **Então** nenhuma nota é criada, nenhuma resposta é enviada e a mensagem aparece em "E-mails descartados" com o motivo "resposta automática".

> **Dado** um e-mail que diz vir de `diretoria@acme.com.br` com DMARC `fail`,
> **Quando** ele chega em `servicedesk@`,
> **Então** vai para a quarentena e nenhum registro é criado.

### 6.4 Comparação de provedores de e-mail de entrada (insumo para o ADR, L-001)

Três opções avaliadas por critério. Em 2026-12-05 foram vistos apenas resultados de busca e trechos das páginas oficiais, não as páginas inteiras; todo detalhe de provedor abaixo fica "a verificar" até a leitura completa no ADR. Páginas a ler: Postmark (https://postmarkapp.com/developer/webhooks/inbound-webhook), SendGrid Inbound Parse (https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook), Amazon SES (https://docs.aws.amazon.com/ses/latest/dg/receiving-email.html, a verificar). Preço de todos: a verificar no site de cada um, na data do ADR.

| Critério | Postmark Inbound | SendGrid Inbound Parse | Amazon SES (recebimento) |
| --- | --- | --- | --- |
| Formato entregue ao FeedSM | JSON já analisado (corpo, cabeçalhos, anexos), a verificar campos | `multipart/form-data` analisado, ou MIME bruto opcional, a verificar | MIME bruto (via S3, SNS ou Lambda); o FeedSM analisa o MIME |
| Autenticação da chamada ao FeedSM | Basic auth na URL do webhook, segundo fonte secundária; a verificar se há assinatura | A verificar (há opção de verificação de segurança em versões recentes, não conferida) | Assinatura da mensagem SNS, a verificar |
| Resultado SPF/DKIM/DMARC disponível | Cabeçalhos repassados, a verificar | Campos `SPF` e `dkim` no POST, a verificar | Veredictos na notificação, a verificar |
| Envio no mesmo provedor | Sim (transacional) | Sim | Sim |
| Redirecionamento | Não aplicável | Trecho da doc diz que não segue redirecionamento (a verificar na página inteira) | Não aplicável |
| Região de processamento e transferência internacional (LGPD) | A verificar | A verificar | Permite escolher região AWS, inclusive `sa-east-1` para envio; recebimento por região a verificar |
| Limite de tamanho de mensagem | A verificar | A verificar | A verificar |
| Esforço de implementação | Baixo | Baixo a médio | Alto (parser MIME, S3, SNS, IAM) |
| Plano necessário para entrada | A verificar | Fonte secundária diz planos pagos específicos, a verificar | Conta AWS |
| Custo | A verificar | A verificar | A verificar |

Também citada em fonte secundária e não avaliada: Resend (recebimento com webhook assinado e corpo buscado por API, a verificar em https://resend.com/docs).

**Recomendação provisória para o ADR:** Postmark ou SendGrid, porque entregam a mensagem analisada e reduzem o código que lida com MIME hostil; SES só se a exigência de região de dados ou custo pesar mais. Decisão final com preço e região conferidos (L-001). Qualquer que seja o escolhido, o FeedSM isola o provedor atrás de um adaptador `ProvedorEmailEntrada` que normaliza para um objeto interno único (remetente, destinatários, assunto, `Message-ID`, `In-Reply-To`, `References`, texto, HTML, anexos, resultados de autenticação), para trocar de provedor sem mexer nas regras RN-577 a RN-579.

---

## 7. Variáveis de ambiente e segredos desta área

| Variável | Uso | Onde vive |
| --- | --- | --- |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` | Chave de 32 bytes em base64 para cifrar na aplicação, com AES-256-GCM, segredos HMAC e tokens recuperáveis (CTRL-018, ADR 0023); sem Supabase Vault | Vercel, `--sensitive`, por ambiente e por instalação |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR` | Chave anterior, aceita só na leitura durante a rotação (CTRL-019, ADR 0023) | Vercel, `--sensitive`, só durante a troca |
| `EMAIL_ENTRADA_SEGREDO_WEBHOOK` | Credencial que o provedor de e-mail envia ao FeedSM | Vercel, `--sensitive` |
| `FEEDSM_INTEGRACAO_POSTGRES_URL` | Conexão do papel dedicado `feedsm_integracao` (opção B, seção 1.1). Variável própria: `POSTGRES_URL` continua sendo a conexão privilegiada do servidor usada por `eventos_limite` | Vercel, `--sensitive` |

Todas entram em `lib/env.ts` (Zod) e em `.env.example` com placeholder. Tokens de origem e chaves de API não são variáveis de ambiente: vivem no banco como hash.

## 8. Pendências desta área

| Item | Tipo | Proposta |
| --- | --- | --- |
| Opção B (papel Postgres dedicado com `set_config`, decidida na ADR 0008) e o pooler do Supabase em modo transação | A verificar | Prova de conceito na Fase 2 |
| Provedor de e-mail de entrada | L-001 | ADR 0021 recomenda o Resend atrás do adaptador `ProvedorEmail`; escolha final em PEND-006 |
| Remetente de domínio externo | Depende de L-004 | Padrão quarentena até L-004 ser respondida |
| Mecanismo da fila interna | Resolvido | ADR 0020: `entregas_recebidas`, `after()` e etapa `entradas` do tique |
