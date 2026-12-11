# Filas, jobs agendados, timers de SLA, busca e limite de taxa

Este documento decide como o FeedSM executa trabalho fora da requisição do usuário: relógios de SLA e escalonamento, entrega de notificações e webhooks de saída, processamento de webhooks e e-mails de entrada, rotinas periódicas (fechamento automático, carrinho, lembretes de aprovação, retenção LGPD, reset da demonstração, verificação de cotas), além da busca textual e do armazenamento dos contadores de limite de taxa. Ele fecha a lacuna L-008, trata LC-04 e LC-14 de [limites-e-custos.md](limites-e-custos.md) e alimenta as ADRs [0020](../00-controle/registro-de-decisoes/0020-filas-jobs-e-timers-de-sla.md) e [0024](../00-controle/registro-de-decisoes/0024-busca-com-postgres-full-text.md). Itens deste documento usam a faixa **SD-100 a SD-149**; a estratégia de testes usa SD-150 a SD-199.

Fontes: `05-dados/esquema-sql-inicial.sql` (nomes canônicos de tabela e coluna), `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-300 a RN-333), `07-integracoes/` (RN-559, RN-571 a RN-599), `02-requisitos/requisitos-nao-funcionais.md` (RNF-011, RNF-012, RNF-013, RNF-021, RNF-081, RNF-088, RNF-089, RNF-097), `09-seguranca/controles-e-lgpd.md` (CTRL-009, CTRL-015, CTRL-018). Datas de consulta da documentação externa: 2026-12-05.

Marcação de fase: todo item SD deste documento é **MVP**, salvo marca diferente na própria linha (por exemplo `cadeia_auditoria`, Fase 2). A tabela de jobs (SD-132) e as mudanças de esquema (SD-140) são MVP.

> Atualização de 2026-12-06 (ADR 0030): o tique usa alvo `path` para `POST /api/interno/tique` com `CRON_SECRET` e chave de idempotência `ce-id`; vale sobre o alvo `function` descrito abaixo.

## 1. Restrições que decidem

| Fato | Valor | Fonte |
| --- | --- | --- |
| Plano por ambiente (D-012, LC-11) | Desenvolvimento: Vercel Hobby e Supabase local ou Free. Demonstração e piloto: Vercel Pro e Supabase Free. Produção: Vercel Pro e Supabase Pro | `limites-e-custos.md` |
| Cron Jobs da Vercel (legado) | Hobby: no máximo 1 vez por dia, precisão de hora. Pro: a cada minuto | https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing |
| Vercel Schedules (beta) | Hobby: no mínimo a cada 15 min, jitter fixo de 15 min, 5.000 execuções por ciclo. Pro: a cada minuto, jitter de 1 a 15 min (padrão 1). Alvo `function` é privado (sem URL pública, sem `CRON_SECRET`), alvo `topic` tem novas tentativas pela fila, alvo `path` só para migrar Cron Job. Alvos `function` e `path` não têm nova tentativa. A mesma ocorrência pode chegar mais de uma vez (`executionId` igual) | https://vercel.com/docs/schedules e https://vercel.com/docs/schedules/limits; skill `vercel:vercel-schedules` |
| Vercel Queues (beta público) | Entrega ao menos uma vez, retenção de 60 s a 7 dias (padrão 24 h), `idempotencyKey`, consumidor registrado por gatilho `queue/v2beta` | https://vercel.com/docs/queues; skill `vercel:queues` |
| Vercel Workflow (GA) | Hobby: 50.000 eventos por mês; Pro: US$ 0,02 por mil eventos | https://vercel.com/docs/workflows/pricing |
| Supabase Cron (`pg_cron`) | De 1 segundo a 1 ano; recomenda no máximo 8 jobs simultâneos e até 10 min por job; histórico em `cron.job_run_details`, que não se limpa sozinho. A documentação diz que "the hosted Supabase Platform supports the pg_cron extension" sem citar plano; disponibilidade no Free **a verificar** no primeiro projeto Free | https://supabase.com/docs/guides/cron, https://supabase.com/docs/guides/cron/quickstart, https://supabase.com/docs/guides/functions/schedule-functions |
| Supabase Queues (`pgmq`) | Disponibilidade e limites por plano **a verificar** | https://supabase.com/docs/guides/queues |
| Conexões | Função da Vercel fala SQL só pelo pooler na porta `6543` (modo transação), pool de 1 a 2 conexões por instância (LC-01). Advisory lock de sessão não funciona nesse modo; lock de transação e `for update skip locked` funcionam | https://supabase.com/docs/guides/database/connecting-to-postgres |
| Duração de função | 300 s padrão com Fluid Compute; Pro até 800 s | https://vercel.com/docs/functions/limitations |
| Trabalho depois da resposta | `after()` do Next.js agenda trabalho para depois de a resposta ser enviada, em Route Handlers, Server Actions e componentes de servidor; na Vercel usa `waitUntil`. Conferir a assinatura na documentação versionada em `node_modules/next/dist/docs` do projeto (**a verificar** na versão instalada) | https://nextjs.org/docs/app/api-reference/functions/after |

Consequência direta: o desenvolvimento em Hobby nunca terá agendamento por minuto na Vercel, e um ITSM precisa de SLA por minuto (RNF-011). Toda instalação real (demonstração, piloto, produção) roda em Vercel Pro (P-032). O desenho abaixo funciona nos dois planos, com latência maior no Hobby, e mantém o relógio de SLA correto mesmo se a Vercel não chamar o agendador.

## 2. Comparação dos mecanismos

Notas de 1 (ruim) a 5 (bom) para o caso do FeedSM (single-tenant, uma instalação por empresa, operador único, D-003).

| Critério | Vercel Schedules | Vercel Cron Jobs (legado) | Vercel Queues | Vercel Workflow | `pg_cron` | `pgmq` | Outbox no Postgres com despachante |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Custo no Hobby ou Free | 4: sem custo próprio, paga a função; 15 min no Hobby | 2: 1 vez por dia no Hobby | 4: 1 milhão de operações incluídas | 4: 50 mil eventos | 5: dentro do banco | 5: dentro do banco | 5: tabelas que já existem |
| Custo no Pro | 5: cerca de 43.200 invocações por mês no tique por minuto, coberto pelo crédito (`limites-e-custos.md` 4.1) | 5 | 4: centavos | 3: cobra por evento; um timer por relógio de SLA multiplica eventos | 5 | 5 | 5 |
| Disponibilidade e maturidade | 3: beta, com plano de saída para Cron Jobs | 4: estável, mas legado | 2: beta | 4: GA | 4: estável; Free a verificar | 3: a verificar por plano | 5: Postgres puro |
| Garantia de entrega | 3: sem nova tentativa no alvo `function`; ocorrências perdidas reentregues após indisponibilidade | 2 | 4: ao menos uma vez, retenção máxima de 7 dias | 5: passos duráveis | 4: roda no banco; falha fica em `job_run_details` | 4: janela de visibilidade | 5: linha só some quando entregue; morta fica 30 dias (RN-598) |
| Atomicidade com a mudança do registro | não se aplica | não se aplica | 1: `send()` fora da transação do banco | 1: idem | 5 | 5 | 5: mesma transação (RN-581) |
| Simplicidade por instalação | 5: declarado no `vercel.json`, nasce no deploy, sem segredo | 3: exige `CRON_SECRET` em rota pública | 3: gatilho e consumidor por tópico | 2: novo modelo de programação e estado fora do banco | 4: job criado por migração | 3: extensão e filas por migração | 4: tabelas e índices por migração |
| Observabilidade para o administrador (RNF-088) | 3: histórico no painel da Vercel, fora do FeedSM | 2 | 2: painel da Vercel | 3: painel da Vercel | 4: `cron.job_run_details` | 3 | 5: estado, tentativas e erro por linha, lidos pela tela de administração |
| Portabilidade (sair da Vercel ou do Supabase) | 2 | 2 | 1 | 1 | 3: qualquer Postgres com a extensão | 3 | 5 |
| Recálculo de SLA por feriado ou prioridade | não se aplica | não se aplica | 2: mensagem atrasada não se cancela | 2: cancelar e recriar o timer de cada relógio | 5: compara colunas | 3 | 5 |

## 3. Decisão (SD-100 a SD-106)

| ID | Decisão | Fase |
| --- | --- | --- |
| SD-100 | **Outbox transacional no Postgres.** Toda mudança de registro grava, na mesma transação, a linha de `eventos_atividade` (que já existe e já separa `publica` e `interna`). Essa linha é o evento de domínio. O despachante (código TypeScript) lê os eventos ainda não despachados, aplica as regras de notificação (RN-450 em diante), monta o conteúdo pelo serializador único de saída (ADR 0006) e grava uma linha por destino em `fila_envios` (e-mail, Slack, Teams), `notificacoes_app` e `entregas_webhook`. Os envios usam `for update skip locked`. Sem Vercel Queues, sem Workflow e sem `pgmq` no MVP. | MVP |
| SD-101 | **Tique por minuto na Vercel.** Um único Vercel Schedule com alvo `function` (privado), chamado `tique`, a cada minuto no Pro e a cada 15 min no Hobby, executa em sequência: avaliação de SLA (`privado.avaliar_slas`), processamento de entradas pendentes, despacho de eventos, envio de `fila_envios`, entrega de `entregas_webhook` e verificação de anexos. Cada etapa tem orçamento de tempo e lote (RNF-097) e grava `execucoes_job`. | MVP |
| SD-102 | **Gatilho imediato depois do commit.** A Server Action ou o Route Handler que grava uma mudança chama `after(() => despachar({ origem: 'pos_commit', tarefaId }))`. O despacho roda na mesma instância, depois da resposta, só para o que pode sair na hora (P1, aprovação e o primeiro evento de um registro fora da janela de agrupamento, RN-599). O resto espera o tique. Nenhum envio acontece dentro da transação. | MVP |
| SD-103 | **`pg_cron` para o que é só SQL.** Avaliação de SLA a cada minuto (redundante com o tique, de propósito), fechamento automático de incidentes resolvidos, expurgos simples e limpeza de `cron.job_run_details`. Assim o relógio de SLA fica correto mesmo com a Vercel fora do ar ou no Hobby. As duas execuções da mesma função são seguras porque cada relógio é reservado com `for update skip locked` e cada marco é gravado uma vez. Sem `pg_net`: o banco nunca chama a Vercel, e nenhum segredo de chamada mora no banco. | MVP |
| SD-104 | **Rotinas diárias na Vercel quando precisam de Node** (Storage, Auth Admin, provedores): retenção LGPD, expiração de carrinho, reset da demonstração e verificação de cotas são Schedules com alvo `function` e `timezone: "America/Sao_Paulo"`. | MVP |
| SD-105 | **Plano de saída do beta.** Cada job é uma função de domínio idempotente (`executarJob(nome, contexto)`) sem dependência do agendador. Se o Vercel Schedules mudar ou sair do beta com outra regra, o mesmo handler vira Cron Job (Pro, a cada minuto, rota com `CRON_SECRET`) ou é chamado por `pg_cron` com `pg_net`, nesta ordem de preferência. A troca é de configuração, não de código de domínio. | MVP |
| SD-106 | **Revisão na Fase 2.** Automações "quando X, então Y" (P-010) e fluxos com espera longa reabrem a avaliação de Vercel Workflow. Volume acima de 3 vezes D-003 ou necessidade de fan-out para vários consumidores reabre Vercel Queues como transporte depois do outbox (o outbox continua, a fila só substitui o tique). | Fase 2 |

```mermaid
flowchart LR
  subgraph Requisicao["Requisição do usuário ou integração"]
    A[Server Action ou Route Handler] -->|transação| B[(tarefas, notas, relogios_sla)]
    B -->|mesma transação| C[(eventos_atividade)]
    A -.->|after: depois da resposta| D
  end
  subgraph Banco["Supabase Postgres"]
    P[pg_cron a cada minuto] --> S[privado.avaliar_slas]
    S --> C
    P2[pg_cron diário] --> F[fechar incidentes resolvidos, expurgos]
  end
  subgraph Vercel["Vercel Schedules (Pro: 1 min; Hobby: 15 min)"]
    T[tique] --> S
    T --> E[processar entradas]
    T --> D[despachar eventos]
    D --> Q[(fila_envios, notificacoes_app, entregas_webhook)]
    T --> G[enviar e entregar com SKIP LOCKED]
    Q --> G
    G --> M[E-mail, Slack, Teams, webhook]
    T --> V[verificar anexos]
  end
