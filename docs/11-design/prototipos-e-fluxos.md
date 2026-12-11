# Protótipos e fluxos do FeedSM

Etapa 3B-4b. Quatro protótipos navegáveis das jornadas J-01 a J-04 (`docs/01-produto/personas-e-jornadas.md`), montados com interações reais do Figma entre os quadros TELA que já existem. Nenhum quadro foi copiado nem recriado. A página `09 Protótipos e Fluxos` traz o diagrama de cada protótipo, com caminho feliz, desvios e as etapas da jornada que ainda não têm quadro.

Arquivo: Figma `8BWZwPyLpRqwpVbzWirW8K`. Data de referência dos textos: sexta 04/12/2026 14:12 (P-054), com uma exceção na J-01: os quadros da compra (TELA-010 a 016) e da aprovação pelo Teams (TELA-042) mostram segunda, 30/11/2026 (seção 5, item 7).

## 1. Como abrir

1. Vá à página indicada no ponto de partida (05, 06 ou 07).
2. Abra o modo de apresentação e escolha o fluxo pelo nome, no menu de fluxos.
3. Clique nos botões, abas e números de registro indicados no diagrama.
4. Desvios marcados "Entrada pelo link do nó" não têm gatilho visível no quadro de origem. Para vê-los, clique no texto do nó, no passo do diagrama da página 09: o link leva ao quadro no editor.

## 2. Limite do Figma e decisão tomada

Uma interação de navegação só aponta para um quadro de topo da mesma página (a API recusou o destino em outra página com "destinations must be a different top-level frame on the same page"). Por isso cada protótipo fica na página das suas telas, e a J-01, que passa pelo portal, pela aprovação e pelo atendimento, tem três pontos de partida. A passagem entre páginas fica no diagrama, pelos links de nó (os textos `TELA-nnn, nó x:y` de cada passo são links para o quadro).

## 3. Pontos de partida e interações

Interações lidas de volta no arquivo depois de montadas: todos os destinos são quadros TELA de topo da mesma página, e os pontos de partida ficaram só os seis nomes abaixo (os fluxos automáticos que o Figma cria ao ligar uma interação foram removidos).

| Jornada | Ponto de partida (nome no menu de fluxos) | Página | Nó inicial | Interações |
|---|---|---|---|---|
| J-01 | J-01 Carla pede acesso ao ERP para três pessoas (portal) | 05 Portal | `38:813` (TELA-010, 1280 claro) | 24 |
| J-01 | J-01 etapa 5: Henrique aprova pelo Teams | 05 Portal | `123:22751` (TELA-042) | 8 |
| J-01 | J-01 etapas 6 e 7: o pedido REQ0001024 no atendimento | 06 Atendimento | `41:70` (TELA-101) | 16 |
| J-02 | J-02 Rafael atende o INC0004512 com tarefa para Redes | 06 Atendimento | `43:3109` (TELA-100) | 35 |
| J-03 | J-03 Juliana aprova e acompanha a CHG0000412 | 06 Atendimento | `55:16119` (TELA-110) | 24 |
| J-04 | J-04 Marcos configura o conector do Alertmanager | 07 Administração | `83:11742` (TELA-226) | 28 |
| Total | | | | 135 |

Por página: 32 interações na 05, 75 na 06 e 28 na 07 (eram 21 antes das sete do caminho de 360 da TELA-245, PEND-098). Regra da contagem por fluxo: cada quadro conta no fluxo de cujo diagrama ele faz parte, inclusive os desvios que só entram pelo link do nó; o link do INC0004512 que a fila da TELA-101 (`41:70`) carrega conta na J-01, que é dona desse quadro. Contagem conferida por leitura de volta, percorrendo os destinos a partir de cada ponto de partida. Uma interação é temporizada: o estado Enviando do carrinho (`39:6337`) avança sozinho para a confirmação (`39:6659`) em 1,5 s. As demais são cliques que navegam.

## 4. Diagramas

Na página 09, um bloco por jornada (`165:70` J-01, `165:331` J-02, `165:476` J-03, `165:579` J-04), abaixo de um cabeçalho com instruções e legenda (`165:80749`). Cada passo é uma instância de `_PassoFluxo` (`164:85`, variantes principal, desvio e sem-quadro) e as setas são `_SetaFluxo` (`164:92`). Os dois componentes servem só a essa página.

