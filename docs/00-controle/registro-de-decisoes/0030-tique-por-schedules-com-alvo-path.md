# 0030. Tique pelo Vercel Schedules com alvo path e CRON_SECRET

| | |
| --- | --- |
| **Status** | Aceita (substitui o item 2 da ADR 0020) |
| **Data** | 2026-12-06 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0005-sla-filas-e-jobs.md`, ADR 0020, SD-060, SD-066, SD-101, CTRL-009 |

## Contexto

A ADR 0020 previa o tique chamado pelo Vercel Schedules com alvo `function`, sem rota HTTP pública. A documentação consultada na spec 0005 indica que o alvo `function` não recebe cabeçalho de autorização, e não foi possível confirmar sem deploy que uma rota do App Router chamada por esse gatilho fica privada. Se ficasse pública, estaria sem autenticação.

## Decisão

O schedule `tique` usa alvo `path` para `POST /api/interno/tique`, a cada minuto no plano Pro. A rota confere `Authorization: Bearer <CRON_SECRET>` com comparação em tempo constante sobre SHA-256 e responde 401 a tudo quando a variável não está configurada (falha fechada). O cabeçalho `ce-id` é a chave de idempotência de cada execução. `CRON_SECRET` é obrigatória em Production.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Alvo `function` sem segredo | Privacidade da rota não confirmada sem deploy |
| Só `pg_cron` para tudo | O despacho de e-mail e chat precisa rodar no app, com o provedor e os segredos de integração |

## Consequências

- **Melhora:** a rota exige segredo e falha fechada; a execução é idempotente.
- **Custa:** um segredo a cadastrar e rodar por ambiente (PEND-028); a rota é pública e precisa de limite de taxa (PEND-029). Para migrar ao alvo `function` depois de confirmado, basta trocar `path` por `function`, manter o nome `tique` e retirar o segredo.