```

### 3.1 Latência resultante

| Origem do evento | Caminho | Latência esperada (Pro) | Hobby (só desenvolvimento) |
| --- | --- | --- | --- |
| Ação de pessoa ou integração em P1 ou aprovação | `after()` na mesma instância | Segundos (provedor incluído); atende RNF-012 de 30 s para Slack e Teams | Igual |
| Ação comum (agrupável por RN-599) | Linha com `proxima_tentativa_em = now() + 2 min`, enviada pelo tique | Até 2 min de agrupamento mais até 1 min do tique mais jitter de até 1 min; RNF-012 soma o agrupamento ao prazo | Até 2 min mais 15 min |
| Marco de SLA (50%, 75%, 100%) | O tique roda `avaliar_slas` e despacha na mesma execução | Até 1 min do tique mais até 1 min de jitter; RNF-011 pede 2 min. Configurar o Schedule com `jitter: 1` | Até 30 min; aceito em desenvolvimento |
| Webhook de entrada | Gravação bruta, 202, processamento no `after()` | 202 em até 300 ms; registro em poucos segundos; sobra para o tique | Igual, com sobra em até 15 min |

**Medição obrigatória** no piloto: atraso entre `relogios_sla.proximo_marco_em` e o horário do evento `sla_alerta`, p95 contra RNF-011. Se passar de 2 min, a primeira ação é reduzir o jitter e a segunda é acrescentar uma execução de `pg_cron` que marca o marco e um segundo Schedule defasado em 30 s (a verificar se o Schedules aceita dois agendamentos sobrepostos da mesma função; senão, duas funções finas).

**Aceite.** **Dado** o INC0004512 P2 com meta de 8 horas úteis e marco de 50% em 07/12/2026 às 14h00 (fuso `America/Sao_Paulo`), **Quando** o tique roda às 14h00 e 40 s, **Então** o evento `sla_alerta` de 50% é gravado, o responsável Lucas Ferreira recebe a mensagem de RN-323 no Slack antes de 14h02 e `execucoes_job` mostra `nome = 'sla'` com `resultado = 'ok'`.

## 4. Controle de execução (SD-107 a SD-109)

### SD-107. Tabela `execucoes_job` (MVP)

O esquema canônico já tem a tabela com `nome`, `inicio_em`, `fim_em`, `resultado` (`em_execucao`, `ok`, `parcial`, `erro`), `itens_processados` e `erro`, RLS ligada e sem política. O RB-04 ainda consulta os nomes provisórios `job`, `iniciado_em`, `terminado_em` e `status`, e precisa ser ajustado (seção 13). Para idempotência e exclusão mútua, o desenho pede este complemento (expandir, compatível com o código que só usa as colunas atuais):

```sql
alter table public.execucoes_job
  add column if not exists gatilho        text  check (gatilho in ('pg_cron', 'schedule', 'pos_commit', 'manual')),
  add column if not exists chave_execucao text  check (char_length(chave_execucao) <= 200),  -- executionId do Schedules ou janela 'AAAA-MM-DD'
  add column if not exists restantes      integer check (restantes >= 0),
  add column if not exists detalhes       jsonb not null default '{}'::jsonb;              -- contagens por tabela, nunca conteúdo
create unique index if not exists uq_execucoes_job_chave on public.execucoes_job (nome, chave_execucao)
  where chave_execucao is not null;
-- Exclusão mútua dos jobs que não podem se sobrepor (retenção, reset da demo, cotas):
create unique index if not exists uq_execucoes_job_em_execucao on public.execucoes_job (nome)
  where resultado = 'em_execucao' and nome in ('retencao_lgpd', 'reset_demo', 'verificacao_cotas', 'expiracao_carrinho');
