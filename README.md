# FeedSM

Sistema de gerenciamento de serviços de TI (ITSM) para Service Desk e processos ITIL de requisição, incidente, problema e mudança, instalado de forma isolada para cada empresa.

Estado: **fundação** (Fase 5, versão 0.20.0, não publicada). Há ambiente validado, logs, cabeçalhos de segurança, página de manutenção, `GET /api/saude`, o tique dos jobs (`POST /api/interno/tique`: SLA, despacho, envio de notificações, a retenção diária da LGPD, a fila de contas do Auth, entregue pelo adaptador do Auth Admin em `lib/supabase/admin.ts`, a entrega dos webhooks de saída, a recifragem dos segredos e a dos dados cifrados, o resumo dos e-mails retidos pelo limite de 20 por hora e a conferência dos fatores e das trocas de senha, com o aviso de texto fixo), a API REST pública v1 em `/api/v1` e o webhook de entrada por origem (`POST /api/v1/webhooks/entrada/{identificador}`, spec 0006), o catálogo com carrinho, pedidos e aprovações no servidor (spec 0007: casos de uso e Server Actions em `app/_acoes/catalogo.ts`), a LGPD no servidor (spec 0008: retenção por categoria, anonimização, exportação dos próprios dados e pedidos do titular, em `app/_acoes/meus-dados.ts` e `app/_acoes/privacidade.ts`), problemas, mudanças e o calendário de mudanças no servidor (spec 0009: risco, aprovação pelo CAB, janela, conflito e congelamento, modelos de mudança padrão, em `app/_acoes/problemas.ts` e `app/_acoes/mudancas.ts`), a base de conhecimento no servidor (spec 0010: artigos, versões, visibilidade, erro conhecido, busca e sugestão, em `app/_acoes/conhecimento.ts`), pessoas, grupos, papéis e sessões no servidor (spec 0011: convites, desativação, papéis, departamentos e localizações, grupos e níveis de acesso, matriz de permissões, "por que vê" e o encerramento das sessões, em `app/_acoes/administracao.ts`), contas no Auth, repasse das aprovações de quem é desativado, troca de e-mail, redefinição do MFA e importação de pessoas por CSV (spec 0012, nas mesmas ações), a configuração da instalação e do processo no servidor (spec 0013: parâmetros, fuso, matriz de prioridade com versões, rótulos, motivos e códigos, categorias e serviços, checklist de go-live e o canal do Teams por grupo com a URL cifrada por `lib/cifragem.ts`, em `app/_acoes/configuracao.ts`), notificações e integrações de saída no servidor (spec 0014: modelos de mensagem usados pelo despacho e pelo e-mail de troca de endereço, regras de notificação, webhooks de saída assinados com HMAC, destino conferido contra SSRF no cadastro e a cada entrega, desativação por falhas, reenvio, registro de entregas e de chamadas, em `app/_acoes/notificacoes.ts` e `app/_acoes/integracoes-de-saida.ts`), o canal do Teams por grupo pelo despacho, os avisos da administração por e-mail e o convite pelos modelos (spec 0016: eventos do canal por grupo, cartão adaptável com limite de 3 por segundo por URL, DNS no cadastro, recifragem da chave de dados, em `app/_acoes/configuracao.ts`), o limite de e-mails por hora com resumo, as condições e os destinatários extras das regras de notificação, o filtro por grupo no webhook, o envio de teste, o reenvio e o canal "com problema" (spec 0017, nas ações de notificações e de integrações de saída), as primeiras telas do portal do solicitante (spec 0015: início, categoria, item com formulário, carrinho, confirmação e minhas solicitações, em `/portais/[portal]`, com a entrada `/` que abre o portal da pessoa, a `/politica-de-privacidade` sem sessão e a CSP que bloqueia fora do `next dev`), as telas de entrada (spec 0018: `/entrar`, `/confirmar-segundo-fator`, `/recuperar-acesso`, `/redefinir-senha` e `/trocar-senha`, com a volta ao endereço de origem, a página `/confirmar-acesso` do link de recuperação, que só troca o link por sessão no botão "Continuar", e o 403 em português em `app/forbidden.tsx`), o aceite do convite e do primeiro administrador e o cadastro do segundo fator (spec 0019: `/aceitar-convite` e `/configurar-segundo-fator`, com o link do convite montado pelo FeedSM, o aceite da política na auditoria e os limites de falhas de login por IP e de códigos do segundo fator, com o desbloqueio pelo administrador), o detalhe do pedido só de leitura (TELA-018), o provisionamento de uma instalação (spec 0020: o seed do primeiro administrador com o link num arquivo do operador, o espelho de `FEEDSM_PERMITE_DEMO` no banco e a conferência só leitura dos pré-requisitos, com o runbook em [docs/provisionamento.md](docs/provisionamento.md)) as telas de pessoas da administração (spec 0021: `/administracao/usuarios`, `/administracao/usuarios/[usuario]` e `/administracao/usuarios/convidar`, com o 404 para quem não é administrador e a reautenticação recente nas ações que dão ou tiram conta privilegiada, conferida na Server Action e no banco, com o diálogo "Confirme que é você" e o modo `reconfirmar=1` de `/confirmar-segundo-fator`) e o banco em migrações versionadas.

