# 0024. A busca usa Postgres full text com configuração `portuguese` sem acento, colunas geradas, índices GIN e funções `security invoker` que respeitam a RLS

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | P-018, RNF-004, RNF-039, RF-420 a RF-439, ADR 0006, `10-system-design/filas-jobs-e-sla.md` (SD-133 a SD-136), `05-dados/esquema-sql-inicial.sql` (colunas `busca`) |

## Contexto

A busca global e a busca do portal precisam responder em até 1 s no p95 com 200 mil registros e 1 milhão de notas (RNF-004), respeitar a RLS e nunca devolver nota privada a quem não é atendente (ADR 0006). O esquema inicial já tem colunas geradas `busca` com `to_tsvector('portuguese', ...)` e índices GIN em `tarefas`, `notas_publicas`, `notas_privadas` e `artigos`. Pessoas digitam sem acento ("solicitacao", "nao imprime"), e o dicionário `portuguese` sozinho não casa "solicitacao" com "solicitação". A função `unaccent()` não é imutável e não pode entrar direto numa coluna gerada.

## Decisão

1. Extensão `unaccent` (schema `extensions`) e configuração de busca `public.feedsm_portugues`, cópia de `portuguese` com `unaccent` antes de `portuguese_stem` nos tipos `word`, `hword` e `hword_part`. Colunas geradas passam a usar `to_tsvector('public.feedsm_portugues'::regconfig, ...)`, com pesos A (número e título), B (descrição) e C (corpo de nota). Disponibilidade da extensão e aceitação da expressão na coluna gerada **a conferir** na primeira migração (https://www.postgresql.org/docs/current/unaccent.html, https://supabase.com/docs/guides/database/extensions).
2. Consulta com `websearch_to_tsquery('public.feedsm_portugues', termo)`, que aceita a entrada crua sem erro de sintaxe; ranking por `ts_rank_cd`; até 20 resultados por tipo.
3. Número de registro completo digitado vai por igualdade no índice de `numero`, antes do full text.
4. Funções `public.buscar_registros` e `public.buscar_artigos` com `security invoker`, chamadas por `.rpc()` com o JWT da pessoa: a RLS de cada tabela filtra. A consulta a `notas_privadas` é separada e só acontece quando `privado.eh_atendente()` é verdadeiro. `ts_headline` só sobre campos que a pessoa já pode ler.
5. Sem motor externo (P-018), sem `pg_trgm` no MVP. Busca por prefixo e tolerância a erro de digitação ficam para a Fase 2, se o piloto pedir.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Motor externo (Algolia, Meilisearch, Typesense) | Relevância, tolerância a erro | Cópia dos dados fora do banco, sem RLS; sincronização; mais um provedor por instalação; risco de vazar nota privada (R-001) | P-018 e ADR 0006 |
| `portuguese` sem `unaccent` (esquema atual) | Já escrito | Busca sem acento falha para o solicitante comum | Atrito no portal, que é o diferencial (D-010) |
| `pg_trgm` com `ILIKE` | Prefixo e erro de digitação | Índice maior, sem radical; ranking pior para texto longo | Pode complementar na Fase 2 |
| Uma visão única com notas públicas e privadas | Uma consulta | Um filtro esquecido vaza nota privada | Contraria a ADR 0006 |
| Coluna `tsvector` mantida por gatilho com `unaccent` | Contorna a imutabilidade | Gatilho a mais por tabela, risco de divergência | Configuração de busca resolve na coluna gerada |

## Consequências

- **Melhora:** busca com e sem acento no mesmo índice; RLS aplicada sem código de filtro na aplicação; nenhuma cópia de dado fora do banco.
- **Custa:** troca da expressão das colunas geradas no esquema inicial (sem custo agora, porque não há produção; depois, só por expandir e contrair com coluna nova); a anonimização (RNF-048) precisa regravar as colunas de origem para o índice deixar de conter o nome.
- **Passa a ser obrigatório:** teste de isolamento da busca (solicitante nunca recebe trecho de nota privada); cenário de carga C3 (`estrategia-de-testes.md` SD-169); `EXPLAIN ANALYZE` das consultas de busca na revisão (RNF-096).
