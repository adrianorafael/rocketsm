# Grupos e times

Este documento define como o FeedSM organiza as pessoas que atendem e aprovam: grupos de atendimento, membros, coordenador, hierarquia opcional (P-017), acesso por tipo de registro, grupos restritos para itens sensíveis, grupos de aprovação, comitê de mudanças (CAB), filas e regras de atribuição, com um exemplo completo de empresa média. Regras na faixa RN-520 a RN-531. As tabelas são `grupos`, `membros_grupo`, `acessos_grupo_tipo`, `publico_portal` e `acessos_item_catalogo` ([../05-dados/modelo-de-dados.md](../05-dados/modelo-de-dados.md)); o efeito de cada regra no acesso está em [../05-dados/politicas-rls.md](../05-dados/politicas-rls.md).

## 1. Conceitos

| Conceito | Definição no FeedSM | Coluna ou tabela |
| --- | --- | --- |
| Grupo de atendimento | Time que recebe e atende registros. Tem fila própria. | `grupos.finalidade = 'atendimento'` |
| Grupo de aprovação | Lista de pessoas que aprovam um tipo de pedido (ex.: "Aprovadores de compras de TI"). Não tem fila de atendimento. | `finalidade = 'aprovacao'` |
| Comitê de mudanças (CAB) | Grupo que avalia mudanças normais. | `finalidade = 'cab'` |
| Membro | Pessoa no grupo. | `membros_grupo` |
| Coordenador | Membro com `eh_coordenador = true`. Precisa ter o papel `coordenador` para os poderes extras; a marca no grupo diz de qual grupo. | `membros_grupo.eh_coordenador` |
| Grupo pai | Um nível de hierarquia, opcional. | `grupos.pai_id` |
| Visível ao pai | Membros do grupo pai veem os registros deste grupo. | `grupos.visivel_para_grupo_pai` |
| Grupo restrito | Único grupo que atende registros sensíveis de um item. | `grupos.restrito`, `itens_catalogo.grupo_restrito_id`, `tarefas.grupo_restrito_id` |
| Nível por tipo | Nível do grupo em cada tipo de registro: `nenhum`, `ler_atribuidos`, `atender_atribuidos` (padrão) ou `ler_todos` (RF-327). | `acessos_grupo_tipo.nivel` |

## 2. Regras

**RN-520 (MVP). Grupo tem nome único e finalidade.** Nome único sem diferenciar maiúsculas (`uq_grupos_nome`). Finalidade `atendimento`, `aprovacao` ou `cab`. Só grupos de atendimento aparecem como destino de atribuição; só grupos de aprovação e CAB aparecem como destino de aprovação. Grupo desativado some das listas de escolha e mantém o histórico; registros abertos atribuídos a ele geram aviso para o administrador redistribuir antes de confirmar a desativação.

**RN-521 (MVP). Membros e papéis são independentes.** Estar num grupo não dá papel, e ter papel não dá grupo. Um agente sem grupo vê só o que lhe foi atribuído pessoalmente e o que participa como solicitante. Uma pessoa pode estar em vários grupos (Carlos Lima no "Service Desk N1" e no "Suporte Campo SP").

**RN-522 (MVP). Coordenador de grupo.** Cada grupo de atendimento tem ao menos um coordenador recomendado (aviso se não houver). Poderes extras do coordenador, só nos grupos que coordena: reatribuir pessoa dentro do grupo, mudar prioridade fora da matriz com justificativa, gerir membros do grupo (incluir e retirar agentes já existentes, sem conceder papéis), compartilhar visões salvas com o grupo, ver a auditoria dos registros do grupo, receber os escalonamentos de SLA marcados `notificar_coordenador`.

**RN-523 (MVP). Hierarquia opcional de um nível (P-017).** Um grupo pode ter um pai. A herança de visibilidade é de cima para baixo e só quando o filho tem `visivel_para_grupo_pai = true`: membros do pai veem e atendem os registros do filho. Não há herança de baixo para cima nem entre irmãos. Não há netos: um grupo que já é pai não pode ter pai. O rascunho de esquema só impede pai igual a si (`ck_grupos_pai_diferente`); a regra de um nível entra como gatilho na migração definitiva. Uso típico: "Infraestrutura" como pai de "Redes" e "Servidores", para o gerente de infraestrutura enxergar as duas filas.

