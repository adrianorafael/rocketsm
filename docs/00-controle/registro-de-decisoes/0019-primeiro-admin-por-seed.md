# 0019. O primeiro administrador nasce pelo seed com convite por e-mail, sem rota de cadastro

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-026, `06-acessos-e-administracao/bootstrap-do-primeiro-admin.md` |

## Contexto

Uma instalação nova não tem nenhum usuário. Uma rota de cadastro aberta, mesmo temporária, é um risco clássico.

## Decisão

O operador roda o seed com o e-mail do primeiro administrador; o seed cria o convite e grava `bootstrap_concluido_em`. Depois disso o seed recusa criar outro administrador. Recuperação de acesso é um procedimento de emergência confirmado e auditado.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Tela de bootstrap no primeiro acesso | Sem terminal | Quem chegar primeiro vira administrador | Inaceitável |

## Consequências

- **Melhora:** nenhuma superfície pública de criação de administrador.
- **Custa:** passo manual do operador no provisionamento.
- **Passa a ser obrigatório:** teste de que o seed recusa o segundo bootstrap.
