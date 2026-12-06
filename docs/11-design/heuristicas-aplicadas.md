# Heurísticas aplicadas nas telas

Este documento mostra como as telas do FeedSM atendem as dez heurísticas de Nielsen e quais princípios de Gestalt organizam cada composição. Cada etapa de telas tem a sua seção.

- Seção 1: acesso, portal do usuário e sistema (TELA-001 a TELA-036), etapa 3B-1, com as telas e os estados acrescentados na etapa 3B-3a.
- Seção 2: atendimento, a ser acrescentada pela etapa 3B-2.

- Seção 3: padrões de composição da página `04 Padrões`, etapa 3B-3a.

Os identificadores e os nós do Figma estão em `telas-portal-acesso-e-sistema.md` e em `padroes.md`.

## 1. Acesso, portal do usuário e sistema (etapa 3B-1)

### 1.1 As dez heurísticas, com as decisões que valem para todas as telas

| Nº | Heurística | Como foi aplicada | Onde ver |
|---|---|---|---|
| H1 | Visibilidade do estado do sistema | Todo registro mostra o estado em etiqueta com ícone e texto. Toda espera tem indicador com texto dizendo o que carrega. Botões mostram a ação em andamento (Enviando pedido). O anexo mostra Verificando até ser liberado. A confirmação de envio lista cada item criado e o que acontece agora. | TELA-015 enviando, TELA-016, TELA-017, TELA-018, TELA-035 |
| H2 | Correspondência com o mundo real | Linguagem de quem pede, não de quem atende: Minhas solicitações, Relatar um problema, Para quem é o acesso, Quanto isso atrapalha o seu trabalho. Prazos em dias úteis e datas no formato brasileiro. Siglas de processo (REQ, RITM, INC) aparecem só como número de referência, sempre ao lado de um título em palavras. | TELA-014, TELA-017, TELA-019 |
| H3 | Controle e liberdade do usuário | Carrinho permite editar, duplicar e remover antes de enviar. Item pode ser cancelado enquanto não começou. Modal de rejeição tem Voltar como botão padrão e fecha com Esc. Formulários têm Descartar ou Cancelar. Migalhas e voltar em todas as páginas internas. | TELA-015, TELA-018, TELA-022 rejeitar com motivo, TELA-024 |
| H4 | Consistência e padrões | Um cabeçalho, uma coluna lateral de 384 px e um mesmo cartão em todas as páginas do portal. Botão principal sempre à esquerda (ou em cima no celular). Estados vazios, de erro e de carregamento usam sempre os mesmos componentes. Os nomes dos estados são os mesmos do portal ao e-mail. | TELA-010 a TELA-025, TELA-030, TELA-035 |
| H5 | Prevenção de erros | Regras ditas antes de digitar (mínimo de 12 caracteres, limite de 25 MB e 10 arquivos, até 25 pessoas). Campos condicionais só aparecem quando fazem sentido. O carrinho avisa antes do envio quais itens dependem de aprovação e quantos itens serão criados. Artigos sugeridos evitam abrir um chamado desnecessário. O envio do carrinho é atômico: ou cria tudo ou não cria nada. | TELA-004, TELA-014, TELA-015, TELA-019 |
| H6 | Reconhecer em vez de lembrar | Categorias com ícone e nome, itens em destaque, artigos relacionados na página do item. O carrinho mostra o resumo das respostas de cada linha. O detalhe do pedido repete pessoa, prazo e aprovador em cada item. A busca mantém o termo digitado. | TELA-010, TELA-012, TELA-015, TELA-018 |
| H7 | Flexibilidade e eficiência de uso | Solicitar agora para quem quer um item só e Adicionar ao carrinho para quem quer vários. Um mesmo item para várias pessoas num único preenchimento. Tecla `/` para a busca, Ctrl + Enter para enviar mensagem. A pessoa escolhe a página inicial, o tema e a densidade. Aprovar e rejeitar direto na lista e no feed. | TELA-014, TELA-022, TELA-023, TELA-025 |
| H8 | Estética e design minimalista | Uma ação principal por tela. Texto secundário em tom mais baixo. Coluna de leitura de 720 px nos artigos e de 640 px na confirmação. Itens do pedido fechados por padrão, abrindo só o que a pessoa quer ver. Sem ilustrações decorativas. | TELA-016, TELA-018, TELA-021 |
| H9 | Ajudar a reconhecer, diagnosticar e corrigir erros | Mensagens dizem o que houve, o que fazer e dão exemplo (Informe o centro de custo, só com números. Exemplo: 4120.). Resumo no topo e mensagem no campo. No carrinho, a linha com problema é marcada e explica a correção. Páginas 403, 404 e 500 dizem a causa provável, o próximo passo e a referência para o suporte. | TELA-001 erro, TELA-014 erro, TELA-015 erro de envio, TELA-031 a TELA-033 |
| H10 | Ajuda e documentação | Base de conhecimento a um clique no cabeçalho. Artigos sugeridos ao relatar um problema e relacionados na página do item. Textos de ajuda abaixo dos campos. Cartão que explica o que entra no feed. Avaliação do artigo para melhorar a ajuda. | TELA-014, TELA-019, TELA-020, TELA-021, TELA-023 |

