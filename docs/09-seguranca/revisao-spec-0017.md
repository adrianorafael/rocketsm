# Revisão de segurança e código: spec 0017

Revisor: agente de segurança e código do squad, sem participação na escrita da spec nem da implementação (R19). Data: 2026-12-11. Nível do projeto: N3 (P-001). Base revisada: branch `claude/vigilant-faraday-fp30fl`, ponta `e83d3a7`, versão 0.16.0; implementação de `64ce7e5` a `ec32f20` (diff desde `f67dcee`).

## 1. Resumo

Foram lidos por inteiro a spec `specs/0017-limite-de-email-regras-e-entregas.md`, as quatro migrações `supabase/migrations/20261217100000` a `20261217100300`, `qa/banco/limites-e-regras.sql`, as Provas 19 e 20 de `qa/banco/provar-regressao.sh`, `lib/dominio/notificacoes/alcance.ts`, `lib/dominio/notificacoes/entradas-de-alcance.ts`, `tests/fixtures/regras-casos.json`, `tests/unit/regras-paridade.test.ts`, as Server Actions, os casos de uso e os dados novos (`app/_acoes/notificacoes.ts`, `app/_acoes/integracoes-de-saida.ts`, `lib/casos-de-uso/administracao/`, `lib/dados/notificacoes.ts`, `lib/dados/saida.ts`, `lib/dados/filas.ts`) e a etapa `resumos_email` do tique (`lib/casos-de-uso/jobs/tique.ts`, `enviar.ts`, `dependencias.ts`). As funções recriadas por cópia (`privado.reservar_eventos`, `privado.enfileirar_webhooks`) foram comparadas por `diff` com a última versão (20261206120000 e 20261214100200): só mudam as linhas marcadas "spec 0017".

Cada hipótese de ataque foi testada num Postgres 16 local com o banco deixado pelo `npm run db:ensaio --manter` (as fixtures `c7000000-...` de `limites-e-regras.sql`), como `authenticated` com os claims de `teste.como(...)` ou como dono. A saída real está na seção 4.

**Veredito: aprovado com ressalvas.** Nenhum achado crítico ou alto: nenhum caminho da sessão comum fura o limite nem lê registro que não poderia, e as RPCs novas são só do administrador com MFA (e do auditor na leitura do canal com problema). As ressalvas são do administrador agindo pela Data API sem a Server Action (limitador de teste, reenvio), de um modo de falha novo por trava (deadlock), de avisos de segurança que entram no limite e de pontos que as provas não cobrem.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 4 |
| Baixa | 6 |

O que foi conferido e está correto:

- Nenhuma tabela nova em `public`; `privado.canais_com_problema` sem grant para `anon` nem `authenticated` (LIM02m). As tabelas tocadas (`fila_envios`, `regras_notificacao`, `webhooks_saida`, `entregas_webhook`) seguem sem grant para a sessão e com a restritiva `_mfa`; nenhuma é legível pela sessão, então `_demo_isolado` não se aplica.
- As 20 funções novas ou recriadas têm `search_path = ''`; as oito RPCs públicas são só `authenticated` (sem `anon`); as doze de `privado` não são executáveis pela sessão (consulta a `pg_proc` na seção 4, T0).
- Ordem dos gatilhos `before insert` em `fila_envios`: `conferir_canal`, `lote_demo`, `sem_nota_privada`, `vigiar_limite_de_email`. O limite roda depois do bloqueio de nota privada, como o desvio 1 diz.
- A trava por endereço funciona em READ COMMITTED: duas transações simultâneas de 15 linhas para o mesmo endereço gravam 20 `pendente` e 10 `retida` (T3).
- Destinatários extras passam pelos mesmos filtros de perfil, lote e permissão (`privado.destinatario_pode`) e o autor não recebe (LIM07c, LIM07d); regra de nota privada não aceita extra (`ck_regras_nota_privada_extras`, vale para o dono); nota privada nunca sai por e-mail.
- O teste do webhook segue a entrega conferida (`reservar_entregas_webhook` e `postarConferido` em `lib/casos-de-uso/jobs/webhooks-saida.ts`), nunca `fetch`; `feedsm.teste` não é assinável (LIM10f); a carga é sintética e sem `tarefa_id`.
- O e-mail do teste do modelo sai de `perfis` pelo `auth.uid()`, nunca de parâmetro.
- R10: `regra_em_json`, a leitura do webhook e `ler_registro_de_entregas` montam o JSON por chave explícita, e o código da 0.15.0 lê `estado` como texto livre; os estados novos não entram em `reservar_envios`.
- R17: a busca por travessão não acha nada.
- Ensaio, provas e testes passam (seção 4, T1 e T2).

