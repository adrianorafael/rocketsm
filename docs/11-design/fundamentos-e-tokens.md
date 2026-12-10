# Fundamentos e tokens do FeedSM

Este documento lista todas as variáveis do arquivo Figma [FeedSM: Design System e Telas](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K) (página `02 Fundamentos`), com o valor em cada modo, o nome proposto para o tema do Tailwind 4 e as razões de contraste calculadas.

Data de referência: 05/12/2026. Etapa 3A.

## 1. Como os tokens se organizam

São 9 coleções de variáveis e 212 variáveis no total.

| Coleção | Variáveis | Modos | Conteúdo |
|---|---|---|---|
| `primitivos` | 65 | valor | Rampas de cor. Matéria-prima, nunca usada direto na interface. |
| `cor` | 59 | claro, escuro | Cores semânticas. Cada uma aponta para um primitivo em cada modo. |
| `espaco` | 13 | valor | Espaçamentos em grade de 8 (com passos finos de 2, 4, 12 e 20). |
| `raio` | 7 | valor | Raios de canto. |
| `tipo` | 23 | valor | Famílias, tamanhos, alturas de linha e pesos. |
| `elevacao` | 6 | valor | Deslocamento e desfoque das três sombras. |
| `densidade` | 10 | confortavel, compacta | Alturas, paddings e texto que mudam com a densidade. |
| `layout` | 22 | valor | Breakpoints, larguras máximas, alvos mínimos e, desde a 3B-4a, larguras de coluna, navegação, modal, kanban e a largura mínima da mensagem da `FaixaAviso`; na 3B-4d, a coluna lateral compacta e duas larguras de diálogo (seção 11). |
| `movimento` | 7 | valor | Durações e curvas. |

Regras de uso:

1. Componente e tela usam só tokens semânticos (`cor`, `densidade`, `espaco`, `raio`, `tipo`). Primitivo aparece apenas como origem de um semântico.
2. Os nomes no Figma usam barra (`superficie/base`). No código, a barra vira hífen e o nome ganha o prefixo do namespace do Tailwind 4 (`--color-superficie-base`), o que gera as classes utilitárias (`bg-superficie-base`, `text-texto-primario`, `border-borda-padrao`).
3. Cada variável do Figma tem a sintaxe de código WEB preenchida com a variável CSS correspondente, para o modo Dev mostrar o nome certo.
4. Nomes em português, sem acento, iguais no Figma e no código.

## 2. Proposta de tema para o Tailwind 4

A proposta abaixo é o ponto de partida da Fase 4 e deve ser confirmada na implementação. Os namespaces `--color-*`, `--font-*`, `--text-*`, `--font-weight-*`, `--breakpoint-*`, `--spacing`, `--radius-*`, `--shadow-*` e `--ease-*` foram conferidos na documentação do Tailwind 4 (tailwindcss.com/docs/theme, consulta em 05/12/2026). Na etapa 3B-4b, o código do `tailwindcss` 4.3.5 instalado em `node_modules` mostrou que a classe `duration-*` lê o namespace `--transition-duration-*`; as durações passam a esse namespace e a sintaxe de código das quatro variáveis no Figma foi trocada para `var(--transition-duration-<nome>)`. O bloco completo, gerado das variáveis do arquivo, está em `handoff.md`.

```css
@import "tailwindcss";

/* 1. Primitivos e valores por modo: variáveis CSS comuns, fora do tema. */
:root {
  --prim-neutro-50: #F7F8FA;            /* ... todas as rampas da seção 3 */
  --superficie-base: var(--prim-neutro-50);
  --densidade-controle-altura: 2.75rem; /* 44 px */
}
[data-tema="escuro"] {
  --superficie-base: var(--prim-neutro-950);
}
[data-densidade="compacta"] {
  --densidade-controle-altura: 2rem;    /* 32 px */
}

/* 2. Tema: liga as classes utilitárias aos valores acima. */
@theme inline {
  --color-superficie-base: var(--superficie-base);
}
@theme {
  --font-interface: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;
  --text-sm: 0.875rem;
  --text-sm--line-height: 1.25rem;
  --radius-m: 0.375rem;
  --breakpoint-sm: initial;             /* 640 px não é usado */
  --ease-padrao: cubic-bezier(0.2, 0, 0, 1);
  --transition-duration-rapida: 150ms;  /* classe duration-rapida */
}
```

Pontos a confirmar na Fase 4: a forma exata de trocar o modo escuro (atributo `data-tema`, classe ou `prefers-color-scheme` com preferência salva) e o uso de `@theme inline` para cores que apontam para variáveis.

## 3. Cores primitivas (coleção `primitivos`)

Um só modo. No código, propostas como `--prim-<familia>-<passo>`, fora do tema, para não gerar classes utilitárias de primitivo. A sintaxe de código no Figma segue o mesmo nome, por exemplo `var(--prim-neutro-50)`.


### neutro

Texto, superfícies e bordas.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `neutro/0` | `#FFFFFF` | `--prim-neutro-0` |
| `neutro/50` | `#F7F8FA` | `--prim-neutro-50` |
| `neutro/100` | `#EEF0F3` | `--prim-neutro-100` |
| `neutro/200` | `#DFE2E7` | `--prim-neutro-200` |
| `neutro/300` | `#C5CAD3` | `--prim-neutro-300` |
| `neutro/400` | `#9AA1AE` | `--prim-neutro-400` |
| `neutro/500` | `#5F6775` | `--prim-neutro-500` |
| `neutro/600` | `#4A5260` | `--prim-neutro-600` |
| `neutro/700` | `#3D4450` | `--prim-neutro-700` |
| `neutro/800` | `#272C36` | `--prim-neutro-800` |
| `neutro/900` | `#181C24` | `--prim-neutro-900` |
| `neutro/950` | `#0F1218` | `--prim-neutro-950` |

### tinta

Marca, navegação do atendimento, ação primária no modo claro.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `tinta/50` | `#F3F5F9` | `--prim-tinta-50` |
| `tinta/100` | `#E4E8F0` | `--prim-tinta-100` |
| `tinta/200` | `#C8D0DF` | `--prim-tinta-200` |
| `tinta/300` | `#A3AFC6` | `--prim-tinta-300` |
| `tinta/400` | `#7686A3` | `--prim-tinta-400` |
| `tinta/500` | `#566684` | `--prim-tinta-500` |
| `tinta/600` | `#3F4E6C` | `--prim-tinta-600` |
| `tinta/700` | `#2C3A57` | `--prim-tinta-700` |
| `tinta/800` | `#1E2B47` | `--prim-tinta-800` |
| `tinta/900` | `#15233F` | `--prim-tinta-900` |
| `tinta/950` | `#0D1730` | `--prim-tinta-950` |

### brasa

Acento da marca: ponto do símbolo e marcador de novidade.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `brasa/100` | `#FDE6DD` | `--prim-brasa-100` |
| `brasa/300` | `#F8A98C` | `--prim-brasa-300` |
| `brasa/500` | `#F0623A` | `--prim-brasa-500` |
| `brasa/600` | `#C9441B` | `--prim-brasa-600` |
| `brasa/700` | `#A23512` | `--prim-brasa-700` |
| `brasa/900` | `#4E1A09` | `--prim-brasa-900` |

### anil

