# Padrões de composição do FeedSM

Arquivo Figma: [FeedSM: Design System e Telas](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K), página `04 Padrões` (nó `2:5`). Etapa 3B-3a. Data de referência: 05/12/2026.

Um padrão é um arranjo de componentes que se repete em várias telas. Os componentes estão em [componentes.md](componentes.md); aqui fica a regra de como juntá-los. Ao desenhar ou implementar uma tela nova, comece por este documento: se o caso cabe em um padrão, use o padrão. Se não cabe, registre o motivo no documento da tela.

## 1. Como a página está organizada

- Um quadro por padrão, empilhados de cima para baixo, com o nome `PADRAO-nn | Nome`.
- Cada quadro tem o título, duas notas (Quando usar e Quando não usar) e os exemplos.
- Os exemplos são montados só com instâncias da página `03 Componentes` e quadros de auto layout ligados às variáveis e aos estilos de texto. A varredura final da página encontrou 0 preenchimentos sem variável, 0 textos sem estilo e 0 travessões.
- Cada exemplo tem uma legenda com a largura (1280 ou 360 px). Em 1280 o exemplo mostra a área de conteúdo, sem a navegação lateral nem o cabeçalho do portal, que são componentes e não fazem parte do padrão.
- O conteúdo dos exemplos é o mesmo das telas: Aurora Alimentos, Central de TI, Carla Mendes, Rafael Souza, Juliana Prado, Marcos Oliveira e Letícia Nogueira.

| Padrão | Nó | Larguras desenhadas |
|---|---|---|
| PADRAO-01 Cabeçalho de página com ações | [`78:73`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=78-73) | 1280 e 360 |
| PADRAO-02 Lista filtrável | [`78:176`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=78-176) | 1280 |
| PADRAO-03 Detalhe com abas e painel lateral | [`79:11858`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=79-11858) | 1280 e 360 |
| PADRAO-04 Formulário em etapas | [`79:12057`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=79-12057) | 1280 e 360 |
| PADRAO-05 Estados de vazio, erro, carregando e sem permissão | [`80:11864`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-11864) | 1280 e 360 |
| PADRAO-06 Confirmação de ação destrutiva | [`80:12016`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-12016) | 1280 e 360 |
| PADRAO-07 Toast | [`80:12271`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-12271) | 1280 e 360 |

## 2. PADRAO-01 Cabeçalho de página com ações

**Quando usar.** No topo de toda tela que mostra um registro ou uma lista com ação própria. Migalhas, título, estado e ações da página ficam sempre nessa ordem.

**Quando não usar.** Dentro de modal, folha lateral ou cartão: ali o título é do próprio componente. Em tela de acesso (login, redefinir senha), que não tem migalhas nem ações de página.

**Composição.** `Migalhas`; título no estilo `titulo/1` (`titulo/2` em 360); linha de apoio com o número em `mono/m`, `EtiquetaEstado` e `IndicadorSLA` quando o registro tem prazo; à direita, `Botao` secundário, `Botao` primário e `BotaoIcone` com o ícone `ellipsis` para Mais ações.

**Regras.**

1. Uma só ação primária por tela. É a que faz o registro avançar (Resolver, Enviar pedido, Aprovar).
2. No máximo duas ações visíveis além da primária. As outras vão para o menu Mais ações.
3. Ação destrutiva nunca é a primária do cabeçalho; fica no menu e passa pelo PADRAO-06.
4. O título é o `h1` da página e recebe o foco na troca de rota.
5. Em 360: migalhas no formato recolhido (só o nível anterior), título em até três linhas, ação primária na largura toda e as demais no menu.

**Onde aparece.** Detalhes de registro e listas das páginas 05 e 06, por exemplo TELA-017, TELA-018 e TELA-022.

## 3. PADRAO-02 Lista filtrável

**Quando usar.** Para qualquer coleção que a pessoa precisa percorrer e reduzir: filas, minhas solicitações, aprovações, artigos.

**Quando não usar.** Lista com menos de dez itens fixos (lista simples, sem filtro). Quando a ordem importa mais que a busca, como as etapas de um fluxo: use o indicador de etapas ou o Kanban.

**Composição.** Linha de busca e filtros (`CampoTexto` e `Selecao`); linha de filtros aplicados (`ChipFiltro` e `Botao` terciário Limpar filtros); contagem do resultado em `corpo/m`; lista em um contorno só (`LinhaFila` no atendimento, cartões no portal); `Paginacao`.

**Regras.**

