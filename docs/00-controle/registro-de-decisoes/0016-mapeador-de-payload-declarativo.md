# 0016. O mapeador de webhooks é declarativo: subconjunto de JSONPath e modelo de texto, sem código

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | `07-integracoes/entrada-api-webhooks-email.md`, P-009 |

## Contexto

Cada ferramenta de monitoramento envia um formato. Executar código do administrador no servidor seria uma porta para injeção.

## Decisão

Mapeamentos guardados em `mapeamentos_integracao` com caminhos em subconjunto de JSONPath (RFC 9535), modelo de texto com `{{ }}` e tabelas de conversão (por exemplo, severidade para impacto e urgência). Predefinições Alertmanager e Grafana no MVP; demais na fase 2. Tela de teste com payload colado, sem criar registro.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Linguagem de expressão ou JavaScript | Flexível | Superfície de ataque e de erro | Desnecessário para o caso |

## Consequências

- **Melhora:** sem execução de código; testável.
- **Custa:** casos muito exóticos exigem nova predefinição.
- **Passa a ser obrigatório:** testes do mapeador com payloads maliciosos.
