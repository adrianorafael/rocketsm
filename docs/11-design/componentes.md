# Componentes do FeedSM

Catálogo dos componentes da página `03 Componentes` do [arquivo Figma](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K): variantes, estados, propriedades e regras de uso. Etapa 3A, data de referência 05/12/2026.

São 39 componentes e 72 ícones. No Figma, cada componente tem uma descrição com as regras de uso e de acessibilidade; este documento resume e organiza essas regras.

## 1. Regras que valem para todos

1. Tokens: toda cor, espaço, raio, texto e sombra vem das variáveis descritas em `fundamentos-e-tokens.md`. Nenhum componente tem valor de cor solto.
2. Modos: todos funcionam nos modos claro e escuro e nas densidades confortável e compacta, pela troca de modo das coleções `cor` e `densidade`. Não há variante separada para isso (a exceção é o `CartaoKanban`, que também muda de conteúdo).
3. Alvo: 44 px de altura mínima na densidade confortável (obrigatória em tela de toque) e 32 px na compacta (só a partir de 1024 px, para mouse e teclado).
4. Foco: todo elemento interativo tem estado de foco com o anel `foco/anel` (2 px na cor da superfície e 2 px em `borda/foco`). O anel aparece na navegação por teclado.
5. Nunca só cor: estado, prioridade, SLA, erro e visibilidade de nota têm sempre ícone ou forma e texto, além da cor.
6. Texto: rótulos em português claro, com verbo no infinitivo nas ações ("Salvar", "Atribuir a mim"). Mensagem de erro diz o que aconteceu e como resolver.
7. Nomes: componentes em PascalCase sem acento (`CampoTexto`); propriedades e valores em minúsculas sem acento (`estado=desabilitado`). Os mesmos nomes devem ser usados no código.
8. As regras de teclado e de leitor de tela abaixo são especificação para a Fase 4. Ainda não foram testadas com tecnologia assistiva, porque dependem da implementação.

### Estados pedidos e como cada componente os atende

O pedido lista sete estados: padrão, hover, foco, ativo, desabilitado, carregando e erro. Nem todo estado faz sentido em todo componente. A tabela mostra o que existe e o que não se aplica, com o motivo.

| Componente | Padrão | Hover | Foco | Ativo | Desabilitado | Carregando | Erro |
|---|---|---|---|---|---|---|---|
| `Botao` | sim | sim | sim | sim | sim | sim | não se aplica: o erro de uma ação aparece em toast ou faixa de aviso |
| `BotaoIcone` | sim | sim | sim | sim | sim | sim | não se aplica, como no botão |
| `CampoTexto` | sim | sim | sim | o ativo é o foco com cursor; há também `preenchido` | sim | sim | sim |
| `AreaTexto` | sim | não desenhado: usa o mesmo hover do `CampoTexto` | sim | `preenchido` | sim | não se aplica: não há validação remota | sim |
| `Selecao` | sim | sim | sim | `aberto` | sim | não se aplica: lista curta e local | sim |
| `Combobox` | sim | não desenhado: usa o mesmo hover do `CampoTexto` | sim | lista aberta nos estados `carregando` e `sem-resultados` | sim | sim | sim |
| `CaixaSelecao` | sim | sim | sim | o ativo é a troca entre `nao`, `sim` e `indeterminado` | sim | não se aplica: a troca é imediata | sim |
| `Radio` | sim | sim | sim | o ativo é a troca de `selecionado` | sim | não se aplica | sim |
| `Alternador` | sim | sim | sim | o ativo é a troca de `ligado` | sim | sim | não se aplica: falha ao salvar volta o alternador e mostra toast |
| `DataHora` | sim | sim | sim | `aberto` | sim | não se aplica | sim |
| `SeletorPessoa` | sim | não desenhado: usa o mesmo hover do `CampoTexto` | sim | lista aberta | sim | sim | sim |
| `UploadAnexo` | `vazio` | sim | sim | `arrastando` | sim | ver `ArquivoAnexo` (`enviando`, `verificando`) | ver `ArquivoAnexo` (`bloqueado`, `erro`) |
| `LinhaTabela` | sim | sim | sim | `selecionada` | não se aplica | sim (esqueleto) | não se aplica: erro de carga usa `EstadoVazio` |
| `CabecalhoColuna` | sim | sim | sim | `ordenacao` crescente ou decrescente | não se aplica | não se aplica | não se aplica |
| `CartaoKanban` | sim | sim | sim | `arrastando` | não se aplica | usa `Esqueleto` | não se aplica: a recusa de movimento aparece em toast |
| `Aba` | sim | sim | sim | `selecionada` | sim | não se aplica | não se aplica |
| `ItemMenu` | sim | sim | sim | o ativo é o mesmo visual do hover | sim | não se aplica | há a variante `perigo`, para ação destrutiva |
| `ItemNav` | sim | sim | sim | `atual` | não se aplica: item sem permissão não aparece | não se aplica | não se aplica |
| `NotaPublica`, `NotaPrivada` | sim | não se aplica | não se aplica | não se aplica | não se aplica | `enviando` | sim |

Componentes sem estados de interação próprios (são conteúdo ou contêiner, e a interação está nos componentes dentro deles): `Avatar`, `EtiquetaEstado`, `EtiquetaPrioridade`, `IndicadorSLA`, `ArquivoAnexo`, `Migalhas`, `Paginacao`, `Menu`, `Tooltip`, `NavLateral`, `CabecalhoPortal`, `Modal`, `FolhaLateral`, `Toast`, `FaixaAviso`, `EstadoVazio`, `Esqueleto`, `EditorNota`, `ItemFeed`. As variantes que eles têm estão descritas em cada item abaixo.

## 2. Botão

### Botao

- Variantes: `tipo` (primario, secundario, terciario, perigo) e `estado` (padrao, hover, foco, ativo, desabilitado, carregando). 24 variantes.
- Propriedades: `rotulo` (texto), `com-icone` (liga ou desliga o ícone à esquerda), `icone` (troca o ícone) e `com-rotulo` (desligada, deixa só o ícone; acrescentada na 3B-3a). O ícone, qualquer que seja, toma a cor do texto da variante (ver seção 12).
- Regras: um primário por tela ou por região. Secundário para ações alternativas, terciário para ações de baixo peso em barras e tabelas, perigo só para ação destrutiva ou irreversível, sempre com confirmação. Altura e padding seguem a densidade.
- Carregando: o rótulo troca para o gerúndio da ação ("Salvando"), aparece o indicador e o botão não aceita novo clique, mas mantém o foco. No código: `aria-busy="true"` e `aria-disabled="true"`, sem remover o botão da ordem de tabulação.
- Desabilitado: usar pouco. Preferir manter o botão ativo e explicar o que falta ao clicar. Quando usado, o motivo precisa estar escrito por perto.

### BotaoIcone

- Variantes: `estado` (padrao, hover, foco, ativo, desabilitado, carregando). Propriedade: `icone`.
- Regras: exige nome acessível (`aria-label`) e `Tooltip` com o mesmo texto. Só para ações conhecidas e repetidas (fechar, mais ações, filtrar). Alvo de 44 px na densidade confortável e 32 px na compacta.

## 3. Formulário

