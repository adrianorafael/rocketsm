# Regras gerais

Este documento reúne as regras de negócio que valem para todos os tipos de registro do FeedSM: numeração, auditoria, campos obrigatórios da tabela base, atribuição e reatribuição, reabertura, anexos, datas e fuso, exclusão, edição simultânea, vínculos entre registros, serviços afetados, itens sensíveis, o que o solicitante e o beneficiário enxergam, o feed pessoal e a página inicial. Ao final, uma seção própria trata do modo demonstração. Faixas de IDs: RN-001 a RN-049 (regras gerais) e RN-650 a RN-699 (modo demonstração). Os documentos de cada processo (requisições, incidentes, problemas, mudanças) citam estas regras e só detalham o que é específico.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Os nomes técnicos e os estados seguem o [glossário](../00-controle/glossario.md). Números de registro e nomes são fictícios.

## 1. Numeração

### RN-001. Número legível por tipo (MVP)

**Regra.** Todo registro recebe, na criação, um número com o prefixo do tipo e sete dígitos (P-005): `REQ0001024`, `RITM0001311`, `SCTASK0002047`, `INC0004512`, `ITASK0000120`, `PRB0000087`, `PTASK0000033`, `CHG0000412`, `CTASK0000981`, `APR0003310`, `KB0000150`. Cada tipo tem a própria sequência no banco. A sequência não garante ausência de lacunas: uma transação desfeita consome o número. Ao passar de 9.999.999, o número ganha um oitavo dígito sem mudar o prefixo.

**Por quê.** Número curto e com prefixo é fácil de falar ao telefone e de achar na busca.

**Aceite.** **Dado** que o último incidente criado é o INC0004511, **Quando** uma integração e um agente criam incidentes no mesmo segundo, **Então** os dois recebem números distintos (INC0004512 e INC0004513), sem erro e sem repetição.

### RN-002. Número imutável e nunca reaproveitado (MVP)

**Regra.** O número não muda depois da criação, nem por mudança de tipo (que não existe, ver RN-333), nem por cancelamento, nem por remoção de lote de demonstração (RN-656). Número de registro removido ou anonimizado nunca é reemitido. A busca por número exato encontra o registro em qualquer estado, respeitando a visibilidade.

**Aceite.** **Dado** o INC0004512 cancelado, **Quando** um agente com acesso busca "INC0004512", **Então** o registro aparece com o estado "Cancelado" e nenhum outro registro tem esse número.

## 2. Auditoria

### RN-003. Toda alteração é auditada (MVP)

**Regra.** Toda inserção, alteração de campo, mudança de estado, atribuição, vínculo, anexo, nota (criação, edição e exclusão lógica), aprovação e leitura de registro sensível (RN-032) gera uma linha na trilha de auditoria com: registro, campo, valor anterior, valor novo, autor (usuário, `origem_integracao` ou "sistema" com o nome da regra automática), data e hora em UTC, endereço IP e identificador da requisição. A gravação é feita no banco (gatilho), não só na aplicação, para que nenhuma escrita escape.

**Por quê.** N3 (P-001) e investigação de incidente de segurança exigem saber quem mudou o quê, mesmo por fora da interface.

**Exemplo.** "Prioridade: P3 para P2, por Rafael Souza em 07/12/2026 15:02, motivo: afeta a apresentação do diretor".

**Aceite.** **Dado** o INC0004512 com grupo "Service Desk N1", **Quando** uma automação fixa do workflow muda o grupo para "Infraestrutura", **Então** a auditoria registra o valor anterior, o novo e o autor "sistema: roteamento por serviço".

### RN-004. Trilha imutável e quem a lê (MVP)

**Regra.** Linhas da auditoria não podem ser alteradas nem excluídas por nenhum papel, nem pelo administrador. A única remoção é a da política de retenção (RN-618), por rotina do sistema, que descarta a partição anual inteira vencida por migração revisada, nunca linha a linha. A remoção do lote de demonstração não apaga auditoria: as linhas de auditoria do lote levam `lote_demo_id`, ficam preservadas e são filtradas da interface (P-029, RN-661). Leem a auditoria completa: `auditor` e `administrador`. Agentes veem o histórico do registro (mudanças de campos e estados), sem IP e sem identificador técnico. O solicitante vê só a linha do tempo pública (RN-033). Valores anteriores de notas privadas aparecem na auditoria só para quem pode ler notas privadas daquele registro.

**Aceite.** **Dado** um administrador autenticado, **Quando** ele tenta, por qualquer caminho da API, apagar uma linha da auditoria do INC0004512, **Então** a operação é recusada pelo banco e a tentativa gera um alerta de segurança.

## 3. Campos obrigatórios da tabela base

### RN-005. Campos obrigatórios em todo registro (MVP)

**Regra.** Todo registro da tabela base `tarefas` tem, obrigatoriamente: número, tipo, estado, título (de 5 a 160 caracteres), solicitante (usuário; em registros de integração, o usuário técnico de exibição da origem), canal de origem (`portal`, `agente`, `email`, `api`, `webhook`, `sistema`), data de criação, data da última alteração, versão (RN-018) e prioridade (exceto REQ, CHG e KB, que têm regras próprias). Grupo atribuído é obrigatório para sair do estado inicial em INC, RITM, PRB, CHG e tarefas. Descrição é obrigatória em INC, PRB e CHG (até 20.000 caracteres) e opcional nos demais.

**Exemplo.** Um e-mail sem assunto vira INC com o título "Sem assunto: mensagem de joao.mendes@empresa.com.br".

**Aceite.** **Dado** o INC0004600 em `novo` sem grupo, **Quando** o agente tenta mudar para `em_atendimento`, **Então** o servidor recusa com "Escolha o grupo atribuído antes de iniciar o atendimento." e o estado não muda.

### RN-006. Responsável pertence ao grupo (MVP)

**Regra.** O responsável (pessoa) de um registro deve ser membro ativo do grupo atribuído. Ao trocar o grupo, o responsável é limpo, a menos que também seja membro do novo grupo.

**Aceite.** **Dado** o INC0004512 com grupo "Service Desk N1" e responsável Lucas Ferreira, **Quando** o grupo muda para "Infraestrutura", do qual Lucas não faz parte, **Então** o responsável fica vazio e o registro aparece na fila do grupo "Infraestrutura".

## 4. Atribuição e reatribuição

### RN-007. Quem atribui (MVP)