**RN-524 (MVP). Nível de acesso por tipo de registro (RF-327).** Cada grupo tem, para cada tipo de registro do glossário, um dos quatro níveis gravados em `acessos_grupo_tipo.nivel`: `nenhum` (o grupo não lê nem atende registros do tipo, nem os atribuídos a ele), `ler_atribuidos` (lê os registros do tipo atribuídos ao grupo, sem atender), `atender_atribuidos` (lê e atende os atribuídos ao grupo; é o padrão quando não há linha) e `ler_todos` (lê todos os registros do tipo, inclusive os de outros grupos, e atende só os atribuídos ao grupo). Nenhum nível abre registro sensível (RN-525). Exemplos: "Gestão de Problemas" com `ler_todos` em `incidente` (para correlacionar); "Aprovadores de Compras de TI" com `nenhum` em `incidente`. Mudanças são lidas por inteiro por quem tem `gestor_de_mudancas`, sem precisar desta tabela. O efeito no banco está em [../05-dados/politicas-rls.md](../05-dados/politicas-rls.md), seções 2 e 3 (`nivel_grupo_tipo`, `acessos_atribuidos`).

**RN-525 (MVP). Itens sensíveis.** Item de catálogo marcado `sensivel` exige `grupo_restrito_id` (`ck_itens_catalogo_sensivel`). Todo RITM e SCTASK gerado por ele nasce com `sensivel = true` e o mesmo grupo restrito. Só membros diretos desse grupo, de um grupo da lista de acesso sensível do item ou do grupo atribuído atendem (a herança de grupo pai não vale aqui); o administrador não vê o conteúdo sem ser membro e vê só número, tipo, estado e grupo; o auditor lê e cada abertura gera registro de acesso. Uma SCTASK de registro sensível só pode ser atribuída ao grupo restrito. Exemplos: "Desligamento de colaborador" (grupo "RH Confidencial"), "Denúncia de incidente de segurança" (grupo "Segurança da Informação"). O RF-330 admite mais de um grupo com acesso sensível por item ou categoria: a lista fica em `grupos_acesso_sensivel` e é copiada para `grupos_sensiveis_tarefa` quando o registro nasce, para que mudar a lista depois não abra nem feche registros antigos sem auditoria.

**RN-526 (MVP). Grupos de aprovação.** Um grupo com `finalidade = 'aprovacao'` é a lista de pessoas que uma regra de aprovação usa; cada pessoa recebe uma APR própria (RN-402). O modo do conjunto (todos ou qualquer um no MVP; maioria na Fase 2, P-048), os níveis em série, prazos e lembretes são de RN-400 a RN-449. No modo qualquer um, a primeira decisão vale e as outras APRs do conjunto vão a `cancelada` (`aprovacoes.modo = 'qualquer_um'`). Os níveis ficam em `niveis_aprovacao` (por item, ou por tipo e risco de mudança) e as regras de cada nível em `regras_aprovacao` (`tipo_aprovador`: `gestor_beneficiario`, `gestor_solicitante`, `dono_servico`, `grupo` ou `pessoa_fixa`), conforme RN-401 a RN-405.

**RN-527 (MVP). Comitê de mudanças (CAB).** Grupo com `finalidade = 'cab'`. Mudança normal que passa a `aguardando_aprovacao` gera aprovações para os membros do CAB indicado em `mudancas.grupo_cab_id` (padrão: o CAB escolhido em `/mudancas/configuracao`, guardado em `instalacao.grupo_cab_padrao_id`). Mudança padrão não passa pelo CAB. Mudança emergencial usa o "CAB de emergência" (subconjunto, modo `qualquer_um`) e revisão obrigatória depois. Regras de mudança em RN-250 a RN-299.

**RN-528 (MVP). Filas.** A fila de um grupo é a lista de registros não terminais com `grupo_atribuido_id` igual ao grupo (ou a um filho visível ao pai), ordenada por prioridade e prazo de SLA. "Minha fila" é a lista com `responsavel_id` igual à pessoa. Fila sem responsável aparece em destaque com o tempo desde a atribuição ("Sem responsável há 42 min"). O kanban usa a mesma fila, com colunas por estado e limite de WIP opcional por grupo, tipo e estado (`limites_wip`).

**RN-529 (MVP). Regras de atribuição.**