Link, foco, seleção, informação, ação primária no modo escuro.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `anil/50` | `#EEF2FE` | `--prim-anil-50` |
| `anil/100` | `#DCE4FD` | `--prim-anil-100` |
| `anil/300` | `#9DB4FA` | `--prim-anil-300` |
| `anil/400` | `#7392F5` | `--prim-anil-400` |
| `anil/600` | `#2F55D4` | `--prim-anil-600` |
| `anil/700` | `#2443AE` | `--prim-anil-700` |
| `anil/800` | `#1D3688` | `--prim-anil-800` |
| `anil/900` | `#16224D` | `--prim-anil-900` |

### verde

Sucesso, SLA no prazo.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `verde/50` | `#E8F5EE` | `--prim-verde-50` |
| `verde/100` | `#CDEBD9` | `--prim-verde-100` |
| `verde/300` | `#6FC596` | `--prim-verde-300` |
| `verde/400` | `#3FA970` | `--prim-verde-400` |
| `verde/600` | `#1B7A4A` | `--prim-verde-600` |
| `verde/700` | `#14603A` | `--prim-verde-700` |
| `verde/900` | `#0C3A23` | `--prim-verde-900` |

### ambar

Alerta, SLA em risco.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `ambar/50` | `#FEF5DC` | `--prim-ambar-50` |
| `ambar/100` | `#FCE9B2` | `--prim-ambar-100` |
| `ambar/300` | `#F2C54B` | `--prim-ambar-300` |
| `ambar/400` | `#E0A51A` | `--prim-ambar-400` |
| `ambar/600` | `#96590A` | `--prim-ambar-600` |
| `ambar/700` | `#7A4708` | `--prim-ambar-700` |
| `ambar/900` | `#3F2504` | `--prim-ambar-900` |

### vermelho

Crítico, erro, perigo, SLA violado.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `vermelho/50` | `#FDECEC` | `--prim-vermelho-50` |
| `vermelho/100` | `#FAD4D4` | `--prim-vermelho-100` |
| `vermelho/300` | `#F29C9C` | `--prim-vermelho-300` |
| `vermelho/400` | `#E66A6A` | `--prim-vermelho-400` |
| `vermelho/600` | `#C02B2B` | `--prim-vermelho-600` |
| `vermelho/700` | `#9C1F1F` | `--prim-vermelho-700` |
| `vermelho/900` | `#4F1010` | `--prim-vermelho-900` |

### ameixa

Conteúdo privado: nota privada.

| Nome no Figma | Valor | Variável CSS proposta |
|---|---|---|
| `ameixa/50` | `#F6EFF7` | `--prim-ameixa-50` |
| `ameixa/100` | `#EADAEE` | `--prim-ameixa-100` |
| `ameixa/300` | `#CFA3D9` | `--prim-ameixa-300` |
| `ameixa/400` | `#B67CC4` | `--prim-ameixa-400` |
| `ameixa/600` | `#7C3F8C` | `--prim-ameixa-600` |
| `ameixa/700` | `#63306F` | `--prim-ameixa-700` |
| `ameixa/900` | `#3A1B42` | `--prim-ameixa-900` |

## 4. Cores semânticas (coleção `cor`)

Dois modos: claro e escuro. A coluna de origem mostra o primitivo para o qual o token aponta em cada modo. Valores com 8 dígitos têm transparência (os dois últimos dígitos são o canal alfa).

