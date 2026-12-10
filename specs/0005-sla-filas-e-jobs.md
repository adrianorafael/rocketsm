# Spec: SLA, filas de saída e jobs no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0005-sla-filas-e-jobs` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-06 |
| **Versão alvo** | 0.4.0 |
| **Stack** | Next.js 16.5.0 (`after` de `next/server`), postgres 3.4.10, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2, Vercel Schedules (beta) |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a cumprir o que a ADR 0020 decidiu para o trabalho fora da requisição: o relógio de SLA corre, pausa, retoma, alerta, viola e escalona sozinho (pelo `pg_cron` e pelo tique), e todo evento de atividade gravado na mesma transação da mudança vira notificação no app e linha de `fila_envios`, enviada por um adaptador de e-mail com nova tentativa, idempotência e bloqueio por nota privada (REV-031). Tudo sem tela, à espera do design (P-050).

## 2. Fora de escopo

- Telas: painel técnico do administrador, prévia do prazo, selo "SLA em risco", registro de entregas (P-050).
- Webhooks de saída (`entregas_webhook`), processamento de entradas (`entregas_recebidas`) e antivírus: o tique reserva as etapas `webhooks_saida`, `entradas` e `antivirus` e grava contagem zero com `pendente_de_spec` em `detalhes`. Entram com as specs de integrações e de anexos.
- Configuração de Slack e Teams (bot, canal do grupo, URL do Workflows cifrada): só a interface `ProvedorChat` e a implementação falsa. Regra de notificação com canal `slack` ou `teams` não gera linha enquanto o grupo não tiver destino; a contagem vai para `detalhes.sem_destino`.
- Entrada de e-mail (`normalizarEntrada` da ADR 0021): fica para a spec de e-mail de entrada. O adaptador desta spec tem só `enviar`.
- Rotinas diárias e de 15 minutos (`fechamento_automatico`, `lembretes_aprovacao`, `retencao_lgpd`, `reset_demo`, `verificacao_cotas`, `expiracao_carrinho`, `limpeza_tecnica`): cada uma vem com a spec da sua regra. Esta spec deixa a agenda do `pg_cron` com o job `feedsm_sla` e a do Vercel com o `tique`.
- Preferências pessoais de canal (RF-256) e modelos de mensagem editáveis (RF-257): o texto sai do domínio, fixo.
- Escalonamento manual (RN-328) e indicador de cumprimento (RN-332): caso de uso e relatório de outra spec.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-S01 | Relógios nascem e mudam pelos gatilhos que já existem (spec 0002): criação de INC e PRB, RITM em `aberto`, tarefa em `aberta`; pausa e retomada pelo motivo de espera (`motivos_espera.pausa_sla`, RN-314, RN-315); parada em `resolvido` ou terminal (RN-312, RN-313); reabertura (RN-316); reclassificação por prioridade (RN-321). Esta spec não reescreve a matemática: reusa `privado.somar_minutos_uteis`, `minutos_uteis_entre`, `aplicar_evento_relogio`, `definir_proximo_marco`, `registrar_violacao_sla` e `avaliar_slas`, e prova o conjunto pelos gatilhos de ponta a ponta. |
| RF-S02 | Escalonamento automático (RN-323 a RN-327, RF-231, RF-232, RF-235): todo marco disparado por `avaliar_slas` grava em `eventos_atividade.dados` a lista `notificar` (papéis de destino) e a lista `acoes` aplicadas. Padrão de fábrica: resolução em 50% notifica o responsável ou, sem responsável, o grupo; em 75% o coordenador e o responsável; em 100% o coordenador (sem coordenador, os administradores) e reatribui pelo caminho que já existe (RN-326); resposta só em 100%, ao coordenador (RN-327). Marco extra de `alerta_percentuais` notifica o responsável. |
| RF-S03 | Regras de `regras_escalonamento` ativas no percentual do marco: `notificar_responsavel`, `notificar_coordenador` e `notificar_grupo` somam papéis à lista; `reatribuir_grupo` move o registro para `grupo_alvo_id` e limpa o responsável que não é membro do grupo novo; `subir_prioridade` sobe um nível (P4 para P3, até P1), o que reclassifica os relógios pelo gatilho (RN-321). As mutações rodam no banco, na mesma transação do marco, para valer também quando só o `pg_cron` está de pé. Cada ação roda uma vez por marco (o marco só dispara uma vez, SD-115). |
| RF-S04 | Agenda do `pg_cron` por migração: job `feedsm_sla`, `* * * * *`, `select privado.executar_job_sql('sla')`. A migração liga a extensão só se ela estiver disponível e agenda só se o schema `cron` existir; reaplicar não duplica o job. |
| RF-S05 | Despacho (SD-119): reserva até 100 eventos com `despachado_em is null` por `for update skip locked`; resolve destinatários pelas `regras_notificacao` ativas (ou pela lista `notificar` nos eventos de SLA, com os canais da regra do evento ou, sem regra, `app` e `email`); retira o autor (RN-599), perfis inativos, anonimizados e de outro lote; confere no banco, como o destinatário, `privado.pode_ver_tarefa` (evento público) ou `privado.pode_ler_interno` (evento interno), e conta os suprimidos (RN-583); nota privada nunca por e-mail e só para quem atende (RN-580); monta o texto no domínio (sem título em registro sensível, RN-331; nunca corpo de nota); grava `notificacoes_app`, `fila_envios` e `despachado_em` na mesma transação. |
| RF-S06 | Agrupamento (RN-599): linha de e-mail de registro que não é P1 nem aprovação nasce com `proxima_tentativa_em = now() + 2 min`; se já existe linha `pendente` não tentada do mesmo registro, canal e destino, a nova é absorvida por ela ("N atualizações em INC..."), e o `id_evento` entra em `detalhes.eventos`. P1 e aprovação saem na hora. |
| RF-S07 | Envio (SD-109, SD-120): reserva até 50 linhas `pendente`, `falhou` ou `enviando` com reserva vencida, num comando confirmado antes de qualquer chamada HTTP; envia pelo `ProvedorEmail`; sucesso grava `enviado`, `enviado_em` e `id_externo`; falha transitória grava `falhou` e a próxima tentativa pela escada de 1 min, 5 min, 30 min, 2 h e 6 h com 20% de variação (respeitando `Retry-After` até 24 h); falha definitiva ou escada esgotada grava `dead_letter`. Sem provedor configurado, nada vai à rede e a linha volta a `pendente` sem gastar tentativa. |
| RF-S08 | Idempotência: a reserva por `skip locked` impede duas instâncias de pegarem a mesma linha; a chave de idempotência enviada ao provedor é estável por linha (`id_evento`, canal e destino), igual em toda tentativa; a conclusão só altera linha em `enviando`. |
| RF-S09 | Bloqueio por nota privada (REV-031): linha `bloqueada_nota_privada` nunca é reservada, enviada nem tentada de novo; o caminho do `after()` passa pela mesma reserva, nunca envia o que acabou de inserir. |
| RF-S10 | Tique (SD-101): `POST /api/interno/tique` roda em sequência `sla` (`privado.avaliar_slas`), `despacho`, `envios`, e as etapas reservadas; grava uma linha `execucoes_job` com `nome = 'tique'`, `gatilho = 'schedule'`, `chave_execucao` = cabeçalho `ce-id` do Schedules quando houver, `cadencia_segundos` (60 no Pro, 900 no Hobby, SD-108) e as contagens por etapa. A mesma ocorrência entregue duas vezes não roda de novo (índice `uq_execucoes_job_chave`). |
| RF-S11 | Autenticação do tique: `Authorization: Bearer <CRON_SECRET>`, comparado em tempo constante (`timingSafeEqual` sobre o SHA-256 dos dois lados). Sem `CRON_SECRET` configurado a rota responde 401 a tudo (falha fechada); segredo errado, 401; outro método, 405. Nenhum detalhe do motivo no corpo. |
| RF-S12 | Despacho logo após o commit (SD-102): as Server Actions de registro chamam `after()` com o despacho dos eventos daquele registro e o envio das linhas dele já vencidas. Erro no `after()` vai para o log e não muda a resposta da ação; o tique recolhe as sobras. |
| RF-S13 | `ProvedorEmail` em `lib/integracoes/email/`: `enviar(mensagem, chaveIdempotencia)` devolve `enviado` com `idExterno`, ou `falha` com `transitoria` e `retryAfterSeg`. Duas implementações: `criarProvedorEmailFalso` (memória, para testes) e `criarProvedorResend`, que só existe quando `EMAIL_PROVEDOR_CHAVE_API` e `EMAIL_REMETENTE_PADRAO` estão definidas. |
| RF-S14 | `ProvedorChat` em `lib/integracoes/chat/` com `enviar(destino, mensagem)`, implementação falsa para Slack e Teams. Nenhuma implementação real nesta spec. |
| RF-S15 | Agenda na Vercel em `vercel.json`, chave `schedules` (formato vigente do Vercel Schedules, que substitui Cron Jobs): schedule `tique`, `* * * * *`, `jitter` 1, alvo `path` `/api/interno/tique`, `requestMethod` `POST`. Hobby: `*/15 * * * *` sem `jitter` (seção 6). |
| RF-S16 | Porta TypeScript do relógio em `lib/dominio/sla/` (SD-111): `somarMinutosUteis`, `minutosUteisEntre`, `marcosDoRelogio`, `proximoMarco` e `aplicarEvento`, puras, provadas contra o SQL pelas mesmas fixtures (`tests/fixtures/sla-casos.json`, lidas pelo Vitest e por `qa/banco/sla.sql`). |

