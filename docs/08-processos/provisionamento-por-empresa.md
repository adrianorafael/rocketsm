# Provisionamento de uma nova instalação por empresa

Este documento é o procedimento repetível para colocar o FeedSM no ar para uma nova empresa. O FeedSM é single-tenant (D-022): cada empresa tem projeto Vercel, projeto Supabase, domínio, segredos e dados próprios, sem `tenant_id`. O passo a passo executável, na ordem, está em [../provisionamento.md](../provisionamento.md) (spec 0020); este documento guarda o desenho e as escolhas. O procedimento cobre os pré-requisitos, os dois modelos de conta (do cliente ou do fornecedor, enquanto L-006 está aberta), o projeto Supabase, a criação do projeto a partir do repositório-template, as variáveis de ambiente, as migrações, o seed de referência, o primeiro administrador, domínio e DNS, e-mail de saída e de entrada, Slack e Teams, backup, MFA das contas de operação, o checklist de go-live e uma proposta de script de provisionamento. Ele segue a skill `development-pattern-for-web-apps` (D-025): segredo nunca no repositório nem na conversa (R1), ambiente validado por `lib/env.ts` (R9), migração aplicada por uma pessoa, fora do build, com `--remote=<ref>` e antes da promoção (R10, R14).

Fase: o procedimento manual é **MVP**. O script `scripts/provisionar.ts` é **Fase 2** (seção 16), com uma versão mínima de conferência no MVP.

## 1. Convenções e fontes

| Item | Convenção |
| --- | --- |
| Identificadores | `PV-nn` para passos deste procedimento e `GL-nn` para itens do checklist de go-live. Prefixos locais, sem faixa no README (ver relatório da Fase 1). |
| Empresa de exemplo | Metalúrgica Paranaense S.A., slug da instalação `metalpar`, domínio `servicos.metalpar.com.br`. |
| Placeholders | `SEU-PROJECT-REF`, `sb_secret_SUA-CHAVE-SECRETA`, `https://seu-dominio.com.br`: nunca valores reais. |
| "Conferido" | Lido na documentação oficial nesta sessão (2026-12-05), com a URL. |
| "Segundo a skill" | Conferido pela skill em 2026-10-10 ou 2026-11-28, não relido aqui. |
| "A verificar" | Não conferido. Confirmar no link indicado antes de executar. |

## 2. Pré-requisitos (PV-01)

| # | Pré-requisito | Quem fornece | Observação |
| --- | --- | --- | --- |
| 1 | Contrato e modelo de operação definidos: conta do cliente ou do fornecedor (seção 3) | Product Owner e cliente | Depende de L-006 |
| 2 | Responsável técnico do cliente nomeado (nome, e-mail corporativo) | Cliente | Vira o primeiro `administrador` |
| 3 | Domínio ou subdomínio escolhido e acesso ao DNS | Cliente (TI) | Ex.: `servicos.metalpar.com.br` e `suporte.metalpar.com.br` para e-mail |
| 4 | Decisão de plano do Supabase: Free (piloto) ou Pro (produção) | Product Owner e cliente | D-002 |
| 5 | Lista inicial: grupos de atendimento, portais, categorias, calendário de expediente | Cliente | Pode ser ajustada depois pelo administrador |
| 6 | Provedor de e-mail transacional e de entrada | Fornecedor | ADR 0021 recomenda o Resend; escolha final em PEND-006 (L-001) |
| 7 | Workspace Slack e tenant Microsoft 365, se os canais forem usados | Cliente | Exigem administrador desses ambientes para instalar o app |
| 8 | Operador com conta Vercel, conta Supabase e conta GitHub com MFA ligado | Fornecedor | Seção 14 |
| 9 | Versão estável do FeedSM a implantar (ex.: `1.2.0`) | Fornecedor | Ver [atualizacao-de-versoes-em-varias-instalacoes.md](atualizacao-de-versoes-em-varias-instalacoes.md) |
| 10 | Base legal e termo de tratamento de dados (LGPD) assinados | Cliente e fornecedor | Prazos e cláusulas a verificar com o jurídico |

## 3. Conta Vercel: dois modelos (PV-02)

Enquanto L-006 não é decidida, o procedimento suporta os dois modelos. A diferença está em quem é dono das contas e quem paga.

| Aspecto | Modelo A: conta do cliente (licenciado) | Modelo B: conta do fornecedor (serviço gerenciado) |
| --- | --- | --- |
| Dono da conta Vercel | Cliente (time Vercel próprio) | Fornecedor, com **um time Vercel por cliente** (ex.: `feedsm-metalpar`), não um time compartilhado |
| Dono do projeto Supabase | Cliente (organização Supabase própria ou criada pelo Marketplace na conta Vercel do cliente) | Fornecedor, uma organização Supabase por cliente (a criada pelo Marketplace no time daquele cliente, ou uma organização direta) |
| Cobrança | Direto ao cliente | Fornecedor repassa no contrato |
| Acesso do fornecedor | Convidado como membro do time Vercel e da organização Supabase, com papel mínimo e prazo; acesso revogável pelo cliente | Pleno; o cliente recebe só o `administrador` do FeedSM |
| Repositório | Repositório privado da instalação, na organização GitHub do cliente ou do fornecedor (ver documento de atualização, seção 2) | Repositório privado da instalação na organização GitHub do fornecedor |
| Atualização de versão | Precisa de janela combinada e de acesso do fornecedor | O fornecedor controla o rollout |
| Isolamento (D-022) | Máximo | Garantido por projeto; o risco é o operador do fornecedor ter acesso a todas as instalações (mitigar com MFA, papéis mínimos e auditoria) |
| Saída do cliente | Já é dono de tudo | Transferência do projeto Vercel e do projeto Supabase (procedimentos de transferência a verificar em vercel.com/docs/projects/transferring-projects e supabase.com/docs/guides/platform/project-transfer) |

Plano Vercel: uso comercial no plano Hobby e limites de cada plano a verificar em vercel.com/docs/plans. Fatos conferidos que pesam na escolha: no Hobby, `vercel rollback` só volta para o deploy de produção imediatamente anterior (conferido em vercel.com/docs/cli/rollback); e `vercel logs` só funciona em projeto de time (segundo a skill). **Proposta:** plano Pro da Vercel para toda instalação de cliente, nos dois modelos. A conta da instalação de demonstração pode ficar no plano do fornecedor.

