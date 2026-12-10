# Spec: Núcleo de registros no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0004-nucleo-de-registros` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-05 |
| **Versão alvo** | 0.3.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a registrar e conduzir incidentes e tarefas pelo ciclo de vida de `04-workflows/workflows-por-tipo.md`: registrar, mudar de estado (com motivo de espera e reabertura), atribuir, criar tarefa filha, escrever nota pública e privada, vincular, resolver, fechar e cancelar. Cada transição é conferida no domínio e no banco, e cada mudança grava o evento de atividade (o outbox) na mesma transação. Tudo sem tela, à espera do design (P-050).

## 2. Fora de escopo

- Telas e rotas (`/incidentes/registrar-incidente` e afins): esperam a designer (P-050).
- Portal do solicitante ("Relatar um problema", RN-151): a abertura pelo portal continua pela política `tarefas_insert`, sem caso de uso aqui.
- REQ, RITM e SCTASK além da máquina de estados: nascem por `submeter_carrinho` (spec do catálogo). Tarefa avulsa de RITM (RN-116) fica fora: a política `tarefas_insert` não deixa o atendente inserir `tarefa_catalogo`.
- Efeitos automáticos dos vínculos (RN-022 a RN-025: encerrar o duplicado, propagar a resolução do pai, propor resolver o PRB) e a retomada automática pela resposta do solicitante (RN-315).
- Guardas de CHG e PRB que dependem de dados ainda sem caso de uso (janela, congelamento, questionário de risco, CTASK por fase, causa raiz, artigo de erro conhecido): a máquina modela as transições e quem pode; as guardas entram com as specs de mudanças e de problemas.
- Fechamento automático em 3 dias úteis (RN-170), lembretes (RN-158), incidente grave (RN-175, RN-176) e notificações: são jobs e o despachante (ADR 0020).
- Edição, exclusão e ocultação de nota (RN-364, RN-371), menções e anexos.
- Leitura do registro para a tela: o serializador existe e é provado; o caso de uso de leitura vem com a primeira tela.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-N01 | `lib/dominio/registros/maquina.ts` (puro) define, por tipo, as transições de `workflows-por-tipo.md`: de, para, quem pode e guardas. Cobre INC, RITM, as quatro tarefas (SCTASK, ITASK, PTASK, CTASK), PRB, CHG (padrão, normal e emergencial), APR e REQ (só sistema). `decidirTransicao` devolve permitido ou o código e a mensagem da recusa. |
| RF-N02 | Motivo de espera: ir a `em_espera` exige um dos cinco motivos canônicos; sair de `em_espera` limpa o motivo. |
| RF-N03 | Reabertura (RN-012): INC `resolvido` para `em_atendimento` (solicitante ou agente do grupo); RITM `concluido` (solicitante, beneficiário ou agente, até 5 dias úteis) e `nao_concluido` (coordenador, até 5 dias úteis); tarefa `concluida` ou `nao_concluida` (coordenador do grupo da tarefa, pai não terminal); PRB `resolvido` para `em_analise` (coordenador). Toda reabertura exige nota com o motivo e soma 1 em `reaberturas`. Nenhuma outra saída de estado terminal existe. |
| RF-N04 | `lib/dominio/registros/prioridade.ts`: matriz impacto por urgência de fábrica (RN-300), igual à semente de `public.matriz_prioridade`. |
| RF-N05 | O banco recusa transição fora da tabela `public.transicoes_estado` (gatilho em `tarefas` e em `aprovacoes`) e inserção em estado que não é inicial do tipo, com SQLSTATE `23514`. O gatilho também grava `resolvido_em`, `fechado_em`, `reaberturas` e `reatribuicoes`; o valor enviado pelo cliente é ignorado. |
| RF-N06 | Eventos de atividade por gatilho, na mesma transação da mudança (ADR 0009, ADR 0020): `criado` (INC, PRB, CHG e tarefas filhas; REQ e RITM já têm o seu em `submeter_carrinho`), `estado_alterado`, `atribuido`, `nota_publica`, `nota_privada` e `vinculo`. `criado` e `estado_alterado` são públicos só em INC, REQ e RITM; atribuição (com o motivo), nota privada, vínculo e todo evento de PRB, CHG e tarefa são internos; nenhum resumo leva corpo de nota (só o id em `dados`). |
| RF-N07 | Registrar incidente (RF-080): solicitante, título (5 a 160), descrição, impacto, urgência e grupo obrigatórios; categoria, serviço, sistema afetado e responsável opcionais; nasce em `novo`, canal `agente`, prioridade pela matriz do banco. |
| RF-N08 | Mudar estado (RF-081, RF-084, RF-162): com a versão lida (RN-018); a nota exigida pela transição (reabertura, conclusão e não conclusão de tarefa) é gravada na mesma transação. |
| RF-N09 | Atribuir grupo e responsável (RF-083): responsável membro do grupo (RN-006); trocar de grupo exige motivo, limpa o responsável que não é membro do novo grupo e soma 1 em `reatribuicoes` (RN-008). O motivo vai no evento. |
| RF-N10 | Criar tarefa filha (RF-163): ITASK sob INC, PTASK sob PRB, CTASK (com fase) sob CHG; pai não terminal; nasce `aberta`. |
| RF-N11 | Nota pública e nota privada (RF-180, RF-181): pública recusada em registro terminal (RN-011) e em tarefa filha (RN-368); privada só por quem atende (RN-351). |
| RF-N12 | Vincular registros (RN-020, RN-027): `causado_por` (INC para CHG ou PRB), `resolve` (CHG para PRB), `duplicado_de` e `pai_filho` (mesmo tipo, sem ciclo, sem neto), `relacionado` (qualquer); nunca consigo mesmo, repetido, nem demonstração com real. Um INC é `causado_por` no máximo um PRB (RN-021, decidida pelo coordenador depois da entrega da 0.3.0); CHG fora do limite. |
| RF-N13 | Resolver incidente (RF-085, RN-162): código ativo (sem `duplicado` e `resolvido_pela_origem`), solução de 20 a 5000 caracteres, categoria preenchida (RN-155), nenhuma ITASK aberta (RN-160), PRB vinculado para `solucao_contorno` e para incidente grave (RN-177). A solução vira nota pública "Solução: ...". |
| RF-N14 | Fechar incidente (RN-165, RN-166): o solicitante confirma (`resolvido` para `fechado`) ou diz que não foi resolvido, com motivo em nota pública (`resolvido` para `em_atendimento`, reabertura). |
| RF-N15 | Cancelar (RF-093, RN-161): o agente cancela INC, PRB, CHG ou tarefa não terminal com motivo de cancelamento ativo do tipo; o solicitante cancela o próprio INC antes de `resolvido`. Cancelar o INC cancela as ITASK abertas. |
| RF-N16 | Serializador único de saída (ADR 0006): `lib/dominio/registros/serializador.ts` recebe registro, notas e leitor e devolve só o que o leitor pode ver. Sem leitura interna (decidida pelo banco, registro a registro), nenhuma nota privada, contagem, prioridade, impacto, grupo nem responsável sai. |
| RF-N17 | Server Actions sem tela em `app/_acoes/registros.ts`, uma por caso de uso: `exigirSessao` ou `exigirPapel`, Zod, caso de uso. |

