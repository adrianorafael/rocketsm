# Guia de marca do FeedSM

Este guia explica a marca FeedSM e como usá-la. A versão visual, com desenhos e exemplos, está na página `01 Marca` do [arquivo Figma](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K). Os arquivos prontos para uso estão em `marca/`.

## 1. Conceito

O nome junta duas ideias: feed, um fluxo contínuo de informação e retorno, e SM, de service management (gestão de serviços). No produto, cada registro tem uma linha do tempo com tudo o que aconteceu, e cada pessoa tem um feed com o que mudou e pede a sua atenção.

O símbolo é a letra F desenhada como uma linha do tempo:

- a haste vertical é o eixo do tempo;
- as duas barras são entradas do feed;
- o ponto é a atualização mais recente, o retorno;
- os terminais cortados a 45 graus apontam para a frente.

O mesmo ponto, na mesma cor, aparece na interface para marcar o que é novo no feed. A marca e o produto usam o mesmo sinal para a mesma ideia.

## 2. As três direções consideradas

| Direção | Ideia | Pontos fortes | Riscos |
|---|---|---|---|
| A. Linha do tempo (escolhida) | O F como linha do tempo, com um ponto de retorno. | Letra reconhecível, gesto próprio (o corte e o ponto), funciona em 16 px e em uma cor. | Monogramas com F são comuns: o corte e o ponto precisam ser mantidos sempre. |
| B. Ida e volta | Dois ganchos iguais, um girado 180 graus em relação ao outro: o pedido que vai e a resposta que volta. Juntos sugerem o S de service. | Conta a ideia de fluxo com simetria rotacional. | Lembra ícones de sincronização e marcas de pagamento; a leitura como S é fraca; depende de duas cores para separar os ganchos. |
| C. Cartão do feed | Um cartão com linhas de texto e um ponto de novidade no canto. | Entendimento imediato. | É um ícone de interface, não uma marca; lembra aplicativos de mensagens e de notas; a 16 px as linhas viram borrão. |

## 3. Por que a direção A

1. É a única das três que continua sendo ela mesma a 16 px, em uma cor e sem o nome ao lado.
2. Carrega o nome (F de Feed) e a ideia (linha do tempo com um ponto de retorno) na mesma forma, sem ilustrar nada.
3. O ponto vira elemento de sistema: na interface, o mesmo ponto Brasa marca o que é novo no feed.
4. Não usa nenhum dos recursos comuns do setor: raio, engrenagem, anel, balão de fala, verde ou azul médio. Ver `originalidade.md`.
5. É 2D pura: um polígono de 11 vértices e um círculo. Sem degradê, sombra, bisel ou perspectiva.

Refinamentos em relação ao esboço: todas as arestas retas caem em coordenadas pares do grid de 32 unidades, para que a 16 px cada borda caia em pixel inteiro; a fenda entre as barras foi fixada em 2 unidades (1 px em 16 px); o conjunto foi deslocado 1 unidade para a direita, para compensar o peso da haste.

## 4. Construção geométrica

O símbolo é desenhado em um grid de 32 por 32 unidades, com módulo de 2.

| Elemento | Medida |
|---|---|
| Caminho do F | `M6 4 H28 L22 10 H12 V12 H22 L16 18 H12 V28 H6 Z` |
| Haste | 6 de largura, de y 4 a y 28 (24 de altura) |
| Barras | 6 de espessura. Superior de x 6 a x 28; média de x 12 a x 22 |
| Fenda entre as barras | 2 unidades |
| Cortes | 45 graus nos dois terminais. O canto inferior da barra de cima (x 22) alinha com o canto superior direito da barra do meio |
| Ponto | Círculo de diâmetro 6 (igual à espessura da haste), com centro em (25, 25). Alinha à direita com a barra superior e embaixo com a haste |
| Margens no grid | 6 à esquerda e 4 à direita, porque a massa está na haste |

A 16 px, a haste e as barras têm 3 px, a fenda tem 1 px e o ponto tem 3 px.

