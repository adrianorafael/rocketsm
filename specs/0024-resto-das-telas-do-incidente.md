# Spec: Resto das telas do incidente para o atendente

| | |
| --- | --- |
| **Spec** | `0024-resto-das-telas-do-incidente` |
| **Status** | proposta (aguarda G1 e as decisões da seção 14) |
| **Autor** | squad da Fase 5 (analista de produto e arquiteto) |
| **Data** | 2026-12-22 |
| **Versão alvo** | a definir pelo orquestrador no merge (três levas, três versões) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | spec 0023 **implementada** (moldura do atendimento, `sessaoDoAtendimento`, TELA-106, `ler_registro_do_atendimento`, `ler_atividade_do_registro`, `assumir_registro`, `classificar_registro`). A 0023 não está neste ramo: onde esta spec cita a 0023, cita pelo nome, nunca por número de migração. Também usa as specs 0004, 0005, 0009, 0010 e 0025 |

Identificadores reservados a esta spec: requisitos **RF-IN**, casos **CT-IN**, premissas P-500 a P-519, pendências PEND-500 a PEND-519, Provas 170 a 189, migrações a partir de 20261229100000, ensaio `qa/banco/incidente-atendimento.sql` (verificações `AIN`, prefixo de UUID `c2700000`). A seção 15 da 0023 propõe o prefixo RF-M para esta spec; fica substituído por RF-IN.

---

## 1. Objetivo

Fechar o que a 0023 deixou fora das telas do incidente para quem atende: o atendente precisa conseguir tratar um incidente do começo ao fim sem sair do app, com notas legíveis, vínculos, duplicados, linha do tempo completa, histórico de campos, resolução, reabertura e fechamento, e as ações de prioridade, escalonamento, gravidade, registro e nota.

### 1.1. Levas

Não cabe numa entrega (teto da 0023: três a quatro dias por leva). Três levas, cada uma com portão, versão e revisão próprios:

| Leva | Conteúdo | Telas | Estimativa |
| --- | --- | --- | --- |
| **A, ciclo do incidente** | Vínculos (criar e desfazer), duplicado, fechamento automático, reabertura completa, linha do tempo completa, aba Histórico, notas com formatação, editar e excluir nota, detalhe da tarefa de incidente (ITASK) | TELA-106 (abas Vínculos, Atividade, Histórico), TELA-109 (só ITASK), TELA-124 (edição e exclusão) | 5 dias |
| **B, registro e exceções** | Registrar incidente com mudança recente, confirmar assumir (com tomada de outro responsável), ajustar prioridade, escalar, incidente grave | TELA-112, 115, 119, 120, 125 | 4 dias |
| **C, comunicação** | Menção, copiar para os filhos e propagar solução, pessoas em cópia, erro conhecido sugerido, criar problema a partir do incidente, aba Aprovações | TELA-124 (menção e pai), 131, 122 (só a entrada no detalhe), TELA-106 (Aprovações) | 4 dias |

A leva A não depende da B nem da C. Os dias são de trabalho do squad, na unidade da 0023, com ensaio, provas, e2e e documentação, sem as rodadas de correção das revisões. A leva A passa do teto de quatro dias; se o teto valer, parte em A1 (vínculos, duplicado, fechamento, reabertura) e A2 (notas, linha do tempo, Histórico, ITASK).

**Só a leva A está especificada para o G1** (contratos na seção 6.3). As levas B e C estão em nível de recorte: cada uma exige emenda própria, com contratos, casos e faixa nova de provas, antes do seu G1. Os 8 dias delas são ordem de grandeza.

---

## 2. O que já existe (conferido nas migrações deste ramo)

