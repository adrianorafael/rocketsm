# Revisão de segurança da 0.20.7 (com a 0.20.6 e a 0.20.8)

Revisor: agente de segurança do squad, sem participação na escrita da 0.20.6, da 0.20.7 nem da 0.20.8 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Objeto, em três partes:

- **A (0.20.7):** `git diff 649156f 25a682d`. É a seção 19 de `specs/0020-provisionamento-e-primeiro-administrador.md`, que responde aos achados R0205-01 a R0205-07 de `docs/09-seguranca/revisao-0.20.5.md`: `sslmode=verify-full` fora do banco local, `--ca-postgres` (`lerCaDoPostgres`), `abrirConexaoConferida`, `VARIAVEIS_DO_NODE_RECUSADAS`, `--papel app` sem RLS reprova, `versaoComSuporte`, a matriz da CI e `tests/unit/provisionamento-tls.test.ts`.
- **B (0.20.6, só ensaio):** `git diff 2e02876 e3ed3f8 -- qa/`: AVS05c, AVS06a a AVS06d (duas conexões pelo `dblink`), TAD20e, Provas 70 e 71, e a divergência registrada na PEND-331.
- **C (0.20.8, só ensaio):** `git diff 25a682d 6d18a30 -- qa/ scripts/`: PRV12d (lista fechada de 49 funções `security definer` de `privado` executáveis por `authenticated`), PRV13a a PRV13h (a consulta de `lerFatos` extraída pelo `awk` do `rodar.sh`), PRV11a pelo `pg_blocking_pids` e Provas 72 e 73.

Nada rodou contra Supabase ou Vercel reais. O comportamento do postgres.js foi lido em `node_modules/postgres/src/` (3.4.10) e executado contra servidores falsos locais. O que depende do Supabase hospedado está marcado **a verificar** (R4).

## 1. Veredito

**Aprovada com ressalvas: nenhum achado alto nem médio, um baixo e sete informativos.** Os sete achados da 0.20.5 estão corrigidos. O ensaio da 0.20.6 e o da 0.20.8 fazem o que dizem, e a divergência da PEND-331 está certa.

- **Parte A.** Fora do banco local, não achei caminho que conecte sem conferir o certificado e o nome do servidor. `require`, `prefer`, `allow`, `verify-ca`, maiúsculas, o valor codificado e o repetido são recusados, e o `ssl` explícito vence o `NODE_TLS_REJECT_UNAUTHORIZED=0`. O furo que sobra é no próprio banco local. `localhost.` e `127.0.0.1.`, com ponto final, contam como banco local e passam sem TLS, mas o resolvedor os manda ao DNS. Executado com um DNS falso, a senha chegou em texto puro a outro endereço (R0207-01). O operador confirma `--postgres localhost:5432`, sem o ponto, e o portão aprova. A conferência do nome foi executada: com a CA certa e o certificado de outro nome, o cliente recusa com `ERR_TLS_CERT_ALTNAME_INVALID` antes do StartupMessage, mas a suíte não tem esse caso (R0207-08).
- **`abrirConexaoConferida`.** Os dois scripts abrem só por ela, e ela julga o `.options` do mesmo cliente que devolve. Mas o objeto `ssl` julgado continua mutável. Uma linha no script depois da chamada desliga a verificação, e o teste pela fonte não pega (R0207-02).
- **Variáveis do Node.** A lista está completa para o Node 22.23.5 no que muda TLS, código e rede. O `NODE_OPTIONS` que vem do arquivo está documentado com honestidade: o código pré-carregado já rodou quando o script recusa. As flags de linha de comando com o mesmo efeito não são recusadas (`--use-system-ca`, `--tls-keylog`, `--require`; R0207-03).
- **`--ca-postgres`.** Arquivo inexistente, diretório, FIFO e symlink para FIFO são recusados. Certificado fora do prazo e certificado sem `CA:TRUE` também. Os vários blocos PEM são lidos um a um, e a CA fica na memória entre a leitura e o uso (não há TOCTOU entre ler e conectar). Sobra uma janela entre o `stat` e o `read`, e o ramo do arquivo não regular não tem teste (R0207-04). Os testes com `openssl` passaram 10 de 10 e não deixam chave no repositório. Mas eles dependem do `openssl.cnf` do sistema (R0207-05).
- **Parte B.** As AVS06 não passam sem concorrência real. A sabotagem que termina a conexão 1 antes de a 2 começar derruba as AVS06a a AVS06c pela espera não vista. Os limites (`lock_timeout` de 10 s, teto de 5 s, `ON_ERROR_STOP`) não deixam o ensaio travar numa espera de trava. A AVS05c, que busca as chamadoras pelo texto, não vê função `begin atomic` nem nome entre aspas (R0207-06). O argumento da PEND-331 está certo: sem `p.ativo` em `privado.usuario_ativo`, a TAD20e cai junto com AUT12, AUT13 e m6, e a conta inativa não precisa de prova à parte.
- **Parte C.** A extração pelo `awk` falha fechado em todas as variações tentadas. Ela não passa no vazio: o `\gset` sem linha derruba o arquivo, e as PRV13b, e e f derrubam uma consulta que perca o sentido. As 13 funções `invoker` de `privado` executáveis por `authenticated` são aceitáveis, e a lista delas pode ser fechada como a da PRV12d (R0207-07).