| Nome no Figma | Claro | Escuro | Token Tailwind 4 | Classe de exemplo |
|---|---|---|---|---|
| `superficie/base` | `neutro/50` `#F7F8FA` | `neutro/950` `#0F1218` | `--color-superficie-base` | `bg-superficie-base` |
| `superficie/elevada` | `neutro/0` `#FFFFFF` | `neutro/900` `#181C24` | `--color-superficie-elevada` | `bg-superficie-elevada` |
| `superficie/rebaixada` | `neutro/100` `#EEF0F3` | `#0A0D12` | `--color-superficie-rebaixada` | `bg-superficie-rebaixada` |
| `superficie/sobreposta` | `neutro/0` `#FFFFFF` | `neutro/800` `#272C36` | `--color-superficie-sobreposta` | `bg-superficie-sobreposta` |
| `superficie/hover` | `neutro/100` `#EEF0F3` | `neutro/800` `#272C36` | `--color-superficie-hover` | `bg-superficie-hover` |
| `superficie/selecionada` | `anil/50` `#EEF2FE` | `anil/900` `#16224D` | `--color-superficie-selecionada` | `bg-superficie-selecionada` |
| `superficie/inversa` | `neutro/900` `#181C24` | `neutro/100` `#EEF0F3` | `--color-superficie-inversa` | `bg-superficie-inversa` |
| `superficie/marca` | `tinta/900` `#15233F` | `tinta/950` `#0D1730` | `--color-superficie-marca` | `bg-superficie-marca` |
| `superficie/marca-hover` | `tinta/700` `#2C3A57` | `tinta/800` `#1E2B47` | `--color-superficie-marca-hover` | `bg-superficie-marca-hover` |
| `superficie/veu` | `#0F121880` | `#000000A6` | `--color-superficie-veu` | `bg-superficie-veu` |
| `texto/primario` | `neutro/900` `#181C24` | `neutro/50` `#F7F8FA` | `--color-texto-primario` | `text-texto-primario` |
| `texto/secundario` | `neutro/600` `#4A5260` | `neutro/400` `#9AA1AE` | `--color-texto-secundario` | `text-texto-secundario` |
| `texto/terciario` | `neutro/500` `#5F6775` | `neutro/400` `#9AA1AE` | `--color-texto-terciario` | `text-texto-terciario` |
| `texto/desabilitado` | `neutro/400` `#9AA1AE` | `neutro/600` `#4A5260` | `--color-texto-desabilitado` | `text-texto-desabilitado` |
| `texto/inverso` | `neutro/0` `#FFFFFF` | `neutro/900` `#181C24` | `--color-texto-inverso` | `text-texto-inverso` |
| `texto/link` | `anil/600` `#2F55D4` | `anil/300` `#9DB4FA` | `--color-texto-link` | `text-texto-link` |
| `texto/sobre-marca` | `neutro/0` `#FFFFFF` | `neutro/0` `#FFFFFF` | `--color-texto-sobre-marca` | `text-texto-sobre-marca` |
| `texto/sobre-marca-secundario` | `tinta/200` `#C8D0DF` | `tinta/300` `#A3AFC6` | `--color-texto-sobre-marca-secundario` | `text-texto-sobre-marca-secundario` |
| `borda/sutil` | `neutro/200` `#DFE2E7` | `neutro/800` `#272C36` | `--color-borda-sutil` | `border-borda-sutil` |
| `borda/padrao` | `neutro/300` `#C5CAD3` | `neutro/700` `#3D4450` | `--color-borda-padrao` | `border-borda-padrao` |
| `borda/forte` | `neutro/500` `#5F6775` | `neutro/400` `#9AA1AE` | `--color-borda-forte` | `border-borda-forte` |
| `borda/foco` | `anil/600` `#2F55D4` | `anil/300` `#9DB4FA` | `--color-borda-foco` | `bg-borda-foco`, `text-borda-foco`, `border-borda-foco` |
| `acao/primaria/fundo` | `tinta/900` `#15233F` | `anil/300` `#9DB4FA` | `--color-acao-primaria-fundo` | `bg-acao-primaria-fundo` |
| `acao/primaria/fundo-hover` | `tinta/700` `#2C3A57` | `anil/100` `#DCE4FD` | `--color-acao-primaria-fundo-hover` | `bg-acao-primaria-fundo-hover` |
| `acao/primaria/fundo-ativo` | `tinta/950` `#0D1730` | `anil/400` `#7392F5` | `--color-acao-primaria-fundo-ativo` | `bg-acao-primaria-fundo-ativo` |
| `acao/primaria/texto` | `neutro/0` `#FFFFFF` | `neutro/950` `#0F1218` | `--color-acao-primaria-texto` | `text-acao-primaria-texto` |
| `acao/perigo/fundo` | `vermelho/600` `#C02B2B` | `vermelho/300` `#F29C9C` | `--color-acao-perigo-fundo` | `bg-acao-perigo-fundo` |
| `acao/perigo/fundo-hover` | `vermelho/700` `#9C1F1F` | `vermelho/100` `#FAD4D4` | `--color-acao-perigo-fundo-hover` | `bg-acao-perigo-fundo-hover` |
| `acao/perigo/fundo-ativo` | `vermelho/900` `#4F1010` | `vermelho/400` `#E66A6A` | `--color-acao-perigo-fundo-ativo` | `bg-acao-perigo-fundo-ativo` |
| `acao/perigo/texto` | `neutro/0` `#FFFFFF` | `neutro/950` `#0F1218` | `--color-acao-perigo-texto` | `text-acao-perigo-texto` |
| `acao/desabilitada/fundo` | `neutro/200` `#DFE2E7` | `neutro/800` `#272C36` | `--color-acao-desabilitada-fundo` | `bg-acao-desabilitada-fundo` |
| `marca/tinta` | `tinta/900` `#15233F` | `neutro/0` `#FFFFFF` | `--color-marca-tinta` | `bg-marca-tinta`, `text-marca-tinta`, `border-marca-tinta` |
| `marca/brasa` | `brasa/500` `#F0623A` | `brasa/500` `#F0623A` | `--color-marca-brasa` | `bg-marca-brasa`, `text-marca-brasa`, `border-marca-brasa` |
| `estado/sucesso/fundo` | `verde/50` `#E8F5EE` | `verde/900` `#0C3A23` | `--color-estado-sucesso-fundo` | `bg-estado-sucesso-fundo` |
| `estado/sucesso/borda` | `verde/300` `#6FC596` | `verde/700` `#14603A` | `--color-estado-sucesso-borda` | `border-estado-sucesso-borda` |
| `estado/sucesso/texto` | `verde/700` `#14603A` | `verde/300` `#6FC596` | `--color-estado-sucesso-texto` | `text-estado-sucesso-texto` |
| `estado/sucesso/solido` | `verde/600` `#1B7A4A` | `verde/400` `#3FA970` | `--color-estado-sucesso-solido` | `bg-estado-sucesso-solido`, `text-estado-sucesso-solido`, `border-estado-sucesso-solido` |
| `estado/alerta/fundo` | `ambar/50` `#FEF5DC` | `ambar/900` `#3F2504` | `--color-estado-alerta-fundo` | `bg-estado-alerta-fundo` |
| `estado/alerta/borda` | `ambar/300` `#F2C54B` | `ambar/700` `#7A4708` | `--color-estado-alerta-borda` | `border-estado-alerta-borda` |
| `estado/alerta/texto` | `ambar/700` `#7A4708` | `ambar/300` `#F2C54B` | `--color-estado-alerta-texto` | `text-estado-alerta-texto` |
| `estado/alerta/solido` | `ambar/600` `#96590A` | `ambar/400` `#E0A51A` | `--color-estado-alerta-solido` | `bg-estado-alerta-solido`, `text-estado-alerta-solido`, `border-estado-alerta-solido` |
| `estado/critico/fundo` | `vermelho/50` `#FDECEC` | `vermelho/900` `#4F1010` | `--color-estado-critico-fundo` | `bg-estado-critico-fundo` |
| `estado/critico/borda` | `vermelho/300` `#F29C9C` | `vermelho/700` `#9C1F1F` | `--color-estado-critico-borda` | `border-estado-critico-borda` |
| `estado/critico/texto` | `vermelho/700` `#9C1F1F` | `vermelho/300` `#F29C9C` | `--color-estado-critico-texto` | `text-estado-critico-texto` |
| `estado/critico/solido` | `vermelho/600` `#C02B2B` | `vermelho/400` `#E66A6A` | `--color-estado-critico-solido` | `bg-estado-critico-solido`, `text-estado-critico-solido`, `border-estado-critico-solido` |
| `estado/informacao/fundo` | `anil/50` `#EEF2FE` | `anil/900` `#16224D` | `--color-estado-informacao-fundo` | `bg-estado-informacao-fundo` |
| `estado/informacao/borda` | `anil/300` `#9DB4FA` | `anil/700` `#2443AE` | `--color-estado-informacao-borda` | `border-estado-informacao-borda` |
| `estado/informacao/texto` | `anil/700` `#2443AE` | `anil/300` `#9DB4FA` | `--color-estado-informacao-texto` | `text-estado-informacao-texto` |
| `estado/informacao/solido` | `anil/600` `#2F55D4` | `anil/400` `#7392F5` | `--color-estado-informacao-solido` | `bg-estado-informacao-solido`, `text-estado-informacao-solido`, `border-estado-informacao-solido` |
| `estado/privado/fundo` | `ameixa/50` `#F6EFF7` | `ameixa/900` `#3A1B42` | `--color-estado-privado-fundo` | `bg-estado-privado-fundo` |
| `estado/privado/borda` | `ameixa/300` `#CFA3D9` | `ameixa/700` `#63306F` | `--color-estado-privado-borda` | `border-estado-privado-borda` |
| `estado/privado/texto` | `ameixa/700` `#63306F` | `ameixa/300` `#CFA3D9` | `--color-estado-privado-texto` | `text-estado-privado-texto` |
| `estado/privado/solido` | `ameixa/600` `#7C3F8C` | `ameixa/400` `#B67CC4` | `--color-estado-privado-solido` | `bg-estado-privado-solido`, `text-estado-privado-solido`, `border-estado-privado-solido` |
| `estado/neutro/fundo` | `neutro/100` `#EEF0F3` | `neutro/800` `#272C36` | `--color-estado-neutro-fundo` | `bg-estado-neutro-fundo` |
| `estado/neutro/borda` | `neutro/300` `#C5CAD3` | `neutro/700` `#3D4450` | `--color-estado-neutro-borda` | `border-estado-neutro-borda` |
| `estado/neutro/texto` | `neutro/700` `#3D4450` | `neutro/300` `#C5CAD3` | `--color-estado-neutro-texto` | `text-estado-neutro-texto` |
| `estado/neutro/solido` | `neutro/600` `#4A5260` | `neutro/400` `#9AA1AE` | `--color-estado-neutro-solido` | `bg-estado-neutro-solido`, `text-estado-neutro-solido`, `border-estado-neutro-solido` |
| `estado/sobre-solido` | `neutro/0` `#FFFFFF` | `neutro/950` `#0F1218` | `--color-estado-sobre-solido` | `text-estado-sobre-solido` |
| `sombra/ambiente` | `#0F12181F` | `#00000080` | `--color-sombra-ambiente` | `bg-sombra-ambiente`, `text-sombra-ambiente`, `border-sombra-ambiente` |

Notas sobre as cores:

1. `marca/brasa` (`#F0623A`) é só para elemento gráfico: ponto do símbolo, marcador de novidade e barra do item atual na navegação. Sobre branco dá 3,22:1, que atende o mínimo de 3:1 para elemento gráfico e não atende o de texto. Nunca usar em texto.
2. No modo escuro a ação primária troca Tinta por Anil claro (`anil/300`) com texto escuro, porque Tinta sobre fundo escuro não teria contraste.
3. `texto/desabilitado` fica fora da exigência de contraste (WCAG 1.4.3 isenta componentes inativos). Mesmo assim, o motivo do bloqueio deve estar escrito perto do controle.
4. Cada família de estado tem quatro papéis: `fundo` (preenchimento suave), `borda`, `texto` (texto e ícone sobre o fundo suave ou sobre superfície) e `solido` (preenchimento forte, com `estado/sobre-solido` por cima).
5. A família `privado` (ameixa) existe só para a nota privada. Não reutilizar para outro significado.

## 5. Contraste (WCAG 2.2 AA)

Critérios: 4,5:1 para texto normal (1.4.3); 3:1 para texto grande, a partir de 24 px ou de 18,66 px em negrito (1.4.3); 3:1 para componentes de interface e elementos gráficos (1.4.11). As razões foram calculadas com a fórmula de luminância relativa da WCAG a partir dos valores das variáveis, conferidas de duas formas (script local e cálculo dentro do Figma a partir das variáveis, com o mesmo resultado) e truncadas em duas casas, nunca arredondadas para cima.

Resultado: 91 pares avaliados em dois modos, todos aprovados. Menor razão em texto: 4,99:1. Menor razão em componente ou gráfico: 3,22:1 (`marca/brasa` sobre `superficie/elevada`, modo claro).

