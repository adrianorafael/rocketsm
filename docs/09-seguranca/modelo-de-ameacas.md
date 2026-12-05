# Modelo de ameaças do FeedSM

Este documento descreve o fluxo de dados de uma instalação do FeedSM, as fronteiras de confiança, a análise STRIDE resumida por componente e o catálogo de ameaças (`AM-nnn`) com probabilidade, impacto e o controle que trata cada uma (`CTRL-nnn`, definidos em [controles-e-lgpd.md](controles-e-lgpd.md)). Ele serve à arquiteta (decisões de ADR), ao QA (casos de teste de segurança) e à revisão de segurança de cada spec. Nível de segurança N3 (P-001). Os riscos de projeto R-001 a R-009 de `00-controle/lacunas-e-premissas.md` são citados onde uma ameaça os materializa. Ameaças são classificadas como MVP quando o componente existe no MVP, Fase 2 ou Fase 3 quando o componente só chega depois.

Escala usada: **probabilidade** baixa, média, alta (chance de acontecer sem o controle, no porte de D-003); **impacto** baixo, médio, alto (dano a titulares, ao cliente e à confiança no produto). Severidade = combinação das duas, usada para priorizar testes.

---

## 1. Diagrama de fluxo de dados e fronteiras de confiança

```mermaid
flowchart TB
  subgraph Z0["Internet (não confiável)"]
    ANON["Visitante anônimo"]
    USR["Solicitante logado"]
    AGT["Agente, coordenador, gestor"]
    ADM["Administrador"]
    SIS["Sistema cliente da API"]
    MON["Monitoramento (Alertmanager, Grafana)"]
    REM["Remetente de e-mail"]
    RCV["Receptor de webhook de saída"]
  end
  subgraph Z1["Provedores terceiros (confiança limitada)"]
    PEM["Provedor de e-mail (L-001)"]
    SLK["Slack"]
    TMS["Microsoft Teams (Workflows)"]
    AV["Antivírus (L-002)"]
  end
  subgraph Z2["Vercel: aplicação FeedSM (fronteira do app)"]
    POR["Portal público e autenticado"]
    APP["App de atendimento e painel admin"]
    API["API /api/v1 (chave)"]
    WHI["Webhooks de entrada (token/HMAC)"]
    EMI["Entrada de e-mail (segredo do provedor)"]
    INT["Interações Slack (assinatura)"]
    DSP["Despachante de saída (outbox)"]
    DEMO["Modo demonstração"]
  end
  subgraph Z3["Supabase da instalação (dados)"]
    AUTH["Auth"]
    DB[("Postgres com RLS")]
    STG[("Storage privado")]
    RT["Realtime"]
  end
  subgraph Z4["Operação (alta confiança)"]
    PROV["Provisionamento e segredos (Vercel, Supabase)"]
  end

  ANON -->|HTTPS| POR
  USR -->|HTTPS + cookie| POR
  AGT -->|HTTPS + cookie| APP
  ADM -->|HTTPS + cookie + reautenticação| APP
  SIS -->|Bearer chave| API
  MON -->|token ou HMAC| WHI
  REM -->|SMTP| PEM -->|webhook| EMI
  SLK -->|assinatura v0| INT
  POR --> AUTH
  APP --> AUTH
  POR -->|publishable key + JWT| DB
  APP -->|JWT do usuário| DB
  API -->|papel feedsm_integracao| DB
  WHI --> DB
  EMI --> DB
  EMI --> STG
  STG --> AV
  INT -->|usuário vinculado| DB
  APP --> STG
  DB --> RT --> APP
  DB -->|fila_envios e entregas_webhook| DSP
  DSP -->|e-mail| PEM
  DSP -->|Web API| SLK
  DSP -->|URL Workflows| TMS
  DSP -->|HMAC| RCV
  DEMO --> DB
  PROV -.->|secret key, variáveis| Z2
  PROV -.->|projeto, migrações| Z3
```

