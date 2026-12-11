# Fidelidade da Fase 4: protótipo HTML contra o Figma

Relatório de quem converteu as telas (desenvolvedor de front-end). A conferência de fidelidade é de outra pessoa, antes do G4 (R19): este documento não aprova nada, só mede e lista.

- Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K` (mapa em [mapa-de-telas.md](mapa-de-telas.md)), lido só para leitura.
- Protótipo: [`prototipo-html/`](../../prototipo-html/README.md), HTML estático gerado por `prototipo-html/_fonte/gerar.mjs`, sem dependência de rede em tempo de execução.
- Data da medição: 10/12/2026.

## 1. Método

1. Cada quadro de 1280 px claro foi capturado do Figma por `get_screenshot` (escala 1:1, `maxDimension` 2048).
2. O HTML foi capturado com Playwright (`chromium.launch()` sem opções), largura 1280, tema claro, página inteira. Para quadro de diálogo, a altura da janela é a do quadro do Figma e a captura não é de página inteira, para o diálogo aparecer no mesmo campo de visão.
3. `prototipo-html/_fonte/capturar.mjs` compara pixel a pixel a área comum das duas imagens: um pixel conta como diferente quando algum canal difere mais de 48 em 255. O número é a fração de pixels diferentes. Ele também extrai o texto visível do HTML para conferir contra o texto do Figma.
5. Nos 16 quadros de 1280 com diálogo, a comparação mede também só o recorte do diálogo: a caixa do diálogo no Figma (lida pelo Plugin API, só leitura) contra a caixa do `<dialog>` no HTML, alinhadas pelo canto superior esquerdo. Esse segundo número tira a posição do diálogo na janela da conta (P-081) sem mudar o HTML.
4. As capturas (19 MB) ficaram fora do repositório; o comando abaixo as refaz:

```bash
node prototipo-html/_fonte/capturar.mjs <pasta> 1280 claro
node prototipo-html/_fonte/capturar.mjs <pasta> 360 claro
node prototipo-html/_fonte/capturar.mjs <pasta> 1280 escuro
node prototipo-html/_fonte/capturar.mjs <pasta> 360 escuro
```

A pasta precisa dos PNG do Figma com o nome `figma-<nó de 1280 com hífen>.png`, e `-360`, `-escuro` ou `-360-escuro` antes do `.png` para os quadros de 360 e escuro.

Leitura dos números: até cerca de 3% é antialiasing, fonte e diferenças de 1 a 2 px; de 3% a 8% há espaçamento ou componente com forma diferente; acima de 10% a causa é a posição do diálogo ou do aviso (seção 3, D-01 e D-06) ou um deslocamento vertical que arrasta a tela inteira. No recorte do diálogo, de 6% a 10,5% é o mesmo antialiasing de texto, concentrado numa área pequena e cheia de texto.

## 2. Telas convertidas e medidas

Os 63 quadros tocados pelos seis protótipos; os seis pontos de partida dos fluxos J-01 a J-04 navegam de ponta a ponta. Altura em px (HTML / Figma). Em quadro com diálogo, o número entre parênteses é só o recorte do diálogo (seção 1, passo 5).

| Tela | Nó | Arquivo | Altura | Pixels diferentes | Diferenças e classificação |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `tela-010-inicio-do-portal.html` | 1408 / 1405 | 1,13% | Visual menor: antialiasing de texto e subconjunto Latin1 da fonte. |
| TELA-013 | `38:2397` | `tela-013-catalogo-por-categoria.html` | 800 / 800 | 4,22% | Visual menor: chips em pílula no HTML, retângulo no Figma. |
| TELA-014 | `39:4224` | `tela-014-item-do-catalogo.html` | 1451 / 1475 | 4,94% | Estrutural leve: espaçamento vertical do formulário 24 px menor. |
| TELA-014 | `39:4661` | `tela-014-item-erro-de-validacao.html` | 1529 / 1553 | 5,21% | Estrutural leve: espaçamento do formulário, como em 39:4224. |
| TELA-015 | `39:5209` | `tela-015-carrinho.html` | 1145 / 1145 | 1,25% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-015 | `39:5918` | `tela-015-carrinho-erro-de-envio.html` | 1255 / 1257 | 2,58% | Visual menor: texto 1 a 2 px abaixo da faixa de erro; blocos coincidem. |
| TELA-015 | `75:10941` | `tela-015-carrinho-linha-indisponivel.html` | 1133 / 1167 | 2,33% | Estrutural leve: 34 px mais baixa (espaçamento da faixa e das linhas). |
| TELA-015 | `75:11417` | `tela-015-carrinho-limite.html` | 1201 / 1201 | 1,34% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. Crachá do carrinho (D-08). |
| TELA-015 | `39:6337` | `tela-015-carrinho-enviando.html` | 1145 / 1145 | 1,3% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-016 | `39:6659` | `tela-016-confirmacao-de-envio.html` | 928 / 928 | 2,09% | Visual menor: ícones da lista "Depois disso" e texto deslocado 1 px. |
| TELA-017 | `44:3889` | `tela-017-minhas-solicitacoes.html` | 1106 / 1107 | 2,85% | Visual menor: paginação, etiquetas de estado e chips (D-05); texto deslocado 1 px. |
| TELA-018 | `44:4808` | `tela-018-detalhe-da-requisicao.html` | 2071 / 2039 | 3,56% | Estrutural leve: 32 px mais alta (quebra de linha nas linhas de item). |
| TELA-022 | `45:13527` | `tela-022-aprovacoes.html` | 965 / 972 | 4,58% | Estrutural leve: cartões 7 px mais baixos no total (cabeçalho do cartão), o que desloca o texto; chips em pílula (D-05). |
| TELA-022 | `45:13800` | `tela-022-rejeitar-com-motivo.html` | 965 / 972 | 4,23% (diálogo: 10,27%) | Fundo como em 45:13527; diálogo no mesmo lugar do Figma. |
| TELA-038 | `122:14439` | `tela-038-cancelar-pedido.html` | 2071 / 2039 | 29,44% (diálogo: 9,47%) | Posição do diálogo: centralizado no HTML (dialog nativo), ancorado no alto no Figma. |
| TELA-038 | `122:14715` | `tela-038-cancelamento-parcial.html` | 2021 / 1989 | 3,64% | Suposição: lugar da faixa de cancelamento parcial. |
| TELA-038 | `122:14904` | `tela-038-erro-ao-cancelar.html` | 2071 / 2039 | 27,75% (diálogo: 9,86%) | Posição do diálogo, como em 122:14439. |
| TELA-042 | `123:22751` | `tela-042-decidir-aprovacao.html` | 803 / 805 | 2,2% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-042 | `123:22956` | `tela-042-erro-de-comentario.html` | 803 / 805 | 2,33% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-042 | `123:23068` | `tela-042-aprovada.html` | 800 / 800 | 1,88% | Estrutural leve: no Figma o rodapé vem logo depois do conteúdo, com o link ao lado do texto; no HTML é o rodapé das outras telas do portal (fim da janela, link à direita). |
| TELA-042 | `123:23159` | `tela-042-ja-decidida.html` | 800 / 800 | 1,93% | Estrutural leve: rodapé, como em 123:23068. |
| TELA-100 | `43:3109` | `tela-100-visao-geral-do-agente.html` | 1038 / 1020 | 5,23% | Estrutural leve: 18 px mais alta. |
| TELA-101 | `41:70` | `tela-101-fila-por-equipe.html` | 903 / 891 | 10,7% | Estrutural leve: 12 px mais alta (cabeçalho e abas), o que desloca todas as linhas da tabela. |
| TELA-104 | `46:8512` | `tela-104-kanban-do-pai.html` | 838 / 814 | 5,79% | Estrutural leve: 24 px mais alta; no Figma os cartões têm 280 px em colunas de 264 px e passam da coluna; no HTML cabem nela. |
| TELA-105 | `51:11986` | `tela-105-detalhe-do-ritm.html` | 1067 / 1062 | 6,75% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-105 | `51:12856` | `tela-105-aba-tarefas.html` | 800 / 800 | 6,35% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-105 | `51:13250` | `tela-105-aba-aprovacoes.html` | 800 / 800 | 4,52% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `47:17896` | `tela-106-atividade-nota-privada.html` | 1271 / 1272 | 5,86% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `47:18287` | `tela-106-atividade-resposta.html` | 1271 / 1270 | 6,97% | Visual menor: editor e controle segmentado. |
| TELA-106 | `48:10324` | `tela-106-aba-tarefas.html` | 979 / 974 | 4,32% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `48:11288` | `tela-106-aba-sla.html` | 979 / 974 | 7,38% | Visual menor: barras de progresso do SLA. |
| TELA-108 | `52:15204` | `tela-108-detalhe-da-mudanca.html` | 1144 / 1141 | 6,14% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16168` | `tela-108-aba-tarefas.html` | 861 / 858 | 6,1% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16605` | `tela-108-aba-aprovacoes.html` | 861 / 858 | 4,99% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16899` | `tela-108-aba-sla.html` | 861 / 858 | 4,72% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-109 | `51:13534` | `tela-109-detalhe-da-tarefa.html` | 1115 / 1094 | 6,42% | Estrutural leve: 21 px mais alta (seções do painel). |
| TELA-109 | `51:14348` | `tela-109-aba-atividade.html` | 845 / 844 | 6,13% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-110 | `55:16119` | `tela-110-calendario-de-mudancas.html` | 871 / 873 | 4,62% | Visual menor: eventos do calendário quebram linha em outro ponto nas colunas estreitas; blocos no lugar. |
| TELA-111 | `55:16975` | `tela-111-central-de-aprovacoes.html` | 800 / 800 | 6,54% | Visual menor: botões dos cartões e texto da delegação deslocados 2 a 4 px. |
| TELA-117 | `114:59079` | `tela-117-registrar-mudanca.html` | 1649 / 1613 | 3,35% | Estrutural leve: 36 px mais alta (áreas de texto de 112 px); o formulário desce a partir de Descrição. |
| TELA-117 | `114:60310` | `tela-117-erro-de-validacao.html` | 1901 / 1841 | 3,82% | Estrutural leve: 60 px mais alta, pela causa de 114:59079 e pela caixa do motivo da emergência. |
| TELA-119 | `114:60706` | `tela-119-ajustar-prioridade.html` | 1271 / 1272 | 22,62% (diálogo: 9,35%) | Posição do diálogo: Figma o ancora perto do gatilho. Suposição: pessoa JP no histórico. |
| TELA-119 | `114:60913` | `tela-119-erro.html` | 1271 / 1272 | 22,84% (diálogo: 8,46%) | Posição do diálogo, como em 114:60706. |
| TELA-119 | `114:61087` | `tela-119-prioridade-ajustada.html` | 1271 / 1272 | 11,12% | Posição do aviso: o Toast do Figma fica em y 820 do quadro; no HTML ele é fixo no canto inferior direito da janela. |
| TELA-120 | `114:61450` | `tela-120-escalar.html` | 1271 / 1272 | 22,81% (diálogo: 7,96%) | Posição do diálogo, como em 114:60706. Legenda do grupo de rádios só para leitor de tela. |
| TELA-120 | `114:61694` | `tela-120-escalado.html` | 1271 / 1272 | 8,77% | Posição do aviso, como em 114:61087. |
| TELA-123 | `114:62023` | `tela-123-nova-tarefa.html` | 1271 / 1272 | 17,63% (diálogo: 9,29%) | Posição do diálogo: Figma em y 96. |
| TELA-123 | `114:62233` | `tela-123-erro-de-validacao.html` | 1271 / 1272 | 15,66% (diálogo: 9,59%) | Posição do diálogo, como em 114:62023. |
| TELA-130 | `145:37438` | `tela-130-cancelar-pelo-agente.html` | 1067 / 1062 | 7,71% (diálogo: 9,42%) | Posição do diálogo: centralizado no HTML, y 151 no Figma (diferença pequena aqui). |
| TELA-130 | `145:37592` | `tela-130-erro.html` | 1067 / 1062 | 7,53% (diálogo: 8,88%) | Posição do diálogo, como em 145:37438. |
| TELA-132 | `142:57853` | `tela-132-colocar-em-espera.html` | 1271 / 1272 | 6,61% (diálogo: 10,48%) | Posição do diálogo: Figma em y 269 (D-01). |
| TELA-132 | `142:58306` | `tela-132-espera-outro-sem-texto.html` | 1271 / 1272 | 6,52% (diálogo: 9,03%) | Posição do diálogo: Figma em y 279 (D-01). |
| TELA-132 | `143:35810` | `tela-132-resolucao-bloqueada.html` | 1271 / 1272 | 4,92% (diálogo: 6,06%) | Posição do diálogo: Figma em y 313 (D-01). |
| TELA-132 | `143:36260` | `tela-132-resolucao-preenchida.html` | 1271 / 1272 | 5,24% (diálogo: 10,37%) | Posição do diálogo: Figma em y 323 (D-01). |
| TELA-200 | `72:14356` | `tela-200-painel-de-administracao.html` | 1005 / 1005 | 4,28% | Visual menor: duas linhas de "Alterações recentes" quebram em outro ponto; atalhos 4 px abaixo. |
| TELA-226 | `83:11742` | `tela-226-integracoes.html` | 1005 / 1005 | 4,77% | Visual menor: tabela de origens. |
| TELA-227 | `83:12823` | `tela-227-nova-origem.html` | 1870 / 1840 | 4,98% | Estrutural leve: 30 px mais alta (tabela e fieldsets). |
| TELA-228 | `83:13367` | `tela-228-testar-payload.html` | 1005 / 1005 | 4,72% | Visual menor: bloco de JSON com quebra e entrelinha diferentes (fonte mono em subconjunto, D-03). |
| TELA-228 | `83:14086` | `tela-228-json-invalido.html` | 1005 / 1005 | 3,84% | Visual menor: bloco de JSON, como em 83:13367. |
| TELA-229 | `83:14333` | `tela-229-token-exibido.html` | 1005 / 1005 | 4,95% (diálogo: 9,08%) | Visual menor: o Figma não tem divisórias no cabeçalho e no rodapé do diálogo (D-09). |
| TELA-245 | `126:22258` | `tela-245-entregas.html` | 1005 / 1005 | 3,47% | Visual menor: linhas da tabela de entregas com 2 a 4 px de diferença de altura, o que desloca o texto. |
| TELA-245 | `126:22742` | `tela-245-falhas-24h.html` | 1005 / 1005 | 2,56% | Visual menor: tabela, como em 126:22258. |
| TELA-245 | `126:23044` | `tela-245-payload.html` | 1005 / 1005 | 23,67% (diálogo: 8,84%) | Posição do diálogo de payload. |

