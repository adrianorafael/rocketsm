# Runbook de provisionamento de uma instalação

O passo a passo da primeira empresa, do projeto Supabase vazio ao go-live, com o primeiro administrador criado pelo seed (spec 0020). O desenho, os modelos de conta e as escolhas estão em [08-processos/provisionamento-por-empresa.md](08-processos/provisionamento-por-empresa.md); as regras do primeiro administrador em [06-acessos-e-administracao/bootstrap-do-primeiro-admin.md](06-acessos-e-administracao/bootstrap-do-primeiro-admin.md). Em divergência sobre a ordem dos passos ou sobre os comandos, vale este documento.

Para um ambiente só de teste, com dados fictícios, siga a versão curta em [preview-de-teste.md](preview-de-teste.md).

Quem executa: o operador, no terminal dele, com acesso ao painel do Supabase e da Vercel da instalação. Nenhum passo roda no build, nenhum comando leva `--yes`, e nenhum valor real (chave, senha, URL de conexão, link) passa por chat, ticket, print ou por este repositório (R1).

Tudo o que depende do projeto real e não foi conferido num projeto está marcado **a verificar**, com a pendência.

**Ambiente limpo (0.19.1, R0020-04).** O `node --env-file` não sobrescreve variável já exportada no shell: um `POSTGRES_URL_NON_POOLING` de outra instalação no terminal do operador venceria o arquivo. Por isso todo comando deste runbook roda com `env -i PATH="$PATH" HOME="$HOME"`, que começa de um ambiente vazio. Os dois scripts também releem os arquivos de `--env-file` e recusam (saída 1, só com o nome) variável do processo com valor diferente do arquivo, e recusam Auth e Postgres de projetos diferentes (o ref do projeto em `NEXT_PUBLIC_SUPABASE_URL` contra o host `db.<ref>.supabase.co` ou o usuário `<papel>.<ref>` do pooler; as duas formas estão **a verificar** num projeto, PEND-235). Desde a seção 17 da spec 0020 (R0020-18), os dois exigem `--projeto <ref>` e amarram a ele também a URL do Postgres: quando as duas URLs trazem o ref, ele precisa ser o mesmo; com uma delas fora das formas do Supabase (banco local, domínio próprio no Auth ou no Postgres), recusam, a menos que o operador confirme o host da URL do Postgres pelo inventário em `--postgres <host:porta>` (o host com a porta, como está na URL). Desde a seção 18 (R0204-01 e R0204-02), a URL do Postgres no arquivo **precisa** trazer host, porta, usuário e banco explícitos (`postgresql://<usuário>:<senha>@<host>:<porta>/<banco>`), um host só (sem vírgula), sem IPv6 literal (`[::1]`: no banco local, use `localhost` ou `127.0.0.1`) e, na query, no máximo `sslmode` (`options`, `host`, `user`, `database` e qualquer outro parâmetro são recusados: o postgres.js os mandaria ao servidor e eles venceriam o usuário e o banco da URL). Se a URL copiada do painel ou da integração da Vercel trouxer outro parâmetro na query, tire-o no arquivo e mantenha só o `sslmode` (quais parâmetros as URLs reais trazem: **a verificar**, PEND-235). As variáveis `PG*` que o postgres.js lê do ambiente (as que completam a URL, `PGHOST`, `PGPORT`, `PGUSER`, `PGUSERNAME`, `PGPASSWORD`, `PGDATABASE`, `PGAPPNAME`, `PGTARGETSESSIONATTRS`, e as das opções padrão, como `PGSSL`) são recusadas pelo nome **onde quer que estejam**, no terminal ou no próprio arquivo. O portão confere também a conexão que o postgres.js montaria de fato (`postgres(url).options`, sem conectar), e recusa se ela não for a da URL. O ref do usuário `<papel>.<ref>` só vale com o host do pooler do Supabase (`aws-<n>-<região>.pooler.supabase.com`, **a verificar**, PEND-235), e `--postgres` nunca confirma o pooler compartilhado (o host dele é o mesmo para todos os projetos da região, **a verificar**): no pooler, só o usuário com o ref amarra o projeto.

