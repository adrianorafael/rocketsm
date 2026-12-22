# Spec: Resto das telas do incidente para o atendente

| | |
| --- | --- |
| **Spec** | `0024-resto-das-telas-do-incidente` |
| **Status** | levas A1 e A2: decisões tomadas, aguardando G1. Levas B e C: recorte, exigem emenda própria |
| **Autor** | squad da Fase 5 (analista de produto e arquiteto) |
| **Data** | 2026-12-22 |
| **Versão alvo** | a definir pelo orquestrador no merge (quatro entregas: A1, A2, B e C) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | spec 0023 **implementada** (moldura do atendimento, `sessaoDoAtendimento`, TELA-106, `ler_registro_do_atendimento`, `ler_atividade_do_registro`, `assumir_registro`, `classificar_registro`). A 0023 não está neste ramo: onde esta spec cita a 0023, cita pelo nome, nunca por número de migração. Também usa as specs 0004, 0005, 0009, 0010 e 0025 |

Identificadores reservados a esta spec: requisitos **RF-IN**, casos **CT-IN**; levas A1 e A2: premissas P-500 a P-519, pendências PEND-500 a PEND-519, Provas 170 a 189 e, na A2, 280 a 283, migrações a partir de 20261229100000; levas B e C: P-580 a P-589, PEND-580 a PEND-589, Provas 250 a 269, migrações a partir de 20270102100000; ensaio `qa/banco/incidente-atendimento.sql` (verificações `AIN`, prefixo de UUID `c2700000`). A seção 15 da 0023 propõe o prefixo RF-M para esta spec; fica substituído por RF-IN.

---

## 1. Objetivo

Fechar o que a 0023 deixou fora das telas do incidente para quem atende: o atendente precisa conseguir tratar um incidente do começo ao fim sem sair do app, com notas legíveis, vínculos, duplicados, linha do tempo completa, histórico de campos, resolução, reabertura e fechamento, e as ações de prioridade, escalonamento, gravidade, registro e nota.

### 1.1. Levas

Não cabe numa entrega (teto da 0023: três a quatro dias por leva). Cada entrega tem portão, versão e revisão próprios:

| Leva | Conteúdo | Telas | Estimativa |
| --- | --- | --- | --- |
| **A1, guardas e ciclo** | Guardas do incidente no banco (RF-IN40 a 45), vínculos (criar e desfazer), duplicado, fechamento automático, reabertura | TELA-106 (aba Vínculos e ações) | 4 dias |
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
| RF-IN04 | "Desfazer vínculo" em `relacionado`, `pai_filho` e `causado_por`, por quem atende a origem, com confirmação. `duplicado_de` não se desfaz (o registro já fechou) e `resolve` não se mexe daqui. Desfazer não apaga as notas e avisos que o vínculo gerou; fica na trilha e gera evento | Heurísticas H3 |
| RF-IN05 | "Marcar como duplicado": número do original (mesmo tipo, não terminal), resumo do que acontece e confirmação. Numa transação: vínculo `duplicado_de`, estado `fechado` com código `duplicado`, ITASK abertas canceladas com motivo "duplicada de INC...", nota pública no duplicado ("Seu registro foi unificado ao INC..., que já trata o mesmo assunto.") e nota privada no original. Só em `novo`, `em_atendimento` ou `em_espera` | RN-024, RF-088 |
| RF-IN06 | Quando o original é resolvido, cada duplicado recebe uma nota pública com o código e o texto de solução, sem mudar de estado, também quando o resolvedor não lê o duplicado. O solicitante do duplicado **não** ganha leitura do original nem é posto em cópia dele (decisão 3) | RN-024 |
| RF-IN07 | O banco recusa o fechamento de um incidente aberto sem vínculo `duplicado_de`, por qualquer caminho, e preenche o código `duplicado` | brecha da seção 2 |
| RF-IN08 | Incidente `resolvido` sem resposta do solicitante fecha sozinho quando `confirmacao_prazo_em` vence, contado em **dias úteis** (parâmetro `incidente_dias_confirmacao`), por etapa do tique. O prazo já gravado em dias corridos vale como está | RN-170 |
| RF-IN09 | Reabertura de `resolvido` pelo atendente (diálogo da 0023, motivo obrigatório em nota privada). Na segunda reabertura o coordenador do grupo é avisado no app e o cabeçalho mostra o selo **Reincidente**. `fechado` nunca reabre: a tela não oferece | RN-163, RN-166, RN-167, RN-171 |
| RF-IN10 | Linha do tempo completa: notas, estado, prioridade, grupo, responsável, vínculo criado e desfeito, aprovações, SLA, e as **notas privadas das ITASK** com o número da tarefa, com o filtro "Mostrar notas das tarefas". Paginada por cursor, como na 0023 | RF-183, RN-366, PEND-384 (da 0023) |
| RF-IN11 | Aba **Histórico**: mudanças de campos e de estado, quem, quando, de e para, com nomes no lugar de ids, sem IP, canal nem correlação, e **sem corpo de nota**. Só para quem lê o interno do registro | RN-003, RN-004 |
| RF-IN12 | Nota com formatação: negrito, itálico, listas, link e código. Barra de botões e atalhos, área de texto comum com o Markdown visível e botão "Visualizar". Até 20.000 caracteres. Sem título, imagem, tabela nem citação. Vale para a resposta e a nota privada de quem atende; a resposta do solicitante continua texto puro, e o banco recusa `markdown_nota` de quem não atende | RN-369, RF-180 |
| RF-IN13 | A nota grava o **texto** e o formato (`texto` ou `markdown_nota`). O HTML só nasce na leitura, por `renderizarMarkdown` com o perfil `nota` (decisão 4). Nota antiga, de e-mail, de integração e de sistema é `texto` e sai como hoje, com quebras de linha | RN-369 |
| RF-IN14 | Portal (TELA-037) mostra a resposta formatada pelo mesmo componente e tipo `HtmlSeguro` (o perfil `nota` não tem imagem). API, webhook e exportação LGPD devolvem o texto cru, como hoje | RF-182, spec 0025 |
| RF-IN15 | O autor edita ou exclui a própria nota em até 15 minutos, em registro não terminal. Nota editada mostra "editada às HH:MM"; excluída mostra "Nota excluída por Nome às HH:MM" no atendimento e some do portal. Nota de sistema, de e-mail ou de integração não se edita. Exclusão é lógica | RN-364, RN-370, RN-371, RF-191 |
| RF-IN16 | Detalhe da tarefa de incidente: cartão do pai (número, título, estado), campos, nota privada (só privada, RN-368, com o atalho "Responder ao solicitante no INC..."), assumir, mover de estado e concluir com as notas. Sem isto a ITASK criada na 0023 não se conclui e trava a resolução do incidente | TELA-109, RF-162, RN-160 |

RF-IN01 a 09 são da A1; RF-IN10 a 16, da A2.

Guardas do incidente (A1). Valem para a sessão (`auth.uid()` não nulo), também pelo caminho direto da Data API; o dono, os jobs e o papel de integração ficam como hoje.

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN40 | INC só chega a `resolvido` com código ativo do incidente que não seja de sistema, solução de 20 a 5.000 caracteres, grupo, categoria, nenhuma ITASK aberta e, no grave, o problema vinculado (a guarda `problema_vinculado` do domínio como é hoje). Sem sessão (normalização de alerta), exige só o código | RF-085, RN-162 |
| RF-IN41 | Prioridade do INC diferente da matriz (impacto e urgência) é recusada na inclusão e na alteração. A exceção com motivo, do coordenador, chega com a ação da leva B; até lá ninguém da sessão a grava | RF-221, RN-300, RN-302 |
| RF-IN42 | `incidente_grave` só muda, ou nasce verdadeiro, por coordenador do grupo do registro | RF-087 |
| RF-IN43 | `resolvido` para `fechado` pela sessão só pelo próprio solicitante; o resto é do fechamento automático | workflows, RN-170 |
| RF-IN44 | `confirmacao_prazo_em`, quando preenchido pela sessão, é futuro e não se apaga enquanto resolvido; código e solução de INC `fechado` não mudam; código de sistema não se grava à mão | RN-170, RN-171 |
| RF-IN45 | Fechamento de INC aberto só como duplicado (é a RF-IN07) | RN-024 |

