# Revisão de segurança e arquitetura: portão G1 da spec 0033

Revisor: agente de segurança do squad, sem participação na escrita da spec (R19). Data: 2026-12-23. Nível do projeto: N3 (P-001). Objeto: `specs/0033-administracao-processo-e-sla.md` no commit `9d04b80`, portão de aprovação da spec (R3), antes de qualquer código. As decisões D-1 a D-6 foram tomadas pelo PO como a spec recomenda, salvo a D-3, assumida pela spec 0034 (commit `4a41ca6`); nenhuma é reaberta.

Nenhum comando foi rodado contra Supabase ou Vercel reais. A leitura foi contra `supabase/migrations/`, `lib/`, `qa/banco/`, `docs/` e as specs 0021, 0031 e 0034. O ensaio completo passou (`qa/banco/rodar.sh --manter`, 3264 de 3264) e as sondas rodaram no mesmo banco, em transação desfeita ou em banco descartado depois. A regressão não foi rodada.

## 1. Resumo

**Veredito: aprovada com condições.** O recorte é bom: a sessão não tem escrita nas tabelas de SLA, as funções novas entram pela guarda da administração, o MFA exige reautenticação e versionar a definição não toca o cálculo do relógio. O problema é que a tela liga, pela primeira vez, um motor de SLA que numa instalação nova nunca rodou com dados. Quatro defeitos altos aparecem: dois gravam violação ou prazo errado ao mudar o calendário, um pode derrubar a abertura de registro e um faz todo problema violar o SLA de resposta. A violação não se apaga (`trg_violacoes_sla_protegida`).

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 4 |
| Média | 6 |
| Baixa | 5 |

Conferido e correto:

- `authenticated` só tem `select` em `definicoes_sla`, `calendarios`, `horarios_expediente` e `feriados`, e nenhum grant em `regras_escalonamento`; não há política de escrita em nenhuma das cinco.
- O defeito do RF-PS14 existe (S1) e a direção da correção está certa. A decisão de pausar **não tem porta TypeScript**: `lib/dominio/sla/relogio.ts` porta só `aplicar_evento_relogio`, `marcos_sla` e `definir_proximo_marco`, que a spec não muda. Não há paridade a manter nem fixture de `sla-casos.json` a mudar; a prova é só do ensaio. Nenhuma prova atual mexe em `sla_ao_alterar_tarefa` nem em `avaliar_slas`.
- RF-PS15 não cria chave de parâmetro: `trg_parametros_conferir` e as duas portas continuam valendo, sem migração.
- O "a verificar" do `registro_id` em `horarios_expediente` se responde no código: sai `?`, e `privado.registrar_auditoria` não pode ser recriada (Prova 10). O `calendario_id` fica na carga da linha.

## 2. Achados

