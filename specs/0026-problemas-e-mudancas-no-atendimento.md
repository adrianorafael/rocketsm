# Spec: Problemas e mudanças no console do atendimento, primeira leva (mudanças: registrar, detalhe e calendário)

| | |
| --- | --- |
| **Spec** | `0026-problemas-e-mudancas-no-atendimento` |
| **Status** | proposta (aguarda o G1 e o portão de aprovação, R3); perguntas abertas decididas pelo orquestrador em 2026-12-19, por delegação do PO (seção 14) |
| **Autor** | squad da Fase 5 (analista e arquiteto) |
| **Data** | 2026-12-19 |
| **Versão alvo** | a definir pelo orquestrador, depois da versão da spec 0023 (0.22.0) e das propostas 0024 e 0025 |
| **Depende de** | spec 0023 (moldura `app/(atendimento)/`, `sessaoDoAtendimento()`, leituras do registro, padrões de diálogo e de resposta parcial), tratada aqui como contrato porque o código dela ainda não está na base; spec 0009 (servidor de problema e mudança); spec 0007 (`decidir_aprovacao`) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7, lucide-react (já no projeto). Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004). A Designer dá o parecer das divergências da seção 8 antes do portão |

---

## 1. Objetivo

Segunda spec de telas do console do atendimento, no modelo das specs 0021 e 0023. Leva ao código o ciclo de vida da mudança (CHG) e das tarefas de mudança (CTASK), que a spec 0009 entregou sem tela: hoje as rotas `/mudancas/[numero]` respondem com a página "em construção" da 0023 (RF-Q05) e não há como registrar, avaliar, aprovar, implementar e fechar uma CHG pelo FeedSM.

Esta leva cobre:

1. **TELA-117 Registrar mudança** (`/mudancas/registrar-mudanca`): o tipo primeiro, os campos de cada tipo, o questionário de risco, a conferência de janela, conflito e congelamento antes de gravar, "Criar rascunho" e, na emergencial, "Enviar para aprovação".
2. **TELA-108 Detalhe da mudança** (`/mudancas/CHG...`): cabeçalho com as ações por estado, abas Detalhes, Tarefas, Atividade, Vínculos, Aprovações, SLA e Histórico; janela, conflito e congelamento; risco; aprovação pelo CAB e pelos demais aprovadores; tarefas de mudança com as ações de cada linha; resultado e revisão pós-implementação.
3. **TELA-110 Calendário de mudanças** (`/mudancas/calendario`): visões de semana e de lista, congelamentos sobrepostos, conflito marcado com texto e ícone, painel de comparação de duas CHG em conflito.

Princípio, o mesmo das specs de telas anteriores: **a tela é casca, a regra está no servidor**. Identidade só por `getClaims()`; papel só por `public.minha_autorizacao()`. Toda gravação passa pelas Server Actions de `app/_acoes/mudancas.ts` e `app/_acoes/registros.ts` (spec 0009 e spec 0004), por `decidirAprovacao` (`app/_acoes/catalogo.ts`, spec 0007) ou pela ação nova de registro desta spec; toda leitura passa por um caso de uso, pela camada `lib/dados` e pela RLS da pessoa, com esquema Zod estrito.

### Por que este recorte (e a divisão em 0026 e 0027)

O pedido nomeia sete telas: TELA-107, 108, 110, 116, 117, 122 e 129. Juntas passam de quatro dias de um agente (estimativa na seção 15). O critério é o da spec 0023: **entra a tela que tem protótipo HTML aprovado** em `prototipo-html/telas/` (TELA-108, com detalhe e abas Tarefas, Aprovações e SLA; TELA-110; TELA-117, com o registro e o erro de validação). As telas sem protótipo (TELA-107 Detalhe do problema, TELA-116 Registrar problema, TELA-122 Mudar estado em lote, TELA-129 Configuração de mudanças) vão para a spec 0027, proposta na seção 15, com o servidor que falta já levantado aqui (seção 6), para o G1 olhar o conjunto de uma vez.

Mudanças antes de problemas: o ciclo da CHG tem aprovação, janela, conflito e congelamento, o que mais pesa em segurança e em regra; o problema reaproveita quase tudo (moldura, abas, vínculos, atividade) e chega mais barato na 0027.

## 2. O que já existe e não se repete

- **Servidor da spec 0009**: tabelas `mudancas`, `problemas`, `tarefas_mudanca`, `modelos_mudanca`, `tarefas_modelo_mudanca`, `servicos_mudanca`, `congelamentos_mudanca`, `servicos_congelamento` (`20261209100000_cria_problemas_e_mudancas.sql`); as guardas de avanço em gatilho (`20261209100100`); as RPCs `registrar_mudanca`, `salvar_mudanca`, `avancar_mudanca`, `reprogramar_mudanca`, `elevar_risco_mudanca`, `converter_em_normal`, `conceder_excecao_congelamento`, `reverter_mudanca`, `registrar_resultado_mudanca`, `registrar_revisao_pos_implementacao`, `criar_congelamento`, `salvar_modelo_mudanca`, `definir_situacao_modelo`, `conflitos_da_mudanca`, `calendario_mudancas` e `contexto_de_mudanca`.
- **Server Actions** de `app/_acoes/mudancas.ts`: `registrarMudanca`, `salvarMudanca`, `avancarMudanca`, `reprogramarMudanca`, `elevarRisco` (gestor de mudanças), `converterEmNormal`, `concederExcecaoCongelamento` (gestor), `reverterMudanca`, `registrarResultadoMudanca`, `registrarRevisaoPosImplementacao` (gestor), `criarCongelamento` (gestor ou administrador), `salvarModeloMudanca` e `definirSituacaoModelo` (gestor). De `app/_acoes/registros.ts`: `mudarEstado` (CTASK e cancelamento), `cancelar`, `atribuir`, `adicionarNota`, `criarTarefaFilha` (com `fase`), `vincular`. De `app/_acoes/catalogo.ts`: `decidirAprovacao`.
- **Leitura de dados**: `lib/dados/mudancas.ts` (`contexto`, `calendario`, `conflitos`, com esquemas estritos), `lib/dados/registros.ts` (`lerContexto`).
- **Domínio puro** de `lib/dominio/mudancas/`: `planoDeAprovacao` e `resultadoDoNivel` (`aprovacao.ts`), os esquemas de entrada (`entradas.ts`), `conferirAvancoDeMudanca` (`guardas.ts`), `JANELA_MAXIMA_HORAS` (72), `TOLERANCIA_DE_INICIO_MINUTOS` (15), `CALENDARIO_MAXIMO_DIAS` (92) e `momentoDeInicio` (`janela.ts`), `MENSAGENS_DE_MUDANCA` e `ROTULOS_DE_CAMPO` (`mensagens.ts`), `PONTOS_POR_RESPOSTA` e as faixas (`risco.ts`, 0 a 18 pontos), e o grafo da CHG e da CTASK em `lib/dominio/registros/maquina.ts`.
- **Da spec 0023 (contrato)**: a moldura do console, `sessaoDoAtendimento()` (exigirPapel agente, coordenador ou gestor de mudanças), o 403 pelo `forbidden()` do layout, o 404 do registro invisível por `app/(atendimento)/not-found.tsx`, `generateMetadata` depois da guarda, `public.ler_registro_do_atendimento(p_numero)` (nulo, `{pode_ler_interno: false, ...}` ou o registro completo), `public.ler_atividade_do_registro`, a aba Atividade com o editor de nota pública e privada, a aba Vínculos só leitura, a aba SLA, o resolvedor `/registros/[numero]`, os diálogos fora do `<form>`, `MensagemDaAcao`, a resposta parcial (CT-Q17) e o módulo do falso `tests/e2e/atendimento-falso.mjs`.
- A fundação visual das specs 0015 a 0023 (`Botao`, `BotaoLink`, `Migalhas`, `Faixa`, `EstadoVazio`, `Esqueleto`, `Icone`, `Selo`, `PaginaDeErro`, o diálogo, `FocoNoTitulo`, a CSP com nonce e o tema pelo cookie).

## 3. Fora de escopo (recortado, com pendência proposta)

- **Para a 0027** (seção 15): TELA-107, TELA-116, TELA-122 e TELA-129, com as correções de servidor que cada uma pede (seção 6).
- **Aviso de mudança agendada aos interessados** (RF-142, Fase 2) e **pauta do comitê** (RF-143, Fase 2): o protótipo da TELA-108 desenha "Aviso aos interessados" e o da TELA-110 "Comitê de mudanças às 14:00"; ficam fora (divergência 5).
- **Notificação do gestor no atraso da mudança**: a aba SLA do protótipo promete "a gestora é avisada"; o servidor não tem esse aviso (divergência 7, PEND-405).
- **Editar e excluir congelamento**: não há RPC (só `criar_congelamento`); a tela de congelamentos é da TELA-129 (0027).
- **Desfazer vínculo**: não há política de `delete` em `vinculos`; a aba Vínculos da CHG só acrescenta (divergência 11).
- **Decisão pelo delegado do aprovador e pelo aprovador do CAB sem papel de atendimento**: decidem pela central de aprovações (TELA-022 e TELA-111, spec futura); nada de visão fora da moldura do console nesta leva (questão decidida 3, divergência 9, PEND-403). O delegado não vê a CHG pela RLS (`pode_ver_tarefa` só conhece o participante `aprovador`); o aprovador sem papel de atendimento recebe o 403 da moldura.
- **Visão de mês do calendário** e **janelas de manutenção** (RF-137): a leva tem semana e lista; a visão de mês e as janelas de manutenção, que não existem no modelo de dados, ficam para a 0027 (divergência 10, PEND-406).
- **CI/CD** (RF-144): a API de mudança padrão não é desta spec.
- **Anexos** (RF-185): continuam recusados até o antivírus.

## 4. Requisitos funcionais

Os requisitos locais usam o prefixo de duas letras MU (RF-MU, CT-MU), conferido livre por `git grep` em todos os ramos (questão decidida 1, seção 14).

### Moldura, rotas e guarda

- **RF-MU01** As páginas desta spec ficam em `app/(atendimento)/mudancas/`: `registrar-mudanca/page.tsx`, `calendario/page.tsx` e `[numero]/page.tsx` (esta última troca a página "em construção" da 0023). Os segmentos fixos vencem o dinâmico no App Router (a verificar em `node_modules/next/dist/docs/` na implementação, R4); o `[numero]` continua conferindo o padrão `CHG\d+` e o 308 para maiúsculas da 0023 (RF-Q06).
- **RF-MU02** Toda página começa por `sessaoDoAtendimento()`, ANTES de ler parâmetros, query string ou dados, como na 0023. Quem não tem papel de atendimento recebe o 403 da moldura; o registro que a pessoa não vê recebe o 404 do console. Nenhum `loading.tsx` acima da guarda nem acima da leitura que decide o 404; o esqueleto vem de `Suspense` dentro da página.
- **RF-MU03** A moldura ganha a entrada "Mudanças", que leva a `/mudancas/calendario`. O calendário e a fila filtrada por tipo mudança (0023, filtro da fila) têm o botão "Registrar mudança". As rotas novas entram em `lib/rotas.ts` (`rota('mudancas.registrar')`, `rota('mudancas.calendario')`, `rota('mudancas.detalhe', numero)`), e o SD-055 é atualizado na implementação.
- **RF-MU04** `generateMetadata` depois da guarda: "Registrar mudança", "Calendário de mudanças" e "CHG0000412 Troca de nobreak" (o título só para quem lê o interno; quem não lê vê "Mudança CHG0000412").

### TELA-117 Registrar mudança