```

Execução abandonada (instância caiu) fica registrada como `resultado = 'erro'` com `erro = 'abandonada'`, sem valor novo no `check`.

| Regra | Detalhe |
| --- | --- |
| Início | `insert ... on conflict do nothing returning id`. Sem linha devolvida: outra execução já roda (ou a mesma ocorrência já rodou, pelo índice `uq_execucoes_job_chave`); grava nada e sai. Isso cobre a reentrega do mesmo `executionId` pelo Schedules |
| Execução presa | Linha `em_execucao` mais velha que 3 vezes a duração máxima do job vira `erro` com `erro = 'abandonada'` no início da próxima execução, que então prossegue |
| Jobs de alta frequência | O `tique` grava uma linha por execução com `nome = 'tique'` e as contagens de cada etapa (`sla`, `entradas`, `despacho`, `envios`, `webhooks_saida`, `antivirus`) em `detalhes`; o `pg_cron` de SLA grava `nome = 'sla'`. Não usam exclusão mútua (o `skip locked` permite execuções paralelas) e ficam fora do predicado de `uq_execucoes_job_em_execucao`; gravam uma linha só, no fim da execução, já com o resultado final (`ok`, `parcial` ou `erro`). São 1.440 linhas por dia por job no Pro, cerca de 90 mil em 30 dias: volume pequeno, e toda execução prova vida |
| Retenção | 30 dias (job `retencao_lgpd`) |
| Leitura | Painel técnico do administrador (RNF-088) por função `security definer` restrita a `administrador`, com a idade da última execução `ok` de `tique` e `sla` e a lista de linhas `bloqueada_nota_privada` de `fila_envios` e `entregas_webhook` (registro, canal, `motivo_bloqueio`, data; sem corpo nem carga), com a ação de descartar (REV-031); `/api/saude` (RNF-087), anônima, devolve só o estado (`ok`, `degradado`, `falha`), conforme observabilidade-e-operacao.md SD-087 |

### SD-108. Vigia mútuo (MVP)

Limiar de atraso: 3 vezes a cadência do job. O `tique` conhece a própria cadência pela variável `FEEDSM_PLANO_VERCEL` (`pro` = 60 s, `hobby` = 900 s) e grava `cadencia_segundos` em `detalhes` a cada execução; o SQL, que roda no `pg_cron` e não lê variável da Vercel, usa 3 vezes o último `cadencia_segundos` gravado (Pro: 3 min; Hobby: 45 min). O `pg_cron` de SLA tem cadência de 1 min nos dois planos, então o lado TypeScript não precisa de valor de plano para vigiá-lo. `privado.avaliar_slas` (que roda também no `pg_cron`) confere a última execução `ok` do `tique`; se passou do limiar, grava um evento técnico que a tela do administrador mostra e que o tique, quando voltar, notifica (RNF-089). O tique confere a última execução do job `pg_cron` de SLA em `cron.job_run_details`; se passou de 3 minutos, alerta. O monitor externo de `/api/saude` (RNF-015) cobre o caso de os dois pararem.

### SD-109. Reserva de linhas com `for update skip locked` (MVP)

Padrão único de todas as filas, compatível com o pooler em modo transação: a reserva é um único comando, confirmado antes de qualquer chamada HTTP.

```sql
-- $1 = tamanho do lote (até 50), $2 = duração da reserva em segundos (padrão 120)
update public.fila_envios f
   set estado = 'enviando',
       tentativas = f.tentativas + 1,
       proxima_tentativa_em = now() + make_interval(secs => $2)   -- funciona como prazo da reserva
 where f.id in (
   select id from public.fila_envios
    where estado in ('pendente', 'falhou', 'enviando')
      and proxima_tentativa_em <= now()
    order by proxima_tentativa_em
    limit $1
    for update skip locked)
returning f.id, f.canal, f.destino, f.destinatario_id, f.tarefa_id, f.assunto, f.corpo, f.tentativas;
```

Linha em `enviando` com a reserva vencida (instância caiu no meio do envio) volta a ser elegível. O índice parcial `idx_fila_envios_pendentes` precisa incluir `enviando` (ver SD-140). O mesmo padrão vale para `entregas_webhook`, para a fila de entrada (SD-122) e para os relógios de SLA.

## 5. Timers de SLA (SD-110 a SD-118)

### SD-110. Princípio: a matemática de calendário roda nos eventos, o tique só compara horários (MVP)

O cálculo em horas úteis acontece quando algo muda (início, pausa, retomada, parada, reclassificação, feriado novo) e grava horários prontos no relógio: `prazo_em` e o próximo marco de alerta. O tique periódico só faz `where proximo_marco_em <= now()`, que usa índice e não depende de calendário. Isso mantém o tique barato (lote de 500 em milissegundos) e torna o prazo exibido igual ao prazo que dispara o escalonamento.

### SD-111. Onde o cálculo vive (MVP)

| Camada | O quê | Por quê |
| --- | --- | --- |
| Canônica: funções SQL em `privado` | `somar_minutos_uteis`, `minutos_uteis_entre`, `aplicar_evento_relogio`, `avaliar_slas` | Todo caminho que muda estado (tela, API, e-mail, integração com o papel `feedsm_integracao`, fechamento automático no `pg_cron`) passa por gatilho na mesma transação; nenhum caminho esquece de recalcular |
| Porta em TypeScript: `lib/dominio/sla/` | `somarMinutosUteis(calendario, inicio, minutos)`, `minutosUteisEntre(...)`, `proximoMarco(...)`, funções puras sem banco | Testes unitários rápidos (Vitest), simulação na tela de administração ("prévia do prazo") |
| Contrato entre as duas | Arquivo `tests/fixtures/sla-casos.json` com os exemplos de RN-304, RN-311, RN-314, RN-318, RN-319 e RN-321 mais casos de borda; o Vitest roda contra a porta TypeScript e o teste de integração roda os mesmos casos contra as funções SQL no Supabase local | Duas implementações só são aceitáveis se uma prova a outra em todo pull request (`estrategia-de-testes.md` SD-151 e SD-184) |

### SD-112. Colunas que o relógio precisa (MVP, pedido de esquema)

O esquema atual de `relogios_sla` tem `prazo_em`, `pausado_desde`, `minutos_pausados` e `ultimo_alerta_percentual`. Para cumprir RN-308 (meta não retroativa) e permitir o tique por comparação, são necessárias as colunas abaixo (SD-140):

| Coluna | Tipo | Uso |
| --- | --- | --- |
| `meta_minutos` | `integer not null` | Cópia da meta da definição no nascimento (RN-308). Muda só por reclassificação (RN-321, RN-322) |
| `consumido_minutos` | `integer not null default 0` | Minutos úteis consumidos até `ultimo_reinicio_em` |
| `ultimo_reinicio_em` | `timestamptz` | Último início ou retomada; nulo quando pausado ou parado |
| `proximo_marco_percentual` | `smallint` | Próximo percentual a disparar (de `alerta_percentuais` mais 100) |
| `proximo_marco_em` | `timestamptz` | Horário em que ele dispara; índice parcial `where proximo_marco_em is not null` |
| `violado_por_reclassificacao` | `boolean not null default false` | Indicador de RN-321 separado nos relatórios (RN-332) |
| `precisa_recalculo` | `boolean not null default false` | Marcado por gatilho em `feriados` e `horarios_expediente` (RN-319); consumido em lotes pelo tique |

`minutos_pausados` passa a ser informativo (minutos corridos em pausa, para relatório); o cálculo usa `consumido_minutos`.

### SD-113. Função de prazo em horas úteis (MVP)

Semântica: a partir de `p_inicio`, avança `p_minutos` minutos contados só dentro dos intervalos de `horarios_expediente` do calendário, no fuso do calendário, pulando datas de `feriados` (dia inteiro, RN-319). Calendário `vinte_quatro_sete` soma minutos corridos (RN-304). Início fora do expediente começa no próximo minuto de expediente (RN-311). Rascunho para a migração, a revisar pelo desenvolvedor e pela segurança:

```sql
create or replace function privado.somar_minutos_uteis(
  p_calendario_id bigint, p_inicio timestamptz, p_minutos integer)
returns timestamptz
language plpgsql stable
set search_path = ''
as $$
declare
  v_fuso     text;
  v_247      boolean;
  v_restante integer := greatest(p_minutos, 0);
  v_local    timestamp;      -- início no relógio de parede do calendário
  v_dia      date;
  v_ini      timestamp;
  v_fim      timestamp;
  v_disp     integer;
  v_dias     integer := 0;
  r          record;
begin
  select c.fuso, c.vinte_quatro_sete into v_fuso, v_247
    from public.calendarios c where c.id = p_calendario_id;
  if not found then
    raise exception 'calendario inexistente' using errcode = 'P0002';
  end if;
  if v_247 then
    return p_inicio + make_interval(mins => v_restante);
  end if;

  v_local := p_inicio at time zone v_fuso;
  v_dia   := v_local::date;
  loop
    v_dias := v_dias + 1;
    if v_dias > 3700 then   -- cerca de 10 anos sem expediente: calendário mal configurado
      raise exception 'calendario sem expediente' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.feriados f
                    where f.calendario_id = p_calendario_id and f.data = v_dia) then
      for r in
        select h.inicio, h.fim from public.horarios_expediente h
         where h.calendario_id = p_calendario_id
           and h.dia_semana = extract(dow from v_dia)::smallint
         order by h.inicio
      loop
        v_ini := greatest(v_dia + r.inicio, v_local);
        v_fim := v_dia + r.fim;
        if v_fim > v_ini then
          v_disp := floor(extract(epoch from (v_fim - v_ini)) / 60)::integer;
          if v_restante <= v_disp then
            return (v_ini + make_interval(mins => v_restante)) at time zone v_fuso;
          end if;
          v_restante := v_restante - v_disp;
        end if;
      end loop;
    end if;
    v_dia := v_dia + 1;
  end loop;
