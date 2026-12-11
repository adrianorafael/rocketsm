# Protótipo HTML da Fase 4

Conversão das telas do Figma (arquivo `8BWZwPyLpRqwpVbzWirW8K`, mapa em
`docs/11-design/mapa-de-telas.md`) em HTML estático navegável. Serve para conferir a
fidelidade antes do portão G4; não é o aplicativo e não substitui `app/`. O relatório de
fidelidade está em `docs/11-design/fidelidade-fase-4.md`.

## Como abrir

Abra `prototipo-html/index.html` direto no navegador (arquivo local, `file://`). Não há
servidor, rede nem dependência em tempo de execução: CSS, fontes, ícones e o JavaScript
mínimo estão dentro da pasta. O repositório não tem `serve` nem outro servidor instalado,
e nada precisa ser instalado.

- `index.html` é um índice de apoio (não é tela do Figma): lista os seis pontos de partida
  dos fluxos, os desvios sem gatilho e todos os quadros convertidos.
- Tema escuro: acrescente `?tema=escuro` ao endereço de qualquer tela. Os links internos
  carregam o parâmetro.
- Cada tela é um quadro do Figma: `telas/tela-<nnn>-<estado>.html`. O `<body>` traz
  `data-no` com o nó do Figma.

## Interações

- Links e botões com `data-interacao` levam ao quadro convertido. As reações do Figma
  estão todas entre eles: a conferência do G4 achou todas menos duas (as abas Atividade
  de `114:61087` e `114:61694`), que entraram depois (PEND-083). Nem toda marcação é
  reação do Figma: há também navegação do cabeçalho e ações do cabeçalho do registro
  repetidas nos quadros derivados. Além deles, a navegação lateral e as migalhas levam
  ao quadro convertido correspondente, quando existe; o resto não navega (`href="#"`
  ou botão sem ação).
- Abaixo de 768 px, o que só existe no 360 do Figma tem a classe `so-estreito`; o que o
  360 esconde mas o leitor de tela precisa (o `h1` da fila, do calendário e da central
  de aprovações), `oculto-estreito`; o que o 360 tira da tela, `some-estreito`; ações
  em pilha, `pilha-estreita`. As migalhas viram um link de volta ao nível de cima.
- Diálogos usam `<dialog>` nativo aberto com `showModal()`: o foco fica preso no diálogo e
  Esc leva ao mesmo destino do botão Voltar ou Cancelar do quadro.
- Abas: setas, Home e End movem o foco entre as abas; Enter segue o link da aba.
- "Enviando pedido" (TELA-015) avança sozinho em 1,5 s, como o `AFTER_TIMEOUT` do Figma.
- Ao trocar de quadro, o foco vai para o título `h1` (handoff, seção 4).
- Abaixo de 768 px (quadros de 360 do Figma): o botão Menu mostra e esconde a navegação
  (Esc fecha); na administração, o seletor "Seção da administração" leva ao quadro da
  seção, quando existe; diálogos ocupam a tela inteira.

## Como gerar de novo

As telas são geradas por `_fonte/` (Node, sem dependência):

```bash
node prototipo-html/_fonte/gerar.mjs            # tema.css, telas/*.html e index.html
node prototipo-html/_fonte/capturar.mjs <pasta> <1280|360> <claro|escuro> [filtro]
node prototipo-html/_fonte/transbordo.mjs [larguras] [temas] [filtro]
```

- `_fonte/tema.mjs` lê o bloco `@theme` de `docs/11-design/handoff.md` e escreve
  `assets/tema.css` (variáveis CSS, claro e escuro). Não edite `tema.css` à mão.
- `_fonte/mapa.mjs` liga cada nó do Figma ao arquivo HTML.
- `_fonte/telas/portal.mjs`, `atendimento.mjs`, `mudancas.mjs` e `administracao.mjs`
  montam as telas das páginas 05, 06 (atendimento e mudanças) e 07 do Figma; `_fonte/base.mjs` tem os componentes.
- `_fonte/capturar.mjs` usa o Playwright já instalado para capturar cada tela e comparar
  com `figma-<nó>.png` na mesma pasta (capturas do Figma por `get_screenshot`; a 360 px
  e no escuro, `figma-<nó de 1280>-360.png`, `-escuro.png` e `-360-escuro.png`). Em
  quadro com diálogo, mede também só o recorte do diálogo. Não grava nada dentro do
  repositório.
- `_fonte/transbordo.mjs`, também pelo Playwright, mede em 12 larguras (360 a 1440),
  claro e escuro, a rolagem lateral do documento e o conteúdo que sai da borda da
  própria caixa (PEND-097); sai com código 1 se achar algum caso.

## Licenças de terceiros

| Item | Versão | Licença | Arquivo |
| --- | --- | --- | --- |
| Ícones Lucide (`lucide-static`), SVG embutido em `_fonte/icones.mjs` | 1.89.0 | ISC (com a parte herdada do Feather sob MIT) | `assets/LICENSE-lucide.txt` |
| IBM Plex Sans e IBM Plex Mono (subconjunto Latin1, woff2) | Sans 2.0.0, Mono 2.5.0 | SIL Open Font License 1.1 | `assets/fontes/OFL-IBM-Plex.txt` |

A marca em `assets/marca/` é cópia de `docs/11-design/marca/`.

## Dados

Todos os nomes, e-mails, endereços e números são fictícios e vêm do Figma (Aurora
Alimentos, `aurora.example`). O `@` dos e-mails está escrito como `&#64;` no HTML para o
varredor de segredos.
