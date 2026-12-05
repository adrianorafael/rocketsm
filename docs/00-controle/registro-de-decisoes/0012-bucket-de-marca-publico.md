# 0012. Só o bucket `marca` tem leitura pública; todo outro arquivo fica em bucket privado

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-030, skill R7 (Storage privado), RF-336 |

## Contexto

A skill exige Storage privado. O portal público (D-010, P-007) é aberto a visitantes sem login e precisa mostrar logotipo e capa de cada portal. URL assinada exigiria sessão ou um endpoint que reemite links sem autenticação, o que é pior.

## Decisão

Um bucket `marca` com leitura pública, restrito a imagens de marca (PNG, JPEG, SVG sanitizado; logotipo até 512 KB, capa até 2 MB), escrita só pelo administrador. Nenhum dado pessoal nem anexo de registro pode ir para ele. Esta é uma exceção registrada à regra de Storage privado da skill, aprovada por estar limitada a conteúdo público por natureza.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Marca dentro do HTML como dado embutido | Sem bucket público | Páginas pesadas, sem cache | Pior desempenho |
| Rota pública que lê do bucket privado | Bucket privado | É um bucket público com passos a mais | Mesmo efeito com mais código |

## Consequências

- **Melhora:** portal público com marca e cache de CDN.
- **Custa:** uma exceção à skill a fiscalizar.
- **Passa a ser obrigatório:** validação de tipo e sanitização de SVG; teste de que anexos não aceitam o bucket `marca`.