Por que um time Vercel por cliente também no Modelo B: a integração do Marketplace mantém uma organização Supabase para cada time Vercel (relação um para um, conferido em supabase.com/docs/guides/integrations/vercel-marketplace). Com todos os clientes num time só, todos os bancos ficariam na mesma organização Supabase. Os indícios na documentação são que o plano (Free, Pro) é da organização: os eventos de cobrança são de organização (`v1.organization.billing.plan.upgraded`) e, para pausar um projeto pago, a documentação manda transferi-lo para uma organização Free (supabase.com/docs/guides/platform/webhooks/events e supabase.com/docs/guides/platform/free-project-pausing, conferidos). Se for assim, um piloto Free e uma produção Pro não convivem na mesma organização, e o isolamento de acesso pedido por D-022 também se perde. Plano por organização: a verificar em supabase.com/docs/guides/platform/billing-on-supabase.

## 4. Projeto Supabase (PV-03)

### 4.1 Pelo Marketplace da Vercel ou direto

| Caminho | Como | Prós | Contras |
| --- | --- | --- | --- |
| Marketplace da Vercel (recomendado pela skill) | No projeto Vercel, Storage ou Integrations, Supabase, criar banco. Ou `vercel integration add supabase` (subcomando `integration add` conferido em vercel.com/docs/cli/integration; o nome do produto `supabase` a verificar) | Variáveis sincronizadas sozinhas nos ambientes conectados; cobrança na fatura da Vercel; uma organização Supabase por time Vercel | Integração em "Public Alpha"; projetos só podem ser criados pelo painel da Vercel; owners não podem ser adicionados no painel do Supabase; domínio personalizado do Supabase não suportado (conferido em supabase.com/docs/guides/integrations/vercel-marketplace) |
| Direto no Supabase, depois conectado | Criar o projeto em supabase.com/dashboard e conectar ao projeto Vercel pela integração | Organização e owners geridos no Supabase; domínio personalizado do Supabase possível no plano pago | Variáveis podem precisar de conexão manual; cobrança separada |