**Portão de release.** A 0.20.7 e a 0.20.8 podem seguir ao portão. A R0207-01 deve ser corrigida antes do primeiro provisionamento que use túnel ou banco local com senha real. A PEND-235 (a CA e o `sslmode` reais do Supabase) continua aberta e é pré-requisito do primeiro provisionamento de cliente. O revisor humano continua obrigatório (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 0 |
| Baixa | 1 (R0207-01) |
| Informativa | 7 (R0207-02 a R0207-08) |

### 1.1 Situação dos achados da 0.20.5

| Achado | Situação na 0.20.7 |
| --- | --- |
| R0205-01 (média) | **Corrigido** fora do banco local: o `verify-full` é exigido, o `ssl` é explícito e o servidor falso com certificado autoassinado não recebe o StartupMessage. Resíduo no banco local (R0207-01) |
| R0205-02 (baixa) | **Corrigido** para as variáveis. Resíduo: as flags equivalentes (R0207-03) |
| R0205-03 (baixa) | **Corrigido**: `avaliar` reprova a rodada `app` sem RLS com o texto próprio, e `--papel` repetido é recusado (CT-H24) |
| R0205-04 (baixa) | **Corrigido**: uma função só, e as sabotagens S14 e S15 da 0.20.5 agora caem no CT-H25. Resíduo: a mutação depois do julgamento (R0207-02) |
| R0205-05, 06, 07 (informativas) | **Corrigidos**: rótulo vazio recusado, conflito de ref sem diferenciar maiúsculas, versão por regex exato e a matriz com 22.18.0, 24.3.0, 24.24.0 e 26.15.1 (o job não foi observado aqui) |

## 2. O que foi rodado

O `npm test`, o lint, o typecheck, o scan e a primeira passada da regressão rodaram na 0.20.7 (`25a682d`). Depois da ampliação do escopo, o worktree avançou por `git merge --ff-only 6d18a30`, e o ensaio e a regressão rodaram de novo na 0.20.8. Outro agente rodava a regressão em paralelo em outro worktree (porta aleatória e socket Unix próprios em cada um, sem conflito), e o meu ensaio das sabotagens rodou ao mesmo tempo que a regressão. A máquina estava carregada.

| O quê | Resultado |
| --- | --- |
| `npm ci` no worktree | sem erro |
| `npm run lint`, `npm run typecheck` (0.20.7 e de novo na 0.20.8) | saída 0 nas duas |
| `npm test` (Node 22.23.5, 0.20.7 e de novo na 0.20.8) | 93 arquivos, 1861 testes, saída 0 nas duas |
| `npm run scan` (0.20.7 e de novo na 0.20.8) | os quatro scanners encadeados (segredos, SQL concatenado, linguagem e documentação), saída 0 nas duas |
| `npm run db:ensaio` (0.20.7) | 2465 de 2465 |
| `npm run db:ensaio` (0.20.8) | 2474 de 2474 |
| `npm run db:ensaio:regressao` (0.20.7) | 25 provas pegaram o furo até a interrupção; interrompida por mim no escopo ampliado, para rodar de novo na 0.20.8 |
| `npm run db:ensaio:regressao` (0.20.8) | 73 de 73 provas, saída 0 (seção 8) |
| `tests/unit/provisionamento-tls.test.ts` dez vezes seguidas | 10 de 10, 7 de 7 testes em cada; nenhuma pasta `feedsm-tls-*` sobrou em `/tmp`; `git status` limpo; `PRIVATE KEY` só aparece no padrão do `scan-secrets.sh` |
| O mesmo com `OPENSSL_CONF=/dev/null` | 4 de 7 caem (R0207-05) |
| 27 URLs adversariais contra `conferirUrlDoPostgres` e `abrirConexaoConferida` (seção 3.1) | só as duas com ponto final no host local escapam (R0207-01) |
| DNS falso num namespace de montagem (`unshare -m`, `/etc/resolv.conf` trocado só nele), respondendo `127.0.0.2` a toda consulta A, e um Postgres falso em `127.0.0.2` | `localhost.` e `127.0.0.1.` com `sslmode=disable`: o portão aprovou e a senha chegou ao falso em texto puro |
| O mesmo namespace com um `/etc/hosts` sem a linha do `localhost` | `localhost` também foi resolvido pelo DNS falso |
| `conferirEntrada` e `conferirAmbiente` com a URL `localhost.` e `--postgres localhost:5432` | os dois aprovam |
| Mutação de `sql.options.ssl` depois de `abrirConexaoConferida`, contra o servidor falso com certificado autoassinado | TLS fechado e senha recebida (R0207-02) |
| `conferirEntrada` com `--use-system-ca`, `--tls-keylog`, `--require`, `--use-env-proxy`, `--openssl-config` e `--use-openssl-ca` no `execArgv` | aprovado nos três conjuntos (R0207-03) |
| `node --tls-keylog` no 22.23.5 | grava as chaves da sessão TLS no arquivo (com aviso no stderr) |
| `SSLKEYLOGFILE` no 22.23.5 (OpenSSL 3.5.9 embutido) | nenhum arquivo gravado: a variável não tem efeito nesse build |
| `lerCaDoPostgres` com symlink para arquivo, FIFO, symlink para FIFO, symlink para `/dev/stdin`, `/proc/self/environ`, PEM com lixo e bloco `TRUSTED CERTIFICATE`, PEM com dois certificados e certificado de servidor autoassinado com `CA:TRUE` | seção 3.4 |
| As 13 funções `invoker` de `privado` executáveis por `authenticated` e o USAGE em `privado`, por duas verificações temporárias numa cópia do ensaio | seção 5 |
| Quatro variações do texto de `lerFatos` contra o `awk` e o `grep` do `rodar.sh` | seção 5.1 |
| CA certa com certificado de outro nome (`DNS:outro.invalid`, `CA:TRUE`) contra o servidor falso, conexão a `localhost` | `ERR_TLS_CERT_ALTNAME_INVALID`, nenhuma mensagem depois do TLS (R0207-08) |
| 10 sabotagens próprias | seção 7 |

**Não rodados:** o e2e, o `next build` e o `npm test` nos Node 22.18.0, 24.3.0, 24.24.0 e 26.15.1. A regressão inteira rodou só na 0.20.8.

## 3. Parte A: a conexão do operador

### 3.1 O que está certo

`sslmodeAceito` é uma lista fechada, e o valor vem de `URLSearchParams`, que decodifica. Por isso `verify%2Dfull` e a chave `ssl%6Dode` valem como `verify-full`, sem problema: o TLS não sai do texto da URL, e sim do objeto `ssl` explícito que `tlsDaConexao` monta. Executado (senha omitida em todas):

| URL de teste | Resultado |
| --- | --- |
| `db.<ref>.supabase.co` sem `sslmode`, com `disable`, `VERIFY-FULL`, `+verify-full`, `verify-full%00` | recusa |
| `SSLMODE=verify-full`; `sslmode` repetido; fragmento | recusa |
| `verify%2Dfull`; chave `ssl%6Dode`; `&` sobrando | aceita, com `ssl` = `{ rejectUnauthorized: true }` |
| IP de rede privada com `verify-full`; `[::1]`; `[::ffff:127.0.0.1]` | recusa |
| `127.0.0.2`, `localhost.localdomain`, `0x7f.0.0.1`, `2130706433`, `127.0.0.01`, `127.1`, `%6Cocalhost`, `localhost%2E` sem TLS | recusa (não são banco local) |
| `127.1` com `verify-full` | aceita. Não é furo: `net.isIP('127.1')` é 0, o postgres.js passa `servername` = `127.1`, e o certificado precisaria do nome DNS `127.1` |
| `localhost`, `LOCALHOST`, `127.0.0.1` sem TLS | aceita (o desenho) |
| `localhost.` e `127.0.0.1.` sem TLS | **aceita, e o nome vai ao DNS** (R0207-01) |
| `localhost` com `verify-full` e `--ca-postgres` de uma CA certa cujo certificado é de `outro.invalid` | recusa com `ERR_TLS_CERT_ALTNAME_INVALID`, sem mensagem depois do TLS (R0207-08) |

No postgres.js 3.4.10, o `secure()` faz `Object.assign` do objeto `ssl` por cima de `{ socket, servername }`. Como `tlsConfere` só aceita as chaves `rejectUnauthorized` e `ca`, o `servername` e o `checkServerIdentity` não podem ser trocados por opção. O `rejectUnauthorized: true` explícito vence o `NODE_TLS_REJECT_UNAUTHORIZED=0` (o CT-H22 prova). Com o servidor recusando o `SSLRequest`, o objeto `ssl` não cai para texto puro (só `prefer` cai). A URL do Auth exige `https` no esquema Zod dos dois scripts.

### 3.2 R0207-01 (baixa): o banco local por nome com ponto final vai ao DNS sem TLS

**Onde.** `normalizarHost` e `hostLocal` em `scripts/provisionar/ambiente.ts`. O CT-H21 da seção 19 da spec 0020 ("no local (`localhost`, `127.0.0.1`, com ponto final ou maiúsculas)") e o teste em `tests/unit/provisionamento-ambiente.test.ts:444`.

**O furo.** `hostLocal` compara o host **normalizado** (sem o ponto final) com `localhost` e `127.0.0.1` e, se bate, aceita a URL sem `sslmode` ou com `disable`. O postgres.js recebe o host **cru**, `localhost.` ou `127.0.0.1.`. Com o ponto final, o glibc não acha o nome no `/etc/hosts`, e `127.0.0.1.` não é endereço literal para o `getaddrinfo`. Os dois vão ao DNS. Neste sandbox, `dns.lookup('localhost.')` e `dns.lookup('127.0.0.1.')` dão `ENOTFOUND`, e `localhost` dá `127.0.0.1` pelo `/etc/hosts`. O `--postgres` é comparado pelo host normalizado: o operador confirma `localhost:5432`, como no inventário, e não vê o ponto.

**Cenário (executado, sem rede externa).** Rodei num namespace de montagem próprio, com `/etc/resolv.conf` apontando para um DNS falso local que responde `127.0.0.2` a toda consulta A. Um Postgres falso em `127.0.0.2` pedia a senha em claro. São dois experimentos compostos: o vazamento foi medido por `abrirConexaoConferida` (a função que os dois scripts usam para abrir), com `sslmode=disable` e outra porta, e a aprovação do portão dos dois scripts por `conferirEntrada` e `conferirAmbiente`, sem conectar.

| URL no arquivo (senha omitida) | `--postgres` | Portão dos dois scripts | O falso recebeu |
| --- | --- | --- | --- |
| `postgresql://postgres:...@localhost.:5432/postgres` | `localhost:5432` | aprova (`conferirEntrada` e `conferirAmbiente`) | (não conectado) |
| `postgresql://postgres:...@localhost.:<porta>/postgres?sslmode=disable` | (por `abrirConexaoConferida`) | aprova | a senha em texto puro |
| `postgresql://postgres:...@127.0.0.1.:<porta>/postgres?sslmode=disable` | (por `abrirConexaoConferida`) | aprova | a senha em texto puro |
| `postgresql://postgres:...@localhost:5432/postgres` com `/etc/hosts` sem a linha do `localhost` | `localhost:5432` | aprova | o nome foi resolvido pelo DNS falso |

**Por que baixa.** É preciso o ponto final no arquivo e um resolvedor hostil (Wi-Fi, roteador). O banco local costuma ter senha de laboratório. O caso que pesa é o túnel SSH para o banco real (`ssh -L 5432:...`), em que a URL é `localhost` com a senha do dono e sem TLS, porque o túnel cifra. Com o ponto final, essa senha sai em texto puro para quem responde ao DNS. A forma com ponto final é a que o próprio CT-H21 manda aceitar, então o erro está na spec, não só no código.

**Correção proposta.** Sem TLS, aceitar só o host cru (em minúsculas, **sem** tirar o ponto final) exatamente `127.0.0.1`, ou também exatamente `localhost`, com a nota de que ele depende do `/etc/hosts`. Recusar `localhost.` e `127.0.0.1.` sem TLS, com mensagem. Corrigir o CT-H21 e acrescentar `localhost.` e `127.0.0.1.` sem TLS à lista de recusas. No runbook, para túnel, mandar usar `127.0.0.1`.

### 3.3 R0207-02 (informativa): o cliente julgado ainda pode ser mudado depois

**Onde.** `abrirConexaoConferida` em `scripts/provisionar/ambiente.ts` e o CT-H25 pela fonte.

**O furo.** O postgres.js 3.4.10 cria as conexões no construtor (`Connection(options, ...)` desestrutura `ssl` e `host` ali), mas guarda o **objeto** `ssl` e o **vetor** `host` por referência, e o `secure()` lê o objeto na hora de conectar. Uma linha no script depois da chamada, `(sql.options as any).ssl.rejectUnauthorized = false`, desliga a verificação do cliente já julgado. Executado contra o servidor falso com certificado autoassinado: o TLS fechou e a senha chegou. Também executado: com `sql.options.host[0]` trocado depois do julgamento, o cliente julgado para `db.<ref>.supabase.co` conectou ao `localhost` do servidor falso (o TLS recusou só porque o nome do certificado não batia). O CT-H25 procura `postgres(`, o import e `OPCOES_DA_CONEXAO` na fonte, mas não `.options`.

**Por que informativa.** É preciso mudar o código do script, e a revisão do diff é a defesa. É o mesmo tipo de regressão que a R0205-04 quis impedir pela forma.

**Correção proposta.** `Object.freeze` no objeto `ssl`, no vetor `ca` e nos vetores `host` e `port` do `.options` antes de devolver o cliente (ele só lê o objeto no `Object.assign`; **a verificar** no teste com o servidor falso). No CT-H25, recusar `.options` nos dois scripts.

### 3.4 `--ca-postgres` e R0207-04 (informativa): `stat` e leitura por caminho

Executado com `lerCaDoPostgres` de verdade:

| Entrada | Resultado |
| --- | --- |
| symlink para a CA | aceito (o `statSync` segue o link; o operador escolhe o caminho) |
| FIFO, symlink para FIFO, symlink para `/dev/stdin` | recusado: "não existe ou não é um arquivo regular" |
| `/proc/self/environ` | recusado: nenhum PEM; a mensagem não traz o conteúdo |
| CA com texto fora do bloco e um bloco `TRUSTED CERTIFICATE` | aceito, só o bloco `CERTIFICATE` vai ao `ca` |
| dois certificados | aceitos, um PEM cada |
| certificado de servidor autoassinado, gerado com o `openssl req -x509` padrão (que põe `CA:TRUE`) | aceito como CA. Não é furo: com ele como `ca`, só aquele certificado fecha o TLS (fixação). Mas o texto "baixe a CA, não o certificado do servidor" não separa os dois casos |
| CA vencida ou futura | recusada (o CT-H22 cobre as duas pelo relógio injetado) |

A CA lida fica na memória e é a mesma que vai ao `ca` do cliente, então não há TOCTOU entre ler e conectar.

**O resíduo.** `lerArquivoRegular` faz `statSync(caminho)` e depois `readFileSync(caminho)`, as duas por caminho. Um arquivo trocado por um FIFO entre as duas chamadas faz o script travar na leitura. E nenhum teste cobre o ramo do arquivo não regular: o diretório do teste cai no `EISDIR` do `readFileSync` de qualquer jeito. A sabotagem S1 (seção 7) tira o `isFile()` e passa calada, e com ela um FIFO trava o script (executado, encerrado pelo `timeout`). O operador controla a pasta, então é informativa.

**Correção proposta.** Abrir com `openSync(caminho, O_RDONLY | O_NONBLOCK)`, conferir `fstatSync(fd).isFile()` e ler pelo descritor. Acrescentar um caso com FIFO ao CT-H22.

### 3.5 R0207-03 (informativa): flags com o mesmo efeito das variáveis recusadas

**Onde.** `variaveisDoNodeNoProcesso` e `arquivosDeAmbiente` em `scripts/provisionar/ambiente.ts`.

**O furo.** O portão recusa `NODE_OPTIONS=--use-system-ca` (executado), mas aprova `node --use-system-ca --tls-keylog=<arquivo> --require <arquivo> --use-env-proxy --env-file=seed.env scripts/seed.ts`, e também `--openssl-config` e `--use-openssl-ca` (executado com `conferirEntrada`). Do `execArgv`, só o `--env-file` é lido. No 22.23.5, as seis flags existem (`node --help`). O `--tls-keylog` grava as chaves de toda sessão TLS do processo num arquivo: com ele, quem tiver a captura do tráfego decifra a sessão do Postgres e o cabeçalho com a chave secret do Auth. O Node avisa no stderr.

**Por que informativa.** A linha de comando é a do runbook, digitada pelo operador. As variáveis são recusadas porque podem vir esquecidas num arquivo reaproveitado. Uma flag não vem de arquivo, mas pode vir de um comando copiado de outra instalação ou de um alias.

**Correção proposta.** Recusar qualquer item de `process.execArgv` fora de `--env-file` e `--env-file-if-exists`, por lista permitida: o runbook e os scripts do `package.json` só usam esses. Teste: um caso por flag, nos dois scripts.

### 3.6 R0207-08 (informativa): nenhum teste prova a conferência do nome

O CT-H22 usa sempre um certificado de `DNS:localhost` e conecta a `localhost`: o nome sempre bate. Nenhum caso prova que, com a CA certa, um certificado de outro nome é recusado. Executado aqui: uma CA autoassinada de `DNS:outro.invalid` com `CA:TRUE`, aceita por `lerCaDoPostgres` e passada como `ca`, servida pelo servidor falso, e a conexão a `localhost` com `verify-full`. O cliente recusou com `ERR_TLS_CERT_ALTNAME_INVALID`, e o servidor não recebeu nenhuma mensagem depois do TLS. O comportamento está certo, mas é o Node que o garante, pelo `servername` que o postgres.js passa. Uma versão do postgres.js que deixasse de passar o `servername` (como já faz com host IP) passaria pela suíte. **Correção proposta:** acrescentar esse caso ao CT-H22.

### 3.7 A lista de `VARIAVEIS_DO_NODE_RECUSADAS` e o `NODE_OPTIONS`

Comparei a lista com a seção "Environment variables" do `node --help` do 22.23.5. As que ficaram fora são `NODE_DISABLE_COLORS`, `NODE_NO_WARNINGS`, `NODE_PENDING_DEPRECATION`, `NODE_PENDING_PIPE_INSTANCES`, `NODE_REDIRECT_WARNINGS`, `NODE_REPL_HISTORY`, `NODE_SKIP_PLATFORM_CHECK`, `TZ`, `UV_THREADPOOL_SIZE`, `FORCE_COLOR` e `NO_COLOR`. Nenhuma delas muda TLS, carrega código ou muda a rota da rede, e a `NODE_REDIRECT_WARNINGS` grava avisos num arquivo, sem segredo. Pela memória do revisor, a página oficial (nodejs.org/api/cli.html) lista ainda `NODE_ICU_DATA`, `NODE_V8_COVERAGE`, `NODE_TEST_CONTEXT`, `NODE_DISABLE_COMPILE_CACHE` e `UV_USE_IO_URING`, também sem efeito de TLS, código ou rede: **a verificar** contra a página (não lida nesta revisão). O `SSLKEYLOGFILE` do OpenSSL não teve efeito no 22.23.5. Ele depende de como o OpenSSL foi compilado, e o Node 24 e o 26 da matriz ficam **a verificar**. As variáveis do carregador (`LD_PRELOAD`, `LD_LIBRARY_PATH`) já agiram antes do script, quando vêm do shell, e não agem no processo, quando vêm do arquivo. A defesa é o `env -i`, como o runbook diz.

O runbook (passo do TLS e tabela de erros) e a spec dizem com honestidade que o `NODE_OPTIONS` do arquivo é aplicado antes do script. Falta uma frase. O código pré-carregado pode apagar a variável de `process.env` e trocar a leitura do arquivo, e aí o operador nunca vê a recusa. A recusa é um aviso de melhor esforço, e só a conferência a olho do arquivo antes de rodar protege. Sugiro dizer isso no runbook.

## 4. Parte B: a 0.20.6

### 4.1 AVS06: concorrência real e sem travar o ensaio

- **Concorrência real.** As AVS06a a AVS06c exigem `true` na espera vista: a conexão 2 aparece em `pg_stat_activity` com `wait_event_type = 'Lock'` enquanto a 1 segura a transação. Na sabotagem S8 (seção 7), a conexão 1 confirma antes de a 2 começar. Aí as três caem só pela espera (`false / 1 / 0|OK`), com a contagem dos e-mails ainda certa. A AVS06d exige `false` e continua passando. O ensaio não passa por execução sequencial.
- **Sem travar.** O `avisos.sql` roda sem `--single-transaction` e com `ON_ERROR_STOP`. A espera da conexão 2 tem `lock_timeout` de 10 s, e a função de espera tem teto de 5 s. Se a chamada da conexão 1 falhar no meio, o `dblink` levanta o erro, o `psql` para, e as conexões caem com ele. O que não tem teto é uma espera que não seja de trava (LWLock, E/S): o `dblink_get_result` da sessão principal esperaria sem `statement_timeout`. Não é realista; fica como nota.
- **Estabilidade.** As AVS06 passaram nas quatro execuções limpas do ensaio desta revisão. Na regressão da 0.20.8, cada prova roda o ensaio inteiro e exige o conjunto exato de falhas, e nenhuma prova acusou AVS06 fora das que a derrubam de propósito (25, 65, 66 e 70). Tudo isso com outra regressão rodando em paralelo na máquina.

### 4.2 R0207-06 (informativa): a AVS05c procura as chamadoras pelo texto

A AVS05c busca `avisar_seguranca_da_conta\s*\(` e `avisar_desbloqueio_do_segundo_fator\s*\(` em `pg_proc.prosrc`. Na sabotagem S7 (seção 7), pus duas chamadoras novas numa migração a mais. Uma é `language sql` com corpo `begin atomic` (corpo no padrão SQL; executado numa verificação temporária: `prosrc` vazio e `prosqlbody` preenchido). A outra é plpgsql e chama `privado."avisar_seguranca_da_conta"(` com o nome entre aspas. A AVS05c continuou passando. Ficam de fora também a chamada por SQL dinâmico e a chamada numa política ou visão.

**Correção proposta.** Para os corpos `begin atomic`, procurar a dependência em `pg_depend` (`refobjid` da função antiga, `classid = 'pg_proc'`). Para os outros, procurar em `pg_get_functiondef` com um regex que aceite as aspas (`"?avisar_seguranca_da_conta"?\s*\(`). A Prova 71 pode ganhar as duas variações.

### 4.3 PEND-331: a divergência está certa

`public.ler_modo_de_cadastro` exige `privado.usuario_ativo()`, `privado.mfa_satisfeito()` e `privado.tem_papel('administrador')`. `tem_papel` lê `privado.papeis_atuais()`, que devolve `'{}'` quando `usuario_ativo()` é falso (20261205120500; as duas não foram recriadas depois). Tirar só a linha de `usuario_ativo` da leitura não muda nenhum resultado, então nenhuma prova a isola. Executado (S10, seção 7): sem a linha, a TAD20e continua passando. O registro está certo.

Sobre a conta inativa "sem prova própria": na sabotagem S6 (seção 7), tirei `p.ativo` de `privado.usuario_ativo` (20261211100200). A TAD20e caiu ("inativa ok / anterior ao corte 42501 / sessão nova ok"), junto com AUT12, AUT13 e as duas linhas m6. A TAD20e prova, pela regra comum, que a conta inativa não lê o modo de cadastro. Uma prova nova não acrescentaria nada. Opcional: registrar essa sabotagem como prova da regressão ("sem `p.ativo` em `usuario_ativo`"), esperando AUT12, AUT13, TAD20e e as m6.

## 5. Parte C, R0207-07 e as funções da sessão em `privado`

As funções `security invoker` de `privado` executáveis por `authenticated` na 0.20.8 são 13 (listadas por uma verificação temporária numa cópia do ensaio). A letra é o `provolatile`:

| Função | Natureza |
| --- | --- |
| `avaliar_go_live(jsonb)` i, `estado_cancelado(text)` i, `gestor_cria_ciclo(uuid, uuid[])` i, `hierarquia_de_categoria_valida(...)` i, `hierarquia_de_grupo_valida(...)` i, `matriz_prioridade_valida(jsonb)` i, `papeis_combinam(text[])` i, `parametro_invalido(text, jsonb)` i, `termo_de_busca(text, integer)` i | puras: as portas SQL das regras com fixtures de paridade |
| `consulta_de_prefixo(text, boolean, text)` s | monta um `tsquery`, sem tabela |
| `id_correlacao_atual()` s | lê o GUC `feedsm.id_correlacao` |
| `marcar_correlacao(uuid)` v | grava o mesmo GUC, local à transação: a sessão já pode fazer isso com `set_config` |
| `tocar_registro(bigint)` v | `update public.tarefas set titulo = titulo`, com o privilégio e a RLS de quem chama: não faz nada que a sessão não faça direto |

Por serem `invoker`, rodam com o privilégio de quem chama. Dentro de uma RPC `security definer`, rodam com o do dono, mas aí quem decide é a RPC. `authenticated` e `anon` têm USAGE em `privado`, e o schema não está na Data API (`supabase/config.jsonc`: `public` e `graphql_public`; no projeto hospedado, **a verificar**, PEND-235). **As 13 são aceitáveis.**

**R0207-07 (informativa).** A PRV12d só fecha a lista das `security definer`. Uma `invoker` nova concedida à sessão não é vista, e uma `invoker` que depois vire `definer` cai na PRV12d, o que está certo. Fechar a lista das 13 `invoker` também, com o mesmo formato e no mesmo sentido, dá a mesma visibilidade a custo baixo. Eu conferi que a lista da PRV12d tem 49 entradas.

### 5.1 A extração pelo `awk`

O `awk` começa na linha exata `    const [leitura] = await tx` + crase e para na primeira linha que termina em crase e ponto e vírgula. O `rodar.sh` exige `row_security_active(c.oid)` no texto e nenhuma crase nem `$`. Sem isso, sai com 1 e mensagem. Executado com o `awk` e o `grep` do `rodar.sh`:

| Variação do script | Resultado |
| --- | --- |
| o original | aceita, 5 linhas |
| comentário depois da crase final (`` `; // x ``) | recusa: o `awk` segue até a próxima consulta e pega uma crase |
| espaço depois da crase da abertura | recusa: nada extraído |
| `sujeito` trocado por `false`, com `row_security_active(c.oid)` num comentário SQL | aceita pelo `grep`, mas a PRV13b, a e e a f caem pelo sentido (executado, S9) |

Ela não passa no vazio: sem linha, o `\gset` dá erro e o `ON_ERROR_STOP` derruba o arquivo. O texto extraído é o que o postgres.js manda, porque o template não tem interpolação, e o `$` é recusado. O que a PRV13 não prova é o **uso** do fato em `lerFatos`. Isso fica com o teste unitário: a sabotagem S5 (seção 7) faz o fato ser ignorado quando o papel pode ler, e o CT-H12 cai, com as PRV13 ainda passando. É a divisão certa.

A PRV11a pelo `pg_blocking_pids` amarra a espera à conexão 1 e à trava de linha (`transactionid` ou `tuple`), e guarda a última leitura no detalhe. Está melhor do que a forma da 0.20.6, que a AVS06 ainda usa (`wait_event_type = 'Lock'` de qualquer bloqueador). Sugiro levar a mesma forma à AVS06.

## 6. R0207-05 (informativa): o teste com `openssl` depende do `openssl.cnf` do sistema

`gerar('ca', true)` em `tests/unit/provisionamento-tls.test.ts` não passa `basicConstraints`: confia na seção `v3_ca` do `openssl.cnf` padrão, que põe `CA:TRUE`. Com `OPENSSL_CONF=/dev/null`, o certificado sai sem extensões, e 4 dos 7 testes caem ("não é de CA"). Numa máquina com outro `openssl` (por exemplo o LibreSSL do macOS) ou com um `OPENSSL_CONF` próprio, o teste falha sem defeito no código. Dez execuções seguidas aqui passaram, e o teste não deixa chave no repositório nem em `/tmp`.

**Correção proposta.** Passar `-addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign` explícitos na CA, e rodar o `openssl` com `OPENSSL_CONF` apontando para um arquivo mínimo do próprio teste.

## 7. Sabotagens próprias

As sabotagens rodaram numa cópia do repositório em `/tmp/claude-0/s/751711410271/scratchpad/revisor-0207/copia` (`git archive`, com os `node_modules` do worktree por link), nunca no worktree. As S1 a S3 e a S5 rodaram nos arquivos de teste do provisionamento indicados em cada linha, a S4 num script de prova, e as S6 a S10 com `qa/banco/rodar.sh` inteiro na cópia.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| S1 | `lerArquivoRegular` sem o `isFile()` (o `statSync` continua chamado) | **passa calada**: `provisionamento-tls` e `provisionamento-ambiente`, 55 de 55, e lint limpo (sem chamar o `statSync`, os quatro arquivos dão 145 de 145, e só o lint acusa o import sem uso); com ela, um FIFO trava o script (R0207-04) |
| S2 | a recusa do host IP fora do local só para `10.x` | **pega**: o teste do host IP do CT-H21 cai |
| S3 | variáveis do Node vazias aceitas (`ambiente[nome] \|\| doArquivo[nome]`) | **pega** (três arquivos, 137 de 138): o CT-H23 cai |
| S4 | mutação de `sql.options.ssl.rejectUnauthorized` depois de `abrirConexaoConferida` (fora do código, num script de prova) | o TLS fecha com certificado autoassinado e a senha sai; o CT-H25 não procura `.options` (R0207-02) |
| S5 | `lerFatos` com `sujeitoARls = leitura?.pode ? false : ...` (0.20.8) | **pega**: o CT-H12 cai; as PRV13 passam, como devem (provam o texto, não o uso) |
| S6 | `privado.usuario_ativo` sem `p.ativo` | **pega**: TAD20e, AUT12, AUT13 e a m6 caem (2461 de 2465); a m6 cai também na fase da bateria (479 verificações), antes do ensaio |
| S7 | migração a mais com duas chamadoras de `privado.avisar_seguranca_da_conta`, uma `begin atomic` e outra com o nome entre aspas | **passa calada**: a AVS05c continua passando (R0207-06) |
| S8 | no `avisos.sql`, a conexão 1 termina antes de a 2 começar | **pega**: AVS06a, AVS06b e AVS06c caem pela espera não vista (2471 de 2474) |
| S9 | quatro variações do texto de `lerFatos` contra a extração pelo `awk`; a do sentido rodou no ensaio inteiro com `CONFERENCIA_DA_INSTALACAO` | **falha fechado** nas duas que mudam a forma; a que só troca o sentido cai em PRV13b, PRV13e e PRV13f (seção 5.1) |
| S10 | a linha `usuario_ativo` tirada de `ler_modo_de_cadastro` (20261222100500), no mesmo ensaio da S9 | **passa calada**, como a PEND-331 registra: a TAD20e continua passando (2471 de 2475, as falhas são as três da S9 e a verificação temporária do `prosrc`) |

## 8. Regressão

A regressão rodou inteira na 0.20.8 (`6d18a30`), com outra regressão rodando em paralelo na máquina: **73 de 73 provas pegaram o furo, saída 0**, em cerca de 29 minutos. As provas novas falharam exatamente nas verificações anunciadas:

| Prova | Falharam |
| --- | --- |
| 70 (a vez decidida antes de gravar a janela) | AVS06a, AVS06b |
| 71 (função nova que chama o aviso antigo) | AVS05c |
| 72 (a leitura sob RLS por `bool_and`) | PRV13e, PRV13f |
| 73 (`privado.cortar_sessoes` executável pela sessão) | PRV12d |

A primeira passada, na 0.20.7, foi interrompida por mim durante a Prova 26 (as 25 primeiras pegaram o furo), para rodar de novo sobre a 0.20.8. A pasta temporária que ela deixou em `/tmp` foi apagada; nenhum Postgres dela ficou rodando.

## 9. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova | R0207-01 | Sem TLS, só o host cru exatamente `127.0.0.1` (ou `localhost` sem ponto final); `localhost.` e `127.0.0.1.` recusados sem TLS; o CT-H21 da spec corrigido; o runbook manda `127.0.0.1` no túnel |
| PEND nova | R0207-02, R0207-03 | `Object.freeze` no `ssl` e no `ca` antes do postgres.js e o CT-H25 recusando `.options`; `process.execArgv` só com `--env-file` e `--env-file-if-exists`; frase no runbook de que a recusa do `NODE_OPTIONS` do arquivo é melhor esforço |
| PEND nova | R0207-04, R0207-05, R0207-08 | `lerCaDoPostgres` por descritor (`O_NONBLOCK`, `fstat`), com caso de FIFO; a CA do teste com `basicConstraints` e `keyUsage` explícitos e o `openssl` com configuração própria; caso de CA certa e nome errado no CT-H22 |
| PEND nova | R0207-06, R0207-07 | AVS05c por `pg_depend` e `pg_get_functiondef` (com aspas), e a Prova 71 com as duas variações; lista fechada também das 13 `invoker` de `privado` executáveis por `authenticated`; a AVS06 com `pg_blocking_pids`, como a PRV11a |
| Opcional | PEND-331 | Prova "sem `p.ativo` em `usuario_ativo`", esperando AUT12, AUT13, TAD20e e as m6 |
| PEND-235 (existente) | R0207-01, seção 5 | acrescentar: o schema `privado` fora da Data API no projeto hospedado e o `SSLKEYLOGFILE` no Node 24 e no 26 |
