# 0015. Atualizações em tempo real usam sinais de Broadcast em tópicos privados, sem postgres_changes

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | `05-dados/politicas-rls.md`, RF de kanban e feed |

## Contexto

Kanban e feed precisam refletir mudanças em segundos. Postgres Changes avalia a RLS por assinante e por mudança, o que pesa no porte de referência, e envia a linha alterada.

## Decisão

O servidor publica um sinal curto (tipo, id, versão) num tópico privado por grupo ou por pessoa, autorizado por política RLS do Realtime. O cliente, ao receber o sinal, busca os dados pela API normal, que passa pela RLS. Nenhum conteúdo de registro trafega pelo Realtime.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Postgres Changes | Menos código | Custo por assinante e linha inteira no canal | Desempenho e exposição |

## Consequências

- **Melhora:** nenhum dado sensível no canal; custo previsível.
- **Custa:** uma busca a mais por sinal.
- **Passa a ser obrigatório:** política RLS nos tópicos e teste de assinatura não autorizada.
