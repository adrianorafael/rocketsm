# Revisão de segurança da 0.20.5

Revisor: agente de segurança do squad, sem participação na escrita da 0.20.5 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base: `git diff 2e02876 b05fedf`. É a seção 18 de `specs/0020-provisionamento-e-primeiro-administrador.md`, que responde aos achados R0204-01, 02, 04, 07, 08 e 09 de `docs/09-seguranca/revisao-0.20.4.md`. O diff traz `conferirUrlDoPostgres`, `variaveisDoPostgresNoProcesso`, `conexaoDoPostgresJs`, `conexaoConfere` e o novo `portaoDoProjeto` em `scripts/provisionar/ambiente.ts`, as rodadas `--papel app` e `--papel dono` em `scripts/provisionar/conferir-instalacao.ts`, o seed com as mesmas `OPCOES_DA_CONEXAO`, `versaoComSuporte` na guarda `execucaoDireta`, o `engines` `^22.18.0 || >=24.3.0`, a matriz 22.18.0 e 24.3.0 na CI, o runbook e o GL-31.

Nada rodou contra Supabase ou Vercel reais. O comportamento do postgres.js foi lido em `node_modules/postgres/src/` (3.4.10) e executado contra servidores falsos locais. O que depende do Supabase hospedado está marcado **a verificar** (R4).

## 1. Veredito

**Aprovada com ressalvas: nenhum achado alto, um médio, três baixos e três informativos.** Nenhum deles é regressão da 0.20.5. As correções pedidas estão lá e resistiram às tentativas de reprovação abaixo.

- **Pergunta 1 (conexão diferente da julgada).** Não achei forma de o postgres.js conectar a outro host, porta, usuário ou banco, nem com outro parâmetro de inicialização, do que o portão julgou. Foram 35 URLs adversariais, com as duas camadas (a URL e `postgres(url).options`). O que sobra é o TLS: o portão confere que o TLS é o do `sslmode`, mas não exige TLS nem verificação (R0205-01). Também não está provado que os scripts abrem a conexão com as opções que o portão julgou (R0205-04).
- **Pergunta 2 (pooler e host direto).** As formas resistem a sufixo, maiúsculas, ponto final e codificação percentual. Há um furo lógico sem efeito demonstrado com dois pontos finais (R0205-05) e uma conferência de conflito que só vale para ref em minúsculas (R0205-06).
- **Pergunta 3 (`--papel`).** Nenhum caminho sai 0 deixando de conferir um item que a rodada diz julgar. O resíduo reconhecido está no runbook e no GL-31, mas o script não usa o fato que já tem para avisar (R0205-03).
- **Pergunta 4 (versão).** Reproduzido com os binários oficiais: o 24.2.0 dá `import.meta.main` falso num `.ts`, e o 24.3.0, o 25.9.0 e o 26.15.1 dão verdadeiro. A guarda roda antes de qualquer efeito, e a comparação é frouxa só para entradas que o Node não produz (R0205-07).