end;
$$;
revoke execute on function privado.somar_minutos_uteis(bigint, timestamptz, integer)
  from public, anon, authenticated;
```

`privado.minutos_uteis_entre(p_calendario_id, p_de, p_ate)` usa o mesmo laço, somando a interseção de cada intervalo de expediente com `[p_de, p_ate)`, e devolve 0 quando `p_ate <= p_de`. Fuso: o Brasil não tem horário de verão desde 2019, mas a conversão `at time zone` trata horário de verão de qualquer fuso IANA; horários inexistentes na troca de horário são resolvidos pela regra do Postgres (a documentar no teste). Desempenho: o laço percorre no máximo os dias até o prazo (meta de 100 h úteis com expediente de 10 h: cerca de 14 dias corridos), com duas consultas indexadas por dia; aceitável para eventos isolados e para lotes de 500 no recálculo por feriado.

Conferência com as regras:

| Caso | Entrada | Esperado |
| --- | --- | --- |
| RN-318 | Expediente padrão, sexta 11/12/2026 16h00, 240 min | Segunda 14/12/2026 10h00 |
| RN-304 | 24x7, sexta 25/12/2026 22h00, 240 min | Sábado 26/12/2026 02h00 |
| RN-311 | Expediente padrão, terça 19h40, 0 min | Quarta 08h00 |
| RN-319 | Segunda 25/01/2027 com feriado municipal, prazo que caía às 12h00 | Terça 26/01/2027 12h00 |

### SD-114. Eventos do relógio (MVP)

Executados por `privado.aplicar_evento_relogio(relogio_id, evento, momento)`, chamado por gatilho `after update` em `tarefas` (estado, motivo de espera, prioridade, grupo, item, categoria, serviço) e por `avaliar_slas`. `agora` é o `momento` do evento. Cada evento grava uma linha em `eventos_relogio_sla`.

```text
iniciar(r, agora):                                  # RN-311, RN-329
  r.meta_minutos       := definicao.duracao_minutos
  r.consumido_minutos  := 0
  r.ultimo_reinicio_em := agora
  r.prazo_em           := somar(cal, agora, r.meta_minutos)
  definir_proximo_marco(r)

consumido_ate(r, t) = r.consumido_minutos
                      + (r.ultimo_reinicio_em é nulo ? 0 : minutos_uteis_entre(cal, r.ultimo_reinicio_em, t))

pausar(r, agora):                                   # RN-314 (só resolução; resposta não pausa, RN-312)
  r.consumido_minutos  := consumido_ate(r, agora)
  r.ultimo_reinicio_em := nulo
  r.pausado_desde      := agora
  r.estado             := 'pausado' se r.estado = 'em_curso' (violado continua violado)
  r.proximo_marco_em   := nulo

retomar(r, agora):                                  # RN-315, RN-316
  r.minutos_pausados   += minutos corridos de r.pausado_desde até agora
  r.pausado_desde      := nulo
  r.ultimo_reinicio_em := agora
  r.estado             := 'em_curso' se r.estado = 'pausado'
  restante             := r.meta_minutos - r.consumido_minutos
  se restante > 0: r.prazo_em := somar(cal, agora, restante)
  definir_proximo_marco(r)

reabrir(r, agora):                                  # RN-316: INC resolvido volta a em_atendimento; RITM ou tarefa reaberta
  se r.concluido_em é nulo ou r.estado = 'cancelado': nada muda
  r.concluido_em       := nulo
  r.ultimo_reinicio_em := agora                       # o tempo entre a parada e a reabertura não conta
  r.estado             := (r.violado_em é nulo ? 'em_curso' : 'violado')
  restante             := r.meta_minutos - r.consumido_minutos
  se restante > 0: r.prazo_em := somar(cal, agora, restante)
  definir_proximo_marco(r)

parar(r, agora, cancelado):                         # RN-312, RN-313
  r.consumido_minutos  := consumido_ate(r, agora)
  r.ultimo_reinicio_em := nulo; r.proximo_marco_em := nulo; r.concluido_em := agora
  r.estado := cancelado ? 'cancelado' : (r.violado_em é nulo ? 'cumprido' : 'violado')

reclassificar(r, agora, nova_definicao):            # RN-321, RN-322
  se nova_definicao = r.definicao_sla_id: nada muda
  consumido := consumido_ate(r, agora)
  r.definicao_sla_id := nova_definicao.id; r.meta_minutos := nova_definicao.duracao_minutos
  se consumido >= r.meta_minutos e r.violado_em é nulo:
     r.violado_em := agora; r.estado := 'violado'; r.violado_por_reclassificacao := verdadeiro
     gravar evento 'violar' e atividade 'sla_violado'
  senão se r.ultimo_reinicio_em não é nulo:
     r.prazo_em := somar(cal, r.ultimo_reinicio_em, r.meta_minutos - r.consumido_minutos)
  definir_proximo_marco(r)

recalcular_calendario(r):                           # RN-319, mesma meta
  se r.ultimo_reinicio_em não é nulo:
     r.prazo_em := somar(cal, r.ultimo_reinicio_em, r.meta_minutos - r.consumido_minutos)
     definir_proximo_marco(r)
  r.precisa_recalculo := falso

definir_proximo_marco(r):
  marcos := ordenar(distintos(definicao.alerta_percentuais ∪ {100}
                              ∪ percentuais de regras_escalonamento ativas da definição))   # podem passar de 100
  p := menor m em marcos com m > r.ultimo_alerta_percentual
  se p é nulo ou r.ultimo_reinicio_em é nulo: r.proximo_marco_em := nulo; sair
  alvo := ceil(r.meta_minutos * p / 100.0) - r.consumido_minutos
  r.proximo_marco_percentual := p
  r.proximo_marco_em := alvo <= 0 ? agora : somar(cal, r.ultimo_reinicio_em, alvo)
```

Conferência com RN-314: início segunda 07/12/2026 10h00, meta 480. Pausa às 14h00: `consumido = 240`. Retomada terça 08/12/2026 09h30: `prazo = somar(09h30, 240) = 13h30`. Conferência com RN-321: INC0004560 aberto segunda 09h00 com meta 1.800; reclassificado às 15h00 para meta 480: `consumido = 360 < 480`, `prazo = somar(09h00, 480 - 0) = segunda 17h00`. Com 540 consumidos, vira `violado` com `violado_por_reclassificacao`.

### SD-115. Avaliação periódica (MVP)

`privado.avaliar_slas(p_lote integer default 500)` roda a cada minuto pelo `pg_cron` e no início de cada tique. Pseudocódigo:

```text
avaliar_slas(lote):
  1. recalculo: para até `lote` relógios com precisa_recalculo = verdadeiro
       (for update skip locked): recalcular_calendario(r)
  2. marcos: para até `lote` relógios com proximo_marco_em <= now()
       e concluido_em nulo (for update skip locked, ordem proximo_marco_em):
       p := r.proximo_marco_percentual
       se p >= 100 e r.violado_em é nulo:
          r.violado_em := r.proximo_marco_em; r.estado := 'violado'           # RN-317, RN-325
          insere violacoes_sla (fotografia: meta, prazo, prioridade, responsável, grupo)
          evento 'violar'; atividade 'sla_violado' (visibilidade 'interna')
          se definição de resolução, sem responsável e reatribuição ligada:
             atribuir ao coordenador do grupo (RN-326); sem coordenador: notificar administradores
       senão:                                     # p < 100, ou p > 100 em relógio já violado (regras até 200%)
          evento 'alertar' com p; atividade 'sla_alerta' com dados {percentual: p}
          ações de regras_escalonamento ativas com percentual = p (RN-323, RN-324, RN-331)
       r.ultimo_alerta_percentual := p
       definir_proximo_marco(r)
  3. vigia (SD-108)
  4. devolve contagens; quem chamou grava execucoes_job