### 1.2 Tela a tela

Na tabela, cada célula traz a decisão mais importante da tela para aquele grupo de heurísticas. O que vale para todas (seção 1.1) não é repetido.

| Tela | Estado e linguagem (H1, H2) | Controle, consistência e prevenção (H3, H4, H5) | Reconhecimento, eficiência e minimalismo (H6, H7, H8) | Erros e ajuda (H9, H10) |
|---|---|---|---|---|
| TELA-001 Login | Título Entrar e instrução em uma frase; painel diz em qual portal a pessoa está. | Mesma estrutura em todas as telas de acesso. SSO só aparece quando ligado, sem botões mortos. | Enter envia. Três caminhos lado a lado: senha, Google e Microsoft. | Erro único que não revela qual campo falhou, com o que fazer em seguida. Link Esqueci minha senha ao lado da ação. |
| TELA-002 Verificação em duas etapas | Diz onde achar o código (aplicativo autenticador). | Voltar para o login sempre disponível. | Um campo só; teclado numérico no celular. | Erro explica que o código venceu e manda usar o atual. Código de recuperação como saída. |
| TELA-003 Recuperar acesso | Confirmação diz para onde foi o link e em quanto tempo chega. | Resposta igual para conta existente ou não. | Um campo e um botão. | Orienta a olhar o spam e quando pedir de novo. |
| TELA-004 Redefinir senha | Avisa que as outras sessões serão encerradas. | Regra dos 12 caracteres visível antes de digitar. | Sugestão prática: uma frase fácil de lembrar. | Erro no próprio campo diz o que corrigir. |
| TELA-005 Aceitar convite | Mostra quem convidou e para onde. E-mail travado com explicação. | Aceite da política em caixa explícita. | Só o necessário para entrar. | Convite vencido explica o motivo e a quem pedir outro. |
| TELA-006 Primeiro administrador | Diz que é a primeira conta administradora e que o link vale uma vez. | Verificação em duas etapas recomendada e já marcada, com o motivo. | Mesma forma do aceite comum. | Texto explica o risco de uma conta de administrador sem segundo fator. |
| TELA-007 Configurar segundo fator (3B-3a) | Diz por que a tela apareceu, que é feito uma vez e quanto tempo leva. Três passos numerados. | Sair e voltar para o login sempre disponível. Mesmo campo de código da TELA-002. A chave em texto é a saída para quem não consegue ler o código QR. | Tudo em uma tela, sem assistente de várias páginas; Copiar chave evita digitar 24 caracteres. | Código errado: mensagem no campo, sem perder o cadastro. Diz o que fazer se perder o celular (pedir à administração, RN-504). |
| TELA-008 Trocar senha (3B-3a) | No primeiro login, explica que a senha era provisória e que as outras páginas só abrem depois de salvar. | Mesmas regras e mesmo desenho da TELA-004. Avisa antes que as outras sessões serão encerradas. | Regra da senha visível antes de digitar; no primeiro login não pede a senha atual. | Erro no campo, dizendo o que falta. |
| TELA-010 Início do portal | Boas-vindas com o nome do portal; avisos em faixa. | Mesma grade de cartões do catálogo. | Categorias, destaques e artigos visíveis sem digitar; busca no centro. | Artigos na primeira página; Relatar um problema sempre à mão. |
| TELA-011 Visitante | Faixa diz que a pessoa está navegando sem entrar. | Navegar é livre; pedir leva ao login e volta ao mesmo ponto. | Mesmo conteúdo, sem os controles que exigem conta. | Chamada Entrar na própria faixa. |
| TELA-012 Busca | Total de resultados e termo no título. | Abas Tudo, Serviços e Artigos. | Tipo do resultado em texto; prazo ou data em cada linha. | Vazio sugere conferir a grafia e oferece relatar o problema; erro oferece tentar de novo. |
| TELA-013 Catálogo por categoria | Migalhas mostram onde a pessoa está. | Cartões iguais aos do início. | Prazo e aprovação visíveis antes de abrir o item. | Carregando mantém a forma da grade. |
| TELA-014 Item com formulário | Prazo previsto, aprovação e número de itens gerados à vista. Campo condicional diz por que apareceu. | Regra de obrigatoriedade no topo; limites antes do envio; dois botões com consequências claras. Com o carrinho no limite, Adicionar ao carrinho fica desabilitado e o motivo aparece ao lado, com o caminho para o carrinho (RN-070). | Uma pergunta por linha; resumo do serviço fixo ao lado; artigos relacionados. | Resumo dos erros no topo e correção com exemplo em cada campo. Visitante recebe chamada para entrar, não um formulário bloqueado.  |
| TELA-015 Carrinho | Resumo conta serviços, itens, pessoas e aprovações. Botão vira Enviando pedido. Linha indisponível tem etiqueta com texto e o resumo diz quantas serão enviadas (RN-075). | Editar, duplicar e remover por linha. Aviso sobre aprovação antes do envio. Envio atômico. | Pessoas com avatar e nome em cada linha; respostas resumidas. | Linha com erro marcada, com a causa (cadastro inativo) e duas saídas. Vazio leva ao catálogo. A linha indisponível diz o motivo e o que acontece com as outras; o aviso de limite diz o que fazer: enviar este pedido e começar outro. |
| TELA-016 Confirmação | Número do pedido, cópia por e-mail, estado de cada item e próximos passos. Cada item traz o seu próximo passo, com o nome de quem aprova ou do grupo que atende (RN-082). | Duas saídas: acompanhar ou voltar ao início. | Lista curta, coluna estreita. | Diz onde acompanhar (Minhas solicitações e feed).  |
| TELA-017 Minhas solicitações | Estado, prazo e última mensagem pública em cada cartão; desde a 3B-4d o prazo começa pelo estado do SLA em texto ("No prazo.", RF-228). | Abas com contagem; mesmo cartão para pedido e problema. | Não é preciso abrir o registro para saber a novidade. | Vazio explica o que aparecerá ali; erro garante que os pedidos continuam salvos. |
| TELA-018 Detalhe da REQ | Estado do pedido e de cada item; quem precisa aprovar e desde quando; andamento com data e hora. | Cancelar item ou pedir cancelamento conforme o estado. Itens abrem e fecham. Item concluído oferece Informar que não foi atendido só dentro do prazo, com a data limite escrita; fora do prazo a ação vira Fazer novo pedido, em vez de um botão desabilitado sem explicação. | Tudo do item num cartão: pessoa, prazo, aprovador, conversa. Resumo explica a regra do estado do pedido. | Editor diz quem vai receber a mensagem. Nota privada nunca aparece. A reabertura acontece no próprio item, com mensagem opcional e a opção de desistir; o texto diz para onde o item volta. |
| TELA-019 Relatar um problema | Pergunta O que está acontecendo? e impacto em linguagem comum. | Sugestões antes do envio evitam chamado desnecessário; Cancelar disponível. | Quatro campos; serviço afetado é opcional. | Erros com exemplo do que escrever; artigos sugeridos no momento certo. |
| TELA-020 Base de conhecimento | Total de artigos e data de atualização de cada um. | Mesma busca e paginação das outras listas. | Assunto, data e tempo de leitura na linha. | Sem resultados leva a relatar o problema. |
| TELA-021 Artigo | Autor, data e tempo de leitura no topo. | Passos numerados; aviso de bloqueio antes que aconteça. | Coluna de leitura estreita; ações de ajuda ao lado. | Seção Se não funcionar, avaliação do artigo e atalho para relatar o problema. |
| TELA-022 Aprovações | Prazo de expiração e o que está sendo pedido, para quem e por quem. | Rejeitar pede motivo em modal com Voltar como padrão; texto diz o que acontece com os outros itens. | Decisão na própria lista, sem abrir o registro. | Motivo é obrigatório e a ajuda diz quem vai ler. Vazio explica quando haverá itens. |
| TELA-023 Feed | Itens por dia, com Novo em texto; tempo relativo em cada item. | Filtros em abas iguais às do resto do portal; marcar tudo como lido. | Aprovar e rejeitar no próprio item; ícone por tipo de evento. Marcar tudo como lido aparece também em 360. | Cartão explica o que entra no feed e que notas internas nunca entram.  |
| TELA-024 Meu perfil | Dados que vêm do cadastro dizem a origem; desde a 3B-4d as cinco abas (seleção `Seção do perfil` em 360) mostram onde a pessoa está. | Campos de leitura não parecem editáveis; Descartar ao lado de Salvar. | Só três campos editáveis. | Erro do telefone com exemplo de formato. |
| TELA-025 Preferências | Cada grupo diz o que muda; Toast confirma o salvamento. | Opção indisponível (Painéis) e canal obrigatório (e-mail de aprovação) aparecem desabilitados com o motivo. | Opções à vista, sem menus; valores atuais marcados. | Texto de apoio em cada grupo. |
| TELA-026 Segurança da conta (3B-3a) | Data da última troca de senha, desde quando o segundo fator está ligado e onde a conta foi usada, com data e IP aproximado. | Sair dos outros dispositivos pede confirmação em modal de perigo, com foco inicial em voltar; o texto diz que a sessão atual continua. Mesmas abas do perfil. | Três blocos, um por assunto, cada um com uma ação principal. | Orienta o que fazer ao não reconhecer um acesso: sair dos outros dispositivos e trocar a senha. Com o segundo fator desligado, explica o ganho e leva ao cadastro. |
| TELA-037 Incidente do solicitante (3B-4c) | Estado em etiqueta e cartão que pergunta, em linguagem comum, se o problema foi resolvido. | "Não, continua" pede comentário; fechado não reabre e oferece "Relatar de novo"; cancelar tem motivo fixo e Voltar como padrão. | Mesma estrutura da TELA-018; só notas públicas. | Diz o que acontece depois de cada escolha e para quem vai o comentário. |
| TELA-038 Cancelar pedido inteiro (3B-4c) | Cada item mostra, antes da confirmação, se será cancelado ou não. | Ação de perigo com Voltar; motivo obrigatório; transação única. | A lista evita ter de lembrar quais itens já começaram. | Resultado parcial e erro dizem exatamente o que mudou e o que não mudou. |
| TELA-039 Integrações pessoais (3B-4c) | Selo com a situação do vínculo e data. | Desvincular pede confirmação e é reversível; botão desabilitado quando o Slack não está conectado, com o motivo. | Mesmas abas do Meu perfil; em 360, seleção de seção. | Repete o texto que o Slack mostra a quem não vinculou. |
| TELA-040 Confirmar vínculo (3B-4c) | As duas contas lado a lado e a validade do link. | "Não fui eu" como saída; nada é vinculado sem confirmar. | Uma decisão por página. | Link vencido explica a regra e leva ao lugar certo. |
| TELA-041 Meus dados (3B-4c) | Contador de exportações do dia; faixa de progresso. | Botão desabilitado no limite; erro não consome o limite. | Lista do que vem e do que não vem no arquivo. | Explica por que as notas internas ficam de fora. |
| TELA-042 Decidir aprovação pelo chat (3B-4c) | Faixa diz que abrir a página não decide nada; decisão anterior aparece com data e autor. | Comentário obrigatório para rejeitar; decisão repetida é idempotente. | Mesmo cartão de aprovação da TELA-022. | Erro do comentário junto do campo, dizendo quem vai ler. |
| TELA-030 Estados vazios | Cada vazio diz o que houve e por quê. | Mesmo componente em todo o produto. | Um ícone, um título, uma frase, um botão. | Sempre há um próximo passo. |
| TELA-031 a TELA-033 Erros 403, 404 e 500 | Título em linguagem comum; código só como referência. | Sempre há volta para o início; 500 avisa que o preenchido pode não ter sido salvo. | Página limpa, com uma ação principal. | Causa provável, o que fazer, a quem pedir e referência para o suporte. |
| TELA-034 Manutenção | Hora de volta com data e fuso; dados estão salvos. | Verificar de novo sem recarregar à mão. | Sem navegação que não funcionaria. | Canal para urgências. |
| TELA-035 Carregamento | Texto diz o que está carregando. | Mesmos quatro padrões em todo o produto. | Esqueleto no formato do conteúdo evita salto de layout. | Indicador só depois de 300 ms, para não piscar. |
| TELA-036 Modo demonstração | Faixa fixa diz que os dados são fictícios. | Mesma posição em todas as páginas; não pode ser fechada. | Uma linha, sem tirar espaço do conteúdo. | Evita que alguém tome dado fictício por real. |

