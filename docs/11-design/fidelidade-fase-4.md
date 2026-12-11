# Fidelidade da Fase 4: protótipo HTML contra o Figma

Relatório de quem converteu as telas (desenvolvedor de front-end). A conferência de fidelidade é de outra pessoa, antes do G4 (R19): este documento não aprova nada, só mede e lista.

- Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K` (mapa em [mapa-de-telas.md](mapa-de-telas.md)), lido só para leitura.
- Protótipo: [`prototipo-html/`](../../prototipo-html/README.md), HTML estático gerado por `prototipo-html/_fonte/gerar.mjs`, sem dependência de rede em tempo de execução.
- Data da medição: 10/12/2026; refeita em 11/12/2026, depois das correções do G4 (PEND-080 a PEND-085, `revisao-fidelidade-g4.md`), com os quadros que a Designer corrigiu no Figma capturados de novo (`39:6659`, `39:6774`, `45:13966`, `55:16856`, `114:60706`, `114:60875`, `114:60913`, `114:61087`, `114:61450`, `114:61547`, `114:62233`, os quatro da TELA-042 e, pelo crachá do carrinho, os cinco da TELA-015 em 1280 e 360, três no escuro e um em 360 escuro). Terceira medida em 11/12/2026, depois da reconferência do G4 (PEND-097 a 099, mais a PEND-089 e a PEND-098 com as decisões P-150 e P-151 da Designer), com os quadros que mudaram no Figma capturados de novo: `39:4224`, `39:4661`, `39:4380`, `39:4837`, `39:4381`, `39:4427` (fichas do `SeletorPessoa`), `126:22630` (Ver payload em cada cartão) e o quadro novo `216:24514` (payload em tela cheia a 360). Todos os números deste documento são dessa terceira medida; a TELA-018 a 360 ficou 8 px mais baixa porque a faixa de cima do editor passou a ter 8 px de respiro, como no `EditorNotaMovel` (73 px, eram 81).

## 1. Método

1. Cada quadro de 1280 px claro foi capturado do Figma por `get_screenshot` (escala 1:1, `maxDimension` 2048).
2. O HTML foi capturado com Playwright (`chromium.launch()` sem opções), largura 1280, tema claro, página inteira. Para quadro de diálogo, a altura da janela é a do quadro do Figma e a captura não é de página inteira, para o diálogo aparecer no mesmo campo de visão.
3. `prototipo-html/_fonte/capturar.mjs` compara pixel a pixel a área comum das duas imagens: um pixel conta como diferente quando algum canal difere mais de 48 em 255. O número é a fração de pixels diferentes. Ele também extrai o texto visível do HTML para conferir contra o texto do Figma.
4. Nos 16 quadros de 1280 com diálogo, a comparação mede também só o recorte do diálogo: a caixa do diálogo no Figma (lida pelo Plugin API, só leitura) contra a caixa do `<dialog>` no HTML, alinhadas pelo canto superior esquerdo. Esse segundo número tira a posição do diálogo na janela da conta (P-081) sem mudar o HTML.
5. As capturas (19 MB) ficaram fora do repositório; o comando abaixo as refaz:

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
| TELA-013 | `38:2397` | `tela-013-catalogo-por-categoria.html` | 800 / 800 | 4,22% | Visual menor: texto e cartões de serviço deslocados 1 a 2 px. Não há filtro em pílula nesta tela (o D-05 saiu, seção 3). |
| TELA-014 | `39:4224` | `tela-014-item-do-catalogo.html` | 1459 / 1483 | 4,95% | Estrutural leve: espaçamento vertical do formulário 24 px menor. |
| TELA-014 | `39:4661` | `tela-014-item-erro-de-validacao.html` | 1537 / 1561 | 5,21% | Estrutural leve: espaçamento do formulário, como em 39:4224. As fichas de pessoa seguem o `SeletorPessoa` refeito (P-151): 38 px de altura, 12 px entre elas e o X num alvo de 32 x 32. |
| TELA-015 | `39:5209` | `tela-015-carrinho.html` | 1145 / 1145 | 1,25% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-015 | `39:5918` | `tela-015-carrinho-erro-de-envio.html` | 1255 / 1257 | 2,58% | Visual menor: texto 1 a 2 px abaixo da faixa de erro; blocos coincidem. |
| TELA-015 | `75:10941` | `tela-015-carrinho-linha-indisponivel.html` | 1133 / 1167 | 2,33% | Estrutural leve: 34 px mais baixa (espaçamento da faixa e das linhas). |
| TELA-015 | `75:11417` | `tela-015-carrinho-limite.html` | 1201 / 1201 | 1,29% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. Crachá do carrinho (D-08). |
| TELA-015 | `39:6337` | `tela-015-carrinho-enviando.html` | 1145 / 1145 | 1,3% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. |
| TELA-016 | `39:6659` | `tela-016-confirmacao-de-envio.html` | 928 / 928 | 2,08% | Visual menor: ícones da lista "Depois disso" e texto deslocado 1 px. Sem crachá do carrinho, como no Figma corrigido (P-123). |
| TELA-017 | `44:3889` | `tela-017-minhas-solicitacoes.html` | 1109 / 1107 | 2,38% | Visual menor: texto deslocado 1 px. Etiqueta de estado à direita do cartão e Anterior desabilitado preenchido de cinza, como no Figma (PEND-083). |
| TELA-018 | `44:4808` | `tela-018-detalhe-da-requisicao.html` | 2071 / 2039 | 3,56% | Estrutural leve: 32 px mais alta (quebra de linha nas linhas de item). |
| TELA-022 | `45:13527` | `tela-022-aprovacoes.html` | 965 / 972 | 4,58% | Estrutural leve: cartões 7 px mais baixos no total (cabeçalho do cartão), o que desloca o texto. |
| TELA-022 | `45:13800` | `tela-022-rejeitar-com-motivo.html` | 965 / 972 | 4,22% (diálogo: 10,27%) | Fundo como em 45:13527; diálogo no mesmo lugar do Figma, com o ícone de alerta em vermelho (G4, achado 11). |
| TELA-038 | `122:14439` | `tela-038-cancelar-pedido.html` | 2071 / 2039 | 29,44% (diálogo: 9,47%) | Posição do diálogo: centralizado no HTML (dialog nativo), ancorado no alto no Figma. |
| TELA-038 | `122:14715` | `tela-038-cancelamento-parcial.html` | 2021 / 1989 | 3,42% | Visual menor: a faixa de cancelamento parcial fica entre a trilha e o título do pedido, como no Figma (PEND-083). |
| TELA-038 | `122:14904` | `tela-038-erro-ao-cancelar.html` | 2071 / 2039 | 27,75% (diálogo: 9,86%) | Posição do diálogo, como em 122:14439. |
| TELA-042 | `123:22751` | `tela-042-decidir-aprovacao.html` | 803 / 805 | 2,2% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. Sem crachá do carrinho (P-123). |
| TELA-042 | `123:22956` | `tela-042-erro-de-comentario.html` | 803 / 805 | 2,33% | Visual menor: só texto (antialiasing e deslocamento de 1 px); blocos, cores e bordas coincidem. Sem crachá do carrinho (P-123). |
| TELA-042 | `123:23068` | `tela-042-aprovada.html` | 800 / 800 | 1,89% | Estrutural leve: no Figma o rodapé vem logo depois do conteúdo, com o link ao lado do texto; no HTML é o rodapé das outras telas do portal (fim da janela, link à direita). Sem crachá do carrinho (P-123). |
| TELA-042 | `123:23159` | `tela-042-ja-decidida.html` | 800 / 800 | 1,94% | Estrutural leve: rodapé, como em 123:23068. Sem crachá do carrinho (P-123). |
| TELA-100 | `43:3109` | `tela-100-visao-geral-do-agente.html` | 1038 / 1020 | 5,23% | Estrutural leve: 18 px mais alta. |
| TELA-101 | `41:70` | `tela-101-fila-por-equipe.html` | 903 / 891 | 10,7% | Estrutural leve: 12 px mais alta (cabeçalho e abas), o que desloca todas as linhas da tabela. Cabeçalho da coluna ordenada mais forte (G4, achado 12). |
| TELA-104 | `46:8512` | `tela-104-kanban-do-pai.html` | 838 / 814 | 5,79% | Estrutural leve: 24 px mais alta; no Figma os cartões têm 280 px em colunas de 264 px e passam da coluna; no HTML cabem nela. |
| TELA-105 | `51:11986` | `tela-105-detalhe-do-ritm.html` | 1067 / 1062 | 6,75% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-105 | `51:12856` | `tela-105-aba-tarefas.html` | 800 / 800 | 6,35% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-105 | `51:13250` | `tela-105-aba-aprovacoes.html` | 800 / 800 | 4,52% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `47:17896` | `tela-106-atividade-nota-privada.html` | 1277 / 1272 | 7,65% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `47:18287` | `tela-106-atividade-resposta.html` | 1275 / 1270 | 7,97% | Visual menor: editor e controle segmentado. |
| TELA-106 | `48:10324` | `tela-106-aba-tarefas.html` | 979 / 974 | 4,32% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-106 | `48:11288` | `tela-106-aba-sla.html` | 979 / 974 | 7,38% | Visual menor: barras de progresso do SLA. |
| TELA-108 | `52:15204` | `tela-108-detalhe-da-mudanca.html` | 1144 / 1141 | 6,14% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16168` | `tela-108-aba-tarefas.html` | 861 / 858 | 6,1% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16605` | `tela-108-aba-aprovacoes.html` | 861 / 858 | 4,99% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-108 | `52:16899` | `tela-108-aba-sla.html` | 861 / 858 | 4,72% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-109 | `51:13534` | `tela-109-detalhe-da-tarefa.html` | 1115 / 1094 | 6,42% | Estrutural leve: 21 px mais alta (seções do painel). |
| TELA-109 | `51:14348` | `tela-109-aba-atividade.html` | 849 / 844 | 6,94% | Visual menor: botões do cabeçalho do registro 4 a 8 px mais estreitos (a fila de ações começa em outro x) e texto deslocado 1 a 2 px; blocos no lugar. |
| TELA-110 | `55:16119` | `tela-110-calendario-de-mudancas.html` | 871 / 873 | 4,58% | Visual menor: eventos do calendário quebram linha em outro ponto nas colunas estreitas; blocos no lugar. Ícones da legenda coloridos e número da mudança como código na cor do texto, com o cartão inteiro clicável, como no Figma (PEND-099). |
| TELA-111 | `55:16975` | `tela-111-central-de-aprovacoes.html` | 800 / 800 | 6,54% | Visual menor: botões dos cartões e texto da delegação deslocados 2 a 4 px. |
| TELA-117 | `114:59079` | `tela-117-registrar-mudanca.html` | 1649 / 1613 | 3,35% | Estrutural leve: 36 px mais alta (áreas de texto de 112 px); o formulário desce a partir de Descrição. |
| TELA-117 | `114:60310` | `tela-117-erro-de-validacao.html` | 1901 / 1841 | 3,82% | Estrutural leve: 60 px mais alta, pela causa de 114:59079 e pela caixa do motivo da emergência. |
| TELA-119 | `114:60706` | `tela-119-ajustar-prioridade.html` | 1277 / 1272 | 23,65% (diálogo: 9,35%) | Posição do diálogo: Figma o ancora perto do gatilho. Juliana Prado como "Coordenadora de grupo" na navegação, como no Figma corrigido (P-120). Página 6 px mais alta que antes pelas bordas de 2 px da nota privada (PEND-082). |
| TELA-119 | `114:60913` | `tela-119-erro.html` | 1277 / 1272 | 23,86% (diálogo: 8,46%) | Posição do diálogo, como em 114:60706. |
| TELA-119 | `114:61087` | `tela-119-prioridade-ajustada.html` | 1277 / 1272 | 12,9% | Posição do aviso: o Toast do Figma fica em y 820 do quadro; no HTML ele é fixo no canto inferior direito da janela. A aba Atividade leva a 47:17896, como no Figma (PEND-083). |
| TELA-120 | `114:61450` | `tela-120-escalar.html` | 1277 / 1272 | 23,82% (diálogo: 8,13%) | Posição do diálogo, como em 114:60706. Legenda do grupo de rádios só para leitor de tela. "Coordenadora de grupo do Service Desk N1" em Quem será avisado (P-120). |
| TELA-120 | `114:61694` | `tela-120-escalado.html` | 1277 / 1272 | 10,56% | Posição do aviso, como em 114:61087. A aba Atividade leva a 47:17896 (PEND-083). |
| TELA-123 | `114:62023` | `tela-123-nova-tarefa.html` | 1277 / 1272 | 18,31% (diálogo: 9,29%) | Posição do diálogo: Figma em y 96. |
| TELA-123 | `114:62233` | `tela-123-erro-de-validacao.html` | 1277 / 1272 | 17,26% (diálogo: 9,62%) | Posição do diálogo, como em 114:62023. Só o erro do campo Grupo, ligado por `aria-describedby`; a segunda frase saiu do Figma e do HTML (PEND-086 e PEND-083). |
| TELA-130 | `145:37438` | `tela-130-cancelar-pelo-agente.html` | 1067 / 1062 | 7,71% (diálogo: 9,42%) | Posição do diálogo: centralizado no HTML, y 151 no Figma (diferença pequena aqui). |
| TELA-130 | `145:37592` | `tela-130-erro.html` | 1067 / 1062 | 7,53% (diálogo: 8,88%) | Posição do diálogo, como em 145:37438. |
| TELA-132 | `142:57853` | `tela-132-colocar-em-espera.html` | 1277 / 1272 | 7,24% (diálogo: 10,48%) | Posição do diálogo: Figma em y 269 (D-01). |
| TELA-132 | `142:58306` | `tela-132-espera-outro-sem-texto.html` | 1277 / 1272 | 7,22% (diálogo: 9,03%) | Posição do diálogo: Figma em y 279 (D-01). |
| TELA-132 | `143:35810` | `tela-132-resolucao-bloqueada.html` | 1277 / 1272 | 5,64% (diálogo: 6,06%) | Posição do diálogo: Figma em y 313 (D-01). |
| TELA-132 | `143:36260` | `tela-132-resolucao-preenchida.html` | 1277 / 1272 | 5,96% (diálogo: 10,37%) | Posição do diálogo: Figma em y 323 (D-01). |
| TELA-200 | `72:14356` | `tela-200-painel-de-administracao.html` | 1005 / 1005 | 4,28% | Visual menor: duas linhas de "Alterações recentes" quebram em outro ponto; atalhos 4 px abaixo. |
| TELA-226 | `83:11742` | `tela-226-integracoes.html` | 1005 / 1005 | 3,18% | Visual menor: tabela de origens. As células quebram linha como no Figma e a tabela cabe no cartão; antes passava 33 px da borda, o que a diferença de pixels não via (G4, achado 2). |
| TELA-227 | `83:12823` | `tela-227-nova-origem.html` | 1870 / 1840 | 4,98% | Estrutural leve: 30 px mais alta (tabela e fieldsets). |
| TELA-228 | `83:13367` | `tela-228-testar-payload.html` | 1005 / 1005 | 4,72% | Visual menor: bloco de JSON com quebra e entrelinha diferentes (fonte mono em subconjunto, D-03). |
| TELA-228 | `83:14086` | `tela-228-json-invalido.html` | 1005 / 1005 | 3,84% | Visual menor: bloco de JSON, como em 83:13367. |
| TELA-229 | `83:14333` | `tela-229-token-exibido.html` | 1005 / 1005 | 4,95% (diálogo: 9,04%) | Visual menor: o Figma não tem divisórias no cabeçalho e no rodapé do diálogo (D-09). X de fechar no cabeçalho, com o destino do Concluir (PEND-083). Bloco do segredo com tracejado de 2 px (PEND-082). |
| TELA-245 | `126:22258` | `tela-245-entregas.html` | 1005 / 1005 | 3,42% | Visual menor: linhas da tabela de entregas com 2 a 4 px de diferença de altura, o que desloca o texto. |
| TELA-245 | `126:22742` | `tela-245-falhas-24h.html` | 1005 / 1005 | 2,56% | Visual menor: tabela, como em 126:22258. |
| TELA-245 | `126:23044` | `tela-245-payload.html` | 1005 / 1005 | 23,67% (diálogo: 8,84%) | Posição do diálogo de payload. |

Classes: **visual menor** (não muda leitura nem comportamento), **estrutural leve** (espaçamento ou altura), **estrutural** (posição ou forma de um bloco), **suposição** (o Figma não dizia e escolhi).

Todas as 63 linhas foram revistas quadro a quadro: para cada uma olhei o mapa dos pixels diferentes sobre a captura do HTML (pixel diferente em vermelho) e, onde o mapa apontava um bloco e não só texto, o recorte lado a lado do Figma e do HTML. "Só texto" quer dizer que o mapa marca apenas o desenho das letras, sem borda, fundo ou ícone fora do lugar. A revisão é de quem converteu; a conferência de fidelidade (R19) continua sendo de outra pessoa.

As telas do INC0004512 (TELA-106, 119, 120, 123 e 132) ficaram 6 px mais altas que na primeira medida, e a diferença de pixels subiu um pouco (47:17896 de 5,86% para 7,65%). Com as bordas de 2 px (PEND-082), o editor passou a 202 px e cada nota privada a 156 px, as alturas do Figma (`114:62262` e `114:62266`), e o painel Atividade bate com o Figma posição por posição. O que sobra vem de cima: as abas têm 44 px no HTML e 33 no Figma, e o painel começa em y 239 contra 234. Antes, as notas 2 px mais baixas compensavam esse deslocamento. Os números de diálogo da TELA-123 com erro usam a caixa nova do Figma (560 x 698, sem a segunda frase).

Os ícones dos botões foram conferidos pelo componente principal de cada instância (`Botao` e `BotaoIcone`), não pelo nome da camada.

## 3. Desvios conhecidos

- **D-01, posição do diálogo.** O `<dialog>` nativo com `showModal()` centraliza na janela; no Figma o diálogo fica ancorado no alto ou perto do gatilho. É a causa dos 17% a 30% em 122:14439, 122:14904, 114:60706, 114:60913, 114:61450, 114:62023, 114:62233 e 126:23044. Comparando só o recorte do diálogo, os 16 quadros com diálogo ficam entre 6,06% e 10,48%: o conteúdo do diálogo bate, a diferença era o lugar na janela. Proposta P-081.
- **D-02, abas.** As abas são links (`role="tab"` sobre `<a>`), porque cada aba do Figma é outro quadro.
- **D-03, fonte.** IBM Plex Sans e Mono embutidas em subconjunto Latin1; o Figma usa a fonte completa. Muda o antialiasing, não o desenho.
- **D-04, largura.** O briefing pede 1440 e 360; os quadros do Figma são de 1280 (e 1536 em parte do atendimento). Medi a 1280. Proposta P-080.
- **D-05, retirado.** O relatório anterior falava em chips em pílula nas TELA-013, 017 e 022; o parecer do G4 (seção 5.1) não o confirmou, e eu também não: não há filtro em pílula nessas telas, e o avatar e o contador das abas são pílula nos dois. A diferença real da TELA-017 era a posição da etiqueta de estado e a paginação, já corrigidas (PEND-083).
- **D-06, aviso de sucesso.** Em 114:61087 e 114:61694 o aviso é o componente Toast (tom sucesso). No Figma ele está desenhado em y 820 do quadro; no HTML fica fixo no canto inferior direito da janela, a 24 px das bordas, com `role="status"`. Proposta P-081.
- **D-07, resolvido.** A segunda frase de erro da TELA-123 era duplicada (parecer do G4, seção 5.2). A Designer a tirou do Figma (PEND-086) e o HTML também: fica só "Escolha o grupo que vai fazer a tarefa.", no campo Grupo, ligada por `aria-describedby`.
- **D-08, resolvido.** O crachá do carrinho do Figma agora segue a propriedade (P-123, PEND-052): 3 nos quadros do carrinho, 20 no limite e nenhum crachá nas TELA-016 e 042, onde o carrinho está vazio. O HTML segue o mesmo (`carrinho: 0` esconde o crachá).
- **D-09, diálogo do token.** O Figma não tem divisória no cabeçalho e no rodapé desse diálogo; o HTML segue o componente Modal com divisórias. O X de fechar, que faltava, entrou no cabeçalho com o destino do Concluir (PEND-083).
- **D-10, nomes acessíveis sem texto no Figma.** Todo controle sem texto visível ganhou nome acessível (`aria-label` nos botões só de ícone, como "Mais ações", "Ver como kanban", "Fechar", "Selecionar todos"), as tabelas ganharam `<caption>` oculta, os grupos de abas e de ações em lote ganharam rótulo, e campos sem rótulo visível ganharam `<label class="visualmente-oculto">` (por exemplo "Mensagem" e a legenda do grupo de rádios de escalonamento na TELA-120). Esses textos não estão no Figma; para listá-los: `grep -rhoE 'aria-label="[^"]*"|<caption[^>]*>[^<]*|visualmente-oculto[^>]*>[^<]*' prototipo-html/telas`.

- **D-11, 360 px.** O layout de 360 do HTML vem de regras gerais de CSS abaixo de 768 px sobre o mesmo HTML de 1280 (barra do aplicativo, menu, seletor de seção, diálogo em tela cheia, fila e tabelas em cartões, calendário em agenda, Resumo do registro antes das abas). Depois do G4 (PEND-084, parecer seção 5.3), o 360 segue o Figma onde o que ele esconde continua alcançável: o `h1` da fila, do calendário e da central de aprovações fica oculto só visualmente; a trilha vira um link de volta ao nível de cima com área de 44 px; a fila ganhou "Selecionar", "Ordenado por prazo de SLA" e o conteúdo do cartão do Figma; o Resumo do incidente esconde Impacto, Urgência, Canal e Aberto em; as ações do portal ficam em pilha; o calendário segue o quadro novo (P-121). O que o Figma de 360 esconde e não tem outro caminho continua no HTML (Filtros, Salvar visão e kanban da fila; Atribuir e Mais ações do incidente): a seção 4 lista cada caso. Marcas no gerador: `so-estreito`, `oculto-estreito`, `some-estreito`, `pilha-estreita`. No portal os botões dos diálogos ficam na ordem do Figma de 360 (Voltar em cima); no atendimento, o principal em cima; na rejeição da TELA-022, lado a lado (P-122).
- **D-12, resolvido.** O quadro `45:13966` tinha o diálogo mais largo que a tela (71% de diferença). A Designer o refez em tela cheia, 360 x 760 (P-122, PEND-055), e o HTML seguiu o novo desenho: 0,94%.
- **D-13, tabelas a 360.** A fila (TELA-101) e as tabelas da administração viram cartões por CSS (`display` em `tr` e `td`, cabeçalho escondido). Isso tira a semântica de tabela para leitor de tela em alguns navegadores, e na administração o rótulo de cada valor vem de `::before`, que nem todo leitor de tela lê. No produto, a versão de 360 deve ser marcação de lista ou cartão própria, não a tabela reestilizada.

Suposições: o relatório anterior listava cinco (tons de P3 e P4, lugar da faixa em 122:14715, pessoa "JP" na TELA-119, estilo da segunda mensagem de erro em 114:62233 e tom da faixa "já decidida" da TELA-042). Nenhuma era suposição: o Figma decide todas (parecer do G4, seção 5.2). P3, P4, a pessoa JP e o tom da faixa já estavam como no Figma; a faixa e a mensagem de erro foram corrigidas (PEND-083).

## 4. 360 px e tema escuro

Todos os quadros de 360 e escuro que têm par entre os 63 convertidos foram comparados pelo mesmo método (largura 360 pela janela do Playwright, tema escuro pelo parâmetro `?tema=escuro`). Quadros de 360 e escuro sem par entre os 63 (por exemplo 114:60107, a variante emergencial a 360, e 144:37012) ficaram fora.

### 360 px claro (37 quadros)

A 360 o HTML usa a barra do aplicativo do Figma (menu, título da página, busca, novo e sino; o título vem do quadro de 360) no atendimento e na administração, e o cabeçalho do Figma no portal (menu, marca reduzida, busca, carrinho, sino e avatar). O menu mostra a navegação e Esc fecha. Na administração a SubNav vira o seletor "Seção da administração".

| Tela | Quadro 1280 | Quadro 360 | Altura HTML / Figma | Pixels diferentes | Observação |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1052` | 2654 / 2576 | 9,93% | Busca e Buscar em pilha, na largura toda, como no Figma (G4, achado 6). |
| TELA-013 | `38:2397` | `38:2506` | 1381 / 1329 | 10,65% |  |
| TELA-014 | `39:4224` | `39:4380` | 2201 / 2097 | 13,83% | Solicitar agora e Adicionar ao carrinho em pilha, na largura toda, dentro do cartão (G4, achado 6). Trilha como link de volta. |
| TELA-014 | `39:4661` | `39:4837` | 2347 / 2243 | 13,64% | Como em 39:4380. |
| TELA-015 | `39:5209` | `39:5406` | 2091 / 2011 | 11,72% |  |
| TELA-015 | `39:5918` | `39:6131` | 2273 / 2195 | 12,52% |  |
| TELA-015 | `75:10941` | `75:11183` | 2135 / 2089 | 10,99% |  |
| TELA-015 | `75:11417` | `75:11646` | 2223 / 2143 | 11,99% |  |
| TELA-015 | `39:6337` | `39:6534` | 2091 / 2011 | 11,71% |  |
| TELA-016 | `39:6659` | `39:6774` | 1498 / 1372 | 15,6% | Título maior no HTML (quebra em três linhas). Sem crachá do carrinho, como no Figma corrigido (P-123). |
| TELA-017 | `44:3889` | `44:4023` | 1620 / 1499 | 9,76% | Número, título e etiqueta de estado em pilha no cartão, como no Figma. |
| TELA-018 | `44:4808` | `44:5115` | 3355 / 3227 | 10,75% |  |
| TELA-022 | `45:13527` | `45:13659` | 1321 / 1296 | 9,64% |  |
| TELA-022 | `45:13800` | `45:13966` | 1321 / 760 | 0,94% | Quadro do Figma corrigido (P-122): diálogo em tela cheia, 360 x 760. O HTML segue: X à direita e os dois botões dividindo o rodapé. |
| TELA-038 | `122:14439` | `122:14646` | 3355 / 978 | 10,04% |  |
| TELA-042 | `123:22751` | `123:22858` | 1071 / 960 | 13,31% | Para, Pedido por e Pedido em empilhados e Aprovar e Rejeitar na largura toda, como no Figma. |
| TELA-042 | `123:23159` | `123:23251` | 837 / 760 | 11,51% |  |
| TELA-100 | `43:3109` | `43:4178` | 2179 / 2079 | 13,02% |  |
| TELA-101 | `41:70` | `41:2796` | 2418 / 1396 | 14,18% | `h1` e descrição ocultos só visualmente (parecer do G4, seção 5.3). Cartão como no Figma: número como código, selo de incidente grave, estado em texto com "sem responsável", contador de tarefas, "Selecionar" e "Ordenado por prazo de SLA". O HTML mantém Filtros, Salvar visão e Ver como kanban, que o Figma de 360 esconde. A altura vem das 12 linhas contra 6 no Figma. |
| TELA-106 | `47:17896` | `47:19809` | 2496 / 2396 | 21,98% | Trilha como link de volta "Incidentes" com área de 44 px; Resumo sem Impacto, Urgência, Canal e Aberto em (ficam na aba Detalhes); editor no leiaute do `EditorNotaMovel` (`47:21957`): rótulos do controle segmentado em 12 px numa linha, aviso em 14 px em duas linhas, respiro de 8 px, e "Nota privada" numa linha no cabeçalho da nota (PEND-099). A página ficou 24 px mais alta: o editor passou de 266 para 274 px, a altura do `EditorNotaMovel` privado (`47:21957`), e cada um dos dois cabeçalhos de nota privada de 52 para 60 px, com o aviso em três linhas ao lado do rótulo. O que vem abaixo desce junto; daí o número maior (21,09% antes). O HTML mantém Atribuir e Mais ações, que o Figma de 360 não mostra. |
| TELA-108 | `52:15204` | `52:15937` | 2489 / 2211 | 11,64% |  |
| TELA-110 | `55:16119` | `55:16856` | 1786 / 1191 | 10,28% | Quadro do Figma desenhado no G4 (P-121): sem Semana, Filtros na linha de navegação e Registrar mudança na largura toda. O HTML segue; `h1` oculto só visualmente. Como no Figma (PEND-099): ícones da legenda coloridos, congelamento no título do dia ("Qui, 10/12. Congelamento: fechamento contábil") no lugar da etiqueta, título do dia em 14 px, número da mudança como código com o cartão inteiro clicável e o Comitê sem ícone. A altura vem do painel de conflito, que o Figma de 360 não mostra. |
| TELA-111 | `55:16975` | `55:17528` | 1240 / 1258 | 15,83% | `h1` e descrição ocultos só visualmente, como no Figma. |
| TELA-117 | `114:59079` | `114:59363` | 2303 / 2475 | 9,67% |  |
| TELA-119 | `114:60706` | `114:60875` | 2496 / 760 | 16,85% |  |
| TELA-120 | `114:61450` | `114:61547` | 2496 / 760 | 15,55% |  |
| TELA-123 | `114:62023` | `114:62155` | 2496 / 872 | 7,71% |  |
| TELA-130 | `145:37438` | `145:37748` | 2387 / 918 | 15,41% |  |
| TELA-132 | `142:57853` | `142:58761` | 2496 / 884 | 10,95% |  |
| TELA-132 | `143:36260` | `143:36707` | 2496 / 760 | 13,93% |  |
| TELA-200 | `72:14356` | `72:14971` | 2323 / 2328 | 9,93% |  |
| TELA-226 | `83:11742` | `83:12411` | 2240 / 2189 | 10,11% |  |
| TELA-227 | `83:12823` | `83:13164` | 2756 / 2801 | 11,2% |  |
| TELA-228 | `83:13367` | `83:13935` | 1761 / 1744 | 11,04% |  |
| TELA-229 | `83:14333` | `83:14657` | 900 / 936 | 31,95% | No Figma o diálogo do token fica sobre a página, com véu; o HTML o abre em tela cheia, como os outros diálogos de 360. |
| TELA-245 | `126:22258` | `126:22630` | 1232 / 1060 | 11,48% | Quadro refeito pela Designer (PEND-098, P-150). Cartão em duas linhas, como no Figma: data e código com o resultado; registro ou erro com o botão terciário Ver payload de 44 px à direita, em cada cartão, com o nome "Ver payload de 04/12 10:41, código 422". Os cinco levam ao mesmo quadro de payload (o das 10:41), como as reações do Figma; na tabela de 1280 só o das 10:41 tem destino, como antes. O HTML mantém a trilha como link de volta e a situação da origem, por isso é mais alto. |
| TELA-245 | `126:23044` | `216:24514` | 1232 / 760 | 7,70% | Quadro novo (P-150): payload em tela cheia, X à direita, respiro de 24 px e Fechar, Ajustar mapeamento e Reprocessar empilhados na largura toda, o principal embaixo. Fechar e o X voltam às entregas. |