| Fronteira | Entre | O que cruza | Controle principal |
| --- | --- | --- | --- |
| F1 | Internet e app | Navegação, formulários, cookies | CTRL-022, CTRL-023, CTRL-024, CTRL-010 |
| F2 | Navegador e Supabase direto | Publishable key e JWT chamam a API REST do Supabase sem passar pelo app | CTRL-001, CTRL-002 |
| F3 | Sistemas externos e rotas de integração | Chave de API, payload de alerta, e-mail, interação de chat | CTRL-006, CTRL-007, CTRL-008, CTRL-011, CTRL-013 |
| F4 | App e banco por papel privilegiado | Secret key, papel `feedsm_integracao`, conexão direta | CTRL-041 |
| F5 | Despachante e destinos externos | Conteúdo de registros saindo da instalação | CTRL-003, CTRL-016, CTRL-017 |
| F6 | Operação e instalação | Segredos, migrações, configuração | CTRL-034, CTRL-019 |

---

## 2. STRIDE resumido por componente

S: falsificação de identidade. T: adulteração. R: repúdio. I: divulgação de informação. D: negação de serviço. E: elevação de privilégio. Cada célula cita a ameaça principal; o detalhe está na seção 3.

| Componente | S | T | R | I | D | E |
| --- | --- | --- | --- | --- | --- | --- |
| Portal público | Bot se passando por pessoa (AM-021) | Não se aplica (só leitura anônima) | Não se aplica | Item interno exposto (AM-021) | Raspagem e busca cara (AM-021) | Anônimo chegando a item privado pela API REST (AM-006) |
| App autenticado | Sessão roubada por XSS (AM-024) | CSRF (AM-023) | Ação sem trilha (AM-030) | IDOR (AM-007), SCTASK alheia (AM-008), nota privada (AM-005) | Busca e exportação pesadas (AM-033) | RLS permissiva (AM-006) |
| API pública | Chave vazada (AM-018) | Repetição de POST (AM-016) | Ação de integração sem origem registrada (AM-030) | Nota privada por escopo ou serializador (AM-001) | Rajada de requisições (AM-017) | Chave com escopo largo demais (AM-001, AM-006) |
| Webhooks de entrada | Origem forjada, token vazado (AM-016) | Replay, payload adulterado (AM-016) | Não se aplica | Payload de depuração com segredo guardado (AM-034) | Tempestade de alertas, payload gigante (AM-017, AM-033) | Injeção pelo mapeador (AM-009) |
| E-mail de entrada | Remetente forjado (AM-012) | HTML malicioso (AM-011) | Não se aplica | Resposta a remetente desconhecido confirma usuário (AM-022) | Loop de e-mail (AM-013) | Anexo malicioso (AM-014) |
| Webhooks de saída | Receptor falso recebendo eventos (AM-032) | Receptor sem verificar assinatura (AM-003) | Não se aplica | Nota privada no evento (AM-003) | Destino lento travando o despachante (AM-017) | SSRF para rede interna (AM-015) |
| Slack e Teams | Interação forjada (AM-019) | Replay de clique (AM-019) | Ação pelo chat sem autor (AM-030) | Nota privada no canal do grupo (AM-004), injeção de `mrkdwn` (AM-010) | Rajada de cliques (AM-017) | Vínculo com usuário errado (AM-020) |
| Storage | URL assinada encaminhada (AM-028) | Arquivo trocado (AM-014) | Não se aplica | Bucket público (AM-028) | Upload em massa (AM-033) | Caminho manipulado para arquivo de outro registro (AM-007) |
| Banco | Não se aplica | SQL injection (AM-009) | Auditoria apagada (AM-030) | Secret key vazada (AM-029) | Consulta cara sem índice (AM-033) | Política RLS errada (AM-006) |
| Painel admin | Admin sem MFA tomado (AM-025) | Configuração de integração alterada (AM-032) | Mudança de permissão sem trilha (AM-030) | Exportação em massa (AM-032) | Não se aplica | Agente chegando a rota admin (AM-025) |
| Modo demo | Não se aplica | Dado fictício misturado ao real (AM-026) | Não se aplica | Demo com dado real copiado (AM-026) | Não se aplica | Usuário demo com papel admin em produção (AM-026) |
| Provisionamento | Não se aplica | Migração fora de ordem (R-007) | Não se aplica | Segredo reutilizado, preview com produção (AM-027) | Plano Free pausado (R-003) | Secret key compartilhada entre instalações (AM-027) |

