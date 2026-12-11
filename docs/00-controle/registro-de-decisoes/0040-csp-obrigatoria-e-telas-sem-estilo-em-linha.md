# 0040. CSP obrigatória e telas sem estilo em linha

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-11 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | `specs/0015-telas-do-portal.md`, PEND-022, `11-design/handoff.md`, P-184, P-190 |

## Contexto

A CSP com nonce estava em modo relatório desde a spec 0001 (PEND-022), à espera das primeiras telas para provar que nenhuma quebra com a política. A spec 0015 trouxe as seis primeiras telas do portal.

## Decisão

1. O proxy manda a CSP obrigatória com nonce por requisição fora de `next dev`; em `next dev` ela fica em Report-Only.
2. Componentes não usam atributo `style`, `next/image`, `next/font` nem script em linha. Valores visuais vêm só do bloco `@theme` do handoff, copiado sem mudança em `app/globals.css`.
3. O tema escuro vem de um cookie lido pelo layout, sem script.
4. `app/error.tsx` e `app/not-found.tsx` na raiz substituem as páginas padrão do Next, que usam estilo em linha.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Manter Report-Only até o release | Nenhuma prova de que as telas funcionam sob a política |
| Liberar `style-src 'unsafe-inline'` | Abre injeção de CSS, que vaza dado por seletor |
| `next/font` | Escreve um `<style>` sem o nonce |

## Consequências

- **Melhora:** a política bloqueia desde a primeira tela; o e2e conta zero violações em toda página.
- **Custa:** logotipos como `<img>` com exceção de lint; fontes por `@font-face` em `public/fontes`; biblioteca nova que injete estilo em linha exige decisão nova. Os casos CT-T01, CT-T02 e CT-T06 e o e2e guardam a regra.
