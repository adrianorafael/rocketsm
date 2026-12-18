# Visão de arquitetura do FeedSM

Este documento descreve como o FeedSM é montado: quem fala com ele (contexto), em que peças ele roda (contêineres), como o código se divide por dentro (componentes e camadas), o que cabe ao Supabase e o que cabe à Vercel, os cinco fluxos críticos em diagrama de sequência, onde ficam validação, autorização, tratamento de erro, cache e textos traduzíveis, e como uma instalação serve vários portais. Ele é o mapa que as specs da Fase 3 em diante seguem. Itens de decisão usam a faixa `SD-001` a `SD-049`. Cada item leva a marca MVP, Fase 2 ou Fase 3. Contrato de referência: [lacunas-e-premissas.md](../00-controle/lacunas-e-premissas.md); limites numéricos: [limites-e-custos.md](limites-e-custos.md); filas, jobs e relógio de SLA: [filas-jobs-e-sla.md](filas-jobs-e-sla.md) e ADR 0020 (escritos em paralelo por outra agente; este documento não decide o mecanismo e se alinha ao que ele decidiu: outbox em `eventos_atividade`, tique por Vercel Schedules com alvo `function`, `pg_cron` para o que é só SQL, SD-100 a SD-105).

Atualizado em 2026-12-05, Fase 2. Decisões novas desta área: ADR [0025](../00-controle/registro-de-decisoes/0025-camadas-e-acesso-a-dados.md) (camadas e acesso a dados) e ADR [0026](../00-controle/registro-de-decisoes/0026-portal-por-caminho.md) (portal por caminho).

Convenções: "conferido" quer dizer lido na documentação oficial em 2026-12-05, com a URL; "segundo a skill" quer dizer conferido pela skill `development-pattern-for-web-apps` (D-025) em 2026-10-10 ou 2026-11-28; "a verificar" quer dizer não conferido, com o link onde conferir.

## 1. Contexto (C4, nível 1)

```mermaid
flowchart TB
  SOL["Solicitante<br/>(colaborador da empresa, portal)"]
  AGE["Agente, coordenador, gestor de mudanças<br/>(console de atendimento)"]
  ADM["Administrador e auditor da instalação"]
  OPE["Operador do fornecedor<br/>(provisiona, atualiza, opera várias instalações)"]
  FS["FeedSM<br/>uma instalação por empresa (D-022)"]
  MON["Ferramentas de monitoramento<br/>Alertmanager, Grafana (MVP); Zabbix, Datadog e outras (Fase 2)"]
  API["Sistemas do cliente via API REST /api/v1"]
  MAILIN["Provedor de e-mail de entrada (L-001)"]
  MAILOUT["Provedor de e-mail de envio (L-001)"]
  SLK["Slack (app próprio da empresa)"]
  TMS["Microsoft Teams (Workflows, ADR 0017)"]
  WHS["Receptores de webhooks de saída"]
  AV["Antivírus de anexos (L-002)"]
  EXT["Monitor externo de disponibilidade<br/>e canal de alerta do operador"]

  SOL -->|"HTTPS, navegador"| FS
  AGE -->|"HTTPS, navegador, Realtime"| FS
  ADM -->|"HTTPS, navegador"| FS
  OPE -->|"CLI e painéis Vercel e Supabase,<br/>nunca a interface do cliente"| FS
  MON -->|"webhook com token ou HMAC"| FS
  API -->|"chave de API com escopos"| FS
  MAILIN -->|"webhook com segredo do provedor"| FS
  FS -->|"envio transacional"| MAILOUT
  FS -->|"chat.postMessage; recebe interações assinadas"| SLK
  SLK -->|"interações assinadas"| FS
  FS -->|"Adaptive Card via URL do Workflows"| TMS
  FS -->|"POST assinado"| WHS
  FS -->|"verificação de anexo"| AV
  EXT -->|"GET /api/saude a cada minuto"| FS
  FS -->|"alertas técnicos"| EXT
```

| Ator ou sistema externo | Relação com o FeedSM | Credencial | Fase |
| --- | --- | --- | --- |
| Solicitante | Navega no portal (anônimo quando o portal é público, P-007), submete carrinho, acompanha e responde | Sessão do Supabase Auth | MVP |
| Agente, coordenador, gestor de mudanças | Filas, kanban, registros, aprovações, calendário de mudanças | Sessão do Supabase Auth, MFA conforme `instalacao.mfa_obrigatorio_papeis` | MVP |
| Administrador, auditor | Painel `/administracao`, trilha de auditoria | Sessão, MFA recomendado (P-006, R-002) | MVP |
| Operador do fornecedor | Provisionamento, migração, atualização, runbooks; não usa a interface do cliente para operar | Contas Vercel, Supabase e GitHub com MFA (PV-13) | MVP |
| Ferramentas de monitoramento | Enviam alertas que viram INC (ADR 0016) | Token de cabeçalho com hash ou segredo HMAC cifrado (CTRL-007) | MVP (2 predefinições), Fase 2 (demais) |
| Sistemas via API | Criam e consultam registros | Chave de API com hash e escopos (CTRL-006) | MVP |
| Provedor de e-mail de entrada | Entrega e-mails recebidos | Segredo do provedor (nome provisório `EMAIL_ENTRADA_SEGREDO_WEBHOOK`) | MVP |
| Provedor de e-mail de envio | Recebe as mensagens da fila `fila_envios` | Chave do provedor em variável Sensitive | MVP |
| Slack | Recebe mensagens; devolve cliques em Assumir e Aprovar | Bot token e Signing Secret cifrados no banco (SD-030) | MVP |
| Teams | Recebe Adaptive Card; o botão abre a página de confirmação no FeedSM | URL do Workflows cifrada no banco | MVP (bot na Fase 2) |
| Receptores de webhooks de saída | Recebem eventos assinados | Segredo de assinatura cifrado | MVP |
| Antivírus | Verifica anexos antes do download | A decidir no ADR de L-002 | MVP |
| Monitor externo e canal de alerta | Mede disponibilidade e recebe alertas que não podem depender da própria instalação | URL de alerta em variável Sensitive (SD-086) | MVP |

### SD-001: uma instalação é um sistema fechado (MVP)

Cada empresa tem um projeto Vercel, um projeto Supabase, um domínio e segredos próprios (D-022, RNF-109). Nenhum componente de runtime é compartilhado entre instalações: nem banco, nem fila, nem cache, nem canal de alerta com dado de cliente. O único artefato comum é o código (repositório-template, ADR 0018). O painel do operador (ver [observabilidade-e-operacao.md](observabilidade-e-operacao.md), SD-088) fica fora das instalações e só lê sinais técnicos sem dado pessoal.

## 2. Contêineres

