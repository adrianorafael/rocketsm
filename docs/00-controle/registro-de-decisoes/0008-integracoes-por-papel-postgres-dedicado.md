# 0008. Rotas de integração acessam o banco por um papel Postgres dedicado sob RLS, nunca pela secret key

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-021, `07-integracoes/entrada-api-webhooks-email.md`, `05-dados/politicas-rls.md` |

## Contexto

Webhooks de entrada e a API REST não têm usuário do Supabase Auth. Usar a secret key ignora a RLS e transforma um bug no mapeador em acesso irrestrito.

## Decisão

Papel `feedsm_integracao`, sem `BYPASSRLS`, usado pelas rotas de integração com uma URL de conexão própria. A rota valida a chave ou o token, abre transação e grava `set_config('feedsm.origem_id', ..., true)`. As políticas RLS do papel limitam a escrita aos grupos alcançados pela origem e a leitura ao que o escopo permite. O funcionamento com o pooler em modo transação será provado na Fase 2.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Secret key nas rotas de integração | Simples | Ignora RLS | Um erro vira acesso total |
| Usuário técnico no Supabase Auth por origem | Usa a RLS existente | Senhas e sessões para máquinas, rotação difícil | Mistura pessoas e máquinas |

## Consequências

- **Melhora:** menor privilégio por origem; a RLS também protege as integrações.
- **Custa:** uma variável de ambiente e um papel a mais por instalação; prova de conceito com o pooler.
- **Passa a ser obrigatório:** testes de RLS do papel de integração (sem escopo, escopo de outra origem).
