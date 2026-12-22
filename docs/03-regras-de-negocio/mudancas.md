# Mudanças

Este documento define as regras do gerenciamento de mudanças no FeedSM: os três tipos (padrão, normal e emergencial), a avaliação de risco por questionário, a janela planejada, o calendário de mudanças com detecção de conflito e janelas de congelamento, os planos de implementação, teste e reversão, as tarefas de mudança (CTASK), o resultado e o incidente causado por mudança. Faixa de IDs: RN-250 a RN-299. As regras gerais de aprovação (série, paralelo, rejeição, autoaprovação) estão em [aprovacoes-e-delegacao.md](aprovacoes-e-delegacao.md); aqui ficam só as regras de quem aprova cada mudança.

Estados da CHG (glossário): `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`, `cancelada`. Terminais: `fechada` e `cancelada`. O resultado é um campo à parte: `sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`. Os tipos padrão e emergencial pulam estados do fluxo normal, nunca acrescentam estados (detalhe em [workflows-por-tipo.md](../04-workflows/workflows-por-tipo.md)).

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Números e nomes são fictícios.

## 1. Tipos de mudança

### RN-250. Três tipos (MVP)

**Regra.** Toda CHG tem tipo `padrao`, `normal` ou `emergencial`, escolhido na criação:

| Tipo | Quando usar | Fluxo resumido |
| --- | --- | --- |
| Padrão | Mudança repetitiva de baixo risco, feita a partir de um modelo pré-aprovado | `rascunho`, `agendada`, `em_implementacao`, `em_revisao`, `fechada` |
| Normal | Qualquer mudança que não é padrão nem emergencial | `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada` |
| Emergencial | Restaurar serviço ou corrigir vulnerabilidade antes do próximo comitê | `rascunho`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada` |

O tipo só muda de padrão para normal (RN-253), nunca nos outros sentidos depois de sair de `rascunho`.

**Aceite.** **Dado** a CHG0000412 normal em `avaliacao`, **Quando** o responsável tenta mudar o tipo para padrão, **Então** o servidor recusa com "O tipo da mudança só pode ser alterado no rascunho."

### RN-251. Campos obrigatórios para sair do rascunho (MVP)

**Regra.** Para sair de `rascunho`, a CHG precisa de: título, descrição, justificativa de negócio, serviço principal (RN-029) e serviços afetados (zero ou mais, revisados), responsável (agente), grupo, janela planejada (RN-255), plano de implementação, plano de teste e plano de reversão (RN-257) e questionário de risco respondido (RN-258), exceto na mudança padrão, que herda planos e risco do modelo. Emergencial aceita plano de teste "Não se aplica" com justificativa.

**Aceite.** **Dado** a CHG0000412 normal sem plano de reversão, **Quando** o responsável clica em "Enviar para avaliação", **Então** recebe "Preencha o plano de reversão antes de enviar." e a CHG continua em `rascunho`.

### RN-252. Mudança padrão a partir de modelo pré-aprovado (MVP)

**Regra.** O `gestor_de_mudancas` mantém o catálogo de modelos de mudança padrão: nome, descrição, serviço, planos de implementação, teste e reversão, risco fixo `baixo`, CTASK do modelo, duração máxima da janela e situação (ativo, suspenso, inativo). Ativar um modelo é o ato de pré-aprovação, auditado com nome e data. Uma CHG padrão só nasce de modelo ativo e vai de `rascunho` direto para `agendada` quando o responsável escolhe a janela ("Agendar mudança"), sem avaliação nem APR.

**Exemplo.** Modelo "Reinício programado do servidor de arquivos", janela máxima de 30 minutos.

**Aceite.** **Dado** o modelo ativo "Reinício programado do servidor de arquivos", **Quando** o agente cria a CHG0000430 a partir dele e escolhe a janela de sábado 12/12/2026 das 22h00 às 22h30, **Então** a CHG vai a `agendada` sem nenhuma APR e mostra "Pré-aprovada pelo modelo, ativado por Cláudio Nogueira em 02/11/2026".

### RN-253. Desvio do modelo vira mudança normal (MVP)

**Regra.** Na CHG padrão, os planos e o risco vêm do modelo e são só leitura. Para alterar qualquer um deles, ou para usar janela maior que a máxima do modelo, o responsável usa "Converter em mudança normal", que muda o tipo, libera os campos e exige o fluxo normal completo. A conversão só é permitida em `rascunho`.

**Aceite.** **Dado** a CHG0000430 padrão em `rascunho` com janela máxima de 30 minutos, **Quando** o responsável escolhe uma janela de 2 horas, **Então** recebe "A janela passa do máximo do modelo (30 min). Reduza a janela ou converta em mudança normal."

### RN-254. Desempenho do modelo padrão (MVP)

**Regra.** Toda CHG padrão fechada com `falha` ou `revertida` notifica o `gestor_de_mudancas`. Com duas dessas num período de 90 dias, o modelo é suspenso automaticamente e não gera novas CHG até o gestor reativá-lo com justificativa.

**Por quê.** A pré-aprovação vale enquanto o risco for de fato baixo.

**Aceite.** **Dado** o modelo com uma CHG revertida em 10/11/2026, **Quando** outra CHG do modelo fecha com `falha` em 05/12/2026, **Então** o modelo vai a "suspenso" e o botão "Criar a partir deste modelo" some.

## 2. Janela, planos e risco

### RN-255. Janela planejada (MVP)

**Regra.** A janela planejada tem início e fim (data e hora, gravadas em UTC, exibidas no fuso da pessoa, RN-014), com fim depois do início e duração máxima de 72 horas. A janela é obrigatória para sair de `rascunho` e aparece no calendário de mudanças (RN-261).

**Aceite.** **Dado** uma CHG com início em 15/12/2026 22h00 e fim em 15/12/2026 21h00, **Quando** o responsável salva, **Então** recebe "O fim da janela precisa ser depois do início."

### RN-256. Antecedência mínima da mudança normal (MVP)

**Regra.** Uma CHG normal precisa chegar a `aguardando_aprovacao` pelo menos 3 dias úteis antes do início da janela (configurável). Fora desse prazo, o `gestor_de_mudancas` pode aceitar com justificativa ("Aceitar fora do prazo"), ou a mudança deve ser emergencial, se cumprir o critério.

**Aceite.** **Dado** a CHG0000412 normal com janela na quinta 10/12/2026 22h00, **Quando** o gestor tenta enviar para aprovação na terça 08/12/2026, **Então** recebe "Faltam menos de 3 dias úteis para a janela. Justifique para aceitar fora do prazo."

### RN-257. Planos de implementação, teste e reversão (MVP)

**Regra.** Os três planos são textos (até 20.000 caracteres cada) com anexos. O plano de reversão precisa dizer como voltar ao estado anterior e quanto tempo leva ("tempo estimado de reversão" em minutos, obrigatório); se a reversão não é possível, o texto diz isso e a pergunta 5 do questionário recebe a pontuação máxima (RN-258).

**Aceite.** **Dado** o plano de reversão preenchido sem tempo estimado, **Quando** o responsável envia para avaliação, **Então** recebe "Informe o tempo estimado de reversão em minutos."

### RN-258. Questionário de risco (MVP)

**Regra.** O risco das mudanças normal e emergencial vem de um questionário de cinco perguntas com pontuação:

| # | Pergunta | Respostas e pontos |
| --- | --- | --- |
| 1 | Quantos usuários podem ser afetados se algo der errado? | Menos de 50: 0. De 50 a 500: 2. Mais de 500: 4 |
| 2 | Criticidade do serviço principal | Preenchida pelo cadastro do serviço: baixa 0, média 2, alta 4 |
| 3 | A mudança causa indisponibilidade planejada? | Não: 0. Sim: 3 |
| 4 | Esta mudança já foi feita antes neste ambiente? | Sim, com sucesso: 0. Sim, com problemas: 2. Nunca: 3 |
| 5 | A reversão foi testada? | Sim: 0. É possível, mas não foi testada: 2. Não é possível reverter: 4 |

**Por quê.** Questionário curto e com pontos é previsível, explicável ao comitê e testável (D-024).

**Aceite.** **Dado** respostas "Mais de 500" (4), serviço de criticidade alta (4), "Sim" (3), "Nunca" (3) e "É possível, mas não foi testada" (2), **Quando** o questionário é salvo, **Então** a pontuação é 16 e o risco é `alto`.

### RN-259. Faixas de risco (MVP)

**Regra.** Pontuação de 0 a 5: risco `baixo`; de 6 a 11: `medio`; de 12 a 18: `alto`. O `gestor_de_mudancas` pode, em `avaliacao`, subir o risco calculado com justificativa; nunca baixar.

**Aceite.** **Dado** uma CHG com pontuação 5 (risco baixo), **Quando** o gestor sobe para `medio` com "Coincide com fechamento contábil", **Então** o risco gravado é `medio`, com a pontuação e a justificativa visíveis.

### RN-260. Recalcular o risco (MVP)

**Regra.** Se o serviço principal ou as respostas mudarem enquanto a CHG estiver em `rascunho` ou `avaliacao`, o risco é recalculado. Em `aguardando_aprovacao` ou depois, as respostas ficam bloqueadas; mudá-las exige devolver a CHG a `rascunho` (RN-271).

**Aceite.** **Dado** a CHG0000412 em `aguardando_aprovacao`, **Quando** o responsável tenta editar a pergunta 3, **Então** o campo está bloqueado com "Para alterar o risco, devolva a mudança para rascunho."

## 3. Calendário, conflito e congelamento

### RN-261. Calendário de mudanças (MVP)

**Regra.** O calendário mostra, por dia, semana e mês, as CHG em `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao` e `em_revisao` com a janela, o tipo, o risco, o serviço e a marca de conflito, além das janelas de congelamento. Filtros por serviço, grupo, tipo e risco. Agentes veem todas as CHG que podem ler; o solicitante não vê o calendário.

**Aceite.** **Dado** 4 CHG agendadas na semana de 14/12/2026, **Quando** o gestor abre a semana no calendário, **Então** vê as 4 nas respectivas janelas, com cor por risco e texto do risco no cartão.

### RN-262. Detecção de conflito (MVP)

**Regra.** Duas CHG estão em conflito quando compartilham pelo menos um serviço (principal ou afetado) e suas janelas se sobrepõem (início de uma antes do fim da outra e vice-versa), considerando as CHG em `avaliacao`, `aguardando_aprovacao`, `agendada` e `em_implementacao`. O conflito é calculado ao salvar a janela ou os serviços e mostrado nas duas CHG e no calendário. Conflito não bloqueia: para avançar de estado com conflito, quem avança marca "Ciente do conflito com CHG0000415" e escreve a justificativa, que o comitê vê na aprovação.

**Emenda E1 (spec 0026, questão decidida 8).** Duas CHG só estão em conflito quando são do mesmo lote: a CHG do lote de demonstração nunca conflita com CHG real, nem a real com a de demonstração, nem as de lotes de demonstração diferentes. Os lotes são isolados, e o conflito entre eles vazaria a existência da CHG de um lado para o outro. Quem vê o conflito vê só as CHG que pode ver; as outras aparecem como contagem, sem número nem título ("Há mais 1 mudança em conflito que você não pode ver."), e a ciência do conflito é pedida também quando só há conflito oculto.

**Aceite.** **Dado** a CHG0000415 agendada para 15/12/2026 das 22h00 às 23h30 no serviço "ERP Protheus", **Quando** a CHG0000412 é salva com janela das 23h00 às 01h00 de 16/12 e serviço afetado "ERP Protheus", **Então** as duas recebem a marca "Conflito" e o envio da CHG0000412 para avaliação pede a justificativa.

### RN-263. Janela de congelamento (MVP)

**Regra.** O `gestor_de_mudancas` e o administrador cadastram janelas de congelamento: nome, início, fim, abrangência (todos os serviços ou uma lista) e motivo (ex.: "Fechamento contábil de dezembro", de 28/12/2026 a 05/01/2027). CHG padrão e normal com janela que se sobrepõe a um congelamento que abranja algum dos seus serviços não podem ir a `agendada` nem a `aguardando_aprovacao`; o servidor recusa com "A janela cai no congelamento Fechamento contábil de dezembro (28/12 a 05/01). Escolha outra janela." CHG emergencial pode, com o aviso registrado na CHG.

**Aceite.** **Dado** o congelamento de 28/12/2026 a 05/01/2027 para todos os serviços, **Quando** o responsável agenda a CHG0000430 padrão para 30/12/2026, **Então** a operação é recusada com a mensagem acima.

### RN-264. Exceção ao congelamento (MVP)

**Regra.** O `gestor_de_mudancas` pode conceder exceção a uma CHG normal específica, com justificativa, o que libera aquela CHG apenas. A exceção é auditada e aparece no calendário.

**Aceite.** **Dado** a CHG0000440 normal bloqueada pelo congelamento, **Quando** o gestor concede exceção com "Correção obrigatória de obrigação fiscal", **Então** a CHG pode seguir para aprovação e o calendário mostra a marca "Exceção ao congelamento".

## 4. Avaliação e aprovação

### RN-265. Quem aprova a mudança normal (MVP)

**Regra.** Ao passar de `avaliacao` para `aguardando_aprovacao`, as APR são criadas conforme o risco:

| Risco | Nível 1 | Nível 2 |
| --- | --- | --- |
| `baixo` | Grupo "Gestores de mudança", modo "Qualquer um" | não se aplica |
| `medio` | Dono do serviço principal | Grupo "Gestores de mudança", modo "Qualquer um" |
| `alto` | Dono do serviço principal | Comitê de mudanças (CAB), modo "Maioria" |

O solicitante e o responsável da CHG são excluídos das APR (autoaprovação, RN-415 e RN-416).

**Aceite.** **Dado** a CHG0000412 normal de risco `alto`, **Quando** o gestor clica em "Enviar para aprovação", **Então** nasce a APR de nível 1 para a dona do serviço Fernanda Rocha e, após a aprovação dela, as APR de nível 2 para cada membro do CAB.

### RN-266. Comitê de mudanças (CAB) (MVP)

**Regra.** O CAB é um grupo marcado como "comitê de mudanças", com membros designados pelo administrador, e um dia e horário de reunião informativos (ex.: quartas às 14h00). A pauta da reunião é a lista de CHG com APR do CAB pendentes, ordenada pela janela. Cada membro decide a própria APR (na reunião ou antes); vale o modo "Maioria" (RN-406).

**Aceite.** **Dado** o CAB com 5 membros e a CHG0000412 com 3 aprovações, **Quando** a terceira aprovação é gravada, **Então** o nível está aprovado e as 2 APR pendentes vão a `cancelada`.

### RN-267. Prazo da aprovação da mudança (MVP)

**Regra.** O prazo das APR de mudança é o menor entre o prazo padrão (RN-412) e 1 dia útil antes do início da janela; para a emergencial, 4 horas corridas. Se a janela chegar sem a aprovação concluída, a CHG não pode ir a `agendada` com essa janela: o responsável reprograma (RN-272) ou cancela.

**Aceite.** **Dado** a CHG0000412 com janela na sexta 18/12/2026 22h00 enviada para aprovação na segunda 14/12/2026 10h00, **Quando** as APR são criadas, **Então** o prazo é quinta 17/12/2026 10h00 (o padrão de 3 dias úteis, menor que 1 dia útil antes da janela).

### RN-268. Aprovação reduzida da emergencial (MVP)

**Regra.** A CHG emergencial vai de `rascunho` direto a `aguardando_aprovacao` (sem `avaliacao`) e recebe um único nível: grupo "Gestores de mudança", modo "Qualquer um" (comitê de emergência). Exige vínculo com o INC que motivou a mudança ou justificativa (ex.: vulnerabilidade divulgada). Ao enviar, os gestores de mudança são notificados por todos os canais, sem agrupamento.

**Aceite.** **Dado** a CHG0000450 emergencial vinculada ao INC0004700, **Quando** o responsável clica em "Enviar para aprovação emergencial", **Então** cada gestor de mudanças recebe a APR com prazo de 4 horas e a notificação imediata.

### RN-269. Revisão posterior obrigatória da emergencial (MVP)

**Regra.** Toda CHG emergencial precisa, em `em_revisao`, da revisão pós-implementação preenchida por um `gestor_de_mudancas` (texto com o que aconteceu, se a emergência se justificou e o que muda no processo), em até 5 dias úteis após o fim da implementação. Sem a revisão, a CHG não vai a `fechada`. No prazo, o gestor recebe lembrete; vencido, o administrador é notificado.

**Aceite.** **Dado** a CHG0000450 em `em_revisao` sem revisão pós-implementação, **Quando** o responsável tenta fechar, **Então** recebe "A revisão pós-implementação de um gestor de mudanças é obrigatória para fechar uma mudança emergencial."

### RN-270. Aprovação concedida agenda a mudança (MVP)

**Regra.** Com o conjunto de APR aprovado, a CHG vai a `agendada`. A checagem de congelamento (RN-263) é refeita nesse momento.

**Aceite.** **Dado** a CHG0000412 com nível 2 aprovado pelo CAB, **Quando** a última APR necessária é gravada, **Então** a CHG vai a `agendada` e o responsável recebe "CHG0000412 aprovada e agendada para 15/12/2026 23h00."

### RN-271. Rejeição devolve para rascunho (MVP)

**Regra.** CHG não tem estado de rejeição. Conjunto de APR rejeitado devolve a CHG para `rascunho`, com o motivo da rejeição como nota privada e notificação ao responsável, que pode ajustar e reenviar (gerando um conjunto novo de APR) ou cancelar. O `gestor_de_mudancas` também pode devolver para `rascunho` uma CHG em `avaliacao`, `aguardando_aprovacao` ou `agendada`, com motivo; as APR pendentes vão a `cancelada`.

**Aceite.** **Dado** a CHG0000412 em `aguardando_aprovacao`, **Quando** o CAB rejeita por maioria com "Plano de reversão insuficiente", **Então** a CHG volta para `rascunho`, as APR já decididas ficam no histórico e o responsável recebe o motivo.

### RN-272. Reprogramar a janela (MVP)

**Regra.** Mudar a janela de uma CHG `agendada`: na padrão, livre (com as checagens de conflito e congelamento); na normal e na emergencial, a CHG volta para `aguardando_aprovacao` com uma única APR para o grupo "Gestores de mudança" (modo "Qualquer um"), sem passar pelo CAB de novo, desde que serviços, planos e risco não mudem. Se mudarem, a CHG volta para `rascunho`.

**Aceite.** **Dado** a CHG0000412 normal `agendada`, **Quando** o responsável muda só a janela de 15/12 para 17/12/2026, **Então** a CHG vai a `aguardando_aprovacao` com uma APR para os gestores de mudança e o CAB não é acionado.

## 5. Implementação e tarefas

### RN-273. Iniciar implementação (MVP)

**Regra.** "Iniciar implementação" leva a CHG de `agendada` para `em_implementacao` e só é aceito entre 15 minutos antes do início e o fim da janela. Fora disso, só o `gestor_de_mudancas` inicia, com justificativa.

**Aceite.** **Dado** a CHG0000412 com janela às 23h00, **Quando** o responsável clica em "Iniciar implementação" às 22h40, **Então** recebe "A implementação pode começar a partir das 22:45."

### RN-274. Janela perdida (MVP)

**Regra.** Se a janela termina com a CHG ainda em `agendada`, ela recebe a marca "Janela expirada", o responsável e o gestor são notificados, e a CHG só pode ser reprogramada (RN-272) ou cancelada.

**Aceite.** **Dado** a CHG0000412 `agendada` com janela até 01h00 de 16/12/2026, **Quando** chega 01h00 sem início, **Então** a CHG mostra "Janela expirada" e o botão "Iniciar implementação" fica desabilitado.

### RN-275. Implementação além da janela (MVP)

**Regra.** CHG em `em_implementacao` no fim da janela gera alerta ao responsável e ao gestor: "CHG0000412 passou do fim da janela (01:00). Conclua ou reverta." O alerta se repete a cada 30 minutos enquanto ela continuar em implementação.

**Aceite.** **Dado** a CHG0000412 em `em_implementacao` às 01h00, **Quando** a janela termina, **Então** o alerta é enviado e repetido às 01h30.

### RN-276. Tarefas de mudança (CTASK) por fase (MVP)

**Regra.** Cada CTASK tem uma fase: `planejamento`, `implementacao`, `teste` ou `revisao`. Elas nascem do modelo (padrão) ou são criadas manualmente pelo responsável. Estado inicial: `planejamento` nasce `aberta`; `implementacao` e `teste` nascem `pendente` e abrem quando a CHG entra em `em_implementacao`; `revisao` nasce `pendente` e abre quando a CHG entra em `em_revisao`. CTASK não tem SLA padrão (RN-303); a janela é o compromisso.

**Aceite.** **Dado** a CHG0000412 com 1 CTASK de planejamento e 2 de implementação, **Quando** a CHG entra em `em_implementacao`, **Então** as 2 CTASK de implementação passam de `pendente` para `aberta` e os grupos são notificados.

### RN-277. CTASK e avanço da mudança (MVP)

**Regra.** Guardas de estado: para ir a `agendada` (ou a `aguardando_aprovacao` na normal e emergencial), as CTASK de planejamento devem estar terminais; para ir a `em_revisao`, as de implementação e teste devem estar terminais; para ir a `fechada`, todas devem estar terminais. Na reversão (RN-283), CTASK de implementação e teste abertas são canceladas com o motivo "Mudança revertida".

**Aceite.** **Dado** a CHG0000412 em `em_implementacao` com uma CTASK de teste `em_atendimento`, **Quando** o responsável clica em "Concluir implementação", **Então** recebe "Conclua ou cancele a tarefa CTASK0000981 antes de concluir a implementação."

## 6. Resultado, fechamento e cancelamento

### RN-278. Resultado em revisão (MVP)

**Regra.** A CHG vai de `em_implementacao` para `em_revisao` por "Concluir implementação" ou por "Reverter mudança" (RN-283). Em `em_revisao`, o responsável registra o resultado (`sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`) e, para os três últimos, o texto "O que aconteceu e o que aprendemos" (mínimo 30 caracteres). Resultado `falha` ou `revertida` notifica o gestor de mudanças.

**Aceite.** **Dado** a CHG0000412 em `em_revisao`, **Quando** o responsável escolhe `sucesso_com_ressalvas` sem o texto, **Então** recebe "Descreva as ressalvas para registrar o resultado."

### RN-279. Fechamento (MVP)

**Regra.** `em_revisao` vai a `fechada` pelo responsável ou pelo gestor, exigindo: resultado registrado (RN-278), todas as CTASK terminais (RN-277) e, na emergencial, a revisão pós-implementação (RN-269). Ao fechar, os PRB vinculados por `resolve` recebem a proposta de RN-022 e os INC `relacionado` em `aguardando_mudanca`, o aviso de RN-179.

**Aceite.** **Dado** a CHG0000412 com resultado `sucesso` e todas as CTASK concluídas, **Quando** o responsável clica em "Fechar mudança", **Então** a CHG vai a `fechada` e o responsável do PRB0000087 recebe a proposta de resolução.

### RN-280. Cancelamento (MVP)

**Regra.** O responsável ou o gestor cancelam CHG em `rascunho`, `avaliacao`, `aguardando_aprovacao` ou `agendada`, com motivo (descartar rascunho também é cancelar, RN-016). APR pendentes e CTASK abertas são canceladas. CHG em `em_implementacao` ou `em_revisao` não é cancelada: segue para `em_revisao` com o resultado que tiver.

**Aceite.** **Dado** a CHG0000412 em `em_implementacao`, **Quando** o responsável procura "Cancelar mudança", **Então** a ação não está disponível e a tela oferece "Reverter mudança".

### RN-281. Papéis nas mudanças (MVP)

**Regra.**

| Ação | Quem |
| --- | --- |
| Criar CHG, preencher rascunho, enviar para avaliação | Agente (vira solicitante; o responsável pode ser outro agente) |
| Agendar CHG padrão | Responsável |
| Ações de `avaliacao` (subir risco, aceitar fora do prazo, enviar para aprovação, devolver) | `gestor_de_mudancas` |
| Iniciar e concluir implementação, reverter, registrar resultado | Responsável; o gestor também pode |
| Revisão pós-implementação da emergencial | `gestor_de_mudancas` |
| Modelos de mudança padrão, congelamentos, exceções | `gestor_de_mudancas` (congelamento também o administrador) |

**Aceite.** **Dado** um agente sem papel de gestor com a CHG0000412 em `avaliacao`, **Quando** tenta "Enviar para aprovação", **Então** recebe "Só o gestor de mudanças envia a mudança para aprovação."

### RN-282. Incidente causado por mudança (MVP)

**Regra.** O vínculo `causado_por` (RN-023) pode ser criado por qualquer agente com acesso ao INC. CHG com ao menos um INC `causado_por` mostra a marca "Causou incidente" e, se estiver em `em_revisao` com resultado `sucesso`, o gestor é avisado para revisar o resultado (pode trocar para `sucesso_com_ressalvas` ou `falha` antes de fechar). Depois de `fechada`, o resultado não muda; o vínculo continua contando no indicador de mudanças que causaram incidente (fase 2, P-012).

**Aceite.** **Dado** a CHG0000412 em `em_revisao` com resultado `sucesso`, **Quando** o INC0004630 é vinculado por `causado_por`, **Então** o gestor recebe "CHG0000412 causou o INC0004630. Revise o resultado antes de fechar."

### RN-283. Reversão (MVP)

**Regra.** "Reverter mudança" em `em_implementacao` exige o motivo, leva a CHG a `em_revisao` com resultado pré-preenchido `revertida`, cancela CTASK de implementação e teste abertas (RN-277) e notifica o gestor e os responsáveis por INC vinculados `causado_por`. A notificação de RN-023 sugere avaliar a reversão quando um INC é vinculado a uma CHG em implementação.

**Aceite.** **Dado** a CHG0000412 em `em_implementacao` com o INC0004630 vinculado, **Quando** o responsável reverte com "Erro de integração com o faturamento", **Então** a CHG vai a `em_revisao` com resultado `revertida` e o responsável do INC0004630 é notificado.

### RN-284. Integração com CI/CD (Fase 2)

**Regra.** Criação e atualização de CHG por pipeline de CI/CD (ex.: deploy de produção abre CHG padrão e registra o resultado) ficam para a fase 2 (P-009).

### RN-285 a RN-299. Reservadas
