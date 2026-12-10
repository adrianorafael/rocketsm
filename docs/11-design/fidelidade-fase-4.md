# Fidelidade da Fase 4: protótipo HTML contra o Figma

Relatório de quem converteu as telas (desenvolvedor de front-end). A conferência de fidelidade é de outra pessoa, antes do G4 (R19): este documento não aprova nada, só mede e lista.

- Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K` (mapa em [mapa-de-telas.md](mapa-de-telas.md)), lido só para leitura.
- Protótipo: [`prototipo-html/`](../../prototipo-html/README.md), HTML estático gerado por `prototipo-html/_fonte/gerar.mjs`, sem dependência de rede em tempo de execução.
- Data da medição: 10/12/2026.

## 1. Método

1. Cada quadro de 1280 px claro foi capturado do Figma por `get_screenshot` (escala 1:1, `maxDimension` 2048).
2. O HTML foi capturado com Playwright (`chromium.launch()` sem opções), largura 1280, tema claro, página inteira. Para quadro de diálogo, a altura da janela é a do quadro do Figma e a captura não é de página inteira, para o diálogo aparecer no mesmo campo de visão.
3. `prototipo-html/_fonte/capturar.mjs` compara pixel a pixel a área comum das duas imagens: um pixel conta como diferente quando algum canal difere mais de 48 em 255. O número é a fração de pixels diferentes. Ele também extrai o texto visível do HTML para conferir contra o texto do Figma.
4. As capturas (19 MB) ficaram fora do repositório; o comando abaixo as refaz:

```bash
node prototipo-html/_fonte/capturar.mjs <pasta> 1280 claro
```

A pasta precisa dos PNG do Figma com o nome `figma-<nó com hífen>.png`.

Leitura dos números: até cerca de 3% é antialiasing, fonte e diferenças de 1 a 2 px; de 3% a 8% há espaçamento ou componente com forma diferente; acima de 10% a causa é a posição do diálogo ou do aviso (seção 3, D-01 e D-06) ou um deslocamento vertical que arrasta a tela inteira.

## 2. Telas convertidas e medidas

54 dos 63 quadros tocados pelos seis protótipos: J-01 (portal, Teams e atendimento), J-02 e J-04 inteiros; J-03 falta. Altura em px (HTML / Figma).

| Tela | Nó | Arquivo | Altura | Pixels diferentes | Diferenças e classificação |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `tela-010-inicio-do-portal.html` | 1408 / 1405 | 1,13% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-013 | `38:2397` | `tela-013-catalogo-por-categoria.html` | 800 / 800 | 4,22% | Visual menor: chips em pílula no HTML, retângulo no Figma. |
| TELA-014 | `39:4224` | `tela-014-item-do-catalogo.html` | 1451 / 1475 | 4,94% | Estrutural leve: espaçamento vertical do formulário 24 px menor. |
| TELA-014 | `39:4661` | `tela-014-item-erro-de-validacao.html` | 1529 / 1553 | 5,21% | Estrutural leve: espaçamento do formulário, como em 39:4224. |
| TELA-015 | `39:5209` | `tela-015-carrinho.html` | 1145 / 1145 | 1,25% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-015 | `39:5918` | `tela-015-carrinho-erro-de-envio.html` | 1255 / 1257 | 2,58% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-015 | `75:10941` | `tela-015-carrinho-linha-indisponivel.html` | 1133 / 1167 | 2,33% | Estrutural leve: 34 px mais baixa (espaçamento da faixa e das linhas). |
| TELA-015 | `75:11417` | `tela-015-carrinho-limite.html` | 1201 / 1201 | 1,34% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-015 | `39:6337` | `tela-015-carrinho-enviando.html` | 1145 / 1145 | 1,3% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-016 | `39:6659` | `tela-016-confirmacao-de-envio.html` | 928 / 928 | 2,09% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-017 | `44:3889` | `tela-017-minhas-solicitacoes.html` | 1106 / 1107 | 2,85% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-018 | `44:4808` | `tela-018-detalhe-da-requisicao.html` | 2071 / 2039 | 3,56% | Estrutural leve: 32 px mais alta (quebra de linha nas linhas de item). |
| TELA-022 | `45:13527` | `tela-022-aprovacoes.html` | 965 / 972 | 4,58% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-022 | `45:13800` | `tela-022-rejeitar-com-motivo.html` | 965 / 972 | 4,23% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-038 | `122:14439` | `tela-038-cancelar-pedido.html` | 2071 / 2039 | 29,44% | Posição do diálogo: centralizado no HTML (dialog nativo), ancorado no alto no Figma. |
| TELA-038 | `122:14715` | `tela-038-cancelamento-parcial.html` | 2021 / 1989 | 3,64% | Suposição: lugar da faixa de cancelamento parcial. |
| TELA-038 | `122:14904` | `tela-038-erro-ao-cancelar.html` | 2071 / 2039 | 27,75% | Posição do diálogo, como em 122:14439. |
| TELA-042 | `123:22751` | `tela-042-decidir-aprovacao.html` | 803 / 805 | 2,2% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-042 | `123:22956` | `tela-042-erro-de-comentario.html` | 803 / 805 | 2,33% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-042 | `123:23068` | `tela-042-aprovada.html` | 800 / 800 | 1,88% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-042 | `123:23159` | `tela-042-ja-decidida.html` | 800 / 800 | 1,93% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-100 | `43:3109` | `tela-100-visao-geral-do-agente.html` | 1038 / 1020 | 5,23% | Estrutural leve: 18 px mais alta. |
| TELA-101 | `41:70` | `tela-101-fila-por-equipe.html` | 903 / 891 | 10,7% | Estrutural leve: 12 px mais alta (cabeçalho e abas), o que desloca todas as linhas da tabela. |
| TELA-105 | `51:11986` | `tela-105-detalhe-do-ritm.html` | 1067 / 1062 | 6,75% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-105 | `51:12856` | `tela-105-aba-tarefas.html` | 800 / 800 | 6,35% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-105 | `51:13250` | `tela-105-aba-aprovacoes.html` | 800 / 800 | 4,52% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-106 | `47:17896` | `tela-106-atividade-nota-privada.html` | 1271 / 1272 | 5,86% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-106 | `47:18287` | `tela-106-atividade-resposta.html` | 1271 / 1270 | 6,97% | Visual menor: editor e controle segmentado. |
| TELA-106 | `48:10324` | `tela-106-aba-tarefas.html` | 979 / 974 | 4,32% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-106 | `48:11288` | `tela-106-aba-sla.html` | 979 / 974 | 7,38% | Visual menor: barras de progresso do SLA. |
| TELA-109 | `51:13534` | `tela-109-detalhe-da-tarefa.html` | 1115 / 1094 | 6,42% | Estrutural leve: 21 px mais alta (seções do painel). |
| TELA-109 | `51:14348` | `tela-109-aba-atividade.html` | 845 / 844 | 6,13% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-119 | `114:60706` | `tela-119-ajustar-prioridade.html` | 1271 / 1272 | 22,62% | Posição do diálogo: Figma o ancora perto do gatilho. Suposição: pessoa JP no histórico. |
| TELA-119 | `114:60913` | `tela-119-erro.html` | 1271 / 1272 | 22,84% | Posição do diálogo, como em 114:60706. |
| TELA-119 | `114:61087` | `tela-119-prioridade-ajustada.html` | 1271 / 1272 | 11,12% | Posição do aviso: o Toast do Figma fica em y 820 do quadro; no HTML ele é fixo no canto inferior direito da janela. |
| TELA-120 | `114:61450` | `tela-120-escalar.html` | 1271 / 1272 | 22,81% | Posição do diálogo, como em 114:60706. Legenda do grupo de rádios só para leitor de tela. |
| TELA-120 | `114:61694` | `tela-120-escalado.html` | 1271 / 1272 | 8,77% | Posição do aviso, como em 114:61087. |
| TELA-123 | `114:62023` | `tela-123-nova-tarefa.html` | 1271 / 1272 | 17,63% | Posição do diálogo: Figma em y 96. |
| TELA-123 | `114:62233` | `tela-123-erro-de-validacao.html` | 1271 / 1272 | 15,66% | Posição do diálogo, como em 114:62023. |
| TELA-130 | `145:37438` | `tela-130-cancelar-pelo-agente.html` | 1067 / 1062 | 7,71% | Posição do diálogo: centralizado no HTML, y 151 no Figma (diferença pequena aqui). |
| TELA-130 | `145:37592` | `tela-130-erro.html` | 1067 / 1062 | 7,53% | Posição do diálogo, como em 145:37438. |
| TELA-132 | `142:57853` | `tela-132-colocar-em-espera.html` | 1271 / 1272 | 6,61% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-132 | `142:58306` | `tela-132-espera-outro-sem-texto.html` | 1271 / 1272 | 6,52% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-132 | `143:35810` | `tela-132-resolucao-bloqueada.html` | 1271 / 1272 | 4,92% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-132 | `143:36260` | `tela-132-resolucao-preenchida.html` | 1271 / 1272 | 5,24% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-200 | `72:14356` | `tela-200-painel-de-administracao.html` | 1005 / 1005 | 4,28% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-226 | `83:11742` | `tela-226-integracoes.html` | 1005 / 1005 | 4,77% | Visual menor: tabela de origens. |
| TELA-227 | `83:12823` | `tela-227-nova-origem.html` | 1870 / 1840 | 4,98% | Estrutural leve: 30 px mais alta (tabela e fieldsets). |
| TELA-228 | `83:13367` | `tela-228-testar-payload.html` | 1005 / 1005 | 4,72% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-228 | `83:14086` | `tela-228-json-invalido.html` | 1005 / 1005 | 3,84% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-229 | `83:14333` | `tela-229-token-exibido.html` | 1005 / 1005 | 4,95% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-245 | `126:22258` | `tela-245-entregas.html` | 1005 / 1005 | 3,47% | Visual menor: espaçamentos de 1 a 4 px, antialiasing e ícones. |
| TELA-245 | `126:22742` | `tela-245-falhas-24h.html` | 1005 / 1005 | 2,56% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-245 | `126:23044` | `tela-245-payload.html` | 1005 / 1005 | 23,67% | Posição do diálogo de payload. |

Classes: **visual menor** (não muda leitura nem comportamento), **estrutural leve** (espaçamento ou altura), **estrutural** (posição ou forma de um bloco), **suposição** (o Figma não dizia e escolhi).

As linhas com nota própria foram conferidas olhando a montagem lado a lado (Figma e HTML). As linhas com nota genérica ("antialiasing" ou "espaçamentos de 1 a 4 px") foram classificadas pela faixa do número e pela olhada na montagem durante a conversão, não por uma revisão final quadro a quadro: a conferência de fidelidade deve abri-las.

Os ícones dos botões foram conferidos pelo componente principal de cada instância (`Botao` e `BotaoIcone`) nos 54 quadros, não pelo nome da camada.

## 3. Desvios conhecidos

- **D-01, posição do diálogo.** O `<dialog>` nativo com `showModal()` centraliza na janela; no Figma o diálogo fica ancorado no alto ou perto do gatilho. É a causa dos 15% a 29% em 122:14439, 122:14904, 114:60706, 114:60913, 114:61450, 114:62023, 114:62233 e 126:23044. Proposta P-081.
- **D-02, abas.** As abas são links (`role="tab"` sobre `<a>`), porque cada aba do Figma é outro quadro.
- **D-03, fonte.** IBM Plex Sans e Mono embutidas em subconjunto Latin1; o Figma usa a fonte completa. Muda o antialiasing, não o desenho.
- **D-04, largura.** O briefing pede 1440 e 360; os quadros do Figma são de 1280 (e 1536 em parte do atendimento). Medi a 1280. Proposta P-080.
- **D-05, chips.** Filtros em pílula no HTML, retângulo de canto 4 px no Figma (TELA-013, 017, 022).
- **D-06, aviso de sucesso.** Em 114:61087 e 114:61694 o aviso é o componente Toast (tom sucesso). No Figma ele está desenhado em y 820 do quadro; no HTML fica fixo no canto inferior direito da janela, a 24 px das bordas, com `role="status"`. Proposta P-081.
- **D-07, mensagens de erro da TELA-123.** No erro, o Figma tem duas frases: "Escolha o grupo que vai fazer a tarefa." no campo Grupo e "Escolha o grupo que vai executar a tarefa." logo abaixo da linha de campos. O HTML reproduz as duas; o estilo da segunda (vermelho com ícone, como erro de campo) é suposição. Proposta PEND-053.
- **D-08, crachá do carrinho.** O cabeçalho do Figma mostra "2" em todo quadro, mesmo onde a propriedade da instância diz outra contagem. O HTML segue a propriedade (3 em quatro quadros do carrinho, 20 no limite, 2 nos demais), então nesses quadros o número difere do desenho. Proposta PEND-052.
- **D-09, diálogo do token.** O Figma não tem divisória no cabeçalho e no rodapé desse diálogo; o HTML segue o componente Modal com divisórias.
- **D-10, nomes acessíveis sem texto no Figma.** Todo controle sem texto visível ganhou nome acessível (`aria-label` nos botões só de ícone, como "Mais ações", "Ver como kanban", "Fechar", "Selecionar todos"), as tabelas ganharam `<caption>` oculta, os grupos de abas e de ações em lote ganharam rótulo, e campos sem rótulo visível ganharam `<label class="visualmente-oculto">` (por exemplo "Mensagem" e a legenda do grupo de rádios de escalonamento na TELA-120). Esses textos não estão no Figma; para listá-los: `grep -rhoE 'aria-label="[^"]*"|<caption[^>]*>[^<]*|visualmente-oculto[^>]*>[^<]*' prototipo-html/telas`.

Suposições (o Figma não decidia): tons de prioridade P3 e P4; lugar da faixa em 122:14715; pessoa "JP, Juliana Prado" no histórico da TELA-119; estilo da segunda mensagem de erro em 114:62233; tom informativo da faixa "já decidida" da TELA-042.

## 4. 360 px e tema escuro

Comparei os quadros de 360 claro e 1280 escuro das três telas de partida do portal, pelo mesmo método (largura 360 ou tema escuro pelo parâmetro `?tema=escuro`):

| Tela | Quadro 360 claro | 360: altura HTML / Figma | 360: pixels diferentes | Quadro 1280 escuro | Escuro: pixels diferentes |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:1052` | 2624 / 2576 | 9,52% | `38:1054` | 1,1% |
| TELA-014 | `39:4380` | 2109 / 2065 | 13,27% | `39:4381` | 4,72% |
| TELA-015 | `39:5406` | 2091 / 2011 | 11,77% | `39:5407` | 1,22% |