Classes: **visual menor** (não muda leitura nem comportamento), **estrutural leve** (espaçamento ou altura), **estrutural** (posição ou forma de um bloco), **suposição** (o Figma não dizia e escolhi).

Todas as 63 linhas foram revistas quadro a quadro: para cada uma olhei o mapa dos pixels diferentes sobre a captura do HTML (pixel diferente em vermelho) e, onde o mapa apontava um bloco e não só texto, o recorte lado a lado do Figma e do HTML. "Só texto" quer dizer que o mapa marca apenas o desenho das letras, sem borda, fundo ou ícone fora do lugar. A revisão é de quem converteu; a conferência de fidelidade (R19) continua sendo de outra pessoa.

Os ícones dos botões foram conferidos pelo componente principal de cada instância (`Botao` e `BotaoIcone`), não pelo nome da camada.

## 3. Desvios conhecidos

- **D-01, posição do diálogo.** O `<dialog>` nativo com `showModal()` centraliza na janela; no Figma o diálogo fica ancorado no alto ou perto do gatilho. É a causa dos 15% a 29% em 122:14439, 122:14904, 114:60706, 114:60913, 114:61450, 114:62023, 114:62233 e 126:23044. Comparando só o recorte do diálogo, os 16 quadros com diálogo ficam entre 6,06% e 10,48%: o conteúdo do diálogo bate, a diferença era o lugar na janela. Proposta P-081.
- **D-02, abas.** As abas são links (`role="tab"` sobre `<a>`), porque cada aba do Figma é outro quadro.
- **D-03, fonte.** IBM Plex Sans e Mono embutidas em subconjunto Latin1; o Figma usa a fonte completa. Muda o antialiasing, não o desenho.
- **D-04, largura.** O briefing pede 1440 e 360; os quadros do Figma são de 1280 (e 1536 em parte do atendimento). Medi a 1280. Proposta P-080.
- **D-05, chips.** Filtros em pílula no HTML, retângulo de canto 4 px no Figma (TELA-013, 017, 022).
- **D-06, aviso de sucesso.** Em 114:61087 e 114:61694 o aviso é o componente Toast (tom sucesso). No Figma ele está desenhado em y 820 do quadro; no HTML fica fixo no canto inferior direito da janela, a 24 px das bordas, com `role="status"`. Proposta P-081.
- **D-07, mensagens de erro da TELA-123.** No erro, o Figma tem duas frases: "Escolha o grupo que vai fazer a tarefa." no campo Grupo e "Escolha o grupo que vai executar a tarefa." logo abaixo da linha de campos. O HTML reproduz as duas; o estilo da segunda (vermelho com ícone, como erro de campo) é suposição. Proposta PEND-053.
- **D-08, crachá do carrinho.** O cabeçalho do Figma mostra "2" em todo quadro, mesmo onde a propriedade da instância diz outra contagem. O HTML segue a propriedade (3 em quatro quadros do carrinho, 20 no limite, 2 nos demais), então nesses quadros o número difere do desenho. Proposta PEND-052.
- **D-09, diálogo do token.** O Figma não tem divisória no cabeçalho e no rodapé desse diálogo; o HTML segue o componente Modal com divisórias.
- **D-10, nomes acessíveis sem texto no Figma.** Todo controle sem texto visível ganhou nome acessível (`aria-label` nos botões só de ícone, como "Mais ações", "Ver como kanban", "Fechar", "Selecionar todos"), as tabelas ganharam `<caption>` oculta, os grupos de abas e de ações em lote ganharam rótulo, e campos sem rótulo visível ganharam `<label class="visualmente-oculto">` (por exemplo "Mensagem" e a legenda do grupo de rádios de escalonamento na TELA-120). Esses textos não estão no Figma; para listá-los: `grep -rhoE 'aria-label="[^"]*"|<caption[^>]*>[^<]*|visualmente-oculto[^>]*>[^<]*' prototipo-html/telas`.

