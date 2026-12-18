# Roteiro do preview de teste (Vercel e Supabase)

Um ambiente para ver o FeedSM rodando de verdade, só com dados fictícios. Não é uma instalação de cliente: o portão de release continua fechado (revisão humana, R-004; conferências num projeto, PEND-235 e CT-D13; cabeçalho de IP da Vercel, PEND-221; decisões PEND-357 e PEND-360). O runbook completo de uma instalação é o [provisionamento.md](provisionamento.md); este roteiro é a versão curta dele, com as escolhas de um teste, e aponta para a seção de lá quando o passo é igual.

**Regras deste ambiente.** Nenhum dado real de pessoa ou empresa. Projetos com nome próprio de teste (ex.: `feedsm-teste`), nunca reaproveitados para cliente. Toda chave gerada aqui vale só aqui. Ao terminar, os dois projetos são apagados (passo 10).

## 0. O que você precisa ter

| Item | Observação |
| --- | --- |
| Conta no Supabase | O plano gratuito serve para o teste (limites a verificar no dia) |
| Conta na Vercel | Hobby serve para o teste; veja o tique no passo 5 |
| Conta no Resend | Envio de e-mail do app (`lib/integracoes/email/resend.ts`); o plano gratuito serve |
| Máquina com Node 22.18 ou mais novo (ou 24.3 ou mais novo), `git`, `psql` e o repositório com `npm ci` | Para as migrações, a conferência e o seed |
| Uma pasta fora do repositório, `chmod 700` | Ex.: `~/feedsm-teste/`, para os `.env` e o arquivo do link |
| Uma URL https para alertas | Qualquer canal seu que aceite POST (ex.: webhook de entrada de um canal do Teams ou do Slack) |

## 1. Projeto Supabase

1. Criar o projeto `feedsm-teste`, região São Paulo (`sa-east-1`), com uma senha de banco gerada (guarde no gerenciador de senhas, nunca no repositório).
2. Anotar o **ref** do projeto (o pedaço de `https://<ref>.supabase.co`).
3. Em Database Settings, SSL Configuration, baixar a CA para `~/feedsm-teste/supabase-ca.crt` (a cadeia do pooler está a verificar, PEND-235: é justamente o que este teste confere).

## 2. Migrações