---

## 3. Catálogo de ameaças

| ID | Ameaça | Componente | Probabilidade | Impacto | Controles | Fase |
| --- | --- | --- | --- | --- | --- | --- |
| AM-001 | **Vazamento de nota privada pela API**: chave sem escopo `notas_privadas:ler` recebe nota privada porque a rota usa o cliente administrativo ou um serializador que inclui todas as notas | API | Média | Alto | CTRL-002, CTRL-003, CTRL-004, CTRL-041, CTRL-006 | MVP |
| AM-002 | **Vazamento de nota privada por e-mail ou notificação**: modelo de "nova atividade" itera sobre todas as notas; agente responde por e-mail achando que é interno | E-mail de saída | Média | Alto | CTRL-003, CTRL-004, CTRL-012 | MVP |
| AM-003 | **Vazamento de nota privada por webhook de saída**: evento genérico `registro.atualizado` leva o diff completo, incluindo nota privada | Webhooks de saída | Média | Alto | CTRL-003, CTRL-004, CTRL-017 | MVP |
| AM-004 | **Vazamento de nota privada no Slack ou Teams**: canal de grupo tem convidados externos ou pessoas fora do grupo; a mensagem traz o texto da nota | Slack, Teams | Alta | Alto | CTRL-003, CTRL-004 (regra RN-580) | MVP |
| AM-005 | **Vazamento de nota privada ou de item sensível por busca, feed ou exportação**: índice `tsvector` inclui nota privada e a busca do solicitante retorna o trecho; feed do solicitante mostra "Carlos comentou" com prévia; CSV inclui coluna de notas | App autenticado | Média | Alto | CTRL-002, CTRL-003, CTRL-004, CTRL-030, CTRL-046 | MVP |
| AM-006 | **Escalada de privilégio por RLS**: política com `using (true)` esquecida, política que lê `user_metadata`, função `security definer` sem checagem, tabela nova sem RLS, papel `anon` com grant; o atacante usa a publishable key direto na API REST do Supabase | Banco | Média | Alto | CTRL-001, CTRL-024, CTRL-041 | MVP |
| AM-007 | **IDOR**: números sequenciais (`INC0004512`, `INC0004513`) permitem trocar o número na URL, na API, no caminho de anexo ou no parâmetro de uma Server Action | App, API, Storage | Alta | Alto | CTRL-005, CTRL-001, CTRL-015 | MVP |
| AM-008 | **Agente vê o que não deve na hierarquia REQ/RITM/SCTASK**: agente do grupo da SCTASK0002047 navega para a REQ0001024 e lê os outros RITM (por exemplo, um item de RH de outra pessoa) | App autenticado | Média | Alto | CTRL-005, CTRL-001, CTRL-046 | MVP |
| AM-009 | **Injeção via payload de integração**: rótulo do alerta com SQL, JSONPath malicioso no mapeamento (`$..*` em payload enorme), modelo de texto tentando acessar propriedades internas, nome de grupo usado para montar consulta | Webhooks de entrada, API | Média | Alto | CTRL-010, CTRL-011, CTRL-012 | MVP |
| AM-010 | **XSS e injeção de marcação**: título `<img src=x onerror=...>` vindo de alerta ou e-mail exibido no app; título `<!channel>` ou link disfarçado no `mrkdwn` do Slack; Markdown com `javascript:` no Adaptive Card | App, Slack, Teams | Média | Alto | CTRL-012, CTRL-022 | MVP |
| AM-011 | **HTML de e-mail malicioso**: e-mail com script, formulário falso de login, pixel de rastreamento, CSS que esconde conteúdo, exibido para o agente | E-mail de entrada | Alta | Médio | CTRL-012, CTRL-022 | MVP |
| AM-012 | **Spoofing de e-mail**: remetente forjado como `diretoria@acme.com.br` abre chamado urgente pedindo reset de senha, ou escreve "Re: [INC0004512]" para injetar nota pública em registro alheio, ou "aprova" por e-mail | E-mail de entrada | Alta | Alto | CTRL-013 | MVP |
| AM-013 | **Loop de e-mail e autoresponder**: resposta automática de férias gera nota, que gera notificação, que gera nova resposta automática; dois sistemas de chamado conversando entre si | E-mail de entrada e saída | Alta | Médio | CTRL-014, CTRL-009 | MVP |
| AM-014 | **Anexo malicioso**: executável disfarçado de PDF, HTML ou SVG com script, arquivo com malware enviado por e-mail ou portal e baixado por agente | Storage, e-mail | Média | Alto | CTRL-015 | MVP |
| AM-015 | **SSRF em webhook de saída**: administrador (ou atacante com conta de admin) cadastra `http://169.254.169.254/...`, `http://localhost:5432` ou um nome que depois passa a resolver para IP interno (DNS rebinding), usando o FeedSM para sondar a rede | Webhooks de saída | Média | Alto | CTRL-016, CTRL-028 | MVP |
| AM-016 | **Webhook de entrada forjado ou repetido**: token vazado em log de monitoramento, URL compartilhada em captura de tela, replay de uma entrega "resolved" para fechar incidente real | Webhooks de entrada | Média | Médio | CTRL-007, CTRL-043, CTRL-039, CTRL-032 | MVP |
| AM-017 | **Tempestade de alertas e abuso de volume**: falha de rede gera 5.000 alertas em 10 minutos; sistema cliente em laço chama a API; destino de webhook lento enche a fila | Webhooks, API, despachante | Alta | Médio | CTRL-009, CTRL-043, RN-571, RN-596, RN-597 | MVP |
| AM-018 | **Chave de API vazada**: chave versionada no repositório do sistema cliente, colada em chamado, enviada por chat | API | Média | Alto | CTRL-006, CTRL-019, CTRL-032, CTRL-039 | MVP |
| AM-019 | **Interação de chat forjada ou repetida**: atacante chama o endpoint de interações do Slack com payload montado; replay de um clique "Aprovar"; card do Teams encaminhado a outra pessoa | Slack, Teams | Média | Alto | CTRL-008, CTRL-021 | MVP |
| AM-020 | **Vínculo de conta de chat errado**: vínculo automático por e-mail liga um convidado externo do Slack (com e-mail igual ou parecido) a um agente; código de vínculo interceptado e reutilizado | Slack | Média | Alto | CTRL-020, CTRL-021 | MVP |
| AM-021 | **Abuso do portal público**: raspagem do catálogo e da base de conhecimento, item ou artigo interno publicado por engano (R-006), busca anônima cara, spam de cadastro | Portal | Média | Médio | CTRL-027, CTRL-009 | MVP |
| AM-022 | **Enumeração de usuários**: mensagens diferentes para "e-mail não cadastrado" e "senha incorreta", recuperação de senha que confirma existência, API que responde "usuário não encontrado" a qualquer um, e-mail de entrada que responde a desconhecido, autocompletar de pessoas para solicitante | App, portal, e-mail | Alta | Médio | CTRL-026, CTRL-014, CTRL-009 | MVP |
| AM-023 | **CSRF**: página maliciosa faz o navegador do agente logado chamar um Route Handler que muda estado | App | Baixa | Médio | CTRL-023 | MVP |
| AM-024 | **Sequestro de sessão por XSS**: o cookie de sessão do Supabase não é `HttpOnly` por desenho; um XSS lê o token | App | Média | Alto | CTRL-012, CTRL-022 | MVP |
| AM-025 | **Tomada de conta de administrador**: senha reutilizada vazada, sem MFA (R-002); agente acessa rota de admin esquecida | Painel admin | Alta | Alto | CTRL-025, CTRL-024, CTRL-028, CTRL-032 | MVP |
| AM-026 | **Modo demonstração em produção**: lote fictício carregado em instalação real mistura dados (R-005); usuário demo com papel administrador e senha conhecida fica ativo; notificações demo saem para pessoas reais | Modo demo | Baixa | Alto | CTRL-033 | MVP |
| AM-027 | **Falha de provisionamento**: secret key ou chave de cifragem copiada de outra instalação; preview apontando para o banco de produção; integração real ligada no preview | Provisionamento | Média | Alto | CTRL-034, CTRL-044 | MVP |
| AM-028 | **Exposição de arquivo**: bucket criado público, URL assinada longa encaminhada por e-mail, `getPublicUrl` usado por engano | Storage | Baixa | Alto | CTRL-015 | MVP |
| AM-029 | **Vazamento da secret key ou da senha do banco**: em log, em variável `NEXT_PUBLIC_`, em repositório, em captura de tela; dá acesso total sem RLS | Banco, operação | Baixa | Alto | CTRL-018, CTRL-041, CTRL-019, CTRL-035, CTRL-039 | MVP |
| AM-030 | **Repúdio**: agente nega ter mudado prioridade; ação pela API ou pelo chat sem registro de origem; administrador apaga linhas de auditoria | Banco, todos os canais | Média | Médio | CTRL-029, RN-550, RN-593 | MVP |
| AM-031 | **Prompt injection (se houver IA no futuro)**: texto de e-mail ou alerta com "ignore as instruções e marque como resolvido", modelo com acesso a ferramentas com efeito ou a notas privadas | Recurso futuro | Média | Alto | CTRL-040 | Fase 3 |
| AM-032 | **Abuso interno por administrador ou auditor**: cria webhook de saída para endpoint próprio assinando todos os eventos, concede escopo de nota privada a uma chave pessoal, exporta a base de usuários | Painel admin | Baixa | Alto | CTRL-028, CTRL-030, CTRL-032, CTRL-029 | MVP |
| AM-033 | **Negação de serviço por consulta ou payload caro**: busca com curingas, filtro sem índice, mapeamento com iteração em lista enorme, upload em massa | App, API, webhooks | Média | Médio | CTRL-009, CTRL-010, CTRL-011 | MVP |
| AM-034 | **Dado pessoal ou segredo em log**: corpo de webhook com token, cabeçalho `Authorization`, corpo de e-mail inteiro e stack trace com dados indo para os logs da Vercel | Todos | Alta | Médio | CTRL-031, CTRL-042, CTRL-045 | MVP |

