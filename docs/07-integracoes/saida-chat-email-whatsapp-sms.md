# Integrações de saída: e-mail, Slack, Teams, webhooks, WhatsApp e SMS

Este documento define como o FeedSM avisa pessoas e sistemas de fora sobre o que acontece nos registros: e-mail, Slack e Microsoft Teams no MVP (D-005), webhooks de saída, WhatsApp e SMS na Fase 3, os modelos de mensagem em português, as regras de notificação por evento, as ações bidirecionais pelo chat (assumir e aprovar) e o outbox transacional que garante a entrega. Regras de negócio desta área usam a faixa **RN-580 a RN-599** (a entrada fica em [entrada-api-webhooks-email.md](entrada-api-webhooks-email.md), RN-550 a RN-579). As regras gerais de notificação e automação (quem é avisado de quê, preferências) ficam em `03-regras-de-negocio/notificacoes-e-automacoes.md` (RN-450 a RN-499); este documento trata do transporte por canal. A regra de privacidade das notas é a de `03-regras-de-negocio/notas-publicas-e-privadas.md` (RN-350 em diante). Ameaças e controles: [../09-seguranca/modelo-de-ameacas.md](../09-seguranca/modelo-de-ameacas.md) e [../09-seguranca/controles-e-lgpd.md](../09-seguranca/controles-e-lgpd.md).

Documentação externa conferida em 2026-12-05:

| Fonte | URL | O que foi conferido |
| --- | --- | --- |
| Slack, verificação de requisições | https://docs.slack.dev/authentication/verifying-requests-from-slack | Cabeçalhos `X-Slack-Signature` e `X-Slack-Request-Timestamp`, base `v0:<timestamp>:<corpo>`, HMAC-SHA256 com o Signing Secret, prefixo `v0=`, janela de 5 minutos, corpo bruto, comparação em tempo constante |
| Slack, interação do usuário | https://docs.slack.dev/interactivity/handling-user-interaction | `block_actions` chega por POST `application/x-www-form-urlencoded` com o parâmetro `payload` (JSON); resposta 200 em até 3 segundos; `response_url` aceita até 5 respostas em 30 minutos |
| Microsoft Teams, Incoming Webhook | https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook (página atualizada em 2026-10-28) | Conectores do Office 365, inclusive Incoming Webhook por conector, **aposentados em maio de 2026**; substituto é o app Workflows com o gatilho "When a Teams webhook request is received"; Workflows aceita Adaptive Card e MessageCard; MessageCard não tem botão de POST; mensagem até 28 KB; mais de 4 requisições por segundo é limitado; o fluxo pertence a um usuário dono e pode ficar órfão |
| Microsoft 365 Message Center MC1181996 (via espelho https://mc.merill.net/message/MC1181996, resultado de busca) | https://mc.merill.net/message/MC1181996 | Desativação dos conectores em 18 a 22 de maio de 2026; mensagens de webhook do Workflows aparecem com a identidade do bot do Workflows, sem nome e ícone próprios em Adaptive Card. Visto só em resumo de busca: a verificar no Message Center do tenant |
| Meta, webhooks (WhatsApp Cloud API) | https://developers.facebook.com/docs/graph-api/webhooks/getting-started | Assinatura em `X-Hub-Signature-256` com prefixo `sha256=`, HMAC-SHA256 com o App Secret; verificação por GET com `hub.mode`, `hub.challenge`, `hub.verify_token` |

---

## 1. Princípios

| ID | Regra | Fase |
| --- | --- | --- |
| RN-580 | **Nota privada nunca sai.** Nenhum canal de saída (e-mail, Slack, Teams, webhook, WhatsApp, SMS) leva o texto de uma nota privada, nem trecho, nem resumo, nem anexo de nota privada, **inclusive** canais de grupo de agentes no Slack e no Teams. Para evento de nota privada, o canal de grupo recebe só "Nova nota privada em INC0004512" com link para o FeedSM, onde a RLS decide. Todo conteúdo de saída é montado pelo **serializador único de saída externa**, que só lê a projeção pública do registro (CTRL-003, AM-002, AM-003, AM-004). | MVP |
| RN-581 | **Outbox transacional (ADR 0020).** Toda mudança de registro grava, na mesma transação do banco, a linha de `eventos_atividade`, que é o evento. O despachante (etapa `despacho`, chamada pelo `after()` da requisição para P1 e aprovação e pelo tique para o resto) lê os eventos com `despachado_em` nulo, aplica as regras de notificação e grava, numa transação própria, uma linha em `fila_envios` por destino e canal de e-mail, Slack ou Teams, uma em `entregas_webhook` por webhook assinante e uma em `notificacoes_app` por pessoa, todas com o `id_evento` do evento e o `tipo_evento` (por exemplo `incidente.atualizado`), e marca `despachado_em`. Se a transação da mudança falha, não há evento; se o envio falha, a linha continua lá para nova tentativa. Nenhum envio é feito dentro de transação nem antes do commit. | MVP |
| RN-582 | **Entrega pelo menos uma vez, efeito uma vez.** O despachante lê as linhas `pendente` de `fila_envios` e `entregas_webhook` e envia. Cada entrega carrega o `id_evento`; o destinatário de webhook deduplica por ele; e-mail e chat são deduplicados pelo FeedSM pela chave única `(id_evento, canal, destino)` de `fila_envios`, e webhooks pela chave única `(id_evento, webhook_id)` de `entregas_webhook`. | MVP |
| RN-583 | **Permissão no momento do envio.** O despachante confere, na hora de enviar, se o destinatário ainda pode ver o registro (saiu do grupo, item sensível, desativado). Sem permissão, a entrega é marcada `suprimida` com o motivo. | MVP |

### 1.1 Outbox e despachante

```mermaid
flowchart LR
  T["Transação: atualiza INC0004512"] --> EA[(eventos_atividade)]
  EA --> DP["Etapa despacho: after() ou tique; regras RN-450 em diante"]
  DP --> F[(fila_envios)]
  DP --> EW[(entregas_webhook)]
  DP --> IA[(notificacoes_app)]
  F --> D["Etapas envios e webhooks_saida do tique (SKIP LOCKED)"]
  EW --> D
  D --> M[E-mail]
  D --> S[Slack]
  D --> TM[Teams]
  D --> W[Webhook de saída]
  W -->|falha| RT[Nova tentativa com espera exponencial]
  RT -->|esgotou| DL[(Dead-letter)]
```

Tabelas: o DDL está em [esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql) e o dicionário em [modelo-de-dados.md](../05-dados/modelo-de-dados.md).

| Tabela | Uma linha por | Colunas principais |
| --- | --- | --- |
| `fila_envios` | evento, canal (`email`, `slack`, `teams`) e destino | `id_evento`, `tipo_evento`, `canal`, `destino`, `destinatario_id`, `tarefa_id`, `nota_publica_id`, `assunto`, `corpo`, `estado` (`pendente`, `enviando`, `enviado`, `falhou`, `dead_letter`, `suprimida`, `descartado`, `bloqueada_nota_privada`, `retida`, `resumida`; os dois últimos do limite de 20 e-mails por hora da spec 0017: `retida` com `motivo_supressao` `limite_por_hora` ou `limite_trava_ocupada`, `resumida` depois de entrar no resumo da hora; desde a 0.17.1, o aviso de segurança da conta, `conta.seguranca`, repetido para o mesmo destinatário e a mesma pessoa afetada em 10 minutos nasce `suprimida` com `motivo_supressao` `seguranca_na_janela`), `motivo_supressao`, `detalhes` (`eventos` agrupados pelo despacho, `resumo`, `pessoa_afetada`), `motivo_bloqueio`, `tentativas`, `proxima_tentativa_em`, `ultimo_erro`; única em `(id_evento, canal, destino)` |
| `entregas_webhook` | evento e webhook assinante | `id_evento`, `webhook_id`, `evento` (allowlist da seção 5.1), `tarefa_id`, `carga`, `estado` (`pendente`, `enviando`, `entregue`, `falhou`, `dead_letter`, `suprimida`, `descartado`, `bloqueada_nota_privada`), `motivo_bloqueio`, `tentativas`, `status_http`, `ultimo_erro`, `proxima_tentativa_em`; única em `(id_evento, webhook_id)` |
| `notificacoes_app` | pessoa e evento | `destinatario_id`, `tarefa_id`, `titulo`, `texto`, `lida_em` |

As três tabelas têm RLS ligada. `fila_envios` e `entregas_webhook` não têm grant para usuários: só o servidor lê e grava. Não existe coluna para nota privada, e o gatilho `privado.recusar_nota_privada_na_saida` bloqueia a linha cujo corpo ou carga contenha o texto de uma nota privada da árvore do registro ou de registro vinculado (defesa no banco, além do serializador único; [politicas-rls.md](../05-dados/politicas-rls.md), seção 8.4).

**Destino da linha bloqueada (REV-031, decisão da orquestração na quarta rodada da revisão).** O gatilho pode acertar um falso positivo, por exemplo uma assinatura padrão gravada também como nota privada, e por isso não recusa a gravação:

| Ponto | Comportamento |
| --- | --- |
| Ação do agente | Nunca é desfeita. A linha da fila nasce na mesma transação da mudança (outbox) e a gravação não falha: o chamado resolvido continua resolvido, a nota pública continua gravada |
| Linha na fila | Fica em `fila_envios` (ou `entregas_webhook`) com `estado = 'bloqueada_nota_privada'` e `motivo_bloqueio` citando a nota pelo id e o registro (por exemplo, "conteúdo continha texto da nota privada 4182 (registro 10)"), nunca pelo texto. Assunto e corpo (ou a carga do webhook) são trocados por um aviso de retenção, para que o texto da nota não fique copiado numa tabela lida pelo painel técnico |
| Nova tentativa | Nenhuma. O estado não entra no índice de pendentes do despachante, e o gatilho ignora qualquer troca de estado ou de conteúdo; o único destino possível é `descartado` |
| Alerta | Aviso no app (`notificacoes_app`) para os coordenadores ativos do grupo atribuído do registro, pelo gatilho `privado.alertar_bloqueio_saida`; sem coordenador ativo, para os administradores (o mesmo desvio da RN-326). O aviso cita só o número do registro, o canal e a linha, nunca o conteúdo |
| Painel técnico | Lista as linhas bloqueadas das duas filas, com registro, canal, motivo e data, e permite descartar ([filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md), SD-120) |
| Correção | Quem investiga confere a nota citada no próprio registro. Se o texto veio de um modelo de mensagem, o modelo ou a nota é ajustado; o aviso perdido não é reenviado automaticamente, porque reenviar exigiria montar o conteúdo de novo pelo serializador. Ignorar na comparação as notas iguais a trechos de `modelos_mensagem` fica **a verificar** na Fase 4 |

O disparo segue a ADR 0020 ([filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md), SD-100 a SD-121): o `after()` da requisição despacha na hora o que é P1 ou aprovação; o resto respeita o agrupamento de 2 minutos (RN-599) e sai pelo tique, um Vercel Schedule com alvo `function` a cada minuto no Pro (15 minutos no Hobby, só em desenvolvimento), com as etapas `despacho`, `envios` e `webhooks_saida` registradas em `execucoes_job.detalhes`. Meta de latência: notificação P1 em até 2 minutos do evento.

---

## 2. E-mail (MVP)

| ID | Regra | Fase |
| --- | --- | --- |
| RN-584 | Todo e-mail sai de um modelo versionado com variáveis nomeadas (`{{registro.numero}}`). Variável é escapada para HTML na versão HTML e enviada como texto na versão texto; o modelo nunca aceita HTML vindo do registro (título, nota) sem escape (CTRL-012). Todo e-mail tem parte `text/plain`. | MVP |
| RN-585 | **Cabeçalhos para threading.** Cada e-mail de um registro tem `Message-ID: <inc0004512.n<seq>.<aleatório>@<dominio-de-envio>>`, guardado em `mensagens_email`; `In-Reply-To` e `References` apontam para o primeiro e-mail do registro enviado àquele destinatário; o assunto leva `[INC0004512]`; `Reply-To` é o endereço de entrada do grupo (ver RN-577). Mais `Auto-Submitted: auto-generated` e `X-Auto-Response-Suppress: All` (RN-579). | MVP |
| RN-586 | E-mail ao solicitante nunca inclui link assinado de anexo, nem dado de outro RITM da mesma REQ que ele não possa ver, nem campos internos (grupo de atendimento interno). A nota de resolução é sempre pública, porque é a solução que o solicitante recebe (RN-162); conteúdo interno vai em nota privada (REV-011). Inclui o link para o registro no portal, que exige login. | MVP |

Domínio de envio com SPF, DKIM e DMARC publicados pelo cliente na instalação (item do checklist de go-live, CTRL-034). Provedor de envio: L-001, o mesmo ADR da entrada.

---

## 3. Slack (MVP)

### 3.1 Modelo de instalação

Instalação single-tenant (D-022): cada empresa cria **o próprio app do Slack** no workspace dela a partir de um manifesto fornecido pelo FeedSM (o formato do manifesto e os escopos exatos a verificar em https://docs.slack.dev/reference/app-manifest). Não há app distribuído do fornecedor, o que evita guardar tokens de vários clientes num lugar só.

| Item | Valor | Onde vive |
| --- | --- | --- |
| Bot token (`xoxb-...`) | Postar mensagens | Banco, cifrado (CTRL-018), recuperável |
| Signing Secret | Verificar interações | Banco, cifrado, ou `SLACK_SIGNING_SECRET` na Vercel |
| Request URL de interatividade | `https://servicos.acme.com.br/api/v1/integracoes/slack/interacoes` | Configuração do app no Slack |
| Escopo mínimo provável | `chat:write` (postar), a verificar a lista completa | Manifesto |

Método de envio: `chat.postMessage` da Web API do Slack (a verificar parâmetros em https://docs.slack.dev/reference/methods/chat.postMessage).

### 3.2 Canal por grupo

Cada grupo de atendimento pode ter um canal Slack (ex.: grupo "Infraestrutura" para `#infra-chamados`). O canal recebe os eventos configurados nas regras de notificação (seção 7). Mensagens de canal de grupo seguem RN-580: título, número, prioridade, estado, grupo, responsável e link; descrição só se o registro não for de item sensível.

### 3.3 Mensagem com botões

Exemplo de blocos (Block Kit; tipos `section`, `actions`, `button` e o campo `action_id` a verificar contra https://docs.slack.dev/reference/block-kit/blocks):

```json
{
  "channel": "C0INFRA123",
  "text": "INC0004513 P1 PostgresReplicationLag em srv-db-02",
  "blocks": [
    {
      "type": "section",
      "text": {
        "type": "mrkdwn",
        "text": "*<https://servicos.acme.com.br/incidentes/INC0004513|INC0004513>*  P1 crítica\nPostgresReplicationLag em srv-db-02:9187\nGrupo: Banco de Dados  |  Responsável: ninguém  |  SLA de resposta vence 03:25"
      }
    },
    {
      "type": "actions",
      "block_id": "acoes_INC0004513",
      "elements": [
        { "type": "button", "action_id": "feedsm_assumir", "value": "INC0004513", "text": { "type": "plain_text", "text": "Assumir" }, "style": "primary" },
        { "type": "button", "action_id": "feedsm_abrir", "url": "https://servicos.acme.com.br/incidentes/INC0004513", "text": { "type": "plain_text", "text": "Abrir no FeedSM" } }
      ]
    }
  ]
}
```

Para aprovação, a mensagem vai **em mensagem direta** ao aprovador (não em canal), com botões `feedsm_aprovar` (valor `APR0003310`) e "Rejeitar no FeedSM" como link, porque rejeição exige justificativa escrita (ver RN-400 em diante).

| ID | Regra | Fase |
| --- | --- | --- |
| RN-587 | Texto vindo do registro (título, nome) entra no `mrkdwn` com os caracteres de controle do Slack escapados (`&`, `<`, `>` viram `&amp;`, `&lt;`, `&gt;`, a verificar a lista em https://docs.slack.dev/messaging/formatting-message-text), para um título como `<!channel>` não notificar o canal inteiro nem montar link falso (CTRL-012, AM-010). | MVP |

### 3.4 Verificação de assinatura das interações

Ordem obrigatória no Route Handler de interações (conferida na doc do Slack):

1. Ler o corpo **bruto** (antes de qualquer análise).
2. Ler `X-Slack-Request-Timestamp`; recusar se a diferença para o relógio do servidor passar de 5 minutos.
3. Calcular `v0=` + `hex(HMAC-SHA256(signing_secret, "v0:" + timestamp + ":" + corpo_bruto))`.
4. Comparar com `X-Slack-Signature` em tempo constante. Diferente: 401, contador de falhas, alerta (CTRL-008).
5. Só então analisar o parâmetro `payload` como JSON e validar com Zod.
6. Responder 200 em até 3 segundos; o efeito (assumir, aprovar) roda no mesmo pedido se couber, senão é enfileirado e o resultado é publicado pela `response_url` (até 5 respostas em 30 minutos, conferido).

Os nomes dos campos do `block_actions` (identificador do usuário e do workspace, `actions[].action_id`, `value`) a verificar em https://docs.slack.dev/reference/interaction-payloads/block_actions-payload.

### 3.5 Vínculo de usuário Slack com usuário FeedSM

| ID | Regra | Fase |
| --- | --- | --- |
| RN-588 | O vínculo é explícito, iniciado e confirmado por uma pessoa **logada no FeedSM**. Nunca por coincidência de e-mail. Fluxo: a pessoa clica num botão no Slack sem estar vinculada; o FeedSM responde com mensagem efêmera "Vincule sua conta para usar este botão" e um link de uso único com o código no fragmento (`/meu-perfil/vincular-slack#c=<codigo>`, válido 10 minutos, guardado como hash). O fragmento não chega ao servidor nem ao log de acesso: um Client Component lê o código, apaga-o da barra de endereço e o envia pela Server Action `confirmarVinculoSlack` depois do login (SD-063). Ao abrir, ela faz login no FeedSM, vê "Vincular o usuário Slack U07ABCDEF (workspace Acme) à sua conta Juliana Prado?" e confirma. O vínculo guarda `(workspace_id, slack_user_id) → usuario_id`, único dos dois lados (CTRL-020, AM-020), em `identidades_externas.id_workspace` e `id_externo`. As funções de ação pelo chat recebem esse par da interação assinada e resolvem a pessoa dentro do banco, conferindo o workspace contra a instalação da origem de chat; nunca recebem o id da pessoa do chamador (REV-009). | MVP |
| RN-589 | A pessoa vê e remove o vínculo em "Meu perfil > Integrações" (`/meu-perfil/integracoes`). Desativar o usuário no FeedSM remove os vínculos. Administrador pode remover qualquer vínculo; a remoção vai para a auditoria. | MVP |

### 3.6 Ações bidirecionais pelo chat

| ID | Regra | Fase |
| --- | --- | --- |
| RN-590 | **Assumir** pelo chat executa, em nome do usuário FeedSM vinculado, a mesma operação "Atribuir a mim" da interface: exige papel `agente` ou superior, ser membro do grupo atribuído (ou coordenador de grupo pai com herança, P-017) e o registro em estado que aceite atribuição. A permissão é conferida no servidor a cada clique, com a RLS do usuário vinculado (o Route Handler obtém um contexto de execução com o `usuario_id` do vínculo; mecanismo igual ao da opção B de [entrada-api-webhooks-email.md](entrada-api-webhooks-email.md) §1.1, a definir no ADR) (CTRL-021). | MVP |
| RN-591 | **Aprovar** pelo chat só vale para a aprovação em que o usuário vinculado é o aprovador designado (ou delegado válido no momento, RN-400 em diante), com a aprovação `pendente`. Aprovações marcadas "exige justificativa" ou de mudança emergencial não aparecem com botão: só com link. | MVP |
| RN-592 | Ação repetida (clique duplo, nova entrega do Slack) é idempotente: assumir algo já atribuído à mesma pessoa responde "Você já é o responsável"; aprovar algo já aprovado responde "Esta aprovação já foi decidida em 05/12 às 09:14". Ação por outra pessoa no meio tempo responde "INC0004513 já foi assumido por Carlos Mendes" e atualiza a mensagem original. | MVP |
| RN-593 | Toda ação pelo chat vai para a auditoria com `canal = slack` (ou `teams`), o id do usuário do chat e o usuário FeedSM. | MVP |

**Critérios de aceite**

> **Dado** a agente Juliana Prado, vinculada ao Slack e membro do grupo Banco de Dados,
> **Quando** ela clica em "Assumir" na mensagem do INC0004513 em `#infra-chamados`,
> **Então** o INC0004513 passa a ter Juliana como responsável, vai de `novo` para `em_atendimento`, a mensagem é atualizada para "Assumido por Juliana Prado às 03:14" e a auditoria registra `canal = slack`.

> **Dado** o usuário Slack de Paulo Souza, vinculado a um usuário FeedSM só com papel `solicitante`,
> **Quando** ele clica em "Assumir" no mesmo canal,
> **Então** nada muda no INC0004513 e ele recebe uma mensagem efêmera "Você não tem permissão para assumir este registro."

> **Dado** uma requisição ao endpoint de interações com `X-Slack-Request-Timestamp` de 6 minutos atrás e assinatura válida para esse timestamp,
> **Quando** ela chega,
> **Então** a resposta é 401 e nenhuma ação é executada.

> **Dado** a nota privada "Senha temporária do banco está no cofre, item 42" adicionada ao INC0004513,
> **Quando** o evento é enviado a `#infra-chamados`,
> **Então** a mensagem diz só "Nova nota privada em INC0004513" com o link, e o texto da nota não aparece em nenhuma parte do JSON enviado.

---

## 4. Microsoft Teams (MVP com ressalva)

### 4.1 Estado atual da plataforma (conferido em 2026-12-05)

Os conectores do Office 365 no Teams, inclusive o Incoming Webhook baseado em conector, foram aposentados em maio de 2026. O caminho suportado para mensagens vindas de fora é o **app Workflows** (Power Automate) com o gatilho "When a Teams webhook request is received", que gera uma URL para onde se faz POST de Adaptive Card. Fonte: página do Microsoft Learn citada no topo.

Consequências conferidas na mesma página:

- A mensagem aparece com a identidade do bot do Workflows, não com nome e ícone do FeedSM (fonte: MC1181996, visto em resumo de busca, a verificar).
- O fluxo pertence a um usuário dono; sem co-dono, pode ficar órfão quando a pessoa sai da empresa.
- Limite de 28 KB por mensagem e limitação acima de 4 requisições por segundo.
- MessageCard não suporta botão de POST; para card interativo, a página diz para usar Adaptive Card e "configurar o fluxo para tratar as respostas do card".

### 4.2 Proposta para o MVP

| Capacidade | Caminho no MVP | Situação |
| --- | --- | --- |
| Postar no canal do grupo | URL do Workflows por canal, cadastrada pelo administrador (cifrada, CTRL-018) | Conferido |
| Botões "Abrir no FeedSM", "Assumir", "Aprovar" | `Action.OpenUrl` para páginas do FeedSM: `/incidentes/INC0004513`, `/incidentes/INC0004513/assumir`, `/aprovacoes/APR0003310`. A página pede login, mostra o registro e um botão de confirmação; a ação acontece no FeedSM com a sessão da pessoa | Conferido que Adaptive Card é aceito; o suporte a `Action.OpenUrl` no card postado pelo Workflows a verificar |
| Ação dentro do Teams sem abrir o navegador (equivalente aos botões do Slack) | Exige bot do Teams (Bot Framework ou Microsoft 365 Agents Toolkit, `Action.Execute`/`Action.Submit`), com registro de app no Entra ID do cliente | **Fase 2**, a verificar em https://learn.microsoft.com/en-us/microsoftteams/platform/bots/what-are-bots |

Assim, "assumir e aprovar pelo Teams" no MVP é um clique no card que leva a uma página de confirmação de um clique no FeedSM, com a permissão conferida pela sessão normal. Nenhum token de ação vai embutido no link (o link não autentica nada sozinho), o que fecha o risco de card encaminhado (AM-019).

Exemplo de corpo enviado à URL do Workflows (estrutura `attachments` com `application/vnd.microsoft.card.adaptive` conferida no exemplo da página do Microsoft Learn; versão do schema a verificar):

```json
{
  "type": "message",
  "attachments": [
    {
      "contentType": "application/vnd.microsoft.card.adaptive",
      "content": {
        "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
        "type": "AdaptiveCard",
        "version": "1.4",
        "body": [
          { "type": "TextBlock", "text": "INC0004513  P1 crítica", "weight": "Bolder", "size": "Medium" },
          { "type": "TextBlock", "text": "PostgresReplicationLag em srv-db-02:9187", "wrap": true },
          { "type": "FactSet", "facts": [
            { "title": "Grupo", "value": "Banco de Dados" },
            { "title": "Responsável", "value": "Ninguém" },
            { "title": "SLA de resposta", "value": "vence às 03:25" }
          ] }
        ],
        "actions": [
          { "type": "Action.OpenUrl", "title": "Assumir", "url": "https://servicos.acme.com.br/incidentes/INC0004513/assumir" },
          { "type": "Action.OpenUrl", "title": "Abrir no FeedSM", "url": "https://servicos.acme.com.br/incidentes/INC0004513" }
        ]
      }
    }
  ]
}
```

| ID | Regra | Fase |
| --- | --- | --- |
| RN-594 | Texto vindo do registro no Adaptive Card vai em `TextBlock` como texto, com o Markdown básico neutralizado (asteriscos, colchetes, sublinhados escapados), porque o Teams interpreta Markdown nos campos de texto (conferido: "All text fields in cards support basic Markdown"). Mensagem acima de 24 KB é truncada no FeedSM antes de enviar, para ficar abaixo dos 28 KB. Envio limitado a 3 por segundo por URL, com nova tentativa em 429. | MVP |

---

## 5. Webhooks de saída (MVP)

Assinatura de webhook cadastrada pelo administrador: URL de destino (`https:` obrigatório), eventos assinados, segredo, estado (`ativa`, `desativada_por_falhas`, `desativada`).

### 5.1 Requisição

```http
POST /feedsm/eventos HTTP/1.1
Host: integracoes.parceiro.com.br
Content-Type: application/json
User-Agent: FeedSM-Webhook/1.0
X-FeedSM-Evento: incidente.resolvido
X-FeedSM-Id-Evento: 0b6f8e2c-5d4a-4f0e-9b61-7a3c2d1e9f00
X-FeedSM-Tentativa: 1
X-FeedSM-Timestamp: 1796481720
X-FeedSM-Assinatura: v1=5d2a...e91c
```

```json
{
  "id_evento": "0b6f8e2c-5d4a-4f0e-9b61-7a3c2d1e9f00",
  "tipo": "incidente.resolvido",
  "ocorrido_em": "2026-12-05T14:42:00Z",
  "instalacao": "servicos.acme.com.br",
  "dados": {
    "numero": "INC0004512",
    "titulo": "Lentidão no ERP na filial Campinas",
    "estado": "resolvido",
    "prioridade": "P2",
    "grupo": "Service Desk N1",
    "codigo_resolucao": "solucao_aplicada",
    "url": "https://servicos.acme.com.br/incidentes/INC0004512"
  }
}
```

Assinatura: `v1=` + `hex(HMAC-SHA256(segredo, "v1:" + X-FeedSM-Timestamp + ":" + corpo_bruto))`. O receptor deve recusar timestamp a mais de 5 minutos e deduplicar por `X-FeedSM-Id-Evento`. Durante a rotação do segredo, o FeedSM envia duas assinaturas separadas por vírgula (`v1=<nova>,v1=<antiga>`) por até 24 horas (CTRL-017, CTRL-019).

Eventos do MVP: `incidente.criado`, `incidente.atualizado`, `incidente.resolvido`, `incidente.fechado`, `nota_publica.criada`, `requisicao.criada`, `item_requisicao.atualizado`, `aprovacao.decidida`, `mudanca.agendada`, `mudanca.fechada`. **Não existe** evento de nota privada (RN-580).

### 5.2 Entrega, falha e desativação

| ID | Regra | Fase |
| --- | --- | --- |
| RN-595 | **Destino seguro (SSRF).** A URL é validada no cadastro e **a cada entrega**: só `https:`, porta 443 ou lista de portas permitidas, nome resolvido uma vez e recusado se qualquer endereço cair em faixa não pública (loopback, privadas, link-local com 169.254.169.254, `fc00::/7`, `::ffff:0:0/96` convertido, `0.0.0.0`, `::`), conexão no IP conferido, redirecionamento não seguido (3xx conta como falha), timeout de 10 segundos, resposta lida até 64 KB e descartada (CTRL-016, AM-015). A técnica de fixar o IP no cliente HTTP usado a verificar na doc do cliente. | MVP |
| RN-596 | **Nova tentativa.** Sucesso = 2xx. 4xx exceto 408 e 429 = falha definitiva da entrega (sem nova tentativa). 408, 429, 5xx, timeout e erro de rede = nova tentativa com espera exponencial e variação aleatória de 20%: 1 min, 5 min, 30 min, 2 h, 6 h, 12 h, 24 h (7 tentativas além da primeira, cerca de 45 horas). `Retry-After` do destino é respeitado até 24 h. Esgotou: `dead_letter`. | MVP |
| RN-597 | **Desativação automática.** 20 entregas consecutivas em falha definitiva ou em `dead_letter`, ou nenhum sucesso em 72 horas com entregas pendentes, muda a assinatura para `desativada_por_falhas`; o administrador recebe e-mail e aviso no painel. Eventos novos de assinatura desativada não são enfileirados. | MVP |
| RN-598 | **Reenvio manual.** O administrador vê as entregas (estado, tentativas, último status HTTP, sem corpo de resposta), reenvia uma entrega ou todas as `dead_letter` de um intervalo; o reenvio usa o mesmo `id_evento` e o conteúdo **atual** da projeção pública, com `X-FeedSM-Tentativa` incrementado. Dead-letter fica 30 dias. | MVP |

**Critérios de aceite**

> **Dado** uma assinatura com URL `https://intranet-interna.acme.local/hook` que resolve para 10.0.4.12,
> **Quando** o administrador tenta salvar,
> **Então** o FeedSM recusa com "Este endereço aponta para uma rede interna e não pode receber webhooks." e nada é gravado.

> **Dado** uma assinatura válida cujo DNS passa a resolver para 169.254.169.254 depois do cadastro,
> **Quando** chega a próxima entrega,
> **Então** a entrega falha sem conexão aberta, com erro "destino em faixa não pública", e conta para RN-597.

> **Dado** o destino respondendo 503 nas tentativas 1 a 3 e 200 na quarta,
> **Quando** o despachante processa,
> **Então** a entrega fica `entregue` com `tentativas = 4` e o destino recebeu quatro vezes o mesmo `X-FeedSM-Id-Evento`.

---

## 6. WhatsApp e SMS (Fase 3, esboço)

| Tema | Esboço | Situação |
| --- | --- | --- |
| Provedor WhatsApp | WhatsApp Business Cloud API da Meta, número da empresa cliente | A verificar contratação e custos |
| Mensagem iniciada pela empresa | Exige modelo de mensagem aprovado pela Meta; janela de atendimento após mensagem do usuário | A verificar em https://developers.facebook.com/docs/whatsapp/cloud-api |
| Webhook de status e respostas | Assinatura `X-Hub-Signature-256` (`sha256=` + HMAC-SHA256 com o App Secret) e verificação por `hub.challenge` | Conferido |
| Consentimento (LGPD) | Opt-in explícito por pessoa e por canal, registrado com data; descadastro por palavra-chave "SAIR" | Regra própria na Fase 3, com RN-600 em diante |
| Conteúdo | Só eventos curtos: "Seu pedido RITM0001311 foi concluído. Veja em servicos.acme.com.br". Nunca nota, nunca dado de item sensível | Mesma RN-580 |
| SMS | Provedor a verificar (L-001 ampliada); apenas alertas P1 a plantonistas e códigos; texto até 160 caracteres | A verificar |

---

## 7. Regras de notificação por evento (MVP)

Padrões de fábrica; o administrador liga e desliga por evento e canal, e cada pessoa ajusta as próprias preferências dentro do que o administrador permitir (detalhe em RN-450 em diante).

| Evento | Solicitante e beneficiário | Responsável | Grupo atribuído | Canal do grupo (Slack/Teams) | Webhook |
| --- | --- | --- | --- | --- | --- |
| INC criado | E-mail "Recebemos seu chamado" | Não se aplica | App | Sim, se P1 ou P2 | `incidente.criado` |
| INC atribuído | Não | E-mail, app, chat direto | Não | Não | `incidente.atualizado` |
| Nota pública adicionada por agente | E-mail com o texto | App | Não | Não | `nota_publica.criada` |
| Nota pública adicionada pelo solicitante | Não | E-mail, app | App se sem responsável | Não | `nota_publica.criada` |
| Nota privada adicionada | **Nunca** | App | App | Só "Nova nota privada em ..." se ligado | **Nunca** |
| SLA em 75% | Não | App, chat direto | Coordenador por app | Sim, se P1 | Não |
| SLA vencido | Não | E-mail, app | Coordenador por e-mail | Sim | `incidente.atualizado` |
| INC resolvido | E-mail com pedido de confirmação | Não | Não | Não | `incidente.resolvido` |
| Aprovação pendente | Não se aplica | Não se aplica | Não se aplica | Mensagem direta ao aprovador | `aprovacao.decidida` só na decisão |
| RITM concluído | E-mail | Não | Não | Não | `item_requisicao.atualizado` |
| CHG agendada | Não | E-mail | Não | Canal do CAB | `mudanca.agendada` |

| ID | Regra | Fase |
| --- | --- | --- |
| RN-599 | **Agrupamento.** Eventos do mesmo registro para o mesmo destinatário e canal dentro de 2 minutos são agrupados numa única mensagem de e-mail ou chat ("3 atualizações em INC0004512"), exceto P1 e aprovação, que saem na hora. Quem fez a ação não é notificado da própria ação. | MVP |

---

## 8. Modelos de mensagem (pt-BR, exemplos reais)

Variáveis disponíveis: `registro.numero`, `registro.titulo`, `registro.estado_rotulo`, `registro.prioridade`, `registro.url`, `pessoa.primeiro_nome`, `nota.texto` (só nota pública), `sla.vence_em_local`, `aprovacao.numero`, `instalacao.nome`. Variável fora da lista é erro de validação do modelo no painel.

**E-mail: chamado recebido**

```
Assunto: [INC0004512] Recebemos seu chamado: Lentidão no ERP na filial Campinas

Olá, Marina.

Registramos seu chamado INC0004512 com prioridade P2 (alta).
Nossa meta de primeira resposta é até hoje, 05/12, às 16:32.

Acompanhe e responda por aqui ou pelo portal:
https://servicos.acme.com.br/incidentes/INC0004512

Para acrescentar informações, basta responder a este e-mail.

Service Desk Acme
```

**E-mail: nova resposta do atendimento**

```
Assunto: [INC0004512] Nova resposta no seu chamado

Olá, Marina.

Carlos Mendes respondeu ao chamado INC0004512:

"O fornecedor confirmou a janela de correção para hoje às 18:00.
Avisaremos assim que terminar."

Responda a este e-mail se precisar complementar.
https://servicos.acme.com.br/incidentes/INC0004512
```

**E-mail: resolvido, pedido de confirmação**

```
Assunto: [INC0004512] Seu chamado foi resolvido

Olá, Marina.

Marcamos o chamado INC0004512 como resolvido.
Solução: ajuste no índice de pedidos do ERP, aplicado às 18:20.

Se o problema continuar, responda a este e-mail até 10/12 e o chamado volta para atendimento.
Sem resposta até lá, ele será encerrado automaticamente.
```

**E-mail: aprovação pendente**

```
Assunto: [APR0003310] Aprovação pendente: Acesso ao ERP Financeiro para Lucas Ferreira

Olá, Renata.

Rafael Lima pediu acesso ao ERP Financeiro (perfil Consulta) para Lucas Ferreira.
Item: RITM0001311  |  Requisição: REQ0001024

Aprovar ou rejeitar:
https://servicos.acme.com.br/aprovacoes/APR0003310

Esta aprovação vence em 07/12 às 18:00.
```

**Slack ou Teams: canal do grupo**

```
INC0004513  P1 crítica
PostgresReplicationLag em srv-db-02:9187
Grupo: Banco de Dados  |  Responsável: ninguém  |  SLA de resposta vence 03:25
[Assumir] [Abrir no FeedSM]
```

**Slack: mensagem direta de aprovação**

```
Renata, você tem uma aprovação pendente.
APR0003310: Acesso ao ERP Financeiro (Consulta) para Lucas Ferreira, pedido por Rafael Lima.
Vence em 07/12 às 18:00.
[Aprovar] [Rejeitar no FeedSM]
```

**Slack: respostas efêmeras**

```
Pronto. Você assumiu o INC0004513.
INC0004513 já foi assumido por Carlos Mendes às 03:12.
Você não tem permissão para assumir este registro.
Vincule sua conta do FeedSM para usar este botão: <link válido por 10 minutos>
Aprovação APR0003310 registrada às 09:14. Obrigado, Renata.
```

---

## 9. Segredos desta área

| Segredo | Recuperável? | Armazenamento |
| --- | --- | --- |
| Bot token do Slack | Sim | Banco cifrado (CTRL-018) |
| Signing Secret do Slack | Sim | Banco cifrado (CTRL-018, ADR 0023); não é variável de ambiente (`estrutura-do-repositorio.md` SD-066) |
| URL do Workflows do Teams (a URL é a credencial) | Sim | Banco cifrado; exibida mascarada no painel |
| Segredo de webhook de saída | Sim | Banco cifrado; exibido uma vez na criação e na rotação |
| Chave do provedor de e-mail | Sim | Variável de ambiente `EMAIL_PROVEDOR_CHAVE_API`, `--sensitive` |
| App Secret da Meta (Fase 3) | Sim | Variável de ambiente `--sensitive` |

## 10. Pendências desta área

| Item | Tipo | Proposta |
| --- | --- | --- |
| Ações dentro do Teams sem navegador (bot) | Nova lacuna | Fase 2, com ADR sobre registro de app no Entra ID de cada cliente |
| `Action.OpenUrl` no card postado pelo Workflows | A verificar | Teste numa conta de desenvolvimento Microsoft 365 na Fase 2 |
| Escopos e manifesto do app Slack | A verificar | Spec da Fase 2 |
| Mecanismo do despachante | Resolvido | ADR 0020: outbox em `eventos_atividade`, `after()` e tique |