1. Filtrar não exige botão Aplicar: a lista responde a cada escolha. A busca espera a pessoa parar de digitar.
2. Todo filtro aplicado aparece como chip, com o nome do campo e o valor ("Estado: Em atendimento"). Tirar o chip desfaz o filtro.
3. A contagem diz o total encontrado e é anunciada a leitores de tela quando muda (`aria-live="polite"`).
4. Os filtros ficam no endereço da página, para o link poder ser compartilhado e o botão Voltar do navegador funcionar.
5. Sem resultado, vale o estado Sem resultados do PADRAO-05, com Limpar filtros.
6. Em 360: a busca fica visível, os filtros vão para uma folha lateral aberta pelo botão Filtros, as linhas viram cartões e a paginação vira Carregar mais (como em `telas-portal-acesso-e-sistema.md`, seção 4.1). Esta versão não foi desenhada na página 04; os exemplos estão nas telas TELA-017 e TELA-020 em 360.

**Onde aparece.** TELA-012, TELA-013, TELA-017, TELA-020, TELA-022 e as filas da página 06.

## 4. PADRAO-03 Detalhe com abas e painel lateral

**Quando usar.** Na tela de um registro (incidente, item de requisição, tarefa, problema, mudança). A coluna principal traz a conversa e o histórico, separados em abas; o painel lateral traz os campos do registro, à vista enquanto a pessoa lê ou responde.

**Quando não usar.** Registro com poucos campos e sem conversa: use uma coluna só, na largura de leitura (`layout/leitura/largura-maxima`). Não crie aba para conteúdo que cabe em uma seção curta.

**Composição.** PADRAO-01 no topo; linha de `Aba` (com `com-contador` ligado só onde o número ajuda); coluna principal com `NotaPublica`, `ItemAtividade` e o editor de nota; painel lateral na largura `layout/coluna/lateral` (384 px), com título e `CampoLeitura`.

**Regras.**

1. A primeira aba é a que a pessoa mais usa naquela tela (Conversa, no detalhe de registro) e abre selecionada.
2. A aba selecionada fica no endereço da página.
3. O painel lateral não rola junto com a conversa em 1280: fica preso ao topo da área de conteúdo.
4. Em 360 o painel deixa de ser coluna e vira a aba Detalhes, a segunda da linha. As abas rolam na horizontal quando não cabem.
5. Teclado: setas trocam de aba, Home e End vão à primeira e à última, Tab entra no painel da aba.

**Onde aparece.** Detalhes de registro da página 06 e, em versão mais simples (sem abas), TELA-018 do portal.

## 5. PADRAO-04 Formulário em etapas

**Quando usar.** Quando o preenchimento tem partes que dependem uma da outra ou passa de uns oito campos.

**Quando não usar.** Formulário curto, que cabe em uma tela sem rolar muito: quebrar em etapas só acrescenta cliques. Edição de um campo isolado de um registro: edite no próprio lugar.

**Composição.** Título da página; indicador de etapas com `PassoEtapa` (concluida, atual, pendente); cartão da etapa atual com título `titulo/3` e os campos; rodapé com `Botao` secundário Voltar à esquerda e `Botao` primário Continuar à direita. Coluna na largura `layout/coluna/larga` (800 px).

**Regras.**

1. De três a cinco etapas. Com duas, use uma tela só; com mais de cinco, reveja o formulário.
2. Cada etapa tem nome de assunto (Para quem é, Justificativa), não Etapa 1.
3. Voltar nunca apaga o que foi preenchido. Sair da página com dados não salvos pede confirmação.
4. Continuar valida só os campos da etapa atual. Só a última etapa envia, e o botão dela diz o que acontece (Enviar pedido).
5. A última etapa é uma revisão do que foi preenchido, com link para voltar a cada parte.
6. O foco vai para o título da etapa a cada troca.
7. Em 360 o indicador mostra só o passo atual e o texto "Etapa 2 de 4".

**Onde aparece.** Nenhuma tela desenhada até a etapa 3B-3a usa este padrão: o item de catálogo (TELA-014) é um formulário de uma tela só. O padrão fica pronto para os formulários longos das próximas etapas, como abrir mudança. O exemplo da página 04 (Pedir notebook) é ilustrativo e não corresponde a uma tela do produto.

## 6. PADRAO-05 Estados de vazio, erro, carregando e sem permissão

**Quando usar.** Toda área que busca dados tem os quatro estados desenhados, no lugar exato onde o conteúdo apareceria.

**Quando não usar.** Erro de um campo do formulário (use a mensagem do próprio campo). Falha em ação já concluída pela pessoa, como salvar: use toast ou faixa de aviso, sem trocar a tela inteira por um estado de erro.

**Composição.** `EstadoVazio` nos tipos `vazio`, `sem-resultados`, `erro` e `sem-permissao`; `Esqueleto` (`linha`, `cartao` ou `texto`, conforme o conteúdo que vem).