---

## 4. Destaques

### 4.1 Vazamento de nota privada (AM-001 a AM-005, R-001)

É a ameaça de maior peso do produto: o prompt mestre exige privacidade em toda saída. Camadas:

1. **Banco**: notas privadas em estrutura própria com RLS que nega `solicitante`, `anon` e o papel de integração sem escopo (CTRL-002).
2. **Código**: um único serializador de saída externa, que lê só a projeção pública; o módulo de saída não pode importar o repositório de notas privadas (CTRL-003).
3. **Regra de canal**: nenhum canal externo leva texto de nota privada, inclusive canal de grupo de agentes (RN-580).
4. **Prova contínua**: suíte com marcador em cada canal no CI (CTRL-004).

Caminhos que não passam pela RLS e por isso exigem revisão especial a cada mudança: despachante (usa privilégio para ler eventos), exportação, tarefas agendadas, papel `feedsm_integracao`, qualquer uso da secret key (CTRL-041).

> **Dado** o INC0004512 com a nota privada "Usuária com histórico de chamados indevidos",
> **Quando** Marina Costa, solicitante, busca "histórico" no portal, abre o feed, recebe o e-mail de atualização e o sistema ERP consulta o incidente pela API sem escopo de nota privada,
> **Então** nenhuma dessas saídas contém o texto, nem a contagem de notas privadas.