**Regra.** Atribuem grupo e responsável: agentes do grupo atribuído atual (podem assumir para si ou passar a outro membro do grupo, ou transferir para outro grupo), coordenadores do grupo atual e do grupo de destino, e as ações automáticas do workflow (grupo padrão do item, roteamento por serviço, integração). Um agente não atribui registro a outra pessoa de um grupo do qual não faz parte; ele transfere para o grupo, e o grupo distribui.

**Aceite.** **Dado** a agente Juliana Alves, membro só do grupo "Service Desk N1", **Quando** ela transfere o INC0004512 para o grupo "Banco de Dados" e tenta escolher o responsável Pedro Nunes daquele grupo, **Então** a transferência para o grupo é gravada e a escolha do responsável é recusada com "Só membros ou o coordenador do grupo Banco de Dados escolhem o responsável."

### RN-008. Reatribuição registra motivo e conta (MVP)

**Regra.** Cada troca de grupo é uma reatribuição: exige motivo (lista configurável mais texto livre: "Fora do escopo do grupo", "Exige acesso especial", "Erro de triagem", "Outro") e incrementa o contador `reatribuicoes` do registro. Troca de responsável dentro do mesmo grupo não exige motivo. A partir da terceira reatribuição, o coordenador do grupo atual é notificado ("INC0004512 já passou por 3 grupos").

**Por quê.** Ping-pong entre grupos é a principal causa de atraso em Service Desk; o contador torna isso visível.

**Aceite.** **Dado** o INC0004512 com `reatribuicoes = 2`, **Quando** é transferido para um quarto grupo, **Então** o contador vai a 3 e o coordenador do novo grupo recebe o aviso.

### RN-009. Perda de acesso por reatribuição (MVP)

**Regra.** Depois de transferir um registro para outro grupo, o agente de origem continua lendo o registro só se tiver acesso por outra via (membro do novo grupo, regra de acesso por tipo de registro do seu grupo, ou ser solicitante). O FeedSM mostra, antes de confirmar, o aviso "Depois da transferência você pode deixar de ver este registro." Regras de acesso detalhadas: RN-524 e RN-528 (grupos-e-times).

**Aceite.** **Dado** a agente Juliana Alves sem acesso geral a incidentes, **Quando** ela transfere o INC0004512 para "Banco de Dados", **Então** o registro sai da lista dela e um acesso direto pela URL retorna "Você não tem acesso a este registro."

### RN-010. Assumir registro (MVP)

**Regra.** "Assumir" coloca o próprio agente como responsável e, se o registro estiver no estado inicial (`novo`, `aberto`, `aberta`), muda para `em_atendimento`. Assumir um registro com outro responsável exige confirmação ("Este registro está com Lucas Ferreira. Assumir mesmo assim?") e notifica o responsável anterior.

**Aceite.** **Dado** o INC0004610 em `novo` no grupo de Juliana, **Quando** ela clica em "Assumir", **Então** ela vira responsável, o estado passa a `em_atendimento` e o relógio de resposta para (RN-312).

## 5. Estados terminais e reabertura

### RN-011. Estados terminais são finais, salvo exceções listadas (MVP)

**Regra.** Um registro em estado terminal (glossário, seção 2) não muda de estado nem de campos de atendimento, exceto pelas reaberturas da RN-012. Continua aceitando: nota privada de agente, vínculo novo, anexo em nota privada e justificativa de violação de SLA. Nota pública em registro terminal é recusada, com a orientação de reabrir (onde permitido) ou abrir um novo registro.

**Aceite.** **Dado** o INC0004512 em `fechado`, **Quando** o solicitante responde o último e-mail do registro, **Então** a resposta não vira nota no INC0004512; o FeedSM cria um incidente novo com vínculo `relacionado` ao INC0004512 e avisa o solicitante do novo número (threading em RN-577 e RN-353; a resposta a registro terminal segue esta regra).

### RN-012. Reabertura e prazos (MVP)

**Regra.** As únicas reaberturas permitidas são:

| Tipo | De | Para | Quem | Prazo |
| --- | --- | --- | --- | --- |
| INC | `resolvido` (não terminal) | `em_atendimento` | Solicitante ou agente do grupo | Enquanto não fechar (3 dias úteis, RN-170) |
| RITM | `concluido` | `em_atendimento` | Solicitante ou beneficiário ("Informar que não foi atendido") ou agente do grupo | 5 dias úteis após a conclusão |
| RITM | `nao_concluido` | `em_atendimento` | Coordenador do grupo | 5 dias úteis após o término |
| SCTASK, ITASK, PTASK, CTASK | `concluida` ou `nao_concluida` | `em_atendimento` | Coordenador do grupo da tarefa | Enquanto o pai não estiver em estado terminal |
| PRB | `resolvido` (não terminal) | `em_analise` | Coordenador do grupo | Enquanto não fechar |

Reabrir exige nota com o motivo (pública quando quem reabre é o solicitante; privada quando é agente em tarefa). Toda reabertura incrementa `reaberturas`. REQ volta a `aberta` por derivação quando um RITM é reaberto (RN-101). CHG, APR, KB e registros `cancelado`, `rejeitado` ou `fechado` nunca reabrem: o caminho é um registro novo vinculado.

**Por quê.** O glossário trata `concluido` como terminal; abrir a exceção só para estes casos atende o usuário que recebeu o item errado sem permitir reabrir histórico antigo.

**Aceite.** **Dado** o RITM0001311 concluído em 07/12/2026 às 16h, **Quando** a beneficiária clica em "Informar que não foi atendido" em 11/12/2026 com o texto "O acesso ao ERP não funciona", **Então** o RITM volta para `em_atendimento`, o texto vira nota pública, a REQ0001024 volta a `aberta` e o relógio retoma (RN-316). **Dado** o mesmo RITM concluído há 6 dias úteis, **Quando** ela tenta a mesma ação, **Então** o botão não aparece e o portal oferece "Abrir nova solicitação".

## 6. Anexos

### RN-013. Anexos (MVP)

