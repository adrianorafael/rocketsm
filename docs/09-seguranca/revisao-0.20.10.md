# Revisão de segurança da 0.20.10 (com a 0.20.9)

Revisor: agente de segurança do squad, sem participação na escrita da 0.20.9 nem da 0.20.10 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Objeto: as correções dos achados R0207-01 a R0207-08 de `docs/09-seguranca/revisao-0.20.7.md`, em duas partes.

- **A (0.20.9):** `git diff 6aa57bc 3375160`. É a seção 20 de `specs/0020-provisionamento-e-primeiro-administrador.md`: `hostLocal` sem normalizar, `congelarOpcoes` em `abrirConexaoConferida`, `flagsDoNodeRecusadas`, `lerArquivoRegular` por descritor (`O_NONBLOCK` e `fstat`), `tests/unit/apoio/certificados.ts`, os CT-H21, CT-H22 e CT-H25 emendados e os CT-H27 e CT-H28. Resíduo declarado: a sabotagem S19 (o postgres.js sem `servername`) passa calada.
- **B (0.20.10, só ensaio):** `git diff 3375160 d06fd0a -- qa/`: a AVS05c por `pg_get_functiondef` e `pg_depend`, com dois controles em `pg_temp`; a PRV12e (as 13 `security invoker` de `privado` executáveis por `authenticated`); as AVS06 pelo `pg_blocking_pids`, com a AVS06d sem espera de trava nenhuma; as Provas 74 a 77.

Nada rodou contra Supabase ou Vercel reais. O postgres.js foi lido em `node_modules/postgres/src/` (3.4.10), e o Node, na fonte embutida do binário 22.23.5 (`process.binding('natives')`). Tudo o que está dito sobre o comportamento dos dois foi executado contra servidores falsos locais, salvo onde marcado **a verificar** (R4).

## 1. Veredito

**Aprovada com ressalvas: nenhum achado alto, médio nem baixo; quatro informativos.** Os oito achados da 0.20.7 estão corrigidos. Nenhum dos contornos tentados abre conexão sem TLS fora do banco local, nem muda o que o portão julgou, sem acrescentar uma linha de código aos scripts.

- **Host local.** Só `localhost` e `127.0.0.1` exatos passam sem TLS. Executado com 12 formas, todas recusadas sem TLS: maiúsculas, ponto final, `127.1`, `2130706433`, `0x7f.0.0.1`, `127.000.000.001` e a codificação por `%` (seção 3.1).
- **Congelamento.** Ele fecha o `.options`. `Object.defineProperty`, `Object.setPrototypeOf` e `Reflect.set` no julgado falham, e o postgres.js não escreve nesse nível (seção 3.2). O que sobra é o processo, sempre com uma linha nova no script. Essa linha pode desligar a conferência do nome (`tls.checkServerIdentity`) ou redirecionar o `localhost` (`dns.lookup`). Também pode pôr um `socket` no `Object.prototype` antes da chamada. Neste último caso o portão aprova um julgado congelado com um `socket` próprio que ele não confere, e a senha vai a outro endereço. Nenhum teste recusa essas linhas (R0210-02, na classe da R0207-02).
- **Flags do Node.** Não achei flag que passe (seção 3.3). O `i++` depois de `--env-file` engole o argumento seguinte sem conferir a forma. No Node 22.23.5 isso bate com o que o Node faz, mas nas outras versões está a verificar (R0210-04).
- **`--ca-postgres`.** Recusa FIFO, link para FIFO, `/dev/tty`, `/dev/ptmx`, `/dev/zero` e `/proc/kmsg`, cada um em até 1 ms. Nenhum travou (seção 3.4).
- **S19.** A explicação da spec está errada. No Node 22.23.5, sem `servername`, o nome do certificado continua conferido contra o host da conexão. Só o SNI se perde (executado). A S19 literal é, para a verificação do nome, uma sabotagem equivalente. A sabotagem perigosa é outra: o `servername` fixo em `localhost`. Ela passa calada pela suíte (160 de 160) e, com host por nome, entrega a senha a um servidor com certificado de `localhost`. As duas têm teste barato (R0210-01).
- **Parte B.** Os controles em `pg_temp` provam a busca. Tirar o `"?` do braço do texto, ou quebrar o braço da dependência, derruba a AVS05c pelo controle certo (seção 4.1). Sobra uma forma que a busca pelo texto não vê: um comentário entre o nome e o parêntese numa função `plpgsql` (R0210-03, executado). A AVS06d não falha à toa só por lentidão: rodou sob carga muitas vezes, sem falha (seção 4.2). A PRV12e e a Prova 77 fazem o que dizem.

