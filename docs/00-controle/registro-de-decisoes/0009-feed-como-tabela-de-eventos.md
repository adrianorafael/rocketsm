# 0009. O feed pessoal é uma tabela de eventos de atividade com visibilidade explícita

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | D-011, `05-dados/modelo-de-dados.md`, `03-regras-de-negocio/regras-gerais.md` |

## Contexto

O feed mostra atualizações dos registros em que a pessoa está envolvida. Montá-lo na hora, juntando notas, mudanças de estado e aprovações de todos os registros visíveis, é caro e arrisca misturar visibilidades.

## Decisão

Tabela `eventos_atividade` gravada na mesma transação da mudança, com tipo de evento, registro, ator, resumo e visibilidade (`publica` ou `interna`). O feed do solicitante só lê eventos públicos dos registros de que é solicitante, beneficiário, aprovador ou pessoa em cópia; o resumo de evento público nunca contém texto de nota privada. O feed exibe 90 dias e os eventos ficam 2 anos (P-027).

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Visão derivada na hora | Sem duplicação | Consulta pesada e RLS combinada difícil | Desempenho e risco |
| Feed só no cliente via Realtime | Simples | Sem histórico | O feed precisa de histórico |

## Consequências

- **Melhora:** leitura rápida e indexada; visibilidade decidida na gravação e conferida na leitura.
- **Custa:** uma escrita a mais por evento.
- **Passa a ser obrigatório:** teste de que nenhum evento interno aparece no feed do solicitante.