| ID | Sev. | Onde | Descrição e cenário | Evidência | Correção |
| --- | --- | --- | --- | --- | --- |
| G0033-01 | alta | RF-PS11, `privado.avaliar_slas` (20261206120000) | O tique recalcula até 500 relógios marcados e depois avalia os marcos vencidos **sem excluir os que continuam marcados**. Com mais de 500 marcados, um feriado cadastrado para adiar o prazo não impede a violação pelo calendário antigo, que é permanente. | S4 | Copiar `avaliar_slas` com `and not rl.precisa_recalculo` no segundo laço. |
| G0033-02 | alta | RF-PS11, `marcar_recalculo_sla`, `salvar_calendario` | A marca filtra `not r.precisa_recalculo`. Se o tique já recalculou um relógio marcado e ainda não confirmou, a mudança de calendário vê a marca antiga, **pula a linha sem esperar** e o tique grava `false`: o prazo fica no calendário velho para sempre. | S5: feriados gravados em 50 ms durante o tique; prazo 24/12 15:48 UTC, correto 26/12 21:00 UTC, marca falsa | `salvar_calendario` termina marcando **todos** os relógios em curso do calendário, sem o filtro da marca (o `update` espera o tique e remarca; sem mudança de valor não há trilha). |
| G0033-03 | alta | RF-PS10, RF-PS06 | Recusar "sem faixa" não basta. `somar_minutos_uteis` desiste em 3.700 dias com `P0001`: calendário com pouco expediente, feriados demais ou meta grande faz o `insert` da tarefa falhar, e no recálculo aborta a etapa de SLA inteira, todo tique (o laço não isola a linha). `meta` aceita até 525.600 minutos. | Leitura de 20261205120200 (`somar_minutos_uteis`, `iniciar_relogios`, `avaliar_slas`) | Depois de gravar, na mesma transação: `salvar_calendario` calcula `somar_minutos_uteis(calendario, now(), meta)` com a maior meta das definições ativas e dos relógios em curso dele; `salvar_definicao_sla` faz o mesmo com a meta nova. `P0001` vira `23514`. Teto de feriados por calendário e de faixas (14). Calendário inativo não entra em definição. |
| G0033-04 | alta | RF-PS04, RN-303, RF-PS14 | O padrão carrega 4 definições de resposta de problema, e a resposta só é cumprida em `em_atendimento` ou estado que para o relógio. Problema não tem `em_atendimento`: sai de `novo` para `em_analise` e o relógio segue até violar. Carregar o padrão ativa o defeito. | S3: em `em_analise`, `concluido_em` nulo e marco agendado | Na cópia de `sla_ao_alterar_tarefa`: a resposta de `problema` é cumprida ao sair de `novo` (RN-303). Não é mudança de cálculo. |
| G0033-05 | média | RF-PS14 | A correção proposta só cobre um lado. Ligar "Pausa o SLA" durante uma espera que não pausava e depois trocar para outro motivo que pausa: `v_pausa_velho` e `v_pausa_novo` dão verdadeiro e o relógio **não pausa**. A causa é a mesma: decidir pelo valor atual do motivo antigo. | S2: `em_curso`, `pausado_desde` nulo num motivo que pausa | Decidir pelo relógio, sem `v_pausa_velho`, só quando estado ou motivo mudou: pausar se o novo pausa e `pausado_desde` é nulo; retomar se o novo não pausa e `pausado_desde` não é nulo. O relógio já preso se solta na próxima troca; declarar que não há projeto hospedado com dado preso. |
| G0033-06 | média | RF-PS06, RF-PS08, contrato | `definicao_sla_aplicavel` desempata pelo **menor id**. Uma segunda definição ativa com o mesmo tipo, métrica, prioridade e item nunca vale (a antiga ganha) e a tela não avisa. A versão substituída, legível pela sessão com o `atualizado_em`, pode ser reativada ou editada pela Data API e passa a ganhar da nova. | Leitura de `definicao_sla_aplicavel` | `salvar_definicao_sla` recusa com `23505` outra ativa com a mesma chave (com `coalesce` nos nulos) e recusa `p_id` substituído (`40001`). Sem índice único: fixtures do ensaio têm repetidas. |
| G0033-07 | média | Seção 6 | Corridas sem trava. (a) Dois "Carregar padrão" paralelos veem a tabela vazia e gravam 56 definições. (b) `for no key update` no calendário não conflita com o `for key share` da chave estrangeira: desativar o calendário cruza com ativar uma definição nele, e reduzir o expediente cruza com aumentar a meta. (c) `preparar_relogio_sla` copia a meta antes de a chave estrangeira esperar: numa edição no lugar nasce relógio com meta antiga e calendário novo. (d) O relógio que já escolheu a definição e insere depois do commit nasce na versão substituída. | Leitura | `pg_advisory_xact_lock` de chave constante como primeira instrução depois da guarda em `carregar_sla_padrao`, `salvar_definicao_sla` e `salvar_calendario`, com recusa fora de READ COMMITTED (`25000`). Para (c), `preparar_relogio_sla` lê a meta com `for key share` (cópia na migração). (d) vira resíduo declarado. `40P01` e `55P03` viram "tente de novo" (o `update` de `grupos` pode cruzar com `salvar_grupo`). |
| G0033-08 | média | RF-PS11, seção 7 | A marca é por linha de feriado e de faixa, e cada relógio marcado grava trilha. 200 feriados com 20.000 relógios em curso levaram 8,4 s numa transação só, segurando linhas que toda mudança de estado espera. O `statement_timeout` do papel no projeto é a verificar. | S6 | Regravar só a diferença (faixas e feriados que entram e saem), limite de relógios medido na entrega (orçamento: abaixo de 4 s com 10.000 relógios e 200 feriados) ou gatilho por comando no lugar do por linha. |
| G0033-09 | média | RF-PS04, RF-PS05, contrato | "Vazia" tem dois sentidos: RF-PS04 diz sem definição; o contrato recusa com qualquer definição **ou calendário**. Como calendário não se apaga, quem criar um antes perde o padrão para sempre. Feriados com ano escrito (2026 e 2027) envelhecem. A função não diz o `nivel` de cada tipo, que a leitura do solicitante filtra. | Leitura; `ler_incidente_do_solicitante` filtra `d.nivel = 'pedido'` | Condição única: não existe definição nenhuma. Calendários "Expediente padrão" e "24x7" são criados mesmo que haja outros. Feriados do ano corrente e do seguinte no fuso da instalação. `nivel` derivado do tipo (`pedido` para INC, RITM e PRB; `tarefa` para SCTASK e ITASK), no banco, também no salvar. Vale depois do go-live, com o mesmo aviso de que registro anterior não ganha relógio. |
| G0033-10 | média | Seção 8 | A Prova 442 passa no vazio: `papeis_atuais` já tira `administrador` do perfil isolado, e `entrar_na_administracao` recusa antes. APS02 não roda como escrito: o ensaio tem definições, `relogios_sla` as segura, violação não se apaga, e o que se confere dentro de `rollback` some de `teste.r`. APS03 pode ser ganha por definição ativa de arquivo anterior. Faltam provas do MFA por função, da gravação igual que não marca e dos achados acima. | Leitura de `provar-regressao.sh` e das fixtures | Ver seção 5 e C8. |
| G0033-11 | baixa | RF-PS09, RF-PS10 | Fuso aceito por `pg_timezone_names` e desconhecido do `Intl` faz a porta TypeScript lançar `RangeError` no console (mesma classe do G0030-07). | `formatador` em `lib/dominio/sla/calendario.ts` | Conferir o fuso nas duas pontas: no banco por `pg_timezone_names` e na Server Action por `Intl`; caso unitário com um nome recusado. |
| G0033-12 | baixa | RF-PS17 | A "lista fechada" de papéis não está escrita, e `solicitante` está em todo `papeis_atuais` (ligar vale para todos). O efeito é na **próxima requisição** de quem está em `aal1`, não no próximo acesso. Desligar depois do go-live não é reconferido nem avisado. | `mfa_satisfeito`, `papeis_usuario_papel_check` | Lista: `solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`; nulo ou fora dela, `22023`; vazio permitido. Confirmação com o texto certo, e texto próprio para `solicitante`. Aviso de mudança da política fica como pendência. |
| G0033-13 | baixa | RF-PS06, RF-PS09 | `tipo`, `estados_pausa` e listas sem regra: definição de REQ ou CHG nunca vale; `em_atendimento` em `estados_pausa` pausa o trabalho. | `estado_inicia_sla`, `sla_ao_alterar_tarefa` | `tipo` só entre os que têm relógio; `estados_pausa` subconjunto de `{em_espera}`; percentuais de 1 a 99 sem repetição, no máximo 10. |
| G0033-14 | baixa | D-3 | A spec 0034 assumiu nome da empresa e encarregado (`salvar_identificacao_da_instalacao`, TELA-201). Duas funções gravando as mesmas colunas divergiriam. | Spec 0034, seção 3 | A 0033 não cria o cartão, a RPC nem `20270112100400`. O go-live depende das duas specs. |
| G0033-15 | baixa | RF-PS01, RF-PS02, contrato | RF-PS01 fala em `params`; a TELA-218 também lê `searchParams`. O CSV é lido num Client Component. A reautenticação precisa do diálogo fora do formulário, e a função nova entra na tabela do RF-D20 da spec 0021. | AGENTS.md | Guarda antes de `params` e `searchParams`; leitura do CSV em módulo sem Zod; `useAcaoReautenticada`; tabela do RF-D20 no mesmo commit. |

