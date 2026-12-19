# Revisão de segurança da 0.21.3

Revisor: agente de segurança do squad, sem participação na escrita da 0.21.3 nem das emendas das specs 0021 e 0022 que ela traz (R19). Data: 2026-12-18. Nível do projeto: N3 (P-001).

Objeto: `git diff a4af5d4 de9accf`, a correção do R0212-01 de `docs/09-seguranca/revisao-0.21.2.md` (zero administradores por chamadas paralelas) e dos informativos R0212-02, R0212-03, R0212-05 e R0212-07, com as emendas julgadas aqui como portão (R3, R19):

- **spec 0021, emenda da PEND-358:** a invariante, o levantamento, RF-D12c (a trava `(21212, 1)` e a ordem das travas), RF-D12d (o descarte do aviso ao anonimizado), CT-D20 a CT-D22, a ressalva da P-344 e a P-348 (migrações 20261225100000 a 20261225100400, `qa/banco/ultimo-administrador.sql`, Provas 94 a 98, o passo do dono em `docs/provisionamento.md`);
- **spec 0022, emenda da revisão da 0.21.2:** RF-J18 e CT-J18 (a AVS05c com o literal `$tag$`, Provas 99 e 100).

Os ids desta revisão são R0213-nn.

Nada rodou contra Supabase ou Vercel reais. O que está dito sobre o Postgres foi executado num Postgres 16 local: o banco do ensaio, mantido com `--manter` e religado numa porta local, com as RPCs reais chamadas por duas ou três conexões `dblink` (os papéis `authenticated` e os claims montados por `teste.como_reautenticado`, como na TAD23). O comportamento do papel dono num projeto hospedado continua **a verificar** (R4).

## 1. Veredito

**0.21.3: segue ao portão de release.** Nenhum achado bloqueia. O R0212-01 está corrigido.

Tentei reprovar a invariante por todos os caminhos pedidos e não consegui deixar a instalação sem administrador ativo. A razão é estrutural: toda remoção de administrador que vale passa pelo gatilho, e o gatilho só conta depois de ter a trava `(21212, 1)` (a da RPC, reentrante, ou a que ele mesmo toma na tentativa). Como nenhuma remoção que vale confirma sem segurar essa trava até o fim, quem a obtém conta num instantâneo novo em que nenhuma outra remoção está pendente. A trava do começo das RPCs serve para dar a resposta certa (42501 relido, 23514) em vez do 55P03; a segurança está na tentativa do gatilho. Isso vale também para os caminhos que não tomam a trava no começo (seção 3.2).

Os achados são de severidade baixa ou informativos:

- **R0213-01 (baixa, anterior à 0.21.3 na parte da anonimização):** a retenção chega ao gatilho do último administrador por corrida com a reativação. Anonimiza a conta que um administrador acabou de reativar (perda irreversível), e, quando a conta é de administrador, o gatilho aborta a execução inteira da retenção com 55P03 ou 23514. Executado. A invariante resiste; o levantamento da emenda ("a retenção nunca toma a trava") não.
- **R0213-02 (informativa):** a mudança (a) do gatilho, que só conta o administrador que estava valendo, não tem verificação que caia sem ela (sabotagem S3 passou com 2510 de 2510).
- **R0213-03 (informativa):** a trava vem antes da guarda de quem age: qualquer sessão autenticada entra na fila da trava global e, com a trava ocupada, distingue alvo administrador (espera) de alvo comum (42501 na hora). Executado.
- **R0213-04 (informativa, a classe do R0212-03):** a AVS05c perde a chamadora com um identificador terminado em `$q$` antes do `$q$--$q$`. Executado: a função compila, a limpeza perde o nome e a chamada alcança o aviso antigo.
- **R0213-05 (informativa):** o passo do dono no runbook funciona nos dois ramos (executado); faltam o ramo sem pessoa elegível e a conta que só um convite pendente sustenta.

**Emenda da PEND-358 da spec 0021: aprovada com ressalvas**, item a item:

| Item | Veredito |
| --- | --- |
| A invariante (texto) | Aprovada |
| Levantamento | Aprovado com ressalva: a linha de `privado.executar_retencao` diz "Não" e "a retenção nunca toma a trava"; sob corrida com `reativar_usuario` ela anonimiza perfil ativo e passa pelo gatilho (R0213-01). A decisão de não pôr a trava na retenção pode ficar, desde que a linha diga a corrida e a retenção releia o perfil sob trava |
| RF-D12c (trava, ordem global, gatilho com tentativa, 25000, contagem em comando novo) | Aprovada. A ordem confere em todo caminho (seção 3.3). A mudança (a) do gatilho fica sem prova (R0213-02) |
| Desvios declarados (55P03 em vez de espera, trava condicional, 40P01 da delegação) | Aceitos. O 55P03 da leitura do papel antes da trava foi executado e sai como declarado (seção 3.4) |
| RF-D12d | Aprovada. O descarte não esconde nada que devesse ir à trilha (seção 3.5) |
| CT-D20, CT-D21, CT-D22 | Aprovados. A TAD23 tem a forma certa (espera vista em `pg_stat_activity`, sem `pg_sleep`, bloqueadora conferida, `40P01` contado) |
| Ressalva da P-344 e P-348 | Aprovadas |
| Passo do dono (`docs/provisionamento.md`) | Aprovado com a ressalva do R0213-05 |

**Emenda da spec 0022 (RF-J18, CT-J18): aprovada com ressalva.** Fecha a SB-A e a SB-A2. Fica a variante do R0213-04, da mesma classe ("alarme contra descuido", R0210c-08), cuja correção é de uma linha na expressão da limpeza.

## 2. O que foi rodado

Tudo em `de9accf`, no worktree, com `npm ci`. As sabotagens rodaram em cópias da pasta de migrações (`MIGRACOES=...`), sem tocar o worktree.

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | saída 0 nas duas |
| `npm test` | 94 arquivos, 1913 testes, saída 0 |
| `npm run scan` | os quatro scanners, saída 0 |
| `npm run db:ensaio` | 2510 de 2510 (bateria 479 de 479), cerca de 29 s |
| `npm run db:ensaio:regressao` | ver seção 6 |
| `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` | 2559 verificações, 0 falha, saída 0 |
| cenários próprios pelas RPCs reais em duas ou três conexões (seções 3 e 4) | seções 3 e 4 |
| o passo do dono do runbook, literal, nos dois ramos (seção 4.3) | funciona |
| sabotagens S1 a S6 (ensaio inteiro) | seção 5 |

## 3. Spec 0021: a trava dos administradores

### 3.1 O R0212-01 está fechado

Os sete cenários da revisão anterior e os novos (anonimização mútua, anonimização parada no meio, cancelamento do convite, SQL direto do dono) passam no ensaio e na regressão (TAD23a a TAD23r). Refiz por fora três deles pelas RPCs reais (o mesmo administrador tirando o próprio papel e o do outro; desativação mútua; anonimização com a linha do pedido segura por uma terceira conexão): a segunda chamada espera `advisory` com a primeira como bloqueadora e recebe 42501 ou 23514; nunca zero administradores, nunca 40P01.

### 3.2 Caminhos que tiram administrador sem a trava do começo

Levantei por `grep` todo `update public.perfis`, `delete from public.papeis_usuario`, `update public.papeis_usuario` e `delete from public.perfis` nas migrações, a cópia vigente de cada função:

- só `definir_papeis_usuario`, `desativar_usuario`, `cancelar_convite` e `privado.anonimizar_titular` mudam `ativo`, `anonimizado_em` ou tiram papel (`salvar_usuario`, `importar_linha`, `sincronizar_email_do_perfil`, `concluir_definicao_de_senha` e `cortar_sessoes` mudam outras colunas; `reativar_usuario` só acrescenta);
- `perfis.id` referencia `auth.users` com `on delete restrict`: apagar a conta no Auth não leva o perfil; nenhuma função apaga `perfis` (a cascata do lote de demonstração está declarada);
- `authenticated` não tem `delete` em `papeis_usuario` nem `update` em `perfis.ativo` (conferido por `has_table_privilege` e `has_column_privilege` no banco do ensaio); `anon` não executa nenhuma das RPCs;
- banimento e desbanimento são só no Auth (`pendencias_contas`), a troca de e-mail não toca `ativo`, o provisionamento só acrescenta.