- **D-11, 360 px.** O layout de 360 do HTML vem de regras gerais de CSS abaixo de 768 px sobre o mesmo HTML de 1280 (barra do aplicativo, menu, seletor de seção, diálogo em tela cheia, fila e tabelas em cartões, calendário em agenda, Resumo do registro antes das abas). Onde o Figma de 360 esconde algo que o 1280 mostra (título da página, botões do calendário, migalhas), o HTML mantém: a seção 4 lista cada caso. Na fila, a seleção em lote some a 360 nos dois (barra de lote e caixas de seleção), mas o HTML não tem o link "Selecionar" nem a linha "Ordenado por prazo de SLA" do Figma. No portal os botões dos diálogos ficam na ordem do Figma de 360 (Voltar em cima); no atendimento, o principal em cima, também como no Figma.
- **D-12, quadro de 360 do diálogo de rejeição (45:13966).** O diálogo no Figma é mais largo que a tela e aparece cortado à esquerda; o HTML o abre em tela cheia. Os 71% dessa linha vêm daí. Proposta PEND-055.
- **D-13, tabelas a 360.** A fila (TELA-101) e as tabelas da administração viram cartões por CSS (`display` em `tr` e `td`, cabeçalho escondido). Isso tira a semântica de tabela para leitor de tela em alguns navegadores, e na administração o rótulo de cada valor vem de `::before`, que nem todo leitor de tela lê. No produto, a versão de 360 deve ser marcação de lista ou cartão própria, não a tabela reestilizada.