Legenda: caminho feliz com borda contínua e seta contínua; desvio com fundo rebaixado, borda e seta tracejadas e a marca Desvio escrita; sem quadro com cores de estado crítico e a marca Sem quadro escrita. O tipo está sempre em texto.

### 4.1 J-01 Carla pede acesso ao ERP para três pessoas

| Tipo | Tela e nó | Passo | Ação no protótipo |
|---|---|---|---|
| Principal | TELA-010 `38:813` | Início do portal | 1. Encontrar: clica em Acesso ao ERP Financeiro (desvio da jornada, que busca "acesso ERP": o protótipo começa pelo clique no card, e a busca desenhada, TELA-012, é por "vpn") |
| Desvio | TELA-013 `38:2397` | Catálogo por categoria | Pelo menu Catálogo |
| Principal | TELA-014 `39:4224` | Item do catálogo | 2 e 3. Perfil Consulta e três beneficiários; Adicionar ao carrinho |
| Desvio | TELA-014 `39:4661` | Erro de validação | Solicitar agora com campo obrigatório vazio |
| Principal | TELA-015 `39:5209` | Carrinho | 4. Revisa os cinco itens e o prazo; Enviar pedido |
| Desvio | TELA-015 `39:5918` | Erro de envio | Entrada pelo link do nó; Enviar pedido tenta de novo |
| Desvio | TELA-015 `75:10941` | Linha indisponível | Entrada pelo link do nó |
| Desvio | TELA-015 `75:11417` | Limite do carrinho | Entrada pelo link do nó |
| Principal | TELA-015 `39:6337` | Enviando | Avança sozinho em 1,5 s |
| Principal | TELA-016 `39:6659` | Confirmação de envio | Acompanhar o pedido |
| Principal | TELA-018 `44:4808` | Detalhe da requisição | 6. Acompanha item por item; Cancelar pedido abre o diálogo |
| Desvio | TELA-038 `122:14439` | Cancelar pedido inteiro | Voltar ou Cancelar pedido |
| Desvio | TELA-038 `122:14715` | Cancelamento parcial | 3 cancelados, 2 já em atendimento |
| Desvio | TELA-038 `122:14904` | Erro ao cancelar | Entrada pelo link do nó |
| Sem quadro | TELA-023 `45:14485` | Feed e e-mail de conclusão | 6 e 7. O feed existe; o quadro com a notícia "Acesso de Bruno concluído" não |
| Principal (2º ponto) | TELA-042 `123:22751` | Decidir aprovação pelo chat | 5. Henrique chega pelo cartão do Teams e aprova |
| Desvio | TELA-042 `123:22956` | Erro de comentário | Rejeitar sem comentário |
| Desvio | TELA-042 `123:23159` | Já decidida | Entrada pelo link do nó |
| Principal | TELA-042 `123:23068` | Aprovada | Ver minhas aprovações (o protótipo salta de 30/11, momento da aprovação, para 04/12, a TELA-022; no diagrama `165:70` o passo diz isso) |
| Principal | TELA-022 `45:13527` | Aprovações | Pendentes de Letícia e Diego |
| Desvio | TELA-022 `45:13800` | Rejeitar com motivo | Rejeitar no primeiro cartão |
| Principal (3º ponto) | TELA-101 `41:70` | Fila por equipe | Clica no RITM0001311, SLA em risco |
| Principal | TELA-105 `51:11986` | Detalhe do RITM | Aba Tarefas |
| Desvio | TELA-105 `51:13250` | Aba Aprovações | Aprovada por Henrique |
| Desvio | TELA-130 `145:37438` | Cancelar pelo agente | Entrada pelo link do nó; Cancelar 3 itens leva ao erro |
| Principal | TELA-105 `51:12856` | Aba Tarefas | Clica na SCTASK0002055 |
| Principal | TELA-109 `51:13534` | Detalhe da tarefa | Aba Atividade |
| Principal | TELA-109 `51:14348` | Aba Atividade | Só nota privada; Responder ao solicitante no RITM0001311 volta ao item |

### 4.2 J-02 Rafael atende um incidente com tarefa para outro grupo

