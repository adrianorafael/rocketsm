# Incidentes

Este documento define as regras do gerenciamento de incidentes no FeedSM: abertura por portal, agente, e-mail e integração; classificação e prioridade; tarefas de incidente (ITASK); resolução com código de fechamento e solução; confirmação e fechamento automático; reabertura; incidente grave (P1) e sua comunicação; vínculos com problema e mudança; e o tratamento de alertas de monitoramento (deduplicação e auto-resolução). Faixa de IDs: RN-150 a RN-199. Prazos e matriz de prioridade estão em [prioridade-sla-escalonamento.md](prioridade-sla-escalonamento.md); vínculos genéricos em [regras-gerais.md](regras-gerais.md) (RN-020 a RN-027).

Estados do INC (glossário): `novo`, `em_atendimento`, `em_espera`, `resolvido`, `fechado`, `cancelado`. Terminais: `fechado` e `cancelado`.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Os códigos de fechamento e textos de tela são propostas, a revisar na pesquisa de linguagem da spec.

## 1. Abertura

### RN-150. Canais de abertura (MVP)

**Regra.** Um INC nasce por um destes canais, gravado em `canal_abertura`: portal (`portal`), agente (`agente`), e-mail (`email`), API REST (`api`), webhook de monitoramento (`webhook`). Todo INC nasce em `novo`, com o relógio de resposta e o de resolução iniciados (RN-311).

**Aceite.** **Dado** cada um dos cinco canais, **Quando** um incidente é criado por ele, **Então** o registro tem o `canal_abertura` correspondente e estado `novo`.

### RN-151. Abertura pelo portal (MVP)

**Regra.** No portal, o solicitante usa "Relatar um problema": título, descrição, serviço afetado (lista dos serviços ativos com nome amigável, opcional), a pergunta de urgência (RN-301) e anexos. Enquanto digita o título, o portal sugere até 5 artigos públicos ou visíveis a ele que combinem com o texto; abrir um artigo e clicar em "Isso resolveu" não cria incidente e conta como desvio resolvido no painel (fase 2 no painel gerencial).

**Aceite.** **Dado** a solicitante Mariana Costa digitando "VPN não conecta", **Quando** o portal sugere o artigo KB0000150 "Como reconectar a VPN" e ela clica em "Isso resolveu", **Então** nenhum INC é criado e o evento é contado.

### RN-152. Abertura pelo agente (MVP)

**Regra.** O agente abre INC em nome de qualquer usuário ativo (solicitante obrigatório), escolhendo canal de contato real ("telefone", "presencial", "chat") como informação adicional. Pode já informar impacto, urgência, grupo e responsável e, se resolver no primeiro contato, salvar já como `resolvido` com código e solução (RN-162), o que conta como resolução no primeiro contato.

**Aceite.** **Dado** o agente Lucas atendendo João por telefone, **Quando** ele cria o INC0004660 e usa "Salvar como resolvido" com o código `resolvido_definitivo`, **Então** o INC nasce, passa por `novo` e chega a `resolvido` na mesma operação, com os relógios de resposta e de resolução cumpridos e a marca "resolvido no primeiro contato".

### RN-153. Abertura por e-mail (MVP)

**Regra.** E-mail enviado ao endereço de suporte da instalação, de um remetente que é usuário ativo, cria INC com: assunto como título, corpo como descrição (sem assinatura e citação, quando reconhecíveis), anexos permitidos, impacto `baixo`, urgência `media`. Remetente desconhecido segue a política do endereço de entrada (quarentena, que é o padrão, ou aceitar domínios permitidos) e não recebe resposta; threading, autenticação do remetente, filtro de resposta automática e limites estão em RN-577 a RN-579 (`07-integracoes/entrada-api-webhooks-email.md`). O remetente recebe a confirmação com o número.

**Aceite.** **Dado** o usuário ativo João Mendes, **Quando** ele envia "Impressora travando" para suporte@empresa.com.br, **Então** nasce um INC em `novo` com esse título, solicitante João, canal `email`, e João recebe "Recebemos seu pedido INC0004670".

### RN-154. Abertura por integração (MVP)

**Regra.** INC criado por API ou webhook pertence à `origem_integracao` que o criou, com o usuário de exibição dela como solicitante, e recebe impacto, urgência, serviço, grupo e chave de correlação pelo mapeamento da origem. Alertas de monitoramento seguem RN-180 e RN-181, que citam RN-571 a RN-576.

**Aceite.** **Dado** a origem "Alertmanager Produção" mapeada para o grupo "Infraestrutura", **Quando** chega um alerta `firing` novo, **Então** nasce um INC com solicitante "Alertmanager Produção", canal `webhook` e grupo "Infraestrutura".

