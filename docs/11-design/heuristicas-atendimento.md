# Heurísticas aplicadas nas telas de atendimento (etapa 3B-2)

Este documento mostra como as telas da página `06 Atendimento` (TELA-100 a TELA-128; as TELA-115 a TELA-128 vieram da etapa 3B-4c) atendem as dez heurísticas de Nielsen e quais princípios de Gestalt organizam cada composição. Os identificadores, as rotas e os nós do Figma estão em `telas-atendimento.md`. As telas de acesso, portal e sistema estão em `heuristicas-aplicadas.md`, seção 1.

Abreviações: H1 a H10 são as heurísticas de Nielsen, na ordem usual.

| Sigla | Heurística |
|---|---|
| H1 | Visibilidade do estado do sistema |
| H2 | Correspondência entre o sistema e o mundo real |
| H3 | Controle e liberdade de quem usa |
| H4 | Consistência e padrões |
| H5 | Prevenção de erros |
| H6 | Reconhecer em vez de lembrar |
| H7 | Flexibilidade e eficiência de uso |
| H8 | Estética e desenho minimalista |
| H9 | Ajudar a reconhecer, diagnosticar e corrigir erros |
| H10 | Ajuda e documentação |

## 1. As dez heurísticas, com as decisões que valem para todas as telas

| Heurística | Decisão comum | Onde se vê |
|---|---|---|
| H1 | O relógio de SLA mais urgente acompanha o registro em toda parte (linha da fila, cartão do quadro, cabeçalho e resumo do detalhe), sempre com texto e ícone. O item atual da navegação fica marcado; página que não corresponde a nenhum item (a 404 da TELA-239) usa a `NavLateral` sem item atual, para a navegação não afirmar um lugar que não é o da pessoa. Contadores dizem quanto há em cada fila, aba e coluna. Quando o tempo real cai, uma faixa avisa. | TELA-100 a 109 |
| H2 | Vocabulário de quem atende, em português: fila, quadro, raia, em espera, resposta ao solicitante, nota privada, janela, congelamento. Datas no formato 05/12/2026 e horas em 24 h. Prazos escritos como a pessoa fala (`Vence em 42 min`, `Atrasado há 25 min`). | Todas |
| H3 | Todo painel sobreposto fecha com `Esc` e com botão visível. Arrasto tem cancelar. Filtros são fichas que saem com um clique e têm `Limpar filtros`. Ações em lote têm `Limpar seleção`. Nada é enviado ao solicitante sem um botão que diga isso. | TELA-101, 102, 106, 112, 113, 114 |
| H4 | Todos os detalhes têm a mesma estrutura: migalhas, cabeçalho, abas na mesma ordem (sete nos registros, quatro na tarefa), conteúdo e painel de resumo. Os mesmos componentes de estado, prioridade e SLA em todas as telas. Ação principal sempre à direita do cabeçalho e uma só por tela. | TELA-105 a 109 |
| H5 | A prioridade é calculada, não digitada. O editor de nota muda por inteiro conforme o destino, e o botão nomeia quem recebe. Colunas sem transição válida ficam desabilitadas no arrasto. Tarefa pendente não pode ser movida. O conflito de mudança aparece antes da implementação. | TELA-102, 104, 106, 108, 110, 112 |
| H6 | Número e título andam sempre juntos. O resumo do registro fica visível ao lado do conteúdo em qualquer aba. A tarefa mostra o pai sem pedir que a pessoa lembre dele. Atalhos aparecem escritos ao lado da ação. | TELA-105 a 109, 111 |
| H7 | Atalhos para busca, novo incidente, envio de nota, mover cartão e decidir aprovação. Ir direto pelo número na busca. Ações em lote na fila. Densidade compacta por padrão para quem atende. Listas salvas e visões do quadro. | TELA-101, 102, 111, 112, 113 |
| H8 | Uma ação principal por tela. Eventos automáticos da linha do tempo têm peso menor que as notas. Campos opcionais da criação rápida ficam recolhidos. A cor de alerta só aparece onde há alerta. | TELA-106, 112 |
| H9 | Mensagens de erro dizem o que houve, o que foi preservado e o que fazer: `Sua nota não foi salva e o texto continua no editor.` Erro de campo fica junto do campo, com ícone e texto. Sem permissão explica como pedir acesso. | Estados da TELA-101, 106, 112 |
| H10 | O botão de ajuda da barra superior abre a lista de atalhos. Estados vazios explicam para que serve a tela e oferecem o próximo passo. A legenda do calendário explica os sinais. A matriz de prioridade fica visível ao lado do resultado. | TELA-110, 112, estados vazios |

## 2. Tela a tela

### TELA-100 Visão geral do agente

| Heurística | Como a tela atende |
|---|---|
| H1 | O aviso do topo e cinco indicadores dizem, de saída, quanto trabalho há, quanto vence na próxima hora e o que já violou o SLA. Cada item de `O que vence primeiro` mostra o prazo. |
| H2 | O título fala com a pessoa (`Seu dia, Rafael`) e os blocos têm nomes de uso comum: O que vence primeiro, SLA em risco, Minhas tarefas. |
| H3 | Cada indicador é um link para a fila filtrada; voltar é o botão do navegador ou o item Visão geral. |
| H4 | Mesmas etiquetas de estado, prioridade e SLA da fila e dos detalhes. |
| H5 | A lista vem ordenada pelo que vence primeiro, o que evita esquecer o item em risco. |
| H6 | Número, título e prazo na mesma linha: não é preciso abrir o registro para decidir por onde começar. |
| H7 | A tela junta os pontos de partida do dia (registros, tarefas, aprovações pendentes) e encurta o caminho até eles. |
| H8 | Só o que pede ação hoje. Não há gráficos decorativos. |
| H9 | Se um bloco falha ao carregar, só ele mostra o erro e o botão de tentar de novo; os outros continuam úteis. |
| H10 | Bloco vazio explica o que apareceria ali. |

