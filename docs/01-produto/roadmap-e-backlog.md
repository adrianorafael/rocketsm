# Roadmap e backlog

Este documento organiza o trabalho em épicos e histórias de usuário, com prioridade, estimativa relativa e fase. A ordem dos épicos do MVP segue a ordem de construção da Fase 5 do prompt mestre. Cada história aponta para os requisitos funcionais (`RF-nnn`); a ligação com specs, telas e testes fica na [matriz de rastreabilidade](../00-controle/matriz-de-rastreabilidade.md).

Escala de estimativa: pontos relativos em Fibonacci (1, 2, 3, 5, 8, 13). Uma história de 13 pontos deve ser quebrada antes de entrar numa spec. Prioridade: **M** (Must, obrigatória no MVP), **S** (Should, MVP se couber), **C** (Could, fase 2), **W** (Won't agora, fase 3 ou fora).

## 1. Roadmap

```mermaid
gantt
    title Roadmap do FeedSM (marcos relativos, sem datas comprometidas)
    dateFormat  X
    axisFormat  %s
    section Planejamento
    Fase 1 Planejamento          :done, f1, 0, 1
    Fase 2 System design         :f2, after f1, 1
    Fase 3 Marca e telas         :f3, after f2, 2
    Fase 4 Protótipo HTML        :f4, after f3, 1
    section MVP (Fase 5)
    Fundação e dados             :m1, after f4, 2
    Acesso e grupos              :m2, after m1, 1
    Portal, catálogo e carrinho  :m3, after m2, 2
    REQ, RITM e tarefas          :m4, after m3, 2
    INC, PRB e CHG               :m5, after m4, 3
    Notas, feed e kanban         :m6, after m5, 2
    SLA e notificações           :m7, after m6, 2
    Integrações                  :m8, after m7, 2
    Relatórios e administração   :m9, after m8, 2
    Demo e provisionamento       :m10, after m9, 1
    section Depois
    Fase 2 do produto            :p2, after m10, 4
    Fase 3 do produto            :p3, after p2, 4
```

| Marco | Entrega | Critério de saída |
| --- | --- | --- |
| M0 | Planejamento aprovado (fases 1 a 4) | Portões registrados em [registro-de-aprovacoes.md](../00-controle/registro-de-aprovacoes.md) |
| M1 | Instalação de demonstração no ar | Portal, carrinho, incidentes e kanban com o lote de demonstração |
| M2 | Piloto na primeira empresa | MVP completo, plano Free, dump agendado, checklist de go-live sem bloqueio |
| M3 | Produção na primeira empresa | Plano Pro, MFA de administradores, ensaio de restauração feito |
| M4 | Segunda instalação | Provisionamento em menos de um dia útil |

## 2. Épicos

| Épico | Nome | Fase | Requisitos | Pontos (soma) |
| --- | --- | --- | --- | --- |
| EP-01 | Fundação do repositório e tokens de design | MVP | RNF de manutenibilidade | 13 |
| EP-02 | Modelo de dados, RLS e auditoria | MVP | RF-320 a RF-369 (base), RNF de segurança | 34 |
| EP-03 | Autenticação, papéis e grupos | MVP | RF-320 a RF-369 | 29 |
| EP-04 | Portais e catálogo | MVP | RF-001 a RF-049 | 39 |
| EP-05 | Carrinho, REQ, RITM e SCTASK | MVP | RF-050 a RF-079 | 37 |
| EP-06 | Incidentes | MVP | RF-080 a RF-109 | 26 |
| EP-07 | Problemas | MVP | RF-110 a RF-129 | 16 |
| EP-08 | Mudanças e calendário | MVP | RF-130 a RF-159 | 31 |
| EP-09 | Tarefas e aprovações | MVP | RF-160 a RF-179 | 26 |
| EP-10 | Notas, atividade e feed | MVP | RF-180 a RF-199 | 24 |
| EP-11 | Kanban e filas | MVP | RF-200 a RF-219 | 23 |
| EP-12 | Prioridade, SLA e escalonamento | MVP | RF-220 a RF-249 | 34 |
| EP-13 | Notificações | MVP | RF-250 a RF-279 | 21 |
| EP-14 | Base de conhecimento | MVP | RF-280 a RF-299 | 13 |
| EP-15 | Integrações de entrada e saída | MVP | RF-370 a RF-399 | 42 |
| EP-16 | Painel operacional | MVP | RF-300 a RF-319 | 11 |
| EP-17 | Administração | MVP | RF-320 a RF-369 | 31 |
| EP-18 | Busca, perfil e página inicial | MVP | RF-420 a RF-439 | 13 |
| EP-19 | Modo demonstração | MVP | RF-400 a RF-419 | 13 |
| EP-20 | Provisionamento e atualização multi-instalação | MVP | RNF de portabilidade | 21 |
| EP-21 | Automações | Fase 2 | RF-250 a RF-279 | 21 |
| EP-22 | Painel gerencial | Fase 2 | RF-300 a RF-319 | 13 |
| EP-23 | Conectores adicionais e CI/CD | Fase 2 | RF-370 a RF-399 | 21 |
| EP-24 | Workflow configurável | Fase 3 | P-002 | 34 |
| EP-25 | WhatsApp e SMS | Fase 3 | D-005 | 13 |

## 3. Histórias de usuário

Formato: "Como [papel], quero [ação], para [benefício]". Os critérios de aceite completos ficam nos requisitos citados e serão detalhados nas specs.

### EP-01 Fundação

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-001 | Como operador, quero um repositório com `lib/env.ts`, scanners e CI, para que nenhuma instalação suba com configuração inválida ou segredo versionado. | M | 5 | MVP |
| US-002 | Como desenvolvedora, quero os tokens do design system no Tailwind, para que a interface siga o Figma sem valores soltos. | M | 5 | MVP |
| US-003 | Como operador, quero subir o app do zero com três comandos (`vercel env pull`, `npm run db:migrate`, `npm run db:seed`), para provisionar e testar rápido. | M | 3 | MVP |

### EP-02 Dados, RLS e auditoria

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-010 | Como arquiteta, quero a tabela base de registros com extensões por tipo, para que fila, kanban e SLA funcionem sobre todos os tipos. | M | 8 | MVP |
| US-011 | Como auditora, quero que toda alteração fique numa trilha imutável, para provar quem mudou o quê e quando. | M | 5 | MVP |
| US-012 | Como agente, quero números legíveis por tipo (INC0004512), para citar registros ao telefone. | M | 3 | MVP |
| US-013 | Como segurança, quero RLS em todas as tabelas com testes automatizados por papel, para que nenhuma pessoa veja o que não deve. | M | 13 | MVP |
| US-014 | Como encarregada de dados, quero anonimizar uma pessoa sem apagar o histórico de atendimento, para atender a LGPD sem perder indicadores. | M | 5 | MVP |

### EP-03 Acesso, papéis e grupos

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-020 | Como usuária, quero entrar com e-mail e senha e recuperar a senha sozinha, para não depender da TI. | M | 3 | MVP |
| US-021 | Como administrador, quero convidar pessoas por e-mail e importar uma lista CSV, para popular a instalação. | M | 5 | MVP |
| US-022 | Como administrador, quero ligar o login com Google ou Microsoft, para que as pessoas usem a conta da empresa. | S | 5 | MVP |
| US-023 | Como administrador, quero exigir MFA por papel, para proteger contas com poder. | S | 3 | MVP |
| US-024 | Como administrador, quero criar grupos com membros, coordenador e grupo pai opcional, para organizar o atendimento. | M | 5 | MVP |
| US-025 | Como administrador, quero definir que tipos de registro cada grupo vê e atende, para separar áreas sensíveis como RH. | M | 8 | MVP |
| US-026 | Como operador, quero criar o primeiro administrador por seed com troca de senha obrigatória, para não expor cadastro aberto. | M | 3 | MVP |

### EP-04 Portais e catálogo

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-030 | Como administrador, quero criar mais de um portal, cada um com nome, endereço, marca e catálogo, para atender públicos diferentes. | M | 8 | MVP |
| US-031 | Como administrador, quero marcar um portal como público, para que visitantes naveguem sem login e entrem só para pedir. | M | 5 | MVP |
| US-032 | Como administrador, quero montar o formulário de um item com variáveis condicionais e obrigatórias, para pedir só o necessário. | M | 13 | MVP |
| US-033 | Como administrador, quero definir quem vê e quem pode pedir cada item, para esconder itens de áreas restritas. | M | 5 | MVP |
| US-034 | Como solicitante, quero navegar por categorias e buscar itens, para achar o que preciso sem saber o nome exato. | M | 5 | MVP |
| US-035 | Como solicitante, quero ver o prazo previsto antes de pedir, para planejar. | S | 3 | MVP |

### EP-05 Carrinho, REQ, RITM e SCTASK

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-040 | Como solicitante, quero colocar vários itens no carrinho, para pedir tudo de uma vez. | M | 5 | MVP |
| US-041 | Como solicitante, quero pedir o mesmo item para várias pessoas, para não repetir o formulário. | M | 8 | MVP |
| US-042 | Como solicitante, quero acompanhar cada item da minha requisição separadamente, para saber o que já está pronto. | M | 5 | MVP |
| US-043 | Como administrador, quero definir o modelo de tarefas de um item em sequência ou em paralelo, para que cada grupo receba sua parte na hora certa. | M | 8 | MVP |
| US-044 | Como solicitante, quero cancelar um item ou a requisição inteira enquanto não foi atendida, para corrigir um pedido errado. | M | 3 | MVP |
| US-045 | Como agente, quero ver o item da minha tarefa sem ver os outros itens da requisição, para trabalhar com o mínimo de dados de terceiros. | M | 8 | MVP |

### EP-06 Incidentes

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-050 | Como solicitante, quero relatar um problema pelo portal ou por e-mail, para pedir ajuda do jeito que for mais fácil. | M | 5 | MVP |
| US-051 | Como agente, quero criar um incidente rápido pelo atalho, para registrar uma ligação em segundos. | M | 3 | MVP |
| US-052 | Como agente, quero criar uma tarefa de incidente para outro grupo, para dividir o trabalho sem perder o dono. | M | 5 | MVP |
| US-053 | Como agente, quero resolver com código e solução, e o sistema fecha após a confirmação ou o prazo, para não deixar registros abertos. | M | 5 | MVP |
| US-054 | Como coordenadora, quero tratar um incidente grave com comunicação dedicada, para manter as áreas informadas. | S | 8 | MVP |

### EP-07 Problemas

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-060 | Como coordenadora, quero ligar vários incidentes a um problema, para tratar a causa uma vez. | M | 3 | MVP |
| US-061 | Como agente, quero publicar a solução de contorno como erro conhecido, para que o N1 resolva sozinho. | M | 5 | MVP |
| US-062 | Como coordenadora, quero que resolver o problema proponha resolver os incidentes ligados, para fechar o ciclo. | M | 5 | MVP |
| US-063 | Como agente, quero criar tarefas de problema, para dividir a investigação. | S | 3 | MVP |

### EP-08 Mudanças e calendário

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-070 | Como agente, quero abrir uma mudança padrão a partir de um modelo pré-aprovado, para não passar pelo comitê em tarefas rotineiras. | M | 5 | MVP |
| US-071 | Como gestora de mudanças, quero avaliar o risco por questionário e levar a mudança normal ao comitê, para decidir com critério. | M | 8 | MVP |
| US-072 | Como gestora de mudanças, quero ver conflitos de janela e de serviço no calendário, para não agendar duas mudanças em choque. | M | 8 | MVP |
| US-073 | Como agente, quero registrar uma mudança emergencial com aprovação reduzida e revisão posterior obrigatória, para restaurar o serviço rápido sem perder controle. | M | 5 | MVP |
| US-074 | Como coordenadora, quero ligar um incidente à mudança que o causou, para medir a qualidade das mudanças. | S | 5 | MVP |

### EP-09 Tarefas e aprovações

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-080 | Como aprovador, quero aprovar ou rejeitar com motivo pelo app, pelo e-mail, por botão no Slack ou pelo cartão do Teams (que abre a confirmação no FeedSM, P-022), para decidir onde eu estiver. | M | 8 | MVP |
| US-081 | Como administrador, quero configurar aprovações em série ou em paralelo por item, para refletir a política da empresa. | M | 8 | MVP |
| US-082 | Como aprovador, quero delegar minhas aprovações durante as férias, para não travar pedidos. | M | 5 | MVP |
| US-083 | Como agente, quero ver todas as tarefas que dependem de mim numa lista única, para planejar o dia. | M | 5 | MVP |

### EP-10 Notas, atividade e feed

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-090 | Como agente, quero escrever notas públicas e privadas com aparência inconfundível, para nunca enviar algo interno ao usuário. | M | 5 | MVP |
| US-091 | Como solicitante, quero responder ao e-mail e ver minha resposta no registro, para conversar sem entrar no sistema. | M | 5 | MVP |
| US-092 | Como solicitante, quero um feed com o que mudou nos meus pedidos, para acompanhar tudo num lugar. | M | 8 | MVP |
| US-093 | Como usuária, quero escolher se minha página inicial é o feed, meu painel ou o portal, para começar pelo que importa. | M | 3 | MVP |
| US-094 | Como agente, quero mencionar colegas numa nota privada, para pedir ajuda sem sair do registro. | S | 3 | MVP |

### EP-11 Kanban e filas

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-100 | Como agente, quero uma fila da minha equipe ordenada por prazo de SLA, para atender o que vence primeiro. | M | 5 | MVP |
| US-101 | Como coordenadora, quero um kanban da equipe com raias por pessoa e limite de WIP, para equilibrar a carga. | M | 8 | MVP |
| US-102 | Como agente, quero um kanban de um RITM ou de uma mudança com suas tarefas, para ver o andamento do todo. | M | 5 | MVP |
| US-103 | Como agente, quero mover um cartão e ter a transição validada pelas regras, para não pular etapas. | M | 5 | MVP |

### EP-12 Prioridade, SLA e escalonamento

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-110 | Como agente, quero que a prioridade seja calculada pela matriz impacto x urgência, para classificar sem subjetividade. | M | 3 | MVP |
| US-111 | Como administrador, quero começar com o SLA padrão ITIL e criar os meus, para refletir os acordos da empresa. | M | 8 | MVP |
| US-112 | Como administrador, quero calendários de expediente com feriados, para que o SLA conte só em horário útil. | M | 8 | MVP |
| US-113 | Como agente, quero que o SLA pause em espera com motivo, para não ser penalizado por aguardar o usuário. | M | 5 | MVP |
| US-114 | Como coordenadora, quero ser avisada em 75% do prazo e ver violações, para agir antes. | M | 5 | MVP |
| US-115 | Como solicitante, quero ver o prazo do meu pedido, e não das tarefas internas, para ter uma expectativa clara. | M | 5 | MVP |

### EP-13 Notificações

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-120 | Como administrador, quero regras de notificação por evento e canal, para avisar as pessoas certas. | M | 8 | MVP |
| US-121 | Como agente, quero receber no canal do Slack ou do Teams da equipe os registros novos com botão Assumir (no Slack, sem sair do canal; no Teams, abrindo a confirmação no FeedSM até o bot da fase 2), para agir rápido. | M | 8 | MVP |
| US-122 | Como usuária, quero escolher que notificações recebo e por qual canal, para não ser inundada. | M | 5 | MVP |

### EP-14 Conhecimento

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-130 | Como agente, quero escrever artigos internos ou públicos por portal, para reduzir chamados repetidos. | M | 5 | MVP |
| US-131 | Como solicitante, quero ver artigos sugeridos enquanto descrevo meu problema, para resolver sozinha. | S | 5 | MVP |
| US-132 | Como agente, quero ver erros conhecidos ligados a problemas, para aplicar a solução de contorno. | M | 3 | MVP |

### EP-15 Integrações

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-140 | Como administrador, quero criar chaves de API com escopos, para integrar sistemas com o menor privilégio. | M | 5 | MVP |
| US-141 | Como administrador, quero uma origem de webhook com token e mapeamento de campos testável, para transformar alertas em incidentes. | M | 13 | MVP |
| US-142 | Como coordenadora, quero alertas duplicados agrupados e resolvidos automaticamente quando o alerta some, para não afogar a fila. | M | 8 | MVP |
| US-143 | Como solicitante, quero abrir um chamado mandando e-mail para o endereço da TI, para pedir ajuda sem entrar no portal. | M | 8 | MVP |
| US-144 | Como administrador, quero webhooks de saída assinados com reenvio, para avisar outros sistemas com confiança. | M | 8 | MVP |

### EP-16 Painel operacional

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-150 | Como coordenadora, quero um painel com backlog, SLA em risco e volume por grupo, para acompanhar o dia. | M | 8 | MVP |
| US-151 | Como gerente, quero exportar os dados do painel em CSV respeitando permissões, para montar relatórios. | S | 3 | MVP |

### EP-17 Administração

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-160 | Como administrador, quero personalizar a marca da instalação e de cada portal, para que o sistema pareça da empresa. | M | 5 | MVP |
| US-161 | Como administrador, quero cadastrar categorias e serviços, para classificar registros. | M | 3 | MVP |
| US-162 | Como auditora, quero pesquisar a trilha de auditoria por pessoa, registro e período, para responder a questionamentos. | M | 5 | MVP |
| US-163 | Como administrador, quero configurar a retenção de dados, para cumprir a política da empresa. | M | 5 | MVP |
| US-164 | Como encarregada de dados, quero exportar os dados de uma pessoa, para atender o direito de acesso. | M | 5 | MVP |
| US-165 | Como administrador, quero configurar parâmetros gerais (fuso, prazo de fechamento automático, tamanho de anexo), para adaptar o sistema. | M | 8 | MVP |

### EP-18 Busca, perfil e página inicial

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-170 | Como agente, quero uma busca global por número, título e texto, para achar qualquer registro que eu possa ver. | M | 8 | MVP |
| US-171 | Como usuária, quero escolher tema claro ou escuro e densidade, para trabalhar com conforto. | M | 5 | MVP |

### EP-19 Modo demonstração

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-180 | Como operador, quero carregar um lote de dados fictícios realistas com datas relativas a hoje, para demonstrar o produto vivo. | M | 8 | MVP |
| US-181 | Como operador, quero remover o lote por completo, para devolver a instalação ao estado limpo. | M | 3 | MVP |
| US-182 | Como operador, quero que a carga seja impossível em produção de cliente, para nunca misturar dados fictícios e reais. | M | 2 | MVP |

### EP-20 Provisionamento e atualização

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-190 | Como operador, quero um script de provisionamento idempotente com checklist de go-live, para instalar uma empresa nova em menos de um dia. | M | 8 | MVP |
| US-191 | Como operador, quero um inventário de instalações com versão e migração atual, para planejar atualizações. | M | 5 | MVP |
| US-192 | Como operador, quero atualizar instalações em ordem (demonstração, piloto, demais) com migrações compatíveis, para reverter código sem quebrar banco. | M | 8 | MVP |

### Fase 2 e Fase 3 (resumo)

| ID | História | Prior. | Pts | Fase |
| --- | --- | --- | --- | --- |
| US-200 | Como administrador, quero automações "quando X, então Y", para eliminar trabalho repetitivo. | C | 13 | Fase 2 |
| US-201 | Como gerente, quero MTTR, reincidência e taxa de sucesso de mudanças, para reportar à diretoria. | C | 13 | Fase 2 |
| US-202 | Como administrador, quero conectores prontos para Zabbix, Datadog, CloudWatch e UptimeRobot, para integrar sem mapear campo a campo. | C | 13 | Fase 2 |
| US-203 | Como agente, quero que o pipeline de CI/CD abra e feche mudanças padrão, para registrar implantações automaticamente. | C | 8 | Fase 2 |
| US-204 | Como administrador, quero SSO por SAML, para usar o provedor de identidade corporativo. | C | 5 | Fase 2 |
| US-205 | Como administrador, quero desenhar estados e transições por tipo, para adaptar o processo. | W | 34 | Fase 3 |
| US-207 | Como agente, quero assumir e aprovar sem sair do Teams, por um bot, para ter a mesma experiência do Slack. | C | 8 | Fase 2 |
| US-206 | Como solicitante, quero receber atualizações por WhatsApp, para acompanhar pelo celular. | W | 8 | Fase 3 |

## 4. Priorização

A ordem de construção do MVP é a da tabela de épicos (EP-01 a EP-20), porque cada épico depende do anterior: sem RLS não há acesso seguro, sem grupos não há atribuição, sem catálogo não há requisição, sem registros não há kanban, SLA ou notificação. Dentro de cada épico, as histórias M vêm antes das S. Histórias S que não couberem no MVP passam para a fase 2 sem nova aprovação, com registro neste arquivo.
