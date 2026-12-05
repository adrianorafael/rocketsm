# Regras de negócio: kanban e filas, base de conhecimento, relatórios e painéis, busca e preferências

Este documento reúne as regras de negócio de quatro módulos que até a consolidação da Fase 1 não tinham documento próprio: kanban e filas (RN-700 a RN-719), base de conhecimento (RN-720 a RN-739), relatórios e painéis (RN-740 a RN-759) e busca global, perfil, preferências e página inicial (RN-760 a RN-779). Ele transforma em regra com ID os valores que os requisitos funcionais traziam soltos (atualização do quadro em até 5 segundos, estados terminais recentes, limites de exportação, submissões por minuto) e fixa a definição exata de cada métrica dos painéis. Os requisitos correspondentes estão em `02-requisitos/requisitos-funcionais.md` (RF-200 a RF-219, RF-280 a RF-299, RF-300 a RF-319, RF-420 a RF-439). Os estados citados são os canônicos do [glossário](../00-controle/glossario.md); tabelas e colunas usam os nomes de `05-dados/esquema-sql-inicial.sql`.

Atualizado em 2026-12-05, consolidação da Fase 1. Formato de cada regra: título com fase, **Regra.**, **Por quê.** quando a razão não é óbvia, e **Aceite.** no formato Dado, Quando, Então.

## 1. Kanban e filas (RN-700 a RN-719)

### RN-700. Colunas derivadas dos estados (MVP)

**Regra.** O quadro de um único tipo de registro tem uma coluna por estado ou grupo de estados, conforme a tabela "Kanban" de cada tipo em `04-workflows/workflows-por-tipo.md`. O rótulo da coluna acompanha o rótulo do estado configurado pelo administrador (RN-043, RN-539); a lista de colunas não muda no MVP (P-002). REQ, APR e KB não têm quadro: os cartões de requisição são os RITM, e a visão por pai os agrupa pela REQ.

**Aceite.** **Dado** o rótulo de `em_espera` trocado para "Aguardando" pelo administrador, **Quando** Juliana Prado abre o quadro de incidentes do grupo "Redes", **Então** a terceira coluna se chama "Aguardando" e contém os INC em `em_espera`.

### RN-701. Colunas normalizadas em quadro com tipos mistos (MVP)

**Regra.** Um quadro que mistura tipos (por exemplo, a visão por equipe com INC, RITM e SCTASK) usa quatro colunas normalizadas, com este mapeamento fixo:

| Coluna normalizada | INC | RITM | SCTASK, ITASK, PTASK, CTASK | PRB | CHG |
| --- | --- | --- | --- | --- | --- |
| Novo ou aberto | `novo` | `aguardando_aprovacao`, `aberto` | `aberta` (`pendente` só na visão por pai, RN-703) | `novo` | `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada` |
| Em atendimento | `em_atendimento` | `em_atendimento` | `em_atendimento` | `em_analise`, `causa_identificada`, `erro_conhecido` | `em_implementacao`, `em_revisao` |
| Em espera | `em_espera` | `em_espera` | `em_espera` | não se aplica | não se aplica |
| Resolvido ou concluído | `resolvido`, `fechado` | `concluido`, `nao_concluido` | `concluida`, `nao_concluida` | `resolvido`, `fechado` | `fechada` |

Estados `cancelado`, `cancelada` e `rejeitado` ficam fora do quadro misto. Num quadro misto, soltar um cartão numa coluna que corresponde a mais de um estado do tipo dele não é permitido: a mudança é feita pelo menu do cartão (seção 9 de `04-workflows/workflows-por-tipo.md`).

**Aceite.** **Dado** o quadro da equipe "Service Desk N1" com o INC0004512 em `novo` e a SCTASK0002047 em `aberta`, **Quando** Rafael Souza abre o quadro, **Então** os dois cartões aparecem na coluna "Novo ou aberto", cada um com o selo do tipo.

### RN-702. Três visões do quadro (MVP)

**Regra.** O quadro tem três visões: por equipe (registros e tarefas com `grupo_atribuido_id` num grupo de que a pessoa é membro, mais os filhos visíveis ao pai, RN-523), por tipo (todos os registros visíveis do tipo, conforme o nível de acesso do grupo, RF-327 e RN-524) e por pai (as tarefas de um RITM, INC, PRB ou CHG). Toda visão é uma consulta com a identidade da pessoa, sob RLS; a visão por pai aplica RN-115 e mostra das tarefas irmãs só o resumo permitido.

**Aceite.** **Dado** a agente Débora Martins, só do grupo "Acessos e Identidade", **Quando** abre a visão por pai do RITM0001311, **Então** vê a SCTASK0002055 completa e as outras SCTASK do mesmo RITM só com número, título, grupo, estado e etapa, sem abrir o detalhe.

### RN-703. Coluna Pendente e colunas ocultas por padrão (MVP)

**Regra.** A coluna "Pendente" (tarefas em `pendente`, que aguardam predecessora) e as colunas de cancelados e rejeitados ficam ocultas por padrão nas visões por equipe e por tipo, e a pessoa pode exibi-las. Na visão por pai, "Pendente" é sempre exibida, porque mostra a sequência do modelo de tarefas. Cartão em `pendente` não aceita arrasto: sai da coluna só por ação do sistema (RN-108).

**Aceite.** **Dado** a CHG0000412 com a CTASK0000981 em `pendente`, **Quando** Juliana abre o kanban da mudança, **Então** vê a coluna "Pendente" com a CTASK0000981 e não consegue arrastá-la.

### RN-704. Estados terminais recentes (MVP)

**Regra.** Colunas de estados terminais mostram só os cartões que entraram no estado terminal dentro de uma janela, medida por `tarefas.fechado_em`: 7 dias corridos para RITM, tarefas e INC; 30 dias corridos para PRB e CHG, que têm ciclo mais longo. O administrador ajusta a janela por tipo, de 1 a 90 dias, na configuração do kanban (RF-351). INC em `resolvido` não é terminal e fica sempre visível, com a data prevista do fechamento automático. Registros mais antigos continuam na fila e na busca.