**Regra.** Anexos seguem P-015: armazenados em bucket privado do Storage, baixados só por URL assinada de curta duração (padrão 5 minutos) gerada depois de checar a permissão de leitura do registro e da nota. Limite de 25 MB por arquivo e 10 arquivos por envio. Tipos permitidos de fábrica: pdf, png, jpg, jpeg, gif, txt, csv, log, docx, xlsx, pptx, odt, ods, zip, eml, msg; o administrador pode remover tipos, e acrescentar só fora da lista de bloqueio fixa (executáveis, scripts, `html`, `svg`). O arquivo fica "Em verificação" até o antivírus liberar (provedor a definir, L-002); enquanto isso, só o nome aparece. Arquivo reprovado fica em quarentena, invisível para todos menos administrador, e o autor é avisado. Todo anexo pertence a uma nota ou ao formulário de um RITM e herda a visibilidade dela (RN-360).

**Exemplo.** "Não foi possível anexar relatorio.exe porque este tipo de arquivo não é aceito. Compacte em .zip ou envie um PDF."

**Aceite.** **Dado** um solicitante anexando um arquivo de 30 MB, **Quando** ele envia, **Então** o upload é recusado no servidor com "O arquivo passa de 25 MB. Envie um arquivo menor ou divida em partes." e nada é gravado no Storage.

## 7. Datas e fuso

### RN-014. Fuso e datas (MVP)

**Regra.** Toda data e hora é gravada em UTC (`timestamptz`), conforme P-014. A instalação tem um fuso padrão (`America/Sao_Paulo` de fábrica); cada pessoa pode escolher outro no perfil. A tela mostra no fuso da pessoa, no formato brasileiro `07/12/2026 14:32`. Campos só de data (ex.: "Data de início do colaborador" num formulário) são gravados como `date`, sem fuso. E-mails e mensagens de Slack e Teams usam o fuso do destinatário e escrevem a sigla quando ele difere do fuso da instalação ("07/12/2026 14:32, horário de Manaus").

**Aceite.** **Dado** um INC criado em 2026-12-07T17:32:00Z, **Quando** um agente com fuso `America/Sao_Paulo` abre o registro, **Então** vê "07/12/2026 14:32".

### RN-015. Datas relativas na interface (MVP)

**Regra.** Listas, feed e linha do tempo mostram datas recentes de forma relativa ("há 5 minutos", "ontem às 16:10") até 7 dias; depois, a data completa. Passar o cursor ou o foco de teclado mostra sempre a data e hora completas. Prazos de SLA nunca são relativos.

**Aceite.** **Dado** uma nota escrita há 3 horas, **Quando** o agente vê a linha do tempo, **Então** lê "há 3 horas" e, com o foco no texto, "07/12/2026 11:32".

## 8. Exclusão e anonimização

### RN-016. Registro de atendimento nunca é excluído fisicamente (MVP)

**Regra.** Nenhum registro da tabela base (REQ, RITM, tarefas, INC, PRB, CHG, APR, KB) é apagado pela aplicação, por nenhum papel. Registro aberto por engano é cancelado (com motivo); rascunho de mudança é descartado indo para `cancelada` com o motivo "rascunho descartado"; artigo é arquivado. Notas são excluídas só logicamente (RN-371). A única remoção física permitida é a dos dados de negócio do lote de demonstração (RN-661), que preserva a auditoria (P-029). Itens do carrinho ainda não submetidos não são registros e podem ser removidos.

**Por quê.** Histórico de atendimento é prova de cumprimento de SLA, de auditoria e de LGPD.

**Aceite.** **Dado** um administrador, **Quando** ele chama `DELETE` na API para o INC0004512, **Então** a API responde que a operação não existe para este recurso e o banco recusaria a exclusão mesmo por chamada direta com o papel da aplicação.

### RN-017. Anonimização LGPD não é exclusão (MVP)

**Regra.** Quando um titular pede eliminação de dados (LGPD) e o pedido é deferido, o FeedSM anonimiza os dados pessoais (nome, e-mail, telefone, texto livre identificado) nos registros e notas, mas mantém o registro, o número, as datas, os estados e os relógios de SLA. O procedimento, os prazos e o que é anonimizado ficam em RN-612 e RN-615 (`05-dados/retencao-e-lgpd.md`).

**Aceite.** **Dado** o pedido de eliminação de João Mendes deferido, **Quando** a anonimização roda, **Então** o INC0004512 continua existindo com o solicitante exibido como "Titular anonimizado" e o relatório de SLA de novembro não muda.

## 9. Edição simultânea

### RN-018. Controle de versão otimista (MVP)

**Regra.** Todo registro tem a coluna `versao` (inteiro). Cada gravação envia a versão que a pessoa leu e o banco só aplica se ela ainda for a atual, somando 1. Se outra pessoa gravou antes, a gravação é recusada e a tela mostra o que mudou, sem perder o que a pessoa digitou: "Lucas Ferreira alterou este registro às 14:32 (estado e grupo). Revise as mudanças e salve de novo." Notas não usam esse controle: duas notas simultâneas são sempre gravadas.

**Por quê.** Bloqueio pessimista ("registro em edição por") trava trabalho quando alguém esquece a aba aberta.

**Aceite.** **Dado** Juliana e Lucas com o INC0004512 aberto na versão 7, **Quando** Lucas grava a prioridade (versão vira 8) e Juliana grava o grupo em seguida enviando a versão 7, **Então** a gravação de Juliana é recusada, o formulário mantém a escolha dela e mostra a mudança feita por Lucas.

### RN-019. Ações automáticas também respeitam a versão (MVP)

**Regra.** Ações automáticas (SLA, derivação da REQ, cascata, integrações) gravam com a mesma checagem de versão e, em conflito, releem e tentam de novo até 3 vezes; persistindo o conflito, registram erro operacional. A presença de outras pessoas no mesmo registro é mostrada em tempo real ("Lucas Ferreira também está vendo este registro"), quando o Realtime estiver disponível.

**Aceite.** **Dado** o RITM0001311 sendo editado por um agente, **Quando** a última SCTASK é concluída e a derivação tenta concluir o RITM ao mesmo tempo, **Então** uma das gravações vence, a outra relê e reaplica, e o estado final é coerente com as tarefas.

## 10. Vínculos entre registros

### RN-020. Tipos de vínculo (MVP)

**Regra.** Os vínculos são os do glossário, com estas combinações permitidas:

