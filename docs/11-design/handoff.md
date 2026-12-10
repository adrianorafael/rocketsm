# Handoff do design para a Fase 4

Etapa 3B-4b. O que a implementação precisa para levar o desenho do FeedSM ao código. Espelha a página `10 Handoff` do Figma (`8BWZwPyLpRqwpVbzWirW8K`, quadro `168:70`). Fontes: as variáveis e estilos do arquivo, lidos pela API do Figma nesta etapa, e o pacote `tailwindcss` 4.3.5 instalado em `node_modules`. O que não foi conferido na fonte está marcado "a verificar".

Documentos relacionados: `fundamentos-e-tokens.md` (valores e contraste), `componentes.md` (comportamento), `padroes.md` (composição), `mapa-de-telas.md` (fonte única dos IDs de tela) e `prototipos-e-fluxos.md`.

## 1. Tokens para o Tailwind 4

Namespaces conferidos no código do `tailwindcss` 4.3.5 (`node_modules/tailwindcss/theme.css` e `dist/lib.js`): `--color-*`, `--font-*`, `--text-*` com `--line-height`, `--font-weight-*`, `--spacing`, `--radius-*`, `--shadow-*`, `--breakpoint-*`, `--ease-*` e `--transition-duration-*`. Este último é o namespace que a classe `duration-*` lê; por isso a sintaxe de código WEB das quatro durações no Figma passou de `var(--duration-<nome>)` para `var(--transition-duration-<nome>)` nesta etapa. A forma `classe-(--variavel)` (por exemplo `h-(--densidade-controle-altura)`) também foi conferida em `dist/lib.js`.

| Coleção no Figma | No código | Classes de exemplo | Observação |
|---|---|---|---|
| `cor` (59, claro e escuro) | `--color-<nome>` em `@theme inline`, apontando para `--<nome>`, que troca em `[data-tema="escuro"]` | `bg-superficie-base`, `text-texto-primario`, `border-borda-padrao` | A barra do nome vira hífen. A forma de ligar o modo escuro fica para a Fase 4. |
| `primitivos` (66) | `--prim-<familia>-<passo>` em `:root`, fora do tema | nenhuma | Só origem dos semânticos. |
| `espaco` (13) | `--spacing: 0.25rem` | `p-4`, `gap-2`, `px-0.5` | O nome no Figma é o multiplicador: `espaco/6` = `p-6` = 24 px. |
| `raio` (7) | `--radius-<nome>` | `rounded-m`, `rounded-g`, `rounded-total` | Escala padrão desligada com `--radius-*: initial`. |
| `tipo` (23) e 14 estilos de texto | `--font-interface`, `--font-mono`, `--text-<tamanho>` com `--line-height`, `--font-weight-<peso>` | `rotulo/m` = `text-sm font-medio`; `titulo/1` = `text-4xl font-seminegrito tracking-[-0.01em]` | O espaçamento de letra de -1% vale só para `display`, `titulo/1` e `titulo/2`. |
| `elevacao` (6) e estilos de efeito | `--shadow-1`, `--shadow-2`, `--shadow-3` sobre `--sombra-ambiente` | `shadow-1`, `shadow-2`, `shadow-3` | `foco/anel` vira `outline` (seção 4). |
| `densidade` (10, confortável e compacta) | `--densidade-<nome>` em `:root`, trocado por `[data-densidade="compacta"]` | `min-h-(--densidade-controle-altura)`, `px-(--densidade-controle-padding-x)` | Compacta só a partir de 1024 px. |
| `layout` (22) | `--breakpoint-md` a `--breakpoint-2xl`; o resto como `--layout-<nome>` | `lg:grid-cols-12`, `max-w-(--layout-leitura-largura-maxima)`, `w-(--layout-modal-largura)` | `quebra/base` (360) é a largura mínima, não breakpoint. |
| `movimento` (7) | `--ease-<nome>` e `--transition-duration-<nome>` | `duration-rapida ease-padrao` | Com `prefers-reduced-motion`, sem deslocamento: só opacidade. |

Correspondência dos estilos de texto (tamanho/altura de linha em px, peso):