Gestalt: **região comum** separa os três blocos em cartões; **proximidade** junta rótulo e número em cada indicador; **similaridade** faz os cinco indicadores serem lidos como um conjunto; **hierarquia por tamanho** põe o número do indicador acima de tudo.

### TELA-101 Fila por equipe

| Heurística | Como a tela atende |
|---|---|
| H1 | Título com o nome do grupo e a contagem. Seta no cabeçalho da coluna ordenada. Fichas mostram os filtros ativos. A barra de lote diz quantos estão selecionados. Estado carregando com esqueleto no formato da tabela. |
| H2 | `O que vence primeiro fica no topo` explica a ordem em linguagem comum. `Sem responsável` no lugar de um campo vazio. |
| H3 | Remover um filtro, limpar todos, limpar a seleção. `Carregar mais 50` é escolha da pessoa, sem rolagem infinita que move o rodapé. |
| H4 | Tabela com cabeçalho, seleção e ordenação no padrão conhecido. Abas de fila iguais às abas dos detalhes. |
| H5 | A ação em lote só aparece com seleção. A linha inteira não é clicável, para um clique fora do alvo não abrir registro errado: o link é o número. |
| H6 | Estado, prioridade e prazo visíveis na linha. Contadores nas abas (Do meu grupo, Sem responsável, Atribuídos a mim). |
| H7 | Ações em lote, listas salvas (`Salvar visão`), `Atribuir a mim` para assumir vários de uma vez. |
| H8 | Sete colunas, sem colunas de data repetidas. A cor fica nas etiquetas, não nas linhas. |
| H9 | Erro: diz que a fila não carregou, que os filtros foram mantidos, e oferece tentar de novo. Sem resultados: oferece limpar os filtros. Sem permissão: diz a quem pedir acesso. |
| H10 | Vazio: explica que não há nada atribuído e aponta a fila do grupo. |

Gestalt: **continuidade** nas colunas alinhadas, que deixam correr o olho pela coluna de prazo; **similaridade** das etiquetas por tipo de dado; **proximidade** entre fichas de filtro e a tabela que elas afetam; **figura e fundo** na linha selecionada e na barra de lote.

### TELA-102 Kanban da equipe

| Heurística | Como a tela atende |
|---|---|
| H1 | Contagem por coluna e por raia. Limite de trabalho em andamento com número, ícone e texto. No arrasto, as colunas dizem se aceitam o cartão. Faixa quando o tempo real cai. |
| H2 | Colunas com nomes de trabalho (Novo ou aberto, Em atendimento, Em espera, Concluído), não com códigos de estado. |
| H3 | `Esc` cancela o arrasto e devolve o cartão. Diálogo de motivo pode ser cancelado. |
| H4 | O cartão tem a mesma ordem de informação em todos os quadros. Mesmo relógio de SLA da fila. |
| H5 | Colunas sem transição válida ficam desabilitadas ao pegar o cartão (RN-708). O limite de trabalho avisa antes de a coluna encher. |
| H6 | O cartão traz tipo, número, prioridade, título, prazo, tarefas abertas e responsável. A linha de dicas mostra as teclas do arrasto. |
| H7 | Arrastar com o mouse, mover pelo teclado ou usar `Mover para`: três caminhos para a mesma ação. Raias recolhem. |
| H8 | O cartão não mostra trecho de nota nem campos secundários. Raia vazia ocupa pouco espaço. |
| H9 | Se o servidor recusa o movimento, o cartão volta e um aviso diz o motivo (por exemplo, registro alterado por outra pessoa). |
| H10 | Quadro vazio explica o que entra ali e oferece ir para a fila. |

Diálogo do coordenador (3B-4a, P-049): H2 e H6 nos rótulos de coluna iguais aos do quadro e no total de hoje embaixo de cada limite; H5 na faixa de valores escrita antes do campo (1 a 999, vazio é sem limite) e na coluna terminal sem campo; H1 e H10 na frase que diz quem é afetado (todo o grupo, não as visões pessoais) e que a mudança fica na auditoria; H3 em Cancelar, Esc e no botão de fechar.

Gestalt: **região comum** das colunas e das raias; **proximidade** dos cartões de uma mesma célula; **similaridade** dos cartões, quebrada de propósito no cartão em arrasto e no cartão bloqueado; **destino comum** durante o arrasto, quando cartão e sombra andam juntos.

### TELA-103 Kanban por tipo

| Heurística | Como a tela atende |
|---|---|
| H1 | As colunas são os estados reais do incidente: a posição do cartão é o estado. |
| H2 | Nomes de estado iguais aos da etiqueta do registro. |
| H3 | Trocar de visão pelas opções Por equipe, Por tipo e Por pai. |
| H4 | Mesmo cartão e mesmas regras da TELA-102. |
| H5 | Resolvido e Fechado só aceitam o que o fluxo permite. |
| H6 | O nome da visão e o tipo ficam no título. |
| H7 | Visões salvas por tipo para quem só cuida de incidentes. |
| H8 | Sem raias quando a visão não pede. |
| H9 | Mesmo retorno de erro da TELA-102. |
| H10 | A linha de dicas de teclado se repete. |

