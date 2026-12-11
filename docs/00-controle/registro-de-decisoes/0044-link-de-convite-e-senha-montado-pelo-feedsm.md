# 0044. Link de convite e de senha montado pelo FeedSM

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0019-*.md`, ADR 0037, ADR 0043, P-211, P-260 a P-263 |

## Contexto

O convite e o link de senha saíam pelo `/verify` do próprio Auth, que gasta o token num GET (varredores de e-mail) e não passava pelo portão de `/confirmar-acesso` (ADR 0043). A TELA-005 precisava de uma sessão de convite recente e conferida.

## Decisão

1. O tique monta o link do convite e o de senha a partir do `hashed_token` devolvido por `generateLink`, apontando para `<site>/confirmar-acesso`, sem passar pelo `/verify` do Auth.
2. `/confirmar-acesso` decide o destino pelo estado da conta (troca de senha pendente vai a `/aceitar-convite`), não pelo tipo do link.
3. `/aceitar-convite` exige conta de convite ou seed com troca pendente e `invite` recente no `amr` assinado; falha fechada.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Link padrão do Auth (`/verify`) | GET gasta o token e foge do portão da ADR 0043 |
| `inviteUserByEmail` | O e-mail não usa os modelos do FeedSM (P-211) |

## Consequências

- **Melhora:** todo link de e-mail passa pela mesma página "Continuar" e pela troca por POST.
- **Custa:** o método `invite` no `amr` não consta no `AMRMethods` do auth-js 2.120.0: se o Auth real gravar outro, ninguém aceita convite até a correção (PEND-212).