| Tipo | Tela e nó | Passo | Ação no protótipo |
|---|---|---|---|
| Principal | TELA-100 `43:3109` | Visão geral do agente | 1. Triagem: clica no INC0004512 |
| Principal | TELA-106 `47:17896` | Atividade, nota privada | 2. Diagnóstico; Salvar nota privada |
| Desvio | TELA-119 `114:60706` | Ajustar prioridade | Clique na etiqueta de prioridade |
| Desvio | TELA-119 `114:61087` | Prioridade ajustada | Ajustar prioridade no diálogo |
| Desvio | TELA-119 `114:60913` | Erro de validação do ajuste | Só no documento: o quadro tem interação de volta à TELA-106, mas não tem passo no diagrama nem gatilho de entrada |
| Desvio | TELA-120 `114:61450` | Escalar | Entrada pelo link do nó; Escalar leva ao escalado (`114:61694`) |
| Principal | TELA-106 `48:10324` | Aba Tarefas | 3. Delegar: Criar tarefa |
| Principal | TELA-123 `114:62023` | Nova tarefa avulsa | ITASK para Redes; Criar tarefa volta à aba |
| Desvio | TELA-123 `114:62233` | Erro de validação | Entrada pelo link do nó |
| Principal | TELA-106 `47:18287` | Atividade, resposta ao solicitante | 4. Conversar: Enviar resposta |
| Principal | TELA-132 `142:57853` | Colocar em espera | Motivo Aguardando usuário |
| Desvio | TELA-132 `142:58306` | Motivo Outro sem texto | Entrada pelo link do nó |
| Principal | TELA-106 `48:11288` | Aba SLA | Relógio pausado; Resolver |
| Desvio | TELA-132 `143:35810` | Resolução bloqueada | ITASK aberta; Voltar leva às tarefas |
| Principal | TELA-132 `143:36260` | Resolução preenchida | 5. Resolver volta à visão geral |
| Sem quadro | TELA-106 `48:10324` | ITASK concluída por Redes | Não há quadro da tarefa concluída: o protótipo vai da aba Tarefas direto à resolução |

### 4.3 J-03 Juliana aprova e acompanha uma mudança normal

| Tipo | Tela e nó | Passo | Ação no protótipo |
|---|---|---|---|
| Principal | TELA-110 `55:16119` | Calendário de mudanças | 1 e 2. Avaliação e conflito: clica na CHG0000412 |
| Desvio | TELA-117 `114:59079` | Registrar mudança | Registrar mudança no calendário |
| Desvio | TELA-117 `114:60310` | Erro de validação | Criar rascunho sem os campos |
| Principal | TELA-108 `52:15204` | Detalhe da mudança | Aba Aprovações |
| Principal | TELA-108 `52:16605` | Aba Aprovações | 3. Comitê: Aprovações no menu |
| Principal | TELA-111 `55:16975` | Central de aprovações | Ver registro volta à mudança |
| Principal | TELA-108 `52:16168` | Aba Tarefas | 4. Execução: Ver no quadro |
| Principal | TELA-104 `46:8512` | Kanban do pai | Abrir a mudança |
| Principal | TELA-108 `52:16899` | Aba SLA | Prazo da mudança |
| Sem quadro | TELA-108 `52:15204` | Revisão pós-implementação | 5. Resultado Sucesso: sem quadro próprio |

### 4.4 J-04 Marcos configura o conector de monitoramento

| Tipo | Tela e nó | Passo | Ação no protótipo |
|---|---|---|---|
| Principal | TELA-226 `83:11742` | Integrações | 1. Nova origem |
| Desvio | TELA-200 `72:14356` | Painel de administração | Entrada alternativa: Nova origem de integração |
| Principal | TELA-227 `83:12823` | Nova origem | Predefinição Prometheus Alertmanager; Criar origem e gerar token |
| Principal | TELA-229 `83:14333` | Token exibido uma vez | 3. Ativar: copia URL e token; Testar um payload |
| Principal | TELA-228 `83:13367` | Testar payload | 2. Testar: mostra o incidente que seria criado; aba Entregas |
| Desvio | TELA-228 `83:14086` | JSON inválido | Entrada pelo link do nó; Restaurar o exemplo |
| Principal | TELA-245 `126:22258` | Entregas | 4. Observar: Ver payload |
| Desvio | TELA-245 `126:22742` | Falhas nas últimas 24 h | Entrada pelo link do nó |
| Principal | TELA-245 `126:23044` | Payload de uma entrega | Fechar volta às entregas |
| Principal | TELA-245 `126:22630` | Entregas, 360 px | 4. Observar: Ver payload em cada cartão (os cinco levam a `216:24514`; PEND-098, P-150) |
| Principal | TELA-245 `216:24514` | Payload em tela cheia, 360 px | Fechar e o X voltam a `126:22630` |
| Sem quadro | TELA-106 `48:10644` | Incidente com alertas agrupados | Fica na página 06 (aba Vínculos do INC); o protótipo não troca de página |

