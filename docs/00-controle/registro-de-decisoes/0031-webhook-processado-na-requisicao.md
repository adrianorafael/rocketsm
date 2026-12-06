# 0031. Webhook processado na própria requisição pelo papel de integração

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-06 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0006-api-e-webhooks-de-entrada.md` (desvios 1 e 2), ADR 0008, ADR 0016, ADR 0020, REV-008, REV-016 |

## Contexto

A prova da origem de integração só vale dentro da transação que a autenticou (REV-008), e o token da origem não é guardado em claro. Um job assíncrono depois da requisição não teria como provar a origem de novo. O papel `feedsm_integracao` também não lê o hash guardado da chave.

## Decisão

1. O webhook é processado durante a requisição, em três transações que se autenticam de novo: a entrega é gravada (1), processada (2) e, se falhar, marcada com erro (3). A resposta continua 202 com `id_entrega`, para até 500 alertas por entrega.
2. A chave de API é conferida no banco, comparando o SHA-256 da chave enviada com o guardado. Como o hash nunca sai do banco, a medição de tempo não revela nada útil sobre uma chave de 238 bits; a comparação em tempo constante no servidor continua valendo para `CRON_SECRET`.
3. Origem de webhook nasce sempre com `incidentes:escrever` e solicitante padrão obrigatório. Os escopos `notas_privadas:*` não podem ser concedidos pelo produto até haver um fluxo de aprovação próprio (PEND-033).

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Gravar e processar depois pelo tique | A origem não pode ser provada fora da transação que a autenticou |
| Guardar o token em claro ou cifrado para revalidar | Aumenta a superfície de vazamento; contraria REV-008 |

## Consequências

- **Melhora:** a origem é provada em toda gravação; nenhuma credencial em claro.
- **Custa:** o remetente espera o processamento; uma entrega pode ficar presa em `processando` e precisa de limpeza.