- Diálogos a 360: a janela da captura tem a altura do quadro do Figma, então a altura HTML da tabela é a do documento por trás e não conta; os números ficam de 0,94% (45:13800, quadro refeito) a 16,85%, salvo 83:14333 (observação da linha).
- Telas de página: de 9% a 16%, salvo 47:17896 (22%: o HTML mantém Atribuir e Mais ações e o editor fica abaixo do Resumo), com o HTML em geral mais alto (o texto quebra em outro ponto e alguns blocos que o Figma esconde ficam). As maiores diferenças de altura: 41:70 (12 linhas da fila contra 6 no Figma) e 55:16119 (agenda e painel de conflito).
- Observações que faltavam no relatório anterior (parecer do G4, seção 4, item 4) estão agora nas linhas de 38:1052 (quadro de 1280 `38:813`), 39:4380, 39:4837 e 41:2796, e na nota abaixo da tabela de 360 escuro para 38:1178; as diferenças que elas descreviam (achados 6 e 7) foram corrigidas.
- A TELA-018 a 360 aparecia com dois números (3351 px e 10,7% numa tabela, 3355 px e 10,78% na outra), de duas rodadas de captura. Nesta medida as três tabelas saem da mesma rodada: 3355 / 3227 e 10,75% no claro.
- O quadro de 360 de 114:61087 e 114:61694 (avisos) não existe no Figma; os de TELA-104, 105 e 109 também não (só desktop).