## 2. Achados

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção sugerida |
| --- | --- | --- | --- | --- | --- |
| R0017-01 | média | `supabase/migrations/20261217100100_cria_resumo_alcance_teste_e_reenvio.sql:433-470` e `:472-492`; `lib/casos-de-uso/administracao/notificacoes.ts:84`; `lib/casos-de-uso/administracao/integracoes-de-saida.ts:147` | O limite de 5 testes por hora (RF-Z09, RF-Z10, seção 9 da spec) só existe no caso de uso. `public.enviar_teste_modelo` e `public.enviar_evento_teste_webhook` são executáveis por `authenticated` pela Data API, e um administrador com sessão `aal2` chama a RPC direto, sem a Server Action. O e-mail de teste (`notificacao.teste`) também é isento do limite de 20 por hora (RF-Z02), então não há teto nenhum: inundação da própria caixa, da cota do provedor e da reputação do domínio, e entregas assinadas sem limite para a URL do webhook. Contraria o princípio da própria spec ("o banco é a barreira"). | T4: 40 chamadas de cada RPC na mesma transação, 41 linhas `notificacao.teste` pendentes e 41 entregas `feedsm.teste` | Conferir o limite dentro das duas RPCs (por exemplo, contar `notificacao.teste` do `auth.uid()` na última hora em `fila_envios`, e `webhook_testado` do ator em `auditoria` na última hora, e recusar com o código de limite), com verificação no ensaio pela sessão. Manter o limitador da Server Action só para a mensagem. |
| R0017-02 | média | `20261217100100_cria_resumo_alcance_teste_e_reenvio.sql:495-517` (linha 509) | `public.reenviar_envio` volta a `pendente` qualquer linha em `falhou` ou `dead_letter`, sem reconferir o destinatário e sem passar pelo limite (o gatilho é só de inserção e conta pela `criado_em` original). (a) Pessoa desativada, de lote de demonstração ou que perdeu acesso ao registro desde o despacho recebe o e-mail antigo; o resumo da hora confere isso (`gerar_resumos_email` suprime inativo), o reenvio não. (b) Linhas antigas reenviadas somam-se às 20 da hora atual para o mesmo endereço. O mesmo vale para o reenvio em lote depois de uma queda do provedor, que a seção 9 não lista como risco residual. | T5: linha `dead_letter` de pessoa com `ativo = false` volta a `pendente`. T6: 20 pendentes na hora mais 10 `dead_letter` de ontem reenviadas: 30 pendentes para o mesmo endereço | No reenvio, suprimir (`destinatario_inativo`) quando o perfil não está ativo, foi anonimizado, mudou de lote ou o endereço não é mais o de `perfis`, e reconferir `privado.destinatario_pode` quando há `tarefa_id`. Aplicar a mesma conta do limite (função comum com o gatilho), retendo a linha reenviada que passaria de 20 na hora atual. Verificações no ensaio. |
| R0017-03 | média | `20261217100200_limita_emails_por_hora.sql:25`; `lib/casos-de-uso/jobs/despachar.ts:84-108`; `lib/casos-de-uso/jobs/tique.ts:229-231`; `20261212100100_repassa_aprovacoes_de_desativado.sql:69-92` | Modo de falha novo. A trava `pg_advisory_xact_lock` por endereço vale até o fim da transação. O despacho do tique grava até 100 eventos numa transação só, e `despacharAposCommit` (depois de cada ação, outra instância e outra conexão) e as RPCs que avisam várias pessoas (`desativar_usuario`, repasse de aprovações) gravam endereços em outra ordem. Duas transações que pegam os mesmos dois endereços em ordem inversa terminam em `deadlock detected`: uma é desfeita. Não há perda (os eventos ficam sem `despachado_em` e voltam no próximo tique), mas a ação do administrador pode falhar com erro genérico, o pós-commit cai no log como erro e a espera pelo tique serializa o pós-commit. A spec declara a serialização (risco 3), não o deadlock. | T7: duas transações, endereços A depois B e B depois A: `ERROR: deadlock detected`, contexto `privado.vigiar_limite_de_email() line 10` | Reduzir a janela: despacho do tique com uma transação por evento (ou lotes pequenos) e linhas de cada `gravar_despacho` e de `enfileirar_aviso_por_email` ordenadas por `lower(destino)`. Tratar 40P01 no pós-commit e no tique como devolução sem erro. Registrar o modo de falha na spec e no runbook, e uma verificação de duas sessões no ensaio. |
| R0017-04 | média | `20261217100100_cria_resumo_alcance_teste_e_reenvio.sql:17-26`; `20261212100100_repassa_aprovacoes_de_desativado.sql:89-92`; `20261216100200_cria_saida_ao_canal_recifragem_e_avisos.sql:164-172` | Todo aviso de `privado.avisar_pessoas` sai como `conta.aviso` e conta no limite. (a) O aviso de segurança da conta (papel de administração concedido, RN-517) fica retido até o resumo da hora quando a pessoa já recebeu 20 e-mails: quem consegue gerar 20 e-mails para um administrador na hora (registros num grupo sem coordenador caem nos administradores pela RN-326) atrasa em até uma hora o alerta que existe para detectar abuso de conta. (b) "Nova aprovação" do repasse (aprovador desativado) também é `conta.aviso` e é retida, contra o RF-Z02 e a RN-463, que isentam aprovação. Nenhuma linha de `fila_envios` usa o prefixo `aprovacao.` que a isenção prevê. A spec deixa (a) como questão ao PO (seção 14, item 2); a recomendação desta revisão é isentar. | T8: `email_conta_no_limite('conta.aviso', null) = true`; `email_conta_no_limite('item_requisicao.aprovacao_solicitada', 1) = false` | Tipos próprios para os avisos que não podem esperar (por exemplo `conta.seguranca` para RN-517 e `aprovacao.repassada` para o repasse), passados por `avisar_pessoas` e isentos em `email_conta_no_limite`, com verificação no LIM03. Fechar a questão 2 da seção 14 com o PO. |
| R0017-05 | baixa | `20261217100100_cria_resumo_alcance_teste_e_reenvio.sql:92-105` (linhas 97 e 101-103); `qa/banco/limites-e-regras.sql:216-220` (LIM05f) | O id do resumo é determinístico por endereço e hora. Uma linha retida da hora H que só é gravada depois do resumo de H (a `criado_em` é o `now()` do início da transação: despacho ou RPC que começou antes da virada e terminou depois do tique) cai no `on conflict do nothing`, e mesmo assim passa a `resumida` apontando para um resumo que não a contém: a notificação some sem envio. O LIM05f trata esse caminho como esperado (pensado para o tique repetido). | T9: retida das 10h59 gravada depois do resumo das 10h: fica `resumida`, nenhum resumo novo, o corpo do resumo enviado não a lista | Só marcar `resumida` as linhas listadas num resumo efetivamente gravado; sem gravar, gerar um resumo complementar com id por endereço, hora e menor id retido, ou deixar a linha `retida` com outra chave. Ajustar o LIM05f para distinguir regravação de linha nova. |
| R0017-06 | baixa | `20261217100200_limita_emails_por_hora.sql:25-32`; `qa/banco/limites-e-regras.sql` (LIM03, LIM04) | (a) A conta só enxerga a linha da outra transação porque o comando roda em READ COMMITTED com instantâneo novo depois da trava. Em REPEATABLE READ ou SERIALIZABLE o instantâneo é anterior à trava e duas transações passam juntas. Hoje nenhum caminho usa outro isolamento (busca por `isolation` em `lib` e nas migrações sem resultado). (b) Nenhuma verificação do ensaio prova a trava: sem `pg_advisory_xact_lock`, o ensaio continuaria passando. | T10: duas transações REPEATABLE READ de 15 linhas: 30 pendentes. T11: gatilho recriado sem a trava, duas transações READ COMMITTED: 30 pendentes (gatilho restaurado depois) | Recusar no gatilho quando `current_setting('transaction_isolation') <> 'read committed'`, ou documentar a premissa na migração e no AGENTS.md. Acrescentar ao ensaio (ou a uma prova) a corrida de duas sessões. |
| R0017-07 | baixa | `20261217100200_limita_emails_por_hora.sql:21` e `:26` | "Também para o dono" vale só para a linha que nasce `pendente` com `criado_em` padrão. O dono grava `estado = 'falhou'` (que `reservar_envios` pega) ou `criado_em` retroativo e a linha sai sem contar na hora atual. Só o dono e funções `security definer` gravam na fila, e nenhuma faz isso hoje; o efeito é a afirmação da Prova 19 ser mais larga que a guarda. | T6: linha do dono com `criado_em` duas horas antes fica `pendente`; linha do dono com `estado = 'falhou'` fica `falhou` | No gatilho, tratar também `falhou` como estado de envio e contar pela hora de `now()` (ou forçar `new.criado_em := now()` para e-mail). |
| R0017-08 | baixa | `20261217100000_amplia_fila_regras_e_webhooks.sql:82-88` e `:117-131`; `lib/dominio/notificacoes/alcance.ts:38-41` | Paridade de semântica: as duas portas aceitam número não canônico (`2.0`) na lista de grupos, serviços ou itens, porque conferem o valor numérico, mas `privado.regra_casa` compara o texto (`jsonb_array_elements_text`), e `2.0` nunca casa com o grupo 2. A regra deixa de valer em silêncio (falha fechada: ninguém recebe a mais). Pela Server Action o JSON vem de números do JavaScript e sai canônico; só a Data API alcança. | T12: `condicoes_de_regra_invalidas('{"grupos":[1.0]}')` nulo; `regra_casa('{"grupos":[2]}', 4) = t`, `regra_casa('{"grupos":[2.0]}', 4) = f` | Comparar como número em `regra_casa` (`g::numeric = t.grupo_atribuido_id`), ou normalizar ao gravar; fixture nova em `regras-casos.json` com o caso. |
| R0017-09 | baixa | `lib/casos-de-uso/jobs/enviar.ts:128-130`; `lib/dominio/filas/atraso.ts:67-69`; `lib/integracoes/email/resend.ts:78` e `:85` | O canal fica "com problema" por qualquer falha não transitória do provedor, inclusive 401 e 403 (chave da API inválida, domínio não verificado) e `sem_id`: um erro de configuração marca todas as pessoas que receberam e-mail no período. E o caso do aceite ("endereço inexistente") pode nunca acontecer de forma síncrona: o provedor costuma aceitar o envio e devolver o bounce depois (a verificar, CT-Z09). Nada deixa de ser enviado pela marca (divergência 8), então o efeito é diagnóstico errado na tela. | Leitura das linhas citadas | Marcar só pelos códigos que falam do destinatário (validação do campo `to`) e tratar 401 e 403 como falha de configuração (alerta, sem marca). Pendência para o bounce assíncrono pelo webhook do provedor. |
| R0017-10 | baixa | `specs/0017-limite-de-email-regras-e-entregas.md:152`; `CHANGELOG.md:52`; `docs/10-system-design/observabilidade-e-operacao.md:73`; `docs/07-integracoes/saida-chat-email-whatsapp-sms.md:49` | R13: a spec e o CHANGELOG falam em nove RPCs públicas novas; são oito (laço de grant da migração e `pg_proc`). A lista de etapas do tique em `observabilidade-e-operacao.md` não tem `resumos_email`, e a lista de estados de `fila_envios` em `saida-chat-email-whatsapp-sms.md` não tem `retida` nem `resumida`. | T0 (oito RPCs públicas); leitura | Corrigir a contagem e as duas listas. |

