# 0018. Cada instalação é um espelho do repositório do produto, atualizado só por avanço rápido de tags

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | D-022, R-007, `08-processos/atualizacao-de-versoes-em-varias-instalacoes.md` |

## Contexto

Várias instalações precisam receber a mesma versão com segurança, e customização por código em uma delas tornaria a atualização impossível.

## Decisão

Repositório do produto como origem única. Cada instalação tem um projeto Vercel ligado a um espelho sem commits próprios, atualizado por `merge --ff-only` de tags SemVer. Diferenças entre clientes só por configuração. Ondas de atualização: demonstração, piloto, demais. Nenhuma instalação pula o release de migração do ciclo expandir, migrar, contrair; o contrair só vira estável quando todas passaram do migrar. Inventário de instalações num repositório de operação privado.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Todas as instalações ligadas ao mesmo repositório | Um lugar só | Um push implanta em todos os clientes ao mesmo tempo | Sem ondas |
| Fork por cliente com customização | Liberdade | Divergência permanente | Contraria D-022 |

## Consequências

- **Melhora:** atualização previsível e reversível por instalação.
- **Custa:** um espelho por cliente e um inventário a manter.
- **Passa a ser obrigatório:** inventário de versões e regra AT-13 e AT-15.