## 4. Requisitos não funcionais

- `lib/dominio/registros/` coberto a 100% (linhas, ramos, funções) por `npm run test:cobertura`, sem banco.
- Mensagens em pt-BR, uma por recusa, em `lib/dominio/registros/mensagens.ts` (R17). Nenhuma mensagem do banco chega à pessoa nem ao log (CTRL-045).
- Nenhuma chamada usa a secret key (ADR 0025).

## 5. Modelo de dados

Três migrações aditivas e idempotentes (R10). A primeira traz a regra (tabela, gatilhos, eventos); a segunda, as RPCs que a usam; a terceira, o limite de um problema por incidente (RN-021). A divisão deixa a prova de regressão (CT-N23) tirar só os gatilhos de transição.

`20261205150000_cria_transicoes_e_acoes_de_registro.sql`:

| Objeto | Papel |
| --- | --- |
| `public.transicoes_estado (tipo, variante, de, para, reabertura)` | grafo canônico, 161 linhas, semente igual a `maquina.ts` (teste de paridade). `de` nulo é estado inicial; `variante` só em mudança. RLS ligada, leitura para quem está ativo, restritiva `_mfa`, sem escrita. Tabela e política no mesmo arquivo |
| `privado.carimbar_transicao()` | gatilho `before insert or update` em `tarefas`: grava `resolvido_em`, `fechado_em`, `reaberturas`, `reatribuicoes` e limpa o motivo de espera; ignora o valor do cliente e nunca lança erro (a RLS responde primeiro) |
| `privado.conferir_transicao()` e `privado.conferir_transicao_aprovacao()` | gatilhos `after` em `tarefas` e `aprovacoes`: recusam com `23514` o que não está na tabela, para todo papel |
| `privado.registrar_evento_tarefa()`, `registrar_evento_nota()`, `registrar_evento_vinculo()` | gatilhos `after` (`security definer`) que gravam `eventos_atividade` |
| `privado.conferir_vinculo()` e `privado.definir_criador_vinculo()` | regras de combinação de vínculo (gatilho `after`, para a RLS responder antes) e `criado_por` da sessão |
| `privado.registrar_violacao_sla()` | substituída com a mesma assinatura e o mesmo efeito: o motivo `sla_violado` passa pelo `feedsm.motivo_reatribuicao`, para não gerar dois eventos de atribuição (desvio 3) |