## 3. Observações sem achado

- A isenção de incidente grave é lida do banco no momento da inserção, como pede a RN-463. Quem pode marcar um INC como grave passa, para aquele registro, a mandar e-mail sem limite aos participantes; o agrupamento de 2 minutos por registro amortece. Risco aceito pela regra, registrado aqui para o PO.
- O resumo lista os assuntos das retidas, que já passaram pela permissão do destinatário no despacho (risco residual 2 da spec). Como na fila comum, a permissão não é reconferida no envio.
- `public.definir_alcance_regra_notificacao` confere que pessoas e grupos existem, mas não os ids dentro das condições (grupo, serviço, item). Id inexistente só faz a regra não casar.
- R10, com a 0.15.0 no ar depois das migrações: a 0.15.0 não tem a etapa `resumos_email`, então o e-mail retido espera até a 0.16.0 subir (atraso, não perda: o resumo pega todas as horas já fechadas).

## 4. Testes e saídas

Comandos rodados no worktree desta revisão (`e83d3a7`), com `npm ci` antes.

**T1. Testes unitários.** `npx vitest run tests/unit`:

```
 Test Files  81 passed (81)
      Tests  1497 passed (1497)
```

**T2. Ensaio e provas.** `bash qa/banco/rodar.sh --manter`:

```
  limites_e_regras: 93 de 93
TOTAL=2184 PASSOU=2184 FALHOU=0
```

`bash qa/banco/provar-regressao.sh` (código de saída 0), as duas provas novas:

```
TOTAL=2184 PASSOU=2180 FALHOU=4
sem o limite de e-mails por hora, falharam: LIM04a LIM04b LIM04c LIM04d
TOTAL=2184 PASSOU=2179 FALHOU=5
sem a guarda das condições da regra, falharam: LIM08a LIM08b LIM08c LIM08d LIM08e
```

**T0. Privilégios e `search_path`.** `select oid::regprocedure, prosecdef, proconfig, has_function_privilege('anon', oid, 'execute'), has_function_privilege('authenticated', oid, 'execute') from pg_proc where proname in (...)` sobre as 20 funções da spec: todas com `search_path=""`; as oito de `public` (`ler_alcance_regra_notificacao`, `definir_alcance_regra_notificacao`, `ler_grupos_webhook_saida`, `definir_grupos_webhook_saida`, `enviar_teste_modelo`, `enviar_evento_teste_webhook`, `reenviar_envio`, `ler_canais_com_problema`) com `anon = f` e `authenticated = t`; as doze de `privado` com `f` e `f`. `has_table_privilege('authenticated', 'privado.canais_com_problema', 'select') = f`. Nenhum grant de tabela ou coluna para `anon` ou `authenticated` em `fila_envios`, `regras_notificacao`, `webhooks_saida` e `entregas_webhook`.

**T3. Corrida em READ COMMITTED.** Duas sessões `psql` em paralelo, cada uma com `begin; select pg_sleep(0.5); insert ... select ... from generate_series(1,15); select pg_sleep(1); commit;` para o mesmo endereço fictício:

```
  estado  | count
----------+-------
 pendente |    20
 retida   |    10
```

Um `insert ... select` só, de 30 linhas para um endereço: 20 `pendente` e 10 `retida`.

**T4. Testes sem limite pela RPC (R0017-01).** Como `authenticated`, `teste.como(<administrador c7...01>, 'aal2')`, `select count(public.enviar_teste_modelo(18)) from generate_series(1,40)` e o mesmo com `enviar_evento_teste_webhook(1)`; depois, como dono:

```
40
40
pendente|41      -- fila_envios, tipo_evento = 'notificacao.teste', destinatario = o administrador
pendente|41      -- entregas_webhook, evento = 'feedsm.teste'
```

**T5. Reenvio para pessoa desativada (R0017-02a).** Linha `dead_letter` de e-mail para o perfil `c7...07` (`ativo = f`, não anonimizado); `public.reenviar_envio(392)` como o administrador:

```
{"reenviado": true}
392|pendente|0
```

**T6. Reenvio e dono contra o limite (R0017-02b, R0017-07).** Para um endereço fictício: 20 linhas `pendente` na hora, 10 `dead_letter` com `criado_em` de um dia antes, uma do dono com `criado_em` duas horas antes e uma do dono com `estado = 'falhou'`. Antes e depois de reenviar as 10 pelo administrador:

```
falhou-direto|falhou|1
retro|pendente|1
velha|dead_letter|10
x|pendente|20
-- depois do reenvio
velha|pendente|10
x|pendente|20
```