- **Escuro:** a mesma ordem de diferença do claro. As variáveis do tema escuro batem.
- **360 px, estrutural:** o cabeçalho do Figma a 360 tem botão de menu e botão de busca e a marca reduzida; o HTML esconde a navegação e a busca sem pôr os dois botões. O HTML fica de 44 a 80 px mais alto porque o texto quebra em outro ponto e o rodapé ocupa duas linhas. O CSS de 360 foi escrito pela regra do handoff (seção 3), antes de ler esses quadros. Proposta PEND-050.
- **Não comparados:** os demais quadros de 360 e escuro do portal (TELA-013, 016, 017, 018, 022, 038, 042 e variantes), os de 1536 px e os de 360 e escuro do atendimento e da administração. Pelo mapa de telas, têm quadro de 360 claro: TELA-100, 101, 106, 119, 120, 123, 130, 132, 200, 226, 227, 228, 229 e 245; têm 1280 escuro: TELA-100, 101, 105, 106, 200, 226 e 228; só desktop (1280 e 1536): TELA-105 e 109. As telas de atendimento e administração não têm layout de 360 no HTML e rolam na horizontal.
- **1440 px:** os 54 arquivos abrem a 1440 px sem rolagem lateral (verificado com Playwright, `scrollWidth` do documento); não há quadro de 1440 no Figma para comparar.