- **RF-MU05** O tipo vem primeiro, num grupo de rádio com legenda "Tipo da mudança": "Normal", "Padrão (a partir de modelo)" e "Emergencial", cada um com uma linha de explicação (textos do protótipo, salvo a divergência 2). A escolha muda os campos sem recarregar e sem perder o que já foi digitado nos campos comuns.
- **RF-MU06** (alterado pela Emenda do G1, G0026-05) Campos comuns: título, descrição, grupo responsável (só os grupos em que a pessoa atende mudança, por `acessos_atribuidos('atender')`; o gestor de mudanças vê todos), responsável (combobox de pessoa do grupo, opcional), serviço principal, serviços afetados (lista de seleção múltipla). Sistemas afetados ficam fora desta leva (divergência 14, PEND-408). Normal: justificativa, janela (início e fim, em `datetime-local` com o fuso da instalação escrito ao lado, "Horário de Brasília" pelo parâmetro de fuso), plano de implementação, plano de teste (ou a justificativa de não testar), plano de reversão e tempo de reversão em minutos, e o questionário de risco (divergência 3). Padrão: o modelo ativo (lista de `modelos_mudanca` ativos legíveis) e a janela; os campos do modelo aparecem só leitura. Emergencial: justificativa da emergência e o incidente que motivou (campo de número `INC`), com a regra "um ou outro" do servidor, mais a justificativa "ciente do conflito" quando a conferência da janela acusa conflito visível ou oculto (o gatilho de 20261209100100 a exige ao entrar em `aguardando_aprovacao`).
- **RF-MU06a** (alterado pela Emenda do G1, G0026-08) Grupo e responsável decidem se o registro passa: `salvar_mudanca` (por `privado.travar_registro`) e `vinculos_insert` exigem `pode_atender_tarefa` na CHG nova, que só vale para o grupo da pessoa, para o responsável e para o gestor de mudanças. Por isso o seletor de grupo é restrito (RF-MU06); um grupo alheio vindo da Data API ou de formulário forjado faz a RPC inteira falhar com 42501 e nada é gravado (AMU07).
- **RF-MU07** (alterado pela Emenda do G1, G0026-09) O questionário de risco mostra as perguntas e respostas de `PONTOS_POR_RESPOSTA` (`lib/dominio/mudancas/risco.ts`, que não importa nada, conferido em 79c8f50; o Client Component pode importar o valor, armadilha do Zod 4 e da CSP) e a soma ao vivo, "11 de 18 pontos, risco médio" (divergência 1). A soma da tela é só informação; a faixa gravada é a do servidor (`privado.pontuar_risco`).
- **RF-MU08** "Janela e conflitos": ao sair do campo de fim, do serviço principal ou dos serviços afetados, a tela pede ao servidor `conferirJanela` (Server Action nova de leitura, seção 6) com serviços, início e fim. O quadro mostra "Sem conflito", "Conflito com CHG0000409 Troca de nobreak, 09/12 21:00 a 23:00" (só as CHG que a pessoa vê), "Há mais 1 mudança em conflito que você não pode ver." (contagem das ocultas, sem número nem título) e o congelamento ("A janela cai no congelamento Fechamento contábil de dezembro, 28/12 a 05/01."). A conferência não bloqueia o rascunho: bloqueia o avanço, no servidor.
- **RF-MU09** "Criar rascunho" grava tudo numa transação só pela Server Action nova `registrarMudancaCompleta` (RPC `public.registrar_mudanca_completa`, seção 6): sem ela, o registro sairia em três ou quatro chamadas (`registrar_mudanca`, `salvar_mudanca`, os vínculos e, na emergencial, o avanço), e uma falha no meio deixaria uma CHG pela metade. Sucesso leva ao detalhe da CHG com a faixa "Mudança CHG0000412 registrada como rascunho.".
- **RF-MU10** Na emergencial, o botão principal é "Enviar para aprovação" (registra e avança para `aguardando_aprovacao` na mesma transação); "Criar rascunho" fica como secundário (divergência 4). Se o avanço for recusado pela guarda, nada é gravado e a tela mostra a mensagem do servidor (por exemplo "Vincule o incidente que motivou a mudança ou escreva a justificativa da emergência.") com os campos preenchidos.
- **RF-MU11** Na padrão sem modelo ativo, o seletor dá lugar ao estado vazio "Nenhum modelo de mudança padrão está ativo. Quem cadastra modelos é o gestor de mudanças." e o botão fica desabilitado com o motivo escrito.
- **RF-MU12** Quando a TELA-117 é aberta a partir de um incidente (`?incidente=INC0004512`) ou de um problema (`?problema=PRB0000012`), o número vem preenchido; a RPC confere o vínculo (`relacionado` CHG para INC, que é o que a origem de `causado_por` permite na direção contrária, e `resolve` CHG para PRB, RN-214) com a RLS da pessoa: número que a pessoa não vê é recusado com a mesma mensagem do número inexistente ("Incidente não encontrado.").
- **RF-MU13** Erros de validação seguem o padrão do portal: resumo no topo com links para os campos, `aria-invalid` e mensagem em cada campo, foco no resumo, nada do que foi digitado se perde (`onSubmit` com `startTransition`, armadilha do React 19).

### TELA-108 Detalhe da mudança

- **RF-MU14** A página resolve o número por `ler_registro_do_atendimento` (0023): nulo dá 404; `pode_ler_interno` falso dá a **visão do aprovador** quando a pessoa tem aprovação nesta CHG (RF-MU25) e, fora disso, o resumo "Você pode ver esta mudança, mas não o atendimento interno." (o texto da 0023 com "mudança"). Com o interno, a página lê `ler_mudanca_do_atendimento` (seção 6) e `contexto_de_mudanca`.
- **RF-MU15** (alterado pela Emenda do G1, G0026-05 e G0026-12) Cabeçalho: número, título, selo do tipo, etiqueta de estado (texto e ícone, nunca só cor), selo de risco ("Risco médio"), grupo e responsável, e as ações por estado, calculadas pela tela a partir de `destinosPossiveis` e do contexto, e conferidas de novo no servidor:

| Estado | Ação (principal primeiro) | Quem (grafo de `maquina.ts` e gatilhos de 20261209100100) |
| --- | --- | --- |
| `rascunho` | Salvar | quem atende a CHG |
| `rascunho` | Enviar para avaliação (normal); Enviar para aprovação (emergencial) | solicitante ou responsável |
| `rascunho` | Agendar (padrão) | responsável |
| `rascunho` | Converter em normal (padrão, RN-253) | quem atende a CHG (`converter_em_normal` confere por `privado.travar_registro`) |
| `rascunho` | Cancelar mudança | responsável ou gestor |
| `avaliacao` | Salvar (questionário) | quem atende a CHG |
| `avaliacao` | Enviar para aprovação; Devolver ao rascunho (com nota) | gestor de mudanças (o gatilho recusa outro papel com 42501) |
| `avaliacao` | Elevar risco | gestor de mudanças |
| `avaliacao`, `aguardando_aprovacao`, `agendada` | Cancelar mudança | responsável ou gestor |
| `agendada` | Iniciar implementação | responsável ou gestor (antes da tolerância, só o gestor, com justificativa; RF-MU16) |
| `agendada` | Reagendar; Devolver ao rascunho (com nota) | responsável (reagendar); responsável ou gestor (devolver) |
| `rascunho`, `avaliacao`, `aguardando_aprovacao` | Conceder exceção de congelamento (normal) | gestor, quando a janela cai num congelamento (Emenda do G1, G0026-05) |
| `aguardando_aprovacao` | Devolver ao rascunho (com nota; normal) | gestor de mudanças (Emenda do G1, G0026-12) |
| `em_implementacao` | Enviar para revisão; Reverter | responsável ou gestor |
| `em_revisao` | Registrar resultado; Fechar | responsável ou gestor |
| `em_revisao` | Revisão pós-implementação (emergencial) | gestor |
| `fechada`, `cancelada` | nenhuma | |

A ação que a pessoa não pode fazer não aparece; a que ela pode fazer mas a guarda ainda barra (campos faltando, tarefas abertas, sem aprovação) aparece desabilitada com o motivo do contexto.

- **RF-MU16** "Iniciar implementação" antes da tolerância: para o responsável, fica desabilitado com "A implementação pode começar a partir de 15 minutos antes do início da janela." e a hora em que libera (`momentoDeInicio`); para o gestor de mudanças, fica habilitado e o diálogo pede a justificativa do início antecipado (`p_justificativa_inicio`, RN-273). Depois do fim da janela, desabilitado com "A janela expirou. Reprograme ou cancele a mudança." O servidor recusa do mesmo jeito.
- **RF-MU17** (alterado pela Emenda do G1, G0026-11) Aba **Detalhes**: descrição, justificativa, janela (com o fuso escrito), serviços, sistemas afetados, modelo (padrão: nome, quem ativou e quando), planos e tempo de reversão, questionário com a soma, as justificativas preenchidas e a seção **Conflitos e congelamento**: cada conflito visível com número (link), título e sobreposição ("se sobrepõem por 1 hora"), a contagem das ocultas, o congelamento e a exceção concedida. Os campos editáveis seguem as guardas do servidor por estado (planos e justificativas só em `rascunho`; questionário em `rascunho` e `avaliacao`; janela até `agendada`, por "Reagendar" depois do rascunho); fora disso aparecem só leitura, com a razão ("Os planos só mudam no rascunho.").
- **RF-MU18** **Ciente do conflito e demais justificativas do avanço**: o servidor já recebe `p_justificativa_conflito`, `p_justificativa_fora_do_prazo` e `p_justificativa_inicio` em `avancar_mudanca` (e a do conflito em `reprogramar_mudanca`), com 10 a 1000 caracteres (gatilho de 20261209100100 e `entradas.ts`). Nenhuma RPC nova: quando o contexto acusa conflito (visível ou oculto), janela a menos de 3 dias úteis ou início fora da janela, o diálogo do avanço ("Enviar para avaliação", "Enviar para aprovação", "Agendar", "Iniciar implementação", "Reagendar") pede a justificativa que falta, com o texto de `MENSAGENS_DE_MUDANCA`, e a envia com `avancarMudanca` ou `reprogramarMudanca`. A justificativa gravada aparece na seção com o texto e na trilha (aba Histórico).
- **RF-MU19** (alterado pela Emenda do G1, G0026-09) Aba **Tarefas**: as CTASK agrupadas por fase (planejamento, implementação, teste, as fases do modelo de dados; divergência 6), com número, título, grupo, responsável, estado e as ações de cada linha que a pessoa pode fazer (`pode_atender` por CTASK, da leitura nova): "Começar" (`aberta` para `em_atendimento`), "Concluir" e "Não concluída" (com nota obrigatória, diálogo), "Cancelar" (com motivo). Gravação por `mudarEstado` com a versão da CTASK. "Adicionar tarefa" (com a fase) por `criarTarefaFilha`, só quando `aceitaTarefaFilha` e a pessoa atende a CHG. A linha leva ao detalhe da tarefa (TELA-109, ainda "em construção" na 0023).
- **RF-MU20** Aba **Atividade**: a da 0023 (linha do tempo e editor de nota pública e privada), sem mudança de regra.
- **RF-MU21** Aba **Vínculos**: a lista da 0023, mais "Vincular incidente" e "Vincular problema" (por número, `vincular`, tipos `relacionado` e `resolve`), sem desfazer (divergência 11).
- **RF-MU22** Aba **Aprovações**: os conjuntos e níveis (`planoDeAprovacao` só para explicar a ordem), cada aprovação com aprovador (nome), estado, decisão, comentário e data; aprovações de nível futuro com "Aguardando o nível anterior.".
- **RF-MU23** **Decidir pela aba**: quando a pessoa logada tem aprovação pendente do nível corrente nesta CHG (titular; o delegado fica para a PEND-403), a aba mostra "Aprovar", "Aprovar com ressalva" (comentário obrigatório) e "Rejeitar" (motivo de 10 caracteres ou mais), num diálogo fora do `<form>` da aba, gravando por `decidirAprovacao`. A aprovação é a da spec 0007, sem versão: duas decisões simultâneas são resolvidas pelo servidor; a segunda recebe a mensagem de aprovação já decidida e a aba relê.
- **RF-MU24** "Envolvido não aprova": `decidir_aprovacao` (20261207100200) recusa quando quem decide ou o aprovador titular é envolvido no registro, e `privado.envolvido_no_registro` (cópia vigente em 20261209100200) diz envolvido quem é solicitante, o responsável da CHG, beneficiário ou participante como solicitante ou beneficiário; membro do grupo atribuído NÃO é envolvido. A tela não mostra os botões ao envolvido e mostra "Você está envolvido nesta mudança e não pode aprová-la."; o sinal é `pode_decidir`, calculado pela leitura nova com a mesma função (executável por `authenticated`: a verificar o grant na implementação; se não for, a leitura chama por uma função `privado` nova com o grant, que entra na lista da PRV12d ou da PRV12e).
- **RF-MU25** (alterado pela Emenda do G1, G0026-04) **Visão do aprovador**: quem tem aprovação nesta CHG e não lê o interno (aprovador de outro grupo, com papel de atendimento) vê cabeçalho, Detalhes (os campos de `mudancas`, que a política nova `mudancas_select` lhe dá por ter aprovação na CHG, RF-MU38), a seção de risco, a janela e a aba Aprovações com a decisão; sem Atividade interna, sem Tarefas, sem conflitos e sem nenhuma ação além da decisão. A faixa diz "Você está vendo esta mudança como aprovador."
- **RF-MU26** Aba **SLA**: "Mudanças não têm SLA de fábrica." e, quando houver relógio, a aba SLA da 0023; sem a promessa de aviso (divergência 7).
- **RF-MU27** (alterado pela Emenda do G1, G0026-07) Aba **Histórico**: a trilha da CHG (`auditoria` com `tabela` `mudancas`, `aprovacoes` e `tarefas_mudanca`, que já são auditadas), lida por RPC nova `ler_historico_de_mudanca` (seção 6), com os campos mascarados por `privado.mascarar_carga_auditoria`.
- **RF-MU28** **Em revisão**: "Registrar resultado" abre o diálogo com resultado (`sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`), início e fim reais, observações (obrigatórias em `falha` e `revertida`, "Descreva o que levou à reversão") e, em `falha` e `revertida`, o link "Registrar problema" (leva à TELA-116, que na 0027; até lá, a rota "em construção"). "Fechar" mostra os campos faltando pelo `contexto_de_mudanca` (resultado, lições com 30 caracteres, tarefas abertas, revisão pós-implementação da emergencial).
- **RF-MU29** Mensagens: toda recusa do servidor vem de `MENSAGENS_DE_MUDANCA` pela tradução já existente; nenhuma mensagem do banco chega à pessoa. Conflito de versão: "A mudança foi alterada por outra pessoa. Atualize a página e tente de novo." com o botão "Atualizar".

### TELA-110 Calendário de mudanças

- **RF-MU30** Visão de **semana** (padrão) e de **lista**, com navegação "Semana anterior", "Hoje", "Próxima semana" e o intervalo na query string (`?de=2026-12-07&visao=semana`), validado no servidor (no máximo 92 dias, `CALENDARIO_MAXIMO_DIAS`). Filtros por serviço, grupo, tipo, risco e estado, na query string, com lista fechada.
- **RF-MU31** A leitura é `calendario_de_mudancas_do_atendimento` (RPC nova, seção 6), não a `calendario_mudancas` atual: a atual não filtra o lote de demonstração e devolve o risco e o sinal de conflito a quem não lê o interno (seção 9). Cada CHG mostra número, título, janela, estado (texto e ícone) e, em conflito, o ícone com o texto "Em conflito"; congelamentos aparecem como faixas no dia com o nome e o período.
- **RF-MU32** Na visão de semana, cada dia é uma lista (`<ol>` com cabeçalho do dia), não uma grade posicionada por altura: a CSP não aceita `style` e a posição por minuto exigiria um utilitário por horário (divergência 8). A ordem é pelo início da janela.
- **RF-MU33** **Comparar**: selecionar uma CHG em conflito abre o painel de comparação com as duas (número, título, janela, serviços em comum, sobreposição) e as ações que a pessoa pode fazer: "Abrir CHG0000412" e, quando ela atende uma das duas, "Reagendar" (leva ao detalhe com o diálogo aberto, `?acao=reagendar`). A ciência do conflito é dada no avanço (RF-MU18). Só aparecem pares em que a pessoa vê as duas CHG; a outra metade oculta vira "Em conflito com uma mudança que você não pode ver.".
- **RF-MU34** Estado vazio: "Nenhuma mudança nesta semana." com "Registrar mudança".

