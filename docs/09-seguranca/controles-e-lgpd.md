# Controles de segurança e LGPD

Este documento lista os controles de segurança do FeedSM (`CTRL-nnn`), separados em prevenção, detecção e resposta, e diz onde cada um é implementado e como é provado. Também traz o mapeamento para o OWASP Top 10:2025, os cabeçalhos de segurança, a gestão e a rotação de segredos por instalação, o rate limit por rota, o registro de acesso a dado pessoal, o plano de resposta a incidente de segurança e de vazamento (com a comunicação à ANPD e aos titulares), o checklist de segurança de go-live e os testes de segurança obrigatórios. O nível de segurança é **N3** (P-001): os controles do piso da skill (P1 a P18 de `linha-de-base-de-seguranca.md`) valem integralmente e este documento acrescenta o que um ITSM com dado de terceiros exige. As ameaças que cada controle trata estão em [modelo-de-ameacas.md](modelo-de-ameacas.md) (`AM-nnn`). Retenção, bases legais e direitos do titular em detalhe ficam em `05-dados/retencao-e-lgpd.md` (RN-600 a RN-649); aqui só o que é controle técnico.

Isto não é parecer jurídico. O texto das comunicações à ANPD e aos titulares e a base legal de cada tratamento são decisão do controlador (a empresa cliente de cada instalação) com seu encarregado e assessoria jurídica.

---

## 1. Catálogo de controles

Tipo: **P** prevenção, **D** detecção, **R** resposta. Fase: MVP, Fase 2, Fase 3.