Gestalt: **continuidade** da esquerda para a direita acompanha o ciclo de vida; **região comum** por coluna; em 1280, o corte da última coluna na borda indica que há mais conteúdo (**fechamento**).

### TELA-104 Kanban do pai

| Heurística | Como a tela atende |
|---|---|
| H1 | O resumo do pai fica no topo, com estado e janela. A coluna Pendente mostra o que ainda não pode começar. |
| H2 | `Etapa 4. Aguarda a CTASK0000980.` diz o motivo do bloqueio como uma pessoa diria. |
| H3 | `Abrir a mudança` volta para o registro pai. |
| H4 | Mesmo quadro, mesmo cartão. |
| H5 | Cartão pendente não pode ser pego nem movido (RN-703). |
| H6 | Não é preciso lembrar a ordem das tarefas: a dependência está escrita no cartão. |
| H7 | Quem coordena a mudança acompanha as seis tarefas em uma tela. |
| H8 | Sem relógio de SLA onde não há SLA: a janela planejada ocupa o lugar. |
| H9 | Tentativa de mover tarefa bloqueada é respondida com o motivo. |
| H10 | O texto do cartão bloqueado serve de explicação no próprio lugar. |

Gestalt: **similaridade** quebrada no cartão bloqueado (cadeado, tracejado) o separa do resto; **proximidade** entre o resumo do pai e o quadro mostra que o quadro pertence àquele registro.

### TELA-105 Detalhe do RITM

| Heurística | Como a tela atende |
|---|---|
| H1 | Estado, prioridade e SLA no cabeçalho. A aba Tarefas mostra em que etapa o pedido está. |
| H2 | As variáveis do pedido aparecem com as perguntas do formulário, como o solicitante respondeu. |
| H3 | Edição por seção, com cancelar. |
| H4 | Estrutura comum dos detalhes. |
| H5 | A aprovação pendente aparece antes de qualquer ação de entrega. |
| H6 | Solicitante e beneficiário ficam no resumo, visíveis em todas as abas. |
| H7 | Abrir a tarefa direto da lista. |
| H8 | Campos em leitura, sem caixas de formulário até a pessoa pedir para editar. |
| H9 | Mesmo padrão de erro ao salvar da TELA-106. |
| H10 | A aba Aprovações explica o nível e quem decide. |

Gestalt: **região comum** por seção; **alinhamento** dos pares rótulo e valor em grade; **proximidade** do rótulo com o seu valor, maior que a distância entre pares.

### TELA-106 Detalhe do incidente

| Heurística | Como a tela atende |
|---|---|
| H1 | SLA no cabeçalho e no resumo, com o tempo que falta. A linha do tempo mostra tudo o que houve, em ordem. O editor diz, antes de a pessoa escrever, quem vai ler. |
| H2 | `Resposta ao solicitante` e `Nota privada` no lugar de termos técnicos. O botão diz `Enviar resposta para Carla Mendes e 1 pessoa em cópia`. |
| H3 | O destino da nota pode ser trocado antes de enviar, com o rascunho guardado. A escolha nunca muda sozinha. |
| H4 | Nota pública e nota privada usam os mesmos sinais na linha do tempo e no editor. |
| H5 | É o ponto mais sensível da área: evitar que nota interna chegue ao solicitante. Cinco sinais diferenciam os dois destinos (rótulo, ícone, faixa, borda e fundo), o editor abre em nota privada (RN-350) e o botão nomeia o destinatário (RN-352). |
| H6 | O resumo ao lado mantém solicitante, grupo, responsável, serviço e SLA à vista em qualquer aba. Contadores nas abas. |
| H7 | `Ctrl` + `Enter` envia. Atalhos de nota pública e de nota privada (RN-773). |
| H8 | Eventos automáticos são linhas discretas; as notas têm o peso visual. Uma ação principal no cabeçalho. |
| H9 | Erro ao salvar: a faixa diz quem alterou o registro, que a nota não foi salva e que o texto continua no editor, e oferece tentar de novo. Sem permissão: diz a quem pedir acesso e dá o caminho de volta. |
| H10 | O aviso do editor explica a diferença entre os dois destinos no próprio lugar. Artigo sugerido (KB0000150) aparece ligado ao registro. |

Gestalt: **similaridade** separa as duas famílias de nota; **região comum** do editor privado, com fundo e borda próprios, o destaca como outro território; **continuidade** da linha vertical da linha do tempo; **proximidade** entre o aviso de destinatário e o botão de envio; **figura e fundo** entre a coluna de conteúdo e o painel de resumo.

### TELA-107 Detalhe do problema

| Heurística | Como a tela atende |
|---|---|
| H1 | Estado `Causa identificada` e a contagem de incidentes ligados. |
| H2 | Seções com os nomes do trabalho: Causa raiz, Solução de contorno, Erro conhecido. |
| H3 | Vínculos podem ser desfeitos um a um. |
| H4 | Estrutura comum dos detalhes. |
| H5 | Resolver o problema propõe, e não impõe, resolver os incidentes ligados (RF-117). |
| H6 | Os vínculos mostram número, título, relação e estado, sem obrigar a abrir cada um. |
| H7 | Da aba Vínculos se chega à mudança que resolve e aos incidentes. |
| H8 | Vínculos agrupados por relação, com título e contagem. |
| H9 | Padrão de erro da TELA-106. |
| H10 | A ligação com o artigo de erro conhecido fica visível. |