**T7. Deadlock entre endereços (R0017-03).** Sessão 1: insere para o endereço A, `pg_sleep(1)`, insere para B; sessão 2: B, depois A:

```
psql:ab.sql:4: ERROR:  deadlock detected
DETAIL:  Process 30752 waits for ExclusiveLock on advisory lock [...]; blocked by process 30753.
Process 30753 waits for ExclusiveLock on advisory lock [...]; blocked by process 30752.
CONTEXT:  SQL statement "SELECT pg_advisory_xact_lock(hashtextextended('fila_envios.email:' || lower(new.destino), 0))"
PL/pgSQL function privado.vigiar_limite_de_email() line 10 at PERFORM
```

**T8. Isenções (R0017-04).** `select privado.email_conta_no_limite('conta.aviso', null), privado.email_conta_no_limite('item_requisicao.aprovacao_solicitada', 1), privado.email_conta_no_limite('mudanca.aprovacao_solicitada', 1)`:

```
t|f|f
```

**T9. Retida depois do resumo (R0017-05).** Retida das 10h30 de 2026-01-06; `gerar_resumos_email('2026-01-06 11:00:30+00')`; outra retida com `criado_em` 10h59min59s gravada depois; `gerar_resumos_email('2026-01-06 11:01:30+00')`:

```
{"resumos": 0, "resumidas": 1, "suprimidas": 0}     -- segunda passada
incidente.atribuido|Primeira|resumida|f
notificacao.resumo|Você tem 1 atualização do FeedSM|pendente|f
incidente.atribuido|Atrasada|resumida|f              -- corpo do resumo não a lista
```

**T10. REPEATABLE READ (R0017-06a).** O T3 com `begin isolation level repeatable read`:

```
 pendente |    30
```

**T11. Trava não provada (R0017-06b).** `20261217100200` reaplicada sem a linha `pg_advisory_xact_lock` e o T3 de novo: `pendente | 30`. A migração original foi reaplicada em seguida (`position('pg_advisory_xact_lock' in prosrc) > 0` verdadeiro).

**T12. Número não canônico (R0017-08).**

```
select privado.condicoes_de_regra_invalidas('{"grupos":[1.0]}')                 -- nulo (aceita)
select privado.regra_casa('{"grupos":[2]}', 4), regra_casa('{"grupos":[2.0]}', 4), regra_casa('{"grupos":[2e0]}', 4)
 t | f | t
```

**R17.** `LC_ALL=C.UTF-8 grep -rnP "[\x{2014}\x{2013}]" --exclude-dir=node_modules --exclude-dir=.git .` sem resultado.

## 5. Limites desta revisão

Nada foi testado contra um projeto Supabase real (PostgREST, isolamento das transações da Data API, gatilho como dono das migrações) nem contra o provedor de e-mail real (CT-Z09, a verificar num preview). A skill `security-audit` não foi rodada. O revisor humano do N3 continua pendente (seção 9 da spec, R-004). Nenhum arquivo além deste relatório foi alterado; os testes de banco rodaram num cluster temporário descartado ao fim.

## 6. Reconferência (0.16.1)

Revisor: agente de segurança e código do squad, sem participação nas correções (R19). Data: 2026-12-11. Base: branch `claude/vigilant-faraday-fp30fl`, ponta `e890e65`, versão 0.16.1. Correções reconferidas: `0825e35` (migrações `20261217100400` a `20261217101100`, LIM04e, LIM05h, LIM12 a LIM16, Provas 21 a 26), `7efb5c4` (R0017-09 e mapeamento do `54000`), `09d92d0` (R0017-10), `95f4f13` (uma espera da trava por transação) e a emenda da ADR 0042 em `e890e65`.

**Veredito: aprovado com ressalvas.** Os dez achados foram tratados: oito corrigidos e dois em parte (R0017-07 e R0017-09, este como o próprio autor declara). As correções trouxeram três achados novos, todos baixos (seção 6.3). Nenhum é crítico, alto ou médio.

### 6.1 Situação de cada achado