Regras comuns: rótulo sempre visível acima do campo (o texto de exemplo não substitui o rótulo); texto de ajuda abaixo, ligado por `aria-describedby`; erro mostrado ao sair do campo ou ao enviar, com ícone e texto, ligado ao campo e com `aria-invalid`; campo obrigatório indicado por texto ("obrigatório"), não só por asterisco; ao enviar com erros, o foco vai para o resumo de erros ou para o primeiro campo com erro.

| Componente | Variantes | Regras |
|---|---|---|
| `CampoTexto` | `estado`: padrao, hover, foco, preenchido, desabilitado, carregando, erro | Uma linha. Carregando é para validação remota (por exemplo, checar se um identificador já existe). |
| `AreaTexto` | `estado`: padrao, foco, preenchido, desabilitado, erro | Várias linhas. Mostra o limite e a contagem de caracteres. Cresce com o conteúdo até 12 linhas e depois rola. |
| `Selecao` | `estado`: padrao, hover, foco, aberto, preenchido, desabilitado, erro | Lista curta, até 7 opções. Para listas longas, usar `Combobox`. Abre com Enter, Espaço ou seta para baixo; fecha com Esc e devolve o foco. |
| `Combobox` | `estado`: padrao, foco, carregando, sem-resultados, preenchido, desabilitado, erro | Busca em lista longa (padrão ARIA combobox com listbox). A busca começa após 2 caracteres, com espera de 250 ms. Setas movem o destaque, Enter escolhe, Esc fecha. Anuncia a quantidade de resultados para leitor de tela. |
| `CaixaSelecao` | `marcado`: nao, sim, indeterminado. `estado`: padrao, hover, foco, desabilitado, erro. Propriedade `rotulo` | A área clicável inclui o rótulo. Indeterminado é para a seleção parcial de linhas da tabela. |
| `Radio` | `selecionado`: nao, sim. `estado`: padrao, hover, foco, desabilitado, erro. Propriedade `rotulo` | Sempre em grupo com legenda (`fieldset` e `legend`). Setas movem a seleção dentro do grupo. De 2 a 5 opções; acima disso, usar `Selecao`. |
| `Alternador` | `ligado`: nao, sim. `estado`: padrao, hover, foco, desabilitado, carregando. Propriedade `rotulo` | Para configuração que vale na hora, sem botão Salvar (`role="switch"`). O estado aparece por posição, ícone e texto Ligado ou Desligado, nunca só por cor. |
| `DataHora` | `estado`: padrao, hover, foco, aberto, preenchido, desabilitado, erro | Aceita digitação no formato dd/mm/aaaa hh:mm e escolha no calendário. A semana começa no domingo. Hoje tem contorno; o dia escolhido tem fundo sólido. Navegação por setas no calendário; PageUp e PageDown trocam o mês. |
| `SeletorPessoa` | `estado`: padrao, foco, carregando, selecionado, selecionado-varios, sem-resultados, desabilitado, erro | Para beneficiários, responsável e aprovadores. Busca por nome ou e-mail e mostra área e e-mail para diferenciar homônimos. Cada pessoa escolhida vira uma etiqueta removível (Backspace remove a última). |
| `UploadAnexo` | `estado`: vazio, hover, foco, arrastando, desabilitado | Envio por arrastar e soltar e por botão (o botão é o caminho de teclado). Informa tipos e tamanho aceitos antes do envio ("PDF, PNG, JPG, DOCX ou XLSX. Até 25 MB por arquivo, 10 arquivos por envio.", como no RF-018; os limites reais vêm da configuração). |
| `ArquivoAnexo` | `estado`: enviando, verificando, liberado, bloqueado, erro | Linha de arquivo com o estado da verificação antivírus, sempre com ícone e texto. Arquivo em verificação não pode ser baixado. Arquivo bloqueado não entra no registro e gera evento de auditoria. A mudança de estado é anunciada por região viva (`aria-live="polite"`). |

No Figma, `DataHora`, `SeletorPessoa`, `UploadAnexo` e `ArquivoAnexo` ficam na seção Dados do registro.

## 4. Dados do registro

### EtiquetaEstado

- Variantes: `estado`, com os 29 estados canônicos do glossário, pelo valor técnico: novo, aberto, aberta, pendente, rascunho, aguardando_aprovacao, em_espera, em_atendimento, em_analise, causa_identificada, erro_conhecido, avaliacao, agendada, em_implementacao, em_revisao, resolvido, concluido, concluida, aprovada, publicado, nao_concluido, nao_concluida, rejeitado, rejeitada, fechado, fechada, cancelado, cancelada, arquivado.
- Cada estado tem ícone próprio e rótulo. A cor só reforça o grupo: na fila (anil), em andamento (anil), aguardando alguém (âmbar), resultado positivo (verde), resultado negativo (vermelho), encerrado ou inativo (neutro).
- Regras: o rótulo vem do glossário. O administrador pode mudar o rótulo, não a lista de estados. Formas masculina e feminina existem porque o rótulo concorda com o tipo de registro (incidente fechado, requisição fechada). Não usar a etiqueta como botão.

### EtiquetaPrioridade

- Variantes: `prioridade` (p1, p2, p3, p4).
- O código P1 a P4, o nome (Crítica, Alta, Média, Baixa) e a quantidade de barras cheias (4, 3, 2, 1) informam a prioridade sem depender de cor. P1 é a única com fundo sólido.

### IndicadorSLA

- Variantes: `formato` (compacto, detalhado), `estado` (no-prazo, em-risco, violado, pausado) e, desde a 3B-4a, `progresso` (fração consumida da meta, em passos de 10; só no detalhado: no-prazo 10 a 70, em-risco 70 a 90, violado 100, pausado 10 a 90; no compacto, `nenhum`).
- A barra do detalhado tem 10 segmentos que preenchem a largura (`segmento-01` a `segmento-10`), então a proporção vale em qualquer largura de instância. A largura de um filho de instância não aceita ajuste, por isso o progresso é variante e não valor contínuo. Na implementação, a barra recebe a porcentagem exata; a variante arredonda para a dezena mais próxima.
- Compacto para linhas de fila e cartões; detalhado para o painel do registro, com barra de progresso, meta e horário de vencimento.
- Em risco começa em 75% do prazo. Cada estado tem ícone e texto com o tempo ("Vence em 42 min", "Atrasado há 1 h 15 min"); o pausado tem contorno tracejado e diz o motivo.
- O texto é atualizado por `aria-live="polite"` só quando o estado muda, para não interromper a leitura a cada minuto.

### Avatar

- Variantes: `tamanho` (p de 24 px, m de 32 px, g de 40 px) e `tipo` (iniciais, generico).
- Sem foto no MVP. O nome completo sempre aparece ao lado ou em tooltip; sozinho, o avatar é decorativo (`aria-hidden`).

## 5. Listas e navegação no conteúdo