| Peça | Situação |
| --- | --- |
| `public.vinculos_tarefas` e `privado.conferir_vinculo` | Tipos, combinações e ciclo direto de dois registros. Há grant de `insert`; **não há** grant nem política de `delete`. `causado_por` com CHG não confere o estado da mudança (RN-023). A conferência de ciclo roda sem trava |
| Grafo de estados | `privado.conferir_transicao` confere só se a aresta existe. `novo`, `em_atendimento` e `em_espera` para `fechado` são arestas do grafo; a guarda `duplicado_de_aberto` mora só em `lib/dominio/registros/maquina.ts` |
| Grants de `update` | `tarefas` (estado, prioridade, impacto, urgência, grupo, responsável e outros) e `incidentes` (`incidente_grave`, código e notas de resolução, `confirmacao_prazo_em`) são graváveis por quem atende o registro, direto pela Data API |
| Notas | `notas_publicas` e `notas_privadas` com `editada_em`, `excluida_em`, `oculta_em`; `versoes_notas_privadas` por gatilho; a trilha guarda o corpo da nota pública e omite o da privada. Grant só de `insert (tarefa_id, corpo)`. As funções `editar_nota`, `excluir_nota` e `ocultar_nota` citadas em comentário da migração de políticas **não existem** |
| Formatação | `lib/dominio/conhecimento/markdown.ts` (`renderizarMarkdown`, tipo `HtmlSeguro`, escape completo). As notas são texto puro no console, no portal (TELA-037), na API e na exportação |
| E-mail e Teams | As variáveis dos modelos (`VARIAVEIS_DO_MODELO`) **não** levam o corpo de nota nenhuma |
| Resolução e reabertura | `resolver_incidente`, `mudar_estado_registro`, `responder_solucao_incidente` (portal). `confirmacao_prazo_em` é gravado em **dias corridos**, e **não há** job que feche o resolvido sem resposta (RN-170) |
| Eventos | `eventos_atividade.tipo_evento` é lista fechada por `check`; não há tipo de escalonamento nem de gravidade |
| Vínculo com problema | `registrar_problema` (spec 0009) já parte de 1 a 50 incidentes; falta a tela |
| Anexos | Tabela, RLS e bucket existem; o antivírus (ADR 0022, L-002) não |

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
| Levar as guardas de resolução (código, solução, filhas abertas, problema do grave) para o banco em todos os caminhos | PEND-503; decisão aberta 7 |

---

## 4. Requisitos funcionais

Toda ação é Server Action que começa por `exigirPapel` (`agente`, `coordenador`, `gestor_de_mudancas`), valida a entrada com Zod e chama caso de uso em `lib/casos-de-uso/atendimento/` e RPC em `lib/dados/`. A autorização de verdade é do banco.

### 4.1. Leva A: ciclo do incidente