Variáveis que a integração do Marketplace cadastra, conferido em supabase.com/docs/guides/integrations/vercel-marketplace: `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_USER`, `POSTGRES_HOST`, `POSTGRES_PASSWORD`, `POSTGRES_DATABASE`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`.

**Proposta:** Marketplace no Modelo B (tudo na conta do fornecedor) e na demonstração; direto ou Marketplace no Modelo A, à escolha do cliente. Em qualquer caso, conferir na página da integração para qual projeto apontam as variáveis de cada ambiente antes do primeiro comando.

### 4.2 Plano, região e ambientes

| Decisão | Proposta | Fonte |
| --- | --- | --- |
| Plano no piloto | Free (D-002), com dump agendado (seção 13) e consciência da pausa por inatividade | Pausa: projeto Free com baixa atividade por 7 dias é pausado; aviso por e-mail cerca de uma semana antes; restauração pelo painel em até 90 dias (conferido em supabase.com/docs/guides/platform/free-project-pausing) |
| Plano em produção | Pro (D-002). Projeto pago não é pausado por inatividade e tem backup diário com 7 dias de retenção | supabase.com/docs/guides/platform/free-project-pausing e supabase.com/docs/guides/platform/backups (conferidos) |
| PITR | Não no MVP. Avaliar por cliente: add-on pago, exige compute Small ou maior | supabase.com/docs/guides/platform/backups (conferido) |
| Região | A mais próxima dos usuários; para clientes no Brasil, São Paulo (`sa-east-1`), se disponível no plano e no caminho de criação | Lista de regiões a verificar em supabase.com/docs/guides/platform/regions |
| Região das funções da Vercel | A mesma geografia do banco, para reduzir latência | Configuração a verificar em vercel.com/docs/functions/configuring-functions/region |
| Ambiente Preview da instalação | Proposta: instalação de cliente **sem** Preview ativo apontando para dado real. Se o cliente quiser homologação, um segundo projeto Supabase (Free) só para Preview (P-020). Branching é citado pela Supabase para o plano Pro (supabase.com/docs/guides/deployment/going-into-prod, conferido) | Skill: preview nunca aponta para produção |
| Ambiente Development | Não se aplica à instalação de cliente: desenvolvimento acontece nos projetos do fornecedor | Proposta deste documento |

## 5. Criar o projeto a partir do repositório-template (PV-04)

1. Criar o repositório privado da instalação a partir do template `feedsm` (modelo de distribuição na [seção 2 do documento de atualização](atualizacao-de-versoes-em-varias-instalacoes.md)). Nome: `feedsm-<slug>`, ex.: `feedsm-metalpar`. Visibilidade privada antes de qualquer push (D-001, R2).
2. Posicionar o `main` do repositório da instalação na tag estável escolhida (ex.: `v1.2.0`).
3. Criar o projeto Vercel `feedsm-metalpar` importando o repositório (Git integration), framework Next.js, branch de produção `main`.
4. Antes do primeiro deploy, cadastrar as variáveis da seção 6. Sem elas, o `prebuild` com `lib/env.ts` derruba o build e nomeia o que falta (R9). Esse build quebrado é esperado e não deve ser contornado. O primeiro deploy que vale como produção só acontece depois das migrações (PV-06): antes delas o app sobe sobre um banco vazio.
5. Conectar o projeto Supabase (seção 4) aos ambientes desejados. Com `vercel integration resource connect <recurso> --environment production` dá para limitar a Production (opção `--environment` conferida em vercel.com/docs/cli/integration; não usar `--yes`).
6. Desligar deploys automáticos de Preview para ramos, se a instalação não tiver projeto de homologação (configuração a verificar em vercel.com/docs/project-configuration/git-configuration).

## 6. Variáveis de ambiente (PV-05)

Nunca valores reais neste documento, no repositório ou na conversa com agentes. Cadastro por `vercel env add NOME --environment production --sensitive` (o CLI pergunta o valor) ou pelo painel. Os exemplos da documentação da Vercel usam `--yes`; este procedimento não usa. A documentação da Vercel diz que variáveis Sensitive passaram a ser aceitas também em Development (conferido em vercel.com/docs/environment-variables/manage-across-environments), enquanto a skill recomenda `--no-sensitive` em Development para o valor chegar ao `vercel env pull`: se o valor Sensitive chega ou não ao `env pull` está a verificar. Para instalações de cliente o ponto quase não pesa, porque elas não têm Development (seção 4.2).

Legenda de escopo: **P** Production, **Pv** Preview (só se houver homologação), **D** Development (projetos do fornecedor).

A lista canônica, com a regra de obrigatoriedade por ambiente, é a de `lib/env.ts` em [estrutura-do-repositorio.md](../10-system-design/estrutura-do-repositorio.md), SD-066. A tabela abaixo é o recorte que o operador cadastra numa instalação de cliente; em divergência, vale SD-066.

| Variável | Escopo | Segredo | Quem fornece | Uso |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | P, Pv, D | Não (pública) | Integração Supabase | Cliente do navegador e do servidor |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | P, Pv, D | Não (pública, segura só com RLS em toda tabela) | Integração Supabase | Cliente do usuário (ADR 0025) |
| `SUPABASE_SECRET_KEY` | P, Pv, D | Sim | Integração Supabase | Só `lib/supabase/admin.ts` (`criarClienteAdmin`): jobs, seed e Auth Admin API. **Nunca** em rota de integração (ADR 0008, ADR 0025, CTRL-041) |
| `POSTGRES_URL` | P, Pv, D | Sim | Integração Supabase | Pooler na porta 6543, só para o contador de limite de taxa (`lib/dados/limite.ts`) e a reserva de lotes dentro de funções agendadas (`lib/dados/filas.ts`). Nunca para rotas de integração (ADR 0025) |
| `POSTGRES_URL_NON_POOLING` | P, Pv, D | Sim | Integração Supabase | Dump agendado e scripts do operador, fora das funções (o `npm run db:seed` grava o perfil e o espelho por ela, spec 0020) |
| Demais `POSTGRES_*`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_JWT_SECRET` | P, Pv, D | Sim (exceto URL e publishable) | Integração Supabase | Cadastradas pela integração; o app não lê |
| `FEEDSM_INTEGRACAO_POSTGRES_URL` | P, Pv, D | Sim | Operador, depois do PV-16 | Conexão do papel `feedsm_integracao` (sem `BYPASSRLS`) no pooler, porta 6543, usada só por `lib/supabase/integracao.ts` nas rotas `/api/v1/*`, webhooks e e-mail de entrada (ADR 0008) |
| `NEXT_PUBLIC_SITE_URL` | P, Pv, D | Não | Operador | URL canônica da instalação, links em e-mail e chat |
| `FEEDSM_INSTALACAO_SLUG` | P, Pv, D | Não | Operador | Identifica a instalação em logs, métricas, inventário e e-mails (ex.: `metalpar`) |
| `FEEDSM_PERMITE_DEMO` | P, Pv, D | Não | Operador | `false` em toda instalação de cliente (P-008, R-005); `true` só na instalação `demo` e em Preview do fornecedor. O banco guarda o espelho em `instalacao.permite_demo` (padrão `true`, spec 0013), lido pelo checklist de go-live e gravado só pelo dono, pelo `npm run db:seed` a cada execução (`privado.sincronizar_permite_demo`, spec 0020, PEND-096); `npm run instalacao:conferir` mostra a divergência |
| `FEEDSM_PLANO_VERCEL` | P, Pv, D | Não | Operador | `pro` ou `hobby`: cadência do tique e limiar do vigia (filas-jobs-e-sla.md SD-108, SD-132). `pro` em toda instalação de cliente (P-032) |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` | P, Pv, D | Sim | Operador (gerada, 32 bytes em base64) | Cifra na aplicação, com AES-256-GCM, os segredos de integração guardados no banco: segredo HMAC de webhook, bot token e Signing Secret do Slack, URL do Workflows do Teams (ADR 0023, CTRL-018). Valor distinto por instalação e por ambiente |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR` | P, Pv | Sim | Operador | Só durante a rotação (RB-12, CTRL-019); removida depois do job `recifrar_segredos` |
| `FEEDSM_CHAVE_DADOS` | P, Pv, D | Sim | Operador (gerada, 32 bytes em base64) | Cifra as respostas de variáveis sensíveis do catálogo (RN-625, ADR 0023). Diferente de `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` |
| `FEEDSM_CHAVE_DADOS_ANTERIOR` | P, Pv | Sim | Operador | Só durante a rotação |
| `EMAIL_PROVEDOR_CHAVE_API` | P, Pv | Sim | Fornecedor ou cliente | Nome provisório. Envio transacional (ADR 0021, PEND-006) |
| `EMAIL_REMETENTE_PADRAO` | P, Pv | Não | Cliente | Ex.: `FeedSM Metalpar <suporte@metalpar.com.br>` |
| `EMAIL_ENTRADA_SEGREDO_WEBHOOK` | P, Pv | Sim | Provedor de entrada | Nome provisório. Autentica `POST /api/v1/webhooks/email-entrada` (ADR 0021) |
| `ANTIVIRUS_CHAVE_API` | P, Pv | Sim | Fornecedor | Nome provisório. Verificação de anexos (ADR 0022, PEND-007) |
| `FEEDSM_ANTIVIRUS` | Só na instalação `demo` | Não | Operador | `desligado` só na instalação de demonstração; `lib/env.ts` recusa o valor em qualquer outra (ADR 0022). Ausente nas instalações de cliente |
| `FEEDSM_ALERTA_OPERADOR_URL` | P, Pv | Sim | Operador | Canal externo de alerta técnico (observabilidade-e-operacao.md SD-086) |
| `FEEDSM_PULSO_URL` | P | Sim | Operador | Batimento do tique para o monitor externo (SD-086) |
| `FEEDSM_LOG_NIVEL` | P, Pv, D | Não | Operador | Nível mínimo do log, padrão `info` (SD-080) |
| `CRON_SECRET` | P | Sim | Operador (gerado, `openssl rand -hex 32`) | O agendador manda `Authorization: Bearer <CRON_SECRET>` ao `POST /api/interno/tique` (`vercel.json`, spec 0005). Obrigatória em Production (`lib/env.ts`) |
| `ADMIN_EMAIL` | P, Pv, D | Não | Cliente | E-mail do primeiro `administrador`, dono do link do primeiro acesso que o seed grava num arquivo (ADR 0019, spec 0020) |
| `ADMIN_NOME` | P, Pv, D | Não | Cliente | Nome do primeiro administrador |
| `QA_SENHA_DE_TESTE` | Pv, D | Sim | Fornecedor | Usuários de teste do seed de exemplos; **nunca** em Production; fora de `lib/env.ts` (skill) |

