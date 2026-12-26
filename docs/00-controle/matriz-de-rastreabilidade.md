# Matriz de rastreabilidade

Liga cada requisito funcional às regras de negócio, ao épico do backlog, aos processos ponta a ponta, à spec, à tela e ao teste. **Arquivo gerado**: não edite à mão. Para regenerar, na raiz do repositório:

```bash
python3 scripts/docs/gerar-matriz-de-rastreabilidade.py
```

A fonte é `docs/02-requisitos/requisitos-funcionais.md` (títulos, fase e regras), `docs/01-produto/roadmap-e-backlog.md` (épicos por faixa), `docs/08-processos/processos-de-atendimento.md` (processos PA), `docs/11-design/mapa-de-telas.md` (telas) e as specs `specs/<nnnn>-<slug>.md`.

Coluna Spec: a spec que tem a seção "Rastreabilidade com os requisitos de produto" liga só os RF da tabela dessa seção; "spec nnnn (parcial)" quer dizer cobertura `parcial` ou `parcial (servidor; tela pendente)`, com o motivo na observação da spec, e "spec nnnn" sem marca quer dizer `total`. A spec sem essa seção liga todo `RF-nnn` que cita, sem declarar a cobertura. "Fase 5" quer dizer que nenhuma spec liga o RF ainda. A coluna Teste aponta para os casos de teste (`CT-...`) da spec ligada.

Total: 256 requisitos, 218 no MVP.

