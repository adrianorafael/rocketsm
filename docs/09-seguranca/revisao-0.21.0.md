# Revisão de segurança da 0.21.0 (com a 0.20.11 e a 0.21.1)

Revisor: agente de segurança do squad, sem participação na escrita da spec 0022, da 0.21.0 nem da 0.20.11 (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Objeto, em três partes:

- **A (0.21.0 e portão G1 da spec 0022):** `specs/0022-ip-e-limites-de-taxa.md` (proposta) e `git diff 37c79a7 80e92b6`: o IP de quem chama fora da trilha (`concluir_definicao_de_senha` e `registrar_evento_de_acesso`, migrações 20261223100000 e 20261223100100), o fim do balde comum `desconhecido` (`lib/seguranca/ip.ts`, recuperar acesso, tique, saúde) e a reserva atômica antes da credencial na API e no webhook (`criarBloqueioPorFalhas`, `lib/casos-de-uso/integracoes/comum.ts`). Os quatro desvios da seção 8 da spec são julgados um a um (seção 3.5).
- **B (0.20.11):** `git diff 49b5f79 37c79a7`: as correções da `docs/09-seguranca/revisao-0.20.10.md` (SNI e host por nome no CT-H22, opções com protótipo nulo, `socket` e `debug` julgados, CT-H25 com os módulos da rede, argumento depois de `--env-file`, `O_NOCTTY`, AVS05c sem comentários e Prova 78).
- **C (0.21.1, escopo ampliado pelo orquestrador):** `git diff 80e92b6 82ff63f`: PEND-232, PEND-283, PEND-151 e as triagens das PEND-217, 233 e 234, com as emendas das specs 0019 e 0021 julgadas como portão (seção 7).

Os ids desta revisão são R0210c-nn: os R0210-01 a R0210-04 já são da revisão da 0.20.10.

Nada rodou contra Supabase ou Vercel reais. O que está dito sobre o Postgres foi executado num Postgres 16.15 local; sobre o postgres.js, lido em `node_modules/postgres/src/` (3.4.10) e executado contra esse Postgres local. O comportamento da Vercel, do Supabase Auth e do Alertmanager está marcado **a verificar** onde aparece (R4).

## 1. Veredito

**Spec 0022, portão G1: aprovada com ressalvas.** A implementação faz o que a spec pede e fecha as três pendências no que elas dizem: nenhuma RPC da sessão grava o IP de quem chama (salvo o `sessoes_encerradas_outros`, que grava nulo mas não tem verificação; R0210c-05), nenhum limite usa mais o balde `desconhecido`, e a rajada paralela de credenciais erradas não passa de 20. Não achei como alguém de fora fuja do limite da integração: a vaga só volta depois de `integracao_autenticar_*` devolver a origem, e as saídas por exceção que a devolvem não conferem credencial (seção 3.3). O R10 vale: as duas migrações mantêm assinatura, retorno e grants, e o código da 0.20.11 continua funcionando com elas.

As ressalvas são condições de aprovação, presas aos desvios da seção 8:

- **Desvio 2 (vaga ocupada pela válida em andamento):** confirmado (R0210c-02). A spec já cita a fila da conexão de integração (`max: 1`); o que este parecer acrescenta são os números executados, o `Retry-After: 300` para uma condição de milissegundos e a falta de um caso paralelo no CT-J08. Executado: 30 entregas válidas simultâneas do mesmo IP dão 20 respostas 202 e 10 respostas 429 com `Retry-After: 300`. Antes da 0.21.0, nenhuma requisição válida recebia esse 429. **Condição:** mitigar antes da primeira integração real (proposta na seção 3.2), não só observar (P-342).
- **Chave pelo /64 na integração:** é efeito colateral da spec, sem desvio declarado (R0210c-01). Até a 0.20.11 a chave da integração era o IP inteiro; agora é o /64. Executado: 20 credenciais erradas de um endereço do /64 bloqueiam por 5 minutos a API e o webhook válidos de outro endereço do mesmo /64. **Condição:** declarar como desvio e levar a decisão ao Product Owner junto da PEND-229.
- **Desvio 1 (trilha do login e da senha sem IP):** aceitável como correção do dado forjável, mas a justificativa não fecha (R0210c-03). O RB-09 manda buscar os IPs nos logs do Supabase Auth. Só que o `signInWithPassword` roda no servidor, e esses logs devem ver o IP da Vercel, não o da pessoa (a verificar). O `id_correlacao` que a spec oferece como ligação também vem de quem chama. **Condição:** o Product Owner responde à questão 1 da seção 14 antes do go-live.
- **Desvios 3 e 4:** aceitos. O desvio 4 fica condicionado à PEND-221 (o cabeçalho de IP na Vercel).

Fora dos desvios: recuperar acesso conta o e-mail antes do IP. Um IP só esgota o balde de recuperação de quantas contas quiser (R0210c-04, de antes da 0.21.0; executado com 200 contas e 20 links enviados). A spec 0022 mexeu nessa linha e diz "como no login", mas o login confere o IP primeiro.

**0.20.11 (parte B): correções aceitas.** Os quatro achados da 0.20.10 estão corrigidos no que foi pedido. O protótipo nulo não quebra o postgres.js: uma volta inteira por `abrirConexaoConferida` contra o Postgres local, com `begin`, parâmetros e `jsonb`, funcionou (seção 4.2). A AVS05c sem comentários pega a forma da SB1, mas tem dois contornos novos, executados, que passam calados (R0210c-08): um `-- /*` de linha antes do parêntese e o identificador `U&"..."`.

**0.21.1 (parte C): emendas aprovadas, a da spec 0021 com ressalva.** O 40001 de `definir_papeis_usuario_conferidos` não vaza papéis a quem não administra, porque a guarda da administração vem antes de qualquer leitura (seção 7.1). O aviso do teto à administração não se repete em laço: é um por conta a cada 24 horas ou por desbloqueio, e só sai de uma sessão com perfil ativo (seção 7.2). A trava do perfil não muda a ordem das travas. Mas o `for update` dela, somado ao `for key share` que a chave estrangeira de `notificacoes_app` pega na linha de cada administrador avisado, dá deadlock entre duas trocas de papéis simultâneas, de administradores diferentes, que mexem em administradores; e, desde a 0.21.1, também entre o teto de um administrador e a troca de papéis de outro administrador por um terceiro (R0210c-09, executado pelas RPCs reais; o Postgres aborta uma das duas, e nada trava).

**Portão de release.** A 0.21.0, a 0.20.11 e a 0.21.1 podem seguir ao portão. Nenhum achado é alto ou médio. O R0210c-01 e o R0210c-02 só pesam quando existir integração real: entram como pré-requisito da primeira integração, não do primeiro provisionamento. O revisor humano continua obrigatório (R-004).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 0 |
| Baixa | 4 (R0210c-01 a R0210c-04) |
| Informativa | 5 (R0210c-05 a R0210c-09) |

### 1.1 Situação dos achados da 0.20.10

| Achado | Situação |
| --- | --- |
| R0210-01 (informativa) | **Corrigido**: o falso guarda o SNI, e o host por nome com `dns.lookup` trocado pega o `servername` fixo (seção 4.1) |
| R0210-02 (informativa) | **Corrigido** no que foi pedido: protótipo nulo, `socket` indefinido e `debug` falso julgados, CT-H25 com os módulos da rede. O resíduo de processo continua declarado (seção 4.2) |
| R0210-03 (informativa) | **Corrigido** para a forma da SB1 (Prova 78). Resíduo: R0210c-08 |
| R0210-04 (informativa) | **Corrigido**: o argumento seguinte que começa com `-` é recusado pelo nome |

## 2. O que foi rodado

Tudo em `80e92b6`; o que rodou em `82ff63f` (a 0.21.1, com a regressão de 85 provas) está na tabela da seção 7. O `npm ci` rodou no worktree. A regressão rodou numa cópia limpa da árvore (`git archive`), e as sabotagens numa segunda cópia, com os `node_modules` do worktree por link. O e2e rodou no worktree. Nenhuma sabotagem tocou o worktree.

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | saída 0 nas duas |
| `npm test` | 94 arquivos, 1899 testes, saída 0 |
| `npm run scan` | os quatro scanners, saída 0 |
| `npm run db:ensaio` | 2479 de 2479 (bateria 479 de 479), em 25 s |
| `npm run db:ensaio:regressao` | ver seção 6 |
| `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` | ver seção 6 |
| cenários C1 a C3 (vitest numa cópia, com o repositório falso da integração e um limitador falso atômico) | seção 3 |
| `privado.reservar_tentativa_de_limite` com a trava da chave segura por outra sessão, no Postgres local | 55P03 em 2,03 s (seção 3.4) |
| `'fe80::1%eth0'::inet` no Postgres local | 22P02 (seção 3.4) |
| `chaveDoIp` com 17 formas de IPv6 | seção 3.4 |
| `abrirConexaoConferida` contra o Postgres local, com `begin`, parâmetros e `jsonb` | funcionou (seção 4.2) |
| três ensaios inteiros com uma migração a mais (SB1, SB2 e o controle) | seção 4.3 |

## 3. Parte A: IP e limites de taxa

### 3.1 R0210c-01 (baixa): o vizinho no mesmo /64 bloqueia a integração válida

Até a 0.20.11, a chave de `integracao_falha_ip` era o IP inteiro (`p.ip ?? IP_DESCONHECIDO`). A 0.21.0 passou a usar `chaveDoIp`, e a vaga é reservada antes da credencial. O 429 antes da credencial não é novo: na 0.20.11 o `bloqueado` já recusava o IP cheio antes de conferir a chave. O novo é a chave pelo /64: quem está no mesmo /64 enche o balde de outro endereço, e a integração válida desse endereço recebe 429.

Cenário C2, executado: 20 entregas com token errado de `2001:db8:1:2::bad:0` a `2001:db8:1:2::bad:13`. Em seguida, uma entrega com o token certo de `2001:db8:1:2:aaaa:bbbb:cccc:1` e uma consulta com a chave certa de `2001:db8:1:2:aaaa:bbbb:cccc:2`. As duas recebem 429; a contagem fica `integracao_falha_ip:2001:db8:1:2::/64 = 20`. Para manter o bloqueio, bastam 20 requisições a cada 5 minutos.

Para a pessoa no navegador, o /64 costuma ser um assinante só (casa ou celular), e por isso o login usa o /64 desde a revisão da spec 0019. A integração é outro caso: ela roda em servidor. Há hospedagens que põem clientes diferentes no mesmo /64, cada um com um /128 (VPS com um endereço só do /64 do hospedeiro; a verificar por provedor). Para uma origem como o Alertmanager, esse é exatamente o lugar onde ela roda. A spec não declara esse efeito. A PEND-229 trata do caso inverso (escritório atrás de um IP, quem tem um /48).

**Correção proposta.** Na integração, duas chaves:

- o endereço inteiro, com o teto de hoje (20 em 5 minutos);
- o /64, com teto maior (por exemplo, 200 em 5 minutos), para pegar quem troca de endereço dentro do próprio prefixo.

A alternativa é manter o /64 e declarar o risco como desvio, com decisão do Product Owner. Nos dois casos, o caso de teste entra no CT-J05.

### 3.2 R0210c-02 (baixa): desvio 2, a fila da conexão ocupa as vagas

A spec já declara este desvio e cita a fila da conexão `max: 1`. O que segue acrescenta os números executados, o efeito do `Retry-After` e a falta de caso paralelo. A reserva acontece antes de `dep.repo.comChaveApi` e `comTokenWebhook`. A conexão do papel de integração tem `max: 1` por instância (`lib/dados/integracao.ts`). Com a Vercel servindo várias requisições na mesma instância (concorrência por instância; a verificar no plano da instalação), cada requisição reserva a vaga e depois espera a vez da conexão. O webhook ainda usa três transações por entrega. Então o número de vagas ocupadas é o tamanho da fila, e não o de autenticações simultâneas.

Cenário C1, executado com o repositório falso envolvido numa fila de uma transação por vez e 5 ms por transação:

| Pedido | Resultado |
| --- | --- |
| 30 entregas válidas simultâneas do mesmo IP | 20 com 202, 10 com 429 e `retry-after: 300` |
| 25 consultas válidas simultâneas do mesmo IP | 20 com 200, 5 com 429 |

Na 0.20.11, as 30 passavam: o bloqueio só lia as falhas. O limite próprio do webhook é de 600 por minuto por identificador, e uma rajada de 30 está muito abaixo dele. O `Retry-After: 300` manda esperar 5 minutos por uma condição que dura milissegundos. Se o Alertmanager trata o 429 como erro que não se repete, o alerta se perde; se repete, chega 5 minutos atrasado (a verificar na versão em uso).

**Correção proposta**, uma das duas:

- (a) Reservar já com a conexão de integração em mãos. Um gancho em `emTransacao`, antes de `integracao_autenticar_*`, faz a reserva. Com `max: 1`, as vagas em voo de um IP ficam limitadas ao número de instâncias. O custo: a conexão de integração fica presa durante a reserva, até 2 s de trava.
- (b) Quando a reserva é recusada, tentar de novo uma vez depois de uma espera curta (por exemplo, 500 ms) antes do 429. Se a segunda também for recusada, responder com `Retry-After` curto, porque o 429 de vaga em voo é transitório.

Nos dois casos, um caso de teste com a fila de `max: 1` (o C1) entra no CT-J08. Hoje o CT-J08 manda as 30 requisições em sequência e não vê isso.

### 3.3 Fuga do limite: o que foi tentado e não passou

- **A vaga volta antes da autenticação de verdade?** Não. Na API, `liberar` é a primeira linha do callback de `comChaveApi`. O callback só roda quando `integracao_autenticar_api` devolveu um id: o `emTransacao` lança `SEM_CREDENCIAL` antes do callback. A função só devolve id com a chave certa, a origem ativa, a validade em dia e o IP permitido. O webhook é igual, na primeira transação. A sabotagem SA1 (a seção 5) move o `liberar` para antes do `comChaveApi`, e o CT-J05 a pega.
- **Uma exceção que devolve a vaga?** Três caminhos devolvem: o `catch` da API, o `catch` da primeira transação do webhook e o 503. Em nenhum deles a credencial errada chega a ser conferida e respondida. Sobram duas exceções antes da conferência:
  - o `::inet` com zona (seção 3.4);
  - o banco de integração fora do ar.

  Nas duas, a tentativa não confere a chave, e não dá oráculo. O `ultimo_uso_em` pode esperar trava de linha, mas só no caminho da chave certa.
- **O webhook com várias entregas?** Uma vaga por requisição. O corpo com muitos alertas é uma entrega só. A recusa na segunda transação (origem desativada no meio) conta por `permitir`, que é atômico.
- **Valer-se de uma credencial válida para soltar vagas alheias?** Não dá. O `devolver` apaga pelo id da própria reserva e pela chave (`delete ... where id = ${reserva} and chave = ${chave}` em `lib/dados/limite.ts`, lido; `reservas.get(reserva) !== k` no falso).
- **Balde comum por outro caminho?** Conferi todas as chamadas de `permitir`, `reservar`, `bloqueado` e `zerar` em `app/` e `lib/`. As regras por IP passam todas por `chaveDoIp` e pulam o limite sem IP. As outras são chaveadas por e-mail, usuário, origem, identificador ou URL. O CT-J04 é um alarme pela fonte: só conhece o texto `desconhecido`. Uma outra constante comum escaparia dele. A SA2 (`chaveDoIp(ip ?? '0.0.0.0')` na saúde) escapa do CT-J04, mas o CT-J03, que testa o comportamento, a pega.

### 3.4 `chaveDoIp`, a zona e a falha aberta (R0210c-06 e R0210c-07, informativos)

**IPv4 mapeado.** Executado. As formas `::ffff:203.0.113.7`, `::FFFF:203.0.113.7`, `0:0:0:0:0:ffff:203.0.113.7` e `::ffff:cb00:7107` dão todas `203.0.113.7`. O balde do IPv4 é o mesmo pelas duas famílias.

**Prefixos que juntam clientes.** Caem num balde só:

- `::203.0.113.7`, `::1`, `::` e `::ffff:0:203.0.113.7`, em `0:0:0:0::/64`;
- os clientes de um servidor Teredo (`2001:0:<servidor>::/64`);
- o NAT64 (`64:ff9b:0:0::/64`).

Nenhum desses aparece como origem de uma requisição pública na Vercel. Também não há como pôr um deles no `x-vercel-forwarded-for`, salvo se a PEND-221 cair. Informativo.

**R0210c-07: a zona.** `ipDoCliente` aceita `fe80::1%eth0`, porque o `net.isIP` do Node devolve 6. A API e o webhook mandam o IP cru ao banco como `::inet`. No Postgres 16 isso dá 22P02 (executado): resposta 500, vaga devolvida e nenhuma conferência de credencial. Só fora da Vercel, onde o cabeçalho é forjável de qualquer jeito. **Correção proposta:** `ipDoCliente` recusa o endereço com `%`.

**R0210c-06: a falha aberta por espera da trava.** `privado.reservar_tentativa_de_limite` espera a trava consultiva da chave por até 2 s. Executado: com a trava presa por outra sessão, a chamada cai em 55P03 em 2,03 s. O `reservar` de `criarBloqueioPorFalhas` pega a exceção, registra `limite_indisponivel` e devolve `true`, de propósito (CT-I35). Então a contenção na chave do próprio atacante abre o limite. Para isso, porém, seriam precisas milhares de instâncias segurando a mesma chave ao mesmo tempo, porque cada reserva segura a trava por microssegundos. A chave da API e o token do webhook também têm entropia alta. Informativo. **Correção proposta, opcional:** separar o 55P03 da indisponibilidade e responder 429 nele, porque a contenção numa chave de IP já é o sinal da rajada.

### 3.5 Os quatro desvios da seção 8

| Desvio | Julgamento |
| --- | --- |
| 1. Trilha do login e da senha sem IP | **Aceito com condição** (R0210c-03, seção 3.6) |
| 2. Vaga ocupada pela válida em andamento | **Aceito só com mitigação antes da primeira integração real** (R0210c-02, seção 3.2). A spec descreve a fila; faltam os números, o `Retry-After` curto e o caso paralelo |
| 3. Devolução que falha conta como falha | **Aceito.** É o lado seguro, como no login. Para bloquear a integração válida, o banco do limite teria de aceitar 20 reservas e recusar as 20 devoluções dentro de 5 minutos. Isso fica visível no log (`reserva_nao_devolvida`) |
| 4. Sem IP, sem limite por IP | **Aceito, condicionado à PEND-221.** O balde comum era pior: qualquer um tirava do ar a saúde, o tique e a recuperação de todos. Sem IP, a saúde fica sem limite e faz uma consulta por requisição. Isso só acontece se a Vercel não mandar o cabeçalho |

### 3.6 R0210c-03 (baixa): desvio 1, o IP do login deixa de existir em qualquer lugar durável

A correção tira um dado forjável. Antes, porém, o forjado era só uma das linhas possíveis. A RPC grava a linha da própria sessão (`auth.uid()`): quem chama direto só suja as próprias linhas. A linha que o app gravava no login de verdade tinha o IP de `ipDoCliente`, que na Vercel vem da plataforma. Era esse o dado útil a quem investiga uma conta tomada, porque o atacante entra pela tela.

Depois da 0.21.0, o IP do login não fica:

- na trilha (nulo);
- no log do app (a SD-080 não tem campo de IP);
- nos logs do Supabase Auth, que o RB-09 manda consultar: o `signInWithPassword` roda na Server Action, e o Auth deve registrar o IP de saída da Vercel (a verificar; nem `lib/supabase/servidor.ts`, nem o auth-js, nem o `@supabase/ssr` dos `node_modules` repassam `x-forwarded-for`, conferido por busca).

Sobra o log de requisições da Vercel, com a retenção do plano (a verificar), ligado pelo `id_correlacao`. Esse `id_correlacao` também vem de quem chama: a RPC aceita qualquer `uuid` (`p_id_correlacao`).

**Correção proposta.** Responder à questão 1 da seção 14 da spec com o caminho que ela mesma sugere, antes do go-live: a Server Action grava o IP de `ipDoCliente` pela conexão do servidor, numa função de `privado` sem grant para a sessão. Corrigir também o passo 2 do RB-09 (a fonte do IP). A 0.21.0 pode ficar como está até lá: o dado que ela tirou não era confiável.

### 3.7 R0210c-04 (baixa, de antes da 0.21.0): recuperar acesso conta o e-mail antes do IP

`recuperarAcesso` chama `permitir(LIMITES.recuperar, email)` sempre, e só depois o do IP. O `entrar` faz o contrário: reserva o IP e só conta o e-mail se coube (`cabe = reservaDoIp.cabe && ...`).

Cenário C3, executado: um IP pede a recuperação de 200 contas diferentes, três vezes cada. O balde do IP fica em 600 e só 20 links saem. Mesmo assim, as 200 contas ficam com o balde do e-mail cheio: nenhuma recebe link por uma hora, nem pedindo de outro IP. É preciso conhecer os e-mails. A resposta neutra esconde o bloqueio da vítima.

**Correção proposta.** Conferir o IP primeiro e não contar o e-mail quando o IP já passou, como no login. Um caso no CT-J02.

### 3.8 R0210c-05 (informativo): a CNV10 não cobre `sessoes_encerradas_outros`

O RF-J02 lista três ações. As CNV10b e CNV10c provam `login` e `acesso_negado_administracao`. A sabotagem SC1 grava o `p_ip` só quando a ação é `sessoes_encerradas_outros`: o ensaio passa inteiro, 2479 de 2479. **Correção proposta:** CNV10e com essa ação; a Prova 80 passa a esperar CNV10b, CNV10c e CNV10e.

### 3.9 R10 e migrações

Comparei as duas migrações com as cópias anteriores (20261218100500 e 20261205140000). Cada função mudou numa linha só: `null` no lugar de `p_ip`, mais um comentário. O `revoke` e o `grant` são iguais, e a assinatura `(text, inet, uuid)` é a mesma (CNV10d).

- **Código da 0.20.11 com o banco novo:** ele manda o `p_ip`, que passa a ser ignorado, e continua usando `bloqueado`, que não mudou.
- **Código novo com o banco antigo:** ele manda `p_ip: null`, aceito pela função antiga, e `reservar` existe desde a 20261218100300.

Nenhuma coluna mudou. As Provas 32 e 34 removem também a 20261223100000 e esperam a CNV10a.

## 4. Parte B: 0.20.11

### 4.1 SNI e host por nome (R0210-01)

O falso do CT-H22 guarda o `servername` do `TLSSocket` e exige `localhost` no caso local. Um nome que só o teste resolve (`db.feedsm-teste.invalid`, por `dns.lookup` trocado) recusa a folha de `localhost` com `ERR_TLS_CERT_ALTNAME_INVALID` e aceita a folha do próprio nome com o SNI certo. Isso pega tanto o `servername` ausente (a S19) quanto o fixo em `localhost` (a SA1 da 0.20.10). Não repeti a SA1. Os casos novos exigem o SNI igual ao host nas duas direções, e por isso a pegariam.

### 4.2 Protótipo nulo, `socket` e `debug` (R0210-02)

O `parseOptions` do postgres.js 3.4.10 só lê propriedades de `o`, por ponto e por `in`. Não chama método nenhum dele (nem `hasOwnProperty`), então o protótipo nulo não o quebra.

Executado: `abrirConexaoConferida('postgresql://postgres:x@localhost:54999/postgres', ...)` contra um Postgres 16.15 local. A chamada passou por `sql.begin`, com parâmetro de texto contendo `--` e `/* */`, inteiro, `jsonb` aninhado e `now()`. O resultado veio certo, e o `.options` continuou congelado.

Resíduo, sem achado novo: as chaves de `defaults` (`max_lifetime`, `backoff`, `idle_timeout` e afins) ainda podem vir herdadas pelo objeto `query`, que é comum. O próprio CT-H28 o diz. Das que pesam na conexão, `debug` e `sslnegotiation` são julgadas; `target_session_attrs` é sobrescrita por `tsa()`. O CT-H25 continua um alarme pela fonte, e a spec o declara assim.

### 4.3 AVS05c sem comentários (R0210-03) e R0210c-08 (informativo)

A limpeza tira os comentários de bloco de dentro para fora e depois os de linha. A busca no texto limpo só soma (`or`) à busca no texto cru, e por isso não pode esconder uma chamada que o texto cru acharia. Uma string com `--` só atrapalha quando a chamada também tem um comentário entre o nome e o parêntese, e a spec já declara esse caso.

Executei os três ensaios inteiros com uma migração a mais, `privado.sabotagem_revisor` em `plpgsql`:

| # | Forma da chamadora | Resultado |
| --- | --- | --- |
| SB1 | `privado.avisar_seguranca_da_conta -- /*` e, na linha seguinte, `(p_afetado, ...); -- */` | **passa calada**: 2479 de 2479 |
| SB2 | `privado.U&"avisar\005Fseguranca_da_conta"(...)` | **passa calada**: 2479 de 2479 |
| controle | `privado.avisar_seguranca_da_conta /* x */ (...)` | **pega**: AVS05c, `privado.sabotagem_revisor -> avisar_seguranca_da_conta (texto)` |

Nas duas, a chamadora foi executada no ensaio e devolveu 1: a função antiga rodou de fato, e a chamada não era código morto. Por que a SB1 passa: para o lexer do Postgres, o `/*` está dentro do comentário de linha. A limpeza tira primeiro os de bloco: casa o `/*` da primeira linha com o `*/` da segunda e come o parêntese. Por que a SB2 passa: o nome escapado não casa com o texto, e o `plpgsql` não grava `pg_depend`. Nenhuma das duas formas está na lista do que "fica de fora" no cabeçalho do `avisos.sql`.

Informativo, na mesma classe da R0210-03: a AVS05c é um alarme contra um descuido. Achar uma chamadora escrita para se esconder cabe à revisão do diff. **Correção proposta, opcional:**

- tirar os comentários numa passada só, da esquerda para a direita, com strings, identificadores entre aspas e as duas formas de comentário como alternativas do mesmo regex;
- acusar todo `U&"` em função de `public` ou `privado` (nenhuma usa hoje);
- acrescentar as duas formas à lista do cabeçalho e criar uma prova para cada.

### 4.4 Argumento depois de `--env-file` (R0210-04) e `O_NOCTTY`

`flagsDoNodeRecusadas` recusa o argumento seguinte que começa com `-`, pelo nome. A forma com `=` não consome argumento. `O_NOCTTY` entra com `?? 0`. Nada a acrescentar.

## 5. Sabotagens próprias

Todas numa segunda cópia da árvore (`git archive`), desfeitas depois de cada uma. As SA rodaram com o vitest dos arquivos afetados; as SB e a SC, com `qa/banco/rodar.sh` inteiro. O worktree não foi tocado; o arquivo dos cenários C1 a C3 ficou só na cópia, no scratchpad.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| SA1 | `falhas.liberar()` antes de `comChaveApi` na API (a vaga volta antes da credencial) | **pega**: CT-J05. A CT-J07 passaria sozinha, porque as 40 reservas do falso acontecem antes de qualquer devolução |
| SA2 | saúde com `chaveDoIp(ip ?? '0.0.0.0')` (balde comum com outra constante) | **pega**: CT-J03. O CT-J04, pela fonte, não pega |
| SA3 | webhook sem `liberar()` no `catch` da primeira transação | **pega**: CT-J08 do webhook |
| SA4 | `criarBloqueioPorFalhas` com o IP cru no lugar de `chaveDoIp` | **pega**: CT-J05 e CT-J06 |
| SB1, SB2 | chamadora escondida da AVS05c (seção 4.3) | **passam caladas** (R0210c-08) |
| SC1 | 20261223100100 gravando `p_ip` só para `sessoes_encerradas_outros` | **passa calada**: 2479 de 2479 (R0210c-05) |

Limpeza: o Postgres local dos experimentos rodou numa pasta `feedsm-revisor.*` em `/tmp`, porque o usuário `postgres` não entra no scratchpad. Ele foi parado e a pasta apagada. Para a seção 7.3, dois bancos do ensaio foram mantidos depois da execução (`/tmp/feedsm-qa-banco.dboEvZ` e `/tmp/feedsm-qa-banco.AVUHHl`); os dois foram parados e apagados no fim. As cópias e os logs ficaram no scratchpad da sessão, fora do repositório.

## 6. Regressão e e2e em `80e92b6`

A regressão e o e2e da administração em `82ff63f` estão na tabela da seção 7.

**Regressão em `80e92b6`:** rodou inteira numa cópia limpa da árvore, junto com o ensaio, o vitest, o e2e e os ensaios das sabotagens. **80 de 80 provas pegaram o furo, saída 0, nenhum `❌`.** As provas da spec 0022 falharam exatamente nas verificações anunciadas:

| Prova | Falharam |
| --- | --- |
| 32 (sem o aceite e o link na senha do convite) | CNV07a, CNV07b, CNV07c, CNV07d, CNV07e, CNV07g, CNV08a e CNV10a |
| 34 (bootstrap por administrador convidado) | CNV08a e CNV10a |
| 79 (o IP de quem chama na senha definida) | CNV10a |
| 80 (o IP de quem chama nos eventos de acesso) | CNV10b e CNV10c |

A Prova 80 não alcança o `sessoes_encerradas_outros` (R0210c-05).

**e2e em `80e92b6`:** `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` deu **2559 verificações, 0 falha**. A primeira tentativa parou depois do build, ao subir o Postgres do limite: o `pg_ctl` falhou com a máquina carregada pela regressão. A segunda passou inteira.

## 7. Parte C: 0.21.1 (escopo ampliado pelo orquestrador)

Objeto: `git diff 80e92b6 82ff63f`. Entram:

- **PEND-232:** o teto do segundo fator passa a avisar a administração, pelo tipo `segundo_fator_bloqueado_na_administracao`. Migrações 20261223200000 e 20261223200100, emenda do RF-G12 da spec 0019, AVS07 e Prova 86.
- **PEND-283:** a função nova `public.definir_papeis_usuario_conferidos` (20261223200200), a emenda do RF-D12a da spec 0021, a TAD21 e as Provas 87 a 89, mais `ficha.ts`.
- **PEND-151:** a Prova 85.
- As triagens das PEND-217, 233 e 234.

As emendas das specs foram escritas por quem implementou e são julgadas aqui como portão (R3, R19). O worktree foi avançado a `82ff63f` por `git merge --ff-only`.

| O quê, em `82ff63f` | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run scan` | saída 0 |
| `npm test` | 94 arquivos, 1902 testes, saída 0 |
| `npm run db:ensaio` | 2486 de 2486 |
| e2e da administração (`E2E_SO_ADMINISTRACAO=1`, com build) | 717 verificações, 0 falha |
| `npm run db:ensaio:regressao` (numa cópia limpa da árvore) | **85 de 85 provas pegaram o furo, saída 0, nenhum `❌`.** As provas são numeradas de 1 a 80 e de 85 a 89: as Provas 81 a 84 não existem, e o `ci.yml` fala em oitenta e cinco provas |

As provas da 0.21.1 falharam exatamente nas verificações anunciadas: a 85 na ENT05d; a 86 nas AVS07a, AVS07b e AVS07c; a 87 nas TAD21b e TAD21d; a 88 na TAD21d; a 89 na TAD21c. A 79 e a 80 continuam iguais às de `80e92b6` (CNV10a; CNV10b e CNV10c).

### 7.1 O 40001 não vaza papéis a quem não administra

A primeira linha de `definir_papeis_usuario_conferidos` é `privado.entrar_na_administracao`. Ela lança 42501 sem sessão, sem perfil ativo, sem MFA ou sem o papel de administrador, antes de qualquer leitura de `papeis_usuario`. Quem não administra recebe sempre 42501, com ou sem a lista certa. Quem administra já lê os papéis pela ficha, e o 40001 não lhe dá nada novo.

O 40001 sai antes da reautenticação e da confirmação. Para um administrador sem código recente, isso só revela o que ele já pode ler. A P0002 (perfil inexistente ou anonimizado) também só aparece depois da guarda.

A função antiga `definir_papeis_usuario` continua executável, por R10. Um administrador que a chame direto pula a conferência. É uma conferência de concorrência, não de autorização: as guardas continuam as da função antiga. Aceito.

### 7.2 O aviso à administração não se repete em laço

Para chegar a `registrar_teto_do_segundo_fator`, a sessão precisa de perfil ativo (`privado.usuario_ativo`). Quem é de fora, sem conta, não chega lá: perfil só nasce por `concluir_convite`, pelo seed ou pelo provisionamento (migrações 20261211100100, 20261212100000 e 20261219100300), não há gatilho que crie perfil no insert de `auth.users`, e `supabase/config.jsonc` tem `"enable_signup": false` (a configuração do projeto hospedado está a verificar). Por outro lado, qualquer conta ativa, até um solicitante, chega lá: as tentativas do cadastro do fator (`cadastrar-segundo-fator.ts`) usam a mesma `contarTentativaDeCodigo` e também enchem `segundo_fator_dia`. A chave `segundo_fator_dia:<uid>` tem de estar cheia em `public.eventos_limite`: 50 conferências de código em 24 horas, que só o servidor grava. A janela curta (10 em 15 minutos) obriga a pelo menos uns 75 minutos de tentativas. O bloqueio grava uma linha só a cada 24 horas ou até o próximo desbloqueio, e o desbloqueio pede um administrador em aal2 com reautenticação.

Então cada conta gera no máximo um aviso por dia a cada administrador, ou um por desbloqueio. O teto prático é o número de contas ativas que alguém controla. A janela de 10 minutos é por destinatário, pessoa afetada e tipo: ela não junta contas diferentes, e não há teto por administrador. Quem controla N contas manda N e-mails por dia a cada administrador. Fica como observação, sem achado. Para isso é preciso N contas tomadas, e o próprio aviso existe para esse caso. O R0017-12 pede teto próprio para aviso que alguém de fora possa repetir em laço, e este não pode.

O texto é fixo e leva o e-mail do perfil afetado, nunca o nome nem `modelos_mensagem`. A lista dos tipos aceitos recusa tipo desconhecido com 22023. Os tipos antigos mantêm texto e destinatários (comparei o `case` com o de 20261222100000).

### 7.3 R0210c-09 (informativo): a trava do perfil e o aviso aos administradores fazem deadlock

A trava nova não muda a ordem: `definir_papeis_usuario_conferidos` trava a linha do perfil com `privado.perfil_para_gravar` (`for update`) e delega a `definir_papeis_usuario`, que trava a mesma linha de novo e na mesma ordem. O problema é anterior a ela, e a 0.21.1 o alarga.

- `privado.avisar_seguranca_por_tipo` insere em `public.notificacoes_app`, que tem chave estrangeira para `public.perfis`. A chave estrangeira pega `for key share` na linha de cada administrador destinatário.
- `for key share` conflita com o `for update` que outra transação segura na linha dela.

Daí os pares que fazem deadlock:

- **P1:** duas trocas de papéis simultâneas, por administradores diferentes, em que cada uma mexe num administrador e avisa o administrador que a outra travou (desde que `papeis_alterados` avisa os administradores ativos, exceto quem age, e por isso também o administrador que a outra transação travou);
- **P2, desde a 0.21.1:** `registrar_teto_do_segundo_fator` de um administrador X (trava a linha de X e avisa os outros administradores) ao mesmo tempo que outro administrador A troca os papéis de um terceiro administrador B (trava B e avisa os administradores, X incluído).

O par "teto de X com alguém trocando os papéis de X" não faz deadlock: as duas travam primeiro a linha de X, e a segunda só espera.

Executado no banco do ensaio de `82ff63f`, pelas RPCs públicas reais, com `teste.como_reautenticado` (troca de papéis) e `teste.como` (teto), em duas conexões. Cada sessão pegou antes a mesma trava de linha que a RPC pega primeiro e esperou com `pg_sleep`, para fixar a ordem:

| Par | Chamadas | Resultado |
| --- | --- | --- |
| P1 | administrador `c19...01` tira o papel de administrador de `c19...03` por `definir_papeis_usuario_conferidos`, ao mesmo tempo que `c19...0b` tira o de `c19...0c` | `deadlock detected` numa das duas |
| P2 | `registrar_teto_do_segundo_fator` de `c19...07` (com 50 linhas de `segundo_fator_dia`), ao mesmo tempo que `c19...01` tira o papel de administrador de `c19...03` | `deadlock detected` no teto; a chamada do teto sozinha, de controle, devolve `t` |

Num caso mínimo com as mesmas duas travas (não pelas RPCs reais), `for no key update` no lugar do `for update` termina nas duas sem erro (executado). O caso mútuo (A mexe nos papéis de B enquanto B mexe nos de A) não foi executado. Pela leitura, ele também deve dar deadlock quando as duas trocas acrescentam papel: cada uma trava a linha da pessoa afetada, e o `insert` em `papeis_usuario` grava `concedido_por` = quem age, cuja chave estrangeira pega `for key share` na linha que a outra transação travou. Só tirando papéis, o aviso não vai a quem age e não há esse cruzamento. A mesma correção cobre os três casos. A classe é esta: qualquer função que segura `for update` na linha de um perfil enquanto outra transação insere linha com chave estrangeira para esse perfil (`notificacoes_app`, `papeis_usuario.concedido_por` e afins). Hoje, além das duas citadas, `perfil_para_gravar` é usada pelas outras ações de conta (desativar, reativar, redefinir o segundo fator e trocar e-mail), e `anonimizar_titular` tem o próprio `for update` em `perfis` (20261220100300).

O Postgres detecta o ciclo e aborta uma das duas (40P01): nada trava. A ação de papéis responde falha e pode ser repetida. O teto é pior: `verificar-segundo-fator.ts` só registra o erro no log (`autenticacao.teto_nao_registrado`), e a trilha e os avisos do bloqueio só saem se houver outra tentativa barrada que passe pela janela curta. Sem ela, o bloqueio fica sem trilha e sem aviso, só com o log. Informativo, porque pede duas ações de administradores no mesmo instante. **Correção proposta:** `for no key update` em `privado.perfil_para_gravar` (20261211100100; `definir_papeis_usuario`, na cópia vigente 20261222100300, trava pela mesma função e não tem `for update` próprio, então a delegação não volta a pegar `for update`) e no `perform 1 ... for update` de `registrar_teto_do_segundo_fator`. As chamadas na mesma linha continuam em série entre si, porque `for no key update` conflita com ele mesmo, e nenhuma delas muda a chave de `perfis`. Um caso com duas conexões pelo `dblink`, como a TAD21, para P1 e P2.

### 7.4 As emendas das specs como portão

- **Spec 0019, emenda da triagem (RF-G12, CT-G12 a CT-G14):** **aprovada.** O RF-G12 diz o que o código faz: destinatários, texto fixo, janela e uma vez por bloqueio. As Provas 86, 64, 65, 66 e 70 alcançam a cópia nova. A triagem da PEND-217 e da PEND-233 confere com as evidências citadas (AVS01a, AVS01c e Prova 64; o `case` não lê `modelos_mensagem`). A PEND-234 diz "coberta com resíduo" e mantém abertos os dois pedidos e o "a verificar" do gatilho em `auth.mfa_factors`. O registro é honesto: não a fecho, e fechar continua com o controle.
- **Spec 0021, emenda da PEND-283 (RF-D12a, tabela do RF-D20):** **aprovada com a ressalva do R0210c-09.** A ordem que a emenda descreve (guarda, trava, comparação, delegação) é a da migração. A comparação descarta `solicitante` e repetição dos dois lados. Os esperados nulos dão 22023. As Provas 87 a 89 tiram, cada uma, uma das três linhas de forma fixa. A emenda deve citar o deadlock da seção 7.3 enquanto a trava for `for update`.
- **PEND-151 (Prova 85):** a prova troca a recusa do próprio desbloqueio nas quatro cópias e espera só a ENT05d. Aceita.

## 8. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova (antes da primeira integração real) | R0210c-01 | Chave do bloqueio da integração pelo endereço inteiro (20 em 5 min) mais o /64 com teto maior, ou o /64 declarado como desvio com decisão do Product Owner (junto da PEND-229); caso do vizinho no CT-J05 |
| PEND nova (antes da primeira integração real) | R0210c-02 | Reserva com a conexão de integração em mãos, ou nova tentativa curta antes do 429 com `Retry-After` curto; caso com a fila de `max: 1` no CT-J08; conferir como o Alertmanager trata o 429 |
| Decisão do Product Owner (antes do go-live) | R0210c-03 | Questão 1 da spec 0022: o IP do login pela conexão do servidor; corrigir a fonte do IP no RB-09 (a verificar no Auth hospedado: o IP registrado no login feito pela Server Action) |
| PEND nova | R0210c-04 | Recuperar acesso confere o IP antes de contar o e-mail, como o login; caso no CT-J02 |
| PEND nova | R0210c-05 | CNV10e para `sessoes_encerradas_outros`; Prova 80 esperando CNV10b, CNV10c e CNV10e |
| Opcional | R0210c-06, R0210c-07 | 55P03 da reserva da integração como 429, não como contador fora do ar; `ipDoCliente` recusando endereço com zona (`%`) |
| PEND nova | R0210c-09 | `for no key update` em `privado.perfil_para_gravar` e na trava de `registrar_teto_do_segundo_fator`; caso com duas conexões pelo `dblink` para P1 (duas trocas de papéis, por administradores diferentes, de administradores) e P2 (o teto de um administrador com a troca de papéis de outro administrador), mais o caso mútuo acrescentando papéis, não executado; citar na emenda da PEND-283 enquanto não corrigir; o teto perdido por deadlock fica só no log (`autenticacao.teto_nao_registrado`) |
| Opcional | R0210c-08 | AVS05c com a limpeza numa passada só e a recusa de `U&"`; as duas formas no cabeçalho do `avisos.sql` e uma prova para cada |