| Componente | Variantes | Regras |
|---|---|---|
| `CartaoKanban` | `densidade`: confortavel, compacto. `estado`: padrao, hover, foco, arrastando. Propriedade `titulo` | Mostra número, prioridade, título, SLA e responsável. Arrastar tem alternativa de teclado: Espaço pega o cartão, setas movem entre colunas, Espaço solta, Esc cancela. O menu do cartão também oferece Mover para. Soltar em coluna não permitida pelo workflow é recusado com mensagem. |
| `CabecalhoColuna` | `ordenacao`: nenhuma, crescente, decrescente. `estado`: padrao, hover, foco. Propriedade `rotulo` | É um botão dentro do `th`, com `aria-sort`. O ícone muda de forma conforme a ordem e a coluna ordenada tem texto mais escuro. |
| `LinhaTabela` | `estado`: padrao, hover, foco, selecionada, carregando | A altura segue `densidade/linha/altura` (56 ou 40 px). O número do registro é o link para o detalhe; a linha inteira não é clicável, para não competir com a caixa de seleção e com as ações. Selecionada tem fundo e caixa marcada. |
| `Aba` | `estado`: padrao, hover, foco, selecionada, desabilitada. Propriedades `rotulo` e `com-contador` | `role="tab"` dentro de `tablist`. A selecionada tem barra inferior de 3 px e texto mais escuro. Setas trocam de aba; Tab entra no painel. Pode ter contador. |
| `Migalhas` | `formato`: completo, recolhido | `nav` com nome acessível. O último item é a página atual, sem link, com `aria-current="page"`. Em 360 px mostra só o nível anterior, com seta de voltar. |
| `Paginacao` | `posicao`: inicio, meio, fim. Propriedade `com-paginas` (ligada por padrão) | `nav` com nome acessível. Em 328 px, `com-paginas` desligada deixa só o intervalo, Anterior e Próxima. Mostra o intervalo e o total ("Mostrando 1 a 25 de 312 registros"). A página atual tem fundo sólido e `aria-current="page"`. Anterior e Próxima ficam desabilitados nas pontas. As reticências não são clicáveis. |
| `ItemMenu` | `estado`: padrao, hover, foco, desabilitado, perigo. Propriedade `rotulo` | `role="menuitem"`, com ícone, rótulo e atalho opcional. Ação destrutiva usa cor e ícone e fica separada no fim do menu. |
| `Menu` | componente único | `role="menu"`. Abre abaixo do botão que o chamou, fecha com Esc e devolve o foco. Setas percorrem os itens. Item desabilitado continua visível, para explicar o que falta. |
| `Tooltip` | `posicao`: acima, abaixo. Propriedade `texto` | Para nomear botão só com ícone e mostrar atalho. Aparece em hover e em foco depois de 500 ms e some com Esc. Nunca carrega informação essencial nem conteúdo interativo. |

## 6. Estrutura e retorno

| Componente | Variantes | Regras |
|---|---|---|
| `ItemNav` | `estado`: padrao, hover, foco, atual. Propriedades `rotulo`, `icone`, `contador` e `com-contador` | Item da navegação lateral do atendimento. O atual tem fundo mais claro, texto branco, barra Brasa de 3 px à esquerda e `aria-current="page"`. O foco usa contorno branco de 2 px, que contrasta com o fundo Tinta. |
| `NavLateral` | `formato`: expandida, recolhida. `atual`: atendimento, filas, kanban, aprovacoes, mudancas, conhecimento, relatorios, administracao, nenhum. Propriedades `ver-aprovacoes`, `ver-mudancas`, `ver-relatorios`, `ver-administracao`, `grupo`, `nome` e `papel` | Navegação da área de atendimento, sobre Tinta. `atual=nenhum` serve a páginas sem item correspondente (404). Os itens seguem o papel da pessoa (ver seção 12). Expandida (248 px) a partir de 1280 px; recolhida (64 px) entre 1024 e 1279 px, com tooltip em cada ícone; abaixo de 1024 px vira folha lateral aberta pelo botão de menu. O seletor no topo troca o grupo de atendimento. |
| `CabecalhoPortal` | `largura`: 1280, 360. `sessao`: conectada, visitante. `atual`: catalogo, conhecimento, solicitacoes, nenhum. Propriedades `carrinho-contagem`, `com-contagem` e `portal` | Cabeçalho do portal de serviços. O logotipo e o nome vêm da configuração de cada portal; a marca FeedSM é o padrão. O sino abre o feed pessoal; o ponto Brasa indica novidade e vem com texto para leitor de tela ("Feed, 3 novidades"). Em 360 px a navegação vai para o menu e a busca abre em tela cheia. |
| `Modal` | `tipo`: padrao, perigo, livre. Propriedades `titulo`, `conteudo` e `com-rodape` (usadas pelo tipo livre) | `dialog` com `aria-modal` e título ligado por `aria-labelledby`. Só para decisão que bloqueia o fluxo. O foco entra no primeiro campo, fica preso dentro do modal e volta ao botão de origem ao fechar. Esc fecha. O véu atrás usa `superficie/veu`. Em 360 px ocupa a largura da tela menos 16 px de cada lado (como desenhado nas telas e no PADRAO-06). No tipo perigo, o botão de confirmação repete o verbo do título e o foco inicial fica em Voltar. |
| `FolhaLateral` | componente único | Painel que desliza da direita, para filtros, detalhes rápidos e edição sem sair da lista. Mesmo comportamento de foco do modal. Rodapé fixo com as ações. Em 360 px ocupa a tela inteira. |
| `Toast` | `tom`: sucesso, informacao, alerta, critico | Confirma o que acabou de acontecer, no canto inferior. Fica 6 segundos (10 quando tem ação) e pausa com hover ou foco. Sucesso e informação usam `role="status"`; alerta e crítico usam `role="alert"`. Não usar para erro que exige correção em formulário. |
| `FaixaAviso` | `tom`: informacao, sucesso, alerta, critico, demonstracao | Aviso no topo da página ou de uma seção, para o que a pessoa precisa saber antes de agir. Cada tom tem ícone, fundo e borda próprios. Mensagem e ação ficam num bloco que quebra de linha: quando a mensagem teria menos que `layout/aviso/mensagem-minima` (200 px), a ação desce para a linha de baixo, e o botão de fechar fica na primeira linha. Na faixa de demonstração, o texto desce para baixo do rótulo. A faixa de modo demonstração é fixa no topo de todas as telas enquanto houver dados fictícios, não pode ser fechada e só mostra o link de remoção para administradores. |
| `EstadoVazio` | `tipo`: vazio, sem-resultados, erro, sem-permissao | Sempre diz o que aconteceu e oferece o próximo passo. Sem ilustração: ícone simples, título e uma frase. A mensagem de sem permissão não revela dados do registro além do número. |
| `Esqueleto` | `tipo`: texto, cartao, linha. Propriedade `colunas-extras` (ligada por padrão) | Reserva o mesmo espaço do conteúdo final, para o leiaute não saltar. A região tem `aria-busy` e um texto Carregando para leitor de tela. Com movimento reduzido, fica estático. As barras longas preenchem a largura; em 328 px, o tipo linha usa `colunas-extras` desligada. |

## 7. Conversa e feed

A diferença entre nota pública e nota privada é a regra de segurança mais importante da interface: uma nota privada publicada por engano expõe informação interna para a pessoa atendida. Por isso a diferença não depende de cor.

