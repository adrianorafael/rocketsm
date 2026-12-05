# Problemas

Este documento define as regras do gerenciamento de problemas no FeedSM: abertura reativa (a partir de incidentes) e proativa, análise de causa, solução de contorno, publicação do erro conhecido como artigo da base de conhecimento, vínculo com incidentes, tarefas de problema (PTASK), mudança que resolve o problema e fechamento. Faixa de IDs: RN-200 a RN-249. Não existe papel de "gestor de problemas" (P-013): quem conduz é o grupo atribuído, com o coordenador decidindo os pontos de controle.

Estados do PRB (glossário): `novo`, `em_analise`, `causa_identificada`, `erro_conhecido`, `resolvido`, `fechado`, `cancelado`. Terminais: `fechado` e `cancelado`.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Números e nomes são fictícios.

## 1. Abertura

### RN-200. Abertura reativa (MVP)

**Regra.** Um PRB nasce de um INC pela ação "Criar problema" (RN-178), com título, descrição, serviço principal e categoria copiados e o INC já vinculado. Também é aberto quando o agente marca "Criar problema" ao resolver com contorno (RN-162) ou quando o encerramento de incidente grave pede análise de causa (RN-177).

**Aceite.** **Dado** o INC0004700 grave "ERP indisponível", **Quando** o coordenador usa "Criar problema", **Então** nasce o PRB0000090 em `novo` com o INC0004700 vinculado, o serviço "ERP Protheus" e a prioridade calculada pela matriz.

### RN-201. Abertura proativa (MVP)

**Regra.** Agentes e coordenadores abrem PRB sem incidente, a partir de análise de tendência, alerta recorrente, auditoria ou aviso de fornecedor. O campo `origem_problema` registra `reativo` ou `proativo`. Sugestão automática de problema (ex.: 5 ou mais INC do mesmo serviço e categoria em 7 dias) fica para a fase 2.

**Aceite.** **Dado** o coordenador Rafael lendo o painel, **Quando** abre o PRB0000091 "Lentidão recorrente no ERP às segundas" sem incidente vinculado, **Então** o PRB nasce com `origem_problema = proativo`.

### RN-202. Campos do problema (MVP)

**Regra.** Além da base (RN-005): descrição obrigatória, serviço principal obrigatório para sair de `novo` (RN-029), impacto e urgência (prioridade pela matriz, RN-300), causa raiz (texto), método de análise (opcional: "5 porquês", "Ishikawa", "Linha do tempo", "Outro"), solução de contorno (texto), solução definitiva (texto) e artigo de erro conhecido (KB vinculado).

**Aceite.** **Dado** o PRB0000091 em `novo` sem serviço, **Quando** o agente tenta passar a `em_analise`, **Então** recebe "Escolha o serviço principal antes de iniciar a análise."

### RN-203. Grupo e responsável (MVP)

**Regra.** O PRB tem grupo atribuído e responsável como qualquer registro. O coordenador do grupo é quem aprova os pontos de controle: publicar erro conhecido (RN-207), fechar (RN-217) e cancelar (RN-220).

**Aceite.** **Dado** o PRB0000090 do grupo "Sistemas Corporativos", **Quando** um agente comum tenta fechar, **Então** recebe "Só o coordenador do grupo fecha o problema."

## 2. Análise de causa

### RN-204. Início da análise (MVP)

**Regra.** `novo` passa a `em_analise` quando um agente assume o PRB ou move manualmente. Esse momento para o relógio de resposta do PRB (RN-303, RN-312). PRB não tem SLA de resolução padrão.

**Aceite.** **Dado** o PRB0000090 P1 criado às 10h00, **Quando** o agente assume às 12h30, **Então** o PRB vai a `em_analise` e o relógio de resposta para com 2h30 de 4 h.

### RN-205. Causa identificada (MVP)

**Regra.** Passar a `causa_identificada` exige o campo causa raiz preenchido (mínimo 30 caracteres). Os INC vinculados recebem nota privada automática "Causa identificada no PRB0000090".

**Exemplo.** "Rotina de backup do banco do ERP às 9h bloqueia tabelas de faturamento por falta de índice."

**Aceite.** **Dado** o PRB0000090 em `em_analise` com causa raiz vazia, **Quando** o agente tenta passar a `causa_identificada`, **Então** recebe "Descreva a causa raiz para avançar."

### RN-206. Solução de contorno (MVP)

**Regra.** A solução de contorno pode ser registrada em qualquer estado não terminal. Assim que existir, aparece para agentes em todos os INC vinculados, no painel "Problema PRB0000090: contorno disponível", com o botão "Aplicar contorno e resolver", que resolve o INC com o código `solucao_contorno` (RN-162, RN-163) e o texto do contorno como solução editável.

**Aceite.** **Dado** o PRB0000090 com contorno "Reiniciar o serviço de faturamento pelo console", **Quando** o agente abre o INC0004720 vinculado, **Então** vê o painel com o contorno e o botão "Aplicar contorno e resolver".

### RN-207. Erro conhecido publicado como artigo (MVP)

