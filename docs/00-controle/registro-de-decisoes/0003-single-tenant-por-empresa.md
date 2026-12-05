# 0003. Cada empresa tem uma instalação isolada, sem multi-tenancy no banco

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Product Owner (prompt mestre) |
| **Relacionada a** | D-022, R-007 |

## Contexto

Um ITSM guarda dados pessoais e de infraestrutura. Clientes médios pedem garantia de que seus dados não convivem com os de outra empresa, e cada cliente quer domínio, marca e, às vezes, conta de nuvem próprios.

## Decisão

Cada empresa tem conta ou projeto Vercel próprio, projeto Supabase próprio, domínio, segredos e dados isolados. O banco não tem `tenant_id`. O código é um só, distribuído a partir de um repositório-template, e toda diferença entre clientes é configuração (variáveis de ambiente e tabelas de configuração), nunca bifurcação de código.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Multi-tenant com `tenant_id` e RLS | Uma operação, custo menor por cliente | Um erro de política expõe dados entre empresas; clientes pedem isolamento | Risco incompatível com o N3 e com o pedido |
| Schema por empresa no mesmo banco | Isolamento lógico | Migrações por schema, limites de conexão compartilhados | Complexidade sem o isolamento físico |

## Consequências

- **Melhora:** isolamento físico; o pior vazamento possível fica restrito a uma empresa; cliente pode ser dono da própria conta.
- **Custa:** cada instalação tem custo fixo de plano; atualizações e migrações se repetem por instalação (R-007).
- **Passa a ser obrigatório:** script de provisionamento, inventário de versões, procedimento de atualização em várias instalações.