| Regra | Fase | Como funciona |
| --- | --- | --- |
| Manual | MVP | O agente assume ("Assumir") ou o coordenador atribui. |
| Por item de catálogo | MVP | RITM vai para `itens_catalogo.grupo_padrao_id`; SCTASKs para o grupo de cada etapa do modelo de tarefas. |
| Por serviço afetado | MVP | `servicos.grupo_suporte_id` define o grupo (ex.: serviço "VPN corporativa" vai para "Redes"). Sem serviço informado, vai para o grupo padrão de atendimento ("Service Desk N1"), guardado em `instalacao.grupo_padrao_atendimento_id`. |
| Por categoria | Fase 2 | Grupo padrão por categoria de registro (ex.: "Rede > VPN" vai para "Redes"). Exige coluna nova em `categorias_registro`, ainda não prevista no rascunho. |
| Por origem de integração | MVP | `origens_integracao.grupo_padrao_id` (alertas do Alertmanager vão para "Monitoramento e NOC"). |
| Rodízio (round-robin) | Fase 2 | `grupos.atribuicao = 'rodizio'`: distribui entre membros com `recebe_rodizio = true`, pulando quem está ausente ou acima do WIP. |
| Por carga e por habilidade | Fase 3 | Fora do escopo inicial. |

**RN-530 (MVP). Público de portais e itens.** Um portal autenticado pode ser limitado a grupos (`publico_portal`); sem linhas, todo usuário logado vê. Um item pode ser limitado a grupos para ver e para solicitar (`acessos_item_catalogo`); sem linhas, todos veem e solicitam. Esses grupos podem ser de qualquer finalidade, inclusive grupos organizacionais criados só para isso (ex.: "Gestores", "Unidade Joinville"), com `finalidade = 'atendimento'` e sem fila em uso. Na Fase 2 entra a finalidade `publico` para separar esses grupos das filas. Portal com público restrito nunca é público para visitante anônimo: o banco recusa marcar `publico` num portal com linhas em `publico_portal` e incluir público restrito num portal público (REV-005).

**RN-531 (MVP). Mudanças de grupo são auditadas.** Inclusão e retirada de membro, troca de coordenador, mudança de pai, de `visivel_para_grupo_pai`, de `restrito` e de acesso por tipo vão para a auditoria. O esquema audita `membros_grupo`, `grupos`, `acessos_grupo_tipo` e `grupos_acesso_sensivel` (`trg_auditoria_membros`, `trg_auditoria_grupos`, `trg_auditoria_acessos_grupo_tipo`, `trg_auditoria_grupos_acesso_sensivel`). Incluir alguém num grupo restrito avisa por e-mail os coordenadores desse grupo.

## 3. Exemplo real: Metalúrgica Exemplo S.A.

Empresa fictícia de 1.400 colaboradores em duas unidades (São Paulo e Joinville), 28 pessoas de TI, porte D-003.

### 3.1 Grupos

| Grupo | Finalidade | Pai | Visível ao pai | Restrito | Membros (exemplo) | Recebe |
| --- | --- | --- | --- | --- | --- | --- |
| Service Desk N1 | atendimento | não se aplica | não se aplica | não | 8 agentes; coordenadora Patrícia Gomes | INC do portal, e-mail e telefone; SCTASK simples (senha, impressora) |
| Suporte Campo SP | atendimento | Service Desk N1 | sim | não | 4 técnicos | SCTASK de entrega e instalação de equipamento em SP |
| Suporte Campo Joinville | atendimento | Service Desk N1 | sim | não | 2 técnicos | Idem em Joinville |
| Infraestrutura | atendimento | não se aplica | não se aplica | não | gerente Marcos Teixeira (coordenador) | Grupo pai, sem fila própria em uso |
| Redes | atendimento | Infraestrutura | sim | não | 3 analistas | INC e CTASK de rede, VPN, Wi-Fi |
| Servidores e Nuvem | atendimento | Infraestrutura | sim | não | 3 analistas | INC e CTASK de servidores, backup, nuvem |
| Acessos e Identidade | atendimento | não se aplica | não se aplica | não | 2 analistas | SCTASK de criação de conta, perfis no ERP |
| Sistemas Corporativos | atendimento | não se aplica | não se aplica | não | 4 analistas (ERP, folha, CRM) | INC e SCTASK de sistemas |
| Monitoramento e NOC | atendimento | Infraestrutura | sim | não | 2 analistas | INC abertos por Alertmanager e Grafana |
| Gestão de Problemas | atendimento | não se aplica | não se aplica | não | 2 analistas sêniores | PRB e PTASK; `ler_todos` em `incidente` |
| Segurança da Informação | atendimento | não se aplica | não se aplica | sim | 2 analistas | Itens sensíveis de segurança, INC de segurança |
| RH Confidencial | atendimento | não se aplica | não se aplica | sim | 3 pessoas do RH (com papel `agente`) | Admissão, desligamento, afastamento |
| Aprovadores de Compras de TI | aprovacao | não se aplica | não se aplica | não | gerente de TI e controller | Itens acima de R$ 3.000 |
| CAB | cab | não se aplica | não se aplica | não | gerente de TI, Infraestrutura, Sistemas, Segurança, representante do negócio | Mudanças normais |
| CAB de Emergência | cab | não se aplica | não se aplica | não | gerente de TI e coordenador de Infraestrutura | Mudanças emergenciais |