**Por quê.** Sem janela, a coluna de concluídos cresce sem limite e o quadro fica lento (RNF-010) sem ajudar o trabalho do dia.

**Aceite.** **Dado** o INC0004480 fechado há 8 dias e o INC0004505 fechado há 2 dias, **Quando** Juliana abre o quadro de incidentes de "Redes", **Então** a coluna "Concluído (últimos 7 dias)" mostra o INC0004505 e não mostra o INC0004480.

### RN-705. Raias (MVP)

**Regra.** O quadro pode ser dividido em raias horizontais por responsável, prioridade, tipo ou grupo (`visoes_salvas.raias_por`). Na divisão por responsável há a raia "Sem responsável". Arrastar um cartão entre raias de responsável atribui o registro (RN-006, RN-007): só aceita destino que seja membro do grupo atribuído. Arrastar entre raias de prioridade muda a prioridade só para quem pode ajustá-la (RN-302), com o diálogo de motivo; para os demais, a raia de prioridade não aceita soltar. Raias de tipo e de grupo não aceitam soltar entre si.

**Aceite.** **Dado** o quadro de "Redes" com raias por responsável e Marcos Lima fora do grupo, **Quando** Juliana arrasta o INC0004514 para a raia de Marcos Lima, **Então** a raia está desabilitada e aparece "Marcos Lima não é membro do grupo Redes".

### RN-706. Limite de WIP que avisa (MVP)

**Regra.** O coordenador define, nos grupos que coordena e pela tela do kanban (`/kanban/visoes`, RN-717), um limite de trabalho em andamento por coluna (`limites_wip`: grupo, tipo, estado, limite de 1 a 999). No MVP o limite avisa e não bloqueia: a coluna acima do limite mostra "5 de 4" com ícone e texto, e o leitor de tela anuncia "Limite de trabalho em andamento excedido". Colunas terminais não têm limite. Limite por raia fica para a Fase 2.

**Aceite.** **Dado** a coluna "Em atendimento" de "Redes" com limite 4 e 4 cartões, **Quando** Rafael arrasta o quinto cartão, **Então** a movimentação acontece e a coluna mostra "5 de 4" com o ícone de alerta.

### RN-707. Limite de WIP que bloqueia, com exceção P1 (Fase 2)

**Regra.** O coordenador pode marcar o limite como bloqueante. Coluna no limite recusa novas entradas por arrasto, por mudança de estado na tela e por API, com a mensagem "Coluna Em atendimento no limite (4 de 4)". Exceções que sempre entram: registro com prioridade P1, incidente grave (RN-175) e transições feitas pelo sistema (reabertura, retorno de `em_espera` por resposta do usuário, RN-315). Cada entrada por exceção fica na atividade do registro.

**Aceite.** **Dado** a coluna "Em atendimento" de "Redes" com limite bloqueante 4 e 4 cartões, **Quando** Rafael assume o INC0004530 com prioridade P1, **Então** a entrada é aceita, a coluna mostra "5 de 4" e a atividade registra "Entrada acima do limite por prioridade P1".

### RN-708. Arrastar executa a transição do workflow (MVP)

**Regra.** Soltar um cartão em outra coluna executa a mesma transição da tela, com as mesmas guardas, a mesma conferência de permissão e o controle de versão otimista (RN-018). Ao iniciar o arrasto, as colunas sem transição permitida a partir do estado atual e para o papel da pessoa ficam desabilitadas. Se a transição exige dado (motivo de espera, código e solução de resolução, motivo de não conclusão), abre o diálogo antes de gravar; cancelar o diálogo devolve o cartão. Se o servidor recusar (registro alterado por outra pessoa, guarda não atendida), o cartão volta à posição atualizada com a mensagem da recusa.

**Aceite.** **Dado** o INC0004512 em `novo`, **Quando** Rafael começa a arrastar o cartão, **Então** a coluna "Concluído" fica desabilitada; **Quando** ele solta em "Em espera", **Então** abre o diálogo "Motivo da espera" e o cartão só muda de coluna depois da escolha.

### RN-709. Mover pelo teclado (MVP)

**Regra.** Todo movimento possível por arrasto existe também pelo teclado: com o foco no cartão, a ação "Mover para" lista só as colunas e raias válidas da RN-708 e da RN-705. O resultado é anunciado em região viva ("INC0004514 movido para Em atendimento") e o foco permanece no cartão (RNF-059, RNF-064).

**Aceite.** **Dado** o foco no cartão do INC0004514 em `novo`, **Quando** Rafael aciona "Mover para", **Então** a lista oferece "Em atendimento" e "Em espera" e não oferece "Concluído".

### RN-710. Quadro em tempo real (MVP)

**Regra.** Mudança feita por outra pessoa, pelo sistema ou por integração em registro visível no quadro aparece no quadro aberto em até 5 segundos no percentil 95 (RNF-009), sem recarregar. O cartão que a pessoa está arrastando não é movido pela atualização; ao soltar, vale a RN-708. O canal de tempo real só entrega eventos de registros que a pessoa pode ler, com as mesmas regras das consultas. Se o canal cair, o quadro mostra "Atualização automática interrompida. Recarregando a cada 30 segundos" e passa a consultar a cada 30 segundos até reconectar.

**Aceite.** **Dado** Juliana e Rafael com o quadro de "Redes" aberto, **Quando** Rafael move o INC0004512 para "Em espera", **Então** o cartão muda de coluna na tela de Juliana em até 5 segundos.

### RN-711. Conteúdo do cartão (MVP)

**Regra.** O cartão mostra número, título (até duas linhas), tipo, prioridade (rótulo e cor), responsável (iniciais com nome acessível), indicador do relógio de SLA mais urgente da pessoa que vê (tempo restante, ícone e cor; "SLA em risco" a partir de 75%, RN-324 e RN-742), quantidade de tarefas abertas, selo de incidente grave e selo "Demonstração" para registros de lote (RN-660). Registro sensível mostra o cartão só para quem pode lê-lo (RN-030). O cartão nunca mostra trecho de nota.