| Vínculo | De | Para | Cardinalidade | Efeito automático |
| --- | --- | --- | --- | --- |
| `causado_por` | INC | CHG ou PRB | vários INC para uma CHG ou um PRB | Com CHG, notifica o responsável da CHG (RN-023); com PRB, ver RN-021 |
| `causado_por` | PRB | CHG | vários PRB para uma CHG | Nenhum (spec 0027: origem é o problema, destino é a mudança) |
| `resolve` | CHG | PRB | uma CHG resolve vários PRB; um PRB pode ter várias CHG | Propõe resolver o PRB (RN-022) |
| `duplicado_de` | registro | registro do mesmo tipo | vários para um | Encerra o duplicado (RN-024) |
| `relacionado` | qualquer | qualquer | muitos para muitos | Nenhum |
| `pai_filho` | registro | registro do mesmo tipo | um pai, vários filhos | Ver RN-025 |

O vínculo INC para PRB é o `causado_por` da tabela acima, com a semântica de RN-021; não existe coluna `problema_id` no incidente (ajustado pela P-052). A hierarquia estrutural REQ, RITM e tarefas (glossário, seção 1) não é vínculo: é a relação de pai do tipo e não pode ser alterada.

**Aceite.** **Dado** o INC0004512, **Quando** o agente tenta criar `resolve` do INC0004512 para o PRB0000087, **Então** o servidor recusa com "O vínculo Resolve só liga uma mudança a um problema."

### RN-021. Vários incidentes para um problema (MVP)

**Regra.** Um INC aponta no máximo um PRB, pelo vínculo `causado_por` (RN-020); um PRB tem quantos INC forem necessários. O vínculo do INC com CHG não entra nesse limite. Aplicada pela spec 0004: domínio (`validarVinculo`) e banco (migração `20261206100000`). Vincular exige acesso de leitura aos dois. Ao vincular, o INC passa a exibir para agentes a causa e a solução de contorno do PRB, quando houver (RN-206). O contador "incidentes vinculados" do PRB é atualizado.

**Aceite.** **Dado** o PRB0000087 com 4 incidentes vinculados, **Quando** o agente vincula o INC0004620, **Então** o PRB mostra 5 incidentes e o INC0004620 mostra o painel "Problema PRB0000087: contorno disponível".

### RN-022. Mudança que resolve problema (MVP)

**Regra.** Quando uma CHG com vínculo `resolve` chega a `fechada` com resultado `sucesso` ou `sucesso_com_ressalvas`, o responsável de cada PRB vinculado recebe a proposta "CHG0000412 foi concluída. Resolver PRB0000087?". O PRB não muda sozinho: a decisão é do responsável (RN-216). Resultado `falha` ou `revertida` notifica o responsável do PRB sem proposta.

**Aceite.** **Dado** o PRB0000087 com a CHG0000412 vinculada por `resolve`, **Quando** a CHG fecha com `revertida`, **Então** o responsável do PRB recebe "CHG0000412 foi revertida. O problema continua aberto." e o PRB não muda de estado.

### RN-023. Incidente causado por mudança (MVP)

**Regra.** O vínculo `causado_por` liga um INC a uma CHG em `em_implementacao`, `em_revisao` ou `fechada`. Ao criar o vínculo, o responsável da CHG e o gestor de mudanças são notificados; se a CHG estiver em `em_implementacao`, a notificação é urgente e sugere avaliar a reversão (RN-283). O vínculo alimenta o indicador "incidentes causados por mudança" (P-012, fase 2 no painel gerencial).

**Aceite.** **Dado** a CHG0000412 em `em_implementacao`, **Quando** o agente vincula o INC0004630 com `causado_por`, **Então** o responsável da CHG recebe "INC0004630 foi associado à sua mudança em andamento. Avalie a reversão." por todos os canais ativos dele.

### RN-024. Duplicado encerra o duplicado (MVP)

**Regra.** Marcar A como `duplicado_de` B exige que A e B sejam do mesmo tipo e que B não esteja em estado terminal. A é encerrado assim:

| Tipo de A | Estado final de A |
| --- | --- |
| INC | `fechado`, código de fechamento `duplicado`, sem passar por confirmação |
| RITM | `cancelado`, motivo "duplicado de RITM..." |
| PRB | `fechado`, código `duplicado` |
| CHG | `cancelada`, motivo "duplicada de CHG..." |
| Tarefas | `cancelada`, motivo "duplicada de ..." |

As tarefas abertas de A são canceladas em cascata. O solicitante de A recebe uma nota pública automática em A ("Seu registro foi unificado ao INC0004512, que já trata o mesmo assunto.") e passa a receber as notificações de mudança de estado e a solução de B, sem ganhar acesso de leitura a B (que pode conter dados de outra pessoa). Quando B é resolvido, o código e o texto de solução são copiados para A como nota pública.

**Por quê.** Unificar sem expor o registro de outro solicitante.

**Aceite.** **Dado** o INC0004640 de Carla Dias e o INC0004512 de João Mendes sobre a mesma VPN, **Quando** o agente marca o INC0004640 como duplicado do INC0004512, **Então** o INC0004640 fica `fechado` com código `duplicado`, Carla recebe o aviso com o número INC0004512, e ao abrir INC0004512 pelo link ela vê "Você não tem acesso a este registro", mas recebe a notificação quando ele for resolvido.

### RN-025. Pai e filho (MVP)

**Regra.** O vínculo `pai_filho` agrupa registros do mesmo tipo (ex.: um INC pai "Queda do e-mail" com 30 INC filhos de usuários). Um registro tem no máximo um pai; não há netos (um filho não pode ser pai). Quando o pai é resolvido (INC) ou concluído (RITM, tarefa), os filhos ainda abertos recebem a mesma solução como nota pública e seguem para o mesmo estado; quando o pai é cancelado, os filhos não são afetados. Notas públicas escritas no pai com a opção "Copiar para os filhos" são replicadas como notas públicas em cada filho, para que cada solicitante veja só o próprio registro.

**Aceite.** **Dado** o INC0004650 pai com 30 filhos em `em_atendimento`, **Quando** o agente o resolve com o código `resolvido_definitivo`, **Então** os 30 filhos vão a `resolvido` com a mesma solução, cada solicitante recebe a notificação no próprio número, e o relógio de confirmação de cada um começa (RN-170).

### RN-026. O que o solicitante vê dos vínculos (MVP)

**Regra.** O solicitante não vê vínculos com PRB nem com CHG, nem a lista de filhos ou duplicados. Ele vê apenas as notas públicas que esses vínculos geram no próprio registro. Agentes veem os vínculos de registros que podem ler; registro vinculado sem permissão aparece como "Registro vinculado sem acesso" com o tipo, sem número nem título.