**Regra.** Passar a `erro_conhecido` exige causa raiz, solução de contorno e um artigo de conhecimento (KB) vinculado, publicado e marcado como erro conhecido (P-011). O FeedSM oferece "Gerar artigo de erro conhecido", que cria um KB em `rascunho` com título "Erro conhecido: <título do PRB>", sintomas (descrição do PRB), causa e contorno; o coordenador revisa, escolhe a visibilidade (só agentes, que é o padrão, ou também portais escolhidos) e publica. A transição só é aceita com o artigo em `publicado`.

**Por quê.** Problema sem erro conhecido publicado não ajuda o próximo atendimento (P-011).

**Aceite.** **Dado** o PRB0000090 com causa e contorno e o KB0000160 em `rascunho`, **Quando** o coordenador tenta passar a `erro_conhecido`, **Então** recebe "Publique o artigo KB0000160 antes de registrar o erro conhecido."; **Quando** publica o artigo e repete, **Então** o PRB vai a `erro_conhecido`.

### RN-208. Artigo de erro conhecido e busca (MVP)

**Regra.** Artigos marcados como erro conhecido aparecem com destaque na busca de agentes e nas sugestões ao abrir INC do mesmo serviço. Publicados também em portal, aparecem nas sugestões do formulário "Relatar um problema" (RN-151). O artigo mostra o estado do PRB ("Em análise", "Corrigido") para agentes; o solicitante vê só o texto.

**Aceite.** **Dado** o KB0000160 de erro conhecido do serviço "ERP Protheus" visível só a agentes, **Quando** um agente abre um INC desse serviço, **Então** o artigo aparece no topo das sugestões; **Quando** um solicitante usa o portal, **Então** o artigo não aparece.

### RN-209. Erro conhecido é opcional (MVP)

**Regra.** O PRB pode ir de `causa_identificada` direto a `resolvido`, quando a correção é rápida e não há contorno a divulgar. `erro_conhecido` é recomendado, não obrigatório.

**Aceite.** **Dado** o PRB0000092 em `causa_identificada`, **Quando** o agente resolve com solução definitiva, **Então** a transição é aceita sem artigo.

## 3. Vínculo com incidentes e tarefas

### RN-210. Incidentes vinculados (MVP)

**Regra.** Vários INC apontam para um PRB (RN-021). Vincular INC é permitido em qualquer estado do PRB não terminal. Vincular um INC novo a um PRB `resolvido` notifica o responsável do PRB ("Novo incidente vinculado a problema resolvido: avalie a recorrência", RN-219).

**Aceite.** **Dado** o PRB0000090 `resolvido`, **Quando** o agente vincula o INC0004730, **Então** o responsável do PRB é notificado e o PRB não muda de estado sozinho.

### RN-211. Tarefa de problema (PTASK) (MVP)

**Regra.** O grupo do PRB cria PTASK para investigação ou correção por outros grupos (ex.: "Coletar logs do banco entre 8h e 10h" para "Banco de Dados"). PTASK nasce `aberta`, tem notas privadas, não tem SLA padrão (RN-303) e o agente dela lê o PRB pai e seus incidentes vinculados (sem notas privadas dos INC, que não são do seu grupo).

**Aceite.** **Dado** o PRB0000090, **Quando** o agente cria a PTASK0000033 para "Banco de Dados", **Então** a tarefa nasce `aberta` e o grupo "Banco de Dados" é notificado.

### RN-212. PTASK e resolução do problema (MVP)

**Regra.** O PRB não vai a `resolvido` com PTASK em `aberta`, `em_atendimento` ou `em_espera`; a tela oferece cancelar as tarefas abertas com motivo, como em RN-160.

**Aceite.** **Dado** o PRB0000090 com a PTASK0000033 `em_atendimento`, **Quando** o agente tenta resolver, **Então** recebe "Conclua ou cancele a tarefa PTASK0000033 antes de resolver."

## 4. Resolução e mudança

### RN-213. Resolver o problema (MVP)

**Regra.** Ir para `resolvido` exige solução definitiva (mínimo 30 caracteres) e uma destas evidências: CHG vinculada por `resolve` em `fechada` com resultado `sucesso` ou `sucesso_com_ressalvas`, ou a justificativa "Corrigido sem mudança" (ex.: correção feita pelo fornecedor em SaaS). Sem uma delas, o servidor recusa.

**Aceite.** **Dado** o PRB0000090 sem CHG vinculada, **Quando** o agente tenta resolver sem justificativa, **Então** recebe "Vincule a mudança que corrigiu o problema ou explique por que não houve mudança."

### RN-214. Mudança aberta a partir do problema (MVP)

**Regra.** A ação "Criar mudança" no PRB cria uma CHG em `rascunho` com título, serviço e descrição copiados e o vínculo `resolve` já feito. PRB não tem estado de espera: enquanto a CHG não fecha, ele permanece no estado atual e mostra o painel "Aguardando CHG0000412 (agendada para 15/12/2026 22h00)".