```

Idempotência: o relógio é reservado com `skip locked`, e o marco só dispara se `p > ultimo_alerta_percentual`; a segunda execução simultânea não acha a linha e a reexecução não repete o marco. Atraso: se o FeedSM ficou parado das 09h10 às 11h45 (RB-04), a primeira execução dispara todos os marcos vencidos de cada relógio, um por execução e por relógio, em ordem; o horário gravado de violação é o `proximo_marco_em`, não o horário do processamento, e a mensagem diz "violado às 10h30".

Frequência: a cada minuto (`pg_cron '* * * * *'` e tique). Duração esperada: menos de 1 s com até 500 marcos.

### SD-116. Alertas de 50, 75 e 100% e o padrão do esquema (MVP)

As regras pedem escalonamento em 50% (RN-323), 75% (RN-324) e 100% (RN-325). O esquema tem `alerta_percentuais smallint[] default '{50,75,90}'`. Decisão do desenho: 100% sempre é marco, esteja ou não na lista; o padrão de fábrica deve ser `'{50,75}'` e o administrador pode acrescentar 90. Divergência registrada para a reconciliação do esquema (SD-140). O relógio de resposta só escalona em 100% (RN-327): a definição de resposta nasce com `alerta_percentuais = '{}'`.

### SD-117. Exibição e recálculo manual (MVP)

A tela calcula percentual e tempo restante com a porta TypeScript (`consumido_ate` com o horário atual), sem gravar. O botão "Recalcular SLA agora" (RB-04) marca `precisa_recalculo` nos relógios em curso e roda `avaliar_slas` uma vez; com mais de 500, o restante segue nos próximos minutos.

### SD-118. Critérios de aceite do relógio (MVP)

**Dado** o INC0004512 P2 aberto na segunda 07/12/2026 às 10h00 com relógio de resolução de 480 minutos úteis no "Expediente padrão", **Quando** ele entra em `em_espera` com `aguardando_usuario` às 14h00 e volta para `em_atendimento` na terça 08/12/2026 às 09h30, **Então** `relogios_sla.consumido_minutos = 240`, `prazo_em` é 08/12/2026 16h30Z (13h30 em Brasília) e `eventos_relogio_sla` tem `pausar` e `retomar`.

**Dado** 1.200 relógios em curso no calendário "Expediente padrão", **Quando** o administrador cadastra o feriado de 25/01/2027, **Então** os 1.200 recebem `precisa_recalculo = true`, o primeiro tique recalcula 500, os dois seguintes recalculam o resto, e cada um ganha um evento `recalcular`.

**Dado** o tique da Vercel parado por 40 minutos, **Quando** o INC0004570 sem responsável vence às 10h30, **Então** o `pg_cron` marca a violação às 10h30 e atribui ao coordenador Rafael Souza, e a notificação sai quando o tique voltar, com o texto "violou o SLA de resolução às 10:30".

## 6. Entrega confiável de saída (SD-119 a SD-121)

### SD-119. Fan-out do evento (MVP)

| Passo | Detalhe |
| --- | --- |
| Seleção | Eventos de `eventos_atividade` com `despachado_em is null` (coluna nova, SD-140, índice parcial), em lotes de 100, com `for update skip locked` |
| Regras | Avalia `regras_notificacao` por tipo de registro e evento, resolve destinatários (solicitante, beneficiário, responsável, grupo, coordenador, aprovador, observador), retira o autor da ação (RN-599) e confere a permissão de cada um no momento (RN-583); sem permissão, nada é enfileirado e a contagem de suprimidos vai para `execucoes_job.detalhes` |
| Conteúdo | Serializador único (ADR 0006). Evento `nota_privada` nunca gera texto, só o aviso "Nova nota privada em INC0004512" com link, e só para atendentes |
| Gravação | Na mesma transação: linhas em `fila_envios` (uma por destino e canal) com `id_evento` copiado de `eventos_atividade.id_evento` (coluna nova, SD-140) e a unicidade `(id_evento, canal, destino)` que o esquema já tem, linhas em `notificacoes_app`, linhas em `entregas_webhook` por assinatura ativa que assina o tipo, e `despachado_em = now()` no evento |
| Agrupamento (RN-599) | Linha nova de registro comum ganha `proxima_tentativa_em = now() + 2 min`; se já existe linha `pendente` para o mesmo registro, destino e canal, a linha nova é absorvida por ela (`corpo` remontado com "3 atualizações em INC0004512") e o evento entra em `detalhes`. P1 e aprovação: `proxima_tentativa_em = now()` |

**Avisos que não nascem de mudança de registro.** Lembrete de aprovação (SD-127), aviso de fechamento automático (SD-125), aviso de carrinho (SD-126), alerta de cota (SD-131) e aviso de webhook desativado (RN-597) não cabem em `eventos_atividade`, que exige `tarefa_id` e tem lista fechada de tipos. O job chama `enfileirarAviso(chave, destinatarios, modelo, dados)`, que, numa única transação, grava a chave em `lembretes_enviados` (SD-129) e, só se a chave for nova, grava as linhas de `fila_envios` e `notificacoes_app` com `id_evento` novo e `tipo_evento` do aviso (`aprovacao.lembrete`, `incidente.aviso_fechamento`, `carrinho.aviso_expiracao`, `instalacao.cota`, `webhook.desativado`). O conteúdo passa pelo mesmo serializador. A idempotência vem da chave, não do `id_evento`.

### SD-120. Envio, novas tentativas e dead-letter (MVP)

| Tema | E-mail, Slack, Teams (`fila_envios`) | Webhook de saída (`entregas_webhook`) |
| --- | --- | --- |
| Garantia | Ao menos uma vez; a deduplicação é a unicidade `(id_evento, canal, destino)` antes do envio e o identificador do provedor (`id_externo`) depois; para e-mail, `Message-ID` estável por linha (RN-585) evita duplicado visível | Ao menos uma vez; receptor deduplica por `X-FeedSM-Id-Evento` (coluna `id_evento`, já no esquema), igual em todas as tentativas e no reenvio manual (RN-598) |
| Sucesso | 2xx do provedor | 2xx |
| Falha definitiva | 4xx de validação do provedor (endereço inválido, canal arquivado) | 4xx exceto 408 e 429 (RN-596) |
| Nova tentativa | 1 min, 5 min, 30 min, 2 h, 6 h (5 tentativas além da primeira, cerca de 9 h); provedor de e-mail fora do ar não bloqueia o resto (RNF-021) | 1 min, 5 min, 30 min, 2 h, 6 h, 12 h, 24 h (RN-596); `Retry-After` respeitado até 24 h |
| Jitter | `atraso = base * (0,8 + 0,4 * aleatório())` (variação de 20%, a mesma de RN-596) | Igual |
| Esgotou | `estado = 'dead_letter'` (já previsto no esquema), fica 30 dias | Idem (RN-598) |
| Supressão | `estado = 'suprimida'` quando o destinatário perdeu acesso entre o fan-out e o envio (RN-583) | Assinatura desativada: eventos novos não são enfileirados (RN-597) |
| Bloqueio por nota privada (REV-031) | `estado = 'bloqueada_nota_privada'` com `motivo_bloqueio` (id da nota, nunca o texto), gravado pelo gatilho `privado.recusar_nota_privada_na_saida` sem desfazer a ação de origem; corpo e assunto trocados por aviso de retenção; nenhuma nova tentativa (o estado fica fora de `idx_fila_envios_pendentes`); só pode ir a `descartado`; alerta no app aos coordenadores ativos do grupo do registro (sem coordenador, aos administradores) | Igual, com a carga trocada por `{"retido": true, "motivo": "bloqueada_nota_privada"}` e fora de `idx_entregas_pendentes` |
| Desativação | Não se aplica; falhas em série de um canal geram alerta técnico (RNF-089) | 20 falhas definitivas ou mortas seguidas, ou nenhum sucesso em 72 h com pendentes: `desativada_por_falhas` (RN-597); usa `webhooks_saida.estado` e `falhas_consecutivas`, já no esquema, e `ultimo_sucesso_em` (SD-140) |
| Reenvio manual | Administrador reenvia linha `dead_letter` ou `falhou`: volta a `pendente`, `tentativas` zera, mesmo `id_evento`. Linha `bloqueada_nota_privada` não tem reenvio | RN-598: mesmo `id_evento`, conteúdo atual da projeção pública, `X-FeedSM-Tentativa` incrementado |
| Concorrência | SD-109, lote de 50, reserva de 120 s | SD-109, lote de 20, reserva de 60 s (timeout de 10 s por entrega, RN-595) |
| Segurança | Conteúdo já montado pelo serializador; nenhum anexo de nota privada | SSRF conferido a cada entrega (RN-595), HMAC (CTRL-017) |

Função TypeScript de atraso, usada pelas duas filas:

```ts
// lib/filas/atraso.ts
const ESCADA_WEBHOOK_SEG = [60, 300, 1800, 7200, 21600, 43200, 86400] as const;

