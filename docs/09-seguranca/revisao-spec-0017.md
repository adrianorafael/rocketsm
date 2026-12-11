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