**Aceite.** **Dado** o INC0004512 com 85% do SLA de resolução consumido, **Quando** aparece no quadro, **Então** o cartão mostra "Vence em 36 min" com ícone de relógio e o texto acessível "SLA de resolução em risco, vence em 36 minutos".

### RN-712. Filas prontas e ordenação padrão (MVP)

**Regra.** As filas prontas são "Atribuídos a mim", "Do meu grupo sem responsável", "Do meu grupo", "Do meu grupo e subgrupos" (quando há herança, RN-523), "Minhas tarefas" e "Minhas aprovações". A fila de grupo segue RN-528. Ordem padrão: menor prazo de SLA em curso primeiro, depois prioridade, depois `criado_em` mais antigo; registro sem relógio vai para o fim do seu nível de prioridade. A ordenação por coluna escolhida pela pessoa só aceita colunas de uma lista fechada no servidor; valor fora da lista volta ao padrão sem erro (RNF-028).

**Aceite.** **Dado** o INC0004512 (P2, vence em 40 min) e o INC0004514 (P3, vence em 3 h) no grupo "Service Desk N1", **Quando** Rafael abre "Do meu grupo", **Então** o INC0004512 aparece antes do INC0004514.

### RN-713. Paginação das filas (MVP)

**Regra.** Filas e listas carregam 50 linhas por página por padrão (parâmetro `itens_por_pagina`, de 10 a 100, RN-544), com paginação por cursor (a página seguinte começa depois da última chave da anterior), nunca por deslocamento. O total da fila é mostrado como número exato até 1.000 e como "mais de 1.000" acima disso.

**Aceite.** **Dado** a fila "Do meu grupo" com 132 registros, **Quando** Rafael abre a fila, **Então** vê 50 linhas, o total "132" e o botão "Carregar mais 50".

### RN-714. Ações em lote (MVP)

**Regra.** Uma ação em lote (atribuir, reatribuir grupo, mudar prioridade, adicionar nota) aceita no máximo 100 registros. Cada registro é validado e gravado individualmente, com as mesmas regras da ação unitária; o lote não é tudo ou nada. O resultado lista quantos foram alterados e, para cada falha, o número e o motivo. Mudar prioridade em lote exige papel de coordenador nos grupos dos registros (RN-302, RN-522).

**Aceite.** **Dado** 10 INC selecionados, 2 deles fechados, **Quando** Juliana reatribui todos para "Redes", **Então** 8 são reatribuídos e a mensagem diz "8 alterados. 2 não alterados: INC0004501 e INC0004503 estão fechados".

### RN-715. Listas e quadros salvos pessoais (MVP)

**Regra.** A pessoa salva combinações de filtros, ordenação, raias e colunas como visão pessoal (`visoes_salvas`, formato `lista`, `kanban` ou `calendario`), até 30 por pessoa, com nome de 1 a 80 caracteres. Os filtros ficam também na URL, para compartilhar o endereço; quem abre um endereço compartilhado vê só os registros a que tem acesso. Uma visão pode ser marcada como padrão da pessoa para aquele formato.

**Aceite.** **Dado** Juliana com 30 visões salvas, **Quando** tenta salvar a 31ª, **Então** vê "Você atingiu o limite de 30 visões salvas. Exclua uma para salvar outra." e nada é gravado.

### RN-716. Visões compartilhadas com o grupo (Fase 2)

**Regra.** O coordenador compartilha uma visão com um grupo que coordena (`visoes_salvas.compartilhada_grupo_id`). Membros do grupo veem a visão no menu, sem poder editá-la; cada um vê só os registros a que tem acesso. Quem deixa o grupo deixa de ver a visão. O limite de WIP continua sendo do grupo (RN-706), não da visão.

**Aceite.** Escrito quando entrar numa spec.

### RN-717. Configuração do kanban em dois níveis (MVP)

**Regra.** O administrador configura as visões globais em `/administracao/kanban`: mapeamento das colunas normalizadas (RN-701), janela dos estados terminais por tipo (RN-704) e os padrões de fábrica de raia e colunas exibidas. O coordenador configura o quadro de cada grupo que coordena pela tela do kanban, em `/kanban/visoes`, sem acesso à administração: limites de WIP por coluna (RN-706), raia padrão (RN-705) e colunas exibidas. A configuração do grupo vale para todos os membros e prevalece sobre o padrão global; ela não muda as visões pessoais (RN-715). Compartilhar uma visão pessoal com o grupo continua na Fase 2 (RN-716). Decisão da orquestração (P-049). No banco, o WIP fica em `limites_wip` e a raia padrão e as colunas em `configuracoes_kanban_grupo`, uma linha por grupo. A RLS das duas deixa ler os membros do grupo, o administrador e o auditor, e deixa gravar só quem coordena o grupo (`privado.coordena_grupo`, conferido no banco) ou o administrador; em instalação mista, o perfil do lote só lê e grava quadro de grupo do lote (restritiva da seção 5.15 de politicas-rls.md). Toda mudança vai para a auditoria.

**Aceite.** **Dado** Juliana coordenadora de "Redes" e não administradora, **Quando** muda a raia padrão do quadro de "Redes" para "por responsável" em `/kanban/visoes`, **Então** todos os membros de "Redes" passam a abrir o quadro com raias por responsável, o quadro de "Infraestrutura N2" não muda e `/administracao/kanban` continua negado a ela.

### RN-718 e RN-719. Reservadas

## 2. Base de conhecimento (RN-720 a RN-739)

### RN-720. Estados e publicação do artigo (MVP)

**Regra.** O artigo segue os estados `rascunho`, `publicado` e `arquivado` (glossário). No MVP não há fluxo de aprovação (P-011): publica quem tem acesso de atendimento ao tipo KB pelo grupo da categoria do artigo (RF-327) e o administrador. Para publicar, o artigo precisa de título, corpo, categoria e visibilidade. O número KB segue P-005 e é atribuído na criação do rascunho.

