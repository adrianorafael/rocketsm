# Personas e jornadas

Este documento descreve quem usa o FeedSM, o que cada pessoa tenta fazer e onde o produto pode ajudar ou atrapalhar. As jornadas alimentam as histórias de [roadmap-e-backlog.md](roadmap-e-backlog.md) e os fluxos de [processos-de-atendimento.md](../08-processos/processos-de-atendimento.md). As personas são fictícias e representam o perfil de referência D-003.

## 1. Personas

### Carla Mendes, analista financeira (solicitante)

| Campo | Descrição |
| --- | --- |
| Contexto | Trabalha na matriz em São Paulo, usa notebook e celular. Pede algo à TI duas ou três vezes por mês. |
| Objetivos | Pedir acesso, equipamento ou ajuda sem ligar para ninguém; saber quando vai ficar pronto. |
| Frustrações | Formulários longos, perguntas repetidas, e-mails automáticos sem informação, não saber com quem falar. |
| Precisa do FeedSM para | Encontrar o item certo pela busca, preencher só o necessário, acompanhar no feed e responder por e-mail. |
| Dispositivo principal | Notebook para pedir, celular para acompanhar. |

### Rafael Souza, analista de Service Desk N1 (agente)

| Campo | Descrição |
| --- | --- |
| Contexto | Atende de 40 a 60 registros por dia, entre telefone, e-mail e portal. Dois monitores. |
| Objetivos | Triar rápido, resolver o que dá no primeiro contato, encaminhar o resto ao grupo certo com informação completa. |
| Frustrações | Telas que exigem muitos cliques, não saber o que vence primeiro, risco de mandar nota interna para o usuário por engano. |
| Precisa do FeedSM para | Fila ordenada por prazo, criação rápida, atalhos de teclado, nota privada claramente distinta da pública. |
| Dispositivo principal | Desktop, densidade compacta. |

### Juliana Prado, coordenadora de Infraestrutura (coordenadora e gestora de mudanças)

| Campo | Descrição |
| --- | --- |
| Contexto | Lidera 8 analistas. Recebe tarefas de requisições, incidentes escalados e conduz o comitê de mudanças toda terça. |
| Objetivos | Distribuir trabalho com equilíbrio, agir antes de o SLA vencer, aprovar mudanças sem colisão de janela. |
| Frustrações | Descobrir conflito de mudança no dia, não ver a carga de cada analista, alertas de monitoramento duplicados. |
| Precisa do FeedSM para | Kanban da equipe com WIP, calendário de mudanças com conflito, correlação de alertas. |
| Dispositivo principal | Desktop no escritório, celular para aprovar fora do horário. |

### Marcos Oliveira, gerente de TI (administrador)

| Campo | Descrição |
| --- | --- |
| Contexto | Responde à diretoria. Quer independência do fornecedor para ajustar catálogo e SLA. |
| Objetivos | Configurar portais, catálogo e SLA sozinho; apresentar indicadores mensais. |
| Frustrações | Depender de consultoria para cada formulário novo; relatórios que não batem com a realidade. |
| Precisa do FeedSM para | Construtor de catálogo e formulário, painel operacional, configuração de integrações com teste. |

### Patrícia Lima, encarregada de dados (auditora)

| Campo | Descrição |
| --- | --- |
| Contexto | Responde pela LGPD da empresa. Usa o sistema poucas vezes por mês. |
| Objetivos | Atender pedidos de titulares no prazo, provar quem acessou o quê. |
| Precisa do FeedSM para | Trilha de auditoria pesquisável, exportação de dados do titular, anonimização. |

### Operador FeedSM (fora da aplicação)

| Campo | Descrição |
| --- | --- |
| Contexto | O Product Owner ou um parceiro que instala e mantém o FeedSM em cada empresa. |
| Objetivos | Provisionar uma empresa em menos de um dia, atualizar todas as instalações com segurança, fazer demonstrações convincentes. |
| Precisa do FeedSM para | Script de provisionamento, inventário de versões, modo demonstração com dados realistas. |