| Estilo | Valores | Classes |
|---|---|---|
| `display` | 40/48, 600, -1% | `text-5xl font-seminegrito tracking-[-0.01em]` |
| `titulo/1` | 32/40, 600, -1% | `text-4xl font-seminegrito tracking-[-0.01em]` |
| `titulo/2` | 24/32, 600, -1% | `text-2xl font-seminegrito tracking-[-0.01em]` |
| `titulo/3` | 20/28, 600 | `text-xl font-seminegrito` |
| `titulo/4` | 18/24, 600 | `text-lg font-seminegrito` |
| `corpo/g`, `corpo/g-forte` | 16/24, 400 e 600 | `text-base`, `text-base font-seminegrito` |
| `corpo/m`, `corpo/m-forte` | 14/20, 400 e 600 | `text-sm`, `text-sm font-seminegrito` |
| `rotulo/m` | 14/20, 500 | `text-sm font-medio` |
| `rotulo/p` | 12/16, 500 | `text-xs font-medio` |
| `legenda` | 12/16, 400 | `text-xs` |
| `mono/m`, `mono/p` | 14/20 e 12/16, 500 | `font-mono text-sm font-medio`, `font-mono text-xs font-medio` |

O tamanho `3xl` do FeedSM é 28 px (o padrão do Tailwind é 30 px): a escala `--text-*` inteira é redefinida.

### 1.1 Bloco de tema proposto

Gerado das variáveis do arquivo nesta etapa (valores, aliases e modos). É proposta para `app/globals.css`; a Fase 4 confere e ajusta. A verificar na implementação: a ordem do `--color-*: initial` em relação ao `@theme inline` (a intenção é desligar a paleta padrão sem apagar as cores do FeedSM) e a forma de trocar o modo escuro.