| ID | Controle | Tipo | Onde | Prova | Ameaças | Fase |
| --- | --- | --- | --- | --- | --- | --- |
| CTRL-001 | RLS ligada em toda tabela de `public`, com políticas por papel, grupo e participante; nenhuma política lê `user_metadata` | P | Migrações, `05-dados/` | Consulta `pg_tables where rowsecurity = false` vazia; testes de RLS por papel (seção 9) | AM-006, AM-007, AM-008 | MVP |
| CTRL-002 | Notas privadas fisicamente separadas das públicas (P-004), com política de `select` só para agentes com acesso ao registro e para o papel de integração com escopo `notas_privadas:ler` | P | Banco | Teste de RLS: solicitante, auditor sem grupo e `anon` leem zero linhas | AM-001 a AM-005 | MVP |
| CTRL-003 | Serializador único de saída externa: toda saída (API, e-mail, Slack, Teams, webhook, exportação, feed, busca, notificação no app) monta conteúdo a partir da projeção pública do registro; módulo de saída não importa o repositório de notas privadas (regra de lint de import) | P | Código, `lib/saida/` | Teste de arquitetura (import proibido); testes de canal (CTRL-004) | AM-001 a AM-005 | MVP |
| CTRL-004 | Testes obrigatórios de isolamento de nota privada por canal: para cada canal, um registro com nota privada marcadora (`MARCADOR-PRIVADO-7f3a`) e a asserção de que o marcador não aparece em nenhum byte de saída | D | Suíte de testes do QA | CT de segurança na seção 9 rodando no CI | AM-001 a AM-005 | MVP |
| CTRL-005 | Autorização no servidor por registro em toda Server Action, Route Handler e página; dono, grupo ou escopo na cláusula da consulta; inexistente e sem acesso respondem igual (404) | P | Código | Revisão de segurança; CT de IDOR | AM-007, AM-008 | MVP |
| CTRL-006 | Chave de API: segredo de alta entropia gerado pelo servidor, exibido uma vez, guardado como SHA-256, prefixo para localizar, escopos em allowlist, grupos alcançados, validade máxima de 730 dias, IPs permitidos opcionais, revogação imediata | P | `07-integracoes/entrada-api-webhooks-email.md` RN-553 a RN-558 | Teste: chave revogada e vencida dão 401; banco sem a chave em claro | AM-018 | MVP |
| CTRL-007 | Webhook de entrada: identificador público na URL, segredo só em cabeçalho (token com hash) ou HMAC-SHA256 com timestamp; comparação em tempo constante; janela de 5 minutos | P | RN-564 a RN-567 | Testes de assinatura inválida, ausente e vencida | AM-016 | MVP |
| CTRL-008 | Verificação de assinatura de provedores de chat e mensageria antes de ler o corpo como confiável: Slack (`v0`, 5 minutos), Meta (`X-Hub-Signature-256`, Fase 3) | P | Route Handlers de interação | Testes de replay e assinatura errada | AM-019 | MVP |
| CTRL-009 | Rate limit com contador no Postgres (`eventos_limite`), nunca em memória; limites por rota na seção 5; limites nativos do Supabase Auth revistos no painel | P | `lib/limite.ts` | Teste de carga curto por rota; ausência de `Map` de módulo contando tentativas | AM-017, AM-021, AM-022, AM-033 | MVP |
| CTRL-010 | Validação de toda entrada por allowlist com Zod no servidor; tamanho máximo de corpo por rota (API 256 KB, webhook 1 MB, Server Action 1 MB); campos de texto com `max` igual ao `check` da coluna | P | Código | `scan-sql-injection.sh`; testes 413 e 422 | AM-009, AM-033 | MVP |
| CTRL-011 | Mapeador de payload restrito: subconjunto de JSONPath sem filtros nem descida recursiva, sem avaliação de código, limites de profundidade e tamanho, saída validada pelo esquema do payload genérico | P | `lib/integracoes/mapeador` | Testes com caminhos proibidos e payload profundo | AM-009, AM-033 | MVP |
| CTRL-012 | Escape na saída por contexto: JSX para HTML; sanitização por allowlist no servidor para HTML de e-mail recebido; escape de `mrkdwn` do Slack e de Markdown do Adaptive Card; variáveis de modelo de e-mail escapadas; `urlSegura` para links vindos de integração | P | Código | Testes de XSS com títulos `<script>`, `<!channel>`, `[link](javascript:...)` | AM-010, AM-011 | MVP |
| CTRL-013 | E-mail de entrada: resultado de SPF/DKIM/DMARC do provedor gravado; DMARC `fail` em quarentena; casamento por assunto só com remetente participante; e-mail não autenticado nunca vira nota em registro existente nem decisão de aprovação | P | RN-577, RN-578 | CT de spoofing | AM-012 | MVP |
| CTRL-014 | Anti-loop de e-mail: descarte por `Auto-Submitted`, `Precedence`, `List-Id` e remetentes de sistema; limites por remetente e por registro; cabeçalhos `Auto-Submitted: auto-generated` nos envios; sem resposta a remetente desconhecido | P | RN-579 | CT com resposta automática e com dois FeedSM em loop | AM-013, AM-022 | MVP |
| CTRL-015 | Anexos: Storage privado, `fileSizeLimit` e `allowedMimeTypes` no bucket, tipo pelos bytes, caminho gerado pelo servidor, antivírus antes de liberar (L-002), URL assinada de 60 segundos gerada depois de conferir acesso ao registro, SVG e HTML só como download | P | P-015, `entrada-e-saida-seguras.md` §5 | CT-SEC-033 da skill; CT de anexo de outro registro | AM-014, AM-028 | MVP |
| CTRL-016 | SSRF em webhook de saída: só `https:`, faixas não públicas recusadas (IPv4, IPv6, IPv4 mapeado), conferência no cadastro e em cada entrega, conexão no IP conferido (técnica a verificar no cliente HTTP), sem seguir redirecionamento, timeout de 10 s, resposta limitada a 64 KB | P | RN-595 | CT com `127.0.0.1`, `10.x`, `169.254.169.254`, `[::1]`, `0x7f000001`, DNS que muda | AM-015 | MVP |
| CTRL-017 | Webhook de saída assinado com HMAC-SHA256 sobre `v1:timestamp:corpo`, id de evento para deduplicação, nenhum evento de nota privada | P | RN-580, seção 5 de saída | Teste de assinatura com vetor conhecido | AM-003 | MVP |
| CTRL-018 | Segredos recuperáveis de integração (bot token do Slack, URL do Workflows, segredo HMAC de entrada e de saída) cifrados no banco com chave fora do banco (AES-256-GCM na aplicação com a variável `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`, sem Supabase Vault, ADR 0023; respostas sensíveis de catálogo com `FEEDSM_CHAVE_DADOS`); segredos não recuperáveis (chave de API, token de entrada) só como hash; nada sensível com `NEXT_PUBLIC_` | P | `lib/cifragem`, `lib/env.ts` | `scan-secrets.sh`; consulta que mostra só texto cifrado nas colunas | AM-018, AM-029 | MVP |
| CTRL-019 | Rotação de chaves e segredos com sobreposição e calendário (seção 4) | P, R | Painel de administração e procedimento | Registro de rotação na auditoria | AM-018, AM-029 | MVP |
| CTRL-020 | Vínculo explícito de conta Slack (e Teams na Fase 2) iniciado no chat e confirmado com login no FeedSM; código de uso único de 10 minutos guardado como hash; nunca por coincidência de e-mail | P | RN-588 | CT de vínculo com código vencido e reutilizado | AM-020 | MVP |
| CTRL-021 | Ações pelo chat executadas como o usuário vinculado, com permissão conferida no servidor a cada clique, idempotentes e auditadas; Teams no MVP só por link para página com sessão | P | RN-590 a RN-593 | CT com solicitante clicando em Assumir | AM-019, AM-020 | MVP |
| CTRL-022 | Cabeçalhos de segurança e CSP (seção 3) | P | `next.config.ts`, `proxy.ts` | `curl -sI` no preview e em produção | AM-010, AM-024 | MVP |
| CTRL-023 | CSRF: Server Actions com a conferência de origem do Next intacta; Route Handler com cookie confere `Origin` com `origemConfiavel`; rotas de integração não leem cookie | P | Código | CT de formulário de outro site | AM-023 | MVP |
| CTRL-024 | Autenticação pelo Supabase Auth; servidor usa `getClaims()`; papel lido de `app_metadata`; senha mínima de 12 caracteres; proteção contra senha vazada se o plano permitir | P | `lib/sessao.ts`, painel do Auth | Revisão; `grep getSession` vazio em código de servidor | AM-006, AM-025 | MVP |
| CTRL-025 | MFA recomendado e com aviso persistente para `administrador` e `agente` enquanto desligado (P-006, R-002); obrigatório para administrador no checklist de go-live salvo risco aceito por escrito | P | Painel de administração | Item do checklist | AM-025 | MVP |
| CTRL-026 | Anti-enumeração: mensagem única no login e na recuperação de senha; portal, API e e-mail de entrada não revelam se um e-mail existe; busca de pessoas só para usuários autenticados: completa para `agente` ou superior; para `solicitante`, apenas a escolha de beneficiário no carrinho, com no mínimo 3 caracteres, até 10 resultados, só nome, departamento e e-mail mascarado, limite `pessoas:<usuario>` de 30 buscas por minuto (dependência de `03-regras-de-negocio/catalogo-e-carrinho.md`) | P | Código | CT de enumeração (seção 9) | AM-022 | MVP |
| CTRL-027 | Portal público: itens e artigos privados por padrão, publicação explícita por item (P-007); visitante anônimo só lê o que foi publicado; submissão exige login; limite de taxa por IP nas rotas anônimas; teste de acesso anônimo por item publicado | P | Portal, RLS para `anon` | CT de acesso anônimo | AM-021 | MVP |
| CTRL-028 | Painel de administração: papel `administrador` conferido no servidor em toda página e ação; reautenticação (senha ou MFA nos últimos 10 minutos) para criar chave de API, conceder escopo de nota privada, mudar SSO, exportar dados e criar ou alterar webhook de saída. Desde a 0.20.0 (spec 0021, RF-D20 e RF-D23), as ações de pessoas que concedem ou tomam conta privilegiada exigem no banco o `totp` recente da sessão viva e o fator estabelecido (`privado.exigir_reautenticacao`, `28R01` e `28R02`); a Server Action confere antes o fator estabelecido e o `totp` do `amr` há até 540 s e abre o diálogo "Confirme que é você" nas telas `/administracao/usuarios` (fase B); o que fica fora está na PEND-282 | P | `/administracao/*` | CT com agente acessando rota de admin | AM-025, AM-032 | MVP |
| CTRL-029 | Trilha de auditoria somente de inserção (sem `update` nem `delete` por nenhum papel da aplicação; trigger recusa), com ator humano ou origem de integração, canal, IP e antes e depois dos campos alterados | D | Banco | Teste: `update` em `auditoria` falha até para administrador | AM-030 | MVP |
| CTRL-030 | Registro de acesso a dado pessoal (seção 6) | D | Banco | Consulta de exemplo da seção 6 | AM-005, AM-032 | MVP |
| CTRL-031 | Logs sem segredo e com dado pessoal mínimo: nunca corpo de requisição de login, cabeçalho `Authorization`, assinatura, token, corpo de e-mail; e-mail mascarado (`ma***@acme.com.br`); `id_correlacao` para cruzar | P | `lib/log.ts` | Revisão; teste que procura o marcador de segredo nos logs de teste | AM-034 | MVP |
| CTRL-032 | Alertas de segurança ao administrador e ao responsável técnico: pico de 401 em API e webhook, falhas de assinatura, 10 logins falhos de um administrador, nova chave de API, escopo de nota privada concedido, webhook desativado por falhas, exportação em massa, acesso de auditor fora do horário configurado | D | Despachante de notificações | CT que provoca cada alerta | AM-016, AM-018, AM-025, AM-032 | MVP |
| CTRL-033 | Modo demonstração bloqueado em produção de cliente: carga só com `FEEDSM_PERMITE_DEMO=true`, lote marcado, remoção total por lote, aviso visual permanente, e-mail e chat de saída desligados para registros de lote demo (P-008) | P | Modo demo | CT com a variável desligada | AM-026 | MVP |
| CTRL-034 | Provisionamento por instalação: projeto Supabase, projeto Vercel, domínio, segredos e chave de cifragem próprios; nenhum segredo compartilhado entre instalações nem entre produção e preview (P-020); SPF, DKIM e DMARC do domínio de envio; checklist de go-live (seção 8) | P | `08-processos/` provisionamento | Checklist assinado | AM-027 | MVP |
| CTRL-035 | Backup e restauração ensaiada a cada trimestre (N3); dump agendado enquanto no plano Free (D-002, R-003) | R | Operação | Data do último ensaio | AM-029 | MVP |
| CTRL-036 | Dependências: `npm audit --omit=dev` sem crítica antes de cada release; Dependabot semanal; `security-audit` em auditoria completa antes do primeiro release e a cada mudança de autenticação, dado sensível ou webhook | P, D | CI e release | Relatório de segurança da release | Todas | MVP |
| CTRL-037 | Plano de resposta a incidente de segurança (seção 7) | R | Procedimento | Exercício de mesa semestral | Todas | MVP |
| CTRL-038 | Plano de comunicação de vazamento à ANPD e aos titulares (seção 7.3) | R | Procedimento | Modelo de comunicação pronto | AM-001 a AM-005, AM-029 | MVP |
| CTRL-039 | Revogação de emergência: suspender com um clique uma origem de integração, todas as chaves de API, todas as assinaturas de webhook de saída, o app do Slack (desligar o envio) e encerrar sessões de um usuário | R | Painel de administração | CT de cada botão | AM-016, AM-018, AM-029 | MVP |
| CTRL-040 | Se houver IA no futuro: instrução separada do dado, nenhum texto de registro, e-mail ou payload na instrução do sistema, ferramentas só de leitura com a RLS do usuário, efeito só com confirmação humana, saída validada com Zod e escapada, nota privada nunca enviada a modelo sem decisão de ADR, teto de gasto | P | Fase 3 | Revisão de spec | AM-031 | Fase 3 |
| CTRL-041 | Uso restrito da secret key do Supabase: só em módulos `server-only` de provisionamento, seed, despachante e tarefas agendadas; rotas de integração usam o papel `feedsm_integracao` sem `BYPASSRLS` (proposta de ADR); toda chamada administrativa precedida de autorização explícita | P | `lib/supabase/server.ts` | `grep criarClienteAdmin` só nos módulos permitidos | AM-001, AM-006, AM-029 | MVP |
| CTRL-042 | Minimização e retenção: cada campo pessoal com finalidade; payloads de integração e corpos de e-mail brutos com retenção curta (entregas de webhook 7 dias, e-mail bruto `.eml` conforme política de L-003, quarentena 30 dias, dead-letter 30 dias) | P | `05-dados/retencao-e-lgpd.md` | Tarefa de expurgo testada | AM-034 | MVP |
| CTRL-043 | Idempotência e deduplicação: `Idempotency-Key` na API, dedup de alertas, unicidade `(evento_id, canal, destino)` nas entregas, `id_evento` nos webhooks de saída | P | RN-559, RN-571, RN-582 | CT de repetição | AM-016, AM-017 | MVP |
| CTRL-044 | Isolamento de ambientes: preview com projeto Supabase próprio, sem dados reais, sem integrações reais ligadas (URLs de Slack e Teams de teste), `VERCEL_ENV` checado em rotas de diagnóstico | P | P-020 | Variáveis distintas conferidas | AM-027 | MVP |
| CTRL-045 | Erros genéricos: `error.tsx` sem detalhe; API com `problem+json` e `id_correlacao`; sem stack, SQL ou `error.message` do Supabase na resposta; sem source map no navegador em produção | P | Código | CT que provoca erro 500 e confere a resposta | AM-034 | MVP |
| CTRL-046 | Restrição de item sensível: itens e grupos marcados sensíveis (RH, segurança) com política RLS extra (lista explícita de grupos), fora da busca global para quem não tem acesso, fora da API pública no MVP, e só "Nova atualização em RITM..." nas notificações de canal | P | `06-acessos-e-administracao/` | CT com agente de outro grupo | AM-005, AM-008 | MVP |