`20261205150100_cria_rpcs_de_registro.sql`:

| Objeto | Papel |
| --- | --- |
| política `tarefas_mudanca_insert` e `grant update (motivo_cancelamento_id, observacao_cancelamento)` em `tarefas` | o gestor de mudanças cria CHG; o atendente cancela com motivo (a política `tarefas_update` decide as linhas) |
| `public.contexto_de_acao(p_tarefa_id)` | leitura `security definer` dos sinais da decisão, só quando `pode_ver_tarefa`; sem `pode_ler_interno`, os sinais internos (grupo, responsável, filhas, vínculos, grave) voltam nulos e o domínio os trata como recusa |
| `public.registrar_incidente`, `mudar_estado_registro`, `atribuir_registro`, `criar_tarefa_filha`, `adicionar_nota`, `vincular_registros`, `resolver_incidente`, `cancelar_registro` | `security invoker`: gravam como a pessoa, sob a RLS e os grants por coluna; `select ... for update` e conferência de versão (`40001`) |
| `public.responder_solucao_incidente`, `public.cancelar_meu_incidente` | `security definer`, só o solicitante do próprio INC (desvio 1) |
| `privado.cancelar_filhas_abertas`, `privado.dias_confirmacao_incidente` e auxiliares | apoio às RPCs, sem execução para `authenticated` exceto onde a RPC invoker precisa |

`20261206100000_limita_problema_por_incidente.sql` (RN-021): gatilho `trg_vinculos_problema_unico` e `privado.conferir_problema_unico()`, que travam a linha do INC e recusam com `23514` o segundo `causado_por` para outro PRB. Por gatilho, porque `vinculos_tarefas` não guarda o tipo do destino.

## 6. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/registros.ts` chama `lib/sessao.ts` e `lib/casos-de-uso/registros/*`, que decidem em `lib/dominio/registros/*` (puro) e gravam por `lib/dados/registros.ts` (só `rpc`).

## 7. Regras de negócio