| Estado | O que diz | Ação oferecida |
|---|---|---|
| Vazio | Que ainda não existe nada e quando vai existir | A primeira ação (Ver o catálogo) |
| Sem resultados | Que existe conteúdo, mas o filtro ou a busca não encontrou | Limpar filtros |
| Erro | Que a busca falhou, em linguagem comum, e que nada foi perdido | Tentar de novo |
| Sem permissão | Que a pessoa não pode ver e a quem pedir, sem revelar o conteúdo | Voltar para um lugar que ela pode ver |
| Carregando | A forma do conteúdo que vem | Nenhuma |

**Regras.**

1. O estado ocupa só a área que falhou ou está vazia. O resto da tela continua funcionando.
2. O esqueleto só aparece depois de 300 ms; a região usa `aria-busy`. Sem girador de página inteira em lista.
3. Em erro, o que já estava na tela continua lá.
4. O título do estado recebe o foco quando ele substitui o conteúdo principal da página.
5. Em 360 o conteúdo é o mesmo, com o botão na largura toda.

**Onde aparece.** TELA-012, TELA-013, TELA-017, TELA-020, TELA-022, TELA-023 (estados de carregando, vazio e erro), TELA-030, TELA-031 e TELA-035.

## 7. PADRAO-06 Confirmação de ação destrutiva

**Quando usar.** Antes de uma ação que apaga, cancela ou encerra algo e não pode ser desfeita: cancelar um registro, esvaziar o carrinho, sair de todos os outros dispositivos.

**Quando não usar.** Ação que pode ser desfeita: faça direto e, quando o sistema permitir, ofereça Desfazer no toast. Confirmação genérica (Tem certeza?) para ações comuns: ela treina a pessoa a confirmar sem ler.

**Composição.** `Modal` no tipo `perigo`, sobre um retângulo com `cor/superficie/veu` que cobre a tela. Largura `layout/modal/largura` (480 px).

**Regras.**

1. O título é a pergunta com o verbo e o objeto ("Cancelar o incidente INC0004512?").
2. O texto diz o que será perdido e quem será avisado.
3. O botão de perigo repete o verbo do título (Cancelar registro). O outro botão diz Voltar, nunca Cancelar, para não confundir com a ação.
4. O foco inicial fica em Voltar. Esc e o X fecham sem fazer nada. O foco volta ao botão que abriu o modal.
5. Quando a regra de negócio pede motivo, o campo fica dentro do modal e o botão de perigo só age com ele preenchido.
6. Em 360 o modal ocupa a largura da tela menos 16 px de cada lado.

**Onde aparece.** TELA-022 (rejeitar com motivo), TELA-026 (confirmar saída) e os cancelamentos da página 06.

## 8. PADRAO-07 Toast

**Quando usar.** Para confirmar que uma ação da própria pessoa deu certo, sem tirar o foco do que ela estava fazendo: registro salvo, nota enviada, item posto no carrinho.

**Quando não usar.** Erro que exige correção ou que bloqueia a tela: use mensagem no campo, `FaixaAviso` ou o estado de erro, que ficam até a pessoa resolver. Mensagem longa ou com mais de uma ação.

**Composição.** `Toast` nos tons `sucesso`, `informacao`, `alerta` e `critico`.

**Regras.**

1. Uma frase curta, no passado, com o objeto ("INC0004512 atribuído a você.").
2. Some sozinho em 6 segundos, ou 10 quando tem ação; pausa no hover e no foco (como em `componentes.md`).
3. No máximo uma ação, em texto (Ver carrinho, Tentar de novo).
4. Alerta e crítico só para falha em segundo plano, que a pessoa não está vendo, e sempre com o caminho para resolver.
5. No máximo três toasts empilhados; o mais novo fica embaixo.
6. Sucesso e informação usam `role="status"`; alerta e crítico usam `role="alert"`. O toast nunca recebe o foco sozinho.
7. Posição: em 1280, canto inferior direito, a 24 px das bordas; em 360, embaixo, na largura da tela menos 16 px de cada lado.

**Onde aparece.** TELA-025 (estado salvo) e as ações de fila da página 06.

## 9. Limites e pendências

1. O PADRAO-02 não tem exemplo em 360 na página 04; a versão de celular está nas telas citadas.
2. O PADRAO-04 ainda não é usado por nenhuma tela desenhada. O componente `PassoEtapa` foi criado para ele.
3. São propostas desta etapa, sem requisito que as fixe: no máximo três toasts e a ordem da pilha (PADRAO-07); filtros no endereço da página e lista que responde sem botão Aplicar (PADRAO-02); de três a cinco etapas e a etapa final de revisão (PADRAO-04); aba selecionada no endereço e painel preso ao topo (PADRAO-03). Precisam de confirmação do produto antes do handoff.
4. Os exemplos estão só no modo claro. Como usam apenas variáveis, o modo escuro sai da troca de modo da coleção `cor`, mas não foi conferido por captura nesta página.
5. Não há protótipo com transições. Tempos e curvas seguem a coleção `movimento`, descrita em `fundamentos-e-tokens.md`.
