# Catálogo, portais e carrinho

Este documento define as regras dos portais de serviço, do catálogo, do formulário dinâmico de variáveis, do carrinho e da submissão, além do modelo de tarefas, do grupo padrão e do SLA de cada item de catálogo. O portal é o diferencial comercial do FeedSM (D-010): uma instalação pode ter vários, e um portal pode ser navegado sem login, mas toda submissão exige autenticação (P-007). Faixa de IDs: RN-050 a RN-099. O que acontece depois da submissão (aprovação, tarefas, conclusão, cancelamento) está em [requisicoes-itens-e-tarefas.md](requisicoes-itens-e-tarefas.md).

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Os textos de botão e mensagem são propostas que seguem a regra R17 da skill de desenvolvimento (verbo que diz o que acontece; erro com o que houve, por quê e o que fazer) e serão revistos na pesquisa de linguagem da spec.

## 1. Portais

### RN-050. Vários portais por instalação (MVP)

**Regra.** O administrador cria quantos portais quiser. Cada portal tem: nome, endereço próprio dentro da instalação (`/portais/<slug>`, slug em português e kebab-case, ex.: `/portais/ti`, `/portais/rh`), identidade (logotipo, cor de destaque, texto de boas-vindas curto), público (quem acessa), lista de categorias e itens, artigos de conhecimento publicados nele, situação (ativo ou inativo) e a marca "público para navegação" (RN-053). Um portal é marcado como principal e é o destino padrão dos solicitantes (RN-041).

**Aceite.** **Dado** a instalação com os portais "TI" e "RH", **Quando** o administrador marca "RH" como principal, **Então** "TI" deixa de ser principal, só existe um principal e solicitantes sem página inicial escolhida passam a cair em `/portais/rh`.

### RN-051. Público do portal (MVP)

**Regra.** O público de um portal é "todos os usuários autenticados" (padrão) ou uma lista de grupos. Quem não está no público não vê o portal no menu e recebe "Este portal não está disponível para você." ao abrir o endereço. A restrição do portal é somada à visibilidade de cada item (RN-057): para ver um item é preciso estar no público do portal e no público do item.

**Aceite.** **Dado** o portal "RH Gestores" com público "Grupo Gestores", **Quando** a colaboradora Mariana Costa, fora do grupo, abre `/portais/rh-gestores`, **Então** vê a mensagem de portal indisponível e nenhum item.

### RN-052. Item em um ou mais portais (MVP)

**Regra.** Um item de catálogo pertence a uma ou mais categorias, e cada categoria pertence a um portal. O mesmo item pode aparecer em vários portais pela inclusão em categorias de cada um, com um único cadastro. O RITM registra o portal de origem.

**Aceite.** **Dado** o item "Atualizar dados bancários" nas categorias "RH > Pagamento" (portal RH) e "Autoatendimento" (portal TI), **Quando** o administrador edita a descrição do item, **Então** a mudança aparece nos dois portais.

### RN-053. Portal público para navegação (MVP)

**Regra.** Um portal marcado como público permite que visitante não autenticado navegue nas categorias e itens marcados como públicos e leia os artigos marcados como públicos daquele portal (P-007). Itens e artigos são privados por padrão; tornar público é ato explícito do administrador, item a item, com a confirmação "Tornar público o item Solicitar crachá? Visitantes sem login poderão ver o nome, a descrição e as perguntas do formulário."

**Por quê.** D-010 com o menor risco de exposição (R-006).

**Aceite.** **Dado** o portal "TI" público com 25 itens, 3 marcados como públicos, **Quando** um visitante sem login abre `/portais/ti`, **Então** vê só os 3 itens públicos e as categorias que contêm ao menos um deles.

### RN-054. O que o visitante anônimo vê e nunca vê (MVP)

**Regra.** O visitante vê: nome, descrição, categoria e as perguntas do formulário do item público (sem enviar respostas), e artigos públicos. Nunca vê: itens privados (nem contagem), artigos privados, a busca sobre conteúdo privado, nomes de grupos e pessoas, estados de registros, avisos de indisponibilidade marcados como internos, variáveis do tipo "usuário" e "grupo" preenchidas com nomes reais (o seletor fica desabilitado até o login). A regra é aplicada no servidor e na RLS com um papel anônimo de leitura restrita, testada item a item.

