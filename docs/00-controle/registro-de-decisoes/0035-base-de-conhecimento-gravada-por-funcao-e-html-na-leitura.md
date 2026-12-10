# 0035. Base de conhecimento gravada só por função e HTML montado na leitura

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-10 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0010-base-de-conhecimento.md`, ADR 0029, ADR 0032, ADR 0034, P-070 a P-073 |

## Contexto

O artigo tem trava de edição, próxima versão, três visibilidades (`interno`, `portal`, `publico`), portais, erro conhecido ligado a um PRB e um slug que não pode mudar depois de publicado. Quem pode cada ato depende do grupo da categoria, do coordenador e do PRB. Grants de coluna e políticas de RLS não expressam essas regras sem abrir caminhos pela Data API. O corpo vai para portais lidos sem login, então nenhum HTML gravado pode chegar cru à página (R6).

## Decisão

1. A sessão não tem insert nem update nas tabelas da base de conhecimento. Toda gravação passa por funções `security definer` que conferem `auth.uid()`, conta ativa, MFA, papel e grupo antes do efeito, no molde das ADR 0029 e 0034.
2. O corpo é guardado como Markdown, em texto. O HTML é montado no servidor, na leitura, por `lib/dominio/conhecimento/markdown.ts`: todo caractere especial é escapado antes de qualquer marcação, nenhum HTML gravado vale e link só aceita `https:`, `http:` e `mailto:`.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Insert e update da sessão sob RLS | As regras de trava, versão, visibilidade e slug ficariam espalhadas em gatilhos e políticas, com a Data API como atalho |
| Guardar HTML sanitizado na gravação | Um sanitizador com falha deixa o HTML ruim gravado para sempre; montar na leitura corrige tudo com um deploy |
| Biblioteca de Markdown com sanitizador de terceiros | Superfície maior que o subconjunto do RF-K19; fica para avaliar se o subconjunto não bastar |

## Consequências

- **Melhora:** um só caminho de escrita, provado pela Prova 12 do ensaio. O HTML do portal nunca vem do banco.
- **Custa:** cada ato novo da base precisa de uma função nova. O Markdown aceito é só o subconjunto do RF-K19, e montar o HTML em cada leitura gasta CPU (cache a decidir com as telas).