## 3. Respostas aos pontos pedidos

1. **Defeito do relógio.** Correção na direção certa e incompleta (G0033-05). Não há porta TypeScript da decisão de pausar, então não há paridade a mexer. A APS05 precisa dos dois sentidos.
2. **Versionar e recalcular.** Versionar é a escolha certa. A trilha existe (`definicoes_sla`, `calendarios`, `feriados`, `relogios_sla`, `grupos`). Os problemas são de concorrência (G0033-02 e 07), de lote (G0033-01), de custo (G0033-08), de capacidade (G0033-03) e de seleção (G0033-06).
3. **MFA por papel.** `exigir_reautenticacao` exige fator TOTP sozinho, estabelecido há 24 h, e sessão `aal2`: quem liga continua entrando, então a administração não fica sem ninguém. Os outros administradores sem fator vão ao cadastro, que funciona em `aal1`. Quem perder o aparelho segue o RB-15. Ver G0033-12.
4. **Padrão FeedSM.** Só administrador, pela guarda. Não é idempotente sob concorrência (G0033-07) e a condição está contraditória (G0033-09).
5. **Parâmetros.** Sem chave nova, sem migração, regra nas duas portas já existente. A condição é não criar chave.
6. **Telas.** Padrão de `app/administracao/` mantido (G0033-15). O `matcher` do proxy não muda.