| Frente | Fundo | Uso | Mínimo | Claro | Escuro | Resultado |
|---|---|---|---|---|---|---|
| `texto/primario` | `superficie/base` | Texto normal | 4,5:1 | 16,06:1 | 17,64:1 | Aprovado |
| `texto/primario` | `superficie/elevada` | Texto normal | 4,5:1 | 17,06:1 | 16,06:1 | Aprovado |
| `texto/primario` | `superficie/sobreposta` | Texto normal | 4,5:1 | 17,06:1 | 13,17:1 | Aprovado |
| `texto/primario` | `superficie/rebaixada` | Texto normal | 4,5:1 | 14,94:1 | 18,31:1 | Aprovado |
| `texto/primario` | `superficie/hover` | Texto normal | 4,5:1 | 14,94:1 | 13,17:1 | Aprovado |
| `texto/primario` | `superficie/selecionada` | Texto normal | 4,5:1 | 15,25:1 | 14,42:1 | Aprovado |
| `texto/secundario` | `superficie/base` | Texto normal | 4,5:1 | 7,40:1 | 7,21:1 | Aprovado |
| `texto/secundario` | `superficie/elevada` | Texto normal | 4,5:1 | 7,87:1 | 6,56:1 | Aprovado |
| `texto/secundario` | `superficie/sobreposta` | Texto normal | 4,5:1 | 7,87:1 | 5,38:1 | Aprovado |
| `texto/secundario` | `superficie/rebaixada` | Texto normal | 4,5:1 | 6,89:1 | 7,48:1 | Aprovado |
| `texto/secundario` | `superficie/hover` | Texto normal | 4,5:1 | 6,89:1 | 5,38:1 | Aprovado |
| `texto/secundario` | `superficie/selecionada` | Texto normal | 4,5:1 | 7,03:1 | 5,89:1 | Aprovado |
| `texto/terciario` | `superficie/base` | Texto normal | 4,5:1 | 5,36:1 | 7,21:1 | Aprovado |
| `texto/terciario` | `superficie/elevada` | Texto normal | 4,5:1 | 5,70:1 | 6,56:1 | Aprovado |
| `texto/terciario` | `superficie/sobreposta` | Texto normal | 4,5:1 | 5,70:1 | 5,38:1 | Aprovado |
| `texto/terciario` | `superficie/rebaixada` | Texto normal | 4,5:1 | 4,99:1 | 7,48:1 | Aprovado |
| `texto/terciario` | `superficie/hover` | Texto normal | 4,5:1 | 4,99:1 | 5,38:1 | Aprovado |
| `texto/terciario` | `superficie/selecionada` | Texto normal | 4,5:1 | 5,09:1 | 5,89:1 | Aprovado |
| `texto/link` | `superficie/base` | Texto normal | 4,5:1 | 5,86:1 | 9,23:1 | Aprovado |
| `texto/link` | `superficie/elevada` | Texto normal | 4,5:1 | 6,22:1 | 8,40:1 | Aprovado |
| `texto/link` | `superficie/sobreposta` | Texto normal | 4,5:1 | 6,22:1 | 6,89:1 | Aprovado |
| `texto/inverso` | `superficie/inversa` | Texto normal | 4,5:1 | 17,06:1 | 14,94:1 | Aprovado |
| `texto/sobre-marca` | `superficie/marca` | Texto normal | 4,5:1 | 15,62:1 | 17,76:1 | Aprovado |
| `texto/sobre-marca` | `superficie/marca-hover` | Texto normal | 4,5:1 | 11,35:1 | 14,07:1 | Aprovado |
| `texto/sobre-marca-secundario` | `superficie/marca` | Texto normal | 4,5:1 | 10,07:1 | 8,03:1 | Aprovado |
| `acao/primaria/texto` | `acao/primaria/fundo` | Texto normal | 4,5:1 | 15,62:1 | 9,23:1 | Aprovado |
| `acao/primaria/texto` | `acao/primaria/fundo-hover` | Texto normal | 4,5:1 | 11,35:1 | 14,78:1 | Aprovado |
| `acao/primaria/texto` | `acao/primaria/fundo-ativo` | Texto normal | 4,5:1 | 17,76:1 | 6,39:1 | Aprovado |
| `acao/perigo/texto` | `acao/perigo/fundo` | Texto normal | 4,5:1 | 5,79:1 | 8,93:1 | Aprovado |
| `acao/perigo/texto` | `acao/perigo/fundo-hover` | Texto normal | 4,5:1 | 7,98:1 | 13,77:1 | Aprovado |
| `acao/perigo/texto` | `acao/perigo/fundo-ativo` | Texto normal | 4,5:1 | 14,85:1 | 5,92:1 | Aprovado |
| `estado/critico/texto` | `superficie/elevada` | Texto normal | 4,5:1 | 7,98:1 | 8,13:1 | Aprovado |
| `estado/sucesso/texto` | `superficie/elevada` | Texto normal | 4,5:1 | 7,59:1 | 8,21:1 | Aprovado |
| `estado/alerta/texto` | `superficie/elevada` | Texto normal | 4,5:1 | 7,68:1 | 10,45:1 | Aprovado |
| `borda/forte` | `superficie/elevada` | Componente ou gráfico | 3:1 | 5,70:1 | 6,56:1 | Aprovado |
| `borda/forte` | `superficie/base` | Componente ou gráfico | 3:1 | 5,36:1 | 7,21:1 | Aprovado |
| `borda/foco` | `superficie/elevada` | Componente ou gráfico | 3:1 | 6,22:1 | 8,40:1 | Aprovado |
| `borda/forte` | `superficie/sobreposta` | Componente ou gráfico | 3:1 | 5,70:1 | 5,38:1 | Aprovado |
| `borda/foco` | `superficie/base` | Componente ou gráfico | 3:1 | 5,86:1 | 9,23:1 | Aprovado |
| `texto/sobre-marca` | `superficie/marca` | Componente ou gráfico | 3:1 | 15,62:1 | 17,76:1 | Aprovado |
| `marca/brasa` | `superficie/elevada` | Componente ou gráfico | 3:1 | 3,22:1 | 5,29:1 | Aprovado |
| `marca/brasa` | `superficie/marca` | Componente ou gráfico | 3:1 | 4,84:1 | 5,50:1 | Aprovado |
| `marca/tinta` | `superficie/elevada` | Componente ou gráfico | 3:1 | 15,62:1 | 17,06:1 | Aprovado |
| `acao/primaria/fundo` | `superficie/elevada` | Componente ou gráfico | 3:1 | 15,62:1 | 8,40:1 | Aprovado |
| `acao/primaria/fundo` | `superficie/base` | Componente ou gráfico | 3:1 | 14,70:1 | 9,23:1 | Aprovado |
| `acao/perigo/fundo` | `superficie/elevada` | Componente ou gráfico | 3:1 | 5,79:1 | 8,13:1 | Aprovado |
| `estado/sucesso/texto` | `estado/sucesso/fundo` | Texto normal | 4,5:1 | 6,77:1 | 6,14:1 | Aprovado |
| `estado/sucesso/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 5,34:1 | 5,78:1 | Aprovado |
| `estado/sucesso/solido` | `estado/sucesso/fundo` | Componente ou gráfico | 3:1 | 4,76:1 | 4,32:1 | Aprovado |
| `estado/sobre-solido` | `estado/sucesso/solido` | Texto normal | 4,5:1 | 5,34:1 | 6,35:1 | Aprovado |
| `texto/primario` | `estado/sucesso/fundo` | Texto normal | 4,5:1 | 15,21:1 | 12,01:1 | Aprovado |
| `estado/alerta/texto` | `estado/alerta/fundo` | Texto normal | 4,5:1 | 7,06:1 | 8,70:1 | Aprovado |
| `estado/alerta/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 5,62:1 | 7,77:1 | Aprovado |
| `estado/alerta/solido` | `estado/alerta/fundo` | Componente ou gráfico | 3:1 | 5,17:1 | 6,47:1 | Aprovado |
| `estado/sobre-solido` | `estado/alerta/solido` | Texto normal | 4,5:1 | 5,62:1 | 8,54:1 | Aprovado |
| `texto/primario` | `estado/alerta/fundo` | Texto normal | 4,5:1 | 15,69:1 | 13,37:1 | Aprovado |
| `estado/critico/texto` | `estado/critico/fundo` | Texto normal | 4,5:1 | 6,99:1 | 7,07:1 | Aprovado |
| `estado/critico/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 5,79:1 | 5,39:1 | Aprovado |
| `estado/critico/solido` | `estado/critico/fundo` | Componente ou gráfico | 3:1 | 5,07:1 | 4,69:1 | Aprovado |
| `estado/sobre-solido` | `estado/critico/solido` | Texto normal | 4,5:1 | 5,79:1 | 5,92:1 | Aprovado |
| `texto/primario` | `estado/critico/fundo` | Texto normal | 4,5:1 | 14,94:1 | 13,97:1 | Aprovado |
| `estado/informacao/texto` | `estado/informacao/fundo` | Texto normal | 4,5:1 | 7,53:1 | 7,54:1 | Aprovado |
| `estado/informacao/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 6,22:1 | 5,81:1 | Aprovado |
| `estado/informacao/solido` | `estado/informacao/fundo` | Componente ou gráfico | 3:1 | 5,56:1 | 5,22:1 | Aprovado |
| `estado/sobre-solido` | `estado/informacao/solido` | Texto normal | 4,5:1 | 6,22:1 | 6,39:1 | Aprovado |
| `texto/primario` | `estado/informacao/fundo` | Texto normal | 4,5:1 | 15,25:1 | 14,42:1 | Aprovado |
| `estado/privado/texto` | `estado/privado/fundo` | Texto normal | 4,5:1 | 8,52:1 | 6,99:1 | Aprovado |
| `estado/privado/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 7,12:1 | 5,42:1 | Aprovado |
| `estado/privado/solido` | `estado/privado/fundo` | Componente ou gráfico | 3:1 | 6,31:1 | 4,71:1 | Aprovado |
| `estado/sobre-solido` | `estado/privado/solido` | Texto normal | 4,5:1 | 7,12:1 | 5,95:1 | Aprovado |
| `texto/primario` | `estado/privado/fundo` | Texto normal | 4,5:1 | 15,12:1 | 13,96:1 | Aprovado |
| `estado/neutro/texto` | `estado/neutro/fundo` | Texto normal | 4,5:1 | 8,59:1 | 8,50:1 | Aprovado |
| `estado/neutro/solido` | `superficie/elevada` | Componente ou gráfico | 3:1 | 7,87:1 | 6,56:1 | Aprovado |
| `estado/neutro/solido` | `estado/neutro/fundo` | Componente ou gráfico | 3:1 | 6,89:1 | 5,38:1 | Aprovado |
| `estado/sobre-solido` | `estado/neutro/solido` | Texto normal | 4,5:1 | 7,87:1 | 7,21:1 | Aprovado |
| `texto/primario` | `estado/neutro/fundo` | Texto normal | 4,5:1 | 14,94:1 | 13,17:1 | Aprovado |
| `texto/link` | `superficie/hover` | Texto normal | 4,5:1 | 5,45:1 | 6,89:1 | Aprovado |
| `texto/link` | `superficie/selecionada` | Texto normal | 4,5:1 | 5,56:1 | 7,54:1 | Aprovado |
| `texto/link` | `estado/informacao/fundo` | Texto normal | 4,5:1 | 5,56:1 | 7,54:1 | Aprovado |
| `texto/link` | `estado/sucesso/fundo` | Texto normal | 4,5:1 | 5,55:1 | 6,28:1 | Aprovado |
| `texto/link` | `estado/alerta/fundo` | Texto normal | 4,5:1 | 5,72:1 | 6,99:1 | Aprovado |
| `texto/link` | `estado/critico/fundo` | Texto normal | 4,5:1 | 5,45:1 | 7,31:1 | Aprovado |
| `texto/link` | `estado/privado/fundo` | Texto normal | 4,5:1 | 5,52:1 | 7,30:1 | Aprovado |
| `estado/informacao/texto` | `superficie/selecionada` | Texto normal | 4,5:1 | 7,53:1 | 7,54:1 | Aprovado |
| `estado/informacao/texto` | `superficie/elevada` | Texto normal | 4,5:1 | 8,43:1 | 8,40:1 | Aprovado |
| `estado/neutro/texto` | `superficie/elevada` | Texto normal | 4,5:1 | 9,80:1 | 10,37:1 | Aprovado |
| `estado/critico/texto` | `superficie/sobreposta` | Texto normal | 4,5:1 | 7,98:1 | 6,67:1 | Aprovado |
| `estado/critico/texto` | `estado/privado/fundo` | Texto normal | 4,5:1 | 7,07:1 | 7,07:1 | Aprovado |
| `texto/secundario` | `estado/privado/fundo` | Texto normal | 4,5:1 | 6,97:1 | 5,71:1 | Aprovado |
| `texto/terciario` | `estado/privado/fundo` | Texto normal | 4,5:1 | 5,05:1 | 5,71:1 | Aprovado |
| `texto/sobre-marca-secundario` | `superficie/marca-hover` | Texto normal | 4,5:1 | 7,32:1 | 6,37:1 | Aprovado |

A lista de pares foi conferida contra o arquivo: um script percorreu todos os textos dos componentes da página `03 Componentes`, anotou a cor do texto e a do fundo mais próximo, e os 15 pares que faltavam na primeira versão da tabela foram acrescentados (são as últimas linhas). Textos sobre componente sem fundo próprio foram avaliados sobre as três superfícies de página.

O que a tabela não cobre e precisa de verificação nas telas (etapas seguintes): texto sobre foto ou sobre a cor de marca de cada portal (a cor é configurável por portal e precisa de validação de contraste no momento da configuração), e estados combinados, como linha selecionada com hover.

## 6. Espaço (coleção `espaco`)

Base de 8 px, com passos finos para dentro de componentes. O nome do passo é o multiplicador de 4 px, igual à escala do Tailwind, que calcula `calc(var(--spacing) * N)` com `--spacing: 0.25rem`.

| Nome no Figma | Valor | Sintaxe de código | Classes de exemplo |
|---|---|---|---|
| `espaco/0` | 0 px | `calc(var(--spacing) * 0)` | `p-0`, `gap-0`, `m-0` |
| `espaco/0-5` | 2 px | `calc(var(--spacing) * 0.5)` | `p-0.5`, `gap-0.5`, `m-0.5` |
| `espaco/1` | 4 px | `calc(var(--spacing) * 1)` | `p-1`, `gap-1`, `m-1` |
| `espaco/2` | 8 px | `calc(var(--spacing) * 2)` | `p-2`, `gap-2`, `m-2` |
| `espaco/3` | 12 px | `calc(var(--spacing) * 3)` | `p-3`, `gap-3`, `m-3` |
| `espaco/4` | 16 px | `calc(var(--spacing) * 4)` | `p-4`, `gap-4`, `m-4` |
| `espaco/5` | 20 px | `calc(var(--spacing) * 5)` | `p-5`, `gap-5`, `m-5` |
| `espaco/6` | 24 px | `calc(var(--spacing) * 6)` | `p-6`, `gap-6`, `m-6` |
| `espaco/8` | 32 px | `calc(var(--spacing) * 8)` | `p-8`, `gap-8`, `m-8` |
| `espaco/10` | 40 px | `calc(var(--spacing) * 10)` | `p-10`, `gap-10`, `m-10` |
| `espaco/12` | 48 px | `calc(var(--spacing) * 12)` | `p-12`, `gap-12`, `m-12` |
| `espaco/16` | 64 px | `calc(var(--spacing) * 16)` | `p-16`, `gap-16`, `m-16` |
| `espaco/20` | 80 px | `calc(var(--spacing) * 20)` | `p-20`, `gap-20`, `m-20` |

## 7. Raio (coleção `raio`)

| Nome no Figma | Valor | Token Tailwind 4 | Classe | Uso |
|---|---|---|---|---|
| `raio/nenhum` | 0 | `--radius-nenhum` | `rounded-nenhum` | Tabelas, divisores |
| `raio/pp` | 2 px | `--radius-pp` | `rounded-pp` | Marcas internas, barras |
| `raio/p` | 4 px | `--radius-p` | `rounded-p` | Etiquetas, caixa de seleção |
| `raio/m` | 6 px | `--radius-m` | `rounded-m` | Botões, campos, itens de menu |
| `raio/g` | 8 px | `--radius-g` | `rounded-g` | Cartões, menus, toasts |
| `raio/gg` | 12 px | `--radius-gg` | `rounded-gg` | Modal, folha lateral |
| `raio/total` | 9999 px | `--radius-total` | `rounded-total` | Avatar, alternador, contadores |

## 8. Tipografia (coleção `tipo` e estilos de texto)

Famílias: IBM Plex Sans (interface) e IBM Plex Mono (números de registro, códigos e atalhos). As duas têm licença SIL Open Font License 1.1. Na aplicação, servir as fontes do próprio domínio (sem chamada a servidor de terceiros), nos pesos 400, 500 e 600.

Escala modular de duas razões: cerca de 1,125 do 12 ao 20 px e cerca de 1,2 do 20 ao 40 px, com valores arredondados para pares inteiros e altura de linha sempre múltipla de 4 px.

| Nome no Figma | Valor | Token Tailwind 4 | Classe |
|---|---|---|---|
| `familia/interface` | IBM Plex Sans | `--font-interface` | `font-interface` |
| `familia/mono` | IBM Plex Mono | `--font-mono` | `font-mono` |
| `tamanho/xs` | 12 px (0.75 rem) | `--text-xs` | `text-xs` |
| `tamanho/sm` | 14 px (0.875 rem) | `--text-sm` | `text-sm` |
| `tamanho/base` | 16 px (1 rem) | `--text-base` | `text-base` |
| `tamanho/lg` | 18 px (1.125 rem) | `--text-lg` | `text-lg` |
| `tamanho/xl` | 20 px (1.25 rem) | `--text-xl` | `text-xl` |
| `tamanho/2xl` | 24 px (1.5 rem) | `--text-2xl` | `text-2xl` |
| `tamanho/3xl` | 28 px (1.75 rem) | `--text-3xl` | `text-3xl` |
| `tamanho/4xl` | 32 px (2 rem) | `--text-4xl` | `text-4xl` |
| `tamanho/5xl` | 40 px (2.5 rem) | `--text-5xl` | `text-5xl` |
| `altura-linha/xs` | 16 px (1 rem) | `--text-xs--line-height` | aplicada junto com `text-xs` |
| `altura-linha/sm` | 20 px (1.25 rem) | `--text-sm--line-height` | aplicada junto com `text-sm` |
| `altura-linha/base` | 24 px (1.5 rem) | `--text-base--line-height` | aplicada junto com `text-base` |
| `altura-linha/lg` | 24 px (1.5 rem) | `--text-lg--line-height` | aplicada junto com `text-lg` |
| `altura-linha/xl` | 28 px (1.75 rem) | `--text-xl--line-height` | aplicada junto com `text-xl` |
| `altura-linha/2xl` | 32 px (2 rem) | `--text-2xl--line-height` | aplicada junto com `text-2xl` |
| `altura-linha/3xl` | 36 px (2.25 rem) | `--text-3xl--line-height` | aplicada junto com `text-3xl` |
| `altura-linha/4xl` | 40 px (2.5 rem) | `--text-4xl--line-height` | aplicada junto com `text-4xl` |
| `altura-linha/5xl` | 48 px (3 rem) | `--text-5xl--line-height` | aplicada junto com `text-5xl` |
| `peso/regular` | 400 | `--font-weight-regular` | `font-regular` |
| `peso/medio` | 500 | `--font-weight-medio` | `font-medio` |
| `peso/seminegrito` | 600 | `--font-weight-seminegrito` | `font-seminegrito` |

Estilos de texto (todos com tamanho, altura de linha e família ligados às variáveis acima):

| Estilo | Tamanho / linha | Peso | Família | Uso |
|---|---|---|---|---|
| `display` | 40 / 48 px | 600 | Sans | Capa e números grandes de painel |
| `titulo/1` | 32 / 40 px | 600 | Sans | Título de página |
| `titulo/2` | 24 / 32 px | 600 | Sans | Título de seção e de modal |
| `titulo/3` | 20 / 28 px | 600 | Sans | Título de cartão e de grupo |
| `titulo/4` | 18 / 24 px | 600 | Sans | Subtítulo e título de item |
| `corpo/g` | 16 / 24 px | 400 | Sans | Texto de leitura: descrição do registro, notas, artigos |
| `corpo/g-forte` | 16 / 24 px | 600 | Sans | Ênfase em texto de leitura |
| `corpo/m` | 14 / 20 px | 400 | Sans | Texto padrão da interface densa: tabelas, kanban, formulários |
| `corpo/m-forte` | 14 / 20 px | 600 | Sans | Ênfase em texto padrão |
| `rotulo/m` | 14 / 20 px | 500 | Sans | Rótulo de campo, botão e aba |
| `rotulo/p` | 12 / 16 px | 500 | Sans | Etiqueta de estado e cabeçalho de coluna |
| `legenda` | 12 / 16 px | 400 | Sans | Texto de apoio, data e hora, contadores |
| `mono/m` | 14 / 20 px | 500 | Mono | Número de registro em destaque |
| `mono/p` | 12 / 16 px | 500 | Mono | Número de registro em listas, códigos e atalhos |

Regras: texto corrido nunca abaixo de 14 px; 12 px só para legenda, etiqueta e cabeçalho de coluna; largura de leitura de até 720 px; números em colunas alinhados à direita com algarismos tabulares; a interface aceita zoom de 200% e espaçamento de texto ampliado (WCAG 1.4.4 e 1.4.12) sem cortar conteúdo, por isso nenhum contêiner de texto tem altura fixa.

## 9. Elevação (coleção `elevacao` e estilos de efeito)

A cor das sombras é `sombra/ambiente` (`#0F12181F` no claro, `#00000080` no escuro). Deslocamento horizontal e espalhamento são sempre 0.

