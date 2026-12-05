# Notas públicas e privadas

Este documento define quem escreve e quem lê notas públicas e privadas, por onde cada tipo de nota pode sair do FeedSM, como funcionam a resposta por e-mail, as menções, os anexos de nota, a edição e a exclusão, e como as notas de tarefas filhas aparecem no registro pai, inclusive no caso especial do agente de uma SCTASK. A privacidade da nota privada é a regra mais sensível do produto (risco R-001): ela é garantida no banco (RLS e separação física, P-004) e em toda saída. Faixa de IDs: RN-350 a RN-399.

Formato de cada regra: ID e título, fase, enunciado, justificativa quando não é óbvia, exemplo e critério de aceite. Números e nomes são fictícios.

## 1. Tipos de nota e acesso

### RN-350. Dois tipos de nota (MVP)

**Regra.** Toda nota é pública ou privada, definido na criação e nunca alterado (RN-361).

| Tipo | Rótulo na interface | Finalidade |
| --- | --- | --- |
| Pública | "Resposta ao solicitante" | Conversa com solicitante, beneficiário e pessoas em cópia. Gera notificação para eles |
| Privada | "Nota interna" | Registro de trabalho entre times. Nunca chega a quem não é agente com acesso ao registro |

**Por quê.** Os rótulos dizem quem vai ler, que é o que importa na hora de escrever. Os nomes técnicos seguem o glossário.

**Aceite.** **Dado** o editor de notas do INC0004512, **Quando** o agente o abre, **Então** vê as duas abas "Resposta ao solicitante" e "Nota interna", com a aba ativa destacada por cor e texto, não só por cor.

### RN-351. Quem escreve e quem lê (MVP)

**Regra.**

| Quem | Escreve pública | Lê pública | Escreve privada | Lê privada |
| --- | --- | --- | --- | --- |
| Solicitante do registro | Sim, enquanto não terminal (RN-011) | Sim | Não | Não |
| Beneficiário (RITM) | Sim, no próprio RITM | Sim, no próprio RITM | Não | Não |
| Pessoa em cópia (RN-036) | Não | Sim | Não | Não |
| Aprovador designado (RN-403) | Não (decide pela APR) | Sim | Não | Não |
| Agente com acesso ao registro | Sim | Sim | Sim | Sim |
| Agente com acesso só à SCTASK | Sim, no RITM pai (RN-367) | Sim, no RITM pai | Sim, na SCTASK e no RITM pai | Ver RN-367 |
| Coordenador, gestor de mudanças | Como agente, nos registros a que têm acesso | Idem | Idem | Idem |
| Auditor | Não | Sim | Não | Sim |
| Administrador | Como agente, se tiver acesso ao registro | Idem | Idem | Idem; em registro sensível, ver RN-030 |
| Conta de integração | Conforme escopo da chave (`notas_privadas:ler`, RN-558) | Conforme escopo | Só com escopo explícito de escrita privada | Só com escopo explícito de leitura privada |

"Acesso ao registro" segue RN-521 a RN-525 (grupos-e-times) e os níveis por tipo de RF-327. Um agente que é solicitante de um registro atendido por outro grupo é tratado só como solicitante naquele registro (RN-372).

**Aceite.** **Dado** o beneficiário Bruno Carvalho, **Quando** ele tenta enviar pela API uma nota com `visibilidade = privada` no RITM0001311, **Então** a API recusa com "Você não pode escrever notas internas." e nada é gravado.

### RN-352. Padrão do editor do agente (MVP)

**Regra.** Para agentes, o editor abre na aba "Nota interna". Enviar uma "Resposta ao solicitante" mostra no botão o destino ("Enviar resposta para Ana Ribeiro e 1 pessoa em cópia"). Ao trocar de aba com texto digitado, o texto é mantido e a cor e o rótulo do editor mudam.

**Por quê.** Errar para o lado privado é corrigível; errar para o lado público não é.

**Aceite.** **Dado** um agente que abre o INC0004512, **Quando** o editor carrega, **Então** a aba ativa é "Nota interna" e o botão diz "Salvar nota interna".

## 2. Nota pública por e-mail

### RN-353. Resposta por e-mail vira nota pública (MVP)

**Regra.** Uma resposta ao e-mail de notificação de um registro, enviada por solicitante, beneficiário, pessoa em cópia ou agente com acesso, vira nota pública do registro, com o texto sem a parte citada e os anexos permitidos (RN-013). Agente que responde por e-mail sempre gera nota pública; nota interna por e-mail não existe. O reconhecimento do registro (threading) segue RN-577 e a autenticação do remetente, RN-578. Registro terminal segue RN-011.