**Aceite.** **Dado** o INC0004512 vinculado ao PRB0000087 e à CHG0000412, **Quando** o solicitante abre o INC no portal, **Então** não vê nenhuma menção a PRB0000087 nem a CHG0000412.

### RN-027. Vínculos proibidos (MVP)

**Regra.** São recusados: vínculo de um registro com ele mesmo; ciclo em `pai_filho` ou `duplicado_de`; `duplicado_de` entre tipos diferentes; vínculo repetido igual; vínculo de registro de lote de demonstração com registro real (RN-662).

**Aceite.** **Dado** o INC0004512 pai do INC0004513, **Quando** o agente tenta tornar o INC0004512 filho do INC0004513, **Então** o servidor recusa com "Este vínculo criaria um ciclo entre os registros."

## 11. Serviços afetados (CMDB leve)

### RN-028. Cadastro de serviços (MVP)

**Regra.** O administrador mantém a lista de serviços e sistemas: nome, descrição, dono do serviço (usuário), grupo de suporte, criticidade (`alta`, `media`, `baixa`), calendário de expediente e situação (ativo ou inativo). Não há relacionamento entre serviços nem itens de configuração no MVP; CMDB completo está fora do escopo inicial.

**Exemplo.** "ERP Protheus", dono Fernanda Rocha, grupo "Sistemas Corporativos", criticidade alta.

**Aceite.** **Dado** o serviço "ERP Protheus" inativo, **Quando** um agente abre um INC, **Então** o serviço não aparece entre as opções, mas registros antigos continuam mostrando o nome.

### RN-029. Serviço principal e serviços afetados (MVP)

**Regra.** INC, PRB e CHG têm um serviço principal (opcional na abertura, obrigatório para resolver INC, para sair de `novo` em PRB e para sair de `rascunho` em CHG) e uma lista de serviços afetados (zero ou mais). O serviço principal sugere o grupo atribuído (o grupo de suporte do serviço) quando o registro ainda está sem grupo. Os serviços afetados são usados na detecção de conflito de mudanças (RN-262), na comunicação de incidente grave (RN-176) e no aviso de indisponibilidade do portal. "Dono do serviço" é uma das regras de aprovação (RN-402).

**Aceite.** **Dado** um INC novo sem grupo, **Quando** o agente escolhe o serviço principal "ERP Protheus", **Então** o grupo atribuído é preenchido com "Sistemas Corporativos", que o agente pode trocar.

## 12. Itens sensíveis

### RN-030. Restrição extra para registros sensíveis (MVP)

**Regra.** Itens de catálogo e categorias de incidente podem ser marcados como sensíveis (ex.: "Desligamento de colaborador", "Denúncia de assédio", "Incidente de segurança da informação"). O registro criado a partir deles recebe `sensivel = true`, que só o administrador e o coordenador do grupo atribuído podem tirar (ação auditada). Registro sensível só é lido por: solicitante, beneficiário, membros dos grupos atribuídos ao registro e às suas tarefas (cada um no limite da RN-115), aprovadores designados (durante e depois da decisão) e `auditor`. O `administrador` não lê o conteúdo por padrão; vê número, tipo, estado e grupo. A regra vale na RLS do banco, não só na tela. Detalhes de papéis e grupos: RN-515 (autenticacao-e-papeis) e RN-525 (grupos-e-times).

**Por quê.** Pedido de RH e incidente de segurança não podem ficar visíveis a todo o Service Desk.

**Aceite.** **Dado** o RITM0001340 sensível no grupo "RH Operações", **Quando** um agente do "Service Desk N1" com acesso geral a requisições abre a URL do RITM, **Então** recebe "Você não tem acesso a este registro" e a tentativa fica na auditoria.

### RN-031. Registro sensível nas saídas (MVP)

**Regra.** Registro sensível não aparece na busca global de quem não o pode ler (nem em contagens), não entra em exportação de quem não o pode ler, e em notificações para canais compartilhados (canal de Slack ou Teams de um grupo, webhook de saída) leva só número, tipo, estado, prazo e link, sem título, descrição nem variáveis. E-mails individuais para quem pode ler seguem normais.

**Aceite.** **Dado** o RITM0001340 sensível, **Quando** ele é atribuído ao grupo "RH Operações", que tem canal no Slack, **Então** a mensagem no canal diz "RITM0001340 atribuído ao grupo RH Operações" com o link, sem o título "Desligamento de Marcos Teixeira".

### RN-032. Leitura de registro sensível é auditada (MVP)

**Regra.** Cada abertura de registro sensível (tela, API ou exportação) gera uma linha de auditoria de leitura com pessoa, data e hora. O auditor vê o relatório "Quem leu registros sensíveis". Um administrador que precise ler o conteúdo se inclui no grupo atribuído; a inclusão é auditada e notifica o coordenador do grupo.

**Aceite.** **Dado** o RITM0001340 sensível, **Quando** a agente Débora Martins, de "RH Operações", abre o registro, **Então** a auditoria registra a leitura e o auditor a encontra no relatório filtrando por RITM0001340.

## 13. Visibilidade do solicitante e do beneficiário

### RN-033. O que o solicitante vê (MVP)

**Regra.** O solicitante vê os registros que abriu (REQ, RITM, INC) e, em cada um: número, título, descrição, estado (com o rótulo da interface), previsão de atendimento (RN-310), respostas do formulário, notas públicas e seus anexos, aprovações do registro (quem, estado e motivo da rejeição), nome do grupo atribuído e primeiro nome do responsável. Na REQ, vê todos os RITM que pediu, inclusive os de outros beneficiários.

**Aceite.** **Dado** Ana Ribeiro, coordenadora administrativa, que pediu na REQ0001024 o acesso ao ERP para Bruno e Camila, **Quando** ela abre a REQ no portal, **Então** vê os dois RITM com estados e previsões.

### RN-034. O que o beneficiário vê (MVP)

**Regra.** O beneficiário vê o RITM de que é beneficiário, com as mesmas informações do solicitante, e a REQ só como cabeçalho (número e solicitante). Não vê os outros RITM da mesma REQ destinados a outras pessoas. Pode escrever nota pública e anexar no próprio RITM.

**Por quê.** A gestora que pede para três pessoas pode ver tudo; cada pessoa só vê o que é dela.

**Aceite.** **Dado** a REQ0001024 com RITM0001311 (beneficiário Bruno Carvalho) e RITM0001312 (beneficiária Camila Duarte), **Quando** Bruno abre o portal, **Então** vê o RITM0001311 e não vê o RITM0001312, nem pela URL direta.