- Documentação e índice: [docs/00-controle/README.md](docs/00-controle/README.md)
- Premissas e decisões de abertura: [docs/00-controle/lacunas-e-premissas.md](docs/00-controle/lacunas-e-premissas.md)
- Pendências que dependem do Product Owner: [docs/00-controle/pendencias.md](docs/00-controle/pendencias.md)
- Specs: [specs/](specs/) · Instruções para agentes: [AGENTS.md](AGENTS.md) · Onde mudar cada coisa: [docs/manutencao.md](docs/manutencao.md) · Mudanças: [CHANGELOG.md](CHANGELOG.md)

## Stack

Next.js 16 (App Router, TypeScript estrito) e React 19 na Vercel, Tailwind 4, Supabase (Postgres com RLS, Auth, Storage, Realtime), Zod e Vitest. Node 22.18 ou mais novo na linha 22, ou 24.2 ou mais novo (`engines`: `^22.18.0 || >=24.2.0`; o `npm ci` recusa o resto).

## Comandos

```bash
npm ci
cp .env.example .env.local      # só para o stack local; os valores reais vêm de `vercel env pull .env.local`
git config core.hooksPath .githooks   # hooks versionados de pre-commit e commit-msg, só neste repositório

npm run dev                     # desenvolvimento
npm run check:env               # confere as variáveis (o build também confere, no prebuild)
npm run lint && npm run typecheck && npm test && npm run build
npm run scan                    # os quatro scanners de scripts/scan/
npm run test:e2e                # e2e das telas do portal, de entrada e de pessoas da administração (specs 0015, 0018 e 0021; E2E_SO_ADMINISTRACAO=1 só as da administração): next build + next start com um Supabase falso e um Postgres 16 temporário (initdb do sistema) para o limite de taxa do login; precisa do playwright em NODE_PATH
npm run db:ensaio:regressao     # prova que os testes de ataque pegam o furo sem a migração que o corrige
npm run db:ensaio               # qa/banco/rodar.sh: migrações + 2465 verificações de RLS, autenticação, registros, SLA, despacho, integrações, catálogo, LGPD, problemas e mudanças, base de conhecimento, administração (com a reautenticação recente e o relógio dos fatores e os avisos de segurança por tipo), contas, convite, provisionamento, saída, canais, limites e regras e configuração num Postgres 16 local

# Provisionamento de uma instalação (docs/provisionamento.md), com as variáveis da instalação num arquivo fora do repositório
env -i PATH="$PATH" HOME="$HOME" node --env-file=<conferir.env> scripts/provisionar/conferir-instalacao.ts --projeto <ref do inventário>   # só leitura (com --postgres <host:porta> se a URL do Postgres não é do Supabase)
env -i PATH="$PATH" HOME="$HOME" node --env-file=<seed.env> scripts/seed.ts --projeto <ref do inventário> --link-em <arquivo fora do repositório>   # npm run db:seed: primeiro administrador
```

Banco: as migrações em `supabase/migrations/` são a fonte canônica. Os comandos `db:migrate`, `db:status`, `db:tipos` e `db:reset:local` usam o Supabase CLI e exigem um projeto vinculado ou o stack local (Docker). Ver [qa/banco/README.md](qa/banco/README.md) e a [spec 0002](specs/0002-banco-e-rls.md). Autenticação e autorização no servidor: [spec 0003](specs/0003-autenticacao-e-autorizacao.md).

## Variáveis de ambiente

Todas listadas em [.env.example](.env.example) e validadas por [lib/env.ts](lib/env.ts) (SD-066, SD-067). Nunca coloque valor real no repositório.

`FEEDSM_VERSAO_CHAVE_INTEGRACOES` (opcional, padrão 1, spec 0014) numera a chave de `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`. Para trocar a chave: a atual vira `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR`, a nova entra no lugar e a versão sobe um; a etapa `segredos` do tique recifra o canal do Teams e os segredos dos webhooks de saída com a chave nova, em lotes, e só depois que ela não acha mais nada abaixo da versão atual a anterior pode sair do painel.

`FEEDSM_VERSAO_CHAVE_DADOS` (opcional, padrão 1, spec 0016) faz o mesmo com `FEEDSM_CHAVE_DADOS`: a atual vira `FEEDSM_CHAVE_DADOS_ANTERIOR`, a nova entra no lugar e a versão sobe um; a etapa `dados_cifrados` do tique recifra as respostas sensíveis do catálogo em lotes (RB-12).

## Agendamento

`vercel.json` declara o schedule `tique` do Vercel Schedules (spec 0005): `POST /api/interno/tique` a cada minuto, autenticado por `Authorization: Bearer <CRON_SECRET>`. Cadastre `CRON_SECRET` (16 caracteres ou mais, aleatório) no painel da Vercel antes do deploy; sem ela a rota responde 401 a tudo. No plano Hobby a Vercel não aceita menos de 15 minutos: troque a linha para `"schedule": "*/15 * * * *"` e remova `jitter`. O SLA também é avaliado a cada minuto pelo `pg_cron` do banco, quando a extensão existe.

A API pública e o webhook (spec 0006) falam com o banco pelo papel `feedsm_integracao`, na URL `FEEDSM_INTEGRACAO_POSTGRES_URL` (nunca a chave secreta do Supabase). A chave de API vai só em `Authorization: Bearer fsm_<ambiente>_<PREFIXO>_<segredo>`; o token do webhook em `Authorization: Bearer` ou `X-FeedSM-Token`. Credencial na query string é recusada. Enquanto a tela de integrações não existe, a origem é criada pelo caso de uso `criarOrigemIntegracao`, que mostra a credencial uma única vez.