| RF | Título | Fase | Regras | Épico | Processos | Spec | Tela | Teste |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RF-001 | Vários portais por instalação | MVP | RN-050, RN-051, RN-052, RN-536 | EP-04 | PA-01 | spec 0015 (parcial) | TELA-010 | CT da spec 0015 |
| RF-002 | Identidade visual por portal | MVP | RN-050, RN-536 | EP-04 | não se aplica | Fase 5 | TELA-010 | Fase 5 |
| RF-003 | Portal público para navegação | MVP | RN-053, RN-054 | EP-04 | não se aplica | spec 0007 (parcial) | TELA-011 | CT da spec 0007 |
| RF-004 | Login exigido para submeter, com retorno ao item | MVP | RN-055 | EP-04 | PA-01 | spec 0007 (parcial), spec 0018 | TELA-001, TELA-011, TELA-014 | CT da spec 0007, CT da spec 0018 |
| RF-005 | Catálogo por portal com categorias | MVP | RN-052, RN-060 | EP-04 | não se aplica | spec 0007 (parcial), spec 0015 (parcial) | TELA-010, TELA-013 | CT da spec 0007, CT da spec 0015 |
| RF-006 | Quem vê e quem solicita cada item | MVP | RN-057, RN-058, RN-059, RN-530 | EP-04 | não se aplica | spec 0007 (parcial), spec 0015 (parcial) | TELA-013, TELA-031 | CT da spec 0007, CT da spec 0015 |
| RF-007 | Item sensível com restrição extra | MVP | RN-030, RN-031, RN-032, RN-115, RN-525 | EP-04 | não se aplica | Fase 5 | TELA-031 | Fase 5 |
| RF-008 | Página do item de catálogo | MVP | RN-056, RN-057, RN-096, RN-310 | EP-04 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-013, TELA-014 | CT da spec 0007, CT da spec 0015 |
| RF-009 | Formulário dinâmico de variáveis | MVP | RN-061 | EP-04 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-014 | CT da spec 0007, CT da spec 0015 |
| RF-010 | Variáveis condicionais | MVP | RN-062, RN-063, RN-065 | EP-04 | PA-01 | spec 0007 (parcial), spec 0015 | TELA-014 | CT da spec 0007, CT da spec 0015 |
| RF-011 | Validação das respostas no servidor | MVP | RN-064, RN-065 | EP-04 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-014 | CT da spec 0007, CT da spec 0015 |
| RF-012 | Versão do formulário preservada no pedido | MVP | RN-067, RN-537 | EP-04 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-013 | Busca no catálogo do portal | MVP | RN-057, RN-722, RN-760 | EP-04 | não se aplica | spec 0025 (parcial) | TELA-010, TELA-012, TELA-030 | CT da spec 0025 |
| RF-014 | Relatar um problema pelo portal | MVP | RN-150, RN-151, RN-726, RN-727 | EP-04 | não se aplica | spec 0025 (parcial) | TELA-019 | CT da spec 0025 |
| RF-015 | Minhas solicitações no portal | MVP | RN-033, RN-034, RN-035, RN-127, RN-351 | EP-04 | não se aplica | spec 0015 (parcial), spec 0025 (parcial) | TELA-017, TELA-030 | CT da spec 0015, CT da spec 0025 |
| RF-016 | Página inicial do portal e avisos | MVP | RN-050, RN-053, RN-176 | EP-04 | PA-03 | spec 0015 (parcial), spec 0024 | TELA-010 | CT da spec 0015, CT da spec 0024 |
| RF-017 | Artigos de conhecimento no portal | MVP | RN-053, RN-054, RN-722, RN-729 | EP-04 | não se aplica | spec 0010 (parcial), spec 0025 (parcial) | TELA-010, TELA-020, TELA-021 | CT da spec 0010, CT da spec 0025 |
| RF-018 | Anexos no pedido | MVP | RN-013, RN-061 | EP-04 | não se aplica | Fase 5 | TELA-014, TELA-019 | Fase 5 |
| RF-019 | Itens favoritos e mais pedidos | Fase 2 | RN-057 | EP-04 | não se aplica | Fase 5 | TELA-010 | Fase 5 |
| RF-020 | Domínio próprio por portal | Fase 2 | RN-536 | EP-04 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-021 | Pedir de novo a partir de um pedido anterior | Fase 2 | RN-064, RN-067, RN-077 | EP-04 | não se aplica | Fase 5 | TELA-018 | Fase 5 |
| RF-050 | Adicionar item ao carrinho | MVP | RN-068, RN-069, RN-070, RN-074 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 | TELA-014, TELA-015 | CT da spec 0007, CT da spec 0015 |
| RF-051 | Carrinho com vários itens e beneficiários diferentes | MVP | RN-034, RN-059, RN-071 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-015 | CT da spec 0007, CT da spec 0015 |
| RF-052 | Mesmo item para várias pessoas numa única submissão | MVP | RN-070, RN-071, RN-081 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-014, TELA-015 | CT da spec 0007, CT da spec 0015 |
| RF-053 | Revisar, editar e remover itens do carrinho | MVP | RN-073, RN-075 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-015 | CT da spec 0007, CT da spec 0015 |
| RF-054 | Solicitar agora, sem carrinho | MVP | RN-076, RN-080 | EP-05 | não se aplica | Fase 5 | TELA-014 | Fase 5 |
| RF-055 | Submissão atômica do carrinho | MVP | RN-077, RN-079, RN-080 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 | TELA-015, TELA-016 | CT da spec 0007, CT da spec 0015 |
| RF-056 | Estado derivado da REQ | MVP | RN-100, RN-101, RN-102 | EP-05 | PA-01 | spec 0007 (parcial), spec 0015 (parcial) | TELA-016, TELA-017, TELA-018 | CT da spec 0007, CT da spec 0015 |
| RF-057 | Estados e transições do RITM | MVP | RN-103, RN-104, RN-105, RN-106, RN-109, RN-110, RN-111 | EP-05 | PA-01 | spec 0007 (parcial) | TELA-018 | CT da spec 0007 |
| RF-058 | Solicitante e beneficiário distintos | MVP | RN-034, RN-059, RN-071, RN-127, RN-351 | EP-05 | PA-01 | spec 0007 (parcial) | TELA-018 | CT da spec 0007 |
| RF-059 | Cancelar um item | MVP | RN-118, RN-120, RN-121 | EP-05 | não se aplica | spec 0007 (parcial) | TELA-018 | CT da spec 0007 |
| RF-060 | Cancelamento da REQ em cascata | MVP | RN-118, RN-119, RN-120, RN-121 | EP-05 | não se aplica | spec 0007 (parcial), spec 0025 (parcial), spec 0028 | TELA-038, TELA-130 | CT da spec 0007, CT da spec 0025, CT da spec 0028 |
| RF-061 | Visão consolidada da REQ para o solicitante | MVP | RN-033, RN-035, RN-127 | EP-05 | não se aplica | spec 0015 (parcial) | TELA-016, TELA-017, TELA-018 | CT da spec 0015 |
| RF-062 | Agente vê a SCTASK de um RITM sem ver os demais itens da REQ | MVP | RN-115, RN-367, RN-524 | EP-05 | PA-01 | spec 0007 (parcial), spec 0028 | TELA-105, TELA-109 | CT da spec 0007, CT da spec 0028 |
| RF-063 | Variáveis do RITM para o agente | MVP | RN-125 | EP-05 | não se aplica | spec 0028 | TELA-105 | CT da spec 0028 |
| RF-064 | Pedido em nome de outra pessoa pelo agente | MVP | RN-059 | EP-05 | não se aplica | spec 0028 | TELA-118 | CT da spec 0028 |
| RF-065 | Rejeição da aprovação encerra o item | MVP | RN-105, RN-408, RN-409 | EP-05 | PA-01 | spec 0007, spec 0028 | TELA-022, TELA-132 | CT da spec 0007, CT da spec 0028 |
| RF-066 | Lista de trabalho do RITM com as SCTASK | MVP | RN-107, RN-108, RN-111, RN-702 | EP-05 | PA-01 | spec 0028 | TELA-105, TELA-109 | CT da spec 0028 |
| RF-067 | Encerramento de SCTASK com resultado | MVP | RN-111, RN-113, RN-114, RN-368 | EP-05 | PA-01 | spec 0004 (parcial), spec 0028 | TELA-105, TELA-109 | CT da spec 0004, CT da spec 0028 |
| RF-068 | Copiar dados do RITM para um incidente ou para outro pedido | Fase 2 | RN-020, RN-333 | EP-05 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-069 | Reabertura do item | MVP | RN-012, RN-122, RN-123 | EP-05 | não se aplica | spec 0007 (parcial) | TELA-018 | CT da spec 0007 |
| RF-080 | Registrar incidente pelo agente | MVP | RN-150, RN-152, RN-155, RN-156, RN-157, RN-726 | EP-06 | PA-02 | spec 0004 (parcial) | TELA-112 | CT da spec 0004 |
| RF-081 | Estados e transições do incidente | MVP | RN-158, RN-162, RN-165, RN-166, RN-170, RN-171 | EP-06 | PA-02 | spec 0004 (parcial), spec 0023 (parcial) | TELA-103, TELA-106 | CT da spec 0004, CT da spec 0023 |
| RF-082 | Classificação com categoria, serviço e sistema afetado | MVP | RN-028, RN-029, RN-155 | EP-06 | PA-02 | spec 0004 (parcial), spec 0023 (parcial) | TELA-106 | CT da spec 0004, CT da spec 0023 |
| RF-083 | Atribuição e reatribuição | MVP | RN-006, RN-007, RN-008, RN-009, RN-157, RN-529 | EP-06 | PA-02 | spec 0004 (parcial), spec 0023, spec 0024 | TELA-106 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-084 | Colocar em espera com motivo | MVP | RN-158, RN-314, RN-315 | EP-06 | PA-02 | spec 0004 (parcial), spec 0023 (parcial) | TELA-106, TELA-132 | CT da spec 0004, CT da spec 0023 |
| RF-085 | Resolução, confirmação e fechamento automático | MVP | RN-162, RN-163, RN-165, RN-170 | EP-06 | PA-02 | spec 0004 (parcial), spec 0023 (parcial), spec 0024 | TELA-106, TELA-132 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-086 | Reabertura pelo solicitante | MVP | RN-012, RN-166, RN-167, RN-171, RN-316 | EP-06 | não se aplica | spec 0004 (parcial), spec 0024, spec 0025 (parcial) | TELA-037 | CT da spec 0004, CT da spec 0024, CT da spec 0025 |
| RF-087 | Incidente grave | MVP | RN-175, RN-176, RN-177 | EP-06 | PA-03 | spec 0024 | TELA-106 | CT da spec 0024 |
| RF-088 | Vínculos do incidente | MVP | RN-020, RN-021, RN-023, RN-024, RN-025, RN-027, RN-178, RN-179, RN-282 | EP-06 | PA-03 | spec 0004 (parcial), spec 0023 (parcial), spec 0024 | TELA-106 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-089 | Incidente pai propaga resolução aos filhos | MVP | RN-025, RN-175, RN-176 | EP-06 | não se aplica | spec 0024 | TELA-124 | CT da spec 0024 |
| RF-090 | Criar problema a partir de incidentes | MVP | RN-021, RN-200, RN-210 | EP-06 | PA-03 | spec 0009 (parcial), spec 0024, spec 0027 | TELA-116, TELA-122 | CT da spec 0009, CT da spec 0024, CT da spec 0027 |
| RF-091 | Artigos e erros conhecidos sugeridos | MVP | RN-208, RN-725, RN-726, RN-728 | EP-06 | PA-04 | spec 0023 (parcial), spec 0024 | TELA-106 | CT da spec 0023, CT da spec 0024 |
| RF-092 | Incidentes criados por integração | MVP | RN-154, RN-180, RN-181, RN-550, RN-571, RN-573 | EP-06 | PA-03 | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-093 | Cancelamento de incidente | MVP | RN-161 | EP-06 | não se aplica | spec 0004 (parcial), spec 0023, spec 0025 (parcial) | TELA-037, TELA-121 | CT da spec 0004, CT da spec 0023, CT da spec 0025 |
| RF-094 | Pesquisa de satisfação | Fase 2 | RN-165 | EP-06 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-095 | Modelos de incidente | Fase 2 | RN-152, RN-155 | EP-06 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-110 | Registrar problema | MVP | RN-200, RN-201, RN-202, RN-203 | EP-07 | PA-04 | spec 0009 (parcial), spec 0027 | TELA-116 | CT da spec 0009, CT da spec 0027 |
| RF-111 | Estados e transições do problema | MVP | RN-204, RN-205, RN-207, RN-213, RN-217, RN-219, RN-220 | EP-07 | PA-04 | spec 0004 (parcial), spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0004, CT da spec 0009, CT da spec 0027 |
| RF-112 | Vincular vários incidentes a um problema | MVP | RN-021, RN-210 | EP-07 | PA-04 | spec 0004 (parcial), spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0004, CT da spec 0009, CT da spec 0027 |
| RF-113 | Análise de causa raiz | MVP | RN-202, RN-205 | EP-07 | PA-04 | spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0009, CT da spec 0027 |
| RF-114 | Solução de contorno e erro conhecido | MVP | RN-206, RN-207, RN-208, RN-209, RN-725 | EP-07 | PA-04 | spec 0009 (parcial), spec 0010 (parcial), spec 0027 | TELA-107 | CT da spec 0009, CT da spec 0010, CT da spec 0027 |
| RF-115 | Tarefas de problema | MVP | RN-211, RN-212, RN-303 | EP-07 | PA-04 | spec 0004 (parcial), spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0004, CT da spec 0009, CT da spec 0027 |
| RF-116 | Mudança que resolve o problema | MVP | RN-022, RN-214, RN-216 | EP-07 | PA-04 | spec 0004 (parcial), spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0004, CT da spec 0009, CT da spec 0027 |
| RF-117 | Resolver o problema propõe resolver os incidentes | MVP | RN-164, RN-215 | EP-07 | PA-04 | spec 0009 (parcial), spec 0027 | TELA-107 | CT da spec 0009, CT da spec 0027 |
| RF-118 | Sugestão de problema por recorrência | Fase 2 | RN-201 | EP-07 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-119 | Revisão de problema grave | Fase 2 | RN-177, RN-200 | EP-07 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-130 | Registrar mudança por tipo | MVP | RN-250, RN-251, RN-255, RN-257 | EP-08 | PA-05, PA-06, PA-07 | spec 0009 (parcial), spec 0026 | TELA-117 | CT da spec 0009, CT da spec 0026 |
| RF-131 | Estados e transições da mudança | MVP | RN-250, RN-268, RN-273, RN-280 | EP-08 | PA-05, PA-06, PA-07 | spec 0004 (parcial), spec 0009 (parcial), spec 0026 | TELA-108 | CT da spec 0004, CT da spec 0009, CT da spec 0026 |
| RF-132 | Mudança padrão a partir de modelo pré-aprovado | MVP | RN-252, RN-253 | EP-08 | PA-06 | spec 0009 (parcial), spec 0026, spec 0027 | TELA-117, TELA-129 | CT da spec 0009, CT da spec 0026, CT da spec 0027 |
| RF-133 | Avaliação de risco e impacto | MVP | RN-258, RN-259, RN-260 | EP-08 | PA-05 | spec 0009 (parcial), spec 0026 | TELA-108 | CT da spec 0009, CT da spec 0026 |
| RF-134 | Aprovação da mudança normal e comitê de mudanças | MVP | RN-265, RN-266, RN-267, RN-270, RN-271, RN-405, RN-415, RN-416 | EP-08 | PA-05 | spec 0009 (parcial), spec 0026 | TELA-108 | CT da spec 0009, CT da spec 0026 |
| RF-135 | Mudança emergencial | MVP | RN-268, RN-269 | EP-08 | PA-07 | spec 0009 (parcial), spec 0026 | TELA-117 | CT da spec 0009, CT da spec 0026 |
| RF-136 | Tarefas de mudança | MVP | RN-276, RN-277 | EP-08 | PA-05 | spec 0004 (parcial), spec 0009 (parcial), spec 0026 | TELA-104, TELA-108 | CT da spec 0004, CT da spec 0009, CT da spec 0026 |
| RF-137 | Calendário de mudanças | MVP | RN-261 | EP-08 | PA-05 | spec 0009 (parcial), spec 0026 | TELA-110 | CT da spec 0009, CT da spec 0026 |
| RF-138 | Detecção de conflito | MVP | RN-261, RN-262 | EP-08 | PA-05, PA-06 | spec 0009 (parcial), spec 0026 | TELA-108, TELA-110 | CT da spec 0009, CT da spec 0026 |
| RF-139 | Janelas de congelamento e exceção | MVP | RN-263, RN-264 | EP-08 | não se aplica | spec 0009 (parcial), spec 0026, spec 0027 | TELA-108, TELA-110 | CT da spec 0009, CT da spec 0026, CT da spec 0027 |
| RF-140 | Resultado e revisão pós-implementação | MVP | RN-278, RN-279, RN-283 | EP-08 | PA-05, PA-06, PA-07 | spec 0009 (parcial), spec 0026 | TELA-108 | CT da spec 0009, CT da spec 0026 |
| RF-141 | Incidente causado por mudança | MVP | RN-023, RN-179, RN-282 | EP-08 | não se aplica | spec 0004 (parcial), spec 0009 (parcial), spec 0024, spec 0026 | TELA-125 | CT da spec 0004, CT da spec 0009, CT da spec 0024, CT da spec 0026 |
| RF-142 | Aviso de mudança agendada aos interessados | Fase 2 | RN-261, RN-450 | EP-08 | não se aplica | spec 0026 | TELA-108 | CT da spec 0026 |
| RF-143 | Pauta do comitê de mudanças | Fase 2 | RN-266, RN-527 | EP-08 | não se aplica | spec 0026 | TELA-110 | CT da spec 0026 |
| RF-144 | Mudança aberta e fechada por CI/CD | Fase 2 | RN-284 | EP-08 | não se aplica | spec 0026 | Fase 3 | CT da spec 0026 |
| RF-160 | Modelo de tarefas sequencial e paralelo | MVP | RN-090, RN-091, RN-094, RN-097, RN-107, RN-108, RN-113 | EP-09 | PA-01 | spec 0007 (parcial) | TELA-104 | CT da spec 0007 |
| RF-161 | Condição simples em tarefa do modelo | MVP | RN-092, RN-107 | EP-09 | não se aplica | spec 0007 (parcial) | TELA-213 | CT da spec 0007 |
| RF-162 | Ciclo de vida comum das tarefas | MVP | RN-108, RN-110, RN-112, RN-113, RN-114, RN-123, RN-329 | EP-09 | não se aplica | spec 0004 (parcial), spec 0024 | TELA-104, TELA-109 | CT da spec 0004, CT da spec 0024 |
| RF-163 | Tarefa avulsa criada pelo agente | MVP | RN-116, RN-159, RN-211, RN-276 | EP-09 | PA-02 | spec 0004 (parcial), spec 0023 (parcial), spec 0024 | TELA-123 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-164 | Aprovação como entidade ligável a qualquer registro | MVP | RN-400, RN-410, RN-411 | EP-09 | PA-01, PA-05 | spec 0007 (parcial), spec 0028 | TELA-105, TELA-111 | CT da spec 0007, CT da spec 0028 |
| RF-165 | Regras de aprovação por item de catálogo | MVP | RN-401, RN-402, RN-404, RN-405, RN-415, RN-417 | EP-09 | PA-01 | spec 0007 (parcial) | TELA-212 | CT da spec 0007 |
| RF-166 | Resultado do nível e do conjunto | MVP | RN-405, RN-406, RN-407, RN-409, RN-411 | EP-09 | PA-05 | spec 0007 (parcial), spec 0028 | TELA-022, TELA-105, TELA-111 | CT da spec 0007, CT da spec 0028 |
| RF-167 | Decidir aprovação pelo app, e-mail, Slack e Teams | MVP | RN-408, RN-424, RN-425, RN-426, RN-427 | EP-09 | PA-01 | spec 0007 (parcial), spec 0028 | TELA-111, TELA-132 | CT da spec 0007, CT da spec 0028 |
| RF-168 | Delegação de aprovações | MVP | RN-418, RN-419, RN-420, RN-421, RN-422 | EP-09 | não se aplica | spec 0007 (parcial), spec 0028 | TELA-111 | CT da spec 0007, CT da spec 0028 |
| RF-169 | Lembrete e expiração de aprovação | MVP | RN-412, RN-413, RN-414 | EP-09 | não se aplica | spec 0028 | TELA-111 | CT da spec 0028 |
| RF-170 | Minhas aprovações | MVP | RN-403, RN-421 | EP-09 | não se aplica | spec 0007 (parcial), spec 0023 (parcial), spec 0028 | TELA-100, TELA-111 | CT da spec 0007, CT da spec 0023, CT da spec 0028 |
| RF-171 | Minhas tarefas | MVP | RN-108, RN-712 | EP-09 | não se aplica | spec 0023 (parcial) | TELA-100 | CT da spec 0023 |
| RF-172 | Aprovação de artigo e de outros alvos | Fase 2 | RN-410, RN-730 | EP-09 | não se aplica | spec 0028 | Fase 3 | CT da spec 0028 |
| RF-180 | Nota pública | MVP | RN-350, RN-351, RN-369, RN-455 | EP-10 | PA-02 | spec 0004 (parcial), spec 0023 (parcial), spec 0024 | TELA-018, TELA-106 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-181 | Nota privada | MVP | RN-350, RN-351, RN-352 | EP-10 | PA-02 | spec 0004 (parcial), spec 0023 | TELA-106, TELA-109 | CT da spec 0004, CT da spec 0023 |
| RF-182 | Privacidade da nota privada em toda saída | MVP | RN-355, RN-356, RN-357, RN-358, RN-359, RN-373, RN-580, RN-761 | EP-10 | PA-02 | spec 0004 (parcial), spec 0023 (parcial), spec 0024, spec 0030 | TELA-018, TELA-023, TELA-106, TELA-114 | CT da spec 0004, CT da spec 0023, CT da spec 0024, CT da spec 0030 |
| RF-183 | Linha do tempo de atividade | MVP | RN-003, RN-015, RN-366, RN-370 | EP-10 | não se aplica | spec 0004 (parcial), spec 0023 (parcial), spec 0024 | TELA-018, TELA-106 | CT da spec 0004, CT da spec 0023, CT da spec 0024 |
| RF-184 | Menção a colegas | MVP | RN-362, RN-363, RN-456 | EP-10 | não se aplica | spec 0024 | TELA-124 | CT da spec 0024 |
| RF-185 | Anexos em notas e registros | MVP | RN-013, RN-360 | EP-10 | não se aplica | spec 0024, spec 0026 | TELA-106 | CT da spec 0024, CT da spec 0026 |
| RF-186 | Resposta do solicitante pelo portal e por e-mail | MVP | RN-011, RN-353, RN-354, RN-577, RN-578 | EP-10 | PA-02 | Fase 5 | TELA-018 | Fase 5 |
| RF-187 | Feed pessoal | MVP | RN-037, RN-038, RN-355 | EP-10 | não se aplica | spec 0023 (parcial), spec 0030 | TELA-023, TELA-100 | CT da spec 0023, CT da spec 0030 |
| RF-188 | Filtros do feed | MVP | RN-039 | EP-10 | não se aplica | Fase 5 | TELA-023 | Fase 5 |
| RF-189 | Feed e registros em tempo real | MVP | RN-037, RN-038, RN-710 | EP-10 | não se aplica | spec 0024, spec 0030 | TELA-023 | CT da spec 0024, CT da spec 0030 |
| RF-190 | Pessoas em cópia | MVP | RN-036 | EP-10 | não se aplica | spec 0024 | TELA-106 | CT da spec 0024 |
| RF-191 | Edição e exclusão de nota | MVP | RN-364, RN-365, RN-371 | EP-10 | não se aplica | spec 0024 | TELA-124 | CT da spec 0024 |
| RF-192 | Respostas prontas | Fase 2 | RN-369 | EP-10 | não se aplica | spec 0024 | Fase 3 | CT da spec 0024 |
| RF-200 | Filas de trabalho | MVP | RN-528, RN-712, RN-713 | EP-11 | PA-01 | spec 0023 (parcial) | TELA-100, TELA-101 | CT da spec 0023 |
| RF-201 | Filtros, ordenação e listas salvas | MVP | RN-712, RN-715 | EP-11 | não se aplica | spec 0023 (parcial) | TELA-101 | CT da spec 0023 |
| RF-202 | Assumir registro | MVP | RN-006, RN-010 | EP-11 | não se aplica | spec 0004 (parcial), spec 0023 (parcial) | TELA-101 | CT da spec 0004, CT da spec 0023 |
| RF-203 | Kanban com colunas por estado | MVP | RN-700, RN-701, RN-703, RN-704 | EP-11 | não se aplica | Fase 5 | TELA-102, TELA-103 | Fase 5 |
| RF-204 | Visões por equipe, por tipo e por pai | MVP | RN-115, RN-702, RN-703 | EP-11 | não se aplica | Fase 5 | TELA-102, TELA-103, TELA-104 | Fase 5 |
| RF-205 | Raias | MVP | RN-705 | EP-11 | não se aplica | Fase 5 | TELA-102 | Fase 5 |
| RF-206 | Limite de WIP opcional | MVP | RN-706 | EP-11 | não se aplica | Fase 5 | TELA-102, TELA-103 | Fase 5 |
| RF-207 | Transições válidas ao arrastar | MVP | RN-018, RN-708 | EP-11 | não se aplica | Fase 5 | TELA-102, TELA-103, TELA-104, TELA-132 | Fase 5 |
| RF-208 | Conteúdo do cartão | MVP | RN-324, RN-711 | EP-11 | não se aplica | Fase 5 | TELA-102, TELA-103 | Fase 5 |
| RF-209 | Quadro em tempo real | MVP | RN-710 | EP-11 | não se aplica | Fase 5 | TELA-102 | Fase 5 |
| RF-210 | Mover cartões pelo teclado | MVP | RN-709 | EP-11 | não se aplica | Fase 5 | TELA-102 | Fase 5 |
| RF-211 | Ações em lote na fila | MVP | RN-714 | EP-11 | não se aplica | Fase 5 | TELA-101 | Fase 5 |
| RF-212 | Quadros salvos e compartilhados | Fase 2 | RN-716 | EP-11 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-213 | WIP com bloqueio | Fase 2 | RN-707 | EP-11 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-220 | Matriz impacto x urgência e prioridade do item | MVP | RN-096, RN-300, RN-301, RN-330 | EP-12 | PA-02 | spec 0004 (parcial) | TELA-112 | CT da spec 0004 |
| RF-221 | Ajuste manual de prioridade | MVP | RN-302 | EP-12 | não se aplica | spec 0024 | TELA-119 | CT da spec 0024 |
| RF-222 | Definições de SLA por tipo, prioridade e nível | MVP | RN-303, RN-305, RN-306, RN-309 | EP-12 | não se aplica | spec 0033 | TELA-218, TELA-219 | CT da spec 0033 |
| RF-223 | SLA padrão ITIL de fábrica | MVP | RN-303, RN-318, RN-319 | EP-12 | não se aplica | spec 0033 | TELA-112 | CT da spec 0033 |
| RF-224 | SLA criado pelo administrador | MVP | RN-305, RN-308, RN-538 | EP-12 | não se aplica | spec 0033 | TELA-218, TELA-219 | CT da spec 0033 |
| RF-225 | Seleção do SLA aplicável | MVP | RN-306, RN-307 | EP-12 | não se aplica | spec 0023 (parcial), spec 0033 | TELA-106 | CT da spec 0023, CT da spec 0033 |
| RF-226 | Calendários de expediente e feriados | MVP | RN-318, RN-319, RN-320 | EP-12 | não se aplica | spec 0005 (parcial), spec 0033 | TELA-220 | CT da spec 0005, CT da spec 0033 |
| RF-227 | Pausa do relógio | MVP | RN-314, RN-315, RN-329 | EP-12 | PA-02 | spec 0005 (parcial), spec 0023 (parcial) | TELA-106 | CT da spec 0005, CT da spec 0023 |
| RF-228 | Usuário vê o SLA do pedido | MVP | RN-309, RN-310 | EP-12 | PA-01 | spec 0007 (parcial), spec 0025 (parcial) | TELA-017, TELA-018, TELA-037 | CT da spec 0007, CT da spec 0025 |
| RF-229 | Time vê o SLA da tarefa | MVP | RN-309 | EP-12 | PA-01, PA-02 | spec 0023 (parcial), spec 0028 | TELA-100, TELA-101, TELA-105, TELA-109 | CT da spec 0023, CT da spec 0028 |
| RF-230 | Recalcular SLA ao mudar prioridade | MVP | RN-321, RN-322 | EP-12 | não se aplica | spec 0005 (parcial), spec 0024 | Fase 3 | CT da spec 0005, CT da spec 0024 |
| RF-231 | Alertas de limiar | MVP | RN-323, RN-324, RN-325, RN-450, RN-453 | EP-12 | PA-03 | spec 0005 (parcial), spec 0030 | TELA-114 | CT da spec 0005, CT da spec 0030 |
| RF-232 | Escalonamento automático | MVP | RN-325, RN-326 | EP-12 | PA-03 | spec 0005 (parcial) | Fase 3 | CT da spec 0005 |
| RF-233 | Escalonamento manual | MVP | RN-328 | EP-12 | não se aplica | spec 0024 | TELA-120 | CT da spec 0024 |
| RF-234 | Indicadores de SLA no registro | MVP | RN-317, RN-332 | EP-12 | não se aplica | spec 0023, spec 0028 | TELA-100, TELA-101, TELA-105, TELA-106 | CT da spec 0023, CT da spec 0028 |
| RF-235 | Subir prioridade por escalonamento | Fase 2 | RN-302, RN-321, RN-328 | EP-12 | não se aplica | spec 0005 | Fase 3 | CT da spec 0005 |
| RF-236 | Acordos com fornecedores e OLA | Fase 2 | RN-314 | EP-12 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-250 | Catálogo de eventos notificáveis | MVP | RN-450, RN-454, RN-457 | EP-13 | não se aplica | spec 0005 (parcial) | Fase 3 | CT da spec 0005 |
| RF-251 | Canal e-mail | MVP | RN-451, RN-457, RN-462, RN-464, RN-466, RN-584, RN-585, RN-586 | EP-13 | não se aplica | spec 0005 (parcial), spec 0017 (parcial) | Fase 3 | CT da spec 0005, CT da spec 0017 |
| RF-252 | Notificações no app | MVP | RN-451, RN-457, RN-620 | EP-13 | não se aplica | spec 0005 (parcial), spec 0030 | TELA-114 | CT da spec 0005, CT da spec 0030 |
| RF-253 | Canal Slack | MVP | RN-467, RN-468, RN-580, RN-587, RN-588 | EP-13 | não se aplica | Fase 5 | TELA-230 | Fase 5 |
| RF-254 | Canal Microsoft Teams | MVP | RN-467, RN-580, RN-594 | EP-13 | não se aplica | spec 0016 (parcial) | TELA-230 | CT da spec 0016 |
| RF-255 | Regras de notificação configuráveis | MVP | RN-454, RN-471, RN-540 | EP-13 | não se aplica | spec 0005 (parcial), spec 0014 (parcial), spec 0017 (parcial), spec 0034 | TELA-224 | CT da spec 0005, CT da spec 0014, CT da spec 0017, CT da spec 0034 |
| RF-256 | Preferências pessoais de notificação | MVP | RN-452, RN-453 | EP-13 | não se aplica | spec 0030 | TELA-025 | CT da spec 0030 |
| RF-257 | Modelos de mensagem | MVP | RN-457, RN-465, RN-584 | EP-13 | não se aplica | spec 0014 (parcial), spec 0016 (parcial), spec 0017 (parcial), spec 0034 | TELA-225 | CT da spec 0014, CT da spec 0016, CT da spec 0017, CT da spec 0034 |
| RF-258 | Fila de envio, reenvio e registro de entrega | MVP | RN-470, RN-581, RN-582, RN-583 | EP-13 | não se aplica | spec 0005 (parcial), spec 0014 (parcial), spec 0017 (parcial), spec 0034 | TELA-244 | CT da spec 0005, CT da spec 0014, CT da spec 0017, CT da spec 0034 |
| RF-259 | Ações automáticas fixas dos workflows | MVP | RN-102, RN-108, RN-170, RN-315 | EP-13 | não se aplica | spec 0005 (parcial) | Fase 3 | CT da spec 0005 |
| RF-260 | Automações "quando X, então Y" | Fase 2 | RN-480, RN-481, RN-482 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-261 | Ações disponíveis em automação | Fase 2 | RN-483, RN-486 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-262 | Simulação de automação | Fase 2 | RN-487 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-263 | Proteção contra laço de automação | Fase 2 | RN-485 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-264 | Resumo diário | Fase 2 | RN-462 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-265 | Horário silencioso | Fase 2 | RN-472 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-266 | WhatsApp e SMS | Fase 3 | RN-451 | EP-13 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-280 | Criar e editar artigo | MVP | RN-720, RN-721 | EP-14 | não se aplica | spec 0010 (parcial), spec 0029 | TELA-127 | CT da spec 0010, CT da spec 0029 |
| RF-281 | Publicar e arquivar artigo | MVP | RN-012, RN-720, RN-729 | EP-14 | não se aplica | spec 0010 (parcial), spec 0029 | TELA-126, TELA-128 | CT da spec 0010, CT da spec 0029 |
| RF-282 | Categorias de conhecimento | MVP | RN-720, RN-722 | EP-14 | não se aplica | spec 0010 (parcial), spec 0025 (parcial), spec 0029 | TELA-020 | CT da spec 0010, CT da spec 0025, CT da spec 0029 |
| RF-283 | Visibilidade por portal e público | MVP | RN-053, RN-722, RN-723, RN-724 | EP-14 | não se aplica | spec 0010 (parcial), spec 0025 (parcial), spec 0029 | TELA-020 | CT da spec 0010, CT da spec 0025, CT da spec 0029 |
| RF-284 | Erro conhecido ligado a problema | MVP | RN-207, RN-208, RN-218, RN-725 | EP-14 | PA-04 | spec 0010 (parcial), spec 0024, spec 0029 | TELA-126, TELA-127, TELA-128, TELA-131 | CT da spec 0010, CT da spec 0024, CT da spec 0029 |
| RF-285 | Busca e sugestão de artigos | MVP | RN-722, RN-726, RN-760 | EP-14 | não se aplica | spec 0010 (parcial), spec 0025 (parcial), spec 0029 | TELA-012, TELA-019, TELA-020 | CT da spec 0010, CT da spec 0025, CT da spec 0029 |
| RF-286 | Vincular artigo a registro | MVP | RN-724, RN-728 | EP-14 | não se aplica | spec 0010 (parcial), spec 0029 | TELA-124, TELA-128 | CT da spec 0010, CT da spec 0029 |
| RF-287 | Histórico de versões do artigo | MVP | RN-721 | EP-14 | não se aplica | spec 0010 (parcial), spec 0029 | TELA-128 | CT da spec 0010, CT da spec 0029 |
| RF-288 | Fluxo de revisão e aprovação de artigo | Fase 2 | RN-410, RN-415, RN-730 | EP-14 | não se aplica | spec 0029 | Fase 3 | CT da spec 0029 |
| RF-289 | Avaliação do artigo | Fase 2 | RN-731 | EP-14 | não se aplica | Fase 5 | TELA-021 | Fase 5 |
| RF-290 | Validade e revisão periódica | Fase 2 | RN-731 | EP-14 | não se aplica | spec 0029 | Fase 3 | CT da spec 0029 |
| RF-300 | Painel operacional | MVP | RN-740, RN-746 | EP-16 | não se aplica | Fase 5 | TELA-250, TELA-251 | Fase 5 |
| RF-301 | Indicadores do painel operacional | MVP | RN-332, RN-741, RN-742, RN-743, RN-744, RN-745 | EP-16 | não se aplica | Fase 5 | TELA-251 | Fase 5 |
| RF-302 | Filtros do painel | MVP | RN-746 | EP-16 | não se aplica | Fase 5 | TELA-251 | Fase 5 |
| RF-303 | Painel respeita permissões | MVP | RN-031, RN-665, RN-740 | EP-16 | não se aplica | Fase 5 | TELA-251 | Fase 5 |
| RF-304 | Exportação de listas em CSV | MVP | RN-031, RN-358, RN-752, RN-753 | EP-16 | não se aplica | Fase 5 | TELA-253 | Fase 5 |
| RF-305 | Painel gerencial | Fase 2 | RN-747, RN-748, RN-749, RN-750, RN-751 | EP-16 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-306 | Painéis pessoais configuráveis | Fase 2 | RN-755 | EP-16 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-307 | Painel do agente | MVP | RN-324, RN-746 | EP-16 | não se aplica | Fase 5 | TELA-250, TELA-252 | Fase 5 |
| RF-308 | Relatório agendado por e-mail | Fase 3 | RN-755 | EP-16 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-320 | Painel de administração | MVP | RN-532, RN-533, RN-543, RN-544 | EP-17 | não se aplica | spec 0003 (parcial), spec 0021 (parcial), spec 0034 | TELA-200, TELA-239, TELA-240 | CT da spec 0003, CT da spec 0021, CT da spec 0034 |
| RF-321 | Cadastro de usuários | MVP | RN-042, RN-511, RN-534, RN-616 | EP-17 | não se aplica | spec 0011 (parcial), spec 0012 (parcial), spec 0016 (parcial), spec 0021 (parcial) | TELA-202, TELA-203 | CT da spec 0011, CT da spec 0012, CT da spec 0016, CT da spec 0021 |
| RF-322 | Convite por e-mail | MVP | RN-505 | EP-17 | não se aplica | spec 0011 (parcial), spec 0012 (parcial), spec 0016 (parcial), spec 0021 | TELA-204 | CT da spec 0011, CT da spec 0012, CT da spec 0016, CT da spec 0021 |
| RF-323 | Importação de usuários por CSV | MVP | RN-513, RN-534 | EP-17 | não se aplica | spec 0012 (parcial) | TELA-205 | CT da spec 0012 |
| RF-324 | Estrutura organizacional | MVP | RN-402, RN-534 | EP-17 | não se aplica | spec 0011 (parcial), spec 0031 | TELA-241 | CT da spec 0011, CT da spec 0031 |
| RF-325 | Grupos de atendimento | MVP | RN-520, RN-521, RN-522 | EP-17 | não se aplica | spec 0011 (parcial), spec 0013 (parcial), spec 0016 (parcial), spec 0031 | TELA-206, TELA-207 | CT da spec 0011, CT da spec 0013, CT da spec 0016, CT da spec 0031 |
| RF-326 | Hierarquia de grupos | MVP | RN-523 | EP-17 | não se aplica | spec 0011 (parcial), spec 0031 | TELA-206 | CT da spec 0011, CT da spec 0031 |
| RF-327 | Acesso do grupo por tipo de registro | MVP | RN-115, RN-523, RN-524, RN-525 | EP-17 | não se aplica | spec 0011 (parcial), spec 0029 | TELA-207 | CT da spec 0011, CT da spec 0029 |
| RF-328 | Atribuição de papéis | MVP | RN-515, RN-516, RN-517 | EP-17 | não se aplica | spec 0011 (parcial), spec 0016 (parcial), spec 0021 (parcial) | TELA-203, TELA-208 | CT da spec 0011, CT da spec 0016, CT da spec 0021 |
| RF-329 | Matriz de permissões para consulta | MVP | RN-515, RN-524, RN-535 | EP-17 | não se aplica | spec 0011 (parcial), spec 0031 | TELA-208 | CT da spec 0011, CT da spec 0031 |
| RF-330 | Grupos com acesso sensível | MVP | RN-030, RN-525, RN-531 | EP-17 | não se aplica | spec 0011 (parcial), spec 0031 | TELA-207 | CT da spec 0011, CT da spec 0031 |
| RF-331 | Configuração de itens e categorias do catálogo | MVP | RN-056, RN-057, RN-058, RN-081, RN-095, RN-096, RN-098, RN-099, RN-537 | EP-17 | não se aplica | Fase 5 | TELA-209, TELA-210 | Fase 5 |
| RF-332 | Editor de formulário | MVP | RN-061, RN-062, RN-063, RN-066, RN-537 | EP-17 | não se aplica | Fase 5 | TELA-211 | Fase 5 |
| RF-333 | Editor do modelo de tarefas | MVP | RN-090, RN-091, RN-092, RN-093, RN-094, RN-097 | EP-17 | não se aplica | Fase 5 | TELA-213 | Fase 5 |
| RF-334 | Configuração de aprovações do item | MVP | RN-401, RN-402, RN-404, RN-405, RN-412, RN-413 | EP-17 | não se aplica | Fase 5 | TELA-212 | Fase 5 |
| RF-335 | Configuração de portais | MVP | RN-050, RN-051, RN-053, RN-530, RN-536 | EP-17 | não se aplica | Fase 5 | TELA-214, TELA-215, TELA-216 | Fase 5 |
| RF-336 | Marca da instalação | MVP | RN-466, RN-544 | EP-17 | não se aplica | spec 0032 | TELA-217 | CT da spec 0032 |
| RF-337 | Configuração de SLA e calendários | MVP | RN-305, RN-314, RN-318, RN-319, RN-323, RN-538 | EP-17 | não se aplica | spec 0033 | TELA-218, TELA-219, TELA-220 | CT da spec 0033 |
| RF-338 | Categorias e serviços (CMDB leve) | MVP | RN-028, RN-029, RN-539 | EP-17 | não se aplica | spec 0013 (parcial), spec 0031, spec 0032 | TELA-242, TELA-243 | CT da spec 0013, CT da spec 0031, CT da spec 0032 |
| RF-339 | Rótulos de estado e motivos de espera | MVP | sem regra específica | EP-17 | não se aplica | spec 0013 (parcial), spec 0033 | TELA-222 | CT da spec 0013, CT da spec 0033 |
| RF-340 | Configuração de notificações | MVP | RN-465, RN-471, RN-540 | EP-17 | não se aplica | spec 0014 (parcial), spec 0016 (parcial), spec 0034 | TELA-224, TELA-225 | CT da spec 0014, CT da spec 0016, CT da spec 0034 |
| RF-341 | Configuração de integrações | MVP | RN-541, RN-551, RN-588 | EP-17 | PA-08 | spec 0013 (parcial), spec 0014 (parcial) | TELA-226, TELA-227, TELA-228, TELA-229, TELA-230, TELA-231 | CT da spec 0013, CT da spec 0014 |
| RF-342 | Chaves de API | MVP | RN-541, RN-553, RN-554, RN-555, RN-556, RN-557, RN-558 | EP-17 | não se aplica | spec 0006 (parcial) | TELA-232, TELA-233 | CT da spec 0006 |
| RF-343 | Trilha de auditoria | MVP | RN-003, RN-004, RN-544, RN-618, RN-754 | EP-17 | não se aplica | spec 0003 (parcial), spec 0034 | TELA-235 | CT da spec 0003, CT da spec 0034 |
| RF-344 | Parâmetros gerais | MVP | RN-014, RN-170, RN-544 | EP-17 | não se aplica | spec 0013 (parcial), spec 0033 | TELA-237, TELA-238 | CT da spec 0013, CT da spec 0033 |
| RF-345 | Autenticação por e-mail e senha | MVP | RN-500, RN-509, RN-514 | EP-17 | não se aplica | spec 0003 (parcial) | TELA-001, TELA-003, TELA-004, TELA-005, TELA-008, TELA-234 | CT da spec 0003 |
| RF-346 | SSO ligável com Google e Microsoft Entra ID | MVP | RN-501, RN-502, RN-542 | EP-17 | não se aplica | spec 0018, spec 0033 | TELA-001, TELA-234 | CT da spec 0018, CT da spec 0033 |
| RF-347 | MFA ligável e recomendado | MVP | RN-504, RN-548 | EP-17 | não se aplica | spec 0003 (parcial), spec 0012 (parcial), spec 0018, spec 0021 (parcial), spec 0030, spec 0033 | TELA-002, TELA-006, TELA-007, TELA-026, TELA-200, TELA-234 | CT da spec 0003, CT da spec 0012, CT da spec 0018, CT da spec 0021, CT da spec 0030, CT da spec 0033 |
| RF-348 | Primeiro administrador | MVP | RN-545, RN-546, RN-547, RN-548, RN-549 | EP-17 | não se aplica | spec 0003 (parcial) | TELA-005, TELA-006 | CT da spec 0003 |
| RF-349 | Encerrar sessões de um usuário | MVP | RN-510, RN-511 | EP-17 | não se aplica | spec 0011 (parcial), spec 0021, spec 0030 | TELA-203 | CT da spec 0011, CT da spec 0021, CT da spec 0030 |
| RF-350 | Configuração da matriz de prioridade | MVP | RN-300, RN-539 | EP-17 | não se aplica | spec 0013 (parcial), spec 0033 | TELA-221 | CT da spec 0013, CT da spec 0033 |
| RF-351 | Configuração do kanban | MVP | RN-522, RN-704, RN-705, RN-706, RN-717 | EP-17 | não se aplica | Fase 5 | TELA-223 | Fase 5 |
| RF-352 | Dados pessoais e LGPD | MVP | RN-543, RN-609, RN-611, RN-612, RN-613, RN-615 | EP-17 | não se aplica | spec 0008 (parcial), spec 0012 (parcial), spec 0034 | TELA-236 | CT da spec 0008, CT da spec 0012, CT da spec 0034 |
| RF-353 | Checklist de go-live | MVP | RN-544, RN-548, RN-650 | EP-17 | não se aplica | spec 0013 (parcial), spec 0033, spec 0034 | TELA-200, TELA-201 | CT da spec 0013, CT da spec 0033, CT da spec 0034 |
| RF-354 | Exportar e importar configuração entre instalações | Fase 2 | RN-544 | EP-17 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-355 | Papéis personalizados | Fase 3 | RN-515 | EP-17 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-356 | SSO por SAML | Fase 2 | RN-503 | EP-17 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-370 | API REST de entrada | MVP | RN-550, RN-557, RN-561, RN-562, RN-563 | EP-15 | não se aplica | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-371 | Contas de integração | MVP | RN-551 | EP-15 | PA-08 | spec 0006 (parcial) | TELA-226, TELA-227 | CT da spec 0006 |
| RF-372 | Webhook de entrada com token por origem | MVP | RN-564, RN-565, RN-566, RN-567, RN-568 | EP-15 | PA-03, PA-08 | spec 0006 (parcial) | TELA-229 | CT da spec 0006 |
| RF-373 | Mapeador genérico de payload | MVP | RN-569, RN-570 | EP-15 | PA-08 | spec 0006 (parcial) | TELA-227, TELA-228 | CT da spec 0006 |
| RF-374 | Predefinições Alertmanager e Grafana | MVP | sem regra específica | EP-15 | PA-03, PA-08 | spec 0006 (parcial) | TELA-227 | CT da spec 0006 |
| RF-375 | Deduplicação | MVP | RN-571, RN-572 | EP-15 | PA-03, PA-08 | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-376 | Correlação | MVP | RN-573 | EP-15 | PA-03, PA-08 | spec 0006 | Fase 3 | CT da spec 0006 |
| RF-377 | Auto-resolução | MVP | RN-574, RN-575, RN-576 | EP-15 | PA-03, PA-08 | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-378 | E-mail para ticket | MVP | RN-011, RN-153, RN-577, RN-578, RN-579 | EP-15 | PA-02 | Fase 5 | TELA-226, TELA-247 | Fase 5 |
| RF-379 | Threading de respostas por e-mail | MVP | RN-011, RN-353, RN-354, RN-577, RN-585 | EP-15 | PA-02 | Fase 5 | Fase 3 | Fase 5 |
| RF-380 | Proteção contra laço e ruído de e-mail | MVP | RN-464, RN-579 | EP-15 | PA-02 | Fase 5 | Fase 3 | Fase 5 |
| RF-381 | Webhooks de saída assinados | MVP | RN-357, RN-580, RN-582, RN-595, RN-596, RN-597, RN-598 | EP-15 | não se aplica | spec 0014 (parcial), spec 0017 (parcial) | TELA-231 | CT da spec 0014, CT da spec 0017 |
| RF-382 | Slack: conexão e vínculo de contas | MVP | RN-468, RN-588, RN-589 | EP-15 | não se aplica | spec 0030 | TELA-039, TELA-040 | CT da spec 0030 |
| RF-383 | Teams: cadastro dos canais | MVP | RN-467, RN-594 | EP-15 | não se aplica | spec 0016 (parcial) | TELA-230 | CT da spec 0016 |
| RF-384 | Ações bidirecionais pelo chat: assumir e aprovar | MVP | RN-426, RN-469, RN-590, RN-591, RN-592, RN-593 | EP-15 | PA-01 | spec 0024, spec 0028 | TELA-042, TELA-115 | CT da spec 0024, CT da spec 0028 |
| RF-385 | Registro de chamadas de integração | MVP | RN-570 | EP-15 | PA-08 | spec 0014 (parcial) | TELA-245 | CT da spec 0014 |
| RF-386 | Limite de taxa por origem e por chave | MVP | RN-568 | EP-15 | PA-08 | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-387 | Idempotência na entrada | MVP | RN-559, RN-560 | EP-15 | não se aplica | spec 0006 (parcial) | Fase 3 | CT da spec 0006 |
| RF-388 | Predefinições adicionais de monitoramento | Fase 2 | RN-569, RN-570 | EP-15 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-389 | Integração de CI/CD para mudança | Fase 2 | RN-284 | EP-15 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-390 | Mais ações pelo chat | Fase 2 | RN-590, RN-591 | EP-15 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-391 | WhatsApp e SMS de entrada e saída | Fase 3 | sem regra específica | EP-15 | não se aplica | Fase 5 | Fase 3 | Fase 5 |
| RF-400 | Bloqueio por variável de ambiente | MVP | RN-651, RN-664 | EP-19 | PA-09 | Fase 5 | TELA-238 | Fase 5 |
| RF-401 | Ativar e desativar o modo demonstração | MVP | RN-650, RN-651, RN-652 | EP-19 | PA-09 | Fase 5 | TELA-238 | Fase 5 |
| RF-402 | Carregar lote de dados fictícios | MVP | RN-652, RN-653, RN-654, RN-655, RN-656, RN-657 | EP-19 | PA-09 | Fase 5 | TELA-238 | Fase 5 |
| RF-403 | Remover lote completo | MVP | RN-004, RN-016, RN-661, RN-662 | EP-19 | PA-09 | Fase 5 | TELA-238 | Fase 5 |
| RF-404 | Marcação visual de dados fictícios | MVP | RN-660 | EP-19 | PA-09 | spec 0025 (parcial) | TELA-036 | CT da spec 0025 |
| RF-405 | Instalação dedicada com reset agendado | MVP | RN-655, RN-663 | EP-19 | PA-09 | Fase 5 | Fase 3 | Fase 5 |
| RF-406 | Cenários do lote | MVP | RN-654 | EP-19 | PA-09 | Fase 5 | Fase 3 | Fase 5 |
| RF-407 | Nenhuma saída externa real com dados fictícios | MVP | RN-658 | EP-19 | PA-09 | Fase 5 | TELA-246 | Fase 5 |
| RF-408 | Contas de demonstração por persona | MVP | RN-657 | EP-19 | não se aplica | Fase 5 | TELA-238 | Fase 5 |
| RF-420 | Busca global | MVP | RN-760, RN-764 | EP-18 | não se aplica | spec 0029 | TELA-113 | CT da spec 0029 |
| RF-421 | Busca respeita permissões e notas privadas | MVP | RN-031, RN-359, RN-761, RN-762 | EP-18 | não se aplica | spec 0029 | TELA-113 | CT da spec 0029 |
| RF-422 | Ir direto pelo número | MVP | RN-762, RN-763 | EP-18 | não se aplica | spec 0029 | TELA-113 | CT da spec 0029 |
| RF-423 | Perfil da pessoa | MVP | RN-610, RN-769 | EP-18 | não se aplica | spec 0030 | TELA-024 | CT da spec 0030 |
| RF-424 | Escolha da página inicial | MVP | RN-040, RN-041, RN-765 | EP-18 | não se aplica | spec 0030 | TELA-023, TELA-025 | CT da spec 0030 |
| RF-425 | Densidade da interface | MVP | RN-767 | EP-18 | não se aplica | spec 0030 | TELA-025 | CT da spec 0030 |
| RF-426 | Tema claro, escuro e do sistema | MVP | RN-766 | EP-18 | não se aplica | spec 0030 | TELA-025 | CT da spec 0030 |
| RF-427 | Preferências de notificação | MVP | RN-452, RN-453, RN-770 | EP-18 | não se aplica | spec 0030 | TELA-025 | CT da spec 0030 |
| RF-428 | Exportar meus dados | MVP | RN-611, RN-753, RN-771 | EP-18 | não se aplica | spec 0008 (parcial), spec 0030 | TELA-041 | CT da spec 0008, CT da spec 0030 |
| RF-429 | Sessões e segurança da conta | MVP | RN-504, RN-510 | EP-18 | não se aplica | spec 0003 (parcial), spec 0030 | TELA-026 | CT da spec 0003, CT da spec 0030 |
| RF-430 | Fuso e formato pessoais | MVP | RN-014, RN-768 | EP-18 | não se aplica | spec 0030 | TELA-025 | CT da spec 0030 |
| RF-431 | Atalhos de teclado | Fase 2 | RN-773 | EP-18 | não se aplica | spec 0024, spec 0029, spec 0030 | TELA-112, TELA-113 | CT da spec 0024, CT da spec 0029, CT da spec 0030 |