| ID | Situação | Evidência |
| --- | --- | --- |
| R0017-01 | Corrigido | `20261217100400_limita_testes_por_hora.sql:21-32`: `privado.conferir_limite_de_testes` conta `modelo_testado` e `webhook_testado` do ator na trilha da última hora, sob trava por pessoa, e recusa com `54000`. É chamada nas duas RPCs (`:51` e `:84`); o diff com `20261217100100` só mostra essa linha (e o `v_uid` do webhook). LIM12a e LIM12b recusam o sexto teste pela RPC, sem a Server Action; LIM12c conta as linhas. A Prova 21 falha exatamente LIM12a a LIM12c. `lib/dados/notificacoes.ts` e `lib/dados/saida.ts` mapeiam `54000` para `limite_de_taxa`. |
| R0017-02 | Corrigido, com um resto novo (R0017-11) | `20261217100900_reconfere_reenvio.sql:46-65`: perfil ativo, não anonimizado, mesmo lote, mesmo endereço e `destinatario_pode` de hoje; senão `suprimida:destinatario_inativo` e `{"reenviado": false}`. `:67-75`: o e-mail reenviado ganha `criado_em = now()` e passa por `motivo_de_retencao_de_email`. LIM13a a LIM13d; a Prova 22 falha exatamente essas quatro. A conferência do interno só olha o evento da linha, não os agrupados (R0017-11). |
| R0017-03 | Corrigido | `20261217100600_cria_trava_do_limite_de_email.sql:36-60`: `pg_try_advisory_xact_lock` de 20 em 20 ms por até 1 s, uma espera por transação (`feedsm_limite.esperou`). Quem não pega a trava retém a linha como `limite_trava_ocupada`, que o tique decide de novo (`20261217101000_completa_resumo_da_hora.sql:51-67`). LIM14b (ordem inversa em duas conexões, sem deadlock) passa; a Prova 23 (trava que espera) falha exatamente a LIM14b. O deadlock virou atraso de até um tique (seção 6.2, T15). |
| R0017-04 | Corrigido, com um resto novo (R0017-12) | `20261217100500_isenta_avisos_de_seguranca_e_repasse.sql:28-38` (`conta.seguranca` isento), `:98-104` (RN-517) e `:178-180` (`aprovacao.repassada`, isento pelo prefixo). O diff com `20261211100100`, `20261212100100` e `20261216100200` só mostra as linhas marcadas "R0017-04"; `avisar_pessoas` passa a delegar a `avisar_pessoas_com_tipo` com `conta.aviso`, mesmo corpo. LIM15a a LIM15c; a Prova 25 falha exatamente essas três. A decisão continua com o PO (PEND-184). |
| R0017-05 | Corrigido (sem prova própria, ver R0017-13) | `20261217101000_completa_resumo_da_hora.sql:94-143`: a retida só vira `resumida` quando entra num resumo gravado; a que chega depois vai a um complementar com id por endereço, hora e menor id; sem gravar, fica `retida`. LIM05h passa. Com a migração removida, falham LIM05h e LIM14c (T14). |
| R0017-06 | Corrigido | (a) `20261217100600_cria_trava_do_limite_de_email.sql:42-44`: fora de READ COMMITTED a trava devolve falso e a linha fica `limite_trava_ocupada`; LIM14d passa, e falha quando só essas três linhas são retiradas (T14). (b) LIM14a, com duas conexões pelo `dblink`, prova a trava: a Prova 24 (sem trava) falha LIM14a e LIM14b. |
| R0017-07 | Em parte | `20261217100800_ajusta_limite_de_email.sql:25`: a linha que nasce `falhou` também conta (LIM04e; a Prova 19 a inclui). O `criado_em` retroativo do dono continua fora da guarda, agora declarado no cabeçalho da migração (`:11-17`) e no comentário da Prova 19; a sugestão de forçar `criado_em := now()` não foi adotada. O efeito segue restrito ao dono e a funções `security definer`, e nenhuma grava `criado_em` retroativo. |
| R0017-08 | Corrigido | `20261217101100_compara_condicoes_como_numero.sql:35-52`: comparação por `numeric`, só para elementos `number`. Fixture nova em `tests/fixtures/regras-casos.json`; LIM16a e LIM16b. A Prova 26 falha exatamente a LIM16a. |
| R0017-09 | Em parte (como o autor declara) | `lib/dominio/notificacoes/canal-com-problema.ts` e `lib/casos-de-uso/jobs/enviar.ts:136-139`: só `resend:400:validation_error` marca; 401, 403, `sem_id`, cota e rede contam em `falhas_do_provedor`. O adaptador produz `resend:${status}:${nome}` (`lib/integracoes/email/resend.ts:85`), então o código casa. Resta o 400 `validation_error` também para chave inválida e o bounce assíncrono: PEND-182 e PEND-183. |
| R0017-10 | Corrigido | Spec 0017 linha 165 e `CHANGELOG.md:34` dizem oito RPCs; `observabilidade-e-operacao.md:73` lista `resumos_email`; `saida-chat-email-whatsapp-sms.md:49` lista `retida` e `resumida`. |

### 6.2 O que foi procurado nas correções