Gestalt: **proximidade e região comum** agrupam os vínculos por relação (incidentes, causa, correção); **similaridade** das linhas de vínculo.

### TELA-108 Detalhe da mudança

| Heurística | Como a tela atende |
|---|---|
| H1 | O conflito com a CHG0000409 aparece no resumo e na seção própria. Janela, risco, aprovação e andamento das tarefas no resumo. |
| H2 | Janela escrita com dia e hora. `Horário de Brasília` ao lado do título da seção. |
| H3 | `Reagendar` ao lado do aviso; `Cancelar mudança` separado e com ícone. |
| H4 | Mesmo sinal de conflito do calendário (TELA-110). |
| H5 | O conflito é mostrado antes de `Iniciar implementação`. O plano de retorno fica na mesma aba que o de implementação. |
| H6 | O aviso de conflito nomeia a outra mudança, a data e o tempo de sobreposição. |
| H7 | `Ver no calendário` leva à semana da janela. |
| H8 | Quatro seções na aba Detalhes, na ordem em que o comitê lê: janela, conflitos, risco, planos. |
| H9 | O aviso diz o que conflita e oferece a saída. |
| H10 | A aba SLA explica por que a mudança não tem SLA e o que é medido no lugar. |

Gestalt: **similaridade** do aviso de conflito entre resumo, seção e calendário cria reconhecimento; **região comum** do aviso tracejado; **proximidade** entre o aviso e a ação de reagendar.

### TELA-109 Detalhe da tarefa

| Heurística | Como a tela atende |
|---|---|
| H1 | SLA da tarefa no cabeçalho. O cartão do pai mostra o estado do pedido. A lista de irmãs mostra em que etapa o conjunto está. |
| H2 | `Só o resumo` diz com clareza o limite do que a pessoa vê. |
| H3 | Link para o RITM pai. |
| H4 | Estrutura comum dos detalhes. |
| H5 | A tarefa só aceita nota privada (RN-368): não há como responder ao solicitante por engano daqui. O editor aponta `Responder ao solicitante no RITM0001311`. |
| H6 | O pai e as variáveis necessárias estão na tela: não é preciso abrir o RITM para trabalhar (P-031). |
| H7 | Encerrar com resultado em um passo. |
| H8 | Das irmãs, só etapa, número, título, grupo e estado. |
| H9 | Padrão de erro da TELA-106. |
| H10 | O texto sobre nota privada explica a regra no lugar. |

Gestalt: **região comum** do cartão do pai o separa dos campos da tarefa; **similaridade** quebrada nas linhas de resumo (sem link, com ícone) mostra o limite de acesso.

### TELA-110 Calendário de mudanças

| Heurística | Como a tela atende |
|---|---|
| H1 | A faixa do topo conta os conflitos da semana e diz quais são. O subtítulo traz a semana e os totais. |
| H2 | Semana de domingo a sábado, com dia e data, como a agenda que a pessoa já usa. |
| H3 | `Hoje`, semana anterior e próxima. `Manter as duas e registrar o motivo` é uma saída permitida, não só reagendar. |
| H4 | Mesmos sinais de conflito e de congelamento do detalhe da mudança. |
| H5 | O conflito é detectado e mostrado antes da implementação (RF-138). A janela de congelamento marca o período em que mudança normal pede exceção (RF-139). |
| H6 | O evento em conflito diz com qual mudança conflita. A legenda fica sempre visível. |
| H7 | A comparação lado a lado decide o conflito sem abrir dois registros. |
| H8 | Dias sem mudança ficam vazios. Só conflito e congelamento usam cor de alerta. |
| H9 | A faixa leva ao conflito com `Ver o conflito`. |
| H10 | A legenda explica os três sinais: borda contínua, alerta com tracejado, cadeado com tracejado. |

Gestalt: **região comum** das colunas de dia; **proximidade** dos dois eventos em conflito na mesma coluna; **similaridade** quebrada pelo tracejado e pelo ícone, que funcionam sem cor; **alinhamento** do painel de comparação em duas metades iguais, que convida a comparar campo a campo.

### TELA-111 Central de aprovações

| Heurística | Como a tela atende |
|---|---|
| H1 | Contagem de pendentes e prazo de expiração em cada item. Decisão tomada aparece com etiqueta de ícone e texto. |
| H2 | `Aprovar` e `Rejeitar`, com o nome de quem pediu e o que pediu. |
| H3 | Rejeitar abre um diálogo que pode ser cancelado. |
| H4 | Mesmo `ItemAprovacao` da aba Aprovações dos detalhes e do portal. |
| H5 | Rejeitar exige justificativa. Os dois botões têm peso e posição diferentes. |
| H6 | Cada item traz quem pediu, o nível, o risco e o que o pedido resolve: decide-se sem abrir o registro. |
| H7 | `J`, `K`, `A` e `R` para quem decide muitas aprovações. O foco segue para o próximo pendente. |
| H8 | Só as pendências de quem está logado. |
| H9 | Se a aprovação já foi decidida por outra pessoa ou expirou, o item diz isso no lugar dos botões (especificação). |
| H10 | Vazio: diz que não há nada esperando e onde ver as já decididas. O bloco de delegação explica quando delegar. |

Gestalt: **similaridade** dos itens; **proximidade** entre o item e as suas ações; **região comum** de cada item e do bloco de delegação.

### TELA-112 Criação rápida de incidente