### 3.2 Papéis desta empresa

| Pessoa | Papéis | Grupos |
| --- | --- | --- |
| Patrícia Gomes | `coordenador` | Service Desk N1 (coordenadora) |
| Carlos Lima | `agente` | Service Desk N1, Suporte Campo SP |
| Marcos Teixeira | `coordenador`, `gestor_de_mudancas` | Infraestrutura (coordenador), CAB, CAB de Emergência |
| Júlia Castro | `agente` | Acessos e Identidade |
| Helena Duarte | `agente` | RH Confidencial |
| Rafael Nunes | `administrador` | nenhum |
| Vera Antunes (encarregada de dados) | `auditor` | nenhum |
| 1.372 colaboradores | `solicitante` (implícito) | nenhum |

### 3.3 Fluxos que mostram as regras

- **Pedido de notebook para novo colaborador (REQ0001024).** A gestora Paula Moreira pede, num só carrinho, "Notebook padrão" para Ana Ribeiro (RITM0001311) e "Acesso ao ERP" para Ana e para Bruno Alves (RITM0001312, RITM0001313). O RITM0001311 exige aprovação de "Aprovadores de Compras de TI" (`qualquer_um_do_grupo`). Depois de aprovado, o modelo de tarefas cria a SCTASK0002047 para "Suporte Campo SP" (preparar imagem) e, em sequência, a SCTASK0002048 para "Acessos e Identidade" (criar conta). Júlia, de "Acessos e Identidade", vê o RITM0001311 e o cabeçalho da REQ, mas não os RITMs de acesso ao ERP de Ana e Bruno, que estão em "Sistemas Corporativos".
- **Alerta de link caído (INC0004512).** O Alertmanager abre o incidente em "Monitoramento e NOC". Marcos, membro de "Infraestrutura", vê a fila porque o NOC é filho visível ao pai. "Gestão de Problemas" lê o incidente por acesso por tipo, sem atender.
- **Desligamento (RITM0001400).** Item sensível com grupo restrito "RH Confidencial". Helena atende. Rafael (administrador) não encontra o registro na busca. Vera (auditora) lê, e o acesso dela fica registrado.

## 4. Critérios de aceite

**Dado** o grupo "Redes" com pai "Infraestrutura" e `visivel_para_grupo_pai = true`, e o INC0004530 atribuído a "Redes",
**Quando** Marcos Teixeira, membro só de "Infraestrutura", abre a fila do grupo pai,
**Então** o INC0004530 aparece e ele pode assumi-lo; quando a marca é desligada, o registro some da visão dele na consulta seguinte.

**Dado** o item "Denúncia de incidente de segurança" com grupo restrito "Segurança da Informação",
**Quando** o coordenador Marcos tenta atribuir a SCTASK0002100 desse item a "Servidores e Nuvem",
**Então** a atribuição é recusada com "Registro sensível: só o grupo Segurança da Informação pode atendê-lo."

**Dado** "Gestão de Problemas" com nível `ler_todos` em `incidente`,
**Quando** uma analista do grupo abre o INC0004512, atribuído a "Monitoramento e NOC",
**Então** ela lê o registro e as notas públicas, as notas privadas não aparecem e o botão "Assumir" não aparece.

**Dado** o grupo "Aprovadores de Compras de TI" num nível de aprovação com modo `qualquer_um` e dois membros,
**Quando** o controller aprova o RITM0001311,
**Então** a aprovação do gerente de TI na mesma etapa vai a `cancelada` com o comentário "Decidida por outro membro do grupo" e o RITM segue para `aberto`.

**Dado** Patrícia Gomes, coordenadora do "Service Desk N1",
**Quando** ela tenta incluir Carlos Lima em "RH Confidencial",
**Então** a ação é recusada porque ela não coordena esse grupo; feita pelo administrador, a inclusão é aceita, auditada e os coordenadores do RH recebem e-mail.