- **Segurar a trava para reter e-mail de outra pessoa (T15).** Só segura a trava do endereço X quem insere em `fila_envios`, para X, um e-mail que conta: o despacho e os jobs (conexão do servidor), as RPCs da administração que avisam pessoas (`definir_papeis_usuario`, `desativar_usuario` e o repasse) e `incluir_membro_grupo`, que o coordenador do grupo também chama e que avisa os coordenadores de grupo restrito (RN-531); cada uma segura a trava só durante a própria requisição. A sessão comum não tem grant em `fila_envios` nem em `eventos_atividade` (`has_table_privilege` falso), e `travar_endereco_de_email`, `motivo_de_retencao_de_email` e `avisar_pessoas_com_tipo` não são executáveis por `anon` nem `authenticated`. Mesmo segurando, nada se perde: com a sessão A segurando X por 6 s, 30 `conta.aviso` da sessão B esperaram 1,01 s no total (uma espera por transação) e ficaram `limite_trava_ocupada`, os isentos (`conta.seguranca`, `aprovacao.repassada`) saíram `pendente` na hora, o tique durante A não mexeu nelas e, depois do commit de A, o tique deixou 20 contando na hora (a de A mais 19) e 11 em `limite_por_hora`. O custo é atraso de até um tique, já registrado na PEND-186.
- **Isenções forjadas.** `tipo_evento` do despacho é `<tipo da tarefa>.<tipo do evento>`, e o evento só nasce por gatilho: inserir em `eventos_atividade` como solicitante dá `permission denied` (T16). Os dois tipos novos (`conta.seguranca`, `aprovacao.repassada`) só saem de literais em funções `security definer` sem grant para a sessão. Nenhum caminho deixa quem chama escolher o tipo.
- **Cópias por diff.** `definir_papeis_usuario`, `repassar_aprovacoes`, `avisar_pessoas`, `email_conta_no_limite`, `enviar_teste_modelo`, `enviar_evento_teste_webhook` e `regra_casa` comparadas com a última versão: só as linhas marcadas mudam. `search_path = ''` nas catorze funções tocadas; as RPCs públicas seguem `anon = f`, `authenticated = t`; as de `privado`, `f` e `f` (T17).
- **Resumo complementar.** Sem colisão possível do id complementar em uso normal (as linhas resumidas ganham `detalhes.resumo` na mesma transação do insert). A retida que já tem `detalhes.resumo` volta a `resumida` sem reenvio, como antes.
- **Observações sem achado.** (a) A linha `limite_trava_ocupada` é decidida pela hora da própria `criado_em` (`20261217101000_completa_resumo_da_hora.sql:60`): a que fica presa na virada sai na hora seguinte contada na anterior, então o relógio de parede pode ver um pouco mais de 20 por hora para o mesmo endereço; limitado às linhas presas no último tique da hora. (b) A decisão de novo devolve a `pendente` sem reconferir o perfil (o resumo suprime inativo; a fila comum também não reconfere no envio, seção 3). (c) Com a 0.16.0 no ar, a sexta chamada de teste pela Server Action nunca chega ao banco; pela RPC, o `54000` sai como erro genérico (R10 aceitável).

### 6.3 Achados novos

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção sugerida |
| --- | --- | --- | --- | --- | --- |
| R0017-11 | baixa | `supabase/migrations/20261217100900_reconfere_reenvio.sql:53-57` | O reenvio decide "interno" só pelo `id_evento` da linha. Uma linha agrupada (`detalhes.eventos`, `gravar_despacho` de 20261206120000) pode ter um primeiro evento público e outro interno no corpo; quem perdeu o acesso interno desde o despacho, mas ainda vê o registro, recebe de novo o corpo com o texto interno. Exige o administrador reenviar e uma pessoa que perdeu o acesso interno depois do despacho. Há eventos internos que saem por e-mail (`sla_violado` e `atribuido` por violação, em 20261205120200); a sondagem usou `nota_privada` como o evento interno, mas a decisão do reenvio só lê `visibilidade`, não o tipo. | T13 (linha forjada pelo dono): linha `dead_letter` para o solicitante (`destinatario_pode(sol, t, true) = f`, `(sol, t, false) = t`) com `detalhes.eventos = [público, interno]`: `{"reenviado": true}`, linha volta à fila (`retida` só porque o endereço já tinha 20 na hora) | Interno quando qualquer evento de `detalhes.eventos` (ou o `id_evento`) for `interna`; verificação no LIM13. |
| R0017-12 | baixa | `20261217100500_isenta_avisos_de_seguranca_e_repasse.sql:33` e `:98-104` | Efeito da correção do R0017-04: `conta.seguranca` não tem teto nenhum. Um administrador com `aal2` chama `definir_papeis_usuario` em laço pela Data API (trocar `auditor` não corta sessões) e cada chamada manda um e-mail a cada outro administrador. Antes da 0.16.1 esses avisos paravam em 20 por hora e iam ao resumo. Mesma classe do R0017-01 (administrador sem a Server Action); cada chamada muda papéis de verdade e fica na trilha. | T18: 30 chamadas numa transação: 377 linhas `conta.seguranca` `pendente` para 13 endereços (cerca de 29 por endereço, acima de 20) | Teto próprio no banco para `conta.seguranca` (por exemplo, agrupar avisos do mesmo destinatário na hora, ou limitar `definir_papeis_usuario` por ator como o `conferir_limite_de_testes`), a decidir junto da PEND-184. |
| R0017-13 | baixa | `qa/banco/provar-regressao.sh:725-737` | Lacuna de prova: o R0017-05 (resumo complementar) e a conferência do isolamento do R0017-06 não têm prova própria; as Provas 23 e 24 mantêm o teste do isolamento. O ensaio pega as duas (T14), mas nada garante que continue pegando. | T14 | Provas 27 (sem `20261217101000`: falham LIM05h e LIM14c) e 28 (trava sem o teste do isolamento: falha LIM14d). |

### 6.4 Testes e saídas

Comandos rodados no worktree desta reconferência (`e890e65`), com `npm ci` antes.

**T1. Testes unitários.** `npm test`:

```
 Test Files  82 passed (82)
      Tests  1514 passed (1514)
```

**T2. Ensaio.** `bash qa/banco/rodar.sh --manter` (o `npm run db:ensaio` é `bash qa/banco/rodar.sh`, mais o `--manter`):

```
  limites_e_regras: 112 de 112
TOTAL=2203 PASSOU=2203 FALHOU=0
```

