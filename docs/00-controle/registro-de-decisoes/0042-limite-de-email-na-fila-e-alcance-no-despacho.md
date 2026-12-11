# 0042. Limite de e-mail na fila e alcance da regra no despacho

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0017-limite-de-email-regras-e-entregas.md`, ADR 0039, ADR 0041, P-220 a P-229 |

## Contexto

A RN-463 limita a 20 e-mails por hora por pessoa e a RN-471 pede condições nas regras de notificação. Desde a spec 0016, `privado.avisar_pessoas` também enfileira e-mail (PEND-142). Todo e-mail do FeedSM passa por `public.fila_envios`.

## Decisão

1. O limite mora num gatilho `before insert` de `fila_envios` (`trg_fila_envios_vigiar_limite_de_email`), por endereço e por hora cheia UTC, com trava por endereço, valendo também para o dono do banco (Prova 19).
2. `retida` e `resumida` são estados da fila. O 21º e-mail da hora fica retido; a etapa `resumos_email` do tique junta os retidos num resumo por hora, com `id_evento` determinístico.
3. Aprovações, incidente grave, o resumo e o teste não contam nem são retidos (`privado.email_conta_no_limite`).
4. O alcance da regra (prioridade, grupo, serviço, item; E entre chaves, OU na lista) é aplicado em `privado.reservar_eventos`, com duas portas provadas por `tests/fixtures/regras-casos.json` e um gatilho de guarda (Prova 20).
5. As leituras novas são RPCs próprias, sem mudar `regra_em_json` nem o esquema do webhook (R10).

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Limite no envio em TypeScript | Cada chamador da fila teria de lembrar; o banco não garantiria a regra |
| Janela móvel de 60 minutos | Resumo sem fronteira clara e contagem mais cara sob trava |
| Descartar o excedente | Perde informação; a RN-463 pede o resumo |

## Consequências

- **Melhora:** nenhuma origem de e-mail escapa do limite; o resumo garante que nada se perde.
- **Custa:** na virada da hora podem sair até 40 e-mails ao mesmo endereço (P-220); a trava serializa inserções do mesmo endereço; gatilho novo em `fila_envios` precisa respeitar a ordem alfabética; o texto do resumo é fixo (PEND-172).

## Emenda (versão 0.16.1, revisão R0017)

- A trava por endereço é tentada por até 1 s, uma vez por transação, sem esperar além disso (sem deadlock, R0017-03). Sem ela, ou fora de READ COMMITTED, a linha fica retida como `limite_trava_ocupada` e o tique decide de novo (P-231).
- O reenvio de e-mail confere de novo o destinatário, move `criado_em` para agora e conta como envio novo (P-232).
- O limite de 5 testes por hora é conferido dentro das RPCs (P-233). O aviso de segurança da conta e a "Nova aprovação" do repasse ficam fora do limite (P-230).
- O canal só fica "com problema" por falha atribuível ao endereço (P-234).