- Ordem da decisão: entrada (Zod) → sessão e papel → sinais do banco (`contexto_de_acao`; registro invisível é 404, RF-083) → domínio (`decidirTransicao`) → RPC → banco (RLS, grants, transição, versão). Conflito de versão é 409.
- Divergências das fontes, decididas a favor de `workflows-por-tipo.md` (a fonte de transições que o pedido nomeia) e listadas para o controle:
  - duplicado: RF-088 diz `cancelado`; RN-024 e o workflow dizem `fechado` com código `duplicado`. Vale o workflow (efeito fora de escopo);
  - cancelamento pelo solicitante: RF-081 diz só o agente, RF-093 só em `novo`; RN-161 e o workflow, enquanto não `resolvido`. Vale RN-161;
  - RF-081 admite `resolvido` para `cancelado` e só `em_atendimento` para `resolvido`; o workflow não admite o primeiro e aceita `novo` e `em_espera` para `resolvido`. Vale o workflow;
  - INC para PRB: RN-020 cita `incidentes.problema_id`, que não existe; o glossário põe esse vínculo em `causado_por`. Vale o glossário.
- Transição só do sistema (REQ derivada, RITM `aguardando_aprovacao`, APR, `pendente` para `aberta`) é recusada a pessoas no domínio; no banco está na tabela, porque as funções do sistema gravam nela.

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dez Server Actions (CSRF pela conferência de Origin do Next); onze RPCs novas, só `authenticated` (`contexto_de_acao` é a leitura, sem ação própria); uma tabela de leitura |
| **Autorização** | Papel do banco (`lib/sessao.ts`) para entrar na ação; `pode_atender_tarefa` e afins pelo `contexto_de_acao` para decidir; RLS e grants por coluna na gravação (RPC invoker) |
| **Transição** | Domínio e banco. O gatilho vale para todo papel, inclusive o dono: as funções do sistema só gravam transições da tabela |
| **Eventos** | Por gatilho `security definer`: gravação direta pela Data API também gera evento; `authenticated` continua sem insert em `eventos_atividade` |
| **Nota privada** | Serializador único e teste de propriedade (CT-N16); RLS de `notas_privadas` inalterada |
| **Desvio 1** (ADR proposta) | Confirmar, "não foi resolvido" e cancelar pelo solicitante são `security definer`: o solicitante não tem política de update em `tarefas`, e abrir uma política daria a ele os grants por coluna do atendente (prioridade, grupo). A função confere `auth.uid()` = solicitante, conta ativa, MFA e estado, e é atacada em `qa/banco/registros.sql` |
| **Desvio 2** (ADR proposta) | Motivo de reatribuição sem coluna: a RPC grava `feedsm.motivo_reatribuicao` com `set_config(..., true)` e o gatilho o copia para `dados` do evento, o mesmo mecanismo de `feedsm.id_correlacao` |
| **Desvio 3** (ADR proposta) | `privado.registrar_violacao_sla()` (spec 0002) recriada na migração `20261205150000`: em vez de gravar o próprio evento `atribuido`, marca o motivo `sla_violado` e deixa o gatilho de eventos gravar um só. Mesmo efeito, mesma assinatura; a bateria do SLA continua passando |
| **Riscos residuais** (aceite pendente do revisor humano) | (1) mitigado: `contexto_de_acao` só devolve os sinais internos (filhas abertas, vínculos, grave, grupo, responsável) a quem lê o interno do registro; o solicitante recebe estado, versão e os seus próprios papéis; (2) o prazo de 5 dias úteis da reabertura do RITM conta só dias da semana, sem os feriados do calendário |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

Nenhum campo novo. Notas e eventos já existiam; o evento guarda ids, nunca corpo de nota nem nome.

## 9. Critérios de aceite