### 4.2. Leva B: registro e exceções

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN20 | "Registrar incidente" (botão e atalho N): solicitante por busca de pessoas do atendente, canal (`telefone`, `email`, `chat`, `presencial`, `agente`), serviço, categoria, título, descrição, impacto, urgência, grupo sugerido pelo serviço, prévia de prioridade e de prazos. RPC nova numa transação, com `causado_por` opcional. Atalho só fora de campo e desligável (RN-773) | RF-083, TELA-112, PEND-091, PEND-120 |
| RF-IN21 | "Mudança recente neste serviço": ao escolher o serviço, as CHG dos últimos 7 dias **que a pessoa já pode ler** (decidido na 0023), com "Marcar como causa". Nada é marcado sem clique. Se o vínculo falhar, o incidente é registrado mesmo assim e a tela diz | RF-141, TELA-125 |
| RF-IN22 | `/incidentes/[numero]/assumir`: o GET só lê e mostra; o POST chama `assumir_registro`. Se há outro responsável, pede confirmação e avisa o responsável anterior | RF-384, RN-010, SD-062, TELA-115 |
| RF-IN23 | Ajustar prioridade: só o coordenador do grupo (RF-221), motivo de 10 a 500, mostra calculada e escolhida, recalcula o SLA (RF-230), evento `prioridade_alterada` e "P1, ajustada por Nome" com "Voltar à calculada". O banco recusa a prioridade diferente da matriz para quem não pode, por qualquer caminho. Impacto e urgência passam a ser editáveis, com recálculo | RF-221, RN-302, TELA-119 |
| RF-IN24 | Escalar: **funcional** (outro grupo, nível N2 ou N3, motivo, muda o grupo) ou **hierárquico** (avisa coordenador e gestor, não muda o grupo). Selo "Escalado", mensagem com quem será avisado, registro separado da reatribuição | RF-233, TELA-120 |
| RF-IN25 | Declarar e retirar incidente grave: P1 declara sozinho; P2 só o coordenador, com motivo. Avisa coordenadores do grupo e dos grupos do serviço e administradores; o coordenador vira responsável se não houver. Resolver um grave exige PRB vinculado ou justificativa de 20 caracteres do coordenador. O banco recusa a troca de `incidente_grave` por quem não pode. Lembrete a cada 30 minutos fica fora (PEND-504) | RF-087, RN-175 a 179 |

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
| `20261229100000_proteger_vinculos_e_duplicado` | A1 | Trava do par e estado da CHG (`before insert` em `vinculos_tarefas`); efeitos do duplicado (gatilho em `tarefas`) |
| `20261229100100_guardar_estado_e_campos_do_incidente` | A1 | As guardas das RF-IN40 a 44 |
| `20261229100200_criar_rpcs_de_vinculo` | A1 | `marcar_duplicado`, `desfazer_vinculo`, `ler_vinculos_do_registro`, aviso no app da CHG causadora |
| `20261229100300_propagar_solucao_aos_duplicados` | A1 | Constraint trigger adiado em `tarefas` |
| `20261229100400_fechar_incidentes_sem_resposta` | A1 | Prazo em dias úteis; `privado.fechar_incidentes_confirmados`; aviso na segunda reabertura |
| `20261229100500_adicionar_formato_de_nota` | A2 | Coluna `formato text not null default 'texto' check (formato in ('texto','markdown_nota'))` nas duas tabelas de nota; grant de `insert (formato)`; política restritiva nova em `notas_publicas` (`formato = 'texto'` ou quem atende); `adicionar_nota_formatada`, `editar_nota`, `excluir_nota` |
| `20261229100600_criar_leituras_do_incidente` | A2 | `ler_linha_do_tempo` (a da 0023 fica), `ler_historico_do_registro`, `ler_tarefa_de_incidente`, `formatos_das_notas_do_incidente` |
| `20270102100000` em diante | B | Registrar, busca de pessoas, mudança recente, canal `presencial`, ajuste de prioridade, escalonamento, gravidade |
| `20270102120000` em diante | C | `mencoes_nota` (RLS e restritivas `_mfa` e `_demo_isolado` no mesmo arquivo), copiados, filhos, erro conhecido |

### 6.3. Contratos das levas A1 e A2