### Tema escuro, 1280 px (14 quadros)

| Tela | Quadro 1280 claro | Quadro escuro | Altura HTML / Figma | Pixels diferentes (escuro) | Pixels diferentes (claro) |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1054` | 1408 / 1405 | 1,1% | 1,13% |
| TELA-014 | `39:4224` | `39:4381` | 1459 / 1483 | 4,73% | 4,95% |
| TELA-015 | `39:5209` | `39:5407` | 1145 / 1145 | 1,22% | 1,25% |
| TELA-015 | `75:10941` | `117:48099` | 1133 / 1167 | 2,34% | 2,33% |
| TELA-015 | `75:11417` | `117:48195` | 1201 / 1201 | 1,25% | 1,29% |
| TELA-018 | `44:4808` | `44:5116` | 2071 / 2039 | 3,52% | 3,56% |
| TELA-100 | `43:3109` | `148:80840` | 1038 / 1020 | 5,38% | 5,23% |
| TELA-101 | `41:70` | `41:1945` | 903 / 891 | 13,44% | 10,7% |
| TELA-105 | `51:11986` | `148:80913` | 1067 / 1062 | 6,21% | 6,75% |
| TELA-106 | `47:17896` | `47:19049` | 1277 / 1272 | 7,34% | 7,65% |
| TELA-106 | `47:18287` | `47:19429` | 1275 / 1270 | 7,64% | 7,97% |
| TELA-200 | `72:14356` | `72:14664` | 1005 / 1005 | 4,18% | 4,28% |
| TELA-226 | `83:11742` | `83:12078` | 1005 / 1005 | 3,21% | 3,18% |
| TELA-228 | `83:13367` | `83:13657` | 1005 / 1005 | 4,62% | 4,72% |

A diferença no escuro fica na mesma ordem da do claro em todos os quadros: as variáveis do tema escuro batem. A TELA-101 sobe de 10,7% para 13,44%, e a causa é o deslocamento vertical: o HTML é 12 px mais alto acima da tabela, e realinhando por 11 px a área abaixo de y 150 a diferença cai de 16,04% para 5,32% no escuro (de 12,72% para 6,19% no claro). Com o mesmo deslocamento, o escuro arrasta bordas e fundos de contraste mais alto (barra de lote, linhas da tabela), por isso pesa mais. O cabeçalho da coluna ordenada já segue o Figma (G4, achado 12); a caixa de seleção desmarcada do escuro, preenchida no HTML e só contornada no Figma, continua (é o controle nativo com `accent-color`).

### Tema escuro, 360 px (4 quadros)

| Tela | Quadro 1280 claro | Quadro 360 escuro | Altura HTML / Figma | Pixels diferentes (360 escuro) | Pixels diferentes (360 claro) |
| --- | --- | --- | --- | --- | --- |
| TELA-010 | `38:813` | `38:1178` | 2654 / 2576 | 9,46% | 9,93% |
| TELA-014 | `39:4224` | `39:4427` | 2201 / 2097 | 13,59% | 13,83% |
| TELA-015 | `39:5209` | `39:5498` | 2091 / 2011 | 12,18% | 11,72% |
| TELA-018 | `44:4808` | `44:5249` | 3355 / 3227 | 10,69% | 10,75% |

- `38:1178`: a busca e o botão Buscar ficam em pilha na largura toda, como no Figma (G4, achado 6). O texto de exemplo continua cortado no HTML (campo de uma linha), onde o Figma o quebra em duas. O número subiu de 6,88% para 9,46% nesta medida; o título de boas-vindas segue maior no HTML que no Figma e desloca o que vem depois, mas não separei a contribuição de cada mudança.

### Rolagem lateral e conteúdo fora da caixa

O relatório anterior dizia "1440 e 360 px sem rolagem lateral", o que era verdade só nessas duas: de 768 a 1279 px quase todas as telas rolavam, e a TELA-226 rolava já a 1280 (parecer do G4, achado 2). Depois da PEND-081 (navegação recolhida em 64 px de 1024 a 1279, gaveta de 360 abaixo de 1024, células que quebram linha), a medida de `scrollWidth` do documento pelo Playwright, nos 63 arquivos, dá 0 arquivo com rolagem lateral em cada uma das 11 larguras: 360, 767, 768, 900, 1023, 1024, 1279, 1280, 1300, 1366 e 1440 (antes: 1 a 1280, 7 a 1024, 28 a 900 e 61 a 768). Não há quadro de 1440 no Figma para comparar (P-080).

Essa medida só vê o que passa da janela. A reconferência do G4 (achado 20, PEND-097) mediu também o que sai da borda da própria caixa e achou três casos que ela não via: de 768 a cerca de 815 px, o aviso do editor de nota das telas do INC0004512 saía 39 px do tracejado (o da resposta, 66 px); a 1024, "Restaurar o exemplo" da TELA-228 saía 20 px do cartão; a 768, a etiqueta de congelamento do calendário passava 13 px. Por isso o relatório anterior estava errado ao dar a rolagem lateral como a medida de leiaute.

A medida nova está no repositório, em `prototipo-html/_fonte/transbordo.mjs`, e roda as duas: o `scrollWidth` do documento e, para cada caixa com borda visível e sem rolagem nem corte próprios, todo descendente visível, e o texto de cada um, que passe mais de 1 px de algum lado da caixa.

```bash
node prototipo-html/_fonte/transbordo.mjs            # 12 larguras, claro e escuro
node prototipo-html/_fonte/transbordo.mjs 768,1024 claro tela-106
```

Antes das correções, só a 768 e a 1024 no claro, ela acusava 83 casos: os três do parecer e outros do mesmo tipo (o botão "Enviar resposta para Carla Mendes e 1 pessoa em cópia" saía 67 px do editor a 768; o grupo "Acessos e Identidade" da linha de tarefa saía até 60 px a 768; os avisos "Em janela de congelamento" e "Conflito com CHG0000412" passavam da caixa do evento; o selo "Mudança normal" da TELA-108 a 768 e 900; "Mudança emergencial" da TELA-117 a 768; e o link de configurações solto ao lado da navegação recolhida em todas as telas do atendimento a 1024, porque um `style` em linha vencia a regra que o esconde). Correções: de 768 a 899 px o aviso do editor desce para baixo do controle segmentado, como no `EditorNotaMovel`, e o botão de enviar quebra o texto; as ações da TELA-228 quebram linha; a linha de baixo da tarefa quebra; o texto do calendário e das opções de rádio quebra com hífen (`hyphens: auto`, `lang="pt-BR"`); o selo de tipo não encolhe; o link de configurações segue a regra da navegação recolhida. Depois: 0 caso nos 63 arquivos, em 12 larguras (360, 767, 768, 815, 900, 1023, 1024, 1279, 1280, 1300, 1366 e 1440), claro e escuro, e 0 arquivo com rolagem lateral nessas mesmas larguras.

Limites da medida: ela não olha caixa sem borda (um texto que passe de um bloco sem borda não aparece) nem conteúdo dentro de contêiner que rola ou corta (as abas de 360 que rolam de propósito, e texto cortado por `overflow: hidden`, ficam de fora).

## 5. Acessibilidade

- HTML semântico: `header`, `nav`, `main`, `aside`, títulos em ordem, tabelas com `th` e `scope`, formulários com `label`, `fieldset` e `legend`, mensagens de erro ligadas por `aria-describedby`, região viva (`aria-live`) no aviso do formulário da TELA-014.
- Teclado: link "Ir para o conteúdo", ordem de tabulação na ordem visual, diálogo com foco preso (`showModal`), Esc volta ao quadro anterior, conteúdo de fundo `inert`.
- Foco visível: anel de 2 px na cor de foco com afastamento de 2 px em todo controle (handoff 4.1). O relatório anterior dizia isso, mas os campos de busca e o "Adicionar pessoa" não tinham anel (`outline:none` no próprio campo; parecer do G4, achado 1). Agora o campo embutido (`.campo-embutido`) passa o anel ao contêiner por `:focus-within`; conferido por Tab nos 63 arquivos, a 1280, claro e escuro: 222 campos focados, 0 sem anel. Para os cinco componentes sem variante de foco no Figma (PEND-043: Migalhas, Paginacao, ItemNotificacao, LinhaTarefa, EventoCalendario) vale a mesma regra geral; LinhaTarefa e EventoCalendario (TELA-110) usam `:focus-within`, e no EventoCalendario o anel aparece no cartão inteiro, que é a área clicável. ItemNotificacao não aparece nas telas convertidas.
- Contraste: o parecer do G4 mediu com axe-core 4.14.1 nos 63 arquivos, em 360 e 1280, claro e escuro, e nada falhou (no escuro, o menor par é `#9AA1AE` sobre `#272C36`, 5,38:1). Refiz a mesma rodada depois das correções.
- axe-core 4.14.1 (de `node_modules`, injetado pelo Playwright) nos 63 arquivos em 360 e 1280, claro e escuro: 0 violação em 252 execuções. As oito regras que o parecer apontou (achado 8) foram corrigidas na PEND-085: nome do avatar e da marca pelo texto oculto ao leitor, com as iniciais decorativas; `dl` de um nível nas TELA-042, 106 e 228; painel das TELA-017 e 022 com a lista dentro; seletor de seção em `nav`; títulos em ordem nas TELA-013 e 110; as duas buscas da TELA-010 com nomes distintos.
- Alvos de toque a 360 (achado 9): links da trilha com 44 px de altura (agora só o link de volta aparece); botões de remover filtro, remover anexo e fechar aviso com área de 44 px por pseudo-elemento, sem mudar o desenho. Os botões de remover pessoa da TELA-014, que eram a exceção (44 x 32 px de área efetiva), seguem agora o `SeletorPessoa` refeito (PEND-089, P-151): X num alvo de 32 x 32, ficha de 38 px e 12 px entre fichas nas duas direções. Medidos por `elementFromPoint` a partir do centro, dão 44 x 44 px; nos 58 alvos medidos a 360, nenhum abaixo de 44 px. O Ver payload de cada cartão da TELA-245 a 360 tem 44 px de altura.
- Ícones: Lucide em SVG embutido com `aria-hidden`, nome acessível no botão.
- 360 px: o botão Menu tem `aria-expanded` e `aria-controls`, Esc fecha a navegação e devolve o foco ao botão; o seletor de seção tem rótulo visível. As tabelas em cartão perdem parte da semântica de tabela (D-13).