Suposições (o Figma não decidia): tons de prioridade P3 e P4; lugar da faixa em 122:14715; pessoa "JP, Juliana Prado" no histórico da TELA-119; estilo da segunda mensagem de erro em 114:62233; tom informativo da faixa "já decidida" da TELA-042.

## 4. 360 px e tema escuro

Todos os quadros de 360 e escuro que têm par entre os 63 convertidos foram comparados pelo mesmo método (largura 360 pela janela do Playwright, tema escuro pelo parâmetro `?tema=escuro`). Quadros de 360 e escuro sem par entre os 63 (por exemplo 114:60107, a variante emergencial a 360, e 144:37012) ficaram fora.

### 360 px claro (36 quadros)

A 360 o HTML usa a barra do aplicativo do Figma (menu, título da página, busca, novo e sino; o título vem do quadro de 360) no atendimento e na administração, e o cabeçalho do Figma no portal (menu, marca reduzida, busca, carrinho, sino e avatar). O menu mostra a navegação e Esc fecha. Na administração a SubNav vira o seletor "Seção da administração".

| Tela | Quadro 1280 | Quadro 360 | Altura HTML / Figma | Pixels diferentes | Observação |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1052` | 2624 / 2576 | 9,49% |  |
| TELA-013 | `38:2397` | `38:2506` | 1357 / 1329 | 8,04% |  |
| TELA-014 | `39:4224` | `39:4380` | 2109 / 2065 | 13,22% |  |
| TELA-014 | `39:4661` | `39:4837` | 2255 / 2211 | 13,15% |  |
| TELA-015 | `39:5209` | `39:5406` | 2091 / 2011 | 11,72% |  |
| TELA-015 | `39:5918` | `39:6131` | 2273 / 2195 | 12,52% |  |
| TELA-015 | `75:10941` | `75:11183` | 2135 / 2089 | 10,99% |  |
| TELA-015 | `75:11417` | `75:11646` | 2223 / 2143 | 11,99% |  |
| TELA-015 | `39:6337` | `39:6534` | 2091 / 2011 | 11,71% |  |
| TELA-016 | `39:6659` | `39:6774` | 1498 / 1372 | 15,64% | Título maior no HTML (quebra em três linhas). |
| TELA-017 | `44:3889` | `44:4023` | 1644 / 1499 | 12,45% | Cartões 145 px mais altos no total (quebra das linhas de evento). |
| TELA-018 | `44:4808` | `44:5115` | 3351 / 3227 | 10,7% |  |
| TELA-022 | `45:13527` | `45:13659` | 1321 / 1296 | 9,64% |  |
| TELA-022 | `45:13800` | `45:13966` | 1321 / 1296 | 71% | O quadro do Figma tem o diálogo mais largo que a tela, cortado à esquerda; o HTML o abre em tela cheia. |
| TELA-038 | `122:14439` | `122:14646` | 3351 / 978 | 10,04% |  |
| TELA-042 | `123:22751` | `123:22858` | 931 / 960 | 16,72% | No Figma os campos Para, Pedido por e Pedido em ficam empilhados e os botões ocupam a largura toda; no HTML ficam lado a lado. |
| TELA-042 | `123:23159` | `123:23251` | 800 / 760 | 11,7% |  |
| TELA-100 | `43:3109` | `43:4178` | 2179 / 2079 | 12,61% |  |
| TELA-101 | `41:70` | `41:2796` | 2426 / 1396 | 14,6% | O Figma esconde o título; o HTML o mantém. Seleção em lote some nos dois; o HTML não tem "Selecionar" nem "Ordenado por prazo de SLA"; o estado vai como etiqueta. |
| TELA-106 | `47:17896` | `47:19809` | 2602 / 2396 | 21,05% | O Figma troca as migalhas por um link "Incidentes" e tem uma linha de ações a menos (sem Atribuir e Mais ações); o HTML mantém migalhas e as quatro ações. O Resumo vem depois das ações nos dois. |
| TELA-108 | `52:15204` | `52:15937` | 2465 / 2211 | 12,52% |  |
| TELA-110 | `55:16119` | `55:16856` | 1880 / 1135 | 14,41% | O Figma esconde o título e os botões Semana, Filtros e Registrar mudança; o HTML os mantém acima da agenda. |
| TELA-111 | `55:16975` | `55:17528` | 1310 / 1258 | 17,05% | O HTML mantém o título da página acima das abas. |
| TELA-117 | `114:59079` | `114:59363` | 2303 / 2475 | 9,67% |  |
| TELA-119 | `114:60706` | `114:60875` | 2602 / 760 | 16,85% |  |
| TELA-120 | `114:61450` | `114:61547` | 2602 / 760 | 15,43% |  |
| TELA-123 | `114:62023` | `114:62155` | 2602 / 872 | 7,71% |  |
| TELA-130 | `145:37438` | `145:37748` | 2363 / 918 | 15,41% |  |
| TELA-132 | `142:57853` | `142:58761` | 2602 / 884 | 10,95% |  |
| TELA-132 | `143:36260` | `143:36707` | 2602 / 760 | 13,93% |  |
| TELA-200 | `72:14356` | `72:14971` | 2323 / 2328 | 9,93% |  |
| TELA-226 | `83:11742` | `83:12411` | 2224 / 2189 | 10,05% |  |
| TELA-227 | `83:12823` | `83:13164` | 2732 / 2801 | 11,06% |  |
| TELA-228 | `83:13367` | `83:13935` | 1761 / 1744 | 11,18% |  |
| TELA-229 | `83:14333` | `83:14657` | 900 / 936 | 31,79% | No Figma o diálogo do token fica sobre a página, com véu; o HTML o abre em tela cheia, como os outros diálogos de 360. |
| TELA-245 | `126:22258` | `126:22630` | 1772 / 920 | 11,11% | O Figma mostra as entregas em cartões resumidos; o HTML usa cartões com rótulo e valor por coluna. |

- Diálogos a 360: a janela da captura tem a altura do quadro do Figma, então a altura HTML da tabela é a do documento por trás e não conta; os números ficam de 7,71% a 16,85%, salvo 45:13800 e 83:14333 (D-12 e a observação da linha).
- Telas de página: de 8% a 17%, salvo 47:17896 (21%, migalhas e linha de ações), com o HTML em geral mais alto (o texto quebra em outro ponto e alguns blocos que o Figma esconde ficam). As maiores diferenças de altura: 41:70 (o HTML mostra as 12 linhas da fila em cartões contra 6 no Figma, e mantém o título), 55:16119 e 55:16975 (título e botões mantidos) e 126:22258 (cartões de entrega mais altos).
- O quadro de 360 de 114:61087 e 114:61694 (avisos) não existe no Figma; os de TELA-104, 105 e 109 também não (só desktop).

### Tema escuro, 1280 px (14 quadros)

| Tela | Quadro 1280 claro | Quadro escuro | Altura HTML / Figma | Pixels diferentes (escuro) | Pixels diferentes (claro) |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1054` | 1408 / 1405 | 1,1% | 1,13% |
| TELA-014 | `39:4224` | `39:4381` | 1451 / 1475 | 4,72% | 4,94% |
| TELA-015 | `39:5209` | `39:5407` | 1145 / 1145 | 1,22% | 1,25% |
| TELA-015 | `75:10941` | `117:48099` | 1133 / 1167 | 2,34% | 2,33% |
| TELA-015 | `75:11417` | `117:48195` | 1201 / 1201 | 1,29% | 1,34% |
| TELA-018 | `44:4808` | `44:5116` | 2071 / 2039 | 3,52% | 3,56% |
| TELA-100 | `43:3109` | `148:80840` | 1038 / 1020 | 5,39% | 5,23% |
| TELA-101 | `41:70` | `41:1945` | 903 / 891 | 13,43% | 10,7% |
| TELA-105 | `51:11986` | `148:80913` | 1067 / 1062 | 6,21% | 6,75% |
| TELA-106 | `47:17896` | `47:19049` | 1271 / 1272 | 5,56% | 5,86% |
| TELA-106 | `47:18287` | `47:19429` | 1271 / 1270 | 6,65% | 6,97% |
| TELA-200 | `72:14356` | `72:14664` | 1005 / 1005 | 4,19% | 4,28% |
| TELA-226 | `83:11742` | `83:12078` | 1005 / 1005 | 5% | 4,77% |
| TELA-228 | `83:13367` | `83:13657` | 1005 / 1005 | 4,62% | 4,72% |