| Id | Requisito | Origem |
| --- | --- | --- |
| RF-IN01 | A aba Vínculos agrupa por relação (incidentes, causa, problema, mudança, duplicado, pai e filhos), com número, título, relação e estado, e a contagem no rótulo. Vínculo cuja outra ponta a pessoa não lê **não aparece** (decisão aberta 2) | TELA-106, RF-088, RN-026 |
| RF-IN02 | "Vincular registro": diálogo com número, tipo de relação (só as que RN-020 permite para o par) e confirmação. Tipos: `relacionado` (qualquer), `pai_filho` (este é o pai ou o filho), `causado_por` com CHG em `em_implementacao`, `em_revisao` ou `fechada` (RN-023, conferido no banco) ou com PRB (um só, RN-021). `resolve` não se cria a partir do incidente | RN-020 a 027 |
| RF-IN03 | O gatilho `trg_vinculos_mudanca_causadora` (spec 0009) já grava a nota privada na CHG (em implementação, sugere a reversão). Falta o aviso no app ao responsável da CHG e ao gestor de mudanças, só com os dois números, nunca título | RN-023 |
| RF-IN04 | "Desfazer vínculo" em `relacionado`, `pai_filho` e `causado_por`, por quem atende a origem, com confirmação. `duplicado_de` não se desfaz (o registro já fechou) e `resolve` não se mexe daqui. Desfazer não apaga as notas e avisos que o vínculo gerou; fica na trilha e gera evento | Heurísticas H3 |
| RF-IN05 | "Marcar como duplicado": número do original (mesmo tipo, não terminal), resumo do que acontece e confirmação. Numa transação: vínculo `duplicado_de`, estado `fechado` com código `duplicado`, ITASK abertas canceladas com motivo "duplicada de INC...", nota pública no duplicado ("Seu registro foi unificado ao INC..., que já trata o mesmo assunto.") e nota privada no original. Só em `novo`, `em_atendimento` ou `em_espera` | RN-024, RF-088 |
| RF-IN06 | Quando o original é resolvido, cada duplicado recebe uma nota pública com o código e o texto de solução, sem mudar de estado, também quando o resolvedor não lê o duplicado. O solicitante do duplicado **não** ganha leitura do original nem é posto em cópia dele (decisão aberta 3) | RN-024 |
| RF-IN07 | O banco recusa o fechamento de um incidente aberto sem vínculo `duplicado_de`, por qualquer caminho, e preenche o código `duplicado` | brecha da seção 2 |
| RF-IN08 | Incidente `resolvido` sem resposta do solicitante fecha sozinho quando `confirmacao_prazo_em` vence, contado em **dias úteis** (parâmetro `incidente_dias_confirmacao`), por etapa do tique. O prazo já gravado em dias corridos vale como está | RN-170 |
| RF-IN09 | Reabertura de `resolvido` pelo atendente (diálogo da 0023, motivo obrigatório em nota privada). Na segunda reabertura o coordenador do grupo é avisado no app e o cabeçalho mostra o selo **Reincidente**. `fechado` nunca reabre: a tela não oferece | RN-163, RN-166, RN-167, RN-171 |
| RF-IN10 | Linha do tempo completa: notas, estado, prioridade, grupo, responsável, vínculo criado e desfeito, aprovações, SLA, e as **notas privadas das ITASK** com o número da tarefa, com o filtro "Mostrar notas das tarefas". Paginada por cursor, como na 0023 | RF-183, RN-366, PEND-384 (da 0023) |
| RF-IN11 | Aba **Histórico**: mudanças de campos e de estado, quem, quando, de e para, com nomes no lugar de ids, sem IP, canal nem correlação, e **sem corpo de nota**. Só para quem lê o interno do registro | RN-003, RN-004 |
| RF-IN12 | Nota com formatação: negrito, itálico, listas, link e código. Barra de botões e atalhos, área de texto comum com o Markdown visível e botão "Visualizar". Até 20.000 caracteres. Sem título, imagem, tabela nem citação. Vale para a resposta e a nota privada de quem atende; a resposta do solicitante continua texto puro, e o banco recusa `markdown_nota` de quem não atende | RN-369, RF-180 |
| RF-IN13 | A nota grava o **texto** e o formato (`texto` ou `markdown_nota`). O HTML só nasce na leitura, por `renderizarMarkdown` com o perfil `nota` (decisão aberta 4). Nota antiga, de e-mail, de integração e de sistema é `texto` e sai como hoje, com quebras de linha | RN-369 |
| RF-IN14 | Portal (TELA-037) mostra a resposta formatada pelo mesmo componente e tipo `HtmlSeguro` (o perfil `nota` não tem imagem). API, webhook e exportação LGPD devolvem o texto cru, como hoje | RF-182, spec 0025 |
| RF-IN15 | O autor edita ou exclui a própria nota em até 15 minutos, em registro não terminal. Nota editada mostra "editada às HH:MM"; excluída mostra "Nota excluída por Nome às HH:MM" no atendimento e some do portal. Nota de sistema, de e-mail ou de integração não se edita. Exclusão é lógica | RN-364, RN-370, RN-371, RF-191 |
| RF-IN16 | Detalhe da tarefa de incidente: cartão do pai (número, título, estado), campos, nota privada (só privada, RN-368, com o atalho "Responder ao solicitante no INC..."), assumir, mover de estado e concluir com as notas. Sem isto a ITASK criada na 0023 não se conclui e trava a resolução do incidente | TELA-109, RF-162, RN-160 |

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

### 6.2. Migrações (todas com o dia `20261229`, reservado a esta spec)

