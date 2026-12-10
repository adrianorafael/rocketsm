# Design do FeedSM (Fase 3)

Arquivo Figma: [FeedSM: Design System e Telas](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K)

- Link: https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K
- fileKey: `8BWZwPyLpRqwpVbzWirW8K`
- Situação: portão G3 aprovado com ressalvas (`revisao-g3.md`) e ressalvas corrigidas na etapa 3B-5 (seção "Correções da Designer" do mesmo arquivo). Todas as páginas, de `00` a `10`, estão preenchidas.
- Data de referência dos textos das telas: sexta 04/12/2026 às 14:12 (P-054). Última atualização deste documento: 10/12/2026.

## O que há nesta pasta

| Arquivo | Conteúdo |
|---|---|
| `README.md` | Este documento: link do Figma, estrutura das páginas e como navegar. |
| `mapa-de-telas.md` | Fonte única dos identificadores `TELA-nnn`: rota, perfis, RF, página, nó de 1280 px, estados e fase de cada uma das 123 telas. Conferido no Figma na 3B-4b. |
| `guia-de-marca.md` | A marca FeedSM: conceito, construção, assinaturas, cores, tipografia, respiro, tamanho mínimo, aplicações, usos proibidos e lista de arquivos. |
| `originalidade.md` | Pesquisa de referências do setor, o que foi evitado, limites da pesquisa e verificações pendentes. |
| `fundamentos-e-tokens.md` | Todas as variáveis do Figma com valor claro e escuro, nome para o Tailwind 4 e razões de contraste. |
| `componentes.md` | Catálogo dos componentes: variantes, estados, propriedades e regras de uso, com as correções de cada etapa. |
| `padroes.md` | Os sete padrões de composição da página 04. |
| `telas-portal-acesso-e-sistema.md` | Telas de acesso, portal do usuário e sistema (página 05). |
| `telas-atendimento.md` | Telas do atendimento (página 06). |
| `telas-administracao-e-relatorios.md` | Telas de administração e relatórios (páginas 07 e 08). |
| `heuristicas-aplicadas.md`, `heuristicas-atendimento.md`, `heuristicas-administracao-e-relatorios.md` | Como as telas atendem as heurísticas de Nielsen e os princípios de Gestalt usados. |
| `prototipos-e-fluxos.md` | Os quatro protótipos navegáveis (J-01 a J-04): pontos de partida, interações, caminho feliz, desvios e limites. |
| `handoff.md` | Handoff para a Fase 4: bloco de tema do Tailwind 4, anatomia, quebras, foco e teclado, ativos e notas do modo Dev. |
| `retomada/` | Estado das etapas e evidências, para retomar o trabalho entre sessões. |
| `marca/` | Arquivos da marca: 13 SVG e 7 PNG. |

## Estrutura do arquivo Figma

| Página | Conteúdo | Situação |
|---|---|---|
| `00 Capa e Índice` | Capa, índice das páginas com a situação de cada uma e instruções de navegação. | Pronta |
| `01 Marca` | 12 seções: pesquisa de referências, três direções conceituais, direção escolhida, construção geométrica, respiro e tamanho mínimo, assinaturas, teste de leitura, ícone de aplicativo e favicon, paleta, tipografia, aplicações, usos proibidos. | Pronta |
| `02 Fundamentos` | 11 seções: cores primitivas, cores semânticas (claro e escuro), contraste, tipografia, espaço, raio, elevação e foco, densidade, grade e breakpoints, ícones, movimento. | Pronta |
| `03 Componentes` | 89 ícones da Lucide e 64 componentes (55 conjuntos com variantes e 9 componentes únicos), da 3A às correções da 3B-4b (`NavLateral` com sigla do grupo e `PrazoPedido`). | Pronta |
| `04 Padrões` | Sete padrões de composição (PADRAO-01 a PADRAO-07). | Pronta |
| `05 Portal do Usuário` | 38 telas em 241 quadros: Acesso (TELA-001 a 008), Portal do usuário (TELA-010 a 026 e 037 a 042) e Sistema (TELA-030 a 036). | Pronta |
| `06 Atendimento` | 33 telas em 160 quadros (TELA-100 a 132). | Pronta |
| `07 Administração` | 48 telas em 148 quadros (TELA-200 a 247), em sete seções, de A. Início e go-live a G. Instalação. | Pronta |
| `08 Relatórios` | 4 telas em 21 quadros (TELA-250 a 253). | Pronta |
| `09 Protótipos e Fluxos` | Cabeçalho com instruções e legenda e um diagrama por jornada (J-01 a J-04). Os protótipos navegáveis, com 128 interações, ficam nas páginas 05, 06 e 07. | Pronta (3B-4b) |
| `10 Handoff` | Tokens para o Tailwind 4, anatomia de oito componentes centrais, quebras, foco e teclado, ativos e notas para o modo Dev. | Pronta (3B-4b) |