Sobra **um** caminho real: `privado.executar_retencao` chamando `privado.anonimizar_titular` para um perfil que deixou de ser inativo depois da leitura (R0213-01, seção 4.1). Nele o gatilho decide sozinho, e decide certo.

Respostas às perguntas da tarefa:

- **Retenção:** chega ao gatilho pela corrida (R0213-01). Sem a corrida, a mudança (a) faz a retenção de um administrador já desativado nunca tomar a trava (lido no código; sem prova, R0213-02).
- **`privado.anonimizar_titular` direto:** sem grant para `authenticated`, `anon` nem `service_role`; só o invólucro (com a trava) e a retenção a chamam.
- **Tique de contas, banimento, expiração de convite:** não mudam `perfis.ativo` nem papéis. A expiração não desativa o perfil do convidado (ver R0213-05).
- **Provisionamento:** só acrescenta; contagem velha só o faria recusar.
- **Dono pelas migrações:** passa pelo gatilho; em READ COMMITTED tenta a trava, fora dele 25000 (TAD23l, TAD23m, TAD23o).
- **`papeis_usuario` por outra RPC:** nenhuma outra apaga ou troca papel.
- **Troca de e-mail:** não toca as colunas do gatilho.

### 3.3 A ordem "consultiva antes de linha"

A única espera pela trava `(21212, 1)` é `pg_advisory_xact_lock(21212, 1)` em `privado.travar_administradores`, chamada só por `privado.travar_se_administrador`, que só aparece como primeira instrução das cinco RPCs (grep nas migrações: linhas 37 e 33 das cópias de papéis, 37, 77 e 134 da cópia das ações de conta). A única chamada de uma dessas RPCs por dentro de outra função é a delegação de `definir_papeis_usuario_conferidos`, cuja segunda leitura está nos desvios (40P01 possível, invariante preservada). O gatilho só tenta.

As outras esperas que poderiam fechar ciclo:

- `registrar_teto_do_segundo_fator`, `perfil_para_gravar`, o cadastro do fator e o aceite da política seguram linha de `perfis` e nunca esperam a 21212: não chamam nenhuma das cinco RPCs e, como não tiram administrador, nunca chegam à tentativa do gatilho;
- as travas de uma chave (`hashtextextended`) estão noutro espaço do `pg_locks` (`objsubid` 1 contra 2 das de duas chaves), e as de 21021 são só tentativas nos gatilhos do Auth e espera só na carga inicial da migração 20261220100100.

Sem ciclo novo. Quem segura a consultiva pode esperar linha (a do pedido na TAD23i, a do titular), mas ninguém que segura linha espera a consultiva.

### 3.4 A leitura "só quando a pessoa é administradora"

É lida antes da trava e pode mudar entre a leitura e a gravação. Executei o caso declarado: uma conexão concede administrador a X e fica aberta; outra tira o papel de um terceiro (segura a trava); uma terceira desativa X. A desativação leu X sem o papel, não tomou a trava, esperou a linha de X, e, depois da concessão confirmada, o gatilho viu X administrador, tentou a trava ocupada e recusou com **55P03**. É falha fechada: a invariante não quebra. A tela não traduz o 55P03 (`lib/dados/administracao.ts` só mapeia 23514 e afins): a pessoa vê a falha genérica e tenta de novo. Aceito como declarado; a mensagem pode entrar num ajuste de texto.

O mesmo vale para a conta do convite lida sem trava em `cancelar_convite` (o tique pode preencher `usuario_id` entre a leitura e a trava da linha do convite): no pior caso, 55P03.

### 3.5 O descarte silencioso do aviso

O descarte tira só a linha de `notificacoes_app` de um perfil já anonimizado. A ação que gerou o aviso continua na trilha (`auditoria`, pelo gatilho da tabela mudada), e a anonimização já apaga os avisos do titular: não há o que auditar na linha descartada. Nenhuma função usa `returning`, `found` ou `row_count` depois de inserir em `notificacoes_app` (grep nas migrações e em `lib/`), então o `return null` não muda resposta de ninguém.

