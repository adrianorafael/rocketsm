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