| Heurística | Como a tela atende |
|---|---|
| H1 | A prioridade calculada e o SLA que vai valer aparecem enquanto a pessoa preenche. |
| H2 | Opções de impacto com exemplo (`Médio: um time ou setor`). |
| H3 | `Esc` e `Cancelar` fecham. `Criar e abrir` ou só `Criar incidente`. |
| H4 | Campos, rótulos e erros no padrão dos formulários da biblioteca. |
| H5 | Prioridade não é campo livre: vem da matriz impacto x urgência (RF-220). Obrigatórios marcados por extenso no rótulo. |
| H6 | A matriz 3 x 3 fica ao lado do resultado, com a célula destacada: não é preciso lembrar a regra. |
| H7 | Abre com `N`, cria com `Ctrl` + `Enter`, tem cinco campos obrigatórios. O resto fica atrás de um link. |
| H8 | Poucos campos. Descrição, serviço e responsável só aparecem a pedido. |
| H9 | Erro de validação: a faixa lista o que falta, leva ao primeiro campo, cada campo diz como corrigir, e o rodapé confirma que nada foi criado nem perdido. |
| H10 | A frase sob a prioridade explica a conta. Texto de ajuda sob os campos. |

Gestalt: **região comum** do bloco de prioridade calculada, com fundo rebaixado, separa o que é resultado do que é entrada; **proximidade** entre impacto, urgência e o resultado logo abaixo; **figura e fundo** da célula destacada na matriz; **véu** sobre a tela de origem reforça a figura do diálogo.

### TELA-113 Busca global

| Heurística | Como a tela atende |
|---|---|
| H1 | Contagem por tipo nas abas. O item ativo é destacado e mostra a tecla `Enter`. |
| H2 | Grupos Registros, Artigos e Pessoas. Cada resultado diz o tipo por extenso. |
| H3 | `Esc` fecha e devolve o foco. `Limpar a busca` no estado sem resultados. |
| H4 | Mesmas etiquetas de estado. Padrão de paleta de comandos, comum em ferramentas de trabalho. |
| H5 | A busca só traz o que a pessoa pode ver, e diz isso (RF-421). |
| H6 | Número, título, tipo, grupo e estado em cada linha. |
| H7 | `Ctrl` + `K` de qualquer tela. Digitar o número leva direto ao registro (RF-422). |
| H8 | Duas linhas por resultado e nada mais. |
| H9 | Sem resultados: repete o termo, sugere conferir a grafia ou usar menos palavras e lembra o atalho do número. |
| H10 | O rodapé mostra as teclas e a dica do número. |

Gestalt: **proximidade e título de grupo** separam os tipos de resultado; **similaridade** das linhas; **alinhamento** da coluna de números em fonte mono facilita a leitura de cima para baixo; **figura e fundo** do item ativo.

### TELA-114 Painel de notificações

| Heurística | Como a tela atende |
|---|---|
| H1 | Contador no sino e `3 não lidas` no título. Não lida tem fundo, negrito, ponto e a palavra `Nova`. |
| H2 | Frases completas: `Carla Mendes respondeu no INC0004512`. Tempo relativo para o recente e data para o antigo. |
| H3 | `Marcar todas como lidas`. Fecha com `Esc` ou ao sair. |
| H4 | Mesmo padrão do feed do portal (ponto e palavra para o item novo). |
| H5 | Trecho de nota privada só aparece para quem pode ler (RN-356). |
| H6 | O título da notificação traz o número do registro, e o resumo traz o motivo. |
| H7 | O item inteiro é o link. Preferências a um clique. |
| H8 | As mais recentes primeiro, com limite declarado no rodapé. |
| H9 | Se a lista não carrega, o painel diz isso e oferece tentar de novo, sem fechar. |
| H10 | Vazio: explica que tipos de aviso aparecem ali. |

Gestalt: **similaridade** separa lidas de não lidas; **proximidade** de título, resumo e hora em cada item; **região comum** do painel ancorado no sino mostra a origem; **continuidade** da lista vertical.

### TELA-115 Confirmar assumir incidente

| Heurística | Como a tela atende |
|---|---|
| H1 | O resumo mostra estado, prioridade e SLA atuais; depois de assumir, a página confirma com o nome de quem assumiu. Desde a 3B-4d o exemplo é o INC0004527 (P2, aberto hoje às 13:58, "Ninguém ainda" como responsável, no prazo, vence na segunda, 07/12, às 11:58), para não contradizer o INC0004512, que já tem responsável nas outras telas (P-057). |
| H2 | Verbo do dia a dia: `Assumir`, `Abrir sem assumir`, `Abrir o incidente`. |
| H3 | Nada acontece ao abrir o link; `Cancelar` volta sem alterar o registro. |
| H4 | Mesmo resumo e etiquetas do detalhe do incidente. |
| H5 | A confirmação explícita evita que uma pré-visualização de link no chat assuma o registro. |
| H6 | Número e título juntos; não é preciso lembrar o que o cartão do Teams dizia. |
| H7 | Um clique depois do link do chat. |
| H8 | Só o resumo e uma ação. |
| H9 | Sem permissão explica o motivo (`Você não faz parte do grupo Service Desk N1 e não pode assumir este incidente. Nada mudou.`) e oferece `Ver minha fila`. |
| H10 | O texto curto acima do botão diz o que acontece ao assumir. |

### TELA-116 Registrar problema