```mermaid
flowchart LR
  subgraph NAV["Navegador"]
    RSC["HTML renderizado no servidor<br/>(Server Components)"]
    CC["Client Components (folhas)<br/>formulários, kanban, assinatura Realtime,<br/>upload direto ao Storage"]
  end

  subgraph VER["Vercel, projeto da instalação, região gru1"]
    PX["proxy.ts<br/>caixa canônica, sessão, CSP com nonce,<br/>id de correlação"]
    APP["Next.js App Router (Node.js, Fluid Compute)<br/>páginas, Server Actions, Route Handlers"]
    JOB["Funções agendadas (tique e rotinas diárias)<br/>Vercel Schedules, alvo function (ADR 0020)"]
    CDN["CDN da Vercel<br/>assets e páginas anônimas do portal"]
  end

  subgraph SUP["Supabase, projeto da instalação, sa-east-1"]
    AUTH["Auth<br/>e-mail e senha, SSO, MFA,<br/>hook de token gancho_token_acesso"]
    REST["Data API (PostgREST)"]
    PG[("Postgres<br/>RLS em toda tabela, papéis<br/>authenticated, anon, feedsm_integracao")]
    STO["Storage<br/>anexos (privado), marca (leitura pública)"]
    RT["Realtime<br/>Broadcast em tópicos privados"]
    POOL["Supavisor (pooler)<br/>porta 6543, modo transação"]
  end

  RSC --> PX --> APP
  CC --> PX
  CC -->|"URL assinada de upload"| STO
  CC -->|"wss, canal privado"| RT
  APP -->|"cliente do usuário (JWT)"| REST
  APP -->|"cliente do usuário (JWT)"| AUTH
  APP -->|"feedsm_integracao, SQL parametrizado"| POOL
  JOB -->|"cliente administrativo ou conexão do job"| POOL
  REST --> PG
  POOL --> PG
  AUTH --> PG
  RT --> PG
  STO --> PG
  CDN --> APP
```

| Contêiner | Tecnologia | Responsabilidade | Fase |
| --- | --- | --- | --- |
| Aplicação web | Next.js 16 (App Router, TypeScript), React 19, Tailwind 4, na Vercel com Fluid Compute | Portais, console de atendimento, administração, API REST, entrada de webhooks e e-mail, interações do Slack | MVP |
| `proxy.ts` | Convenção do Next 16 que substitui `middleware.ts` (segundo a skill, `next@16.4.0`) | Conveniência de roteamento e sessão; nunca barreira de autorização | MVP |
| Jobs | Funções agendadas pelo Vercel Schedules com alvo `function` (privado, sem URL pública) e `pg_cron` para o que é só SQL, conforme filas-jobs-e-sla.md SD-101 a SD-104 | Relógio de SLA, despacho de `fila_envios` e `entregas_webhook`, processamento de `eventos_recebidos`, retenção, reset da demonstração | MVP |
| Banco | Supabase Postgres com RLS | Dados, regras de visibilidade, numeração, auditoria imutável, outbox | MVP |
| Auth | Supabase Auth | Identidade, sessão, MFA, SSO, convites; hook de token | MVP |
| Storage | Supabase Storage | Anexos privados com URL assinada; bucket `marca` público (ADR 0012) | MVP |
| Realtime | Supabase Realtime, Broadcast privado (ADR 0015) | Sinal curto de mudança para kanban, filas, registro aberto e feed | MVP |

### SD-002: região e proximidade (MVP)