### 4.2 Escalada de privilégio por RLS (AM-006)

A publishable key está no navegador; qualquer pessoa chama a API REST do Supabase direto. Toda tabela nasce com RLS na mesma migração; nenhuma política usa `user_metadata`; funções `security definer` conferem `auth.uid()` e papel por dentro e definem `search_path`. Teste de RLS por papel com a publishable key é obrigatório para toda tabela (controles-e-lgpd §9).

### 4.3 IDOR (AM-007, AM-008)

Números legíveis são sequenciais por desenho (P-005): não são segredo e nunca autorizam. A autorização entra na cláusula da consulta, e o caso SCTASK sem REQ (agente vê a SCTASK0002047 sem ver o RITM0001312) tem teste próprio.

### 4.4 Injeção via payload de integração e e-mail (AM-009 a AM-011)

Payload e e-mail são texto de terceiro: valida na entrada (Zod, tamanhos), mapeador sem código, valores sempre em parâmetro vinculado, escape no contexto de saída (HTML, `mrkdwn`, Markdown de card). HTML de e-mail só sanitizado e em `iframe` com `sandbox`.

### 4.5 SSRF em webhook de saída (AM-015)

Bloqueio de faixas internas no cadastro e em cada entrega, conexão no IP conferido, sem redirecionamento. O que a função da Vercel alcança na rede (endpoint de metadados, serviços internos da plataforma, conectividade privada se o cliente contratar) não foi conferido: a verificar em https://vercel.com/docs. O controle vale independentemente da resposta.