```
RF-N05
  DADO o INC em resolvido
  QUANDO a pessoa atualiza estado para cancelado pela Data API
  ENTÃO o banco recusa com 23514 e o estado não muda

RF-N03
  DADO o INC fechado
  QUANDO qualquer pessoa ou função tenta voltar a em_atendimento
  ENTÃO o domínio responde transicao_invalida e o banco recusa

RF-N06
  DADO um agente do grupo
  QUANDO grava nota privada
  ENTÃO nasce um evento nota_privada interno, sem o corpo, na mesma transação

RF-N16
  DADO qualquer conjunto de notas públicas e privadas
  QUANDO o serializador monta a saída para o solicitante
  ENTÃO nenhum texto, id ou contagem de nota privada aparece

RF-N13
  DADO o INC com uma ITASK em em_atendimento
  QUANDO o agente tenta resolver
  ENTÃO recebe "Conclua ou cancele as tarefas abertas antes de resolver." e nada muda
```

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde | Estado |
| --- | --- | --- | --- | --- |
| CT-N01 | RF-N01: todo par (tipo, de, para) da máquina, permitido se e só se está no grafo | Unitário | `tests/unit/registros-maquina.test.ts` | passa |
| CT-N02 | RF-N01: quem pode, por papel, inclusive sistema | Unitário | idem | passa |
| CT-N03 | RF-N02: motivo de espera | Unitário | idem | passa |
| CT-N04 | RF-N03: reaberturas, prazos e nota | Unitário | idem | passa |
| CT-N05 | RF-N01: guardas de grupo, categoria, código, solução, filhas, PRB, grave | Unitário | idem | passa |
| CT-N06 | RF-N04: matriz | Unitário | `tests/unit/registros-prioridade.test.ts` | passa |
| CT-N07 | RF-N01, RF-N04, RF-N05: semente da migração igual ao domínio (transições e matriz) | Unitário | `tests/unit/registros-paridade.test.ts` | passa |
| CT-N08 | RF-N12: combinações e proibições de vínculo | Unitário | `tests/unit/registros-vinculos.test.ts` | passa |
| CT-N09 a CT-N12 | RF-N07 a RF-N12 (regras de atribuição, nota, tarefa filha), contexto da decisão e entradas Zod | Unitário | `tests/unit/registros-regras.test.ts` | passa |
| CT-N13, CT-N14, CT-N17 a CT-N20 | RF-N07 a RF-N15: casos de uso e `lib/dados/registros.ts` com o cliente simulado (sucesso, recusa de domínio, 404, 409, tradução de cada SQLSTATE, falha do banco sem vazar a mensagem) | Unitário | `tests/unit/registros-casos-de-uso.test.ts` | passa |
| CT-N21 | RF-N17: Server Actions (Zod, sessão, papel 403, falha de dependência no log, defeito de código não engolido) | Unitário | idem | passa |
| CT-N15, CT-N16 | RF-N16: serializador por leitor e propriedade com notas aleatórias (semente fixa, 500 e 200 casos), allowlist | Unitário | `tests/unit/registros-serializador.test.ts` | passa |
| CT-N25 | `lib/dominio/registros/` a 100% (linhas, ramos, funções) | Cobertura | `npm run test:cobertura` | passa |
| CT-N22 | RF-N05, RF-N06, RF-N07 a RF-N15 no banco (REG01 a REG64, com RN-021 em REG60 a REG64): transição recusada pela Data API, inserção fora do estado inicial, carimbos e contadores forjados, eventos e visibilidade, RPCs como agente, como solicitante e como estranho, versão, transferência para grupo alheio (RN-009) | Ensaio de banco | `qa/banco/registros.sql` via `qa/banco/rodar.sh` | passa |
| CT-N23 | CT-N22 pega o furo: sem os gatilhos de transição, falham exatamente REG01, REG02, REG06, REG26 e REG54 | Regressão de banco | `qa/banco/provar-regressao.sh` (prova 2) | passa |
| CT-N26 | RN-021: sem `20261206100000`, falham exatamente REG60, REG63 e REG64 | Regressão de banco | `qa/banco/provar-regressao.sh` (prova 3) | passa |
| CT-N24 | RPCs pelo PostgREST real (`returning` com grants por coluna, `set_config` local por requisição) | Integração (QA) | projeto Supabase | a verificar |

## 11. Impacto na documentação e no release