### 1.3 Princípios de Gestalt usados

| Princípio | Como aparece | Telas |
|---|---|---|
| Proximidade | Rótulo, campo e ajuda formam um bloco com 4 px entre si e 24 px até o próximo bloco. Em cada linha do carrinho, pessoas, respostas e prazo ficam juntos; as ações ficam no pé da linha. | TELA-014, TELA-015, TELA-019, TELA-025 |
| Região comum | Cartões com borda e fundo elevado delimitam cada unidade: um item do pedido, uma linha do carrinho, um grupo de preferências, o resumo lateral. O campo condicional fica dentro do mesmo cartão da pergunta que o ativa. | TELA-015, TELA-018, TELA-025 |
| Similaridade | Elementos de mesma função têm a mesma forma: toda etiqueta de estado, todo cartão de serviço, todo link sublinhado. Números de registro sempre em fonte monoespaçada. | TELA-010, TELA-013, TELA-017 |
| Continuidade | Leitura em uma coluna de cima para baixo nos formulários. O andamento do item e o feed seguem uma linha vertical de tempo. Migalhas dão a linha do caminho. | TELA-014, TELA-018, TELA-023 |
| Figura e fundo | Conteúdo em superfície elevada sobre fundo base. Modal sobre véu escurecido. A faixa de demonstração e o painel da marca se destacam do resto por cor de fundo. | TELA-001, TELA-022 rejeitar com motivo, TELA-036 |
| Hierarquia e ponto focal | Um único botão primário por tela; título da página maior que os de seção; texto secundário em tom mais baixo. | Todas |
| Destino comum | Itens do mesmo pedido mudam juntos na leitura: mesmo cartão, mesma ordem de informações, estados alinhados na mesma coluna. As caixas de um mesmo canal de notificação ficam alinhadas em coluna. | TELA-016, TELA-018, TELA-025 |
| Fechamento | O esqueleto de carregamento sugere a forma do conteúdo que vai chegar. Abas recortadas na borda do celular indicam que há mais ao rolar. | TELA-012 carregando, TELA-023 em 360, TELA-035 |
| Simetria e alinhamento | Telas de erro e de manutenção são centradas, com um eixo só. Nas páginas do portal, tudo alinha à esquerda na mesma margem. | TELA-031 a TELA-034 |