## 4. Requisitos não funcionais

- `lib/dominio/sla/`, `lib/dominio/filas/` e `lib/dominio/notificacoes/` cobertos a 100% (linhas, ramos, funções) por `npm run test:cobertura`, sem banco e sem rede.
- Etapa `envios` com no máximo 10 s por chamada ao provedor (`AbortSignal.timeout`), lote de 50; etapa `despacho` com lote de 100; `sla` com lote de 500 (RNF-097).
- Log só pela lista fechada da SD-080: `job.tique`, `job.etapa`, `job.pos_commit`, sem corpo, assunto nem destino.
- Nenhuma chamada usa a secret key: os jobs falam com o banco por `POSTGRES_URL` (pooler 6543, `prepare: false`), como o limitador (ADR 0025, item 3).

## 5. Modelo de dados

Migração `20261206120000_cria_despacho_e_agenda_de_jobs.sql`, só aditiva (R10): funções novas em `privado`, `avaliar_slas` substituída com a mesma assinatura e o mesmo retorno (mais as chaves de contagem novas), agenda do `pg_cron`. Nenhuma tabela nem coluna nova: `execucoes_job`, `fila_envios`, `notificacoes_app`, `eventos_atividade.id_evento` e `despachado_em`, `regras_escalonamento` e `relogios_sla` já existem (spec 0002).