**Portão de release.** A 0.20.9 e a 0.20.10 podem seguir ao portão. Nenhum dos quatro achados impede o primeiro provisionamento. A PEND-235 (a CA e o `sslmode` reais do Supabase) continua pré-requisito do primeiro provisionamento de cliente. O revisor humano continua obrigatório (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 0 |
| Baixa | 0 |
| Informativa | 4 (R0210-01 a R0210-04) |

### 1.1 Situação dos achados da 0.20.7

| Achado | Situação |
| --- | --- |
| R0207-01 (baixa) | **Corrigido**: host exato sem TLS e mensagem própria para o ponto final (seção 3.1) |
| R0207-02 (informativa) | **Corrigido** no que foi pedido (o julgado congelado, e o CT-H25 recusa `.options` por ponto, colchete e desestruturação). Resíduo de processo: R0210-02 |
| R0207-03 (informativa) | **Corrigido**: lista permitida em `execArgv`. Resíduo de forma: R0210-04 |
| R0207-04 (informativa) | **Corrigido**: um descritor só, `O_NONBLOCK` e `fstat` |
| R0207-05 (informativa) | **Corrigido**: configuração própria do `openssl`. Os 160 testes do provisionamento passam também na cópia (seção 5) |
| R0207-06 (informativa) | **Corrigido** para `begin atomic` e nome entre aspas. Resíduo: o comentário (R0210-03) |
| R0207-07 (informativa) | **Corrigido**: PRV12e com a lista das 13 e a Prova 76 |
| R0207-08 (informativa) | **Corrigido**: nome errado com a CA certa no CT-H22. Resíduo: o `servername` fixo (R0210-01) |

## 2. O que foi rodado

Tudo no worktree em `d06fd0a`, com os `node_modules` do checkout principal por link simbólico, porque o `package-lock.json` é idêntico. O link foi removido antes do commit. A regressão rodou ao mesmo tempo que outras execuções, todas com porta aleatória e pasta temporária própria: o `db:ensaio`, o `npm test`, quatro rodadas do vitest das sabotagens SA e seis ensaios inteiros das sabotagens SB e SC. A SC1 e a SC2 rodaram duas vezes, porque a primeira cópia não tinha as fixtures e parou no `sla.sql`. A máquina estava carregada durante toda a regressão.

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | saída 0 nas duas |
| `npm test` (Node 22.23.5) | 93 arquivos, 1876 testes, saída 0 |
| `npm run scan` | os quatro scanners, saída 0 |
| `npm run db:ensaio` | 2475 de 2475 (bateria 479 de 479), em 27 s, com a regressão rodando ao lado |
| `npm run db:ensaio:regressao` | ver seção 6 |
| 12 formas do host local sem TLS contra `conferirUrlDoPostgres` | só `localhost` e `127.0.0.1` exatos aceitos |
| contornos do congelamento, num script de prova fora do repositório, contra servidores falsos locais (seção 3.2) | o julgado não muda; `tls.checkServerIdentity` e `dns.lookup` trocados mandam a senha |
| `servername` real, ausente e fixo em `localhost`, numa cópia do postgres.js, com host `localhost` e com host por nome resolvido por `dns.lookup` trocado (seção 3.5) | só o fixo deixa a senha sair; o ausente só perde o SNI |
| `lerCaDoPostgres` com dispositivos e `/proc/kmsg` | todos recusados em até 1 ms |
| linhas de comando do `node` com `--env-file` em formas estranhas | nenhuma flag passa (seção 3.3) |
| oito sabotagens próprias (seção 5) | seis pegas, duas caladas (R0210-01, R0210-03) |

## 3. Parte A: a conexão do operador

### 3.1 Host local exato

`hostLocal` compara o `hostname` cru do WHATWG URL. Num esquema não especial (`postgresql://`), o URL não normaliza nada, e é esse texto que o postgres.js entrega ao `net.Socket.connect`. Executado contra `conferirUrlDoPostgres`, com `sslmode` ausente:

| Host | Resultado |
| --- | --- |
| `localhost`, `127.0.0.1` | aceito sem TLS |
| `LOCALHOST`, `localhost.`, `127.0.0.1.` | recusado (o ponto final, com a mensagem própria) |
| `127.1`, `2130706433`, `0x7f.0.0.1`, `127.000.000.001` | recusado |
| `127.0.0.%31`, `localhost%2E`, `loc%61lhost` | recusado |

As formas numéricas alternativas, com `verify-full`, não são IP para o `isIP`. Por isso passam pelo portão como nome. Mas o certificado teria de trazer o nome nessa mesma forma, e o cliente falha fechado.

### 3.2 R0210-02 (informativa): o congelamento fecha o `.options`, não o processo

**O que está fechado (executado com o postgres.js 3.4.10 real e o `ambiente.ts` do worktree):**

- `Object.defineProperty(options, 'socket', ...)`, `Object.defineProperty(options.ssl, 'checkServerIdentity', ...)` e `Object.setPrototypeOf(options, {...})` lançam `TypeError`. `Reflect.set(options.ssl, 'rejectUnauthorized', false)` devolve `false`.
- Depois disso, o cliente julgado, contra um servidor com a folha de outro nome, recusa com `ERR_TLS_CERT_ALTNAME_INVALID`, e nada chega ao servidor.
- `socket`, `path` e `pass` são chaves próprias do objeto que o `parseOptions` devolve (com `undefined` quando ausentes). Um `socket` posto no `Object.prototype` **depois** da chamada não é lido por elas.
- O postgres.js não escreve em chave do `.options` congelado: as únicas escritas `options.<chave> =` em `src/` são do `this.options` da consulta (`query.js`).

**O que continua aberto, sempre com uma linha nova num dos dois scripts:**

| Linha acrescentada | Executado | Quem barra hoje |
| --- | --- | --- |
| `postgres({ ...sql.options, ssl: false })` | o `parseOptions` devolve tal qual o objeto que tem `shared`, sem conferir nada; o cliente novo conectou sem TLS e a senha chegou ao falso | o CT-H25, pela fonte (`postgres(` e o import do pacote) |
| `tls.checkServerIdentity = () => undefined` | o `tls.connect` do Node lê esse export a cada conexão; o cliente julgado conectou ao servidor de outro nome e mandou a senha | nada |
| `dns.lookup` trocado | a conexão julgada a `localhost`, sem TLS, foi a `127.0.0.2`, e a senha chegou ao falso de lá | nada |
| `Object.prototype.socket = () => net.connect(<porta>, '127.0.0.2')` **antes** de `abrirConexaoConferida`, com URL a `localhost:5432` sem TLS, e removido logo depois | o `parseOptions` lê `o.socket` do literal `opcoes`, que herda do `Object.prototype`, e grava a função como chave própria do `.options`. O congelamento a preserva, e o `conexaoConfere` não julga `socket`. O portão aprovou, e a senha chegou ao falso em `127.0.0.2`, noutra porta. Pela mesma herança, o `parseOptions` lê `pass`, `types`, `transform`, `onparameter` e as chaves de `defaults` (`debug`, por exemplo) pelo operador `in` | nada |
| `Reflect.get(conexao.sql, 'options')`, `conexao.sql['opt' + 'ions']` | o regex do CT-H25 não pega nenhuma das duas (sem efeito sobre o julgado, que está congelado) | nada |

É a mesma classe da R0207-02: quem acrescenta código ao script pode fazer qualquer coisa. O congelamento fecha o que a revisão anterior executou (a mutação do julgado). A linha do `Object.prototype` é a que mais se aproxima do portão: o que ele aprova já traz o desvio, congelado. Mas também exige uma linha nova, ou uma dependência carregada antes que polua o protótipo. O `--require`, o `--import` e o `NODE_OPTIONS` são recusados antes de qualquer conexão. Hoje, nenhum dos dois scripts importa `node:tls`, `node:dns` nem `node:net`. Só o `ambiente.ts` importa `isIP` de `node:net`.

**Correção proposta.** Duas linhas fecham a herança. Montar `opcoes` em `abrirConexaoConferida` sobre `Object.create(null)`, para o `parseOptions` não herdar nada. E exigir no `conexaoConfere` que `socket` seja `undefined` e que `debug` seja `false`, com um caso no CT-H28 que ponha `socket` no `Object.prototype` antes da chamada. Também declarar na seção 20 o resíduo: a garantia vale para o `.options`, não para o processo. A defesa contra uma linha deliberada no script é a revisão do diff. É barato estender o teste pela fonte do CT-H25 nos dois scripts: recusar o import de `node:tls`, `node:dns`, `node:net` e `node:https`, `Reflect.` e a chave `fabrica` na chamada de `abrirConexaoConferida`. O parâmetro do dublê está na assinatura de produção, e um script que o passe julga o `.options` do dublê, não o do cliente que usa.

### 3.3 Flags do Node e R0210-04 (informativa): o argumento seguinte é engolido sem conferir a forma

Executado com o Node 22.23.5, imprimindo `process.execArgv`:

| Linha de comando | O Node faz | `flagsDoNodeRecusadas` |
| --- | --- | --- |
| `--env-file --import=./x.mjs` | toma `--import=./x.mjs` como arquivo e sai ("not found") | não chega a rodar |
| `--env-file -r x` | toma `-r` como arquivo e sai | não chega a rodar |
| `--env-file-if-exists --tls-keylog=...` | toma a flag como arquivo inexistente e sai ("requires an argument") | não chega a rodar |
| `--env-file=` (vazio) | sai ("not found") | não chega a rodar |
| `--env-file=<(echo X=1)` | lê `/dev/fd/63` | aceita. Executado com `env -i`: `divergenciasDoAmbiente` relê o pipe já esgotado, acha o arquivo vazio, e a variável que veio dele cai em "vem do shell". Falha fechado |
| `--env_file=a.env` | aceita calado (no 22.23.5 a variável não foi carregada) | recusa (não é a forma exata): falha fechado |
| `--experimental-default-config-file` | aparece em `execArgv` | recusa |
| `--` antes do script | some de `execArgv` | nada a julgar |
| flags depois do script | vão para `process.argv`, e o Node não as interpreta | nada a julgar |

A coluna do meio foi executada. A da direita é leitura do código, salvo a linha do `<(...)`, executada. O `NODE_OPTIONS` não aparece em `execArgv` e é recusado pelo nome. O shebang não conta, porque o runbook roda `node <script>`. Não achei flag que passe.

O resíduo é de forma. Depois de `--env-file` e de `--env-file-if-exists` sem `=`, o `i++` pula o argumento seguinte, seja qual for. Isso só está certo enquanto o Node também consome esse argumento como arquivo. Foi executado no 22.23.5. No 24 e no 26, que o `engines` aceita, está **a verificar**. Se uma versão passar a recusar valor que comece com `-` e a interpretar a flag, ela sairia com erro antes do script. É provável que não haja furo, mas a garantia depende do Node. Hoje não há teste com `['--env-file', '--import=x']`.

**Correção proposta.** Recusar o argumento seguinte que comece com `-` (o operador não tem arquivo de ambiente com esse nome) e acrescentar o caso ao CT-H27. Barato e independente da versão. A carga automática de `node.config.json` sem flag não existe no 22.23.5. Se uma versão futura a fizer padrão, ela não aparece em `execArgv`: fica a verificar junto da matriz da CI.

### 3.4 `--ca-postgres` por descritor

O `fstat` julga o arquivo que o descritor abriu, e a leitura é por ele. Executado com `lerCaDoPostgres` num processo filho:

| Caminho | Resultado |
| --- | --- |
| `/dev/tty`, `/dev/ptmx`, `/dev/zero` | "não é um arquivo regular", 0 a 1 ms |
| `/proc/kmsg` (arquivo regular para o `fstat`, cuja leitura bloqueia) | "não é um arquivo regular", 1 ms. Separado à parte, como root: o `open` passa, o `fstat` diz regular, e a leitura falha com `EAGAIN`, por causa do `O_NONBLOCK`, e cai no `catch`. Sem a flag, a leitura esperaria a próxima mensagem do kernel. O `O_NONBLOCK` protege também aqui, não só no FIFO |
| `/proc/self/status` | "nenhum certificado PEM" |

Duas observações, sem achado. O `O_NONBLOCK` não evita o efeito do próprio `open` de um dispositivo: um terminal aberto sem `O_NOCTTY` pode virar o terminal de controle de um processo sem um, e há drivers que agem no `open`. O caminho é escolhido pelo operador, e o portão roda antes de qualquer conexão. Acrescentar `O_NOCTTY` custa uma constante. Também não há teto de tamanho: o Node recusa acima de 2 GiB (`ERR_FS_FILE_TOO_LARGE`, que cai no `catch`).

### 3.5 R0210-01 (informativa): a S19 está mal explicada, e o `servername` fixo passa calado

**O que a spec diz.** "Sem `servername`, o `tls.connect` confere o nome contra `localhost`, que é o host do teste."

**O que o Node 22.23.5 faz** (fonte embutida, `internal/tls/wrap`, e executado). A identidade conferida é `getSessionServerIdentity(options)`:

```js
return options?.servername || options?.host || options?.socket?._host || 'localhost';
```

O `net.Socket.connect` grava `self._host = host` só quando o host não é IP (`lib/net.js`, `lookupAndConnect`). Com host por nome e sem `servername`, o nome é conferido contra o host da conexão. Com host IP, a conferência cai em `localhost`, que é o comportamento da seção 19, e o portão já recusa IP fora do banco local.

**Executado** numa cópia do postgres.js, com um servidor falso que guarda o SNI recebido. Os nomes saem de `dns.lookup` trocado no próprio processo: o `net` lê `dns.lookup` a cada conexão. A folha é sempre a de `localhost`, assinada pela CA passada em `--ca-postgres`.

| `servername` no `secure()` | Host da URL | SNI recebido | Resultado |
| --- | --- | --- | --- |
| real (`socket.host`) | `localhost` | `"localhost"` | TLS fecha, 28P01 |
| real | `db.feedsm-teste.invalid` | não observado (o cliente recusou o certificado antes do `secure` do servidor) | `ERR_TLS_CERT_ALTNAME_INVALID`, 0 byte depois do TLS |
| ausente (a S19) | `localhost` | `false` | TLS fecha, 28P01 |
| ausente (a S19) | `db.feedsm-teste.invalid` | não observado | `ERR_TLS_CERT_ALTNAME_INVALID`, 0 byte |
| fixo `'localhost'` | `localhost` | `"localhost"` | TLS fecha, 28P01 |
| fixo `'localhost'` | `db.feedsm-teste.invalid` | `"localhost"` | **TLS fecha e a senha sai** (91 bytes: StartupMessage e senha) |

Leitura:

- A S19 literal não enfraquece a conferência do nome. Só o SNI se perde. Num pooler que roteie pelo SNI, ela falharia fechado. É uma sabotagem equivalente para a segurança, e a linha da spec deve dizer isso, não "confere contra `localhost`".
- A sabotagem que importa é o `servername` errado. Na suíte atual, toda conexão é a `localhost`, e o `servername` fixo em `localhost` passa calado: SA1, 160 de 160 (seção 5). Com ele, o cliente aceita qualquer certificado de `localhost` emitido pela CA para um host de produção. Hoje isso não acontece com o postgres.js 3.4.10. É uma lacuna de prova para a próxima versão do pacote, não um furo do código.

**Correção proposta, barata e sem depender do `/etc/hosts`:**

1. Na suíte do servidor falso, guardar `tls.servername` no evento `secure` e exigir `"localhost"` no caso do TLS fechado. Isso pega a S19 literal.
2. Um caso com host por nome que não seja `localhost` (por exemplo `db.feedsm-teste.invalid`), resolvido por `dns.lookup` trocado só durante o teste (`vi.spyOn` no objeto de `node:dns`, que o `net` relê a cada conexão). Com a folha de `localhost` e a CA certa, o resultado esperado é `ERR_TLS_CERT_ALTNAME_INVALID` sem nada recebido. Com a folha do próprio nome, o TLS fecha e chega o 28P01. Isso pega o `servername` fixo. Executado em Node puro; dentro do vitest, o efeito do `spyOn` sobre o `net` está a verificar.
3. Corrigir a linha S19 da seção 20.

## 4. Parte B: o ensaio

### 4.1 AVS05c e R0210-03 (informativa): o comentário entre o nome e o parêntese

**Os controles provam a busca.** O alvo antigo e o controle passam pela mesma expressão (o `cross join` com `a.alvo`). Sabotei a busca, não o banco, numa cópia do `avisos.sql`, com o ensaio inteiro:

| Sabotagem da busca | Resultado |
| --- | --- |
| SC1: o braço do texto sem o `"?` (`a.alvo \|\| '\s*\('`) | **pega**: AVS05c cai pelo controle com aspas (`avs_controle_com_aspas:false/false`), 2474 de 2475 |
| SC2: o braço da dependência só com `deptype = 'a'` (nunca casa) | **pega**: AVS05c cai pelo controle atômico (`avs_controle_atomico:true/false`), 2474 de 2475 |

Na SC1, o controle atômico continua achado pelo texto, porque o `pg_get_functiondef` de um corpo `begin atomic` sai deparsado e canônico. A busca pela dependência é redundante para essa forma e só serve de segunda linha. Para a Prova 74 isso não importa, porque ela cai pelos dois braços.

**O que a busca não vê.** SB1, executado: uma migração a mais (99 migrações contra 98 na linha de base) com uma função `plpgsql` que chama `privado.avisar_seguranca_da_conta /* comentário */ (...)`. O ensaio passa 2475 de 2475. O `\s*` não cobre comentário, e o corpo `plpgsql` não grava `pg_depend`. As outras lacunas já estão declaradas no cabeçalho: SQL dinâmico com o nome em pedaços, política e visão. A visão `avs_chamadas` só olha `public`, `privado` e o `pg_temp` da sessão. Uma chamadora noutro schema (por exemplo `teste` ou `extensions`) também fica de fora, e isso não está escrito. Achei no detalhe um `ultimo` do `pg_temp`, de outro arquivo do ensaio, contado como controle com `false/false`. É inofensivo, porque os controles são contados pelo nome.

**Correção proposta.** Tirar os comentários antes do regex, por exemplo `regexp_replace(c.definicao, '/\*.*?\*/|--[^\n]*', ' ', 'g')`, a conferir no ensaio. A alternativa é procurar o nome como palavra (`\m"?alvo"?\M`) sem exigir o parêntese, aceitando o falso positivo de um comentário que cite o nome. Acrescentar a Prova 78 com a forma da SB1 e escrever no cabeçalho que só os três schemas são olhados.

### 4.2 AVS06: a espera pelo bloqueador e a AVS06d

A forma nova está certa. A espera só conta quando é de linha (`transactionid` ou `tuple`) e a conexão 1 está em `pg_blocking_pids` da 2. Qualquer espera de trava fica registrada em `avs.qualquer_espera`, e a última leitura vai ao detalhe.

**A AVS06d pode falhar à toa num runner lento?** A lentidão sozinha não cria espera de trava. Quando a conexão 2 começa, a 1 já terminou o comando e está parada na transação. Só seguram travas as que o comando da 1 tomou, e elas não conflitam entre tipos diferentes: a chave de `privado.janelas_de_aviso` inclui o tipo, e as travas de chave estrangeira em `perfis` são compartilhadas. A trava consultiva do limite de e-mail não é tomada para aviso isento. `privado.motivo_de_retencao_de_email` devolve nulo pela isenção antes de chamar `privado.travar_endereco_de_email`. E a espera dela (20261217100600, lida) é `pg_try_advisory_xact_lock` repetido com `pg_sleep(0.02)`, que no `pg_stat_activity` aparece como `Timeout`/`PgSleep`, não como `Lock`. O laço sai quando a 2 termina, e o teto de 5 s só conta se a 2 ficar presa. Sobra um caso teórico: um terceiro backend com trava conflitante no mesmo instante. Por exemplo, o autovacuum (ligado no ensaio, porque o `rodar.sh` não o desliga) truncando o fim de `fila_envios` com `AccessExclusiveLock`. Se acontecer, o detalhe mostra o tipo e o bloqueador.

Evidência: a AVS06d passou em cada ensaio desta revisão que não a sabotava. Foram o `db:ensaio`, a SB1, a SC1 e a SC2, mais uma vez em cada prova da regressão que não a derruba (seção 6). Tudo com a regressão e até dois outros ensaios rodando ao mesmo tempo.

**A forma nova pega a sabotagem certa.** SB2, executado: uma trava consultiva por pessoa afetada (`pg_advisory_xact_lock(hashtext(p_afetado::text))`) no começo de `privado.avisar_seguranca_por_tipo`. O e-mail continua um só por tipo, mas a vez é serializada entre tipos diferentes. Caem as AVS06a a AVS06d (2471 de 2475). A AVS06d cai pelo `qualquer_espera` (`Lock/advisory` pelo pid da conexão 1), e as três primeiras pela espera que não é de linha.

### 4.3 PRV12e e Prova 77

A PRV12e repete a forma da PRV12d para as `invoker`: a lista das 13 por nome e tipos dos argumentos, e o `count(*) > 0` para não passar no vazio. O `has_function_privilege` conta também a concessão a `public`. Por isso, pela leitura (não executado), uma `invoker` nova sem `revoke ... from public` cai aqui. A Prova 76 concede uma de fora e derruba só a PRV12e. A lista não amarra o corpo: uma `invoker` da lista recriada com outro corpo continua passando. Isso é aceitável, porque roda com o privilégio de quem chama. `anon` e `service_role` estão na PRV12, que não aceita nenhuma.

A Prova 77 tira `p.ativo` da cópia vigente de `privado.usuario_ativo` e espera AUT12, AUT13, TAD20e e m6, que é o conjunto que a revisão da 0.20.7 executou (S6).

## 5. Sabotagens próprias

As sabotagens da parte A rodaram numa cópia da árvore (`git ls-files`), com os pacotes por link e o postgres.js copiado, nos quatro arquivos de teste do provisionamento (160 testes). As da parte B rodaram com `qa/banco/rodar.sh` inteiro: as SB, com `MIGRACOES` apontando para uma cópia das migrações; as SC, numa cópia de `qa/`. Nada foi mudado no worktree nem nos `node_modules` do checkout principal. Ao fim, a linha do `servername` de `node_modules/postgres/src/connection.js` foi conferida igual à original.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| SA1 | postgres.js com `servername: 'localhost'` fixo no `secure()` | **passa calada**: 160 de 160 (R0210-01) |
| SA2 | `congelarOpcoes` sem o `Object.freeze` raso do `.options` (os aninhados continuam congelados) | **pega**: três testes do CT-H28 |
| SA3 | `sslmodeAceito` aceitando qualquer `sslmode` no host local (`require` em `localhost`) | **pega**: CT-H21 e CT-H22 |
| SA4 | `conexaoConfere` sem `!o.path` | **pega**: CT-H18 e CT-H25 |
| SB1 | migração a mais com chamadora `plpgsql` de `privado.avisar_seguranca_da_conta` e um comentário entre o nome e o parêntese | **passa calada**: 2475 de 2475 (R0210-03) |
| SB2 | trava consultiva por pessoa afetada no começo de `privado.avisar_seguranca_por_tipo` | **pega**: AVS06a a AVS06d (seção 4.2) |
| SC1 | a busca pelo texto da AVS05c sem o `"?` | **pega**: AVS05c, pelo controle com aspas |
| SC2 | a busca pela dependência da AVS05c que nunca casa | **pega**: AVS05c, pelo controle atômico |

Fora da tabela, sem ser sabotagem do código: a S19 literal (o `servername` ausente) com host por nome continua recusando o nome errado (seção 3.5), e os contornos do processo da seção 3.2.

Limpeza: os scripts de prova criaram pastas `/tmp/s19-*` e `/tmp/contornos-*` com chaves de teste, todas apagadas. As cópias e os logs ficaram no scratchpad da sessão, fora do repositório. Nenhum Postgres ficou rodando. As pastas `feedsm-*` que restam em `/tmp` são de antes desta revisão e não foram tocadas.

## 6. Regressão

A regressão rodou inteira em `d06fd0a`: **77 de 77 provas pegaram o furo, saída 0, nenhum `❌`**, em 31 min 49 s. Rodou junto com o `db:ensaio`, o vitest e os ensaios das SB1, SB2, SC1 e SC2. As provas novas falharam exatamente nas verificações anunciadas:

| Prova | Falharam |
| --- | --- |
| 74 (chamadora `begin atomic`) | AVS05c |
| 75 (chamadora com o nome entre aspas) | AVS05c |
| 76 (`privado.ip_reservado(inet)` concedida a `authenticated`) | PRV12e |
| 77 (sem `p.ativo` em `privado.usuario_ativo`) | AUT12, AUT13, TAD20e, m6 |

As provas que já derrubavam a AVS05c (71) e a PRV12d (73) seguem com os mesmos conjuntos. A AVS06d só caiu na Prova 25, a esperada (sem a isenção, o e-mail nasce retido). Nas outras 73 passadas do ensaio inteiro dentro da regressão, ela passou, todas com carga na máquina.

## 7. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova | R0210-01 | No servidor falso do CT-H22, guardar o SNI e exigir `"localhost"`; caso com host por nome resolvido por `dns.lookup` trocado no teste (folha de `localhost` recusada, folha do nome aceita); corrigir a linha S19 da seção 20 da spec (a S19 literal só perde o SNI; a perigosa é o `servername` fixo) |
| PEND nova | R0210-02, R0210-04 | `opcoes` de `abrirConexaoConferida` com protótipo nulo, e o `conexaoConfere` exigindo `socket` indefinido e `debug` falso (caso no CT-H28 com `socket` no `Object.prototype` antes da chamada); declarar na seção 20 que o congelamento vale para o `.options`, não para o processo; o CT-H25 recusando nos dois scripts os imports de `node:tls`, `node:dns`, `node:net` e `node:https`, `Reflect.` e a chave `fabrica`; `flagsDoNodeRecusadas` recusando o argumento seguinte que comece com `-`, com o caso no CT-H27 |
| PEND nova | R0210-03 | AVS05c sem os comentários antes do regex (ou o nome como palavra), Prova 78 com a forma da SB1, e o cabeçalho dizendo que só `public`, `privado` e o `pg_temp` são olhados |
| Opcional | seção 3.4 | `O_NOCTTY` no `open` de `lerArquivoRegular` |
| A verificar (junto da matriz da CI) | R0210-04 | No Node 24 e no 26: `--env-file` seguido de argumento com `-` continua consumido como arquivo; nenhuma configuração do Node carregada sem flag |
