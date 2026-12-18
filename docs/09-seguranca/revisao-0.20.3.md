# Revisão de segurança e banco da 0.20.3

Revisor: agente de segurança e banco do squad, sem participação na escrita da 0.20.3 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base: `git diff e043a09 f171883`. São seis migrações (`20261222100000` a `20261222100500`), `qa/banco/avisos.sql`, as Provas 64 a 68, as listas ajustadas das Provas 25, 30, 36, 37, 38, 43, 46, 47, 48 e 50, a leitura `public.ler_modo_de_cadastro`, a TELA-204 por modo, o `matcher` do `proxy.ts` por nome exato com o teste que o remonta do disco, os elos da ADR 0046 na spec 0003 e na SD-017 e os textos corrigidos. Pendências tratadas: PEND-263, 285, 296, 308, 327, 328 e 329. Contexto lido: `docs/00-controle/pendencias.md`, R0020-17 em `docs/09-seguranca/revisao-spec-0020.md`, R0021-37 e R0021-46 em `docs/11-design/revisao-spec-0021.md` e `docs/09-seguranca/reconferencia-0.20.2.md`.

Nada rodou contra Supabase ou Vercel reais. O banco rodou no Postgres 16 local do ensaio. As telas rodaram contra o Supabase falso do e2e.

## 1. Veredito

**Aprovada com duas ressalvas: uma média e uma baixa, as duas de prova.** O código faz o que as pendências pedem, e não achei furo explorável. `privado.avisar_seguranca_por_tipo` usa texto fixo de verdade. A janela é por destinatário, pessoa afetada e tipo, e só a função a grava. O reenvio não a move, um tipo não segura outro, e o desbloqueio sem tentativa não abre janela. Tipo desconhecido é recusado, e ninguém além do dono executa a função. Medi a concorrência com duas conexões de verdade: duas chamadas simultâneas mandam um e-mail só, e nenhuma perde a janela. As quatro cópias dos chamadores partem da última versão e só trocam a chamada do aviso. Nenhuma guarda caiu, inclusive a reautenticação da 0.20.0. As formas de linha que as provas procuram continuam iguais. A Prova 64 cobre a decisão de não recriar as duas funções antigas, e nenhum caminho ainda as chama (seção 4).

As ressalvas são lacunas de prova, não de código:

- **R0203-01 (média).** A garantia "duas chamadas simultâneas mandam um e-mail só" está no cabeçalho da migração e no AGENTS.md, mas nenhuma verificação a prova. Troquei a tomada atômica da vez por "decide e depois grava". Com essa troca, o ensaio inteiro passa (2456 de 2456). No laboratório, a mesma troca manda dois e-mails nas duas corridas.
- **R0203-02 (baixa).** A guarda da conta ativa em `public.ler_modo_de_cadastro` não tem prova. Sem ela, o ensaio inteiro passa.

Há mais um achado baixo, de defesa em profundidade: as duas funções antigas continuam no banco sem chamador, e nenhuma verificação impede que uma migração futura volte a chamá-las (R0203-03).