**Aceite.** **Dado** o INC0004512 em `em_espera` com `aguardando_usuario`, **Quando** João Mendes responde o e-mail com "Reiniciei e continua igual" e um print, **Então** o texto e o print viram nota pública de João, e o INC volta para `em_atendimento` (RN-315).

### RN-354. Resposta de quem não participa (MVP)

**Regra.** Resposta por e-mail vinda de endereço que não é de participante do registro (participante conforme RN-577) não vira nota. O FeedSM cria um registro novo para esse remetente (se ele for usuário ativo ou de domínio aceito; senão, a mensagem vai para a quarentena da entrada por e-mail) com vínculo `relacionado`, e registra uma nota privada no registro original: "E-mail de paulo@fornecedor.com.br recebido e não anexado por não ser participante."

**Por quê.** Encaminhamento de e-mail não pode dar a terceiros um canal de escrita (nem de leitura, pela notificação seguinte).

**Aceite.** **Dado** o INC0004512 de João Mendes, **Quando** chega uma resposta de um endereço desconhecido com o número no assunto, **Então** o texto não aparece no INC0004512 e o agente vê a nota privada de aviso.

## 3. A nota privada nunca sai

### RN-355. Saídas proibidas para nota privada (MVP)

**Regra.** O conteúdo de nota privada (texto, anexos, nome dos anexos, trecho, contagem por registro) nunca aparece em:

| Saída | Regra |
| --- | --- |
| E-mail de qualquer tipo | Nunca, nem para agentes (RN-356) |
| Webhook de saída | Nunca (RN-357) |
| Mensagem de Slack ou Teams | Nunca, nem em canal de grupo, nem em mensagem direta |
| Feed de quem não lê nota privada no registro | Nunca (RN-038) |
| Exportação feita por solicitante ou com escopo de solicitante | Nunca (RN-358) |
| Busca de solicitante | Nunca (RN-359) |
| API chamada com sessão ou token de solicitante | Nunca (RN-359) |
| Portal de serviços | Nunca |
| Modelos de mensagem | Variáveis de nota privada não existem nos modelos (RN-465) |

A garantia está no banco: notas privadas ficam em estrutura separada (P-004) com RLS que só libera para quem pode lê-las, e os despachantes de notificação e webhook não têm consulta que leia essa estrutura.

**Aceite.** **Dado** o INC0004512 com 3 notas privadas, **Quando** um teste automatizado percorre e-mail, webhook, Slack, Teams, feed, portal, busca e API com as credenciais do solicitante, **Então** nenhuma saída contém o texto, o nome dos anexos ou a contagem das notas privadas.

### RN-356. Aviso de nota privada para o time, sem conteúdo (MVP)

**Regra.** O evento "nova nota interna" notifica responsável e menções dentro do app com o trecho. Por e-mail, Slack e Teams, vai só o aviso sem conteúdo: "Nova nota interna de Lucas Ferreira no INC0004512" e o link, que exige login.

**Por quê.** O time precisa saber que há algo novo; o conteúdo não pode trafegar fora do FeedSM.

**Aceite.** **Dado** a agente Juliana mencionada numa nota interna do INC0004512, **Quando** recebe o e-mail de menção, **Então** o e-mail diz "Lucas Ferreira mencionou você numa nota interna do INC0004512" e não traz o texto da nota.

### RN-357. Webhook de saída (MVP)

**Regra.** Eventos de nota privada não existem no catálogo de eventos de webhook de saída; o payload de qualquer evento (ex.: `registro.atualizado`) nunca inclui notas privadas. Ver RN-580 e RN-595 a RN-598.

**Aceite.** **Dado** um webhook de saída assinando todos os eventos do INC0004512, **Quando** um agente escreve nota interna, **Então** nenhuma entrega é feita para esse evento.

### RN-358. Exportação (MVP)

**Regra.** Exportação (CSV, PDF do registro) respeita o papel de quem exporta: com papel de agente e acesso ao registro, notas privadas entram só se a pessoa marcar "Incluir notas internas", e o arquivo recebe o rodapé "Contém notas internas. Não encaminhe ao solicitante."; o solicitante nunca exporta nota privada. A exportação com notas internas é auditada.

**Aceite.** **Dado** o solicitante João, **Quando** ele usa "Baixar histórico em PDF" do INC0004512 no portal, **Então** o PDF tem só notas públicas e não tem o rodapé de notas internas.

### RN-359. Busca e API (MVP)

**Regra.** A busca global indexa notas privadas em índice consultável só por quem pode lê-las; o solicitante que busca um termo presente só numa nota privada não recebe o registro como resultado por causa daquele termo. A API aplica a RLS da sessão ou do escopo do token; não há parâmetro que inclua notas privadas para quem não pode lê-las.