**Aceite.** **Dado** um visitante sem login, **Quando** ele chama a API de busca do portal com o termo "desligamento", **Então** só recebe artigos e itens públicos, e o item privado "Desligamento de colaborador" não aparece nem na contagem.

### RN-055. Login ao solicitar e retorno ao item (MVP)

**Regra.** No portal público, os botões "Solicitar" e "Adicionar ao carrinho" levam o visitante ao login e, depois de autenticado, de volta ao mesmo item, com o formulário em branco. Respostas digitadas antes do login não são guardadas. Se, depois do login, a pessoa não estiver no público de solicitação do item (RN-058), vê "Você pode consultar este item, mas não pode solicitá-lo. Fale com o Service Desk se precisar dele."

**Por quê.** Guardar respostas de anônimo exigiria armazenar dado de quem não se identificou.

**Aceite.** **Dado** um visitante no item público "Solicitar crachá", **Quando** clica em "Solicitar" e faz login como Mariana Costa, **Então** volta a `/portais/ti/itens/solicitar-cracha` autenticada e pode preencher e enviar.

## 2. Visibilidade do item

### RN-056. Situação do item (MVP)

**Regra.** O item de catálogo tem situação `rascunho` (só administradores veem, para montar e testar), `ativo` (aparece conforme visibilidade) ou `inativo` (some do catálogo; RITM existentes continuam, RN-098). Esses valores são configuração do catálogo, não estados de registro.

**Aceite.** **Dado** o item "Licença de software de design" em `rascunho`, **Quando** um solicitante busca "design" no portal, **Então** o item não aparece; **Quando** o administrador usa "Testar como" com o mesmo usuário, **Então** vê o item com a faixa "Rascunho".

### RN-057. Quem vê o item (MVP)

**Regra.** "Quem vê" é "todos do portal" (padrão) ou uma combinação, com OU, de grupos, departamentos e localidades do cadastro de usuários. Quem não vê não encontra o item por navegação, busca ou URL direta.

**Aceite.** **Dado** o item "Acesso ao sistema de folha" com "Quem vê: grupo RH", **Quando** Bruno Carvalho, do Financeiro, abre a URL do item, **Então** recebe "Este item não está disponível para você."

### RN-058. Quem solicita o item (MVP)

**Regra.** "Quem solicita" é um subconjunto de "Quem vê": todos que veem (padrão) ou uma combinação de grupos, departamentos e localidades. O cadastro recusa um público de solicitação que inclua alguém fora do público de visualização ("O público que solicita precisa estar contido no público que vê."). Quem vê mas não solicita enxerga o item com o botão "Solicitar" desabilitado e a explicação de RN-055.

**Exemplo.** "Notebook para novo colaborador": todos veem, só o grupo "Gestores" solicita.

**Aceite.** **Dado** o item acima, **Quando** um colaborador fora do grupo Gestores tenta submeter pela API, **Então** o servidor recusa com "Você não pode solicitar este item." e nada é criado.

### RN-059. Solicitar para outra pessoa (MVP)

**Regra.** Cada item diz se aceita beneficiário diferente do solicitante ("Pode ser pedido para outra pessoa": sim ou não; padrão sim). O beneficiário deve ser usuário ativo e estar no público "Quem vê" do item. Se o item não aceita, o beneficiário é sempre o próprio solicitante. Itens sensíveis podem restringir quem pede para outra pessoa a um grupo (ex.: "Desligamento de colaborador" só pedido por "RH Operações").

**Aceite.** **Dado** o item "Acesso ao ERP" com "Quem vê: grupo Financeiro", **Quando** Ana escolhe como beneficiário Rui Batista, do Marketing, **Então** o seletor mostra "Rui Batista não pode receber este item." e não permite adicionar.

## 3. Categorias

### RN-060. Categorias em dois níveis (MVP)

**Regra.** Categorias têm no máximo dois níveis (categoria e subcategoria), nome, ícone opcional, descrição curta e ordem. Uma categoria sem nenhum item visível para a pessoa não aparece para ela. Categorias são do portal; o item pode estar em várias (RN-052).