```css
@import "tailwindcss";

/* 1. Primitivos: variáveis CSS comuns, fora do tema (não geram classes). */
:root {
  --prim-neutro-0: #FFFFFF;
  --prim-neutro-50: #F7F8FA;
  --prim-neutro-100: #EEF0F3;
  --prim-neutro-200: #DFE2E7;
  --prim-neutro-300: #C5CAD3;
  --prim-neutro-400: #9AA1AE;
  --prim-neutro-500: #5F6775;
  --prim-neutro-600: #4A5260;
  --prim-neutro-700: #3D4450;
  --prim-neutro-800: #272C36;
  --prim-neutro-900: #181C24;
  --prim-neutro-950: #0F1218;
  --prim-tinta-50: #F3F5F9;
  --prim-tinta-100: #E4E8F0;
  --prim-tinta-200: #C8D0DF;
  --prim-tinta-300: #A3AFC6;
  --prim-tinta-400: #7686A3;
  --prim-tinta-500: #566684;
  --prim-tinta-600: #3F4E6C;
  --prim-tinta-700: #2C3A57;
  --prim-tinta-800: #1E2B47;
  --prim-tinta-900: #15233F;
  --prim-tinta-950: #0D1730;
  --prim-brasa-100: #FDE6DD;
  --prim-brasa-300: #F8A98C;
  --prim-brasa-500: #F0623A;
  --prim-brasa-600: #C9441B;
  --prim-brasa-700: #A23512;
  --prim-brasa-900: #4E1A09;
  --prim-anil-50: #EEF2FE;
  --prim-anil-100: #DCE4FD;
  --prim-anil-300: #9DB4FA;
  --prim-anil-400: #7392F5;
  --prim-anil-600: #2F55D4;
  --prim-anil-700: #2443AE;
  --prim-anil-800: #1D3688;
  --prim-anil-900: #16224D;
  --prim-verde-50: #E8F5EE;
  --prim-verde-100: #CDEBD9;
  --prim-verde-300: #6FC596;
  --prim-verde-400: #3FA970;
  --prim-verde-600: #1B7A4A;
  --prim-verde-700: #14603A;
  --prim-verde-900: #0C3A23;
  --prim-ambar-50: #FEF5DC;
  --prim-ambar-100: #FCE9B2;
  --prim-ambar-300: #F2C54B;
  --prim-ambar-400: #E0A51A;
  --prim-ambar-600: #96590A;
  --prim-ambar-700: #7A4708;
  --prim-ambar-900: #3F2504;
  --prim-vermelho-50: #FDECEC;
  --prim-vermelho-100: #FAD4D4;
  --prim-vermelho-300: #F29C9C;
  --prim-vermelho-400: #E66A6A;
  --prim-vermelho-600: #C02B2B;
  --prim-vermelho-700: #9C1F1F;
  --prim-vermelho-900: #4F1010;
  --prim-ameixa-50: #F6EFF7;
  --prim-ameixa-100: #EADAEE;
  --prim-ameixa-300: #CFA3D9;
  --prim-ameixa-400: #B67CC4;
  --prim-ameixa-600: #7C3F8C;
  --prim-ameixa-700: #63306F;
  --prim-ameixa-900: #3A1B42;
}

/* 2. Cores semânticas por modo. Claro é o padrão. */
:root {
  --superficie-base: var(--prim-neutro-50);
  --superficie-elevada: var(--prim-neutro-0);
  --superficie-rebaixada: var(--prim-neutro-100);
  --superficie-sobreposta: var(--prim-neutro-0);
  --superficie-hover: var(--prim-neutro-100);
  --superficie-selecionada: var(--prim-anil-50);
  --superficie-inversa: var(--prim-neutro-900);
  --superficie-marca: var(--prim-tinta-900);
  --superficie-marca-hover: var(--prim-tinta-700);
  --superficie-veu: #0F121880;
  --texto-primario: var(--prim-neutro-900);
  --texto-secundario: var(--prim-neutro-600);
  --texto-terciario: var(--prim-neutro-500);
  --texto-desabilitado: var(--prim-neutro-400);
  --texto-inverso: var(--prim-neutro-0);
  --texto-link: var(--prim-anil-600);
  --texto-sobre-marca: var(--prim-neutro-0);
  --texto-sobre-marca-secundario: var(--prim-tinta-200);
  --borda-sutil: var(--prim-neutro-200);
  --borda-padrao: var(--prim-neutro-300);
  --borda-forte: var(--prim-neutro-500);
  --borda-foco: var(--prim-anil-600);
  --acao-primaria-fundo: var(--prim-tinta-900);
  --acao-primaria-fundo-hover: var(--prim-tinta-700);
  --acao-primaria-fundo-ativo: var(--prim-tinta-950);
  --acao-primaria-texto: var(--prim-neutro-0);
  --acao-perigo-fundo: var(--prim-vermelho-600);
  --acao-perigo-fundo-hover: var(--prim-vermelho-700);
  --acao-perigo-fundo-ativo: var(--prim-vermelho-900);
  --acao-perigo-texto: var(--prim-neutro-0);
  --acao-desabilitada-fundo: var(--prim-neutro-200);
  --marca-tinta: var(--prim-tinta-900);
  --marca-brasa: var(--prim-brasa-500);
  --estado-sucesso-fundo: var(--prim-verde-50);
  --estado-sucesso-borda: var(--prim-verde-300);
  --estado-sucesso-texto: var(--prim-verde-700);
  --estado-sucesso-solido: var(--prim-verde-600);
  --estado-alerta-fundo: var(--prim-ambar-50);
  --estado-alerta-borda: var(--prim-ambar-300);
  --estado-alerta-texto: var(--prim-ambar-700);
  --estado-alerta-solido: var(--prim-ambar-600);
  --estado-critico-fundo: var(--prim-vermelho-50);
  --estado-critico-borda: var(--prim-vermelho-300);
  --estado-critico-texto: var(--prim-vermelho-700);
  --estado-critico-solido: var(--prim-vermelho-600);
  --estado-informacao-fundo: var(--prim-anil-50);
  --estado-informacao-borda: var(--prim-anil-300);
  --estado-informacao-texto: var(--prim-anil-700);
  --estado-informacao-solido: var(--prim-anil-600);
  --estado-privado-fundo: var(--prim-ameixa-50);
  --estado-privado-borda: var(--prim-ameixa-300);
  --estado-privado-texto: var(--prim-ameixa-700);
  --estado-privado-solido: var(--prim-ameixa-600);
  --estado-neutro-fundo: var(--prim-neutro-100);
  --estado-neutro-borda: var(--prim-neutro-300);
  --estado-neutro-texto: var(--prim-neutro-700);
  --estado-neutro-solido: var(--prim-neutro-600);
  --estado-sobre-solido: var(--prim-neutro-0);
  --sombra-ambiente: #0F12181F;
}
[data-tema="escuro"] {
  --superficie-base: var(--prim-neutro-950);
  --superficie-elevada: var(--prim-neutro-900);
  --superficie-rebaixada: #0A0D12;
  --superficie-sobreposta: var(--prim-neutro-800);
  --superficie-hover: var(--prim-neutro-800);
  --superficie-selecionada: var(--prim-anil-900);
  --superficie-inversa: var(--prim-neutro-100);
  --superficie-marca: var(--prim-tinta-950);
  --superficie-marca-hover: var(--prim-tinta-800);
  --superficie-veu: #000000A6;
  --texto-primario: var(--prim-neutro-50);
  --texto-secundario: var(--prim-neutro-400);
  --texto-terciario: var(--prim-neutro-400);
  --texto-desabilitado: var(--prim-neutro-600);
  --texto-inverso: var(--prim-neutro-900);
  --texto-link: var(--prim-anil-300);
  --texto-sobre-marca: var(--prim-neutro-0);
  --texto-sobre-marca-secundario: var(--prim-tinta-300);
  --borda-sutil: var(--prim-neutro-800);
  --borda-padrao: var(--prim-neutro-700);
  --borda-forte: var(--prim-neutro-400);
  --borda-foco: var(--prim-anil-300);
  --acao-primaria-fundo: var(--prim-anil-300);
  --acao-primaria-fundo-hover: var(--prim-anil-100);
  --acao-primaria-fundo-ativo: var(--prim-anil-400);
  --acao-primaria-texto: var(--prim-neutro-950);
  --acao-perigo-fundo: var(--prim-vermelho-300);
  --acao-perigo-fundo-hover: var(--prim-vermelho-100);
  --acao-perigo-fundo-ativo: var(--prim-vermelho-400);
  --acao-perigo-texto: var(--prim-neutro-950);
  --acao-desabilitada-fundo: var(--prim-neutro-800);
  --marca-tinta: var(--prim-neutro-0);
  --marca-brasa: var(--prim-brasa-500);
  --estado-sucesso-fundo: var(--prim-verde-900);
  --estado-sucesso-borda: var(--prim-verde-700);
  --estado-sucesso-texto: var(--prim-verde-300);
  --estado-sucesso-solido: var(--prim-verde-400);
  --estado-alerta-fundo: var(--prim-ambar-900);
  --estado-alerta-borda: var(--prim-ambar-700);
  --estado-alerta-texto: var(--prim-ambar-300);
  --estado-alerta-solido: var(--prim-ambar-400);
  --estado-critico-fundo: var(--prim-vermelho-900);
  --estado-critico-borda: var(--prim-vermelho-700);
  --estado-critico-texto: var(--prim-vermelho-300);
  --estado-critico-solido: var(--prim-vermelho-400);
  --estado-informacao-fundo: var(--prim-anil-900);
  --estado-informacao-borda: var(--prim-anil-700);
  --estado-informacao-texto: var(--prim-anil-300);
  --estado-informacao-solido: var(--prim-anil-400);
  --estado-privado-fundo: var(--prim-ameixa-900);
  --estado-privado-borda: var(--prim-ameixa-700);
  --estado-privado-texto: var(--prim-ameixa-300);
  --estado-privado-solido: var(--prim-ameixa-400);
  --estado-neutro-fundo: var(--prim-neutro-800);
  --estado-neutro-borda: var(--prim-neutro-700);
  --estado-neutro-texto: var(--prim-neutro-300);
  --estado-neutro-solido: var(--prim-neutro-400);
  --estado-sobre-solido: var(--prim-neutro-950);
  --sombra-ambiente: #00000080;
}

/* 3. Densidade por modo. Confortável é o padrão. */
:root {
  --densidade-controle-altura: 2.75rem;
  --densidade-controle-padding-x: 1rem;
  --densidade-controle-espaco: 0.5rem;
  --densidade-linha-altura: 3.5rem;
  --densidade-celula-padding-x: 1rem;
  --densidade-cartao-padding: 1rem;
  --densidade-pilha-espaco: 1rem;
  --densidade-secao-espaco: 2rem;
  --densidade-texto-tamanho: 1rem;
  --densidade-texto-altura-linha: 1.5rem;
}
[data-densidade="compacta"] {
  --densidade-controle-altura: 2rem;
  --densidade-controle-padding-x: 0.75rem;
  --densidade-controle-espaco: 0.375rem;
  --densidade-linha-altura: 2.5rem;
  --densidade-celula-padding-x: 0.75rem;
  --densidade-cartao-padding: 0.75rem;
  --densidade-pilha-espaco: 0.5rem;
  --densidade-secao-espaco: 1.5rem;
  --densidade-texto-tamanho: 0.875rem;
  --densidade-texto-altura-linha: 1.25rem;
}

/* 4. Medidas de layout sem namespace do Tailwind: variáveis CSS comuns. */
:root {
  --layout-quebra-base: 22.5rem;
  --layout-conteudo-largura-maxima: 80rem;
  --layout-leitura-largura-maxima: 45rem;
  --layout-alvo-toque-minimo: 2.75rem;
  --layout-alvo-ponteiro-minimo: 1.5rem;
  --layout-coluna-lateral: 24rem;
  --layout-coluna-lateral-compacta: 20rem;
  --layout-coluna-estreita: 30rem;
  --layout-coluna-media: 40rem;
  --layout-coluna-larga: 50rem;
  --layout-navegacao-expandida: 15.5rem;
  --layout-navegacao-recolhida: 4rem;
  --layout-modal-largura: 30rem;
  --layout-modal-largura-media: 35rem;
  --layout-modal-largura-larga: 40rem;
  --layout-kanban-coluna: 16.5rem;
  --layout-kanban-coluna-larga: 17.5rem;
  --layout-aviso-mensagem-minima: 12.5rem;
}

/* 5. Desliga a paleta padrão do Tailwind (ordem a verificar, ver texto acima). */
@theme {
  --color-*: initial;
}

/* 6. Cores do tema apontam para as variáveis de modo (inline, para trocar com o modo). */
@theme inline {
  --color-superficie-base: var(--superficie-base);
  --color-superficie-elevada: var(--superficie-elevada);
  --color-superficie-rebaixada: var(--superficie-rebaixada);
  --color-superficie-sobreposta: var(--superficie-sobreposta);
  --color-superficie-hover: var(--superficie-hover);
  --color-superficie-selecionada: var(--superficie-selecionada);
  --color-superficie-inversa: var(--superficie-inversa);
  --color-superficie-marca: var(--superficie-marca);
  --color-superficie-marca-hover: var(--superficie-marca-hover);
  --color-superficie-veu: var(--superficie-veu);
  --color-texto-primario: var(--texto-primario);
  --color-texto-secundario: var(--texto-secundario);
  --color-texto-terciario: var(--texto-terciario);
  --color-texto-desabilitado: var(--texto-desabilitado);
  --color-texto-inverso: var(--texto-inverso);
  --color-texto-link: var(--texto-link);
  --color-texto-sobre-marca: var(--texto-sobre-marca);
  --color-texto-sobre-marca-secundario: var(--texto-sobre-marca-secundario);
  --color-borda-sutil: var(--borda-sutil);
  --color-borda-padrao: var(--borda-padrao);
  --color-borda-forte: var(--borda-forte);
  --color-borda-foco: var(--borda-foco);
  --color-acao-primaria-fundo: var(--acao-primaria-fundo);
  --color-acao-primaria-fundo-hover: var(--acao-primaria-fundo-hover);
  --color-acao-primaria-fundo-ativo: var(--acao-primaria-fundo-ativo);
  --color-acao-primaria-texto: var(--acao-primaria-texto);
  --color-acao-perigo-fundo: var(--acao-perigo-fundo);
  --color-acao-perigo-fundo-hover: var(--acao-perigo-fundo-hover);
  --color-acao-perigo-fundo-ativo: var(--acao-perigo-fundo-ativo);
  --color-acao-perigo-texto: var(--acao-perigo-texto);
  --color-acao-desabilitada-fundo: var(--acao-desabilitada-fundo);
  --color-marca-tinta: var(--marca-tinta);
  --color-marca-brasa: var(--marca-brasa);
  --color-estado-sucesso-fundo: var(--estado-sucesso-fundo);
  --color-estado-sucesso-borda: var(--estado-sucesso-borda);
  --color-estado-sucesso-texto: var(--estado-sucesso-texto);
  --color-estado-sucesso-solido: var(--estado-sucesso-solido);
  --color-estado-alerta-fundo: var(--estado-alerta-fundo);
  --color-estado-alerta-borda: var(--estado-alerta-borda);
  --color-estado-alerta-texto: var(--estado-alerta-texto);
  --color-estado-alerta-solido: var(--estado-alerta-solido);
  --color-estado-critico-fundo: var(--estado-critico-fundo);
  --color-estado-critico-borda: var(--estado-critico-borda);
  --color-estado-critico-texto: var(--estado-critico-texto);
  --color-estado-critico-solido: var(--estado-critico-solido);
  --color-estado-informacao-fundo: var(--estado-informacao-fundo);
  --color-estado-informacao-borda: var(--estado-informacao-borda);
  --color-estado-informacao-texto: var(--estado-informacao-texto);
  --color-estado-informacao-solido: var(--estado-informacao-solido);
  --color-estado-privado-fundo: var(--estado-privado-fundo);
  --color-estado-privado-borda: var(--estado-privado-borda);
  --color-estado-privado-texto: var(--estado-privado-texto);
  --color-estado-privado-solido: var(--estado-privado-solido);
  --color-estado-neutro-fundo: var(--estado-neutro-fundo);
  --color-estado-neutro-borda: var(--estado-neutro-borda);
  --color-estado-neutro-texto: var(--estado-neutro-texto);
  --color-estado-neutro-solido: var(--estado-neutro-solido);
  --color-estado-sobre-solido: var(--estado-sobre-solido);
  --color-sombra-ambiente: var(--sombra-ambiente);
}

/* 7. Tema: valores fixos. */
@theme {
  --font-*: initial;
  --font-interface: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;
  /* O preflight lê --default-font-family, que aponta para --font-sans; sem --font-sans, a fonte do corpo vem daqui (a verificar). */
  --default-font-family: var(--font-interface);
  --default-mono-font-family: var(--font-mono);

  --text-*: initial;
  --text-xs: 0.75rem;
  --text-xs--line-height: 1rem;
  --text-sm: 0.875rem;
  --text-sm--line-height: 1.25rem;
  --text-base: 1rem;
  --text-base--line-height: 1.5rem;
  --text-lg: 1.125rem;
  --text-lg--line-height: 1.5rem;
  --text-xl: 1.25rem;
  --text-xl--line-height: 1.75rem;
  --text-2xl: 1.5rem;
  --text-2xl--line-height: 2rem;
  --text-3xl: 1.75rem;
  --text-3xl--line-height: 2.25rem;
  --text-4xl: 2rem;
  --text-4xl--line-height: 2.5rem;
  --text-5xl: 2.5rem;
  --text-5xl--line-height: 3rem;

  --font-weight-*: initial;
  --font-weight-regular: 400;
  --font-weight-medio: 500;
  --font-weight-seminegrito: 600;

  --spacing: 0.25rem;

  --radius-*: initial;
  --radius-nenhum: 0;
  --radius-pp: 0.125rem;
  --radius-p: 0.25rem;
  --radius-m: 0.375rem;
  --radius-g: 0.5rem;
  --radius-gg: 0.75rem;
  --radius-total: calc(infinity * 1px);

  /* md 48rem, lg 64rem, xl 80rem e 2xl 96rem já são os padrões do Tailwind e iguais às quebras do FeedSM. */
  --breakpoint-sm: initial;

  --shadow-*: initial;
  --shadow-1: 0 1px 2px 0 var(--sombra-ambiente);
  --shadow-2: 0 4px 12px 0 var(--sombra-ambiente);
  --shadow-3: 0 12px 32px 0 var(--sombra-ambiente);

  --ease-*: initial;
  --ease-padrao: cubic-bezier(0.2, 0, 0, 1);
  --ease-entrada: cubic-bezier(0, 0, 0, 1);
  --ease-saida: cubic-bezier(0.3, 0, 1, 1);

  --transition-duration-*: initial;
  --transition-duration-instantanea: 100ms;
  --transition-duration-rapida: 150ms;
  --transition-duration-media: 200ms;
  --transition-duration-lenta: 300ms;
}
```