### Servidor que falta (migrações e camadas)

- **RF-MU35** Migração `20261228100000_cria_leituras_de_mudanca_do_atendimento.sql`: `public.ler_mudanca_do_atendimento`, `public.conferir_janela_de_mudanca`, `public.calendario_de_mudancas_do_atendimento` e `public.ler_historico_de_mudanca` (seção 6).
- **RF-MU36** Migração `20261228100100_cria_registro_completo_de_mudanca.sql`: `public.registrar_mudanca_completa` (seção 6).
- **RF-MU38** (alterado pela Emenda do G1, G0026-04) Migração `20261228100200_restringe_leitura_de_mudancas_e_problemas.sql` (questão decidida 2; PEND-402): `mudancas_select` passa a `privado.pode_ler_interno(id) or exists (select 1 from public.aprovacoes a where a.tarefa_id = mudancas.id and a.aprovador_id = (select auth.uid()))` (o aprovador titular lê o que decide; o participante comum, não) e `problemas_select` passa a `privado.pode_ler_interno(id)`. O `tarefas_mudanca_select` não muda (a fase da CTASK não é plano nem justificativa). R10 conferido em 79c8f50: nenhum código lê `mudancas` nem `problemas` direto pela Data API (`git grep` em `lib/`, `app/` e `tests/e2e/`); as leituras são as RPCs definer (`contexto_de_mudanca`, `contexto_de_problema`, `calendario_mudancas`, `conflitos_da_mudanca`), e as RPCs invoker que tocam as tabelas (`salvar_mudanca`, `avancar_mudanca`, `reprogramar_mudanca`, `registrar_analise_problema`, `resolver_problema`, `fechar_problema`, `vincular_erro_conhecido`) já exigem `pode_atender_tarefa`, contido em `pode_ler_interno`; os gatilhos de guarda são definer. A verificar no ensaio: `registrar_mudanca` e `registrar_problema` (invoker) para quem abre e ainda não atende o registro, e as verificações antigas de `problemas-e-mudancas.sql`, `registros.sql`, `sla.sql`, `lgpd.sql` e `conhecimento.sql` que leem as tabelas como participante (se alguma esperar a leitura, ela muda junto, com o motivo).
- **RF-MU39** Migração `20261228100300_filtra_conflitos_e_calendario_de_mudancas.sql` (questão decidida 6; PEND-400 e PEND-401): cópias inteiras de `public.conflitos_da_mudanca` (só as CHG pelo predicado "quem vê" do C3 da Emenda do G1) e de `public.calendario_mudancas` (filtro do lote; `risco` nulo e `conflito` falso para a CHG cuja leitura interna a pessoa não tem). As duas mantêm a forma que os esquemas estritos de `lib/dados/mudancas.ts` leem (`risco` já é anulável e `conflito` continua booleano; R10).
- **RF-MU40** Migração `20261228100400_isola_conflitos_por_lote.sql` (questão decidida 8): cópia inteira de `privado.conflitos_mudanca` que só conta CHG do mesmo lote (`tarefas.lote_demo_id` igual, nulo com nulo), emenda E1 da RN-262 (seção 8). Nenhuma prova antiga sabota essa função (conferido em `qa/banco/provar-regressao.sh`); o grant a `authenticated` continua (a PRV12d a lista).
- **RF-MU37** Camadas: `lib/dados/mudancas.ts` ganha `lerDoAtendimento`, `conferirJanela`, `calendarioDoAtendimento`, `historico` e `registrarCompleta`, cada um com esquema Zod estrito; `lib/casos-de-uso/mudancas/` ganha os casos de uso de leitura (o padrão da 0023, com `ContextoExecucao`) e o de gravação; `app/_acoes/mudancas.ts` ganha `registrarMudancaCompleta` e `conferirJanela` (leitura chamada pela tela, com `exigirPapel` dos três papéis). O limite de taxa da conferência mora DENTRO da RPC, no banco (questão decidida 7), e vale também para quem chama pela Data API: a ação só traduz a recusa ("Muitas conferências seguidas. Espere um minuto e tente de novo.").

## 5. Requisitos não funcionais

- Leitura do detalhe em no máximo três idas ao banco (registro, mudança, contexto), em paralelo depois da guarda.
- Nenhum `process.env` novo; nenhum segredo; log só por `lib/observabilidade` com os campos da SD-080 (`mudancas.registrar_completa`, `mudancas.conferir_janela`).
- Datas e horas pelo fuso do parâmetro da instalação (`ler_parametros`, com `FUSO_DE_RESERVA` quando a leitura falha, como na 0021); a tela escreve o fuso ao lado do campo.
- R10: as RPCs novas não mudam a forma das antigas lidas por esquema estrito (`contexto_de_mudanca`, `calendario_mudancas`); a leitura nova é RPC nova.

### Acessibilidade (WCAG 2.2 AA)

- Um `<main>`, `h1` único com o foco na troca de rota; abas como links com `aria-current`; o tipo da TELA-117 em `fieldset` com `legend`; o questionário em `fieldset` por pergunta; a soma em região viva educada ("11 de 18 pontos, risco médio").
- O quadro "Janela e conflitos" é região viva educada, anunciada só quando o resultado muda.
- O calendário de semana é uma lista por dia com `h2` do dia; o conflito é texto e ícone; a navegação de semana são links com texto; o painel de comparação é diálogo com foco preso e volta ao gatilho.
- Contraste e alvo de toque do handoff; 320 px sem rolagem horizontal (a semana vira lista de dias empilhados abaixo de `md`).

### CSP

Nenhum atributo `style`, `next/image`, `next/font` nem script inline. O calendário não posiciona por altura (RF-MU32). Client Components não importam valor de módulo com Zod: o questionário e a soma vêm de um módulo sem Zod (RF-MU07).

### Estados das telas

| Estado | TELA-117 | TELA-108 | TELA-110 |
| --- | --- | --- | --- |
| Carregando | esqueleto do formulário dentro de `Suspense`, depois da guarda | esqueleto do cabeçalho e da aba, com o título fora de `[data-esqueleto]` | esqueleto da semana |
| Vazio | padrão sem modelo ativo (RF-MU11) | aba Tarefas: "Nenhuma tarefa nesta mudança."; Aprovações: "A aprovação começa quando a mudança vai para aprovação."; Vínculos: o vazio da 0023 | "Nenhuma mudança nesta semana." (RF-MU34) |
| Erro de leitura | `PaginaDeErro` do console com "Tentar de novo" | idem | idem; filtros mantidos na URL |
| Sem permissão | 403 da moldura | 403 da moldura; 404 do registro invisível; resumo sem o interno (RF-MU14) | 403 da moldura |
| Conflito de versão | não se aplica (registro novo) | faixa com "Atualizar" (RF-MU29) | não se aplica |
| Resposta parcial | não existe: o registro é atômico (RF-MU09) | o "Salvar" e o avanço são chamadas separadas: o diálogo do avanço só abre com o formulário salvo, e o salvar que falha não avança (padrão da CT-Q17) | não se aplica |
| Limite da conferência | "Muitas conferências seguidas. Espere um minuto e tente de novo." (`54000`); `55P03` e `25000` como a conferência indisponível (Emenda do G1, G0026-14) | não se aplica | não se aplica |
| Conferência indisponível | o quadro "Janela e conflitos" diz "Não foi possível conferir a janela agora. A conferência é feita de novo ao avançar." e não bloqueia o rascunho | não se aplica | não se aplica |

## 6. Modelo de dados

Nenhuma tabela nova. Cinco migrações (100000 a 100400), compatíveis com o código anterior (R10): funções novas, duas políticas trocadas (RF-MU38) e três cópias inteiras que mantêm a forma (RF-MU39, RF-MU40). A ciência do conflito não precisa de RPC: `avancar_mudanca` e `reprogramar_mudanca` já a recebem (RF-MU18).

### Funções novas (20261228100000)

**`public.ler_mudanca_do_atendimento(p_tarefa_id bigint) returns jsonb`**, `stable`, `security invoker`, `set search_path = ''`:
- Guarda na linha de forma fixa do C1 da Emenda do G1 (com `privado.mfa_satisfeito()`), igual nas quatro leituras.
- Tipo `mudanca` exigido; outra coisa, nulo.
- Sem `pode_ler_interno` e com aprovação da pessoa nesta CHG (`aprovacoes.aprovador_id = auth.uid()`): `{"visao": "aprovador", ...}` com os campos de `mudancas`, a janela, o risco, os serviços e as aprovações da CHG (com nome), e `pode_decidir` por aprovação; sem CTASK, sem conflitos.
- Sem `pode_ler_interno` e sem aprovação: `{"visao": "resumo"}`.
- Com `pode_ler_interno`: `{"visao": "completa", ...}`: campos de `mudancas`, serviços afetados (id e nome), modelo (nome, ativado por e ativado em), aprovações com nomes e `pode_decidir`, CTASK com `fase`, `versao` e `pode_atender` (por `privado.pode_atender_tarefa`), conflitos visíveis (de `privado.conflitos_mudanca`, cruzados com `public.tarefas` sob a RLS da pessoa) e `conflitos_ocultos` (contagem).
- Invoker: a RLS de `tarefas`, `mudancas`, `aprovacoes` e `tarefas_mudanca` vale; a restritiva `_demo_isolado` também.
- `revoke execute ... from public, anon, service_role; grant execute ... to authenticated`.

**`public.conferir_janela_de_mudanca(p_servicos bigint[], p_inicio timestamptz, p_fim timestamptz, p_mudanca_id bigint default null) returns jsonb`**, `volatile` (grava a tentativa do limite), `security definer` (precisa ver CHG de outros grupos para contar o conflito), `set search_path = ''`:
- Guarda: a linha de forma fixa do C1 da Emenda do G1, senão 42501. Com `p_mudanca_id`, exige `privado.pode_ler_interno(p_mudanca_id)`, senão 42501 (não vira oráculo de CHG alheia).
- Limite por pessoa (questão decidida 7): `privado.reservar_tentativa_de_limite('conferir_janela:' || auth.uid(), 60, 60)` logo depois da guarda; sem vaga, recusa com `54000` (a ação traduz). A função de limite recusa fora de READ COMMITTED (25000) e a trava ocupada sai em `55P03`: as duas viram "tente de novo" na tela. É a primeira RPC da sessão que chama o limite por dentro: a verificar se o PostgREST roda a função `volatile` em transação de escrita (o `rpc` do supabase-js usa POST).
- Entrada: até 21 serviços (alterado pela Emenda do G1, G0026-10), janela com fim depois do início e no máximo 72 horas; senão 22023.
- Conflitos: CHG em `avaliacao`, `aguardando_aprovacao`, `agendada` e `em_implementacao` com serviço em comum e janela sobreposta, fora a própria `p_mudanca_id`, **do mesmo lote** (o da `p_mudanca_id`, ou o da pessoa por `privado.meu_lote_demo()` quando a CHG ainda não existe): o MESMO conjunto que `privado.conflitos_mudanca` conta na guarda depois da RF-MU40 (paridade provada no ensaio, AMU04). CHG de outro lote não entra nem na contagem (G0025-01).
- Detalhe (número, título, janela, sobreposição em minutos) só das CHG com `privado.pode_ver_tarefa`; as demais entram só em `conflitos_ocultos` (residual aceito, P-397).
- Congelamentos que abrangem algum serviço e cruzam a janela (nome, início e fim), mais `excecao` quando `p_mudanca_id` tem exceção.
- `revoke ... from public, anon, service_role; grant ... to authenticated`.

**`public.calendario_de_mudancas_do_atendimento(p_de timestamptz, p_ate timestamptz, p_filtros jsonb) returns jsonb`**, `stable`, `security definer`, `set search_path = ''`:
- Guarda do C1 da Emenda do G1 (42501); intervalo de até 92 dias (22023); filtros por lista fechada de chaves (`servicos`, `grupos`, `tipos`, `riscos`, `estados`), outra chave dá 22023.
- Só CHG com `privado.pode_ver_tarefa` e do lote da pessoa. Risco e conflito só quando `privado.pode_ler_interno` da CHG; senão as chaves vêm nulas.
- Pares de conflito só entre CHG que a pessoa vê; a CHG com conflito oculto ganha `conflito_oculto: true`, sem número.
- Congelamentos do intervalo; nenhum para o perfil isolado (alterado pela Emenda do G1, G0026-03).

**`public.ler_historico_de_mudanca(p_tarefa_id bigint, p_cursor bigint default null) returns jsonb`**, `stable`, `security definer`, `set search_path = ''`:
- Guarda do C1 da Emenda do G1 e `privado.pode_ler_interno(p_tarefa_id)` (42501); 50 linhas por página com cursor.
- Saída projetada e tabelas corrigidas pelo C7 da Emenda do G1 (G0026-07).

### Função nova (20261228100100)