**Aceite.** **Dado** a categoria "Acessos" com 4 itens, todos restritos ao grupo RH, **Quando** um colaborador do Financeiro navega no portal, **Então** a categoria "Acessos" não aparece.

## 4. Variáveis do formulário

### RN-061. Tipos de variável (MVP)

**Regra.** O formulário do item é montado com variáveis dos tipos abaixo. Toda variável tem nome técnico (`snake_case`, único no item), rótulo (acima do campo), texto de ajuda opcional, obrigatoriedade, ordem e, quando aplicável, condição de exibição.

| Tipo | Valor gravado | Validação no servidor |
| --- | --- | --- |
| Texto curto | texto | Até 255 caracteres (configurável para menos) |
| Texto longo | texto | Até 4.000 caracteres |
| Número | número | Inteiro ou decimal conforme configuração; mínimo e máximo opcionais |
| Data | `date` | Mínimo e máximo opcionais, inclusive relativos ("a partir de hoje", "até 90 dias") |
| Lista (escolha única) | valor técnico da opção | Valor deve estar entre as opções ativas |
| Múltipla escolha | lista de valores técnicos | Todos entre as opções ativas; mínimo e máximo de escolhas opcionais |
| Usuário | id do usuário | Usuário ativo; filtro opcional por grupo ou departamento |
| Grupo | id do grupo | Grupo ativo; filtro opcional |
| Anexo | id do anexo | Regras de anexo (RN-013), até 5 arquivos por variável |
| Caixa de seleção | verdadeiro ou falso | Quando obrigatória, precisa ser verdadeiro (ex.: "Li e concordo com a política de uso") |

Expressão regular personalizada e consulta a dado externo são fase 2.

**Aceite.** **Dado** a variável "Data de início" do tipo data com mínimo "a partir de hoje", **Quando** a solicitante envia 01/12/2026 em 07/12/2026, **Então** o servidor recusa com "A data de início precisa ser hoje ou depois." e destaca o campo.

### RN-062. Condição de exibição (MVP)

**Regra.** Uma variável pode ter condição de exibição sobre uma ou mais variáveis anteriores do mesmo formulário, combinadas com E. Operadores: "é igual a", "é diferente de", "contém" (múltipla escolha e texto), "está preenchida", "não está preenchida", "é maior que" e "é menor que" (número e data). Condições com OU e grupos de condições ficam para a fase 2. Uma condição não pode depender de variável posterior nem formar ciclo; o editor recusa ao salvar.

**Exemplo.** "Qual módulo do ERP?" aparece só quando "Tipo de acesso" é igual a "ERP".

**Aceite.** **Dado** o formulário acima, **Quando** a solicitante escolhe "Tipo de acesso: E-mail", **Então** "Qual módulo do ERP?" não aparece e não é exigida.

### RN-063. Obrigatoriedade condicional (MVP)

**Regra.** Uma variável é obrigatória sempre, nunca, ou "obrigatória quando" uma condição com os mesmos operadores de RN-062 é verdadeira. Variável oculta pela condição de exibição nunca é obrigatória.

**Aceite.** **Dado** "Justificativa" obrigatória quando "Perfil de acesso" é igual a "Administrador", **Quando** o solicitante escolhe "Administrador" e deixa a justificativa vazia, **Então** o envio é recusado com "Explique por que o perfil Administrador é necessário."

### RN-064. Validação sempre no servidor (MVP)

**Regra.** Todas as validações (tipo, limites, obrigatoriedade, condições, opções válidas, permissão de solicitar, beneficiário) são refeitas no servidor na submissão, com o esquema do formulário vigente naquele momento, mesmo que a tela já tenha validado. Erros voltam por campo, e o formulário mantém o que foi digitado.

**Aceite.** **Dado** uma chamada direta à API com a variável "Perfil de acesso" igual a "superusuario", que não é opção da lista, **Quando** a submissão é processada, **Então** é recusada com o erro no campo "Perfil de acesso" e nada é criado.

### RN-065. Variáveis ocultas são descartadas (MVP)

**Regra.** Na submissão, valores de variáveis cuja condição de exibição é falsa são descartados e não são gravados no RITM, mesmo que tenham sido enviados.

**Por quê.** Evita gravar dado que a pessoa não viu (e que poderia ser injetado pela API).