| Função | Uso |
| --- | --- |
| `privado.escalonar_marco(relogio, percentual)` | Aplica `regras_escalonamento` e devolve `{notificar, acoes}` (RF-S02, RF-S03) |
| `privado.avaliar_slas(lote)` | Igual à da spec 0002, mais a chamada a `escalonar_marco` em cada marco e as contagens `escalonamentos` |
| `privado.destinatario_pode(uid, tarefa, interno)` | Avalia a RLS como o destinatário, dentro da transação, e restaura as claims anteriores (RN-583) |
| `privado.reservar_eventos(lote, tarefa)` | Reserva eventos e devolve, por evento, o registro e os destinatários já filtrados (RF-S05) |
| `privado.gravar_despacho(evento, linhas, avisos)` | Grava `fila_envios` com o agrupamento de RN-599, `notificacoes_app` e `despachado_em` (RF-S05, RF-S06) |
| `privado.reservar_envios(lote, reserva_seg, tarefa)` | SD-109, só os estados elegíveis (RF-S07, RF-S09) |
| `privado.concluir_envio(id, resultado, id_externo, erro, proxima)` | Grava o resultado só em linha `enviando` (RF-S08) |
| `privado.iniciar_execucao(nome, gatilho, chave)` e `privado.concluir_execucao(...)` | `execucoes_job` com a chave da ocorrência (RF-S10) |

