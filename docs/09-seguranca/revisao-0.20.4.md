# Revisão de segurança da 0.20.4

Revisor: agente de segurança do squad, sem participação na escrita da 0.20.4 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base: `git diff 119cd8c 8bfd8bb`. É a seção 17 de `specs/0020-provisionamento-e-primeiro-administrador.md`. O diff traz o portão do projeto comum aos dois scripts (`portaoDoProjeto`, `--projeto` e `--postgres`) e a recusa das `PG*` do postgres.js (`VARIAVEIS_DO_POSTGRES_JS`). Traz também a conferência que não lê as tabelas sob RLS (`row_security_active` pelo OID), a PRV11 sem `pg_sleep`, as PRV12a a PRV12c e a Prova 69, o `engines` `^22.18.0 || >=24.2.0`, o job "Node mínimo (22.18.0)" e o runbook. Pendências tratadas: PEND-262, 264, 265 e 286 a 290. Achados de origem: R0020-18 a R0020-22 em `docs/09-seguranca/revisao-spec-0020.md`.

Nada rodou contra Supabase ou Vercel reais. O banco rodou no Postgres 16 local do ensaio e num cluster descartável para a semântica de `row_security_active`. O comportamento do Supavisor citado abaixo vem só do conhecimento do revisor e está marcado **a verificar** (R4).

## 1. Veredito

**Aprovada com ressalvas: nenhum achado alto, um médio e cinco baixos.** As correções pedidas estão lá e funcionam no caso comum. Os pontos abaixo foram conferidos.

- **Portão do projeto.** Recusa `--projeto` ausente ou errado e recusa ref diferente entre as duas URLs. Fora das formas do Supabase, só passa com o `--postgres` certo. Nenhuma recusa mostra o valor esperado nem um segredo.
- **Lista das `PG*`.** Bate com o que o postgres.js 3.4.10 instalado lê. O teste que a compara pega a remoção de um nome.
- **Conferência sob RLS.** Não dá mais "ainda não criado" falso. A semântica de `row_security_active` foi conferida num Postgres de verdade: dono sem FORCE, BYPASSRLS e superusuário dão falso; papel comum e dono com FORCE dão verdadeiro; e funciona sem USAGE no schema.
- **PRV11 e PRV12c.** A PRV11 não trava o ensaio. A PRV12c, sozinha, pega um grant novo a `anon`.

As ressalvas são furos residuais do mesmo tipo da R0020-18 (erro do operador, não ataque de fora) e lacunas de prova:

- **R0204-01 (média).** O portão confere a URL, mas o postgres.js monta a conexão com mais coisas. `PGUSER`, `PGPORT` ou `PGSSL` dentro do próprio arquivo, o parâmetro `options` da URL e o usuário do sistema operacional completam a conexão sem passar pelo portão. Com a URL sem usuário apontando para o pooler, `--postgres` confirma um host que não identifica o projeto.
- **R0204-02 (baixa).** O ref no usuário (`<papel>.<ref>`) vale com qualquer host. o usuário `postgres.refa` com o host `evil.invalid` e o multi-host `db.refb.supabase.co,x.invalid` saem "mesmo projeto (ref conferido)".
- **R0204-03 (baixa).** A leitura sob RLS só é provada por texto: trocar `bool_or` por `bool_and` na consulta passa em todos os testes.
- **R0204-04 (baixa).** Com o papel do app sujeito à RLS, a rodada do app sempre sai com 1, e nenhuma saída 0 confere os grants do app.
- **R0204-05 (baixa).** A lista fechada da PRV12c não cobre `authenticated`. Um `grant execute on function privado.cortar_sessoes(uuid) to authenticated` passa no ensaio inteiro (2459 de 2459).
- **R0204-06 (baixa).** A PRV11a aceita qualquer espera de trava, não necessariamente a da conexão 1.

Há também três informativos (R0204-07 a R0204-09).

