# 0011. A auditoria é append-only, particionada por ano e expurgada só pela retenção

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | US-011, RNF de auditoria, `05-dados/esquema-sql-inicial.sql`, `05-dados/retencao-e-lgpd.md` |

## Contexto

Nível N3 e LGPD exigem provar quem alterou o quê. A trilha não pode ser editada nem por quem administra o sistema.

## Decisão

Tabela `auditoria` particionada por ano, preenchida por gatilho em todas as tabelas de negócio e de configuração. Gatilho bloqueia UPDATE e DELETE; nenhuma política RLS permite escrita direta. A retenção (padrão 5 anos, P-027) é aplicada pelo DROP da partição anual, operação do dono do banco registrada no runbook.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Auditoria em log externo | Fora do alcance do banco | Custo e outra dependência por instalação | Fase 3, se pedido |
| Auditoria sem partição | Simples | Expurgo por DELETE contradiz a imutabilidade | Partição resolve |

## Consequências

- **Melhora:** trilha confiável e expurgo barato.
- **Custa:** o dono do banco ainda pode apagar partições (R-011).
- **Passa a ser obrigatório:** teste de que UPDATE e DELETE falham.
