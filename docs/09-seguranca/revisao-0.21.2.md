# Revisão de segurança da 0.21.2

Revisor: agente de segurança do squad, sem participação na escrita da 0.21.2 nem das emendas das specs 0021 e 0022 que ela traz (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Objeto: `git diff 598d5ef 5b416fc`, as correções da `docs/09-seguranca/revisao-0.21.0.md` (R0210c-02 e R0210c-04 a R0210c-09), com as emendas julgadas aqui como portão (R3, R19):

- **spec 0021, emenda da PEND-353:** RF-D12b, CT-D19 e P-344 (migrações 20261224100000 e 20261224100100, TAD22, Provas 90 e 91);
- **spec 0022, emenda da revisão da 0.21.0:** RF-J11 a RF-J17, CT-J11 a CT-J17 e P-345 a P-347 (recuperar acesso pelo IP antes do e-mail, `criarBloqueioPorFalhas` com a devolução imediata, a nova tentativa de 250 ms, `Limitador.assentadas` e o `Retry-After` 300 ou 2, o `55P03` como 429 fechado, `ipDoCliente` sem zona, CNV10e, AVS05c com `pg_temp.avs_sem_comentarios` e as Provas 92 e 93).

Os ids desta revisão são R0212-nn.

Nada rodou contra Supabase ou Vercel reais. O que está dito sobre o Postgres foi executado num Postgres 16 local (o do ensaio, mantido com `--manter` e religado numa porta local, em bancos clonados dele); sobre o postgres.js, executado contra esse Postgres pelo `criarLimitador` de verdade. O comportamento da Vercel, do Supabase Auth e do Alertmanager continua **a verificar** onde aparece (R4).

## 1. Veredito

**0.21.2: não segue ao portão de release como está.** Um achado médio (R0212-01) bloqueia.

O `for no key update` resolve o que a PEND-353 pedia. Os deadlocks P1 e P2 da revisão anterior somem, executados com a ordem intercalada que os provoca (seção 3.2). Mas o `for update` antigo também punha em série, por acaso, duas transações que tiram papel de administrador, pela chave estrangeira de `concedido_por` e pela de `notificacoes_app`. Era a única coisa que segurava a guarda do último administrador contra chamadas paralelas. A guarda é `privado.conferir_ultimo_administrador`: conta os administradores ativos num gatilho `after`, sem trava, em READ COMMITTED.

Executado (seção 3.1): **uma única conta de administrador**, em aal2 e com o código recente, chama `definir_papeis_usuario_conferidos` duas vezes ao mesmo tempo. Uma chamada tira o próprio papel de administrador; a outra tira o do único outro administrador. Resultado: a instalação fica com **zero administradores ativos**. A RF-U05 e a RF-U20 da spec 0011 dizem "nunca sem administrador ativo". Com a 0.21.2, isso acontece nas quatro combinações executadas (trocar por outro papel ou tirar tudo, nas duas ordens). Com o `for update` da 0.21.1, acontecia em uma delas.

Fora disso:

- a recuperação de acesso pelo IP primeiro não abre outra forma de bloquear todos (seção 4.1);
- a nova tentativa e o `Retry-After: 2` não deixam ninguém fugir do bloqueio por falhas (seção 4.2);
- o `55P03` chega pela `cause` também com o driver de verdade (seção 4.3);
- as cópias das duas migrações mudam só a linha da trava (seção 3.4).

**Emenda da PEND-353 da spec 0021 (RF-D12b, CT-D19, P-344): reprovada como está.** A troca da trava está certa para o deadlock. Ela só pode entrar junto da trava própria da guarda do último administrador (R0212-01). A P-344 precisa dizer que a invariante entre linhas de `perfis` não pode depender da trava da linha. A tabela das "outras funções que travam `perfis` com `for update`" omite `public.registrar_aceite_da_politica`. O texto também põe `privado.janelas_de_aviso` entre as tabelas com chave estrangeira para `perfis`, e ela não tem nenhuma (R0212-05). O desvio do CT-D19 ("prova a ausência da espera, não reproduz o deadlock") é aceito: reproduzi os deadlocks intercalados no modo antigo e vi que somem no novo (seção 3.2). A falta de prova da série do teto da mesma pessoa é o R0212-02.

**Emenda da spec 0022 (RF-J11 a RF-J17, CT-J11 a CT-J17, P-345 a P-347): aprovada, com ressalvas informativas.**

- **RF-J11 a RF-J16:** fazem o que dizem. As sabotagens SD1 a SD6 (seção 5) são todas pegas.
- **RF-J17:** a nova limpeza da AVS05c ainda deixa passar uma chamadora com um literal entre `$tag$` dentro do corpo, um caso que o cabeçalho não declara (R0212-03).
- **Retry-After:** durante os 30 primeiros segundos de uma rajada de credenciais erradas, o log diz `vagas_em_voo`, e cada requisição barrada custa três idas ao banco do limite (R0212-04).
- **Recuperar acesso:** o resíduo por vários IPs fica declarado (R0212-06).

| Severidade | Achados |
| --- | --- |
| Alta | 0 |
| Média | 1 (R0212-01) |
| Baixa | 0 |
| Informativa | 6 (R0212-02 a R0212-07) |

### 1.1 Situação dos achados da 0.21.0

| Achado | Situação |
| --- | --- |
| R0210c-01 (baixa) | Com o Product Owner (PEND-229), como a emenda diz. Sem mudança no código |
| R0210c-02 (baixa) | **Corrigido**: a opção (b) da revisão, mais a devolução sem segurar a transação. Os números do C1 foram refeitos pelo CT-J08 e pelo CT-J12 (30 de 30 com 202). Resíduo: R0212-04 |
| R0210c-03 (baixa) | Com o Product Owner (questão 1 da seção 14 da spec 0022). Sem mudança |
| R0210c-04 (baixa) | **Corrigido** (CT-J11; SD5 pega). Resíduo por vários IPs: R0212-06 |
| R0210c-05 (informativa) | **Corrigido** (CNV10e; a Prova 80 espera CNV10b, CNV10c e CNV10e) |
| R0210c-06 (informativa) | **Corrigido**: o `55P03` falha fechado com 2. Executado com o driver de verdade (seção 4.3) |
| R0210c-07 (informativa) | **Corrigido**: `ipDoCliente` recusa `%`. A zona é a única forma que o `net.isIP` aceita e o `::inet` recusa, entre as 29 formas executadas (seção 4.4) |
| R0210c-08 (informativa) | **Corrigido** para a SB1 e a SB2 (Provas 92 e 93). Resíduo: R0212-03 |
| R0210c-09 (informativa) | **Corrigido** no deadlock. Efeito colateral: R0212-01 |

## 2. O que foi rodado

Tudo em `5b416fc`. O `npm ci` rodou no worktree. A regressão rodou numa cópia limpa da árvore (`git archive`). As sabotagens rodaram numa segunda cópia, com os `node_modules` do worktree por link. O ensaio e o e2e rodaram no worktree. Nenhuma sabotagem tocou o worktree.

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | saída 0 nas duas |
| `npm test` | 94 arquivos, 1913 testes, saída 0 |
| `npm run scan` | os quatro scanners, saída 0 |
| `npm run db:ensaio` | 2492 de 2492 (bateria 479 de 479), em cerca de 27 s |
| `npm run db:ensaio:regressao` | ver seção 6 |
| `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` | 2559 verificações, 0 falha, saída 0 |
| corridas pelas RPCs reais em duas conexões, no banco do ensaio (seção 3) | seção 3 |
| `criarLimitador` e `criarBloqueioPorFalhas` com o postgres.js contra o Postgres local | seção 4.3 |
| 29 formas de IP: `net.isIP` contra `::inet` | seção 4.4 |
| sabotagens SD1 a SD6 (vitest) e SB-A a SB-C (ensaio inteiro) | seção 5 |

Os números do `README.md`, do `AGENTS.md` e do `ci.yml` (2492 verificações, oitenta e nove provas) conferem com o que rodou.

## 3. Spec 0021: a trava do perfil sem a chave

### 3.1 R0212-01 (média): a guarda do último administrador não resiste a chamadas paralelas

**O que mudou.** `for key share` (a chave estrangeira de quem insere uma linha que aponta para o perfil) conflita com `for update` e não com `for no key update`. Na 0.21.1, `definir_papeis_usuario` travava a linha da pessoa com `for update`. Enquanto isso, outra transação inseria uma linha com `concedido_por` = quem age, ou um aviso em `notificacoes_app` para um administrador. Uma das duas esperava a outra terminar: a que esperava relia, depois, a guarda (`entrar_na_administracao`, que confere o papel de quem age) ou a contagem do gatilho com o estado já gravado. Com o `for no key update`, nenhuma espera: as duas contam os administradores cada uma no próprio instantâneo, as duas veem pelo menos um, e as duas gravam.

**Cenário executado.** Banco do ensaio de `5b416fc`, clonado (`create database ... template`). Fixtures próprias (prefixo `c2900000`). Só dois administradores ativos, A1 e A2 (os outros do ensaio desativados no clone). Duas conexões `psql`, cada uma com:

1. `teste.como_reautenticado`;
2. `set role authenticated`;
3. `begin`;
4. a RPC pública;
5. `pg_sleep(2)`;
6. `commit`.

A segunda conexão começa 0,5 s depois da primeira. Os modos da trava foram trocados redefinindo `privado.perfil_para_gravar` no clone.

| # | Quem age | Chamadas | `for update` (0.21.1) | `for no key update` (0.21.2) |
| --- | --- | --- | --- | --- |
| 1 | A1 nas duas | primeiro tira o próprio `administrador` (fica `agente`), depois o de A2 | 1 administrador (a segunda recebe `sem permissão`) | **0** |
| 2 | A1 nas duas | o mesmo, tirando tudo (`papeis = {}`) | 1 | **0** |
| 3 | A1 nas duas | primeiro o de A2 (fica `agente`), depois o próprio | 1 (`último administrador ativo`) | **0** |
| 4 | A1 nas duas | o mesmo, tirando tudo | **0** | **0** |
| 5 | A1 tira o de A2; A2 tira o de A1 | trocando por `agente` | 1 (`sem permissão`) | **0** |
| 6 | o mesmo | tirando tudo | **0** | **0** |
| 7 | A1 desativa A2; A2 desativa A1 | `desativar_usuario` | **0** | **0** |

Contagem final por `privado.administradores_ativos()`. Nas linhas com 0, as duas RPCs devolvem sucesso.

Leitura:

- **Linhas 4, 6 e 7:** o furo é anterior à 0.21.2. A guarda de um gatilho `after` em READ COMMITTED não vê a transação paralela. Nenhum relatório anterior nem `docs/00-controle` o registra (busca por "último administrador" com concorrência).
- **Linhas 1, 2, 3 e 5:** a 0.21.2 o alarga. No modo antigo, o aviso de uma transação ou o `concedido_por` dela pegava `for key share` na linha que a outra tinha travado, e a segunda esperava.
- **Um ator só.** O banco aceita que o administrador troque os próprios papéis: `definir_papeis_usuario_conferidos(<o próprio id>, ...)` devolve sucesso, executado. A recusa da própria conta é de `desativar_usuario` (RF-U03 da spec 0011; não executada aqui). Basta, então, uma sessão de administrador em aal2, com o código recente, mandando duas requisições paralelas à Data API: uma sessão roubada ou um administrador mal-intencionado. Com uma chamada por vez, a guarda recusa a segunda.
- **A janela.** Executei com `pg_sleep` para fixar a ordem. Pela Data API, cada RPC é uma transação curta, e a janela é a duração dela. Duas requisições paralelas, repetidas, alcançam essa janela; quantas tentativas são precisas na rede da Vercel e do Supabase está a verificar.
- **O efeito.** Sem administrador ativo, ninguém administra pessoas, papéis, integrações nem configuração. `privado.provisionar_primeiro_administrador` recusa depois do bootstrap (`if v_bootstrap is not null then`). O desbloqueio pelo operador (RB-15) não dá papel. Sobra o dono do banco, à mão, sem runbook.

Por que média e não alta: pede uma conta de administrador já em aal2 e com o código recente (`28R01`). Quem tem isso pode estragar muita coisa por caminhos permitidos. Mas não pode, por nenhum caminho permitido, tirar da empresa a administração inteira: a RF-U05 existe para isso. E a recuperação não tem caminho documentado.

**Correção proposta.**

- Uma trava consultiva de constante (`pg_advisory_xact_lock(<constante>)`), tomada no começo, antes de qualquer trava de linha, por toda RPC que pode tirar um administrador ativo:
  - `definir_papeis_usuario` e `definir_papeis_usuario_conferidos`;
  - `desativar_usuario`;
  - o invólucro `public.anonimizar_titular` e a etapa de retenção. `privado.anonimizar_titular` não pode ser recriada (Prova 14), então a trava vai em quem a chama.
- A mesma trava, de novo, em `privado.conferir_ultimo_administrador`, antes da contagem, como rede para o dono e os jobs. A trava consultiva de transação é reentrante na mesma sessão. Em READ COMMITTED, a contagem seguinte, num comando novo da função `plpgsql`, tem instantâneo novo e vê o que a outra gravou.

Protótipo executado no clone, só no gatilho, com `pg_advisory_xact_lock(21099, 1)` antes da contagem: as linhas 1 a 7 ficaram todas com 1 administrador, e a segunda chamada recebeu `último administrador ativo` (as linhas 1 a 4 com o mesmo ator nas duas conexões; as 5 a 7 com os dois administradores um contra o outro). Ressalva, não executada: a trava só no gatilho pode fechar ciclo com `anonimizar_titular` de um administrador. Essa função segura `for update` no titular e chega ao gatilho ao apagar os papéis. Uma troca de papéis que já tenha a trava consultiva e avise o titular espera esse `for update`. Por isso a trava vai no começo das RPCs, sempre na mesma ordem. A migração nova precisa conferir quais provas removem ou trocam a migração de `conferir_ultimo_administrador` (regra do `AGENTS.md`).

Casos propostos:

- **TAD23**, com duas conexões pelo `dblink`, como a TAD22:
  - um administrador tirando o próprio papel e o do outro;
  - dois administradores tirando o papel um do outro;
  - dois administradores desativando um ao outro;
  - todos exigindo um administrador ativo no fim e o 23514 numa das duas.
- Uma prova que remove a trava.

Enquanto não corrigir, a emenda deve declarar o risco, e o RB precisa do passo do dono para devolver um administrador.

### 3.2 O deadlock some: intercalado, pelas RPCs reais

O CT-D19 executa a ordem "a primeira termina, a segunda chama", e a seção do desvio explica por quê. Para ver o ciclo de fato, cada conexão pegou antes, como `postgres`, a trava de linha que a RPC pega primeiro, no mesmo modo, e esperou 1 s. A segunda começou 0,3 s depois. Depois, `set local role authenticated` e a RPC.

| Par | `for update` | `for no key update` |
| --- | --- | --- |
| P1: A1 tira o administrador de B1; A2, o de B2 | `deadlock detected` numa | as duas gravam |
| P2: o teto de X, depois A1 troca B1 (avisa X) | não executado | as duas (`t` e os papéis) |
| P2 inverso | não executado | as duas |
| teto de X e teto de Y | `deadlock detected` num (controle: a função vigente, com a trava prévia de cada conexão em `for update`) | os dois `t` |
| mútuo acrescentando `coordenador` | não executado | as duas gravam |
| `anonimizar_titular` do administrador Z por A1 (transação aberta mais 3 s), com A2 trocando B1 (avisa Z) durante a espera | não executado | as duas terminam; a troca espera cerca de 2 s pelo `for update` da anonimização e segue. Sobra uma notificação no app para o perfil já anonimizado (R0212-07) |

O teto precisou de 50 linhas em `segundo_fator_dia:<id>` e de uma linha de desbloqueio na trilha, para não cair no "já registrado". O par `registrar_segundo_fator_cadastrado` × troca de papéis não foi executado: precisaria do fator no stub. Pela leitura, ela trava só a própria linha e avisa só a própria pessoa, como a tabela da emenda diz, e por isso nunca espera trava alheia.

**O TAD22 prova a ausência de deadlock ou só a ausência de espera?** Só a da espera, nos cinco pares, e a emenda o declara. A leitura é válida: trava de linha só cai no fim da transação, e a única trava consultiva do caminho (a do endereço de e-mail) é `try`. Então não haver espera nas duas ordens de um par basta para não haver ciclo entre os dois. Não cobre:

- outros pares que usam `perfil_para_gravar` (reativar, redefinir o segundo fator, trocar e-mail);
- ciclos com três transações.

Ressalva pequena: o caso aceita `consultiva` como resultado bom e sai do laço sem olhar uma espera de linha que viesse depois. Só a Prova 23 provoca essa espera, então não é furo hoje.

### 3.3 O `for no key update` deixa passar o quê

`for no key update` conflita com `for update`, `for no key update`, `for share`, `update` e `delete`. Deixa de conflitar só com `for key share`, que é o que a chave estrangeira pega ao inserir ou atualizar linha que aponta para o perfil.

- **Mudança de chave e `delete` de `perfis`:** continuam barrados (pegam `for update`). Nenhuma chamadora de `perfil_para_gravar` muda `id` ou apaga a linha (lido; a anonimização faz `update`).
- **`papeis_usuario.concedido_por`, `notificacoes_app`, `fila_envios`, `membros_grupo` e afins:** passam a gravar sem esperar. Só fazem diferença quando algum gatilho relê, depois, o estado do perfil apontado. Procurei os gatilhos que leem `perfis.ativo` ou `anonimizado_em`: a guarda do último administrador é o único com efeito de segurança (R0212-01). Os outros são de trilha, de gestor (`before`, que já via o instantâneo velho no modo antigo), de serviço e de departamento.

**Deadlock com as funções que ainda usam `for update`.** No banco vigente, travam `perfis` com `for update`:

- `public.registrar_segundo_fator_cadastrado`;
- `public.concluir_definicao_de_senha`;
- `public.registrar_aceite_da_politica` (fora da tabela da emenda);
- `public.anonimizar_titular` e `privado.anonimizar_titular`;
- `privado.provisionar_primeiro_administrador`;
- `privado.avisar_desbloqueio_do_segundo_fator`, sem chamador vigente.

Nenhuma delas pega `for key share` em linha de outra pessoa enquanto segura a própria, salvo a anonimização. A anonimização apaga linhas que apontam para o titular e não insere linha que aponte para terceiros (lido). O par executado na seção 3.2 terminou sem ciclo (com o resíduo do R0212-07, anterior). Não achei ciclo novo.

### 3.4 Cópias e R10

As duas cópias diferem das anteriores (20261211100100 e 20261223200100) só na linha da trava, conferido por `diff` dos corpos. Os `revoke` e `grant` são iguais. As Provas 37, 64 e 86 alcançam a cópia nova do teto (lido em `provar-regressao.sh`). O código da 0.21.1 não vê diferença.

### 3.5 R0212-02 (informativa): a série do teto da mesma pessoa não tem prova

A emenda diz que duas tentativas barradas da mesma pessoa continuam em série e gravam uma linha. A SB-C (seção 5) tira a trava do teto inteira: o ensaio passa, 2492 de 2492. A TAD22 só prova que pessoas diferentes não esperam. O efeito de perder a trava é pequeno: duas linhas de bloqueio na trilha e dois avisos. Também é anterior: a cópia 20261223200100 já não tinha prova. **Correção proposta:** a TAD22f, com o teto da mesma pessoa nas duas conexões. Exige a espera de linha na segunda e uma linha `segundo_fator_bloqueado` no fim. Uma prova tira a linha da trava.

### 3.6 R0212-05 (informativa): o texto da emenda

- A tabela das funções que ficam com `for update` omite `public.registrar_aceite_da_politica` (20261218100600, a cópia vigente), que trava a própria linha. Pela leitura, ela não grava referência a outra pessoa e não fecha ciclo, como as outras da tabela.
- O RF-D12b e o cabeçalho de 20261224100000 põem `privado.janelas_de_aviso` entre as tabelas cuja chave estrangeira pega `for key share` em `perfis`. Ela não tem chave estrangeira nenhuma (só a chave primária, conferido em `pg_constraint`).
- A P-344 ("`for update` só onde a função muda a chave ou apaga a linha") precisa da ressalva do R0212-01: invariante entre linhas diferentes de `perfis` tem trava própria.

### 3.7 R0212-07 (informativa, anterior à 0.21.2): aviso que sobra para o perfil anonimizado

Executado no banco clonado: A1 anonimiza o administrador Z (`public.anonimizar_titular`, transação aberta por mais 3 s). Durante a espera, A2 troca os papéis de B1, o que avisa os administradores ativos, Z incluído. A troca espera o `for update` da anonimização e, depois do `commit` dela, grava uma linha em `public.notificacoes_app` para Z, já anonimizado e inativo. A lista de destinatários saiu do instantâneo anterior à espera. Nenhuma linha em `fila_envios` (conferido). O texto do aviso traz o e-mail de B1, não dado de Z. Não depende do modo da trava de `perfil_para_gravar`: a espera é pelo `for update` da anonimização. **Proposta, opcional:** `avisar_seguranca_por_tipo` filtrar os destinatários pela linha travada (`for key share` explícito antes do insert, relendo `ativo` e `anonimizado_em`), ou a retenção apagar as notificações de perfil anonimizado.

## 4. Spec 0022: IP e limites de taxa

### 4.1 Recuperar acesso pelo IP antes do e-mail

O código conta `recuperar_ip` e, só quando cabe, `recuperar`. Sem IP, só o e-mail.

**Abre outra forma de bloquear todos?** Não. O balde do IP já era contado em toda chamada antes da 0.21.2, e continua igual (`permitir` grava o excedente). O que mudou foi deixar de contar o e-mail quando o IP estoura: menos contagem, nunca mais. Quem divide o IP (o NAT de um escritório) continua podendo ser bloqueado por um vizinho por uma hora, como antes.

**R0212-06 (informativa): o resíduo por vários IPs.** Pela conta dos tetos (20 por IP e 3 por e-mail), um IP enche o balde do e-mail de 6 contas por hora. O CT-J11 confere o que sustenta a conta: só os pedidos que couberam no IP contam o e-mail. O IPv6 conta pelo /64. Quem tem um /56 tem 256 desses, e um /48, 65.536. Pelos tetos, um /56 bloqueia a recuperação de até 1.536 contas por hora. É preciso saber os e-mails, e a resposta neutra esconde o bloqueio da vítima. A correção da 0.21.2 fecha o caso de um IP, que era o pedido. **Proposta:** registrar como risco aceito, ou dar ao balde do e-mail uma saída pela própria pessoa (o link mais recente continua valendo e não se reenvia, em vez de recusar). Decisão do Product Owner.

### 4.2 A nova tentativa e o `Retry-After: 2` não deixam fugir

- A vaga só existe se `privado.reservar_tentativa_de_limite` a gravou, em série pela trava da chave. A segunda tentativa é outra reserva atômica: barrada, não grava.
- O `Retry-After` só orienta. O teto continua a contagem do banco na janela de 5 minutos.
- `assentadas` só lê `public.eventos_limite`, e quem chama não grava ali (só as reservas). Não há como inflar as "vagas em voo" de outra chave.
- Para o mesmo IP, inflar de propósito só dá ao atacante o `Retry-After: 2` nas próprias recusas. O bloqueio dele não muda.
- Conferi os caminhos que devolvem a vaga (`liberar`): o callback autenticado e o `catch` de cada transação autenticadora. Nenhum confere a credencial errada e devolve, como na revisão anterior.

**R0212-04 (informativa), executado com o driver de verdade (seção 4.3):** 20 falhas recentes de um IP, e a 21ª requisição recebe `Retry-After: 2` com o aviso `vagas_em_voo`. Só depois de 30 s as mesmas 20 falhas dão 300. Dois efeitos:

- quem vigia o log vê, nos 30 primeiros segundos de um ataque de credenciais, um sinal de "vagas em voo", e não de bloqueio;
- cada requisição barrada custa três idas ao banco do limite (duas reservas e a contagem) e 250 ms de função parada, contra uma ida na 0.21.1.

Uma rajada barrada pesa, então, três vezes mais no banco do limite. A contenção nesse caso cai no `55P03`, que agora fecha, e não abre. **Proposta:** distinguir no aviso as vagas recentes que já foram recusadas pela credencial, ou registrar `vagas_em_voo` só quando houver devoluções recentes. E, para quem já foi barrado nos últimos segundos, responder sem a segunda tentativa. Opcional.

### 4.3 Com o driver de verdade

Teste temporário na cópia das sabotagens, com `criarLimitador(postgres(...))` e `criarBloqueioPorFalhas` contra o Postgres local:

| Passo | Resultado |
| --- | --- |
| 20 reservas de `198.51.100.77` contadas como falha | `assentadas(..., 0) = 20`, `assentadas(..., 30) = 0` |
| 21ª reserva | `Retry-After` 2, aviso `vagas_em_voo` |
| as 20 linhas recuadas 31 s, nova reserva | 300; `assentadas(..., 30) = 20` |
| outra conexão segura `pg_advisory_xact_lock(hashtextextended('eventos_limite:<chave>', 0))` por 6 s; `reservar` direto | `FalhaDeDependencia` com `cause.code = 55P03`, em cerca de 2 s |
| `criarBloqueioPorFalhas(...).reservar()` com a trava ocupada | `Retry-After` 2, aviso `limite_ocupado`, em 2001 ms |

O índice `idx_eventos_limite_chave_data (chave, criado_em)` serve à contagem de `assentadas`.

### 4.4 IP com zona

29 formas executadas, comparando o `net.isIP` do Node 22 com o `::inet` do Postgres 16. As formas com `%` (`fe80::1%eth0`, `fe80::1%25` e `::%1`) são as únicas que o Node aceita e o Postgres recusa. As outras que o Node aceita viram endereço válido no Postgres, entre elas o IPv4 embutido no meio e `::0001`. A recusa por `%` basta.

### 4.5 R0212-03 (informativa): a AVS05c ainda perde a chamadora com um literal `$tag$` no corpo

A limpeza nova lê o corpo entre `$$` como código, de propósito: é onde a chamada mora. Por isso, um literal entre `$tag$` dentro do corpo é lido também como código, e o que está dentro dele muda a leitura do resto:

- **SB-A,** executada no ensaio inteiro: `v text := $q$'$q$;` na declaração; depois, `return privado.avisar_seguranca_da_conta -- x` e, na linha seguinte, o parêntese. O apóstrofo do literal abre uma string falsa que vai até o próximo apóstrofo, e a limpeza guarda o comentário como texto. O ensaio passa, 2492 de 2492. Executei a função no banco clonado: devolve 1, então o aviso antigo roda.
- **SB-A2,** executada no clone com a função de limpeza copiada do `avisos.sql`: `v := $q$--$q$; return privado.avisar_seguranca_da_conta /* c */ (...)` numa linha só. O `--` do literal vira comentário e come a chamada. A busca crua e a limpa dão as duas `false`, e a função executa o aviso antigo.

O cabeçalho do `avisos.sql` declara "o corpo entre `$tag$` dentro de outra string". É o caso inverso: estes literais estão no corpo, fora de string. Na mesma classe da R0210c-08: alarme contra descuido, não contra quem esconde.

**Correção proposta, opcional:**

- limpar o `prosrc` (o corpo sem o delimitador de fora), com `\$([A-Za-z_][A-Za-z0-9_]*)?\$` ... `\$\1\$` como mais uma alternativa de string;
- buscar no texto limpo o nome sozinho (`avisar_seguranca_da_conta` e `avisar_desbloqueio_do_segundo_fator`), sem exigir o parêntese. Comentário já sai na limpeza, e um nome dentro de string continua acusado, o que não faz mal: nenhuma função vigente o tem;
- uma prova para cada forma.

### 4.6 CNV10e

A CNV10e grava a ação `sessoes_encerradas_outros` com `p_ip` preenchido e exige a linha com IP nulo. A Prova 80 a espera (seção 6).

## 5. Sabotagens próprias

Todas na segunda cópia da árvore, desfeitas depois de cada uma. As SD rodaram com o vitest de `tests/unit/integracoes-api.test.ts`, `integracoes-webhook.test.ts`, `autenticacao-acoes.test.ts`, `ip-e-limites.test.ts`, `rota-api-v1.test.ts` e `limite.test.ts`; as SB, com `qa/banco/rodar.sh` inteiro.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| SD1 | `55P03` tratado como contador fora do ar (falha aberta) | **pega**: CT-J14 |
| SD2 | `Retry-After` sempre 2 (`assentadas` ignorado) | **pega**: CT-I34, CT-J13 e CT-I57 |
| SD3 | sem a segunda tentativa de 250 ms | **pega**: CT-J13 e CT-J08/CT-J12 do webhook |
| SD4 | API sem `aguardar` a devolução antes da resposta | **pega**: CT-J12 |
| SD5 | recuperar acesso contando o e-mail antes do IP, sempre | **pega**: CT-J11 |
| SD6 | `ipDoCliente` sem a recusa do `%` | **pega**: CT-J15 e o caso de cada cabeçalho |
| SB-A | chamadora do aviso antigo atrás de `$q$'$q$` e um comentário de linha | **passa calada**: 2492 de 2492 (R0212-03) |
| SB-B | `perfil_para_gravar` com `for share` (duas gravações da mesma pessoa deixam de ficar em série) | **pega**: TAD21d |
| SB-C | o teto sem a trava da linha | **passa calada**: 2492 de 2492 (R0212-02) |

## 6. Regressão em `5b416fc`

Rodou inteira numa cópia limpa da árvore, ao mesmo tempo que o ensaio, o e2e e as sabotagens. **89 de 89 provas pegaram o furo, saída 0, nenhum `❌`.** As provas mexidas pela 0.21.2 falharam exatamente nas verificações anunciadas:

| Prova | Falharam |
| --- | --- |
| 64 (avisos pelas funções antigas, agora removendo também a cópia nova do teto) | AVS01a a AVS01d, AVS02a, AVS02b, AVS03a, AVS03b, AVS04a, AVS05c, AVS07a a AVS07c, PRV09i, TAD22c e TAD22d |
| 80 (o IP de quem chama nos eventos de acesso) | CNV10b, CNV10c e CNV10e |
| 90 (`perfil_para_gravar` de volta a `for update`) | TAD22a, TAD22b, TAD22c e TAD22d |
| 91 (o teto de volta a `for update`) | TAD22c, TAD22d e TAD22e |
| 92 (`-- /*` de linha antes do parêntese) | AVS05c |
| 93 (o nome em `U&"..."`) | AVS05c |

Nenhuma prova pega o R0212-01 nem o R0212-02: não há verificação que os cubra (seções 3.1 e 3.5).

## 7. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova (antes do release) | R0212-01 | Trava consultiva de constante no começo das RPCs que podem tirar um administrador ativo (`definir_papeis_usuario`, `definir_papeis_usuario_conferidos`, `desativar_usuario`, o invólucro `anonimizar_titular` e a retenção) e em `privado.conferir_ultimo_administrador` antes da contagem; TAD23 pelo `dblink` (um ator em duas conexões, dois administradores um contra o outro, desativação mútua) e uma prova que tira a trava; passo do dono no RB para devolver um administrador; P-344 reescrita: "invariante entre linhas de `perfis` não depende da trava da linha" |
| Emenda da spec 0021 | R0212-05 | `public.registrar_aceite_da_politica` na tabela das funções que ficam com `for update`; tirar `privado.janelas_de_aviso` da lista de tabelas com chave estrangeira para `perfis` |
| PEND nova | R0212-02 | TAD22f (o teto da mesma pessoa em duas conexões: espera e uma linha de bloqueio) e uma prova que tira a trava do teto |
| Opcional | R0212-03 | AVS05c limpando o `prosrc` com o literal `$tag$` como string e buscando o nome sozinho no texto limpo; uma prova para `$q$'$q$` e outra para `$q$--$q$` |
| Opcional | R0212-04 | Aviso que distingue falhas recentes de vagas em voo; resposta sem a segunda tentativa para quem já foi barrado há pouco |
| Opcional | R0212-07 | Aviso que não sobra para perfil anonimizado: destinatários relidos depois da trava, ou limpeza pela retenção |
| Decisão do Product Owner | R0212-06 | O balde do e-mail da recuperação por vários IPs (um /56 bloqueia até 1.536 contas por hora): risco aceito ou saída pela própria pessoa |