A spec 0031 devolve `calendarioId` e `slaPadraoId` ocultos ao salvar o grupo; o repontamento do RF-PS08 muda `grupos.atualizado_em`, e a trava recusa o formulário velho. Sem achado.

## 4. Evidências

Postgres 16 local, depois do ensaio, com definições e calendários próprios das sondas.

- **S1 (defeito do RF-PS14).** Espera em `aguardando_usuario` com pausa; opção desligada; volta a `em_atendimento`: relógio `pausado`, `pausado_desde` preenchido, sem próximo marco.
- **S2 (simétrico).** Espera em `aguardando_fornecedor` sem pausa; opção ligada; motivo trocado para `aguardando_usuario`: relógio `em_curso`, `pausado_desde` nulo.
- **S3 (problema).** Definição de resposta de `problema`; `novo` para `em_analise`: `em_curso`, `concluido_em` nulo, `proximo_marco_em` preenchido.
- **S4 (marco de relógio marcado).** Dois relógios de 600 minutos, num calendário de dia inteiro, com o prazo gravado vencido; feriados de ontem e de hoje passam o prazo certo para o futuro e marcam os dois. `privado.avaliar_slas(1)` (lote 1 no lugar de 500): 1 recalculado; o outro, ainda com `precisa_recalculo` verdadeiro, ganhou a violação, com o prazo pelo calendário gravado ainda no futuro.
- **S5 (marca perdida).** Conexão 1 recalcula um relógio marcado e segura o commit; conexão 2 grava três feriados e termina em 50 ms; depois do commit, `precisa_recalculo` falso e prazo `2026-12-24 15:48+00`, contra `2026-12-26 21:00+00` pelo calendário gravado.
- **S6 (custo).** 20.000 relógios em curso num calendário (inseridos sem a chave estrangeira, em transação desfeita), `insert` de 200 feriados: 8.402 ms e 20.000 marcados.

G0033-03, 06 e 07 são leitura de código, sem sonda.

## 5. Condições para a implementação

A implementação pode começar; cada condição entra na spec por emenda curta antes do commit de código da parte correspondente e é conferida na revisão de código (R19).

- **C1** (G0033-01, 02): cópia de `privado.avaliar_slas` que não avalia marco de relógio marcado; `salvar_calendario` remarca todos os relógios em curso no fim, sem o filtro da marca.
- **C2** (G0033-03): prova de capacidade do calendário nas duas RPCs, com `23514`; tetos de feriados e faixas; calendário inativo recusado na definição.
- **C3** (G0033-04, 05): a cópia de `sla_ao_alterar_tarefa` pausa e retoma pelo `pausado_desde` e cumpre a resposta do problema ao sair de `novo`.
- **C4** (G0033-06): recusa da chave repetida e da versão substituída.
- **C5** (G0033-07): trava consultiva única das três gravações, READ COMMITTED, meta lida com `for key share`, `40P01` e `55P03` traduzidos; o resíduo (d) escrito na spec.
- **C6** (G0033-08): gravação por diferença, com a medição e o orçamento na entrega.
- **C7** (G0033-09, 13): condição única do padrão, feriados pelo ano corrente, `nivel` pelo tipo, listas fechadas de `tipo` e `estados_pausa`.
- **C8** (G0033-10): provas e verificações da tabela abaixo, com linha de forma fixa, controle positivo em toda verificação negativa e a APS antes do `configuracao.sql`. Para a carga, as tabelas são esvaziadas com `session_replication_role = replica`, que volta a `origin` antes de chamar a RPC (senão a trilha não roda), tudo em transação desfeita, com os resultados saindo por `\gset`. A APS desativa as definições das fixtures dentro do cenário e devolve no fim; nada dela fica ativo para os arquivos seguintes.
- **C9** (G0033-14): **não** criar o cartão "Identificação", `salvar_identificacao_da_instalacao` nem `20270112100400`; são da spec 0034. Nenhuma função da 0033 grava `nome_empresa`, `dpo_nome` ou `dpo_email`.
- **C10** (G0033-11, 12): fuso conferido no banco e no `Intl`; lista de papéis escrita e texto do efeito imediato.
- **C11** (G0033-15): guarda antes de `params` e `searchParams`, sem `loading.tsx`, CSV sem Zod, diálogo fora do formulário, tabela do RF-D20 atualizada.
- **C12**: nenhuma chave nova em `parametros`; `privado.registrar_auditoria`, `somar_minutos_uteis`, `minutos_uteis_entre` e `aplicar_evento_relogio` não são recriadas; o grant e a RLS das tabelas de SLA não mudam.