---

## 2. Mapeamento OWASP Top 10:2025

Edição conferida pela skill (https://owasp.org/Top10/2025/, citada em `linha-de-base-de-seguranca.md` §11).

| Categoria | Onde aparece no FeedSM | Controles |
| --- | --- | --- |
| A01:2025 Broken Access Control | IDOR por número sequencial, nota privada, SCTASK de RITM alheio, portal público, chave de API com alcance | CTRL-001, CTRL-002, CTRL-003, CTRL-005, CTRL-027, CTRL-028, CTRL-041, CTRL-046 |
| A02:2025 Security Misconfiguration | Bucket público, CORS, URLs do Auth, preview com dado real, modo demo em produção | CTRL-015, CTRL-022, CTRL-033, CTRL-034, CTRL-044 |
| A03:2025 Software Supply Chain Failures | Pacotes npm, skills e plugins de terceiros, bibliotecas de parser de e-mail e JSONPath | CTRL-036 |
| A04:2025 Cryptographic Failures | Segredos de integração, hash de chave de API, HTTPS, assinatura HMAC | CTRL-006, CTRL-007, CTRL-017, CTRL-018, CTRL-019 |
| A05:2025 Injection | Payload de integração, mapeador, e-mail HTML, `mrkdwn`, busca `tsvector`, filtros da API | CTRL-010, CTRL-011, CTRL-012 |
| A06:2025 Insecure Design | Auto-resolução, threading por assunto, ações pelo chat, vínculo de conta | CTRL-013, CTRL-020, CTRL-021, regras RN-574 e RN-577 |
| A07:2025 Authentication Failures | Login, MFA, enumeração, chave de API vazada | CTRL-024, CTRL-025, CTRL-026, CTRL-006 |
| A08:2025 Software or Data Integrity Failures | Webhooks de entrada e saída, interações do Slack, migrações, backup | CTRL-007, CTRL-008, CTRL-017, CTRL-035 |
| A09:2025 Security Logging and Alerting Failures | Auditoria, acesso a dado pessoal, alertas de segurança | CTRL-029, CTRL-030, CTRL-031, CTRL-032 |
| A10:2025 Mishandling of Exceptional Conditions | Falha de entrega, dead-letter, erro de mapeamento, erro 500 | CTRL-043, CTRL-045, RN-596 a RN-598 |

SSRF (que na edição 2021 tinha categoria própria) é tratado em A01 e A05 pelo CTRL-016. Para IA futura, OWASP Top 10 for LLM Applications 2025 (https://genai.owasp.org/llm-top-10/), LLM01, LLM05 e LLM06, por CTRL-040.

---

## 3. Cabeçalhos de segurança (CTRL-022)

Configurados em `next.config.ts` (`headers()`), com a CSP por requisição no `proxy.ts` quando usar nonce. Começa em `Content-Security-Policy-Report-Only` no preview, vira obrigatória antes do go-live.

| Cabeçalho | Valor proposto | Observação |
| --- | --- | --- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | `preload` só com decisão do cliente sobre o domínio |
| `X-Content-Type-Options` | `nosniff` | Não se aplica |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Evita vazar número de registro em URL para site externo |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | Não se aplica |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'nonce-<valor>' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://<projeto>.supabase.co; connect-src 'self' https://<projeto>.supabase.co wss://<projeto>.supabase.co; font-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests` | `wss:` para o Realtime; `style-src 'unsafe-inline'` é débito a reavaliar com Tailwind (a verificar); suporte a nonce no App Router do Next a verificar na versão em uso |
| `Cross-Origin-Opener-Policy` | `same-origin` | Não se aplica |
| `X-Powered-By` | ausente (`poweredByHeader: false`) | Não se aplica |
| `Access-Control-Allow-Origin` | ausente em toda rota | A API pública é servidor a servidor |
| `Cache-Control` | `no-store` em páginas autenticadas e respostas da API | Evita cache compartilhado de dado pessoal |

Visualização de HTML de e-mail recebido (para agentes) acontece em `iframe` com `sandbox` sem `allow-scripts` e `srcdoc` com HTML já sanitizado, mais CSP própria `default-src 'none'; img-src data:` (imagens remotas bloqueadas, porque elas confirmam leitura ao remetente).

---

## 4. Segredos por instalação e rotação (CTRL-018, CTRL-019)

Cada instalação tem os próprios segredos (D-022); nenhum valor se repete entre instalações nem entre Production e Preview.

| Segredo | Onde vive | Rotação programada | Rotação de emergência (vazamento) |
| --- | --- | --- | --- |
| `SUPABASE_SECRET_KEY` | Vercel, `--sensitive` | Anual | Roteiro da skill: corrigir a causa, criar nova, trocar em todos os ambientes, redeploy, confirmar, apagar a antiga |
| Senha do banco, `POSTGRES_URL` e `FEEDSM_INTEGRACAO_POSTGRES_URL` (papel `feedsm_integracao`) | Vercel, `--sensitive` | Anual | Trocar no Supabase, atualizar variáveis, redeploy |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` (e `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR` durante a troca) | Vercel, `--sensitive` | A cada 2 anos, com recifragem: a coluna `versao_chave` guarda a versão; durante a rotação, o app lê com a antiga (`..._ANTERIOR`) e a nova e o job manual `recifrar_segredos` regrava com a nova (ADR 0023) | Recifrar tudo e rotacionar todos os segredos cifrados com a chave antiga (eles podem ter sido lidos) |
| `FEEDSM_CHAVE_DADOS` (e `FEEDSM_CHAVE_DADOS_ANTERIOR` durante a troca) | Vercel, `--sensitive` | A cada 2 anos, com recifragem das respostas sensíveis de catálogo (RN-625, ADR 0023) | Recifrar as respostas sensíveis com a chave nova |
| Chaves de API de clientes da API | Banco, hash | Validade máxima de 730 dias; aviso ao responsável 30 dias antes | Revogar; criar nova; a antiga para na hora |
| Token ou segredo HMAC de webhook de entrada | Banco, hash ou cifrado | Anual, com duas credenciais válidas por até 7 dias durante a troca | Revogar e gerar nova; a origem para de entregar até ser reconfigurada |
| Segredo de webhook de saída | Banco, cifrado | Anual, com assinatura dupla por 24 horas | Gerar novo e avisar o receptor |
| Bot token e Signing Secret do Slack | Banco, cifrado | Quando o administrador do Slack trocar (procedimento de troca no Slack a verificar) | Revogar no Slack, reinstalar o app, cadastrar os novos |
| URL do Workflows do Teams | Banco, cifrado | Quando o dono do fluxo mudar | Apagar o fluxo no Teams, criar outro, cadastrar a nova URL |
| Chave do provedor de e-mail (`EMAIL_PROVEDOR_CHAVE_API`) e segredo do webhook de entrada (`EMAIL_ENTRADA_SEGREDO_WEBHOOK`) | Vercel, `--sensitive` | Anual | Revogar no provedor, trocar, redeploy |
| Chave do antivírus (`ANTIVIRUS_CHAVE_API`) | Vercel, `--sensitive` | Anual | Revogar no provedor, trocar, redeploy |
| `FEEDSM_ALERTA_OPERADOR_URL` e `FEEDSM_PULSO_URL` | Vercel, `--sensitive` | Quando o operador trocar o canal ou o monitor | Gerar nova URL no canal ou no monitor, trocar, redeploy |

Não existe `CRON_SECRET` no MVP: o tique é um Vercel Schedule com alvo `function`, privado (ADR 0020, `10-system-design/estrutura-do-repositorio.md` SD-060).

Regras:

- Segredo nunca passa por chat, ticket do FeedSM ou e-mail. Valor colado em conversa é tratado como vazado.
- A troca de qualquer segredo vai para a auditoria (quem, quando, qual identificador, nunca o valor).
- A tela de integrações mostra "última rotação em" e "vence em" para cada credencial.

---

## 5. Rate limit por rota (CTRL-009)

Contador na tabela `eventos_limite` (RLS ligada, sem política, alcançada só pela conexão do servidor), expurgo diário.

| Rota ou ação | Chave | Limite padrão | Ao estourar |
| --- | --- | --- | --- |
| Login (`/entrar`) | `login:<email>` | 5 em 15 min | Mensagem "Muitas tentativas. Aguarde 15 minutos." |
| Login por IP (spec 0019, revisão na 0.18.1) | `login_falha_ip:<ip>` (IPv6 pelo /64) | 100 senhas erradas em 15 min; a vaga é reservada antes do Auth e devolvida no acerto (só a falha fica); sem cabeçalho de IP, não se aplica (fica o por e-mail) e vai ao log | Mensagem "Muitas tentativas. Tente de novo em 15 minutos.", antes de chamar o Auth |
| Código do segundo fator, na confirmação e no cadastro (spec 0019) | `segundo_fator:<usuario>` e `segundo_fator_dia:<usuario>` | 10 em 15 min, zera no acerto; 50 por dia, não zera, e só conta a tentativa que chega a conferir o código (0.18.2) | Mensagem no campo do código; sem contador, falha fechada; o estouro do dia vai à trilha (`segundo_fator_bloqueado`) com aviso à pessoa, e o administrador em aal2 desbloqueia (RB-15) |
| Recuperação de senha | `recuperar:<email>` e `recuperar_ip:<ip>` | 3 por hora por e-mail; 20 por hora por IP | Mesma mensagem neutra de sucesso |
| Convite e cadastro (se ligado) | `cadastro_ip:<ip>` | 10 por hora | 429 |
| Portal anônimo (navegar, buscar artigos) | `portal_anon:<ip>` | 300 por 5 min | 429 com página amigável |
| Busca autenticada | `busca:<usuario>` | 60 por minuto | 429 |
| Busca de pessoas por solicitante (beneficiário) | `pessoas:<usuario>` | 30 por minuto | Mensagem na tela |
| Criar registro pelo portal | `criar:<usuario>` | 20 por hora | Mensagem na tela |
| Upload de anexo | `upload:<usuario>` | 60 por hora, 500 MB por dia | Mensagem na tela |
| Exportação | `exportar:<usuario>` | 5 por hora | Mensagem e alerta CTRL-032 se repetido |
| API leitura e escrita | Ver entrada, seção 2.3 | 120 e 60 por minuto | 429 com `Retry-After` |
| Falha de autenticação na API | `api:auth_falha:<ip>` | 20 em 5 min | 429 por 15 min |
| Webhook de entrada | `webhook:<origem>` | 600 por minuto | 429 |
| E-mail de entrada | `email:<remetente>:<endereco>` | 10 por hora | Quarentena |
| Interações do Slack | `slack:<workspace>:<usuario>` | 30 por minuto | Mensagem efêmera |
| Vínculo de conta de chat | `vinculo:<usuario>` | 5 por hora | Mensagem na tela |

O IP de origem vem do cabeçalho que a Vercel define para o IP do cliente (nome exato e confiabilidade a verificar em https://vercel.com/docs/headers/request-headers); nunca de `X-Forwarded-For` enviado pelo próprio cliente sem tratamento. Fora da Vercel (ou atrás de outro proxy que não reescreve os cabeçalhos), qualquer cliente forja `x-vercel-forwarded-for`, `x-real-ip` e `x-forwarded-for`, e o limite por IP vale tão pouco quanto o proxy da frente; os limites por e-mail e por pessoa não dependem do IP (`lib/seguranca/ip.ts`).

Desde a 0.18.1 (revisão da spec 0019, achado 2), a contagem e a gravação são um comando só, `privado.reservar_tentativa_de_limite`, em série com as outras conexões pela trava da chave (espera de até 2 s, só em READ COMMITTED): uma rajada paralela não passa do limite.

---

## 6. Registro de acesso a dado pessoal (CTRL-030)

Exigência de N3. Tabela `acessos_dado_pessoal` (somente inserção, RLS: leitura só por `auditor` e `administrador`).

| Evento registrado | Exemplo |
| --- | --- |
| Abertura da ficha de uma pessoa (perfil com telefone, cargo, gestor) por outra pessoa | Agente Carlos Mendes abriu o perfil de Marina Costa |
| Abertura de registro de item sensível (RH, segurança) | Coordenadora Juliana Prado abriu RITM0001388 (Desligamento) |
| Exportação de lista com dado pessoal (CSV, relatório) | Administrador exportou 1.240 usuários |
| Consulta pela API a registros com dado pessoal | Chave `7KQ2M9XA` leu INC0004512 |
| Download de anexo | Agente baixou `atestado.pdf` do RITM0001388 |
| Atendimento a direito do titular (acesso, correção, exclusão) | Encarregado gerou exportação de dados de Marina Costa |

Tabela `acessos_dado_pessoal`. Campos: `id`, `acessado_em`, `leitor_id` ou `origem_integracao_id`, `titular_id` (quando identificável), `tarefa_id` (quando houver), `recurso` (o tipo de acesso: `registro_sensivel`, `exportacao`, `consulta_api`, `anexo`, `direito_titular` e outros), `referencia`, `finalidade`, `ip`, `id_correlacao`. Não guarda o dado acessado. Listagens de fila e kanban não geram linha por pessoa (volume); geram linha a abertura de registro e de perfil.

```sql
-- Quem acessou dados de Marina Costa nos últimos 90 dias
select a.acessado_em, coalesce(p.nome, o.nome) as ator, a.recurso, t.numero
from public.acessos_dado_pessoal a
left join public.perfis p on p.id = a.leitor_id
left join public.origens_integracao o on o.id = a.origem_integracao_id
left join public.tarefas t on t.id = a.tarefa_id
where a.titular_id = $1
  and a.acessado_em > now() - interval '90 days'
order by a.acessado_em desc;
```

Retenção desta tabela: a definir em L-003, proposta de 2 anos.

---

## 7. Plano de resposta a incidente de segurança (CTRL-037, CTRL-038, CTRL-039)

### 7.1 Papéis (por instalação)

| Papel | Quem (exemplo) | Responsabilidade |
| --- | --- | --- |
| Responsável pelo incidente | Responsável técnico da instalação (cliente ou fornecedor, conforme L-006) | Conduz, decide contenção |
| Controlador | Empresa cliente | Decide comunicar ANPD e titulares |
| Encarregado (DPO) do cliente | Indicado pelo cliente | Redige e envia comunicações |
| Fornecedor do FeedSM | Equipe do produto | Correção, análise, apoio; papel de operador conforme contrato (L-006) |

### 7.2 Etapas e prazos internos

```mermaid
flowchart LR
  A[Detecção: alerta CTRL-032, relato, auditoria] --> B[Triagem em até 1 h]
  B --> C[Contenção: CTRL-039]
  C --> D[Preservação de evidências]
  D --> E[Avaliação de risco aos titulares]
  E --> F{Risco ou dano relevante?}
  F -- sim --> G[Comunicação ANPD e titulares]
  F -- não --> H[Registro interno do incidente]
  G --> I[Erradicação e recuperação]
  H --> I
  I --> J[Lições aprendidas em até 10 dias úteis]
```

| Etapa | O que fazer | Prazo interno |
| --- | --- | --- |
| Triagem | Classificar: vazamento confirmado, suspeito, indisponibilidade, abuso | 1 hora do alerta |
| Contenção | Revogar chaves e tokens afetados, suspender origem ou webhook, encerrar sessões, desativar usuário, colocar o portal em manutenção se preciso | 4 horas |
| Preservação | Exportar logs da Vercel e do Supabase do período, auditoria e `acessos_dado_pessoal`, sem alterar | Junto com a contenção (logs de plataforma têm retenção curta, a verificar por plano) |
| Avaliação | Quais dados, de quantos titulares, quais categorias (dado sensível?), se houve acesso por terceiro, se está cifrado | 24 horas |
| Rotação | Seção 4, coluna de emergência | Logo após a contenção |
| Recuperação | Correção, teste de regressão, deploy, restauração de backup se houve alteração indevida | Conforme o caso |
| Lições | Relatório com causa raiz, controles novos (`CTRL-nnn`) e casos de teste | 10 dias úteis |

### 7.3 Comunicação à ANPD e aos titulares

Base: Resolução CD/ANPD nº 15/2024 (Regulamento de Comunicação de Incidente de Segurança). Segundo fontes secundárias consultadas em 2026-12-05 (artigos de escritórios e notícias sobre a resolução), o controlador comunica a ANPD em **3 dias úteis** a partir do conhecimento de que o incidente afetou dados pessoais, quando houver risco ou dano relevante aos titulares; os titulares também em 3 dias úteis; complementação de informações em até 20 dias úteis; prazos em dobro para agente de pequeno porte. **A verificar no texto oficial** antes de usar como base: https://www.in.gov.br (Diário Oficial da União, edição de 26/04/2024) e a página de comunicação de incidente da ANPD em https://www.gov.br/anpd (caminho exato a verificar).

O que o FeedSM entrega para a comunicação (CTRL-038):

| Item exigido na comunicação (resumo, a confirmar no texto oficial) | De onde sai no FeedSM |
| --- | --- |
| Descrição da natureza e categoria dos dados afetados | Tabelas e campos envolvidos (dicionário de dados de `05-dados/`) |
| Número de titulares afetados | Consulta sobre `acessos_dado_pessoal` e auditoria no período |
| Medidas técnicas de segurança usadas | Este documento |
| Riscos relacionados ao incidente | Avaliação da etapa 7.2 |
| Medidas adotadas para reverter ou mitigar | Registro da contenção e da rotação |
| Data do incidente e da ciência | Auditoria e registro do alerta |

Modelo de aviso ao titular (rascunho para o encarregado ajustar):

```
Assunto: Aviso sobre incidente de segurança envolvendo seus dados no Portal de Serviços Acme

Olá, Marina.

Em 03/12/2026 identificamos um acesso indevido a informações do Portal de Serviços Acme.
Os dados envolvidos foram: nome, e-mail corporativo e o texto de dois chamados abertos por você.
Senhas não foram afetadas.

O que fizemos: bloqueamos o acesso às 14:10 do mesmo dia, trocamos as credenciais envolvidas
e comunicamos a Autoridade Nacional de Proteção de Dados.

O que recomendamos: desconfie de e-mails que citem seus chamados e peçam dados ou senhas.

Dúvidas: encarregado de dados, dpo@acme.com.br.
```

Regras:

- Todo incidente, comunicado ou não, fica registrado internamente com a avaliação que justificou a decisão.
- Vazamento de nota privada para solicitante é incidente de segurança, mesmo que o solicitante seja da mesma empresa: entra na avaliação de risco.
- O fornecedor do FeedSM não comunica a ANPD em nome do cliente; apoia o controlador (papel conforme L-006).

---

## 8. Checklist de segurança de go-live (por instalação)

Item não cumprido bloqueia o go-live, salvo risco aceito por escrito pelo Product Owner e pelo responsável do cliente, com data.

- [ ] Plano Supabase Pro, ou dump agendado verificado e restauração ensaiada (D-002, R-003, CTRL-035)
- [ ] RLS: consulta de tabelas sem RLS vazia; suíte de testes de RLS verde (CTRL-001, CTRL-002)
- [ ] Suíte de isolamento de nota privada por canal verde (CTRL-004)
- [ ] MFA ligado para todos os administradores, ou risco aceito por escrito (CTRL-025, R-002)
- [ ] Administrador inicial trocou a senha do seed
- [ ] Segredos próprios da instalação, distintos do preview e de outras instalações; `scan-secrets.sh` limpo (CTRL-034, CTRL-044)
- [ ] `FEEDSM_PERMITE_DEMO` desligada, sem lote de demonstração carregado (CTRL-033)
- [ ] Cabeçalhos conferidos com `curl -sI` no domínio de produção; CSP obrigatória, não só report-only (CTRL-022)
- [ ] Site URL e Redirect URLs do Supabase Auth só com o domínio da instalação
- [ ] Domínio de envio com SPF, DKIM e DMARC publicados; MX do subdomínio de entrada apontado para o provedor
- [ ] Bucket de anexos privado com limite de tamanho e tipos; antivírus ativo ou risco aceito (L-002)
- [ ] Limites do Supabase Auth revistos no painel; SMTP próprio configurado
- [ ] Teto e alerta de gasto na Vercel, no Supabase e no provedor de e-mail
- [ ] Integrações ligadas só as necessárias; cada chave de API com responsável e validade; nenhuma com escopo de nota privada sem justificativa registrada
- [ ] Portal público: lista de itens e artigos publicados revisada pelo cliente; teste de acesso anônimo executado (CTRL-027, R-006)
- [ ] Política de privacidade publicada em `/politica-de-privacidade` com contato do encarregado
- [ ] Alertas de segurança chegando a um e-mail monitorado (CTRL-032)
- [ ] `npm audit --omit=dev` sem crítica; relatório de segurança da versão com `security-audit` completo (CTRL-036)
- [ ] Contatos do plano de resposta a incidente preenchidos (seção 7.1)
- [ ] Revisão humana registrada (D-008; R-004 como risco aceito)

---

## 9. Testes de segurança obrigatórios

Os casos ganham IDs `CT-nnn` na Fase 5; aqui ficam os obrigatórios, por controle. Os casos da skill (CT-SEC-031, CT-SEC-032, CT-SEC-033, CT-LGPD-001 a 004) também valem.

| Teste | Dado / Quando / Então resumido | Controle |
| --- | --- | --- |
| RLS por papel | Para cada tabela e papel (`anon`, `solicitante`, `agente` de outro grupo, `auditor`, `feedsm_integracao` com e sem escopo), `select`, `insert`, `update`, `delete` direto pela API REST do Supabase com a publishable key retornam só o permitido | CTRL-001 |
| Nota privada por canal | Registro com nota privada `MARCADOR-PRIVADO-7f3a`: o marcador não aparece na API sem escopo, no e-mail ao solicitante, no Slack, no Teams, no webhook, na exportação CSV, na busca do solicitante, no feed do solicitante, na notificação do app do solicitante | CTRL-002, CTRL-003, CTRL-004 |
| IDOR | Solicitante Marina abre `/incidentes/INC0004600` de outra pessoa: 404 igual a número inexistente; mesmo teste na API e no download de anexo | CTRL-005 |
| SCTASK sem a REQ | Agente do grupo Infraestrutura vê a SCTASK0002047 do RITM0001311, mas não vê o RITM0001312 da mesma REQ0001024 nem as variáveis dele | CTRL-005, CTRL-046 |
| Chave de API | Chave em query string recusada; chave revogada e vencida dão 401; IP fora da lista dá 401; banco não contém a chave em claro | CTRL-006 |
| Webhook de entrada | Sem credencial, credencial errada, HMAC errado, timestamp de 6 minutos: todos 401 e nada criado | CTRL-007 |
| Slack | Assinatura errada, timestamp vencido, solicitante clicando em Assumir, vínculo com código reutilizado | CTRL-008, CTRL-020, CTRL-021 |
| Injeção por integração | Payload com título `'; drop table tarefas; --`, `<script>alert(1)</script>`, `<!channel>`, `{{ $.constructor }}`, caminho `$..*`: gravado como texto, exibido escapado, mapeamento recusado quando proibido | CTRL-010, CTRL-011, CTRL-012 |
| E-mail spoofing | DMARC `fail` vai para quarentena; e-mail com assunto `[INC0004512]` de não participante não vira nota | CTRL-013 |
| Loop de e-mail | Resposta automática, `Precedence: bulk` e 11 mensagens em 1 hora do mesmo remetente: descartes e quarentena, nenhuma resposta enviada | CTRL-014 |
| Anexo | EXE renomeado para PDF recusado pelos bytes; URL assinada vencida recusada; anexo de registro sem acesso dá 404 | CTRL-015 |
| SSRF | Cadastro e entrega para `127.0.0.1`, `10.0.0.5`, `169.254.169.254`, `[::1]`, `[::ffff:127.0.0.1]`, `0x7f000001`, nome que resolve para IP privado, redirecionamento 302 para IP privado: todos recusados | CTRL-016 |
| Enumeração | Login com e-mail inexistente e com senha errada: mesma mensagem e tempo de resposta sem diferença perceptível; recuperação de senha sempre com a mesma resposta | CTRL-026 |
| Portal público | Visitante anônimo não acessa item privado pela URL direta nem pela API REST do Supabase; botão "Solicitar" leva ao login | CTRL-027 |
| Admin | Agente acessando `/administracao/integracoes` recebe 404; criar chave de API sem reautenticação recente é recusado | CTRL-028 |
| Auditoria | `update` e `delete` em `auditoria` falham para todos os papéis da aplicação | CTRL-029 |
| CSRF | Formulário em outro domínio chamando Route Handler com cookie recebe 403 | CTRL-023 |
| Cabeçalhos | `curl -sI` confere a seção 3 em preview e produção | CTRL-022 |
| Modo demo | Com `FEEDSM_PERMITE_DEMO` desligada, a carga é recusada | CTRL-033 |
| Erro genérico | Erro 500 provocado não expõe stack nem SQL | CTRL-045 |

---

## 10. Pendências

| Item | Tipo | Proposta |
| --- | --- | --- |
| Mecanismo de cifragem dos segredos de integração | Resolvido | ADR 0023: AES-256-GCM na aplicação, duas chaves (`FEEDSM_CHAVE_DADOS` e `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`), sem Vault |
| Papel `feedsm_integracao` com `set_config` | A verificar | Decidido na ADR 0008; prova de conceito com o pooler em modo transação na Fase 2 |
| Prazos e conteúdo exatos da comunicação à ANPD | A verificar | Conferir o texto oficial da Resolução CD/ANPD nº 15/2024 antes do portão da Fase 2 |
| Papel do fornecedor (operador) | Depende de L-006 | Plano de resposta ajustado quando L-006 for respondida |
| Retenção de logs e auditoria | Depende de L-003 | Propostas deste documento até a decisão |