**Aceite.** **Dado** "Qual módulo do ERP?" preenchida com "Financeiro" e depois "Tipo de acesso" trocado para "E-mail", **Quando** o pedido é submetido, **Então** o RITM não guarda nenhuma resposta para "Qual módulo do ERP?".

### RN-066. Variável com dado pessoal (MVP)

**Regra.** O administrador pode marcar uma variável como "dado pessoal" (ex.: CPF, data de nascimento, dados bancários). Variáveis assim não aparecem em notificações, mensagens de Slack e Teams, webhooks de saída nem no trecho do feed; aparecem só na tela e na API para quem pode ler o RITM, e são anonimizadas pela política de LGPD (RN-612, RN-615; cifragem em RN-625).

**Aceite.** **Dado** o item "Atualizar dados bancários" com a variável "Conta corrente" marcada como dado pessoal, **Quando** o RITM é atribuído e o grupo recebe a notificação por e-mail, **Então** o e-mail não traz o valor da conta.

### RN-067. O RITM guarda o formulário como foi respondido (MVP)

**Regra.** O RITM grava, junto das respostas, os rótulos e as opções como estavam na submissão. Mudar o formulário do item depois (renomear rótulo, inativar opção, apagar variável) não altera RITM já criados. Variáveis não são excluídas do item se já houver RITM com resposta; são inativadas.

**Aceite.** **Dado** o RITM0001311 com a resposta "Perfil: Consulta", **Quando** o administrador renomeia a opção para "Somente leitura", **Então** o RITM0001311 continua mostrando "Consulta".

## 5. Carrinho

### RN-068. Um carrinho por pessoa e por portal (MVP)

**Regra.** Cada pessoa autenticada tem no máximo um carrinho ativo por portal. O carrinho não é registro (não tem número nem auditoria de atendimento); é rascunho da pessoa e só ela o vê. O ícone do carrinho mostra a quantidade de linhas.

**Aceite.** **Dado** Ana com 2 itens no carrinho do portal "TI", **Quando** ela abre o portal "RH", **Então** vê um carrinho vazio, e o carrinho do portal "TI" continua com 2 itens.

### RN-069. Adicionar ao carrinho (MVP)

**Regra.** "Adicionar ao carrinho" valida o formulário do item (as mesmas regras de RN-064) e grava uma linha com o item, as respostas, o beneficiário ou a lista de beneficiários (RN-071) e a quantidade. O mesmo item pode estar em várias linhas, com respostas diferentes.

**Aceite.** **Dado** o item "Acesso ao ERP", **Quando** Ana adiciona uma linha com perfil "Consulta" para Bruno e outra com perfil "Lançamento" para Camila, **Então** o carrinho mostra duas linhas do mesmo item com respostas diferentes.

### RN-070. Limite do carrinho (MVP)

**Regra.** Um carrinho tem no máximo 20 linhas e, somando beneficiários e quantidades, gera no máximo 50 itens (RITM) numa submissão. Acima de qualquer um dos dois limites: "O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro." O aviso aparece no carrinho e também na página do item, ao tentar adicionar, antes de gravar a linha (P-044).

**Aceite.** **Dado** um carrinho com 20 linhas, **Quando** Ana tenta adicionar mais um item na página do item, **Então** recebe a mensagem acima ali mesmo e o item não é adicionado.

**Dado** um carrinho com 3 linhas que somam 48 itens, **Quando** Ana tenta adicionar uma linha "por pessoa" com 5 beneficiários, **Então** recebe a mesma mensagem e a linha não é adicionada.

### RN-071. Beneficiários diferentes por linha (MVP)

**Regra.** Cada linha tem um beneficiário (padrão: o próprio solicitante). Se o item é "por pessoa" (RN-081), a linha aceita uma lista de beneficiários (até 25) com as mesmas respostas para todos. Se o item não aceita outra pessoa (RN-059), o campo de beneficiário não aparece.

**Aceite.** **Dado** o item "Acesso ao ERP" marcado como "por pessoa", **Quando** Ana adiciona uma linha com os beneficiários Bruno, Camila e Diego, **Então** a linha mostra "3 pessoas" e a submissão gerará 3 RITM.

### RN-072. Quantidade (MVP)