**Aceite.** **Dado** o rascunho KB0000151 sem categoria, **Quando** Rafael clica "Publicar", **Então** vê "Escolha uma categoria antes de publicar" e o artigo continua em `rascunho`.

### RN-721. Versões do artigo (MVP)

**Regra.** Cada publicação grava uma versão com autor, data e corpo. Editar um artigo publicado trabalha num rascunho de nova versão; leitores continuam vendo a versão publicada até a próxima publicação. Restaurar uma versão antiga cria uma versão nova com aquele conteúdo; nenhuma versão é apagada.

**Aceite.** **Dado** o KB0000150 publicado na versão 3, **Quando** Rafael edita o texto e salva sem publicar, **Então** o solicitante continua lendo a versão 3 e o artigo mostra aos agentes "Há um rascunho da versão 4".

### RN-722. Visibilidade do artigo (MVP)

**Regra.** Cada artigo tem uma visibilidade (`artigos.visibilidade`):

| Valor | Quem lê | Onde aparece |
| --- | --- | --- |
| `interno` (padrão) | Agentes e papéis superiores; auditor | Console interno, busca global, sugestão ao agente |
| `portal` | Além dos anteriores, usuários autenticados dos portais escolhidos (`artigos_portais`) que estão no público do portal (RN-051) | Portais escolhidos e busca do portal |
| `publico` | Além dos anteriores, visitante anônimo dos portais escolhidos que estejam marcados como públicos (RN-053, P-007) | Portais públicos escolhidos, sem login |

A visibilidade é conferida no servidor e na RLS em toda leitura (página, busca, sugestão, link em nota, API). Artigo `rascunho` ou `arquivado` nunca é lido por quem não é agente.

**Aceite.** **Dado** o KB0000150 com visibilidade `portal` no portal "Central de TI", **Quando** um visitante anônimo abre a URL do artigo, **Então** é levado ao login; **Dado** o mesmo artigo como `publico` num portal público, **Quando** o mesmo visitante abre a URL, **Então** lê o artigo.

### RN-723. Tornar público é ato explícito (MVP)

**Regra.** Mudar a visibilidade para `publico` pede confirmação com o texto "Este artigo ficará visível para qualquer pessoa na internet no portal Central de TI. Confirme que ele não contém nomes, endereços internos, senhas ou dados pessoais." e grava na auditoria quem, quando e de qual visibilidade para qual. Voltar para `interno` ou `portal` vale na próxima requisição. Artigo de erro conhecido nasce `interno` (RN-207).

**Por quê.** Portal público expondo artigo interno é o risco R-006.

**Aceite.** **Dado** o KB0000152 `interno`, **Quando** Rafael muda para `publico` e confirma, **Então** a auditoria registra "Visibilidade de KB0000152: interno para publico, por Rafael Souza às 14:05".

### RN-724. O artigo não abre registros (MVP)

**Regra.** O artigo nunca expõe dado de registro vinculado a quem não pode lê-lo: o PRB ligado ao erro conhecido e os registros que usaram o artigo aparecem como links só para quem pode abri-los; para os demais, a seção não aparece (nem contagem por registro). A contagem total de usos (RN-728) é exibida só para agentes.

**Aceite.** **Dado** o KB0000150 de erro conhecido ligado ao PRB0000087, **Quando** a solicitante Carla Mendes lê o artigo no portal, **Então** não vê o número do problema nem a lista de incidentes vinculados.

### RN-725. Erro conhecido ligado a problema (MVP)

**Regra.** O artigo marcado como erro conhecido (`artigos.erro_conhecido = true`) tem campos sintomas, causa e solução de contorno e exige `problema_id` apontando para um PRB não cancelado. Um PRB tem no máximo um artigo de erro conhecido publicado. A publicação leva o PRB a `erro_conhecido` conforme RN-207; a busca e a sugestão dão destaque ao selo "Erro conhecido" conforme RN-208; o fechamento do PRB dispara a sugestão de atualizar ou arquivar conforme RN-218.

**Aceite.** **Dado** um artigo marcado como erro conhecido sem PRB, **Quando** o agente tenta publicar, **Então** vê "Ligue o erro conhecido a um problema"; **Dado** o PRB0000087 já com o KB0000150 publicado como erro conhecido, **Quando** outro agente tenta publicar um segundo erro conhecido para o mesmo PRB, **Então** vê "O PRB0000087 já tem o erro conhecido KB0000150. Atualize o artigo existente."

### RN-726. Sugestão de artigos (MVP)

**Regra.** Enquanto a pessoa digita o título em "Relatar um problema" no portal (RF-014) ou no registro de incidente pelo agente (RF-080), o FeedSM sugere até 5 artigos publicados e visíveis a ela, buscados por texto completo (dicionário `portuguese`) no título, resumo e palavras-chave, a partir de 3 caracteres e depois de 400 ms sem digitar. Artigos de erro conhecido do mesmo serviço informado vêm primeiro. No registro de incidente, os sugeridos também aparecem na página do INC.

**Aceite.** **Dado** o KB0000150 "VPN desconecta a cada 10 minutos", publicado como `portal` na "Central de TI", **Quando** Carla digita "vpn caindo" no portal, **Então** o artigo aparece entre as sugestões, com o selo "Erro conhecido" se for o caso.

### RN-727. Desvio por artigo (MVP)

**Regra.** Conta um desvio quando a pessoa abre um artigo sugerido em "Relatar um problema" e clica "Isso resolveu meu problema" sem enviar o formulário. O desvio grava artigo, portal e data, sem identificar a pessoa no indicador. O painel operacional mostra os desvios por artigo nos últimos 30 dias (RN-745).

**Aceite.** **Dado** Carla na tela "Relatar um problema" com o KB0000150 sugerido, **Quando** abre o artigo e clica "Isso resolveu meu problema", **Então** nenhum INC é criado e o desvio do KB0000150 no painel aumenta em 1.

### RN-728. Vincular artigo a registro (MVP)