Não são variáveis de ambiente, de propósito (SD-066):

| Nome antigo | Por quê |
| --- | --- |
| `ADMIN_SENHA_INICIAL` | O primeiro administrador nasce só por convite por e-mail (P-026, ADR 0019) |
| `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN` | Guardados no banco, cifrados com `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`, configurados pelo painel (ADR 0023) |
| `TEAMS_APP_ID`, `TEAMS_APP_SENHA` | O MVP usa a URL do Workflows guardada cifrada no banco (ADR 0017); credencial de bot só na Fase 2 |
| `FEEDSM_CHAVE_CIFRAGEM` | Nome provisório substituído por `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` |

Regras: valores diferentes por ambiente e por instalação; nada sensível com `NEXT_PUBLIC_`; toda chave nova entra em `lib/env.ts`, `.env.example` e no painel no mesmo commit (R9). Auditoria por ambiente: `vercel env list --environment production` (conferido em vercel.com/docs/environment-variables/manage-across-environments).

## 7. Migrações (PV-06)

Aplicadas por uma pessoa, no terminal dela, fora do build, com o alvo nomeado. O vínculo da pasta nunca é trocado para a instalação: produção é nomeada em cada comando pelo ref.

```bash
REF=SEU-PROJECT-REF-DA-INSTALACAO        # do inventário de instalações
npx supabase migration list --remote=$REF       # banco recém-criado: nenhuma remota
npx supabase db push --remote=$REF --dry-run    # lista o que vai aplicar
npx supabase db push --remote=$REF              # pede confirmação: ler e responder
npx supabase migration list --remote=$REF       # Local e Remote iguais
```

Flags `--remote`, `--remote=<ref>` e `--dry-run` do CLI 3.x: segundo a skill, conferidas com `--help` em `supabase` 3.4.0 (2026-11-28). Nunca `--yes`, nunca `SUPABASE_YES`. A Supabase sugere no checklist de produção ligar a integração com GitHub para implantar migrações a partir do `main` (supabase.com/docs/guides/deployment/going-into-prod, conferido); essa alternativa está **descartada** aqui, porque aplicaria migração sem portão nem backup, contra a R10 da skill, que prevalece (D-025).

Na primeira instalação não há backup a fazer (banco vazio). A partir da segunda migração, os três dumps vêm antes (documento de atualização, seção 6).

### 7.1 Senha do papel `feedsm_integracao` (PV-16)

Passo manual, fora dos três comandos da R9, feito uma vez por instalação logo depois das migrações, porque a migração cria o papel `feedsm_integracao` com `nologin` e sem senha ([esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql), seção 24; [politicas-rls.md](../05-dados/politicas-rls.md), seção 8). As rotas de integração usam esse papel sob RLS, nunca a secret key (ADR 0008, ADR 0025).

1. O operador abre `psql` com a conexão do dono do banco, lida de arquivo fora do Git, e roda:

```sql
alter role feedsm_integracao with login;
\password feedsm_integracao
```

   `\password` pede a senha duas vezes sem eco e envia só o hash ao servidor, então a senha não fica no histórico do `psql` nem no log do banco. A senha é gerada (mínimo 32 caracteres aleatórios), diferente por instalação e por ambiente, e não passa por chat.
2. Monta a URL do pooler em modo transação (porta 6543) com esse usuário e cadastra em `FEEDSM_INTEGRACAO_POSTGRES_URL` com `vercel env add FEEDSM_INTEGRACAO_POSTGRES_URL --environment production --sensitive`. O formato do usuário no pooler para papel próprio (`feedsm_integracao.<ref>`) e o suporte do Supavisor a papéis criados pelo projeto ficam **a verificar** em https://supabase.com/docs/guides/database/connecting-to-postgres, junto com a prova de conceito da ADR 0008.
3. Confere: `select rolcanlogin, rolbypassrls from pg_roles where rolname = 'feedsm_integracao';` devolve `true` e `false`; uma chamada de teste à `POST /api/v1/webhooks/entrada/<whk_...>` de uma origem suspensa devolve 401 sem erro de conexão no log.
4. A senha não vem nos backups diários nem no dump de papéis com valor utilizável: depois de restaurar em projeto novo (RB-03), este passo é refeito.

### 7.2 Hook de token do Supabase Auth (PV-17)

Passo manual (RN-507, R-010): no painel do Supabase, Authentication, Hooks, ligar o Custom Access Token Hook apontando para a função `public.gancho_token_acesso`, criada pela migração e executável só por `supabase_auth_admin` (caminho do painel conferido em https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook, segundo `06-acessos-e-administracao/autenticacao-e-papeis.md`). Sem o hook, a interface não recebe `app_metadata.papeis` e o menu do administrador não aparece; a autorização continua correta porque a RLS lê `papeis_usuario` (ADR 0007). O banco não mostra se o hook está ligado: `npm run instalacao:conferir` reprova a instalação quando `supabase_auth_admin` não executa a função e lista o hook ligado entre os itens manuais (spec 0020, PEND-238 proposta); o seed lembra o passo.

> **Dado** a instalação `metalpar` com migrações aplicadas e o hook ainda desligado,
> **Quando** o operador roda a conferência com o `conferir.env` da instalação ([../provisionamento.md](../provisionamento.md), passo 7),
> **Então** a lista manual pede "Custom Access Token Hook ligado em public.gancho_token_acesso (PV-17)", e o GL-29 continua desmarcado até o operador conferir no painel.

## 8. Seed de referência (PV-07)

`supabase/seed.sql` não roda no `db push` remoto (só com `--include-seed`, que a skill não usa) e `npm run db:seed:exemplos` recusa produção. Proposta para o dado de referência de uma instalação nova:

| Dado | Onde entra | Por quê |
| --- | --- | --- |
| Papéis de fábrica (P-013), estados canônicos, motivos de espera, tipos de vínculo, matriz impacto x urgência padrão | **Migração** (dado estrutural, `insert ... on conflict do nothing`) | O código depende desses valores; precisam existir em todo banco, na mesma versão do schema |
| SLA padrão ITIL (D-007, RN-303), calendário "Expediente padrão" (RN-318; horas corridas não usam calendário, RN-304), feriados nacionais (RN-319), catálogo inicial (portal "Portal do Colaborador", categorias e itens exemplo: "Acesso ao ERP", "Novo notebook", "Redefinir senha de rede"), grupos sugeridos ("Service Desk N1", "Infraestrutura", "Acessos e Identidade") | Proposta original: **`npm run db:seed`** estendido com `--referencia`. Na 0.19.0 o `--referencia` só avisa: a migração 20261205120700 traz os dados de referência, e o resto fica com o administrador (spec 0020, seção 3) | É configuração inicial que o administrador edita depois; o seed só cria o que falta (chave natural), nunca sobrescreve o que o administrador mudou |
| Primeiro administrador | `npm run db:seed` (seção 9) | Skill, R9 |

Rodar o seed contra a instalação exige no processo `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SECRET_KEY` de produção. Ponto em aberto: as credenciais de produção são cadastradas como Sensitive (seção 6), e a documentação da Vercel diz que o valor Secret fica só de escrita depois de salvo (vercel.com/docs/environment-variables/manage-across-environments, conferido). Por isso `vercel env pull --environment=production` provavelmente **não** devolve esses valores; está a verificar. Caminho proposto, que não depende disso:

1. Criar um arquivo `seed.env` numa pasta FORA do repositório, só do operador, com as variáveis que o seed precisa, copiando a URL, a secret key e a conexão do dono **direto do painel do Supabase** para o arquivo, sem passar por chat nem por terminal com eco.
2. Rodar com `env -i PATH="$PATH" HOME="$HOME" node --env-file=<seed.env> scripts/seed.ts --projeto <ref do inventário> --link-em <arquivo fora do repositório>` (o `env -i` impede que uma variável do terminal vença o arquivo, 0.19.1; o `--projeto`, tirado do inventário e nunca do `seed.env`, é o portão do projeto, 0.19.2) e apagar os arquivos só no fim do passo 9 ([../provisionamento.md](../provisionamento.md), passos 8 e 9).
3. O primeiro administrador nasce sem senha inicial (seção 9, P-026, ADR 0019): nenhuma senha passa por variável de ambiente.

### 8.1 Feriados nacionais de 2027 (proposta de carga, conferir com o calendário oficial)

| Data | Feriado | Observação |
| --- | --- | --- |
| 01/01/2027 | Confraternização Universal | Nacional |
| 08/02/2027 e 09/02/2027 | Carnaval | Ponto facultativo; carregar como opcional, o administrador decide |
| 26/03/2027 | Sexta-feira Santa | Nacional |
| 21/04/2027 | Tiradentes | Nacional |
| 01/05/2027 | Dia do Trabalho | Nacional |
| 27/05/2027 | Corpus Christi | Ponto facultativo; opcional |
| 07/09/2027 | Independência | Nacional |
| 12/10/2027 | Nossa Senhora Aparecida | Nacional |
| 02/11/2027 | Finados | Nacional |
| 15/11/2027 | Proclamação da República | Nacional |
| 20/11/2027 | Dia Nacional de Zumbi e da Consciência Negra | Nacional |
| 25/12/2027 | Natal | Nacional |

O seed carrega o ano corrente e o seguinte. Feriados estaduais e municipais ficam com o administrador. Rotina anual em novembro para carregar o ano seguinte: ver [operacao-e-runbooks.md](operacao-e-runbooks.md), seção 2.

## 9. Primeiro administrador (PV-08)

O procedimento completo está em [bootstrap-do-primeiro-admin.md](../06-acessos-e-administracao/bootstrap-do-primeiro-admin.md). Resumo do que o provisionamento garante:

1. `ADMIN_EMAIL` e `ADMIN_NOME` no arquivo do seed. Não existe senha inicial nem rota de cadastro aberto (P-026, ADR 0019).
2. O seed (`scripts/seed.ts --projeto <ref> --link-em <arquivo>`, com o `seed.env` da instalação e `env -i`, [../provisionamento.md](../provisionamento.md), passo 8) cria a conta pelo `generateLink` do Auth Admin (sem e-mail), marca a conta como do seed em `app_metadata` (0.19.1), grava o perfil `seed` com a troca de senha pendente e o papel `administrador` por `privado.provisionar_primeiro_administrador` e escreve o link `<site>/confirmar-acesso?token_hash=...&type=invite` num arquivo novo, 0600, fora do repositório (spec 0020). Rodar duas vezes diz "Nada alterado"; `--reenviar-convite` gera um link de `recovery`; depois de `bootstrap_concluido_em`, o seed recusa criar outro administrador.
3. O operador entrega o link por canal seguro e apaga o arquivo; a pessoa define a senha em `/aceitar-convite` (TELA-006) e é levada ao checklist de go-live com MFA recomendado no topo (P-006, R-002).
4. O hook de token (PV-17) precisa estar ligado antes do primeiro login, senão o menu de administração não aparece.

## 10. Domínio e DNS (PV-09)

```bash
vercel domains add servicos.metalpar.com.br feedsm-metalpar
vercel domains verify servicos.metalpar.com.br --project feedsm-metalpar   # mostra os registros esperados
```

Comandos conferidos em vercel.com/docs/domains/set-up-custom-domain. Para subdomínio no DNS do cliente, o registro é um CNAME para o alvo que o `verify` ou o painel indicar; para domínio raiz, registro A com o IP indicado. `vercel dns add` só vale quando os nameservers do domínio estão na Vercel; com DNS externo, os registros são criados no provedor do cliente (conferido na mesma página). Propagação pode levar até 24 horas (vercel.com/docs/cli/dns). Certificado: conferir com `vercel certs list`.

Depois do domínio ativo: atualizar `NEXT_PUBLIC_SITE_URL`, as URLs de redirecionamento do Supabase Auth (Site URL e Redirect URLs, a verificar em supabase.com/docs/guides/auth/redirect-urls) e fazer redeploy.

## 11. E-mail de saída e de entrada (PV-10)

Provedor recomendado: Resend, atrás do adaptador `ProvedorEmail` (ADR 0021); escolha final em PEND-006 (L-001). O que o provisionamento precisa, qualquer que seja o provedor:

| Item | Registro DNS | Responsável | Verificação |
| --- | --- | --- | --- |
| Domínio de envio (ex.: `metalpar.com.br` ou subdomínio `notifica.metalpar.com.br`) | SPF: incluir o provedor no TXT `v=spf1 ...` existente, sem criar um segundo registro SPF | TI do cliente | Ferramenta do provedor mostra "verificado" |
| Assinatura | DKIM: registros CNAME ou TXT fornecidos pelo provedor | TI do cliente | Idem |
| Política | DMARC: TXT em `_dmarc`, começando por `p=none` com relatório, subindo para `quarantine` depois de 30 dias sem falha | TI do cliente | Relatórios DMARC |
| Entrada (e-mail para ticket) | MX do subdomínio de entrada (ex.: `suporte.metalpar.com.br`) apontando para o provedor de entrada, **ou** encaminhamento da caixa `suporte@metalpar.com.br` para o endereço do provedor | TI do cliente | E-mail de teste cria INC (PA-02) |
| E-mails de autenticação do Supabase Auth | SMTP próprio configurado no projeto Supabase, com o mesmo domínio | Operador | A Supabase recomenda SMTP próprio em produção (supabase.com/docs/guides/deployment/going-into-prod, conferido); limites de envio do SMTP embutido a verificar em supabase.com/docs/guides/auth/auth-smtp |

Não trocar o MX do domínio principal do cliente: isso desviaria todo o e-mail da empresa. A entrada usa subdomínio próprio ou encaminhamento.

## 12. Slack e Teams (PV-11)

| Canal | Passos | Fase |
| --- | --- | --- |
| Slack | Administrador do workspace instala o app do FeedSM (manifesto do app versionado no repositório, sem segredos); o administrador do FeedSM cadastra o Signing Secret e o bot token pelo painel (`/administracao/integracoes`), guardados cifrados no banco (ADR 0023), e mapeia canais por grupo; teste: aprovação pelo botão (PA-01 passo 4) | MVP (D-005) |
| Microsoft Teams | Dono de cada canal cria o fluxo do app Workflows que recebe o Adaptive Card (ADR 0017, P-022); o administrador do FeedSM cadastra a URL do fluxo por grupo, guardada cifrada; teste de notificação de P1 | MVP (D-005) |

## 13. Backup (PV-12)

| Plano | Backup | Ação no provisionamento |
| --- | --- | --- |
| Pro | Diário automático, 7 dias de retenção (conferido em supabase.com/docs/guides/platform/backups) | Conferir em Database, Backups, no dia seguinte ao go-live |
| Free | Nenhum backup automático disponível para download; a Supabase recomenda exportar regularmente com `supabase db dump` e manter cópia fora (conferido na mesma página e em supabase.com/docs/guides/deployment/going-into-prod) | Configurar o dump agendado abaixo antes do go-live (R-003) |

**Storage não entra no backup do banco** (conferido em supabase.com/docs/guides/platform/backups). Os anexos (P-015) precisam de cópia própria em qualquer plano.

### 13.1 Dump agendado (proposta)

| Pergunta | Proposta |
| --- | --- |
| Onde roda | Repositório privado de operação do fornecedor (`feedsm-operacao`), com workflow agendado do GitHub Actions, um job por instalação. Sintaxe e limites de agendamento a verificar em docs.github.com/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule |
| Frequência | Diária às 03:30 de Brasília para instalações Free com dado real; semanal para a demonstração; sempre também antes de cada migração (manual) |
| O que gera | Os três arquivos da skill: papéis (`--role-only`), schema e dados (`--data-only --use-copy`), com `--remote=<ref>` ou `--db-url` a partir de um segredo do workflow (flag `--db-url` a verificar em supabase.com/docs/reference/cli/supabase-db-dump) |
| Credencial | Segredo do GitHub Actions por instalação (a URL de conexão direta), nunca no repositório. Preferir usuário Postgres só de leitura criado para o dump, se o `db dump` funcionar com ele (a verificar) |
| Anexos | Cópia dos objetos do bucket privado de anexos para o mesmo destino (ferramenta a verificar: API de Storage ou S3 compatível do Supabase, supabase.com/docs/guides/storage/s3/compatibility) |
| Onde guarda | Armazenamento de objetos privado do fornecedor (provedor a definir), com cifragem antes do envio e acesso restrito a dois operadores. Nunca como artefato público, nunca no repositório |
| Retenção | 30 dias de diários e 12 semanais (proposta, alinhar com L-003) |
| Alerta | Falha do job abre INC na instalação interna do fornecedor e avisa no canal de operação |
| Efeito colateral útil | O dump diário gera atividade no banco, mas **não** deve ser tratado como garantia contra a pausa do Free (RB-10) |

## 14. MFA das contas de operação (PV-13)

| Conta | Exigência | Fonte |
| --- | --- | --- |
| Supabase (conta do operador) | MFA obrigatório; mais de um owner na organização; considerar exigir MFA na organização inteira | Recomendações do checklist de produção, conferido em supabase.com/docs/guides/deployment/going-into-prod |
| GitHub (repositórios das instalações) | 2FA obrigatório; se o login no Supabase é pelo GitHub, ele vira a porta de entrada do banco | Mesma página |
| Vercel (time da instalação) | 2FA ou login por provedor com MFA para todos os membros | Configuração a verificar em vercel.com/docs/accounts |
| `administrador` do FeedSM | MFA recomendado e cobrado no checklist (P-006, R-002) | D-004 |

## 15. Checklist de go-live (PV-14)

Toda caixa marcada por quem executou, com data. Item marcado com (bloqueia) impede o go-live.

**Contas e acesso**
- [ ] GL-01 (bloqueia) Repositório da instalação privado, sem segredo no histórico (`bash scripts/scan/scan-secrets.sh` limpo)
- [ ] GL-02 (bloqueia) MFA ligado nas contas Vercel, Supabase e GitHub de todos os operadores
- [ ] GL-03 Organização Supabase com dois owners
- [ ] GL-04 Acesso do fornecedor com papel mínimo e prazo, no Modelo A

**Infraestrutura**
- [ ] GL-05 (bloqueia) Projeto Vercel no plano decidido, branch de produção `main` na tag estável
- [ ] GL-06 (bloqueia) Projeto Supabase na região decidida; plano Pro, **ou** Free com dump agendado verificado por uma restauração de teste (R-003)
- [ ] GL-07 (bloqueia) Nenhum Preview aponta para o banco de produção (CT-MIG-008)
- [ ] GL-08 Região das funções na mesma geografia do banco

