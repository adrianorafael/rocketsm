# Design do FeedSM (Fase 3)

Arquivo Figma: [FeedSM: Design System e Telas](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K)

- Link: https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K
- fileKey: `8BWZwPyLpRqwpVbzWirW8K`
- Situação: etapa 3A concluída (marca, fundamentos e componentes) e etapa 3B-1 concluída (página 05: acesso, portal do usuário e sistema). As demais páginas existem com o nome definitivo e serão preenchidas nas próximas etapas.
- Data de referência: 05/12/2026.

## O que há nesta pasta

| Arquivo | Conteúdo |
|---|---|
| `README.md` | Este documento: link do Figma, estrutura das páginas e como navegar. |
| `guia-de-marca.md` | A marca FeedSM: conceito, construção, assinaturas, cores, tipografia, respiro, tamanho mínimo, aplicações, usos proibidos e lista de arquivos. |
| `originalidade.md` | Pesquisa de referências do setor, o que foi evitado, limites da pesquisa e verificações pendentes. |
| `fundamentos-e-tokens.md` | Todas as variáveis do Figma com valor claro e escuro, nome proposto para o Tailwind 4 e razões de contraste. |
| `componentes.md` | Catálogo dos componentes: variantes, estados, propriedades e regras de uso. |
| `telas-portal-acesso-e-sistema.md` | Telas de acesso, portal do usuário e sistema: identificador, rota, larguras e modos, requisitos cobertos, nós do Figma e notas de comportamento. |
| `heuristicas-aplicadas.md` | Como as telas atendem as dez heurísticas de Nielsen e os princípios de Gestalt usados. |
| `marca/` | Arquivos da marca: 13 SVG e 7 PNG. |

## Estrutura do arquivo Figma

| Página | Conteúdo | Situação |
|---|---|---|
| `00 Capa e Índice` | Capa, índice das páginas e instruções de navegação. | Pronta |
| `01 Marca` | 12 seções: pesquisa de referências, três direções conceituais, direção escolhida, construção geométrica, respiro e tamanho mínimo, assinaturas, teste de leitura, ícone de aplicativo e favicon, paleta, tipografia, aplicações, usos proibidos. À esquerda da primeira seção ficam os 13 componentes de assinatura (`marca/...`). | Pronta |
| `02 Fundamentos` | 11 seções: cores primitivas, cores semânticas (claro e escuro), contraste, tipografia, espaço, raio, elevação e foco, densidade, grade e breakpoints, ícones, movimento. | Pronta |
| `03 Componentes` | 72 ícones e 54 componentes: 39 da etapa 3A, em 7 seções (Botão, Formulário, Dados do registro, Listas e navegação no conteúdo, Estrutura e retorno, Conversa e feed, Modos e densidades), e 15 acrescentados na etapa 3B-2. | Pronta |
| `04 Padrões` | Padrões de composição. | A preencher |
| `05 Portal do Usuário` | 29 telas em 137 quadros, em três grupos: Acesso (TELA-001 a TELA-006), Portal do usuário (TELA-010 a TELA-025) e Sistema (TELA-030 a TELA-036). Larguras 1280 e 360; claro e escuro nas principais. | Pronta (etapa 3B-1) |
| `06 Atendimento` | 15 telas em 71 quadros (TELA-100 a TELA-114): visão geral, fila, kanbans, detalhes de RITM, INC, PRB, CHG e tarefa, calendário de mudanças, aprovações, criação rápida, busca e notificações. Larguras 1280, 1536 e 360; escuro em fila, kanban e incidente. | Pronta (etapa 3B-2) |
| `07 Administração` | Telas de configuração. | A preencher |
| `08 Relatórios` | Painéis e relatórios. | A preencher |
| `09 Protótipos e Fluxos` | Fluxos navegáveis. | A preencher |
| `10 Handoff` | Especificações para o desenvolvimento. | A preencher |

## Como navegar

1. Abra o link e comece pela página `00 Capa e Índice`.
2. Cada página é lida de cima para baixo, em seções numeradas de 1600 px de largura. Troque de página pelo painel de páginas, à esquerda.
3. Na página `03 Componentes`, cada conjunto mostra todas as variantes dentro de uma moldura tracejada. Para usar um componente, procure pelo nome no painel de recursos (Assets). Os nomes estão em português, sem acento, iguais aos de `componentes.md`. A descrição de cada componente no Figma traz as regras de uso e de acessibilidade.
4. Para ver as variáveis, abra o painel de variáveis locais. As coleções são: `primitivos`, `cor`, `espaco`, `raio`, `tipo`, `elevacao`, `densidade`, `layout` e `movimento`.
5. Para testar o modo escuro ou a densidade compacta, selecione uma moldura e troque o modo das coleções `cor` e `densidade` no painel de camada. A seção Modos e densidades, no fim da página `03 Componentes`, mostra as quatro combinações, uma abaixo da outra.
6. No modo Dev, cada variável mostra a variável CSS proposta (por exemplo `var(--color-superficie-base)`).

## Decisões desta etapa, em resumo

- Marca: direção A, Linha do tempo. Um F com terminais cortados a 45 graus e um ponto, em duas cores: Tinta (`#15233F`) e Brasa (`#F0623A`). Detalhes em `guia-de-marca.md`.
- Tipografia: IBM Plex Sans para a interface e IBM Plex Mono para números de registro e códigos.
- Ícones: Lucide, biblioteca única.
- Cores: 8 rampas primitivas e 59 tokens semânticos com modos claro e escuro. Os 91 pares de contraste avaliados passam no nível AA nos dois modos.
- Densidade: confortável (alvo de 44 px) e compacta (alvo de 32 px), trocadas por modo de variável.
- Breakpoints: 360, 768, 1024, 1280 e 1536 px.

## Limites conhecidos desta etapa

- A pesquisa de marcas do setor foi parcial e não substitui busca de anterioridade. Ver `originalidade.md`.
- Os nomes de token para o Tailwind 4 são proposta, a confirmar na Fase 4. Ver `fundamentos-e-tokens.md`.
- Os componentes foram desenhados e conferidos por captura de tela no Figma. Ainda não passaram por teste com pessoas nem por teste com leitor de tela, o que só é possível com a implementação. As regras de teclado e de leitor de tela em `componentes.md` são especificação, não resultado de teste.
- Os componentes não têm protótipo interativo: os estados são variantes estáticas.
