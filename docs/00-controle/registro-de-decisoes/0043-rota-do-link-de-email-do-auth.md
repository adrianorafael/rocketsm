# 0043. Rota do link de e-mail do Auth

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0018-telas-de-entrada-e-segunda-leva-do-portal.md`, spec 0003, P-240 a P-244 |

## Contexto

A spec 0003 previa `/api/autenticacao/confirmar`, e o link de recuperação de acesso ainda não abria sessão. As telas de entrada (spec 0018) precisavam de um destino para o link do e-mail.

## Decisão

1. O Route Handler GET `/confirmar-acesso`, no grupo `app/(acesso)/`, aceita `?code=` (PKCE do `@supabase/ssr`, `exchangeCodeForSession`) e `?token_hash=...&type=recovery` (`verifyOtp`).
2. Com sucesso, segue para `/redefinir-senha`; qualquer falha vai para `/recuperar-acesso?link=invalido`, com o motivo só no log (`autenticacao.link_recusado`).
3. A recuperação pede o link com `redirectTo` igual a `<site>/confirmar-acesso`.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| `/api/autenticacao/confirmar` | Rota fora do grupo das telas de entrada e nome menos claro (R15) |
| Só `?code=` | Modelos de e-mail com `token_hash` não funcionariam |

## Consequências

- **Melhora:** o link de recuperação abre sessão no servidor, sem expor motivo de falha.
- **Custa:** o provisionamento precisa pôr `<site>/confirmar-acesso` nas Redirect URLs; com `token_hash`, o modelo do e-mail fica `{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=recovery`. Comportamento real a verificar num projeto (PEND-192).

## Emenda (versão 0.17.2, revisão da spec 0018)

- `/confirmar-acesso` é uma página: o GET só desenha "Continuar" sem tocar no token (varredores de link não o gastam), e a troca roda numa Server Action (POST, com a conferência de Origin do Next). O `route.ts` saiu; a URL não mudou.
- O ramo `?code=` só aceita o fluxo de recuperação; `redirectType` serve só de indício (fora do tipo público, a verificar).
- A barreira que decide, no link e na redefinição da senha, é `recovery` recente (15 minutos, 60 s de tolerância) no claim `amr` assinado (P-247, P-249). Se o Auth real gravar outro método, a recuperação falha fechada com 403 (PEND-201).
- O modelo de e-mail com `token_hash` é o recomendado, condicionado à PEND-201 (PEND-203).