**`public.registrar_mudanca_completa(p_dados jsonb, p_enviar boolean default false, p_id_correlacao uuid default null) returns jsonb`** (alterado pela Emenda do G1, G0026-08), `volatile`, `security invoker`:
- Chama `public.registrar_mudanca`, `public.salvar_mudanca` com os campos aceitos (lista fechada, as chaves que `salvar_mudanca` já lê, mais `justificativa_conflito`, que só vai ao avanço; chave fora dela, 22023), cria os vínculos pedidos (`relacionado` com o INC, `resolve` com o PRB) pela política `vinculos_insert` da pessoa e, com `p_enviar` e tipo emergencial, chama `public.avancar_mudanca` para `aguardando_aprovacao` passando `p_justificativa_conflito` (a justificativa de fora do prazo só vale de `avaliacao` para `aguardando_aprovacao`, que a emergencial não percorre).
- Tudo numa transação: qualquer recusa desfaz tudo e volta o SQLSTATE da etapa (o código traduz).
- Nenhum `exception when others` engolindo erro (Prova 147).
- `p_enviar` com tipo diferente de emergencial dá 22023.
- Devolve `{id, numero, estado}`; o id vem de `currval`, não de `returning` (armadilha da RLS que relê a linha).


### O que falta no servidor, tela a tela

Conferido nas migrações e no código da base (79c8f50). "Falta" quer dizer que a tela não sai sem isso.

| Tela | Já existe | Falta | Spec |
| --- | --- | --- | --- |
| TELA-117 | `registrar_mudanca` (só variante, título, descrição, grupo, responsável, serviço, modelo), `salvar_mudanca`, `avancar_mudanca`, `vinculos_insert` | registro atômico com os campos, vínculos e envio da emergencial (`registrar_mudanca_completa`); conferência de janela sem vazar CHG alheia (`conferir_janela_de_mudanca`) | 0026 |
| TELA-108 | `contexto_de_mudanca`, todas as ações da spec 0009, `decidir_aprovacao`, `mudar_estado_registro` para CTASK, `ler_registro_do_atendimento` e `ler_atividade_do_registro` (0023) | leitura da CHG com aprovações, CTASK por fase com `pode_atender` e versão, conflitos só visíveis e visão do aprovador (`ler_mudanca_do_atendimento`); histórico (`ler_historico_de_mudanca`) | 0026 |
| TELA-110 | `calendario_mudancas` (corrigida nesta leva, RF-MU39) | calendário com lote, sem risco a quem não lê o interno e com pares de conflito só visíveis (`calendario_de_mudancas_do_atendimento`) | 0026 |
| TELA-107 | `contexto_de_problema`, ações de `app/_acoes/problemas.ts`, `gerar_erro_conhecido` | leitura do problema com incidentes vinculados só visíveis (hoje `contexto_de_problema` lista números de INC que a pessoa pode não ver); análise de causa com versão | 0027 |
| TELA-116 | `registrar_problema` | cópia vigente que recuse INC sensível e categoria sensível ao copiar título, descrição, serviço e categoria do primeiro INC (análogo ao G0023-01) | 0027 |
| TELA-122 | `mudar_estado_registro` | nada, se a seleção da fila da 0024 existir; o lote é um laço de ações com resultado por linha. Sem seleção na fila, a tela não existe (pedido) | 0027 |
| TELA-129 | `salvar_modelo_mudanca`, `definir_situacao_modelo` (só gestor), `criar_congelamento` (gestor ou administrador) | editar e excluir congelamento; contagem de uso do modelo; administrador sem papel de atendimento: a moldura do console abre para ele só nessa rota (questão decidida 4); `definir_situacao_modelo` e `salvar_modelo_mudanca` hoje só aceitam o gestor | 0027 |

### Ensaio e provas de regressão

Ensaio `qa/banco/atendimento-mudancas.sql`, casos `AMU` (livre no `qa/`), fixtures com o prefixo `c2600000`, depois do `atendimento.sql` (0023) e antes do `configuracao.sql`, rodando só quando a migração 20261228100000 existe (`\if`), como o `entrada.sql`. Fixtures: CHG normal do grupo A (Rafaela atende), CHG do grupo B com serviço em comum e janela sobreposta (Rafaela não vê), CHG do lote de demonstração em conflito, aprovador de outro grupo, gestor de mudanças sem grupo, CTASK nas três fases. Toda CHG nasce `rascunho` e anda pelas arestas (armadilha da spec 0004); a normal só chega a `agendada` pelo conjunto de aprovações aprovado (Prova 11).

| Caso | O que prova |
| --- | --- |
Tabela substituída pela de "Ensaio depois da emenda" (Emenda do G1, G0026-06); a original fica como registro.

| AMU01 | `ler_mudanca_do_atendimento`: completa para quem atende; resumo para quem só vê; aprovador de outro grupo recebe `visao = aprovador` sem CTASK nem conflitos; nulo para quem não vê; 42501 sem sessão. Com `count(*) > 0` das CTASK e dos conflitos na visão completa |
| AMU02 | Conflito oculto só como contagem: Rafaela vê `conflitos_ocultos = 1` e nenhum número do grupo B, nos quatro caminhos (leitura, conferência, calendário, comparação) |
| AMU03 | Lote de demonstração: a CHG demo nunca sai, nem na contagem, para pessoa de fora do lote (conferência, calendário novo e antigo, `conflitos_da_mudanca`, histórico, leitura), mesmo quando a pessoa a veria pela atribuição |
| AMU04 | Paridade: `conferir_janela_de_mudanca` com `p_mudanca_id` dá os mesmos conflitos que `privado.conflitos_mudanca` em todas as fixtures (com `count(*) > 0`) |
| AMU05 | `conferir_janela_de_mudanca`: 42501 para não atendente; 42501 com `p_mudanca_id` alheia; 22023 com 51 serviços, janela invertida e janela de 73 horas |
| AMU06 | Calendário: risco e conflito nulos para quem não lê o interno; filtro com chave desconhecida dá 22023; 93 dias dá 22023 |
| AMU07 | `registrar_mudanca_completa`: normal com todos os campos grava numa transação; emergencial com `p_enviar` chega a `aguardando_aprovacao`; emergencial com conflito e `p_enviar` é recusada sem a justificativa do conflito e passa com ela; grupo alheio dá 42501 sem gravar nada; recusa da guarda do avanço desfaz o registro (nenhuma CHG nova, contagem antes e depois); vínculo com INC invisível recusado; chave fora da lista dá 22023 |
| AMU08 | Conflito oculto também cobra a ciência: o avanço da CHG de Rafaela com conflito só com a CHG do grupo B é recusado sem `p_justificativa_conflito` e passa com ela (a guarda conta todas as CHG, não só as visíveis; a tela tem de pedir a justificativa também com `conflitos_ocultos > 0`) |
| AMU09 | Histórico: só com `pode_ler_interno`; carga de perfil anonimizado sai mascarada |
| AMU11 | Leitura direta pela Data API (RF-MU38): participante comum (solicitante de uma CHG, sem atender) lê zero linhas de `mudancas` e de `problemas`; o aprovador titular lê a linha da CHG que aprova e nenhuma outra; quem atende lê; com `count(*) > 0` nos casos positivos |
| AMU12 | Cópias de 100300: `conflitos_da_mudanca` não devolve a CHG do grupo B nem a do lote demo; `calendario_mudancas` (a antiga) dá `risco` nulo e `conflito` falso para a CHG sem leitura interna e não traz a CHG demo; as chaves conferem com os esquemas estritos |
| AMU13 | Guarda entre lotes (RF-MU40, emenda E1): CHG real e CHG demo com serviço e janela iguais não se acusam conflito; o avanço da CHG real sem justificativa passa; duas CHG reais continuam em conflito (com `count(*) > 0`) |
| AMU14 | Limite da conferência no banco: a 61ª chamada da mesma pessoa no minuto recebe `54000`; outra pessoa continua conferindo; a chamada pela Data API conta igual |
| AMU10 | Grants por OID: as cinco funções novas (todas em `public`) não executáveis por `anon` nem `service_role`; nenhuma função nova em `privado` (se a implementação precisar de uma com grant à sessão, ela entra na PRV12d ou na PRV12e no mesmo commit) |

Tabela substituída pela de "Provas depois da emenda" (Emenda do G1, G0026-06); a original fica como registro. Provas (reservadas 140 a 159, todas usadas; as provas extras da emenda do G1 usam a faixa 160 a 169):

| Prova | Sabotagem | Espera falhar |
| --- | --- | --- |
| 140 | `ler_mudanca_do_atendimento` vira `security definer` | AMU01 (demo e RLS), AMU03 |
| 141 | tira o corte por `pode_ler_interno` da leitura (linha de forma fixa) | AMU01 |
| 142 | a conferência de aprovação da visão do aprovador vira `true` | AMU01 |
| 143 | tira a linha da guarda da leitura | AMU01 (sem sessão) |
| 144 | `conferir_janela_de_mudanca` sem o filtro `pode_ver_tarefa` no detalhe | AMU02 |
| 145 | `conferir_janela_de_mudanca` sem a guarda de `p_mudanca_id` | AMU05 |
| 146 | `conferir_janela_de_mudanca` sem a condição de estado | AMU04 |
| 147 | `registrar_mudanca_completa` com `exception when others then null` em volta do avanço | AMU07 |
| 148 | `registrar_mudanca_completa` vira `security definer` | AMU07 (vínculo com INC invisível) |
| 149 | calendário sem o filtro do lote | AMU03 |
| 150 | calendário devolve o risco sem `pode_ler_interno` | AMU06 |
| 151 | `conferir_janela_de_mudanca` conta só os conflitos visíveis em `conflitos_ocultos` (a contagem vira zero) | AMU02, AMU04 |
| 152 | histórico sem a guarda | AMU09 |
| 153 | `grant execute` de uma função nova a `anon` numa migração a mais | AMU10 |
| 154 | `conferir_janela_de_mudanca` sem o filtro do lote no detalhe | AMU03 |
| 155 | `ler_historico_de_mudanca` sem o filtro do lote | AMU03 |
| 156 | calendário monta pares de conflito sem exigir que as duas CHG sejam visíveis | AMU02 |
| 157 | remove a migração 20261228100200 (políticas antigas) | AMU11 |
| 158 | remove a migração 20261228100300 (cópias sem filtro) | AMU12, AMU03 |
| 159 | remove a migração 20261228100400 (guarda sem o lote) e tira a linha do limite de `conferir_janela_de_mudanca` | AMU13, AMU14 |

As linhas de forma fixa que as provas procuram são escritas na implementação e registradas no AGENTS.md no mesmo commit; o cabeçalho das migrações não as repete.

## 7. Telas e rotas

| Tela | Rota | Papéis | Protótipo |
| --- | --- | --- | --- |
| TELA-117 | `/mudancas/registrar-mudanca` | agente, coordenador, gestor de mudanças | `prototipo-html/telas/tela-117*` (registrar, erro de validação) |
| TELA-108 | `/mudancas/[numero]` | os três, mais o aprovador com papel de atendimento (visão do aprovador) | `tela-108*` (detalhe, aba Tarefas, aba Aprovações, aba SLA) |
| TELA-110 | `/mudancas/calendario` | os três | `tela-110*` |

Query strings: TELA-108 `?aba=detalhes|tarefas|atividade|vinculos|aprovacoes|sla|historico` (lista fechada, outro valor cai em `detalhes`); TELA-110 `?visao=semana|lista&de=AAAA-MM-DD` e os filtros; TELA-117 `?tipo=normal|padrao|emergencial&incidente=INC...&problema=PRB...`.

## 8. Regras de negócio e divergências

Regras: RN-252 a RN-283 (`docs/03-regras-de-negocio/mudancas.md`), aplicadas pelo servidor da spec 0009; a tela não decide nenhuma.

Divergências entre o design e o servidor (parecer da Designer antes do portão):

1. **Pontos do risco**: o protótipo diz "11 de 20 pontos"; o servidor e a RN-258 somam de 0 a 18. A tela usa 18.
2. **Padrão "Vai direto a Agendada"**: a RN-252 e o grafo põem a padrão em `rascunho` primeiro, com "Agendar" no detalhe. O texto do tipo vira "Parte de um modelo pré-aprovado e é agendada sem aprovação.".
3. **Questionário na TELA-117**: o protótipo não o mostra; o servidor exige o questionário para avançar a normal. A TELA-117 o mostra na normal (opcional no rascunho) e o detalhe o mostra em `rascunho` e `avaliacao`.
4. **Emergencial com dois botões**: o protótipo só tem "Enviar para aprovação"; a leva acrescenta "Criar rascunho" como secundário, para quem precisa juntar dados.
5. **Campos sem modelo de dados**: "Indisponibilidade", "Quem é afetado", "Aviso aos interessados" (RF-142, Fase 2) e "Teste prévio" do protótipo. Indisponibilidade e quem é afetado são perguntas do questionário (`PONTOS_POR_RESPOSTA`), mostradas ali; o aviso fica fora; o teste é o plano de teste.
6. **Tarefas "em sequência"**: o protótipo numera seis tarefas em sequência; o modelo agrupa por fase. A aba agrupa por fase, na ordem de criação dentro da fase.
7. **Aba SLA**: o protótipo promete aviso à gestora no atraso; o servidor não avisa. O texto fica só com "Mudanças não têm SLA de fábrica." (PEND-405).
8. **Semana em grade por altura**: o protótipo posiciona cada CHG pela hora; a CSP sem `style` e o Tailwind sem utilitário por minuto levam a uma lista por dia (RF-MU32).
9. **CAB sem papel de atendimento**: o design põe a decisão na aba Aprovações para todo aprovador; quem não tem papel de atendimento recebe o 403 da moldura e decide pela central de aprovações (PEND-403).
10. **Auditor no calendário**: o mapa de telas dá a TELA-110 ao auditor; o RF-137 não, e a moldura da 0023 recusa o auditor. Vale o RF-137 nesta leva (P-394).
11. **Vínculo sem desfazer**: o protótipo tem "Remover vínculo"; não há política de `delete` em `vinculos`. A aba não mostra a ação (PEND-407).
12. **"Ver no calendário" e "Ver no quadro"**: o atalho para o calendário existe; "Ver no quadro" (kanban, TELA-102) fica escondido até a tela existir.
13. **"Mudança que causou o problema"**: o design da TELA-107 cita; o modelo só tem `causado_por` de INC para CHG e PRB. A 0027 modela pelos vínculos: o tipo `causado_por` existe, falta a combinação CHG para PRB na regra do vínculo (questão decidida 5).
14. **Sistemas afetados na TELA-117**: o protótipo tem o campo; `registrar_mudanca` não o recebe e a sessão não tem grant de update em `tarefas.sistemas_afetados` (só `motivo_cancelamento_id` e `observacao_cancelamento`, 20261205150100). O campo fica fora desta leva (PEND-408); dar o caminho exigiria RPC `security definer` nova ou grant de coluna, decisão do G1.