/** Próxima tentativa: escada fixa com variação de mais ou menos 20%; null = esgotou. */
export function proximaTentativa(tentativa: number, escada: readonly number[], agora: Date,
  retryAfterSeg?: number, aleatorio: () => number = Math.random): Date | null {
  if (tentativa > escada.length) return null;
  const base = escada[tentativa - 1];
  const comJitter = base * (0.8 + 0.4 * aleatorio());
  const espera = Math.min(Math.max(comJitter, retryAfterSeg ?? 0), 86400);
  return new Date(agora.getTime() + espera * 1000);
}
```

### SD-121. Critérios de aceite da saída (MVP)

**Dado** a nota pública da agente Juliana Prates no INC0004512 (P3) às 10h00 e outra às 10h01, **Quando** o tique roda às 10h03, **Então** a solicitante Marina Costa recebe um único e-mail "2 atualizações em INC0004512", e `fila_envios` tem uma linha `enviado` com as duas chaves de evento em `detalhes`.

**Dado** o provedor de e-mail respondendo 503 por 40 minutos, **Quando** chegam 30 notificações nesse intervalo, **Então** nenhuma tela fica bloqueada, as linhas ficam em `falhou` com a próxima tentativa agendada, e todas saem em até 30 minutos depois da volta do provedor, sem duplicado.

**Dado** a agente Juliana Prates que gravou como nota privada do INC0004512 a assinatura padrão da equipe, **Quando** ela resolve o chamado e o aviso de resolução contém a assinatura, **Então** o INC fica resolvido, a linha de `fila_envios` fica `bloqueada_nota_privada` com o id da nota em `motivo_bloqueio`, nenhuma tentativa de envio acontece, a coordenadora do grupo recebe o aviso no app e o painel técnico mostra a linha (REV-031).

**Dado** duas instâncias do tique rodando ao mesmo tempo depois de uma reentrega do Schedules, **Quando** as duas reservam a fila, **Então** cada linha é enviada uma vez, porque a segunda instância não enxerga as linhas reservadas pela primeira.

## 7. Webhooks e e-mails de entrada (SD-122 a SD-124)

### SD-122. Decisão: gravar, responder 202 e processar logo depois (MVP)

Volume de referência: 1 mil a 15 mil alertas por mês por instalação (`limites-e-custos.md` 4.1), mas uma tempestade de alertas chega a 600 por minuto numa origem (RNF-013). Processar de forma síncrona (mapear, deduplicar, criar INC, relógios e eventos dentro da requisição) cabe na média, mas não garante 202 em 300 ms no p95 durante a tempestade, e uma falha de banco no meio devolveria erro à origem, que reenvia e piora a tempestade. Decisão:

1. A rota autentica (token por origem, CTRL-007), confere tamanho e limite de taxa, e grava o corpo bruto numa fila de entrada (uma inserção).
2. Responde 202 com o identificador da entrada.
3. Processa a entrada no `after()` da mesma requisição (mapeador, deduplicação RN-571, correlação RN-573, auto-resolução RN-574) pelo papel `feedsm_integracao` (ADR 0008), gravando o resultado em `eventos_recebidos`.
4. O que sobrar (instância encerrada, erro transitório) é processado pelo tique com `skip locked`, até 5 tentativas; depois, `erro` com alerta na tela da origem.

A fila de entrada é a tabela `entregas_recebidas` do esquema canônico (`id_entrega`, `origem_id`, `corpo` truncado em 64 KB, `estado` em `pendente`, `processando`, `processada`, `erro`, `descartada`, `tentativas`, retenção de 7 dias). Para a reserva de SD-109 com espera entre tentativas falta a coluna `proxima_tentativa_em timestamptz not null default now()`, com o índice parcial passando a cobrir `processando` (SD-140). O resultado do processamento fica em `eventos_recebidos` (`ultima_entrega_id`). O e-mail de entrada usa a mesma tabela, com origem do tipo `email` e o corpo normalizado pelo adaptador `ProvedorEmail` (ADR 0021).

### SD-123. Idempotência da entrada (MVP)

Reentrega da origem com a mesma `chave_deduplicacao` não cria INC novo (RN-571). Chamada da API com `Idempotency-Key` segue RN-559. Reentrega do provedor de e-mail com o mesmo `Message-ID` é ignorada por `mensagens_email.message_id unique`.

### SD-124. Aceite (MVP)

**Dado** a origem "Alertmanager produção" enviando 600 alertas em 1 minuto, 40 deles com o mesmo fingerprint, **Quando** as requisições chegam, **Então** todas recebem 202 em até 300 ms no p95, existe um único INC para o fingerprint repetido com `ocorrencias = 40`, e nenhuma entrada fica `pendente` depois de 2 minutos.

## 8. Demais rotinas (SD-125 a SD-131)

| ID | Rotina | Regra de origem | Como funciona | Idempotência | Fase |
| --- | --- | --- | --- | --- | --- |
| SD-125 | Fechamento automático de INC resolvido | Glossário, RN de incidentes (3 dias úteis, configurável) | `confirmacao_prazo_em` é gravado na transição para `resolvido` com `somar_dias_uteis` (mesmo calendário do SLA de resolução); o job seleciona `incidentes` com `confirmacao_prazo_em <= now()` e estado `resolvido`, muda para `fechado` com autor "FeedSM: fechamento automático". O aviso de 1 dia útil antes usa o mesmo job | Transição só de `resolvido` para `fechado`; aviso pela tabela de lembretes (SD-129) | MVP |
| SD-126 | Expiração de carrinho | RN de catálogo e carrinho (30 dias, aviso 7 dias antes), RN-624 | Diária: aviso no app aos 23 dias sem alteração; remoção das linhas de `itens_carrinho` aos 30 dias e dos anexos ligados no Storage pela API do Storage | Aviso pela tabela de lembretes; remoção por `delete ... where atualizado_em < now() - interval '30 days'` | MVP |
| SD-127 | Lembretes de aprovação | RN-412, RN-413 | A cada 15 min: aprovações `pendente` com prazo a 1 dia útil, no vencimento, e um lembrete agrupado por aprovador por dia útil às 9h00 depois do vencimento | Tabela de lembretes com chaves `apr:<numero>:vespera`, `apr:<numero>:vencimento`, `apr-atraso:<aprovador>:<data>` | MVP |
| SD-128 | Retenção LGPD | RN-615 a RN-624, RNF-079 a RNF-081 | Diária às 03h15 (fuso da instalação): exclusão em lotes de 500 por tabela, anonimização de registros e perfis vencidos, objetos do Storage apagados pela API, partição de auditoria vencida só sinalizada (descarte por migração, RN-618), evento `retencao.executar` com contagens | Cada lote é uma transação; reexecução encontra só o que falta; `execucoes_job.restantes` diz se continua amanhã | MVP |
| SD-129 | Tabela de lembretes enviados | Suporte a SD-125, SD-126, SD-127 | Pedido de esquema (SD-140): `lembretes_enviados (chave text primary key, enviado_em timestamptz not null default now())`, RLS sem política, retenção de 180 dias. O job faz `insert ... on conflict do nothing returning chave` e só notifica se a linha voltou | Por construção | MVP |
| SD-130 | Reset da demonstração | RN-663, P-008, PA-09 | Diário às 03h00 só quando `FEEDSM_PERMITE_DEMO=true` e a instalação é a dedicada de demonstração; remove o lote e carrega outro com datas relativas (RN-655). Disparo manual pelo administrador usa a mesma função | Exclusão mútua por `uq_execucoes_job_em_execucao`; a carga cria lote novo, a remoção é por `lote_demo_id` | MVP |
| SD-131 | Verificação de cotas | LC-13, `limites-e-custos.md` 5.1 | Diária às 06h00: tamanho do banco (`pg_database_size`), soma de tamanho do Storage (metadados dos objetos do bucket, consulta a validar na spec), linhas de `fila_envios` e `entregas_webhook`; compara com a cota do plano gravada em `parametros` (500 MB e 1 GB no Free; 8 GB e 100 GB no Pro) e notifica administradores a 70%, 85% e 95% | Lembrete por chave `cota:<recurso>:<faixa>:<mes>` | MVP |

**Aceite (SD-131).** **Dado** o piloto da "Cooperativa Araucária" no Supabase Free com o Storage em 720 MB, **Quando** o job roda às 06h00, **Então** o administrador Rafael Moreira recebe "Storage em 70% da cota do plano Free (720 MB de 1 GB)", e no dia seguinte, com 725 MB, não recebe de novo.

**Aceite (SD-127).** **Dado** a APR0003310 de Patrícia Lima com prazo em quinta 10/12/2026 18h00, **Quando** o job roda na quarta às 18h00 e de novo às 18h15, **Então** Patrícia recebe um único lembrete "Falta 1 dia útil para a aprovação APR0003310".

## 9. Tabela de jobs (SD-132)

Todos os jobs são MVP, exceto `cadeia_auditoria` (Fase 2). Horários em `America/Sao_Paulo`. O `pg_cron` usa o fuso do servidor (GMT por padrão no Supabase, **a verificar** em `cron.timezone`); as expressões abaixo estão convertidas para UTC (Brasil sem horário de verão). Os Schedules usam `timezone: "America/Sao_Paulo"`.

| Job (`execucoes_job.nome`) | Gatilho | Frequência no Pro | Frequência no Hobby (desenvolvimento) | Duração esperada | Idempotência |
| --- | --- | --- | --- | --- | --- |
| `sla` | `pg_cron` `* * * * *` e etapa do Schedule `tique` | 1 min (duas vias) | 1 min pelo `pg_cron` do Supabase local ou Free; 15 min pelo tique | Menos de 1 s | `skip locked` e marco maior que o último (SD-115) |
| `entradas` | Etapa do `tique`; `after()` da rota de entrada | 1 min; imediato | 15 min; imediato | Até 20 s por lote de 200 | Estado da entrada; RN-571; RN-559 |
| `despacho` | Etapa do `tique`; `after()` | 1 min; imediato para P1 e aprovação | 15 min; imediato | Até 10 s por lote de 100 eventos | `despachado_em`; unicidade `(id_evento, canal, destino)` |
| `envios` | Etapa do `tique`; `after()` | 1 min | 15 min | Até 60 s (lote de 50, timeout de 10 s por chamada) | SD-109, unicidade `(id_evento, canal, destino)`, `Message-ID` |
| `webhooks_saida` | Etapa do `tique` | 1 min | 15 min | Até 60 s (lote de 20) | `id_evento` constante |
| `antivirus` | Etapa do `tique`; `after()` da confirmação de upload | 1 min | 15 min | Até 30 s por anexo de 25 MB | `anexos.verificacao`; ver ADR 0022 |
| `retencao` (specs 0008 e 0012) | Etapa do `tique`: as pendências externas da LGPD (Auth Admin e Storage) a cada execução; a retenção por categoria uma vez por dia, depois das 03h15 | 1 min | 15 min | Lote de pendências por execução; retenção em lotes de 500 | Reserva por `reservada_ate`; chave do dia em `execucoes_job` (`retencao_lgpd`) |
| `contas` (specs 0011 e 0012) | Etapa do `tique`: pedidos de conta, banimento, desbanimento, troca de e-mail e remoção de fatores ao Auth Admin (RB-14) | 1 min | 15 min | Lotes de 20 com reserva de 120 s | `reservado_ate`; conta achada pelo e-mail na repetição; cinco tentativas e `falhou` |
| `fechamento_automatico` | `pg_cron` `*/15 * * * *` | 15 min | 15 min | Menos de 1 s | Transição só de `resolvido`; lembretes por chave |
| `lembretes_aprovacao` | Schedule `lembretes` (precisa de canais externos pelo despacho) | 15 min | 15 min (mínimo do Hobby) | Menos de 5 s | `lembretes_enviados` |
| `expiracao_carrinho` | Schedule `diario-carrinho`, 03h30 | Diária | Diária | Menos de 30 s | Por data; lembretes por chave |
| `retencao_lgpd` | Schedule `diario-retencao`, 03h15 | Diária | Diária | Até 5 min (lotes de 500; continua no dia seguinte) | Lote por transação; exclusão mútua |
| `reset_demo` | Schedule `diario-demo`, 03h00, só na instalação de demonstração | Diária | Diária | Até 2 min | Exclusão mútua; lote novo |
| `verificacao_cotas` | Schedule `diario-cotas`, 06h00 | Diária | Diária | Menos de 10 s | Lembrete por faixa e mês |
| `limpeza_limites` | `pg_cron` `7 * * * *` | Horária | Horária | Menos de 2 s | `delete` por idade (24 h, RN-622) |
| `limpeza_tecnica` | `pg_cron` `40 6 * * *` (03h40) | Diária | Diária | Menos de 5 s | Apaga `cron.job_run_details` com mais de 7 dias e `execucoes_job` com mais de 30 dias |
| `dump_free` | GitHub Actions do repositório de operação (`provisionamento-por-empresa.md` 13.1) | Diária (instalação Free com dado real) | Não se aplica | Minutos | Arquivo por data |
| `cadeia_auditoria` | `pg_cron` diário (RNF-056) | Diária | Diária | A medir | Verificação, sem escrita de negócio | 

O job `cadeia_auditoria` é **Fase 2**; os demais são MVP.

Configuração dos Schedules (rascunho; propriedades conferidas na skill `vercel:vercel-schedules`, sintaxe final a conferir com `vercel build`, e o projeto pode usar `vercel.ts`):

```json
{
  "functions": {
    "app/api/interno/tique/route.ts":    { "experimentalTriggers": [{ "type": "schedule/v1beta" }], "maxDuration": 120 },
    "app/api/interno/lembretes/route.ts": { "experimentalTriggers": [{ "type": "schedule/v1beta" }] },
    "app/api/interno/diario/route.ts":   { "experimentalTriggers": [{ "type": "schedule/v1beta" }], "maxDuration": 300 }
  },
  "schedules": {
    "tique":            { "schedule": "* * * * *",   "jitter": 1, "function": "<saida-do-build>/interno/tique" },
    "lembretes":        { "schedule": "*/15 * * * *", "function": "<saida-do-build>/interno/lembretes" },
    "diario-demo":      { "schedule": "0 3 * * *",   "timezone": "America/Sao_Paulo", "function": "<saida-do-build>/interno/diario" },
    "diario-retencao":  { "schedule": "15 3 * * *",  "timezone": "America/Sao_Paulo", "function": "<saida-do-build>/interno/diario" },
    "diario-carrinho":  { "schedule": "30 3 * * *",  "timezone": "America/Sao_Paulo", "function": "<saida-do-build>/interno/diario" },
    "diario-cotas":     { "schedule": "0 6 * * *",   "timezone": "America/Sao_Paulo", "function": "<saida-do-build>/interno/diario" }
  }
}
```

Pontos a confirmar na spec: o valor de `function` é o caminho de saída do build relativo a `.vercel/output/functions` (sem `.func`), não o arquivo-fonte; o marcador `<saida-do-build>` é substituído pelo caminho que `vercel build` mostrar; uma função com gatilho `schedule/v1beta` não aceita rota pública nem outro gatilho; se uma mesma função puder ser alvo de vários Schedules, o handler distingue pelo `metadata.name`, senão cada rotina diária vira uma função. No Hobby, o `tique` precisa ser `*/15 * * * *` sem `jitter` (ou com 15); isso exige configuração por ambiente: o `vercel.ts` lê o plano de uma variável (`FEEDSM_PLANO_VERCEL=hobby|pro`) validada por `lib/env.ts`. Schedules novos nascem ativos em Production e inativos em Preview (skill `vercel:vercel-schedules`): o preview de QA liga o `tique` por tempo limitado (`vercel schedules enable tique --git-branch <ramo> --for 2h`). Em desenvolvimento local, `vercel dev` sobe um agendador local e `vercel schedules invoke tique --local` roda uma vez.

Jobs do `pg_cron` são criados por migração (`cron.schedule('feedsm_sla', '* * * * *', 'select privado.executar_job_sql(''sla'')')`), com nome estável, e entram no teste de migração (CT-MIG-001).

## 10. Busca (SD-133 a SD-136)

Decisão registrada na [ADR 0024](../00-controle/registro-de-decisoes/0024-busca-com-postgres-full-text.md).

| ID | Decisão | Fase |
| --- | --- | --- |
| SD-133 | **Postgres full text com acento ignorado.** Configuração de busca própria `public.feedsm_portugues`, cópia de `portuguese` com o dicionário `unaccent` antes do `portuguese_stem`. As colunas geradas `busca` de `tarefas`, `notas_publicas`, `notas_privadas` e `artigos` passam a usar `to_tsvector('public.feedsm_portugues'::regconfig, ...)`. Motivo: o solicitante digita "solicitacao", "manutencao", "nao imprime". A função `unaccent()` não pode entrar direto em coluna gerada porque não é imutável; `to_tsvector` com configuração explícita é aceito (ver o padrão abaixo; **conferir** na migração com `create table` de teste, documentação em https://www.postgresql.org/docs/current/unaccent.html e https://www.postgresql.org/docs/current/textsearch-configuration.html). Extensão `unaccent` disponível no Supabase **a verificar** em https://supabase.com/docs/guides/database/extensions | MVP |
| SD-134 | **Pesos.** `numero` e `titulo` com peso A, `descricao` com peso B, corpo de nota com peso C. Número de registro digitado inteiro (`^(REQ|RITM|SCTASK|INC|ITASK|PRB|PTASK|CHG|CTASK|APR|KB)[0-9]{7}$`) vai direto por igualdade no índice único de `numero`, sem full text | MVP |
| SD-135 | **RLS respeitada sempre.** A busca é uma função `public.buscar_registros(p_termo text, p_limite int)` com `security invoker`, chamada por `.rpc()` com o JWT da pessoa; a RLS de cada tabela filtra o resultado. Usa `websearch_to_tsquery('public.feedsm_portugues', p_termo)`, que aceita entrada crua sem erro de sintaxe (skill, `sql-e-acesso-a-dados.md`, seção `.textSearch()`). A busca em `notas_privadas` é uma segunda consulta, feita só quando `privado.eh_atendente()` é verdadeiro (ADR 0006): o solicitante nunca dispara consulta nessa tabela. O resultado traz número, título, estado e um trecho de `ts_headline` só de campos que a pessoa já pode ler; o trecho de nota privada aparece só para atendente | MVP |
| SD-136 | **Desempenho.** Índices GIN já existem nas colunas `busca`. Limite de 20 resultados por tipo e ordenação por `ts_rank_cd` dentro dos 200 primeiros casamentos. Meta RNF-004: p95 até 1 s com 200 mil registros e 1 milhão de notas, medida no cenário C3 do teste de carga (`estrategia-de-testes.md` SD-169). Se a RLS por linha pesar na varredura do GIN, a primeira medida é filtrar por grupos do atendente antes do ranking, com índice composto; motor externo continua fora do MVP (P-018) | MVP |

Padrão de migração (rascunho):

```sql
create extension if not exists unaccent with schema extensions;
create text search configuration public.feedsm_portugues (copy = pg_catalog.portuguese);
alter text search configuration public.feedsm_portugues
  alter mapping for hword, hword_part, word with extensions.unaccent, portuguese_stem;