Comum a todas: `set search_path = ''`; `revoke execute ... from public, anon` (as `definer` também `service_role`); `grant execute ... to authenticated`. Guarda de sessão, na primeira instrução das `definer`: `auth.uid()` não nulo, `privado.usuario_ativo()`, `privado.mfa_satisfeito()`, senão `42501`; lote por `privado.perfil_demo_isolado()` e `privado.tarefa_do_lote`. Erros: `P0002` (não existe ou a pessoa não alcança, sem distinguir), `40001` (versão), `22023` (entrada), `23514` (estado). `p_id_correlacao` por `privado.marcar_correlacao`. Cada linha que uma prova troca fica sozinha numa linha e não se repete no cabeçalho.

**Gatilho `privado.travar_par_do_vinculo`** (`before insert` em `vinculos_tarefas`, definer: trava linhas que quem vincula só lê). `duplicado_de` e `pai_filho`: `for no key update` nas duas tarefas em ordem de id (linha da Prova 171); nunca `for update` (as chaves estrangeiras tomam `for key share`). `causado_por` com destino CHG fora de `em_implementacao`, `em_revisao`, `fechada`: `23514` (linha da Prova 174). Ciclo de três em `duplicado_de` não se forma porque o original precisa estar aberto e o duplicado fecha.

**Gatilho `privado.efeitos_do_duplicado`** (`after update of estado` em `tarefas`, definer: cancela ITASK e escreve no original, que quem age pode não alcançar para gravar). Só INC que vai de `novo`, `em_atendimento` ou `em_espera` a `fechado`. Sem vínculo `duplicado_de` de origem nele: `23514` (linha da Prova 170). Depois: código `duplicado`, `privado.cancelar_filhas_abertas`, nota pública de sistema no duplicado e nota privada no original. Os efeitos moram no gatilho para valerem em todo caminho (RPC nova, `mudar_estado_registro`, Data API).

**Guardas do incidente** (A1; funções `security definer` em `privado`, sem grant a ninguém; todas começam por sair quando `auth.uid()` é nulo, salvo a exigência de código na resolução; recusa `23514`, e `42501` na gravidade):

- `privado.guardar_resolucao`: **constraint trigger adiado** em `tarefas`, INC que passa a `resolvido`. Precisa ser adiado porque a normalização de alerta (`20261206140000`) grava o estado antes do código. Lê código e solução no fim da transação (Provas 176, código e solução; 177, ITASK aberta).
- `privado.guardar_prioridade`: `before insert or update of prioridade, impacto, urgencia` em `tarefas` do tipo `incidente`, depois de `trg_tarefas_antes_inserir` na ordem alfabética. Exige `prioridade = privado.prioridade_matriz(coalesce(impacto,'baixo'), coalesce(urgencia,'media'))`, salvo `prioridade_ajustada` com motivo e coordenador do grupo (colunas sem grant: só a função da leva B as grava). Recusa em vez de recalcular: o gatilho de SLA é `after update of ... prioridade` e não veria um valor trocado por `before` (Prova 178).
- `privado.guardar_gravidade`: `before insert or update of incidente_grave` em `incidentes`; mudança só por coordenador do grupo (Prova 179).
- `privado.guardar_fechamento`: `before update of estado` em `tarefas`, `resolvido` para `fechado` só com `auth.uid() = solicitante_id` (Prova 180). `responder_solucao_incidente` roda com o solicitante e segue passando.
- `privado.guardar_campos_de_resolucao`: `before update` em `incidentes`, as regras da RF-IN44 (Prova 181). O gatilho do duplicado preenche o código `duplicado` com o vínculo já existente, e essa é a única escrita de código de sistema aceita.

Cada ataque da seção 2.1 vira verificação `AIN` que o reproduz pelo `update` ou `insert` direto como `authenticated` (sem `returning` de coluna sem `select`, que mascararia a falta da guarda), com o caminho legítimo ao lado (resolver pela RPC, solicitante confirmar, alerta normalizado resolver). Antes de escrever, a implementação roda o ensaio inteiro com as guardas e ajusta as fixtures que resolviam sem categoria ou código.