| Estilo | Variáveis no Figma | Valor | Token Tailwind 4 | Uso |
|---|---|---|---|---|
| `elevacao/1` | `1/y`, `1/desfoque` | y 1 px, desfoque 2 px | `--shadow-1` | Cartão de kanban, cabeçalho fixo |
| `elevacao/2` | `2/y`, `2/desfoque` | y 4 px, desfoque 12 px | `--shadow-2` | Menu, tooltip, toast, combobox aberto |
| `elevacao/3` | `3/y`, `3/desfoque` | y 12 px, desfoque 32 px | `--shadow-3` | Modal, folha lateral |
| `foco/anel` | usa `superficie/base` e `borda/foco` | 2 px na cor da superfície e mais 2 px em `borda/foco` | sem token de sombra: `outline` (proposta abaixo) | Anel de foco de todo elemento interativo, exceto o `ItemNav` (traço próprio, `componentes.md`, seção 17) |

Exemplo: `--shadow-2: 0 4px 12px var(--color-sombra-ambiente);`. O anel de foco é implementado com `outline: 2px solid var(--color-borda-foco); outline-offset: 2px;` em `:focus-visible`, que tem o mesmo resultado visual e funciona no modo de alto contraste do sistema; o token `--shadow-foco` proposto antes saiu (etapa 3B-5, achado 14 do G3), igual a `handoff.md`, seção 4.