| Migração | Leva | Conteúdo |
| --- | --- | --- |
| `20261229100000_proteger_vinculos_e_duplicado` | A | Trava do par e estado da CHG (gatilho `before insert` em `vinculos_tarefas`); efeitos do duplicado (gatilho em `tarefas`) |
| `20261229100100_criar_rpcs_de_vinculo` | A | `marcar_duplicado`, `desfazer_vinculo`, `ler_vinculos_do_registro`, aviso no app da CHG causadora |
| `20261229100200_propagar_solucao_aos_duplicados` | A | Constraint trigger adiado em `tarefas` (definer) que, ao fim da transação da resolução (código e solução já gravados), escreve a nota nos duplicados |
| `20261229100300_adicionar_formato_de_nota` | A | Coluna `formato text not null default 'texto' check (formato in ('texto','markdown_nota'))` nas duas tabelas de nota (o código antigo continua inserindo `texto`); grant de `insert (formato)`; política **restritiva** nova em `notas_publicas` (`formato = 'texto'` ou quem atende); `adicionar_nota_formatada`, `editar_nota`, `excluir_nota` |
| `20261229100400_fechar_incidentes_sem_resposta` | A | Gatilho que reescreve `confirmacao_prazo_em` em dias úteis quando é preenchido; `privado.fechar_incidentes_confirmados`; aviso ao coordenador na segunda reabertura |
| `20261229100500_criar_leituras_do_incidente` | A | `ler_linha_do_tempo` (a da 0023 fica), `ler_historico_do_registro`, `ler_tarefa_de_incidente`, `formatos_das_notas_do_incidente` |
| `20261229110000` em diante | B | Registrar, busca de pessoas, mudança recente (invoker), canal `presencial`, prioridade, escalonamento (coluna `nivel_escalonamento`), gravidade e as guardas |
| `20261229120000` em diante | C | `mencoes_nota` (RLS e restritivas `_mfa` e `_demo_isolado` no mesmo arquivo), copiados, propagação aos filhos, erro conhecido |

### 6.3. Contratos da leva A

Comum a todas: `set search_path = ''`; `revoke execute ... from public, anon` (as `definer` também `service_role`); `grant execute ... to authenticated`. Guarda de sessão, na primeira instrução das `definer`: `auth.uid()` não nulo, `privado.usuario_ativo()`, `privado.mfa_satisfeito()`, senão `42501`; lote por `privado.perfil_demo_isolado()` e `privado.tarefa_do_lote`. Erros: `P0002` (não existe ou a pessoa não alcança, sem distinguir), `40001` (versão), `22023` (entrada), `23514` (estado). `p_id_correlacao` por `privado.marcar_correlacao`. Cada linha que uma prova troca fica sozinha numa linha e não se repete no cabeçalho.

**Gatilho `privado.travar_par_do_vinculo`** (`before insert` em `vinculos_tarefas`, definer: trava linhas que quem vincula só lê). `duplicado_de` e `pai_filho`: `for no key update` nas duas tarefas em ordem de id (linha da Prova 171); nunca `for update` (as chaves estrangeiras tomam `for key share`). `causado_por` com destino CHG fora de `em_implementacao`, `em_revisao`, `fechada`: `23514` (linha da Prova 185). Ciclo de três em `duplicado_de` não se forma porque o original precisa estar aberto e o duplicado fecha.

**Gatilho `privado.efeitos_do_duplicado`** (`after update of estado` em `tarefas`, definer: cancela ITASK e escreve no original, que quem age pode não alcançar para gravar). Só INC que vai de `novo`, `em_atendimento` ou `em_espera` a `fechado`. Sem vínculo `duplicado_de` de origem nele: `23514` (linha da Prova 170). Depois: código `duplicado`, `privado.cancelar_filhas_abertas`, nota pública de sistema no duplicado e nota privada no original. Os efeitos moram no gatilho para valerem em todo caminho (RPC nova, `mudar_estado_registro`, Data API).

**`public.marcar_duplicado(p_tarefa_id bigint, p_versao integer, p_original_numero text, p_id_correlacao uuid) returns jsonb`**, `security invoker` (a RLS decide). Ordem: origem INC sob `pode_atender_tarefa` (`P0002`); versão (`40001`); estado aberto (`23514`); original lido por número sob a RLS, INC, outro registro, mesmo lote (`P0002`); insert do vínculo (o gatilho trava); relê o original e o exige não terminal (`23514`); `update` do estado. Forma: `{ "id", "numero", "estado", "versao", "original": { "numero" }, "tarefas_canceladas" }`.