| Heurística | Como a tela atende |
|---|---|
| H1 | A prioridade calculada aparece ao lado de impacto e urgência assim que os dois são escolhidos. |
| H2 | Rótulos da gestão de problemas em português: causa provável, contorno, serviço afetado. |
| H3 | `Cancelar` volta à origem sem criar nada; os incidentes trazidos aparecem em `Incidentes vinculados` antes de confirmar. |
| H4 | Mesmo formulário e mesma matriz da criação de incidente. |
| H5 | Campos obrigatórios marcados; serviço e categoria são listas fechadas. |
| H6 | Os incidentes de origem ficam visíveis durante todo o preenchimento. |
| H7 | Vindo da fila, título e serviço chegam preenchidos. |
| H8 | Campos opcionais agrupados no fim. |
| H9 | Resumo de erros no topo com link para cada campo, e o erro junto do campo. |
| H10 | Ajuda curta sob impacto e urgência. |

### TELA-117 Registrar mudança

| Heurística | Como a tela atende |
|---|---|
| H1 | O tipo escolhido fica marcado no topo e muda o formulário na hora. |
| H2 | Normal, Padrão e Emergencial, como o processo chama. |
| H3 | Trocar o tipo preserva os campos comuns. |
| H4 | Mesma estrutura de seções da TELA-108. |
| H5 | Campos do modelo travados com cadeado; o conflito de janela aparece antes do envio; a emergencial exige vínculo ou justificativa. |
| H6 | O modelo escolhido continua visível com o que ele define. |
| H7 | Mudança padrão nasce do modelo, sem redigitar. |
| H8 | A faixa de alerta só aparece na emergencial. |
| H9 | Erro de janela diz o que conflita e como resolver. |
| H10 | Ajuda curta sob cada tipo explica quando usar. |

### TELA-118 Pedido em nome de outra pessoa

| Heurística | Como a tela atende |
|---|---|
| H1 | O solicitante escolhido fica fixo no topo, com nome e departamento. |
| H2 | `Pedido em nome de outra pessoa` e `Aberto por`, termos do atendimento. |
| H3 | Trocar o solicitante limpa só o que depende dele, com aviso. |
| H4 | O formulário do item é o mesmo do portal (TELA-014). |
| H5 | Itens fora do público da pessoa ficam indisponíveis antes do preenchimento. |
| H6 | O nome do solicitante acompanha o botão de envio. |
| H7 | Busca de pessoas e itens por digitação. |
| H8 | Um passo por vez: pessoa, item, formulário. |
| H9 | Item não permitido explica o motivo e sugere outro caminho. |
| H10 | A confirmação diz que o solicitante recebe o aviso. |

### TELA-119 Ajustar prioridade

| Heurística | Como a tela atende |
|---|---|
| H1 | Calculada e nova lado a lado; depois do ajuste, o resumo marca `P1, ajustada por Juliana Prado`. |
| H2 | Prioridade, impacto e urgência como na matriz. |
| H3 | `Voltar à calculada` desfaz o ajuste a qualquer momento. |
| H4 | Mesma etiqueta de prioridade do restante do atendimento. |
| H5 | Motivo obrigatório; o aviso diz que o SLA será recalculado. |
| H6 | A matriz aparece no diálogo, sem pedir que a pessoa lembre dela. |
| H7 | Um diálogo curto, aberto pelo resumo. |
| H8 | Só os campos do ajuste. |
| H9 | O erro mantém o motivo digitado. |
| H10 | O texto explica quando ajustar. |

### TELA-120 Escalar

| Heurística | Como a tela atende |
|---|---|
| H1 | Depois de escalar, o selo `Escalado` fica no cabeçalho. |
| H2 | Hierárquico e funcional, com uma frase de explicação em cada. |
| H3 | `Cancelar` fecha sem efeito; o diálogo fecha com `Esc`. |
| H4 | Mesmo padrão de diálogo de motivo das outras ações. |
| H5 | O funcional pede o grupo de destino; o motivo é obrigatório. |
| H6 | A opção escolhida mostra quem será avisado. |
| H7 | Grupo de destino sugerido pelo nível seguinte. |
| H8 | Duas opções e o motivo, nada mais. |
| H9 | Erro de campo junto do campo. |
| H10 | Ajuda sob cada opção. |

### TELA-121 Cancelar incidente

| Heurística | Como a tela atende |
|---|---|
| H1 | O cabeçalho passa a `Cancelado` e a linha do tempo registra o motivo. |
| H2 | `Cancelar incidente` e `Voltar`, sem ambiguidade com fechar o diálogo. |
| H3 | O botão secundário mantém o incidente; nada muda sem confirmação. |
| H4 | Tipo perigo como nas outras ações destrutivas. |
| H5 | Motivo obrigatório e aviso de que o solicitante recebe o motivo. |
| H6 | O número e o título estão no título do diálogo. |
| H7 | Motivos frequentes em lista. |
| H8 | Só o motivo. |
| H9 | O erro diz que nada foi alterado e mantém o texto. |
| H10 | O texto explica a diferença entre cancelar e resolver. |

### TELA-122 Criar problema a partir de incidentes

| Heurística | Como a tela atende |
|---|---|
| H1 | A barra de lote diz quantos incidentes estão selecionados. |
| H2 | `Criar problema`, como o processo chama. |
| H3 | `Limpar seleção` desfaz a seleção. |
| H4 | Mesma barra de ações em lote da TELA-101. |
| H5 | A ação só aparece com incidentes selecionados. |
| H6 | O aviso de sucesso traz o número do problema. |
| H7 | Ação em lote e atalho no detalhe. |
| H8 | A ação fica no menu de ações secundárias do detalhe, sem disputar com a principal. |
| H9 | Se a criação falha, a seleção é preservada. |
| H10 | O menu descreve cada ação. |