No logotipo, o nome é composto em IBM Plex Sans: "Feed" em seminegrito (600) e "SM" em regular (400), com altura de maiúscula de 14 unidades, centrada na altura do símbolo. A distância entre o símbolo e o nome é de 8 unidades. Nos arquivos SVG o nome está convertido em curvas, então não depende de fonte instalada.

## 5. Assinaturas

| Assinatura | Uso | Arquivos |
|---|---|---|
| Símbolo | Espaços pequenos ou quadrados, quando o nome FeedSM já aparece por perto. | `simbolo.svg`, `simbolo-negativo.svg`, `simbolo-monocromatico.svg` |
| Logotipo horizontal | Uso preferencial: cabeçalho, e-mail, documento. | `logotipo-horizontal.svg`, `logotipo-horizontal-negativo.svg`, `logotipo-horizontal-monocromatico.svg` |
| Logotipo vertical | Capas e telas de entrada, quando há altura e pouca largura. | `logotipo-vertical.svg`, `logotipo-vertical-negativo.svg`, `logotipo-vertical-monocromatico.svg` |
| Logotipo compacto | Símbolo e "SM": cabeçalho em 360 px e barra lateral. | `logotipo-compacto.svg`, `logotipo-compacto-negativo.svg`, `logotipo-compacto-monocromatico.svg` |

Versões de cor:

| Versão | Quando usar | Cores |
|---|---|---|
| Positiva | Sobre branco e fundos claros. | Tinta e ponto Brasa |
| Negativa | Sobre Tinta e fundos escuros. | Branco e ponto Brasa |
| Monocromática | Quando a impressão ou o fundo não permitem duas cores (carimbo, gravação, fundo colorido de terceiros). | Uma cor só. O arquivo usa `currentColor`: a marca assume a cor do texto do lugar onde for inserida. Se for aberta sozinha, aparece em preto |

## 6. Cores da marca

| Cor | Valor | Uso |
|---|---|---|
| Tinta | `#15233F` (RGB 21, 35, 63) | Símbolo, logotipo, navegação do atendimento, botão primário. Contraste com branco: 15,6:1 |
| Brasa | `#F0623A` (RGB 240, 98, 58) | Ponto do símbolo e marcador de novidade. Nunca em texto: sobre branco dá 3,22:1, suficiente para elemento gráfico (mínimo de 3:1) e insuficiente para texto (mínimo de 4,5:1) |
| Branco | `#FFFFFF` | Fundo preferencial da marca e cor do símbolo na versão negativa |
| Névoa | `#F7F8FA` | Fundo de página da interface |

Proporção de uso em qualquer peça: cerca de 70% de brancos e neutros, 25% de Tinta e até 5% de Brasa. Contraste da Brasa sobre a Tinta: 4,84:1. A paleta completa da interface está em `fundamentos-e-tokens.md`.

## 7. Tipografia

IBM Plex Sans para toda a interface e para o logotipo. IBM Plex Mono como apoio, só em números de registro, códigos e atalhos. As duas têm licença SIL Open Font License.

Motivos da escolha:

1. Foi desenhada para interface densa: altura-x generosa e formas abertas mantêm a leitura a 12 e 14 px, os tamanhos da fila e do kanban.
2. Distingue bem I, l, 1, 0 e O, o que importa em números como INC0004512 e RITM0001311.
3. Tem algarismos tabulares, para colunas de prazo e contagem alinhadas.
4. Cobre todo o português, com acentos bem resolvidos.
5. Os terminais retos e os cortes angulares conversam com os cortes de 45 graus do símbolo.
6. Tem uma irmã monoespaçada com o mesmo desenho, o que evita uma terceira família.

## 8. Área de respiro

O respiro mínimo é a espessura da haste: 6 unidades do grid, um quarto da altura do símbolo, em todos os lados. Nada entra nessa área: texto, borda, foto ou outro logotipo. Os arquivos SVG do símbolo já trazem o grid completo de 32 unidades; os dos logotipos são recortados na arte, então o respiro deve ser dado no leiaute.

## 9. Tamanho mínimo

| Assinatura | Tela | Impresso |
|---|---|---|
| Símbolo | 16 px | 5 mm |
| Logotipo compacto | 16 px de altura | 6 mm |
| Logotipo horizontal | 20 px de altura | 8 mm |
| Logotipo vertical | 48 px de altura | 16 mm |