## 2. Classificação, prioridade e roteamento

### RN-155. Classificação (MVP)

**Regra.** O INC tem categoria e subcategoria (lista de dois níveis mantida pelo administrador, ex.: "Rede > VPN", "Aplicação > ERP", "Hardware > Impressora"), serviço principal e serviços afetados (RN-029). Categoria é obrigatória para resolver. Categoria pode ser marcada como sensível (ex.: "Segurança > Incidente de segurança da informação"), o que torna o INC sensível (RN-030).

**Aceite.** **Dado** o INC0004512 sem categoria, **Quando** o agente tenta resolver, **Então** o servidor recusa com "Escolha a categoria antes de resolver o incidente."

### RN-156. Triagem e prioridade (MVP)

**Regra.** Triagem é a revisão de impacto, urgência, categoria, serviço e grupo por um agente. A prioridade segue a matriz (RN-300) e os ajustes de RN-302. Um INC em `novo` há mais de 30 minutos sem triagem aparece destacado na fila do grupo.

**Aceite.** **Dado** o INC0004670 criado por e-mail às 09h00 e não tocado, **Quando** são 09h31, **Então** o cartão aparece com a marca "Sem triagem há 31 min" na fila do grupo.

### RN-157. Grupo inicial (MVP)

**Regra.** O grupo inicial é, na ordem: o grupo informado por quem abriu (agente ou integração); o grupo de suporte do serviço principal (RN-029); o grupo da categoria, se a categoria tiver grupo associado; o grupo de triagem padrão da instalação (de fábrica, "Service Desk N1").

**Aceite.** **Dado** um INC do portal com serviço "ERP Protheus" (grupo de suporte "Sistemas Corporativos"), **Quando** é criado, **Então** nasce no grupo "Sistemas Corporativos".

## 3. Atendimento e tarefas de incidente

### RN-158. Espera no incidente (MVP)

**Regra.** O INC entra em `em_espera` com motivo obrigatório (`motivo_espera`). Com `aguardando_usuario`, uma resposta do solicitante retoma o atendimento (RN-315). Com `aguardando_usuario` por 5 dias úteis sem resposta, o FeedSM envia um lembrete ao solicitante; com 10 dias úteis, o responsável é notificado para decidir entre resolver com o código `sem_retorno_do_usuario` ou manter. Com `aguardando_mudanca`, o INC deve ter vínculo `relacionado` com a CHG esperada.

**Aceite.** **Dado** o INC0004512 em `em_espera` com `aguardando_usuario` desde segunda 07/12/2026, **Quando** se completam 5 dias úteis sem resposta, **Então** João recebe "Ainda precisamos da sua resposta no INC0004512 para continuar."

### RN-159. Tarefa de incidente (ITASK) (MVP)

**Regra.** Agentes do grupo do INC criam ITASK para delegar uma ação a outro grupo durante o atendimento (ex.: "Liberar porta 443 no firewall" para "Redes"). A ITASK tem título, descrição, grupo, prioridade (padrão: a do INC), SLA próprio (RN-303) e nasce `aberta` (ITASK não tem sequência, então não usa `pendente` no MVP). Só tem notas internas (RN-368). O agente da ITASK lê o INC pai inteiro, inclusive notas internas, pois incidentes não têm o recorte de itens de uma REQ.

**Aceite.** **Dado** o INC0004512 do grupo "Service Desk N1", **Quando** o agente cria a ITASK0000120 para "Redes", **Então** a tarefa nasce `aberta` no grupo "Redes" com SLA de ITASK P2 e o INC continua no grupo de origem.

### RN-160. ITASK e resolução do incidente (MVP)

**Regra.** O INC não vai a `resolvido` enquanto houver ITASK em `aberta`, `em_atendimento` ou `em_espera`. A tela de resolução lista as tarefas abertas e oferece "Cancelar tarefas abertas e resolver", que cancela cada uma com o motivo "Incidente resolvido" e notifica os grupos. Concluir a última ITASK não resolve o INC automaticamente: o grupo do INC decide.

**Por quê.** A resolução do incidente é do dono do incidente; a tarefa é parte do caminho.

**Aceite.** **Dado** o INC0004512 com a ITASK0000120 em `em_atendimento`, **Quando** o agente tenta resolver sem cancelar a tarefa, **Então** recebe "Conclua ou cancele a tarefa ITASK0000120 antes de resolver." e o estado não muda.

### RN-161. Cancelamento do incidente (MVP)