### TELA-123 Nova tarefa avulsa

| Heurística | Como a tela atende |
|---|---|
| H1 | A tarefa aparece na lista na posição escolhida. |
| H2 | Grupo, responsável e posição, termos da aba Tarefas. |
| H3 | `Cancelar` e `Esc` fecham sem criar. |
| H4 | Mesmo diálogo usado nas outras abas Tarefas. |
| H5 | O texto diz que a tarefa não altera o modelo. |
| H6 | A lista de tarefas atuais aparece na escolha da posição. |
| H7 | Responsável opcional. |
| H8 | Só os campos necessários. |
| H9 | Erro junto do campo. |
| H10 | Ajuda sob a posição. |

### TELA-124 Nota: menção, edição, exclusão e incidente pai

| Heurística | Como a tela atende |
|---|---|
| H1 | A marca `editada` e o texto `Nota excluída` mantêm a linha do tempo honesta. |
| H2 | `@` para mencionar, como nos chats. |
| H3 | A edição tem `Cancelar`; excluir pede confirmação. |
| H4 | O editor é o mesmo componente do detalhe. |
| H5 | Pessoas sem acesso aparecem desabilitadas, com o motivo; o botão do pai diz quantos filhos recebem. |
| H6 | A sugestão mostra nome, grupo e avatar. |
| H7 | Navegação da lista de menções por setas e `Enter`. |
| H8 | Ações da nota em menu, só na própria nota. |
| H9 | Aviso de que o solicitante não vê o artigo interno, antes do envio. |
| H10 | Texto curto sob a opção dos filhos. |

### TELA-125 Incidente causado por mudança

| Heurística | Como a tela atende |
|---|---|
| H1 | A sugestão aparece logo ao escolher o serviço. |
| H2 | `Mudança recente neste serviço` e `Causado por CHG0000412`. |
| H3 | Nada é marcado sem o clique em `Marcar como causa`; a sugestão não impede `Criar incidente`. |
| H4 | Mesma faixa de aviso e mesma aba Vínculos. |
| H5 | A sugestão não marca nada sozinha. |
| H6 | Número, título e janela da mudança visíveis na sugestão. |
| H7 | Marcar como causa num clique. |
| H8 | A faixa só aparece quando há mudança recente no serviço. |
| H9 | Se a ligação falha, o incidente é registrado assim mesmo e o aviso diz isso. |
| H10 | A contagem de incidentes causados fica na aba da mudança. |

### TELA-126 Base de conhecimento interna

| Heurística | Como a tela atende |
|---|---|
| H1 | Contagem de artigos e filtros ativos em fichas. |
| H2 | Rascunho, publicado e arquivado; público interno ou portal. |
| H3 | As abas de filtro voltam a `Todos` com um clique; a busca sem resultados diz como seguir. |
| H4 | Mesma tabela das filas. |
| H5 | O selo de erro conhecido evita publicar contorno como solução definitiva. |
| H6 | Estado e público na linha. |
| H7 | Busca por número ou palavra. |
| H8 | Colunas essenciais. |
| H9 | Sem resultados sugere limpar filtros ou escrever artigo. |
| H10 | O estado vazio explica para que serve a base. |

### TELA-127 Escrever artigo

| Heurística | Como a tela atende |
|---|---|
| H1 | Estado do rascunho e hora do último salvamento visíveis. |
| H2 | Público interno e portal, sem jargão. |
| H3 | Rascunho salvo; `Cancelar` não apaga o rascunho. |
| H4 | Mesmo formulário de edição em toda a base. |
| H5 | Erro conhecido exige problema ligado. |
| H6 | O público escolhido aparece ao lado do botão de publicar. |
| H7 | Salvar como rascunho e publicar no mesmo lugar. |
| H8 | Campos opcionais recolhidos. |
| H9 | Erro junto do campo do problema. |
| H10 | Ajuda sob o público. |

### TELA-128 Artigo interno

| Heurística | Como a tela atende |
|---|---|
| H1 | Estado, versão e data de atualização no cabeçalho. |
| H2 | `Usado na resolução`, `Restaurar versão 3`. |
| H3 | Restaurar cria versão nova; arquivar pode ser desfeito. |
| H4 | Abas e cabeçalho no padrão dos detalhes. |
| H5 | Arquivar pede confirmação e avisa onde o artigo deixa de aparecer. |
| H6 | A comparação mostra as duas versões lado a lado. |
| H7 | Duplicar para começar um artigo parecido. |
| H8 | Ações secundárias no menu (Duplicar como rascunho, Ver no portal, Arquivar). |
| H9 | A faixa do problema fechado diz o que revisar. |
| H10 | O diálogo de vincular explica `Usado na resolução`. |

### TELA-129 Configuração de mudanças (3B-4d)

| Heurística | Como a tela atende |
|---|---|
| H1 | Situação e data da pré-aprovação em cada linha. |
| H2 | `Pré-aprovado em`, `Janela máxima`, `Mudança padrão`, termos do processo de mudanças. |
| H3 | `Voltar` fecha o diálogo sem salvar; Suspenso tira o modelo da escolha sem apagar. |
| H4 | Tabela no padrão das listas; diálogo no padrão dos formulários. |
| H5 | O texto do topo diz, antes da ação, que ativar é pré-aprovar. |
| H6 | Grupo, serviço, situação e janela à vista na lista. |
| H7 | Coluna `Usos` ajuda a decidir o que suspender. |
| H8 | Planos e tarefas ficam no diálogo, não na lista. |
| H9 | Sem permissão diz quem configura e oferece `Registrar mudança`. |
| H10 | O diálogo explica cada situação e que alterar não muda as mudanças já criadas. |