**Regra.** O agente vincula um artigo publicado a INC, RITM ou PRB, com a marcação opcional "usado na resolução"; o artigo mostra aos agentes a contagem de usos. Inserir o link do artigo numa nota pública só é aceito se o artigo for legível pelo solicitante e pelo beneficiário do registro (RN-722); caso contrário, o editor avisa "Este artigo é interno e o solicitante não poderá abri-lo" e não insere o link.

**Aceite.** **Dado** o KB0000152 `interno`, **Quando** Rafael tenta inserir o link dele numa nota pública do INC0004512, **Então** vê o aviso e a nota não leva o link.

### RN-729. Arquivamento (MVP)

**Regra.** Arquivar tira o artigo da busca, da sugestão e dos portais; vínculos e versões são preservados. Quem abrir a URL de um artigo arquivado vê "Este artigo foi arquivado" (para solicitante e anônimo, sem o conteúdo; para agentes, com o conteúdo e a data). `arquivado` é terminal e não reabre (RN-012): para reaproveitar o texto, o agente usa "Duplicar como rascunho", que cria um artigo novo com número novo. Arquivar um erro conhecido não muda o estado do PRB.

**Aceite.** **Dado** o KB0000140 arquivado, **Quando** Carla busca o título dele no portal, **Então** não recebe o artigo; **Quando** Rafael usa "Duplicar como rascunho", **Então** nasce o KB0000153 em `rascunho` com o mesmo texto.

### RN-730. Fluxo de revisão e aprovação de artigo (Fase 2)

**Regra.** Publicar passa a exigir aprovação (APR, RN-410) de um revisor do grupo dono da categoria; artigos `publico` exigem dois revisores. O autor não aprova o próprio artigo (RN-415).

**Aceite.** Escrito quando entrar numa spec.

### RN-731. Avaliação e revisão periódica (Fase 2)

**Regra.** "Este artigo ajudou?" com sim ou não e comentário opcional, com lista de piores avaliações para o coordenador. Cada artigo tem data de revisão (padrão 12 meses após a publicação), com lembrete ao autor e lista de artigos vencidos.

**Aceite.** Escrito quando entrar numa spec.

### RN-732 a RN-739. Reservadas

## 3. Relatórios e painéis (RN-740 a RN-759)

### RN-740. Escopo dos dados de todo indicador (MVP)

**Regra.** Todo número, gráfico, lista e exportação é calculado com a identidade de quem vê, sob RLS: só entram registros que a pessoa pode ler, inclusive o filtro de sensíveis (RN-030, RN-031) e o caso da SCTASK (RN-115). Não existe agregado calculado com a secret key e entregue sem filtro. Administrador e auditor veem todos os grupos, exceto o conteúdo sensível que não podem ler (RN-525). Em instalação mista, registros de lote de demonstração ficam fora para usuários reais (RN-665).

**Aceite.** **Dado** o RITM0001340 sensível do grupo "RH Operações", **Quando** Juliana, coordenadora de "Redes", abre o painel operacional com o filtro "todos os grupos que posso ver", **Então** o RITM0001340 não entra em nenhuma contagem.

### RN-741. Backlog (MVP)

**Regra.** Backlog é a quantidade de registros de trabalho em aberto no momento do cálculo: INC em `novo`, `em_atendimento` ou `em_espera`; RITM em `aberto`, `em_atendimento` ou `em_espera`; tarefas em `aberta`, `em_atendimento` ou `em_espera`; PRB em `novo`, `em_analise`, `causa_identificada` ou `erro_conhecido`; CHG em `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao` ou `em_revisao`. Ficam fora e aparecem em contadores próprios: INC e PRB em `resolvido` ("Resolvidos aguardando fechamento"), RITM em `aguardando_aprovacao` ("Aguardando aprovação"), tarefas em `pendente` ("Aguardando etapa anterior") e CHG em `rascunho`. A idade é `agora - criado_em` em dias corridos, nas faixas: menos de 1 dia, de 1 a 3, de 4 a 7, mais de 7.

**Por quê.** INC `resolvido` não é terminal, mas não depende mais do time; contá-lo no backlog inflaria a fila com trabalho já feito.

**Aceite.** **Dado** o grupo "Service Desk N1" com 40 INC em `novo` ou `em_atendimento`, 6 em `em_espera` e 12 em `resolvido`, **Quando** Juliana abre o painel operacional do grupo, **Então** o backlog de incidentes mostra 46 e o contador "Resolvidos aguardando fechamento" mostra 12.

### RN-742. SLA em risco e violados hoje (MVP)

**Regra.** Um relógio está "em risco" quando está `em_curso` e o tempo decorrido (descontadas as pausas) é igual ou maior que 75% da meta e menor que 100%, mesmo limiar da RN-324. Relógio `pausado` não entra em "em risco" e aparece em contador próprio. "Violados hoje" conta os relógios com `violado_em` desde as 00h00 do dia no fuso da instalação (RN-320). O painel mostra os dois números separados por métrica (resposta, resolução) e por nível (pedido, tarefa, RN-309). Um registro com dois relógios em risco conta uma vez em "Registros em risco".

**Aceite.** **Dado** o INC0004512 com meta de resolução de 8 h úteis e 6 h 10 min decorridas, **Quando** o painel calcula, **Então** o INC entra em "SLA de resolução em risco"; **Dado** o mesmo INC pausado em `aguardando_usuario`, **Quando** o painel recalcula, **Então** ele sai de "em risco" e entra em "Pausados".

### RN-743. Cumprimento de SLA (MVP)

**Regra.** O percentual de cumprimento segue a RN-332: relógios parados no período com `cumprido`, divididos pelos parados no período com `cumprido` ou `violado`; `cancelado` fica fora. O painel operacional mostra os últimos 30 dias por definição de SLA.

**Aceite.** **Dado** 200 relógios de resolução parados em novembro, 184 cumpridos, 14 violados e 2 cancelados, **Quando** o painel calcula novembro, **Então** mostra 92,9%.

### RN-744. Volume criado e resolvido (MVP)