**Regra.** O agente cancela um INC em `novo`, `em_atendimento` ou `em_espera` com motivo obrigatório ("Aberto por engano", "Convertido em requisição", "Teste", "Outro"). O solicitante cancela o próprio INC enquanto não estiver `resolvido`, com o motivo "Não preciso mais de ajuda" e texto opcional. Cancelar o INC cancela as ITASK abertas. Duplicados não são cancelados: são fechados com código `duplicado` (RN-024). Conversão em requisição segue RN-333.

**Aceite.** **Dado** o INC0004680 em `novo`, **Quando** o solicitante clica em "Cancelar incidente" e confirma, **Então** o INC vai a `cancelado`, o relógio fica "Cancelado" e o grupo recebe a notificação.

## 4. Resolução, confirmação e fechamento

### RN-162. Resolução exige código e solução (MVP)

**Regra.** Ir para `resolvido` exige: código de fechamento (RN-163), texto de solução (mínimo 20 caracteres) e categoria (RN-155). O texto de solução vira nota pública automática ("Solução: ...") e é enviado ao solicitante com os botões "Confirmar solução" e "Não foi resolvido" (RN-165, RN-166). Para o código `solucao_contorno`, o INC precisa estar vinculado a um PRB ou o agente marca "Criar problema", que abre um PRB em `novo` vinculado.

**Aceite.** **Dado** o INC0004512 com categoria, **Quando** o agente escolhe o código `resolvido_definitivo` e escreve "Certificado da VPN renovado e cliente reinstalado.", **Então** o INC vai a `resolvido`, o relógio de resolução para e João recebe o e-mail com a solução e os dois botões.

### RN-163. Códigos de fechamento (MVP)

**Regra.** Códigos de fábrica (valor técnico e rótulo configurável, RN-043):

| Código | Rótulo proposto | Uso |
| --- | --- | --- |
| `resolvido_definitivo` | Resolvido com solução definitiva | Causa tratada |
| `solucao_contorno` | Resolvido com solução de contorno | Serviço restabelecido, causa pendente (exige PRB, RN-162) |
| `resolvido_pelo_usuario` | Resolvido pelo próprio usuário | O usuário resolveu antes do atendimento |
| `sem_retorno_do_usuario` | Encerrado por falta de retorno | Espera esgotada (RN-158) |
| `nao_reproduzido` | Não foi possível reproduzir | Sem evidência do problema |
| `resolvido_pela_origem` | Resolvido automaticamente pelo monitoramento | Só o sistema usa (RN-181; nome definido em RN-574) |
| `duplicado` | Duplicado | Só por RN-024; vai direto a `fechado` |

O administrador pode inativar códigos e criar novos (exceto mudar os usados pelo sistema).

**Aceite.** **Dado** um agente resolvendo o INC0004512, **Quando** abre a lista de códigos, **Então** não vê `resolvido_pela_origem` nem `duplicado`.

### RN-164. Quem resolve (MVP)

**Regra.** Resolvem: agentes do grupo atribuído e coordenadores; a integração de origem, por auto-resolução (RN-181); a resolução do INC pai (RN-025). O solicitante não resolve; ele cancela (RN-161) ou confirma.

**Aceite.** **Dado** um agente fora do grupo atribuído com acesso de leitura ao INC0004512, **Quando** tenta resolver, **Então** o servidor recusa com "Só o grupo atribuído resolve este incidente."

### RN-165. Confirmação pelo solicitante (MVP)

**Regra.** Em `resolvido`, só o solicitante pode clicar em "Confirmar solução" no portal ou no e-mail (link assinado com página de confirmação, como RN-424 e RN-425), e o INC vai a `fechado`. A confirmação aceita uma nota de satisfação opcional de 1 a 5 (fase 2: pesquisa de satisfação configurável).

**Aceite.** **Dado** o INC0004512 em `resolvido`, **Quando** João clica em "Confirmar solução" e confirma, **Então** o INC vai a `fechado` com o autor "João Mendes (confirmação)".

### RN-166. "Não foi resolvido" reabre (MVP)

**Regra.** Em `resolvido`, o solicitante clica em "Não foi resolvido", escreve o motivo (obrigatório, vira nota pública) e o INC volta para `em_atendimento`, com o mesmo grupo e responsável, o relógio de resolução retomado (RN-316) e o contador `reaberturas` incrementado. Agentes do grupo também podem reabrir um INC resolvido, com nota interna obrigatória.