Notas:

1. `--radius-total` usa `calc(infinity * 1px)`, o mesmo valor que a classe `rounded-full` gera no Tailwind 4.3.5 (conferido em `dist/lib.js`).
2. `--sombra-ambiente` é cor de sombra, não cor de interface; está no tema só para o Figma e o código terem o mesmo nome. Pode sair do `@theme inline` se a Fase 4 preferir não gerar `bg-sombra-ambiente`.
3. Os valores em rem supõem a raiz de 16 px.
4. `--font-*: initial` apaga o `--font-sans` padrão, e o `theme.css` do Tailwind 4.3.5 define `--default-font-family: --theme(--font-sans, initial)`, que o preflight usa no `html`. Por isso o bloco redefine `--default-font-family` e `--default-mono-font-family`; o efeito no navegador fica a verificar na Fase 4.

## 2. Anatomia dos componentes centrais

Lida das ligações de variável dos componentes na página 03. No Figma, a página 10 mostra uma instância de cada um ao lado das notas.

| Componente (nó) | Medidas | Cores | Texto | Comportamento |
|---|---|---|---|---|
| `Botao` (`4:103`, padrão `4:5`) | Altura mínima `densidade/controle/altura`; padding horizontal `densidade/controle/padding-x`, vertical 0; espaço ícone e rótulo `densidade/controle/espaco`; raio `m` | `acao/primaria/fundo`, `acao/primaria/texto` (e os equivalentes de cada tipo) | `rotulo/m` | Carregando: `aria-busy` e `aria-disabled`, sem sair da ordem de tabulação |
| `CampoTexto` (`5:81`) | Linha do rótulo com espaço `espaco/1`; controle com altura mínima e padding da densidade, espaço `espaco/2`, raio `m` | Fundo `superficie/elevada`, borda 1 px `borda/forte`, exemplo `texto/terciario`, ajuda `texto/secundario` | Rótulo `rotulo/m`, valor `corpo/m`, ajuda `legenda` | Erro com borda e mensagem em `estado/critico`, sempre com ícone (`5:80`) |
| `EtiquetaEstado` (`6:685`) | Padding `espaco/0-5` por `espaco/2`; espaço `espaco/1`; raio `p` | `estado/<tom>/fundo`, `borda` e `texto` | `rotulo/p` | Ícone de 12 px e texto em todas as 29 variantes |
| `PrazoPedido` (`159:85786`) | Sem fundo; espaço `espaco/2`; ícone de 16 px | No prazo em `texto/secundario`; pausado e atrasado nas cores de estado | `corpo/m` | RF-228: data e estado, nunca porcentagem |
| `CartaoKanban` (`7:494`) | Largura `layout/kanban/coluna-larga`; padding `espaco/4`; espaço `espaco/3`; raio `m` | Fundo `superficie/elevada`, borda `borda/padrao`, sombra `elevacao/1` | Número `mono/p`, título `corpo/m-forte`, meta `legenda` | Arrasto por teclado: Espaço, setas, Espaço, Esc; `M` abre Mover para |
| `Toast` (`10:968`) | Padding `espaco/4` por `espaco/3`; espaço `espaco/3`; raio `m`; sombra `elevacao/3` | Fundo `superficie/inversa`, borda `estado/<tom>/solido`, texto `texto/inverso` | `corpo/m`, ação `corpo/m-forte` | `role="status"` ou `role="alert"`; nunca recebe foco; 6 s, ou 10 s com ação |
| `Modal` (`10:893`) | Largura `layout/modal/largura` (também `-media` e `-larga`); raio `g`; cabeçalho padding `espaco/6` por `espaco/4`; corpo padding `espaco/6`, espaço `espaco/4` | Fundo `superficie/sobreposta`, sombra `elevacao/3`, véu `superficie/veu`, divisória `borda/sutil` | Título `titulo/4`, corpo `corpo/m` | `dialog` com `aria-modal`; foco preso; Esc fecha; foco volta a quem abriu |
| `LinhaTabela` (`7:692`) | Altura mínima `densidade/linha/altura`; célula com padding `densidade/celula/padding-x` e espaço `espaco/2` | Fundo `superficie/elevada`, borda inferior `borda/sutil`, hover `superficie/hover`, selecionada `superficie/selecionada` | Número `mono/m` em `texto/link`, assunto `corpo/m` | Abaixo de 768 px a tabela vira lista de cartões |