Todas `security definer`, `set search_path = ''`, sem execução para `public`, `anon` e `authenticated`.

## 6. Telas e rotas

Nenhuma tela. Uma rota técnica:

| Rota | Quem chama | Proteção |
| --- | --- | --- |
| `POST /api/interno/tique` | Vercel Schedules (alvo `path`), ou o operador com o segredo | `CRON_SECRET` em tempo constante; sem segredo configurado, 401 |

Cadência (P-032, D-012): `vercel.json` versionado com a do Pro (`* * * * *`, `jitter` 1), que é a de toda instalação real (demonstração, piloto, produção). Instalação de desenvolvimento em Hobby troca a linha para `"schedule": "*/15 * * * *"` e remove `jitter`; a Vercel recusa no Hobby cadência abaixo de 15 min e jitter abaixo de 15 (https://vercel.com/docs/schedules/limits). Em qualquer plano, o `pg_cron` avalia o SLA a cada minuto.

## 7. Regras de negócio

RN-311 a RN-327, RN-329, RN-331, RN-580, RN-581 a RN-583, RN-585, RN-598, RN-599; REV-031. Trechos das regras que esta spec não cumpre estão na seção 2.

## 8. Segurança

- CTRL-003 e ADR 0006: o texto de saída nasce em `lib/dominio/notificacoes/mensagem.ts` a partir do resumo do evento (que nunca leva corpo de nota, spec 0004) e do número do registro; o título só sai em registro não sensível. O gatilho `privado.recusar_nota_privada_na_saida` continua como segunda barreira.
- REV-031: linha bloqueada fora da reserva por construção (filtro de estado) e por gatilho (o estado não sai de `bloqueada_nota_privada`). Teste unitário prova que o provedor falso nunca é chamado para ela; teste de banco prova que a reserva não a devolve.
- Tique: segredo de no mínimo 16 caracteres, comparação em tempo constante, falha fechada, sem eco do motivo. A rota não lê corpo nem parâmetro.
- `privado.destinatario_pode` troca as claims só com `is_local` e restaura o valor anterior; a função não é executável por `authenticated`.
- Resend: chave só no servidor, em `lib/env.ts`; nenhum log com destino, assunto ou corpo.

## 8b. Dados pessoais

O e-mail do destinatário é lido de `perfis` na reserva e gravado em `fila_envios.destino` (já previsto, retenção de 30 dias para `dead_letter`, RN-598). O provedor recebe destino, assunto e texto. Transferência internacional pelo provedor: a verificar na escolha comercial (L-001, RN-630).

## 9. Critérios de aceite

1. **Dado** o INC P2 aberto na segunda 07/12/2026 às 10h00 com relógio de 480 min úteis no "Expediente padrão", **Quando** entra em `em_espera` com `aguardando_usuario` às 14h00 e volta a `em_atendimento` na terça às 09h30 pelos gatilhos, **Então** `consumido_minutos = 240`, `prazo_em` é 08/12/2026 13h30 em Brasília e há eventos `pausar` e `retomar` (SD-118).
2. **Dado** uma regra `subir_prioridade` em 50% e outra `reatribuir_grupo` em 75%, **Quando** os marcos disparam, **Então** a prioridade sobe um nível, o relógio é reclassificado, o registro muda de grupo sem responsável, e cada ação aparece uma vez em `dados.acoes`, mesmo com a avaliação rodando de novo.
3. **Dado** um evento `nota_publica` de um INC P3 com regra de e-mail ao solicitante, **Quando** o despacho roda, **Então** o solicitante ganha uma linha de `fila_envios` com `proxima_tentativa_em` 2 min à frente, o autor da nota não ganha nada e o evento fica com `despachado_em`.
4. **Dado** o provedor respondendo 503, **Quando** o envio roda, **Então** a linha fica `falhou` com a próxima tentativa entre 48 e 72 s depois e, na sexta falha, vira `dead_letter`.
5. **Dado** uma linha `bloqueada_nota_privada`, **Quando** o tique e o `after()` rodam, **Então** o provedor não é chamado e a linha continua bloqueada.
6. **Dado** o mesmo `ce-id` entregue duas vezes, **Quando** o tique roda, **Então** só há uma linha `tique` com aquela chave e a segunda entrega responde 200 sem trabalho.
7. **Dado** uma requisição sem `Authorization` ou com segredo errado, **Quando** chega em `/api/interno/tique`, **Então** a resposta é 401 e nada roda.

## 10. Casos de teste

| Caso | Onde | O quê |
| --- | --- | --- |
| CT-S01 a CT-S20 | `tests/unit/sla-*.test.ts` | Porta do relógio: horas úteis, feriado, virada de dia e de semana, fuso, 24x7, início fora do expediente, pausa, retomada, reabertura, parada, reclassificação, marcos, e as fixtures de `tests/fixtures/sla-casos.json` |
| CT-S21 a CT-S30 | `tests/unit/filas-*.test.ts`, `tests/unit/notificacoes-mensagem.test.ts` | Escada e variação, `Retry-After`, classificação da resposta, texto sem título em sensível e sem corpo de nota |
| CT-S31 a CT-S45 | `tests/unit/jobs-*.test.ts` | Despachante e envio com repositório e provedor falsos: sucesso, falha transitória, definitiva, esgotada, sem provedor, idempotência (chave estável, conclusão só de `enviando`), bloqueio (provedor nunca chamado), `after()` pela mesma reserva |
| CT-S46 a CT-S52 | `tests/unit/rota-tique.test.ts`, `tests/unit/segredo.test.ts` | 401 sem segredo configurado, sem cabeçalho, com segredo errado e de tamanho diferente; 200 com o certo; `ce-id` repetido |
| CT-S53 a CT-S55 | `tests/unit/resend.test.ts`, `tests/unit/agenda-vercel.test.ts` | Requisição ao Resend com `fetch` falso (URL, cabeçalhos, chave de idempotência), classificação de 4xx, 429 e 5xx; `vercel.json` com o schedule `tique` e o alvo `path` |
| CT-S56 a CT-S60 | `tests/unit/jobs-despacho-e-envio.test.ts`, `tests/unit/rota-tique.test.ts` | Acréscimo do PEND-029, depois da 0.4.0: execução presa fechada como `abandonada` antes da nova (360 s, 3 vezes o `maxDuration`), falha do fecho só no log; limite de taxa por IP antes do segredo (429 sem motivo, tentativa errada conta, contador fora do ar segue para o segredo). No banco, DSP34 a DSP37 |
| SLA01 em diante | `qa/banco/sla.sql` | Fixtures contra o SQL, relógio pelos gatilhos, escalonamento, agenda do `pg_cron` (stub) |
| DSP01 em diante | `qa/banco/sla.sql` | Reserva de eventos e envios, destinatários e supressão, agrupamento, conclusão, bloqueio, `execucoes_job` |
| Prova 4 | `qa/banco/provar-regressao.sh` | Com `reservar_envios` sabotada para aceitar `bloqueada_nota_privada`, falham exatamente DSP12, DSP13, DSP15 e DSP16 (REV-031) |

## 11. Impacto na documentação e no release

- Versão 0.4.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `.env.example` e `lib/env.ts` com `CRON_SECRET` (obrigatória em Production).
- `AGENTS.md`: comandos e número de verificações do ensaio.
- `docs/00-controle` (pendências, ADR nova, matriz) e `docs/10-system-design` (SD-060, SD-066, SD-101): texto proposto no relatório da entrega, sem edição aqui (AGENTS.md).

## 12. Evidências

Na entrega (2026-12-06, versão 0.4.0):

- `npm test`: 30 arquivos, 283 testes passando.
- `npm run test:cobertura`: domínio (`lib/dominio/registros`, `sla`, `filas`, `notificacoes`) a 100% de linhas, ramos, funções e comandos.
- `npm run db:ensaio`: 795 de 795 (bateria 479, ataques 141, autenticação 42, registros 64, SLA e despacho 69).
- `npm run db:ensaio:regressao`: as quatro provas passam; a Prova 4, com a reserva aceitando `bloqueada_nota_privada`, derruba exatamente DSP12, DSP13, DSP15 e DSP16.
- Ensaio manual de `lib/dados/filas.ts` contra o Postgres local com as migrações e a bateria (descartado depois): 112 eventos despachados num tique, 12 envios pelo provedor falso, uma falha transitória reagendada e o mesmo `ce-id` recusado na segunda entrega. Achado corrigido: JSON vai como `::text::jsonb` (sem o `::text`, o driver manda `json` e o banco recebe uma string).
- Critérios de aceite: 1 em `qa/banco/bateria.sql` r1 a r6 (o cenário de segunda e terça) e r11 e r12 (pelos gatilhos); 2 em SLA12 a SLA19; 3 em DSP02, DSP07 e CT-S32; 4 em CT-S22, CT-S35 e DSP21; 5 em CT-S37, DSP13 e na Prova 4; 6 em CT-S43, CT-S51 e DSP30; 7 em CT-S49 e CT-S50.
- Concorrência de `avaliar_slas` entre o tique e o `pg_cron`: os dois laços usam `for update skip locked`; em read committed a linha liberada por outra execução é reavaliada contra `proximo_marco_em <= now()` e sai do laço, então o marco não dispara duas vezes (revisão de código, sem teste concorrente no ensaio).
- `npm run lint`, `npm run typecheck`, `npm run build` e `npm run scan` limpos. Estado da CI: no relatório da entrega.

## 13. Questões em aberto

- A verificar no primeiro deploy de preview: o cabeçalho `ce-id` chega na rota do App Router pelo alvo `path`; `CRON_SECRET` é enviado como diz https://vercel.com/docs/schedules/handle-runs.
- A verificar no primeiro projeto Supabase: `pg_cron` disponível no Free e `cron.schedule(nome, agenda, comando)` com atualização pelo nome.
- A verificar na documentação do Resend: nome do cabeçalho de limite de taxa (a página de erros manda ler os cabeçalhos sem nomeá-los); o adaptador lê `Retry-After` se existir.

## Aprovação

| Portão | Quem | Data | Situação |
| --- | --- | --- | --- |
| G1 (spec) | Product Owner e revisor humano | | pendente (P-050) |

## Desvios na implementação

1. **Tique com alvo `path` e `CRON_SECRET`, não alvo `function` sem segredo** (ADR 0020 item 2, SD-060, SD-066). A documentação do Vercel Schedules (https://vercel.com/docs/schedules/handle-runs, consultada em 2026-12-06) diz que o alvo `function` não recebe `authorization` e que `handleSchedule` só lê cabeçalhos, sem autenticar. O identificador de build de uma rota do App Router e a privacidade dela com o gatilho `schedule/v1beta` não se conferem sem `vercel build` e deploy; se o gatilho não pegasse, a rota ficaria pública sem autenticação. O alvo `path` com `CRON_SECRET` é o mecanismo documentado para rota autenticada e é o plano de saída da própria ADR 0020 (item 8, SD-105). ADR nova proposta no relatório.
2. **Ações de `regras_escalonamento` no banco, não no despachante** (comentário de `avaliar_slas` na migração 20261205120200). SD-115 já as punha em `avaliar_slas`; no banco elas valem com a Vercel parada, como a reatribuição de RN-326.
3. **`ProvedorEmail` só com `enviar`** (ADR 0021 item 1): `normalizarEntrada` entra com a spec de e-mail de entrada.
4. **Slack e Teams não geram linha de `fila_envios`**: sem modelo de destino (canal ou webhook, e o segredo cifrado) até a spec das integrações de chat, o despacho conta esses canais como `sem_destino` em `execucoes_job.detalhes`. O mesmo vale para perfil sem e-mail.
5. **Linhas reservadas que o prazo do tique não alcança voltam a `pendente` sem gastar tentativa** (`concluir_envio` com `sem_provedor`, erro `prazo_da_execucao`): a função já existia para o caso sem provedor, e evita perder um degrau da escada por falta de tempo da execução.
6. **O tique também roda `avaliar_slas`** além do `pg_cron` (RF-S10): onde o `pg_cron` não existir, o SLA anda na cadência do agendador da Vercel. As duas execuções são idempotentes por marco (`ultimo_alerta_percentual`).

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-S01, RF-S16 | RF-226 | parcial | Horas úteis com feriado e fuso provadas pelas mesmas fixtures no TypeScript e no SQL, sobre a matemática da spec 0002. O cadastro de calendários e feriados é da administração. |
| RF-S01 | RF-227 | parcial (servidor; tela pendente) | Pausa e retomada pelo motivo de espera reusam os gatilhos da spec 0002, provados aqui de ponta a ponta. O painel "Pausado desde" espera o design. |
| RF-S01, RF-S03 | RF-230 | parcial | Reclassificação pelo gatilho da spec 0002, provada aqui. A auditoria da meta anterior e da nova e o indicador "violado por reclassificação" na tela não foram conferidos. |
| RF-S02, RF-S05, RF-S10 | RF-231 | parcial | Marcos de 50, 75 e 100% notificam os destinatários de fábrica, avaliados a cada minuto. Faltam o selo "SLA em risco" na fila e no kanban e a justificativa do coordenador. |
| RF-S02, RF-S03 | RF-232 | parcial | Em 100%, notificação ao coordenador (ou aos administradores) e reatribuição pelo caminho de RN-326. O nível de escalonamento (0, 1, 2) e o desligamento da reatribuição por definição não foram conferidos. |
| RF-S03 | RF-235 | total | Ação `subir_prioridade` sobe um nível, uma vez por marco, registra em `dados.acoes` e reclassifica os relógios. |
| RF-S05, RF-S06 | RF-250 | parcial | Destinatários pelas regras ativas, autor retirado e permissão conferida como o destinatário. A tela de regras, a menção e o incidente grave ficam com outras specs. |
| RF-S07, RF-S13 | RF-251 | parcial | Adaptador Resend com idempotência; assunto com o número entre colchetes e texto do domínio, sem o título do registro. Versão HTML, cabeçalhos de threading e rodapé de preferências não existem; provedor sem ADR comercial (L-001). |
| RF-S05 | RF-252 | parcial (servidor; tela pendente) | `notificacoes_app` gravada no despacho. Sino, contador, marcar como lida e tempo real esperam o design. |
| RF-S05, RF-S07 a RF-S09 | RF-258 | parcial | Outbox na mesma transação, nova tentativa, idempotência, supressão por permissão e bloqueio de nota privada. A escada é a da SD-120 (1 min, 5 min, 30 min, 2 h, 6 h), não a do requisito; Slack e Teams sem destino; o canal "com problema" e o registro de entregas na tela ficam pendentes. |
| RF-S02, RF-S03, RF-S10 | RF-259 | parcial | Alertas e escalonamento de SLA rodam sozinhos. As demais ações fixas são de outras specs, e a lista na administração espera o design. |
| RF-S05 | RF-255 | parcial | O despacho usa as regras ativas de fábrica, com destinatários e canais. A configuração pelo administrador, as condições simples e Slack e Teams ficam pendentes. |