## 6. O que falta, por prioridade

1. **Conferência de fidelidade por outra pessoa (alta, R19):** este relatório mede e lista; quem aprova é outra pessoa antes do G4.
2. **360 px, o que o Figma esconde sem outro caminho (baixa):** Filtros, Salvar visão e kanban da fila; Atribuir e Mais ações do incidente. O HTML os mantém pela regra da seção 5.3 do parecer; se o produto seguir o Figma, a Designer mostra onde ficam.
3. **Caixa de seleção desmarcada no escuro (baixa):** preenchida no HTML, só contornada no Figma (seção 4).
4. **Quadros de 360 e escuro sem par entre os 63 (baixa):** 114:60107 (emergencial a 360), 144:37012 (rejeição) e os quadros de 1536 px.
5. **Telas do MVP fora dos seis fluxos (baixa nesta fase):** as demais linhas MVP do mapa de telas.

## 7. Premissas e pendências propostas

Não editei `docs/00-controle`; estas entradas são propostas para quem mantém o controle. A situação de cada uma depois do G4 está em `docs/00-controle/pendencias.md` (PEND-051 a 055 fechadas; correções do protótipo em PEND-080 a 087; reconferência em PEND-097 a 099, mais a PEND-089 e a PEND-098 com as decisões P-150 e P-151).

