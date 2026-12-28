# Spec: Resto das telas do incidente para o atendente

| | |
| --- | --- |
| **Spec** | `0024-resto-das-telas-do-incidente` |
| **Status** | levas A1 e A2: G1 aprovado com condições na segunda passada (b6c5789; seção 16); A1 em implementação. Leva B: emenda escrita (seção 17), aguarda o G1. Leva C: recorte, exige emenda própria |
| **Autor** | squad da Fase 5 (analista de produto e arquiteto) |
| **Data** | 2026-12-22 |
| **Versão alvo** | 0.26.0 (leva A1) e 0.30.0 (leva A2) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | spec 0023 **implementada** (0.23.0, `5666b00`: `sessaoDoAtendimento`, TELA-106, `ler_registro_do_atendimento`, `ler_atividade_do_registro`, `assumir_registro`, `classificar_registro`). Divergências com o código real na seção 16.4. Também usa as specs 0004, 0005, 0009, 0010 e 0025 |

Identificadores reservados a esta spec: requisitos **RF-IN**, casos **CT-IN**; levas A1 e A2: premissas P-500 a P-519, pendências PEND-500 a PEND-519, Provas 170 a 189 e, na A2, 280 a 283, mais 284 a 298 da emenda do G1 e a 299 (lista fechada da C17), migrações a partir de 20261229100000; leva B (seção 17): P-580 a P-589, PEND-580 a PEND-589, Provas 250 a 269, 328 a 338, migrações a partir de 20270104100000, ensaio `qa/banco/incidente-registro.sql` (`AIB`, prefixo `c2a00000`); leva C: faixas próprias a definir, migrações a partir de 20270105100000; ensaio `qa/banco/incidente-atendimento.sql` (verificações `AIN`, prefixo de UUID `c2700000`). A seção 15 da 0023 propõe o prefixo RF-M para esta spec; fica substituído por RF-IN.

---

## 1. Objetivo

Fechar o que a 0023 deixou fora das telas do incidente para quem atende: o atendente precisa conseguir tratar um incidente do começo ao fim sem sair do app, com notas legíveis, vínculos, duplicados, linha do tempo completa, histórico de campos, resolução, reabertura e fechamento, e as ações de prioridade, escalonamento, gravidade, registro e nota.

### 1.1. Levas

Não cabe numa entrega (teto da 0023: três a quatro dias por leva). Cada entrega tem portão, versão e revisão próprios:

| Leva | Conteúdo | Telas | Estimativa |
| --- | --- | --- | --- |
| **A1, guardas e ciclo** | Guardas do incidente no banco (RF-IN40 a 47), vínculos (criar e desfazer), duplicado, fechamento automático, reabertura | TELA-106 (aba Vínculos e ações) | 4 dias |
| **A2, o que se lê e escreve** | Notas com formatação, editar e excluir nota, linha do tempo completa, aba Histórico, ITASK | TELA-106 (Atividade e Histórico), TELA-109 (só ITASK), TELA-124 (edição e exclusão) | 3,5 dias |
| **B, registro e exceções** | Registrar incidente com mudança recente, confirmar assumir, ajustar prioridade, escalar, incidente grave | TELA-112, 115, 119, 120, 125 | 4 dias |
| **C, comunicação** | Menção, filhos, pessoas em cópia, erro conhecido sugerido, criar problema, aba Aprovações | TELA-124 (menção e pai), 131, 122 (só a entrada no detalhe), TELA-106 (Aprovações) | 4 dias |

A1 vem primeiro: fecha brechas que existem hoje, com ou sem tela. A2 vem logo depois, porque a guarda de ITASK aberta trava a resolução enquanto não há tela que conclua a ITASK criada na 0023. Os dias são de trabalho do squad, na unidade da 0023, com ensaio, provas, e2e e documentação, sem as rodadas de correção das revisões.

**Só A1 e A2 estão especificadas para o G1** (contratos na seção 6.3). B e C estão em nível de recorte: cada uma exige emenda própria, com contratos, casos e provas, antes do seu G1. Os dias delas são ordem de grandeza.

---

## 2. O que já existe (conferido nas migrações deste ramo)

| Peça | Situação |
| --- | --- |
| `public.vinculos_tarefas` e `privado.conferir_vinculo` | Tipos, combinações e ciclo direto de dois registros. Há grant de `insert`; **não há** grant nem política de `delete`. `causado_por` com CHG não confere o estado da mudança (RN-023). A conferência de ciclo roda sem trava |
| Grafo de estados | `privado.conferir_transicao` confere só se a aresta existe. `novo`, `em_atendimento` e `em_espera` para `fechado` são arestas do grafo; a guarda `duplicado_de_aberto` mora só em `lib/dominio/registros/maquina.ts` |
| Grants de `update` | `tarefas` (estado, prioridade, impacto, urgência, grupo, responsável e outros) e `incidentes` (`incidente_grave`, código e notas de resolução, `confirmacao_prazo_em`) são graváveis por quem atende o registro, direto pela Data API. `prioridade` e `impacto` não têm grant de `select` para a sessão |
| Notas | `notas_publicas` e `notas_privadas` com `editada_em`, `excluida_em`, `oculta_em`; `versoes_notas_privadas` por gatilho; a trilha guarda o corpo da nota pública e omite o da privada. Grant só de `insert (tarefa_id, corpo)`. As funções `editar_nota`, `excluir_nota` e `ocultar_nota` citadas em comentário da migração de políticas **não existem** |
| Formatação | `lib/dominio/conhecimento/markdown.ts` (`renderizarMarkdown`, tipo `HtmlSeguro`, escape completo). As notas são texto puro no console, no portal (TELA-037), na API e na exportação |
| E-mail e Teams | As variáveis dos modelos (`VARIAVEIS_DO_MODELO`) **não** levam o corpo de nota nenhuma |
| Resolução e reabertura | `resolver_incidente`, `mudar_estado_registro`, `responder_solucao_incidente` (portal). `confirmacao_prazo_em` é gravado em **dias corridos**, e **não há** job que feche o resolvido sem resposta (RN-170) |
| Eventos | `eventos_atividade.tipo_evento` é lista fechada por `check`; não há tipo de escalonamento nem de gravidade |
| Vínculo com problema | `registrar_problema` (spec 0009) já parte de 1 a 50 incidentes; falta a tela |
| Anexos | Tabela, RLS e bucket existem; o antivírus (ADR 0022, L-002) não |

### 2.1. Brechas do caminho direto, reproduzidas

Reproduzidas em 2026-12-22 num Postgres 16 local com os stubs, todas as migrações deste ramo, os `helpers` e as fixtures de `qa/banco/bateria.sql`: agente do grupo do INC0000001, sem o papel de coordenador, como `authenticated`. Gatilhos, papéis e Data API de um projeto hospedado ficam a verificar.

| Ataque | Resultado |
| --- | --- |
| Fechar INC `novo` sem vínculo de duplicado (`update` direto e `mudar_estado_registro`) | passa, sem código |
| Trocar `prioridade` para P1, sem motivo | passa; `prioridade_ajustada` continua falso. O primeiro ensaio deu 42501 só pelo `returning` de coluna sem `select` |
| Marcar `incidente_grave` | passa |
| Resolver sem código nem solução, com ITASK aberta (`update` direto e `mudar_estado_registro`) | passa |
| Agente fechar um `resolvido` sem a confirmação do solicitante | passa |
| Regravar código, solução e `confirmacao_prazo_em` no passado | passa (com o fechamento automático, fecharia na hora) |
| Inserir INC já P1 e grave | passa |
| Trocar impacto e urgência sem recalcular a prioridade | passa (P4 com impacto e urgência altos) |
| Reabrir sem nota; cancelar sem motivo | passa (ficam na PEND-503) |
| Controles: solicitante sem papel alterando o INC; transição fora do grafo | recusados |

---

## 3. Fora de escopo

| Item | Onde fica |
| --- | --- |
| **Anexos** em nota e no incidente (RF-185), imagem colada (RN-369) | Espera o antivírus: PEND-500 |
| Ações em lote na fila (TELA-101) e "Salvar visão" (itens 8 da seção 15 da 0023): são da fila, não do incidente | PEND-501, próxima spec da fila |
| SCTASK, PTASK e CTASK no detalhe da tarefa; telas de RITM, problema, mudança | Specs próprias; TELA-105, 107, 108, 116, 117, 118 |
| Kanban, calendário, feed, aprovações (TELA-102 a 104, 110, 111, 113, 114), base interna (126 a 130) | Specs próprias |
| Ocultar nota (moderação pelo administrador), ver a versão anterior de uma nota | PEND-502 |
| Respostas prontas (RF-192, fase 2); aviso de indisponibilidade no portal (RF-016, PEND-122); tempo real (RF-189, a verificar num projeto) | Como estão |
| Guardas de estado que sobram: reabrir sem nota, cancelar sem motivo, e as de RITM, problema e mudança (inclusive prioridade fora do incidente) | PEND-503 |

---

## 4. Requisitos funcionais

Toda ação é Server Action que começa por `exigirPapel` (`agente`, `coordenador`, `gestor_de_mudancas`), valida a entrada com Zod e chama caso de uso em `lib/casos-de-uso/atendimento/` e RPC em `lib/dados/`. A autorização de verdade é do banco.

### 4.1. Levas A1 e A2

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN01 | A aba Vínculos agrupa por relação (incidentes, causa, problema, mudança, duplicado, pai e filhos), com número, título, relação e estado, e a contagem no rótulo. Vínculo cuja outra ponta a pessoa não lê **não aparece** (decisão 2) | TELA-106, RF-088, RN-026 |
| RF-IN02 | "Vincular registro": diálogo com número, tipo de relação (só as que RN-020 permite para o par) e confirmação. Tipos: `relacionado` (qualquer), `pai_filho` (este é o pai ou o filho), `causado_por` com CHG em `em_implementacao`, `em_revisao` ou `fechada` (RN-023, conferido no banco) ou com PRB (um só, RN-021). `resolve` não se cria a partir do incidente | RN-020 a 027 |
| RF-IN03 | O gatilho `trg_vinculos_mudanca_causadora` (spec 0009) já grava a nota privada na CHG (em implementação, sugere a reversão). Falta o aviso no app ao responsável da CHG e ao gestor de mudanças, só com os dois números, nunca título | RN-023 |
| RF-IN04 | "Desfazer vínculo" em `relacionado`, `pai_filho`, `causado_por` e `duplicado_de` (este só enquanto a origem está aberta), por quem atende a origem, com confirmação. `resolve` não se mexe daqui, e o último `causado_por` para PRB de um INC grave já `resolvido` ou `fechado` não se desfaz. Desfazer não apaga as notas e avisos que o vínculo gerou; fica na trilha e gera evento | Heurísticas H3 |
| RF-IN05 | "Marcar como duplicado": número do original (mesmo tipo, não terminal), resumo do que acontece e confirmação. Numa transação: vínculo `duplicado_de`, estado `fechado` com código `duplicado`, ITASK abertas canceladas com motivo "duplicada de INC...", nota pública no duplicado ("Seu registro foi unificado ao INC..., que já trata o mesmo assunto.") e nota privada no original. Só em `novo`, `em_atendimento` ou `em_espera` | RN-024, RF-088 |
| RF-IN06 | Quando o original é resolvido, recebem a nota pública com a solução só os duplicados que **fecharam** como duplicado (código `duplicado`), sem mudar de estado, também quando o resolvedor não lê o duplicado. Original sem texto de solução (alerta normalizado) ou sensível manda só o aviso fixo de que o assunto foi resolvido. O solicitante do duplicado **não** ganha leitura do original nem é posto em cópia dele (decisão 3) | RN-024 |
| RF-IN07 | O banco recusa o fechamento de um incidente aberto sem vínculo `duplicado_de`, por qualquer caminho, e preenche o código `duplicado` | brecha da seção 2 |
| RF-IN08 | Ao passar a `resolvido`, por qualquer caminho, o **banco** grava `confirmacao_prazo_em` (parâmetro `incidente_dias_confirmacao`, em **dias úteis** do calendário do grupo) e `resolvido_por_id`; o que a sessão mandar nesses campos é descartado. Vencido o prazo sem resposta, o incidente fecha por etapa do tique | RN-170 |
| RF-IN09 | Reabertura de `resolvido` pelo atendente (diálogo da 0023, motivo obrigatório em nota privada). A reabertura, por qualquer caminho, limpa prazo, código, solução e autor (a trilha guarda o que havia). Na segunda reabertura o coordenador do grupo é avisado no app e o cabeçalho mostra o selo **Reincidente**. `fechado` nunca reabre | RN-163, RN-166, RN-167, RN-171 |
| RF-IN10 | Linha do tempo completa: notas, estado, prioridade, grupo, responsável, vínculo criado e desfeito, aprovações, SLA, e as **notas privadas das ITASK** com o número da tarefa, com o filtro "Mostrar notas das tarefas". Paginada por cursor, como na 0023 | RF-183, RN-366, PEND-384 (da 0023) |
| RF-IN11 | Aba **Histórico**: mudanças de campos e de estado, quem, quando, de e para, com nomes no lugar de ids, sem IP, canal nem correlação, e **sem corpo de nota**. Só para quem lê o interno do registro | RN-003, RN-004 |
| RF-IN12 | Nota com formatação: negrito, itálico, lista, link e código, e **mais nada**: título, imagem, tabela e citação não são interpretados pelo parser do perfil `nota` (saem como texto). Barra de botões e atalhos, área de texto comum com o Markdown visível e botão "Visualizar". Até 20.000 caracteres. A resposta do solicitante continua texto puro, e o banco recusa `markdown_nota` de quem não atende | RN-369, RF-180 |
| RF-IN13 | A nota grava o **texto** e o formato (`texto` ou `markdown_nota`). O HTML só nasce na leitura, por `renderizarMarkdown` com o perfil `nota` (decisão 4). Nota antiga, de e-mail, de integração e de sistema é `texto` e sai como hoje, com quebras de linha | RN-369 |
| RF-IN14 | Portal (TELA-037) mostra a resposta formatada pelo mesmo componente e tipo `HtmlSeguro` (o perfil `nota` não tem imagem). API, webhook e exportação LGPD devolvem o texto cru, como hoje | RF-182, spec 0025 |
| RF-IN15 | O autor edita ou exclui a própria nota em até 15 minutos, em registro não terminal. A nota "Solução: ..." do incidente não se edita nem se exclui (corrige-se com nota nova), e a nota do solicitante só o próprio solicitante edita, nunca o agente. Nota editada mostra "editada às HH:MM"; excluída mostra "Nota excluída por Nome às HH:MM" no atendimento e some do portal. Nota de sistema, de e-mail ou de integração não se edita. Exclusão é lógica | RN-364, RN-370, RN-371, RF-191 |
| RF-IN16 | Detalhe da tarefa de incidente: cartão do pai (número, título, estado), campos, nota privada (só privada, RN-368, com o atalho "Responder ao solicitante no INC..."), assumir, mover de estado e concluir com as notas. Sem isto a ITASK criada na 0023 não se conclui e trava a resolução do incidente | TELA-109, RF-162, RN-160 |

RF-IN01 a 09 são da A1; RF-IN10 a 16, da A2.

Guardas do incidente (A1). "Sessão" é a gravação com `current_user = 'authenticated'` (também pela Data API). O dono, os jobs, o papel de integração e as funções `security definer` não são a sessão (seção 6.3 diz o que vale para cada um).

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN40 | INC só chega a `resolvido` pela sessão com código ativo do incidente que não seja de sistema, solução de 20 a 5.000 caracteres, grupo, categoria, nenhuma ITASK aberta e, no grave, o problema vinculado. O alerta normalizado (origem de integração) exige só o código | RF-085, RN-162 |
| RF-IN41 | Prioridade do INC é a da matriz (impacto e urgência); só se confere quando um dos três muda de valor. Prioridade elevada pelo SLA, pela correlação ou pelo dono vira **piso**: a sessão não baixa dele, só o coordenador do grupo (ou administrador), para o valor da matriz. A exceção com motivo chega na leva B | RF-221, RN-300, RN-302 |
| RF-IN42 | `incidente_grave` só muda, ou nasce verdadeiro, por coordenador do grupo do registro | RF-087 |
| RF-IN43 | `resolvido` para `fechado` pela sessão só pelo próprio solicitante; o resto é do fechamento automático | workflows, RN-170 |
| RF-IN44 | INC não nasce com código, solução, autor ou prazo. Em INC `resolvido`, `fechado` ou `cancelado` a sessão não muda código nem solução e não grava código de sistema. Prazo e autor são do banco (RF-IN08) | RN-170, RN-171 |
| RF-IN45 | Fechamento de INC aberto só como duplicado (é a RF-IN07) | RN-024 |
| RF-IN46 | INC `resolvido` ou `fechado` não perde grupo nem categoria pela sessão | RF-085 |
| RF-IN48 | Cancelar INC que já foi reaberto (e portanto já tinha sido resolvido) só o coordenador do grupo ou o administrador, com trilha | decisão do orquestrador, 2026-12-22 |
| RF-IN47 | Um INC tem no máximo um `duplicado_de`, sem cadeia; só registro aberto vira duplicado; quem já foi reaberto só o coordenador fecha como duplicado, com trilha | RN-024, decisão C8 |

### 4.2. Leva B: registro e exceções

Contratos, casos e provas na seção 17, que prevalece onde ajusta o texto desta tabela (janela da RF-IN21, atalho e diálogo da RF-IN20, coordenador na RF-IN25).

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN20 | "Registrar incidente" (botão e atalho N): solicitante por busca de pessoas do atendente, canal (`telefone`, `email`, `chat`, `presencial`, `agente`), serviço, categoria, título, descrição, impacto, urgência, grupo sugerido pelo serviço, prévia de prioridade e de prazos. RPC nova numa transação, com `causado_por` opcional. Atalho só fora de campo e desligável (RN-773) | RF-083, TELA-112, PEND-091, PEND-120 |
| RF-IN21 | "Mudança recente neste serviço": ao escolher o serviço, as CHG em implementação, em revisão ou fechadas há até 48 horas **que a pessoa já pode ler** (decidido na 0023; prazo e estados em 17.3, D-B1), com "Marcar como causa". Nada é marcado sem clique. Se o vínculo falhar, o incidente é registrado mesmo assim e a tela diz | RF-141, TELA-125 |
| RF-IN22 | `/incidentes/[numero]/assumir`: o GET só lê e mostra; o POST chama `assumir_registro`. Se há outro responsável, pede confirmação e avisa o responsável anterior | RF-384, RN-010, SD-062, TELA-115 |
| RF-IN23 | Ajustar prioridade: só o coordenador do grupo (RF-221), motivo de 10 a 500, mostra calculada e escolhida, recalcula o SLA (RF-230), evento `prioridade_alterada` e "P1, ajustada por Nome" com "Voltar à calculada". O banco recusa a prioridade diferente da matriz para quem não pode, por qualquer caminho. Impacto e urgência passam a ser editáveis, com recálculo | RF-221, RN-302, TELA-119 |
| RF-IN24 | Escalar: **funcional** (outro grupo, nível N2 ou N3, motivo, muda o grupo) ou **hierárquico** (avisa coordenador e gestor, não muda o grupo). Selo "Escalado", mensagem com quem será avisado, registro separado da reatribuição | RF-233, TELA-120 |
| RF-IN25 | Declarar e retirar incidente grave: Grave é só o declarado pelo coordenador, em P1 ou P2, com motivo (D-B12 mudada depois do G1; vale a seção 17). Avisa coordenadores do grupo e dos grupos do serviço e administradores; o coordenador vira responsável se não houver. Resolver um grave exige PRB vinculado ou justificativa de 20 caracteres do coordenador. O banco recusa a troca de `incidente_grave` por quem não pode. Lembrete a cada 30 minutos fica fora (PEND-504) | RF-087, RN-175 a 179 |