## 3. Quebras e grade

| Faixa | Largura | Colunas | Margem | Calha | Comportamento |
|---|---|---|---|---|---|
| base | desde 360 px | 4 | 16 px | 16 px | Uma coluna; navegação em gaveta; kanban com uma coluna por vez e rolagem horizontal; tabela vira lista de cartões |
| md | desde 768 px | 8 | 24 px | 24 px | Formulários em duas colunas; kanban com duas a três colunas visíveis |
| lg | desde 1024 px | 12 | 24 px | 24 px | Navegação do atendimento recolhida (64 px, ícones e sigla do grupo); registro com painel lateral; densidade compacta permitida |
| xl | desde 1280 px | 12 | 32 px | 24 px | Navegação expandida (248 px); fila com todas as colunas. Largura de referência de cada TELA |
| 2xl | desde 1536 px | 12 | 32 px | 24 px | Conteúdo de leitura para em 1280 px e centraliza; fila e kanban usam a largura toda |

Cada TELA tem quadro de 1280 px; as principais também têm 1536 e 360 px (coluna Estados do `mapa-de-telas.md`).

## 4. Foco e teclado

- Anel de foco: 2 px na cor da superfície e 2 px em `borda/foco` (estilo `foco/anel`). Proposta no código: `outline: 2px solid var(--color-borda-foco); outline-offset: 2px;` em `:focus-visible`, porque o contorno aparece no modo de alto contraste do sistema e a sombra não.
- Ordem de foco: `Ir para o conteúdo`, navegação lateral, barra superior, conteúdo (título, ações, abas, corpo, painel de resumo). Na troca de rota o foco vai para o `h1`.
- Alvo mínimo: 44 px na densidade confortável e 32 px na compacta (só a partir de 1024 px).
- Exceção registrada: o `ItemNav` em foco usa traço interno de 2 px em `texto/sobre-marca` sobre `superficie/marca` (15,62:1), e não o estilo `foco/anel`, porque o anel padrão some sobre o fundo Tinta da navegação. Proposta no código: `outline: 2px solid var(--color-texto-sobre-marca); outline-offset: -2px;`.
- Componentes clicáveis sem variante de foco desenhada: `Migalhas` (links), `Paginacao` (números de página), `ItemNotificacao`, `LinhaTarefa` e `EventoCalendario`. Ficam cobertos pela regra geral (contorno em `:focus-visible` em todo elemento interativo); a variante `estado=foco` deles fica para o próximo passe da biblioteca.
- Alvo de toque das `Migalhas` em 360: o desenho tem 24 px de altura; na implementação cada link ganha área de clique de 44 px de altura (respiro vertical), sem mudar o desenho.
- Amostras de foco na página 10: `Botao` (`4:13`), `CampoTexto` (`5:49`), `Aba` (`7:704`) e `CartaoKanban` (`7:382`).