**Regra.** "Criados" conta registros por `criado_em` no dia (fuso da instalação). "Resolvidos" conta a primeira entrada no estado de resolução do tipo: `resolvido` para INC e PRB, `concluido` ou `nao_concluido` para RITM, `concluida` ou `nao_concluida` para tarefas, `fechada` para CHG. Reabertura seguida de nova resolução não conta de novo. Cancelados e rejeitados ficam fora dos dois números e aparecem em "Cancelados". O volume por canal usa `tarefas.canal_abertura`. O gráfico padrão cobre os últimos 14 dias.

**Aceite.** **Dado** o INC0004512 resolvido em 03/12, reaberto em 04/12 e resolvido de novo em 05/12, **Quando** o painel mostra os resolvidos de 03/12 a 05/12, **Então** o INC0004512 conta só em 03/12.

### RN-745. Outros indicadores do painel operacional (MVP)

**Regra.** Definições: "Abertos por prioridade" é o backlog (RN-741) por prioridade; "Sem responsável" é o backlog com `responsavel_id` vazio; "Incidentes graves ativos" são INC com a marca de grave e estado não terminal diferente de `resolvido`; "Aprovações pendentes há mais de 2 dias úteis" são APR `pendente` criadas há mais de 2 dias úteis no calendário padrão (RN-318); "Desvios por artigo" segue a RN-727, últimos 30 dias. Cada número é um link para a fila filtrada que reproduz exatamente a contagem.

**Aceite.** **Dado** o cartão "Sem responsável: 7" no painel de "Service Desk N1", **Quando** Juliana clica no número, **Então** a fila filtrada abre com exatamente 7 registros.

### RN-746. Atualização do painel (MVP)

**Regra.** O painel operacional recalcula a cada 60 segundos ou ao receber evento de tempo real, o que vier primeiro, e mostra "Atualizado às 14:32". Filtros (grupo, tipo, serviço, período: hoje, 7 dias, 30 dias ou intervalo de até 13 meses) ficam na URL. O painel do agente (`/paineis/meu-trabalho`) segue a mesma regra, restrito aos registros e tarefas atribuídos à pessoa.

**Aceite.** **Dado** o painel aberto às 14:32, **Quando** um novo INC chega ao grupo às 14:32:20, **Então** até 14:33:32 o backlog aumenta em 1 e o carimbo é atualizado.

### RN-747. MTTR (Fase 2)

**Regra.** O tempo médio de resolução de incidentes de um período considera os INC que foram a `fechado` no período, exceto os fechados como duplicados (código `duplicado`, RN-024). Para cada INC, o tempo vai de `criado_em` até a última entrada em `resolvido` antes do fechamento: uma reabertura soma o tempo até a nova resolução. O painel mostra duas medidas: MTTR corrido (horas corridas, com pausas) e MTTR de SLA (tempo decorrido do relógio de resolução do nível pedido, em horas do calendário e sem pausas). Ao lado da média aparece a mediana. Corte por prioridade e por grupo atribuído no fechamento.

**Aceite.** **Dado** o INC0004512 criado às 08h00 de 02/12, resolvido às 12h00 de 02/12, reaberto e resolvido de novo às 16h00 de 03/12, e fechado em 06/12, **Quando** o MTTR de dezembro é calculado, **Então** o INC entra com 32 horas corridas.

### RN-748. Tempo médio de primeira resposta (Fase 2)

**Regra.** Média do tempo decorrido dos relógios de resposta (RN-312) parados no período, com pausas descontadas, por prioridade e grupo. Relógio cancelado fica fora.

**Aceite.** Escrito quando entrar numa spec.

### RN-749. Reabertura e recorrência (Fase 2)

**Regra.** O painel gerencial mostra dois indicadores, com nomes distintos para não confundir com a reincidência de alerta das integrações (RN-572):

| Indicador | Numerador | Denominador |
| --- | --- | --- |
| Taxa de reabertura | INC fechados no período com `reaberturas` maior que zero | INC fechados no período, exceto duplicados |
| Taxa de recorrência | INC fechados no período para os quais existe outro INC do mesmo solicitante e do mesmo serviço principal criado até 7 dias corridos depois do fechamento | Mesmo denominador |

O INC reincidente por alerta (RN-572) conta como reabertura quando o INC original é reaberto e como recorrência quando nasce um INC novo.

**Aceite.** **Dado** 100 INC fechados em novembro, 6 com reabertura e 4 seguidos de novo INC do mesmo solicitante e serviço em até 7 dias, **Quando** o painel gerencial calcula novembro, **Então** mostra taxa de reabertura 6% e taxa de recorrência 4%.

### RN-750. Taxa de sucesso de mudança (Fase 2)

**Regra.** CHG que foram a `fechada` no período com `resultado` em `sucesso` ou `sucesso_com_ressalvas`, divididas pelas CHG fechadas no período com qualquer resultado (`sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`). CHG `cancelada` fica fora. O painel mostra a taxa por tipo (padrão, normal, emergencial) e a quebra dos quatro resultados, para que `sucesso_com_ressalvas` fique visível.

**Aceite.** **Dado** 30 CHG fechadas em novembro: 24 `sucesso`, 2 `sucesso_com_ressalvas`, 3 `falha` e 1 `revertida`, **Quando** o painel calcula, **Então** mostra 86,7% (26 de 30) e a quebra 24, 2, 3 e 1.

### RN-751. Incidentes causados por mudança (Fase 2)

**Regra.** Dois números a partir de `vinculos_tarefas` com tipo `causado_por` de INC para CHG (RN-023, RN-282): (a) quantidade de INC criados no período com esse vínculo; (b) percentual de CHG fechadas no período com ao menos um INC `causado_por`, por tipo de mudança. O vínculo criado depois do fechamento da CHG conta no período da criação do INC.

**Aceite.** **Dado** 30 CHG fechadas em novembro e 3 delas com ao menos um INC vinculado como `causado_por`, **Quando** o painel calcula, **Então** mostra 10% de mudanças que causaram incidente.

### RN-752. Exportação CSV de listas (MVP)