**Emenda E1 à RN-262 (questão decidida 8):** "Duas CHG só estão em conflito quando são do mesmo lote: a CHG do lote de demonstração nunca conflita com CHG real, nem a real com a de demonstração, nem as de lotes de demonstração diferentes." Os lotes são isolados, e o conflito entre eles vazaria a existência da CHG de um lado para o outro. Onde vale: `privado.conflitos_mudanca` (guarda do avanço, RF-MU40), `conferir_janela_de_mudanca`, `calendario_de_mudancas_do_atendimento` e as cópias de `conflitos_da_mudanca` e `calendario_mudancas`. Verificação: AMU13 e a Prova 159. O texto da RN-262 em `docs/03-regras-de-negocio/mudancas.md` muda no mesmo commit da migração (R13).

## 9. Segurança

- **Corte de leitura**: a visão completa exige `pode_ler_interno`; a visão do aprovador mostra só o que a RLS já lhe dá. Nenhuma função definer devolve número ou título de CHG que a pessoa não vê (lição do G0025-01 e do G0023-02).
- **Lote de demonstração**: toda definer nova filtra o lote; a restritiva `_demo_isolado` não vale dentro de definer.
- **Oráculo da contagem** (alterado pela Emenda do G1, G0026-02: o limite mora na RPC, e os ids não saem por `salvar_mudanca` nem por `contexto_de_mudanca`; residuais na PEND-412): `conflitos_ocultos` diz a qualquer atendente que EXISTE alguma CHG ativa num serviço e num intervalo que ele escolhe, sem número, título, grupo nem janela exata. Pela Data API a pessoa chama a RPC direto e o limite de 60 por minuto vale, porque mora na RPC; com buscas binárias ela acha a janela de uma CHG alheia com precisão de minutos. O que vaza é "o serviço X tem mudança entre tal e tal hora", o que o calendário de qualquer grupo com o mesmo serviço já mostra a quem participa. Residual aceito (P-397, questão decidida 7), com o limite de 60 por minuto por pessoa dentro da própria RPC (`privado.reservar_tentativa_de_limite`), que vale também pela Data API e torna a busca binária lenta.
- **Entrada**: listas fechadas para filtros, abas e chaves de `p_dados`; tamanho máximo de lista de serviços; intervalo do calendário limitado; limite de taxa na conferência de janela.
- **CSRF e Origin**: só Server Actions (conferência de Origin do Next); nenhum GET grava.
- **Achados anteriores a esta spec** (no servidor da 0009; os três primeiros corrigidos nesta leva pelas questões decididas 2 e 6, os dois últimos na 0027):
  - `public.conflitos_da_mudanca` devolve número, título e janela de CHG de outros grupos sem `pode_ver_tarefa` sobre elas (PEND-400). Corrigida pela cópia de RF-MU39, que mantém a forma lida pelo esquema estrito e só filtra.
  - `public.calendario_mudancas` não filtra o lote de demonstração e devolve o risco e o sinal de conflito a quem não lê o interno (PEND-401). Corrigida pela cópia de RF-MU39; a tela usa a leitura nova.
  - `mudancas_select` e `problemas_select` liberam por `pode_ver_tarefa` (não por `pode_ler_interno`): o participante e o aprovador leem planos e justificativas pela Data API (como a PEND-381 da 0023). Corrigida por RF-MU38: só quem lê o interno, mais o aprovador titular da CHG (PEND-402).
  - `public.registrar_problema` copia título, descrição, serviço e categoria do primeiro INC sem recusar o sensível (PEND-404, corrigida na 0027).
  - `public.contexto_de_problema` lista números de INC vinculados que a pessoa pode não ver (PEND-409, corrigida na 0027).

## 10. Critérios de aceite

- **Dado** Rafaela Costa, agente do grupo Infraestrutura, **Quando** registra uma mudança normal com janela em 09/12/2026 22:00 a 23:30 no serviço Rede local, onde a CHG0000409 (do grupo dela) está de 21:00 a 23:00, **Então** o quadro mostra "Conflito com CHG0000409 Troca de nobreak, 09/12 21:00 a 23:00" antes de gravar e o rascunho é criado.
- **Dado** a mesma janela e uma CHG do grupo Banco de dados no mesmo serviço, **Quando** Rafaela confere a janela, **Então** vê "Há mais 1 mudança em conflito que você não pode ver." e nenhum número ou título dela.
- **Dado** a emergencial sem incidente e sem justificativa, **Quando** Rafaela clica "Enviar para aprovação", **Então** nada é gravado e a tela mostra "Vincule o incidente que motivou a mudança ou escreva a justificativa da emergência." com os campos preenchidos.
- **Dado** a CHG0000412 em `rascunho` com conflito, Rafaela responsável, **Quando** clica "Enviar para avaliação", **Então** o diálogo pede a justificativa do conflito; sem ela o servidor recusa com a mensagem do conflito, com ela a CHG vai a `avaliacao`.
- **Dado** a CHG0000412 em `avaliacao`, **Quando** Rafaela abre o detalhe, **Então** não vê "Enviar para aprovação"; **Quando** Juliana Reis, gestora de mudanças, envia com a janela a 2 dias úteis, **Então** o diálogo pede a justificativa de fora do prazo.
- **Dado** Joana Prado, coordenadora de outro grupo e aprovadora do CAB na CHG0000412, **Quando** abre a CHG, **Então** vê a visão do aprovador, sem Tarefas nem Atividade interna, e aprova com ressalva escrevendo o comentário.
- **Dado** a CHG0000412 agendada para 22:00, **Quando** Rafaela, responsável, abre o detalhe às 21:30, **Então** "Iniciar implementação" está desabilitado com o horário de liberação 21:45; Juliana, gestora, pode iniciar com a justificativa do início antecipado.
- **Dado** a CTASK0000031 de implementação aberta, **Quando** Rafaela clica "Concluir" sem nota, **Então** o diálogo exige a nota; com a nota, a tarefa conclui e a aba relê.
- **Dado** Carla Mendes, só solicitante, **Quando** abre `/mudancas/calendario`, **Então** recebe o 403 da própria rota.
- **Dado** Otávio Lima, agente de outro grupo sem participação, **Quando** abre `/mudancas/CHG0000412`, **Então** recebe o 404 do console.

## 11. Casos de teste

| Caso | Tipo | Descrição |
| --- | --- | --- |
| CT-MU01 | unitário | rotas novas em `lib/rotas.ts`; `rota('mudancas.detalhe', 'chg1')` recusa forma fora do padrão |
| CT-MU02 | unitário | esquemas Zod estritos das quatro leituras novas recusam chave a mais e chave faltando |
| CT-MU03 | unitário | ações por estado do cabeçalho (tabela do RF-MU15) a partir de `destinosPossiveis` e do contexto |
| CT-MU04 | unitário | soma do questionário da tela igual a `privado.pontuar_risco` pelas fixtures de `tests/fixtures/mudancas-casos.json` |
| CT-MU05 | unitário | `registrarMudancaCompleta`: monta `p_dados` só com as chaves da lista; `p_enviar` só na emergencial; traduz cada SQLSTATE para `MENSAGENS_DE_MUDANCA` |
| CT-MU06 | unitário | `conferirJanela` traduz `54000`, `25000` e `55P03` da RPC para as mensagens da tela e não tem limite próprio (o limite é o do banco) |
| CT-MU07 | unitário | filtros do calendário: lista fechada, intervalo de até 92 dias, `de` inválido cai na semana atual |
| CT-MU08 | unitário | as páginas começam por `sessaoDoAtendimento()` antes de ler `params` e `searchParams` (pela fonte, como na 0023) |
| CT-MU09 | unitário | nenhum `style`, `next/image` nem import de valor de módulo com Zod nos componentes novos (`tests/unit/telas-tema.test.ts`) |
| CT-MU10 | e2e | TELA-117 normal: conflito visível e oculto no quadro, rascunho criado, faixa no detalhe |
| CT-MU11 | e2e | TELA-117 emergencial (alterado pela Emenda do G1, G0026-05): a completa, com os campos da normal e o INC, vai a `aguardando_aprovacao`; sem o questionário, recusa e mantém os campos |
| CT-MU12 | e2e | TELA-117 padrão sem modelo ativo: estado vazio e botão desabilitado com motivo |
| CT-MU13 | e2e | TELA-108: avanço com conflito (também só oculto) pede a justificativa no diálogo e passa com ela; Rafaela não vê "Enviar para aprovação" em `avaliacao` e Juliana vê, com a justificativa de fora do prazo; início antecipado só para Juliana; conflito de versão com "Atualizar" |
| CT-MU14 | e2e | TELA-108 aba Aprovações: Joana aprova com ressalva; rejeição com menos de 10 caracteres recusada; envolvido não vê os botões |
| CT-MU15 | e2e | TELA-108 aba Tarefas: começar, concluir com nota, cancelar com motivo, adicionar tarefa com fase |
| CT-MU16 | e2e | TELA-108 em revisão: resultado `revertida` sem observação recusado; fechar com os faltantes listados |
| CT-MU17 | e2e | TELA-110: semana, lista, filtros na URL, comparação de par visível, conflito oculto sem número |
| CT-MU18 | e2e | guarda: Carla 403 nas três rotas; Otávio 404 no detalhe; nenhuma violação de CSP; axe sem violação em cada tela e diálogo, a 320 px e no tema escuro |
| CT-MU19 | ensaio | AMU01 a AMU14 (seção 6) |
| CT-MU20 | regressão | Provas 140 a 159 (seção 6) |

### O que o Supabase falso ganha

Em `tests/e2e/atendimento-falso.mjs` (módulo da 0023): as CHG0000409, CHG0000412 e uma CHG do grupo Banco de dados, a CHG emergencial, um modelo ativo e o estado sem modelo (`desativarModelos`), CTASK nas três fases, aprovações com Joana Prado aprovadora, a pessoa nova Juliana Reis (gestora de mudanças, sem grupo), e as RPCs novas com os formatos dos esquemas Zod (`ler_mudanca_do_atendimento`, `conferir_janela_de_mudanca`, `calendario_de_mudancas_do_atendimento`, `ler_historico_de_mudanca`, `registrar_mudanca_completa`), mais as já existentes que a tela chama (`contexto_de_mudanca`, `avancar_mudanca`, `reprogramar_mudanca`, `registrar_resultado_mudanca`, `decidir_aprovacao`, `mudar_estado_registro`, `criar_tarefa_filha`, `vincular_registros`). O falso recusa como o banco: guarda do avanço com conflito sem ciência, envolvido na aprovação, tolerância de início, versão velha. Auxiliares: `mudarMudancaPorOutraSessao` (conflito de versão) e `falharGravacao` (da 0023).

## 12. Impacto na documentação e no release

- `docs/03-regras-de-negocio/mudancas.md`: emenda E1 na RN-262.
- `AGENTS.md`: as linhas de forma fixa das provas 140 a 159, as cópias vigentes de `conflitos_da_mudanca`, `calendario_mudancas` (100300) e `privado.conflitos_mudanca` (100400), o ensaio `atendimento-mudancas.sql` e a regra "leitura definer de mudança filtra lote e visibilidade".
- `docs/10-system-design/estrutura-do-repositorio.md` (SD-055): as três rotas.
- `CHANGELOG.md` e `version` do `package.json`.
- `README.md` e `docs/manutencao.md`: nada novo de operação.
- `docs/00-controle` e `docs/11-design`: só pelo orquestrador (premissas, pendências e o parecer da Designer).

## 13. Evidências

Parte do banco e das camadas sem tela, medida na árvore já com o ramo principal (0.23.0, specs 0025 e 0023) mesclado. Nada foi rodado contra Supabase ou Vercel reais.

| Verificação | Resultado |
| --- | --- |
| `npm run lint -- --ignore-pattern '.claude/worktrees/**'` | limpo |
| `npm run typecheck` | limpo |
| `npx vitest run` | 103 arquivos, 2062 testes, 0 falha |
| `npm run db:ensaio` | 2801 verificações, 0 falha (87 novas, AMU00 a AMU15) |
| Regressão do banco | 156 provas (20 em linha e 136 por `provar_sem`), todas com o conjunto exato, inclusive as 30 novas (140 a 169). Rodadas em quatro processos sobre cópias do `qa/banco/provar-regressao.sh`, e não pelo script em série; as Provas 38, 64, 85 e 133 acusaram a mais só a ATD10a (medição de tempo da spec 0023) sob a carga paralela e passaram rodadas de novo sem os outros processos |
| `npm run scan` e busca por travessão | limpos |
| Forma das respostas | as cinco RPCs chamadas no banco do ensaio (três visões, conferência, calendário, histórico, registro completo) e o JSON real passado pelas funções de `lib/dados/mudancas.ts` passam nos esquemas Zod (sonda manual, fora da suíte) |
| e2e (leva das telas) | CT-MU10 a CT-MU18 em `tests/e2e/mudancas.e2e.mjs`, em 1280, 360 e 320, claro e escuro (`E2E_SO_MUDANCAS=1`); CT-MU01, 03, 04, 08 e 09 em `tests/unit/mudancas-telas.test.ts` |

## 14. Questões decididas

Decididas pelo orquestrador em 2026-12-19, por delegação do PO.

