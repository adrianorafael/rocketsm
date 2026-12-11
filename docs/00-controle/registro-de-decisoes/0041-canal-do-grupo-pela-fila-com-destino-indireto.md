# 0041. Canal do grupo pela fila de saída com destino indireto

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0016-canal-do-teams-recifragem-e-avisos-de-conta.md`, ADR 0023, ADR 0038, ADR 0039, P-200 a P-213 |

## Contexto

O canal do Teams de um grupo (spec 0013) guarda a URL cifrada. O despacho precisava mandar eventos a esse canal sem expor a URL na fila, respeitar o limite do Teams (RN-594) e a mesma proteção contra SSRF dos webhooks de saída. Os avisos de conta precisavam sair pelos modelos editáveis (spec 0014).

## Decisão

1. A linha da fila guarda o destino indireto `grupo:<id>`, sem destinatário nem URL. `privado.destinos_de_canal` decide quem recebe; nota privada, grupo inativo e lote de demonstração nunca saem.
2. A URL só é decifrada no envio (`privado.canal_teams_para_envio`), com conferência de DNS e IP fixado (ADR 0039).
3. O limite de 3 por segundo por URL usa `lib/dados/limite.ts` com chave no SHA-256 da URL.
4. A guarda da fila (`trg_fila_envios_conferir_canal`) vale também para o dono do banco (Prova 18).
5. Avisos são montados no banco, com duas portas provadas por `tests/fixtures/canais-casos.json`.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Gravar a URL decifrada na fila | O segredo ficaria em claro no banco |
| Limite em memória | Não vale entre instâncias; o projeto só limita pelo Postgres |
| Montar o aviso só em TypeScript | O banco não poderia conferir variáveis permitidas por destinatário |

## Consequências

- **Melhora:** o segredo do canal nunca fica em claro fora do envio; o canal herda a proteção da ADR 0039.
- **Custa:** a espera pelo limite usa tempo do tique (PEND-141); `avisar_pessoas` passou a mandar e-mail a todo chamador, sem o limite da RN-463 (PEND-142).