### RN-035. O que o solicitante e o beneficiário nunca veem (MVP)

**Regra.** Nunca veem: notas privadas e seus anexos; tarefas filhas (SCTASK, ITASK, PTASK, CTASK); prioridade, impacto calculado, relógios internos e violações; vínculos com PRB e CHG (RN-026); trilha de auditoria; registros de outros solicitantes; nome completo de quem está na fila. A regra vale em toda saída: tela, API, e-mail, feed, busca e exportação (detalhe das notas em RN-351 e RN-355 a RN-359).

**Aceite.** **Dado** o RITM0001311 com a SCTASK0002047 e duas notas privadas, **Quando** o beneficiário chama a API de registros com o próprio token pedindo o RITM, **Então** a resposta não traz tarefas nem notas privadas, e um pedido direto pela SCTASK0002047 retorna "não encontrado".

### RN-036. Pessoas em cópia (MVP)

**Regra.** O agente pode adicionar pessoas em cópia (lista de observação) num INC ou RITM. Pessoa em cópia recebe as notificações de nota pública e de mudança de estado, e lê o registro como um beneficiário (RN-034), sem poder reabrir nem cancelar. O solicitante pode adicionar em cópia colegas que tenham acesso ao mesmo portal. Registros sensíveis não aceitam pessoas em cópia.

**Aceite.** **Dado** o INC0004512 com Paula Gomes em cópia, **Quando** o agente escreve uma nota pública, **Então** Paula recebe o e-mail e, ao abrir o link, vê o incidente sem notas privadas.

## 14. Feed do usuário

### RN-037. O que entra no feed (MVP)

**Regra.** O feed pessoal (D-011) mostra eventos dos registros em que a pessoa está envolvida (solicitante, beneficiário, em cópia, responsável, membro do grupo atribuído quando ela escolhe "seguir o grupo", aprovador, mencionada), na ordem do mais recente: registro criado; mudança de estado; nota pública; nota privada (só para quem pode lê-la); aprovação pedida a ela e aprovação decidida no registro dela; atribuição a ela ou ao seu grupo; menção; SLA em risco ou violado (só para agentes do registro); artigo de erro conhecido publicado para um problema que ela segue. Cada evento mostra número, título, autor, quando e um trecho de até 280 caracteres.

**Aceite.** **Dado** a solicitante Ana Ribeiro, **Quando** um agente escreve uma nota pública no RITM0001311 dela, **Então** o evento "Nota de Lucas F. no RITM0001311" aparece no topo do feed dela em até 10 segundos.

### RN-038. O que nunca entra no feed (MVP)

**Regra.** Nunca entram no feed: nota privada para quem não pode lê-la (inclusive o solicitante que também é agente, quando ele está apenas como solicitante e não tem acesso de agente àquele registro); eventos de registros que a pessoa deixou de poder ler (o evento some do feed na próxima consulta); eventos de registros sensíveis para quem não está na lista de leitura (RN-030); mudanças de campos internos (prioridade, grupo, SLA) para o solicitante; eventos de lote de demonstração para usuários reais em instalação mista (RN-665); trilha de auditoria. O feed é montado por consulta sujeita à RLS, nunca por cópia desnormalizada que escape dela.

**Por quê.** O feed é uma saída como e-mail e API (R-001), e cópia desnormalizada vira vazamento quando a permissão muda.

**Aceite.** **Dado** o agente Lucas Ferreira, que abriu como solicitante o RITM0001360 atendido pelo grupo "Acessos e Identidade", do qual ele não faz parte, **Quando** o grupo escreve uma nota privada no RITM0001360, **Então** o feed de Lucas não mostra o evento.

### RN-039. Filtros e retenção do feed (MVP)

**Regra.** O feed tem filtros "Tudo", "Meus pedidos", "Meu trabalho", "Menções" e "Aprovações". Mostra os últimos 90 dias, com rolagem por páginas de 30 eventos; eventos mais antigos continuam no histórico de cada registro. Marcar como lido é por evento e "Marcar tudo como lido".

**Aceite.** **Dado** um evento de 100 dias atrás, **Quando** a pessoa rola o feed até o fim, **Então** o feed termina em "Eventos de até 90 dias. Para ver mais, abra o registro." e o evento continua no histórico do registro.

## 15. Página inicial

### RN-040. Página inicial escolhível (MVP)

**Regra.** Cada pessoa escolhe a página inicial no perfil entre: "Meu feed", "Painéis" (se tiver papel de agente ou superior) e "Portal" (um dos portais a que tem acesso). A escolha vale para o acesso à raiz do sistema e depois do login, salvo quando o login veio de um link específico, que tem precedência.

**Aceite.** **Dado** Juliana Alves com página inicial "Painéis", **Quando** ela faz login a partir de um link de e-mail para o INC0004512, **Então** vai direto para o INC0004512; **Quando** faz login pela raiz, **Então** vai para os painéis.

### RN-041. Padrão por papel (MVP)

**Regra.** Enquanto a pessoa não escolher, vale o padrão definido pelo administrador por papel. Padrão de fábrica: `solicitante` vai para o portal principal da instalação; `agente`, `coordenador` e `gestor_de_mudancas` vão para "Painéis" (fila do grupo); `administrador` e `auditor` vão para "Meu feed". Se a página escolhida deixar de estar disponível (portal desativado, papel removido), vale o padrão do papel.

**Aceite.** **Dado** um usuário só com o papel `solicitante` que escolheu o portal "RH", **Quando** o administrador desativa o portal "RH", **Então** o próximo login leva ao portal principal e o perfil mostra "Sua página inicial foi trocada porque o portal RH foi desativado."

## 16. Outras regras gerais

### RN-042. Usuário inativo (MVP)

**Regra.** Usuário desativado não faz login, não recebe notificações e não pode ser escolhido como responsável, beneficiário, aprovador ou pessoa em cópia. Registros em que ele era responsável voltam para a fila do grupo (responsável vazio), com nota privada automática. Aprovações pendentes dele seguem RN-417. Como solicitante, os registros continuam; notas públicas deixam de gerar e-mail para ele.

**Aceite.** **Dado** o agente Pedro Nunes responsável por 8 registros, **Quando** o administrador o desativa, **Então** os 8 ficam sem responsável na fila dos respectivos grupos, cada um com a nota privada "Responsável anterior desativado em 07/12/2026".