**Regra.** Itens que não são "por pessoa" podem aceitar quantidade (padrão: quantidade fixa 1). O administrador define a quantidade máxima por linha (até 99). Item "por pessoa" não tem campo de quantidade: a quantidade é o número de beneficiários.

**Exemplo.** "Cartucho de toner", quantidade máxima 10.

**Aceite.** **Dado** o item "Cartucho de toner" com máximo 10, **Quando** a solicitante informa 12, **Então** recebe "A quantidade máxima deste item é 10."

### RN-073. Editar antes de submeter (MVP)

**Regra.** Antes de submeter, a pessoa pode editar respostas, beneficiários e quantidade de qualquer linha, remover linhas e esvaziar o carrinho ("Esvaziar carrinho?" "Os 4 itens serão removidos." [Esvaziar carrinho] [Cancelar]). Cada edição revalida a linha.

**Aceite.** **Dado** uma linha com perfil "Consulta", **Quando** Ana muda para "Lançamento" e salva, **Então** a linha é revalidada e, se a nova resposta exigir "Justificativa", o formulário pede o campo antes de salvar.

### RN-074. Expiração do carrinho (MVP)

**Regra.** Linhas do carrinho sem alteração há 30 dias corridos são removidas por rotina diária. Sete dias antes, a pessoa recebe aviso no app ("Seu carrinho no portal TI será esvaziado em 7 dias."). Anexos de linhas expiradas são apagados do Storage na mesma rotina.

**Por quê.** Carrinho esquecido guarda respostas e anexos sem finalidade (LGPD, minimização).

**Aceite.** **Dado** uma linha alterada pela última vez em 07/11/2026, **Quando** a rotina roda em 07/12/2026, **Então** a linha e seus anexos são removidos.

### RN-075. Item que ficou indisponível no carrinho (MVP)

**Regra.** Se, enquanto está no carrinho, o item é inativado, a pessoa perde a permissão de solicitá-lo, ou o beneficiário deixa de ser válido, a linha fica marcada "Indisponível" com o motivo e não é submetida. As outras linhas seguem normalmente.

**Aceite.** **Dado** um carrinho com 3 linhas e o item de uma delas inativado, **Quando** Ana abre o carrinho, **Então** vê a linha marcada "Este item não está mais disponível" e pode enviar as outras duas.

### RN-076. Pedir agora (MVP)

**Regra.** O botão "Solicitar agora" no item submete só aquele item, sem passar pelo carrinho e sem alterar o carrinho existente. O resultado é uma REQ com os RITM daquela linha.

**Aceite.** **Dado** Ana com 2 itens no carrinho, **Quando** ela usa "Solicitar agora" em "Mouse sem fio", **Então** nasce uma REQ com um RITM de mouse e o carrinho continua com os 2 itens.

## 6. Submissão

### RN-077. Revalidação na submissão (MVP)

**Regra.** "Enviar pedido" revalida todas as linhas no servidor (RN-064, RN-075). Se alguma linha válida no carrinho falhar na revalidação (formulário mudou), a submissão inteira é interrompida e a linha é destacada com o erro, para que a pessoa corrija ou remova. Linhas "Indisponível" são ignoradas com aviso.

**Por quê.** Enviar parte do carrinho em silêncio confunde quem pediu.

**Aceite.** **Dado** um carrinho cuja linha 2 passou a exigir a nova variável obrigatória "Centro de custo", **Quando** Ana clica em "Enviar pedido", **Então** nada é criado e a linha 2 aparece com "Preencha o centro de custo para enviar este item."

### RN-078. Comentário e dados gerais do pedido (MVP)

**Regra.** Na submissão, o solicitante pode escrever um comentário geral (até 1.000 caracteres), que fica na REQ e é copiado como primeira nota pública de cada RITM.

**Aceite.** **Dado** o comentário "Equipe nova começa em 14/12", **Quando** a REQ é criada com 3 RITM, **Então** cada RITM tem esse texto como primeira nota pública, de autoria da solicitante.

### RN-079. Submissão idempotente (MVP)

**Regra.** Cada envio carrega uma chave de idempotência gerada na abertura da tela. Um segundo envio com a mesma chave (clique duplo, nova tentativa por falha de rede) devolve a REQ já criada, sem duplicar.