Na J-04 a ordem das telas é criar, ver o token e testar, porque o token nasce na criação da origem; a jornada descreve testar antes de ativar. O conteúdo das etapas é o mesmo; a numeração do diagrama segue a jornada.

## 5. Divergências de conteúdo corrigidas antes dos protótipos

1. REQ0001024: aprovador único Henrique Lopes (na 3B-5, "gestor do centro de custo 3120 Vendas" onde o cargo aparece; era "gestor de Contas a Pagar"), nas TELA-016, 017, 018, 022, 024, 038, 042, 105 e 130. Beneficiários Bruno Tavares, Letícia Nogueira e Diego Farias em todas as telas (a Letícia Nunes do RITM0001318 é outra pessoa).
2. RITM0001311: em atendimento, aprovado por Henrique em 30/11 às 11:17 pelo Teams (era "às 10:48"; corrigido na 3B-5), com o Service Desk N1, no prazo até 07/12/2026 às 11:17, coerente com P-054 e com a J-01 (Bruno recebe o acesso). O cancelamento do pedido inteiro (TELA-038) cancela os 3 itens que aguardam aprovação; 1311 e 1314 ficam em atendimento e só o time pode cancelá-los. A TELA-018 ganhou o botão Cancelar pedido no resumo, que é o gatilho do diálogo.
3. TELA-022: a aprovação de exemplo passou a ser APR0003312 do RITM0001313 (Diego Farias), porque a 1311 já está aprovada.
4. TELA-238: números do lote de demonstração alinhados à RN-654 (300 pessoas, 35 atendentes, 12 grupos, cerca de 900 registros).
5. `NavLateral` recolhida: a sigla do grupo virou propriedade de texto `grupo-sigla`.
6. Componente `PrazoPedido` (RF-228) com os estados no prazo, pausado e atrasado.
7. **Exceção da J-01 à P-054 (etapa 3B-5, decisão da revisora do G3, `revisao-g3.md`, seção 3).** A J-01 vai de segunda, 30/11/2026 (pedido enviado às 10:12 e APR0003310 aprovada por Henrique pelo Teams às 11:17, quando o RITM0001311 entra em `aberto` e começa o relógio de 50 h úteis, RN-311) a sexta, 04/12/2026, às 14:12 (acompanhamento no portal e atendimento, P-054). Os quadros da compra (TELA-010 a 016) e os quadros da TELA-042 antes da decisão (`123:22751` e o erro de comentário `123:22956`) e o da decisão (`123:23068`) mostram o momento de 30/11; o "já decidida" (`123:23159`, `123:23251`) e as demais telas mostram 04/12. A passagem do quadro Aprovada para a TELA-022 salta quatro dias, como todo protótipo estático; lá as APR0003311 e 0003312 aparecem como "Venceu em 03/12/2026 às 10:12", coerente com a RN-412, porque Henrique decidiu só a do Bruno. O diagrama `165:70` diz isso na descrição e no passo "Ver minhas aprovações".

Detalhes em `telas-portal-acesso-e-sistema.md`, `telas-atendimento.md`, `telas-administracao-e-relatorios.md` e `componentes.md` (seção 16).

## 6. Limites

1. Desvios sem gatilho no quadro de origem: `39:5918`, `75:10941`, `75:11417`, `122:14904`, `123:23159`, `145:37438` (TELA-130), `114:61450` (TELA-120, que leva ao escalado `114:61694`), `114:60913` (erro de validação da TELA-119, também fora do diagrama da página 09), `114:62233`, `142:58306`, `83:14086`, `126:22742` e a passagem para a TELA-130 a partir da TELA-105. São alcançados pelos links do diagrama.
2. Etapas sem quadro: notícia de conclusão no feed e e-mail (J-01), tarefa concluída pelo outro grupo (J-02), revisão pós-implementação (J-03). Na J-04, o incidente criado pelo alerta está na página 06.
3. Os protótipos não simulam dados: cada clique leva a um quadro estático. Campos não aceitam digitação.
4. Formato do link de compartilhamento do protótipo: a verificar no Figma ao publicar para a revisão.