**`public.marcar_duplicado(p_tarefa_id bigint, p_versao integer, p_original_numero text, p_id_correlacao uuid) returns jsonb`**, `security invoker` (a RLS decide). Ordem: origem INC sob `pode_atender_tarefa` (`P0002`); versão (`40001`); estado aberto (`23514`); original lido por número sob a RLS, INC, outro registro, mesmo lote (`P0002`); insert do vínculo (o gatilho trava); relê o original e o exige não terminal (`23514`); `update` do estado. Forma: `{ "id", "numero", "estado", "versao", "original": { "numero" }, "tarefas_canceladas" }`.

**`public.desfazer_vinculo(p_vinculo_id bigint, p_id_correlacao uuid)`**, `security definer` (não há grant de `delete`). Ordem: guarda de sessão; vínculo existe e `privado.pode_atender_tarefa(origem_id)` (linha da Prova 172), senão `P0002`; destino sob `privado.pode_ver_tarefa`, senão `P0002`; tipo em `relacionado`, `pai_filho`, `causado_por` (linha da Prova 173), senão `23514`; `delete` e evento interno `vinculo` com `dados.acao = 'desfeito'`. Forma: `{ "id", "tipo" }`.

**`public.ler_vinculos_do_registro(p_tarefa_id bigint)`**, `stable`, `security invoker`. Exige papel de atendimento e `pode_ler_interno`; a RLS esconde a ponta ilegível. Forma: `{ "vinculos": [{ "id", "tipo", "sentido", "numero", "titulo", "tipo_registro", "estado", "pode_desfazer" }] }`, até 200.

**Propagação da solução** (constraint trigger adiado, definer: o resolvedor pode não ler o duplicado). INC que termina a transação em `resolvido` com duplicados: nota pública de `origem = 'sistema'` em cada um (até 100), com código e solução. `if not o.sensivel then` decide se o texto vai (linha da Prova 182); sensível leva só o aviso de que o original foi resolvido. Não devolve nada.

**`public.adicionar_nota_formatada(p_tarefa_id bigint, p_corpo text, p_privada boolean, p_id_correlacao uuid)`**, `security invoker`: as regras de `adicionar_nota` (pública recusada em registro terminal) mais `formato = 'markdown_nota'` e `eh_atendente`. Forma: a de `adicionar_nota`.

**`public.editar_nota(p_nota_id bigint, p_privada boolean, p_corpo text, p_id_correlacao uuid)`** e **`excluir_nota(p_nota_id, p_privada, p_id_correlacao)`**, `security definer` (a sessão não tem `update`). Ordem: guarda; nota por id com `for no key update`; `autor_id = auth.uid()` (Prova 186), senão `P0002`; `pode_ver_tarefa`, e na privada `pode_escrever_interno` (Prova 188), senão `P0002`; `origem = 'app'`, sem `oculta_em` nem `excluida_em`; registro não terminal (`23514`); `criado_em > now() - interval '15 minutes'` (Prova 187), senão `23514`; corpo de 1 a 20.000 (`22023`). O formato não muda. Forma: `{ "id", "editada_em" }` ou `{ "id", "excluida_em" }`. A versão anterior vai para `versoes_notas_privadas` (gatilho existente) ou para a trilha (pública). O caso de uso repete a conferência de artigo interno citado (`referenciasDeArtigo` e `artigos_ilegiveis_no_registro`) na edição de nota pública, como em `lib/casos-de-uso/registros/notas.ts`; o teste prova que as marcas de formatação em volta do número não o escondem (paridade de `conhecimento-casos.json`). O portão de nota privada em saída (REV-031) é testado com texto formatado.

**`public.ler_linha_do_tempo(p_tarefa_id bigint, p_filtro text, p_notas_das_tarefas boolean, p_antes jsonb, p_limite integer)`**, `stable`, `security invoker`; limite de 1 a 50; exige papel de atendimento e `pode_ler_interno(p_tarefa_id)`. Nota de ITASK só com `pode_ler_interno` DA TAREFA (Prova 282). Corpo de nota excluída ou oculta nunca sai (Prova 185). Forma: `{ "itens": [{ "id", "tipo", "em", "autor", "texto", "formato", "privada", "editada_em", "excluida_em", "tarefa_numero", "nota_id", "minha" }], "proximo" }`.