1. **Prefixo dos identificadores**: primeiro a decisão foi trocar R por V; V está em uso pela spec 0012 (RF-V01 a RF-V13, CT-V01 em diante), e nenhuma letra simples estava livre. Decisão revista: prefixo de duas letras MU (RF-MU, CT-MU), conferido livre por `git grep` em todos os ramos. A PEND-411 fica fechada aqui.
2. **Participante comum não lê planos e justificativas**: só quem lê o interno (`pode_ler_interno`), mais o aprovador titular da CHG, que precisa ler o que decide. Correção nesta leva (RF-MU38, AMU11, Prova 157), com o R10 conferido.
3. **Aprovador do CAB sem papel de atendimento e delegado** decidem pela central de aprovações (TELA-022 e TELA-111, spec futura); nada de visão fora da moldura agora (PEND-403).
4. **TELA-129 (0027)**: a moldura do console abre para o administrador só nessa rota.
5. **`causado_por` de CHG para PRB**: modelado na 0027, pelos vínculos (o tipo `causado_por` existe; falta a combinação CHG para PRB).
6. **PEND-400 e PEND-401** corrigidas nesta leva, com prova (RF-MU39, AMU12, Prova 158).
7. **Contagem de conflitos ocultos** aceita, com limite de taxa dentro da RPC, no banco, por pessoa (AMU14, Prova 159).
8. **Guarda do avanço** ignora conflito entre o lote de demonstração e o real (emenda E1 à RN-262, RF-MU40, AMU13, Prova 159).
9. **Escopo**: mantido em uma spec, sem cortar a TELA-110. Com as correções das questões 2, 6, 7 e 8, a estimativa da seção 15 sobe para 4,5 dias.

## 15. Divisão: o que fica para a spec 0027 (proposta)

Estimativa em dias de um agente, contando código, testes, ensaio, provas, e2e e documentação:

| Bloco | Dias | Spec |
| --- | --- | --- |
| Migrações 20261228100000 e 100100, ensaio AMU01 a AMU10 e provas 140 a 156 | 1,5 | 0026 |
| Correções das questões 2, 6, 7 e 8 (migrações 100200 a 100400, RN-262, AMU11 a AMU14, provas 157 a 159) | 0,5 | 0026 |
| TELA-117 | 0,75 | 0026 |
| TELA-108 (abas, aprovação, tarefas, revisão) | 1,25 | 0026 |
| TELA-110 | 0,5 | 0026 |
| **Total da 0026** | **4,5** | |
| TELA-107 Detalhe do problema (leitura nova, análise, erro conhecido, vínculos, resolver e fechar) | 1,25 | 0027 |
| TELA-116 Registrar problema (cópia vigente de `registrar_problema` com a recusa do sensível) | 0,75 | 0027 |
| TELA-122 Mudar estado em lote (depende da seleção da fila da 0024) | 0,5 | 0027 |
| TELA-129 Configuração de mudanças (modelos, congelamentos com editar e excluir; a moldura abre para o administrador só nessa rota) | 1,25 | 0027 |
| Correção de `contexto_de_problema`; `causado_por` de CHG para PRB; visão de mês | 0,5 | 0027 |
| **Total da 0027** | **4,25** | |

A 0027 parte da moldura e dos padrões desta spec e precisa, antes de começar, dos protótipos HTML das TELA-107, 116, 122 e 129 (hoje só há o quadro do Figma) ou da decisão de seguir só pelo quadro, com os textos marcados "texto proposto, quadro a verificar". Identificadores sugeridos: continuar com as provas a partir de 170 (160 a 169 são da emenda do G1 da 0026), as migrações a partir de 20261229100000 e o mesmo arquivo de ensaio com casos `AMP` (a conferir livres; `APR` é o prefixo do registro de aprovação).

## Emenda do G1

Parecer do portão G1: `docs/09-seguranca/revisao-spec-0026.md` (commit `3522947`), aprovada com condições C1 a C8. Decisões do orquestrador em 2026-12-19: G0026-02 pela saída (a); G0026-04 e G0026-07 com a regra escrita abaixo; as três pendências propostas do parecer numeradas a partir de PEND-412. Esta seção prevalece sobre o corpo da spec onde os dois divergem; os trechos do corpo que ela altera levam a marca "(alterado pela Emenda do G1)". As tabelas de ensaio e de provas desta seção substituem as da seção 6.

### C1, G0026-01: guarda com MFA nas quatro leituras

As quatro leituras novas (`ler_mudanca_do_atendimento`, `conferir_janela_de_mudanca`, `calendario_de_mudancas_do_atendimento` e `ler_historico_de_mudanca`) começam pela mesma linha de forma fixa, idêntica nas quatro:

```sql
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
```

seguida de `raise exception 'não autenticado' using errcode = '42501';`. Nas definer, a restritiva `<tabela>_mfa` não vale, e a guarda é a única barreira; na invoker, a guarda dá o `42501` em vez do nulo que a RLS daria. Verificação AMU15 (sessão aal1 de quem tem o segundo fator exigido e sessão de quem não atende recebem `42501` nas quatro). Provas: 143 (a linha some das quatro), 161 (só `or not privado.mfa_satisfeito()`), 162 (só `or not privado.eh_atendente()`).

### C2, G0026-02: os ids das CHG ocultas não saem por caminho nenhum (saída a)

- Migração `20261228100500_filtra_conflitos_de_salvar_e_contexto.sql`: cópias inteiras de `public.salvar_mudanca` e de `public.contexto_de_mudanca` (vigentes só em 20261209100000) em que a chave `conflitos` traz só os ids das CHG que a pessoa vê, pelo predicado "quem vê" do C3, na linha de forma fixa `     where privado.pode_ver_tarefa(cf.id)` (mantenha a forma). A forma continua `number[]` (R10: os esquemas estritos de `lib/dados/mudancas.ts` não mudam).
- A guarda TypeScript (`lib/dominio/mudancas/guardas.ts`) do código anterior passa a não pedir a ciência quando só há conflito oculto; o gatilho de 20261209100100 recusa o avanço com a mensagem do conflito, sem gravar nada. A tela nova pede a justificativa também com `conflitos_ocultos > 0` (RF-MU18, AMU08).
- A contagem de ocultos só sai por `ler_mudanca_do_atendimento` (CHG que a pessoa lê por dentro) e por `conferir_janela_de_mudanca` (com limite). P-392 e P-397 ficam como abaixo.
- **Residuais aceitos, declarados (PEND-412):** (1) o avanço sem justificativa recusa com `23514` quando há conflito, visível ou oculto: um oráculo de um bit, sem limite de taxa; (2) `salvar_mudanca` seguido de `ler_mudanca_do_atendimento` dá a contagem de ocultos de uma janela escolhida, sem o limite da conferência. Os dois exigem atender uma CHG em rascunho (ou em avaliação), gravam a cada tentativa (a versão sobe, a trilha registra) e só dizem que existe alguma CHG ativa no serviço e no intervalo, nunca qual. Limite próprio para os dois fica para a PEND-412.
- Correção da seção 9: o limite de 60 por minuto mora DENTRO da RPC `conferir_janela_de_mudanca`, no banco, e vale pela Data API; a Server Action só traduz a recusa.
- Verificação: AMU02e (`salvar_mudanca`) e AMU02f (`contexto_de_mudanca`), sem nenhum id do grupo B e com a CHG visível presente. Provas 167 (filtro tirado da cópia de `salvar_mudanca`) e 168 (da cópia de `contexto_de_mudanca`).

### C3, G0026-03: os dois predicados do lote

- **Quem vê** (toda definer desta spec, sobre cada CHG que devolve): `privado.pode_ver_tarefa(t.id) and (not privado.perfil_demo_isolado() or t.lote_demo_id is not null)`, o equivalente da RLS de `tarefas` com a restritiva `_demo_isolado`. Para a pessoa real, a CHG de demonstração que ela veria pela atribuição continua visível, como pela RLS; não há regra mais estrita que a RLS.
- **O que conflita** (emenda E1): `o.lote_demo_id is not distinct from m.lote_demo_id`, CHG com CHG. Sem `p_mudanca_id`, o lote da CHG futura é o que `carimbar_lote_demo` lhe dará: `privado.meu_lote_demo()`. Numa instalação de demonstração dedicada (`instalacao.demo_dedicada`), duas CHG do mesmo lote conflitam entre si e uma CHG com lote continua visível a quem a vê.
- **Congelamentos e nomes de pessoa** nas definer: nada para o perfil isolado (a restritiva `congelamentos_mudanca_demo_isolado` já não lhe dá nenhum congelamento; as definer seguem a mesma regra). O nome do autor na trilha (C7) sai nulo quando quem lê é perfil isolado e o autor não é do lote dele.
- A leitura invoker (`ler_mudanca_do_atendimento`) segue a RLS: o perfil isolado só lê CHG do lote; a pessoa real lê a CHG de demonstração que a RLS lhe dá. Os conflitos que ela devolve passam pelo predicado "o que conflita", então nunca cruzam lotes.
- AMU03 refeita (tabela abaixo) com instalação mista (perfil isolado e perfil real) e instalação dedicada; a troca de `demo_dedicada` é feita e desfeita no próprio arquivo, e o arquivo confere que o valor voltou antes do `configuracao.sql`.

### C4, G0026-04: quem lê a CHG depois da RF-MU38

Regra decidida:

1. **Agente da CTASK de outro grupo**: lê o resumo da CHG pela leitura do registro (número, título, estado, grupo, responsável), sem plano, justificativa nem risco, como quem não lê o interno. A linha de `mudancas` deixa de sair para ele pela Data API. É uma regressão declarada (R10): o código anterior não lê `mudancas` direto, e `docs/05-dados/politicas-rls.md` muda no mesmo commit. A execução da CTASK continua pela própria CTASK. A leitura da CHG pela CTASK fica para a PEND-414.
2. **Titular e delegado do conjunto de aprovação**: leem a linha de `mudancas` (a visão do aprovador) mesmo depois que o outro decidiu. Função nova `privado.aprova_a_mudanca(p_tarefa_id bigint) returns boolean`, `stable`, `security definer`, executável por `authenticated` (entra na PRV12d no mesmo commit): verdadeira quando há aprovação da CHG com `aprovador_id` igual à pessoa (titular ou delegado que decidiu), com `delegado_de_id` igual à pessoa (o titular, depois que o delegado decidiu) ou coberta por delegação vigente da pessoa (`privado.delegacao_cobre`, o delegado antes ou depois da decisão do titular, enquanto a delegação valer). O delegado não é participante da CHG e não abre a TELA-108 (a leitura do registro lhe dá 404): decide pela central (PEND-403). Lê a linha pela Data API.
3. **Administrador**: lê tudo pela política (`privado.tem_papel('administrador') and privado.pode_ver_tarefa(id)`, que para na trava do sensível como hoje). As quatro RPCs desta spec exigem papel de atendimento: o administrador sem papel de atendimento recebe `42501` delas (AMU15h); a leitura dele é a da tabela.

Políticas da migração 20261228100200:

```sql
create policy mudancas_select on public.mudancas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or privado.aprova_a_mudanca(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );
create policy problemas_select on public.problemas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );
```

As linhas `    or privado.aprova_a_mudanca(id)` e `    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))` são de forma fixa (Provas 163 e 169). Verificação: AMU11 para cada caso (tabela abaixo).

### C5, G0026-05: emergencial e exceção de congelamento

- RF-MU06: a emergencial mostra os campos da normal (justificativa, janela, planos de implementação, teste e reversão, tempo de reversão, questionário de risco, responsável) mais a justificativa da emergência e o incidente; a "justificativa de não testar" (`justificativa_sem_teste`) aparece só na emergencial, no lugar do plano de teste. O responsável é obrigatório para "Enviar para aprovação": o botão fica desabilitado com o motivo enquanto `privado.campos_faltando_mudanca` (o `camposFaltando` do contexto e a mesma lista na TELA-117) acusar falta.
- RF-MU15: "Conceder exceção de congelamento" é do gestor de mudanças em `rascunho`, `avaliacao` e `aguardando_aprovacao`, só na normal, quando a janela cai num congelamento; sai da linha de `agendada`.
- CT-MU11 refeito: a emergencial completa (todos os campos da lista do servidor, com o INC) vai a `aguardando_aprovacao`; a emergencial sem o questionário fica em rascunho com a mensagem do campo e nada gravado (AMU07b e AMU07j).

### C6, G0026-06: provas e controles

A tabela de provas abaixo dá a lista exata de cada uma, com subletras; a implementação a confere rodando cada prova e, se o conjunto mudar, registra o motivo em "Desvios na implementação". A 159 se divide (159 e 160); a fixture `X1` (CHG em `rascunho`, mesmo serviço e janela sobreposta) faz a 146 cair; a AMU14 usa pessoa própria (Tiago), e nenhuma outra pessoa do arquivo chega a 60 conferências.

### C7, G0026-07 a G0026-09: trilha projetada, registro e modelo

**G0026-07, histórico.** `ler_historico_de_mudanca` devolve, por linha, só: `id` (o da trilha, para o cursor), `criado_em`, `ator` (nome do perfil; nulo para sistema e, para o leitor perfil isolado, para autor fora do lote dele), `tabela`, `operacao`, `acao`, `registro` (o número da CHG ou da CTASK; nulo para as outras tabelas) e `campos`, uma lista de `{campo, antes, depois}` só das colunas alteradas que estão na lista fechada da tabela, com os valores lidos das imagens já passadas por `privado.mascarar_carga_auditoria`. Nunca `ip`, `id_correlacao`, `origem_integracao_id`, `sensivel` nem a imagem inteira. Listas fechadas:

| Tabela | Colunas de negócio |
| --- | --- |
| `tarefas` (CHG e CTASK) | `estado`, `titulo`, `descricao`, `grupo_atribuido_id`, `responsavel_id`, `servico_id`, `prioridade`, `motivo_cancelamento_id`, `observacao_cancelamento` |
| `mudancas` | `tipo_mudanca`, `risco`, `pontuacao_risco`, `risco_elevado`, `justificativa`, `justificativa_risco`, `plano_implementacao`, `plano_teste`, `plano_reversao`, `tempo_reversao_minutos`, `justificativa_sem_teste`, `justificativa_emergencia`, `justificativa_conflito`, `justificativa_fora_do_prazo`, `justificativa_inicio`, `janela_inicio`, `janela_fim`, `janela_aprovada_inicio`, `janela_aprovada_fim`, `excecao_congelamento`, `resultado`, `motivo_reversao`, `licoes`, `inicio_real`, `fim_real` |
| `aprovacoes` | `estado`, `nivel`, `conjunto`, `comentario`, `decidido_em` |
| `vinculos_tarefas` | `tipo`, `origem_id`, `destino_id` |

Tabelas auditadas que entram (correção da RF-MU27): `tarefas` (a CHG e as CTASK filhas), `mudancas`, `aprovacoes` da CHG e `vinculos_tarefas` com a CHG numa das pontas. `tarefas_mudanca` e `servicos_mudanca` NÃO são auditadas (não há gatilho de trilha nelas, conferido em 20261205120400): a fase da CTASK e os serviços afetados não aparecem no histórico. Linha de CTASK só sai quando a pessoa a vê (`privado.pode_ver_tarefa` da CTASK, que inclui a trava do sensível). **Exceção escrita ao `auditoria_select`** (PEND-413): a trilha da CHG passa a ser legível, projetada, por quem lê o interno dela; a tabela `auditoria` continua só do auditor e do administrador. Verificação AMU09 (abaixo), com `count(*) > 0` e nenhuma chave proibida. Provas 152 (sem o `pode_ler_interno`) e 165 (sem a máscara).

**G0026-08, registro completo.** Assinatura: `public.registrar_mudanca_completa(p_dados jsonb, p_enviar boolean default false, p_id_correlacao uuid default null) returns jsonb`. Primeira instrução depois da guarda e da lista fechada de chaves: a pessoa atende o grupo pedido (`(p_grupo || ':mudanca') = any (privado.acessos_atribuidos('atender'))`) ou é gestor de mudanças, senão `42501`, antes de qualquer insert. A versão é relida da linha (`select versao from public.tarefas`) antes de cada etapa que a pede. Devolve `{id, numero, estado, versao}`. Na AMU07, a conferência do que foi gravado roda num comando seguinte ao da gravação (`set_config` entre os dois).

**G0026-09.** RF-MU19 e divergência 6: quatro fases da CTASK, `planejamento`, `implementacao`, `teste` e `revisao` (o `check` de 20261209100000 e a RN-276); "Adicionar tarefa" oferece as quatro. RF-MU07: a soma do risco tem duas entradas, as respostas e a criticidade do serviço principal (`pontuarRisco(respostas, criticidade)`), que a tela lê com o serviço; sem serviço escolhido, a tela mostra a soma sem a criticidade e escreve "a soma muda com o serviço".

### C8, G0026-10 a G0026-14: ajustes

- **G0026-10.** O limite é `if not (select r.cabe from privado.reservar_tentativa_de_limite('conferir_janela:' || auth.uid()::text, 60, 60) r) then raise exception 'limite de conferências' using errcode = '54000';`, na linha de forma fixa que começa por `  if not (select r.cabe from privado.reservar_tentativa_de_limite(` (Prova 160). O `raise` desfaz a vaga reservada: só as conferências que terminam contam. O `lock_timeout` de 2 s que a função de limite põe vale até o fim da transação da RPC; qualquer espera dela acima disso sai em `55P03`. Teto de 21 serviços (20 afetados mais o principal), não 50.
- **G0026-11.** A leitura (`ler_mudanca_do_atendimento`, invoker) lista o conflito visível com número e título e, quando a pessoa não lê o interno da outra CHG, sem janela nem sobreposição (`janela_inicio`, `janela_fim` e `sobreposicao_minutos` nulos), com o texto "Abra o calendário para ver a janela."; a conferência e o calendário (definer) mostram a janela de toda CHG visível. Nenhuma auxiliar definer nova para isso.
- **G0026-12.** RF-MU15 ganha a linha `aguardando_aprovacao`: "Devolver ao rascunho" (com nota), gestor de mudanças, normal (`maquina.ts`). "Aprovar com ressalva" é `aprovada` com comentário: o servidor só conhece `aprovada` e `rejeitada`, e só a tela exige o comentário da ressalva.
- **G0026-13.** As referências à 0023 (moldura `app/(atendimento)/`, `sessaoDoAtendimento`, `ler_registro_do_atendimento`, o falso `atendimento-falso.mjs`, migrações a partir de `20261226200000`) são as da emenda da 0023 em implementação paralela; o G2 da 0026 confere os nomes contra o que entrar. O banco desta spec não depende de nada da 0023.
- **G0026-14.** Estados das telas: linha própria "Limite da conferência" (`54000`: "Muitas conferências seguidas. Espere um minuto e tente de novo."; `55P03` e `25000`: "Não foi possível conferir a janela agora. Tente de novo."). `p_filtros` do calendário: objeto com as chaves opcionais `servicos` e `grupos` (arrays de inteiros positivos, até 50 cada), `tipos` (array de `normal`, `padrao`, `emergencial`), `riscos` (array de `baixo`, `medio`, `alto`) e `estados` (array dos estados de CHG da RN-252); chave fora da lista, valor que não é array, elemento do tipo errado ou fora da lista dão `22023` (AMU06).

### Funções e migrações depois da emenda

| Migração | Conteúdo |
| --- | --- |
| `20261228100000_cria_leituras_de_mudanca_do_atendimento.sql` | `ler_mudanca_do_atendimento` (invoker), `conferir_janela_de_mudanca` (definer, volátil, com o limite), `calendario_de_mudancas_do_atendimento` (definer), `ler_historico_de_mudanca` (definer, projetada) |
| `20261228100100_cria_registro_completo_de_mudanca.sql` | `registrar_mudanca_completa` (invoker) |
| `20261228100200_restringe_leitura_de_mudancas_e_problemas.sql` | `privado.aprova_a_mudanca` e as duas políticas do C4 |
| `20261228100300_filtra_conflitos_e_calendario_de_mudancas.sql` | cópias de `conflitos_da_mudanca` e `calendario_mudancas` (RF-MU39) |
| `20261228100400_isola_conflitos_por_lote.sql` | cópia de `privado.conflitos_mudanca` (RF-MU40) |
| `20261228100500_filtra_conflitos_de_salvar_e_contexto.sql` | cópias de `salvar_mudanca` e `contexto_de_mudanca` (C2) |

### Ensaio depois da emenda

Fixtures (prefixo `c2600000`): Rafaela e Lara (agentes do grupo A), Bruno (agente do grupo B), Carlos (agente do grupo E, executa uma CTASK de A1), Juliana (gestora de mudanças sem grupo), Joana (coordenadora do grupo C, dona do serviço e aprovadora titular), Dênis (delegado de Joana, escopo mudanças), Sol (solicitante comum, participante de A1 e de um PRB), Ana (administradora sem papel de atendimento), Ulisses (auditor), Isa (perfil isolado do lote de demonstração), Tiago (agente do grupo A, só para o limite). CHG: A1 e A2 (grupo A, mesmo serviço, janelas sobrepostas), B1 (grupo B, mesmo serviço e janela), D1 e D2 (lote de demonstração, mesmo serviço e janela), X1 (grupo A, `rascunho`, mesma janela), R1 e D3 (real e de demonstração, outro serviço, mesma janela), A4 (aprovação decidida pelo delegado).

| Caso | O que prova |
| --- | --- |
| AMU01 | leitura: a completa para Rafaela; b CTASK com `pode_atender`, `versao` e fase; c conflito visível (A2) com `count(*) > 0`; d resumo para Carlos (CTASK de outro grupo); e visão do aprovador para Joana, com aprovações e sem CTASK nem conflitos; f `pode_decidir` verdadeiro para Joana; g `pode_decidir` falso para aprovação de quem é envolvido; h nulo para Bruno; i `42501` sem sessão |
| AMU02 | oculto só como contagem: a leitura com `conflitos_ocultos = 1` e sem B1; b conferência sem B1 no detalhe, com A2 e um oculto; c calendário novo sem B1 e A1 com `conflito_oculto`; d pares do calendário só entre visíveis, com `count(*) > 0`; e `salvar_mudanca` sem B1 e com A2; f `contexto_de_mudanca` sem B1 e com A2 |
| AMU03 | lote: a conferência de Rafaela sem D1, nem na contagem; b calendário novo de Isa sem CHG real e com D1; c calendário e conferência de Isa sem congelamento; d `conflitos_da_mudanca` de A1 sem D1; e calendário antigo (cópia) de Isa sem CHG real; f instalação dedicada: D1 e D2 em conflito entre si e D1 visível a quem a vê; g `demo_dedicada` de volta ao valor inicial; h histórico de D1 lido por Isa sem o nome de Juliana, que editou D1 |
| AMU04 | paridade com `privado.conflitos_mudanca`: a A1, b A2 (detalhe mais ocultos igual à guarda, com `count(*) > 0`); c X1 (rascunho) fora das duas |
| AMU05 | conferência: a `42501` sem papel de atendimento; b `42501` com `p_mudanca_id` alheia; c `22023` com 22 serviços; d janela invertida; e 73 horas |
| AMU06 | calendário: a risco e conflito nulos para quem não lê o interno; b chave desconhecida; c 93 dias; d valor que não é array; e elemento fora da lista (todos `22023` menos a); f filtro por grupo com `count(*) > 0` |
| AMU07 | registro completo: a normal com os campos, conferida no comando seguinte; b emergencial completa com `p_enviar` em `aguardando_aprovacao`; c emergencial com conflito sem justificativa recusada sem gravar; d com a justificativa passa; e grupo alheio `42501` sem gravar; f INC invisível recusado; g chave fora da lista `22023`; h `p_enviar` na normal `22023`; i vínculo com INC visível gravado; j emergencial sem o questionário recusada sem gravar |
| AMU08 | conflito só oculto cobra a ciência: a sem justificativa `23514`; b com ela passa |
| AMU09 | histórico: a Rafaela lê com `count(*) > 0`; b nenhuma linha com `ip`, `id_correlacao`, `origem_integracao_id` ou `sensivel`; c `campos` só da lista fechada; d `42501` para Carlos; e CHG anonimizada sai mascarada |
| AMU10 | grants por OID: a as cinco funções de `public` fora de `anon` e `service_role`; b `privado.aprova_a_mudanca` fora de `anon` e `service_role` e executável por `authenticated` |
| AMU11 | linha de `mudancas` pela Data API: a Sol lê zero; b Sol lê zero de `problemas`; c Joana lê A1 e não A2; d Dênis lê A1; e Joana lê A4 depois da decisão de Dênis; f Rafaela lê A1; g Carlos lê zero de A1; h Ana lê A1 e B1; i Ulisses lê A1 |
| AMU12 | cópias de 100300: a `conflitos_da_mudanca` de A1 sem B1 nem D1 e com A2; b calendário antigo com risco nulo e conflito falso para Carlos; c calendário antigo sem D1 para Rafaela; d chaves dos esquemas estritos |
| AMU13 | guarda entre lotes: a R1 sem conflito com D3; b R1 avança sem justificativa; c A1 e A2 continuam em conflito |
| AMU14 | limite: a a 61ª conferência de Tiago no minuto dá `54000`; b Rafaela continua conferindo |
| AMU15 | guarda das quatro leituras: a a d `42501` para Lara em aal1 com o segundo fator exigido (leitura, conferência, calendário, histórico); e a h `42501` para Ana, sem papel de atendimento |

### Provas depois da emenda

Cada prova espera exatamente as verificações da coluna, conferidas na implementação (`qa/banco/provar-regressao.sh`); a coluna "Planejado" é a da emenda, e a diferença está em "Desvios na implementação", item 3.

| Prova | Sabotagem | Espera falhar | Planejado |
| --- | --- | --- | --- |
| 140 | `ler_mudanca_do_atendimento` vira `security definer` | AMU01h AMU02a | AMU01h |
| 141 | a leitura sem o corte por `pode_ler_interno` | AMU01d AMU01e | AMU01d |
| 142 | a visão do aprovador sem a conferência da aprovação | AMU01d | AMU01d |
| 143 | a linha da guarda some das quatro leituras | AMU01i AMU05a AMU15a a AMU15g | AMU01i AMU15a a AMU15h |
| 144 | a conferência sem o filtro "quem vê" no detalhe | AMU02b AMU03a | AMU02b |
| 145 | a conferência sem a guarda de `p_mudanca_id` | AMU05b | AMU05b |
| 146 | a conferência sem a condição de estado | AMU04a AMU04b AMU04c | AMU04c |
| 147 | `exception when others then null` em volta do avanço do registro completo | AMU07c AMU07j AMU07k | AMU07c AMU07j |
| 148 | o registro completo vira `security definer` | AIN10 AMU07f AMU07k | AMU07f |
| 149 | a conferência e o calendário novo mostram o congelamento ao perfil isolado (desvio 2) | AMU03c | AMU03b |
| 150 | o calendário novo devolve o risco sem `pode_ler_interno` | AMU06a | AMU06a |
| 151 | a contagem de ocultos vira zero | AMU02a AMU02b AMU03a AMU04a AMU04b | AMU02a AMU02b |
| 152 | o histórico sem o `pode_ler_interno` | AMU09d | AMU09d |
| 153 | `grant execute` de uma função nova a `anon` numa migração a mais | AMU10a | AMU10a |
| 154 | a conferência sem o predicado "o que conflita" | AMU02b AMU03a AMU04a AMU04b | AMU03a |
| 155 | o histórico sem a máscara do autor fora do lote para o perfil isolado | AMU03h | AMU03h |
| 156 | pares do calendário sem exigir as duas CHG visíveis | AMU02d | AMU02d |
| 157 | remove a migração 20261228100200 | AMU11a AMU11b AMU11d AMU11g | AMU11a AMU11b AMU11g |
| 158 | remove a migração 20261228100300 | AMU12a AMU12b | AMU03e AMU12a AMU12b AMU12c |
| 159 | remove a migração 20261228100400 | AMU02a AMU04a AMU04b AMU13a AMU13b | AMU13a AMU13b |
| 160 | tira a linha do limite da conferência | AMU14a | AMU14a |
| 161 | tira `or not privado.mfa_satisfeito()` das quatro guardas | AMU15a a AMU15d | AMU15a a AMU15d |
| 162 | tira `or not privado.eh_atendente()` das quatro guardas | AMU05a AMU15e AMU15f AMU15g | AMU15e a AMU15h |
| 163 | tira o ramo `privado.aprova_a_mudanca` da política | AMU01e AMU11c AMU11d AMU11e | AMU11c AMU11d AMU11e |
| 164 | `pode_decidir` sem a conferência do envolvido | AMU01g | AMU01g |
| 165 | o histórico sem `privado.mascarar_carga_auditoria` | AMU09e | AMU09e |
| 166 | o registro completo sem a lista fechada de chaves | AMU07g AMU07k | AMU07g |
| 167 | a cópia de `salvar_mudanca` sem o filtro dos ids | AMU02e | AMU02e |
| 168 | a cópia de `contexto_de_mudanca` sem o filtro dos ids | AMU02f | AMU02f |
| 169 | tira o ramo do administrador da política | AMU11h | AMU11h |