| Tecla | Ação | Onde |
|---|---|---|
| `Ctrl` + `K` | Abre a busca global | Barra superior do atendimento |
| `N` | Criação rápida de incidente | Ao lado de `Novo incidente` |
| `Ctrl` + `Enter` | Envia a nota ou cria o incidente | Editor de nota e criação rápida |
| `Esc` | Fecha painel, menu ou modal, ou cancela o arrasto; devolve o foco | Todos os sobrepostos |
| `Espaço`, setas, `Espaço`, `Esc` | Pega, move, solta ou cancela o cartão | TELA-102 a TELA-104 (`M` abre Mover para) |
| `J`, `K`, `A`, `R` | Próximo, anterior, aprovar, rejeitar | Central de aprovações (TELA-111) |
| Setas, `Home`, `End` | Trocam de aba; `Tab` entra no painel | Componente `Aba` (PADRAO-03) |

Atalhos de uma tecla só valem fora de campos de texto e podem ser desligados no perfil (RN-773, WCAG 2.1.4). Todo atalho tem botão visível equivalente. As regras de teclado e de leitor de tela são especificação: ainda não foram testadas com tecnologia assistiva.

### 4.1 Estados de dados (PADRAO-05)

Toda região que carrega dados aplica o PADRAO-05 (`padroes.md`, seção 6): esqueleto (`Esqueleto` nos tipos `linha`, `cartao` e `texto`) só depois de 300 ms, com `aria-busy="true"` na região; `EstadoVazio` nos tipos `vazio`, `sem-resultados`, `erro` e `sem-permissao`, no lugar exato do conteúdo e só na região que falhou. Isso vale também para as telas que não têm quadro de estado desenhado, entre elas as de maior uso: TELA-107, 108, 109, 110, 200, 206, 209, 218 e 250. Quadros de referência: TELA-101 (`42:2300` vazio, `42:2491` sem resultados, `42:2697` carregando, `42:2961` erro, `42:3153` sem permissão), TELA-100 (`190:42117` carregando, `190:42640` erro) e TELA-105 (`190:43101` carregando, `190:43535` erro), estes quatro da etapa 3B-5.

