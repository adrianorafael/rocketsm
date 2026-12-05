# 0020. Trabalho assíncrono usa outbox no Postgres, tique por minuto no Vercel Schedules, despacho logo após o commit e relógio de SLA calculado no banco com `pg_cron`

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | L-008, LC-04, LC-14, D-012, RN-300 a RN-333, RN-581 a RN-599, RNF-011, RNF-012, RNF-013, ADR 0006, ADR 0008, `10-system-design/filas-jobs-e-sla.md` (SD-100 a SD-132) |

## Contexto

O FeedSM precisa de relógio de SLA com resolução de minuto (alertas de 50%, 75% e violação em até 2 minutos), entrega de e-mail, Slack, Teams e webhooks com nova tentativa e dead-letter, processamento de webhooks de entrada com resposta 202 rápida e rotinas diárias (retenção, carrinho, demonstração, cotas). Cada empresa tem a própria instalação, operada por pouca gente. O desenvolvimento roda em Vercel Hobby (D-012), onde Cron Jobs rodam uma vez por dia e Schedules no mínimo a cada 15 minutos; demonstração, piloto e produção rodam em Vercel Pro. Vercel Schedules e Vercel Queues estão em beta; `pg_cron` é estável no Supabase, com disponibilidade no Free a confirmar.

## Decisão

1. **Outbox transacional no Postgres.** A linha de `eventos_atividade` gravada na mesma transação da mudança é o evento. O despachante em TypeScript aplica as regras de notificação, monta o conteúdo pelo serializador único e grava uma linha por destino em `fila_envios`, `notificacoes_app` e `entregas_webhook`. Reserva por `for update skip locked` num comando único, confirmado antes de qualquer chamada HTTP.
2. **Tique por minuto.** Um Vercel Schedule com alvo `function` (privado, sem `CRON_SECRET`), a cada minuto no Pro e a cada 15 minutos no Hobby, roda as etapas `sla`, `entradas`, `despacho`, `envios`, `webhooks_saida` e `antivirus`.
3. **Despacho imediato.** A requisição que grava uma mudança chama `after()` para despachar na mesma instância o que pode sair na hora (P1, aprovação). O resto respeita o agrupamento de 2 minutos (RN-599) e sai pelo tique.
4. **SLA no banco.** Funções SQL `privado.somar_minutos_uteis`, `privado.minutos_uteis_entre` e `privado.aplicar_evento_relogio` rodam por gatilho em todo evento de estado e gravam `prazo_em` e o próximo marco. `privado.avaliar_slas` roda a cada minuto pelo `pg_cron` e também no tique; só compara horários. Uma porta em TypeScript das mesmas funções serve aos testes unitários e à prévia na tela, provada contra o SQL pelas mesmas fixtures.
5. **Webhook de entrada:** grava o corpo bruto em `entregas_recebidas`, responde 202 e processa no `after()`; o tique processa sobras.
6. **Rotinas diárias que precisam de Node** são Schedules com `timezone: "America/Sao_Paulo"`; rotinas só de SQL ficam no `pg_cron`.
7. **Controle** em `execucoes_job`, com exclusão mútua por índice único parcial e vigia mútuo entre `pg_cron` e tique.
8. **Plano de saída do beta:** jobs são funções idempotentes independentes do agendador; se o Schedules mudar, o mesmo handler vira Cron Job do Pro com `CRON_SECRET` ou é chamado pelo `pg_cron` com `pg_net`.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Vercel Queues como fila de saída | Ao menos uma vez, novas tentativas prontas | Beta; `send()` fica fora da transação do banco, então ainda exigiria outbox; retenção máxima de 7 dias contra 30 dias de dead-letter (RN-598); estado fora do banco, longe do painel do administrador | Acrescenta peça sem tirar nenhuma |
| Vercel Workflow para timers de SLA e entregas | GA, passos duráveis, `sleep` | Um timer por relógio, recriado a cada pausa, reclassificação ou feriado; cobra por evento; estado fora do banco; modelo novo para cada instalação | Recálculo de SLA vira cancelamento e recriação em massa |
| `pgmq` | Fila no próprio Postgres, janela de visibilidade | Disponibilidade por plano a verificar; duplica `fila_envios` e `entregas_webhook`, que já têm as colunas de negócio (destino, tentativas, estado) | `skip locked` nas tabelas existentes dá a mesma garantia |
| Só `pg_cron` com `pg_net` chamando a Vercel | Minuto também no Hobby | Segredo de chamada e URL dentro do banco de cada instalação; `pg_net` em beta e com respostas guardadas em tabela não registrada | Fica como plano de saída, não como padrão |
| Cron Jobs da Vercel (legado) | Estável | Uma vez por dia no Hobby; rota pública com `CRON_SECRET` | Schedules com alvo `function` é privado e substitui Cron Jobs |
| Processar webhook de entrada de forma síncrona | Menos peças | Não garante 202 em 300 ms numa tempestade de 600 alertas por minuto; falha de banco vira reenvio da origem | Volume de pico decide |

## Consequências

- **Melhora:** relógio de SLA correto mesmo com a Vercel parada; notificação P1 em segundos; nenhuma notificação de mudança que não aconteceu (transação desfeita não gera evento); estado de toda fila visível no painel; nenhum segredo de agendamento para guardar ou girar.
- **Custa:** cerca de 43.200 invocações por mês do tique no Pro (coberto pelo crédito, `limites-e-custos.md` 4.1); duas implementações do cálculo de horas úteis mantidas em paridade por fixtures; colunas e tabelas novas no esquema (SD-140); latência de até 30 minutos para marcos de SLA no Hobby, aceita só em desenvolvimento.
- **Passa a ser obrigatório:** todo job idempotente com teste de duas execuções seguidas; nenhum envio dentro de transação; `execucoes_job` gravada por toda etapa; Schedules com nome estável (renomear apaga o histórico); revisão desta ADR quando o Vercel Schedules sair do beta e quando a Fase 2 trouxer automações (P-010).