**Aceite.** **Dado** a palavra "senhaprovisoria" escrita só numa nota interna do INC0004512, **Quando** o solicitante João busca "senhaprovisoria", **Então** a busca não retorna nada.

## 4. Anexos, conversão e menções

### RN-360. Anexos herdam a visibilidade da nota (MVP)

**Regra.** Anexo enviado numa nota tem a visibilidade dela e não pode ser movido para outra nota. A URL assinada (RN-013) só é gerada depois de checar a leitura daquela nota. Anexos do formulário do RITM são públicos para quem lê o RITM.

**Aceite.** **Dado** o print "log_firewall.png" anexado numa nota interna do INC0004512, **Quando** o solicitante tenta baixar pelo identificador do anexo, **Então** recebe "não encontrado" e nenhuma URL é gerada.

### RN-361. Privada não vira pública (MVP)

**Regra.** Não existe conversão de nota privada em pública, nem o contrário. O agente pode usar "Copiar para resposta ao solicitante", que abre o editor público com o texto da nota interna para revisão; ao enviar, nasce uma nota pública nova, e a nota interna continua igual. Anexos não são copiados: o agente anexa de novo o que quiser tornar público.

**Por quê.** Conversão no lugar mudaria a visibilidade de algo que já foi escrito pensando em outro público.

**Aceite.** **Dado** uma nota interna com um anexo, **Quando** o agente usa "Copiar para resposta ao solicitante" e envia, **Então** existe uma nota pública nova sem o anexo e a nota interna continua privada.

### RN-362. Menções (MVP)

**Regra.** Digitar `@` e o nome menciona uma pessoa. Em nota interna, só podem ser mencionadas pessoas que leem notas privadas daquele registro; em resposta ao solicitante, qualquer pessoa que leia o registro. A menção gera notificação (RN-456) e evento no feed da pessoa (RN-037). Mencionar um grupo (`@Infraestrutura`) notifica o coordenador do grupo (fase 2: todos os membros com opção).

**Aceite.** **Dado** uma nota interna do INC0004512, **Quando** o agente digita "@Pau", **Então** a lista sugere só agentes com acesso ao INC0004512, e Paula Gomes (pessoa em cópia, sem acesso a notas internas) não aparece.

### RN-363. Menção não concede acesso (MVP)

**Regra.** Mencionar não dá acesso a ninguém. Se o texto mencionar, por API ou colagem, alguém sem acesso, a nota é gravada sem o vínculo de menção para essa pessoa, ela não é notificada e o autor vê "Paulo Reis não tem acesso a este registro e não foi notificado."

**Aceite.** **Dado** uma nota interna enviada pela API com menção a um usuário sem acesso ao registro, **Quando** a nota é gravada, **Então** nenhuma notificação é enviada a esse usuário.

## 5. Edição e exclusão

### RN-364. Edição em janela curta (MVP)

**Regra.** O autor pode editar a própria nota por até 15 minutos depois de criá-la. Cada edição guarda a versão anterior na auditoria e a nota mostra "editada às 10:14". Depois de 15 minutos, a nota não muda; o caminho é escrever outra. Ninguém edita nota de outra pessoa, nem o administrador.

**Aceite.** **Dado** uma nota escrita às 10:00, **Quando** o autor tenta editar às 10:16, **Então** o botão "Editar" não aparece e a API recusa com "Notas só podem ser editadas até 15 minutos depois de criadas."

### RN-365. Nota pública editada depois de notificada (MVP)

**Regra.** A notificação da nota pública é enviada 60 segundos depois da criação (para permitir corrigir erro de digitação antes do envio); edição feita dentro desse intervalo segue na notificação. Edição feita depois do envio não gera novo e-mail; o registro mostra a versão atual com a marca "editada".

**Aceite.** **Dado** uma nota pública criada às 10:00:00, **Quando** o autor edita às 10:00:40, **Então** o e-mail enviado às 10:01:00 já traz o texto editado.

### RN-371. Exclusão lógica (MVP)

**Regra.** O autor pode excluir a própria nota por até 15 minutos. A exclusão é lógica: a nota some da linha do tempo para todos e aparece como "Nota excluída por Lucas Ferreira às 10:05"; o conteúdo continua na auditoria, legível só por auditor e administrador (e, para nota privada, sem ampliar quem lê). Nota pública já notificada pode ser excluída na janela, mas o e-mail já enviado não volta; a tela avisa antes: "Esta resposta já foi enviada por e-mail. Excluir aqui não apaga o e-mail recebido." Anexos de nota excluída deixam de gerar URL.