**Configuração**
- [ ] GL-09 (bloqueia) Todas as variáveis da seção 6 em Production; `vercel env list --environment production` conferido; `FEEDSM_PERMITE_DEMO=false`; `FEEDSM_PLANO_VERCEL=pro`; `CRON_SECRET` cadastrada; nenhuma `ADMIN_SENHA_INICIAL`, `SLACK_*` ou `TEAMS_APP_*` no projeto
- [ ] GL-10 (bloqueia) Migrações aplicadas com `--remote=<ref>`; `migration list` com Local igual a Remote
- [ ] GL-29 (bloqueia) Hook de token `public.gancho_token_acesso` ligado em Authentication, Hooks (PV-17, RN-507, R-010), conferido no painel; a conferência da instalação (GL-31) aprova o item do gancho
- [ ] GL-30 (bloqueia) Papel `feedsm_integracao` com `login`, senha própria e sem `BYPASSRLS` (PV-16); `FEEDSM_INTEGRACAO_POSTGRES_URL` na porta 6543 testada por uma chamada de webhook; nenhuma rota de integração usa `SUPABASE_SECRET_KEY` nem `POSTGRES_URL`
- [ ] GL-31 (bloqueia) No dia do go-live, `env -i PATH="$PATH" HOME="$HOME" node --env-file=<conferir.env da instalação> scripts/provisionar/conferir-instalacao.ts --projeto <ref do inventário>` (nenhuma outra flag do `node` além de `--env-file`, spec 0020, seção 20; mais `--postgres <host:porta do inventário>` quando a `POSTGRES_URL` não é do formato do Supabase, nunca para o pooler compartilhado, e `--ca-postgres <arquivo da CA baixado do painel>` quando a CA do projeto não é pública, a verificar, PEND-235; a `POSTGRES_URL` com `sslmode=verify-full`, spec 0020, seção 19) sai com 0: nenhum item automático reprovado, o item da leitura sem RLS em "[ok]" e cada item "a verificar" conferido à mão como diz o passo 7 do runbook (extensões no painel, `migration list --remote`, primeiro administrador pela conexão do dono). Nunca pelo `npm run instalacao:conferir`, que lê o `.env.local` do repositório ([../provisionamento.md](../provisionamento.md), passos 7 e 10; PEND-240, PEND-290, spec 0020, seção 17). Com o papel do app sujeito à RLS (não é o dono das tabelas), são duas rodadas, as duas com saída 0: `--papel app` com o `conferir.env` (os grants do app; as tabelas saem "a verificar") e `--papel dono` com o `conferir-dono.env` (as tabelas, com a leitura sem RLS em "[ok]"; os grants do app saem "a verificar"), com o papel conectado de cada uma anotado e conferido pelo inventário (spec 0020, seção 18, R0204-04). A rodada `--papel app` que mostra o papel sem RLS reprova: a URL é a do dono, e a rodada não vale (seção 19, R0205-03). Fica fora do checklist do banco (spec 0020, seção 16)
- [ ] GL-11 Seed de referência aplicado: SLA padrão, calendários, feriados do ano e do seguinte, catálogo inicial
- [ ] GL-12 (bloqueia) RLS ligada em toda tabela (Security Advisor do Supabase sem alerta crítico)
- [ ] GL-13 Storage de anexos privado, URL assinada de curta duração, antivírus configurado (P-015, ADR 0022); `FEEDSM_ANTIVIRUS` ausente

**Pessoas**
- [ ] GL-14 (bloqueia) Primeiro `administrador` criado pelo seed (ADR 0019, spec 0020), senha definida pelo link na TELA-006, `bootstrap_concluido_em` gravado, arquivo do link apagado; a conferência da instalação (GL-31) sai com 0 e mostra "primeiro acesso concluído"
- [ ] GL-15 MFA ligado para administradores e recomendado para agentes (P-006; registrar se o cliente recusou, R-002)
- [ ] GL-16 Grupos, portais e catálogo revisados pelo cliente

**Domínio e canais**
- [ ] GL-17 (bloqueia) Domínio ativo com certificado; `NEXT_PUBLIC_SITE_URL` e URLs do Supabase Auth atualizadas
- [ ] GL-18 SPF, DKIM e DMARC verificados; e-mail de teste não cai em spam
- [ ] GL-19 E-mail de entrada cria INC e responde com o número (PA-02); resposta ao e-mail entra no mesmo registro
- [ ] GL-20 SMTP próprio no Supabase Auth
- [ ] GL-21 Slack e Teams: notificação de teste e uma aprovação pelo chat

**Operação**
- [ ] GL-22 (bloqueia) Backup conferido (Pro) ou primeiro dump agendado concluído e restaurado num projeto descartável (Free), com o tempo anotado
- [ ] GL-23 Cópia dos anexos configurada
- [ ] GL-24 Agendamento ativo: o Schedule `tique` e os Schedules diários aparecem ativos em Production (`vercel schedules ls`, a verificar), `execucoes_job` mostra `tique` e `sla` com `resultado = 'ok'` no último minuto, o relógio de SLA avança e `fila_envios` esvazia (RB-04 e RB-05 como verificação)
- [ ] GL-25 Versão no rodapé igual à do inventário; inventário de instalações atualizado (versão, data, última migração, plano)
- [ ] GL-26 Fumaça em produção: login, abrir INC pelo portal, pedir item pelo carrinho, nota privada invisível ao solicitante
- [ ] GL-27 Contatos de suporte e janela de manutenção combinados com o cliente
- [ ] GL-28 Revisor humano (Product Owner, D-008) assinou o go-live

## 16. Proposta de script de provisionamento (PV-15, Fase 2)

Nome: `scripts/provisionar.ts`, chamado por `npm run provisionar -- --slug metalpar`. Um pacote `npx feedsm-provisionar` publicado em registro público foi descartado: exporia o procedimento e exigiria manter um pacote separado do repositório. O script roda no Node do repositório, sem dependência nova além do que o projeto já usa, e chama os CLIs `vercel` e `supabase` já instalados.

**Entradas** (arquivo `provisionar.<slug>.json`, fora do Git, sem segredos):