| Sinal | Nota pública | Nota privada |
|---|---|---|
| Rótulo | "Nota pública", com ícone de balão | "Nota privada", com ícone de cadeado, em faixa superior cheia |
| Texto de apoio | Quem recebe a notificação | "Só a equipe de atendimento vê. Não vai por e-mail nem aparece no portal." |
| Borda | Contínua, de 1 px, com barra lateral anil | Tracejada, de 2 px, sem barra lateral |
| Fundo | Neutro (superfície elevada) | Ameixa suave (`estado/privado/fundo`) |
| Leitor de tela | O nome do bloco começa com "Nota pública de" e o nome do autor | O nome do bloco começa com "Nota privada de" e o nome do autor; a faixa não é decorativa |
| Tons de cinza e daltonismo | A barra lateral e a ausência de faixa continuam visíveis | A faixa escura, o cadeado e o tracejado continuam visíveis |

| Componente | Variantes | Regras |
|---|---|---|
| `NotaPublica` | `estado`: padrao, enviando, erro. Propriedade `texto` | Faz parte da conversa com a solicitante e o beneficiário e gera notificação. |
| `NotaPrivada` | `estado`: padrao, enviando, erro. Propriedade `texto` | Só agentes com acesso ao registro veem. Nunca sai por e-mail, webhook ou feed da solicitante. A cor ameixa é exclusiva dela. |
| `EditorNota` | `visibilidade`: publica, privada, so-publica | A visibilidade é escolhida antes de escrever e muda o editor inteiro: fundo, borda, texto que diz quem vai ler e rótulo do botão. O botão diz para quem a nota vai ("Enviar para Carla Mendes") ou que ela é privada ("Salvar nota privada"), o que previne o envio de nota interna à solicitante. A escolha padrão vem da preferência do agente e nunca muda sozinha no meio da digitação. Ctrl + Enter envia. |
| `ItemFeed` | `tipo`: nota-publica, mudanca-estado, aprovacao, sla, conclusao. `lido`: nao, sim. Propriedade `titulo` | Item do feed pessoal. O nó na linha do tempo tem ícone por tipo. Item novo tem título em negrito, o ponto Brasa (o mesmo da marca) e a palavra Novo. Nota privada nunca aparece no feed da solicitante. A aprovação pode ser decidida no próprio item. |

Verificação feita: os sinais de forma (faixa, cadeado, tracejado, rótulo) foram conferidos por inspeção visual da designer no modo claro e no escuro. Não foi feita simulação instrumentada de daltonismo nem teste com leitor de tela. As duas verificações ficam para a etapa de telas e para a Fase 4.

## 8. Ícones

72 ícones da biblioteca Lucide na etapa 3A, como componentes com o nome `icone/<nome-no-lucide>` (por exemplo `icone/circle-check`). Contagem na 3B-4b: 89 ícones, com os acrescentados pelas telas das etapas 3B. Tamanhos e traços em `fundamentos-e-tokens.md`, seção 12.

## 9. Modos e densidades

A última seção da página mostra o mesmo conjunto de componentes em quatro combinações: claro confortável, escuro confortável, claro compacto e escuro compacto. As amostras usam os mesmos componentes, só com o modo das coleções trocado, e servem de conferência de que nenhum valor ficou fora das variáveis.

## 10. Limites conhecidos

1. Resolvido na 3B-4a: `AreaTexto`, `Combobox` e `SeletorPessoa` têm a variante hover (`103:58408`, `103:58414`, `103:58421`), igual à do `CampoTexto`.
2. Propriedades de troca de ícone e de texto são compartilhadas entre as variantes de um conjunto no Figma. Por isso alguns conjuntos não oferecem troca de ícone por propriedade (por exemplo `ItemMenu` e `Toast`): o ícone é fixo por variante.
3. Os estados são variantes estáticas. Não há protótipo com transições nesta etapa.
4. Na amostra de tabela, as linhas repetem o mesmo registro de exemplo. Dados variados entram na etapa de telas.
5. Componentes previstos para as próximas etapas, quando as telas pedirem: item de catálogo, linha do tempo do registro completa, gráfico de relatório e construtor de formulário.

## 11. Acrescentados na etapa 3B-2

Componentes criados para as telas de atendimento (página `06 Atendimento`), no mesmo padrão dos anteriores: só variáveis, estilos de texto da biblioteca, nomes em português sem acento e descrição com as regras de uso no próprio Figma. Ficam na página `03 Componentes`, na seção `Acrescentados na etapa 3B-2 (atendimento)` (nó `38:4544`), à direita das seções existentes. São 15. As telas que os usam estão em `telas-atendimento.md`.

