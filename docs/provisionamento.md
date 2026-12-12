# Runbook de provisionamento de uma instalação

O passo a passo da primeira empresa, do projeto Supabase vazio ao go-live, com o primeiro administrador criado pelo seed (spec 0020). O desenho, os modelos de conta e as escolhas estão em [08-processos/provisionamento-por-empresa.md](08-processos/provisionamento-por-empresa.md); as regras do primeiro administrador em [06-acessos-e-administracao/bootstrap-do-primeiro-admin.md](06-acessos-e-administracao/bootstrap-do-primeiro-admin.md). Em divergência sobre a ordem dos passos ou sobre os comandos, vale este documento.

Quem executa: o operador, no terminal dele, com acesso ao painel do Supabase e da Vercel da instalação. Nenhum passo roda no build, nenhum comando leva `--yes`, e nenhum valor real (chave, senha, URL de conexão, link) passa por chat, ticket, print ou por este repositório (R1).

Tudo o que depende do projeto real e não foi conferido num projeto está marcado **a verificar**, com a pendência.

## 0. Antes de começar

| Item | Onde |
| --- | --- |
| Inventário da instalação: slug, ref do projeto Supabase, projeto Vercel, domínio, e-mail do primeiro administrador | Inventário de instalações (fora do repositório) |
| Repositório na versão a implantar, `npm ci` feito | Máquina do operador |
| Supabase CLI 3.x (`npx supabase --version`) | Máquina do operador |
| Uma pasta FORA do repositório, só do operador, para os arquivos temporários desta instalação (`.env` do seed e o arquivo do link) | Ex.: `~/feedsm-provisionamento/<slug>/`, com `chmod 700` |

## 1. Projeto Supabase (PV-03)

1. Criar o projeto (pelo Marketplace da Vercel ou direto), na região e no plano do inventário (provisionamento-por-empresa.md, seção 4).
2. Anotar o ref do projeto no inventário. O vínculo da pasta (`supabase link`) nunca aponta para a instalação: o ref vai em cada comando.

## 2. Migrações (PV-06)

```bash
REF=SEU-PROJECT-REF-DA-INSTALACAO
npx supabase migration list --remote=$REF       # banco novo: nenhuma remota
npx supabase db push --remote=$REF --dry-run    # lista o que vai aplicar
npx supabase db push --remote=$REF              # pede confirmação: ler e responder
npx supabase migration list --remote=$REF       # Local e Remote iguais
```

- Banco novo: não há backup a fazer. Em qualquer instalação que já tenha dado, os três dumps vêm antes (RB-02, documento de atualização).
- Nunca `--yes`, `SUPABASE_YES`, `db reset --remote` nem a integração do GitHub que aplica migração no push (D-025).
- O dono das migrações precisa criar o gatilho em `auth.users` (`trg_auth_users_sincronizar_email`, spec 0012): **a verificar** no projeto (PEND-060).

## 3. Papel de integração (PV-16)

Com `psql` na conexão do dono (lida de arquivo fora do Git):

```sql
alter role feedsm_integracao with login;
\password feedsm_integracao
```

A senha é gerada (32 caracteres aleatórios ou mais), diferente por instalação e por ambiente. Montar a URL do pooler (porta 6543) para `FEEDSM_INTEGRACAO_POSTGRES_URL` (passo 5). O formato do usuário no pooler para papel próprio está **a verificar** (provisionamento-por-empresa.md, seção 7.1).

## 4. Configuração do Auth (painel do Supabase)

O banco não mostra estes itens: a conferência do passo 7 os lista como manuais (PEND-238 proposta).