**T3. Provas.** `bash qa/banco/provar-regressao.sh` (o mesmo comando de `npm run db:ensaio:regressao`), as Provas 19 a 26 da spec 0017:

```
sem o limite de e-mails por hora, falharam: LIM04a LIM04b LIM04c LIM04d LIM04e LIM14a LIM14b LIM14d
sem a guarda das condições da regra, falharam: LIM08a LIM08b LIM08c LIM08d LIM08e
Prova 21, sem o limite de testes no banco, falharam: LIM12a LIM12b LIM12c
Prova 22, sem a reconferência do reenvio, falharam: LIM13a LIM13b LIM13c LIM13d
Prova 23, com a trava que espera, falharam: LIM14b
Prova 24, sem a trava do endereço, falharam: LIM14a LIM14b
Prova 25, sem a isenção dos avisos de segurança e do repasse, falharam: LIM15a LIM15b LIM15c
Prova 26, sem o casamento por número, falharam: LIM16a
EXIT=0          -- 26 provas, todas com exatamente as falhas esperadas
```

**T13. Reenvio de linha agrupada (R0017-11).** Como dono, com a linha forjada (o despacho não agrupa nota privada; qualquer evento `interna` serve, porque o reenvio só lê a visibilidade): dois eventos no registro do solicitante (`nota_publica` pública, `nota_privada` interna), linha `dead_letter` com `id_evento` do público e `detalhes.eventos` com os dois; como o administrador `aal2`, `public.reenviar_envio`:

```
sol_le_interno | sol_ve_tarefa
 f              | t
{"reenviado": true}
331 | retida | limite_por_hora
```

**T14. Sabotagens sem prova própria (R0017-13).** `MIGRACOES=<cópia> bash qa/banco/rodar.sh`, uma cópia sem `20261217101000` e outra com `20261217100600` sem as três linhas do isolamento:

```
-- sem 20261217101000
FALHOU: LIM05h a retida gravada depois do resumo da hora vai a um resumo complementar que a lista
FALHOU: LIM14c o tique decide de novo a retida por trava ocupada: cabe, volta a pendente; não cabe, espera o resumo da hora
TOTAL=2203 PASSOU=2201 FALHOU=2
-- trava sem a conferência do isolamento
FALHOU: LIM14d em REPEATABLE READ o e-mail que conta fica retido por trava ocupada
TOTAL=2203 PASSOU=2202 FALHOU=1
```

**T15. Trava segurada por outra transação.** Sessão A: `begin`, um e-mail que conta para o endereço X, `pg_sleep(6)`, `commit`. Sessão B, durante A: dois isentos, depois 30 `conta.aviso` num comando, depois `gerar_resumos_email()`; de novo depois do commit de A:

```
Time: 6.099 ms                      -- conta.seguranca e aprovacao.repassada
Time: 1011.792 ms (00:01.012)       -- 30 conta.aviso
B apr|pendente||1
B aviso|retida|limite_trava_ocupada|30
B seg|pendente||1
durante A|retida|limite_trava_ocupada|30
-- depois do commit de A e de um tique
depois de A|pendente||22
depois de A|retida|limite_por_hora|11
```

**T16. Evento forjado.** `has_table_privilege('authenticated', ...)` em `eventos_atividade` (insert, update) e `fila_envios` (insert): `f|f|f`. Como o solicitante, `insert into public.eventos_atividade (..., 'aprovacao_solicitada', ...)`: `ERROR: permission denied for table eventos_atividade`.

**T17. Privilégios.** `pg_proc` das catorze funções tocadas: todas com `search_path=""`; `enviar_teste_modelo`, `enviar_evento_teste_webhook`, `reenviar_envio` e `definir_papeis_usuario` com `anon = f`, `authenticated = t`; `conferir_limite_de_testes`, `travar_endereco_de_email`, `motivo_de_retencao_de_email`, `avisar_pessoas_com_tipo`, `avisar_pessoas`, `email_conta_no_limite`, `vigiar_limite_de_email`, `gerar_resumos_email`, `regra_casa` e `repassar_aprovacoes` com `f` e `f`.

**T18. Avisos de segurança sem teto (R0017-12).** Como o administrador `aal2`, numa transação, `definir_papeis_usuario` 30 vezes alternando `auditor` no mesmo perfil:

```
conta.seguranca | pendente | 377 | 13      -- linhas, endereços distintos
```

**R17.** `LC_ALL=C.UTF-8 grep -rnP "[\x{2014}\x{2013}]" --exclude-dir=node_modules --exclude-dir=.git .` sem resultado.

### 6.5 Limites desta reconferência

Os mesmos da seção 5: nada contra um projeto Supabase real nem contra o provedor de e-mail real. Não foi testado se a Data API alcança as funções de trava do `pg_catalog` (`pg_advisory_lock` e afins) para segurar a chave de um endereço sem inserir na fila; o PostgREST só expõe os esquemas configurados, e a chave sai de `hashtextextended`, previsível (a verificar num projeto). Os testes de banco rodaram em clusters temporários, e as linhas das sondagens T13, T15 e T18 ficaram só no cluster mantido pelo `--manter`, descartado ao fim. Só este relatório foi alterado.