### 1.4 Pontos em que a heurística ainda não é plenamente atendida

Os quatro pontos levantados na etapa 3B-1 foram resolvidos na etapa 3B-3a:

1. H1 e H4: o cabeçalho do portal agora marca o item atual pela rota e mostra a contagem real do carrinho (ou nenhuma, quando vazio). Resolvido no componente `CabecalhoPortal`.
2. H6: o seletor de pessoas mostra todas as pessoas como fichas (variante `selecionado-varios`).
3. H4: os botões de Google e Microsoft ganharam ícone. A marca oficial de cada provedor ainda entra no código; no Figma o ícone é neutro.
4. H7: Marcar tudo como lido aparece no feed em 360.

Pontos que continuam abertos depois da 3B-3a:

1. H5 e H9 (resolvido na 3B-4a): a TELA-002 oferecia Usar um código de recuperação sem regra que definisse esses códigos. Pela P-041 o link saiu e a tela diz o caminho real: "Perdeu o acesso ao aplicativo? Fale com o administrador."
2. H4: o RF-429 e a RN-510 usam textos diferentes para a saída das sessões. A TELA-026 segue o RF-429.
3. H1: nas telas que não são do carrinho, a contagem do cabeçalho é o valor padrão do componente (2), e não a do exemplo do carrinho (3).
4. H4: as telas 007 e 008 e os estados novos das telas 014, 015 e 018 não têm versão no modo escuro.