### 4.3. Leva C: comunicação

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN30 | `@` lista pessoas; em nota privada, só quem lê o interno do registro, os demais desabilitados com o motivo. A menção é gravada à parte (nome no texto, id em `mencoes_nota`), avisa no app e **não dá acesso**. Trecho de nota privada só no app | RF-184, TELA-124 |
| RF-IN31 | No pai, "Enviar também aos N incidentes filhos" copia a resposta como nota pública em cada filho aberto. Resolver o pai resolve os filhos abertos com a mesma solução (até 100 por vez; acima disso a tela recusa e orienta), também quando o resolvedor não lê o filho, com o evento dizendo a origem | RF-089, RN-025 |
| RF-IN32 | Adicionar e retirar pessoa em cópia (até 10), por quem atende. Registro sensível recusa | RF-190, RN-036 |
| RF-IN33 | Faixa de erro conhecido do serviço (TELA-131): "Ver e vincular" chama `vincular_artigo`; enviar o contorno como resposta é um passo separado, com o texto no editor para a pessoa revisar, só se o artigo for legível pelo solicitante | RF-091, RF-284, RN-728 |
| RF-IN34 | "Criar problema" no detalhe do incidente: chama `registrar_problema` com este INC e leva ao número criado (tela do problema ainda "em construção") | RF-090, TELA-122 |
| RF-IN35 | Aba Aprovações: lista somente leitura das aprovações do registro; vazia na maior parte dos incidentes | TELA-106 |

---

## 5. Requisitos não funcionais e acessibilidade

- CSP com nonce: nada de `style`, script inline, `next/image` ou `next/font`. Nenhum `dangerouslySetInnerHTML` fora de um componente único que recebe `HtmlSeguro`; no atendimento, o mesmo teste de fonte do portal (CT-O07) passa a cobrir `app/(atendimento)/` e `components/atendimento/`.
- Listas paginadas por cursor, limite de 50; diálogo do grave e do duplicado dizem o número exato de registros afetados.
- Texto digitado nunca se perde na recusa (`onSubmit` com `preventDefault`); conflito de versão mostra a faixa "o registro mudou, atualize" e mantém o texto.
- Diálogos fora do formulário da página, foco no primeiro campo, `Esc` fecha, foco volta a quem abriu. Barra de formatação com botões nomeados e alvo de 44 px abaixo de 768 px. Abas por teclado. Selos com texto, nunca só cor. Sem achado axe sério nos estados novos, claro e escuro, 360 e 1280 px.
- Módulos de `lib/dominio/atendimento/` que a tela importa não importam Zod.

---

## 6. Modelo de dados

### 6.1. Regras gerais

Funções `security invoker` sempre que a RLS e os grants bastam (ADR 0025); `security definer` só onde o efeito alcança linha que quem age não lê ou não pode gravar, e então com a guarda **escrita no começo**, `set search_path = ''`, `revoke execute ... from public, anon` (e `service_role`), forma de resposta fixa em `jsonb`, lida por esquema Zod estrito. Toda recusa usa o mesmo `42501` ou `null`, sem dizer se o registro existe. Guarda de sessão: perfil ativo, MFA, lote de demonstração.

Toda função `security definer` de `privado` que ganhar `grant` a `authenticated` entra nas listas fechadas PRV12d ou PRV12e no mesmo commit, com o motivo. A leva não recria função que uma prova anterior sabota (conferir `qa/banco/provar-regressao.sh` antes de escrever cada migração); guarda nova sobre tabela antiga vira **gatilho novo**, não cópia de função.

Resposta nova nunca é chave nova em leitura existente (R10): leitura nova. Valor novo em `tipo_evento` só com a prova de que o código da versão anterior o tolera (o `ler_atividade_do_registro` da 0023, o `andamento` por texto fixo da 0025, `reservar_eventos`, o catálogo de webhooks); o que não for provado vira coluna em `dados` de um tipo existente.

### 6.2. Migrações

| Migração | Leva | Conteúdo |
| --- | --- | --- |
| `20261229100000_proteger_vinculos_e_duplicado` | A1 | `privado.guardar_vinculo`, `guardar_duplicado`, `efeitos_do_duplicado` |
| `20261229100100_guardar_estado_e_campos_do_incidente` | A1 | Coluna `tarefas.piso_de_prioridade` (sem grant de coluna à sessão) e o preenchimento das linhas já elevadas; guardas das RF-IN40 a 46; carimbo de prazo e autor; `privado.motivo_incidente_pendente` passa a cobrir grupo |
| `20261229100200_criar_rpcs_de_vinculo` | A1 | `marcar_duplicado`, `desfazer_vinculo`, `ler_vinculos_do_registro`, aviso no app da CHG causadora |
| `20261229100300_propagar_solucao_aos_duplicados` | A1 | Constraint trigger adiado em `tarefas` |
| `20261229100400_fechar_incidentes_sem_resposta` | A1 | `privado.fechar_incidentes_confirmados`; aviso na segunda reabertura |
| `20261229100500_adicionar_formato_de_nota` | A2 | Coluna `formato text not null default 'texto' check (formato in ('texto','markdown_nota'))` nas duas tabelas de nota; grant de `insert (formato)`; política restritiva nova em `notas_publicas`, `for insert to authenticated` (`formato = 'texto'` ou quem atende); `adicionar_nota_formatada`, `editar_nota`, `excluir_nota` |
| `20261229100600_criar_leituras_do_incidente` | A2 | `ler_linha_do_tempo` (a da 0023 fica), `ler_historico_do_registro`, `ler_tarefa_de_incidente`, `formatos_das_notas_do_incidente` |
| `20270104100000` a `100500` | B | Seis migrações (seção 17.3) |
| `20270105100000` em diante | C | `mencoes_nota` (RLS e restritivas `_mfa` e `_demo_isolado` no mesmo arquivo), copiados, filhos, erro conhecido |

### 6.3. Contratos das levas A1 e A2

Comum a todas: `set search_path = ''`; `revoke execute ... from public, anon` (as `definer` também `service_role`); `grant execute ... to authenticated`. Guarda de sessão, na primeira instrução das `definer`: `auth.uid()` não nulo, `privado.usuario_ativo()`, `privado.mfa_satisfeito()`, senão `42501`; lote por `privado.perfil_demo_isolado()` e `privado.tarefa_do_lote`. Erros: `P0002` (não existe ou a pessoa não alcança, sem distinguir), `40001` (versão), `22023` (entrada), `23514` (estado). `p_id_correlacao` por `privado.marcar_correlacao`. Cada linha que uma prova troca fica sozinha numa linha e não se repete no cabeçalho.

Prototipadas num Postgres 16 local, fora do repositório (seção 16). As funções abaixo são `security definer`, `search_path = ''`, sem grant a ninguém. A condição de "é sessão" fica na cláusula `when (current_user = 'authenticated' ...)` do gatilho, que o Postgres avalia no papel de quem roda o comando; dentro da função ela diria o dono. O gatilho do vínculo é só de inclusão porque a sessão não tem `update` nem `delete` em `vinculos_tarefas` (grant conferido: só `insert (origem_id, destino_id, tipo)`, `20261205120900`); um grant de `update` futuro exige cobrir `update`. Por isso toda função `security definer` que grava nessas tabelas fica fora das guardas (lista no fim).

| Guarda | Gatilho | O que faz | Sem sessão | Origem de integração |
| --- | --- | --- | --- | --- |
| `guardar_vinculo` | **`after insert`** em `vinculos_tarefas` (sessão), depois do `with check` da RLS (C16) | `for no key update` nas duas pontas em ordem de id (`duplicado_de`, `pai_filho`); `causado_por` para CHG só em `em_implementacao`, `em_revisao`, `fechada`; `duplicado_de`: origem não terminal nem `resolvido`, um só original e sem cadeia, sem contar a própria linha. `23514` | dono não passa | não passa |
| `guardar_duplicado` | `after update of estado` (sessão), INC aberto para `fechado` | sem vínculo: `23514`; original travado e não terminal; `old.reaberturas > 0` exige `privado.coordena_grupo(old.grupo_atribuido_id)`: `42501` | dono não passa | não passa |
| `efeitos_do_duplicado` | `after update of estado`, qualquer papel | trava o original **antes** de ler o estado dele; código `duplicado`; cancela ITASK; nota pública no duplicado e privada no original; original já `resolvido` manda a solução | vale | vale |
| `guardar_resolucao` | **constraint trigger adiado** `after update` (sessão), passagem a `resolvido` | código ativo do incidente e não de sistema, solução 20 a 5.000, grupo, **categoria (obrigatória no banco)**, nenhuma ITASK aberta, grave com `causado_por` para PRB. `23514` | não vale | não vale |
| `guardar_resolucao_da_origem` | adiado, qualquer papel | com `privado.origem_atual()` não nulo, `resolvido` sem código: `23514` | não vale | exige só o código |
| `guardar_prioridade` | `before insert or update of prioridade, impacto, urgencia` (sessão) | na inclusão, quem atende grava a matriz (quem não atende é barrado pela RLS, com o mesmo SQLSTATE de hoje); na alteração, compara só se um dos três muda (`is distinct from`): permitida = `least(matriz, coalesce(old.piso_de_prioridade, matriz))`; fora dela só o coordenador ou o administrador, para a matriz, e o piso é apagado | não vale | não vale |
| `marcar_piso_de_prioridade` | `before insert or update of prioridade`, `current_user <> 'authenticated'` | prioridade que sobe (ou nasce acima da matriz) grava o piso | vale: SLA, correlação, dono | vale |
| `guardar_cancelamento` | `after update of estado` (sessão), INC para `cancelado` com `old.reaberturas > 0` | só `privado.coordena_grupo(old.grupo_atribuido_id)` ou administrador: `42501` | não vale | não vale |
| `guardar_resolvido` | `before update of grupo_atribuido_id, categoria_id` (sessão), INC `resolvido` ou `fechado` | grupo ou categoria passando a nulo: `23514` | não vale | não vale |
| `guardar_confirmacao` | `after update of estado` (sessão), `resolvido` para `fechado` | só `auth.uid() = solicitante_id`: `42501` | não vale | não vale |
| `guardar_incidente` | `before insert or update` em `incidentes` (sessão) | inclusão com código, solução, autor ou prazo: `23514`; inclusão ou mudança de `incidente_grave` só pelo coordenador: `42501`; prazo e autor enviados são **descartados**; código ou solução não mudam com a tarefa `resolvido`, `fechado` ou `cancelado`; código de sistema: `22023` | não vale | não vale |
| `carimbar_resolucao` | `after update of estado`, qualquer papel | em `resolvido`: prazo = o primeiro dia em que `privado.dias_uteis_entre(calendário do grupo, agora, dia)` alcança o parâmetro, e autor = `auth.uid()` (nulo sem sessão); de `resolvido` para `em_atendimento`: limpa prazo, código, solução e autor | vale | vale |

`resolver_incidente` (invoker) grava código, solução e autor ainda em `em_atendimento` e só depois o estado; nenhuma guarda recusa essa escrita, e o carimbo sobrescreve prazo e autor. `privado.motivo_incidente_pendente` passa a devolver `falhou` (motivo que já existe) para INC sem grupo, para `resolver_problema` marcar o INC como pendente e resolver os outros, em vez de a constraint adiada derrubar a chamada inteira.

Quem lê `codigo_resolucao` (procurado por `grep` na árvore de `33e964f`): a leitura do webhook de saída (`20261214100200`), a leitura do atendimento da 0023 (`20261226200000`, campo anulável no esquema) e a leitura do solicitante da 0025 (`20261227100300`), que passam a ver nulo depois da reabertura; a anonimização apaga notas, autor e chave, não o código. A trilha guarda o valor anterior.

**Trilha de C5 e C8:** a linha genérica da auditoria de `tarefas` (ator, antes e depois, com `piso_de_prioridade`) e, no C8, o vínculo `duplicado_de`; não há evento próprio.

**Funções `security definer` que a sessão executa e gravam em `tarefas`, `incidentes` ou `vinculos_tarefas`** (consulta a `pg_proc` no protótipo): `cancelar_meu_incidente`, `cancelar_meu_item`, `cancelar_minha_requisicao`, `informar_nao_atendido`, `relatar_problema`, `responder_solucao_incidente`, `reverter_mudanca`, `submeter_carrinho`, `privado.cancelar_filhas_abertas` e a nova `desfazer_vinculo`. Método e limite: a consulta acha só `insert`, `update` ou `delete` escrito no corpo da própria função; uma RPC que grave por um auxiliar de `privado` que a sessão não executa não aparece, e isso fica a verificar na implementação (fecho transitivo ou leitura). Nos corpos listados, a busca por escrita de `prioridade`, `incidente_grave` e estado `resolvido` ou `fechado` só achou o `fechado` de `responder_solucao_incidente`, que é do próprio solicitante. Função `definer` nova que grave nessas tabelas é revista contra esta tabela.

Cada ataque da seção 2.1 e da revisão do G1 vira verificação `AIN` pelo `update` ou `insert` direto como `authenticated`, sem `returning` de coluna sem `select` (mascararia a falta da guarda), com o caminho legítimo ao lado.

**`public.marcar_duplicado(p_tarefa_id bigint, p_versao integer, p_original_numero text, p_id_correlacao uuid) returns jsonb`**, `security invoker` (a RLS decide). Ordem: origem INC sob `pode_atender_tarefa` (`P0002`); versão (`40001`); estado aberto (`23514`); original lido por número sob a RLS, INC, outro registro, mesmo lote (`P0002`); insert do vínculo (o gatilho trava); relê o original e o exige não terminal (`23514`); `update` do estado. Forma: `{ "id", "numero", "estado", "versao", "original": { "numero" }, "tarefas_canceladas" }`.

**`public.desfazer_vinculo(p_vinculo_id bigint, p_id_correlacao uuid)`**, `security definer` (não há grant de `delete`). Ordem: `auth.uid()`, `usuario_ativo()` e `mfa_satisfeito()`, senão `42501`; vínculo existe, `privado.pode_atender_tarefa(origem_id)` (linha da Prova 172), destino sob `privado.pode_ver_tarefa` e, para o perfil de demonstração isolado, origem do lote (ver a Prova 295), senão `P0002`; trava as duas tarefas; tipo em `relacionado`, `pai_filho`, `causado_por`, `duplicado_de` (este só com a origem aberta, Prova 173); o último `causado_por` para PRB de INC grave `resolvido` ou `fechado` não sai (Prova 293), senão `23514`; `delete` e evento interno `vinculo` com `dados.acao = 'desfeito'`. Forma: `{ "id", "tipo" }`.

**`public.ler_vinculos_do_registro(p_tarefa_id bigint)`**, `stable`, `security invoker`. Exige papel de atendimento e `pode_ler_interno`; a RLS esconde a ponta ilegível. Forma: `{ "vinculos": [{ "id", "tipo", "sentido", "numero", "titulo", "tipo_registro", "estado", "pode_desfazer" }] }`, até 200.

**Propagação da solução** (constraint trigger adiado, definer: o resolvedor pode não ler o duplicado). INC que termina a transação em `resolvido` ou `fechado`: cada origem de `duplicado_de` (até 100) que esteja `fechado` com código `duplicado` recebe uma nota pública de `origem = 'sistema'`. O texto é `Solução: ` mais as notas do original só quando ele não é sensível e elas não são vazias; senão, o aviso fixo de que o assunto foi resolvido (linha da Prova 182). Não devolve nada. Vínculo de origem ainda aberta não recebe nada (Prova 290).

**`public.adicionar_nota_formatada(p_tarefa_id bigint, p_corpo text, p_privada boolean, p_id_correlacao uuid)`**, `security invoker`: as regras de `adicionar_nota` (pública recusada em registro terminal) mais `formato = 'markdown_nota'` e `eh_atendente`. A Data API grava `markdown_nota` direto, então quem segura é a política restritiva `for insert to authenticated` e o parser. Forma: a de `adicionar_nota`.

**Perfil `nota` do renderizador** (`renderizarMarkdown`, hoje sem ele): lista fechada **no parser**, só negrito, itálico, lista, link e código; o que for título, imagem, tabela ou citação não é reconhecido e sai como texto escapado. Código dentro do texto de um link se resolve (hoje sai `0`). Orçamentos, com teste de tempo e tamanho nas entradas hostis de 20.000 caracteres da revisão (20 mil `[`, 10 mil `![`, tabelas de 500 e de 2.000 colunas, cerca de código) e numa página de 50 notas: **20 ms por nota de 20.000, 1 s para 50, saída até 10 vezes a entrada** (valores sugeridos pelo revisor; folga de 3 vezes no teste para a máquina da CI).

**`public.editar_nota(p_nota_id bigint, p_privada boolean, p_corpo text, p_id_correlacao uuid)`** e **`excluir_nota(p_nota_id, p_privada, p_id_correlacao)`**, `security definer` (a sessão não tem `update`). Ordem: guarda; nota por id com `for no key update`; `autor_id = auth.uid()` (Prova 186), senão `P0002`; `pode_ver_tarefa`, e na privada `pode_escrever_interno` (Prova 188), senão `P0002`; `origem = 'app'`, sem `oculta_em` nem `excluida_em`; nota pública de INC cujo corpo começa por `Solução: ` recusada com `23514` (o texto fixo que `resolver_incidente` grava; verificação AIN com o caminho legítimo de outra nota do mesmo autor); registro não terminal (`23514`); `criado_em > now() - interval '15 minutes'` (Prova 187), senão `23514`; corpo de 1 a 20.000 (`22023`). O formato não muda. Forma: `{ "id", "editada_em" }` ou `{ "id", "excluida_em" }`. A versão anterior vai para `versoes_notas_privadas` (gatilho existente) ou para a trilha (pública). A RPC só alcança nota cujo `autor_id` é quem chama, então o agente nunca edita a nota do solicitante, e o solicitante só a própria. O caso de uso repete a conferência de artigo interno citado (`referenciasDeArtigo` e `artigos_ilegiveis_no_registro`) na edição de nota pública, como em `lib/casos-de-uso/registros/notas.ts`; o teste prova que as marcas de formatação em volta do número não o escondem (paridade de `conhecimento-casos.json`). O portão de nota privada em saída (REV-031) é testado com texto formatado. O aviso já enviado não muda com a edição, e a conferência de artigo citado, como a da inclusão pela Data API hoje, só existe no caso de uso: as duas ficam registradas como risco aceito (seção 16).

**`public.ler_linha_do_tempo(p_tarefa_id bigint, p_filtro text, p_notas_das_tarefas boolean, p_antes jsonb, p_limite integer)`**, `stable`, `security invoker`; limite de 1 a 50; exige papel de atendimento e `pode_ler_interno(p_tarefa_id)`. Nota de ITASK só com `pode_ler_interno` DA TAREFA (Prova 282). Corpo de nota excluída ou oculta nunca sai (Prova 185). Forma: `{ "itens": [{ "id", "tipo", "em", "autor", "texto", "formato", "privada", "editada_em", "excluida_em", "tarefa_numero", "nota_id", "minha" }], "proximo" }`.

**`public.ler_historico_do_registro(p_tarefa_id bigint, p_antes bigint, p_limite integer)`**, `stable`, `security definer` (a trilha só é lida por auditor e administrador pela RLS). Ordem: guarda (MFA, Prova 281); papel de atendimento; `privado.pode_ler_interno(p_tarefa_id)` (Prova 183), senão `P0002`; limite de 1 a 50. Para o perfil de demonstração isolado, o registro precisa ser do lote, senão `P0002`. A linha de `vinculos_tarefas` só entra se a outra ponta é legível pela pessoa (`privado.pode_ver_tarefa` e, no perfil isolado, o lote); nome de pessoa de fora do lote não é resolvido (sai sem nome); linha sem nenhuma coluna da lista é pulada sem gastar o limite, e o cursor é o `id` da trilha, para a paginação não repetir nem pular com linhas filtradas. **Lista fechada** de tabelas (`tarefas`, `incidentes`, `vinculos_tarefas`, operação das notas) e de colunas (Prova 184); nunca `ip`, `canal`, `id_correlacao`, `ator_id` cru, `lote_demo_id` nem corpo de nota; `privado.mascarar_carga_auditoria` antes de responder (Prova 280). Forma: `{ "itens": [{ "em", "quem", "tipo_de_ator", "operacao", "mudancas": [{ "campo", "de", "para" }] }], "proximo" }`. É a maior superfície de ataque desta spec: as provas dela vêm primeiro.