| Componente | Nó | Variantes e propriedades | Regras de uso |
|---|---|---|---|
| `SeloTipo` | `38:4549` | Propriedade `rotulo` | Selo com o prefixo do tipo de registro (INC, RITM, SCTASK, ITASK, PRB, PTASK, CHG, CTASK). Usado onde tipos diferentes aparecem juntos (RN-701). O texto é lido junto com o número do registro. |
| `Tecla` | `38:4553` | Propriedade `rotulo` | Mostra um atalho de teclado ao lado da ação. No código, elemento `kbd`. Atalhos de uma tecla podem ser desligados no perfil (RN-773). |
| `ChipFiltro` | `38:4557` | Propriedade `rotulo` | Filtro ativo, com botão de remover. O botão tem nome acessível "Remover filtro" seguido do rótulo. Backspace ou Delete removem a ficha em foco. |
| `CampoLeitura` | `38:4564` | Propriedades `rotulo` e `valor` | Par de rótulo e valor para campos do registro em modo de leitura. No código, lista de descrição (`dl`, `dt`, `dd`). Editar troca pelo campo de formulário correspondente. |
| `ItemAtividade` | `38:4569` | Propriedades `texto` e `meta` | Evento automático na linha do tempo do registro (mudança de estado, atribuição, SLA). Tem peso visual menor que as notas, para a conversa ficar em primeiro plano. |
| `CabecalhoRaia` | `38:4577` | Propriedades `nome` e `contagem` | Cabeçalho de raia do quadro (RN-705). É um botão que recolhe e expande a raia (`aria-expanded`). A raia Sem responsável usa o avatar genérico. |
| `ColunaKanbanCabecalho` | `38:4603` | `wip`: sem-limite, dentro, excedido. Propriedade `rotulo` | Cabeçalho de coluna do quadro, com a contagem de cartões e o limite de trabalho em andamento (RN-706). Acima do limite mostra ícone, a contagem "5 de 4" e o texto "Acima do limite de trabalho em andamento". No MVP o limite avisa e não bloqueia. Colunas terminais usam `sem-limite`. |
| `LinhaFila` | `39:1960` | `estado`: padrao, hover, foco, selecionada. Propriedades `numero`, `assunto` e `responsavel` | Linha da fila de atendimento. Colunas: seleção, número (link para o registro), assunto, estado, prioridade, prazo de SLA e responsável. A coluna do assunto ocupa a largura que sobra, para a linha caber de 1024 a 1536 px sem rolagem horizontal. A linha inteira não é clicável. A altura segue `densidade/linha/altura`. Criado porque as células do `LinhaTabela` não podem ser redimensionadas dentro da instância. |
| `CartaoQuadro` | `39:2130` | `estado`: padrao, foco, arrastando, bloqueado. Propriedades `numero`, `titulo`, `observacao`, `tarefas`, `grave`, `com-observacao`, `com-sla` e `com-tarefas` | Cartão do quadro com o conteúdo da RN-711: tipo e número, prioridade, título em até duas linhas, selo de incidente grave, observação (motivo da espera, janela da mudança), relógio de SLA mais urgente, tarefas abertas e responsável. Nunca mostra trecho de nota. Teclado: Espaço pega, setas movem, Espaço solta, Esc cancela; a ação Mover para lista só os destinos válidos (RN-709). O estado `bloqueado` é da tarefa pendente, que não aceita arrasto (RN-703). Substitui o `CartaoKanban` nas telas de quadro. |
| `LinhaTarefa` | `39:2179` | `acesso`: completo, resumo. Propriedades `etapa`, `numero`, `titulo` e `grupo` | Linha de tarefa filha (SCTASK, ITASK, PTASK, CTASK) na aba Tarefas do registro pai, em duas linhas, para caber de 328 a 1200 px. `completo` mostra SLA e responsável, e o número é link. `resumo` é a tarefa irmã de outro grupo: só etapa, número, título, grupo e estado, sem link, com ícone e o texto "Só o resumo" (P-031). Tarefa sem SLA esconde o relógio. |
| `ItemAprovacao` | `39:2239` | `estado`: pendente, aprovada, rejeitada. Propriedades `numero`, `titulo`, `meta` e `prazo` | Aprovação na central de aprovações e na aba Aprovações do registro. Pendente mostra o prazo de expiração e as ações Aprovar e Rejeitar; rejeitar exige justificativa em diálogo. A decisão aparece com ícone e texto, nunca só por cor. Depois de decidir, o foco vai para o próximo item pendente. |
| `EventoCalendario` | `39:2265` | `situacao`: normal, conflito, congelamento. Propriedades `numero`, `titulo` e `horario` | Mudança no calendário de mudanças (RF-137). O conflito (RF-138) e a janela de congelamento (RF-139) não dependem de cor: têm ícone, texto que diz com qual mudança há conflito e borda tracejada mais grossa. O nome acessível começa pela situação. |
| `ItemNotificacao` | `39:2287` | `lido`: nao, sim. Propriedades `titulo`, `resumo` e `meta` | Item do painel de notificações do atendimento (RF-252). Não lida tem fundo, título em negrito, o ponto Brasa e a palavra Nova. O item inteiro é link para o registro. Notificação de nota privada só mostra trecho para quem pode ler (RN-356). |
| `BarraSuperior` | `39:2347` | `largura`: desktop, movel | Barra superior da área de atendimento. Desktop: busca global (Ctrl K), Novo incidente (N), ajuda com a lista de atalhos e sino com contador. Móvel, abaixo de 1024 px: botão de menu que abre a navegação em folha lateral, título da tela, busca, novo registro e sino. O contador do sino usa `superficie/inversa` com `texto/inverso` (a cor Brasa não é usada atrás de texto) e entra no nome acessível ("Notificações, 3 não lidas"). |
| `EditorNotaMovel` | `47:21985` | `visibilidade`: publica, privada, so-publica | Versão do `EditorNota` para telas abaixo de 768 px, em pilha: escolha do destino em dois botões de 44 px, aviso de quem vai ler, área de texto e botão de envio na largura toda. Mantém todos os sinais do `EditorNota`: na nota privada, fundo próprio, borda tracejada de 2 px, cadeado e botão Salvar nota privada; na resposta ao solicitante, o botão diz para quem a mensagem vai. No código é o mesmo componente, com leiaute responsivo. |

Limites destes componentes:

1. O texto de aviso do `EditorNotaMovel` é fixo por variante, de propósito. Uma propriedade de texto compartilhada entre as variantes fazia o aviso da nota privada receber o texto da nota pública, e foi removida.
2. `CartaoQuadro`, `LinhaFila` e `LinhaTarefa` usam instâncias fixas de etiqueta de estado, prioridade e SLA. Nas telas, o valor é trocado na instância aninhada.
3. O ícone trocado dentro de um `Botao` primário podia herdar a cor de traço do ícone original. Resolvido na 3B-3a: o ícone do `Botao` passou a ser uma máscara pintada com a cor do texto da variante (seção 12).
4. Resolvido na 3B-4a: a largura padrão de `ColunaKanbanCabecalho`, `CartaoQuadro` e `CartaoKanban` usa `layout/kanban/coluna-larga` (280 px), e as colunas de 264 px das TELA-103 e TELA-104 usam `layout/kanban/coluna`. Onde a coluna preenche a largura (TELA-102), não há valor fixo.

## 12. Corrigidos e acrescentados na etapa 3B-3a

Correções das lacunas da biblioteca registradas na P-038, mais o que as telas novas do portal e a página `04 Padrões` pediram. Regra seguida em todas: **só acréscimo**. Nenhuma variante ou propriedade existente foi renomeada ou removida, para não quebrar as instâncias das páginas 05 a 08. Data de referência: 05/12/2026.