| Item | Valor |
| --- | --- |
| Authentication, URL Configuration, Site URL | A origem de `NEXT_PUBLIC_SITE_URL` (ex.: `https://servicos.empresa.com.br`) |
| Authentication, URL Configuration, Redirect URLs | `<NEXT_PUBLIC_SITE_URL>/confirmar-acesso` |
| Modelo "Invite user" | O link `{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=invite` |
| Modelo "Reset password" | O link `{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=recovery` |
| Authentication, Hooks | Custom Access Token Hook ligado em `public.gancho_token_acesso` (PV-17, RN-507) |
| Authentication, SMTP | SMTP próprio configurado e testado com um envio (PV-10, P-033) |
| Authentication, cadastro | Cadastro aberto (signups) desligado (RN-514) |

- Os modelos nunca usam `{{ .ConfirmationURL }}`: esse link passa pelo `/verify` do Auth num GET, e os varredores de link do e-mail o gastariam (spec 0018). As variáveis `{{ .SiteURL }}` e `{{ .TokenHash }}` e o exemplo `?token_hash={{ .TokenHash }}&type=invite` foram conferidos em supabase.com/docs/guides/auth/auth-email-templates (2026-12-12); o comportamento no projeto está **a verificar** (PEND-203).
- A validade do link (`mailer_otp_exp` do projeto) está **a verificar** (PEND-239 proposta). O link do seed vale o mesmo que o do convite.
- Os caminhos do painel citados aqui estão **a verificar** a cada versão do painel.

## 5. Variáveis na Vercel (PV-05)

A lista e a regra de obrigatoriedade por ambiente estão em `lib/env.ts` e `.env.example`; a tabela do operador em provisionamento-por-empresa.md, seção 6. Cadastrar por `vercel env add NOME --environment production --sensitive` (o CLI pergunta o valor) ou pelo painel. Pontos que travam o go-live:

- `CRON_SECRET` é obrigatória em Production (spec 0005): o agendador manda `Authorization: Bearer <CRON_SECRET>` ao `POST /api/interno/tique` (`vercel.json`). Gerar com `openssl rand -hex 32`.
- `FEEDSM_PERMITE_DEMO=false` em toda instalação de cliente. O banco guarda o espelho em `instalacao.permite_demo` (padrão `true`): o seed do passo 8 o alinha com a variável a cada execução (PEND-096). Mudou a variável depois, rode o seed de novo (só alinha o espelho, "Nada alterado" no resto).
- `ADMIN_EMAIL` e `ADMIN_NOME`: só o seed as lê.
- `NEXT_PUBLIC_SITE_URL`: a mesma origem da Site URL do passo 4.

## 6. Implantação

Implantar a versão pela Vercel (RB-01 se o build quebrar). A primeira implantação de Production depois das variáveis; o tique começa a rodar sozinho.

## 7. Conferência do provisionamento (`npm run instalacao:conferir`)

Só leitura: conecta pela `POSTGRES_URL` (o papel que o app usa), numa transação `read only`, sem executar função do FeedSM, e não imprime valor nenhum.

1. Criar, na pasta do passo 0, um arquivo `conferir.env` com `POSTGRES_URL`, `NEXT_PUBLIC_SITE_URL` e `FEEDSM_PERMITE_DEMO` da instalação, copiados do painel do Supabase e da Vercel direto para o arquivo (sem chat, sem terminal com eco); `chmod 600`.
2. Rodar da raiz do repositório:

```bash
node --env-file=$HOME/feedsm-provisionamento/<slug>/conferir.env scripts/provisionar/conferir-instalacao.ts
```

| Item automático | Falha quando |
| --- | --- |
| Funções que a conexão direta chama (`FUNCOES_DA_CONEXAO_DIRETA`, PEND-216) | O papel da `POSTGRES_URL` não executa alguma delas (sai o nome) |
| `public.eventos_limite`: select, insert e delete | Falta um dos três grants (o login falharia fechado) |
| Extensões | Falta `pgcrypto`; sem `unaccent` ou `pg_cron`, a verificar |
| Papel `feedsm_integracao` | Ausente, sem login ou com BYPASSRLS (passo 3) |
| Gancho executável por `supabase_auth_admin` | Sem o grant; ligar o gancho continua manual (passo 4) |
| Última migração | A aplicada é diferente da do repositório; sem leitura de `supabase_migrations.schema_migrations`, a verificar (confira com `npm run db:status`) |
| `instalacao.permite_demo` | Diferente de `FEEDSM_PERMITE_DEMO`: rode o seed (passo 8) |
| Primeiro administrador do seed | Informativo: "ainda não criado", "criado, primeiro acesso pendente" ou "primeiro acesso concluído" |