`fila_envios` (declarado na emenda): executei a concessão que avisa os administradores contra a anonimização de um deles (o cenário da TAD23p) e contei `fila_envios` depois. Nenhuma linha para o anonimizado, nem pelo id nem pelo endereço antigo; o outro administrador recebeu a sua. O motivo é a ordem dentro de `privado.avisar_seguranca_por_tipo`: o `insert` em `notificacoes_app` vem antes do laço do e-mail e é ele que espera a linha do perfil; o laço roda depois, num comando novo, e já vê o perfil anonimizado. A proteção do e-mail depende dessa ordem. Função nova que grave em `fila_envios` antes de `notificacoes_app` (ou só em `fila_envios`) para pessoa que outra transação pode anonimizar precisa reler o destinatário depois da espera; vale anotar na armadilha do AGENTS.md.

## 4. Cenários executados

### 4.1 R0213-01 (baixa): a retenção anonimiza quem acabou de ser reativado

Três conexões. A 3 (o dono) segura `for key share` na linha de X, administrador desativado há 10 anos (o modo não conflita com o `for no key update` de `perfil_para_gravar`, só com o `for update` da anonimização). A 1 chama `privado.executar_retencao(now())`: o laço lê X como inativo e para na linha de X. A 2, outro administrador, chama `reativar_usuario(X)`: `ok`, X fica ativo e com `desativado_em` nulo. A 3 confirma.

- **Com outros administradores ativos:** a retenção termina com `titulares_anonimizados: 1`. X, ativo e administrador há um instante, sai anonimizado, sem papéis, com o e-mail `anonimizado+<id>` e `ativo = false`. `privado.anonimizar_titular` trava a linha com `for update` e recebe a versão nova, mas não relê `ativo` nem `desativado_em`.
- **Com a trava dos administradores segura por uma quarta conexão** no momento em que a 3 solta: a retenção inteira falha com **55P03** ("administradores em mudança por outra transação"), e tudo o que ela já tinha feito naquela execução volta.
- **Com dois administradores só** (A ativo, X desativado): depois da reativação, A tira o próprio papel (`ok`, X sustenta a contagem). Solta a linha, a retenção vai anonimizar X e o gatilho recusa com **23514** ("último administrador ativo"). Fim: um administrador ativo (X), a retenção da execução perdida.

A invariante resiste nos três. O que a emenda afirma ("a retenção só anonimiza perfil já desativado"; "a retenção nunca toma a trava") não vale sob a corrida. A anonimização de uma conta reativada é anterior à 0.21.3 (vem da spec 0008) e é irreversível; a janela é estreita (reativar, durante os segundos de uma execução do tique, uma conta desativada há mais que o prazo de retenção).

**Correção proposta:** em `privado.executar_retencao` (cópia inteira da 20261212100200), antes de chamar `privado.anonimizar_titular`, travar e reler o perfil: `perform 1 from public.perfis p where p.id = r.id and not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte for update; if not found then v_adiados := v_adiados + 1; continue; end if;`. `privado.anonimizar_titular` não pode ser recriada (Prova 14); a releitura fica no chamador. Opcional: um bloco `begin ... exception` por titular, para um 23514 ou 55P03 não desfazer a execução inteira. Prova: o cenário acima com `dblink` (a 3 em `for key share`), esperando o titular adiado e ativo; e corrigir a linha do levantamento da emenda.

### 4.2 R0213-03 (informativa): a fila da trava antes da guarda

Uma conexão de administrador tira o papel de outro e fica aberta (segura a trava). Uma agente, sem papel de administração, chama `desativar_usuario`:

- de uma pessoa comum: **42501 na hora**;
- de um administrador: **espera** (vista em `pg_locks`: a trava concedida à primeira conexão e pedida pela da agente), e só depois do `rollback` da primeira recebe 42501.

Qualquer sessão autenticada entra na fila da trava global e, enquanto um administrador muda papéis, sabe se um id é de administrador pelo tempo da resposta. A trava fica com ela só um instante (a guarda recusa logo depois), então o efeito é pequeno: um oráculo de papel durante uma janela que ela não controla, e conexões da Data API presas na espera. A emenda declara que "quem não administra pode tomar a trava por um instante"; não declara a espera nem o oráculo.

**Correção proposta (opcional):** uma leitura barata da guarda antes da trava (`privado.usuario_ativo()` e `privado.tem_papel('administrador')`, que não travam nada) e a guarda completa relida depois, como hoje. Quem não administra sai antes da fila; a ordem global não muda.