A diferença no escuro fica na mesma ordem da do claro em todos os quadros: as variáveis do tema escuro batem. TELA-101 sobe de 10,7% para 13,43%; não investiguei a causa.

### Tema escuro, 360 px (4 quadros)

| Tela | Quadro 1280 claro | Quadro 360 escuro | Altura HTML / Figma | Pixels diferentes (360 escuro) | Pixels diferentes (360 claro) |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1178` | 2624 / 2576 | 6,88% | 9,49% |
| TELA-014 | `39:4224` | `39:4427` | 2109 / 2065 | 12,96% | 13,22% |
| TELA-015 | `39:5209` | `39:5498` | 2091 / 2011 | 12,18% | 11,72% |
| TELA-018 | `44:4808` | `44:5249` | 3355 / 3227 | 10,73% | 10,78% |

### 1440 e 360 px sem rolagem lateral

Os 63 arquivos abrem a 1440 px e a 360 px sem rolagem lateral (Playwright, `scrollWidth` do documento). Não há quadro de 1440 no Figma para comparar (P-080).

## 5. Acessibilidade

- HTML semântico: `header`, `nav`, `main`, `aside`, títulos em ordem, tabelas com `th` e `scope`, formulários com `label`, `fieldset` e `legend`, mensagens de erro ligadas por `aria-describedby`, região viva (`aria-live`) no aviso do formulário da TELA-014.
- Teclado: link "Ir para o conteúdo", ordem de tabulação na ordem visual, diálogo com foco preso (`showModal`), Esc volta ao quadro anterior, conteúdo de fundo `inert`.
- Foco visível: anel de 2 px na cor de foco com afastamento de 2 px em todo controle (handoff 4.1). Para os cinco componentes sem variante de foco no Figma (PEND-043: Migalhas, Paginacao, ItemNotificacao, LinhaTarefa, EventoCalendario) vale a mesma regra geral; LinhaTarefa usa `:focus-within`. ItemNotificacao e EventoCalendario não aparecem nas telas convertidas.
- Contraste: as cores vêm das variáveis do `@theme` do handoff, que já passaram pela verificação AA da Fase 3; não refiz a medida cor a cor.
- Ícones: Lucide em SVG embutido com `aria-hidden`, nome acessível no botão.
- 360 px: o botão Menu tem `aria-expanded` e `aria-controls`, Esc fecha a navegação e devolve o foco ao botão; o seletor de seção tem rótulo visível. As tabelas em cartão perdem parte da semântica de tabela (D-13).

## 6. O que falta, por prioridade

1. **Conferência de fidelidade por outra pessoa (alta, R19):** este relatório mede e lista; quem aprova é outra pessoa antes do G4.
2. **360 px, blocos que o Figma esconde (média):** título da página, botões do calendário e migalhas do detalhe ficam visíveis no HTML, e a fila não tem "Selecionar" nem "Ordenado por prazo de SLA" (seção 4). Tirar exige marcar no gerador o que é só de 1280; vale decidir antes se o produto segue o Figma de 360 nesses pontos.
3. **360 px, entregas em cartão resumido (baixa):** TELA-245 usa no HTML cartões com rótulo e valor; o Figma resume cada entrega em duas linhas.
4. **Quadros de 360 e escuro sem par entre os 63 (baixa):** 114:60107 (emergencial a 360), 144:37012 (rejeição) e os quadros de 1536 px.
5. **Telas do MVP fora dos seis fluxos (baixa nesta fase):** as demais linhas MVP do mapa de telas.

## 7. Premissas e pendências propostas

Não editei `docs/00-controle`; estas entradas são propostas para quem mantém o controle.

- **P-080:** a medida de fidelidade da Fase 4 é feita a 1280 px, a largura dos quadros do Figma; 1440 px vale como verificação de que o layout não quebra (feita: nenhuma rolagem lateral nos 63 arquivos), não como comparação.
- **P-081:** diálogo modal usa o `<dialog>` nativo, centralizado na janela, e o Toast fica fixo no canto inferior direito; a posição desenhada no Figma é ilustração, não requisito.
- **P-082:** abas que trocam de quadro no Figma são links de navegação no protótipo; no produto, a decisão entre rota e painel fica para a spec de cada tela.
- **PEND-050:** completar a comparação de 360 px e escuro (seção 4), pôr os botões de menu e busca no cabeçalho do portal a 360 e fazer o layout de 360 do atendimento e da administração no protótipo. Feito nesta rodada; o que sobrou está na seção 6, itens 2 a 4.
- **PEND-051:** Designer confirmar os tons de prioridade P3 e P4 e as suposições da seção 3.
- **PEND-052:** o crachá do carrinho no cabeçalho do Figma ignora a propriedade de contagem (mostra sempre 2).
- **PEND-053:** Designer confirmar se as duas frases de erro do diálogo Nova tarefa ("fazer" e "executar" a tarefa) são intencionais; parece texto duplicado.
- **PEND-054:** converter os 9 quadros do J-03 antes do G4, ou o G4 aceitar o J-03 sem protótipo HTML. Feito: os 9 quadros estão na seção 2 e o J-03 navega do calendário ao detalhe, às abas, à central de aprovações, ao kanban e ao registro.
- **PEND-055 (proposta):** Designer corrigir o quadro de 360 do diálogo de rejeição (45:13966), que tem o diálogo mais largo que a tela (D-12).