**Aceite.** **Dado** um clique duplo em "Enviar pedido", **Quando** as duas requisições chegam ao servidor, **Então** só existe uma REQ e as duas respostas apontam para ela.

### RN-080. A submissão gera REQ e RITM numa transação (MVP)

**Regra.** Submeter cria, numa única transação: a REQ; um RITM por linha e por beneficiário quando o item é "por pessoa" (RN-081), ou um RITM por linha com a quantidade informada quando não é; as aprovações de cada RITM (RN-103) ou, sem aprovação, as SCTASK da primeira etapa (RN-107). Se qualquer parte falhar, nada é criado e o carrinho continua intacto. Submissão sem nenhuma linha válida é recusada. Depois do sucesso, as linhas submetidas saem do carrinho.

**Aceite.** **Dado** um carrinho com 3 linhas válidas, **Quando** a criação das aprovações do terceiro RITM falha, **Então** nenhuma REQ, RITM ou APR fica gravada e o carrinho mostra as 3 linhas com "Não foi possível enviar o pedido agora. Seus itens continuam no carrinho. Tente de novo em alguns minutos."

### RN-081. Item "por pessoa" (MVP)

**Regra.** O administrador marca o item como "por pessoa" quando cada beneficiário precisa de atendimento, aprovação e SLA próprios (acessos, equipamentos individuais, crachás). Cada beneficiário de uma linha gera um RITM, com as mesmas respostas e o próprio beneficiário. Item que não é "por pessoa" gera um RITM com a quantidade (ex.: "10 cartuchos de toner para o 3º andar").

**Aceite.** **Dado** a linha do item "Acesso ao ERP" (por pessoa) com Bruno, Camila e Diego, **Quando** a REQ0001024 é submetida, **Então** nascem os RITM0001311, RITM0001312 e RITM0001314, cada um com seu beneficiário e sua aprovação para o respectivo gestor.

### RN-082. Confirmação da submissão (MVP)

**Regra.** Depois da submissão, a pessoa vê a tela de confirmação com o número da REQ, a lista de RITM (número, item, beneficiário, estado inicial) e o próximo passo de cada um ("Aguardando aprovação de Rodrigo Pires", "Em fila do grupo Suporte de Campo"). A mesma informação vai por e-mail (RN-127). Beneficiários diferentes do solicitante recebem aviso do próprio RITM.

**Aceite.** **Dado** a REQ0001024 submetida, **Quando** a confirmação aparece, **Então** Ana lê "Pedido REQ0001024 enviado. 3 itens." com os três números, e Bruno recebe "Ana Ribeiro pediu Acesso ao ERP para você (RITM0001311)."

### RN-083 a RN-089. Reservadas

## 7. Modelo de tarefas, grupo padrão e SLA do item

### RN-090. Modelo de tarefas do item (MVP)

**Regra.** Cada item tem um modelo de tarefas: lista de modelos de SCTASK com título, descrição (pode usar `{{nome_da_variavel}}`, `{{beneficiario}}`, `{{solicitante}}`), grupo (RN-093), etapa (RN-091), obrigatória ou opcional, condição opcional (RN-092) e SLA opcional (RN-094). O modelo pode estar vazio (RN-117). É a parte configurável do workflow no MVP (P-002).

**Aceite.** **Dado** o modelo de "Acesso ao ERP" com a tarefa "Criar usuário {{beneficiario}} no módulo {{modulo_erp}}", **Quando** o RITM0001311 de Bruno com módulo "Financeiro" entra em `aberto`, **Então** a SCTASK nasce com o título "Criar usuário Bruno Carvalho no módulo Financeiro".

### RN-091. Sequencial e paralelo por etapa (MVP)

**Regra.** Cada tarefa do modelo tem um número de etapa (1, 2, 3...). Tarefas com a mesma etapa correm em paralelo; etapas correm em sequência. Etapas sem tarefa (por condição falsa) são puladas. O comportamento em execução está em RN-108.

**Exemplo.** Etapa 1: "Separar notebook" e "Criar conta de rede" em paralelo. Etapa 2: "Entregar e configurar".

**Aceite.** **Dado** um modelo com tarefas nas etapas 1 e 3 e a única tarefa da etapa 2 com condição falsa, **Quando** a etapa 1 termina, **Então** as tarefas da etapa 3 abrem.