**Aceite.** **Dado** o INC0004512 em `resolvido` há 1 dia útil, **Quando** João clica em "Não foi resolvido" com "A VPN caiu de novo hoje cedo", **Então** o INC volta para `em_atendimento`, Lucas Ferreira é notificado e `reaberturas` passa a 1.

### RN-167. Reaberturas repetidas (MVP)

**Regra.** Na segunda reabertura, o coordenador do grupo é notificado ("INC0004512 foi reaberto pela 2ª vez") e o INC recebe a marca "Reincidente". Não há limite de reaberturas enquanto o INC estiver `resolvido`.

**Aceite.** **Dado** o INC0004512 com `reaberturas = 1`, **Quando** é reaberto de novo, **Então** o contador vai a 2, o coordenador é notificado e o cartão mostra "Reincidente".

### RN-168 e RN-169. Reservadas

### RN-170. Fechamento automático (MVP)

**Regra.** Um INC em `resolvido` vai a `fechado` automaticamente 3 dias úteis depois da resolução (no calendário do SLA de resolução do INC; prazo configurável pelo administrador entre 1 e 10 dias úteis), se o solicitante não confirmar nem reabrir antes. Um dia útil antes, o solicitante recebe o lembrete "Seu incidente INC0004512 será encerrado amanhã. Se o problema continua, clique em Não foi resolvido." O fechamento automático tem autor "FeedSM: fechamento automático".

**Aceite.** **Dado** o INC0004512 resolvido na segunda 07/12/2026 às 15h00 sem resposta de João, **Quando** chega quinta 10/12/2026 às 15h00, **Então** o INC vai a `fechado` com autor "FeedSM: fechamento automático".

### RN-171. Fechado é terminal (MVP)

**Regra.** INC `fechado` não reabre (RN-011, RN-012). Se o problema voltar, o solicitante abre outro INC; o portal oferece "Relatar de novo" no INC fechado, que abre o formulário pré-preenchido e cria o vínculo `relacionado`.

**Aceite.** **Dado** o INC0004512 `fechado`, **Quando** João clica em "Relatar de novo", **Então** o novo INC nasce com o título "Retorno de INC0004512: VPN não conecta" e vínculo `relacionado`.

### RN-172 a RN-174. Reservadas

## 5. Incidente grave

### RN-175. Declaração de incidente grave (MVP)

**Regra.** Todo INC P1 é incidente grave, e o coordenador pode declarar grave um INC P2 com motivo. Ao ficar grave: o INC recebe a marca "Incidente grave"; o coordenador do grupo, os coordenadores dos grupos de suporte dos serviços afetados e os administradores são notificados por todos os canais ativos, ignorando agrupamento (RN-462); o coordenador do grupo vira responsável se o INC não tiver um; o INC aparece num painel próprio "Incidentes graves" para todos os agentes.

**Aceite.** **Dado** o INC0004700 que passa a P1, **Quando** a prioridade é gravada, **Então** o INC recebe a marca "Incidente grave" e os coordenadores dos grupos dos serviços afetados recebem a notificação imediata, mesmo com agrupamento ligado.

### RN-176. Comunicação do incidente grave (MVP)

**Regra.** Para incidente grave, o responsável publica avisos de indisponibilidade no portal (um ou mais portais escolhidos), com texto público, serviços afetados, horário de início e previsão. O aviso aparece no topo dos portais escolhidos para todos os usuários autenticados (e para anônimos só se marcado como público). Enquanto o INC estiver grave e não resolvido, o responsável recebe lembrete a cada 30 minutos para atualizar o aviso ("Última atualização do aviso há 30 min"). Usuários que abrirem INC para um serviço com aviso ativo veem o aviso no formulário e podem "Me avisar quando resolver", o que cria um INC filho do grave (RN-025). Ao resolver o grave, o aviso recebe o texto final e sai do topo em 2 horas.

**Aceite.** **Dado** o INC0004700 grave com aviso "ERP indisponível desde 09h10" no portal TI, **Quando** Mariana abre "Relatar um problema" escolhendo o serviço "ERP Protheus", **Então** vê o aviso e o botão "Me avisar quando resolver", e ao usá-lo nasce um INC filho do INC0004700 com ela como solicitante.

### RN-177. Encerramento de incidente grave exige problema (MVP)

**Regra.** Um INC grave só vai a `resolvido` se estiver vinculado a um PRB ou se o coordenador registrar a justificativa "Sem análise de causa" (mínimo 20 caracteres). A revisão pós-incidente fica no PRB.

**Por quê.** P1 sem análise de causa tende a se repetir.

**Aceite.** **Dado** o INC0004700 grave sem PRB, **Quando** o agente tenta resolver, **Então** a tela pede "Vincule um problema ou peça ao coordenador para justificar o encerramento sem análise de causa."