| Componente | Nó | O que mudou | Regras de uso |
|---|---|---|---|
| `NavLateral` | `10:765` | Passou de 2 para 16 variantes: `formato` (expandida, recolhida) e `atual` (atendimento, filas, kanban, aprovacoes, mudancas, conhecimento, relatorios, administracao). Propriedades booleanas `ver-aprovacoes`, `ver-mudancas` e `ver-relatorios` (ligadas por padrão) e `ver-administracao` (desligada por padrão). Propriedades de texto `grupo`, `nome` e `papel` | Itens, nesta ordem: Atendimento, Filas, Kanban, Aprovações, Mudanças, Conhecimento, Relatórios e, só para administrador, Administração. Item que a pessoa não pode usar não aparece (não fica desabilitado). Filas e Aprovações têm contador. O detalhe de INC, RITM, SCTASK e PRB marca Filas; o de CHG marca Mudanças. Os itens Incidentes, Requisições e Problemas da versão anterior saíram: esses registros são alcançados pelas filas. |
| `ItemNav` | `10:581` | Propriedades `icone` (troca de ícone), `contador` (texto) e `com-contador` | O contador entra no nome acessível do item ("Filas, 34 registros"). Na navegação recolhida o contador não aparece; vai para o tooltip. |
| `CabecalhoPortal` | `10:833` | Passou de 2 para 9 variantes: `largura` (1280, 360), `sessao` (conectada, visitante) e `atual` (catalogo, conhecimento, solicitacoes, nenhum). Propriedades `carrinho-contagem`, `com-contagem` e `portal`. Avatar na largura 360. O rótulo do terceiro item é Minhas solicitações | O item atual tem `aria-current="page"`. Visitante não tem carrinho, sino nem avatar, e ganha o botão Entrar. `com-contagem` desligada quando o carrinho está vazio. A contagem entra no nome acessível ("Carrinho, 3 serviços"). Em 360 o item atual aparece dentro do menu, por isso só existe `atual=nenhum` nessa largura. |
| `Botao` | `4:103` | Ícone à esquerda refeito como máscara: a camada `icone-inicio` é um quadro com o ícone como máscara e um retângulo pintado com a variável de texto da variante. Propriedade nova `com-rotulo` | Qualquer ícone trocado por `icone` sai na cor certa em todos os tipos e estados, sem ajuste na tela. Botões de entrada por provedor usam um ícone neutro; a marca oficial do provedor entra no código, conforme as diretrizes de cada um (a verificar: [Google](https://developers.google.com/identity/branding-guidelines), [Microsoft](https://learn.microsoft.com/entra/identity-platform/howto-add-branding-in-apps)). Botão só com ícone continua sendo o `BotaoIcone`; `com-rotulo` desligada serve a casos em que o rótulo some por largura, e exige `aria-label`. |
| `Modal` | `10:893` | Variante `tipo=livre` (`72:2687`) com as propriedades `titulo`, `conteudo` (troca de instância; o padrão é o componente `SlotConteudo`) e `com-rodape`. A largura de todas as variantes usa `layout/modal/largura` | Use `livre` quando o corpo do modal não é o texto com campo das outras duas variantes. O conteúdo é um componente à parte, posto no lugar do `SlotConteudo`. O véu atrás é sempre `cor/superficie/veu`. |
| `EditorNota` | `12:960` | Variante `visibilidade=so-publica` (`72:2871`) | Para o portal: a pessoa solicitante não escolhe visibilidade e não vê nada sobre nota privada. |
| `EditorNotaMovel` | `47:21985` | Variante `visibilidade=so-publica` (`72:2896`) | Passa a ser a versão oficial do editor abaixo de 768 px, no portal e no atendimento. No código é o mesmo componente do `EditorNota`, com leiaute responsivo. |
| `UploadAnexo` | `6:443` | Texto padrão: "PDF, PNG, JPG, DOCX ou XLSX. Até 25 MB por arquivo, 10 arquivos por envio." Textos preenchem a largura e quebram linha | Segue o RF-018. Cabe em 328 px sem sobrescrita. |
| `SeletorPessoa` | `6:397` | Variante `estado=selecionado-varios` (`72:2654`), com quatro fichas que quebram de linha | Para três pessoas ou mais. O campo cresce em altura; a busca continua na última linha. Desde o G4 (PEND-089), o X de cada ficha fica num alvo de 32 x 32 e as fichas têm 12 px de espaço entre si, o que dá 44 px de área efetiva para remover. |
| `Aba` | `7:713` | Propriedade `com-contador` | Contador só quando o número ajuda a decidir se vale abrir a aba (tarefas, anexos, aprovações). |
| `EstadoVazio`, `ItemAprovacao`, `ItemFeed` | `10:1066`, `39:2239`, `12:1127` | Textos e linhas internas preenchem a largura e quebram linha | Cabem em 328 px sem sobrescrita. |
| `PassoEtapa` (novo) | `76:2928` | `estado`: concluida, atual, pendente. Propriedades `numero` e `rotulo` | Passo do indicador de etapas de um formulário longo (padrão Formulário em etapas, em `padroes.md`). O estado não depende só de cor: mudam o ícone, o preenchimento e o peso do texto. No código, lista ordenada com `aria-current="step"` no passo atual. Em 360 px aparece só o passo atual, com o texto "Etapa 2 de 4". Fica na seção `Acrescentados na etapa 3B-3 (padrões)` (nó `76:2911`). |
| `SlotConteudo` (novo) | `72:2685` | Sem variantes | Marcador de posição do conteúdo do `Modal` livre. Não vai para o código. |

Ícones acrescentados (Lucide, mesmo padrão de nome): `log-in`, `qr-code`, `check-check`, `smartphone`, `monitor`, `copy`, `download` e `shield-off`.

Variáveis acrescentadas na coleção `layout`, com sintaxe de código `var(--layout-...)`:

| Variável | Valor | Uso |
|---|---|---|
| `layout/coluna/lateral` | 384 px | Coluna lateral de página e painel lateral do detalhe |
| `layout/coluna/estreita` | 480 px | Formulário das telas de acesso e painel da marca |
| `layout/coluna/media` | 640 px | Coluna única de confirmação |
| `layout/coluna/larga` | 800 px | Coluna de formulário longo |
| `layout/navegacao/expandida` | 248 px | `NavLateral` expandida |
| `layout/navegacao/recolhida` | 64 px | `NavLateral` recolhida |
| `layout/modal/largura` | 480 px | `Modal` |

A coluna de leitura de 720 px já existia (`layout/leitura/largura-maxima`). O véu do modal já existia (`cor/superficie/veu`, com valor para claro e escuro) e passou a ser usado em todos os véus da página 05. Estas sete variáveis entraram em `fundamentos-e-tokens.md`, seção 11, na 3B-4a.

O que continua pendente na biblioteca:

1. `Esqueleto` se ajusta a 328 px desde a 3B-4a (seção 14). O `Alternador` continua com a raiz abraçando o conteúdo, de propósito (seção 14).
2. Resolvido na 3B-4a: hover de `AreaTexto`, `Combobox` e `SeletorPessoa` (item 1 da seção 10).
3. O conteúdo do `Modal` livre entra por troca de instância, não por slot nativo do Figma.
4. Resolvido na 3B-4a: larguras do quadro Kanban em variável (item 4 dos limites da seção 11).
5. O código QR da TELA-007 é um ícone no lugar da imagem; não existe componente de código QR.
6. As instâncias de `Botao` com ícone das páginas 06, 07 e 08 herdam a nova construção do ícone. Foram conferidos por captura dois quadros da página 06 (a TELA-108 e o quadro `55:16975`, de aprovações); as demais ficam para a revisão de quem cuida dessas páginas. Na 3B-4a a página 07 foi conferida: nenhum dos 778 `Botao` e `BotaoIcone` tem conteúdo saindo da instância, rótulo quebrado ou ícone sem componente principal; capturas da TELA-226 e da TELA-235 sem quebra.

## 13. Acrescentados na etapa 3B-3b

Sete componentes criados para as páginas `07 Administração` e `08 Relatórios`, na seção `Acrescentados na etapa 3B-3b` da página 03 (nó `72:13062`). As regras completas estão em `telas-administracao-e-relatorios.md`; aqui fica o resumo, para a biblioteca ter uma entrada por componente. O `PassoEtapa` (`76:2928`), da página `04 Padrões`, está na seção 12.

| Componente | Nó | Variantes e propriedades | Regras de uso |
|---|---|---|---|
| `ItemSubNav` | `72:13137` | `estado`: padrao, hover, foco, atual. Propriedade `rotulo` | Item da subnavegação de 224 px da administração. O atual tem barra lateral, fundo, peso de fonte e `aria-current="page"`. Em 360 a subnavegação vira seleção. |
| `Selo` | `72:13172` | `tom`: neutro, sucesso, alerta, critico, informacao. Propriedade `rotulo` | Situação de um item de configuração (Ativa, Desativada por falhas). Sempre ícone e texto. Não substitui a `EtiquetaEstado`, que é do estado de registro. |
| `CartaoIndicador` | `72:13201` | `tom`: neutro, alerta, critico. Propriedades `rotulo`, `valor` e `detalhe` | Número de destaque dos painéis. O cartão é link para a lista filtrada; o nome acessível junta rótulo, valor e detalhe. Alerta e crítico têm ícone além da borda. |
| `BlocoCodigo` | `72:13238` | `tipo`: padrao, segredo. Propriedades `rotulo` e `codigo` | Texto para copiar (URL, payload, configuração), com botão Copiar e confirmação anunciada. O tipo segredo tem borda tracejada, ícone e aviso de que o valor não aparece de novo. |
| `ItemChecklist` | `72:13318` | `situacao`: automatico-ok, automatico-pendente, manual-ok, manual-pendente. Propriedades `titulo` e `detalhe` | Linha do checklist de go-live. Diz em texto se a verificação é automática ou manual e se está concluída. |
| `LinhaVariavel` | `72:13425` | `estado`: padrao, selecionada, foco, arrastando. Propriedades `rotulo`, `nome`, `tipo`, `condicao-texto`, `com-condicao` e `obrigatoria` | Variável na lista do editor de formulário. Alça de arrasto com alternativa por teclado; a condição aparece em frase. |
| `EtapaModelo` | `72:13463` | `condicional`: nao, sim. Propriedades `titulo`, `grupo`, `prazo` e `condicao` | Tarefa dentro de uma etapa do modelo de tarefas. A condicional mostra a condição em texto e ícone. |

## 14. Corrigidos na etapa 3B-4a

Consistência final da biblioteca, com a mesma regra da seção 12: só acréscimo, sem renomear nem remover variante ou propriedade em uso. Cada mudança foi testada a 328 px num quadro temporário (apagado depois) e conferida por captura; as instâncias existentes foram medidas depois da mudança e, na página 07, também antes. Data de referência: 06/12/2026.

| Componente | Nó | O que mudou | Efeito nas instâncias |
|---|---|---|---|
| `NavLateral` | `10:765` | Variante `atual=nenhum`, expandida (`103:58341`) e recolhida (`103:58378`), com as propriedades `ver-aprovacoes`, `ver-mudancas`, `ver-relatorios` e `ver-administracao` ligadas aos itens como nas outras variantes. Na forma recolhida, o item Administração aparece com `ver-administracao` ligada e é o item marcado em `atual=administracao` (`64:8659`) | Nenhum, até a tela escolher a variante nova. A TELA-239 passou a usá-la |
| `AreaTexto`, `Combobox`, `SeletorPessoa` | `5:117`, `5:272`, `6:397` | Variante `estado=hover` (`103:58408`, `103:58414`, `103:58421`) | Nenhum |
| `FaixaAviso` | `10:1016` | Mensagem e ação dentro do bloco `conteudo`, que quebra de linha; a mensagem fica num quadro `texto` com largura mínima `layout/aviso/mensagem-minima`. Na variante de demonstração, a raiz também quebra de linha | As 7 instâncias estreitas da página 07 têm as mesmas medidas de antes; as das páginas 05 e 06 (de 294 a 1280 px) foram medidas e capturadas depois, sem quebra. Sobrescritas de texto preservadas |
| `Paginacao` | `7:794` | Propriedade booleana `com-paginas`, ligada por padrão, que mostra ou esconde o grupo de números (`paginas`) | Nenhum com o padrão. A TELA-235 em 360 (`86:16944`) usa `com-paginas` desligada |
| `Esqueleto` | `10:1087` | No tipo texto, as duas barras longas preenchem a largura; no tipo cartão, a última linha preenche; no tipo linha, a barra do título preenche e a propriedade `colunas-extras` (ligada por padrão) mostra as duas últimas colunas | No tipo linha, a barra do título passou a ocupar a sobra, o que fica mais perto da tabela real nas instâncias de 918 e 944 px da página 07. As medidas das instâncias não mudaram. Na conferência por captura das telas que usam o componente (`86:17245`, `90:3365`, `80:11864`, `46:6509`), a barra `10:1075` também passou a preencher |
| `ColunaKanbanCabecalho`, `CartaoQuadro`, `CartaoKanban` | `38:4603`, `39:2130`, `7:494` | Largura padrão ligada a `layout/kanban/coluna-larga` | Nenhum: as instâncias das telas preenchem a coluna ou usam `layout/kanban/coluna` |
| `icone/copy`, `icone/download` | `71:2684`, `71:2689` | Duplicados `72:13069` e `72:13082` apagados, depois de trocar as instâncias que os usavam (2 na página 03, 13 na 07 e 13 na 08) | Nenhum visual: o desenho é o mesmo |
| `IndicadorSLA` | `6:783` | Propriedade de variante `progresso` (decisão do coordenador sobre a pendência 3 da 3B-4a): 16 variantes novas no formato detalhado (`130:36717` a `130:37043`), com a barra refeita em 10 segmentos que preenchem; textos padrão alinhados à P-054 ("Vence na segunda, 07/12, às 09:32", "Venceu às 12:57", "Pausado desde 13:52") | As instâncias existentes mantêm a variante: no-prazo 30, em-risco 90, violado 100, pausado 50. Nas telas da 3B-4a o progresso foi ajustado ao consumo de cada registro (TELA-109 em 70, TELA-105 em 90, respostas cumpridas em 10 e 30, ITASK0000733 em 50). O conjunto cresceu 896 px e as seções abaixo de `Dados do registro` desceram 896 px |

Decisão sobre o `Alternador` (`5:447`): continua com a raiz abraçando o conteúdo. Testado em cópia temporária, o rótulo que preenche a largura impede a raiz de encolher, e cerca de 40 instâncias das tabelas das TELA-222 e TELA-224 (88 a 119 px) dependem desse encolhimento. Em 360 a instância usa largura cheia e o rótulo com quebra de linha, como já desenhado. Resolver de vez pede uma variante própria de largura cheia, que fica para a Fase 4 se o código mostrar necessidade.

Limpeza: o texto oculto `_tmp_snapshot` (`103:58340`) foi apagado da página 03, e a seção `Conversa e feed` e a seguinte desceram 752 px, porque a seção `Estrutura e retorno` tinha crescido por cima delas.

Na varredura final, os espaçamentos soltos que tinham token foram ligados: 24 e 40 px do quadro "Ícones (Lucide)" (`3:2`, a `espaco/6` e `espaco/10`), 8 px de `72:2656` (`espaco/2`) na página 03 e 4 px de `22:524` (`espaco/1`) na página 02. Continuam sem variável, por não existir passo na coleção `espaco`: na página 03, 141 espaçamentos de 6 px (rótulo, campo e ajuda dos campos de formulário e as linhas de dados), 20 de 3 px no Formulário, 19 de 10 px e 1 de 9 px em "Estrutura e retorno"; na página 02, os espaçamentos de 6 e 10 px das amostras de documentação (cores, contraste, tipografia, ícones). Também continuam soltas as larguras de quadro e de coluna de tabela já registradas em `telas-atendimento.md` e a espessura de borda. Páginas 04 a 08: nenhum espaçamento nem preenchimento solto fora de instâncias.

## 15. Corrigidos na etapa 3B-4d

Mesma regra das seções 12 e 14: só acréscimo, sem renomear nem remover variante ou propriedade em uso. Data de referência: 06/12/2026.

| Componente | Nó | O que mudou | Efeito nas instâncias |
|---|---|---|---|
| `NavLateral` | `10:765` | Defeito encontrado por inspeção do componente (não estava descrito no repositório): as propriedades de texto `grupo`, `nome` e `papel` só estavam ligadas aos textos da variante `formato=expandida, atual=atendimento` (`10:695`). Nas outras nove variantes expandidas (filas, kanban, aprovações, mudanças, conhecimento, relatórios, administração e nenhum), os textos não respondiam à propriedade, e a troca de grupo, nome ou papel só era possível sobrescrevendo o texto. Os três textos foram ligados às propriedades nas nove variantes (27 ligações, por exemplo `64:7971`, `64:7985`, `64:7986` em `atual=filas`) | Nenhum visual. As sobrescritas de texto que as telas já tinham foram preservadas: as 113 instâncias expandidas da página 06, a da página 07 e as 17 da página 08 foram contadas antes e depois, com os mesmos grupos, nomes e papéis |
| Subnavegação da administração | quadro `navegacao da administracao` em cada tela, com instâncias de `ItemSubNav` (`72:13137`) | Não é componente: cada tela da página 07 tem o seu quadro. Na 3B-4c, as telas novas (TELA-241 a 246) já traziam o item "Estrutura organizacional" no grupo "Pessoas e acessos", logo depois de "Usuários" (P-057). Na 3B-4d o item foi acrescentado nos 64 quadros antigos que não o tinham, com o `ItemSubNav` no estado padrão; as três visões do auditor (TELA-200 `72:15288`, TELA-235 `86:17840`, TELA-240 `88:19649`) não têm o grupo "Pessoas e acessos" e ficaram como estavam | O item a mais (26 px) passava da altura de 34 quadros de 1280 com 979 px, cortando "Saúde técnica"; esses quadros passaram a 1005 px, sem sobrepor os vizinhos. Transformar a subnavegação em componente fica para a Fase 4, se o código pedir |

## 16. Corrigidos e acrescentados na etapa 3B-4b

Mesma regra das seções 12, 14 e 15: só acréscimo. Data de referência: 10/12/2026 (o "agora" das telas continua sendo sexta, 04/12/2026, às 14:12, P-054).

| Componente | Nó | O que mudou | Efeito nas instâncias |
|---|---|---|---|
| `NavLateral`, forma recolhida | `10:765` (propriedade `grupo-sigla#159:0`) | A sigla do grupo ("N1") virou a propriedade de texto `grupo-sigla`, com padrão `N1`, ligada aos nove textos das variantes recolhidas (`10:701`, `64:8044`, `64:8149`, `64:8252`, `64:8354`, `64:8459`, `64:8560`, `64:8663`, `103:58382`). A descrição do componente diz que ela acompanha `grupo` | Nenhum visual. As 97 instâncias recolhidas da página 07 são do Service Desk N1 e ficaram com `N1`. Nas instâncias expandidas com outro grupo, a sigla foi preenchida para quando a tela recolher: Infraestrutura `INF`, Acessos e Identidade `AI`, Redes `RED` (33 na página 06) e Sem grupo `SG` (13 na página 08, com as de Infraestrutura) |
| `PrazoPedido` (novo) | `159:85786`, variantes `159:85769` (`estado=no-prazo`), `159:85774` (`estado=pausado`), `159:85780` (`estado=atrasado`) | Linha de prazo do portal pelo RF-228: ícone de 16 px e texto `corpo/m`, com espaço `espaco/2` entre eles. O solicitante vê só a data prevista e o estado do SLA de nível pedido: "No prazo. Prazo previsto: até 07/12/2026 às 11:17." (mesma forma das telas do portal); "Pausado: aguardando sua resposta. O prazo volta a correr quando você responder."; "Atrasado. Prazo previsto era até 07/12/2026 às 11:17. A equipe já foi avisada." O atrasado usa `icone/triangle-alert` e `estado/critico/texto`; o pausado usa `icone/circle-pause`. O estado está no texto e no ícone, nunca só na cor. Sem percentual, sem SLA de tarefa e sem nome da definição | Componente novo, na seção "Dados do registro", logo depois do `IndicadorSLA`. As seções seguintes da página 03 desceram 168 px. A moldura do conjunto tem raio ligado a `raio/g`. As telas do portal seguem com a linha montada à mão (ícone e texto, mesmos tokens); trocar pela instância fica para a Fase 4, quando o código tiver o componente |


## 17. Corrigidos e acrescentados na etapa 3B-5 (ressalvas do G3)

Mesma regra das seções anteriores: só acréscimo. Data: 10/12/2026. Origem: `revisao-g3.md`, achados 1, 4, 6, 14 e 16.

| Componente | Nó | O que mudou | Efeito nas instâncias |
|---|---|---|---|
| `IndicadorSLA` | variante nova `188:31992` (`formato=compacto, estado=sem-prazo, progresso=nenhum`) | Selo para item cujo relógio ainda não começou (RN-311, P-059): "Sem prazo: aguardando aprovação", estilo neutro (`estado/neutro/fundo`, `estado/neutro/borda`, `estado/neutro/texto`), ícone `icone/circle-dashed` no lugar da pausa e texto em duas linhas (126 px), para caber na coluna de SLA da `LinhaFila`. Não é pausa: o pausado diz o motivo de um relógio que já corria | 11 instâncias do RITM0001318 trocadas de "Em pausa: aprovação" para a variante nova: TELA-101 (`41:70`, `41:1094`, `41:1945`), 112, 113, 114 e 122 |
| `LinhaFila` | `39:1960` (as quatro variantes) | Coluna Estado de 168 para 180 px e coluna Prazo de SLA de 160 para 176 px, para "Aguardando aprovação" e "Vence em 2 dias úteis" caberem sem corte; o assunto, que preenche, perde 28 px | Cabeçalhos das tabelas montados à mão acompanham (11 cabeçalhos na página 06). Conferido por script: nenhum selo passa da célula nas 144 linhas da página 06 |
| `PrazoPedido` | `159:85786`, `estado=atrasado` (`159:85780`) | Exemplo do atrasado passou a "Atrasado. Prazo previsto era 01/12/2026 às 10:12. A equipe já foi avisada." (o RITM0001314, prometido em 1 dia útil, é o exemplo do RF-228). As três variantes passaram a abraçar a altura do texto (antes o texto de duas linhas vazava dos 24 px) | As telas seguem com a linha montada à mão (seção 16): as 7 linhas do RITM0001314 nas TELA-018 e 038 e as 2 da TELA-017 receberam o estilo da variante `estado=atrasado` (ícone `icone/triangle-alert` e texto em `estado/critico/texto`), que é a "troca de variante" pedida no parecer |
| `ItemNav` | `10:581` | Sem mudança no desenho. A exceção do foco (traço interno de 2 px em `texto/sobre-marca` sobre `superficie/marca`, 15,62:1, em vez do estilo `foco/anel`) fica registrada aqui e em `handoff.md`, seção 4 | Nenhum |
| `Migalhas`, `Paginacao`, `ItemNotificacao`, `LinhaTarefa`, `EventoCalendario` | página 03 | Sem variante de foco desenhada. Cobertos pela regra geral do `handoff.md`, seção 4 (contorno em `:focus-visible`); a variante `estado=foco` fica para o próximo passe da biblioteca | Nenhum |