-- Exemplo em tarefas (troca de coluna gerada exige remover e recriar a coluna e o índice;
-- como ainda não há produção, entra direto no esquema inicial)
busca tsvector generated always as (
  setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(numero, '') || ' ' || coalesce(titulo, '')), 'A') ||
  setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(descricao, '')), 'B')
) stored
```

**Aceite.** **Dado** o INC0004512 "Manutenção da impressora do 3º andar" de Marina Costa e uma nota privada no mesmo registro com a palavra "impressora", **Quando** Marina busca "manutencao impressora", **Então** ela vê o INC0004512 com trecho do título e nenhuma referência à nota privada; **e quando** o agente Lucas Ferreira do grupo atribuído faz a mesma busca, **então** vê o registro e o trecho da nota privada marcado "Nota privada".

## 11. Limite de taxa (SD-137 a SD-139)

| ID | Decisão | Fase |
| --- | --- | --- |
| SD-137 | **Contadores no Postgres, como já decidido** (CTRL-009, piso P15 da skill, `linha-de-base-de-seguranca.md` seção 7): tabela `eventos_limite` com `lib/limite.ts` (`permitir`, `zerar`) pela conexão de servidor, limpa a cada hora (`limpeza_limites`). Sem serviço novo por instalação. Upstash Redis do Marketplace foi descartado: mais um provedor, contrato e segredo por instalação para um volume que o Postgres absorve | MVP |
| SD-138 | **Contagem sem linha extra onde o volume é alto.** Webhook de entrada (`webhook:<origem>`, 600 por minuto) conta pelas linhas da própria fila de entrada (`select count(*) from entregas_recebidas where origem_id = $1 and recebida_em > now() - interval '1 minute'`, que usa o índice `idx_entregas_recebidas_origem` já existente), em vez de gravar uma linha de contador por chamada. As demais chaves de CTRL-009 seguem `eventos_limite` | MVP |
| SD-139 | **Camada complementar na borda (Pro).** Regra de rate limit do Vercel WAF por IP para as rotas anônimas do portal e para `/api/v1/webhooks/*`, como proteção volumétrica antes da função. Não substitui SD-137 (o WAF não conhece usuário nem origem). Disponibilidade, limites e preço do rate limiting do WAF no Pro **a verificar** em https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting; o Hobby tem até 3 regras personalizadas | MVP (opcional por instalação) |

Volume estimado de `eventos_limite` no porte grande: login, busca e criação somam cerca de 30 mil linhas por dia; com limpeza horária, a tabela fica abaixo de 40 mil linhas.

## 12. Alterações de esquema solicitadas (SD-140)

Lista para a reconciliação de `05-dados/esquema-sql-inicial.sql` e `modelo-de-dados.md` (este documento não edita esses arquivos). Todos os itens são MVP. Conferida contra o esquema em 2026-12-05, depois da reconciliação feita em paralelo pela agente de dados.

| Tabela | Alteração | Motivo |
| --- | --- | --- |
| `execucoes_job` | Complemento de SD-107 (`gatilho`, `chave_execucao`, `restantes`, `detalhes`, índices únicos parciais) | Idempotência por `executionId` e exclusão mútua |
| `entregas_recebidas` | `proxima_tentativa_em` e índice parcial com `processando` (SD-122) | Reserva com espera entre tentativas |
| `lembretes_enviados` | Criar (SD-129) | Idempotência de avisos e lembretes |
| `eventos_atividade` | `id_evento uuid not null default gen_random_uuid()`, `despachado_em timestamptz` e índice parcial `where despachado_em is null` | Outbox (SD-100, SD-119); o `id_evento` é copiado para `fila_envios` e `entregas_webhook` |
| `fila_envios` | Já tem `id_evento`, `unique (id_evento, canal, destino)`, `dead_letter`, `suprimida` e `motivo_supressao`. Falta: `detalhes jsonb` (eventos agrupados por RN-599) e o índice parcial `idx_fila_envios_pendentes` cobrir `enviando` | RN-599, SD-109 |
| `entregas_webhook` | Já tem `id_evento`, `enviando`, `dead_letter` e `ultimo_erro`. Falta: índice parcial `idx_entregas_pendentes` cobrir `enviando` | SD-109 |
| `fila_envios` e `entregas_webhook` | Estado `bloqueada_nota_privada` e coluna `motivo_bloqueio text` (até 300 caracteres), já aplicados no esquema na quarta rodada da revisão, com os gatilhos `privado.recusar_nota_privada_na_saida` e `privado.alertar_bloqueio_saida` | REV-031 |
| `webhooks_saida` | Já tem `estado` e `falhas_consecutivas`. Falta: `ultimo_sucesso_em timestamptz` (regra das 72 horas), `segredo_nonce bytea` e `versao_chave smallint` | RN-597; ADR 0023 |
| `relogios_sla` | Colunas de SD-112 e índice `(proximo_marco_em) where proximo_marco_em is not null`; índice `idx_relogios_sla_vencimento` pode ser substituído pelo de marco | RN-308, RN-319, RN-321 |
| `definicoes_sla` | Padrão de `alerta_percentuais` para `'{50,75}'` (SD-116) | RN-323 a RN-325 |
| Colunas `busca` | Configuração `public.feedsm_portugues` e pesos (SD-133, SD-134) | Busca sem acento |
| Segredos de Slack e Teams | `grupos.canal_teams_url_cifrada` já existe: acrescentar `nonce` e `versao_chave` no formato da ADR 0023. Bot token e Signing Secret do Slack não têm coluna no esquema (onde guardar a instalação do app do Slack fica para a spec de Slack) | CTRL-018 |

## 13. Documentos que precisam acompanhar

| Documento | Ajuste |
| --- | --- |
| `08-processos/operacao-e-runbooks.md` RB-04, RB-05 e RB-11 | Feito na consolidação: `fila_envios`, consulta de `execucoes_job` com as colunas novas, jobs `tique`, `sla` e `reset_demo` sem rota HTTP; diagnóstico por `execucoes_job`, `cron.job_run_details` e `vercel schedules executions list tique` |
| `07-integracoes/saida-chat-email-whatsapp-sms.md` seção 1.1 | Feito na consolidação: outbox em `eventos_atividade` com `despachado_em`, fan-out para `fila_envios`, `notificacoes_app` e `entregas_webhook` (RN-581) |
| `07-integracoes/entrada-api-webhooks-email.md` seções 4 e 5 | Feito na consolidação: fila de entrada é `entregas_recebidas`; alertas em `eventos_recebidos` |
| `limites-e-custos.md` LC-04 e LC-14 | Fechadas por este documento e pela ADR 0020 |

## 14. Itens a verificar

| Item | Onde conferir |
| --- | --- |
| `pg_cron` e `unaccent` disponíveis no projeto Free; fuso de `cron.timezone` | https://supabase.com/docs/guides/cron e https://supabase.com/docs/guides/database/extensions |
| `after()` na versão instalada do Next.js 16 | `node_modules/next/dist/docs` e https://nextjs.org/docs/app/api-reference/functions/after |
| Uma função como alvo de vários Schedules; `maxDuration` junto de `experimentalTriggers` | https://vercel.com/docs/schedules |
| Rate limiting do Vercel WAF no Pro (preço e limites) | https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting |
| Coluna gerada com `to_tsvector` sobre configuração com `unaccent` aceita no Postgres do Supabase | Teste na primeira migração; https://www.postgresql.org/docs/current/textsearch-configuration.html |