## 6. Vínculos com problema e mudança

### RN-178. Vínculo com problema (MVP)

**Regra.** O agente vincula o INC a um PRB existente ou cria um PRB a partir do INC ("Criar problema"), que já nasce com o INC vinculado, o serviço e a descrição copiados. Vincular a um PRB com erro conhecido mostra o contorno no INC (RN-021, RN-206). A resolução do PRB propõe a resolução dos INC vinculados (RN-215).

**Aceite.** **Dado** o INC0004512, **Quando** o agente usa "Criar problema", **Então** nasce o PRB0000088 em `novo` com o INC0004512 vinculado e o mesmo serviço principal.

### RN-179. Vínculo com mudança (MVP)

**Regra.** O INC pode ter vínculo `causado_por` com uma CHG (RN-023) e vínculo `relacionado` com uma CHG que vai corrigi-lo (usado com `aguardando_mudanca`, RN-158). Ao fechar a CHG `relacionado` com sucesso, o responsável do INC em `em_espera` com `aguardando_mudanca` é notificado para retomar.

**Aceite.** **Dado** o INC0004512 em `em_espera` com `aguardando_mudanca` e vínculo `relacionado` à CHG0000412, **Quando** a CHG fecha com `sucesso`, **Então** Lucas recebe "CHG0000412 foi concluída. Retome o INC0004512."

## 7. Alertas de monitoramento

### RN-180. Deduplicação, reincidência e correlação de alertas (MVP)

**Regra.** Alertas de monitoramento não criam um INC por ocorrência. A mecânica (chave de deduplicação, janela de reincidência de 4 horas após `resolvido`, correlação por `chave_correlacao` em até 30 minutos, contador `ocorrencias`) é definida em `07-integracoes/entrada-api-webhooks-email.md`, RN-571 a RN-573, e este documento não a repete. As regras de negócio do incidente que se aplicam a esses casos: a reabertura por reincidência usa a transição `resolvido` para `em_atendimento` de RN-166, com autor da origem e sem contar como "Não foi resolvido" do solicitante; INC `fechado` ou `cancelado` nunca é reaberto por alerta (RN-171); alerta anexado por correlação pode subir a prioridade, o que recalcula o SLA (RN-321) e pode tornar o INC grave (RN-175).

**Aceite.** **Dado** o INC0004710 em `em_atendimento` com a chave de deduplicação "am:b7c1e2a94f3d0a11", **Quando** chegam mais 12 alertas iguais em 1 hora, **Então** não nasce nenhum INC e o contador `ocorrencias` do alerta vai a 13 (RN-571). **Dado** o mesmo INC `fechado`, **Quando** o alerta dispara de novo, **Então** nasce INC novo com vínculo `relacionado`.

### RN-181. Auto-resolução por alerta normalizado (MVP)

**Regra.** Quando todos os alertas ligados a um INC são normalizados na origem, o INC vai a `resolvido` com o código `resolvido_pela_origem` só se nenhum humano interveio nele; com intervenção humana, recebe apenas nota interna e o responsável decide (RN-574 a RN-576, que definem o que conta como intervenção). Do lado do incidente: a resolução automática segue o ciclo normal de confirmação e fechamento automático (RN-165, RN-170) e para o relógio de resolução (RN-313); a nota pública padrão da origem cumpre o papel do texto de solução de RN-162; a auto-resolução nunca se aplica a incidente grave (RN-182).

**Por quê.** Fechar sozinho um incidente em que alguém está trabalhando apaga contexto; deixar aberto um alerta que ninguém tocou enche a fila.

**Aceite.** **Dado** o INC0004710 com responsável Lucas e uma nota interna dele, **Quando** o alerta ligado é normalizado, **Então** o INC continua `em_atendimento`, recebe a nota interna e Lucas é notificado. **Dado** o INC0004711 sem interação humana, **Quando** o alerta é normalizado, **Então** ele vai a `resolvido` com `resolvido_pela_origem`.

### RN-182. Alerta de incidente grave (MVP)

**Regra.** Uma origem pode mapear severidade de alerta para impacto e urgência; se o resultado for P1, valem as regras de incidente grave (RN-175), e a auto-resolução de RN-181 nunca se aplica a incidente grave: o encerramento é humano.

**Aceite.** **Dado** um alerta `critical` mapeado para impacto `alto` e urgência `alta`, **Quando** chega o `resolved`, **Então** o INC P1 recebe só a nota interna e continua aberto.

### RN-183 a RN-199. Reservadas