**TLS verificado e variáveis do Node (seção 19 da spec 0020, R0205-01 e R0205-02).** Fora do banco local, a URL do Postgres no arquivo **precisa** trazer `sslmode=verify-full`, e nenhum outro valor é aceito: ausente, `disable`, `prefer`, `allow`, `require` e `verify-ca` são recusados (no postgres.js 3.4.10, os três do meio fecham o TLS sem conferir o certificado, e quem estivesse no meio da rede receberia a senha do dono). Só no banco local (host exatamente `localhost` ou `127.0.0.1`, como está escrito na URL, sem ponto final nem maiúsculas; seção 20, R0207-01) a URL pode vir sem `sslmode` ou com `disable`. `localhost.` e `127.0.0.1.`, com o ponto final, são recusados sem TLS: com o ponto, o nome não sai do `/etc/hosts` e vai ao DNS, e quem respondesse ao DNS receberia a senha em texto puro. **Túnel SSH** para o banco (`ssh -L 5432:<host do banco>:5432 ...`): a URL do arquivo usa sempre `127.0.0.1`, nunca `localhost` (que depende da linha do `/etc/hosts`) e nunca com ponto final, e o `--postgres` confirma `127.0.0.1:<porta local>`. Host IP fora do banco local é recusado: com ele, o postgres.js não confere o nome do certificado contra o servidor; use o nome do host. Se a URL copiada do painel ou da integração da Vercel trouxer `sslmode=require` (**a verificar**, PEND-235), troque por `verify-full` no arquivo. Com `verify-full`, o script exige o certificado e o nome do servidor conferidos: se a CA do Supabase não for pública (a página oficial, supabase.com/docs/guides/platform/ssl-enforcement, lida em 2026-12-18, manda baixar o "Supabase CA certificate" no painel, em Database Settings, SSL Configuration, e não diz se ela é própria nem se o pooler usa a mesma: **a verificar** num projeto, PEND-235), baixe o arquivo da CA do painel para a pasta do passo 0 e passe `--ca-postgres <arquivo>` aos dois scripts. O script lê e confere o arquivo antes de conectar (arquivo regular, ao menos um certificado PEM, de CA e no prazo) e recusa `--ca-postgres` repetido ou com conexão sem TLS. Nunca use `NODE_EXTRA_CA_CERTS` nem desligue a verificação: as variáveis do Node que mudam o TLS (`NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `NODE_USE_SYSTEM_CA`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, `OPENSSL_CONF`), carregam código ou mudam a resolução de módulos (`NODE_OPTIONS`, `NODE_PATH`, `NODE_PRESERVE_SYMLINKS`, `NODE_REPL_EXTERNAL_MODULE`, `NODE_COMPILE_CACHE`, `NODE_COMPILE_CACHE_PORTABLE`), mudam a rota da rede (`NODE_USE_ENV_PROXY`) ou mostram o interno do Node no terminal (`NODE_DEBUG`, `NODE_DEBUG_NATIVE`) são recusadas pelo nome, no terminal ou no arquivo. O `NODE_OPTIONS` de um arquivo de `--env-file` o Node aplica antes do script: o código que ele pré-carrega já rodou quando o script recusa. A recusa dele é **melhor esforço**: o código pré-carregado pode apagar a variável de `process.env` ou trocar a leitura do arquivo, e aí a recusa nunca aparece. Só a conferência a olho do arquivo antes de cada execução protege, com o comando sempre o `env -i` deste runbook. Na linha de comando do `node`, só `--env-file` e `--env-file-if-exists` são aceitos (seção 20, R0207-03): qualquer outra flag (`--use-system-ca`, `--use-openssl-ca`, `--openssl-config`, `--tls-keylog`, `--require`, `--import`, `--use-env-proxy` e as que vierem) é recusada pelo nome, porque tem o mesmo efeito das variáveis recusadas; use o comando do runbook como está, sem apelido do shell. Na forma separada (`--env-file <arquivo>`), o argumento seguinte que começa com `-` é recusado (seção 21, R0210-04): o nome do arquivo de ambiente nunca começa com hífen, e assim a recusa não depende de como cada versão do Node trata `--env-file` seguido de outra flag.

## 0. Antes de começar

| Item | Onde |
| --- | --- |
| Inventário da instalação: slug, ref do projeto Supabase, projeto Vercel, domínio, e-mail do primeiro administrador e, se a URL do Postgres não for do formato do Supabase, o host dela com a porta | Inventário de instalações (fora do repositório) |
| Repositório na versão a implantar, `npm ci` feito | Máquina do operador |
| Supabase CLI 3.x (`npx supabase --version`) | Máquina do operador |
| Uma pasta FORA do repositório, só do operador, para os arquivos temporários desta instalação (`.env` do seed e o arquivo do link) | Ex.: `~/feedsm-provisionamento/<slug>/`, com `chmod 700` |
| A CA do Postgres do projeto, se não for pública (seção 19; **a verificar**, PEND-235) | Painel do Supabase, Database Settings, SSL Configuration: baixar para a pasta acima (ex.: `supabase-ca.crt`) e passar em `--ca-postgres` |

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
| Authentication, Sessions | Limite de 24 horas por sessão e 8 horas sem uso (PEND-295; o recurso pode depender do plano do projeto, a verificar) |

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

## 7. Conferência do provisionamento (`scripts/provisionar/conferir-instalacao.ts`)

Só leitura: conecta pela `POSTGRES_URL` (o papel que o app usa), numa transação `read only`, sem executar função do FeedSM, e não imprime valor nenhum. Numa instalação, sempre pelo `conferir.env` da instalação, como abaixo: o `npm run instalacao:conferir` lê o `.env.local` do repositório, que na máquina do operador é o do desenvolvimento, e serve só para ele (spec 0020, seção 17, R0020-22).

1. Criar, na pasta do passo 0, um arquivo `conferir.env` com `POSTGRES_URL`, `NEXT_PUBLIC_SUPABASE_URL` (obrigatória desde a seção 17), `NEXT_PUBLIC_SITE_URL` e `FEEDSM_PERMITE_DEMO` da instalação, copiados do painel do Supabase e da Vercel direto para o arquivo (sem chat, sem terminal com eco); `chmod 600`. A `POSTGRES_URL` vai completa (host, porta, usuário e banco; só `sslmode` na query, e `sslmode=verify-full` fora do banco local, seção 19) e o arquivo não tem nenhuma `PG*` (seção 18) nem variável do Node da lista da seção 19. Ele fica até o fim do passo 9 (a conferência roda de novo no passo 9.6). Com o papel do app sujeito à RLS, um segundo arquivo `conferir-dono.env`, igual mas com a `POSTGRES_URL` do papel dono das tabelas (rodadas `--papel`, abaixo).
2. Rodar da raiz do repositório, com o ref do **inventário** (como no passo 8.2) e, só quando a `POSTGRES_URL` não é do formato do Supabase, o host dela com a porta, também do inventário:

```bash
env -i PATH="$PATH" HOME="$HOME" node --env-file=$HOME/feedsm-provisionamento/<slug>/conferir.env \
  scripts/provisionar/conferir-instalacao.ts --projeto <ref do inventário> [--postgres <host:porta do inventário>] [--papel app|dono] \
  [--ca-postgres $HOME/feedsm-provisionamento/<slug>/supabase-ca.crt]
```

Antes de conectar, a conferência passa pelo portão do projeto (o mesmo do seed, R0020-18 e seções 18 e 19): sem `--projeto`, com outro projeto, com a `POSTGRES_URL` de outro ref, incompleta, com parâmetro na query fora de `sslmode`, sem `sslmode=verify-full` fora do banco local, com mais de um host, IPv6 literal ou rótulo vazio no host (dois pontos seguidos), com alguma `PG*` ou variável do Node da lista acima no terminal ou no arquivo, com `--ca-postgres` que não lê ou repetido, com uma conexão do postgres.js diferente da URL ou, fora das formas do Supabase, sem o `--postgres` certo (nunca aceito para o pooler compartilhado), recusa (1) sem dizer qual seria o valor certo; corrija o `conferir.env` pelo inventário, nunca o contrário. A primeira linha diz se a `POSTGRES_URL` é do mesmo projeto da `NEXT_PUBLIC_SUPABASE_URL` (ref conferido) ou teve o host confirmado por `--postgres`; a segunda, a rodada (`--papel`) e o nome do papel conectado, que o operador confere pelo inventário.

**Duas rodadas, `--papel app` e `--papel dono` (seção 18, R0204-04).** Quando o papel da `POSTGRES_URL` do app não é o dono das tabelas (está sujeito à RLS em `instalacao`, `perfis` e `papeis_usuario`), a conferência roda duas vezes, e as duas precisam sair com 0:

- `--papel app`, com o `conferir.env` (a `POSTGRES_URL` do app): julga os grants do app (funções de `privado` e `eventos_limite`); as três tabelas saem "[a verificar] ... conferir na rodada do dono (--papel dono)" e não reprovam.
- `--papel dono`, com um segundo arquivo `conferir-dono.env` (igual, com a `POSTGRES_URL` do papel dono das tabelas; `chmod 600`, apagado junto com o `conferir.env`): julga as três tabelas (a leitura sem RLS é exigida) e deixa os grants do app "[a verificar] ... não julgado na rodada do dono".

O script não sabe se a URL passada como `app` é mesmo a do app: anote o papel conectado das duas rodadas e confira pelo inventário que são o do app e o dono. Desde a seção 19 (R0205-03), a rodada `--papel app` com um papel que lê as três tabelas sem RLS reprova (saída 1) com "rodada --papel app: o papel conectado (...) lê as tabelas sem RLS: esta não parece a URL do app (é a do dono?)": troque o `conferir.env` pela URL do app ou, se a URL do app já é a dona das tabelas, rode sem `--papel`. `--papel` repetido é recusado. Sem `--papel`, uma rodada só julga tudo (como até a 0.20.4), o que basta quando a `POSTGRES_URL` do app já é a do dono das tabelas (no Supabase hospedado, a do projeto parece ser, **a verificar**, PEND-235). Com o `--env-file`, tudo o que a conferência lê precisa estar no arquivo: variável que só o terminal tem é recusada pelo nome (0.19.2, R0020-14). O arquivo vai sempre na linha de comando do `node`, nunca em `NODE_OPTIONS` (o Node recusa, e o script também; PEND-256).

Neste passo, antes do seed, o item `instalacao.permite_demo` sempre falha numa instalação de cliente (o banco nasce com `true`, a variável é `false`): é esperado, e a saída é 1 só por ele. O seed do passo 8 alinha o espelho, e a conferência do passo 9.6 precisa sair com 0.

| Item automático | Falha quando |
| --- | --- |
| Funções que a conexão direta chama (`FUNCOES_DA_CONEXAO_DIRETA`, PEND-216) | O papel da `POSTGRES_URL` não executa alguma delas (sai o nome) ou não tem USAGE no schema `privado` (o EXECUTE sozinho não basta: "permission denied for schema"; 0.19.1, R0020-02). Na rodada `--papel dono`, "a verificar" (vale a rodada do app) |
| `public.eventos_limite`: select, insert e delete | Falta um dos três grants ou o USAGE no schema `public` (o login falharia fechado). Sem o USAGE, o item reprova com "sem USAGE no schema public" e a conferência segue (até a 0.19.1, parava com 42501; R0020-16). Na rodada `--papel dono`, "a verificar" (vale a rodada do app) |
| Extensões | Falta `pgcrypto`; sem `unaccent` ou `pg_cron`, a verificar |
| Papel `feedsm_integracao` | Ausente, sem login ou com BYPASSRLS (passo 3) |
| Gancho executável por `supabase_auth_admin` | Sem o grant; ligar o gancho continua manual (passo 4) |
| Última migração | A aplicada é diferente da do repositório; sem leitura de `supabase_migrations.schema_migrations`, a verificar (confira com `npm run db:status`) |
| Leitura de `instalacao`, `perfis` e `papeis_usuario` sem RLS | O papel da `POSTGRES_URL` está sujeito à RLS numa das três tabelas (não é o dono delas, nem tem BYPASSRLS): a leitura sairia vazia, então a conferência não lê e os dois itens abaixo saem "não conferido" (PEND-262). Na rodada `--papel app`, os três saem "a verificar" e não reprovam; na `--papel dono`, reprovam (a URL não é a do dono). Use as duas rodadas acima: os itens dos grants valem só pela rodada do app, e o GL-31 pede as duas com saída 0. No Supabase hospedado, a `POSTGRES_URL` do projeto (usuário `postgres.<ref>`) é a do dono das migrações, **a verificar** (PEND-235) |
| `instalacao.permite_demo` | Diferente de `FEEDSM_PERMITE_DEMO`: rode o seed (passo 8). Com o papel sujeito à RLS, "não conferido" (falha), ou "a verificar" na rodada `--papel app` |
| Primeiro administrador do seed | Informativo: "ainda não criado", "criado, primeiro acesso pendente", "primeiro acesso concluído" ou, sem leitura de `instalacao`, `perfis` ou `papeis_usuario` pelo papel, "a verificar". Com o papel sujeito à RLS, "não conferido" (falha), nunca "ainda não criado", ou "a verificar" na rodada `--papel app` |

Itens "a verificar" saem com 0 e o operador confere à mão, no dia, antes de marcar o GL-31: sem `unaccent` ou `pg_cron` (confira no painel, Database, Extensions, se a busca sem acento e a agenda do banco eram esperadas na instalação); a última migração sem leitura de `schema_migrations` (`npx supabase migration list --remote` com Local igual a Remote, passo 2); o gancho sem o papel `supabase_auth_admin` (o projeto hospedado sempre o tem: "a verificar" aí é sinal de banco errado); o primeiro administrador sem leitura das tabelas (com `psql` na conexão do dono, a consulta de "Link perdido ou vazado", passo 8). E os itens manuais do painel, sempre.

Saída 0: nenhum item automático falhou. Saída 1: algum falhou, ou faltou variável (sai o nome, nunca o valor). Os itens manuais do passo 4 saem no fim, com os valores esperados da instalação. A leitura de `schema_migrations` e os grants do papel da `POSTGRES_URL` num projeto (Marketplace) estão **a verificar** (PEND-235 proposta). O `conferir.env` (e o `conferir-dono.env`) só é apagado no fim do passo 9.

## 8. Primeiro administrador (`npm run db:seed`, PV-08)

O seed cria a conta no Auth sem mandar e-mail, grava o perfil `seed` com a troca de senha pendente e o papel `administrador`, e escreve o link do primeiro acesso num arquivo novo. Não existe senha inicial (P-026, ADR 0019).

1. Na pasta do passo 0, criar `seed.env` (`chmod 600`) com: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL`, `POSTGRES_URL_NON_POOLING` (a conexão do dono, porta 5432; obrigatória desde a 0.19.1, sem recuo para a `POSTGRES_URL`, P-286), `FEEDSM_PERMITE_DEMO`, `ADMIN_EMAIL`, `ADMIN_NOME` e `VERCEL_ENV=production`. A `POSTGRES_URL_NON_POOLING` vai completa (`postgresql://<usuário>:<senha>@<host>:<porta>/<banco>?sslmode=verify-full`; só `sslmode` na query, e sem TLS só no banco local, seção 19), e nenhuma `PG*` nem variável do Node da lista da seção 19 entra no arquivo (seções 18 e 19, R0204-01, R0205-02). As variáveis Sensitive da Vercel não voltam pelo `vercel env pull` (a verificar, provisionamento-por-empresa.md, seção 8): copiar do painel do Supabase direto para o arquivo. Tudo o que o seed lê fica no arquivo: com o `--env-file`, variável que só o terminal tem é recusada pelo nome (0.19.2, R0020-14).
2. Tirar do **inventário da instalação** (nunca do `seed.env`) o ref do projeto do Supabase: o subdomínio de `<ref>.supabase.co`. Fora do Supabase hospedado (banco local, domínio próprio), o host da `NEXT_PUBLIC_SUPABASE_URL`. Ele vai em `--projeto` e é o portão do projeto (0.19.2, R0020-15): o seed confere contra a `NEXT_PUBLIC_SUPABASE_URL` do arquivo antes de qualquer conexão e recusa sem dizer qual seria o certo.
3. Rodar da raiz do repositório:

```bash
env -i PATH="$PATH" HOME="$HOME" node --env-file=$HOME/feedsm-provisionamento/<slug>/seed.env scripts/seed.ts \
  --projeto <ref do inventário> \
  --link-em $HOME/feedsm-provisionamento/<slug>/link-primeiro-acesso.txt \
  [--ca-postgres $HOME/feedsm-provisionamento/<slug>/supabase-ca.crt]
```

   Com a `POSTGRES_URL_NON_POOLING` fora das formas do Supabase, acrescente `--postgres <host:porta do inventário>` (R0020-18); ele não vale para o pooler compartilhado do Supabase, onde o ref sai do usuário `<papel>.<ref>` (seção 18). O arquivo vai na linha de comando do `node`, nunca em `NODE_OPTIONS` (o Node 22.23 recusa, e o seed também, PEND-256). O seed exige o Node 22.18 ou mais novo na linha 22, ou o 24.3 ou mais novo (`import.meta.main`; `engines` `^22.18.0 || >=24.3.0`; no 24.2.0 ele vale `false` num `.ts`, seção 18), e recusa com 1 num Node fora da faixa (PEND-255, PEND-288); o `npm ci` também recusa (`.npmrc` com `engine-strict`).
4. Ler a saída. As duas primeiras linhas saem antes de qualquer escrita: o host do projeto do Auth com o `VERCEL_ENV`, e se o Postgres é do mesmo projeto (ref conferido) ou teve o host confirmado por `--postgres`. Elas confirmam o que o `--projeto` já barrou; se ainda assim o projeto não é o do inventário, trate como incidente (o inventário e o `seed.env` divergem). Antes de ler o estado, o seed confere que a conexão do dono está em READ COMMITTED (0.19.2, R0020-13). O terminal nunca mostra chave, e-mail, host do Postgres ou link. Falha mostra só um código curto (do Postgres ou do Auth).

| Saída | Significado | O que fazer |
| --- | --- | --- |
| "Primeiro administrador criado" (0) | Conta, perfil e papel gravados; link no arquivo | Passo 9 |
| "Nada alterado: o primeiro administrador já foi criado e ainda não definiu a senha" (0) | Segunda execução | Link vencido: rode de novo com `--reenviar-convite` e um arquivo novo. Link perdido: "Link perdido ou vazado", abaixo |
| "Link novo gerado" (0) | Com `--reenviar-convite`: link de `recovery`, que também leva à TELA-006 | Passo 9 com o arquivo novo. O link anterior pode continuar valendo até o novo ser usado (a verificar, PEND-235): entregue e faça usar na hora |
| "Conta criada numa tentativa anterior retomada" (0) | O Auth criou a conta e o banco falhou antes; só a conta criada pelo seed é retomada | Passo 9 |
| "Nada alterado: a conta de ADMIN_EMAIL já existe" (0) | O e-mail é de uma conta de outra origem; o seed nunca promove | Use outro e-mail, ou promova pelo painel depois do primeiro administrador |
| "Nada alterado: a instalação já concluiu o primeiro acesso" (0) | Bootstrap concluído | Nada; novos administradores pelo painel |
| "Instalação já tem administrador" (1) | Bootstrap concluído ou outro administrador ativo | Novos administradores pelo painel. Todos sem acesso: recuperação de emergência (PEND-236 proposta, ainda sem comando) |
| "Recusado: ADMIN_EMAIL tem conta no Auth sem perfil que não foi criada pelo seed" (1) | Conta criada à mão, pelo cadastro aberto ou por outro caminho, ou conta do seed que ficou sem a marca numa tentativa que falhou | "Conta órfã no Auth", abaixo, ou use outro e-mail |
| "Falta --link-em" ou caminho recusado (1) | Arquivo ausente, já existente, dentro do repositório ou numa pasta que não existe | Corrija o caminho; nada mudou no Auth nem no perfil (o espelho `permite_demo` foi alinhado, como em toda execução) |
| "Seed recusado: ... o valor exportado no shell é diferente do arquivo" (1) | Uma variável do terminal venceria o `seed.env` | Rode com `env -i`, como no comando acima |
| "Seed recusado: ... projetos diferentes do Supabase" (1) | `NEXT_PUBLIC_SUPABASE_URL` e `POSTGRES_URL_NON_POOLING` de instalações diferentes | Corrija o `seed.env` pelo inventário; nada foi lido nem gravado |
| "Seed recusado: --projeto <ref> é obrigatório" ou "--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL" (1) | Faltou o `--projeto`, ou o `seed.env` aponta para outro projeto que o do inventário (0.19.2, R0020-15) | Confira o `seed.env` contra o inventário; nada foi lido nem gravado. Nunca copie o ref do `seed.env` para o `--projeto` |
| "Seed recusado: ... vem do shell e não está em nenhum arquivo" ou "NODE_OPTIONS" (1) | O `seed.env` esqueceu a variável e o terminal a completaria, ou o arquivo veio por `NODE_OPTIONS` (0.19.2) | Ponha a variável no `seed.env` e rode com `env -i`, o arquivo na linha de comando |
| "Seed recusado: PG...: o postgres.js a usaria para montar a conexão por fora da URL" (1) | Uma `PG*` no terminal ou no próprio `seed.env` (seção 18, R0204-01) | Tire a variável do terminal e do arquivo e ponha a parte que ela completaria na própria URL |
| "Seed recusado: POSTGRES_URL_NON_POOLING: a URL precisa trazer host, porta, usuário e banco", "só aceita o parâmetro sslmode", "mais de um host" ou "host IPv6 literal" (1) | URL incompleta, com parâmetro na query fora de `sslmode` (como `options`), com vírgula no host ou com `[::1]` (seção 18) | Copie de novo a URL completa do painel (com a porta), sem parâmetro além de `sslmode`; no banco local, `localhost` ou `127.0.0.1` |
| "Seed recusado: POSTGRES_URL_NON_POOLING: o postgres.js montaria uma conexão diferente da URL" (1) | O postgres.js completaria a conexão com algo fora da URL: uma `PG*` que só ele vê, um parâmetro que ele mandaria ao servidor ou uma opção a mais (seções 18 e 19) | Rode com `env -i`, sem `PG*`, com a URL completa |
| "Seed recusado: POSTGRES_URL_NON_POOLING: a URL precisa de sslmode=verify-full" ou "sslmode repetido" (1) | Fora do banco local, a URL veio sem `sslmode` ou com `require`, `prefer`, `allow`, `disable` ou `verify-ca` (seção 19, R0205-01) | Troque no `seed.env` por `sslmode=verify-full`; sem TLS, só no banco local |
| "Seed recusado: --ca-postgres: ..." ou "--ca-postgres só vale com sslmode=verify-full" (1) | O arquivo da CA não existe, não tem certificado PEM, tem certificado inválido, que não é de CA ou fora do prazo, veio repetido, ou a URL é sem TLS (seção 19) | Baixe de novo a CA do painel (Database Settings, SSL Configuration), nunca o certificado do servidor |
| "Seed recusado: POSTGRES_URL_NON_POOLING: host local com ponto final" (1) | A URL do banco local escreve `localhost.` ou `127.0.0.1.` sem TLS; o nome iria ao DNS (seção 20, R0207-01) | Escreva `127.0.0.1` sem o ponto (no túnel SSH, sempre `127.0.0.1`) |
| "Seed recusado: flags do Node fora da lista permitida: ..." (1) | O comando trouxe outra flag do `node` além de `--env-file` e `--env-file-if-exists`, copiada de outra instalação ou de um apelido do shell (seção 20, R0207-03), ou, desde a seção 21, `--env-file` sem o arquivo logo depois ("--env-file seguido de ...") | Rode o comando do runbook como está, com `env -i`; se a flag era `--tls-keylog`, apague o arquivo que ela gravou |
| "Seed recusado: NODE_...: variável do Node que muda o TLS, carrega código ou muda a rede" (1) | Uma variável da lista da seção 19 no terminal ou no `seed.env` (R0205-02) | Tire do arquivo e rode com `env -i`; com `NODE_OPTIONS` no arquivo, o código dele já rodou: confira o que ele carregava |
| "Seed falhou (SELF_SIGNED_CERT_IN_CHAIN)", "(DEPTH_ZERO_SELF_SIGNED_CERT)", "(UNABLE_TO_VERIFY_LEAF_SIGNATURE)", "(UNABLE_TO_GET_ISSUER_CERT_LOCALLY)" ou "(ERR_TLS_CERT_ALTNAME_INVALID)" (1) | O certificado do servidor não foi conferido pela CA que o script conhece, ou o nome não bate com o host (seção 19); nada foi enviado ao servidor além do pedido de TLS | Baixe a CA do painel e passe `--ca-postgres`; se já passou, confira o host contra o inventário: pode ser outro servidor no meio da rede. Nunca desligue a verificação |
| "Seed recusado: POSTGRES_URL_NON_POOLING está fora das formas do Supabase", "--postgres não é o host", "usa o pooler compartilhado do Supabase" ou "NEXT_PUBLIC_SUPABASE_URL e POSTGRES_URL_NON_POOLING são de projetos diferentes do Supabase (ref diferente)" (1) | A URL do Postgres não traz o ref do projeto e faltou o `--postgres`, ou o host confirmado não é o da URL, ou é o pooler (que o `--postgres` não confirma; o ref sai do usuário `<papel>.<ref>`), ou o ref dela é de outro projeto (seções 17 e 18, R0020-18, R0204-01) | Confira o `seed.env` contra o inventário; nada foi lido nem gravado. O `--postgres` vem do inventário, com a porta, nunca copiado do `seed.env`. No pooler, use o usuário `postgres.<ref>` ou a conexão direta `db.<ref>.supabase.co` |
| "A conexão do dono ... não em READ COMMITTED" (1) | O `default_transaction_isolation` do papel ou do banco não é `read committed`, e o banco recusaria o perfil depois de o Auth criar a conta (0.19.2, R0020-13) | Nada alterado. Com `psql` na conexão do dono: `show default_transaction_isolation;`, e `alter role <papel> reset default_transaction_isolation;` ou `alter database postgres reset default_transaction_isolation;` (o que estiver mudado). Rode de novo |
| "Falhou (25000): a transação do banco não está em READ COMMITTED" (1) | O isolamento mudou entre a conferência e o perfil | Corrija como na linha acima e rode de novo: a conta marcada como do seed é retomada |
| "Falhou ao marcar a conta como do seed" ou "Falhou (42501) ... ficou órfã" (1) | O Auth criou a conta e a marca ou o perfil não foi gravado (no 42501, outro seed ou outro administrador chegou antes) | "Conta órfã no Auth", abaixo |
| "Falhou ao gravar o arquivo do link ... depois de gravar o perfil" (1) | O perfil existe, o link não foi entregue (disco cheio, por exemplo) | Rode de novo com `--reenviar-convite` e um arquivo novo |
| "Falhou no Auth (conta_diferente)" (1) | Na retomada ou no reenvio, o Auth devolveu outra conta com o mesmo e-mail (0.19.1, R0020-09) | Nada gravado; confira no painel do Auth as contas com o e-mail de `ADMIN_EMAIL` e apague a que não for a do seed |
| "Estado do banco num formato inesperado" ou "sem a linha da instalação" (1) | Migrações faltando | Passo 2 |
| Código curto (1) | Falha do Auth ou do banco; o arquivo do link foi apagado | RB-14 para o Auth; rode de novo depois de corrigir (a retomada cobre a conta já criada e marcada) |

A barreira mora no banco: `privado.provisionar_primeiro_administrador` recusa conta que o seed não criou, perfil existente, outro administrador ativo, bootstrap concluído e transação fora de READ COMMITTED (0.19.1) também para quem chama a função à mão com a conexão do dono. A conta "criada pelo seed" é a que tem a marca que só o servidor grava (`app_metadata.feedsm_origem = 'seed'`, pelo `updateUserById` logo depois do `generateLink`), foi convidada (`invited_at`), nunca entrou e não tem senha; o metadado de usuário não decide nada, porque a pessoa o grava pelo cadastro aberto (0.19.1, R0020-01). O `generateLink` não mandar e-mail está conferido só na referência da API e está **a verificar** num projeto, junto com o `invited_at` preenchido pelo convite, a marca em `raw_app_meta_data` (se o Auth junta a chave às de `provider`) e a senha vazia da convidada (PEND-235 proposta).

### Conta órfã no Auth

Uma conta do Auth com o e-mail de `ADMIN_EMAIL` e sem perfil, que o seed não retoma: criada à mão ou pelo cadastro aberto, ou criada pelo seed numa tentativa que falhou entre o `generateLink` e a marca, ou que perdeu a corrida para outro seed. Ela não tem perfil, então o `on delete restrict` de `perfis` não a segura.

1. No painel do Supabase da instalação (Authentication, Users), procurar o e-mail de `ADMIN_EMAIL` e conferir que a conta não tem perfil: com `psql` na conexão do dono, `select count(*) from public.perfis where id = '<uuid da conta>';` devolve 0.
2. Se a conta nunca entrou ("Last signed in" vazio), apagá-la no painel. Se entrou, trate como incidente (alguém usou o cadastro aberto com o e-mail da administradora): RB-09 antes de seguir, e confira que o cadastro aberto está desligado (passo 4).
3. Rodar o seed de novo (passo 8.3), com um arquivo novo.

### Link perdido ou vazado

Link perdido é tratado como vazado até prova em contrário (0.19.1, R0020-05). O link é a chave da conta de administrador até a pessoa definir a senha, e o reenvio não o revoga de forma conferível: o token do convite e o da recuperação são guardados separados no Auth, e o de convite pode continuar valendo até a pessoa usar o novo (**a verificar**, PEND-235). Quem usar primeiro fica com a conta.

1. Conferir se o primeiro acesso já foi usado, com `psql` na conexão do dono:

```sql
select p.troca_de_senha_pendente, p.ativo
from public.perfis p
join public.papeis_usuario pu on pu.usuario_id = p.id and pu.papel = 'administrador'
where p.origem = 'seed';

select criado_em, acao from public.auditoria
where acao = 'politica_aceita' order by criado_em desc limit 5;
```

2. Ainda pendente (`troca_de_senha_pendente = true`, nenhum `politica_aceita`): combinar com a pessoa um horário, rodar o passo 8 com `--reenviar-convite` e um arquivo novo, entregar e pedir que ela use o link na hora, até criar a senha e cadastrar o segundo fator.
3. Logo depois, confirmar com a pessoa, pelo contato combinado, que ela entra com a senha que criou e com o código do aplicativo dela, e que a trilha tem um único `politica_aceita`, no horário em que ela usou o link.
4. Já usado por outra pessoa (a troca não está mais pendente e a administradora não criou a senha, ou há um `politica_aceita` que ela não reconhece): administrador comprometido, RB-09, antes de qualquer outro passo.
5. **A verificar** num projeto (PEND-235): se o link de `recovery` usado invalida o de `invite` da mesma conta; se banir a conta pelo Auth Admin (`ban_duration`) impede a troca do link no `/confirmar-acesso`. Enquanto não for conferido, o caminho é o dos itens 2 e 3, com o menor intervalo possível.

### Instalação sem administrador ativo

Depois do bootstrap, a instalação nunca deveria ficar sem administrador ativo: o gatilho do último administrador recusa a remoção do último (23514), e, desde a emenda da PEND-358 (spec 0021, migrações `20261225100000` a `20261225100300`), as remoções passam em série pela trava dos administradores (`pg_advisory_xact_lock(21212, 1)`). Antes dela, duas chamadas paralelas podiam tirar os dois últimos (R0212-01). O seed não serve aqui (`privado.provisionar_primeiro_administrador` recusa depois do bootstrap), e o desbloqueio do segundo fator pelo operador (RB-15) não dá papel. O caminho é do dono do banco, com chamado aberto:

1. Confirmar, pelo contato técnico do cliente (nunca só pelo pedido de quem quer o papel), quem volta a administrar. Se a perda veio de uma conta comprometida, RB-09 antes de qualquer passo.
2. Com `psql` na conexão do dono das migrações (`POSTGRES_URL_NON_POOLING`, lida de arquivo fora do Git, como no seed), numa transação em READ COMMITTED (o padrão; o gatilho recusa outro nível com 25000):

```sql
begin;
-- A trava dos administradores: nenhuma RPC tira nem conta administrador enquanto ela vale.
select pg_advisory_xact_lock(21212, 1);
-- Precisa dar 0; se der mais, pare: a instalação tem administrador, e o caminho é a tela.
select privado.administradores_ativos();
-- A pessoa confirmada no passo 1.
select p.id, p.ativo, p.anonimizado_em, p.troca_de_senha_pendente,
       exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p.id and pu.papel = 'administrador') as administradora
from public.perfis p where p.email = '<e-mail confirmado>';
```

3. Conforme a linha:
   - ativa e sem o papel: `insert into public.papeis_usuario (usuario_id, papel) values ('<uuid>', 'administrador') on conflict do nothing;`
   - com o papel e desativada (nunca anonimizada; perfil anonimizado não volta): `update public.perfis set ativo = true, desativado_em = null where id = '<uuid>' and anonimizado_em is null;`, `select privado.cortar_sessoes('<uuid>');` e `insert into public.pendencias_contas (tipo, usuario_id) values ('desbanir', '<uuid>');` (o mesmo que `reativar_usuario` faz; o tique tira o banimento no Auth).
4. Conferir e confirmar:

```sql
select privado.administradores_ativos();  -- precisa dar 1
commit;
```

Dois casos param no passo 2 (PEND-364):

- **Nenhuma pessoa elegível** (o contato técnico não confirma ninguém com perfil não anonimizado): pare e faça `rollback`. Não crie perfil nem conta à mão: o perfil nasce do convite, e o seed recusa depois do bootstrap. Ainda não há procedimento para esse caso (PEND-364): registre no chamado e escale ao responsável técnico da instalação.
- **A pessoa confirmada ainda não aceitou o convite** (`troca_de_senha_pendente` verdadeiro): dar o papel não basta, porque ela só define a senha por `/aceitar-convite`, e o reenvio do convite é ação da administração. Escolha outra pessoa; se for a única, trate como "nenhuma pessoa elegível".

5. Registrar no chamado quem confirmou a pessoa, a hora e o resultado. A trilha de `papeis_usuario` e de `perfis` grava a mudança como sistema (o gatilho de auditoria, com `auth.uid()` nulo na conexão do dono). A pessoa entra com a senha e o segundo fator dela; sem fator confirmado, o cadastro vem antes de qualquer ação privilegiada, e as ações que concedem ou tomam conta privilegiada esperam 24 horas depois do cadastro (spec 0021, R0021-18). Logo depois, ela dá o papel a um segundo administrador (RN-548).

## 9. Entrega do link e primeiro acesso

1. O arquivo `link-primeiro-acesso.txt` tem modo 0600 e o link de uso único `<site>/confirmar-acesso?token_hash=...&type=invite` (ou `recovery`). Ele é a chave da conta de administrador até a pessoa definir a senha.
2. Entregar o link à pessoa de `ADMIN_EMAIL` por canal seguro, combinado com ela (mensagem cifrada ou o gerenciador de senhas da empresa); nunca por e-mail sem cifra, chat aberto ou ticket.
3. Apagar o arquivo do link (`rm`) assim que a entrega for confirmada. O `seed.env` e o `conferir.env` ficam até o item 6 (um reenvio volta ao passo 8).
4. A pessoa abre o link, clica em "Continuar" (`/confirmar-acesso`), aceita a política, cria a senha na TELA-006 (`/aceitar-convite`) e cadastra o segundo fator. A conclusão grava `instalacao.bootstrap_concluido_em` (só a conta `seed` conclui, 0.18.2).
5. Até existir o segundo administrador, só a primeira administradora libera o segundo fator dos outros, e ninguém na instalação libera o dela: se ela ficar bloqueada no segundo fator (teto do dia), siga o RB-15, "Quando a pessoa bloqueada é o único administrador ativo" (esperar a janela de 24 horas, ou o desbloqueio pelo operador com `privado.desbloquear_segundo_fator_pelo_operador` e trilha, PEND-150). Por isso o segundo administrador vem logo depois do primeiro acesso (RN-548). Desde a 0.20.0 (spec 0021, R0021-18), a primeira administradora só dá papel de administrador ou auditor, convida com ele, desativa, reativa, redefine o segundo fator ou desbloqueia alguém 24 horas depois de confirmar o cadastro do segundo fator (a última mudança no conjunto de fatores), e não há caminho do operador para encurtar esse prazo: o convite do segundo administrador fica para o dia seguinte ao primeiro acesso.
6. No mesmo dia, conferir com o `conferir.env` desta instalação (nunca `npm run instalacao:conferir`, que lê o `.env.local` do repositório):

```bash
env -i PATH="$PATH" HOME="$HOME" node --env-file=$HOME/feedsm-provisionamento/<slug>/conferir.env \
  scripts/provisionar/conferir-instalacao.ts --projeto <ref do inventário> [--postgres <host:porta do inventário>] \
  [--ca-postgres $HOME/feedsm-provisionamento/<slug>/supabase-ca.crt]
```

   Com o papel do app sujeito à RLS, as duas rodadas do passo 7 (`--papel app` e `--papel dono`, seção 18). A saída precisa ser 0 (nas duas, quando são duas), com "primeiro acesso concluído", e o checklist de go-live não pode mostrar mais o bootstrap aberto. Se o link venceu, volte ao passo 8 com `--reenviar-convite`; se foi perdido, "Link perdido ou vazado" no passo 8.
7. Só então apagar o `seed.env`, o `conferir.env` e, se existir, o `conferir-dono.env` (`rm`). O arquivo da CA (`supabase-ca.crt`) não é segredo e pode ficar para a conferência do go-live (passo 10.2).

## 10. Go-live

1. Dados de referência: já vêm nas migrações (`--referencia` só avisa). Feriados locais, SLA e catálogo ficam com o administrador (provisionamento-por-empresa.md, seção 8).
2. No dia do go-live, a conferência do passo 7 de novo, com o `conferir.env` da instalação, `env -i`, o `--projeto` do inventário e o `--ca-postgres`, quando a CA do projeto não é pública (seção 19; um `conferir.env` recriado se o do passo 9 já foi apagado): a saída precisa ser 0, com o item da leitura sem RLS "[ok]" (ou, com o papel do app sujeito à RLS, as duas rodadas do passo 7, `--papel app` com o `conferir.env` e `--papel dono` com o `conferir-dono.env`, as duas com saída 0 e o papel conectado de cada uma anotado e conferido pelo inventário; seção 18, R0204-04), e cada item "a verificar" conferido à mão como diz o passo 7 (GL-31, PEND-240, PEND-290). O item não está no checklist do banco: o código 0.19.1 lê os itens por esquema estrito, e o administrador da empresa não roda o script (spec 0020, seção 16).
3. Ligar a verificação em duas etapas dos administradores em `/administracao/autenticacao` (spec 0033): quem liga precisa de um fator confirmado há 24 horas, por isso os administradores cadastram o segundo fator um dia antes do go-live.
4. O administrador percorre o checklist de go-live (`/administracao/checklist-de-go-live`, spec 0013) e o operador marca a seção 15 de provisionamento-por-empresa.md, inclusive GL-09, GL-14, GL-29, GL-30 e GL-31.
5. Registrar no inventário a data do go-live, a versão e quem fez cada passo.

## 11. Pendências deste runbook

| Pendência | O que falta |
| --- | --- |
| PEND-060 | Comportamento real do Auth (reenvio, `email_exists`, gatilho em `auth.users`) |
| PEND-203 | Modelos de e-mail com `token_hash` conferidos num projeto |
| PEND-235 (proposta) | `generateLink` sem e-mail, `invited_at` do convite, marca do seed em `raw_app_meta_data`, senha vazia, `recovery` de conta não confirmada (e se ele invalida o `invite`), formas do host e do usuário do Postgres com o ref, `schema_migrations` e grants num projeto |
| PEND-236 (proposta) | Recuperação de emergência (`--recuperar-acesso`, RN-549) |
| PEND-238 (proposta) | Conferir a configuração do Auth sem passo manual |
| PEND-239 (proposta) | Validade do link do primeiro acesso |
| PEND-150 | Fechamento proposto: o caminho do único administrador bloqueado no segundo fator (RB-15, migração 20261219100100) |
| PEND-240 | Fechamento proposto pela 0.19.2: GL-31 e o passo 10.2 (a conferência do provisionamento no dia do go-live), fora do checklist do banco |
| PEND-253 | Descartar a conta `seed` pendente por função do operador: proposta na seção 17 da spec 0020, sem comando ainda; até lá, "Link perdido ou vazado" e "Conta órfã no Auth" |
| PEND-262, PEND-290 | Fechamento proposto pela seção 17 da spec 0020: a conferência recusa o papel sujeito à RLS e o GL-31 aponta só o arquivo da instalação |
| PEND-267 | Node do build da Vercel com `engine-strict` (`docs/manutencao.md`, dívida técnica) |
| PEND-286, PEND-287 | Fechamento proposto pela seção 17 da spec 0020: `--projeto` e `--postgres` amarram a URL do Postgres, nos dois scripts; `PG*` do terminal recusadas |
| PEND-333, PEND-334, PEND-336, PEND-339 | Fechamento proposto pela seção 18 da spec 0020: URL do Postgres completa e só com `sslmode`, nenhuma `PG*` (terminal ou arquivo), portão sobre a conexão do postgres.js, ref do usuário só no pooler, `--postgres` recusado no pooler, multi-host e IPv6 literal recusados, `--papel app` e `--papel dono` com as duas saídas 0 no GL-31 |
| PEND-346, PEND-347, PEND-348 | Fechamento proposto pela seção 20 da spec 0020: sem TLS, só o host exato `localhost` ou `127.0.0.1` (o ponto final recusado; no túnel, `127.0.0.1`); o cliente julgado congelado e nenhuma flag do `node` além de `--env-file` e `--env-file-if-exists`; a CA de `--ca-postgres` lida por descritor; os testes com `openssl` com configuração própria e o nome errado no certificado provado |
| PEND-350, PEND-351 | Fechamento proposto pela seção 21 da spec 0020: o SNI e o nome do certificado provados com um host por nome; as opções do postgres.js com protótipo nulo e o julgamento sem `socket` e com `debug` falso; a fonte dos dois scripts sem os módulos da rede; `--env-file` seguido de flag recusado; `O_NOCTTY` na leitura da CA. Nada muda no comando do runbook |
| PEND-341, PEND-342, PEND-343, PEND-344, PEND-345 | Fechamento proposto pela seção 19 da spec 0020: `sslmode=verify-full` fora do banco local e `--ca-postgres` conferido; variáveis do Node que mudam o TLS, carregam código ou mudam a rede recusadas; `--papel app` com papel sem RLS reprova e `--papel` repetido é recusado; uma função só abre a conexão; rótulo vazio no host, conflito de ref em maiúsculas, versão do Node exata e a CI com a 24 corrente e a 26. A cadeia do certificado do Postgres direto e do pooler continua **a verificar** num projeto (PEND-235) |