Abaixo de 20 px de altura, use o símbolo ou a versão compacta, nunca o logotipo horizontal reduzido. Os valores de impresso são recomendação de projeto e não foram testados em prova de impressão.

## 10. Teste de leitura

O símbolo foi testado a 16, 24, 32, 48 e 96 px e o logotipo horizontal a 20 e 32 px de altura, nas três versões (página `01 Marca`, seção 7). Os PNG exportados foram abertos e conferidos, inclusive o de 16 px ampliado, sobre fundo claro e escuro: o F e o ponto continuam distintos e as bordas retas caem em pixel inteiro. O teste foi feito por inspeção visual da designer, sem teste com outras pessoas.

## 11. Ícone de aplicativo e favicon

O ladrilho usa Tinta no fundo, símbolo branco e ponto Brasa, e funciona em abas claras e escuras. O raio do canto é 18,75% do lado (6 em 32).

| Arquivo | Tamanho | Uso |
|---|---|---|
| `favicon.svg` | vetorial | Favicon principal |
| `favicon-16.png`, `favicon-32.png`, `favicon-48.png` | 16, 32 e 48 px | Alternativa para navegadores sem suporte a SVG. Cantos arredondados, fundo transparente fora do ladrilho |
| `apple-touch-icon-180.png` | 180 px | iOS. Quadrado opaco, sem cantos arredondados: o sistema aplica a própria máscara |
| `icone-app-192.png`, `icone-app-512.png` | 192 e 512 px | Manifesto do aplicativo web (`purpose: any`) |
| `icone-app-maskable-512.png` | 512 px | Manifesto do aplicativo web (`purpose: maskable`). Fundo sangrado e símbolo dentro do círculo central de 80%, que é a zona segura das máscaras |

Exemplo de uso no HTML:

```html
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon-180.png">
```

## 12. Aplicações

Exemplos na página `01 Marca`, seção 11:

- Cabeçalho do portal: logotipo horizontal a 24 px de altura no cabeçalho largo e versão compacta a 20 px no cabeçalho de 360 px. Cada portal pode trocar o logotipo pela marca da empresa; o FeedSM aparece como padrão.
- Tela de entrada: a marca fica no painel Tinta, à esquerda, em versão negativa. Em telas estreitas o painel vira uma faixa no topo.
- E-mail de notificação: logotipo horizontal positivo a 24 px no topo, sobre branco.
- Documento (A4): logotipo horizontal no cabeçalho, com um fio Tinta de 2 px, e símbolo a 16 px no rodapé.

Texto alternativo: quando a marca é link para o início, o texto alternativo é "FeedSM, ir para o início". Quando é só identificação, "FeedSM". Quando o nome já está escrito ao lado, o símbolo é decorativo e fica com texto alternativo vazio.

## 13. Usos proibidos

1. Não distorcer nem esticar.
2. Não trocar as cores. A Brasa é só do ponto.
3. Não girar nem inclinar.
4. Não remover o ponto: ele faz parte do símbolo.
5. Não usar a versão positiva sobre fundo escuro. Use a negativa.
6. Não aplicar sombra, brilho, bisel, contorno ou degradê.
7. Não redigitar o nome em outra fonte nem mudar os pesos de "Feed" e "SM".
8. Não usar a Brasa em texto nem como cor de fundo de áreas grandes.

Na dúvida, use os arquivos de `marca/` sem alterar.

## 14. Arquivos em `marca/`

13 arquivos SVG: `simbolo`, `logotipo-horizontal`, `logotipo-vertical` e `logotipo-compacto`, cada um em três versões (sem sufixo, `-negativo` e `-monocromatico`), mais `favicon.svg`.

7 arquivos PNG: `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon-180.png`, `icone-app-192.png`, `icone-app-512.png` e `icone-app-maskable-512.png`.

Os SVG são limpos: só formas básicas (`path`, `circle`, `rect` e grupo), sem metadados de editor, com `viewBox`, `role="img"` e título acessível. No Figma, as mesmas assinaturas são componentes (`marca/simbolo/positivo` e assim por diante) na página `01 Marca`.