## 5. Ativos

| Ativo | Onde está | Como usar |
|---|---|---|
| Logotipo, símbolo e variações | `docs/11-design/marca`: 13 SVG (horizontal, vertical, compacto e símbolo, cada um em cor, negativo e monocromático, e `favicon.svg`) | Usar o SVG versionado; não exportar de novo do Figma. Regras em `guia-de-marca.md` |
| Favicon e ícones do app | `docs/11-design/marca`: 7 PNG (favicon 16, 32 e 48; `apple-touch-icon-180`; ícone do app 192, 512 e 512 mascarável) | Local e nomes conforme a convenção de metadados do Next.js 16: a verificar em `node_modules/next/dist/docs` na Fase 4 |
| Ícones de interface | Página 03, componentes `icone/<nome-no-lucide>` (89 no arquivo) | Usar a Lucide pelo mesmo nome; tamanho e traço na seção 12 de `fundamentos-e-tokens.md` |
| Fontes | IBM Plex Sans e IBM Plex Mono | Servidas pelo próprio app (licença OFL); forma de carregar a definir na Fase 4 |
| Imagens e ilustrações | Não há | Estado vazio usa ícone e texto |

## 6. Notas para o modo Dev

1. Cada TELA é um quadro de topo com nome `TELA-nnn Nome | rota | largura modo` (por exemplo `TELA-100 Visão geral do agente | /atendimento | 1280 claro`). O `mapa-de-telas.md` é a fonte única dos IDs, rotas, perfis, RF e nós.
2. Inspecione com as variáveis ligadas: o painel mostra a sintaxe WEB (`var(--color-...)`, `var(--radius-...)`). Valor solto em tela é erro e deve ser apontado ao Designer.
3. Componentes têm descrição no próprio componente (página 03); comportamento em `componentes.md` e `padroes.md`.
4. Os textos das telas são conteúdo real de exemplo, com "agora" em sexta 04/12/2026 14:12 (P-054) e números da RN-654.
5. Protótipos: página 09 e fluxos nas páginas 05, 06 e 07 (`prototipos-e-fluxos.md`).
6. Depois do G3 (aprovado com ressalvas) e das correções da etapa 3B-5, os quadros de topo das telas do MVP nas páginas 05 a 08 devem ser marcados como prontos para desenvolvimento no modo Dev. A marcação não foi feita: a API de plugins lê `devStatus` (hoje `null` nos quadros), mas recusa a escrita ("set node.devStatus is not yet supported", conferido em 10/12/2026). A verificar: marcar à mão no Figma (botão "Marcar como pronto para desenvolvimento" de cada quadro ou seção), por quem tiver acesso de edição; a TELA-035 (folha de padrão, sem fase) fica de fora.