**`public.ler_historico_do_registro(p_tarefa_id bigint, p_antes bigint, p_limite integer)`**, `stable`, `security definer` (a trilha só é lida por auditor e administrador pela RLS). Ordem: guarda (MFA, Prova 281); papel de atendimento; `privado.pode_ler_interno(p_tarefa_id)` (Prova 183), senão `P0002`; limite de 1 a 50. **Lista fechada** de tabelas (`tarefas`, `incidentes`, `vinculos_tarefas`, operação das notas) e de colunas (Prova 184); nunca `ip`, `canal`, `id_correlacao`, `ator_id` cru, `lote_demo_id` nem corpo de nota; `privado.mascarar_carga_auditoria` antes de responder (Prova 280). Forma: `{ "itens": [{ "em", "quem", "tipo_de_ator", "operacao", "mudancas": [{ "campo", "de", "para" }] }], "proximo" }`. É a maior superfície de ataque desta spec: as provas dela vêm primeiro.

**`public.ler_tarefa_de_incidente(p_numero text)`**, `stable`, `security invoker`: exige papel de atendimento, tipo `tarefa_incidente` e `pode_ler_interno` (Prova 283). Forma: `{ "id", "numero", "versao", "estado", "titulo", "descricao", "grupo", "responsavel", "pai": { "numero", "titulo", "estado" } | null }`, com `pai` nulo se a pessoa não o lê.

**`public.formatos_das_notas_do_incidente(p_numero text)`**, `stable`, `security definer`: a mesma posse de `ler_incidente_do_solicitante` (spec 0025) e só os ids das notas públicas visíveis com `markdown_nota`. Se a leitura da 0025 não expuser o id da nota, vira uma versão nova dela inteira (seção 13, item 3).

**`privado.fechar_incidentes_confirmados(p_lote integer)`**: sem grant; chamada pelo tique (etapa `fechamento`) pela conexão direta, em lotes, `for update skip locked`, listada em `FUNCOES_DA_CONEXAO_DIRETA`. `and i.confirmacao_prazo_em <= now()` é a linha da Prova 175. Devolve `{ "fechados" }`. No primeiro tique depois do deploy, os resolvidos antigos vencidos fecham (RN-170; o CHANGELOG avisa).

### 6.4. Ensaio e provas

`qa/banco/incidente-atendimento.sql`, antes do `configuracao.sql` (a A2 acrescenta ao mesmo arquivo), prefixo `c2700000`; verificações `AIN`, cada uma que confere "nenhuma linha indevida" exige `count(*) > 0` na linha devida. Concorrência por `dblink` com `lock_timeout`, sem `pg_sleep` fixo.

| Prova | Sem a correção | Leva |
| --- | --- | --- |
| 170 | a recusa de fechar sem vínculo de duplicado | A1 |
| 171 | a trava do par: dois `duplicado_de` cruzados passam | A1 |
| 172 | a autoridade em `desfazer_vinculo` | A1 |
| 173 | a recusa de desfazer `duplicado_de` | A1 |
| 174 | o estado da CHG em `causado_por` | A1 |
| 175 | a condição de prazo vencido no fechamento automático | A1 |
| 176 | a exigência de código e solução ao resolver | A1 |
| 177 | a recusa de resolver com ITASK aberta | A1 |
| 178 | a guarda de prioridade | A1 |
| 179 | a guarda de incidente grave | A1 |
| 180 | a recusa de fechar resolvido por quem não é o solicitante | A1 |
| 181 | a guarda de prazo, código e solução | A1 |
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
| 282 | o `pode_ler_interno` da ITASK na linha do tempo do pai | A2 |
| 283 | o `pode_ler_interno` em `ler_tarefa_de_incidente` | A2 |

As Provas 280 a 283 completam a A2 (números dados pelo orquestrador). As Provas 250 a 269 são das levas B e C.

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
| Burlar resolução, prioridade, gravidade e fechamento pela Data API (seção 2.1) | Guardas das RF-IN40 a 45 | 170, 176 a 181, CT-IN30 |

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
| CT-IN18 | Registrar: prioridade e prazos da prévia iguais aos gravados; canal; transação com o vínculo | banco e e2e | AIN (B) |
| CT-IN19 | Assumir: GET sem efeito (contar chamadas); tomada com confirmação e aviso | e2e e banco | faixa nova (B) |
| CT-IN20 | Prioridade, escalonamento e grave: papéis, motivos, selos, SLA recalculado, recusa pela Data API | banco | faixa nova (B) |
| CT-IN21 | Menção, filhos, copiados, erro conhecido | banco e e2e | faixa nova (C) |
| CT-IN30 | Cada ataque da seção 2.1 recusado pelo caminho direto e pelas RPCs; caminhos legítimos (RPC, solicitante, alerta normalizado, dono) seguem passando | banco | AIN, 176 a 181 |
| CT-IN22 | axe e teclado nos estados novos, 360 e 1280, claro e escuro; zero violação de CSP | e2e | `test:e2e` |