**Portão de release.** A 0.20.5 pode seguir ao portão. A R0205-01 deve ser corrigida antes do primeiro provisionamento de cliente, junto com a PEND-235. Hoje a URL que a integração da Vercel costuma trazer (`sslmode=require`, **a verificar**) entrega a senha do dono a quem estiver no meio da rede. O revisor humano continua obrigatório (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 1 (R0205-01) |
| Baixa | 3 (R0205-02 a R0205-04) |
| Informativa | 3 (R0205-05 a R0205-07) |

### 1.1 Situação dos achados da 0.20.4

| Achado | Situação na 0.20.5 |
| --- | --- |
| R0204-01 (média) | **Corrigido.** A URL é exigida completa, as `PG*` são recusadas do shell e do arquivo, o portão confere `postgres(url).options`, o `--postgres` é recusado no pooler, e as quatro linhas da tabela da 0.20.4 recusam. Resíduos: TLS (R0205-01) e a prova da igualdade das opções (R0205-04) |
| R0204-02 (baixa) | **Corrigido.** O ref do usuário só vale com o host na forma do pooler, e o multi-host (cru ou `%2C`) é recusado. Os dois cenários da 0.20.4 recusam |
| R0204-04 (baixa) | **Corrigido**, com o resíduo reconhecido (R0205-03) |
| R0204-07 (informativa) | **Corrigido.** `ProjetoDoPostgres` é só `mesmo \| host_confirmado`, o `'a_verificar'` do seed saiu, e a linha 149 do runbook cita "projetos diferentes do Supabase", o texto real |
| R0204-08 (informativa) | **Corrigido.** O IPv6 literal é recusado com mensagem, e o runbook manda usar `localhost` |
| R0204-09 (informativa) | **Corrigido** no arquivo: a matriz tem 22.18.0 e 24.3.0. O job não foi observado; o `npm test` passou aqui no 24.3.0, e o 22.18.0 não foi rodado. Ver R0205-07 sobre o topo da faixa |
| R0204-03, 05, 06 | Fora do escopo da 0.20.5; seguem abertos |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` no worktree | sem erro |
| `npm run lint`, `npm run typecheck` | saída 0 |
| `npm test` (Node 22.23.5) | 92 arquivos, 1831 testes, saída 0 |
| `npm test` no binário oficial 24.3.0 (o piso da faixa de cima; o CT-H05 executa os dois scripts nele) | 92 arquivos, 1831 testes, saída 0 |
| Os três arquivos de teste do provisionamento no Node 24.22.3 | 115 de 115 |
| `npm run scan` | os quatro scanners limpos, saída 0 |
| 35 URLs adversariais contra `portaoDoProjeto`, `conferirUrlDoPostgres` e `conexaoDoPostgresJs` (seção 3) | nenhuma diverge entre o portão e o postgres.js |
| postgres.js com a URL e as `OPCOES_DA_CONEXAO` contra um servidor falso local com certificado autoassinado | sem `sslmode`, o StartupMessage sai em texto puro; com `require` ou `prefer`, o TLS fecha sem verificação; com `verify-full`, recusa (`DEPTH_ZERO_SELF_SIGNED_CERT`) |
| O mesmo servidor falso pedindo a senha em claro (`AuthenticationCleartextPassword`), com `sslmode=require` | o postgres.js manda a senha da URL |
| `conferirEntrada` e `conferirAmbiente` com `NODE_TLS_REJECT_UNAUTHORIZED=0`, `NODE_OPTIONS=--require ...` e `NODE_EXTRA_CA_CERTS` no arquivo de `--env-file` | o portão aprova nos quatro casos, nos dois scripts |
| `node --env-file` com essas variáveis (Node 22.23.5) | o `--require` do arquivo roda antes do script; `NODE_TLS_REJECT_UNAUTHORIZED=0` desliga a verificação do postgres.js com `verify-full` e do `fetch` |
| `avaliar` com fatos do dono nas rodadas `app` e `dono`; `conferirAmbiente` com `--papel` repetido e inválido | seção 5 |
| `import.meta.main` num `.ts` e num `.mjs` nos binários oficiais 24.2.0, 24.3.0, 25.9.0 e 26.15.1; a conferência rodada no 24.2.0 e no 24.3.0 | seção 6 |
| `versaoComSuporte` com 25 entradas, entre elas versões com sufixo e formas numéricas estranhas | seção 6 |
| 15 sabotagens próprias | seção 7 |

**Não rodados:** o `npm test` no 22.18.0, `npm run db:ensaio`, `npm run db:ensaio:regressao`, o e2e e o `next build`. O diff não toca migração, SQL do ensaio, tela nem código do app: só os dois scripts do operador, os testes unitários deles, a CI, o `engines` e a documentação.

## 3. Pergunta 1: a conexão que o postgres.js monta

### 3.1 O que está certo

O desenho em duas camadas fecha os furos da 0.20.4. A primeira camada é a URL (`conferirUrlDoPostgres`); a segunda é o que o postgres.js usaria (`conexaoConfere` sobre `postgres(url, OPCOES_DA_CONEXAO).options`). Onde o WHATWG URL e o `parseUrl` do postgres.js leem a URL de jeitos diferentes, a segunda camada recusa. Executado, sem conectar a nada:

| URL (senha omitida) | Resultado |
| --- | --- |
| usuário com dois `@` crus e uma vírgula entre eles, host `db.refa.supabase.co` | o WHATWG lê o host certo (corta no último `@`), mas o postgres.js corta no primeiro `@` e vê dois hosts (o trecho antes da vírgula e o resto); recusa pela segunda camada |
| `%40` e vírgula no usuário | o usuário decodificado é o mesmo nos dois; `mesmo` (correto) |
| usuário `postgres%2Erefa` no pooler | os dois decodificam para `postgres.refa`; `mesmo` (correto) |
| `%2C` no host; vírgula crua | recusa |
| `sslmode=` vazio; `sslmode` repetido; `SSLMODE` em maiúsculas | recusa (o vazio vira parâmetro de inicialização; o repetido dá TLS diferente do lido pelo portão; a chave em maiúsculas não está na lista) |
| `?`, `&` sobrando, `/../postgres` no caminho, tab no host | as duas leituras concordam (o WHATWG remove o tab antes; o postgres.js passa pelo mesmo `new URL`) |
| banco com `%2F` ou `%6f` | o postgres.js usa o `pathname` sem decodificar, como o portão; o banco enviado é o texto que o operador vê |
| host IPv4 em forma decimal (`2130706433`) ou octal (`0177.0.0.1`) | fora das formas do Supabase; só passa com `--postgres` igual ao texto, que o operador tira do inventário. O `dns.lookup` do Node resolve `2130706433` para o loopback (executado). É desenho: a confirmação é do texto, não do endereço |
| host `%2Ftmp%2Fsock` (socket em codificação) | `path` falso (o host não tem `/` cru); a conexão tentaria o DNS do texto e falharia |

**Variáveis fora das `PG*`.** O postgres.js 3.4.10 lê do ambiente só as `PG*` da lista e, sem usuário na URL, `USERNAME`, `USER` e `LOGNAME` por `osUsername()`. Ele não lê `.pgpass` nem `HOME`. Com o usuário exigido na URL, `osUsername()` nunca é chamado. `PGPASSWORD` vazio também é recusado. `ssl` não vem das `OPCOES_DA_CONEXAO`, que só têm `prepare`, `max` e `connect_timeout`, e o seed e a conferência acrescentam só `onnotice`.

### 3.2 R0205-01 (média): o portão amarra o nome do servidor, não o servidor

**Onde.** `conexaoConfere` e `PARAMETROS_DA_URL_ACEITOS` em `scripts/provisionar/ambiente.ts`; `secure()` em `node_modules/postgres/src/connection.js:269-297`; `Authentication` em `connection.js:676-694`; o passo 7 e o passo 8 de `docs/provisionamento.md`.

**O furo.** Toda a seção 18 confere que a conexão vai ao host do projeto certo, mas aceita qualquer `sslmode`, inclusive nenhum. No postgres.js 3.4.10:

- sem `sslmode`, ou com `disable` ou `false`: texto puro;
- `prefer`: TLS sem conferir certificado nem nome (`rejectUnauthorized = false`) se o servidor aceitar, e texto puro se ele recusar o `SSLRequest`;
- `require` e `allow`: TLS com `rejectUnauthorized = false`, sem conferir certificado nem nome;
- qualquer outro valor (`verify-full`, `verify-ca`, ou um texto qualquer): TLS com a verificação padrão do Node.

O cliente também atende a um pedido de senha em claro (`AuthenticationCleartextPassword`). Quem está no meio da rede entre o operador e o Supabase (Wi-Fi, roteador, DNS envenenado) responde ao `SSLRequest`, fecha o TLS com um certificado qualquer e pede a senha em claro. Isso acontece com a URL que o portão marca "mesmo projeto (ref conferido)". A senha da `POSTGRES_URL_NON_POOLING` é a do dono das migrações: com ela, o atacante tem o banco inteiro da instalação, de forma persistente.

**Cenário (executado, servidor falso local, sem rede externa).**

| URL que o portão aprova como `mesmo` | O que o servidor falso recebeu |
| --- | --- |
| `postgresql://postgres:<senha>@db.refa.supabase.co:5432/postgres` (sem `sslmode`), com o servidor falso no lugar do host | StartupMessage em texto puro (usuário e banco) |
| a mesma, com `?sslmode=require` | TLS fechado com certificado autoassinado; depois do pedido de senha em claro, a senha da URL |
| a mesma, com `?sslmode=prefer` | TLS fechado com certificado autoassinado |
| a mesma, com `?sslmode=verify-full` | nada: o cliente recusa com `DEPTH_ZERO_SELF_SIGNED_CERT` |

O portão aprova as quatro, e a última é a única segura. O runbook pede "só `sslmode` na query", sem dizer qual valor. As URLs da integração da Vercel com o Supabase trazem, até onde o revisor sabe, `sslmode=require` (**a verificar**, PEND-235). O caminho natural é, portanto, o que não verifica.

**Por que média.** É preciso estar no meio da rede, e o provisionamento é raro e feito por uma pessoa. Mas o impacto é o controle total e persistente do banco do cliente, e o portão desta seção existe justamente para amarrar a conexão ao projeto certo. Não é regressão: o TLS era o mesmo antes da 0.20.5.

**Correção proposta (PEND nova, proposta).**

1. Fechar os valores de `sslmode` aceitos. Fora de `localhost` e do loopback, exigir `sslmode=verify-full` (no postgres.js 3.4.10, TLS com `rejectUnauthorized` padrão e `servername` igual ao host) e recusar ausente, `disable`, `false`, `prefer`, `allow`, `require` e qualquer texto fora da lista. O banco local pode continuar sem TLS.
2. A cadeia do certificado do Supabase fica **a verificar** (PEND-235). Até onde o revisor sabe, o Postgres direto e o pooler usam uma CA própria do Supabase, fora do repositório de CAs do Node. Se for assim, o `verify-full` sozinho falha, e a CA precisa entrar por um caminho conferido: um arquivo do inventário lido pelo script e passado como `ssl: { ca, servername }`, nunca `NODE_EXTRA_CA_CERTS` solto (R0205-02). A proposta só vale depois de testada num projeto.
3. Testes: um caso por linha da tabela acima em `tests/unit/provisionamento-ambiente.test.ts`, mais um teste com servidor falso local (como o da seção 2) que prove que a conexão aprovada recusa certificado autoassinado.

**Fora do diff (informativo).** A aplicação abre o postgres.js com as `POSTGRES_URL` e `FEEDSM_INTEGRACAO_POSTGRES_URL` do painel da Vercel e as mesmas regras de TLS (`lib/dados/filas.ts`, `limite.ts`, `contas.ts`, `retencao.ts`, `integracao.ts`), sem conferir o `sslmode`. O risco ali é outro (rede da Vercel até o Supabase), mas a mesma decisão deve valer: `lib/env.ts` recusando `sslmode` fraco em produção, a verificar com a CA do Supabase.

### 3.3 R0205-02 (baixa): o arquivo de `--env-file` muda o TLS e roda código sem passar pelo portão

**Onde.** `divergenciasDoAmbiente` e `variaveisDoPostgresNoProcesso` em `scripts/provisionar/ambiente.ts`.

**O furo.** O portão olha as variáveis do esquema e as `PG*`. Variáveis que o próprio Node lê ficam de fora. Executado com `conferirEntrada` e `conferirAmbiente` (o `execArgv` com o arquivo e o leitor dublê), as quatro situações abaixo foram aprovadas nos dois scripts. Com o `node --env-file` de verdade (22.23.5):

- `NODE_TLS_REJECT_UNAUTHORIZED=0` no arquivo desliga a verificação mesmo com `sslmode=verify-full`: o servidor falso recebeu a senha em claro. Desliga também a do `fetch`: um servidor HTTPS falso com certificado autoassinado recebeu o cabeçalho `Authorization` que o supabase-js mandaria com a chave secret.
- `NODE_OPTIONS=--require <arquivo>` no arquivo é aplicado pelo Node, e o código pré-carregado roda antes do script, portanto antes de qualquer portão. A recusa de `NODE_OPTIONS` (PEND-256) só procura `--env-file`.
- `NODE_EXTRA_CA_CERTS` no arquivo também passa (o efeito dela pelo `--env-file` não foi medido).

**Por que baixa.** O arquivo é do operador, e quem o escreve já tem a senha. O modelo é o da R0020-18: um arquivo de laboratório ou de outra instalação reaproveitado, com a linha de depuração esquecida. O `env -i` do runbook limpa o terminal, não o arquivo.

**Correção proposta.** Recusar pelo nome, no processo e em qualquer arquivo de `--env-file`, toda variável `NODE_*` (ou, no mínimo, `NODE_OPTIONS`, `NODE_TLS_REJECT_UNAUTHORIZED` e `NODE_EXTRA_CA_CERTS`), como já se faz com as `PG*`. Teste: um caso por variável, nos dois scripts.

### 3.4 R0205-04 (baixa): nada prova que os scripts abrem com as opções que o portão julgou

**Onde.** `principal()` em `scripts/seed.ts:426` e em `scripts/provisionar/conferir-instalacao.ts:408`.

**O furo.** O portão confere `postgres(url, OPCOES_DA_CONEXAO).options`, e os scripts abrem `postgres(url, { ...OPCOES_DA_CONEXAO, onnotice })`. A igualdade é só uma convenção do código. Nas sabotagens S14 e S15, acrescentei `ssl: false` e `host: 'outro.invalid'` depois do espalhamento no seed, e `ssl: false` na conferência. O `npm test` inteiro passou nas duas (1831 de 1831). A garantia central da pergunta 1 depende de ninguém acrescentar uma opção ali.

**Correção proposta.** Uma função só em `ambiente.ts`, por exemplo `abrirConexaoConferida(url, onnotice)`, que monta as opções, passa pelo mesmo `conexaoConfere` e devolve o cliente. O portão e os dois scripts usam essa função. Teste: o CT-H04 confere pelo texto da fonte que os dois scripts não chamam `postgres(` direto.

## 4. Pergunta 2: as formas do pooler e do host direto

**O que resiste.** `aws-0-sa-east-1.pooler.supabase.com.evil.com` cai no `--postgres`. Com o host em maiúsculas ou com um ponto final, a forma vale depois de `normalizarHost`, e o DNS resolve para o mesmo lugar. Com codificação percentual no host (`supabase.co%6d`, `db.ref%61...`), o WHATWG não decodifica host de esquema não especial: a forma não casa, e a conexão tentaria o DNS do texto e falharia. Com o usuário `postgres.refa@x` (com `@`), o regex do usuário não casa, e o portão recusa pela regra do pooler.

### R0205-05 (informativa): dois pontos finais tiram o host da regra do pooler

`normalizarHost` tira um ponto final só. Com `aws-0-sa-east-1.pooler.supabase.com..:6543`, `POOLER_CONHECIDO` e `ehPoolerDoSupabase` dão falso. O portão aprova como `host_confirmado` com `--postgres aws-0-sa-east-1.pooler.supabase.com.:6543`, contra a regra "o `--postgres` nunca confirma o pooler". O operador precisaria digitar essa forma estranha, e no sandbox o DNS recusou até `localhost.`, então se a conexão abriria fica **a verificar**. Correção: tirar todos os pontos finais em `normalizarHost`, ou recusar host com rótulo vazio em `conferirUrlDoPostgres`.

### R0205-06 (informativa): o conflito do host direto só vê ref em minúsculas

`refDoPostgres` procura o ref do usuário com `[a-z0-9]+`. `postgres.REFB` com o host `db.refa.supabase.co` não acusa conflito e sai `mesmo`. No banco direto de A, o usuário `postgres.REFB` não deve existir, e a autenticação falharia (**a verificar**). No pooler, a mesma forma já falha fechado (o ref não casa, e o portão recusa pela regra do pooler). Correção: acusar conflito sempre que o usuário tiver ponto no host direto, ou comparar sem diferenciar maiúsculas.

## 5. Pergunta 3: `--papel`

**Executado.** `avaliar` com os fatos de um dono (sem RLS):

- Na rodada `app`, sai 0. As tabelas são julgadas (ok), os grants também (os do dono), e a única marca é a linha "Rodada --papel app, papel conectado: postgres; confira pelo inventário que é o papel do app".
- Na rodada `dono`, sai 0, com os grants "a verificar".

Duas rodadas com a mesma URL do dono satisfazem o GL-31 sem que os grants do app tenham sido vistos. Com a URL do app na rodada `dono`, a leitura sob RLS reprova (correto). `--papel Dono`, `--papel` sem valor e `--papel --projeto` são recusados. `--papel app --papel dono` é aceito, e vale o último, sem aviso.

**Nenhum caminho sai 0 sem conferir o que a rodada diz julgar:** os itens "a verificar" de cada rodada são exatamente os que a outra julga, e o `some(ok === false)` decide a saída. A sabotagem S4, que deixa as tabelas "a verificar" na rodada `app` mesmo sem RLS, foi pega pelo CT-H19.

### R0205-03 (baixa): `--papel app` com a URL do dono não é sinalizado pelo fato que o script já tem

**Sinalização hoje.** O resíduo está escrito no runbook (passo 7, linha 100), no GL-31 ("com o papel conectado de cada uma anotado e conferido pelo inventário") e no `AGENTS.md`. A saída mostra o `current_user`. É suficiente para um operador atento, mas genérica: a mesma frase sai quando está tudo certo.

**O que falta.** A rodada `--papel app` só existe porque o app está sujeito à RLS. Se `sujeitoARls` é falso, a premissa da rodada não vale: ou a URL é a do dono, ou o app não precisa de duas rodadas. O script tem o fato e não o usa.

**Correção proposta.** Na rodada `app` sem RLS, o item da leitura reprova, ou sai "a verificar" com o texto "o papel conectado lê as tabelas sem RLS: esta não parece a URL do app; sem duas rodadas, rode sem --papel". Recusar `--papel` repetido. Teste no CT-H19.

## 6. Pergunta 4: `versaoComSuporte`

**Reproduzido com os binários oficiais de nodejs.org.**

| Node | `import.meta.main` num `.ts` | num `.mjs` |
| --- | --- | --- |
| 24.2.0 | `false` | `true` |
| 24.3.0 | `true` | `true` |
| 25.9.0 | `true` | não rodado |
| 26.15.1 | `true` | não rodado |
| 22.23.5 e 24.22.3 (locais) | `true` | não rodado |

A conferência real no 24.2.0 sai com 1 e a mensagem `NODE_SEM_SUPORTE`; no 24.3.0, segue até o esquema (recusa por falta de variáveis). A guarda roda no fim do módulo, depois só de importações sem efeito (`node:*`, `zod`, `postgres`, `lib/rotas.ts`, `lib/dominio/link-de-acesso.ts`), e antes de `principal()`, portanto antes de qualquer leitura de arquivo, conexão ou chamada ao Auth.

**A comparação.** 23.x, 24.0 a 24.2.x, `v24.3.0`, `24`, `24.x`, texto vazio e `-24.3.0` dão `sem_suporte`. 22.18.0 ou mais na linha 22, 24.3.0 ou mais na 24 e 25 ou mais dão `sim`.

### R0205-07 (informativa): a comparação é frouxa, e o topo da faixa não tem job

- `Number()` aceita `0x18.3.0` (24), `1e2.0.0` (100), `Infinity.0.0`, `024.3.0`, ` 24.3.0` e `22.18.0.1`, e `24.3.0-rc.1` passa. Nenhuma dessas formas sai do `process.versions.node` de um Node oficial, e quem consegue mudar esse valor já roda código no processo. Fica como nota: um regex `^(\d+)\.(\d+)\.(\d+)$` deixaria a função exata.
- O `engines` é aberto para cima (`>=24.3.0`), e a CI roda só os pisos e o Node 22 do job principal. Nenhum job vê a 24 corrente, a 25 ou a 26. Aqui, a 25.9.0 e a 26.15.1 deram `true`, mas a garantia de não sair com 0 calado depende de a próxima versão manter isso. Um job com `node-version: 24` e outro com a linha corrente fecharia o ramo de cima.

## 7. Sabotagens próprias

Cada sabotagem foi aplicada com substituição exata de texto e desfeita com `git checkout` do arquivo. `git status` ficou limpo depois de cada lote. Rodaram os três arquivos do provisionamento, e as S14 e S15 rodaram o `npm test` inteiro.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| S1 | `conexaoConfere` sem `o.ssl === ssl` | **pega**: CT-H18 (PGSSL) cai |
| S2 | `refDoPostgres` aceita o ref do usuário com qualquer host (volta da R0204-02) | **pega**: 3 testes caem (ambiente, conferência e seed) |
| S3 | multi-host só com vírgula crua, sem `%2C` | **pega**: CT-H17 cai |
| S4 | rodada `app` deixa as tabelas "a verificar" mesmo sem RLS | **pega**: CT-H19 cai |
| S5 | `versaoComSuporte` aceita 24.2 | **pega**: CT-H20 cai |
| S6 | `conexaoConfere` ignora os parâmetros de inicialização extras | **pega**: 2 testes caem |
| S7 | `ehPoolerDoSupabase` sempre falso (`--postgres` confirma o pooler) | **pega**: 4 testes caem |
| S8 | `variaveisDoPostgresNoProcesso` só olha o processo, não o arquivo | **pega**: CT-H18 cai |
| S9 | sem conflito entre o ref do host direto e o do usuário | **pega**: CT-H17 cai |
| S10 | query livre (só o fragmento recusado) | **pega**: 3 testes caem |
| S11 | porta opcional | **pega**: 3 testes caem |
| S12 | seed sem `projeto === null` no retorno | **passa calada**, mas é mutante equivalente: todo `ok: false` do portão traz ao menos um problema, e sem esquema válido `!r.success` já recusa |
| S13 | seed sem o ramo `sem_suporte` da guarda | **pega**: CT-H04 cai (pela fonte) |
| S14 | seed abre com `{ ...OPCOES_DA_CONEXAO, ssl: false, host: 'outro.invalid' }` | **passa calada**: 1831 de 1831 (R0205-04) |
| S15 | conferência abre com `{ ...OPCOES_DA_CONEXAO, ssl: false }` | **passa calada**: 1831 de 1831 (R0205-04) |

## 8. Informativos

- **R0205-05.** Dois pontos finais no host do pooler (seção 4).
- **R0205-06.** Conflito do host direto só em minúsculas (seção 4).
- **R0205-07.** Comparação de versão frouxa e topo da faixa sem job (seção 6).
- **R13.** O runbook, o GL-31, o `AGENTS.md`, o `README.md`, o `docs/manutencao.md`, o `.npmrc` e a CI estão coerentes com o código no que esta revisão conferiu. As menções a 24.2 que restam explicam por que ele saiu da faixa.

## 9. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova | R0205-01 | `sslmode=verify-full` exigido fora do banco local, com lista fechada; CA do Supabase por caminho conferido; teste com servidor falso que prove a recusa do certificado autoassinado; a mesma decisão para as URLs da aplicação em `lib/env.ts` |
| PEND nova | R0205-02 | `NODE_*` (no mínimo `NODE_OPTIONS`, `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`) recusadas no processo e no arquivo de `--env-file` |
| PEND nova | R0205-03 | rodada `--papel app` sem RLS reprova ou sai "a verificar" com texto próprio; `--papel` repetido recusado |
| PEND nova | R0205-04 | uma função só que monta e confere as opções e abre a conexão, usada pelo portão e pelos dois scripts, com teste |
| PEND nova | R0205-05, R0205-06, R0205-07 | `normalizarHost` sem todos os pontos finais; conflito de ref sem diferenciar maiúsculas; `versaoComSuporte` por regex exato; job de CI com a 24 corrente e a linha mais nova |
| PEND-235 (existente) | R0205-01 | acrescentar: o `sslmode` das URLs do painel e da integração da Vercel e a cadeia do certificado do Postgres direto e do pooler |