Funções da Vercel em `gru1` e banco em `sa-east-1` ([limites-e-custos.md](limites-e-custos.md) §1.2, P-032). A região padrão do projeto é definida pela chave `regions` no `vercel.json` (conferido em https://vercel.com/docs/functions/configuring-functions/region, exemplo `"regions": ["sfo1"]`). Se o projeto adotar `vercel.ts` com `@vercel/config`, a chave equivalente fica a verificar em https://vercel.com/docs/project-configuration. Falha de região (`functionFailoverRegions`) é recurso Enterprise (mesma página) e não entra no MVP.

### SD-003: runtime Node.js com Fluid Compute, sem Edge (MVP)

Toda rota roda no runtime Node.js, padrão em projetos novos com Fluid Compute e duração padrão de 300 s (limites-e-custos §1.2). Nenhum arquivo declara `runtime = 'edge'`: o Edge runtime está descontinuado na orientação atual do ecossistema e o `@supabase/ssr`, o driver Postgres e o `server-only` são usados em Node. Consequência de Fluid Compute: uma instância atende requisições concorrentes, então nenhuma variável de módulo guarda dado de requisição (skill R20, `codigo-limpo-e-padroes.md` §2).

## 3. Componentes e camadas

```mermaid
flowchart TB
  subgraph UI["Interface"]
    P["app/**/page.tsx, layout.tsx<br/>Server Components"]
    C["components/ui, components/&lt;modulo&gt;<br/>recebem dados por props"]
  end
  subgraph ENT["Entrada (adaptadores)"]
    SA["Server Actions<br/>app/**/acoes.ts"]
    RH["Route Handlers<br/>app/api/**/route.ts"]
  end
  subgraph CU["Casos de uso"]
    UC["lib/casos-de-uso/&lt;modulo&gt;/*.ts<br/>orquestram: carregam, decidem, gravam"]
  end
  subgraph DOM["Domínio puro"]
    D["lib/dominio/&lt;modulo&gt;/*.ts<br/>regras sem next/* nem @supabase/*"]
  end
  subgraph DAD["Acesso a dados"]
    DA["lib/dados/&lt;modulo&gt;.ts<br/>único lugar que consulta o banco"]
    SB["lib/supabase/servidor.ts, navegador.ts,<br/>integracao.ts, admin.ts"]
  end
  subgraph TRANS["Transversal"]
    ENV["lib/env.ts"]
    SES["lib/sessao.ts"]
    LOG["lib/observabilidade/*"]
    I18N["lib/i18n/*"]
  end

  P --> C
  P --> DA
  C --> SA
  SA --> UC
  RH --> UC
  UC --> D
  UC --> DA
  DA --> SB
  SB --> ENV
```

### SD-004: quatro camadas mais casos de uso (MVP)

| Camada | Pasta | Faz | Não faz |
| --- | --- | --- | --- |
| Interface | `app/` (páginas, layouts), `components/` | Compõe a tela; página (Server Component) lê pela camada de dados; Client Component só nas folhas, com motivo | Regra de negócio; consulta ao banco a partir de componente |
| Entrada | Server Actions e Route Handlers | Autenticação do chamador, validação Zod, montagem do contexto de execução, chamada do caso de uso, mapeamento de erro, revalidação | Lógica de negócio; acesso direto a tabela |
| Casos de uso | `lib/casos-de-uso/` | Orquestração de uma operação de negócio: carrega pelo acesso a dados, decide pelo domínio, grava pelo acesso a dados, na ordem certa e numa transação quando preciso | Ler cookie, cabeçalho ou `process.env`; escolher cliente do Supabase |
| Domínio | `lib/dominio/` | Regras puras: matriz de prioridade, estado derivado da REQ, transições permitidas, cálculo de prazo de SLA sobre calendário, mapeador de payload, deduplicação, serializador de saída externa | Importar `next/*`, `@supabase/*`, `lib/dados` ou `lib/casos-de-uso` |
| Acesso a dados | `lib/dados/`, `lib/supabase/` | Consultas tipadas e parametrizadas (R5), uma função por consulta, `select` com colunas explícitas | Decidir permissão de negócio no lugar da RLS; aceitar identificador de coluna vindo do usuário fora de allowlist |

Por que existe a pasta de casos de uso (desvio registrado na ADR 0025): a RN-550 exige que interface, API REST, webhook, e-mail e Slack passem pelo **mesmo** serviço de registros. Na skill, quem orquestra é a Server Action; com cinco portas de entrada, a orquestração dentro da action seria copiada cinco vezes. O caso de uso concentra a orquestração e cada porta vira um adaptador fino.

### SD-005: regras de dependência entre camadas (MVP)

| De \ Para | `components` | Server Action, Route Handler | `lib/casos-de-uso` | `lib/dominio` | `lib/dados` | `lib/supabase` |
| --- | --- | --- | --- | --- | --- | --- |
| `app/**/page.tsx` | Sim | Sim (passa a action como prop) | Sim, para leitura composta | Sim (formatar, rótulos) | Sim (leitura) | Não |
| `components/ui` | Só `ui` | Não | Não | Não | Não | Não |
| `components/<modulo>` | Sim | Recebe por prop ou importa a action do módulo | Não | Sim (funções puras de exibição) | Não | Só `navegador.ts`, para Realtime e upload |
| Server Action, Route Handler | Não | Não | Sim | Sim (esquemas Zod compartilhados) | Não, exceto leitura simples sem regra | Sim, para obter o cliente e montar o contexto |
| `lib/casos-de-uso` | Não | Não | Sim (composição) | Sim | Sim | Não (recebe o acesso já ligado ao cliente) |
| `lib/dominio` | Não | Não | Não | Sim | Não | Não |
| `lib/dados` | Não | Não | Não | Só tipos | Sim | Sim |

Verificação: regra de ESLint de importações restritas (nome da regra e plugin a verificar na spec de fundação) e revisão do revisor do squad (skill R20, checklist §6). Importação que sobe a escada é defeito de desenho.

### SD-006: contexto de execução passado ao caso de uso (MVP)

Todo caso de uso recebe, como primeiro argumento, um `ContextoExecucao` montado pela porta de entrada. Ele carrega o ator e o acesso a dados já ligado ao cliente certo. O caso de uso nunca escolhe cliente nem lê sessão.

```ts
// lib/casos-de-uso/contexto.ts (esboço; nomes finais na spec de fundação)
export type Ator =
  | { tipo: 'usuario'; usuarioId: string; canal: 'interface' | 'portal' | 'slack' | 'teams' }
  | { tipo: 'integracao'; origemId: number; escopos: readonly string[]; canal: 'api' | 'webhook' | 'email' }
  | { tipo: 'sistema'; job: 'sla' | 'despacho' | 'eventos_recebidos' | 'retencao' | 'demo' };

export type ContextoExecucao = {
  ator: Ator;
  dados: AcessoDados;        // implementação de lib/dados ligada ao cliente da porta
  idCorrelacao: string;      // SD-081
  agora: () => Date;         // relógio injetável: testes determinísticos
};
```

`AcessoDados` é uma implementação concreta única de `lib/dados`, construída com o cliente que a porta entregou (usuário, integração ou job). Não há interface por tabela nem implementação alternativa por injeção: nos testes de unidade, o domínio puro não precisa de `dados`, e os testes de caso de uso rodam contra o Supabase local (ADR 0025).

| Porta | Quem monta | Cliente por trás de `dados` |
| --- | --- | --- |
| Página, Server Action, Route Handler com sessão | `lib/sessao.ts` (`exigirSessao`) | Cliente do usuário (`criarClienteServidor`, publishable key e cookies) |
| `/api/v1/*`, webhooks de entrada, e-mail de entrada | `lib/integracoes/autenticar.ts` | Conexão do papel `feedsm_integracao` com `feedsm.origem_id` na transação (ADR 0008) |
| Interações do Slack | `lib/integracoes/slack/` | Ver SD-022 |
| Jobs | Função agendada (`executarJob(nome, contexto)`, filas-jobs-e-sla.md SD-105) | Conexão `POSTGRES_URL` para reservar lotes com `for update skip locked` e cliente administrativo para Storage e Auth Admin (SD-007) |

### SD-007: vias de acesso ao banco (MVP)

| Via | Arquivo | Passa pela RLS | Onde é permitida |
| --- | --- | --- | --- |
| Cliente do usuário (`criarClienteServidor`, `criarClienteNavegador`) | `lib/supabase/servidor.ts`, `navegador.ts` | Sim, como a pessoa | Toda tela, Server Action e Route Handler com sessão. É o padrão (ADR 0025) |
| Papel `feedsm_integracao` | `lib/supabase/integracao.ts`, URL `FEEDSM_INTEGRACAO_POSTGRES_URL` na porta 6543 | Sim, com políticas por origem (ADR 0008) | `/api/v1/*`, webhooks de entrada, e-mail de entrada |
| Cliente administrativo (`criarClienteAdmin`, secret key) | `lib/supabase/admin.ts` | Não | Só em jobs, seed (`scripts/seed.ts`) e na exclusão ou anonimização de conta pela Auth Admin API; nunca numa rota que responde a pessoa ou integração |
| Conexão do servidor `POSTGRES_URL` (pooler 6543) | `lib/dados/limite.ts` e `lib/dados/filas.ts` | Não (tabelas sem política para `authenticated`) | O contador de limite de taxa em `eventos_limite` (CTRL-009, filas-jobs-e-sla.md SD-137) e, só dentro de funções agendadas, a reserva de lotes de `fila_envios`, `entregas_webhook`, `entregas_recebidas` e `eventos_atividade` com `for update skip locked` em um único comando (filas-jobs-e-sla.md SD-109). O cliente administrativo não faz essa reserva, porque o PostgREST não expõe `for update skip locked` sem RPC |

Regras: nenhuma conexão direta na porta `5432` a partir da Vercel; pool de no máximo 1 a 2 conexões por instância, prepared statements desligados no modo transação (LC-01). O comportamento de `set_config(..., true)` do papel `feedsm_integracao` com o Supavisor em modo transação ainda precisa de prova de conceito (P-021): se falhar, a alternativa registrada é abrir a transação explícita (`begin; select set_config(...); ...; commit;`) numa única ida ao pooler, o que mantém a configuração local à transação (comportamento do Postgres, https://www.postgresql.org/docs/current/functions-admin.html).

Divergências encontradas e resolvidas por esta regra (ADR 0008 prevalece): a tabela da seção 6 de `08-processos/provisionamento-por-empresa.md` diz que `SUPABASE_SECRET_KEY` atende "entrada de integrações", e `05-dados/politicas-rls.md` §8 descreve a entrada pela via 2 (`POSTGRES_URL`) com autorização no próprio texto. As duas passam a seguir `feedsm_integracao`. Ver relatório da Fase 2.

### SD-008: validação Zod na fronteira (MVP)

Todo dado que vem de fora é `unknown` até passar por um esquema Zod no servidor: `FormData` de Server Action, corpo e `searchParams` de Route Handler, `params` de página dinâmica (número de registro pelo padrão `^(REQ|RITM|SCTASK|INC|ITASK|PRB|PTASK|CHG|CTASK|APR|KB)[0-9]{7}$`), payload de webhook depois do mapeador (CTRL-011), payload de interação do Slack depois da assinatura, respostas do formulário dinâmico de item de catálogo (esquema gerado a partir de `variaveis_item` da versão do formulário, também conferido no banco por `privado.validar_respostas_item`), variáveis de ambiente (`lib/env.ts`). Esquemas compartilhados entre interface e servidor ficam em `lib/dominio/<modulo>/esquemas.ts`; a validação do cliente é conforto, a do servidor é a que vale (skill R6).

### SD-009: autorização sempre no servidor, além da RLS (MVP)

| Camada | Confere | Exemplo |
| --- | --- | --- |
| `proxy.ts` | Só se há sessão para mandar a `/entrar`; não autoriza | Visitante em `/filas` vai para `/entrar` |
| Página e Server Action | Sessão válida (`getClaims()`), papel exigido (lido de `papeis_usuario` pela função do banco, nunca de `user_metadata`) e regra de negócio do caso de uso | `assumirRegistro` exige papel de atendente e `pode_atender_tarefa` |
| Route Handler de integração | Credencial da origem por hash, estado da origem, escopo da allowlist antes de qualquer gravação | `POST /api/v1/incidentes` exige `incidentes:escrever` |
| Banco | RLS em toda tabela, funções `privado.*` (`pode_ver_tarefa`, `pode_atender_tarefa`, `pode_ler_interno`), política restritiva de MFA | Agente fora do grupo não lê a nota privada mesmo com bug na ação |
| Saída | Serializador único (ADR 0006) e permissão no momento do envio (RN-583) | E-mail ao solicitante nunca leva nota privada |

O claim de papel que o hook `gancho_token_acesso` coloca no JWT serve para a interface decidir o que mostrar (menu, botões). A autorização efetiva lê a tabela `papeis_usuario` pelas funções do banco (ADR 0007), porque o JWT só muda na renovação.

### SD-010: registro invisível responde 404, nunca 403 (MVP)

Página, API e ação respondem "não encontrado" quando o registro não existe **ou** quando a pessoa não pode vê-lo. Assim a URL `/incidentes/INC0004513` não confirma a existência de um incidente de outro grupo (skill `rotas-e-urls.md` §2, CT-SEC-009). A API usa o código `nao_encontrado` do catálogo de erros de `07-integracoes` §2.6.

### SD-011: tratamento de erros (MVP)

| Tipo | Origem | Para a pessoa | Para a API | No log |
| --- | --- | --- | --- | --- |
| Validação | Zod na entrada | Mensagem por campo, texto de `lib/i18n` | 422 com lista de campos | Nível `info`, sem o valor recebido |
| Regra de negócio (`ErroDeDominio`) | `lib/dominio`, com `codigo` estável: `transicao_invalida`, `justificativa_obrigatoria`, `conflito_de_versao`, `limite_wip_atingido` | Mensagem específica traduzida | 409 ou 422 com `codigo` e link `/api/v1/erros/<codigo>` | `info` |
| Não encontrado ou sem acesso | Consulta vazia sob RLS | `notFound()` (página 404 real) | 404 | `info` |
| Limite de taxa | `lib/dados/limite.ts` | "Muitas tentativas. Aguarde 15 minutos." | 429 com `Retry-After` | `aviso` |
| Falha de dependência | Supabase, provedor de e-mail, Slack | "Não foi possível concluir agora. Tente de novo em instantes." | 503 | `erro` com `id_correlacao` |
| Defeito | Exceção não prevista | `error.tsx` com mensagem genérica e o código de correlação curto para o suporte | 500 com `id_correlacao` | `erro` com pilha (só no servidor) |

Regras: casos de uso devolvem `Resultado<T, ErroDeDominio>` para regra de negócio e lançam só para defeito e falha de dependência; nenhum `catch` vazio; mensagem do Postgres, nome de tabela e pilha nunca chegam à tela (skill `stack-nextjs-vercel.md` §7); a página de erro mostra o `id_correlacao` curto (8 caracteres) para o suporte cruzar com o log.

### SD-012: concorrência otimista por versão do registro (MVP)

`tarefas.versao` é incrementada por trigger a cada atualização (`esquema-sql-inicial.sql`, `proteger_identidade_tarefa`). Toda alteração vinda da interface envia a versão que a tela leu; o acesso a dados grava com `.eq('versao', versaoLida)`. Zero linhas afetadas vira `conflito_de_versao`, e a tela recarrega o cartão com a mensagem "INC0004512 foi alterado por Carlos Mendes às 10:42. Confira e tente de novo." Integrações e Slack também passam a versão quando a conhecem; sem ela, a operação é idempotente pela regra de negócio (RN-592).

### SD-013: efeitos externos só depois do commit (MVP)

Nenhum envio externo (e-mail, Slack, Teams, webhook, antivírus) acontece dentro da transação de negócio nem antes do commit. A transação grava a linha de `eventos_atividade` junto com a mudança (RN-581); essa linha é o evento de domínio. O despachante, no tique, aplica as regras de notificação, monta o conteúdo pelo serializador único e grava uma linha por destino em `fila_envios` (e-mail, Slack, Teams), `notificacoes_app` e `entregas_webhook`, e só então envia (filas-jobs-e-sla.md SD-100). Nomes canônicos conforme o README de controle: `eventos_saida` e `entregas_saida`, citados antes em `07-integracoes` (alinhado na consolidação), correspondem a `fila_envios` e `entregas_webhook`.

### SD-014: sinal de tempo real emitido pelo banco (MVP)

O sinal de Broadcast (ADR 0015) é emitido por trigger `after insert or update` em `tarefas`, `notas_publicas`, `notas_privadas`, `aprovacoes` e `eventos_atividade`, chamando `realtime.send(payload, event, topic, is_private)` com `is_private = true` (função conferida em https://supabase.com/docs/guides/realtime/broadcast: "Database: Adds a new entry to `realtime.messages` where a logical replication is set to listen for changes"). Como a gravação em `realtime.messages` está na mesma transação, o sinal só sai se a transação for confirmada, e nenhuma rota precisa da secret key para publicar. Payload: `{"evento":"atualizado","tarefa_id":48211,"versao":7}`, sem título, sem texto de nota. Tópicos: `tarefa:<id>`, `fila:<grupo_id>`, `usuario:<uuid>` (políticas em `05-dados/politicas-rls.md` §9). O trigger de `notas_privadas` e o de `eventos_atividade` com visibilidade `interna` não publicam em `tarefa:<id>`, que o solicitante pode assinar: só a existência do sinal já revelaria que houve nota privada (R-001). Eles publicam em `interno:<id>`, autorizado por `privado.pode_ler_interno(id)`. Esse tópico ainda não está nas políticas de `realtime.messages`: pedido a `05-dados/politicas-rls.md` §9. O custo do trigger por mudança e o volume de mensagens (limites-e-custos LC-02) ficam medidos no piloto. O envio pela API REST de Broadcast fica a verificar e não é usado.

### SD-015: anexos sem passar pela função (MVP)

O navegador pede ao servidor uma URL assinada de upload (Server Action que cria a linha `anexos` com `verificacao = 'pendente'` e caminho gerado pelo servidor), envia o arquivo direto ao bucket privado `anexos` e avisa a conclusão. A URL de download é criada com o cliente do usuário, vale 60 segundos e só existe depois do antivírus (`05-dados/politicas-rls.md` §10, LC-05, RNF-122). Logotipos e capas de portal ficam no bucket `marca`, leitura pública, gravação só pelo servidor (ADR 0012).

### SD-016: Supabase Auth e hook de token (MVP)

Login, sessão, recuperação de senha, convites, SSO (Google, Microsoft Entra ID, SAML no Pro) e MFA TOTP ficam no Supabase Auth (D-004, limites-e-custos §2.1). O hook de token de acesso `public.gancho_token_acesso` acrescenta ao JWT `app_metadata.papeis` (lista vinda de `papeis_usuario`) e `app_metadata.ativo` (de `perfis.ativo`), conforme o DDL em `esquema-sql-inicial.sql` seção 23. O nível de autenticação (MFA) vem do claim `aal` que o próprio Supabase Auth emite, não do hook. Ligar o hook no painel é passo manual do provisionamento (R-010) e o seed confere que ele está ativo. No servidor, identidade só por `getClaims()` ou `getUser()`, nunca por `getSession()` (segundo a skill, `supabase-server.ts.template`). E-mails do Auth saem por SMTP próprio desde a primeira instalação (P-033).

### SD-017: o que o `proxy.ts` faz (MVP)

Na ordem: (1) canonicaliza caixa, com a exceção dos números de registro (SD-028); a barra final é removida pelo próprio Next (`trailingSlash: false`, padrão), não pelo `proxy.ts`; (2) gera o `id_correlacao` se a requisição não trouxer um e o põe no cabeçalho da requisição e da resposta (`x-feedsm-correlacao`, SD-081); (3) gera o nonce da CSP e escreve o cabeçalho `Content-Security-Policy` (CTRL-022; suporte a nonce no App Router do Next 16 a verificar em `node_modules/next/dist/docs`); (4) cria o cliente do Supabase e chama `getClaims()` para renovar a sessão, sem código entre a criação e a chamada (template da skill); (5) não redireciona: quem chega sem sessão a uma rota do console ou da administração é mandado para `/entrar` pela guarda da própria página (`exigirSessao` em `lib/sessao.ts`, RF-A01 da spec 0003), e as rotas públicas do portal e `/api/` passam como chegaram; (6) só em `/administracao`, com sessão ativa de quem não tem papel da área, lê `public.minha_autorizacao()`, grava a trilha `acesso_negado_administracao` e reescreve para o 404 da rota inexistente, sem redirecionar nem responder 403; não é barreira, porque a página, as Server Actions e o banco conferem o papel de novo (ADR 0046, que emenda esta SD e o RF-A01). O `matcher` é amplo: tudo menos os arquivos de `_next/static/` (pela forma do nome), `_next/image` e cada arquivo que existe em `public/` e cada ícone de `app/` (pelo nome exato, desde a 0.20.3), sem exceção por extensão, e `/administracao` inteira (ADR 0046). O `proxy.ts` não decide permissão: a CVE-2025-29927 mostrou que ele pode ser pulado (template da skill).

### SD-018: Edge Functions do Supabase não entram no MVP (MVP)

Tudo que uma Edge Function faria aqui (receber webhook, despachar fila, enviar e-mail) cabe numa rota Node.js da Vercel com as mesmas bibliotecas, os mesmos testes e o mesmo deploy. Uma Edge Function acrescentaria um segundo runtime (Deno), um segundo pipeline de deploy por instalação e outro lugar para segredos, contra D-024. Os limites dela (2 s de CPU por requisição, 256 MB, limites-e-custos §2.4) também não ajudam o processamento de lote. Reavaliar só se o ADR 0020 escolher `pgmq` e precisar de um consumidor perto do banco.

### SD-019: requisitos de arquitetura para jobs e filas (MVP)

O mecanismo é decidido no ADR 0020 e descrito em [filas-jobs-e-sla.md](filas-jobs-e-sla.md). Qualquer que seja ele, a arquitetura exige:

| Requisito | Motivo |
| --- | --- |
| Toda execução grava uma linha de controle (`execucoes_job`, DDL proposto em filas-jobs-e-sla.md SD-107; ainda ausente do rascunho `esquema-sql-inicial.sql` lido em 2026-12-05) com `job`, `iniciado_em`, `terminado_em`, `status`, `processados`, `erro` | RB-04, RB-05, painel técnico (RNF-088) |
| Processamento idempotente por chave de negócio (`fila_envios`, `entregas_webhook (evento_id, canal, destino)`, `eventos_recebidos (origem_id, chave_deduplicacao)`) | Entrega ao menos uma vez das filas da Vercel e de `pgmq` |
| Lotes de até 500 registros e retomada de onde parou | RNF-097 |
| Job não tem rota HTTP pública: o alvo `function` do Vercel Schedules é privado (filas-jobs-e-sla.md §1). Rota com `CRON_SECRET` só existe no plano de saída do beta (SD-105 de lá) | Job não é API pública |
| Job chama os mesmos casos de uso com `ator.tipo = 'sistema'` | RN-550 |
| Cada execução emite métricas de resultado e duração (SD-083) | Observabilidade |

### SD-020: webhook de entrada responde antes de processar (MVP)

A rota autentica, limita taxa e tamanho, grava o corpo bruto em `eventos_recebidos` (ou na fila escolhida no ADR 0020) e responde `202 {"recebido": true, "id_entrega": "..."}` em até 300 ms no p95 (RNF-013, RN-568). Mapeamento, deduplicação, correlação e criação do INC rodam no consumidor, pelo caso de uso `registrarAlerta`.

### SD-021: e-mail de entrada atrás de adaptador (MVP)

O provedor (L-001) fica atrás do adaptador `ProvedorEmailEntrada` em `lib/integracoes/email/`, que normaliza para um objeto único (remetente, destinatários, assunto, `Message-ID`, `In-Reply-To`, `References`, texto, HTML, anexos, resultados de SPF, DKIM e DMARC). As regras RN-577 a RN-579 (threading, autenticação do remetente, anti-loop) ficam no domínio e não conhecem o provedor. Anexos grandes chegam por referência quando o provedor permitir (LC-07).

### SD-022: ações pelo Slack em nome do usuário vinculado (MVP, mecanismo a provar)

A RN-590 exige que Assumir e Aprovar pelo Slack valham como o usuário FeedSM vinculado, com permissão conferida a cada clique. A rota de interações não tem cookie nem JWT da pessoa. Proposta: a rota verifica a assinatura do Slack (`07-integracoes/saida-chat-email-whatsapp-sms.md` §3.4), resolve o vínculo `identidades_externas (workspace, usuário Slack) -> usuario_id`, e chama funções de banco estreitas, `security definer`, executáveis só pelo papel `feedsm_integracao` com origem do tipo chat: `public.assumir_pelo_chat(p_tarefa_id, p_usuario_id)` e `public.decidir_aprovacao_pelo_chat(p_aprovacao_id, p_usuario_id, p_decisao)` (nomes provisórios). Elas reaplicam as mesmas regras de `privado.pode_atender_tarefa` e de `public.decidir_aprovacao` para o usuário informado e gravam a auditoria com `canal = 'slack'`. Isso exige versões das funções auxiliares parametrizadas por usuário, hoje inexistentes (as atuais leem `auth.uid()`). A alternativa de emitir um JWT da pessoa no servidor fica descartada até prova contrária (exigiria o segredo de assinatura do projeto e contorna a renovação de sessão). Decisão final em ADR com a prova de conceito (nova lacuna no relatório). A aprovação exige MFA? A política restritiva de MFA (`politicas-rls.md` §5.1) não se aplica ao chat; aprovações que exigem justificativa ou de mudança emergencial já não têm botão (RN-591).

### SD-029: um serializador para toda saída externa (MVP)

E-mail, Slack, Teams, webhooks de saída, respostas da API para integrações e exportações montam conteúdo a partir de `lib/dominio/saida/serializador.ts`, que só aceita a projeção pública do registro (ADR 0006, RN-580). O serializador não recebe nota privada no tipo de entrada: o TypeScript impede o vazamento por construção, e o teste de isolamento por canal (`politicas-rls.md` §11.2) prova no banco.

### SD-030: segredos recuperáveis no banco, cifrados (MVP, mecanismo em L-007)

Bot token e Signing Secret do Slack, URL do Workflows do Teams, segredos HMAC de entrada e de saída ficam no banco, cifrados com a chave `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` (nome de CTRL-018, de `07-integracoes` §7 e do provisionamento §6). Assim o administrador troca o segredo pelo painel sem redeploy. `SLACK_SIGNING_SECRET` e `SLACK_BOT_TOKEN` não são variáveis de ambiente. Cifragem no app com AES-256-GCM, sem Supabase Vault: ADR 0023.

## 4. Responsabilidades do Supabase e da Vercel

| Recurso | Supabase | Vercel | Fase |
| --- | --- | --- | --- |
| Identidade e sessão | Auth: senha, SSO, MFA, convites, hook de token (SD-016) | `proxy.ts` renova o cookie da sessão (SD-017) | MVP |
| Dados e autorização | Postgres com RLS em toda tabela, funções `privado.*`, auditoria particionada (ADR 0011), numeração (ADR 0014) | Server Actions e Route Handlers conferem de novo (SD-009) | MVP |
| Arquivos | Storage `anexos` privado, `marca` público | Server Action que cria a URL assinada; nunca trafega o arquivo | MVP |
| Tempo real | Realtime Broadcast privado, emitido por trigger (SD-014) | Não participa | MVP |
| Funções | Edge Functions não usadas (SD-018) | Fluid Compute em `gru1` (SD-002, SD-003) | MVP |
| Agendamento e filas | `pg_cron` e `pgmq` candidatos | Vercel Schedules, Queues e Workflow candidatos | Outbox no Postgres, tique por Vercel Schedules, `pg_cron` para SQL (filas-jobs-e-sla.md SD-100 a SD-104) |
| Configuração | Parâmetros da instalação em `instalacao` e `parametros` | Variáveis de ambiente validadas por `lib/env.ts` (ver [estrutura-do-repositorio.md](estrutura-do-repositorio.md), SD-066) | MVP |
| Observabilidade | Logs do projeto (1 dia no Free, 7 no Pro) | Logs de runtime, Custom Metrics, Speed Insights (ver observabilidade-e-operacao.md) | MVP |

## 5. Fluxos críticos

### 5.1 Submeter o carrinho

```mermaid
sequenceDiagram
  autonumber
  actor S as Solicitante (Marina Costa)
  participant P as Página /portais/central-de-ti/carrinho
  participant A as Server Action submeterCarrinho
  participant U as Caso de uso submeterCarrinho
  participant D as lib/dominio (catálogo, aprovação, SLA)
  participant B as Postgres (RLS como Marina)
  S->>P: clica em "Enviar pedido"
  P->>A: FormData (carrinho_id, versões dos formulários)
  A->>A: exigirSessao(), Zod, limite de criação por usuário
  A->>U: contexto(usuário Marina, cliente do usuário)
  U->>B: lê itens_carrinho, versoes_formulario, acessos_item_catalogo
  U->>D: valida respostas, decide aprovações e modelo de tarefas
  U->>B: rpc submeter_carrinho (uma transação)
  Note over B: cria REQ0001024, RITM0001311 e RITM0001312,<br/>aprovações APR, SCTASK pendentes, relógios de SLA,<br/>eventos_atividade (outbox), realtime.send nos tópicos
  B-->>U: números gerados
  U-->>A: Resultado ok
  A->>A: revalidar /portais/central-de-ti/minhas-solicitacoes
  A-->>S: redireciona para .../minhas-solicitacoes/REQ0001024
```

A criação de vários registros numa operação atômica é uma função de banco (`public.submeter_carrinho`, nome provisório, `security invoker`, para a RLS valer como a pessoa) chamada pela camada de dados. A Data API não oferece transação entre várias chamadas; a função garante que um RITM sem REQ nunca existe. Meta: p95 até 1,5 s com 3 itens (RNF-003).

### 5.2 Webhook de alerta

```mermaid
sequenceDiagram
  autonumber
  participant AM as Alertmanager (NOC)
  participant R as Route Handler /api/v1/webhooks/entrada/whk_3mF8qL2zT9
  participant B as Postgres (feedsm_integracao)
  participant J as Tique (Vercel Schedules)
  participant U as Caso de uso registrarAlerta
  participant RT as Realtime
  AM->>R: POST, Authorization: Bearer token
  R->>B: confere hash do token, estado da origem, limite por origem
  R->>B: grava eventos_recebidos (carga bruta, chave de deduplicação)
  R-->>AM: 202 {"recebido": true}
  J->>U: entrega pendente (ator integracao, origem 12)
  U->>U: mapeador declarativo (ADR 0016), Zod do payload genérico
  U->>B: busca alerta disparado pela chave_deduplicacao
  alt chave nova sem correlação
    U->>B: cria INC0004513 (P1), alerta, eventos_atividade
    B->>RT: realtime.send fila:7
  else já disparado
    U->>B: incrementa ocorrencias, sem notificação
  end
  U-->>J: resultado criado ou deduplicado
  J->>J: metric webhook.processado (SD-083)
```

### 5.3 Resposta de e-mail vira nota pública

```mermaid
sequenceDiagram
  autonumber
  actor M as Marina Costa (cliente de e-mail)
  participant PE as Provedor de entrada (L-001)
  participant R as Route Handler /api/v1/webhooks/email-entrada
  participant U as Caso de uso receberEmail
  participant D as lib/dominio/email (RN-577 a RN-579)
  participant B as Postgres (feedsm_integracao, origem e-mail)
  participant J as Despachante (tique)
  M->>PE: responde ao e-mail do INC0004512
  PE->>R: POST com segredo do provedor
  R->>R: confere segredo, adaptador normaliza a mensagem
  R->>U: mensagem normalizada
  U->>D: anti-loop, resultado DMARC, recorte do texto citado
  U->>B: busca mensagens_email por In-Reply-To
  B-->>U: INC0004512, Marina é solicitante
  U->>B: insere nota pública (autora Marina), retoma espera aguardando_usuario,<br/>eventos_atividade (outbox)
  R-->>PE: 200
  J->>B: lê eventos_atividade não despachados, aplica regras de notificação
  J->>J: serializador de saída monta e-mail ao agente Carlos Mendes, grava fila_envios e envia
```

Se a resposta exigir processamento pesado (anexo grande, conversão de HTML), a rota grava a mensagem e o processamento vai para a fila, como no webhook (decisão final junto com o ADR de L-001).

### 5.4 Mover cartão no kanban com sinal Realtime

```mermaid
sequenceDiagram
  autonumber
  actor J as Juliana Prates (agente)
  participant K as Client Component QuadroKanban
  participant A as Server Action moverCartao
  participant U as Caso de uso mudarEstado
  participant B as Postgres (RLS como Juliana)
  participant RT as Realtime (tópico fila:7)
  actor C as Carlos Mendes (outra aba)
  J->>K: arrasta INC0004512 de "Novo" para "Em atendimento"
  K->>K: atualização otimista do cartão
  K->>A: tarefa_id 48211, estado em_atendimento, versao 6
  A->>U: contexto(usuário Juliana)
  U->>U: transição permitida? limite WIP? (lib/dominio)
  U->>B: update tarefas ... where id = 48211 and versao = 6
  alt 1 linha
    B->>RT: realtime.send {"evento":"atualizado","tarefa_id":48211,"versao":7}
    A-->>K: ok, versao 7
    RT-->>C: sinal no canal privado fila:7
    C->>C: rebusca o cartão pela leitura normal (RLS)
  else 0 linhas
    A-->>K: conflito_de_versao
    K->>K: desfaz o movimento e mostra quem alterou
  end
```

Sem Realtime (falha ou bloqueio), a tela cai para atualização a cada 30 s (RNF-021). Meta de visibilidade em até 5 s no p95 (RNF-009).

### 5.5 Aprovação pelo Slack

```mermaid
sequenceDiagram
  autonumber
  participant J as Despachante (tique)
  participant SL as Slack
  actor RM as Rafael Moreira (aprovador)
  participant R as Route Handler /api/v1/integracoes/slack/interacoes
  participant B as Postgres (feedsm_integracao, origem Slack)
  J->>SL: chat.postMessage em mensagem direta: APR0003310, botão feedsm_aprovar
  RM->>SL: clica em "Aprovar"
  SL->>R: POST corpo bruto, X-Slack-Signature, X-Slack-Request-Timestamp
  R->>R: timestamp até 5 min, HMAC v0 em tempo constante, Zod do payload
  R->>B: resolve vínculo (workspace, usuário Slack) para usuário Rafael
  R->>B: decidir_aprovacao_pelo_chat(APR0003310, workspace, usuário Slack de Rafael, aprovada) (SD-022)
  Note over B: confere aprovador designado ou delegado vigente,<br/>aprovação pendente, sem exigência de justificativa,<br/>grava decisão, auditoria canal slack, realtime.send
  B-->>R: aprovada às 09:14
  R-->>SL: 200 em até 3 s, atualiza a mensagem pela response_url
```

## 6. Cache

### SD-023: o que pode ir para cache (MVP)

| Conteúdo | Onde | Invalidação |
| --- | --- | --- |
| Assets estáticos (`/_next/static`, fontes) | CDN da Vercel, imutável | Novo deploy |
| Imagens do bucket `marca` | CDN do Supabase e do navegador | Caminho novo a cada troca de logotipo |
| Projeção **anônima** do portal público: página inicial, categorias, itens e artigos marcados como públicos, renderizados sem sessão | Cache do Next e CDN, com etiqueta por portal (`portal:<slug>`) | Revalidação por etiqueta quando o administrador publica, despublica ou edita item, artigo ou identidade visual daquele portal |
| Dados de referência sem pessoa (matriz de prioridade, rótulos de estado, calendário) | Cache por instância, curto | Revalidação por etiqueta na edição pelo administrador |

A página do portal vista por alguém logado não é a projeção anônima: o que ela mostra depende de "quem vê e quem solicita" (`acessos_item_catalogo`) e do carrinho da pessoa, então é dinâmica. A API de cache do Next 16 a usar (diretiva `'use cache'`, `cacheTag`, `revalidateTag`, ou `revalidatePath`) fica a verificar na documentação versionada em `node_modules/next/dist/docs` na spec de fundação: este documento fixa o princípio, não a função.

### SD-024: o que nunca vai para cache compartilhado (MVP)

Nada com dado pessoal ou dependente de sessão: páginas do console, `/feed`, `/paineis`, registro aberto, carrinho, `minhas-solicitacoes`, administração, respostas de `/api/v1/*`, respostas de Server Action, URLs assinadas do Storage, `/api/saude`. Essas respostas levam `Cache-Control: private, no-store` (CTRL-022; o `setAll` do `@supabase/ssr` já entrega cabeçalhos anti-cache quando renova a sessão, segundo a skill). Variável de módulo nunca guarda resultado de consulta de usuário (SD-003). Critério de aceite em §9.

## 7. Internacionalização

### SD-025: textos externalizados, idioma fora da URL (MVP; outros idiomas na Fase 3)

- Todo texto de interface, e-mail, mensagem de chat e erro fica em `lib/i18n/mensagens/pt-BR.json`, com chaves por módulo (`incidentes.estado.em_atendimento`, `erros.conflito_de_versao`). Componente não tem texto literal (RNF-075). Biblioteca (por exemplo `next-intl`) a decidir na spec de fundação, compatibilidade com Next 16 e Server Components a verificar.
- Datas, números e durações com `Intl`, no fuso da pessoa ou, na falta, em `instalacao.fuso` (P-014, RNF-076). Banco sempre em `timestamptz`.
- O idioma não entra na URL. No MVP só existe `pt-BR` (`instalacao.idioma`); na Fase 3 o idioma vem da preferência da pessoa e do padrão da instalação. Motivo: URL é interface estável (skill R15) e links já enviados por e-mail não podem mudar quando o inglês chegar.
- Rótulos configuráveis pelo administrador (estados, motivos de espera, nomes de categoria) ficam no banco com coluna por idioma quando a Fase 3 chegar; no MVP, uma coluna `rotulo` em pt-BR.
- `lang="pt-BR"` em toda página (RNF-077).

## 8. Vários portais por instalação

### SD-026: portal resolvido por caminho `/portais/<slug>` (MVP)

Decisão na ADR [0026](../00-controle/registro-de-decisoes/0026-portal-por-caminho.md). Resumo da análise:

| Critério | Caminho `/portais/<slug>` | Subdomínio `rh.servicos.empresa.com.br` |
| --- | --- | --- |
| DNS e TLS por portal | Nenhum: um domínio por instalação | Um registro DNS e um certificado por portal, ou curinga, com o TI do cliente a cada portal novo |
| Sessão | Um cookie do Supabase vale para todos os portais | Cookie por subdomínio, ou cookie no domínio pai com escopo largo |
| CSP, CORS, conferência de origem das Server Actions | Uma origem | Várias origens; `serverActions.allowedOrigins` a manter |
| Criar portal pelo painel | Imediato (linha em `portais`) | Depende de DNS e de domínio cadastrado na Vercel |
| Marca percebida pelo usuário | Logotipo, cores e textos por portal (já no modelo) | Endereço próprio por portal |
| Links já existentes nos documentos | `/portais/...` em RF e no painel de administração | Nenhum |

O subdomínio dá endereço próprio por portal, mas custa DNS, certificado e configuração de origem a cada portal, e o administrador perde a autonomia de criar portal sozinho. Domínio próprio por portal fica como evolução da Fase 3, por regravação (`rewrites`) para o mesmo caminho, sem mudar o código das páginas.

### SD-027: resolução do portal e da página inicial (MVP)

| Entrada | Resultado |
| --- | --- |
| `/portais/<slug>` com portal ativo e público | Catálogo e artigos públicos para anônimo; completo para logado conforme `publico_portal` |
| `/portais/<slug>` com portal ativo e privado, visitante anônimo | Redireciona para `/entrar` e volta ao portal (P-007) |
| `/portais/<slug>` inexistente, inativo ou fora do público da pessoa | 404 real (SD-010) |
| `/` sem sessão | Portal com `padrao = true`; sem portal padrão, `/entrar` |
| `/` com sessão | Página inicial escolhida pela pessoa ou padrão do papel (RF-424, RN-041) |
| `/portais` | Lista de portais que a pessoa pode ver; com um só, redireciona para ele |

O slug segue o `check` de `portais.slug` (`^[a-z0-9]+(-[a-z0-9]+)*$`, até 60 caracteres). Renomear slug grava o anterior para redirecionamento 301 (tabela de slugs antigos a acrescentar ao modelo de dados, nova premissa no relatório).

### SD-028: número do registro em maiúsculas na URL (MVP)

O template do `proxy.ts` redireciona com 308 todo caminho com maiúscula para minúsculas. Como todo documento, e-mail e mensagem de chat usa `INC0004512`, a forma canônica do número é em maiúsculas. O `proxy.ts` trata cada segmento do caminho em separado: todo segmento que casa com o padrão de número (sem distinção de caixa, por exemplo `^(inc|req|ritm|sctask|itask|ptask|ctask|prb|chg|kb)[0-9]{7}$`, lista final na spec) é posto em maiúsculas, e os demais em minúsculas. Vale em qualquer posição: `/incidentes/inc0004513/assumir` vai com 308 para `/incidentes/INC0004513/assumir`, e `/incidentes/INC0004513/assumir` não é redirecionado. O resultado é idempotente, então não há laço de redirecionamento.

## 9. Critérios de aceite

> **Dado** a agente Juliana Prates, membro do grupo Banco de Dados, com o INC0004512 aberto em duas abas na versão 6,
> **Quando** ela move o cartão na primeira aba e, na segunda, tenta mudar a prioridade com a versão 6,
> **Então** a segunda gravação não altera nada, a tela mostra "INC0004512 foi alterado por Juliana Prates às 10:42. Confira e tente de novo." e o registro fica na versão 7.

> **Dado** o portal público "Central de TI" com o item "Acesso ao ERP" publicado,
> **Quando** um visitante anônimo abre `/portais/central-de-ti/itens/acesso-ao-erp` e, em seguida, Marina Costa logada abre a mesma URL,
> **Então** o visitante recebe a projeção anônima, que pode vir do cache, e Marina recebe resposta com `Cache-Control: private, no-store`, o botão "Adicionar ao carrinho" e nenhum conteúdo de outra pessoa.

> **Dado** um alerta do Alertmanager entregue na origem `whk_3mF8qL2zT9`,
> **Quando** a rota recebe o POST válido,
> **Então** a resposta 202 sai antes da criação do INC, a linha fica em `eventos_recebidos`, e o INC0004513 aparece na fila do grupo Banco de Dados em até 30 s no p95, sem nenhuma chamada com a secret key.

> **Dado** o usuário Paulo Souza, que não pertence ao grupo Banco de Dados,
> **Quando** ele abre `/incidentes/INC0004513`,
> **Então** a resposta é 404 com a página de erro do FeedSM, igual à de um número inexistente.

> **Dado** um link antigo `/incidentes/inc0004512` colado num chat,
> **Quando** alguém o abre,
> **Então** recebe 308 para `/incidentes/INC0004512`.

> **Dado** o código de `lib/dominio/sla/prazo.ts`,
> **Quando** a CI roda a verificação de importações,
> **Então** qualquer importação de `next/*`, `@supabase/*`, `lib/dados` ou `lib/casos-de-uso` a partir de `lib/dominio` reprova o pull request.

## 10. Itens a verificar

| Item | Onde conferir |
| --- | --- |
| `set_config(..., true)` do papel `feedsm_integracao` no Supavisor em modo transação | Prova de conceito; https://supabase.com/docs/guides/database/connecting-to-postgres |
| API de cache do Next 16 (`'use cache'`, `cacheTag`, `revalidateTag`) e nonce de CSP no App Router | `node_modules/next/dist/docs` da versão do projeto |
| Chave de região no `vercel.ts` (`@vercel/config`) | https://vercel.com/docs/project-configuration |
| Custo do trigger com `realtime.send` por mudança no porte grande | Medição no piloto; https://supabase.com/docs/guides/realtime/broadcast |
| Biblioteca de i18n compatível com Server Components do Next 16 | Spec de fundação |
| Mecanismo das ações pelo Slack em nome do usuário (SD-022) | ADR com prova de conceito |