O falso do e2e é o `tests/e2e/atendimento-falso.mjs` da 0023, ampliado; o portal usa o da 0025. Formato novo de RPC entra no falso no mesmo commit.

---

## 12. Impacto em documentação e release

README, `.env.example` (nada novo previsto), `AGENTS.md` (armadilhas: formato de nota, Histórico, gatilho de duplicado), CHANGELOG (inclui o fechamento de resolvidos antigos), `docs/provisionamento.md` e a conferência (função nova na conexão direta), runbook do tique (etapa `fechamento`). ADR nova para a formatação de nota. Os documentos em `docs/00-controle` e `docs/11-design` **não** se editam aqui: texto proposto para eles fica na seção 15. Migrações compatíveis (R10): coluna com padrão e gatilhos que não quebram o código anterior: ele só fecha duplicado por `mudarEstado` (`lib/casos-de-uso/registros/estado.ts`), e o domínio exige antes o vínculo (guarda `duplicado_de_aberto`); o gatilho acrescenta os efeitos que faltavam. As guardas da A1 recusam só o que o app da versão 0.22.0 já não deixa fazer (o domínio confere as mesmas regras); a diferença possível é o `mudarEstado` para `resolvido` sem código, que o domínio já barra.

## 13. A verificar

1. Se a API ou o webhook têm caminho que fecha INC aberto sem vínculo (o app web não tem, seção 12).
2. Quem grava `prioridade` hoje, antes de escrever a guarda da B.
3. Se a leitura do INC do solicitante (0025) expõe o id das notas.
4. Se o código da versão anterior tolera um `tipo_evento` novo na linha do tempo, no andamento e no despacho.
5. Se `referenciasDeArtigo` acha o número cercado por `**` e `_`.
6. O formato do cancelamento de `privado.cancelar_filhas_abertas` chamado de dentro do gatilho.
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
| P-501 | O parâmetro `incidente_dias_confirmacao` conta dias úteis do calendário do SLA do registro; sem calendário, o padrão da instalação |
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

As levas B e C usam P-580 a P-589 e PEND-580 a PEND-589 nas emendas delas.

Pendências da 0023 que esta spec resolve: PEND-366 (formatação), PEND-382 (tomar de outro, leva B) e PEND-384 (nota de ITASK na linha do tempo, leva A2; os relógios de resposta no bloco "SLA em risco" continuam). Texto proposto para `docs/00-controle/pendencias.md`: as linhas acima, na integração.

## Rastreabilidade proposta

| Requisito | Fonte | Cobertura |
| --- | --- | --- |
| RF-IN01 a 07 | RF-088, RN-020 a 027 | leva A1 |
| RF-IN40 a 45 | RF-085, RF-087, RF-221, RN-170 | leva A1 |
| RF-IN08, 09 | RF-086, RN-163 a 171 | leva A1 (o lado do solicitante é da 0025) |
| RF-IN10, 11 | RF-183, RN-003, RN-004, RN-366 | leva A2 |
| RF-IN12 a 15 | RF-180 a 182, RF-191, RN-350 a 373 | leva A2; RF-185 fora (PEND-500) |
| RF-IN16 | RF-162, RF-163 (parcial), TELA-109 | leva A2, só ITASK |
| RF-IN20 a 25 | RF-083, RF-087, RF-141, RF-221, RF-230, RF-233, RF-384 | leva B |
| RF-IN30 a 35 | RF-089, RF-090, RF-091, RF-184, RF-190, RF-284 | leva C |

## Aprovação

- [ ] Analista e arquiteto (autor, não aprova)
- [ ] Revisor de código e segurança (G1)
- [ ] QA
- [ ] Designer (telas sem quadro, divergência 1)
- [x] PO, por delegação ao orquestrador (seção 14, 2026-12-22)
