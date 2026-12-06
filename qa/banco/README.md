# Ensaio do banco (RLS, gatilhos e funções)

Bateria SQL que prova o esquema e as políticas de RLS de [supabase/migrations/](../../supabase/migrations/) (a fonte canônica desde a spec 0002) num Postgres local, mais os ataques da revisão independente ([revisao-independente-fases-1-e-2.md](../../docs/09-seguranca/revisao-independente-fases-1-e-2.md)). Resultado e cobertura por bloco: politicas-rls.md, seção 11.3.

## Pré-requisitos

- PostgreSQL 16 com `initdb`, `pg_ctl` e `psql` (pacote do servidor, não só o cliente). O script acha os binários por `pg_config --bindir` ou em `/usr/lib/postgresql/<versão>/bin`; para outro lugar, defina `PG_BIN`.
- Extensão `unaccent` (vem no pacote `contrib` da maioria das distribuições). Sem ela, o esquema cria a busca sem tirar acento e os testes de busca sem acento falham.
- `python3`, só no modo `--docs` (para extrair os blocos ` ```sql ` de politicas-rls.md).
- Rodando como root, o cluster temporário pertence ao usuário `postgres`, que precisa existir. Os dois caminhos (root e usuário comum) foram exercitados em 2026-12-05, com bash 5.2.

Nenhum serviço externo, nenhuma chave. As "provas" e "segredos" que aparecem nos arquivos (`segredo-slack`, `chave-1` e afins) são valores fictícios da própria bateria.

## Como rodar

```bash
qa/banco/rodar.sh               # bateria e ataques
qa/banco/rodar.sh --sem-ataques # só a bateria
qa/banco/rodar.sh --manter      # mantém a pasta temporária com os logs
qa/banco/rodar.sh --docs        # aplica a referência histórica de docs/05-dados no lugar das migrações
```

O script cria uma pasta temporária com `mktemp`, sobe um Postgres numa porta aleatória (ou `PG_PORTA`) só com socket local, aplica `stubs.sql` e cada arquivo de `supabase/migrations/` em ordem de nome, cada um numa transação, duas vezes (para conferir que reexecutam), roda `helpers.sql` e `bateria.sql` numa sessão e depois cada arquivo de `ataques/`, no mesmo banco. No fim imprime o total por grupo, cada verificação que falhou e a linha `TOTAL=... PASSOU=... FALHOU=...`. Ao sair, com sucesso ou não, para o Postgres e apaga a pasta.

Código de saída: `0` só se tudo aplicou sem erro de SQL e nenhuma verificação falhou; `1` em falha de verificação ou erro de SQL; `2` em pré-requisito ausente.

Para apontar outra pasta de migrações, use `MIGRACOES=/caminho/da/pasta`. Para comparar com a referência histórica ou com outra versão do esquema (por exemplo, a de antes de uma correção), use `--docs`, ou passe os arquivos por variável, o que também liga o modo `--docs`: `ESQUEMA=/caminho/esquema.sql POLITICAS=/caminho/politicas.md qa/banco/rodar.sh --sem-ataques`. Em 2026-12-05, o `pg_dump --schema-only` do banco montado pelas migrações e o do montado pelos documentos saíram idênticos.

## Arquivos

| Arquivo | O que cobre |
| --- | --- |
| `rodar.sh` | Sobe o Postgres temporário, aplica tudo, roda, resume e devolve o código de saída |
| `stubs.sql` | Mínimo do Supabase para o esquema aplicar: papéis `anon`, `authenticated`, `service_role` e `supabase_auth_admin`; `auth.users` (com `encrypted_password`, que a spec 0003 resume), `auth.uid()` e `auth.jwt()` lendo `request.jwt.claims`; `storage.buckets`, `storage.objects` e `storage.foldername()`; `realtime.messages` e `realtime.topic()`; `cron.job` e `cron.schedule()` com upsert pelo nome, no lugar do `pg_cron` (spec 0005) |
| `helpers.sql` | Harness no schema `teste`: tabela de resultados `teste.r`, `teste.ok` (condição), `teste.erro` (espera erro, com SQLSTATE opcional), `teste.exec` (linhas afetadas ou -1), `teste.como` (claims de uma pessoa e o `aal`), `teste.origem` (origem de integração e prova) e `teste.bloqueio` (estado gravado numa linha da fila de saída) |
| `bateria.sql` | 479 verificações em 19 blocos: paridade de `tarefas` com `pode_ver_tarefa`, SCTASK e beneficiário, ITASK, sensível, níveis por tipo, solicitante e nota privada, papel `feedsm_integracao`, auditoria imutável, lote de demonstração, SLA, nota privada na saída, `anon` e portal público, aprovação, MFA, Storage, Realtime, versões de nota, Fase 2 (horas úteis, relógio, carrinho, chat, outbox, busca) e as quatro rodadas da revisão (blocos 16 a 19) |
| `ataques/ataques.sql` | Ataques R da reconfirmação da revisora (REV-001 a REV-028), com verificações e consultas informativas |
| `ataques/ataques2.sql` | Acréscimos R da revisora (neta de RITM sensível, prova pelo próprio hash) |
| `ataques/ataques3.sql` | Ataques S da terceira rodada (artigos de portal restrito, caminhos laterais do lote, desvios do REV-028) |
| `ataques/ataques4.sql` | Ataques T da quarta reconfirmação (REV-029: agente do lote em grupo real, chat, carrinho, Storage) |
| `autenticacao.sql` | 42 verificações da spec 0003 (AUT01 a AUT42), só no modo de migrações: `anon` sem as RPCs novas, claim forjado ignorado por `minha_autorizacao()`, perfil do lote sem administrador em instalação mista e com ele em instalação dedicada, MFA exigido, conta inativa, auditoria de login e de acesso negado, marca de troca pendente e bootstrap, `eventos_limite` fechado e chave acima de 200 caracteres recusada; e os ataques do risco residual 1 (AUT31 a AUT42): zerar a marca ou concluir o bootstrap sem trocar a senha, forjar login sem `amr` recente ou duas vezes na mesma sessão, administrador registrando acesso negado, ator sempre da sessão. Fixtures próprias, com e-mails `.invalid`, apagadas no fim |
| `registros.sql` | 64 verificações da spec 0004 (REG01 a REG64), só no modo de migrações e só se `20261205150100` está na pasta: grafo de estados recusado até ao dono (inserção fora do estado inicial, saída de terminal, mudança padrão para avaliação), carimbos e contadores forjados ignorados, eventos e visibilidade (criação, estado, atribuição com motivo, nota privada sem corpo, vínculo), RPCs como agente, como solicitante e como estranho (contexto mascarado, versão desatualizada, transferência para grupo alheio, RN-009), cancelamento em cascata, vínculos (repetido, ciclo, tipos, um só problema por incidente pela RN-021) e um só evento na atribuição por violação de SLA. Fixtures próprias, com e-mails `.invalid` |
| `sla.sql` | 73 verificações da spec 0005 (SLA01 a SLA30, DSP01 a DSP37), só no modo de migrações e só se `20261206120000` está na pasta: as fixtures de `tests/fixtures/sla-casos.json` contra `somar_minutos_uteis`, `minutos_uteis_entre` e `aplicar_evento_relogio` (as mesmas do Vitest, recebidas na variável `sla_casos`), escalonamento por marco (subir prioridade, reatribuir grupo, papéis a notificar, sem repetir na reexecução), agenda do `pg_cron` pelo stub, reserva de eventos com destinatários e supressão, gravação com o agrupamento de 2 minutos, reserva e conclusão de envios (linha bloqueada por nota privada fora da reserva, reserva vencida, sem provedor, `dead_letter`), `execucoes_job` pela chave da ocorrência, fecho da execução presa (DSP34 a DSP37, PEND-029) e privilégios. Fixtures próprias, com e-mails `.invalid` |
| `integracoes.sql` | 49 verificações da spec 0006 (INT01 a INT49), só no modo de migrações e só se `20261206140000` está na pasta: autenticação por tipo (token de webhook na API, chave de API e token de outra origem no webhook, origem suspensa, IP fora da lista, chave de outra origem, prova gravada à mão), criação de INC pela API (prioridade da matriz, grupo não alcançado cai no padrão, solicitante inativo recusado, serviço e referência na nota de abertura), notas com e sem escopo (inclusive a privada com `escrever` e sem `ler`), registro de outra origem (REV-016), idempotência por origem, entrega, deduplicação de 40 entregas, correlação com subida de prioridade, auto-resolução com e sem intervenção humana, resolvido repetido e sem disparo, reincidência, criação de origem pelo administrador com MFA e recusa para os demais, e a origem criada pela função recebendo e processando um alerta (INT44), a autenticação genérica antiga removida (INT45) e o fecho da entrega presa em `processando` (INT46 a INT49). Fixtures próprias, com e-mails `.invalid` |
| `provar-regressao.sh` | Prova 1: roda `rodar.sh` sem a migração `20261205140000` e exige que falhem exatamente AUT31, AUT32, AUT33, AUT36 a AUT40 e AUT42. Prova 2: roda com todas as migrações, mas sem os gatilhos `trg_tarefas_transicao` e `trg_aprovacoes_transicao`, e exige que falhem exatamente REG01, REG02, REG06, REG26 e REG54. Prova 3: roda sem a migração `20261206100000` e exige que falhem exatamente REG60, REG63 e REG64. Prova 4: roda com a reserva de envios sabotada para aceitar `bloqueada_nota_privada` e exige que falhem exatamente DSP12, DSP13, DSP15 e DSP16. Prova 5: roda com a autenticação da API sabotada para aceitar qualquer tipo de origem e exige que falhe exatamente INT02 (token de webhook como chave da API). Prova 6: roda sem a migração `20261206150000` e exige que falhe exatamente INT45 (a autenticação genérica antiga continua no banco). Provam que os testes pegam o furo (também na CI) |

Os ataques ficam à parte, no formato em que a revisora os escreveu (mesmo harness, prefixos R, S e T, com linhas informativas que só imprimem valores); converter cada sonda informativa em verificação custaria mais do que ajuda. Correções de teste aplicadas na cópia versionada:

- apontadas pela revisora: `R001c` (o coordenador do grupo restrito lê o registro de forma legítima; o teste agora exige a leitura), `R003g` (SCTASK e extensão na mesma transação), `R014e`, `R014g` e `S014e` (contam só linhas de registro real, fora do lote);
- sondas de saída (R017, S028, T028): imprimiam só as linhas afetadas, e com o bloqueio do REV-031 uma linha bloqueada também conta uma linha; viraram verificações do estado gravado (`teste.bloqueio`), com o esperado de cada caso, inclusive os limites documentados (trecho, markdown, homóglifo) como `pendente` e as cargas de 20 mil entidades recusadas pelo limite do corpo;
- achadas ao rodar com `ON_ERROR_STOP`: `R005b` (o número KB é gerado pelo sistema; o artigo é achado pelo título), `R008d` (a conexão de integração não lê o hash; fica só a versão de `ataques2.sql`), `S014a` (a função não tem coluna `nome`), `S005g0` (a configuração contraditória de portal agora é recusada pela RN-530), `T029e` (a recusa sai como `P0002`, sem revelar se a APR existe), carrinho repetido com `on conflict do nothing`, caminho de anexo, destino Slack e nonce de webhook no formato que o esquema exige.

## Armadilhas conhecidas

- Carga feita como dono precisa limpar `request.jwt.claims` antes (`select set_config('request.jwt.claims', '', false)`): o gatilho `carimbar_lote_demo` leria a sessão de perfil do lote que ficou para trás.
- A extensão de tipo (`incidentes`, `tarefas_catalogo` e afins) é conferida no commit; para testar o insert de registro, use `begin; set constraints all immediate; ... commit;` ou ponha as duas linhas na mesma transação.
- Uma subconsulta feita já sob o papel testado devolve nulo quando a pessoa não enxerga a linha; guarde o id como dono antes.
- O Storage, o Realtime, o PostgREST e o gancho de token são stubs. O comportamento do Supabase real (por exemplo, como a API do Storage trata `..` na chave, REV-030) fica **a verificar** com T6 na Fase 4.