### 4.3 O passo do dono (`docs/provisionamento.md`)

Executei os blocos SQL do runbook, literais, como dono, depois de tirar todos os administradores com `session_replication_role = replica`:

- ramo "ativa e sem o papel": `pg_advisory_xact_lock(21212, 1)`, contagem 0, a linha da pessoa, o `insert` em `papeis_usuario`, contagem 1, `commit`. A trilha grava `papeis_usuario`, `INSERT`, `ator_id` nulo;
- ramo "com o papel e desativada": o `update` de `perfis`, `privado.cortar_sessoes`, a pendência `desbanir`, contagem 1, `commit`. A trilha grava duas linhas de `perfis` com `ator_id` nulo.

Funciona. **R0213-05 (informativa):**

- localmente rodou como superusuário; o papel dono num projeto hospedado não é superusuário (escrever em `papeis_usuario` e `perfis` como dono das tabelas e chamar `privado.cortar_sessoes` está a verificar, como o resto do provisionamento);
- falta o ramo em que nenhuma pessoa confirmada tem perfil ativo e não anonimizado (todos os antigos administradores anonimizados, ou a pessoa nunca teve conta): o runbook não diz o que fazer;
- "se der mais, pare" leva a um beco quando a contagem é 1 só por um convidado administrador com a troca de senha pendente (ele conta como ativo, TAD23j) que não aceita o convite; a expiração do convite não desativa o perfil. A saída provável é o próprio convidado pedir o link de recuperação, que leva ao aceite (`destinoDoLink`), a verificar num projeto. Vale uma linha no runbook.

## 5. Sabotagens próprias

Cada uma numa cópia da pasta de migrações, com `qa/banco/rodar.sh` inteiro.

| # | Sabotagem | Resultado |
| --- | --- | --- |
| S1 | a trava do começo tirada só de `desativar_usuario` | **pega**: TAD23g (`ok`, `55P03`, `livre`, 1 administrador) e TAD23k. A invariante resistiu pela tentativa do gatilho |
| S2 | o gatilho esperando a trava (`pg_advisory_xact_lock`) em vez de tentar | **pega**: TAD23m (o dono esperou e recebeu 23514 em vez de 55P03 na hora) |
| S3 | o gatilho contando o papel de qualquer perfil existente (sem a mudança a) | **passa calada**: 2510 de 2510 (R0213-02) |
| S4 | o descarte lendo o perfil sem `for key share` | **pega**: TAD23p (um aviso gravado para o anonimizado) |
| S5 | a contagem antes da tentativa da trava, no gatilho | **passa calada**: 2510 de 2510. É a lacuna declarada ("o ensaio não isola o instantâneo dentro do gatilho"): a janela entre a contagem e a tentativa é de um comando, e nenhum ensaio por conexões a alcança. Fica como lacuna aceita; uma conferência estática da ordem das linhas na Prova 95 a cobriria |
| S6 | uma função nova com `w$q$ integer` na declaração e `v := $q$--$q$; return privado.avisar_seguranca_da_conta /* c */ (...)` | **passa calada**: 2510 de 2510 (R0213-04) |

### R0213-02 (informativa): a mudança (a) do gatilho sem prova

A mudança (a) evita que a retenção de um administrador já desativado tome a trava (e caia em 55P03 com outra transação segurando) ou bata no 23514 numa instalação sem administrador ativo. Nenhuma verificação cai sem ela (S3). **Proposta:** uma TAD com a anonimização de um administrador desativado pela retenção enquanto outra conexão segura a trava (espera `ok`, não 55P03), e uma prova que devolve a condição antiga.

### R0213-04 (informativa): AVS05c e o identificador com `$`

No Postgres, `$` vale dentro de identificador, e um `$q$` colado a ele não abre literal. A limpeza (`pg_temp.avs_sem_comentarios`) consome `w` pela classe `[^-/''"$]+` e toma o `$q$` seguinte como abertura de literal, que ela fecha no `$q$` de `v := $q$`. Daí, `--$q$; return privado.avisar_seguranca_da_conta ...` vira comentário de linha para ela, e o nome some. A busca no texto cru com o parêntese também não acha (o comentário de bloco entre o nome e o parêntese). Executado num banco do ensaio: a função compila, o texto limpo não tem o nome, e a chamada, dentro de `begin ... rollback`, gravou um aviso pela função antiga.