**`public.ler_tarefa_de_incidente(p_numero text)`**, `stable`, `security invoker`: exige papel de atendimento, tipo `tarefa_incidente` e `pode_ler_interno` (Prova 283). Forma: `{ "id", "numero", "versao", "estado", "titulo", "descricao", "grupo", "responsavel", "pai": { "numero", "titulo", "estado" } | null }`, com `pai` nulo se a pessoa não o lê.

**`public.formatos_das_notas_do_incidente(p_numero text)`**, `stable`, `security definer`: devolve `null` nas mesmas recusas de `ler_incidente_do_solicitante` (sem sessão, inativo, sem MFA, número que não é INC, pedido de outra pessoa, não visível, demonstração cruzada), com verificação AIN por recusa e a do caminho legítimo; devolve só os ids das notas públicas visíveis com `markdown_nota`. A leitura da 0025 já devolve o id da nota.

**`privado.fechar_incidentes_confirmados(p_lote integer)`**: sem grant; chamada pelo tique (etapa `fechamento`) pela conexão direta. Lê os candidatos sem trava e, para cada um, num bloco `begin ... exception when others` próprio (uma falha não derruba o lote), trava a tarefa com `for no key update ... skip locked` **relendo** `estado = 'resolvido'` e `confirmacao_prazo_em <= now()` sob a trava (linhas das Provas 175 e 289), e só então fecha. Listada em `FUNCOES_DA_CONEXAO_DIRETA`. Devolve `{ "fechados", "falhas" }`; chave numérica nova entra na soma do tique. No primeiro tique depois do deploy, os resolvidos antigos vencidos fecham (RN-170; o CHANGELOG avisa).

### 6.4. Ensaio e provas

`qa/banco/incidente-atendimento.sql`, antes do `configuracao.sql` (a A2 acrescenta ao mesmo arquivo), prefixo `c2700000`; verificações `AIN`, cada uma que confere "nenhuma linha indevida" exige `count(*) > 0` na linha devida. Concorrência por `dblink` com `lock_timeout`, sem `pg_sleep` fixo. Toda prova confere também o caminho legítimo. **C17:** o ensaio fecha, como a PRV12d, a lista de toda função `security definer` de `public` e `privado` cujo corpo grava em `tarefas`, `incidentes` ou `vinculos_tarefas`, com ou sem grant e inclusive as de gatilho: função nova fora da lista falha. **C11:** cada prova da A2 é rodada sem a correção e precisa falhar; onde a RLS já cobre, o caso vira o que só a função cobre (por exemplo, o auditor, que lê e não atende) ou a prova é declarada redundante e não se escreve. A 282 é redundante (a RLS esconde a nota de ITASK) e fica como verificação sem prova; a 283 usa o auditor (a verificar na implementação que ele lê a ITASK e não é `eh_atendente`; se a prova não falhar, sai). Os casos `AIN` de prazo em dias úteis usam um calendário que só abre um dia da semana, para não passarem com dias corridos.

| Prova | Sem a correção | Leva |
| --- | --- | --- |
| 170 | a recusa de fechar sem vínculo de duplicado | A1 |
| 171 | a trava do par e do original: cruzados passam; fechar o duplicado durante a resolução do original perde a nota | A1 |
| 172 | a autoridade em `desfazer_vinculo` | A1 |
| 173 | a recusa de desfazer `duplicado_de` de origem fechada | A1 |
| 174 | o estado da CHG em `causado_por` | A1 |
| 175 | a condição de prazo vencido no fechamento automático | A1 |
| 176 | a exigência de código e solução ao resolver | A1 |
| 177 | a recusa de resolver com ITASK aberta | A1 |
| 178 | a guarda de prioridade (matriz e comparação só quando muda) | A1 |
| 179 | a guarda de incidente grave | A1 |
| 180 | a recusa de fechar resolvido por quem não é o solicitante | A1 |
| 181 | o descarte de prazo e autor enviados pela sessão | A1 |
| 182 | o texto de original sensível copiado ao duplicado | A1 |
| 183 | o `pode_ler_interno` do Histórico | A2 |
| 184 | a lista de colunas do Histórico (aparece `ip`) | A2 |
| 185 | o filtro do corpo de nota excluída na linha do tempo | A2 |
| 186 | o autor em `editar_nota` | A2 |
| 187 | a janela de 15 minutos | A2 |
| 188 | o `pode_ver_tarefa` em `editar_nota` e `excluir_nota` | A2 |
| 189 | a política restritiva do `formato` | A2 |
| 280 | a máscara da LGPD no Histórico | A2 |
| 281 | o MFA no Histórico | A2 |
| 282 | redundante (RLS): verificação sem prova | A2 |
| 283 | o papel de atendimento em `ler_tarefa_de_incidente` (auditor) | A2 |
| 284 | um só original e sem cadeia (`guardar_vinculo`) | A1 |
| 285 | INC que nasce com código, solução, autor ou prazo | A1 |
| 286 | código e solução imutáveis em INC resolvido | A1 |
| 287 | a reabertura limpa prazo, código, solução e autor (por `responder_solucao_incidente`, `mudar_estado_registro` e direto) | A1 |
| 288 | o piso de prioridade (dono, SLA, correlação; a lavagem em duas etapas) | A1 |
| 289 | o job relê estado e prazo sob a trava (reabertura concorrente) | A1 |
| 290 | a propagação só a quem fechou como duplicado; original sem solução usa o texto fixo | A1 |
| 291 | `motivo_incidente_pendente` cobre grupo (`resolver_problema` resolve os outros) | A1 |
| 292 | reaberto só o coordenador fecha como duplicado | A1 |
| 293 | o último `causado_por` de grave resolvido não sai | A1 |
| 294 | resolvido não perde grupo nem categoria | A1 |
| 297 | a recusa de `guardar_vinculo` depois da autorização (quem não lê recebe 42501 em todo estado do alvo) | A1 |
| 298 | só o coordenador cancela INC reaberto | A1 |
| 295 | MFA em `desfazer_vinculo`; a linha do lote só leva prova se, pela regra C11, algum caso falhar sem ela (senão é redundante) | A1 |
| 296 | alerta normalizado sem código | A1 |

As Provas 280 a 283 completam a A2 (números dados pelo orquestrador). As Provas 250 a 269 e 328 a 338 são da leva B (seção 17.6); a leva C pede faixa nova.

---

## 7. Telas e rotas

| Rota | Tela | Observação |
| --- | --- | --- |
| `/incidentes/[numero]` | TELA-106 | Abas completas; as ações novas no cabeçalho e no menu "Mais ações" |
| `/tarefas/[numero]` | TELA-109 (ITASK) | SCTASK, PTASK e CTASK continuam "em construção" (decisão 6) |
| `/incidentes/registrar-incidente` | TELA-112, 125 | Rota do mapa de telas |
| `/incidentes/[numero]/assumir` | TELA-115 | GET sem efeito |

Todas sob `app/(atendimento)/`, guarda `sessaoDoAtendimento()` da 0023 antes de ler parâmetros, sem `loading.tsx` acima da guarda; URL só por `rota()`. `app/_acoes/atendimento.ts` ganha as ações. Formulários de diálogo: TELA-119, 120, 122 e os de vínculo, duplicado, gravidade e exclusão. Os de vínculo, duplicado e desfazer **não têm quadro**: seguem o padrão do TELA-132 (divergência 1).

---

## 8. Regras e divergências do design

1. Não há quadro para vincular, desfazer e marcar duplicado, nem conteúdo desenhado para a aba Histórico: usam os componentes existentes. Precisa de revisão do Designer (PEND-505).
2. "Mesclar duplicados" é a ação "Marcar como duplicado" (RN-024): não há mesclagem de notas, anexos nem SLA.
3. RF-088 manda o solicitante do duplicado virar observador do original; a RN-024 manda não dar leitura a B. Observador lê (`pode_ver_tarefa`): vale a RN-024.
4. RN-026 pede "Registro vinculado sem acesso" com o tipo; a RLS esconde a linha, e revelá-la vaza a existência (decisão 2 da 0023). Proposta: não aparece.
5. RN-369 diz que o conteúdo é sanitizado antes de gravar. Aqui grava-se o texto e o HTML é gerado e escapado na leitura, como na base de conhecimento (ADR 0035).
6. O editor do design tem anexo; não há (PEND-500).
7. A nota de texto puro da decisão da 0023 (PEND-366) se resolve aqui: nota antiga continua texto.
8. "editada" mostra a hora, não a versão anterior.

---

## 9. Segurança

| Ameaça | Controle | Prova |
| --- | --- | --- |
| Fechar ou desfazer o que não se deve pela Data API (brechas da seção 2) | Gatilhos valem para todo caminho; `vinculos_tarefas` segue sem grant de `delete` | 170 a 173 |
| Histórico vazar IP, identificador, corpo de nota privada ou dado anonimizado | Lista de colunas, `pode_ler_interno`, máscara da LGPD | 183 a 185, 280 a 283 |
| Editar nota alheia, velha ou de registro que já não se lê (RN-364) | Autor, prazo, visibilidade, estado terminal | 186 a 188 |
| Nota privada ao solicitante (RF-182) | Sem caminho novo de saída; portão REV-031 testado contra a marcação; menção em privada só no app | CT-IN12; menção com faixa nova (C) |
| XSS por Markdown | Um só renderizador, escape completo, `urlSegura`; corpus hostil do CT da base reaproveitado em nota | CT-IN13 |
| Vínculo revelar registro que a pessoa não lê (título, existência) | Leitura `security invoker`; número inexistente e sem acesso respondem igual no diálogo | CT-IN03 |
| Propagação escrever onde o resolvedor não alcança | Definer só escreve nota de sistema, sem devolver nada do alvo; original sensível sem texto | 182, CT-IN06 |
| Demonstração cruzar com real | Conferência de lote em cada RPC e gatilho | CT-IN04 |
| Trava que faz deadlock | `for no key update`, ordem por id; `eventos_atividade` toma `for key share` na tarefa | 171 |
| Burlar resolução, prioridade, gravidade e fechamento pela Data API (seção 2.1) | Guardas das RF-IN40 a 47 | 170, 176 a 181, 284 a 296, CT-IN30 |

Toda RPC nova entra no teste de `anon`, de solicitante comum, de agente de outro grupo, de registro sensível e de demonstração. Limite de taxa: vincular, duplicado e nota pelo mesmo limitador (`lib/dados/limite.ts`), 60 por minuto por pessoa (valor a confirmar). Log por `lib/observabilidade`, sem texto de nota nem de solução.

---

## 10. Critérios de aceite

1. **Dado** o INC0004640 de outra solicitante e o INC0004512 aberto, **quando** o agente marca o primeiro como duplicado, **então** ele fica `fechado` com código `duplicado`, a solicitante vê a nota com o número e, ao abrir o INC0004512, não tem acesso; resolvido o original, a solução aparece no INC0004640.
2. **Dado** um agente, **quando** ele tenta fechar um INC aberto direto pela Data API sem vínculo, **então** o banco recusa.
3. **Dado** um resolvido há mais de 3 dias úteis sem resposta, **quando** o tique roda, **então** fica `fechado` e não reabre.
4. **Dado** uma nota com `**negrito**`, uma lista e `<script>`, **quando** salva, **então** o console e o portal mostram a formatação e o `<script>` como texto.
5. **Dado** uma nota há 16 minutos, **quando** o autor tenta editar, **então** a opção não aparece e a RPC recusa.
6. **Dado** um agente que lê o INC, **quando** abre o Histórico, **então** vê "Grupo: de Service Desk N1 para Redes" e nenhum IP; um solicitante que chama a RPC recebe 42501.
7. **Dado** um agente, **quando** tenta P1 por fora da matriz, **então** recebe a mensagem da RF-221 (leva B).
8. **Dado** um pai com 3 filhos, **quando** resolve, **então** os 3 vão a `resolvido` com a mesma solução, cada solicitante no próprio número (leva C).

---

## 11. Casos de teste

| Caso | O que prova | Tipo | Onde |
| --- | --- | --- | --- |
| CT-IN01 | Grupos, contagem e ordem da aba Vínculos | unit e e2e | `tests/unit/`, falso |
| CT-IN02 | Combinações do diálogo iguais às de `lib/dominio/registros/vinculos.ts` e às do banco (paridade) | unit e banco | AIN |
| CT-IN03 | Número inexistente, sem acesso e de outro lote respondem igual | banco e e2e | AIN |
| CT-IN04 | Vínculo, duplicado e propagação entre demonstração e real são recusados | banco | AIN |
| CT-IN05 | Duplicado: estado, código, ITASK canceladas, duas notas, e tudo desfeito se um passo falha | banco | AIN, 170, 171 |
| CT-IN06 | Solução copiada ao duplicado; original sensível sem texto; solicitante sem leitura de B | banco | AIN |
| CT-IN07 | Desfazer: só os tipos permitidos, por quem atende, com trilha e evento | banco | 172, 173 |
| CT-IN08 | `causado_por` com CHG fora dos três estados é recusado; aviso sem título | banco | AIN |
| CT-IN09 | Fechamento automático: vencido fecha, não vencido e reaberto não; dias úteis com fim de semana e feriado; lote | banco | 175 |
| CT-IN10 | Segunda reabertura avisa o coordenador uma vez; selo | banco e e2e | AIN |
| CT-IN11 | Linha do tempo com nota de ITASK, filtro e paginação sem repetir nem pular | banco e e2e | AIN |
| CT-IN12 | Portão de nota privada contra texto com marcação; e-mail sem corpo de nota | banco e unit | AIN |
| CT-IN13 | Perfil `nota` do renderizador: o que vira HTML, o que fica texto, corpus hostil, link `javascript:` | unit (100% de cobertura do módulo) | `tests/unit/` |
| CT-IN14 | Nota antiga e de integração saem como texto; portal mostra formatada | unit e e2e | falso do portal |
| CT-IN15 | Editar e excluir: autor, 15 minutos, origem, terminal, versões guardadas | banco e e2e | 186 a 188 |
| CT-IN16 | Histórico: colunas, sem IP, sem corpo, mascarado, sensível, solicitante recusado | banco | 183, 184, 280, 281 |
| CT-IN17 | ITASK: assumir, mover, concluir; só nota privada; pai libera a resolução | e2e | falso |
| CT-IN18 | Registrar: desdobrado em CT-IN-B01 a B06 (seção 17.6) | unit, banco e e2e | AIB (B) |
| CT-IN19 | Assumir de outro: CT-IN-B07 e B08 | e2e e banco | AIB (B) |
| CT-IN20 | Prioridade, escalonamento e grave: CT-IN-B09 a B20 | unit, banco e e2e | AIB (B) |
| CT-IN21 | Menção, filhos, copiados, erro conhecido | banco e e2e | faixa nova (C) |
| CT-IN30 | Cada ataque da seção 2.1 e da revisão do G1 recusado pelo caminho direto e pelas RPCs; caminhos legítimos (RPC, solicitante, alerta normalizado, dono) seguem passando | banco | AIN, 176 a 181 e 284 a 296 |
| CT-IN22 | axe e teclado nos estados novos, 360 e 1280, claro e escuro; zero violação de CSP | e2e | `test:e2e` |

O falso do e2e é o `tests/e2e/atendimento-falso.mjs` da 0023, ampliado; o portal usa o da 0025. Formato novo de RPC entra no falso no mesmo commit.

---

## 12. Impacto em documentação e release

README, `.env.example` (nada novo previsto), `AGENTS.md` (armadilhas: formato de nota, Histórico, gatilho de duplicado), CHANGELOG (inclui o fechamento de resolvidos antigos), `docs/provisionamento.md` e a conferência (função nova na conexão direta), runbook do tique (etapa `fechamento`). ADR nova para a formatação de nota. Os documentos em `docs/00-controle` e `docs/11-design` **não** se editam aqui: texto proposto para eles fica na seção 15. Migrações compatíveis (R10): coluna com padrão e gatilhos que não quebram o código anterior: ele só fecha duplicado por `mudarEstado` (`lib/casos-de-uso/registros/estado.ts`), e o domínio exige antes o vínculo (guarda `duplicado_de_aberto`); o gatilho acrescenta os efeitos que faltavam. As guardas da A1 recusam só o que o app da versão 0.22.0 já não deixa fazer (o domínio confere as mesmas regras). `resolver_incidente` e `classificar_registro` seguem iguais (o ensaio completo passou); `resolver_problema` marca como pendente o INC sem grupo em vez de resolvê-lo, o que muda o resultado desse caso. Para a coluna nova, procurou-se `to_jsonb` e `row_to_json` da linha de `tarefas` nas migrações e `from('tarefas')` com `select` em `lib/` e não se achou leitura que a exponha; a trilha grava a linha inteira e passa a incluí-la (a verificar na exportação da LGPD).

## 13. A verificar

1. Se a API ou o webhook têm caminho que fecha INC aberto sem vínculo (o app web não tem, seção 12).
2. Respondido no G1: SLA (`privado.escalonar_marco`), correlação do webhook, gatilho de inclusão e catálogo; a leva B soma a ação do coordenador, que apaga o piso (seção 17.3).
3. Respondido no G1: `ler_incidente_do_solicitante` devolve o id da nota.
4. Se o código da versão anterior tolera um `tipo_evento` novo na linha do tempo, no andamento e no despacho (conferido por leitura para a leva B, seção 17.1; falta o ensaio).
5. Se `referenciasDeArtigo` acha o número cercado por `**` e `_`.
6. Se o gatilho deve usar `privado.cancelar_filhas_abertas` no lugar do `update` direto do protótipo (ela exige `pode_atender_tarefa` do pai).
7. Gatilhos e `force row level security` sob o dono das migrações num projeto hospedado.
8. APIs do Next só como já usadas no código; qualquer API nova é conferida em `node_modules/next/dist/docs/` na implementação.

---

## 14. Decisões

Tomadas pelo orquestrador, por delegação do PO, em 2026-12-22.

1. **Recorte:** levas começando pela A, dividida em A1 (guardas, vínculos, duplicado, fechamento automático, reabertura) e A2 (notas com formatação, linha do tempo, Histórico, ITASK); depois B e C.
2. **Vínculo com registro que a pessoa não lê:** omitir.
3. **Solicitante do duplicado:** não vira observador do original (vale a RN-024).
4. **Formatação:** Markdown restrito, convertido só na leitura, por `lib/dominio/conhecimento/markdown.ts` ou um irmão com o mesmo escape.
5. **Fechamento automático:** entra na A1, com job.
6. **TELA-109:** só ITASK.
7. **Guardas no banco:** entram na A1. As brechas são de segurança; a proposta de deixá-las para depois foi recusada. A PEND-503 fica com o que sobra.
8. **Original sensível:** não copiar a solução aos duplicados.
9. **Desfazer vínculo:** quem atende a origem.
10. **Escalonamento:** qualquer atendente do grupo, com motivo.
11. **Anexos:** fora até o antivírus (PEND-500).

## 15. Premissas e pendências propostas

Premissas:

| Id | Premissa |
| --- | --- |
| P-500 | A spec 0023 é implementada antes e mantém os nomes de rota, de ação e de RPC aqui citados |
| P-501 | O parâmetro `incidente_dias_confirmacao` conta dias úteis do calendário do grupo do registro; sem calendário, segunda a sexta no fuso da instalação |
| P-502 | 15 minutos de edição são fixos (RN-364), sem parâmetro |
| P-503 | O mesmo limitador de taxa vale para as escritas novas |
| P-504 | Não há anexo até o antivírus existir |

Pendências:

| Id | Pendência |
| --- | --- |
| PEND-500 | Anexos em nota e no incidente, e imagem colada (depende do antivírus) |
| PEND-501 | Ações em lote na fila e "Salvar visão" |
| PEND-502 | Ocultar nota e consultar versões anteriores pela tela |
| PEND-503 | Guardas de estado que sobram: reabrir sem nota, cancelar sem motivo; RITM, problema e mudança |
| PEND-504 | Lembrete de 30 minutos do incidente grave e painel "Incidentes graves" |
| PEND-505 | Quadros do design para vincular, desfazer, duplicado e Histórico |
| PEND-506 | Atraso de 60 segundos do aviso de nota (RN-365): o despacho não o faz hoje |
| PEND-507 | Evento de atividade para mudança de campos de classificação |
| PEND-508 | Limite de tamanho de tabela Markdown no corpo de artigo (a saída de 144 MB medida vale também para artigo) |
| PEND-509 | Quem coordena outro grupo move o INC para o próprio grupo e então marca grave, baixa prioridade elevada ou fecha reaberto como duplicado |
| PEND-510 | O teste do 404 do console (CT-Q15, spec 0023) compara as respostas sem juntar os blocos do RSC e falha com a máquina carregada |

As levas B e C usam P-580 a P-589 e PEND-580 a PEND-589 nas emendas delas.

Pendências da 0023 que esta spec resolve: PEND-366 (formatação), PEND-382 (tomar de outro, leva B) e PEND-384 (nota de ITASK na linha do tempo, leva A2; os relógios de resposta no bloco "SLA em risco" continuam). Texto proposto para `docs/00-controle/pendencias.md`: as linhas acima, na integração.

## Rastreabilidade proposta

| Requisito | Fonte | Cobertura |
| --- | --- | --- |
| RF-IN01 a 07 | RF-088, RN-020 a 027 | leva A1 |
| RF-IN40 a 47 | RF-085, RF-087, RF-221, RN-170 | leva A1 |
| RF-IN08, 09 | RF-086, RN-163 a 171 | leva A1 (o lado do solicitante é da 0025) |
| RF-IN10, 11 | RF-183, RN-003, RN-004, RN-366 | leva A2 |
| RF-IN12 a 15 | RF-180 a 182, RF-191, RN-350 a 373 | leva A2; RF-185 fora (PEND-500) |
| RF-IN16 | RF-162, RF-163 (parcial), TELA-109 | leva A2, só ITASK |
| RF-IN20 | RF-083, RN-031, RN-157 (parcial), RN-773 | leva B, seção 17; CT-IN-B01 a B04 |
| RF-IN21 | RF-141, RN-023, RN-179 | leva B; CT-IN-B05, B06 |
| RF-IN22 | RF-384, RN-010, SD-062 | leva B; CT-IN-B07, B08 |
| RF-IN23 | RF-221, RF-230, RN-300 a 302, RN-321 | leva B; CT-IN-B09 a B12 |
| RF-IN24 | RF-233, RN-328 | leva B; CT-IN-B13 a B15 |
| RF-IN25 | RF-087, RN-175, RN-177 (RN-176 fora) | leva B; CT-IN-B16 a B20 |
| RF-IN30 a 35 | RF-089, RF-090, RF-091, RF-184, RF-190, RF-284 | leva C |

## Aprovação

- [ ] Analista e arquiteto (autor, não aprova)
- [ ] Revisor de código e segurança (G1: A1 reprovada e A2 com condições em 33e964f; emendada na seção 16, nova passada pendente)
- [ ] QA
- [ ] Designer (telas sem quadro, divergência 1)
- [x] PO, por delegação ao orquestrador (seção 14, 2026-12-22)

## 16. Emenda do G1 (2026-12-22)

Fonte: `docs/09-seguranca/revisao-spec-0024.md` (A1 reprovada, A2 aprovada com condições). Decisões do orquestrador, por delegação do PO, em 2026-12-22: C1 (o banco calcula e limpa o prazo; a sessão nunca o grava); C5 (compara só quando muda; prioridade elevada só baixa pelo coordenador ou administrador, com trilha); C8 (reaberto fecha como duplicado só pelo coordenador, com trilha; a RN-024 não é reaberta); C14 (nota "Solução: ..." não se edita; nota do solicitante só o próprio solicitante).

| Achado | Condição | Como ficou |
| --- | --- | --- |
| G0024-01 | C1 | Prazo e autor do banco; o enviado pela sessão é descartado (RF-IN08, `guardar_incidente`, `carimbar_resolucao`) |
| G0024-02 | C1, C2 | Reabertura limpa os quatro campos por qualquer caminho; o job relê sob a trava, com bloco próprio por incidente (Prova 289) |
| G0024-03 | C3 | Inclusão sem os campos; resolvido não muda código nem solução; autor do banco; a sobra da resolução anterior não satisfaz a próxima |
| G0024-04 | C4 | `motivo_incidente_pendente` cobre grupo (Prova 291) |
| G0024-05 | C6 | Um original, sem cadeia, só origem aberta; desfaz-se enquanto aberto; propagação só a quem fechou como duplicado |
| G0024-06 | C5 | Coluna `piso_de_prioridade` (o primeiro protótipo inferia a elevação comparando com a matriz, o que deixaria lavar em duas etapas; essa versão foi trocada antes de o ataque ser rodado contra ela) |
| G0024-07 | C7 | Tabela por guarda (seção 6.3); categoria obrigatória no banco |
| G0024-08 | C8 | Coordenador, com trilha (Prova 292) |
| G0024-09 | C6 | Texto fixo quando o original não tem solução |
| G0024-10 | C9 | Provas 284 a 296, cada uma com o caminho legítimo |
| G0024-11 | C9 | Último `causado_por` de grave não sai; mover o INC para grupo próprio fica como risco aceito (PEND-509) |
| G0024-12 | C9 | Lote e MFA dentro de `desfazer_vinculo` (Prova 295) |
| G0024-13 e 18 | C10 | Perfil `nota` com lista fechada no parser, orçamentos e código dentro de link |
| G0024-14 | C11 | Regra de prova falhar; 282 redundante; 283 pelo auditor |
| G0024-15 | C12 | Lote, outra ponta ilegível omitida, nome fora do lote, paginação (seção 6.3) |
| G0024-16 | C13 | Política `for insert to authenticated` |
| G0024-17 | C14 | Solução não editável; autor único; aviso já enviado e artigo citado pela Data API ficam como risco aceito |
| G0024-19 | C15 | `null` nas mesmas recusas, com verificações |

### 16.1. O que rodou no protótipo

SQL de protótipo (cinco migrações `20261229100000` a `100400` com as guardas, o `desfazer_vinculo`, a propagação e o job) e um roteiro de ataques, só no diretório temporário desta sessão, num Postgres 16 local sobre a árvore de `33e964f` (versão 0.22.0, 117 migrações antes das novas). Nada foi a projeto real. **O protótipo não está no repositório** e a implementação o reescreve.

- Ataques, todos recusados: fechar sem duplicado (update e RPC); P1 por fora da matriz e lavagem em duas etapas; marcar grave e nascer grave ou P1; impacto e urgência sem recalcular; resolver sem código, com ITASK aberta; fechar resolvido por agente; apagar solução de resolvido; nascer com campos de resolução; reabrir e resolver sem código; duas originais, ciclo de três, origem resolvida como duplicada; reabrir e fechar como duplicado (agente); baixar prioridade elevada; categoria e grupo nulos em resolvido; desfazer o `causado_por` de grave; desfazer sem MFA e de perfil de demonstração fora do lote (o `P0002` não diz qual condição barrou).
- Caminhos legítimos, todos aceitos: resolver pela RPC; repetir o mesmo valor em prioridade elevada; urgência e prioridade da matriz juntas; subir pela matriz e voltar; vincular e fechar como duplicado; desfazer duplicado aberto e relacionado; prazo e autor enviados descartados; reabertura limpa; propagação (texto fixo, sensível não testado aqui); job fecha o vencido; coordenador baixa a prioridade à matriz, declara grave e fecha reaberto como duplicado; `resolver_problema` com INC sem grupo resolve o outro e marca `falhou`.
- Prazo em dias úteis: calendário que só abre segunda-feira dá 20 dias corridos para 3 úteis.
- Fechar como duplicado um INC com ITASK aberta cancela a ITASK com o motivo (rodado depois dos ataques, por `update` direto do gatilho, sem `cancelar_filhas_abertas`).
- Concorrência, com duas sessões de `psql`: resolver o original enquanto se fecha o duplicado, nas duas ordens, entrega a solução; job durante a reabertura não fecha e não falha.
- `qa/banco/rodar.sh` completo: **2714 de 2714** (mais 479 de 479 da bateria de ataques do próprio `rodar.sh`), com os desvios abaixo. `provar-regressao.sh` **não** rodou, e as Provas 170 a 296 ainda não existem.

Desvios, todos registrados:

1. `qa/banco/registros.sql`: a fixture REG04 passa a informar categoria (categoria obrigatória ao resolver).
2. `qa/banco/registros.sql`: a CHG causadora da REG61 passa a `em_implementacao` por `session_replication_role = replica` (RN-023).
3. A inclusão pela sessão só confere a prioridade para quem atende: assim v010a e v010b, do solicitante, continuam recusadas pela RLS com o SQLSTATE de hoje, sem mudar fixture.

Não rodou no protótipo: `marcar_duplicado`, `ler_vinculos_do_registro` e o aviso da CHG causadora (a regra ficou provada por `vincular_registros` e `update`), o aviso da segunda reabertura, o piso gravado pelo SLA ou pela correlação de verdade (provado pela escrita do dono, mesma condição do gatilho), o alerta normalizado com o código depois do estado fora do `integracoes.sql`, o original sensível e nada da A2.

### 16.2. Riscos aceitos e o que fica de fora

- PEND-509: quem coordena outro grupo move o INC e passa pelas exigências de coordenador (grave, baixar prioridade, fechar reaberto).
- Função `security definer` fica fora das guardas: a lista está na seção 6.3 e precisa de revisão a cada função nova.
- A nota já avisada não muda quando editada; a conferência de artigo citado na nota é só do caso de uso.
- Uma nota qualquer de INC começando por `Solução: ` também não se edita.
- Na leva B, a função que ajusta prioridade com motivo precisa apagar o piso (contrato na seção 17.3).
- PEND-508.

### 16.3. Segunda passada do G1 (b6c5789): C16, C17 e a decisão sobre o cancelamento

| Achado | Condição | Como fica |
| --- | --- | --- |
| G0024-20 | C16 | `guardar_vinculo` só recusa e só trava depois de conferir a autorização do vínculo; o resto é da RLS (RF-IN02, Prova 297) |
| lista das `definer` | C17 | Lista fechada no ensaio `incidente-atendimento.sql` |
| pedido de decisão | decisão do orquestrador, 2026-12-22 | Cancelar INC reaberto que já tinha sido resolvido fica só para o coordenador do grupo (ou administrador), com trilha, como na C8 (RF-IN48, Prova 298) |

A A1 foi aprovada com C16 e C17; a A2, com C10 a C15, a conferir no código. O "coordenador" é o de `privado.coordena_grupo`, mais o administrador na decisão do cancelamento.

### 16.4. Conferência da 0023 no ramo principal (5666b00)

| O que a spec dizia | O que há no código | Como fica |
| --- | --- | --- |
| RPC nova `ler_vinculos_do_registro` | `ler_registro_do_atendimento` já devolve `vinculos` (`id`, `tipo`, `sentido`, `numero`, `titulo`, `estado`), `security invoker`, com esquema Zod estrito | A RPC nova não se cria. A tela agrupa o que já vem; o "Desfazer" é oferecido pelo tipo e o servidor decide |
| Destino `fechado` no "Mover para" | `destinosDoMover` o mostra desabilitado com "próxima versão" (`fechadoComoDuplicado`) | O texto passa a mandar para "Marcar como duplicado" |
| Reabertura pela ação da 0023 (RF-IN09) | `reabrirNoConsole` já existe | Só entram o selo e o aviso ao coordenador |
| Selo "Reincidente" | A leitura da 0023 não traz `reaberturas`, e o esquema é estrito (R10) | Lido à parte pela Data API (`tarefas.reaberturas`, coluna já com `select`) |
| RF-IN16 e leva A2 | `/tarefas/[numero]` é "em construção"; o editor de nota é texto puro | Ficam na A2 |

**Seção 13, item 1:** o papel `feedsm_integracao` tem `update (estado)` em `tarefas`, mas as funções da API e do webhook (`20261206140000`) só gravam `resolvido` e `em_atendimento`; nenhum caminho fecha nem cancela um INC. As guardas de fechamento e de cancelamento ficam só para a sessão.

**RF-IN48 e o solicitante:** a decisão trata de quem atende. O solicitante continua cancelando o próprio INC por `cancelar_meu_incidente` (`security definer`, RN-161), também reaberto: é a vontade dele, que a C8 quis preservar.

### 16.5. Implementação da leva A1 (2026-12-22)

Depois da integração com a 0.24.0 do ramo principal (regra de testes nova: a regressão e o e2e inteiros passam a rodar em pontos de controle, pelo orquestrador):

| Verificação | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | sem erro |
| `npx vitest run` | 2094 de 2094 (106 arquivos) |
| `npm run db:ensaio` | 479 ataques e 2816 verificações, nenhuma falha (51 `AIN`) |
| Provas novas (170 a 182, 284 a 299) | cada uma faz falhar exatamente as verificações esperadas; a 297 faz falhar `AIN01g` e `AIN01h` |
| Regressão inteira (antes da integração) | 155 provas; a `ATD10a` (tempo da fila, spec 0023) falhou junto nas Provas 50, 55 e 68 com a máquina carregada, e as três passaram sozinhas |
| `E2E_SO_ATENDIMENTO=1` (a área desta leva; não há `E2E_SO_INCIDENTE`) | 499 verificações, nenhuma falha na última rodada |
| e2e inteiro (antes da integração, com portas temporárias) | 3808 verificações, 2 falhas: React #419 na busca do portal e `Ctrl + Enter` do console |
| `npm run scan` | segredos, SQL e linguagem limpos; o de documentação pede decisões (versão parada por pedido) |

Testes da 0023 que falham de modo intermitente com a máquina carregada: `ATD10a` e `ATD10b` (tempo); o 404 do registro invisível contra o inexistente, em que o conteúdo é o mesmo e muda o bloco do RSC em que chega a contagem lateral (PEND-510 proposta: juntar os blocos antes de comparar, como a 0029 fez no dela). O `Ctrl + Enter` falhava porque o teste esperava o texto que ainda estava no editor; passa a esperar a nota gravada.

Divergências na construção: os três desvios das fixtures de `qa/banco/registros.sql` (categoria passada em `registrar_incidente`, mudança causadora levada a `em_implementacao` pela fixture e a guarda de prioridade no `insert` só para quem atende). Ficam para a leva A2 o anexo, a nota rica e a tela da tarefa.

### 16.6. Implementação da leva A2 (2026-12-22)

Divergências da construção:

| Ponto | Como ficou |
| --- | --- |
| Chave "minha" na linha do tempo (6.3) | Chama-se `alteravel` e já considera autor, janela e nota "Solução"; a nota vem também com `oculta_em` |
| Histórico e tarefa | Os itens do Histórico levam `id` e `objeto`; a leitura da ITASK traz o pai e `pode_atender`, `pode_assumir` e `terminal` |
| Barreira de saída | `recusar_nota_privada_na_saida` foi recriada e compara o corpo com e sem as marcas do perfil de nota |
| Prova 282 | Não usada: a RLS já cobre, e ficou a verificação AIN15e |
| Limite de taxa (seção 9, P-503, PEND-511) | `LIMITES.escritaDoConsole`: 60 por minuto por pessoa, somando nota (nova, editada, excluída), vínculo e duplicado; falha fechada. Desfazer vínculo fica de fora. O limite vale nas Server Actions: pela Data API quem segura são a RLS e as guardas |
| Motivo de cancelamento da ITASK (PEND-512) | Migração 20261229100700 com "Não é mais necessária", "Aberto em duplicidade" e "Outro" (exige texto), valores a confirmar pelo dono do produto |
| Anexo | Fora (PEND-500) |
| Telas de mudança (spec 0026, integradas depois) | A nota formatada vale também na TELA-108, que usa o mesmo editor e a mesma linha do tempo |

Pendências propostas:

| Id | Pendência |
| --- | --- |
| PEND-513 | A central de aprovações mostra o texto da nota pública sem converter: nota formatada em RITM aparece com as marcas. Os avisos por e-mail também levam o texto cru |
| PEND-514 | Reabrir ITASK concluída pela tela (coordenador) |

Verificação:

| Verificação | Resultado |
| --- | --- |
| `npm run teste:entrega` | sem erro de lint nem de tipos; 2322 testes em 120 arquivos; ensaio com 479 ataques e 3078 verificações, nenhuma falha |
| `PARALELO=2 PROVAS="77 170 171 172 173 174 175 176 177 178 179 180 181 182 183 184 185 186 187 188 189 280 281 283"` | 24 de 24 passaram (1078 s) |
| `E2E_SO_ATENDIMENTO=1` | 773 verificações, nenhuma falha |
| `E2E_SO_PORTAL_0025=1` | 798 verificações, nenhuma falha |
| `E2E_SO_MUDANCAS=1` | 453 verificações, nenhuma falha (o editor de nota e a linha do tempo são usados pela tela da mudança) |
| `npm run scan` | segredos, SQL e linguagem limpos |

Não rodaram, por regra do ponto de controle: o e2e completo e a regressão completa.

### 16.7. Texto proposto para a ADR 0047 (formatação de nota)

Para `docs/00-controle/registro-de-decisoes/0047-nota-com-markdown-restrito.md`, que só a integração cria.

**Status:** Proposta. **Data:** 2026-12-22. **Relacionada a:** ADR 0035, spec 0024 (RF-IN12 a 15, condições C10 a C15).

**Contexto.** A nota era texto puro. Quem atende precisa de negrito, listas, link e código (RF-182, RN-360), sem abrir caminho para HTML de terceiros, sem editor novo no navegador (a CSP proíbe estilo em linha e `eval`) e sem mudar o que o código anterior grava e lê (R10).

**Decisão.**

1. O corpo continua texto, em Markdown restrito. Uma coluna `formato` (`texto` por padrão, `markdown_nota`) diz como ler.
2. O HTML sai só na leitura, por `renderizarNota`, com o mesmo escape e a mesma regra de link do artigo. Título, imagem, citação, tabela e HTML saem como texto.
3. A sessão não muda o formato pela Data API; editar e excluir são RPCs que conferem autor e janela.
4. A barreira de saída de nota privada compara também o texto sem as marcas.

**Alternativas recusadas.** Gravar HTML saneado (o saneamento vira parte da segurança de todo leitor e do histórico); editor visual de terceiros (dependência, estilo em linha e superfície maior); formatar também as notas antigas (mudaria o que já foi escrito).

**Consequências.** Todo lugar que mostra nota precisa saber o formato; onde não sabe, aparecem as marcas (PEND-513). Marca nova exige mudar o renderizador e `privado.sem_marcas_de_nota` juntos.

### 16.8. Texto proposto para `docs/00-controle`

- `pendencias.md`: PEND-511 (limite nas escritas novas do console) e PEND-512 (motivos de cancelamento da ITASK) como resolvidas na leva A2; PEND-513 e PEND-514 abertas, com o texto da seção 16.6. PEND-366 e PEND-384 (spec 0023) resolvidas.
- `matriz-de-rastreabilidade.md`: RF-IN10 a 16 implementados (verificações AIN11 a AIN17; e2e do atendimento); RF-185 fora (PEND-500).
- `registro-de-decisoes/README.md`: linha da ADR 0047, proposta.

## 17. Emenda da leva B: registro e exceções (2026-12-22)

Status: G1 aprovado com condições (`docs/09-seguranca/revisao-spec-0024-leva-b.md`), emendada em 2026-12-22 para as condições C-B1 a C-B8 (17.10). C-B1 a C-B3 voltam ao revisor para conferir o texto. Nenhum código de produto foi escrito. O que a seção afirma sobre o que existe veio de leitura das migrações e de `lib/` na 0.30.0; o que foi rodado num protótipo está na 17.6; o resto do comportamento novo está a verificar no ensaio.

### 17.1. O que já existe e o que falta