## 5. Acessibilidade

- HTML semântico: `header`, `nav`, `main`, `aside`, títulos em ordem, tabelas com `th` e `scope`, formulários com `label`, `fieldset` e `legend`, mensagens de erro ligadas por `aria-describedby`, região viva (`aria-live`) no aviso do formulário da TELA-014.
- Teclado: link "Ir para o conteúdo", ordem de tabulação na ordem visual, diálogo com foco preso (`showModal`), Esc volta ao quadro anterior, conteúdo de fundo `inert`.
- Foco visível: anel de 2 px na cor de foco com afastamento de 2 px em todo controle (handoff 4.1). Para os cinco componentes sem variante de foco no Figma (PEND-043: Migalhas, Paginacao, ItemNotificacao, LinhaTarefa, EventoCalendario) vale a mesma regra geral; LinhaTarefa usa `:focus-within`. ItemNotificacao e EventoCalendario não aparecem nas telas convertidas.
- Contraste: as cores vêm das variáveis do `@theme` do handoff, que já passaram pela verificação AA da Fase 3; não refiz a medida cor a cor.
- Ícones: Lucide em SVG embutido com `aria-hidden`, nome acessível no botão.

## 6. O que falta, por prioridade

1. **J-03 inteiro (alta):** 55:16119 TELA-110 calendário de mudanças, 114:59079 e 114:60310 TELA-117 registrar mudança, 52:15204, 52:16168, 52:16605 e 52:16899 TELA-108 detalhe da mudança, 55:16975 TELA-111 central de aprovações, 46:8512 TELA-104 kanban do pai. Sem eles o ponto de partida J-03 do índice aparece como "ainda sem HTML".
2. **Cabeçalho do portal a 360 px (média):** botões de menu e de busca (seção 4).
3. **Comparação dos demais quadros de 360 e escuro (média):** seção 4.
4. **Layout de 360 px do atendimento e da administração (média):** o Figma tem quadro de 360 para 14 das telas convertidas dessas áreas (seção 4).
5. **Telas do MVP fora dos seis fluxos (baixa nesta fase):** as demais linhas MVP do mapa de telas.