- **P-080:** a medida de fidelidade da Fase 4 é feita a 1280 px, a largura dos quadros do Figma; 1440 px vale como verificação de que o layout não quebra (feita: nenhuma rolagem lateral nos 63 arquivos), não como comparação.
- **P-081:** diálogo modal usa o `<dialog>` nativo, centralizado na janela, e o Toast fica fixo no canto inferior direito; a posição desenhada no Figma é ilustração, não requisito.
- **P-082:** abas que trocam de quadro no Figma são links de navegação no protótipo; no produto, a decisão entre rota e painel fica para a spec de cada tela.
- **PEND-050:** completar a comparação de 360 px e escuro (seção 4), pôr os botões de menu e busca no cabeçalho do portal a 360 e fazer o layout de 360 do atendimento e da administração no protótipo. Feito nesta rodada; o que sobrou está na seção 6, itens 2 a 4.
- **PEND-051:** Designer confirmar os tons de prioridade P3 e P4 e as suposições da seção 3.
- **PEND-052:** o crachá do carrinho no cabeçalho do Figma ignora a propriedade de contagem (mostra sempre 2).
- **PEND-053:** Designer confirmar se as duas frases de erro do diálogo Nova tarefa ("fazer" e "executar" a tarefa) são intencionais; parece texto duplicado.
- **PEND-054:** converter os 9 quadros do J-03 antes do G4, ou o G4 aceitar o J-03 sem protótipo HTML. Feito: os 9 quadros estão na seção 2 e o J-03 navega do calendário ao detalhe, às abas, à central de aprovações, ao kanban e ao registro.
- **PEND-055 (proposta):** Designer corrigir o quadro de 360 do diálogo de rejeição (45:13966), que tem o diálogo mais largo que a tela (D-12).