**Portão de release.** A 0.20.3 pode seguir ao portão. O R0203-01 deve entrar antes da próxima mudança em `avisar_seguranca_por_tipo`, porque hoje uma regressão da atomicidade passaria calada. O portão continua dependendo do CT-D13 num projeto real e do revisor humano (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 1 |
| Baixa | 2 |
| Informativa | 1 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` | sem erro, 0 vulnerabilidades |
| `npm run lint && npm run typecheck && npm test` | os três passam; 92 arquivos, 1791 testes |
| `npm run db:ensaio` | `TOTAL=2456 PASSOU=2456 FALHOU=0`, saída 0, 23 s |
| `npm run db:ensaio:regressao` (completo, as 68 provas) | as 68 provas com ✅ (cada uma falha exatamente nas verificações esperadas, entre elas as listas novas das 25, 30, 36, 47 e 48 e as Provas 64 a 68), saída 0, 1618 s |
| `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e` (completo, com build) | "2559 verificações, 0 falha(s)", saída 0, 383 s; ao fim, nenhum processo nas portas 3999, 54398 e 54399 |
| Sabotagens próprias no ensaio completo (seção 5) | quatro; duas são pegas, duas passam caladas (R0203-01 e R0203-02) |
| Concorrência com duas conexões pelo `dblink` (seção 3.2) | um e-mail por corrida com a função vigente; dois com a sabotagem C |
| Arquivo novo em `public/marca/` sem mudar o `proxy.ts` | o unitário cai em dois testes (seção 6) |
| Travessão (R17) neste parecer | sem acusação |

`provar-regressao.sh` não aceita escolher provas: ele roda as 68 em sequência. Rodei tudo em segundo plano.

## 3. `privado.avisar_seguranca_por_tipo` (20261222100000)

### 3.1 O que conferi

| Pedido | Evidência | Situação |
| --- | --- | --- |
| Texto fixo, sem `modelos_mensagem` | `20261222100000_cria_aviso_de_seguranca_por_tipo.sql:83-104`: título, texto e complemento são constantes de um `case`. Os únicos valores variáveis são `perfis.email` e a lista de `papeis_usuario`, que tem `check` | ok; AVS01a a AVS01d e PRV09i neutralizam o modelo e conferem o texto |
| Janela por destinatário, pessoa e tipo, gravada pela própria função | `:123-127`: `insert ... on conflict (destinatario_id, afetado_id, aviso) do update ... where j.ultimo_email_em <= now() - interval '10 minutes' returning true` | ok; a chave primária de `privado.janelas_de_aviso` é a tripla (`20261220100100:69-75`) |
| O reenvio não move a janela | a função não lê `fila_envios`; `public.reenviar_envio` só aceita `falhou` e `dead_letter` (`20261217101200:37`), e a linha suprimida não volta | ok; AVS04a e Prova 65 |
| Um tipo não segura outro | o tipo entra na chave. Os tipos da função (`papeis_alterados`, `segundo_fator_*`) não colidem com os de `avisar_seguranca_em_texto_fixo` (`fatores_mudaram`, `senha_trocada`, `20261221100100:44`) | ok; AVS02a e AVS02b; a minha sabotagem A (chave sem o tipo) derruba seis verificações |
| Desbloqueio sem tentativa não abre janela | `:110-112` sai antes do laço; os chamadores passam `v_removidas > 0` (`20261222100400:47` e `:83`) | ok; AVS03a e AVS03b; a minha sabotagem B derruba as duas |
| Isenção do limite de 20 por hora | `conta.seguranca` continua na lista de `privado.email_conta_no_limite` (`20261217100500:33`). O teto por par fica em no máximo um e-mail por tipo a cada 10 minutos (quatro tipos, e o suporte divide a janela com o desbloqueio). Nenhum tipo se repete em laço por quem está de fora: o bloqueio exige a chave cheia, e o cadastro exige fator novo da própria pessoa | ok (R0017-12 continua atendido) |
| Tipo desconhecido recusado | `:67-70`, 22023 | ok; AVS05a |
| `security definer` com `search_path` | `:53` `set search_path = ''`; tudo é qualificado (`gen_random_uuid` e `now` são de `pg_catalog`) | ok |
| Sem grant para `anon`, `authenticated` e `service_role` | `:142-143`; no banco do ensaio, `proacl = {postgres=X/postgres}` | ok; AVS05b |

### 3.2 Concorrência

Rodei três corridas no banco do ensaio, com duas conexões pelo `dblink`. A primeira conexão chama a função numa transação aberta. A segunda chama a mesma função para a mesma pessoa e o mesmo tipo, e espera (`dblink_is_busy = 1`).

| Corrida | Função vigente | Sabotagem C ("decide e depois grava") |
| --- | --- | --- |
| Sem linha de janela; c1 confirma | c1 manda (1), c2 suprime (0) | as duas `pendente` |
| Janela vencida; c1 confirma | c1 manda (1), c2 suprime (0) | as duas `pendente` |
| Sem linha; c1 desfaz | c2 manda (1): a janela não se perde | c2 manda |

Em READ COMMITTED, c2 espera no índice único. Depois que c1 confirma, o `where` do `do update` é reavaliado na versão nova da linha, e c2 suprime. Em REPEATABLE READ, c2 receberia 40001 e a RPC falharia inteira. Isso não acontece pela Data API, que roda em READ COMMITTED (informativo, sem achado).

### 3.3 Os destinatários e o texto dos papéis

A lista de administradores é calculada dentro da função (`:76-79`): administrador ativo menos `auth.uid()`, como na cópia anterior. O texto mostra o e-mail da pessoa afetada no lugar do nome (PEND-296). O e-mail vai só a administradores, que já o leem na lista de usuários. O aviso no app sai sempre e só para perfil ativo e não anonimizado. O e-mail também exclui o lote de demonstração.

## 4. As cópias dos chamadores e as funções antigas

Comparei por `diff` cada cópia nova com a última anterior da mesma função:

| Função | Cópia anterior → nova | Diferença |
| --- | --- | --- |
| `public.registrar_segundo_fator_cadastrado` | 20261218100700 → 20261222100100 | só a chamada do aviso |
| `public.registrar_teto_do_segundo_fator` | 20261218100800 → 20261222100200 | só a chamada do aviso |
| `public.definir_papeis_usuario` | 20261220100200 → 20261222100300 | a chamada do aviso e a leitura de `v_nome`, que saiu; `privado.entrar_na_administracao`, a reautenticação condicional, a confirmação e o corte de sessões estão iguais |
| `public.desbloquear_segundo_fator_usuario` | 20261220100400 → 20261222100400 | só a chamada do aviso; `exigir_administrador_aal2` e `perform privado.exigir_reautenticacao();` estão iguais |
| `privado.desbloquear_segundo_fator_pelo_operador` | 20261219100500 → 20261222100400 | só a chamada do aviso; as duas recusas estão iguais |

As linhas de forma fixa continuam. Uma delas é `  v_uid uuid := privado.exigir_administrador_aal2();`, que a Prova 38 troca e só existe na função do administrador dentro de 20261222100400. Também continuam `perform privado.exigir_reautenticacao();` (Prova 50), `if privado.outros_administradores(p_usuario) > 0 then` e `if not exists (select 1` (Provas 43 e 46, que só casam na função do operador) e `  if v_total < 50 then` (Prova 37). Cada prova confere por `grep` que a troca pegou em todos os arquivos da lista (`|| return 1`). Os cabeçalhos das migrações novas não repetem essas linhas.

**As funções sem chamador.** No banco do ensaio, nenhuma função tem `avisar_seguranca_da_conta(` nem `avisar_desbloqueio_do_segundo_fator(` no corpo (consulta em `pg_proc.prosrc`). `lib/`, `app/`, `scripts/` e os testes também não as chamam. `FUNCOES_DA_CONEXAO_DIRETA` (`scripts/provisionar/conferir-instalacao.ts:53-68`) não as lista. Ninguém além do dono as executa. O modelo `aviso_conta_email` continua lido por `privado.enfileirar_aviso_por_email`, que só avisos que não são de segurança usam (`conta.aviso` e repasse). Nenhum `conta.seguranca` vigente passa por modelo editável. A decisão de não recriá-las está certa, porque recriar faria as Provas 25, 30, 47 e 48 passarem sem a correção. O que falta é uma trava contra uma chamada nova (R0203-03).

## 5. Sabotagens próprias

Cada sabotagem é uma cópia de `supabase/migrations/` com uma troca, rodada pelo `qa/banco/rodar.sh` inteiro (`MIGRACOES=<cópia>`):

| # | Troca | Resultado |
| --- | --- | --- |
| A | a janela gravada e lida sob a chave fixa `'conta'`, sem o tipo | 6 falhas: ENT06a, ENT06c, AVS01b, AVS02a, AVS02b, AVS04a. Pega |
| B | `p_com_email` ignorado (`if false then`) | 2 falhas: AVS03a e AVS03b. Pega |
| C | a vez decidida por `not exists` e gravada depois, em dois comandos | **0 falhas (2456 de 2456)**. R0203-01 |
| D | `ler_modo_de_cadastro` sem `or not privado.usuario_ativo()` | **0 falhas (2456 de 2456)**. R0203-02 |

## 6. `public.ler_modo_de_cadastro` e a TELA-204 (PEND-308)

- **Guarda** (`20261222100500_cria_leitura_do_modo_de_cadastro.sql:29-33`): sessão, conta ativa, MFA satisfeito e papel de administrador. É a mesma guarda de `privado.entrar_na_administracao` (`20261211100100:29-39`), que protege `convidar_usuario`, a gravação que usa este modo.
- **Parecer sobre "MFA satisfeito" no lugar de aal2 (desvio aceito).** Concordo. O valor é um booleano de configuração. A gravação que ele descreve aceita a mesma guarda. A instalação que exige o segundo fator do administrador barra aal1 (TAD20c, Prova 68). Exigir aal2 sem a exigência deixaria o administrador em aal1 com os textos errados, porque a tela cai em "convite". Não vazaria nada a menos. Não é a guarda das RPCs privilegiadas da tabela do RF-D20, e ela não precisa ser.
- **Nada além da coluna.** A resposta é `{"convites_ativos": <boolean>}`, montada pela função. O esquema Zod é estrito (`lib/dados/administracao.ts`). O grant de `public.instalacao` não mudou: o TAD20d confere que a coluna continua fora do select de `anon` e de `authenticated`, e o x014p passou.
- **Falha da leitura.** Ela cai nos textos do convite (`modoDaLeitura`). O aviso de sucesso continua pelo `modo` que o banco devolve ao gravar. Não há efeito de segurança.
- **Lacuna.** A guarda da conta ativa não tem prova (R0203-02).

## 7. O `matcher` por nome exato (PEND-327, R0202-01)

- A entrada geral exclui `_next/static/` pela forma, `_next/image` exato e, por nome exato com âncora `$`, os 11 arquivos de `public/` e os 2 ícones de `app/`. A entrada `/administracao/:path*` continua sem exceção.
- **Arquivo novo quebra o unitário.** Com `public/marca/novo.svg` criado e o `proxy.ts` igual, `tests/unit/proxy-matcher.test.ts` cai em dois testes: "cada arquivo de public/ ... fica fora do proxy" e "a entrada geral é exatamente a lista dos arquivos que existem". Subpasta dentro de uma pasta de `public/` também derruba o teste (`isFile`). O teste compila o `matcher` por `getMiddlewareMatchers` do próprio Next, que diferencia maiúscula de minúscula: o teste confirma isso com `/fontes/ibmplexsans-regular-latin1.woff2`, que passa pelo proxy.
- **Nenhuma página dinâmica sem CSP.** Só ficam fora os caminhos que são um arquivo existente. Um nome inexistente, na forma de um existente, com sufixo ou com prefixo, passa pelo proxy (unitário e `sondaDoMatcher` do e2e, que confere 404 com nonce e correlação com e sem sessão). O e2e passou inteiro.
- **`/administracao`.** Nenhum nome excluído começa por `administracao/`, e a segunda entrada casa com toda forma da área, com ou sem extensão (unitário e `sondaDoAdministracao404`).
- Ícone em subpasta de `app/` (`opengraph-image`, `icon` de segmento) não entra na lista. Por isso passa pelo proxy, o que é o lado seguro (só custa a renovação da sessão).

## 8. Achados

### R0203-01: a atomicidade da vez do aviso não tem prova (média)

**Evidência.** O cabeçalho de `supabase/migrations/20261222100000_cria_aviso_de_seguranca_por_tipo.sql:26-29` e a linha do AGENTS.md sobre os avisos por tipo prometem que duas chamadas simultâneas mandam um e-mail só, porque a vez é tomada num comando (`:123-127`). `qa/banco/avisos.sql` não tem corrida (AVS01 a AVS05 são sequenciais), e nenhuma das Provas 64 a 66 troca a tomada atômica. Medi as duas coisas. A sabotagem C, "decide por `not exists` e grava depois", passa o ensaio inteiro (2456 de 2456). No laboratório, a mesma sabotagem manda dois e-mails `pendente` nas corridas da seção 3.2, e a função vigente manda um.

**Por que importa.** Esse "decide e depois grava" é justamente o padrão que a 0.16.1 e a 0.18.1 tiveram de corrigir em outros lugares (o limite por hora e o limite de taxa). Uma refatoração futura da função, ou uma cópia para um tipo novo, voltaria a ele sem que nenhum teste acusasse.

**Correção.**

1. Uma verificação AVS06 em `qa/banco/avisos.sql`, com duas conexões pelo `dblink`, como o LIM14 e o ENT02. A primeira abre a transação e chama a função. A segunda chama por `dblink_send_query`. A primeira confirma. A verificação exige uma linha `pendente` e uma `suprimida` com `seguranca_na_janela`. Vale repetir com a janela vencida e com a primeira desfazendo (a segunda tem de mandar).
2. Use `lock_timeout` nas duas conexões, para o ensaio não travar.
3. Uma Prova 69 que troca a tomada atômica pelos dois comandos da sabotagem C e espera exatamente a AVS06.

### R0203-02: a guarda da conta ativa de `ler_modo_de_cadastro` não tem prova (baixa)

**Evidência.** `supabase/migrations/20261222100500_cria_leitura_do_modo_de_cadastro.sql:29`, `or not privado.usuario_ativo()`. O TAD20 (`qa/banco/administracao-telas.sql`, final do arquivo) testa o papel (TAD20b) e o MFA (TAD20c), mas não testa conta inativa nem sessão cortada. Sem a guarda (sabotagem D), o ensaio inteiro passa. O AGENTS.md cita essa linha entre as de forma fixa, mas nenhuma prova a procura.

**Impacto.** Baixo. O valor é um booleano de configuração, e a página já exige a conta ativa. Mas esta é a única guarda da função que não tem prova, e o corte de sessões (RF-349) é exatamente o que ela aplica.

**Correção.**

1. Uma verificação TAD20e: um administrador com `perfis.ativo = false` recebe 42501. A mesma verificação cobre uma sessão anterior a `perfis.sessoes_encerradas_em`, montada por `teste.como_sessao`.
2. Uma Prova 69 ou 70 que tira a linha `or not privado.usuario_ativo()` só dessa migração e espera exatamente a TAD20e.

### R0203-03: nada impede uma chamada nova às funções de aviso antigas (baixa)

**Evidência.** `privado.avisar_seguranca_da_conta` (20261217101300) e `privado.avisar_desbloqueio_do_segundo_fator` (20261219100500) continuam no banco. Elas são `security definer`, não têm chamador vigente (seção 4) e ainda leem o modelo `aviso_conta_email`, que a administração edita sem reautenticação. O AGENTS.md pede "nunca as chame", mas nenhuma verificação confere isso. A Prova 64 só pega a volta dos quatro chamadores atuais, não um chamador novo.

**Correção.** Uma verificação AVS05c em `qa/banco/avisos.sql`: nenhuma função fora das duas tem `avisar_seguranca_da_conta(` ou `avisar_desbloqueio_do_segundo_fator(` no `prosrc`. A consulta que usei na seção 4 serve, sobre `pg_proc` com `pg_namespace`. Ela deve exigir também que as funções antigas existam, para não passar no vazio quando as Provas 25, 30, 47 e 48 as removem. Outra saída é rodar a verificação só sob `\if`, quando elas existem. Apagá-las não é opção: as provas antigas passariam sem a correção.

### R0203-04: a vez em REPEATABLE READ falha com 40001 (informativa)

**Evidência.** `20261222100000:123-127`. Numa transação REPEATABLE READ ou SERIALIZABLE, a segunda chamada simultânea recebe `could not serialize access`, e a RPC chamadora falha inteira, com a trilha junto. A Data API e o tique rodam em READ COMMITTED, e a conta do limite por hora já depende disso (AGENTS.md, 0.16.1). Nenhuma ação, só registro. Se um chamador novo rodar fora de READ COMMITTED, ele precisa saber disso.