**Aceite.** **Dado** uma nota pública com anexo enviada por e-mail às 10:01, **Quando** o autor a exclui às 10:05, **Então** a linha do tempo mostra "Nota excluída", o anexo não pode mais ser baixado e o auditor ainda lê o texto na trilha.

## 6. Notas em tarefas filhas

### RN-366. Notas de tarefa filha visíveis no pai para agentes (MVP)

**Regra.** A linha do tempo de RITM, INC, PRB e CHG mostra, para agentes com acesso ao pai, também as notas internas das tarefas filhas (SCTASK, ITASK, PTASK, CTASK), identificadas com o número da tarefa ("SCTASK0002047: Criado usuário no ERP"), com filtro "Mostrar notas das tarefas". Quem não pode ler aquela tarefa não vê as notas dela no pai.

**Aceite.** **Dado** o RITM0001311 com a SCTASK0002055 e uma nota interna nela, **Quando** o agente do grupo do RITM abre o RITM, **Então** vê a nota marcada "SCTASK0002055" na linha do tempo.

### RN-367. Notas e o caso especial da SCTASK (MVP)

**Regra.** O agente com acesso só à SCTASK (RN-115) lê: as notas da própria tarefa; as notas públicas e as notas internas do RITM pai. Não lê notas de outras SCTASK do mesmo RITM, nem notas de outros RITM da REQ. Escreve nota interna na tarefa e no RITM pai, e resposta ao solicitante no RITM pai. A linha do tempo do RITM, vista por ele, omite as notas de tarefas irmãs.

**Por quê.** Ele precisa do contexto do item e de falar com o solicitante, não do trabalho dos outros times.

**Aceite.** **Dado** a agente Débora, só com acesso à SCTASK0002055, e a SCTASK0002056 do mesmo RITM com uma nota interna do grupo "Sistemas Corporativos", **Quando** Débora abre o RITM0001311, **Então** vê as notas do RITM e não vê a nota da SCTASK0002056.

### RN-368. Tarefas filhas só têm notas internas (MVP)

**Regra.** SCTASK, ITASK, PTASK e CTASK aceitam só nota interna. A conversa com o solicitante acontece no pai; o editor da tarefa oferece "Responder ao solicitante no RITM0001311", que abre o editor público do pai.

**Aceite.** **Dado** a SCTASK0002055, **Quando** o agente abre o editor, **Então** não há aba "Resposta ao solicitante", e sim o atalho para responder no RITM pai.

## 7. Outras regras

### RN-369. Formatação e sanitização (MVP)

**Regra.** Notas aceitam texto com formatação simples (negrito, itálico, listas, links, código) e até 20.000 caracteres. O conteúdo é sanitizado no servidor antes de gravar e escapado na saída; HTML de e-mail recebido é convertido para texto com formatação simples. Imagens coladas viram anexos.

**Aceite.** **Dado** uma nota com `<script>alert(1)</script>`, **Quando** é gravada e exibida, **Então** aparece como texto literal e nenhum script é executado.

### RN-370. Notas automáticas do sistema (MVP)

**Regra.** Notas geradas por regras (rejeição de aprovação, unificação de duplicado, cópia para filhos, mudança de estado por integração) têm autor "FeedSM" com a regra de origem, e a visibilidade definida pela regra que a gera. Notas automáticas não podem ser editadas nem excluídas.

**Aceite.** **Dado** a nota pública automática de rejeição no RITM0001311, **Quando** um agente passa o cursor no autor, **Então** lê "FeedSM: rejeição de aprovação APR0003310" e não há opção de editar.

### RN-372. Agente que é solicitante (MVP)

**Regra.** Num registro em que o agente é solicitante e que não está ao alcance dos seus grupos, ele é tratado como solicitante: não lê nem escreve notas internas, e o editor dele mostra só "Resposta ao time".

**Aceite.** **Dado** o agente Lucas, solicitante do RITM0001360 atendido por "Acessos e Identidade", **Quando** ele abre o RITM, **Então** não vê as notas internas e não tem a aba "Nota interna".

### RN-373. Toda saída nova passa por teste de isolamento (MVP)

**Regra.** Qualquer canal de saída novo (relatório, integração, exportação, conector de chat) só entra em produção com teste automatizado provando que não expõe nota privada a quem não pode lê-la, nos moldes do critério de RN-355.

**Por quê.** R-001: o vazamento costuma vir do caminho novo que ninguém lembrou de proteger.

**Aceite.** **Dado** a spec de um novo relatório em CSV, **Quando** ela chega ao portão de aprovação, **Então** contém um caso de teste de isolamento de nota privada referenciando RN-355.

### RN-374 a RN-399. Reservadas