## 10. Densidade (coleção `densidade`)

Dois modos. Confortável é o padrão do portal e de qualquer tela usada por toque. Compacta é uma preferência do atendente, oferecida só a partir de 1024 px de largura. No código: variáveis CSS comuns trocadas pelo atributo `data-densidade`.

| Nome no Figma | Confortável | Compacta | Variável CSS proposta | Uso |
|---|---|---|---|---|
| `controle/altura` | 44 px | 32 px | `--densidade-controle-altura` | Altura de botão, campo e seleção |
| `controle/padding-x` | 16 px | 12 px | `--densidade-controle-padding-x` | Padding horizontal de controles |
| `controle/espaco` | 8 px | 6 px | `--densidade-controle-espaco` | Espaço entre ícone e rótulo |
| `linha/altura` | 56 px | 40 px | `--densidade-linha-altura` | Altura de linha de tabela |
| `celula/padding-x` | 16 px | 12 px | `--densidade-celula-padding-x` | Padding horizontal de célula |
| `cartao/padding` | 16 px | 12 px | `--densidade-cartao-padding` | Padding de cartão |
| `pilha/espaco` | 16 px | 8 px | `--densidade-pilha-espaco` | Espaço entre itens empilhados |
| `secao/espaco` | 32 px | 24 px | `--densidade-secao-espaco` | Espaço entre seções |
| `texto/tamanho` | 16 px | 14 px | `--densidade-texto-tamanho` | Tamanho do texto padrão |
| `texto/altura-linha` | 24 px | 20 px | `--densidade-texto-altura-linha` | Altura de linha do texto padrão |

Na densidade compacta o alvo cai para 32 px, acima dos 24 px exigidos pela WCAG 2.5.8 (nível AA). O alvo de 44 px vale para toda tela de toque.

## 11. Grade, breakpoints e alvos (coleção `layout`)

| Nome no Figma | Valor | Token Tailwind 4 | Observação |
|---|---|---|---|
| `quebra/base` | 360 px | `--layout-quebra-base` (variável comum, fora do namespace de breakpoint, para não gerar variante) | Largura mínima de desenho |
| `quebra/md` | 768 px | `--breakpoint-md` (48 rem) | Igual ao padrão do Tailwind |
| `quebra/lg` | 1024 px | `--breakpoint-lg` (64 rem) | Igual ao padrão do Tailwind |
| `quebra/xl` | 1280 px | `--breakpoint-xl` (80 rem) | Igual ao padrão do Tailwind |
| `quebra/2xl` | 1536 px | `--breakpoint-2xl` (96 rem) | Igual ao padrão do Tailwind |
| `conteudo/largura-maxima` | 1280 px | `--layout-conteudo-largura-maxima` | Limite do conteúdo de leitura em telas largas |
| `leitura/largura-maxima` | 720 px | `--layout-leitura-largura-maxima` | Limite da coluna de texto corrido |
| `alvo/toque-minimo` | 44 px | `--layout-alvo-toque-minimo` | Alvo mínimo em tela de toque |
| `alvo/ponteiro-minimo` | 24 px | `--layout-alvo-ponteiro-minimo` | Piso da WCAG 2.5.8 para ponteiro |
| `coluna/lateral` | 384 px | `--layout-coluna-lateral` | Coluna lateral de página e painel lateral do detalhe (3B-3a) |
| `coluna/estreita` | 480 px | `--layout-coluna-estreita` | Formulário das telas de acesso e painel da marca (3B-3a) |
| `coluna/media` | 640 px | `--layout-coluna-media` | Coluna única de confirmação (3B-3a) |
| `coluna/larga` | 800 px | `--layout-coluna-larga` | Coluna de formulário longo (3B-3a) |
| `navegacao/expandida` | 248 px | `--layout-navegacao-expandida` | `NavLateral` expandida (3B-3a) |
| `navegacao/recolhida` | 64 px | `--layout-navegacao-recolhida` | `NavLateral` recolhida (3B-3a) |
| `modal/largura` | 480 px | `--layout-modal-largura` | Largura do `Modal` e dos diálogos desenhados nas telas (3B-3a) |
| `kanban/coluna` | 264 px | `--layout-kanban-coluna` | Coluna de largura fixa do quadro que rola na horizontal (TELA-103, TELA-104) (3B-4a) |
| `kanban/coluna-larga` | 280 px | `--layout-kanban-coluna-larga` | Largura padrão de `ColunaKanbanCabecalho`, `CartaoQuadro` e `CartaoKanban` (3B-4a) |
| `aviso/mensagem-minima` | 200 px | `--layout-aviso-mensagem-minima` | Largura mínima da mensagem da `FaixaAviso` antes de a ação descer de linha (3B-4a) |
| `coluna/lateral-compacta` | 320 px | `--layout-coluna-lateral-compacta` | Coluna lateral das telas compactas: painel de resumo dos detalhes do atendimento, coluna de apoio das páginas de registro, delegação da TELA-111 e coluna lateral da administração (3B-4d) |
| `modal/largura-media` | 560 px | `--layout-modal-largura-media` | Diálogo com formulário curto: motivo, prioridade, escalar, cancelar, tarefa avulsa, cadastro simples; também a coluna da TELA-040 (3B-4d) |
| `modal/largura-larga` | 640 px | `--layout-modal-largura-larga` | Diálogo com formulário longo ou com valor exibido uma única vez: criação rápida, token, senha nova, serviço (3B-4d) |