### RN-043. Rótulos configuráveis, estados fixos (MVP)

**Regra.** O administrador muda o rótulo de exibição de estados, motivos de espera, códigos de fechamento e motivos de reatribuição; não muda a lista de estados nem as transições (P-002). O valor técnico gravado é sempre o do glossário. Workflow configurável fica para a fase 3.

**Aceite.** **Dado** o administrador que renomeia o rótulo de `em_atendimento` de INC para "Em andamento", **Quando** um agente abre o kanban de incidentes, **Então** a coluna e o estado mostram "Em andamento" e a API continua retornando `em_atendimento`.

### RN-044 a RN-049. Reservadas

## 17. Modo demonstração

O modo demonstração atende D-009 com os dois formatos de P-008 e o tratamento do risco R-005. As regras abaixo usam a faixa RN-650 a RN-699.

### RN-650. Dois formatos de demonstração (MVP)

**Regra.** Há dois formatos: (a) instalação dedicada de demonstração, recomendada, com reset agendado (RN-663); (b) carga de um lote de dados fictícios numa instalação comum, permitida só com a variável de ambiente ligada (RN-651). Instalações de produção de cliente nascem com a variável desligada e o checklist de go-live confere isso.

**Aceite.** **Dado** uma instalação provisionada pelo procedimento padrão de cliente, **Quando** o administrador abre "Administração > Demonstração", **Então** vê "Modo demonstração indisponível nesta instalação" e nenhum botão de carga.

### RN-651. Variável de ambiente obrigatória (MVP)

**Regra.** Carregar e remover lote só funciona com `FEEDSM_PERMITE_DEMO=true`, lida e validada em `lib/env.ts`. O servidor checa a variável a cada operação, não só na tela. Qualquer outro valor, ou a ausência, desliga o modo.

**Aceite.** **Dado** `FEEDSM_PERMITE_DEMO` ausente, **Quando** alguém chama a rota de carga de lote diretamente, **Então** a resposta é recusada e a tentativa é auditada.

### RN-652. Só o administrador carrega e remove (MVP)

**Regra.** Só `administrador` carrega ou remove lote, com confirmação que nomeia o que acontece: "Carregar o lote de demonstração 'Empresa Exemplo'? Serão criados 300 usuários fictícios, 12 grupos e cerca de 900 registros. Nenhum e-mail será enviado." Uma instalação tem no máximo um lote carregado por vez.

**Aceite.** **Dado** um lote já carregado, **Quando** o administrador tenta carregar outro, **Então** recebe "Já existe um lote de demonstração carregado. Remova o lote atual antes de carregar outro."

### RN-653. Lote marcado (MVP)

**Regra.** Toda linha criada pela carga (usuários, grupos, serviços, portais, itens de catálogo, registros, notas, aprovações, anexos, relógios, auditoria) recebe `lote_demo_id`. Linhas criadas depois por pessoas sobre dados do lote (ex.: nota escrita durante a apresentação num INC fictício) herdam o `lote_demo_id` do registro.

**Aceite.** **Dado** o INC0004700 do lote demo, **Quando** o apresentador escreve uma nota pública nele, **Então** a nota recebe o mesmo `lote_demo_id` e sai na remoção do lote.

### RN-654. Conteúdo do lote (MVP)

**Regra.** O lote padrão "Empresa Exemplo" traz uma empresa fictícia de 300 pessoas, todas com conta de usuário fictícia e nomes brasileiros fictícios (35 delas agentes, coordenadores, gestores de mudança ou administradores, dentro do porte D-003), 2 portais (TI e RH), 25 itens de catálogo, 12 grupos com coordenadores, 15 serviços, cerca de 900 registros principais (480 INC, 150 REQ com 220 RITM, 20 PRB com 5 erros conhecidos publicados, 30 CHG), mais as SCTASK, ITASK, PTASK e CTASK desses registros; as 30 CHG são dos três tipos com janelas no calendário (incluindo um conflito e uma janela de congelamento). O lote traz ainda 40 artigos, aprovações em todos os estados e violações de SLA suficientes para o painel operacional mostrar risco. Nenhum dado real, nenhum CPF válido, telefones no padrão fictício (11) 90000-0000.

**Aceite.** **Dado** o lote carregado, **Quando** o apresentador abre o calendário de mudanças da semana corrente, **Então** vê ao menos uma mudança marcada com conflito e uma janela de congelamento.

### RN-655. Datas relativas ao momento da carga (MVP)

**Regra.** As datas do lote são definidas como deslocamentos em relação ao momento da carga (ex.: "aberto há 3 dias úteis", "janela daqui a 2 dias às 22h") e convertidas na hora da carga, respeitando o calendário de expediente. Relógios de SLA são recalculados para refletir esses deslocamentos.

**Por quê.** Demonstração com tudo vencido em 2025 não convence ninguém.

**Aceite.** **Dado** a carga feita em 07/12/2026 às 10h, **Quando** o apresentador abre o INC demo descrito como "aberto há 2 horas, P2", **Então** ele mostra criação às 08h00 de 07/12/2026 e 25% do SLA consumido.

### RN-656. Numeração do lote (MVP)

**Regra.** Registros do lote consomem as sequências normais de P-005 (RN-001). A remoção deixa lacunas na numeração, que nunca são reaproveitadas (RN-002). Em instalação mista, isso é informado na confirmação de carga.

**Por quê.** Sequência paralela para demonstração duplicaria lógica e arriscaria colisão.

**Aceite.** **Dado** a última requisição real REQ0001100, **Quando** o lote com 150 REQ é carregado e depois removido, **Então** a próxima REQ real é a REQ0001251.

### RN-657. Contas fictícias (MVP)

**Regra.** Usuários do lote usam endereços no domínio reservado `demo.feedsm.invalid` (o domínio `.invalid` nunca entrega e-mail). Na instalação dedicada, o administrador vê as senhas das contas de apresentação ("Solicitante", "Agente N1", "Coordenador", "Gestor de mudanças"). Na instalação mista, as contas fictícias não fazem login, salvo se o administrador ligar "Permitir login das contas de demonstração", ação auditada que expira em 24 horas.

**Aceite.** **Dado** uma instalação mista com o lote carregado, **Quando** alguém tenta login com `ana.solicitante@demo.feedsm.invalid`, **Então** o login é recusado com a mensagem padrão de credenciais inválidas.

### RN-658. Saídas desligadas para dados de demonstração (MVP)