**`public.desfazer_vinculo(p_vinculo_id bigint, p_id_correlacao uuid)`**, `security definer` (não há grant de `delete`). Ordem: guarda de sessão; vínculo existe e `privado.pode_atender_tarefa(origem_id)` (linha da Prova 172), senão `P0002`; destino sob `privado.pode_ver_tarefa`, senão `P0002`; tipo em `relacionado`, `pai_filho`, `causado_por` (linha da Prova 173), senão `23514`; `delete` e evento interno `vinculo` com `dados.acao = 'desfeito'`. Forma: `{ "id", "tipo" }`.

**`public.ler_vinculos_do_registro(p_tarefa_id bigint)`**, `stable`, `security invoker`. Exige papel de atendimento e `pode_ler_interno`; a RLS esconde a ponta ilegível. Forma: `{ "vinculos": [{ "id", "tipo", "sentido", "numero", "titulo", "tipo_registro", "estado", "pode_desfazer" }] }`, até 200.

**Propagação da solução** (constraint trigger adiado, definer: o resolvedor pode não ler o duplicado). INC que termina a transação em `resolvido` com duplicados: nota pública de `origem = 'sistema'` em cada um (até 100), com código e solução. `if not o.sensivel then` decide se o texto vai (linha da Prova 187); sensível leva só o aviso de que o original foi resolvido. Não devolve nada.

**`public.adicionar_nota_formatada(p_tarefa_id bigint, p_corpo text, p_privada boolean, p_id_correlacao uuid)`**, `security invoker`: as regras de `adicionar_nota` (pública recusada em registro terminal) mais `formato = 'markdown_nota'` e `eh_atendente`. Forma: a de `adicionar_nota`.

**`public.editar_nota(p_nota_id bigint, p_privada boolean, p_corpo text, p_id_correlacao uuid)`** e **`excluir_nota(p_nota_id, p_privada, p_id_correlacao)`**, `security definer` (a sessão não tem `update`). Ordem: guarda; nota por id com `for no key update`; `autor_id = auth.uid()` (Prova 177), senão `P0002`; `pode_ver_tarefa`, e na privada `pode_escrever_interno` (Prova 179), senão `P0002`; `origem = 'app'`, sem `oculta_em` nem `excluida_em`; registro não terminal (`23514`); `criado_em > now() - interval '15 minutes'` (Prova 178), senão `23514`; corpo de 1 a 20.000 (`22023`). O formato não muda. Forma: `{ "id", "editada_em" }` ou `{ "id", "excluida_em" }`. A versão anterior vai para `versoes_notas_privadas` (gatilho existente) ou para a trilha (pública). O caso de uso repete a conferência de artigo interno citado (`referenciasDeArtigo` e `artigos_ilegiveis_no_registro`) na edição de nota pública, como em `lib/casos-de-uso/registros/notas.ts`; o teste prova que as marcas de formatação em volta do número não o escondem (paridade de `conhecimento-casos.json`). O portão de nota privada em saída (REV-031) é testado com texto formatado.

**`public.ler_linha_do_tempo(p_tarefa_id bigint, p_filtro text, p_notas_das_tarefas boolean, p_antes jsonb, p_limite integer)`**, `stable`, `security invoker`; limite de 1 a 50; exige papel de atendimento e `pode_ler_interno(p_tarefa_id)`. Nota de ITASK só com `pode_ler_interno` DA TAREFA (Prova 183). Corpo de nota excluída ou oculta nunca sai (Prova 176). Forma: `{ "itens": [{ "id", "tipo", "em", "autor", "texto", "formato", "privada", "editada_em", "excluida_em", "tarefa_numero", "nota_id", "minha" }], "proximo" }`.

**`public.ler_historico_do_registro(p_tarefa_id bigint, p_antes bigint, p_limite integer)`**, `stable`, `security definer` (a trilha só é lida por auditor e administrador pela RLS). Ordem: guarda; papel de atendimento; `privado.pode_ler_interno(p_tarefa_id)` (Prova 174), senão `P0002`; limite de 1 a 50. **Lista fechada** de tabelas (`tarefas`, `incidentes`, `vinculos_tarefas`, operação das notas) e de colunas (Prova 175); nunca `ip`, `canal`, `id_correlacao`, `ator_id` cru, `lote_demo_id` nem corpo de nota; `privado.mascarar_carga_auditoria` antes de responder (Prova 184). Forma: `{ "itens": [{ "em", "quem", "tipo_de_ator", "operacao", "mudancas": [{ "campo", "de", "para" }] }], "proximo" }`. É a maior superfície de ataque desta spec: as provas dela vêm primeiro.

