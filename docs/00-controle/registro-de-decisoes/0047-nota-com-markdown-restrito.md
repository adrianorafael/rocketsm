# 0047. Nota com Markdown restrito

| | |
| --- | --- |
| **Status** | Proposta |
| **Data** | 2026-12-22 |
| **Quem decidiu** | Desenvolvedor da leva A2 da spec 0024, integrada pelo orquestrador na 0.30.0; aprovação pendente do revisor humano (R-004) |
| **Relacionada a** | ADR 0035, `specs/0024-resto-das-telas-do-incidente.md` (RF-IN12 a RF-IN15, condições C10 a C15, seção 16.7), RF-182, RN-360 |

## Contexto

A nota era texto puro. Quem atende precisa de negrito, listas, link e código (RF-182, RN-360), sem abrir caminho para HTML de terceiros, sem editor novo no navegador (a CSP proíbe estilo em linha e `eval`) e sem mudar o que o código anterior grava e lê (R10).

## Decisão

1. O corpo continua texto, em Markdown restrito. Uma coluna `formato` (`texto` por padrão, `markdown_nota`) diz como ler.
2. O HTML sai só na leitura, por `renderizarNota`, com o mesmo escape e a mesma regra de link do artigo. Título, imagem, citação, tabela e HTML saem como texto.
3. A sessão não muda o formato pela Data API; editar e excluir são RPCs que conferem autor e janela.
4. A barreira de saída de nota privada compara também o texto sem as marcas.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Gravar HTML saneado | O saneamento vira parte da segurança de todo leitor e do histórico |
| Editor visual de terceiros | Dependência nova, estilo em linha e superfície maior |
| Formatar também as notas antigas | Mudaria o que já foi escrito |

## Consequências e trade-off

Ganha-se formatação sem HTML gravado e sem dependência nova, ao custo de todo lugar que mostra nota precisar saber o formato; onde não sabe, aparecem as marcas cruas (PEND-513). Marca nova exige mudar o renderizador e `privado.sem_marcas_de_nota` juntos.