```json
{
  "slug": "metalpar",
  "nome_empresa": "Metalúrgica Paranaense S.A.",
  "modelo_conta": "fornecedor",
  "time_vercel": "SEU-TIME-VERCEL",
  "projeto_vercel": "feedsm-metalpar",
  "repositorio": "SUA-ORG/feedsm-metalpar",
  "versao": "1.2.0",
  "supabase_project_ref": "SEU-PROJECT-REF",
  "plano_supabase": "free",
  "dominio": "servicos.metalpar.com.br",
  "admin_email": "usuario@example.com",
  "admin_nome": "Renata Moura",
  "fuso": "America/Sao_Paulo",
  "carregar_feriados_anos": [2026, 2027]
}
```

**Passos idempotentes.** Cada passo confere o estado antes de agir e só age se falta algo. Rodar de novo retoma de onde parou.

| # | Passo | Automático ou manual | Como confere |
| --- | --- | --- | --- |
| 1 | Validar entrada e ferramentas (`vercel --version`, `supabase --version`, Node) | Automático | Esquema Zod da entrada |
| 2 | Conferir que o repositório existe e é privado | Automático (leitura via `gh`) | Falha se público |
| 3 | Conferir projeto Vercel e vínculo com o repositório | Automático (leitura) | Criação do projeto fica manual no MVP do script |
| 4 | Listar variáveis faltando em Production comparando `.env.example` com `vercel env list --environment production`, e as que não deveriam existir (`ADMIN_SENHA_INICIAL`, `SLACK_*`, `TEAMS_APP_*`) | Automático (só nomes, nunca valores) | Imprime os comandos `vercel env add NOME --environment production --sensitive` para a pessoa rodar |
| 5 | Pausar até a pessoa cadastrar os segredos | **Manual** | Segredo não passa pelo script nem pela conversa |
| 6 | Migrações, senha do papel `feedsm_integracao` (PV-16) e hook de token (PV-17) | **Manual**: o script imprime o bloco da seção 7 com o `REF` preenchido e para. A pessoa roda no terminal dela, responde à confirmação, define a senha com `\password` e liga o hook no painel | Ao retomar, `supabase migration list --remote=<ref>` mostra Local igual a Remote e a conferência da instalação pelo `conferir.env` (runbook, passo 7) aprova o papel e o gancho; o hook ligado continua manual |
| 7 | Seed de referência e primeiro administrador | Automático, a partir do arquivo local que a pessoa criou com as credenciais copiadas do painel do Supabase (seção 8); o script carrega o arquivo só no processo do seed e nunca exibe os valores | Seed idempotente: segunda execução diz "Nada alterado" |
| 8 | Domínio | Automático para `vercel domains add`; **manual** para os registros no DNS do cliente | `vercel domains verify` até ficar válido |
| 9 | E-mail (SPF, DKIM, DMARC, MX) | **Manual** (DNS do cliente, painel do provedor) | Consulta DNS pública e verificação do provedor |
| 10 | Slack e Teams | **Manual** (administradores dos workspaces) | Teste de notificação |
| 11 | Backup | Automático para criar o job no repositório de operação; **manual** para cadastrar a credencial do job | Primeiro dump concluído |
| 12 | Gerar o checklist de go-live preenchido com o que foi conferido | Automático | Arquivo `go-live-metalpar-AAAA-MM-DD.md` no repositório de operação |
| 13 | Registrar no inventário de instalações | Automático | Linha nova ou atualizada |

**O que o script nunca faz:** aplicar migração com `--yes`; ler, imprimir ou gravar valor de segredo; rodar `supabase db reset --remote`; promover deploy sem o portão da pessoa.

**Tempo estimado por instalação.**

| Etapa | Primeira instalação (manual) | Com o script |
| --- | --- | --- |
| Contas, repositório, projeto Vercel, projeto Supabase | 1 h 30 | 40 min |
| Variáveis, migrações, seed, administrador | 1 h | 25 min |
| Domínio e certificado | 30 min de trabalho, até 24 h de propagação | igual |
| E-mail (SPF, DKIM, DMARC, entrada) | 1 h de trabalho, depende da TI do cliente | igual |
| Slack e Teams | 1 h, depende dos administradores do cliente | igual |
| Backup e ensaio de restauração | 1 h 30 | 1 h |
| Checklist e fumaça | 1 h | 40 min |
| **Total de trabalho do operador** | **cerca de 7 h 30**, em 2 a 5 dias corridos | **cerca de 5 h**, em 2 a 5 dias corridos |

Critérios de aceite do script:

> **Dado** o arquivo `provisionar.metalpar.json` e um projeto Vercel sem `SUPABASE_SECRET_KEY` em Production,
> **Quando** a pessoa roda `npm run provisionar -- --slug metalpar`,
> **Então** o script lista `SUPABASE_SECRET_KEY` entre as variáveis faltando, imprime o comando `vercel env add` correspondente e para, sem pedir nem exibir valor algum.

> **Dado** que as migrações já foram aplicadas na instalação,
> **Quando** o script é executado de novo,
> **Então** o passo 6 é marcado como concluído pela leitura de `migration list --remote=<ref>`, e nenhum comando de escrita no banco é impresso.

## 17. Dependências deste documento

| Assunto | Documento | O que conferir |
| --- | --- | --- |
| Primeiro administrador | `06-acessos-e-administracao/bootstrap-do-primeiro-admin.md` | Seção 9 |
| Provedor de e-mail e entrada | ADR 0021 (L-001, PEND-006), `07-integracoes/` | Seções 6 e 11 |
| Onde ficam os segredos de Slack, Teams e webhooks | ADR 0023, `07-integracoes/` | Seção 6: banco cifrado com `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` |
| Mecanismo de agendamento | ADR 0020, `10-system-design/filas-jobs-e-sla.md` | GL-24, GL-09 (`CRON_SECRET` do tique, spec 0005) |
| Lista canônica de variáveis | `10-system-design/estrutura-do-repositorio.md` SD-066 | Seção 6 |
| Papel de integração e hook de token | ADR 0008, ADR 0007, `05-dados/politicas-rls.md` seção 8, RN-507 | PV-16, PV-17, GL-29, GL-30 |
| Retenção de backup | L-003 | Seção 13.1 |
| Modelo de conta | L-006 | Seção 3 |