**Qual largura vale onde (3B-4d).** Duas colunas laterais e três larguras de diálogo, cada uma com um uso:

| Largura | Variável | Onde vale |
| --- | --- | --- |
| 384 px | `coluna/lateral` | Portal, em densidade confortável: resumo do pedido e do serviço, artigos sugeridos, "Sobre o feed" e o painel lateral da TELA-037. É a largura do PADRAO-03 quando o detalhe é do portal |
| 320 px | `coluna/lateral-compacta` | Atendimento e administração, em densidade compacta: resumo dos detalhes (TELA-105 a 109, 119 a 128), coluna lateral das páginas de registro (TELA-116 a 118, 125, 127), delegação (TELA-111) e coluna lateral das telas da administração |
| 480 px | `modal/largura` | Confirmação simples sem formulário, pelo componente `Modal`, e o diálogo do coordenador da TELA-102 |
| 560 px | `modal/largura-media` | Diálogo com um a três campos (motivo, prioridade, escalar, cancelar, tarefa avulsa, categoria, departamento, anonimizar) |
| 640 px | `modal/largura-larga` | Diálogo com formulário longo ou com valor mostrado uma única vez (criação rápida da TELA-112, token da TELA-229, senha nova da TELA-238, serviço da TELA-243, cancelar pedido da TELA-038). A coluna única de confirmação de página (TELA-042, TELA-115) continua em `coluna/media`, que tem o mesmo valor e outro uso |

Na 3B-4d as larguras de 320, 560 e 640 px foram ligadas em todos os quadros das páginas 05 a 07 que as usavam (117 nós; o diálogo `123:21612` da TELA-039, que tinha 520 px, passou a 560 px, e as cinco colunas laterais da TELA-037 passaram de 320 para 384 px, por ser tela do portal). Os diálogos das telas novas da 3B-4d já nasceram ligados: `modal/largura-media` nas TELA-130 e TELA-132 e no cadastro de canal do Teams (TELA-230); `modal/largura-larga` na senha nova da conta de apresentação (TELA-238). Ficam soltas de propósito: as larguras padrão dos componentes na página 03 (campos de formulário com 320 px, notas e feed com 560 px, `ItemAprovacao` e `Esqueleto` de linha com 640 px), que são o tamanho inicial da instância e não um quadro de tela; as sete instâncias de `Selecao` com 320 px dos filtros da TELA-020 e da região da TELA-025, que são largura de campo; e o título de 320 px que abraça o texto na TELA-102 (`46:6668`).

O breakpoint `sm` do Tailwind (640 px) não é usado: propor `--breakpoint-sm: initial` para removê-lo e evitar uso por engano.

| Faixa | Largura | Colunas | Margem | Calha | Comportamento |
|---|---|---|---|---|---|
| base | a partir de 360 px | 4 | 16 px | 16 px | Uma coluna de conteúdo; navegação em gaveta; kanban com uma coluna por vez e rolagem horizontal; tabela vira lista de cartões |
| md | a partir de 768 px | 8 | 24 px | 24 px | Formulários em duas colunas; kanban com duas a três colunas visíveis |
| lg | a partir de 1024 px | 12 | 24 px | 24 px | Navegação lateral do atendimento recolhida (64 px, só ícones com tooltip); registro com painel lateral |
| xl | a partir de 1280 px | 12 | 32 px | 24 px | Navegação lateral expandida (248 px); fila com todas as colunas |
| 2xl | a partir de 1536 px | 12 | 32 px | 24 px | Conteúdo de leitura para em 1280 px e centraliza; fila e kanban usam a largura toda |

Refluxo: a 320 px de largura (zoom de 400% em 1280 px) nenhuma tela exige rolagem em duas direções, exceto o quadro kanban e as tabelas de dados, que são exceções previstas na WCAG 1.4.10.

## 12. Ícones

Biblioteca única: Lucide (licença ISC). Motivos: traço uniforme em grade de 24 px, que combina com a IBM Plex Sans; cobertura do vocabulário de ITSM sem misturar bibliotecas; pacote oficial para React com importação por ícone; traço ajustável, que permite usar o mesmo desenho em três tamanhos.

| Tamanho | Traço | Uso |
|---|---|---|
| 16 px | 1,5 px | Dentro de etiqueta, botão compacto, tabela |
| 20 px | 1,75 px | Padrão em botões, campos e navegação |
| 24 px | 2 px | Estado vazio, cabeçalho, destaque |

Nesta etapa há 72 ícones como componentes na página `03 Componentes`, com o nome `icone/<nome-no-lucide>`. Regras: ícone não substitui rótulo em ação principal; botão só com ícone exige nome acessível e tooltip; ícone decorativo fica com `aria-hidden`; o ícone herda a cor do texto (`currentColor`); não misturar com outra biblioteca nem com emojis.

## 13. Movimento (coleção `movimento`)

| Nome no Figma | Valor | Variável CSS proposta | Uso |
|---|---|---|---|
| `duracao/instantanea` | 100 ms | `--transition-duration-instantanea` | Mudança de cor em hover e ao pressionar |
| `duracao/rapida` | 150 ms | `--transition-duration-rapida` | Anel de foco, alternador, caixa de seleção, tooltip |
| `duracao/media` | 200 ms | `--transition-duration-media` | Menu, toast, troca de aba, expansão de linha |
| `duracao/lenta` | 300 ms | `--transition-duration-lenta` | Modal, folha lateral, cartão que muda de coluna |
| `curva/padrao` | `cubic-bezier(0.2, 0, 0, 1)` | `--ease-padrao` | Elementos que mudam de lugar ou tamanho e continuam na tela |
| `curva/entrada` | `cubic-bezier(0, 0, 0, 1)` | `--ease-entrada` | Elementos que entram |
| `curva/saida` | `cubic-bezier(0.3, 0, 1, 1)` | `--ease-saida` | Elementos que saem |

No Figma, as durações são variáveis numéricas e as curvas são variáveis de texto, porque o Figma não tem tipo próprio para curva.

Movimento reduzido (`prefers-reduced-motion: reduce`): deslocamentos e escalas são removidos e sobra só transição de opacidade de até 100 ms; o esqueleto fica estático; o indicador de carregamento para de girar e ganha o texto Carregando; o feed não rola sozinho quando chega item novo. Em qualquer modo, nada pisca mais de três vezes por segundo (WCAG 2.3.1) e nenhuma informação depende só de animação.