| Peça | No código | O que falta |
| --- | --- | --- |
| Registrar | `public.registrar_incidente` (`20261205150100`, invoker): canal fixo `agente`, sem vínculo. Usada por `lib/dados/registros.ts`, `lib/casos-de-uso/registros/incidente.ts` e `app/_acoes/registros.ts` | RPC nova (a atual fica, R10); sem tela |
| Canal | `check` de `tarefas.canal_abertura` sem `presencial` | ampliar o `check` |
| Grupo no registro | política `tarefas_insert`: quem atende só insere em grupo de `privado.acessos_atribuidos('atender')` | decisão D-B2 |
| Categoria sensível | `trg_tarefas_categoria_sensivel` só em `update`; o `insert` aceita (PEND-380, PEND-447) | recusa no `insert` de incidente pela sessão |
| Prioridade | `privado.prioridade_matriz` (executável pela sessão); `privado.antes_inserir_tarefa` calcula; `guardar_prioridade` e `marcar_piso_de_prioridade` (`20261229100100`); colunas `prioridade_ajustada` e `motivo_ajuste_prioridade` sem `grant` de `update` à sessão; `ler_registro_do_atendimento` já as devolve | RPCs de ajuste; **nenhuma RPC muda impacto e urgência** (`classificar_registro` não os recebe) |
| SLA | `trg_tarefas_sla_alterar` reclassifica os relógios em toda mudança de `prioridade`, de qualquer papel | nada |
| Pessoas | política `perfis_select`: quem atende lê; restritiva `perfis_demo_isolado` | busca pela Data API (`security invoker` pela própria RLS), sem RPC |
| Matriz e metas | `matriz_prioridade`, `definicoes_sla`, `calendarios` com política de leitura | prévia no TypeScript, sem RPC |
| Mudança recente | `tarefas`, `servicos_mudanca` (política por `pode_ver_tarefa`) | leitura nova |
| Vínculo causa | `privado.conferir_vinculo` (recusa com `23514`, para qualquer papel, o vínculo entre lotes diferentes), `privado.guardar_vinculo` (CHG só em `em_implementacao`, `em_revisao`, `fechada`), `trg_vinculos_mudanca_causadora`, aviso no app | nada |
| Assumir | `public.assumir_registro` (invoker): `ja_assumido` e para | tomada com confirmação e aviso (PEND-382) |
| Escalar | `privado.escalonar_marco` é só do SLA; `public.atribuir_registro` é a reatribuição; `grupos` **não tem** nível N2/N3 nem gestor | RPC, tabela e tipo de evento |
| Consumidores de tipo de evento novo | `privado.evento_de_webhook` devolve nulo e `enfileirar_webhooks` sai com 0; o andamento da 0025 devolve nulo; `destinos_de_canal` e as regras (`EVENTOS_DE_REGRA`) não casam; `fraseDoEvento` usa o resumo; o item da linha do tempo é `evento` | conferir no ensaio |
| Incidente grave | `incidentes.incidente_grave`; `guardar_incidente` deixa o coordenador marcar **em qualquer prioridade** pela Data API; `guardar_resolucao` exige `causado_por` para PRB; nada marca P1 como grave; `destinos_de_canal` tem o evento `incidente_grave`; e-mails de evento de registro grave não contam no limite | declaração, motivo, avisos, justificativa sem PRB (P1 não nasce grave, D-B12) |
| Telas | `app/(atendimento)/incidentes/[numero]/`, `sessaoDoAtendimento()`, `LIMITES.escritaDoConsole` | `registrar-incidente/`, `[numero]/assumir/`, três diálogos |

### 17.2. Regras gerais dos contratos

- Toda função nova: `set search_path = ''`, `revoke execute ... from public, anon, service_role`, `grant ... to authenticated` (as de gatilho, a ninguém). Recusa sem detalhe.
- Guarda de sessão, primeira instrução, numa linha só: `  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then` (`42501`).
- Funções `definer` de ação, nesta ordem: guarda; formato da entrada (`22023`); `not privado.pode_atender_tarefa` antes da trava (`P0002`, para quem não vê o registro não segurar a linha); trava `for no key update` na tarefa; de novo `not found` ou `not privado.pode_atender_tarefa` (`P0002`); no perfil isolado, `not privado.tarefa_do_lote` (`P0002`); tipo `incidente` (`22023`); papel (`42501`); versão (`40001`); estado (`23514`). Não há pedido nem aprovação nesta leva: a única trava é a do registro (e, por ela, a linha de `incidentes`); nenhuma trava de `perfis`.
- Estados aceitos, por função (fora deles, `23514`):

| Função | Estados |
| --- | --- |
| `ajustar_prioridade`, `voltar_prioridade_calculada`, `alterar_impacto_e_urgencia`, `escalar_registro`, `definir_incidente_grave` (declarar e retirar), `justificar_sem_analise_de_causa` | `novo`, `em_atendimento`, `em_espera` |
| `tomar_registro` | os de `assumir_registro` (recusa só o estado terminal) |
| `registrar_incidente_atendimento`, `ler_mudancas_recentes_do_servico` | não se aplica |

  Declarar grave um `resolvido` pularia a exigência de PRB; por isso as duas pontas da gravidade ficam nos três estados abertos.
- `definer` porque: `prioridade_ajustada`, `motivo_ajuste_prioridade` e o piso não são legíveis ou graváveis pela sessão, `escalonamentos` não tem `grant` de escrita e os avisos exigem funções sem `grant`. Como as guardas de sessão não rodam dentro delas, cada uma repete o que precisa. Todas as que gravam `tarefas` ou `incidentes`, inclusive as de gatilho, entram em `LISTA_C17` (AIN10, Prova 299).
- Motivos de texto livre (escalonamento, gravidade, sem análise) viram **nota privada** do autor, que a anonimização já apaga; nenhuma coluna de texto livre nova (`escalonamentos` só guarda identificadores). O motivo do ajuste usa `motivo_ajuste_prioridade`, que `privado.anonimizar_registro` já redige. Aviso e evento não levam título.
- Server Actions: `exigirPapel`, Zod e `semVaga` (`LIMITES.escritaDoConsole`). Pela Data API esse limite não vale.

### 17.3. Migrações e contratos

**`20270104100000_registrar_incidente_no_atendimento`**

Amplia o `check` de `canal_abertura` com `presencial` (só aumenta, R10).

Gatilho `trg_tarefas_registro_guardar`, **`after insert`** em `tarefas`, `when (current_user = 'authenticated' and new.tipo = 'incidente')`, função `privado.guardar_registro_de_incidente` (`definer`): categoria sensível com `not new.sensivel`, `23514`; fora da instalação de demonstração dedicada (`instalacao.demo_dedicada`), solicitante ou grupo com `lote_demo_id` diferente do do registro, `23514`. `after` porque o `with check` da RLS precisa responder primeiro (a mesma regra da C16): um `before` diria a quem nem pode inserir se a pessoa ou o grupo é do lote de demonstração, e troca o `42501` de `x029n` e `T029b` por `23514`. A função devolve `new`, para a sabotagem da Prova 329 ser uma linha só.

Gatilho `trg_tarefas_grupo_no_lote`, `after update of grupo_atribuido_id`, `when (current_user = 'authenticated' and new.tipo = 'incidente' and new.grupo_atribuido_id is distinct from old.grupo_atribuido_id)`, função `privado.guardar_grupo_no_lote` (`definer`): fora da demonstração dedicada, grupo com lote diferente do do registro, `23514`. Cobre o `PATCH` e `atribuir_registro` (invoker). `causado_por` de outro lote não precisa de guarda nova: `privado.conferir_vinculo` já o recusa para qualquer papel.

`public.registrar_incidente_atendimento(p_dados jsonb, p_id_correlacao uuid default null) returns jsonb`, **`security invoker`** (a RLS de `tarefas`, `incidentes` e `vinculos_tarefas` e `guardar_vinculo` valem).

- Chaves fechadas: `solicitante_id`, `canal`, `titulo`, `descricao`, `impacto`, `urgencia`, `grupo_id` (obrigatórias); `servico_id`, `categoria_id`, `responsavel_id`, `sistemas_afetados`, `mudanca_id`. Chave fora da lista, `22023`. Sem `prioridade`.
- Guardas na ordem: sessão; chaves e tipos; `canal` em `telefone`, `email`, `chat`, `presencial`, `agente`; solicitante que a pessoa lê, ativo e não anonimizado, categoria ativa de incidente, serviço ativo e responsável do grupo (`privado.pessoa_no_grupo`), todos `22023`; `insert` em `tarefas` (grupo que a pessoa não atende: `42501` da RLS) e em `incidentes`.
- Com `mudanca_id`, o `insert` do `causado_por` roda num bloco próprio, cuja linha é `  exception when insufficient_privilege or check_violation or foreign_key_violation or no_data_found then`. Falhou: o incidente fica, `causa = 'falhou'`, sem motivo. Destino que não é CHG cai no mesmo caminho (as recusas de `conferir_vinculo` e `guardar_vinculo` são `23514`, e a da RLS, `42501`).
- Retorno, lido depois dos gatilhos (a prioridade, pela visão `tarefas_internas`): `{ "id", "numero", "estado", "versao", "prioridade", "incidente_grave", "causa": null | "vinculada" | "falhou" }`.

**`20270104100100_criar_leitura_de_mudanca_recente`**

`public.ler_mudancas_recentes_do_servico(p_servico_id bigint) returns jsonb`, `stable`, **`security invoker`**, para que a RLS decida o que a pessoa lê (nunca `definer`, decisão da 0023). Guarda de sessão. CHG cujo serviço principal (`tarefas.servico_id`) ou afetado (`servicos_mudanca`) é o pedido, em `em_implementacao`, `em_revisao`, ou `fechada` há até 48 horas (`fechado_em`); do mesmo lote que o registro teria. O lote sai sem `privado.meu_lote_demo()`, que `authenticated` não executa (R0024B-01): `v_lote := (select p.lote_demo_id from public.perfis p where p.id = auth.uid() and privado.perfil_demo_isolado());` (a coluna e a função têm `grant`), comparado por `is not distinct from`. Não há exceção para a demonstração dedicada: lá o registro novo nasce sem lote e `conferir_vinculo` recusaria a CHG do lote de qualquer modo (e `instalacao.demo_dedicada` não tem `grant` à sessão). O filtro é necessário para o atendente real, que a RLS deixa ver CHG do lote. Forma: `{ "mudancas": [{ "id", "numero", "titulo", "estado", "fechada_em" }] }`, até 5. CHG ilegível não aparece e não é contada. Cabeçalho da função: `language plpgsql stable security invoker set search_path = '' -- ler_mudancas_recentes`.

**`20270104100200_assumir_de_outro`**

`public.tomar_registro(p_tarefa_id bigint, p_responsavel_esperado uuid, p_id_correlacao uuid default null)`, **`security invoker`**. Mesmas guardas e sqlstates de `assumir_registro` (que não muda), na mesma ordem, com `for no key update`; exige membro do grupo atribuído (`42501`). Responsável diferente do esperado (`is distinct from`, nos dois sentidos): devolve `ja_assumido`, sem gravar (a confirmação vale para uma pessoa). `ja_responsavel` é conferido antes. Forma: a de `assumir_registro`, com `responsavel_id` e `responsavel_nome` **anuláveis** no esquema Zod (registro que ficou sem responsável, ou nome que a pessoa não lê); com o identificador nulo, a tela diz "O responsável mudou: o registro está sem responsável. Confira e assuma de novo." Sem responsável e com `p_responsavel_esperado` nulo, assume. Gatilho `after update of responsavel_id`, função `privado.avisar_responsavel_substituido` (`definer`, no molde de `avisar_reincidencia`): quando o novo responsável é `auth.uid()` e havia outro, grava aviso **no app** ao anterior ativo, com número e nome de quem assumiu. Vale por qualquer caminho em que a pessoa toma para si.

**`20270104100300_ajustar_prioridade`** (todas `definer`)

| Função | Quem | Regras além da ordem geral | Retorno |
| --- | --- | --- | --- |
| `ajustar_prioridade(p_tarefa_id, p_versao, p_prioridade, p_motivo, p_id_correlacao)` | coordenador do grupo (`privado.coordena_grupo`) | P1 a P4; motivo de 10 a 500; igual à calculada (use voltar) ou à atual já ajustada, `22023` | `{ "id", "versao", "prioridade", "calculada" }` |
| `voltar_prioridade_calculada(p_tarefa_id, p_versao, p_id_correlacao)` | idem | registro não ajustado, `22023` | idem |
| `alterar_impacto_e_urgencia(p_tarefa_id, p_versao, p_impacto, p_urgencia, p_id_correlacao)` | quem atende o registro | nada mudou, `22023`; ajustado: a prioridade fica; senão `least(matriz, coalesce(piso, matriz))` | idem |

Gravação do ajuste: marca a transação (`set_config('feedsm.ajuste_prioridade', '1', true)`), atualiza prioridade, `prioridade_ajustada` e motivo, e **num segundo `update`** apaga `piso_de_prioridade` (o `marcar_piso` o regrava no primeiro). O `marcar_piso` também roda em qualquer **subida** feita por função `definer`: por isso `alterar_impacto_e_urgencia` lê o piso sob a trava e o repõe num segundo `update` (`  update public.tarefas set piso_de_prioridade = v.piso_de_prioridade where id = v.id; -- repõe o piso`); sem isso, subir a urgência criaria um piso que só o coordenador desfaz. `voltar_prioridade_calculada` usa a matriz, sem o piso, e o apaga. Toda mudança de prioridade insere `eventos_atividade` `prioridade_alterada` interno, com `dados = { de, para, ajuste }` sem o motivo (o gatilho de eventos não o emite). Devolve a versão relida.

Dois gatilhos novos, sem copiar função: (a) sessão, registro ajustado, `prioridade` mudando: `23514` (`'prioridade ajustada só muda pela função'`; o `guardar_prioridade` sozinho deixaria o `PATCH` de volta à matriz com a marca ligada); (b) fora da sessão e sem a marca (SLA, correlação, dono), prioridade de registro ajustado mudando apaga a marca e o motivo. Mudança só de impacto ou urgência em registro ajustado pela Data API continua recusada por `guardar_prioridade` (é o congelamento da RN-302); pela tela vai pela função.

**`20270104100400_escalar_registro`**

Tabela `public.escalonamentos`: `id` identidade, `tarefa_id` (FK com `on delete cascade`, indexada), `tipo` (`funcional`, `hierarquico`), `nivel` (`N2`, `N3` ou nulo, obrigatório só no funcional), `grupo_de_id`, `grupo_para_id`, `autor_id`, `lote_demo_id` (copiado da tarefa pela função, não de `meu_lote_demo()`, que é nulo para o atendente real), `criado_em`. Sem texto livre. No mesmo arquivo: RLS; `escalonamentos_select` por `privado.pode_ler_interno(tarefa_id)`; restritivas `escalonamentos_mfa` (`privado.mfa_satisfeito()`) e `escalonamentos_demo_isolado` (`not perfil_demo_isolado() or tarefa_do_lote(tarefa_id)`, `using` e `with check`); `grant select` a `authenticated`, nada a `anon`, sem `insert`, `update` ou `delete`; gatilho de auditoria.

`eventos_atividade.tipo_evento` ganha `escalado` (`eventos_atividade_tipo_evento_check`), com `check` de visibilidade interna.

`public.escalar_registro(p_tarefa_id, p_versao, p_tipo, p_motivo, p_grupo_destino_id default null, p_nivel default null, p_id_correlacao default null)`, `definer`. Motivo de 10 a 500. Depois da ordem geral: membro do grupo atual ou coordenador dele (`42501`, decisão 10); limite **dentro da função**, `privado.reservar_tentativa_de_limite('escalar:' || v_uid::text, 3600, 10, false)` (chave, janela em segundos, máximo, sem contar o excedente: 10 por hora; a linha devolve `cabe`, e `false` é `54000`; exige READ COMMITTED).

- Funcional: destino diferente do atual, ativo, `finalidade = 'atendimento'`, que **atende incidente** (`privado.nivel_grupo_tipo(g.id, 'incidente') >= 2`, a regra do relato do portal) e, fora da demonstração dedicada, do mesmo lote do registro (`22023`); registro **sensível** é recusado (`23514`: a função `definer` pularia o `with check` de `tarefas_update`; segue pela reatribuição). Muda o grupo com `feedsm.motivo_reatribuicao`, limpa o responsável que não é do destino (RN-006), avisa no app os coordenadores do destino.
- Hierárquico: grupo sem coordenador ativo, `23514`. Não muda grupo, prioridade nem responsável; avisa no app os coordenadores ativos do grupo, **do mesmo lote do registro** (`p.lote_demo_id is not distinct from` o da tarefa, como em `privado.avisar_reincidencia`), menos o autor, só com o número: o motivo fica na nota privada, porque `anonimizar_registro` não apaga `notificacoes_app`.
- Nos dois: linha em `escalonamentos`, evento `escalado` e nota privada "Escalado (...): motivo".
- Retorno: `{ "id", "versao", "escalonamento_id", "avisados", "visivel" }`.

**`20270104100500_tratar_incidente_grave`**

- Colunas: `incidentes.sem_analise_de_causa boolean not null default false` (o `grant insert` é de tabela: por isso o gatilho abaixo).
- **P1 não nasce grave** (D-B12, decidida em 2026-12-22): incidente grave é só o declarado por `definir_incidente_grave`. Não há gatilho sobre a prioridade, e criar, subir por urgência, SLA ou correlação não marca nada. Saem da emenda `marcar_grave_por_prioridade` e o gatilho de efeitos (o achado R0024B-04 deixa de existir, e a parte do P1 automático da C-B3 também).
- Gatilho novo de sessão `trg_incidentes_grave_pela_funcao`, `before insert or update` em `incidentes`: nascer ou mudar `incidente_grave`, `42501`; nascer ou mudar `sem_analise_de_causa`, `42501` (duas recusas, duas linhas). A recusa do coordenador pela Data API é o que faz o motivo e a faixa P1/P2 valerem. `guardar_incidente` não é recopiada. Nenhum código de `lib/` ou `app/` da 0.30.0 grava essas colunas (só lê), mas a `AIN07d` do ensaio grava como coordenador e espera `'aceito'`: passa a usar a função.
- `public.definir_incidente_grave(p_tarefa_id, p_versao, p_grave, p_motivo, p_id_correlacao)`, `definer`: **só o coordenador do grupo** (D-B4), para P1 e para P2; motivo de 10 a 500; valor igual, `22023`; declarar exige P1 ou P2 (`23514`); retirar com P1 é recusado (`23514`). Retirar zera `sem_analise_de_causa`. O motivo vira nota privada; o registro é ela e a trilha, sem tipo de evento novo. Retorno `{ "id", "versao", "incidente_grave" }`. Os efeitos da declaração ficam na própria função (é a única porta da sessão): sem responsável, atribui ao coordenador que declarou; avisa por `privado.avisar_pessoas_com_tipo(..., 'incidente.grave')` (app e e-mail) os coordenadores ativos do grupo, os do grupo de suporte do serviço e os administradores ativos, **todos do mesmo lote do registro** (um filtro só sobre a união), só com o número.
- `public.justificar_sem_analise_de_causa(p_tarefa_id, p_versao, p_justificativa, p_id_correlacao)`, `definer`: coordenador; incidente grave e aberto (`23514`); 20 a 1.000 caracteres; marca a coluna e grava a nota privada "Sem análise de causa: ...". Retorno `{ "id", "versao" }`.
- A reabertura (`resolvido` para `em_atendimento`) zera a coluna, por gatilho novo (`definer`, na `LISTA_C17`).
- `privado.guardar_resolucao` é **recopiada** de `20261229100100` com uma mudança: a linha do grave passa a `  if i.incidente_grave and not i.sem_analise_de_causa and not exists (`. A porta TypeScript (`problema_vinculado` em `lib/dominio/registros/maquina.ts`) aceita a mesma justificativa no mesmo commit.
- A regra vale para a **resolução por pessoa** (a sessão): `guardar_resolucao` só roda para `authenticated`, e a resolução pela origem do alerta não passa por ela. No grave declarado, a nota e a atribuição gravam eventos com autor, que `integracao_houve_intervencao` lê como intervenção, e o alerta normalizado não o resolve sozinho (RN-181; leitura da função, a conferir na AIB16e).