**`public.ler_tarefa_de_incidente(p_numero text)`**, `stable`, `security invoker`: exige papel de atendimento, tipo `tarefa_incidente` e `pode_ler_interno` (Prova 186). Forma: `{ "id", "numero", "versao", "estado", "titulo", "descricao", "grupo", "responsavel", "pai": { "numero", "titulo", "estado" } | null }`, com `pai` nulo se a pessoa não o lê.

**`public.formatos_das_notas_do_incidente(p_numero text)`**, `stable`, `security definer`: a mesma posse de `ler_incidente_do_solicitante` (spec 0025) e só os ids das notas públicas visíveis com `markdown_nota`. Se a leitura da 0025 não expuser o id da nota, vira uma versão nova dela inteira (seção 13, item 3).

**`privado.fechar_incidentes_confirmados(p_lote integer)`**: sem grant; chamada pelo tique (etapa `fechamento`) pela conexão direta, em lotes, `for update skip locked`, listada em `FUNCOES_DA_CONEXAO_DIRETA`. `and i.confirmacao_prazo_em <= now()` é a linha da Prova 180. Devolve `{ "fechados" }`. No primeiro tique depois do deploy, os resolvidos antigos vencidos fecham (RN-170; o CHANGELOG avisa).

### 6.4. Ensaio e provas

`qa/banco/incidente-atendimento.sql`, antes do `configuracao.sql`, prefixo `c2700000`; verificações `AIN`, cada uma que confere "nenhuma linha indevida" exige `count(*) > 0` na linha devida. Concorrência por `dblink` com `lock_timeout`, sem `pg_sleep` fixo.

| Prova | Sem a correção (leva A) |
| --- | --- |
| 170 | a recusa sem vínculo: INC aberto fecha pela Data API |
| 171 | a trava do par: dois `duplicado_de` cruzados em paralelo passam |
| 172 | quem não atende a origem desfaz o vínculo |
| 173 | a recusa de desfazer `duplicado_de` |
| 174 | o `pode_ler_interno` do Histórico |
| 175 | a lista de colunas do Histórico (aparece `ip`) |
| 176 | o filtro do corpo de nota excluída na linha do tempo |
| 177 | a conferência do autor em `editar_nota` |
| 178 | a janela de 15 minutos |
| 179 | o `pode_ver_tarefa` em `editar_nota` e `excluir_nota` |
| 180 | a condição de prazo vencido no fechamento automático |
| 181 | a política restritiva do `formato` (solicitante grava `markdown_nota`) |
| 182 | a guarda de sessão do Histórico (MFA) |
| 183 | o `pode_ler_interno` da tarefa na linha do tempo do pai |
| 184 | a máscara da LGPD no Histórico |
| 185 | o estado da CHG em `causado_por` |
| 186 | o `pode_ler_interno` de `ler_tarefa_de_incidente` |
| 187 | o texto de original sensível copiado ao duplicado |

Sobram 188 e 189. As levas B e C precisam de **faixa nova** reservada pelo orquestrador (guardas de prioridade e de gravidade, tomada de outro responsável, mudança recente, escalonamento, menção, filhos, copiados e erro conhecido).

---

## 7. Telas e rotas

