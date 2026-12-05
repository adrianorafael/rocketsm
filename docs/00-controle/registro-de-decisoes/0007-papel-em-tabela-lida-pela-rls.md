# 0007. O papel de cada pessoa mora numa tabela lida pela RLS; o claim no token serve só à interface

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-013, `06-acessos-e-administracao/autenticacao-e-papeis.md`, `05-dados/politicas-rls.md` |

## Contexto

A skill sugere papel em `app_metadata`. Um token emitido antes de uma mudança de papel continua valendo até expirar, e o FeedSM precisa revogar acesso na hora (desligamento de funcionário, saída de grupo sensível).

## Decisão

Papéis em `papeis_usuario` e participação em grupos em `membros_grupo`. As funções auxiliares de RLS (`security definer`, `stable`, `search_path` fixo) consultam essas tabelas. Um Custom Access Token Hook copia os papéis para o token só para a interface decidir o que mostrar; nenhuma decisão de acesso no servidor ou no banco confia no claim.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Papel só no `app_metadata` | Sem consulta extra | Revogação só quando o token expira | Atraso inaceitável em desligamento |
| Papel só na tabela, sem claim | Uma fonte | Interface consulta o banco para montar o menu | Custo pequeno, mas o claim ajuda a interface |

## Consequências

- **Melhora:** revogação imediata; a RLS não depende do token.
- **Custa:** uma consulta indexada por verificação, mitigada por funções `stable`.
- **Passa a ser obrigatório:** o hook ligado em toda instalação (risco R-010, item do go-live).