## Como navegar

1. Abra o link e comece pela página `00 Capa e Índice`.
2. Cada TELA é um quadro de topo com nome `TELA-nnn Nome | rota | largura modo`. Para achar uma tela, use o `mapa-de-telas.md`: a coluna `Nó 1280` é um link para o quadro.
3. Na página `03 Componentes`, cada conjunto mostra todas as variantes dentro de uma moldura tracejada. Para usar um componente, procure pelo nome no painel de recursos (Assets). Os nomes estão em português, sem acento, iguais aos de `componentes.md`.
4. Para ver as variáveis, abra o painel de variáveis locais. As coleções são: `primitivos`, `cor`, `espaco`, `raio`, `tipo`, `elevacao`, `densidade`, `layout` e `movimento`.
5. Para testar o modo escuro ou a densidade compacta, selecione uma moldura e troque o modo das coleções `cor` e `densidade` no painel de camada.
6. Para os protótipos, abra a página 05, 06 ou 07 no modo de apresentação e escolha o fluxo no menu de fluxos. O passo a passo está na página 09 e em `prototipos-e-fluxos.md`.
7. No modo Dev, cada variável mostra a variável CSS (por exemplo `var(--color-superficie-base)`). A página 10 e o `handoff.md` explicam a passagem para o Tailwind 4.

## Decisões, em resumo

- Marca: direção A, Linha do tempo. Um F com terminais cortados a 45 graus e um ponto, em duas cores: Tinta (`#15233F`) e Brasa (`#F0623A`). Detalhes em `guia-de-marca.md`.
- Tipografia: IBM Plex Sans para a interface e IBM Plex Mono para números de registro e códigos.
- Ícones: Lucide, biblioteca única.
- Cores: 8 rampas primitivas e 59 tokens semânticos com modos claro e escuro. Os pares de contraste avaliados passam no nível AA nos dois modos.
- Densidade: confortável (alvo de 44 px) e compacta (alvo de 32 px), trocadas por modo de variável.
- Breakpoints: 360, 768, 1024, 1280 e 1536 px. Cada TELA tem quadro de 1280 px; as principais também têm 1536 e 360 px.
- Conteúdo: empresa fictícia Aurora Alimentos, portal Central de TI, lote de demonstração da RN-654.

## Limites conhecidos

- A pesquisa de marcas do setor foi parcial e não substitui busca de anterioridade. Ver `originalidade.md`.
- O bloco de tema do Tailwind 4 é proposta gerada das variáveis, conferida no pacote instalado; a ordem do reset de cores e a troca do modo escuro ficam a verificar na Fase 4. Ver `handoff.md`.
- Componentes e telas foram conferidos por captura de tela no Figma. Ainda não passaram por teste com pessoas nem com leitor de tela, o que só é possível com a implementação. As regras de teclado e de leitor de tela são especificação.
- Os protótipos navegam só dentro de uma página do Figma; a passagem entre páginas está nos diagramas da página 09. Etapas sem quadro e desvios sem gatilho estão listados em `prototipos-e-fluxos.md`.
- Pendências abertas de cada área ficam nos documentos de telas e em `retomada/README.md`.