## 2. Atendimento (etapa 3B-2)

Ver [heuristicas-atendimento.md](heuristicas-atendimento.md).

## 3. Padrões de composição (etapa 3B-3a)

Os padrões estão na página `04 Padrões` do Figma e descritos em [padroes.md](padroes.md). A tabela diz qual heurística cada padrão atende e qual princípio de Gestalt organiza a composição.

| Padrão | Heurísticas de Nielsen | Gestalt |
|---|---|---|
| PADRAO-01 Cabeçalho de página com ações | H1: migalhas, número, estado e SLA dizem onde a pessoa está e como o registro está. H4: mesma ordem em toda tela. H8: uma ação primária; o resto vai para o menu Mais ações. | Hierarquia: o título é o maior texto da tela. Proximidade: número, estado e SLA colados ao título; ações agrupadas no lado oposto. |
| PADRAO-02 Lista filtrável | H1: contagem do resultado e filtros aplicados sempre visíveis. H3: cada filtro sai com um clique e Limpar filtros desfaz tudo. H6: o filtro aplicado fica escrito no chip, sem exigir memória. H7: busca por número para quem já sabe o que quer. | Similaridade: linhas com as mesmas colunas na mesma ordem. Região comum: a lista em um contorno só; os filtros fora dele. Continuidade: colunas alinhadas guiam a leitura vertical. |
| PADRAO-03 Detalhe com abas e painel lateral | H6: os campos do registro ficam à vista enquanto a pessoa lê e responde. H8: abas separam o que é consultado em momentos diferentes. H4: mesma divisão em todos os tipos de registro. | Região comum: o painel é um cartão à parte. Figura e fundo: conversa em primeiro plano, eventos automáticos com peso menor. Proximidade: rótulo e valor de cada campo juntos. |
| PADRAO-04 Formulário em etapas | H1: o indicador diz a etapa atual e quantas faltam. H3: Voltar preserva o que foi preenchido. H5: cada etapa valida o que é seu antes de seguir; só a última envia. H8: poucos campos por vez. | Continuidade: passos em linha, na ordem do preenchimento. Similaridade: os três estados do passo diferem por ícone, preenchimento e peso, não só por cor. Região comum: a etapa atual em um cartão. |
| PADRAO-05 Estados de vazio, erro, carregando e sem permissão | H1: a área nunca fica em branco; sempre diz o que houve. H9: o erro diz a causa em linguagem comum, que nada foi perdido e como tentar de novo. H10: o vazio ensina o primeiro passo. H5: sem permissão diz a quem pedir, sem revelar o conteúdo. | Fechamento: o esqueleto antecipa a forma do conteúdo. Simetria: ícone, título, frase e ação em um eixo central. |
| PADRAO-06 Confirmação de ação destrutiva | H5: a confirmação existe só onde o erro não tem volta. H3: Esc e o botão de voltar desistem; o foco inicial fica no botão que não destrói. H2: o botão repete o verbo da ação, não diz OK. H9: o texto diz o que será perdido. | Figura e fundo: modal sobre o véu `cor/superficie/veu`. Hierarquia: o botão de perigo é o único com cor de alerta. |
| PADRAO-07 Toast | H1: confirma na hora que a ação deu certo. H8: uma linha, some sozinho, não interrompe. H3: pode trazer uma ação de retorno. H9: não é usado para erro que exige correção. | Figura e fundo: superfície inversa com sombra, acima do conteúdo. Proximidade e posição fixa: sempre no mesmo canto, fora do caminho da leitura. |

Limites desta seção: os padrões foram conferidos por inspeção da designer nas capturas dos exemplos. Não houve teste com pessoas nem com leitor de tela; ficam para a Fase 4.