### Pendências do parecer

| Proposta | Texto |
| --- | --- |
| PEND-412 | Oráculos de um bit e de contagem sem limite: o avanço da CHG com e sem a justificativa do conflito (`23514`) e `salvar_mudanca` seguido de `ler_mudanca_do_atendimento`. Residual aceito nesta leva (C2); limite próprio a decidir. |
| PEND-413 | A trilha da CHG legível, projetada, por quem lê o interno dela: exceção registrada ao `auditoria_select` (C7). |
| PEND-414 | Leitura da CHG pelo agente da CTASK de outro grupo depois da RF-MU38: hoje só o resumo (C4). |

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | proposta para o controle: parecer do G1 em `docs/09-seguranca/revisao-spec-0026.md` e Emenda do G1 nesta spec; o registro da aprovação fica com o controle |
| **Alterações pedidas** | pendente |

## Desvios na implementação

Parte do banco e das camadas TypeScript, sem telas (as telas ficam para a leva seguinte, sobre o console da spec 0023).

1. **`privado.aprova_a_mudanca` mora na migração 20261228100000, não na 100200.** A leitura `ler_mudanca_do_atendimento` (100000) chama a função; com ela na 100200, a Prova 157 (que remove a 100200) derrubaria a leitura com erro de SQL em vez de mostrar o furo da política. A 100200 ficou só com as duas políticas. A função é `security definer`, executável por `authenticated` e entra na lista fechada da PRV12d (agora 50).
2. **A Prova 149 mudou de alvo.** O filtro do lote do predicado "quem vê" (`not privado.perfil_demo_isolado() or lote_demo_id is not null`) repete o que `privado.pode_ver_tarefa` já aplica por `privado.passa_trava_sensivel` (20261205120500): tirar só a linha explícita não muda nenhum resultado, e a prova passaria no vazio. A linha continua nas funções (defesa em profundidade, pedida pelo C3), sem prova própria; a Prova 149 passou a tirar o filtro do congelamento para o perfil isolado na conferência e no calendário novo (`and not privado.perfil_demo_isolado()`, as duas linhas de forma `         and not privado.perfil_demo_isolado()), '[]'::jsonb),` e `           and not privado.perfil_demo_isolado()), '[]'::jsonb)));`), que nenhuma outra prova cobria, e espera a AMU03c.
3. **Conjuntos das provas.** Os conjuntos reais (tabela "Provas depois da emenda") são maiores que os planejados onde uma mesma sabotagem alcança mais de uma verificação: a contagem de ocultos e o lote dos conflitos aparecem também na leitura, na conferência e no calendário (AMU02a, AMU03a, AMU04a e AMU04b); a AMU07k (nada gravado depois das recusas) cai junto com as recusas do registro completo (147, 148 e 166); a AMU05a (o solicitante sem papel de atendimento) cai com a guarda (143 e 162). Encolheram: a 158 não derruba a AMU03e nem a AMU12c (o `calendario_mudancas` de 20261209100000 já filtra por `privado.pode_ver_tarefa`, que barra o lote por `passa_trava_sensivel`: a cópia de 100300 acrescenta o risco nulo e o conflito falso sem o interno, provados pelas AMU12a e AMU12b) e a 162 não derruba a AMU15h (o histórico recusa também pelo `pode_ler_interno`, que quem não atende não tem). A guarda continua nas quatro leituras. Com a spec 0024 na base, a 148 derruba também a AIN10 (a lista fechada das `security definer` que gravam registros ou vínculos pega a função sabotada).
4. **Delegado do conjunto de aprovação.** A política nova e `privado.aprova_a_mudanca` deixam o delegado ler a linha de `mudancas`, mas `ler_mudanca_do_atendimento` é `security invoker` e lê `tarefas` pela RLS: a linha da CHG só é visível ao participante `aprovador`, gravado na criação da aprovação para o titular, e o delegado recebe nulo (o 404 da tela). A decisão pela aba continua só do titular, e o delegado decide pela fila de aprovações (PEND-403).
5. **Camadas TypeScript (RF-MU37).** `lib/dados/mudancas.ts` lê a linha de `mudancas` que a RPC devolve por `to_jsonb(m)` com um objeto que ignora coluna desconhecida (o resto da resposta é estrito): uma coluna nova da tabela, aditiva (R10), não derruba a tela. `55P03` e `25000` da conferência viram o código `limite_de_taxa` com a mensagem "Não foi possível conferir a janela agora. Tente de novo." (nenhum código de erro novo). A query string do calendário é lida por `lib/dominio/mudancas/calendario.ts`, módulo sem Zod (CT-MU07). CT-MU02, CT-MU05, CT-MU06 e CT-MU07 em `tests/unit/mudancas-atendimento.test.ts`; CT-MU01, CT-MU03, CT-MU04, CT-MU08 e CT-MU09 ficam com as telas.

Parte das telas (TELA-117, TELA-108 e TELA-110).

6. **Rota do detalhe.** A chave em `lib/rotas.ts` continua `mudanca` (`rota('mudanca', { numero })`), que já existia, em vez de `mudancas.detalhe` (RF-MU03 e CT-MU01).
7. **"Registrar problema".** A tela de registrar problema (TELA-116) e a rota "em construção" dela não existem: no resultado `falha` ou `revertida` o diálogo orienta a registrar um problema e avisa que a tela chega depois, sem link (RF-MU28).
8. **Vincular.** "Vincular incidente" e "Vincular problema" são um formulário só, com o tipo do vínculo e o número (RF-MU21).
9. **Calendário.** O acesso do auditor (SD-055) não entra nesta leva: a guarda é a de quem atende.
10. **ATD10a e ATD10b** (spec 0023) passaram a valer o menor tempo de cada medida em três voltas (até doze enquanto acima do limite), sem paralelismo nem JIT na sessão do ensaio, por oscilarem sob carga; os limites não mudaram.

## Premissas e pendências propostas

As premissas desta spec partem de P-390 e as pendências de PEND-400, como reservado pelo orquestrador; o controle as registra.

| Proposta | Texto |
| --- | --- |
| P-390 | A 0026 cobre só mudanças (TELA-117, 108 e 110); problemas, lote e configuração vão para a 0027, pelo critério do protótipo HTML (seção 1). |
| P-391 | O registro da mudança é atômico por `registrar_mudanca_completa`; a tela nunca encadeia RPCs para registrar. As justificativas do avanço (conflito, fora do prazo, início) vão no próprio avanço. |
| P-392 | Conflito com CHG que a pessoa não vê aparece só como contagem, e só pela leitura da CHG e pela conferência da janela; nenhuma RPC devolve o id dela (Emenda do G1, C2). |
| P-393 | O aprovador com papel de atendimento e sem o interno vê a visão do aprovador; sem papel de atendimento, decide fora do console. |
| P-394 | O auditor não abre o calendário nesta leva (RF-137 prevalece sobre o mapa de telas). |
| P-395 | A semana do calendário é lista por dia, não grade por altura (CSP). |
| P-396 | A soma do risco vai de 0 a 18 (RN-258), não 20 como no protótipo. |
| P-397 | A contagem de conflitos ocultos é residual aceito, com limite de taxa por pessoa dentro da RPC da conferência: revela que há mudança num serviço e intervalo, nunca qual (seção 9). O avanço e o salvar seguido da leitura são oráculos sem limite, residuais declarados na PEND-412. |
| P-398 | CHG de lotes diferentes nunca conflitam (emenda E1 à RN-262). |
| P-399 | Planos e justificativas de CHG e PRB só para quem lê o interno e para o administrador; da CHG, também para o titular e o delegado da aprovação (Emenda do G1, C4). |
| PEND-400 | `conflitos_da_mudanca` devolve número e título de CHG que a pessoa não vê: corrigida nesta leva (RF-MU39). |
| PEND-401 | `calendario_mudancas` sem filtro do lote e com risco a quem não lê o interno: corrigida nesta leva (RF-MU39). |
| PEND-402 | `mudancas_select` e `problemas_select` por `pode_ver_tarefa`: corrigida nesta leva (RF-MU38). |
| PEND-403 | Decisão do aprovador sem papel de atendimento e do delegado pela central de aprovações (TELA-022 e TELA-111, spec futura). |
| PEND-404 | `registrar_problema` sem recusa do INC e da categoria sensíveis (0027). |
| PEND-405 | Aviso ao gestor no atraso da mudança, prometido pela aba SLA do protótipo. |
| PEND-406 | Visão de mês e janelas de manutenção do calendário (RF-137). |
| PEND-407 | Desfazer vínculo (sem política de `delete` em `vinculos`). |
| PEND-408 | Sistemas afetados da CHG: sem caminho de gravação pela sessão (divergência 14). |
| PEND-409 | `contexto_de_problema` lista INC vinculados que a pessoa pode não ver (0027). |
| PEND-411 | Prefixo dos identificadores da 0026: fechada na própria spec (RF-MU e CT-MU, seção 14, item 1). |
| PEND-410 | Protótipos HTML das TELA-107, 116, 122 e 129, ou decisão de seguir pelo quadro do Figma. |

## Rastreabilidade proposta

Tabela para a seção "Rastreabilidade com os requisitos de produto" da implementação; as coberturas são as planejadas, não medidas.

| Requisito local | RF de produto | Cobertura planejada | Observação |
| --- | --- | --- | --- |
| RF-MU05, RF-MU06, RF-MU09 a RF-MU13 | RF-130 | total | Registro pelos três tipos. |
| RF-MU15, RF-MU16 | RF-131 | total | Transições pela tela, conferidas no servidor. |
| RF-MU06, RF-MU11 | RF-132 | parcial | Padrão a partir de modelo; o cadastro de modelos é da 0027. |
| RF-MU07, RF-MU15 | RF-133 | total | Questionário e elevação de risco. |
| RF-MU22 a RF-MU25 | RF-134 | parcial | Aprovação pela aba para quem tem papel de atendimento; o CAB sem papel decide fora (PEND-403). |
| RF-MU10 | RF-135 | total | Emergencial com envio na mesma transação. |
| RF-MU19 | RF-136 | total | CTASK por fase com as ações de linha. |
| RF-MU30 a RF-MU34 | RF-137 | parcial | Semana e lista; mês e manutenção na 0027. |
| RF-MU08, RF-MU17, RF-MU18, RF-MU33 | RF-138 | total | Conflito visível, oculto como contagem, ciência. |
| RF-MU08, RF-MU15, RF-MU17 | RF-139 | parcial | Congelamento e exceção; o cadastro é da 0027. |
| RF-MU28 | RF-140 | total | Resultado e revisão pós-implementação. |
| RF-MU21 | RF-141 | parcial | Vínculo com o incidente pela aba; o `causado_por` nasce no INC (0023 e 0024). |

## Emenda da revisão de segurança: sensível e Histórico (R0290-04 e R0290-05)

Emenda de 2026-12-22, depois de `docs/09-seguranca/revisao-0.29.0.md` (PEND-458).

- **Decisão do dono do produto (R0290-04):** vale para a linha de `public.mudancas` a regra da PEND-549 (spec 0028): registro sensível nunca à pessoa delegada. A decisão 2 da seção 14 (o delegado lê a linha) fica restrita a registro não sensível. `privado.aprova_a_mudanca` (migração `20270102100100`) só vale pela delegação quando o registro não é sensível. O titular e a pessoa substituída (`delegado_de_id`) continuam lendo. Quem **já decidiu** como delegado é o `aprovador_id` da linha e continua lendo, como em `privado.papel_na_aprovacao`, mesmo que o registro vire sensível depois (desde a PEND-549 a delegada não decide registro sensível).
- **Histórico (R0290-05):** `public.ler_historico_de_mudanca` (migração `20270102100200`) omite a linha de vínculo em que a pessoa não vê uma das pontas, antes do limite da página. Ponta sem id na trilha também omite a linha.
- **Verificações e provas:** AMU16a a AMU16d (Prova 316) e AMU17a a AMU17c (Prova 317). As Provas 143, 152, 155, 161, 162 e 165 passam a sabotar também a cópia nova do Histórico, a 157 passa a esperar também a AMU16d e a 163, a AMU16c e a AMU16d.