### Provas e verificações (faixa 440 a 459)

| Prova | Sabotagem | Verificação que precisa falhar |
| --- | --- | --- |
| 440 | sem a guarda em `ler_sla_da_administracao` | APS01: agente, administrador em `aal1` com MFA exigido |
| 441 | sem a guarda nas três gravações de SLA (contar 3 trocas) | APS01, uma verificação por função |
| 442 | sem a guarda em `ler_autenticacao_da_administracao` e `definir_mfa_obrigatorio` (2 trocas); substitui a prova do perfil isolado, redundante com a guarda e por isso sem prova possível | APS01 |
| 443 | sem o versionamento | APS03: relógio antigo e novo, regras copiadas, grupo repontado |
| 444 | sem a recusa de calendário sem faixa | APS04 |
| 445 | sem a marca por fuso e 24x7 | APS04, com a gravação igual que não marca como controle |
| 446 | gatilho sem a retomada pelo relógio | APS05a (desligar durante a espera) |
| 447 | sem `exigir_reautenticacao` no MFA | APS06 (`28R01`, `28R02`) |
| 448 | sem a recusa da segunda carga | APS02 |
| 449 | gatilho sem a pausa pelo relógio | APS05b (ligar e trocar de motivo) |
| 450 | sem o cumprimento da resposta do problema | APS08 |
| 451 | `avaliar_slas` sem o filtro da marca | APS09 (lote 1) |
| 452 | remarca com o filtro antigo | APS10, duas conexões pelo `dblink` |
| 453 | sem a prova de capacidade no calendário | APS11 |
| 454 | sem a prova de capacidade na definição | APS12 |
| 455 | sem a recusa de chave repetida e de versão substituída | APS13 |
| 456 | sem a trava consultiva | APS14, dois "carregar" por `dblink`, a espera vista em `pg_stat_activity` e `pg_blocking_pids` |
| 457 | sem a lista de papéis | APS15 |
| 458 | meta lida sem `for key share` | APS16, edição no lugar com `insert` concorrente |
| 459 | livre para a revisão de código | |

As provas novas não removem migração que outra prova precisa. A cópia vigente de `avaliar_slas` é a de 20261206120000; a Prova 4 troca nela só linhas de `reservar_envios`, então a cópia nova não a esvazia. As faixas não colidem com a spec 0031 (400 a 419, `c2e00000`, `20270110`) nem com a 0034 (460 a 479, `c3100000`, `20270113`).

## 6. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| Primeira nota pública do agente não cumpre o SLA de resposta (RN-312); com o padrão carregado, quem responde sem assumir viola. | Leitura de `sla_ao_alterar_tarefa` |
| A etapa de SLA do tique não isola o relógio com erro: um só para o recálculo e os alertas de todos. | G0033-03 |
| Mudança da política de MFA (ligar ou desligar) sem aviso de segurança aos administradores nem conferência depois do go-live. | G0033-12 |
| Item de go-live "há SLA ativo" (já proposta pela spec). | RF-353 |
| Condições de definição por item não têm unicidade no banco, só na RPC. | G0033-06 |