**Trade-off da D-B12, aceito.** A RN-175 ("todo INC P1 é incidente grave", e o aceite do INC que passa a P1) e a RN-177 ficam cumpridas só para o grave declarado: um P1 não declarado não tem a marca, os avisos nem a atribuição ao coordenador, e resolve sem PRB. Em troca, o limite de e-mails por hora (RN-594) não passa a isentar todo P1, a atribuição por violação de SLA (RN-326), o `assumir_registro` e as verificações `REG58`, `a11` e `LIM13d` ficam como estão. Pendência proposta para o PO rever: PEND-588.

**Compatibilidade (R10).** O código anterior continua registrando por `registrar_incidente`. Mudam de resultado, de propósito: categoria sensível ou lote trocado no `insert` de incidente passam a ser recusados; reatribuir um incidente para grupo de outro lote passa a ser recusado; o `insert` ou o `update` direto de `incidente_grave` pelo coordenador passa a ser recusado. A resolução de P1 não muda. `resolver_problema` não muda: `privado.incidentes_do_problema` só devolve incidentes com `causado_por` para o próprio problema. Chave nova em `contexto_de_acao` não quebra a 0.30.1 (`z.object`, não estrito). CHANGELOG avisa.

**Linhas de forma fixa.** As linhas do bloco da 17.6 são parte do contrato: a migração as escreve exatamente, com a indentação mostrada (uma vez cada, salvo onde o bloco diz), e o cabeçalho não as repete.

### 17.4. Telas e rotas

Sob `app/(atendimento)/`, `sessaoDoAtendimento()` antes de `params` e `searchParams`, sem `loading.tsx` acima; URL por `rota()` (`lib/rotas.ts`).

| Rota ou peça | Tela | Comportamento e estados |
| --- | --- | --- |
| `/incidentes/registrar-incidente` | TELA-112, 125 | Página (P-051). Solicitante por `ComboboxDePessoa` (ou irmão) com busca pela Data API; canal (opcional na tela, padrão `agente`), serviço, categoria (sem as sensíveis), título, descrição, impacto, urgência, grupo (só os atendidos), responsável. Prévia: prioridade pela matriz e **metas** de resposta e resolução (durações, como no TELA-112), por região viva; a definição se escolhe como em `privado.definicao_sla_aplicavel` (ativas do tipo e da métrica com prioridade nula ou igual; a do item, depois a com prioridade, depois o menor `id`). Ao escolher serviço, faixa "Mudança recente neste serviço" com "Marcar como causa" e "Possível causa marcada". Estados: erro de validação (faixa com link ao primeiro campo, nada se perde), recusa do servidor, sucesso (leva ao incidente), e "Incidente registrado, mas a mudança não foi vinculada." |
| `/incidentes/[numero]/assumir` | TELA-115 | **O GET só lê** (`ler_registro_do_atendimento`): número, título, prioridade, SLA, grupo, responsável. O POST chama `assumir_registro`; com outro responsável, o botão pede "Este registro está com Fulano. Assumir mesmo assim?" e chama `tomar_registro`. Estados: assumido; "Você não faz parte do grupo X e não pode assumir este incidente. Nada mudou." com "Ver minha fila"; encerrado; sem grupo. Invisível: 404 (0023, divergência 1) |
| Diálogo "Ajustar prioridade" | TELA-119 | Só para o coordenador (a ação some para os demais). Calculada e nova, motivo ("Escreva o motivo do ajuste."). Ajustado: "P1, ajustada por Nome" e "Voltar à calculada". Recusa: "Só o coordenador do grupo pode ajustar a prioridade fora da matriz. Altere o impacto ou a urgência, ou peça ao coordenador." |
| Aba Detalhes | | Impacto e urgência editáveis, por `alterar_impacto_e_urgencia`, só quando mudam (mesma regra de R0231-01) |
| Diálogo "Escalar" | TELA-120 | Dois rádios; funcional pede grupo e nível; hierárquico diz quem será avisado; motivo obrigatório; selo "Escalado" e "Escalado para coordenação". `54000`: "Muitos escalonamentos. Tente daqui a pouco." |
| Menu "Mais ações" | TELA-122 | "Declarar incidente grave", "Retirar", e no diálogo de resolver um grave sem PRB: "Vincule um problema ou peça ao coordenador para justificar o encerramento sem análise de causa.", com o campo para o coordenador |

`40001` usa a faixa "o registro mudou, atualize" e mantém o texto. `55P03` e `25000` (a trava do limite do escalonamento) viram "Tente de novo em instantes." em `lib/dados`, como no relato do portal. Leituras dos estados novos, sem chave nova em esquema estrito: "ajustada por" do último `prioridade_alterada` com `dados.ajuste` e o nome do ator (Data API); selo de `escalonamentos`; grave de `ler_registro_do_atendimento`; `sem_analise_de_causa` de `incidentes`. Atalho `N`: só fora de campo, com "Desligar atalhos de uma tecla" guardado em cookie (RN-773, WCAG 2.1.4). Acessibilidade e CSP: seção 5.

Design (só leitura): há quadros para as cinco telas; protótipo HTML só para 119 e 120. Divergências a decidir pelo Designer: (a) TELA-112 é diálogo em 1280 e aqui é página; (b) não há quadro para declarar e retirar grave, para a justificativa nem para desligar o atalho; (c) TELA-120 fala em "nível N2 ou N3" sem dado de origem; (d) "sem permissão" da TELA-115 só vale para quem vê o registro; (e) com o grupo restrito aos atendidos, a sugestão do serviço pode não aparecer. Rota própria aberta como diálogo (rotas interceptadas do Next): a verificar em `node_modules/next/dist/docs/` se o PO quiser.

### 17.5. Segurança

| Ataque pela Data API | Quem recusa |
| --- | --- |
| Rebaixar o piso, ou subir fora da matriz | `guardar_prioridade` (A1); o piso não tem `grant` de escrita |
| Desfazer o ajuste voltando à matriz | gatilho novo de registro ajustado |
| Gravar `prioridade_ajustada` ou motivo | sem `grant` de coluna |
| `ajustar_prioridade` sem coordenar | guarda da função |
| Escalar sem papel, sem ser do grupo, em laço, ou forjar `escalonamentos` | guarda, limite na função, tabela sem `grant` de escrita |
| Declarar grave em P3, sem coordenar, ou como coordenador por `update` | `trg_incidentes_grave_pela_funcao`, o papel e a faixa P1/P2 da função |
| Marcar "sem análise" e resolver | mesmo gatilho; `guardar_resolucao` |
| Registrar para outro lote de demonstração | perfil isolado: `tarefas_demo_isolado` (já hoje). Atendente real com pessoa ou grupo do lote: hoje **nada** recusa; passa a recusar `guardar_registro_de_incidente` |
| Atendente real move um incidente para grupo do lote (`PATCH` ou `atribuir_registro`) | `guardar_grupo_no_lote` |
| Vincular `causado_por` a CHG de outro lote | `privado.conferir_vinculo` (já hoje, para qualquer papel) |
| Escalar ou mover para grupo que não atende incidente | a conferência do destino em `escalar_registro` (a reatribuição não muda) |
| Registrar com categoria sensível | o mesmo gatilho |
| Ver CHG que não lê | a leitura é `invoker`; o `causado_por` exige `pode_ver_tarefa` do destino (`vinculos_insert`) |

O que o banco **não** recusa (riscos a aceitar): `insert` direto do atendente sem passar pela RPC (canal, solicitante inativo), como hoje; registro duplicado por duplo envio; qualquer atendente gera um P1 escolhendo impacto e urgência altos (sem marca de grave nem avisos, D-B12). **Residual de lote (R0024B-09):** fora do incidente, o `update` de grupo de outros tipos, e o responsável ou o serviço de outro lote, seguem sem conferência. Motivo para aceitar: o registro real movido continua com `lote_demo_id` nulo, e as restritivas `_demo_isolado` o escondem do perfil isolado; é inconsistência de cadastro, não exposição de dado real (PEND-589). Os e-mails de grave saem pelo modelo editável `aviso_conta_email` e contam no limite dos destinatários: uma rajada de declarações pode reter outros e-mails de um administrador (junto da PEND-580).

### 17.6. Casos de teste, ensaio e provas

Ensaio `qa/banco/incidente-registro.sql`, verificações `AIB`, fixtures `c2a00000`, sob `\if` das migrações da leva e antes do `configuracao.sql`; cria os próprios coordenadores, administradores e lotes. Verificação de "não apareceu" ou de recusa exige o caminho legítimo com `count(*) > 0`; ataque vai num bloco desfeito. O `fechado_em` antigo é montado com `session_replication_role = replica`. O grave das fixtures de AIB14 a AIB17 é declarado pela função, por um coordenador, em P2 (salvo o P1 da AIB14d). As partes que declaram grave com sucesso rodam só quando `privado.avisar_pessoas_com_tipo` existe (`\if`, como as ENT03 a ENT05), porque a Prova 25 remove a migração dela; o aviso do escalonamento é `insert` direto em `notificacoes_app` e não depende dela. Verificação nova não repete ataque coberto só por guarda antiga: se repetir, a prova antiga ganha o caso no mesmo commit (por isso o vínculo que falha, na AIB05b, usa uma CHG que a pessoa não vê, e não o estado da CHG, que é a Prova 174).

| Caso | O que prova | Onde |
| --- | --- | --- |
| CT-IN-B01 | Registrar pela RPC: prioridade da matriz, cinco canais, chaves fechadas, grupo não atendido, solicitante e categoria inválidos; `registrar_incidente` continua | AIB01 |
| CT-IN-B02 | Categoria sensível e lote trocado recusados no `insert` e no `update` de grupo; quem não insere recebe `42501`; demonstração dedicada registra | AIB02 |
| CT-IN-B03 | Prévia igual ao gravado (paridade com `privado.definicao_sla_aplicavel`) | unit e AIB03 |
| CT-IN-B04 | Página: erro sem perder texto, atalho fora de campo e desligado, `Ctrl+Enter` | unit e e2e |
| CT-IN-B05 | Mudança recente: janela, serviço afetado, CHG ilegível, lote nos perfis real e isolado, solicitante recusado | AIB04 |
| CT-IN-B06 | Causa vinculada; vínculo que falha não perde o incidente | AIB05 e e2e |
| CT-IN-B07 | TELA-115: GET não grava (contar chamadas no falso); estados | e2e |
| CT-IN-B08 | Tomar: esperado, concorrência por `dblink`, não membro (inclusive quem atende pelo grupo pai), sem responsável, aviso ao anterior e só a ele | AIB06 |
| CT-IN-B09 | Ajustar e voltar: papel, motivo, versão, estado, piso apagado, evento, relógios reclassificados | AIB07 |
| CT-IN-B10 | `PATCH` em ajustado recusado; SLA apaga a marca | AIB08 |
| CT-IN-B11 | Impacto e urgência: ajustado fica, piso respeitado, estado | AIB09 e unit |
| CT-IN-B12 | Diálogo, "ajustada por", "Voltar à calculada" | e2e |
| CT-IN-B13 | Funcional e hierárquico: efeitos, avisos, destino, sensível, sem coordenador, estado, limite | AIB10 |
| CT-IN-B14 | Sem papel e fora do grupo; `insert` direto; políticas de `escalonamentos` | AIB11 |
| CT-IN-B15 | Diálogo, selo, consumidores do tipo `escalado` (webhook, canal, andamento, linha do tempo) | AIB12 e e2e |
| CT-IN-B16 | P1 não nasce grave (RPC, `registrar_incidente`, `update` de urgência, SLA, correlação) e resolve sem PRB | AIB13 (sem prova: não há correção a tirar) |
| CT-IN-B17 | Declarar e retirar: papel, faixa, motivo, estado; recusa pelo `update` direto | AIB14 |
| CT-IN-B18 | Avisos uma vez, destinatários e lote, responsável | AIB15 |
| CT-IN-B19 | Resolver grave: sem PRB recusa, justificado passa, reabertura zera, alerta normalizado não resolve | AIB16 e unit |
| CT-IN-B20 | Guarda de sessão e do perfil isolado em cada função nova | AIB17 |
| CT-IN-B21 | axe, teclado, 360 e 1280, claro e escuro, zero violação de CSP | e2e |

Verificações citadas pelas provas:

| Id | O que confere |
| --- | --- |
| AIB02a, AIB02b | categoria sensível recusada pela RPC e pelo `insert` direto |
| AIB02c, AIB02d | atendente real não registra com solicitante, ou com grupo, do lote |
| AIB02e | solicitante sem papel de atendimento que insere incidente com grupo do lote recebe `42501`, não `23514` |
| AIB02f | atendente real não move incidente para grupo do lote (`PATCH` e `atribuir_registro`) |
| AIB04b, AIB04c | CHG fechada há 49 horas fora (a de 47 dentro); CHG sensível de outro grupo fora (a legível dentro) |
| AIB04d, AIB04e | atendente real não recebe a CHG do lote (e recebe a real); perfil isolado recebe a do lote e não a real |
| AIB05a, AIB05b | CHG legível e em estado que causa vincula; `mudanca_id` de CHG que a pessoa não vê: o incidente existe e `causa = 'falhou'` (chamada por `teste.exec`, para a sabotagem não abortar o arquivo) |
| AIB06a, AIB06b, AIB06c, AIB06d | duas tomadas com o mesmo esperado, por `dblink`: só a primeira grava; aviso ao anterior; responsável diferente do esperado não grava; quem atende só pelo grupo pai não toma |
| AIB06e | sem responsável e com esperado não nulo: `ja_assumido` com identificador e nome nulos, sem gravar |
| AIB07b, AIB07c, AIB07d, AIB07e | agente não ajusta; não volta; ajustar e voltar recusados em `resolvido` |
| AIB08a, AIB08b | volta à matriz por `PATCH` recusada; escrita do dono na prioridade apaga a marca e o motivo |
| AIB09c, AIB09d, AIB09e | baixar urgência não vai abaixo do piso; subir pela matriz não cria piso; recusado em `resolvido` |
| AIB10b, AIB10c, AIB10d, AIB10e | funcional recusa registro sensível; destino de outro lote; de outra finalidade; que não atende incidente. Cada grupo difere do bom só nesse ponto |
| AIB10f | o 11º escalonamento na hora é `54000` |
| AIB10g, AIB10h, AIB10i | hierárquico não avisa o autor coordenador; não avisa coordenador de outro lote (e avisa outro do mesmo); recusado em `resolvido` |
| AIB11a | responsável que não é do grupo não escala |
| AIB11c, AIB11d, AIB11e | solicitante não lê `escalonamentos`; sessão sem MFA não lê; perfil isolado não lê o de registro real (a mesma pessoa lê o do lote) |
| AIB13 | P1 por todas as portas sem marca, sem avisos, e resolve sem PRB |
| AIB14a, AIB14b, AIB14c, AIB14d, AIB14e | agente não declara; P3 recusado; coordenador não marca por `update`; retirar de P1 recusado; declarar em `resolvido` recusado |
| AIB15b, AIB15c | declarar de novo é `22023` sem aviso novo; coordenador e administrador de outro lote não são avisados (os do mesmo são) |
| AIB16a, AIB16b, AIB16c, AIB16d | grave sem PRB não resolve; agente não justifica; `insert` de `incidentes` com `sem_analise_de_causa` verdadeiro recusado (pelo `insert`: o `update` já é `42501` pelo `grant` de coluna); reaberto volta a exigir |
| AIB16e, AIB16f | alerta normalizado não resolve o grave declarado; justificar recusado em `resolvido` |
| AIB17a, AIB17b | conta inativa, e sessão anterior ao corte, recusadas em todas as funções novas |
| AIB17c a AIB17h | sem MFA, recusada cada uma das seis `definer` |
| AIB17i | perfil isolado, coordenador de grupo real, recebe `P0002` nas seis `definer` sobre registro real |

**Linhas de forma fixa e sabotagens.** Cada bloco traz a linha da migração e, depois de `-- vira`, o que a prova põe no lugar (`ain_linha`, que troca todas as ocorrências da linha inteira). Nada disso existe no repositório: são as linhas que a implementação precisa escrever (a Prova 329 segue o molde da 297).

```sql
-- 250 (20270104100000)
    raise exception 'categoria sensível no registro' using errcode = '23514';
-- vira:     null;
-- 251 (20270104100000)
    raise exception 'solicitante de outro lote no registro' using errcode = '23514';
-- vira:     null;
-- 328 (20270104100000)
    raise exception 'grupo de outro lote no registro' using errcode = '23514';
-- vira:     null;
-- 329 (20270104100000)
create trigger trg_tarefas_registro_guardar after insert on public.tarefas
-- vira: create trigger trg_tarefas_registro_guardar before insert on public.tarefas
-- 331 (20270104100000)
    raise exception 'grupo de outro lote no incidente' using errcode = '23514';
-- vira:     null;
-- 252 (20270104100000)
  exception when insufficient_privilege or check_violation or foreign_key_violation or no_data_found then
-- vira:   exception when division_by_zero then
-- 338 (20261205150000 e 20261230100300; R0024B-16, nenhuma migração da leva)
    raise exception 'vínculo entre demonstração e registro real' using errcode = '23514';
-- vira:     null;
-- 253 (20270104100100)
language plpgsql stable security invoker set search_path = '' -- ler_mudancas_recentes
-- vira: language plpgsql stable security definer set search_path = '' -- ler_mudancas_recentes
-- 254 (20270104100100)
      or (t.estado = 'fechada' and t.fechado_em >= now() - interval '48 hours'))
-- vira:       or t.estado = 'fechada')
-- 330 (20270104100100)
       and t.lote_demo_id is not distinct from v_lote -- lote da leitura
-- vira:        and true
-- 255 (20270104100200)
   where p.id = old.responsavel_id and p.ativo; -- aviso ao substituído
-- vira:    where false;
-- 256 (20270104100200)
  if v.responsavel_id is distinct from p_responsavel_esperado then -- tomar_registro
-- vira:   if false then
-- 257 (20270104100200)
  if not privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) then -- tomar_registro
-- vira:   if false then
-- 258 (20270104100300; duas ocorrências)
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- prioridade
-- vira:   if false then
-- 259 (20270104100300)
    raise exception 'prioridade ajustada só muda pela função' using errcode = '23514';
-- vira:     null;
-- 260 (20270104100300)
    v_nova := least(v_matriz, coalesce(v.piso_de_prioridade, v_matriz)); -- piso
-- vira:     v_nova := v_matriz;
-- 264 (20270104100300)
  update public.tarefas set piso_de_prioridade = v.piso_de_prioridade where id = v.id; -- repõe o piso
-- vira:   null;
-- 324 (20270104100300)
    new.prioridade_ajustada := false; new.motivo_ajuste_prioridade := null; -- fora da sessão
-- vira:     null;
-- 261 (20270104100400)
  if not (privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) or privado.coordena_grupo(v.grupo_atribuido_id)) then -- escalar
-- vira:   if false then
-- 262 (20270104100400)
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('escalar:' || v_uid::text, 3600, 10, false) l;
-- vira:   v_cabe := true;
-- 318 (20270104100400)
    if v.sensivel then -- funcional
-- vira:     if false then
-- 337 (20270104100400)
         and (v_dedicada or g.lote_demo_id is not distinct from v.lote_demo_id) -- destino: lote
-- vira:          and true
-- 336 (20270104100400)
         and g.finalidade = 'atendimento' -- destino: finalidade
-- vira:          and true
-- 335 (20270104100400)
         and privado.nivel_grupo_tipo(g.id, 'incidente') >= 2 -- destino: atende
-- vira:          and true
-- 325 (20270104100400)
       and p.id <> v_uid -- hierárquico: sem o autor
-- vira:        and true
-- 326 (20270104100400)
       and p.lote_demo_id is not distinct from v.lote_demo_id -- hierárquico: lote
-- vira:        and true
-- 320 (20270104100400)
  for select to authenticated using (privado.pode_ler_interno(tarefa_id)); -- escalonamentos_select
-- vira:   for select to authenticated using (true);
-- 321 (20270104100400)
  as restrictive for all to authenticated using (privado.mfa_satisfeito()); -- escalonamentos_mfa
-- vira:   as restrictive for all to authenticated using (privado.mfa_satisfeito() or true);
-- 263 (20270104100500)
      raise exception 'gravidade só pela função' using errcode = '42501';
-- vira:       null;
-- 332 (20270104100500)
      raise exception 'justificativa só pela função' using errcode = '42501';
-- vira:       null;
-- 265 (20270104100500; duas ocorrências)
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- grave
-- vira:   if false then
-- 266 (20270104100500)
  if p_grave and v.prioridade not in ('P1', 'P2') then -- faixa para declarar
-- vira:   if false then
-- 333 (20270104100500)
  if not p_grave and v.prioridade = 'P1' then -- faixa para retirar
-- vira:   if false then
-- 268 (20270104100500)
  if i.incidente_grave = p_grave then -- mesmo valor
-- vira:   if false then
-- 327 (20270104100500)
       and p.lote_demo_id is not distinct from v.lote_demo_id -- grave: lote
-- vira:        and true
-- 323 (20270104100500)
    update public.incidentes set sem_analise_de_causa = false where id = new.id; -- reabertura
-- vira:     null;
-- 267 (20270104100500, cópia de guardar_resolucao)
  if i.incidente_grave and not i.sem_analise_de_causa and not exists (
-- vira:   if false and not exists (
-- 334 (20270104100300 a 100500; seis ocorrências, uma por função da tabela da 17.2)
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
-- vira:   if false then
-- 269 (20270104100300 a 100500; seis ocorrências; sai só o trecho do MFA)
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
-- vira:   if auth.uid() is null or not privado.usuario_ativo() or not privado.eh_atendente() then
```