Saída 0: nenhum item automático falhou. Saída 1: algum falhou, ou faltou variável (sai o nome, nunca o valor). Os itens manuais do passo 4 saem no fim, com os valores esperados da instalação. A leitura de `schema_migrations` e os grants do papel da `POSTGRES_URL` num projeto (Marketplace) estão **a verificar** (PEND-235 proposta). Depois, apagar `conferir.env`.

## 8. Primeiro administrador (`npm run db:seed`, PV-08)

O seed cria a conta no Auth sem mandar e-mail, grava o perfil `seed` com a troca de senha pendente e o papel `administrador`, e escreve o link do primeiro acesso num arquivo novo. Não existe senha inicial (P-026, ADR 0019).

1. Na pasta do passo 0, criar `seed.env` (`chmod 600`) com: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL`, `POSTGRES_URL_NON_POOLING` (a conexão do dono, porta 5432), `FEEDSM_PERMITE_DEMO`, `ADMIN_EMAIL`, `ADMIN_NOME` e `VERCEL_ENV=production`. As variáveis Sensitive da Vercel não voltam pelo `vercel env pull` (a verificar, provisionamento-por-empresa.md, seção 8): copiar do painel do Supabase direto para o arquivo.
2. Rodar da raiz do repositório:

```bash
node --env-file=$HOME/feedsm-provisionamento/<slug>/seed.env scripts/seed.ts \
  --link-em $HOME/feedsm-provisionamento/<slug>/link-primeiro-acesso.txt