## 7. Premissas e pendências propostas

Não editei `docs/00-controle`; estas entradas são propostas para quem mantém o controle.

- **P-080:** a medida de fidelidade da Fase 4 é feita a 1280 px, a largura dos quadros do Figma; 1440 px vale como verificação de que o layout não quebra (feita: nenhuma rolagem lateral nos 54 arquivos), não como comparação.
- **P-081:** diálogo modal usa o `<dialog>` nativo, centralizado na janela, e o Toast fica fixo no canto inferior direito; a posição desenhada no Figma é ilustração, não requisito.
- **P-082:** abas que trocam de quadro no Figma são links de navegação no protótipo; no produto, a decisão entre rota e painel fica para a spec de cada tela.
- **PEND-050:** completar a comparação de 360 px e escuro (seção 4), pôr os botões de menu e busca no cabeçalho do portal a 360 e fazer o layout de 360 do atendimento e da administração no protótipo.
- **PEND-051:** Designer confirmar os tons de prioridade P3 e P4 e as suposições da seção 3.
- **PEND-052:** o crachá do carrinho no cabeçalho do Figma ignora a propriedade de contagem (mostra sempre 2).
- **PEND-053:** Designer confirmar se as duas frases de erro do diálogo Nova tarefa ("fazer" e "executar" a tarefa) são intencionais; parece texto duplicado.
- **PEND-054:** converter os 9 quadros do J-03 (seção 6) antes do G4, ou o G4 aceitar o J-03 sem protótipo HTML.