### TELA-130 Cancelar pedido pelo agente (3B-4d)

| Heurística | Como a tela atende |
|---|---|
| H1 | O diálogo diz o que acontece com cada item (tarefas e aprovações canceladas). |
| H2 | Título em pergunta: `Cancelar o pedido REQ0001024?`. |
| H3 | `Voltar` sem efeito; foco inicial no motivo. |
| H4 | Mesmo formato dos outros diálogos de cancelamento (TELA-121, TELA-038). |
| H5 | Diz que os 2 itens de outros grupos continuam. |
| H6 | Itens listados no próprio diálogo, com número, situação e beneficiário. |
| H7 | O botão traz a contagem: `Cancelar 3 itens`. |
| H8 | Só itens, motivo e efeito no SLA. |
| H9 | Motivo vazio mostra o erro no campo, com ícone e texto. |
| H10 | O texto diz que o motivo vai ao solicitante e ao beneficiário. |

### TELA-131 Erro conhecido sugerido (3B-4d)

| Heurística | Como a tela atende |
|---|---|
| H1 | Selo no cabeçalho e faixa com o artigo sugerido. |
| H2 | `Erro conhecido` e `Solução de contorno`, termos da base de conhecimento. |
| H3 | Vincular pode ser desfeito na aba Vínculos. |
| H4 | Mesmo selo da lista de artigos (TELA-126). |
| H5 | A sugestão vem só de artigo ligado a problema com o mesmo sintoma. |
| H6 | Número, título, problema e contorno à vista, sem busca. |
| H7 | `Ver e vincular` direto da faixa. |
| H8 | Uma faixa só, abaixo do cabeçalho. |
| H9 | Não se aplica: não há erro nesta tela. |
| H10 | Vinculado, a faixa diz o que foi enviado ao solicitante. |

### TELA-132 Diálogos de motivo (3B-4d)

| Heurística | Como a tela atende |
|---|---|
| H1 | Cada motivo de espera diz se pausa o SLA; a faixa diz quanto tempo resta. |
| H2 | Motivos na língua da equipe (`Aguardando usuário`, `Aguardando fornecedor`). |
| H3 | `Voltar` fecha sem efeito; nada é gravado antes de confirmar. |
| H4 | Os três diálogos têm a mesma estrutura e a mesma largura (560). |
| H5 | Tarefa aberta bloqueia a resolução antes do envio, com o número da tarefa e o atalho para ela. |
| H6 | Opções de motivo à vista, sem lista suspensa. |
| H7 | `Outro` abre o texto livre só quando escolhido; a pergunta ao solicitante é opcional. |
| H8 | Só motivo e texto; o resto do registro fica atrás do véu. |
| H9 | Erro no campo: motivo curto diz o mínimo de 10 caracteres; solução pede 20. |
| H10 | O texto diz quem recebe o motivo e o que acontece depois. |

## 3. Princípios de Gestalt, em resumo

| Princípio | Uso na área de atendimento |
|---|---|
| Proximidade | Rótulo junto do valor; ação junto do aviso que a motiva; fichas de filtro junto da tabela. Os espaços usam a escala de 8 px: 4 e 8 dentro do grupo, 16 e 24 entre grupos. |
| Similaridade | Etiquetas de estado, prioridade e SLA iguais em todas as telas. Quebras de similaridade são usadas só para sinalizar exceção: nota privada, cartão bloqueado, conflito, não lida. |
| Região comum | Cartões de seção, colunas e raias do quadro, painel de resumo, bloco de prioridade calculada. |
| Continuidade | Linha do tempo vertical, colunas de tabela alinhadas, ciclo de vida da esquerda para a direita nos quadros. |
| Figura e fundo | Painéis sobrepostos com elevação e véu; linha selecionada; cartão em arrasto. |
| Fechamento | Coluna ou aba cortada na borda indica que há mais conteúdo na rolagem horizontal. |
| Destino comum | Cartão e sombra de destino andam juntos no arrasto. |
| Hierarquia | Um título de página, uma ação principal, textos de apoio em tom secundário. |

## 4. Tensões e limites

1. H4: o rótulo `Nota pública` na linha do tempo e `Resposta ao solicitante` no editor nomeiam a mesma coisa de dois jeitos. Vem do componente da etapa 3A. Ver `telas-atendimento.md`, seção 6, item 1.
2. H7 contra H5: atalhos de uma tecla aceleram, mas podem disparar por engano. Por isso só valem fora de campos e podem ser desligados (RN-773).
3. H8 contra H6: o cartão do quadro carrega muita informação por exigência da RN-711. O título foi limitado a duas linhas e a observação a uma.
4. H1: o tempo real não tem como ser mostrado em quadro estático. O estado de tempo real interrompido foi desenhado; o de atualização normal é especificação.
5. As linhas que citam retorno de erro em telas sem quadro de erro próprio (por exemplo TELA-100, 102, 107, 114) descrevem a regra a seguir na implementação, com base nos estados desenhados nas TELA-101 e TELA-106.
6. Nenhuma das heurísticas foi validada com pessoas. A avaliação é de inspeção, feita pela designer sobre as capturas de tela.