A guarda de sessão das três `invoker` (registrar, ler mudança, tomar) tem a mesma forma, com o nome da função em comentário no fim da linha, para a 269 não a trocar; a RLS restritiva já a repete, e não há prova própria. A conferência de permissão antes da trava repete a de depois, também sem prova própria.

Conjuntos esperados (`provar_sem` exige o conjunto exato, em ordem `LC_ALL=C`):

| Prova | Falham | Por que não passa no vazio |
| --- | --- | --- |
| 250 | AIB02a AIB02b | a categoria é ativa e do tipo: só a marca sensível a distingue |
| 251 | AIB02c | grupo real e atendido; só o solicitante é do lote |
| 252 | AIB05b AIB05c AIB05d | o mesmo caso com CHG legível vincula (AIB05a) |
| 338 | AIB05d AIB05e | a CHG do lote é legível e está em estado que causa: só o lote a barra |
| 253 | AIB04c | como `definer` a RLS não vale e a CHG sensível aparece |
| 254 | AIB04b | a de 47 horas continua na lista |
| 255 | AIB06b | a tomada em si continua aceita |
| 256 | AIB06a AIB06c AIB06e AIB18c AIB18d | o responsável e o esperado diferem nos três (na AIB06a, a segunda conexão lê o responsável novo depois da trava); a AIB18c e a AIB18d leem as chaves das mesmas tomadas |
| 257 | AIB06d | a pessoa atende pelo grupo pai: nenhuma outra camada recusa |
| 258 | AIB07b AIB07c | o agente atende o registro e é do grupo |
| 259 | AIB08a | `guardar_prioridade` aceita a volta à matriz |
| 260 | AIB09c | o piso é mais urgente que a matriz da fixture |
| 261 | AIB11a | o responsável passa em `pode_atender_tarefa` |
| 262 | AIB10f | os dez primeiros passam nos dois casos |
| 263 | AIB14c | quem tenta é o coordenador, que `guardar_incidente` aceita |
| 264 | AIB09d | a fixture começa sem piso |
| 265 | AIB14a AIB16b | o agente atende o registro |
| 266 | AIB14b | o coordenador declara P2 (caminho legítimo) |
| 267 | AIB16a AIB16d | o reaberto também depende da recusa; nenhuma verificação antiga cobre grave sem PRB (conferido) |
| 268 | AIB15b | a primeira declaração avisou (`count(*) > 0`) |
| 269 | AIB17c AIB17d AIB17e AIB17f AIB17g AIB17h | com MFA, as seis aceitam |
| 328 | AIB02d | o solicitante é real; só o grupo é do lote |
| 329 | AIB02e T029b x029n | o `before` responde antes da RLS |
| 330 | AIB04d | a RLS deixa o atendente real ver a CHG do lote (conferido) |
| 331 | AIB02f | o mesmo movimento para grupo real é aceito |
| 332 | AIB16c | o `insert` de `incidentes` tem `grant` de tabela |
| 333 | AIB14d | retirar de P2 é aceito |
| 334 | AIB07d AIB07e AIB09e AIB10i AIB14e AIB16f | cada verificação chama uma função só, num registro que ela aceitaria aberto: cada guarda é provada pela sua |
| 335, 336, 337 | AIB10e; AIB10d; AIB10c | o grupo difere do destino aceito num ponto só |
| 318 | AIB10b | o autor é membro direto do grupo restrito e passa na trava sensível |
| 320, 321 | AIB11c; AIB11d | há linha em `escalonamentos` que o agente lê |
| 323 | AIB16d | antes de reabrir, a justificativa permitia resolver |
| 324 | AIB08b | o registro estava ajustado |
| 325, 326 | AIB10g; AIB10h | outro coordenador do mesmo lote é avisado |
| 327 | AIB15c | os destinatários do mesmo lote são avisados |

**Sem prova, por redundância (C11).** A linha do lote nas `definer` (`not privado.tarefa_do_lote`) e a restritiva `escalonamentos_demo_isolado` repetem `privado.passa_trava_sensivel`, que já recusa o perfil isolado em registro real por dentro de `pode_atender_tarefa` e de `pode_ler_interno`: tirar só uma delas não mudaria nada. As duas ficam (a restritiva é exigida por `w014k` e `x014p`), e a AIB17i e a AIB11e conferem o comportamento. Os números 319 e 322 ficam livres.

Os números 318 a 327 não aparecem em `specs/`, `docs/` nem `qa/` deste ramo (a confirmar na integração).

Provas antigas a ajustar no mesmo commit:

| Prova | Ajuste | Conjunto depois |
| --- | --- | --- |
| 176, 177 | sabotam também a cópia nova de `guardar_resolucao` (senão passam sem a correção) | o mesmo |
| 179 | tira também a linha da Prova 263 (senão o gatilho novo recusa o agente e ela passa no vazio) | AIB14c AIN07a |
| 13 | entram as verificações de sessão anterior ao corte | ganha AIB17b |
| 77 | entram as de conta inativa (`eh_atendente` passa a valer para a conta inativa) | ganha AIB17a |
| 299 e AIN10 | as funções novas que gravam entram na `LISTA_C17` (as `definer` de ação e o gatilho da reabertura) | o mesmo |

A `AIN07d` troca o `update` direto de `incidente_grave` por `definir_incidente_grave`. A regressão completa roda no portão, porque verificações novas podem entrar no conjunto de outra prova antiga. Onde o alvo não se confirmar no ensaio (outra camada recusa antes), a prova troca de caso ou é declarada redundante (C11).

**O que rodou num protótipo (depois do G1).** Migração só na pasta temporária da sessão, com a guarda do registro `after insert`, `guardar_grupo_no_lote`, a leitura de mudança recente, `trg_incidentes_grave_pela_funcao`, a coluna `sem_analise_de_causa` e a cópia de `guardar_resolucao`; sem as funções de ação, sem o arquivo AIB e sem `provar-regressao.sh`.

- `qa/banco/rodar.sh`: 3089 de 3090; só `AIN07d` falha, como previsto. `REG58`, `a11`, `LIM13d`, `x029n` e `T029b` passam, e `AIN10` também.
- Com a guarda em `before insert`: falham `x029n`, `T029b` e `AIN07d`.
- Sem as recusas de `guardar_incidente` e sem o gatilho novo: só `AIN07a` (e não `AIN07d`). Com a linha do grave de `guardar_resolucao` sabotada: só `AIN07d`.
- Sonda com dois perfis: o atendente real recebe as CHG reais (implementação e fechada há 47 horas, não a de 49) e não a do lote, que a RLS o deixa ver; o isolado recebe só a do lote. `meu_lote_demo()` e `instalacao.demo_dedicada` sem `grant` a `authenticated`. `causado_por` entre lotes, `PATCH` e `atribuir_registro` para grupo do lote e solicitante do lote: `23514`. Quem não insere, com grupo do lote: `42501`. `insert` de `incidentes` com `sem_analise_de_causa` verdadeiro: `42501`.

e2e: falso novo `tests/e2e/incidente-registro-falso.mjs` (ou ampliação do de atendimento), com o mesmo roteamento por id e os formatos das RPCs; roda em `E2E_SO_ATENDIMENTO=1`.

### 17.7. Decisões abertas ao PO

| Nº | Pergunta | Recomendação | Trade-off |
| --- | --- | --- | --- |
| D-B1 | "Mudança recente": 7 dias (RF-IN21) ou 48 horas (RF-141 e TELA-125)? E só fechadas? | 48 h, mais as que estão em implementação ou revisão | 7 dias acha mais causas tardias e gera mais ruído; só fechadas perde a causa mais provável. A frase "decidido na 0023" cobria a visibilidade, não o prazo |
| D-B2 | Registrar direto em grupo que a pessoa não atende (o do serviço, RN-157)? | Não: só os atendidos; a tela avisa qual é o do serviço e a pessoa reatribui | Um passo a mais; a alternativa exige RPC `definer` e refazer a RLS dentro dela |
| D-B3 | "Gestor" no escalonamento hierárquico e níveis N2/N3 | Avisa os coordenadores do grupo; nível é rótulo escolhido por quem escala | Não há dado de gestor nem de nível em `grupos`; criar pede cadastro e tela |
| D-B4 | Quem ajusta, declara e justifica: só o coordenador, ou também o administrador? | Só o coordenador (RF-221, RF-087) | Grupo sem coordenador fica sem essas ações até alguém ser nomeado |
| D-B5 | Baixar a prioridade retira a marca de grave? Pode retirar de um P1? | Não e não | Retirar pede a ação do coordenador depois de baixar a prioridade |
| D-B6 | Justificativa "sem análise de causa" nesta leva? | Sim (RN-177) | Custa recopiar `guardar_resolucao` e ajustar duas provas |
| D-B7 | Categoria sensível no registro: recusar ou tornar o registro sensível? | Recusar (como `classificar_registro`) | **Depois da leva não há caminho para abrir incidente sensível**: o relato do portal não pede categoria e nada no banco marca um incidente como sensível pela categoria (só o carrinho copia a lista sensível, para itens). Marcar no registro pede grupo restrito e a PEND-379 (PEND-587) |
| D-B8 | Atalho `N` agora? | Sim, com desligar por cookie | Preferência por aparelho, não por pessoa; RF-431 é Fase 2 no mapa |
| D-B9 | TELA-112 como diálogo sobre a tela atual? | Página agora | Perde o "voltar onde estava"; rota interceptada é superfície nova |
| D-B10 | Entregar em duas (B1: registrar, mudança, assumir; B2: prioridade, escalonamento, grave)? | Sim | Dois portões; cada um menor. Provas de B1: 250 a 257 e 328 a 331; de B2: 258 a 269, 332 a 337, 318, 320, 321 e 323 a 327 |
| D-B11 | Marcar os P1 já abertos como graves na migração? | Não | Ficam sem a marca; marcar dispararia avisos ou travaria resoluções em andamento |
| D-B12 | P1 nasce grave e passa a exigir PRB ou justificativa para resolver (RN-175 com RN-177)? | **Não: grave é só o declarado** | A RN-175 fica cumprida só para o grave declarado e o P1 não declarado resolve sem PRB (PEND-588). A alternativa isentaria todo P1 do limite de e-mail, mudaria a atribuição por violação de SLA e o `assumir`, e faria todo P1 depender do coordenador |

Premissas que valem sem resposta: P-580 a P-587.

**Decididas em 2026-12-22 pelo orquestrador, por delegação do Product Owner:** D-B1 a D-B12 conforme a recomendação de cada linha (B em duas entregas, B1 e B2; nenhum P1 antigo remarcado). **A D-B12 foi mudada e decidida em 2026-12-22, depois do G1 (R0024B-02):** P1 não nasce grave; grave é só o declarado por `definir_incidente_grave`, pelo coordenador (D-B4), em P1 ou P2, com motivo. O PO pode rever qualquer uma antes do release (registro nas PEND-580 e PEND-588).

### 17.8. Premissas e pendências propostas

| Id | Premissa |
| --- | --- |
| P-580 | Mudança recente: 48 horas, mais implementação e revisão (D-B1) |
| P-581 | Registro só em grupo atendido; o grupo de triagem da RN-157 não é aplicado pela tela (D-B2) |
| P-582 | Escalonamento hierárquico avisa só coordenadores, no app; N2 e N3 são rótulos (D-B3) |
| P-583 | Coordenador é o de `privado.coordena_grupo`; o administrador só mantém o que a A1 já lhe dá (D-B4) |
| P-584 | A marca de grave não cai sozinha; nenhum P1 é marcado sem declaração, antigo ou novo (D-B5, D-B11) |
| P-585 | Categoria sensível não entra no registro pela sessão; incidente sensível não tem caminho de abertura (D-B7) |
| P-586 | Página própria no lugar do diálogo; atalho desligável por cookie (D-B8, D-B9) |
| P-587 | Só o grave declarado exige PRB ou justificativa para resolver, e só na resolução por pessoa (D-B12) |

| Id | Pendência proposta |
| --- | --- |
| PEND-580 | Canal do Teams na declaração manual de grave que não muda responsável (hoje só sai com um evento que `destinos_de_canal` já conhece), e e-mail do aviso direto contando no limite por hora (RN-175 pede sem agrupamento) |
| PEND-581 | Do RF-087 ficam fora o aviso de indisponibilidade no portal e "Me avisar quando resolver" (RN-176, RF-016, PEND-122); painel e lembrete seguem na PEND-504 |
| PEND-582 | E-mail do escalonamento (RN-328) |
| PEND-583 | Quadros de gravidade, justificativa e desligar atalho; diálogo da TELA-112 |
| PEND-584 | Grupo do serviço e de triagem aplicado no registro (RN-157; resto da PEND-091) |
| PEND-585 | Idempotência do registro contra duplo envio |
| PEND-586 | Preferência de atalhos no perfil, no lugar do cookie |
| PEND-587 | Não há caminho para abrir incidente sensível (nem portal, nem atendimento põe categoria sensível no registro); junto da PEND-379 (R0024B-08) |
| PEND-588 | P1 não declarado não é grave: sem marca, avisos ou atribuição, e resolve sem PRB (RN-175 só para o declarado). PO rever (D-B12, R0024B-02) |
| PEND-589 | Lote de demonstração não conferido no `update` de grupo dos outros tipos, nem no responsável e no serviço (R0024B-09) |

P-588 e P-589 ficam de reserva. Pendências que a leva fecha: PEND-382; PEND-091 e PEND-120 em parte (atendente); PEND-380 e PEND-447 só para incidente inserido pela sessão (`registrar_incidente` passa pelo mesmo gatilho). Texto para `docs/00-controle`: estas linhas, na integração.

### 17.9. Estimativa e critérios de aceite

Dias de squad, com ensaio, provas, e2e e documentação, sem rodadas de revisão: **B1 2,5 dias, B2 3,5 dias**, total 6 (o recorte dizia 4; o que cresceu foi grave, impacto e urgência, e as provas). A estimativa não foi refeita depois do G1, que quase dobrou o número de provas (de 20 para 38). Versão a definir na integração. Documentação: README, CHANGELOG (inclui a mudança de resultado da R10), `AGENTS.md` (gatilhos novos, linhas das provas, cópia de `guardar_resolucao`), `docs/manutencao.md` se mudar operação.

1. **Dado** um atendente e o solicitante ao telefone, **quando** registra com impacto e urgência médios, **então** o incidente nasce P3, canal telefone, com os prazos das metas mostradas.
2. **Dado** uma CHG fechada ontem no serviço e legível, **quando** escolhe o serviço e marca como causa, **então** o incidente nasce "Causado por CHG..."; a CHG que ele não lê não aparece.
3. **Dado** o link de assumir, **quando** só é aberto, **então** nada muda; com outro responsável, assume depois de confirmar e o anterior é avisado.
4. **Dado** um agente, **quando** tenta prioridade fora da matriz, grave ou "sem análise" por qualquer caminho, **então** o banco recusa.
5. **Dado** o coordenador, **quando** ajusta P3 para P2 com motivo, **então** os relógios são reclassificados, aparece "ajustada por" e mudar a urgência não altera a prioridade.
6. **Dado** um P1 ou P2, **quando** o coordenador o declara grave com motivo, **então** os avisos saem uma vez e ele só resolve com PRB ou justificativa. **Dado** um P1 não declarado, **então** não tem a marca e resolve como hoje.
7. **Dado** o escalonamento hierárquico, **então** o coordenador é avisado com o motivo, o selo aparece e nada mais muda.

A verificar, além da seção 13: se `guardar_registro_de_incidente` muda fixtures do e2e (o ensaio antigo passou no protótipo, 17.6); o aviso ao administrador quando o grupo não tem coordenador; andamento da 0025, linha do tempo e canal com o tipo `escalado`; a AIB16e (alerta normalizado num grave declarado); os conjuntos esperados marcados como previstos na 17.6.

**Confirmado pelo orquestrador em 2026-12-22, por delegação do PO:** declarar e retirar grave (P1 e P2) e justificar sem análise de causa são só do coordenador do grupo (D-B4); a D-B5 fica como reescrita. Provas da leva B: 250 a 269 e, a partir daí, 318 em diante (R0024B-15: as que a emenda numerava 270 a 279 são as 328 a 337, e a do `causado_por` entre lotes, a 338) (a 0027 usa 190 a 209 e 270 a 279; a correção da 0.30.1 usa 316 e 317).

### 17.10. Resposta ao G1

| Achado | O que mudou | Onde |
| --- | --- | --- |
| R0024B-01 (C-B1) | Leitura continua `invoker` e não chama `meu_lote_demo()`: lote por `perfis.lote_demo_id` sob `perfil_demo_isolado()`; verificação dos dois perfis (AIB04d, AIB04e) e Prova 330 | 17.3, 17.6 |
| R0024B-02 (C-B2) | D-B12 mudada: P1 não nasce grave (também no RF-IN25 da 4.2). Limite de e-mail, atribuição por SLA, `assumir`, `REG58`, `a11` e `LIM13d` ficam como estão; trade-off escrito e PEND-588 | 17.3, 17.7, 17.8 |
| R0024B-03 (C-B3) | Guarda do registro `after insert`; AIB02e (`42501` para quem não insere) e Prova 329 (volta a `before`; `x029n` e `T029b` falham) | 17.3, 17.6 |
| R0024B-04 (C-B3) | Deixa de existir: o gatilho de P1 automático saiu da emenda | 17.3 |
| R0024B-05 (C-B4) | Estados por função; destino do funcional atende incidente (`nivel_grupo_tipo >= 2`); lote dos coordenadores no hierárquico; AIB07d, AIB07e, AIB09e, AIB10e, AIB10h, AIB10i, AIB14e, AIB16f; Provas 334, 335 e 326 | 17.2, 17.3, 17.6 |
| R0024B-06 (C-B5) | Provas refeitas com a linha literal de cada alvo; `AIB16c` pelo `insert`; 260 e 263 e 266 separadas (264, 332, 333); 179 ajustada | 17.6 |
| R0024B-07 (C-B5) | Provas 330, 336, 337, 318, 320, 321 e 323 a 327 para os controles sem prova; lote nas `definer` e restritiva de demonstração declarados redundantes (C11); arquivo sob o `\if` das migrações da leva | 17.6 |
| R0024B-08 (C-B6) | Texto da D-B7 corrigido (não há caminho para incidente sensível) e PEND-587 | 17.7, 17.8 |
| R0024B-09 (C-B7) | `guardar_grupo_no_lote` no `update` de grupo do incidente (AIB02f, Prova 331). `causado_por` entre lotes já é recusado por `conferir_vinculo` (correção ao achado, conferida no protótipo). Residual dos outros tipos aceito com o motivo, PEND-589 | 17.3, 17.5 |
| R0024B-10 (C-B6) | A regra do grave vale para a resolução por pessoa; efeito sobre o alerta normalizado descrito | 17.3 |
| R0024B-11 (C-B8) | Permissão conferida antes e depois da trava; `55P03` e `25000` com mensagem; e-mail dos administradores junto da PEND-580 | 17.2, 17.4, 17.5 |
| R0024B-12 (C-B8) | Retorno de `tomar_registro` com identificador e nome anuláveis, mensagem da tela e AIB06e | 17.3, 17.6 |