**Correção proposta:** na expressão do pedaço, uma alternativa para identificador inteiro antes da do `$tag$` (por exemplo `[A-Za-z_][A-Za-z0-9_$]*`), para que um `$` dentro de identificador nunca abra literal; um controle `pg_temp` com `w$q$` e uma prova com a chamadora da S6.

## 6. Regressão em `de9accf`

Rodou inteira no worktree, ao mesmo tempo que o ensaio, o e2e e as sabotagens (cerca de 55 min com os 4 núcleos divididos). **96 de 96 provas pegaram o furo, saída 0, nenhum `❌`.** As provas novas ou mexidas pela 0.21.3 falharam exatamente nas verificações anunciadas:

| Prova | Falharam |
| --- | --- |
| 25 (sem a isenção dos avisos; remove também 20261225100100) | AVS01d, AVS04a, AVS06d, LIM15a a LIM15c, LIM17a a LIM17c, TAD08a a TAD08c, TAD14k e TAD23n |
| 30 (sem a janela do aviso) | AVS01d, AVS04a, LIM17a a LIM17c, TAD08a a TAD08c e TAD23n |
| 50 (sem a reautenticação, também nas cópias novas) | TAD08a a TAD08c, TAD09a a TAD09h, TAD09l, TAD09m e TAD15 |
| 64 (avisos pelas funções antigas) | AVS01a a AVS01d, AVS02a, AVS02b, AVS03a, AVS03b, AVS04a, AVS05c, AVS07a a AVS07c, PRV09i, TAD22c, TAD22d e TAD23n |
| 90 (`perfil_para_gravar` de volta a `for update`) | TAD22b, TAD22c e TAD22d |
| 94 (sem a trava do começo das RPCs) | TAD22a, TAD23a a TAD23l e TAD23n |
| 95 (sem a tentativa no gatilho) | TAD23l, TAD23m e TAD23r |
| 96 (sem o isolamento no gatilho) | TAD23o |
| 97 (sem o descarte do aviso) | TAD23p |
| 98 (o teto sem a trava da linha) | TAD22f |
| 99 e 100 (`$q$'$q$` e `$q$--$q$`) | AVS05c |

Nenhuma prova cobre o R0213-01, o R0213-02 nem o R0213-04 (seções 4.1 e 5).

## 7. Informativos da revisão anterior

| Item | Situação |
| --- | --- |
| R0212-01 | Resolvido (seções 1 e 3) |
| R0212-02 | Resolvido: TAD22f e Prova 98 |
| R0212-03 | Resolvido para a SB-A e a SB-A2 (Provas 99 e 100); variante nova no R0213-04 |
| R0212-05 | Resolvido: texto da emenda corrigido; conferido que `privado.janelas_de_aviso` só tem a chave primária |
| R0212-07 | Resolvido para `notificacoes_app` (RF-D12d, TAD23p, S4); `fila_envios` conferido na seção 3.5 |

## 8. Pendências propostas (para o controle; este arquivo não edita `docs/00-controle`)

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND nova | R0213-01 | `privado.executar_retencao` relê o perfil sob `for update` (inativo, não anonimizado, desativado antes do corte) antes de anonimizar; opcional, um bloco de exceção por titular; prova pelo `dblink`; corrigir a linha da retenção no levantamento da emenda da PEND-358 |
| PEND nova | R0213-02 | TAD da retenção de administrador desativado com a trava ocupada e prova que tira a mudança (a) do gatilho |
| Opcional | R0213-03 | Guarda barata antes da trava dos administradores; mensagem própria para o 55P03 das ações de pessoas |
| Opcional | R0213-04 | AVS05c com o identificador inteiro antes do `$tag$`; controle e prova |
| Runbook | R0213-05 | Ramo sem pessoa elegível; o caso do convidado pendente; o papel dono hospedado a verificar |
| Armadilha (AGENTS.md) | seção 3.5 | O e-mail ao anonimizado só fica de fora porque o aviso no app vem antes do laço do e-mail; função nova que grave em `fila_envios` relê o destinatário depois da espera |