**Portão de release.** A 0.20.4 pode seguir ao portão. Corrija R0204-01 e R0204-02 antes do primeiro provisionamento de cliente, porque o portão é o item que separa o operador do projeto errado e hoje tem as duas saídas acima. O portão continua dependendo da PEND-235 (as formas de URL num projeto real) e do revisor humano (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 1 |
| Baixa | 5 |
| Informativa | 3 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` | sem erro, 0 vulnerabilidades |
| `npm run lint`, `npm run typecheck` | saída 0 |
| `npm test` | 92 arquivos, 1802 testes, saída 0 |
| `npm run scan` | os quatro scanners limpos, saída 0 |
| `npm run db:ensaio` | `TOTAL=2459 PASSOU=2459 FALHOU=0`, saída 0 |
| `npm run db:ensaio:regressao` (completo) | ver a seção 6 |
| Engines das dependências (`package-lock.json` contra 22.18.0 e 24.2.0) | só `@img/sharp-win32-ia32`, opcional e de outra plataforma, fica fora; o `npm ci` no piso não é barrado por dependência |
| `postgres(url).options` do postgres.js instalado contra `portaoDoProjeto`, `conferirEntrada` e `conferirAmbiente` (seção 3) | quatro casos em que o portão aprova e o postgres.js conecta a outro lugar ou com outro usuário |
| `row_security_active` num cluster descartável (dono, dono com FORCE, papel comum, BYPASSRLS, superusuário, papel sem USAGE no schema) | a semântica que a conferência supõe está certa |
| `node --env-file=a --env-file=b` com a mesma chave nos dois, na ordem inversa, com a chave repetida no mesmo arquivo e com `export` | o Node e `divergenciasDoAmbiente` (Object.assign na ordem de `execArgv`) concordam em todos: o último vence |

## 3. Portão do projeto e `PG*` (perguntas 1 e 2)

### 3.1 O que está certo

- **Recusas sem eco.** Sem `--projeto`, com `--projeto` diferente, com ref diferente e com `--postgres` diferente, a mensagem traz só o nome da variável e do arquivo. O teste confere que a porta esperada (`6000`) não aparece. Nenhuma mensagem traz host, usuário ou senha.
- **Maiúsculas.** O WHATWG URL não põe em minúsculas o host de esquema não especial (`postgresql:`). `DB.REFB.SUPABASE.CO` não casa com a forma `db.<ref>.supabase.co` e cai no `--postgres`. Lá, `hostDoPostgres` põe em minúsculas, e o `db.refa.supabase.co:5432` do inventário não confirma o `db.refb...`. Falha fechado.
- **IPv6.** `[::1]:5432` passa pelo `--postgres` como `[::1]:5432`. O postgres.js 3.4.10 lê esse host como `[` (o `split(':')` corta o literal), e a conexão falha. Falha fechado, mas a forma não funciona (R0204-08).
- **`NODE_OPTIONS`.** `--env-file` ali é recusado pelo script, e o Node 22.23.5 já o recusa antes.
- **Arquivo duplicado.** Os dois leem na mesma ordem, e o último vence (seção 2).
- **Lista das `PG*`.** Ela é exatamente a união de `env.PG...` e de `'PG' + chave` das opções padrão de `node_modules/postgres/src/index.js`. O teste deriva as duas partes do arquivo instalado e exige mais de cinco opções padrão, então não passa no vazio. Tirar `PGSSL` da lista derruba o teste (sabotagem B). O teste não vê leitura do ambiente por outro padrão (`process.env['X']`, desestruturação) nem as variáveis do usuário do sistema operacional (`USERNAME`, `USER`, `LOGNAME`, lidas por `osUsername()` quando nem a URL nem `PGUSER` trazem o usuário), que entram na R0204-01.

### 3.2 R0204-01 (média): o portão confere a URL, não a conexão que o postgres.js monta

**Onde.** `scripts/provisionar/ambiente.ts` (`portaoDoProjeto`, `refDoPostgres`, `hostDoPostgres`, `divergenciasDoAmbiente`); `scripts/seed.ts:418`; `scripts/provisionar/conferir-instalacao.ts:350`; `node_modules/postgres/src/index.js:438-471`.

**O furo.** A recusa das `PG*` (R0020-19) só vale para a variável que vem do terminal. A que está no próprio `seed.env` ou `conferir.env` é aceita, porque "com arquivo, tudo vem do arquivo". Mas o portão só olha a URL. O postgres.js usa a `PG*` do arquivo para completar a URL, e o portão nunca a vê. O mesmo vale para o parâmetro `options` da URL, que o postgres.js manda como parâmetro de inicialização, e para o usuário do sistema operacional, quando a URL não tem usuário.

O caso que importa é o pooler do Supabase. O host do pooler (`aws-0-<região>.pooler.supabase.com`) é, até onde o revisor sabe, comum a todos os projetos da região, e o projeto sai do usuário `postgres.<ref>` (**a verificar**, PEND-235). Com a URL sem usuário, `refDoPostgres` dá null, e o portão pede `--postgres`. O operador confirma o host do pooler pelo inventário, e esse host é o mesmo de qualquer outra instalação da região. A confirmação não amarra nada.

**Cenário (executado com `conferirEntrada` e `conferirAmbiente`, sem conexão).**

| `seed.env` / `conferir.env` | Argumentos | Portão | Conexão do postgres.js |
| --- | --- | --- | --- |
| URL `postgresql://<pooler>:6543/postgres`, `PGUSER=postgres.refb` e `PGPASSWORD` no arquivo | `--projeto refa --postgres <pooler>:6543` | ok, `host_confirmado` (seed e conferência) | usuário `postgres.refb`: projeto B |
| URL com usuário `postgres` e `?options=reference%3Drefb` no pooler | idem | ok, `host_confirmado` | `connection.options = 'reference=refb'`; se o Supavisor escolhe o projeto por ele, projeto B (**a verificar**) |
| URL `db.refa.supabase.co` sem porta, `PGPORT=6000` no arquivo | `--projeto refa` | ok, `mesmo` | porta 6000 |
| URL certa, `PGSSL=disable` no arquivo | `--projeto refa` | ok, `mesmo` | TLS decidido pelo arquivo, não pela URL |

O runbook diz que "a URL do Postgres no arquivo traz sempre host, porta, usuário e banco", mas o código não exige. A segunda correção que a R0020-19 propunha ("exigir no esquema que a URL traga host, porta, banco e usuário") não foi feita. A linha "host confirmado por --postgres" ainda dá ao operador uma garantia que, no pooler, não existe.

**Correção proposta (PEND nova, proposta).**

1. No esquema dos dois scripts, exigir que a URL do Postgres traga host, porta, usuário e banco explícitos, e recusar `options` e `host` na query string.
2. Recusar qualquer variável de `VARIAVEIS_DO_POSTGRES_JS` presente no processo, venha do arquivo ou do terminal: com a URL completa, nenhuma delas é necessária. `PGSSL` e afins mudam a conexão em silêncio.
3. Passar ao portão o que o postgres.js vai usar de fato, e não a URL crua: `postgres(url).options` (host, porta, usuário, banco) sem conectar, ou a mesma leitura reimplementada e testada contra ele.
4. Não aceitar `--postgres` para host de pooler compartilhado (`*.pooler.supabase.com`): ali só o ref no usuário amarra.

Teste: um caso por linha da tabela acima, em `tests/unit/seed.test.ts` e `tests/unit/provisionamento.test.ts`.

### 3.3 R0204-02 (baixa): o ref do usuário vale com qualquer host

**Onde.** `refDoPostgres` em `scripts/provisionar/ambiente.ts`.

**O furo.** A forma `<papel>.<ref>` do usuário é aceita sem olhar o host. Só a forma do host direto é ancorada. Executado com `conferirEntrada` e `conferirAmbiente`:

- `postgresql://postgres.refa:<senha>@evil.invalid:5432/postgres` com `--projeto refa` dá ok, "mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (ref conferido)". O postgres.js conecta em `evil.invalid`.
- `postgresql://postgres.refa:<senha>@db.refb.supabase.co,x.invalid/postgres` dá ok, "mesmo". O WHATWG URL lê o host como o texto inteiro, que não casa com a forma direta, e o ref sai do usuário. O postgres.js separa os hosts e tenta `db.refb.supabase.co` primeiro.

No Supabase de verdade, o segundo caso tende a falhar na autenticação: o banco direto de B não conhece `postgres.refa` (**a verificar**). O primeiro manda a senha do dono do projeto A a um host que o inventário não conhece, e o terminal diz "ref conferido". Pelo modelo da R0020-18 (arquivo de outra instalação, host de laboratório, URL montada à mão), a chance é pequena. Mas a mensagem afirma uma conferência que não houve.

**Correção proposta.** Aceitar o ref do usuário só com host na forma do pooler (`^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$`, forma **a verificar** na PEND-235). Recusar host com vírgula (multi-host), porque o postgres.js e o WHATWG URL o leem de jeitos diferentes. Com o host fora das duas formas, cair no `--postgres`, que já está certo para host próprio. Testes: os dois casos acima.

### 3.4 R0204-07 (informativa): R13, texto do runbook e ramo morto

- `docs/provisionamento.md:145` cita uma recusa "não é do projeto de --projeto", que não existe no código. A mensagem real é "NEXT_PUBLIC_SUPABASE_URL e POSTGRES_URL_NON_POOLING são de projetos diferentes do Supabase (ref diferente)", que a linha 142 já cobre. Trocar o texto citado.
- Com o portão recusando antes, `linhaDoPostgres('diferente', ...)` não tem mais chamador que chegue lá. Em `scripts/seed.ts:147`, o `'a_verificar'` é só o valor inicial de um caminho que termina em recusa. Os dois ramos e o texto "a verificar ... fora do formato do Supabase" podem sair, ou o tipo pode ficar só com `mesmo | host_confirmado`, para ninguém voltar a aceitar "a verificar".

## 4. Conferência sob RLS (pergunta 3)

**Cobertura.** As tabelas lidas por `SELECT` são três: `instalacao`, `perfis` e `papeis_usuario`, todas no teste de `row_security_active`. As outras leituras são catálogo (`pg_namespace`, `pg_proc`, `pg_class`, `pg_roles`, `pg_extension`), sem RLS. Fora elas, só `supabase_migrations.schema_migrations`: sob RLS, ela sairia vazia, `ultima` seria null, e o item reprovaria com "ausente". Falha, nunca "ok". Não achei tabela lida fora do teste nem caminho que dê "ok" enganoso com o código atual.

### R0204-03 (baixa): a leitura sob RLS só é provada por texto

**Onde.** `tests/unit/provisionamento.test.ts:114-119` (CT-H12) e `scripts/provisionar/conferir-instalacao.ts:169-176`.

**O furo.** O teste usa um executor falso e confere que a consulta contém `row_security_active(c.oid)`. Nenhum teste roda a consulta num Postgres. Na sabotagem C1, troquei `bool_or` por `bool_and`, e todos os testes passaram. Com `bool_and`, basta uma das três tabelas sem RLS para o papel (FORCE em uma só, ou dono diferente numa delas) para o papel parecer livre. A tabela sujeita sairia vazia, e voltariam os "linha ausente" e "ainda não criado" falsos da PEND-262. Hoje nenhuma migração usa FORCE, então o caso não acontece. A prova é que é fraca.

**Correção proposta.** Rodar a consulta de `lerFatos` no ensaio (por exemplo em `qa/banco/provisionamento.sql`), como o dono, como `authenticated` e como um papel com BYPASSRLS, com uma das três tabelas em FORCE numa transação desfeita depois. Ou, no mínimo, conferir no unitário o agregado (`bool_or(pg_catalog.row_security_active(c.oid))`) e não só a chamada.

### R0204-04 (baixa): com o papel do app sob RLS, nenhuma saída 0 confere os grants do app

**Onde.** `avaliar` em `scripts/provisionar/conferir-instalacao.ts`; passo 7 de `docs/provisionamento.md`; GL-31.

**O furo.** O item "Leitura ... sem RLS" é `ok: false` quando o papel está sujeito à RLS, e os dois itens que dependem dele também. No Supabase, o papel do app que não é dono das tabelas sempre estará sujeito à RLS. A rodada com a `POSTGRES_URL` do app sai então sempre com 1, e o operador precisa ler a lista e decidir que "a falha esperada" é só essa. A rodada do dono sai com 0, mas confere os grants do dono, que tem tudo. O GL-31 bloqueante passa a depender de o operador separar à mão as falhas esperadas das outras, e uma falha real de grant do app pode passar junto. Hoje a `POSTGRES_URL` do projeto parece ser a do dono (**a verificar**, PEND-235), e aí uma rodada só resolve.

**Correção proposta.** Um modo explícito: `--papel app` (itens das tabelas `null`, "a verificar pela rodada do dono", sem contar para a saída) e `--papel dono` (o item da RLS exigido). O GL-31 pede as duas com saída 0. Sem o modo, manter o comportamento atual.

## 5. Ensaio do banco (pergunta 4)

### 5.1 PRV11 sem `pg_sleep`

O laço não trava o ensaio. Ele tem um teto de 5 s, sai assim que `dblink_is_busy` diz que a conexão 2 terminou, e a 2 tem `lock_timeout` de 10 s. Depois do laço, a 1 faz o commit de qualquer jeito. `pg_stat_clear_snapshot()` a cada volta está certo: sem ele, a leitura de `pg_stat_activity` fica fixa na transação. A Prova 49 (sem o `for update`) precisa ver a PRV11a cair, e a regressão confere (seção 6).

### R0204-06 (baixa): a espera vista pode ser outra

**Onde.** `pg_temp.esperou_trava` em `qa/banco/provisionamento.sql`.

**O furo.** O laço aceita qualquer `wait_event_type = 'Lock'` do pid da 2. Ele não confere que quem bloqueia é a conexão 1, nem que é a linha da instalação. Se uma mudança futura fizer a 2 esperar outra trava (um índice único, a linha de `auth.users`, uma trava de relação de DDL concorrente) e tirar o `for update`, a PRV11a ainda vê "espera" e conta com o resultado final. Isso só passa se o resultado final também sair certo por acaso. É improvável, mas a verificação diz mais do que prova.

**Correção proposta.** Guardar também o pid da 1 e exigir `current_setting('prv.pid_c1')::int = any(pg_blocking_pids(p_pid))`, com `wait_event in ('transactionid', 'tuple')`.

### 5.2 PRV12

- **PRV12a e PRV12b** conferem algo real. A Prova 69 troca o `revoke` por `grant ... to public`, e as duas caem.
- **PRV12c, sozinha.** A Prova 69 derruba as três juntas, então não prova a PRV12c isolada. Fiz isso na sabotagem F: uma cópia das migrações com `grant execute on function privado.cortar_sessoes(uuid) to anon` no fim de `20261222100500`. Falhou exatamente a PRV12c (2458 de 2459), com `anon:cortar_sessoes` no detalhe. A lista fechada de 7 nomes confere algo real para `anon` e `service_role`. Ela compara só `proname`: uma sobrecarga nova com o mesmo nome de uma das 7 passaria. É raro e fica como nota.

### R0204-05 (baixa): a lista fechada não cobre `authenticated`

**Onde.** PRV12c em `qa/banco/provisionamento.sql`; R0020-21 ("de preferência uma geral").

**O furo.** No banco do ensaio, `authenticated` executa 62 funções de `privado`, 49 delas `security definer`. As das políticas e dos ajudantes são legítimas, mas nenhuma lista as fecha. Sabotagem E: a mesma cópia das migrações, com `grant execute on function privado.cortar_sessoes(uuid) to authenticated`. O ensaio inteiro passou: `TOTAL=2459 PASSOU=2459 FALHOU=0`. `cortar_sessoes` é `security definer`, sem guarda própria. Ela grava `perfis.sessoes_encerradas_em` e apaga `auth.sessions` de qualquer pessoa. Com o grant, uma sessão cortaria a sessão de qualquer outra, inclusive a do administrador.

**Severidade.** A Data API expõe só `public` e `graphql_public` (`supabase/config.jsonc:20`), então hoje a sessão não chama função de `privado` direto. Ela só a alcançaria por uma função de `public` ou por uma política que a chame. Por isso é defesa em profundidade, não furo explorável. Mas o USAGE do schema existe para `anon` e `authenticated` (`20261205120000`, linha 54), e a garantia é a mesma que a PRV12c dá para `anon`.

**Correção proposta.** Fechar a lista também para `authenticated`, só das `security definer` (as 49 de hoje, por nome e assinatura). Assim, função nova executável pela sessão exige a linha na lista no mesmo commit. Prova nova: o grant da sabotagem E precisa derrubar só essa verificação.

## 6. Regressão

`npm run db:ensaio:regressao`, completo, saiu com 0 em cerca de 27 min. Rodou junto com três ensaios meus (as sabotagens D, E e F) e com o `npm test`, numa máquina de 4 núcleos, e nenhuma prova dependente de tempo falhou. O ensaio de base passou com 2459 de 2459, e cada uma das 69 provas falhou exatamente nas verificações esperadas. Entre elas:

- **Prova 40:** PRV04a, PRV11a e PRV11b.
- **Provas 47 e 48:** os conjuntos antigos mais a PRV12a.
- **Prova 49 (sem o `for update`):** PRV11a e PRV11b. O laço novo vê a ausência da espera, e a PRV11 sem `pg_sleep` falha fechado.
- **Prova 69:** PRV12a, PRV12b e PRV12c.

Uma nota sobre o log: o trecho da Prova 35 saiu como bytes nulos no arquivo para onde mandei a saída. Isso é um defeito de captura do log neste ambiente, não do script. Como `provar_sem` sai com 1 em qualquer divergência e o script roda com `set -e`, a saída 0 prova que a 35 passou. As outras 68 têm a linha "✅ Prova n" ou a mensagem própria das Provas 1 a 20 no log.

## 7. Sabotagens próprias

Cada sabotagem foi desfeita logo depois (`git checkout` do arquivo, ou pasta temporária de migrações apagada). Nenhuma ficou no commit.

| # | Sabotagem | Onde rodou | Resultado |
| --- | --- | --- | --- |
| A | `portaoDoProjeto` aceita ref diferente (`if (false && refAuth !== refPg)`) | `tests/unit/provisionamento*.test.ts`, `seed.test.ts` | **pega**: 2 testes caem (seed e conferência); o teste do próprio `portaoDoProjeto` não tem esse caso, mas os dois chamadores têm |
| A2 | `portaoDoProjeto` aceita qualquer `--postgres` (`else if (false)`) | idem | **pega**: 3 testes caem |
| B | `PGSSL` tirada de `VARIAVEIS_DO_POSTGRES_JS` | idem | **pega**: o teste que compara a lista com o postgres.js instalado cai |
| C1 | `bool_or` trocado por `bool_and` na consulta de `row_security_active` | `tests/unit/provisionamento*.test.ts` | **passa calada**: 44 de 44 (R0204-03) |
| C2 | `podeLer` sem `&& !sujeitoARls` | `tests/unit/provisionamento.test.ts` | **pega**: CT-H12 cai |
| D | `grant execute on privado.reservar_pedidos_de_conta(integer, integer) to authenticated` numa cópia das migrações | `MIGRACOES=<cópia> qa/banco/rodar.sh` | **pega**: CNT02d cai (verificação própria da função) |
| E | `grant execute on privado.cortar_sessoes(uuid) to authenticated` numa cópia | idem | **passa calada**: 2459 de 2459 (R0204-05) |
| F | `grant execute on privado.cortar_sessoes(uuid) to anon` numa cópia | idem | **pega**: só a PRV12c cai (2458 de 2459) |

## 8. Informativos

- **R0204-07.** Texto do runbook e ramo morto (seção 3.4).
- **R0204-08.** O host IPv6 literal (`[::1]`) passa pelo `--postgres`, mas o postgres.js 3.4.10 não o conecta (host `[`). Falha fechado. Registrar no runbook que o banco local usa `localhost` ou `127.0.0.1`.
- **R0204-09.** A CI cobre o piso da linha 22 (22.18.0) e a 22 corrente, mas nenhuma versão da faixa `>=24.2.0` que o `engines` agora aceita. Um job com `node-version: 24` daria a mesma garantia ao outro ramo. As actions seguem por tag (`@v7`), não por SHA, como antes desta versão.

## 9. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova | R0204-01 | URL do Postgres completa no esquema (host, porta, usuário, banco), sem `options` e `host` na query; nenhuma `PG*` no processo, nem do arquivo; portão sobre `postgres(url).options`; `--postgres` recusado para host de pooler compartilhado |
| PEND nova | R0204-02 | ref do usuário só com host do pooler; host com vírgula recusado |
| PEND nova | R0204-03 | a consulta de `row_security_active` rodada no ensaio com os três papéis e FORCE numa das tabelas |
| PEND nova | R0204-04 | `--papel app` e `--papel dono` na conferência; GL-31 com as duas saídas 0 |
| PEND nova | R0204-05 | lista fechada das `security definer` de `privado` executáveis por `authenticated`, com prova |
| PEND nova | R0204-06 | PRV11a com `pg_blocking_pids` e o pid da conexão 1 |
| PEND-235 (existente) | R0204-01, R0204-02 | acrescentar: host do pooler compartilhado por região, o tenant pelo usuário e o efeito de `options=reference` no Supavisor |