### 17.11. Evidências e desvios da entrega B1

Medidas neste ramo (Postgres 16 local, Supabase e Auth falsos; nada foi conferido num projeto real):

| Conferência | Resultado |
| --- | --- |
| `npm run db:ensaio` | 3211 de 3211 (dentro de `npm run teste:entrega`, saída 0); `incidente_registro` com 43 verificações |
| Provas 250 a 257, 328 a 331, 338, mais 13, 77, 174, 297 e 299 | cada uma falhou exatamente nas verificações esperadas (a 256 foi repetida depois de somar AIB18c e AIB18d ao esperado); depois, mais 59 (19 a 30, 47, 48, 64, 115 a 117, 119, 123, 125, 170 a 182, 270 a 279 e 284 a 298, as da lista que existem) passaram. `PROVAS_DESDE` escolheria as 299 porque `rodar.sh` mudou: a regressão completa não rodou |
| `npm run test:cobertura` | 2395 testes, 123 arquivos, pisos cumpridos |
| e2e `E2E_SO_ATENDIMENTO=1` | 856 verificações, 0 falhas (TELA-112 e TELA-115 com axe e CSP em 1280 e 360, claro e escuro) |
| e2e `E2E_SO_ADMINISTRACAO=1` | 717 verificações, 0 falhas; a primeira execução teve 1 falha intermitente ("aviso da edição não salva"), que não se repetiu |

Desvios:

- AIB18a a AIB18d, a mais que a 17.6, fixam as chaves das respostas lidas por esquema estrito; AIB17c prova o segundo fator nas três funções, sem prova de regressão própria.
- `mudanca_id` que não é CHG é recusado por conferência do tipo dentro do bloco da causa e sai como `causa = 'falhou'`.
- `privado.avisar_responsavel_substituido` confere `new.responsavel_id = auth.uid()` no corpo; o `when` do gatilho exige só os dois responsáveis preenchidos e diferentes.
- "Registrar incidente" e a tecla N ficam nas páginas da fila, não na moldura: a tecla vale só nelas.
- A prévia mostra durações (metas), e a falha na leitura de mudança recente esconde a faixa sem aviso.
- As duas escritas das telas novas passam por `LIMITES.escritaDoConsole`. O "Assumir" que já existia no detalhe continua sem esse limite.
- A TELA-115 sem leitura interna não leva ao portal.
- O e2e não cobre a TELA-115 de registro sem grupo nem a recusa de quem não é do grupo ao clicar (a recusa do banco é a AIB06d); a AIB18 não fixa as chaves da resposta `ja_responsavel`.
- A lista da busca de solicitante e as leituras de referência novas foram conferidas só contra os `grant` e as políticas das migrações e o falso; num projeto, a verificar.

Textos para `docs/00-controle` (só propostos): RF-IN20 a RF-IN22 implementados na entrega B1.

Pendências propostas (sem número, para quem integra): atalho N fora das filas; o "Assumir" do detalhe no limite de escrita e com confirmação de tomada; a faixa de mudança recente com aviso quando a leitura falha.


### 17.12. Evidências e desvios da entrega B2

Medidas neste ramo (Postgres 16 local, Supabase e Auth falsos; nada foi conferido num projeto real).

| Conferência | Resultado |
| --- | --- |
| `npm run db:ensaio` | 3817 de 3817; `incidente_registro` com 99 verificações (AIB20a confere as leituras da tela sob a RLS da agente) |
| Provas 258 a 269, 318, 320, 321, 323 a 327 e 332 a 337, mais 13, 25, 77, 176, 177 e 179 | cada uma falhou exatamente nas verificações esperadas. Antes, a 264 passava no vazio (a AIB09d não conferia o piso) e a 325 derrubava também a AIB10h (a contagem de avisados); as duas verificações foram corrigidas e as provas, repetidas |
| `npm run test:cobertura` | 2866 testes, pisos cumpridos |
| e2e `E2E_SO_ATENDIMENTO=1` | não rodou nesta entrega: o `node_modules` do worktree de integração aponta para o do ramo principal, e o Turbopack recusa o build fora dele. Roda no ponto de controle, depois do merge |

Desvios:

- A ATD10a (spec 0023) passou de 5 para 7 passadas da conferência interna. Desde a 0.42.2 a régua, `pode_ler_interno`, ficou cerca de três vezes mais barata, e a fila ainda paga `pode_ver_tarefa` pela RLS. Com a máquina carregada, a razão medida ficou entre 5,5 e 6 sem mudança de regra. Fica para a revisão R19.
- As migrações levam a data da entrega: `20270114100200_ajustar_prioridade`, `20270114100300_escalar_registro` e `20270114100400_tratar_incidente_grave`, no lugar de `20270104100300` a `20270104100500`. Elas vêm depois de todas as migrações já integradas e mantêm a ordem entre si.
- A guarda de sessão, da conta, do segundo fator e do perfil isolado nas seis funções novas usa os identificadores `AIB19z` e `AIB19a` a `AIB19i`, não `AIB17a` a `AIB17i`: a entrega B1 já usava `AIB17a` a `AIB17c`. A Prova 13 ganha `AIB19b` e a Prova 77, `AIB19a`. A Prova 269 espera `AIB19c` a `AIB19h`, e o seu nome continua sendo "sem MFA nas seis `definer`".
- A Prova 177 tira a recusa "há tarefas abertas" também da cópia nova de `privado.guardar_resolucao`. Com as duas cópias sabotadas, a verificação `AIN04b` é a única que falha.
- A Prova 176 tira o código e a solução também da cópia nova.
- A Prova 179 tira também a linha da gravidade só pela função.
- O aviso do escalonamento hierárquico é inserido em `notificacoes_app` sem passar por `avisar_pessoas_com_tipo`. Por isso as verificações do aviso do grave (AIB14f e AIB15a a AIB15c) rodam sob `\if :aib_tem_aviso`, e as do escalonamento rodam sempre.
- Os textos de recusa saem de `MENSAGENS_DO_ATENDIMENTO`. Quem decide é o banco; a tela só esconde o que a pessoa não pode pedir (`acoesDaB2`, em `lib/dominio/atendimento/b2.ts`, um módulo sem Zod).
- O selo do cabeçalho e a lista de ações vêm de `lerEstadoDaB2`. Essa função lê pela Data API, e sob a RLS da pessoa, quatro coisas: a justificativa, a marca de sensível, o autor do último ajuste e o último escalonamento. Se essa leitura falha, a página esconde as ações novas e registra `atendimento.estado_b2_falhou` no log; o resto da página continua.
- Impacto e urgência saem da aba Detalhes num formulário separado. Ele só é enviado quando um dos dois mudou.

Textos para `docs/00-controle` (apenas propostos): RF-IN23 a RF-IN25 foram implementados na entrega B2.

---

## 18. Emenda da leva C: comunicação (2026-12-28)

Esta seção é o contrato da leva C, pedido pelo item 1.1 antes do código (R3). As migrações começam depois de `20270114101100`; os números de prova, PEND e caso saem das listas vivas do ramo nesta data.

### 18.1. O que já existe e o corte

| Id | Situação no ramo | Decisão |
| --- | --- | --- |
| RF-IN34 | Já entregue pela spec 0027 (TELA-122, `DialogoDeCriarProblema` no menu do incidente, prévia `preparar_problema` sem copiar o restrito) | Nada a fazer aqui; o CT-IC07 confere que o menu continua oferecendo |
| RF-IN35 | `aprovacoes_select` abre a APR a quem vê o registro, mas o nome do aprovador depende da leitura de `perfis` | **C1**: leitura própria, forma fixa |
| RF-IN33 | `vincular_artigo` existe; não há leitura do erro conhecido por serviço nem a resposta de que o solicitante lê o artigo (`privado.artigo_legivel_por` não é executável pela sessão) | **C1**: leitura própria; vincular e responder usam o que existe |
| RF-IN32 | `participantes_tarefa` tem o papel `observador`, só com `participantes_select`; o gatilho de sincronização só mexe em solicitante e responsável, então o observador sobrevive à atualização do registro | **C2**: duas RPCs `security definer` |
| RF-IN31 | O vínculo `pai_filho` existe; não há cópia da resposta nem resolução em cascata | **C2**: RPC `security definer` que muda o estado de tarefa alheia (entra em `LISTA_C17`) |
| RF-IN30 | Nada | **Fase 2** (PEND-635): tabela nova com as duas restritivas, aviso interno no sino, inclusão nas funções da LGPD e um seletor que não revele quem lê o interno |

C1 e C2 têm versão, portão e revisão próprios. A menção sai do go-live: a nota continua aceitando `@nome` como texto, sem aviso nem gravação à parte.

### 18.2. C1: contratos

Migração `20270114101200_cria_leituras_da_leva_c.sql`, só leituras:

- `public.ler_aprovacoes_do_registro(p_tarefa_id bigint) returns jsonb`, `security definer`, `stable`. Guarda na primeira linha do corpo, igual à da B2: sessão, conta ativa, MFA e atendente, senão `42501`. Registro que a pessoa não vê (`privado.pode_ver_tarefa`) ou fora do lote do perfil isolado (`privado.passa_restritiva_do_lote`) devolve `null`. Resposta: lista ordenada por conjunto, nível e id, cada item com `numero`, `nivel`, `conjunto`, `estado`, `aprovador` (nome), `delegado_de` (nome ou `null`), `decidido_em` e `canal`. Sem comentário da decisão (a TELA-042 é o lugar dele) e sem id de pessoa.
- `public.erros_conhecidos_do_registro(p_tarefa_id bigint) returns jsonb`, `security definer`, `stable`, mesma guarda e mesmo `null`. Lê o `servico_id` do registro; sem serviço, lista vazia. Devolve até 3 artigos `erro_conhecido` e `publicado` do serviço, da publicação mais recente para a mais antiga, que a pessoa lê pela base (`privado.pode_ler_artigo_interno`) e que passam o filtro do lote da base (`a.lote_demo_id is not null or not privado.perfil_demo_isolado()`). Cada item tem `id`, `numero`, `titulo`, `contorno` e `legivel_pelo_solicitante`. Esse campo vale `privado.artigo_legivel_por(artigo, solicitante)` e é falso sem solicitante. Registro sensível devolve a lista vazia: o artigo do serviço diria o assunto a quem só vê o número.

Na tela (TELA-106):

- A aba Aprovações entra depois de SLA e só aparece quando a lista não é vazia. O endereço `?aba=aprovacoes` sem aprovação mostra "Nenhuma aprovação neste registro." A leitura falha com a faixa de erro da aba, sem derrubar a página.
- A faixa de erro conhecido (TELA-131) fica acima das abas, no máximo uma por artigo, e só aparece com o incidente aberto. Ela oferece:
  - "Ver artigo": leva à página do artigo na base.
  - "Vincular": chama `vincular_artigo` e gasta `LIMITES.escritaDoConsole`.
  - "Usar o contorno na resposta": só aparece com `legivel_pelo_solicitante`. Leva à aba Atividade com o contorno no editor de nota pública. Nada é enviado sem a pessoa enviar.

### 18.3. C2: contratos

A cópia está na migração `20270114101300_cria_copia_do_incidente.sql`, entregue na 0.46.0. A resposta e a resolução em massa vão numa migração seguinte, a `20270114101400`, na entrega C2b.

- `public.incluir_em_copia(p_tarefa_id bigint, p_usuario_id uuid, p_id_correlacao uuid default null) returns jsonb` e `public.retirar_de_copia(...)`, `security definer`.
  - Guarda: a da B2. Depois, `privado.pode_atender_tarefa` (`42501`), registro sensível (`23514`, RN-036) e a trava da linha do registro com `for no key update`.
  - Ao incluir: pessoa ativa, não anonimizada e do mesmo lote do registro (`22023`, `detail` `lote`). O teto de 10 observadores é contado depois da trava (`23514`, `detail` `teto`). Incluir quem já está é idempotente.
  - Ao retirar: o observador, nunca o solicitante nem o responsável.
  - Trilha: `copia.incluida` e `copia.retirada`. Aviso no app à pessoa incluída.
- `public.responder_aos_filhos(p_pai_id bigint, p_corpo text, p_id_correlacao uuid default null) returns jsonb` e `public.resolver_com_filhos(p_pai_id bigint, p_codigo text, p_solucao text, p_versao int, p_id_correlacao uuid default null) returns jsonb`, `security definer`.
  - Os dois travam o pai e depois os filhos abertos por ordem de id. O teto é de 100 filhos abertos (`54000`).
  - A resposta é uma nota pública em cada filho, com o formato `markdown_nota`.
  - A resolução passa por `privado.mudar_estado_registro`, ou pela mesma porta da transição, sem recriar `privado.guardar_resolucao`. O filho que a guarda recusa é pulado e contado em `filhos_recusados`. O evento de cada filho diz `resolvido pelo pai <número>`.
  - As duas entram em `LISTA_C17`.

### 18.4. Casos de teste

| Caso | O que prova |
| --- | --- |
| CT-IC01 | Aprovações: só quem vê o registro; o isolado de outro lote recebe `null`; nome sem id |
| CT-IC02 | Aprovações: guarda (sem MFA, não atendente) |
| CT-IC03 | Erro conhecido: só publicado, do serviço, até 3, legível pela base, filtro do lote |
| CT-IC04 | Erro conhecido: `legivel_pelo_solicitante` segue `artigo_legivel_por` (interno falso, portal do solicitante verdadeiro) |
| CT-IC05 | Erro conhecido: registro sensível devolve lista vazia; registro que não vê, `null` |
| CT-IC06 | Erro conhecido: guarda |
| CT-IC07 | Tela: aba Aprovações só com lista; faixa só aberta; contorno no editor só com o solicitante lendo; nada enviado sem clique |
| CT-IC08 a CT-IC12 | C2 (cópia: atende, sensível, lote, teto sob trava, solicitante não sai; filhos: trava, teto, guarda da resolução, evento) |

Ensaio: `qa/banco/incidente-comunicacao.sql` (AIC, prefixo `c3400000`, antes do `configuracao.sql`). Provas a partir da 500, por linha marcada com comentário no fim (`-- leva c: guarda`, `-- leva c: ve`, `-- leva c: lote`, `-- leva c: interno da base`, `-- leva c: lote da base`, `-- leva c: sensivel`, `-- leva c: solicitante le`), trocadas pela função `sino_marca`.

### 18.5. Decisões

1. A menção sai do go-live (PEND-635). Sem ela, `@` no texto é só texto.
2. A aba Aprovações não mostra o comentário da decisão: o comentário pode citar dado do pedido que o atendente não lê. Quem decide vê na central.
3. A faixa de erro conhecido não aparece em registro sensível nem fechado.
4. RF-IN34 fica como entregue pela 0027.

### 18.6. Evidências da entrega C1 (0.45.0)

- Migração `20270114101200` com as duas leituras.
- Ensaio `incidente-comunicacao.sql`: AIC01 a AIC06, 11 verificações. A AIC06 confere a forma que `tests/fixtures/atendimento-formatos.json` repete.
- Provas 500 a 505.
- A linha do lote (Prova 502) só se distingue de `pode_ver_tarefa` no registro do lote com uma pessoa de fora. O perfil isolado não vê registro sem lote pelo grupo, e a fixture usa o caso da PEND-593.
- A linha `-- leva c: interno da base` não tem prova: para quem atende, todo artigo publicado passa em `privado.pode_ler_artigo_interno`. Ela fica como defesa, caso a regra da base mude.
- Os artigos saem pela data de publicação, não por `atualizado_em`, que o gatilho do artigo regrava em toda atualização.
- Na tela, a aba Aprovações e a faixa vêm de `lerAprovacoesDoRegistro` e `lerErrosConhecidosDoRegistro`. Quando uma dessas leituras falha, o efeito é limitado a ela: a aba mostra o erro e a faixa some.
- "Vincular" é a Server Action `vincularErroConhecido`: gasta a vaga do console e chama o caso de uso da base.
- O e2e é `tests/e2e/incidente-c1.e2e.mjs`, dentro de `E2E_SO_ATENDIMENTO=1`.

### 18.7. Evidências da entrega C2a (0.46.0)

- Migração `20270114101300` com `incluir_em_copia` e `retirar_de_copia`.
- Ensaio AIC07 a AIC12, com 10 verificações a mais.
- Provas 506 a 511. A trilha ocupa várias linhas do `insert` e não tem prova de linha; a AIC07a e a AIC12a a conferem.
- Na tela, o diálogo "Pessoas em cópia" sai do resumo do incidente aberto, não restrito, que a pessoa atende. A busca de pessoa é a mesma do solicitante da TELA-112.
- O e2e inclui e retira uma pessoa e confere que texto sem escolha não vai ao banco.

### 18.8. Emenda da C2b (0.47.0): resposta e resolução aos filhos

Ao ler o código para a C2b, três pontos mudaram o contrato da 18.3:

1. **A conferência adiada da resolução é pulada.** `trg_tarefas_guardar_resolucao` só entra na fila quando `current_user` é `authenticated`, e numa função `security definer` não entra. Por isso a migração `20270114101400` tem `privado.recusa_da_resolucao_do_filho`, com as mesmas condições de `privado.guardar_resolucao` mais o estado aberto e o registro restrito. A AIC17 prova a paridade: o resultado da função é comparado com a porta de sempre (`resolver_incidente` com a conferência na hora). Mudar uma exige mudar a outra.
2. **Resolução em dois passos.** O pai é resolvido pela porta de sempre, com todas as guardas da sessão. Depois, `public.resolver_com_filhos(p_pai_id bigint, p_versao integer, p_id_correlacao uuid)` resolve os filhos com o código e a solução já gravados no pai. A função exige o pai `resolvido` (`23514`, `detail` `pai`) e a versão que a pessoa viu (`40001`). Ela não recebe código nem solução: o que vai aos filhos é exatamente o que passou pela guarda no pai.
3. **"Aberto" é `novo`, `em_atendimento` ou `em_espera`.** No incidente, `resolvido` não é terminal (reabre), mas também não é aberto.

Contrato final:

- `public.contar_filhos_abertos(p_pai_id)` devolve `{abertos, restritos}`, ou `null` a quem não vê ou não atende o pai.
- `public.responder_aos_filhos(p_pai_id, p_corpo, p_id_correlacao)` devolve `{respondidos, recusados}`. A nota é pública, no formato `markdown_nota`, e vai numa transação só.
- `public.resolver_com_filhos` devolve `{resolvidos, recusados}`.
- As três funções devolvem só contagens: nunca número, id ou mensagem de erro de um filho.
- O filho restrito nunca é tocado e conta como recusado.
- O pai e os filhos são travados juntos, em ordem de id (a mesma ordem de `guardar_vinculo`), e os filhos são relidos depois da trava.
- O teto é de 100 filhos abertos (`54000`, `detail` `teto`). O limite é de 20 ações por hora por pessoa e por ação (`54000`, `detail` `limite`).
- Cada filho resolvido ganha uma nota privada de sistema com a origem ("Resolvido junto com o incidente pai ...").

Na tela (decisão do orquestrador como delegado do PO), a resposta aos filhos não é uma caixa no editor. É uma faixa no pai, "Este incidente tem N incidentes filhos abertos", com "Responder aos filhos" enquanto o pai está aberto e "Resolver os filhos" depois de resolvido. Assim o editor da resposta não muda, e a ação em massa fica explícita.

Evidências: ensaio AIC13 a AIC19 (12 verificações), Provas 512 a 524 e o e2e do fluxo no INC0004512. A linha das tarefas abertas não tem prova própria: o ensaio não tem filho com tarefa aberta, e a AIC17 cobre a paridade.