**Aceite.** **Dado** o PRB0000090 em `erro_conhecido`, **Quando** o agente usa "Criar mudança", **Então** nasce a CHG0000420 em `rascunho` com vínculo `resolve` e o PRB mostra o painel com o estado da CHG.

### RN-215. Resolver o problema propõe resolver os incidentes (MVP)

**Regra.** Ao resolver o PRB, o FeedSM lista os INC vinculados que estão em `novo`, `em_atendimento` ou `em_espera` e propõe resolvê-los com o código `resolvido_definitivo` e um texto padrão editável ("O problema que causava este incidente foi corrigido. Se ainda tiver dificuldade, clique em Não foi resolvido."). O agente marca quais resolver (todos marcados por padrão). Cada INC resolvido segue o próprio ciclo de confirmação (RN-165, RN-170); INC já resolvidos ou fechados não são tocados. A ação respeita a permissão: INC de grupos em que o agente não pode resolver são listados, mas não marcados, e seus responsáveis recebem a sugestão.

**Aceite.** **Dado** o PRB0000090 com 5 INC vinculados, 3 em `em_espera` do grupo do agente, 1 de outro grupo e 1 `fechado`, **Quando** o agente resolve o PRB mantendo a seleção, **Então** os 3 vão a `resolvido` com o texto padrão, o responsável do INC do outro grupo recebe a sugestão e o fechado não muda.

### RN-216. Mudança que resolve o problema (MVP)

**Regra.** Quando uma CHG com vínculo `resolve` fecha com sucesso, o responsável do PRB recebe a proposta de resolvê-lo (RN-022). Aceitar abre a tela de resolução com a CHG como evidência (RN-213). Se a CHG fecha com `falha` ou `revertida`, o PRB continua no estado em que estava.

**Aceite.** **Dado** o PRB0000090 com a CHG0000412 vinculada, **Quando** a CHG fecha com `sucesso` e o responsável clica em "Resolver problema" na notificação, **Então** a tela de resolução abre com a CHG0000412 já indicada como evidência.

## 5. Fechamento, reabertura e cancelamento

### RN-217. Fechamento manual após observação (MVP)

**Regra.** O coordenador fecha um PRB `resolvido` depois de um período de observação sem novo incidente vinculado. Padrão: 10 dias úteis, configurável; antes disso, o botão "Fechar problema" exige justificativa. Ao completar o período, o coordenador recebe "PRB0000090 completou 10 dias úteis sem recorrência. Fechar problema?". Não há fechamento automático.

**Por quê.** Problema "resolvido" que volta na semana seguinte não estava resolvido.

**Aceite.** **Dado** o PRB0000090 resolvido há 4 dias úteis, **Quando** o coordenador clica em "Fechar problema", **Então** a tela pede a justificativa "O período de observação de 10 dias úteis ainda não terminou. Explique por que fechar agora."

### RN-218. Artigo de erro conhecido ao fechar (MVP)

**Regra.** Ao resolver o PRB, o artigo de erro conhecido vinculado passa a exibir "Corrigido em <data>, CHG0000412" para agentes e o autor recebe a sugestão de revisar o texto. Arquivar o artigo é decisão manual (o KB vai a `arquivado`).

**Aceite.** **Dado** o KB0000160 vinculado ao PRB0000090, **Quando** o PRB vai a `resolvido`, **Então** o artigo mostra a faixa "Corrigido em 16/12/2026, CHG0000412" para agentes e continua `publicado`.

### RN-219. Reabertura por recorrência (MVP)

**Regra.** Enquanto `resolvido`, o PRB pode voltar a `em_analise` pelo coordenador (RN-012), com nota privada de motivo, tipicamente depois de um INC novo vinculado (RN-210). A causa raiz e as soluções registradas são mantidas para revisão. `fechado` não reabre: o caminho é PRB novo com vínculo `relacionado`.

**Aceite.** **Dado** o PRB0000090 `resolvido` com um INC novo vinculado, **Quando** o coordenador reabre com "Mesmo sintoma após a correção", **Então** o PRB volta a `em_analise` e `reaberturas` passa a 1.

### RN-220. Cancelamento (MVP)

**Regra.** O coordenador cancela PRB em `novo`, `em_analise`, `causa_identificada` ou `erro_conhecido`, com motivo (PRB `resolvido` volta a `em_analise` ou é fechado, RN-217 e RN-219) ("Não é um problema", "Aberto por engano", "Outro"). PTASK abertas são canceladas. Nos INC vinculados, o vínculo é mantido como histórico e os INC recebem nota privada "Problema PRB0000091 cancelado". Duplicado de outro PRB segue RN-024 (vai a `fechado` com código `duplicado`, e os INC vinculados ao duplicado passam para o PRB que fica).

**Aceite.** **Dado** o PRB0000091 com 2 INC vinculados, **Quando** o coordenador o marca como duplicado do PRB0000090, **Então** o PRB0000091 vai a `fechado` com código `duplicado` e os 2 INC passam a apontar para o PRB0000090.

### RN-221 a RN-249. Reservadas