Da raiz do repositório, como no [passo 2 do runbook](provisionamento.md#2-migrações-pv-06):

```bash
REF=<ref do passo 1>
npx supabase migration list --remote=$REF
npx supabase db push --remote=$REF --dry-run
npx supabase db push --remote=$REF
npx supabase migration list --remote=$REF
```

O `db push` pede confirmação: leia a lista e responda. Nunca `--yes`. Se alguma migração falhar, pare e me mande a mensagem de erro (sem senha nem URL com senha): é um dos pontos "a verificar" (o gatilho em `auth.users`, PEND-060, é o mais provável).

## 3. Papel de integração

Igual ao [passo 3 do runbook](provisionamento.md#3-papel-de-integração-pv-16): `alter role feedsm_integracao with login;` e `\password feedsm_integracao` com uma senha gerada, pela conexão do dono.

## 4. Auth no painel do Supabase

Igual à tabela do [passo 4 do runbook](provisionamento.md#4-configuração-do-auth-painel-do-supabase), com a URL do passo 6 deste roteiro:

- Site URL: `https://feedsm-teste.vercel.app` (ou o domínio que a Vercel der ao projeto).
- Redirect URLs: `<Site URL>/confirmar-acesso`.
- Modelos "Invite user" e "Reset password" com `token_hash` (nunca `{{ .ConfirmationURL }}`).
- Custom Access Token Hook em `public.gancho_token_acesso`.
- Cadastro aberto desligado.
- SMTP: o envio padrão do Supabase tem limite baixo por hora; para testar convites com folga, aponte o SMTP para o Resend (`smtp.resend.com`, usuário e senha conforme a documentação do Resend, a verificar no dia).

## 5. Projeto na Vercel

1. Importar o repositório num projeto novo `feedsm-teste`, branch de produção `claude/vigilant-faraday-fp30fl` (ou a branch principal, depois de integrada).
2. **Tique (agendador).** O `vercel.json` agenda `/api/interno/tique` a cada minuto. No Hobby, a cadência permitida pode ser menor (a verificar no dia); por isso `FEEDSM_PLANO_VERCEL=hobby`, que avisa o vigia de que o intervalo é de 15 minutos. Sem o tique, e-mails, SLA e convites ficam parados na fila: no teste, dá para chamar o tique à mão (passo 8).
3. Cadastrar as variáveis do passo 6 no ambiente **Production** do projeto de teste, como `Sensitive` as secretas.

## 6. Variáveis (ambiente Production do projeto de teste)

| Variável | Valor no teste |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave publishable do projeto |
| `SUPABASE_SECRET_KEY` | Chave secret do projeto (Sensitive) |
| `POSTGRES_URL` | URL do pooler, porta **6543**, como o painel a mostra (o `sslmode=verify-full` vai só no `conferir.env` do passo 7) |
| `POSTGRES_URL_NON_POOLING` | URL direta, porta 5432 (só o seed usa) |
| `FEEDSM_INTEGRACAO_POSTGRES_URL` | Pooler, porta 6543, usuário do papel do passo 3 (formato a verificar) |
| `NEXT_PUBLIC_SITE_URL` | A mesma Site URL do passo 4 |
| `FEEDSM_INSTALACAO_SLUG` | `teste` |
| `FEEDSM_PERMITE_DEMO` | `true` (libera o lote de demonstração) |
| `FEEDSM_ANTIVIRUS` | `desligado` (só aceito com a demonstração ligada) |
| `FEEDSM_PLANO_VERCEL` | `hobby` ou `pro`, conforme a conta |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` e `FEEDSM_CHAVE_DADOS` | Cada uma com `openssl rand -base64 32`, diferentes |
| `CRON_SECRET` | `openssl rand -hex 32` |
| `EMAIL_PROVEDOR_CHAVE_API` | Chave do Resend |
| `EMAIL_REMETENTE_PADRAO` | Um remetente que o Resend aceite na sua conta (domínio verificado ou o de teste dele, a verificar) |
| `FEEDSM_ALERTA_OPERADOR_URL` | A URL https de alertas do passo 0 |
| `ADMIN_EMAIL`, `ADMIN_NOME` | Não vão para a Vercel: só no arquivo do seed (passo 7) |

Não cadastre `NODE_ENV`, `VERCEL_ENV`, `FEEDSM_MODO_TESTE` nem as variáveis do e2e. Depois, faça a implantação de Production.

## 7. Conferência e primeiro administrador

1. Conferência, como no [passo 7 do runbook](provisionamento.md#7-conferência-do-provisionamento-scriptsprovisionarconferir-instalacaots), com `--projeto <ref>` e `--ca-postgres ~/feedsm-teste/supabase-ca.crt`. Antes do seed, só o item `instalacao.permite_demo` pode falhar.
2. Seed, como no [passo 8 do runbook](provisionamento.md#8-primeiro-administrador-npm-run-dbseed-pv-08), com `ADMIN_EMAIL` de uma caixa sua e `--link-em ~/feedsm-teste/link.txt`.
3. Abrir o link do arquivo, aceitar a política, definir a senha e cadastrar o segundo fator (TOTP).
4. Rodar a conferência de novo: precisa sair com 0.

## 8. Roteiro de uso para conferir

Anote o que acontece em cada item (funcionou, erro com a mensagem, ou comportamento estranho). Os marcados com ★ são as conferências "a verificar" que só um projeto real responde.

1. ★ Primeiro acesso pelo link do seed (passo 7.3): o `amr` com `invite` (PEND-212).
2. ★ Sair, entrar de novo com senha e código TOTP.
3. ★ "Esqueci a senha" pelo e-mail: o link com `token_hash` abre "Continuar" e leva à senha nova (PEND-192).
4. ★ Convidar uma segunda pessoa (outra caixa sua), aceitar o convite em outro navegador (PEND-212, PEND-060).
5. Dar e tirar papéis na ficha da pessoa, com o pedido de código de reautenticação.
6. ★ Trocar o e-mail da segunda pessoa e confirmar (gatilho em `auth.users`, PEND-060).
7. Abrir o portal, pedir um item do catálogo de demonstração e acompanhar em "Minhas solicitações".
8. Tique à mão, se o agendador não rodar: `curl -X POST -H "Authorization: Bearer <CRON_SECRET>" https://<site>/api/interno/tique` (a URL e o segredo nunca vão para chat).
9. ★ Desativar a segunda pessoa e conferir que a sessão dela cai.

## 9. O que me mandar

Para cada item com erro: o número do item, a hora aproximada e a mensagem que apareceu na tela ou no log da Vercel. **Nunca** mande chave, senha, URL com senha, o link do seed ou o código TOTP. Com isso eu fecho as pendências "a verificar" e corrijo o que falhou.

Se preferir que eu rode os passos 2, 3, 7 e 8 por aqui, pelos conectores do Supabase e da Vercel desta sessão, diga quais e para qual projeto: até lá, nada roda contra projeto real.

## 10. Encerrar o teste

1. Apagar o projeto `feedsm-teste` na Vercel e no Supabase.
2. Revogar a chave do Resend usada aqui.
3. Apagar a pasta `~/feedsm-teste/` (com o link do seed, os `.env` e a CA).