**Regra.** A exportação de filas e listas roda com a identidade de quem exporta (RN-740) e traz só as colunas visíveis na tela. Formato: UTF-8 com BOM, separador ponto e vírgula, datas no fuso da pessoa. Limite: 10.000 linhas por arquivo; acima disso, a exportação é recusada com "A lista tem 12.480 linhas. Filtre para até 10.000." (geração em até 30 segundos, RNF-014). Notas privadas só entram pela RN-358; dados pessoais além de nome e e-mail não entram na exportação padrão. Valores que começam com `=`, `+`, `-`, `@`, tabulação ou retorno de carro recebem um apóstrofo no início. Toda exportação grava na auditoria quem, o filtro e a quantidade de linhas.

**Aceite.** **Dado** a fila "Do meu grupo" de Juliana com 320 registros, 2 deles sensíveis de outro grupo, **Quando** ela exporta, **Então** o arquivo tem 318 linhas e a auditoria registra "Exportação CSV, filtro Do meu grupo, 318 linhas".

### RN-753. Limites de frequência de exportação (MVP)

**Regra.** Cada agente faz até 20 exportações por hora (listas e auditoria somadas); cada titular faz até 3 exportações dos próprios dados por dia (RN-771). Acima disso, a resposta é "Limite de exportações atingido. Tente de novo às 15:10." Os contadores ficam em `eventos_limite`, nunca na memória do processo (RNF-032).

**Aceite.** **Dado** Rafael com 20 exportações entre 14:00 e 14:50, **Quando** pede a 21ª às 14:55, **Então** recebe a mensagem com o horário de liberação e nenhum arquivo é gerado.

### RN-754. Exportação da auditoria (MVP)

**Regra.** Só `administrador` e `auditor` exportam a auditoria (RF-343), até 50.000 linhas por arquivo e com reautenticação, conforme RN-544; a frequência segue a RN-753. Valores anteriores de nota privada só aparecem para quem pode ler notas privadas do registro (RN-004). A própria exportação vira linha de auditoria.

**Aceite.** **Dado** Patrícia Lima, auditora, **Quando** exporta a auditoria de novembro filtrada pelo INC0004512, **Então** o arquivo é gerado e uma nova linha "Exportação da auditoria" com o filtro aparece na auditoria.

### RN-755. Painéis pessoais e relatório agendado (Fase 2)

**Regra.** Painéis montados pela pessoa usam só visões salvas dela (RN-715) e seguem a RN-740. O relatório agendado por e-mail é calculado separadamente para cada destinatário, com a identidade dele; destinatário sem acesso a nenhum dado do relatório não recebe envio. Destinatários são só usuários ativos da instalação.

**Aceite.** Escrito quando entrar numa spec.

### RN-756 a RN-759. Reservadas

## 4. Busca, perfil, preferências e página inicial (RN-760 a RN-779)

### RN-760. Busca com a identidade da pessoa (MVP)

**Regra.** A busca global e a busca do portal rodam com a identidade da pessoa, sob RLS, sobre o texto completo do Postgres (`tsvector`, dicionário `portuguese`, sem acento, P-018). Procuram em número, título, descrição, notas legíveis pela pessoa, artigos legíveis (RN-722) e, para agentes, pessoas. Resultados agrupados por tipo, até 10 por grupo, com "ver todos". Termo com menos de 2 ou mais de 200 caracteres é recusado com orientação.

**Aceite.** **Dado** o termo "vpn", **Quando** Rafael busca, **Então** vê os grupos "Incidentes", "Requisições", "Artigos" e "Pessoas", cada um com até 10 resultados que ele pode abrir.

### RN-761. Nota privada nunca é encontrada por quem não pode lê-la (MVP)

**Regra.** O texto de nota privada fica num índice separado, consultado só para quem pode ler notas privadas do registro (RN-359). Para os demais, um termo presente só em nota privada não devolve o registro, não aparece em trecho de destaque e não altera contagem nem ordem dos resultados. O trecho exibido é sempre extraído de conteúdo legível pela pessoa. Vale também para a API (RN-359) e para o feed (RN-038).

**Aceite.** **Dado** a palavra "senhaprovisoria" escrita só numa nota privada do INC0004512, **Quando** o solicitante João Mendes busca "senhaprovisoria", **Então** a busca não retorna nada; **Quando** Rafael, do grupo do INC, busca o mesmo termo, **Então** encontra o INC0004512 com o trecho marcado "nota privada".

### RN-762. Sensíveis e caso da SCTASK na busca (MVP)

**Regra.** Registro sensível não aparece, nem em contagem, para quem não o pode ler (RN-031). O agente que só atende uma SCTASK encontra o RITM pai, mas não os outros RITM da REQ (RN-115). A busca nunca revela existência por diferença de mensagem: registro sem acesso e registro inexistente dão o mesmo "Nenhum resultado".

**Aceite.** **Dado** a agente Débora, só com a SCTASK0002055 do RITM0001311, **Quando** busca "RITM0001313", **Então** vê "Nenhum resultado".

### RN-763. Ir direto pelo número (MVP)

**Regra.** Termo no formato de número legível, com ou sem zeros à esquerda e sem diferenciar maiúsculas (`INC0004512`, `inc4512`, `RITM1311`), abre direto o registro se a pessoa pode lê-lo; sem acesso, vale a RN-762.

**Aceite.** **Dado** Rafael com acesso ao INC0004512, **Quando** digita "inc4512" e confirma, **Então** abre `/incidentes/INC0004512`.

### RN-764. Busca de pessoas (MVP)

**Regra.** Agentes e papéis superiores encontram pessoas ativas por nome, e-mail ou departamento, vendo nome, e-mail, departamento e cargo; telefone só na página da pessoa. O solicitante não busca pessoas na busca global: escolhe beneficiário pelo seletor do formulário, que mostra nome e departamento e exige ao menos 3 caracteres. Pessoas desativadas aparecem só para administrador, com o selo "Inativo".

**Aceite.** **Dado** Carla no portal, **Quando** busca "Letícia" na busca global, **Então** não recebe resultados do tipo pessoa.

### RN-765. Página inicial (MVP)