- [x] CHANGELOG: Adicionado, Migrações, Dependências; versão 0.3.0 (MINOR: comportamento novo)
- [x] `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, comandos e mapa
- [ ] `docs/00-controle` (matriz, divergências da seção 7, P-itens) e `docs/11-design`: texto proposto no relatório, sem edição
- [ ] ADRs dos desvios da seção 8: propostas no relatório

## 12. Evidências

| Afirmação | Fonte | Verificado |
| --- | --- | --- |
| `rpc(nome, argumentos)` devolve `{ data, error }` com `error.code` igual ao SQLSTATE | `@supabase/postgrest-js` (dentro de supabase-js 2.120.0), `PostgrestError` em `dist/index.d.cts` | 2026-12-05 |
| Corpo de função roda numa transação; Data API faz uma transação por chamada | skill, sql-e-acesso-a-dados.md §5 | 2026-12-05 |
| `INSERT ... RETURNING` aplica a política de `select` às linhas devolvidas | documentação do Postgres, `CREATE POLICY` | a verificar no PostgREST real (CT-N24) |
| `set_config(nome, valor, true)` vale até o fim da transação | documentação do Postgres, funções de configuração | 2026-12-05 (ensaio local) |
| `@vitest/coverage-v8` 5.1.2 exige vitest 5.1.2; `@vitest/browser` é opcional | `npm view @vitest/coverage-v8@5.1.2` | 2026-12-05 |

## 13. Questões em aberto

1. Aceitar o desvio 1 (ações do solicitante em `security definer`)?
2. Aceitar o desvio 2 (motivo de reatribuição no evento, sem coluna)?
3. Aceitar o desvio 3 (`registrar_violacao_sla` recriada para um só evento de atribuição)?
4. As quatro divergências da seção 7 vão para o controle como decididas a favor do workflow e do glossário?
5. O prazo da reabertura do RITM passa a usar o calendário de expediente (feriados) quando a spec do catálogo trouxer o RITM?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

- Duas migrações em vez de uma (seção 5), pela prova de regressão.
- Fixtures da bateria: o INC "Wi-Fi da recepção caiu" nasce em `novo` e passa a `em_atendimento` (inserir já em atendimento passou a ser recusado); o teste p6 confere só o evento da própria fixture, porque os gatilhos agora geram eventos públicos; `transicoes_estado` entrou na lista de configuração compartilhada do w014k.
- Desvio 3 (seção 8).


## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-N07, RF-N17 | RF-080 | parcial (servidor; tela pendente) | Registro com os campos obrigatórios, nascimento em `novo` e prioridade pela matriz do banco. Faltam o formulário `/incidentes/registrar-incidente`, o atalho e a escolha do canal (a ação grava `agente`). |
| RF-N01, RF-N05, RF-N08, RF-N13 a RF-N15 | RF-081 | parcial | Grafo do workflow no domínio e no banco, com a mensagem do primeiro critério. O SLA de resposta cumprido na primeira nota pública (segundo critério) depende dos relógios da spec 0002 e não foi conferido aqui. |
| RF-N09 | RF-083 | parcial (servidor; tela pendente) | Responsável membro do grupo, motivo obrigatório na troca de grupo, contagem de reatribuições e 404 para quem não vê o registro. A fila de destino e a atividade na tela esperam o design. |
| RF-N02, RF-N08 | RF-084 | parcial | Motivo canônico exigido para ir a `em_espera` e limpo ao sair. A retomada automática pela resposta do solicitante (RN-315) fica fora (seção 2). |
| RF-N13, RF-N14 | RF-085 | parcial | Código ativo, solução como nota pública e bloqueio por ITASK aberta; confirmação e "não foi resolvido" pelo solicitante. O fechamento automático em 3 dias úteis é job de outra spec, e a pergunta ao solicitante espera tela e notificação. |
| RF-N03, RF-N14 | RF-086 | parcial | "Não, continua" reabre com nota e soma em `reaberturas`. "Relatar de novo" depois de `fechado`, com o vínculo `relacionado`, não existe. |
| RF-N12 | RF-088 | parcial | Os quatro tipos de vínculo com as proibições e um problema por incidente. O efeito do duplicado (fechar com o código `duplicado` e copiar o solicitante) fica fora (seção 2). |
| RF-N15 | RF-093 | parcial (servidor; tela pendente) | Agente cancela com motivo ativo; solicitante cancela o próprio INC antes de `resolvido`; as ITASK abertas são canceladas. Os relógios parados sem violação e o aviso ao grupo no app não foram conferidos aqui. |
| RF-N01 | RF-111 | parcial | Transições e quem pode estão no grafo. As guardas (causa raiz, erro conhecido, CHG fechada) ficam para a spec de problemas (seção 2). |
| RF-N01 | RF-131 | parcial | Transições das três variantes de mudança no grafo. As guardas de janela, congelamento e justificativa ficam para a spec de mudanças (seção 2). |
| RF-N01, RF-N08 | RF-162 | parcial | Estados e transições comuns às quatro tarefas, com motivo de espera e nota na conclusão. A passagem de `pendente` a `aberta` é do sistema (spec 0007); a mensagem do critério ao assumir tarefa pendente não foi conferida. |
| RF-N10 | RF-163 | parcial | ITASK, PTASK e CTASK sob pai não terminal, nascendo `aberta`. A tarefa avulsa de RITM (RN-116) e a posição na etapa ficam fora. |
| RF-N06, RF-N11 | RF-180 | parcial | Nota pública gravada com o evento, recusada em registro terminal e em tarefa filha. Formatação sanitizada, portal, feed e envio ficam para outras specs. |
| RF-N11, RF-N16 | RF-181 | parcial (servidor; tela pendente) | Só quem atende escreve nota privada; o serializador e a RLS não deixam o texto nem a contagem sair. O editor com as duas abas espera o design. |
| RF-N16 | RF-182 | parcial | Serializador único com teste de propriedade para a saída do servidor. Canais externos, busca, exportação e webhooks de saída ficam com as suas specs. |
| RF-N06 | RF-183 | parcial (servidor; tela pendente) | Eventos de atividade na mesma transação, públicos ou internos, com o motivo da reatribuição. A linha do tempo com filtros não existe. |
| RF-N04 | RF-220 | parcial | Matriz de fábrica no domínio, igual à semente do banco, aplicada ao INC. A prioridade padrão do RITM a partir do item não foi conferida aqui. |
| RF-N07, RF-N13 | RF-082 | parcial | Categoria, serviço e sistema afetado opcionais no registro; categoria exigida para resolver (RN-155). Subcategoria e a sugestão do grupo pelo serviço não existem; sem tela. |
| RF-N08 | RF-067 | parcial | Conclusão e não conclusão de tarefa exigem nota, gravada na mesma transação. Código de fechamento, mínimo de 10 caracteres do motivo e a oferta da nota no RITM não foram conferidos; sem tela. |
| RF-N12 | RF-112 | parcial (servidor; tela pendente) | Vários INC por PRB e no máximo um PRB por INC, com a mensagem da recusa (RN-021). As listas nas páginas do PRB e do INC esperam o design. |
| RF-N10 | RF-115 | parcial | PTASK manual sob PRB não terminal, nascendo `aberta` e seguindo o ciclo comum. O bloqueio da resolução do PRB por PTASK aberta é guarda da spec de problemas. |
| RF-N12 | RF-116 | parcial | Vínculo `resolve` de CHG para PRB. "Criar mudança" a partir do PRB e o aviso quando a CHG fecha não existem. |
| RF-N10 | RF-136 | parcial | CTASK com fase sob CHG não terminal. Ordem e paralelismo do modelo e a abertura das de implementação em `em_implementacao` não existem. |
| RF-N12 | RF-141 | parcial | Vínculo `causado_por` de INC para CHG. A lista na página da CHG, o indicador e a sugestão de mudança recente não existem. |
| RF-N09 | RF-202 | parcial | Atribuição ao próprio agente, membro do grupo, com conferência de versão: o segundo recebe conflito e nada é sobrescrito. A ação "Assumir" e a mensagem "Já assumido por" não existem como tais. |