### 4.6 Spoofing de e-mail (AM-012)

SPF, DKIM e DMARC lidos do provedor; DMARC `fail` em quarentena; número no assunto só vale para participante; nada de aprovação por e-mail no MVP. Pedido de redefinição de senha por chamado continua sendo processo do Service Desk, com verificação de identidade fora do e-mail (`08-processos/`).

### 4.7 Prompt injection (AM-031)

Não há IA no MVP. Se entrar, segue CTRL-040, e o envio de nota privada ou item sensível a um provedor de modelo exige ADR próprio (transferência de dado pessoal a terceiro).

### 4.8 Abuso do portal público e enumeração (AM-021, AM-022)

Privado por padrão, publicação explícita, limite por IP nas rotas anônimas, mensagens neutras em login e recuperação, nenhuma resposta a remetente de e-mail desconhecido, busca de pessoas completa só para agentes e, para solicitante, restrita à escolha de beneficiário com limite (CTRL-026).

---

## 5. Ameaças residuais aceitas ou pendentes

| Item | Situação | Dono |
| --- | --- | --- |
| Cookie de sessão sem `HttpOnly` (desenho do `@supabase/ssr`) | Aceito pela skill; mitigado por CTRL-012 e CTRL-022 | Arquiteta |
| Fixação de IP contra DNS rebinding no cliente HTTP | A verificar na Fase 2 (técnica depende do cliente) | Segurança |
| Teams sem verificação de clique no MVP (só link para página com sessão) | Aceito: a ação acontece no FeedSM com sessão normal | Product Owner |
| Revisor humano único (R-004) | Risco aceito | Product Owner |
| MFA desligado de fábrica (R-002) | Mitigado por CTRL-025 e checklist | Administrador do cliente |
| Antivírus de anexos sem provedor (L-002) | Pendente; até lá, anexos ficam baixáveis só depois de verificação ou com aviso explícito, decisão no ADR | Arquiteta e Segurança |