| Rota | Tela | Observação |
| --- | --- | --- |
| `/incidentes/[numero]` | TELA-106 | Abas completas; as ações novas no cabeçalho e no menu "Mais ações" |
| `/tarefas/[numero]` | TELA-109 (ITASK) | SCTASK, PTASK e CTASK continuam "em construção" (decisão aberta 6) |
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
| Fechar ou desfazer o que não se deve pela Data API (brechas da seção 2) | Gatilhos valem para todo caminho; `vinculos_tarefas` segue sem grant de `delete` | 170, 171, 172, 173 |
| Histórico vazar IP, identificador, corpo de nota privada ou dado anonimizado | Lista de colunas, `pode_ler_interno`, máscara da LGPD | 174, 175, 176 |
| Editar nota alheia, velha ou de registro que já não se lê (RN-364) | Autor, prazo, visibilidade, estado terminal | 177, 178, 179 |
| Nota privada ao solicitante (RF-182) | Sem caminho novo de saída; portão REV-031 testado contra a marcação; menção em privada só no app | CT-IN12; menção com faixa nova (C) |
| XSS por Markdown | Um só renderizador, escape completo, `urlSegura`; corpus hostil do CT da base reaproveitado em nota | CT-IN13 |
| Vínculo revelar registro que a pessoa não lê (título, existência) | Leitura `security invoker`; número inexistente e sem acesso respondem igual no diálogo | CT-IN03 |
| Propagação escrever onde o resolvedor não alcança | Definer só escreve nota de sistema, sem devolver nada do alvo; original sensível sem texto | 187, CT-IN06 |
| Demonstração cruzar com real | Conferência de lote em cada RPC e gatilho | CT-IN04 |
| Trava que faz deadlock | `for no key update`, ordem por id; `eventos_atividade` toma `for key share` na tarefa | 171 |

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
| CT-IN09 | Fechamento automático: vencido fecha, não vencido e reaberto não; dias úteis com fim de semana e feriado; lote | banco | 180 |
| CT-IN10 | Segunda reabertura avisa o coordenador uma vez; selo | banco e e2e | AIN |
| CT-IN11 | Linha do tempo com nota de ITASK, filtro e paginação sem repetir nem pular | banco e e2e | AIN |
| CT-IN12 | Portão de nota privada contra texto com marcação; e-mail sem corpo de nota | banco e unit | AIN |
| CT-IN13 | Perfil `nota` do renderizador: o que vira HTML, o que fica texto, corpus hostil, link `javascript:` | unit (100% de cobertura do módulo) | `tests/unit/` |
| CT-IN14 | Nota antiga e de integração saem como texto; portal mostra formatada | unit e e2e | falso do portal |
| CT-IN15 | Editar e excluir: autor, 15 minutos, origem, terminal, versões guardadas | banco e e2e | 177 a 179 |
| CT-IN16 | Histórico: colunas, sem IP, sem corpo, mascarado, sensível, solicitante recusado | banco | 174 a 176 |
| CT-IN17 | ITASK: assumir, mover, concluir; só nota privada; pai libera a resolução | e2e | falso |
| CT-IN18 | Registrar: prioridade e prazos da prévia iguais aos gravados; canal; transação com o vínculo | banco e e2e | AIN (B) |
| CT-IN19 | Assumir: GET sem efeito (contar chamadas); tomada com confirmação e aviso | e2e e banco | faixa nova (B) |
| CT-IN20 | Prioridade, escalonamento e grave: papéis, motivos, selos, SLA recalculado, recusa pela Data API | banco | faixa nova (B) |
| CT-IN21 | Menção, filhos, copiados, erro conhecido | banco e e2e | faixa nova (C) |
| CT-IN22 | axe e teclado nos estados novos, 360 e 1280, claro e escuro; zero violação de CSP | e2e | `test:e2e` |

O falso do e2e é o `tests/e2e/atendimento-falso.mjs` da 0023, ampliado; o portal usa o da 0025. Formato novo de RPC entra no falso no mesmo commit.

---

## 12. Impacto em documentação e release

README, `.env.example` (nada novo previsto), `AGENTS.md` (armadilhas: formato de nota, Histórico, gatilho de duplicado), CHANGELOG (inclui o fechamento de resolvidos antigos), `docs/provisionamento.md` e a conferência (função nova na conexão direta), runbook do tique (etapa `fechamento`). ADR nova para a formatação de nota. Os documentos em `docs/00-controle` e `docs/11-design` **não** se editam aqui: texto proposto para eles fica na seção 15. Migrações compatíveis (R10): coluna com padrão e gatilhos que não quebram o código anterior: ele só fecha duplicado por `mudarEstado` (`lib/casos-de-uso/registros/estado.ts`), e o domínio exige antes o vínculo (guarda `duplicado_de_aberto`); o gatilho acrescenta os efeitos que faltavam.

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

## 14. Decisões abertas para o PO