## 2. Jornadas principais

### J-01 Carla pede acesso ao ERP para três pessoas do time

| Etapa | Ação | Pensamento | Oportunidade |
| --- | --- | --- | --- |
| 1. Encontrar | Busca "acesso ERP" no portal "Central de TI" | "Espero achar sem saber o nome exato" | Busca por sinônimos e artigos relacionados |
| 2. Preencher | Escolhe o módulo Financeiro e o perfil "Consulta" | "Não sei qual perfil escolher" | Texto de ajuda por variável |
| 3. Beneficiários | Adiciona Bruno, Letícia e Diego como beneficiários | "Quero fazer uma vez só" | Item "por pessoa" gera um RITM por beneficiário |
| 4. Submeter | Revisa o carrinho e confirma | "Quanto tempo vai levar?" | Mostrar o SLA do pedido antes de confirmar |
| 5. Aprovação | O gestor Henrique toca em Aprovar no cartão do Teams e confirma na página do FeedSM | "Aprovei em dois toques" | Cartão do Teams com link de confirmação (P-022) |
| 6. Acompanhar | Vê no feed "Acesso de Bruno concluído" | "Sei o que já está pronto" | Atualização por item, não só pela REQ |
| 7. Encerrar | Recebe e-mail de conclusão de cada item | "Pronto" | E-mail com o que foi feito, sem notas internas |

### J-02 Rafael atende um incidente com tarefa para outro grupo

| Etapa | Ação | Oportunidade |
| --- | --- | --- |
| 1. Triagem | Abre o INC0004512 que chegou por e-mail, define serviço "VPN" e prioridade P2 | Sugestão de prioridade pela matriz, artigos sugeridos |
| 2. Diagnóstico | Registra nota privada com o log | Nota privada com cor e rótulo inconfundíveis |
| 3. Delegar | Cria ITASK para "Redes" | Tarefa herda contexto, SLA próprio visível ao time |
| 4. Conversar | Escreve nota pública pedindo um teste ao usuário e coloca em espera | SLA pausa automaticamente com motivo "Aguardando usuário" |
| 5. Resolver | Redes conclui a ITASK; Rafael resolve com código e solução | Fechamento automático após confirmação ou prazo |

### J-03 Juliana aprova e acompanha uma mudança normal

| Etapa | Ação | Oportunidade |
| --- | --- | --- |
| 1. Avaliação | Recebe a CHG0000412 "Atualizar firmware dos switches do 3º andar" | Questionário de risco com pontuação |
| 2. Conflito | O calendário mostra conflito com a CHG0000409 no mesmo serviço | Alerta de conflito antes de agendar |
| 3. Comitê | Leva ao CAB de terça, aprova com ressalva | Aprovação registrada por membro |
| 4. Execução | Acompanha CTASKs no kanban da mudança | Kanban do pai |
| 5. Revisão | Registra resultado "Sucesso" | Indicador de mudanças bem-sucedidas |

### J-04 Marcos configura um conector de monitoramento

| Etapa | Ação | Oportunidade |
| --- | --- | --- |
| 1. Criar origem | Escolhe a predefinição "Prometheus Alertmanager" | Predefinição já mapeia os campos |
| 2. Testar | Cola um payload de exemplo e vê o incidente que seria criado | Teste sem criar registro real |
| 3. Ativar | Copia a URL e o token para o Alertmanager | Token exibido uma única vez |
| 4. Observar | Vê alertas duplicados agrupados num incidente | Deduplicação e correlação |

### J-05 Operador apresenta o FeedSM a um prospect

| Etapa | Ação | Oportunidade |
| --- | --- | --- |
| 1. Preparar | Na instalação de demonstração, carrega o lote "Empresa Exemplo" | Datas relativas ao momento da carga, dados críveis |
| 2. Apresentar | Mostra portal público, carrinho, kanban, SLA, feed | Contas de demonstração por persona |
| 3. Limpar | Remove o lote ou espera o reset agendado | Remoção total, sem resíduo |