```

3. Ler a saída. O terminal mostra o host do projeto e o `VERCEL_ENV`, nunca chave, e-mail ou link. Falha mostra só um código curto (do Postgres ou do Auth).

| Saída | Significado | O que fazer |
| --- | --- | --- |
| "Primeiro administrador criado" (0) | Conta, perfil e papel gravados; link no arquivo | Passo 9 |
| "Nada alterado: o primeiro administrador já foi criado e ainda não definiu a senha" (0) | Segunda execução | Link perdido ou vencido: rode de novo com `--reenviar-convite` e um arquivo novo |
| "Link novo gerado" (0) | Com `--reenviar-convite`: link de `recovery`, que também leva à TELA-006 | Passo 9 com o arquivo novo; o anterior não serve mais (a verificar, PEND-235) |
| "Conta criada numa tentativa anterior retomada" (0) | O Auth criou a conta e o banco falhou antes; só a conta criada pelo seed é retomada | Passo 9 |
| "Nada alterado: a conta de ADMIN_EMAIL já existe" (0) | O e-mail é de uma conta de outra origem; o seed nunca promove | Use outro e-mail, ou promova pelo painel depois do primeiro administrador |
| "Nada alterado: a instalação já concluiu o primeiro acesso" (0) | Bootstrap concluído | Nada; novos administradores pelo painel |
| "Instalação já tem administrador" (1) | Bootstrap concluído ou outro administrador ativo | Novos administradores pelo painel. Todos sem acesso: recuperação de emergência (PEND-236 proposta, ainda sem comando) |
| "Recusado: ADMIN_EMAIL tem conta no Auth sem perfil que não foi criada pelo seed" (1) | Conta criada à mão ou por outro caminho | Apague a conta no painel do Auth se ela não for usada, ou use outro e-mail |
| "Falta --link-em" ou caminho recusado (1) | Arquivo ausente, já existente, dentro do repositório ou numa pasta que não existe | Corrija o caminho; nada mudou no Auth nem no banco |
| "Estado do banco num formato inesperado" ou "sem a linha da instalação" (1) | Migrações faltando | Passo 2 |
| Código curto (1) | Falha do Auth ou do banco; o arquivo do link foi apagado | RB-14 para o Auth; rode de novo depois de corrigir (a retomada cobre a conta já criada) |

A barreira mora no banco: `privado.provisionar_primeiro_administrador` recusa conta que o seed não criou, perfil existente, outro administrador ativo e bootstrap concluído também para quem chama a função à mão com a conexão do dono. O `generateLink` não mandar e-mail está conferido só na referência da API e está **a verificar** num projeto, junto com o metadado `feedsm_origem` em `raw_user_meta_data` e a senha vazia da convidada (PEND-235 proposta).

## 9. Entrega do link e primeiro acesso

1. O arquivo `link-primeiro-acesso.txt` tem modo 0600 e o link de uso único `<site>/confirmar-acesso?token_hash=...&type=invite` (ou `recovery`). Ele é a chave da conta de administrador até a pessoa definir a senha.
2. Entregar o link à pessoa de `ADMIN_EMAIL` por canal seguro, combinado com ela (mensagem cifrada ou o gerenciador de senhas da empresa); nunca por e-mail sem cifra, chat aberto ou ticket.
3. Apagar o arquivo (`rm`) e o `seed.env` assim que a entrega for confirmada.
4. A pessoa abre o link, clica em "Continuar" (`/confirmar-acesso`), aceita a política, cria a senha na TELA-006 (`/aceitar-convite`) e cadastra o segundo fator. A conclusão grava `instalacao.bootstrap_concluido_em` (só a conta `seed` conclui, 0.18.2).
5. Até existir o segundo administrador, só a primeira administradora libera o segundo fator dos outros, e ninguém na instalação libera o dela: se ela ficar bloqueada no segundo fator (teto do dia), siga o RB-15, "Quando a pessoa bloqueada é o único administrador ativo" (esperar a janela de 24 horas, ou o desbloqueio pelo operador com `privado.desbloquear_segundo_fator_pelo_operador` e trilha, PEND-150). Por isso o segundo administrador vem logo depois do primeiro acesso (RN-548).
6. No mesmo dia, conferir: `npm run instalacao:conferir` mostra "primeiro acesso concluído", e o checklist de go-live não mostra mais o bootstrap aberto. Se o link venceu ou foi perdido, volte ao passo 8 com `--reenviar-convite`.

## 10. Go-live

1. Dados de referência: já vêm nas migrações (`--referencia` só avisa). Feriados locais, SLA e catálogo ficam com o administrador (provisionamento-por-empresa.md, seção 8).
2. O administrador percorre o checklist de go-live (`/administracao/checklist-de-go-live`, spec 0013) e o operador marca a seção 15 de provisionamento-por-empresa.md, inclusive GL-09, GL-14, GL-29 e GL-30.
3. Registrar no inventário a data do go-live, a versão e quem fez cada passo.

## 11. Pendências deste runbook

| Pendência | O que falta |
| --- | --- |
| PEND-060 | Comportamento real do Auth (reenvio, `email_exists`, gatilho em `auth.users`) |
| PEND-203 | Modelos de e-mail com `token_hash` conferidos num projeto |
| PEND-235 (proposta) | `generateLink` sem e-mail, metadado do seed, senha vazia, `recovery` de conta não confirmada, `schema_migrations` e grants num projeto |
| PEND-236 (proposta) | Recuperação de emergência (`--recuperar-acesso`, RN-549) |
| PEND-238 (proposta) | Conferir a configuração do Auth sem passo manual |
| PEND-239 (proposta) | Validade do link do primeiro acesso |
| PEND-150 | Fechamento proposto: o caminho do único administrador bloqueado no segundo fator (RB-15, migração 20261219100100) |
| PEND-240 (proposta) | Item do checklist de go-live para a conferência do provisionamento |