1. **Recorte e levas.** Aceitar três levas (A, B, C) ou cortar a C inteira para PEND? **Recomendo** três levas e a A primeiro: é o que impede encerrar um incidente hoje.
2. **Vínculo com registro que a pessoa não lê.** Omitir ou mostrar "Registro vinculado sem acesso" (RN-026)? **Recomendo** omitir, como na 0023; mostrar exige função `definer` que revela existência.
3. **Solicitante do duplicado no original** (RF-088 contra RN-024). **Recomendo** a RN-024: sem observador, com a solução copiada no próprio registro.
4. **Como a formatação é guardada.** Markdown restrito com coluna `formato` ou HTML sanitizado na gravação (RN-369 ao pé da letra)? **Recomendo** Markdown com renderização na leitura: um renderizador já testado e nenhum HTML no banco. Editor visual (WYSIWYG) fica fora.
5. **Fechamento automático** entra nesta spec, com job? **Recomendo** sim (A): sem ele "fechamento completo" não existe.
6. **TELA-109** só para ITASK, deixando SCTASK para a spec de pedidos? **Recomendo** sim; se outra spec em paralelo já cobre a tela inteira, a RF-IN16 sai daqui.
7. **Guardas de resolução no banco** (código, solução, filhas, PRB do grave): hoje um agente resolve pela Data API sem nada disso. **Recomendo** tratar só duplicado, prioridade e gravidade aqui e abrir a PEND-503 para uma spec de endurecimento, porque tocar `resolver_incidente` mexe com os caminhos do portal e da API.
8. **Solução de original sensível aos duplicados.** **Recomendo** não copiar o texto, só avisar que foi resolvido.
9. **Quem desfaz vínculo.** Quem atende a origem (recomendado) ou só quem o criou e o coordenador.
10. **Quem escala hierarquicamente.** **Recomendo** qualquer atendente do grupo, com motivo (só avisa); funcional segue quem pode reatribuir.
11. **Anexos.** O desenho tem (editor com anexo, `UploadAnexo`, RF-185 na TELA-106), mas não há antivírus (ADR 0022, L-002) e o download exige `verificacao = 'limpo'`. Opções: deixar fora (PEND-500), ou aceitar o envio sem antivírus só na instalação de demonstração. **Recomendo** deixar fora até o antivírus, numa spec própria.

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
| PEND-503 | Guardas de resolução e demais guardas de estado no banco |
| PEND-504 | Lembrete de 30 minutos do incidente grave e painel "Incidentes graves" |
| PEND-505 | Quadros do design para vincular, desfazer, duplicado e Histórico |
| PEND-506 | Atraso de 60 segundos do aviso de nota (RN-365): o despacho não o faz hoje |
| PEND-507 | Evento de atividade para mudança de campos de classificação |

Pendências da 0023 que esta spec resolve: PEND-366 (formatação), PEND-382 (tomar de outro, leva B) e PEND-384 (nota de ITASK na linha do tempo, leva A; os relógios de resposta no bloco "SLA em risco" continuam). Texto proposto para `docs/00-controle/pendencias.md`: as linhas acima, na integração.

## Rastreabilidade proposta

| Requisito | Fonte | Cobertura |
| --- | --- | --- |
| RF-IN01 a 07 | RF-088, RN-020 a 027 | leva A |
| RF-IN08, 09 | RF-086, RN-163 a 171 | leva A (o lado do solicitante é da 0025) |
| RF-IN10, 11 | RF-183, RN-003, RN-004, RN-366 | leva A |
| RF-IN12 a 15 | RF-180 a 182, RF-191, RN-350 a 373 | leva A; RF-185 fora (PEND-500) |
| RF-IN16 | RF-162, RF-163 (parcial), TELA-109 | leva A, só ITASK |
| RF-IN20 a 25 | RF-083, RF-087, RF-141, RF-221, RF-230, RF-233, RF-384 | leva B |
| RF-IN30 a 35 | RF-089, RF-090, RF-091, RF-184, RF-190, RF-284 | leva C |

## Aprovação

- [ ] Analista e arquiteto (autor, não aprova)
- [ ] Revisor de código e segurança (G1)
- [ ] QA
- [ ] Designer (telas sem quadro, divergência 1)
- [ ] PO (decisões da seção 14)