**Regra.** Nenhum evento de registro com `lote_demo_id` gera e-mail, mensagem de Slack ou Teams, webhook de saída ou chamada a qualquer integração de saída. As notificações aparecem só dentro do app. A checagem é feita no despachante de notificações, depois da montagem da mensagem e antes do envio.

**Aceite.** **Dado** o INC0004700 do lote, **Quando** o apresentador o atribui a um agente fictício, **Então** a notificação aparece no sino do app e nenhum envio é registrado no log do provedor de e-mail nem do Slack.

### RN-659. Integrações de entrada não tocam o lote (MVP)

**Regra.** E-mails recebidos, webhooks e chamadas de API nunca criam nem alteram registros do lote; um e-mail cujo threading aponte para um registro demo vira registro real novo. Origens de integração do lote, se existirem para demonstrar a tela, nascem desativadas.

**Aceite.** **Dado** uma resposta de e-mail com o número INC0004700 no assunto, **Quando** a entrada por e-mail processa a mensagem, **Então** cria um incidente real novo e não toca o INC0004700.

### RN-660. Aviso visível (MVP)

**Regra.** Com um lote carregado, todas as telas de agentes e administradores mostram a faixa "Modo demonstração: há dados fictícios nesta instalação". Registros do lote mostram o selo "Demonstração" no cabeçalho e no cartão do kanban.

**Aceite.** **Dado** um lote carregado, **Quando** qualquer agente abre a fila, **Então** vê a faixa de aviso e o selo nos registros do lote.

### RN-661. Remoção total por lote (MVP)

**Regra.** "Remover lote de demonstração" apaga fisicamente as linhas de negócio com o `lote_demo_id` (registros, notas, aprovações, vínculos, relógios, eventos de feed, notificações, usuários e contas do Auth fictícios, configurações do lote e arquivos no Storage), numa operação que, se falhar, não deixa remoção parcial visível e pode ser retomada. A auditoria não é apagada (P-029): as linhas de auditoria do lote mantêm o `lote_demo_id`, deixam de aparecer na interface e só saem pela retenção (RN-618). Ao final, registra na auditoria a quantidade removida por tabela. É a única exclusão física de registros admitida (RN-016).

**Aceite.** **Dado** um lote com 907 registros, **Quando** o administrador confirma a remoção, **Então** uma consulta por `lote_demo_id` em todas as tabelas, exceto `auditoria`, retorna zero linhas, as linhas de auditoria do lote continuam no banco e fora da tela de auditoria, e a auditoria registra "Lote Empresa Exemplo removido: 907 registros, 300 usuários, 12 grupos".

### RN-662. Dado real nunca depende de dado de demonstração (MVP)

**Regra.** O servidor recusa vínculo entre registro real e registro demo (RN-027), atribuição de registro real a grupo ou usuário demo e uso de item de catálogo demo por usuário real. Se, mesmo assim, a remoção encontrar referência de linha real para linha demo, ela para antes de apagar qualquer coisa e lista as referências.

**Aceite.** **Dado** um agente real tentando atribuir o INC0004512 (real) ao grupo demo "Infra Exemplo", **Quando** salva, **Então** recebe "Registros reais não podem ser atribuídos a grupos de demonstração."

### RN-663. Instalação dedicada com reset agendado (MVP)

**Regra.** Na instalação dedicada de demonstração, um agendamento diário (padrão 03h00 no fuso da instalação, configurável) remove o lote e carrega de novo, recalculando as datas (RN-655). O administrador pode disparar o reset manualmente.

**Aceite.** **Dado** a instalação dedicada com reset às 03h00, **Quando** o agendamento roda, **Então** às 03h15 há um lote novo com datas relativas ao horário da carga e as alterações feitas no dia anterior não existem mais.

### RN-664. Desligar a variável com lote carregado (MVP)

**Regra.** Se `FEEDSM_PERMITE_DEMO` for desligada com um lote carregado, os dados permanecem (o lote não é apagado sozinho), a faixa de aviso continua e só a remoção fica disponível ao administrador, com o aviso "A variável de demonstração está desligada. Só é possível remover o lote atual."

**Aceite.** **Dado** um lote carregado e a variável desligada, **Quando** o administrador abre "Administração > Demonstração", **Então** vê apenas o botão "Remover lote de demonstração".

### RN-665. Relatórios e feed em instalação mista (MVP)

**Regra.** Em instalação mista, painéis, relatórios, busca, feed e exportações excluem por padrão registros do lote para usuários reais; o administrador real vê os dois. Os usuários fictícios veem só o lote: em instalação mista, o perfil com `lote_demo_id` não alcança registro nem perfil real em nenhuma consulta, qualquer que seja o papel dele (RLS, `instalacao.demo_dedicada = false`, REV-014), e também não grava nada fora do lote (RN-666). A instalação dedicada não tem essa separação.

**Aceite.** **Dado** uma instalação mista, **Quando** o coordenador real abre o painel operacional, **Então** os indicadores não incluem nenhum registro com `lote_demo_id`.

### RN-666. Papel e escrita do perfil do lote em instalação mista (MVP)

**Regra.** Em instalação mista, o perfil com `lote_demo_id` não exerce `administrador` nem `auditor`, mesmo que o papel esteja atribuído a ele: o banco descarta esses dois papéis ao calcular os papéis da pessoa. Agente, coordenador e gestor de mudanças continuam valendo, porque o que eles leem e gravam fica restrito ao lote. Tudo o que o perfil do lote grava nasce no lote ou é linha da própria conta fictícia (carrinho, notificação, visão salva), e qualquer inclusão, alteração ou exclusão que atinja registro, nota, aprovação, vínculo, anexo, objeto do Storage (`marca` e `anexos`), configuração ou pessoa real é recusada. Na instalação de demonstração dedicada, os papéis valem por inteiro (REV-029).

**Por quê.** A conta do lote tem senha conhecida da apresentação (RN-657); com papel de administrador numa instalação com dado real, ela trocaria a marca, leria a lista de registros sensíveis ou mudaria a configuração do cliente.

**Aceite.** **Dado** uma instalação mista com o administrador do lote logado com segundo fator, **Quando** ele tenta apagar o logotipo da instalação ou abrir o resumo de registros sensíveis, **Então** a exclusão é recusada e o resumo vem vazio; **Dado** a mesma ação numa instalação dedicada, **Então** as duas funcionam.

### RN-667 a RN-699. Reservadas