**Regra.** A página inicial segue a RN-040 (escolha da pessoa entre "Meu feed", "Painéis" e "Portal") e a RN-041 (padrão por papel). Em "Painéis", a pessoa escolhe qual: o painel do agente (`/paineis/meu-trabalho`, padrão) ou o painel operacional. A escolha fica em `perfis.pagina_inicial` e `perfis.portal_inicial_id`.

**Aceite.** **Dado** Juliana com página inicial "Painéis" e o painel operacional escolhido, **Quando** entra pela raiz, **Então** abre `/paineis/operacional`.

### RN-766. Tema (MVP)

**Regra.** Tema claro, escuro ou "seguir o sistema" (padrão). A escolha fica no perfil e numa cookie sem dado pessoal, para ser aplicada antes da primeira pintura. A marca da instalação e dos portais tem variantes para os dois temas, com contraste conferido nos dois (RNF-061).

**Aceite.** **Dado** Rafael com tema escuro, **Quando** abre o FeedSM noutro navegador e faz login, **Então** a interface fica escura a partir da primeira página depois do login.

### RN-767. Densidade (MVP)

**Regra.** Densidade "Confortável" (padrão) ou "Compacta" para filas, kanban e listas. A compacta não reduz alvo de toque abaixo de 24 px nem fonte abaixo de 14 px (RNF-062, RNF-073). A preferência vale em todos os dispositivos da pessoa.

**Aceite.** **Dado** Rafael com densidade compacta, **Quando** abre a fila, **Então** as linhas ficam mais baixas e nenhum botão tem área menor que 24 por 24 px.

### RN-768. Fuso e formato pessoais (MVP)

**Regra.** Datas e horas aparecem no fuso da pessoa (`perfis.fuso`); vazio, vale o da instalação (P-014). Prazos de SLA mostram também o horário no fuso do calendário quando ele difere do da pessoa ("17:00 (18:00 em São Paulo)"). Gravação sempre em UTC (RN-014).

**Aceite.** **Dado** Rafael com fuso `America/Manaus` e um INC que vence às 18:00 no calendário de São Paulo, **Quando** abre o INC, **Então** vê "Vence às 17:00 (18:00 em São Paulo)".

### RN-769. O que a pessoa edita no próprio perfil (MVP)

**Regra.** A pessoa edita foto, telefone, nome de exibição, página inicial, tema, densidade, fuso, preferências de notificação (RN-452) e atalhos. Nome legal, e-mail, cargo, departamento, gestor e localização vêm do administrador ou do SSO; o perfil mostra "Peça a correção ao administrador" (RN-610). Papéis e grupos aparecem só para leitura.

**Aceite.** **Dado** Carla com SSO da Microsoft, **Quando** tenta editar o cargo, **Então** o campo está em leitura com a orientação de correção.

### RN-770. Preferências valem na hora (MVP)

**Regra.** Mudança de preferência é gravada no servidor e aplicada sem recarregar a página. Em outra aba aberta, vale a partir da próxima navegação.

**Aceite.** **Dado** Rafael trocando a densidade para compacta, **Quando** salva, **Então** a fila aberta muda de densidade sem recarregar.

### RN-771. Exportar os próprios dados (MVP)

**Regra.** "Exportar meus dados" gera JSON com o conteúdo da RN-611 (perfil, preferências, registros de que a pessoa é solicitante ou beneficiária, notas públicas que escreveu ou recebeu, respostas de formulário), com a consulta feita pelo identificador da sessão, nunca por parâmetro. Notas privadas não entram (P-028); a encarregada de dados pode complementar manualmente o atendimento de um pedido formal, com registro na auditoria (RF-352). Limite de 3 exportações por dia por titular (RN-753). Cada exportação grava auditoria.

**Aceite.** **Dado** Carla, **Quando** pede "Exportar meus dados", **Então** recebe um JSON com os registros dela e nenhuma nota privada, e a auditoria registra a exportação.

### RN-772. Limite de submissões por pessoa (MVP)

**Regra.** Cada pessoa autenticada faz até 30 submissões por minuto somando pedidos (carrinho ou "Solicitar agora"), incidentes abertos pelo portal e notas públicas. A 31ª recebe "Muitas solicitações em pouco tempo. Aguarde um minuto." sem perder o que foi digitado. Contador em `eventos_limite` (RNF-032). Integrações têm limites próprios (RN-568 e a tabela de limites da API em `07-integracoes/entrada-api-webhooks-email.md`).

**Por quê.** Nenhum uso humano legítimo passa de 30 por minuto; o limite barra script com sessão roubada sem atrapalhar o atendimento.

**Aceite.** **Dado** um script usando a sessão de Carla para enviar 40 pedidos em 1 minuto, **Quando** chega o 31º, **Então** ele é recusado e os 30 anteriores seguem o fluxo normal.

### RN-773. Atalhos de teclado (MVP)

**Regra.** Atalhos para busca, novo incidente, nota pública, nota privada e navegação entre registros, com tela de ajuda. Atalhos de uma tecla podem ser desligados ou remapeados no perfil (WCAG 2.1.4). O atalho de nota privada abre o editor já marcado como privado e com o aviso visual de nota privada.

**Aceite.** **Dado** Rafael com os atalhos de uma tecla desligados, **Quando** digita "n" fora de um campo de texto, **Então** nada acontece.

### RN-774 a RN-779. Reservadas

## 5. Rastreabilidade

| Regras | Requisitos | Outras referências |
| --- | --- | --- |
| RN-700 a RN-716 | RF-200 a RF-213, RF-351 | `04-workflows/workflows-por-tipo.md` (seção 9), RN-018, RN-523, RN-528 |
| RN-720 a RN-731 | RF-014, RF-017, RF-091, RF-114, RF-280 a RF-290 | RN-207, RN-208, RN-218, P-007, P-011, R-006 |
| RN-740 a RN-755 | RF-300 a RF-308, RF-343 | RN-324, RN-332, RN-358, RN-665, P-012, RNF-014, RNF-032 |
| RN-760 a RN-773 | RF-420 a RF-431, RF-421 | RN-040, RN-041, RN-359, RN-611, P-018, P-028 |