### RN-092. Condição simples por variável (MVP)

**Regra.** Um modelo de tarefa pode ter uma condição sobre uma variável do formulário, com os operadores de RN-062 e apenas uma comparação (ou duas, unidas por E). A condição é avaliada uma vez, quando o RITM entra em `aberto`; tarefa com condição falsa não é criada. Correções posteriores de variáveis não reavaliam (RN-125).

**Aceite.** **Dado** a tarefa "Instalar software de design" com condição "Precisa de software de design? é igual a Sim", **Quando** o RITM entra em `aberto` com a resposta "Não", **Então** a tarefa não é criada.

### RN-093. Grupo da tarefa (MVP)

**Regra.** Cada modelo de tarefa indica um grupo; se ficar em branco, usa o grupo padrão do item (RN-095). Escolher o grupo por variável (ex.: localidade do beneficiário) fica para a fase 2.

**Aceite.** **Dado** o modelo com a tarefa "Entregar equipamento" sem grupo e o item com grupo padrão "Suporte de Campo", **Quando** a tarefa é criada, **Então** fica no grupo "Suporte de Campo".

### RN-094. SLA da tarefa no modelo (MVP)

**Regra.** O modelo de tarefa pode apontar uma definição de SLA específica para a SCTASK; sem ela, valem as definições de SCTASK de RN-303 e RN-307.

**Aceite.** **Dado** a tarefa "Criar conta de rede" com SLA específico de 4 h úteis, **Quando** ela abre como P3, **Então** o relógio usa 4 h úteis e não as 20 h do padrão de SCTASK P3.

### RN-095. Grupo padrão do item (MVP)

**Regra.** Todo item ativo tem um grupo padrão obrigatório, que recebe o RITM (RN-124) e as tarefas sem grupo próprio. O cadastro não ativa item sem grupo padrão.

**Aceite.** **Dado** um item em `rascunho` sem grupo padrão, **Quando** o administrador tenta ativá-lo, **Então** recebe "Escolha o grupo padrão antes de ativar o item."

### RN-096. SLA e prioridade do item (MVP)

**Regra.** O item tem prioridade padrão e pode ter SLA específico para o RITM, conforme RN-330. O portal mostra ao solicitante, na página do item, o prazo típico calculado da definição aplicável ("Prazo de atendimento: até 5 dias úteis após a aprovação").

**Aceite.** **Dado** o item "Acesso ao ERP" com SLA de 20 h úteis, **Quando** o solicitante abre a página do item, **Então** lê "Prazo de atendimento: até 2 dias úteis após a aprovação".

### RN-097. Versão do modelo vale da submissão (MVP)

**Regra.** O RITM guarda, na submissão, a versão do modelo de tarefas e das regras de aprovação vigentes. As tarefas criadas depois (inclusive quando a aprovação demora) usam essa versão, não a atual.

**Por quê.** O aprovador aprovou um pedido com um certo fluxo; mudá-lo no meio confunde a auditoria.

**Aceite.** **Dado** o RITM0001311 submetido com um modelo de 2 tarefas e aguardando aprovação, **Quando** o administrador acrescenta uma terceira tarefa ao modelo e depois a aprovação é concedida, **Então** o RITM0001311 recebe só as 2 tarefas da versão da submissão.

### RN-098. Item inativado com pedidos em curso (MVP)

**Regra.** Inativar um item retira-o do catálogo e dos carrinhos (RN-075), mas não afeta RITM, aprovações e tarefas já criados, que seguem até o fim.

**Aceite.** **Dado** o item "Acesso ao ERP" com 12 RITM em curso, **Quando** o administrador o inativa, **Então** os 12 continuam com as tarefas e aprovações normais e o item some do portal.

### RN-099. Testar como (MVP)

**Regra.** O administrador pode abrir um portal "Testar como" outro usuário para conferir visibilidade e formulário de um item, sem poder submeter. Cada uso é auditado.

**Aceite.** **Dado** o administrador usando "Testar como Bruno Carvalho", **Quando** tenta clicar em "Enviar pedido", **Então** o botão está desabilitado com "No modo Testar como não é possível enviar pedidos."
