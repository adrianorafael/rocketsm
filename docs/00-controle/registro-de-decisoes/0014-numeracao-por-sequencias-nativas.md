# 0014. A numeração legível usa sequências nativas do Postgres e aceita números pulados

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-005, US-012 |

## Contexto

Números como INC0004512 precisam ser únicos sob concorrência. Garantir ausência de lacunas exige trava de tabela e serializa as criações.

## Decisão

Uma sequência por tipo (`privado.seq_inc`, `privado.seq_ritm` e as demais), consumida por função na criação. Uma transação desfeita ou um lote de demonstração removido deixa lacunas, aceitas.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Contador em tabela com trava | Sem lacunas | Gargalo e risco de bloqueio | Lacuna não tem valor de negócio aqui |

## Consequências

- **Melhora:** criação concorrente sem bloqueio.
- **Custa:** números pulados podem gerar perguntas; documentado.
- **Passa a ser obrigatório:** teste de unicidade sob concorrência.
