# 0037. Adaptador do Auth Admin e do Storage só no tique; perfil segue o Auth por gatilho

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0012-contas-no-auth-repasse-e-importacao.md`, ADR 0030, ADR 0033, ADR 0036, P-100 a P-103 |

## Contexto

A ADR 0036 deixou as chamadas ao Auth Admin para a etapa `contas` do tique, mas sem adaptador: convites, banimentos e anonimizações esperavam na fila. A troca de e-mail mexe em `auth.users`, que o banco do FeedSM não controla, e o perfil precisa refletir o endereço confirmado, não o pedido.

## Decisão

1. `lib/supabase/admin.ts` implementa `PortaContasExterna` e `PortaLgpdExterna` com a secret key de `lib/env.ts` e só é montado em `lib/casos-de-uso/jobs/dependencias.ts`. Nenhuma requisição de pessoa o importa: ela grava o pedido na fila.
2. A troca de e-mail usa o link `email_change_new` gerado pelo Auth e mandado pelo provedor de e-mail da instalação; a chave de idempotência é o hash do link.
3. O perfil segue o Auth por um gatilho em `auth.users` que copia o endereço confirmado.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Chamar o Auth Admin na Server Action | Leva a secret key ao caminho da requisição (ADR 0036) |
| Trocar o e-mail direto por `updateUserById` | Troca sem prova de posse do endereço novo |
| Atualizar o perfil na própria ação | O perfil mostraria um endereço ainda não confirmado |

## Consequências

- **Melhora:** a secret key continua só nos jobs; o perfil nunca diverge do Auth.
- **Custa:** o gatilho em `auth.users` e a troca segura de e-mail do projeto hospedado ficam a verificar (PEND-060); sem provedor de e-mail, a troca vira `falhou` depois de cinco tentativas.
