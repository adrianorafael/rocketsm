# Spec 0027: problemas no atendimento e configuração de mudanças

| Campo | Valor |
| --- | --- |
| **Spec** | 0027 |
| **Status** | aprovada (G1), implementada, em verificação |
| **Autor** | Analista de produto e arquiteto (squad) |
| **Data** | 2026-12-22 |
| **Versão alvo** | a definir pelo PO, depois da 0026 |
| **Depende de** | 0004 (registros e vínculos), 0009 (regras de problema e mudança), 0010 (conhecimento), 0023 (console do atendimento), 0026 (mudanças no atendimento) |
| **Stack** | Next.js 16.5, React 19.3, Tailwind 4.3, Supabase |
| **Nível** | N3 (P-001) |
| **Squad (R19)** | oito papéis mais revisor humano (D-008; risco aceito R-004) |

Na implementação a 0023 e a 0026 já estavam na linha principal; o que esta spec toma delas foi usado como está (ver "Desvios na implementação").

## 1. Objetivo

Dar tela ao problema, que hoje só existe no servidor (spec 0009): registrar, analisar, registrar o erro conhecido, resolver, fechar e ligar o problema aos incidentes e às mudanças. Abrir a configuração de mudanças ao gestor de mudanças e ao administrador.

| Tela | O que é (mapa de telas) | Rota |
| --- | --- | --- |
| TELA-107 | Detalhe do problema | `/problemas/[numero]` |
| TELA-116 | Registrar problema | `/problemas/registrar-problema` |
| TELA-122 | Criar problema a partir de incidentes | menu "Mais ações" do incidente (ver recorte) |
| TELA-129 | Configuração de mudanças | `/mudancas/configuracao` |

Também entra o vínculo "mudança que causou o problema" (`causado_por`), que a 0026 deixou para cá.

**Recorte.** A TELA-122 tem dois caminhos no design: a ação em lote da fila "Do meu grupo" e o menu do incidente. A fila da 0023 não tem seleção, e nenhuma spec escrita a entrega. Esta spec faz o menu do incidente e a TELA-116 com vários incidentes; a ação em lote fica com a spec que der a seleção à fila (PEND-520). A 0026 (seção 15) chama a TELA-122 de "Mudar estado em lote": o mapa de telas diz outra coisa, e vale o mapa (divergência 1).

## 2. O que já existe

- Tabela `problemas` e o grafo do PRB, com guardas de avanço no banco (serviço, causa raiz de 30 caracteres, contorno e artigo publicado, solução e evidência, PTASK abertas, 10 dias úteis).
- RPCs `registrar_problema`, `registrar_analise_problema`, `vincular_erro_conhecido`, `resolver_problema`, `fechar_problema`, `contexto_de_problema`, `gerar_erro_conhecido`, `publicar_artigo`, `vincular_registros`, `cancelar_registro`.
- Server Actions em `app/_acoes/problemas.ts` (com `exigirPapel` dos três papéis de atendimento) e o domínio em `lib/dominio/problemas/`.
- Mudanças: `salvar_modelo_mudanca`, `definir_situacao_modelo` (só gestor) e `criar_congelamento` (gestor ou administrador).

**Achados no servidor atual**, pela leitura das migrações deste ramo (nada foi executado):

1. `contexto_de_problema` lista `id`, número e estado de **todos** os INC vinculados, inclusive os que a pessoa não vê (PEND-409 da 0026).
2. `resolver_problema`, sem lista de incidentes, devolve em `pendentes` os ids de INC que a pessoa não vê; com lista, o motivo distingue um INC oculto vinculado de um não vinculado.
3. `registrar_problema` copia título, descrição, serviço e categoria do primeiro INC sem recusar o sensível (PEND-404): o texto de um INC sensível vira um PRB não sensível. A categoria copiada é de incidente, e nada no banco confere o tipo dela no PRB (a verificar).
4. "Só o coordenador" (erro conhecido, fechar, cancelar, reabrir) mora só em `lib/dominio/registros/maquina.ts`. O banco confere o grafo e as guardas de dado, não quem age: um agente do grupo fecha o PRB pela Data API (RN-203).
5. `modelos_mudanca` e `congelamentos_mudanca` **não têm gatilho de auditoria**, e o design diz que a pré-aprovação "fica na auditoria".
6. `criar_congelamento`, `salvar_modelo_mudanca` e `definir_situacao_modelo` não recusam o perfil de demonstração isolado: por serem `security definer`, passam pela restritiva `_demo_isolado` e gravam configuração que vale para a instalação real.
7. Não há RPC para alterar nem remover congelamento.
8. As políticas de leitura de modelos e congelamentos pedem atendente: o administrador sem papel de atendimento lê zero linhas.
9. `gerar_erro_conhecido` não confere rascunho existente: cada chamada cria outro artigo.
10. O rascunho gerado nasce **sem categoria**, e publicar exige categoria (`privado.conferir_artigo`); sem ela, só o administrador passa em `privado.pode_publicar_artigo`. O coordenador não publica o rascunho como ele nasce.

Os itens 1 e 3 são a PEND-409 e a PEND-404 da 0026, que esta spec fecha.

## 3. Fora de escopo

- Ação em lote da fila (PEND-520) e painel "Aplicar contorno e resolver" no incidente (RN-206, PEND-521).
- Editor e telas da base de conhecimento (TELA-126 a TELA-128).
- Visão de mês do calendário e janelas de manutenção (PEND-406 da 0026): não são tela de problema (decisão 7).
- Aba Histórico do PRB (PEND-522), prazo de PTASK (RF-115, PEND-523), sintomas, fatores contribuintes e evidências como campos próprios (RF-113, PEND-524).
- Desfazer vínculo: não há política de delete em `vinculos_tarefas` (PEND-407 da 0026).

## 4. Requisitos funcionais

### 4.1 Guardas comuns

- **RF-PB01** As páginas de problema moram em `app/(atendimento)/problemas/` e substituem a "página em construção" da 0023. Toda página começa por `sessaoDoAtendimento()` antes de ler `params` e `searchParams`; número inválido ou invisível é 404.
- **RF-PB02** `/registros/PRB...` leva à TELA-107 pelo resolvedor da 0023.
- **RF-PB03** O atendente que vê o PRB sem ler o interno (por exemplo, quem o registrou e depois o transferiu, e é só solicitante dele) recebe número, título e estado, com "Você pode ver este problema, mas não o atendimento interno." (como o G0023-06). O administrador sem papel de atendimento não entra nestas páginas: recebe 403.

### 4.2 TELA-116, registrar problema

- **RF-PB04** Campos: título (5 a 160), descrição (até 20.000), serviço afetado, categoria de problema, sistemas afetados, impacto, urgência, grupo e responsável. A prioridade calculada aparece antes de gravar, pela matriz lida do servidor. Grupo, impacto e urgência são obrigatórios.
- **RF-PB05** Entrada com `?incidentes=INC...,INC...` (números, até 50). A leitura nova `preparar_problema` devolve, por número, se a pessoa vê, o estado e se o INC já tem problema (RN-021); do primeiro, título, descrição e serviço **só quando ele não é sensível**. INC invisível aparece como "Incidente não encontrado", igual ao inexistente.
- **RF-PB06** Primeiro INC sensível: título, descrição e serviço não são pré-preenchidos (impacto e urgência, que não são texto, vêm), e a faixa diz "O INC é restrito: escreva o título e a descrição sem copiar dados dele." O servidor não copia texto de INC sensível e recusa categoria sensível; a recusa por falta de título tem mensagem própria ("O incidente é restrito: escreva o título do problema.").
- **RF-PB07** A lista lateral mostra os incidentes, com "Remover" e "Vincular incidente" por número. Sem nenhum, o registro é permitido (título obrigatório).
- **RF-PB08** "Registrar problema" chama a ação existente (o `23514` passa a ter mensagem por causa: incidente já vinculado, mistura de demonstração com real, e a genérica de regra para o resto); no sucesso vai à TELA-107 com "PRB... registrado". "Cancelar" volta à origem (primeiro INC ou mudança) ou, sem ela, à fila. Erro mantém o digitado (`onSubmit` com `startTransition`) e resume "Revise N campos antes de registrar o problema."

- **RF-PB08a** Ligar o PRB a um INC exige **atender** o INC (política `vinculos_insert`; a RPC é `invoker`, e uma recusa desfaz o registro inteiro). Por isso `preparar_problema` devolve `pode_vincular` por incidente; o que é só leitura aparece com "Você vê este incidente, mas não o atende" e sai da lista enviada. A recusa do banco (corrida) mantém o formulário com a mensagem.
- **RF-PB08b** Entrada `?mudanca=CHG...` (número que a pessoa não vê e número inexistente dão o mesmo "Mudança não encontrada", lido por `ler_registro_do_atendimento` antes de registrar): o link "Registrar problema" da revisão da TELA-108 (RF-MU28 da 0026, resultado `falha` ou `revertida`) passa a mandar o número. Depois do registro, a mesma ação liga o PRB à CHG por `causado_por` (RF-PB21). São dois comandos: se o vínculo falha, o PRB fica registrado e a TELA-107 mostra "Problema registrado. A mudança não foi vinculada." (resposta parcial).

### 4.3 TELA-122, criar problema a partir do incidente

- **RF-PB09** O menu "Mais ações" do incidente ganha "Criar problema" para quem pode atendê-lo, com o INC aberto ou resolvido e sem problema vinculado. Com problema, o menu não mostra o item, e a aba Vínculos já o lista.
- **RF-PB10** Diálogo (fora de qualquer `<form>` da tela): o incidente, título, serviço, grupo, impacto e urgência, os botões "Abrir formulário completo" e "Criar problema". Todos os valores vêm **só** de `preparar_problema.copia`, nunca do que a página do incidente já tem. Com o INC sensível, o diálogo mostra só o número dele, o título e o serviço saem vazios e a faixa do RF-PB06 aparece. No sucesso, faixa com o número e o link.

### 4.4 TELA-107, detalhe do problema

- **RF-PB11** Cabeçalho: migalha, número, título, estado, prioridade e as ações que o estado e o papel permitem (RF-PB17). Resumo lateral: SLA de resposta, serviço, grupo, responsável, impacto, urgência, "N incidentes, sendo M abertos" (N são os visíveis mais `incidentes_ocultos`; M conta só os visíveis abertos, e com ocultos o texto é "sendo M abertos entre os que você vê"), aberto em.
- **RF-PB12** Aba **Detalhes**: descrição; análise de causa raiz (causa, método pela lista `cinco_porques`, `ishikawa`, `linha_do_tempo`, `outro`, e "Causa identificada em data por pessoa", lida da trilha da transição); solução de contorno; correção definitiva (mudança que resolve, ou justificativa sem mudança). Edição pela ação `registrarAnalise`, com versão; 40001 mostra o conflito e recarrega sem perder o texto.
- **RF-PB13** Aba **Atividade**: a mesma do contrato da 0023 (notas privadas do PRB).
- **RF-PB14** Aba **Tarefas**: PTASK que a pessoa vê, com estado, grupo e responsável; "Criar tarefa" pela ação `criarTarefaFilha`.
- **RF-PB15** Aba **Vínculos**: incidentes (`causado_por`), "Mudança que causou o problema", "Mudança que resolve o problema" e erro conhecido, só os que a pessoa vê, mais a contagem dos incidentes que ela não vê (número só, sem id, estado ou título; premissa P-521). "Vincular incidentes" e "Vincular mudança causadora" pedem o número e usam `vincular_registros`; o primeiro exige atender o INC (origem). "Vincular mudança que resolve" exige atender a CHG; "Criar mudança" leva à TELA-117 com `?problema=` (RF-116).
- **RF-PB16** Aba **SLA**: relógios, como na 0023.
- **RF-PB17** Ações, todas com versão e pelas Server Actions existentes:

| Ação | Estado | Quem |
| --- | --- | --- |
| Iniciar análise | `novo` | quem atende o PRB |
| Marcar causa identificada | `em_analise` | quem atende |
| Voltar para análise (com nota) | `causa_identificada` | quem atende |
| Registrar erro conhecido | `causa_identificada` | coordenador do grupo |
| Resolver problema | `causa_identificada`, `erro_conhecido` | quem atende (ver divergência 6) |
| Reabrir (com nota) | `resolvido` | coordenador |
| Fechar | `resolvido` | coordenador; justificativa antes dos 10 dias úteis |
| Cancelar (com motivo) | `novo` a `erro_conhecido` | coordenador |

PRB `fechado` ou `cancelado` não aceita mudança na análise (gatilho `conferir_dados_problema`): a tela fica em leitura.

A guarda que falta aparece como texto junto do botão (mensagens de `lib/dominio/problemas/mensagens.ts`), não como botão escondido.

- **RF-PB18** Resolver: diálogo com solução (30 caracteres ou mais), justificativa quando não há mudança fechada com sucesso, a lista dos INC abertos que a pessoa vê com caixa de seleção e o texto para eles (20 a 5.000, preenchido com "Resolvido pela correção do PRB...", RF-117). **Transporte:** a tela manda SEMPRE a lista, num campo único `incidentes` com os ids separados por vírgula (as caixas não têm esse nome; `camposDe` fica só com o último valor de um nome repetido). Nenhuma caixa marcada é o campo vazio, que vira `[]` no esquema e `'{}'` no banco (nenhum incidente), nunca ausente nem `null`. `EsquemaResolverProblema` passa a exigir o campo, aceita vazio e mantém o teto de 50. Com mais de 50 abertos, o diálogo lista os 50 primeiros por número e avisa "Os demais N continuam abertos; resolva-os em cada incidente." O resultado mostra quantos foram resolvidos e, por INC pendente, o motivo.
- **RF-PB19** CHG `resolve` fechada com sucesso e PRB não resolvido: faixa "A mudança CHG... foi concluída. Resolver o problema?" (RN-216).
- **RF-PB20** Erro conhecido (decisão 3). Na aba Detalhes, sem o editor de artigos:
  - **Qual artigo.** O publicado, se houver; senão, entre os rascunhos que a pessoa lê, o dela, e depois o atualizado por último (`atualizado_em`, `id`).
  - **PRB sensível:** o bloco não aparece, com "Problema restrito não gera artigo de erro conhecido." (RF-PB33).
  - **Gerar** (`gerar_erro_conhecido`; quem gera é o autor): aparece sem artigo publicado quando a pessoa não lê rascunho algum, ou só lê rascunho que não edita. Com `tem_rascunho_oculto`, o texto é "Há um rascunho de outra pessoa que você não vê." e o botão é "Gerar meu rascunho" (repete o artigo; PEND-525).
  - **Completar** (só com `pode_editar`): categoria de conhecimento (obrigatória, da lista `categorias`: as ativas que a pessoa pode escolher pela regra de `privado.conferir_categoria_do_artigo`), sintomas, causa e contorno, por `salvar_artigo` com a versão. A chamada reenvia sempre `p_erro_conhecido => true` e `p_problema_id` do PRB, e título, resumo, palavras-chave e serviço como lidos. O corpo só é remontado quando o gravado é igual ao modelo gerado dos três campos gravados (função pura provada contra o formato de `gerar_erro_conhecido`); se foi editado fora da tela, é mantido, com o aviso "O corpo foi editado fora desta tela e será mantido."
  - **Sem categoria que possa escolher:** "Você não pode escolher categoria de conhecimento. O coordenador do grupo pode gerar o próprio rascunho e completá-lo." Sem nível 2 também o coordenador, só o administrador (que atenda) completa.
  - **Publicar e registrar erro conhecido:** o botão só aparece quando as condições do banco valem todas antes de começar: estado `causa_identificada`, `coordena` o grupo do PRB, `pode_publicar` do artigo (que já exige categoria com nível 2), contorno preenchido no PRB, visibilidade `interno` e PRB não sensível. Faz `publicar_artigo`, `vincular_erro_conhecido` e a transição. Não há "ou administrador": ele passa só se também coordenar o grupo. A visibilidade é mostrada; rascunho com outra não é publicado por aqui.
  - Quem não passa vê o motivo em texto. Falha depois de publicar deixa o artigo publicado e o botão "Registrar erro conhecido", com as mesmas condições.

### 4.5 Vínculo `causado_por` de problema para mudança

- **RF-PB21** `causado_por` passa a aceitar origem `problema` e destino `mudanca`, no gatilho `privado.conferir_vinculo` (cópia inteira) e em `lib/dominio/registros/vinculos.ts`, no mesmo commit (decisão 1). O sentido é o mesmo de sempre: a origem é causada pelo destino. Lido no código: os consumidores atuais (`campos_faltando_mudanca`, `incidentes_causados`, `avisar_mudanca_causadora`, `incidentes_do_problema`) filtram origem `incidente` e não passam a contar o PRB.

### 4.6 TELA-129, configuração de mudanças

- **RF-PB22** Grupo de rotas próprio, `app/(configuracao-de-mudancas)/mudancas/configuracao/`, porque o layout do atendimento barra quem não é atendente. O layout escolhe a moldura (a do atendimento para atendente; a reduzida, sem leitura de fila, para o administrador sem esses papéis). A página faz a própria guarda (os layouts não se redesenham na navegação do cliente, `node_modules/next/dist/docs/app/guides/authentication.md`). Sem nenhum dos quatro papéis: 403.
- **RF-PB23** Agente e coordenador sem o papel de gestor ou administrador veem o estado "Só o gestor de mudanças configura os modelos", com "Registrar mudança", sem citar o nome de ninguém (divergência 9).
- **RF-PB24** Aba "Modelos padrão": grupo, nome, serviço, situação, janela máxima, usos (contagem de CHG com o modelo), pré-aprovado em; busca por nome, serviço ou grupo. Cartões abaixo de 768 px.
- **RF-PB25** Gestor: "Novo modelo" e "Editar modelo", com nome, descrição, serviço, grupo, janela máxima, tempo de reversão, planos de implementação, teste e reversão (três campos), tarefas (título, fase, grupo), situação e justificativa quando reativa um suspenso. Gravação conferida por `atualizado_em`: quem gravou depois de outra pessoa recebe o conflito. Administrador: os mesmos dados em leitura (decisão 4). O aviso de pré-aprovação diz o que o servidor faz: a CHG padrão nasce em rascunho e é agendada sem aprovação (divergência 7).
- **RF-PB26** Aba "Janelas e regras" (decisão 5): lista de congelamentos (nome, início, fim, serviços, motivo, quem criou), "Novo congelamento", "Alterar" e "Remover" para gestor e administrador. Janela encerrada não se altera nem se remove, e o fim não pode ir para o passado. Quem grava sobre a janela que outra pessoa mudou recebe o conflito. Remover pede confirmação com o nome.

### 4.7 Servidor

- **RF-PB27** `public.ler_problema_do_atendimento(p_numero)`, `security definer`, `stable`, `search_path` vazio: `null` para inexistente ou invisível; `{pode_ler_interno:false, ...}` sem o interno; senão a análise, `sensivel`, as permissões, os vinculados visíveis, a contagem dos ocultos, as PTASK visíveis, os artigos, as categorias e a data e o autor da causa identificada. `resultado` de mudança só sai para quem passa na política de `mudancas` da 0026 (lê o interno da CHG, aprovador ou administrador); para os demais, nulo. Como a função lê `perfis` como dono, todo nome de pessoa passa pela condição do perfil isolado (L29): autor fora do lote sai nulo. Cabeçalho, resumo e relógios vêm de `ler_registro_do_atendimento` (0023; se ela não devolver o que a TELA-107 usa num PRB, os campos entram aqui, nunca como chave nova numa leitura de esquema estrito).
- **RF-PB28** `public.preparar_problema(p_numeros text[])` (RF-PB05), mesmas regras.
- **RF-PB29** Cópias de `contexto_de_problema` e `resolver_problema` com o filtro de `privado.pode_ver_tarefa`, mesma forma de resposta (R10). Na resolução, um primeiro passo percorre **todos** os vinculados e chama `privado.sugerir_resolucao_incidente` para cada um que a pessoa não pode resolver (`motivo_incidente_pendente = 'sem_permissao'`), esteja ou não em `p_incidentes` e sem devolver o id do oculto; o desmarcado que ela poderia resolver não recebe nada. O segundo passo resolve a lista: INC oculto pedido pelo id responde `nao_vinculado`; na lista implícita (chamada direta com `null`), não aparece.
- **RF-PB30** Cópia de `registrar_problema`: não copia título nem descrição de INC sensível (exige os digitados), nunca copia a categoria do INC, recusa categoria sensível (22023).
- **RF-PB31** Gatilho `privado.conferir_decisao_do_problema`, `before update of estado, grupo_atribuido_id` em `tarefas` para PRB, só com sessão (sistema e dono passam):
  - **Transferência** (grupo muda, e havia grupo): exige coordenar o grupo **antigo** ou ser administrador, senão 42501 (decisão do orquestrador de 2026-12-22 sobre o residual da C4; L20).
  - **Decisão** (`erro_conhecido`, `fechado`, `cancelado`, `resolvido` para `em_analise`): exige coordenar `old.grupo_atribuido_id`; grupo nulo recusa (L21). Vale também no comando que muda grupo e estado juntos. Depois da transferência, o grupo antigo é o novo, e só o coordenador dele decide.
- **RF-PB32** Configuração: `public.ler_configuracao_de_mudancas()`, `public.salvar_modelo_conferido` (compara `atualizado_em` sob trava, 40001, e delega), `public.alterar_congelamento` e `public.remover_congelamento` (conferem a `versao` sob trava, 40001; recusam janela encerrada com 23514 e, ao alterar, fim no passado ou antes do início com 22023); cópias de `criar_congelamento`, `salvar_modelo_mudanca` e `definir_situacao_modelo` que recusam o perfil isolado. Toda função de configuração começa por `privado.exigir_sessao_ativa()` (MFA), na linha L27. Trilha por `privado.registrar_auditoria`, sem recriá-la, em `modelos_mudanca`, `congelamentos_mudanca`, `tarefas_modelo_mudanca` e `servicos_congelamento`: nas filhas, o pai é identificado por `modelo_id` ou `congelamento_id` dentro de `antes` e `depois` (a chave composta grava `registro_id = '?'`).
- **RF-PB33** Cópia de `public.gerar_erro_conhecido` que recusa PRB sensível (23514), e cópia de `privado.conferir_artigo` que recusa publicar (primeira publicação ou nova versão) erro conhecido ligado a PRB sensível (23514), também para o dono e para o artigo ligado por `salvar_artigo`.

## 5. Requisitos não funcionais

- **Acessibilidade** WCAG 2.2 AA: foco no `h1` na troca de rota, foco preso e devolvido nos diálogos, abas navegáveis por teclado, estado nunca só por cor, sem rolagem lateral a 320 px.
- **CSP**: sem `style`, `next/image` ou script inline.
- **Desempenho**: uma leitura por bloco; listas limitadas (50 incidentes por página, 100 modelos, 200 congelamentos).

| Tela | Carregando | Vazio | Erro | Sem permissão |
| --- | --- | --- | --- | --- |
| 107 | `Esqueleto` após 300 ms | por aba ("Sem tarefas", "Sem vínculos") | por bloco, com tentar de novo | 404 ou leitura reduzida (RF-PB03) |
| 116 | botão ocupado | "Nenhum incidente vinculado ainda." | resumo e por campo | 403 |
| 122 | botão ocupado | não se aplica | faixa no diálogo, texto mantido | item ausente |
| 129 | `Esqueleto` | "Nenhum modelo", "Nenhum congelamento" | por aba | RF-PB23 ou 403 |

Mensagens por `MensagemDaAcao`, sem região viva duplicada. Nenhuma mensagem do banco chega à tela.

## 6. Modelo de dados

Nenhuma tabela nova. Uma coluna: `congelamentos_mudanca.versao integer not null default 1` (R10: o `insert` atual usa o padrão).

| Migração | Conteúdo |
| --- | --- |
| `20261230100000_cria_leituras_de_problema_do_atendimento.sql` | RF-PB27, RF-PB28 |
| `20261230100100_filtra_incidentes_ocultos_do_problema.sql` | RF-PB29 |
| `20261230100200_recusa_sensivel_no_registro_de_problema.sql` | RF-PB30 |
| `20261230100300_liga_problema_a_mudanca_causadora.sql` | RF-PB21 |
| `20261230100400_protege_decisoes_do_coordenador_de_problema.sql` | RF-PB31 |
| `20261230100500_cria_configuracao_de_mudancas.sql` | RF-PB32, com a coluna `versao` |
| `20261230100600_recusa_erro_conhecido_de_problema_sensivel.sql` | RF-PB33 |

Todas compatíveis com o código anterior (R10): leituras e RPCs novas; cópias com a mesma assinatura e forma de resposta; as recusas novas já eram recusadas pela tela ou caem em erro que o código traduz (a conferir na implementação).

**Contrato das funções** (`search_path` vazio e `revoke` de `public` e `anon` em todas; grant a `authenticated`, salvo a do gatilho; chaves novas fechadas, lidas por esquema Zod estrito).

| Função | Modo | Quem pode | Resposta | SQLSTATE |
| --- | --- | --- | --- | --- |
| `ler_problema_do_atendimento(p_numero text)` | definer, stable | atendente com MFA | `null`; sem interno, `id, numero, estado, versao, pode_ler_interno`; com interno, mais `sensivel, pode_atender, coordena, analise, causa_identificada, incidentes, incidentes_ocultos, mudancas_causadoras, mudancas_que_resolvem, tarefas, artigos, tem_rascunho_oculto, categorias` | 42501 |
| `preparar_problema(p_numeros text[])` | definer, stable | idem | `itens[{numero, id, encontrado, estado, ja_tem_problema, pode_vincular, sensivel}]` e `copia {titulo, descricao, servico_id, impacto, urgencia}` (do primeiro visível; texto e serviço nulos se sensível; impacto e urgência só com o interno) ou `null` | 42501, 22023 (mais de 50) |
| `contexto_de_problema(p_tarefa_id bigint)` | definer (cópia) | como hoje | chaves de hoje; `incidentes` só os visíveis | como hoje |
| `resolver_problema(...)`, mesma assinatura | invoker (cópia) | como hoje | chaves de hoje | como hoje |
| `registrar_problema(...)`, mesma assinatura | invoker (cópia) | como hoje | chaves de hoje | os de hoje, mais 22023 (sensível) |
| `ler_configuracao_de_mudancas()` | definer, stable | gestor ou administrador, com MFA, fora do perfil isolado | `pode_editar_modelos, pode_gerir_congelamentos, modelos, congelamentos, servicos, grupos` | 42501 |
| `salvar_modelo_conferido(p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_tarefas jsonb, p_situacao text, p_justificativa text)` | definer | gestor, fora do perfil isolado | `id, atualizado_em` | 42501, P0002, 40001, 22023 |
| `alterar_congelamento(p_id bigint, p_versao integer, p_nome text, p_inicio timestamptz, p_fim timestamptz, p_servicos bigint[], p_motivo text)` | definer | gestor ou administrador, fora do perfil isolado | `id, versao` | 42501, P0002, 40001, 22023 (datas), 23514 (encerrado) |
| `remover_congelamento(p_id bigint, p_versao integer)` | definer | idem | `id` | 42501, P0002, 40001, 23514 |
| `gerar_erro_conhecido(...)`, mesma assinatura | definer (cópia) | como hoje | chaves de hoje | os de hoje, mais 23514 (sensível) |

Itens das listas: `incidentes {id, numero, titulo, estado, aberto_por, aberto_em}`; mudanças `{id, numero, titulo, estado, resultado}`; `tarefas {id, numero, titulo, estado, grupo, responsavel}`; `artigos {id, numero, titulo, estado, versao, visibilidade, categoria_id, servico_id, resumo, palavras_chave, corpo, sintomas, causa, contorno, proprio, pode_editar, pode_publicar}`, só os não arquivados que a pessoa lê (publicado, ou `privado.le_bastidores_artigo`); `categorias {id, nome}`; `causa_identificada {em, por}`; `modelos` com as colunas da tabela, os nomes de serviço, grupo e quem ativou, `usos` e `tarefas {ordem, titulo, fase, grupo_id}`; `congelamentos` com as colunas (com `versao`), quem criou e `servicos {id, nome}`. `atualizado_em` vai e volta como TEXTO, nunca como `Date` (microssegundos).

**Linhas de forma fixa** (normativas; as provas trocam ou tiram a linha inteira):

| Id | Linha |
| --- | --- |
| L1 | `  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then` |
| L2 | `  if not found or v.tipo <> 'problema' or not privado.pode_ver_tarefa(v.id) then` |
| L3 | `  if not privado.pode_ler_interno(v.id) then` |
| L4 | `       and privado.pode_ver_tarefa(i.id);` (incidentes da leitura nova) |
| L5 | `       and privado.pode_ver_tarefa(f.id)), '[]'::jsonb),` e `       and privado.pode_ver_tarefa(c.id)), '[]'::jsonb),` (PTASK e CHG) |
| L6 | `        and privado.pode_ver_tarefa(x.id)), '[]'::jsonb)` (cópia de `contexto_de_problema`) |
| L7 | `  if not v_sensivel then` (texto e serviço da `copia` em `preparar_problema`) |
| L8 | `    if not privado.pode_ver_tarefa(v_i) then` (`resolver_problema`) |
| L9 | `  if not v_sensivel then` (`registrar_problema`, outra migração) |
| L10 | `  if exists (select 1 from public.categorias_registro c where c.id = p_categoria_id and c.sensivel) then` |
| L11 | `  if new.tipo = 'causado_por' and not ((o.tipo = 'incidente' and d.tipo in ('mudanca', 'problema')) or (o.tipo = 'problema' and d.tipo = 'mudanca')) then` |
| L12 | `  if not (v_gestor or v_admin) then` (leitura da configuração) |
| L13 | `  if (select privado.perfil_demo_isolado()) then` (leitura) |
| L14 | `  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then` (escritas de congelamento) |
| L15 | `  if privado.perfil_demo_isolado() then` (escritas) |
| L16 | `  if v.fim < now() then` |
| L17 | `  if v_atual is distinct from p_atualizado_em then` |
| L18 | `  delete from public.servicos_congelamento where congelamento_id = p_id;` (`alterar_congelamento`) |
| L19 | `    if new.categoria_id is null or btrim(new.titulo) = '' or btrim(new.corpo) = '' then` (existente; passa a viver em duas cópias de `conferir_artigo`) |
| L20 | `  if new.grupo_atribuido_id is distinct from old.grupo_atribuido_id and old.grupo_atribuido_id is not null and not (coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) or privado.tem_papel('administrador')) then` |
| L21 | `    if not coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) then` |
| L22 | `    if privado.motivo_incidente_pendente(v_i) = 'sem_permissao' then` (passo da sugestão) |
| L23 | `      if exists (select 1 from public.tarefas t where t.id = new.problema_id and t.sensivel) then` (`conferir_artigo`) |
| L24 | `  if t.sensivel then` (`gerar_erro_conhecido`) |
| L25 | `  if v.versao <> p_versao then` (`alterar_congelamento` e `remover_congelamento`) |
| L26 | `  if p_fim <= now() then` |
| L27 | `  v_uid := privado.exigir_sessao_ativa();` (todas as funções de configuração, cópias inclusive) |
| L28 | `             'resultado', case when privado.pode_ler_interno(m.id) or privado.aprova_a_mudanca(m.id) or privado.tem_papel('administrador') then m.resultado end)` (`aprova_a_mudanca` é da 0026, a verificar; nas duas listas de mudanças) |
| L29 | `        and (p.lote_demo_id is not null or not (select privado.perfil_demo_isolado()))` (cada junção com `perfis` da leitura do problema) |

Não há linha separada de demonstração nas leituras de registro, que `pode_ver_tarefa` já cobre (desvio 2 da 0026).

**Ensaio** `qa/banco/problemas-atendimento.sql` (APB, prefixo `c2800000`), depois do ensaio da 0026 e antes do `configuracao.sql`, só quando a migração 20261230100000 está na pasta.

| Verificação | O que confere |
| --- | --- |
| APB01a, b | solicitante e sessão sem MFA recebem 42501 em `ler_problema_do_atendimento` e `preparar_problema` |
| APB01c, d | PRB sensível que a atendente não vê, e PRB real para o perfil isolado: `null` |
| APB02a | atendente solicitante sem o interno: só as cinco chaves |
| APB02b | atendente do perfil isolado lê PRB do lote: nomes de pessoas reais nulos, com o nome de pessoa do lote presente |
| APB03a | INC oculto fora da leitura, `incidentes_ocultos` 1 e ao menos um visível |
| APB03b | PTASK e CHG ocultas fora, com ao menos uma visível |
| APB03c | `contexto_de_problema` sem o id do oculto e com ao menos um id visível |
| APB03d, e | prévia: oculto igual a inexistente; sensível visível com `copia.titulo` e `copia.descricao` nulos |
| APB03f | participante da CHG sem o interno recebe `resultado` nulo; quem lê o interno recebe o valor |
| APB04a, b | resolução: oculto fora de `pendentes`; pedido pelo id responde `nao_vinculado` |
| APB04c | com lista explícita sem o oculto, o INC oculto recebe a nota de sugestão, o id dele não volta, e o desmarcado que a pessoa resolveria não recebe nada |
| APB04d | lista `'{}'`: PRB resolvido, nenhum INC muda de estado |
| APB05a, b | primeiro INC sensível: sem título, 22023; com título, nada de descrição nem categoria copiada |
| APB05c | categoria sensível recusada |
| APB06a, b, c | PRB causado por CHG aceito; CHG causada por PRB recusado; `incidentes_causados` igual |
| APB07a a d | agente não registra erro conhecido, fecha, cancela nem reabre |
| APB07e, f | coordenador do grupo faz; o dono também |
| APB07g | quem só atende, e coordena outro grupo, não transfere nem transfere e decide no mesmo comando |
| APB07h | administrador atendente que coordena só o grupo novo não transfere e decide no mesmo comando; transfere sozinho, e então quem decide é o coordenador do novo |
| APB08a, b | configuração: agente recebe 42501; administrador lê |
| APB08c | perfil isolado não lê a configuração |
| APB08d a h | perfil isolado, com os papéis `gestor_de_mudancas` e `agente`, recebe 42501 em `criar_congelamento`, `salvar_modelo_mudanca`, `definir_situacao_modelo`, `alterar_congelamento` e `remover_congelamento`; o mesmo gestor com perfil real grava (controle) |
| APB08i a l | sem MFA, 42501 em `ler_configuracao_de_mudancas`, `salvar_modelo_conferido`, `alterar_congelamento` e `remover_congelamento` |
| APB09a, b, c | agente não grava congelamento; administrador altera (os serviços são trocados, não somados) e remove; encerrado, 23514 |
| APB09d, e | versão antiga, 40001, ao alterar e ao remover; fim no passado, 22023 |
| APB10a, b | segundo gravador do modelo recebe 40001; há linha na trilha de modelo e de congelamento, contada antes e depois |
| APB10c, d, e | contagem antes e depois: alterar só as tarefas, alterar só os serviços, remover um congelamento |
| APB11a | INC só de leitura: `pode_vincular` falso; o registro com ele é recusado e nenhum PRB fica |
| APB12a | rascunho gerado, sem categoria, não publica nem por administrador atendente (23514) |
| APB12b | autor grava categoria e textos por `salvar_artigo`; o coordenador publica, vincula e o PRB vai a `erro_conhecido` |
| APB12c, d | autor sem nível 2 recebe 42501 em `salvar_artigo`; o coordenador gera o próprio rascunho com o do outro invisível |
| APB13a, b, c | PRB sensível: gerar recusa (23514); publicar artigo ligado por `salvar_artigo` recusa; PRB não sensível gera e publica (controle) |

| Prova | Sabotagem | Espera |
| --- | --- | --- |
| 190 | L1 sem o papel | APB01a |
| 191 | L2 sem `pode_ver_tarefa` | APB01c |
| 192 | L3 nunca reduz | APB02a |
| 193 | sem L4 | APB03a |
| 194 | sem as duas de L5 e L28 sem a condição | APB03b, APB03f |
| 195 | sem L6 | APB03c |
| 196 | L7 sempre copia | APB03e |
| 197 | L8 nunca oculta | APB04a, APB04b |
| 198 | L9 sempre copia | APB05a, APB05b |
| 199 | L10 nunca recusa | APB05c |
| 200 | L11 aceita origem `mudanca` | APB06b |
| 201 | sem o gatilho do coordenador | APB07a a APB07d, APB07g, APB07h |
| 202 | L12 nunca recusa | APB08a |
| 203 | L13 nunca recusa | APB08c |
| 204 | L14 nunca recusa | APB09a |
| 205 | L15 nunca recusa | APB08d a APB08h |
| 206 | L16 nunca recusa | APB09c |
| 207 | L17 nunca recusa | APB10a |
| 208 | sem os quatro gatilhos de auditoria | APB10b a APB10e |
| 209 | sem L18 | APB09b |
| 270 | L19 nunca recusa, nas duas cópias | APB12a |
| 271 | L21 com `new` no lugar de `old` | APB07h |
| 272 | sem L20 | APB07g |
| 273 | sem o passo da sugestão (L22) | APB04c |
| 274 | sem L23 e L24 | APB13a, APB13b |
| 275 | L26 nunca recusa | APB09e |
| 276 | sem os gatilhos das tabelas filhas | APB10c, APB10d |
| 277 | L25 nunca recusa | APB09d |
| 278 | sem L29 | APB02b |
| 279 | sem MFA: L1 e L27 | APB01b, APB08i a APB08l |

A L19 já existe em `privado.conferir_artigo`: a Prova 270 guarda a premissa do formulário e espera só a APB12a (o revisor rodou o ensaio inteiro com ela neutralizada). Se a implementação mostrar outra verificação caindo junto de uma prova, a lista se ajusta com o motivo nos desvios.

Pela busca em `qa/banco/provar-regressao.sh` (conferida também pelo revisor), nenhuma prova atual sabota `registrar_problema`, `resolver_problema`, `contexto_de_problema`, `conferir_vinculo`, `gerar_erro_conhecido`, `conferir_artigo` nem as RPCs de mudança recriadas (a conferir de novo depois da 0023 e da 0026, cujas migrações não podem passar a recriar as mesmas funções sem acordo). Função `security definer` nova em `privado` com grant à sessão entraria na lista da PRV12d; a do gatilho não recebe grant. No `qa/banco/problemas-e-mudancas.sql`, seis verificações mudam ou dependem de mudança: `PRB07d`, `PRB11b` e `PRB15b` passam a usar um coordenador do grupo; `PRB11c`, `PRB12` e `PRB15c` caem hoje em cascata e têm de voltar a passar. A `PRB10b` é reescrita: a lista implícita da agente traz o `inc2` em `pendentes`, não traz o `inc3` (oculto), e a nota de sugestão no `inc3` continua exigida.

## 7. Telas e rotas

`/problemas/[numero]`, `/problemas/registrar-problema` e `/mudancas/configuracao`, só por `rota()` (`lib/rotas.ts`). O segmento estático `configuracao` vence o dinâmico `[numero]` da 0026 (a conferir no build). A navegação ganha "Configuração de mudanças" para gestor e administrador. Camadas: `lib/dados/problemas.ts` e `mudancas.ts` (esquemas Zod estritos), `lib/casos-de-uso/`, `app/_acoes/`, componentes em `components/problemas/`.

## 8. Regras e divergências do design

1. A 0026 chama a TELA-122 de mudança de estado em lote; o mapa diz "Criar problema a partir de incidentes". Vale o mapa.
2. Título: o quadro de erro pede 10 caracteres; o servidor, 5 (RF-P01). Vale o servidor.
3. Descrição: o quadro diz 4.000; o limite é 20.000. Vale o servidor.
4. O quadro da TELA-116 não desenha categoria; a nota de texto do design pede. Entra o campo.
5. "Como chegamos nela" é texto livre no quadro; o banco guarda o método numa lista. Vale a lista; o raciocínio vai no texto da causa raiz.
6. RF-117 diz que o coordenador resolve; o grafo (spec 0004) deixa o agente. Fica o grafo (PEND-526).
7. O texto da TELA-129 diz que a CHG do modelo ativo "vai direto a agendada"; ela nasce em rascunho e é agendada sem aprovação (RN-252).
8. O design tem um campo "Plano de teste e de reversão" e não desenha descrição, tempo de reversão, fase da tarefa nem a justificativa de reativação. Valem os campos do banco.
9. O estado "sem permissão" cita a gestora pelo nome. A tela não lê quem tem o papel.
10. O design permite desfazer vínculo; não há política de delete.
11. O diálogo da TELA-122 não tem impacto nem urgência, que o servidor exige (decisão 6).
12. A TELA-107 tem abas Aprovações e Histórico. PRB não tem aprovação (a aba não entra); o Histórico fica para depois.
13. Não há quadro da aba "Janelas e regras" nem protótipo HTML das quatro telas (PEND-527).
14. RF-114 leva o PRB a `erro_conhecido` ao publicar o artigo; o servidor faz a transição à parte (spec 0009). A tela faz os dois passos na mesma ação, e a falha do segundo deixa o artigo publicado e o botão "Registrar erro conhecido".
15. A 0026 descreve o vínculo da mudança causadora como "CHG para PRB". Pela decisão 1, a origem é o problema e o destino é a mudança; o texto da 0026 precisa ser corrigido.
16. RN-016 deixa o agente transferir; no PRB, a transferência passa a exigir o coordenador do grupo antigo ou o administrador (decisão do orquestrador, C4).
17. A RN-200 manda copiar a categoria do INC; o RF-PB30 não copia, porque a categoria é de incidente. A pessoa escolhe a categoria de problema.
18. A RN-207 deixa o coordenador escolher a visibilidade; a TELA-107 publica só `interno` até haver tela de conhecimento.

## 9. Segurança

- **Transferência e decisão** do PRB no banco (RF-PB31).
- **Erro conhecido:** PRB sensível não vira artigo (RF-PB33).
- **Autorização** em três portas: página e Server Action (`sessaoDoAtendimento`, `exigirPapel`), RPC com guarda própria e RLS. Administrador não ganha nada de problema.
- **MFA** em toda leitura e escrita nova (`mfa_satisfeito` na guarda ou `exigir_sessao_ativa`). Reautenticação não se aplica: nada concede nem toma conta (RF-D20 da 0021). Ativar modelo é pré-aprovação; pedir código ali é a PEND-528.
- **Ids ocultos** não saem por nenhum caminho (correção do G1 da 0026): leituras novas, `contexto_de_problema` e `resolver_problema`. A única informação sobre o oculto é a contagem (P-521), com a exceção dos ids de CHG em evento e trilha (PEND-533, residual).
- **Sensível**: nada do INC sensível é copiado para o PRB pelo sistema. O que a pessoa digita é responsabilidade dela, com o aviso na tela.
- **Demonstração**: perfil isolado não lê nem grava configuração de mudanças; nomes de fora do lote saem nulos.
- **Entrada**: Zod com lista fechada, número de registro por padrão antes de ir ao banco, `p_ip` não existe em nenhuma RPC nova.
- **Log** só com a lista fechada da SD-080; sem título, descrição nem nome.
- **Risco residual**: a sessão continua podendo editar a análise do PRB direto pela Data API dentro da RLS e das guardas; textos de PRB novos não são anulados pela anonimização (residual da 0009, PEND-529).

## 10. Critérios de aceite

- **Dado** três INC do grupo, um sensível, **quando** a agente cria o problema a partir deles com o sensível em primeiro, **então** nada vem preenchido, e o PRB não tem texto do INC sensível.
- **Dado** um PRB com INC de outro grupo que a pessoa não vê, **quando** abre a TELA-107 ou resolve, **então** não recebe número nem id dele, só a contagem.
- **Dado** um agente comum, **quando** tenta fechar o PRB pela tela ou pela Data API, **então** é recusado; o coordenador fecha.
- **Dado** um PRB, **quando** vinculo a CHG0000398 como causadora, **então** ela aparece em "Mudança que causou o problema", e a CHG não passa a contar o PRB como incidente causado.
- **Dado** um administrador sem papel de atendimento, **quando** abre `/mudancas/configuracao`, **então** vê os modelos e gerencia congelamentos; em qualquer outra rota do atendimento recebe 403.
- **Dado** dois gestores editando o mesmo modelo, **quando** o segundo salva, **então** recebe o conflito e nada é sobrescrito.

## 11. Casos de teste

| Caso | O que confere | Nível | Onde |
| --- | --- | --- | --- |
| CT-PB01 | mensagens e disponibilidade das ações por estado e papel (RF-PB17) | Unitário | `tests/unit/problema-telas.test.ts` |
| CT-PB02 | esquemas estritos das leituras novas e SQLSTATE | Unitário | `tests/unit/problema-dados.test.ts` |
| CT-PB03 | `causado_por` de PRB para CHG no domínio; o inverso recusado (o caso atual de `registros-vinculos.test.ts` que recusa PRB para CHG muda junto) | Unitário | `tests/unit/registros-vinculos.test.ts` |
| CT-PB04 | guardas das páginas antes de `params`; ações com `exigirPapel`; sem `loading.tsx` acima de página que decide 404 | Estático | `tests/unit/problema-telas.test.ts` |
| CT-PB05 | TELA-116: a partir de INC, sensível sem prefill, erros com texto mantido | e2e | `tests/e2e/problemas.e2e.mjs` |
| CT-PB06 | TELA-122: menu, diálogo, sucesso com link; item ausente com problema | e2e | idem |
| CT-PB07 | TELA-107: abas, análise, conflito de versão, vínculos sem ocultos | e2e | idem |
| CT-PB08 | resolver, fechar e cancelar; agente sem os botões do coordenador | e2e | idem |
| CT-PB09 | erro conhecido: gerar, publicar, registrar; o falso recusa publicar sem categoria e gravar categoria sem nível, e o caso exercita as duas | e2e | idem |
| CT-PB13 | erro conhecido: quem não coordena não vê "Publicar"; autor sem nível; rascunho de outro invisível; PRB sensível sem o bloco | e2e | idem |
| CT-PB14 | resolver: desmarcar um de três e desmarcar todos, conferindo o estado dos desmarcados e o campo enviado | Unitário (ação) e e2e | `tests/unit/problema-telas.test.ts`, e2e |
| CT-PB15 | TELA-122 com INC sensível: título vazio e nenhum texto do INC no HTML do diálogo | e2e | idem |
| CT-PB10 | TELA-129 por gestor, administrador, agente (sem permissão) e solicitante (403) | e2e | idem |
| CT-PB11 | modelo e congelamento: criar, editar, conflito, remover | e2e | idem |
| CT-PB12 | axe sem violação, zero violação de CSP, 320 e 360 px | e2e | idem |
| APB01a a APB13c | seção 6 | Banco | `qa/banco/problemas-atendimento.sql` |

**O Supabase falso ganha** (`tests/e2e/problemas-falso.mjs`, sobre o `atendimento-falso.mjs` da 0023): PRB em cada estado, INC visíveis, oculto e sensível, as RPCs novas e as existentes com os formatos dos esquemas, um administrador sem papel de atendimento, modelos e congelamentos.

## 12. Documentação e release

README (telas novas e contagem do ensaio), CHANGELOG, `package.json`, `AGENTS.md` (armadilhas, comandos), `docs/manutencao.md`. Sem variável de ambiente nova. Textos **propostos** para pastas que só mudam a pedido:

- `docs/03-regras-de-negocio/regras-gerais.md`, RN-020: "`causado_por`: incidente causado por mudança ou problema; problema causado por mudança."
- `docs/11-design` (mapa e telas do atendimento): campo de categoria na TELA-116; impacto e urgência no diálogo da TELA-122; três planos e a aba "Janelas e regras" na TELA-129.

## 13. Evidências

Medido em 2026-12-22, no ramo com a base `1e0d78d` (PostgreSQL 16 local e Supabase falso; nada num projeto real):

- `npm run teste:entrega`: lint e tipos limpos, 2320 testes unitários com a cobertura do domínio em 100%, ensaio com 3113 de 3113 (e a bateria, 479 de 479).
- `PROVAS=` 190 a 209, 270 a 279, 11, 12 e 299: todas pegam o ataque, com os nomes esperados (ajustados ao que o ensaio mediu). A regressão completa não foi rodada neste ramo.
- e2e: `E2E_SO_PROBLEMAS=1` com 265 verificações, `E2E_SO_ATENDIMENTO=1` com 726 e `E2E_SO_MUDANCAS=1` com 453, `E2E_SO_CONHECIMENTO=1` com 524 e `E2E_SO_APROVACOES=1` com 236, sem falha. O e2e completo não foi rodado.
- Cobertura do e2e, completada depois do merge: CT-PB05 (INC restrito na TELA-116 e texto mantido no erro), CT-PB06 (item ausente com problema ligado), CT-PB07 (ocultos e conflito de versão), CT-PB08 (fechar e cancelar), CT-PB09 (as duas recusas do falso), CT-PB10 (administrador sem atendimento) e CT-PB11 (conflito e remover). Fica sem e2e a criação de um modelo novo (CT-PB11 edita um existente). O CT-PB14 unitário está em `tests/unit/problemas.test.ts` e nas ações.
- `PROVAS=` 1, 2, 5, 10, 13, 69, 73, 76, 77, 119, 124, 170, 171, 174, 181, 194, 232 e 297, e depois 3, 4, 6, 7, 8 e 9: todas com os nomes esperados. Ao todo, 56 provas distintas das 271.
- Depois do merge da main em `3e78a7f` (0.30.1): `npm run teste:entrega` com 2354 unitários e o ensaio com 3168 de 3168; e2e de problemas com 295 verificações e de atendimento com 773, 0 falhas. Nenhuma migração da main recria função recopiada aqui. Regressão com `PROVAS_DESDE=1e0d78d`, que escolheu todas: 286 de 286 provas passaram em 12786 s, 2 em paralelo.

## 14. Decisões

Tomadas em 2026-12-22 pelo orquestrador, como delegado do PO. As sete seguem a recomendação da proposta.

1. **Sentido do vínculo da mudança causadora:** origem = problema, destino = mudança. A 0026 escreveu o contrário e precisa ser corrigida (divergência 15).
2. **"Só o coordenador":** conferido também no banco (RF-PB31).
3. **Erro conhecido sem as telas de conhecimento:** gerado, completado e publicado pela TELA-107 (RF-PB20).
4. **Administrador na TELA-129:** lê os modelos e gerencia os congelamentos; criar e ativar modelo continua do gestor.
5. **Aba "Janelas e regras":** lista e diálogo com os componentes existentes, com a pendência de design (PEND-527).
6. **Diálogo da TELA-122:** impacto e urgência em campos, preenchidos com os do incidente.
7. **Visão de mês:** fora desta spec (PEND-406 continua aberta).

### Correções de servidor que entram nesta spec

| Achado (seção 2) | Correção | Verificação | Prova |
| --- | --- | --- | --- |
| 1 e 2, ids de incidentes ocultos no contexto e na resolução | RF-PB29 | APB03c, APB04a, APB04b | 195, 197 |
| 3, texto sensível copiado para problema não sensível | RF-PB30 | APB05a a APB05c, APB03e | 196, 198, 199 |
| 4, "só o coordenador" fora do banco | RF-PB31 | APB07a a APB07h | 201, 271, 272 |
| 5, modelos e congelamentos sem trilha | RF-PB32 | APB10b a APB10e | 208, 276 |
| 6, perfil de demonstração gravando configuração | RF-PB32 | APB08d a APB08h | 205 |
| 7, sem alterar nem remover congelamento | RF-PB32 | APB09a a APB09e | 204, 206, 209, 275, 277 |
| 10, rascunho de erro conhecido sem categoria | RF-PB20 (formulário; sem mudança no servidor) | APB12a, APB12b e CT-PB09 | 270 |

## 15. Estimativa

| Parte | Dias |
| --- | --- |
| Leituras novas e correções (migrações 100000 a 100200) | 0,75 |
| TELA-116 | 0,75 |
| TELA-107, com erro conhecido e vínculos | 1,75 |
| TELA-122 (menu do incidente) | 0,25 |
| `causado_por` e gatilho do coordenador | 0,5 |
| TELA-129 (servidor e tela) | 1,25 |
| Ensaio, provas, falso, e2e e documentação | 0,75 |
| Emenda do G1 (seção 16) | 0,75 |
| **Total** | **6,75** |

A 0026 previa 4,25 d para a 0027. A diferença vem das correções dos achados da seção 2 (auditoria, perfil isolado, coordenador, ids ocultos) e da escrita de congelamento, e do formulário do erro conhecido.

## Aprovação

| Papel | Situação |
| --- | --- |
| PO (decisões 1 a 7) | decidido em 2026-12-22 pelo orquestrador, como delegado |
| Arquitetura e segurança (G1) | aprovada com condições em 2026-12-22 (commit `4f3392b` do revisor); C1, C2 e C4 conferidas na seção 7 do parecer (commit `8df14ba` do revisor): condições cumpridas |
| Revisor humano (D-008) | pendente |

## Desvios na implementação

Registrados antes do código, a partir da conferência da emenda (seção 7 do parecer). Valem sobre o texto acima onde divergem.

1. **L25** vira `  if v.versao is distinct from p_versao then`: com `<>`, um `p_versao` nulo, que a Data API aceita, pularia a conferência de concorrência. `alterar_congelamento` soma 1 a `versao`.
2. Na cópia de `resolver_problema`, a sugestão sai **só** do primeiro passo; o laço da lista não chama mais `privado.sugerir_resolucao_incidente`. A APB04c conta **uma** nota no INC que a pessoa não resolve, inclusive no visível e marcado.
3. O grupo do diálogo do RF-PB10 vem de `preparar_problema.copia`, que ganha a chave `grupo_id`: o `grupo_atribuido_id` do primeiro incidente visível, só para quem lê o interno dele (como impacto e urgência), e nulo nos demais casos. A pessoa pode trocar o grupo; quem decide se ela registra nele é a política `tarefas_insert`.
4. A **Prova 279** troca a L27 por `  v_uid := auth.uid();`, sem apagar a linha. A cópia de `definir_situacao_modelo` passa de `perform privado.exigir_sessao_ativa();` para a forma fixa (ela já declara `v_uid`), como as demais funções de configuração.

Encontrados na implementação:

5. A linha L7 tem 6 espaços de recuo na migração, não os 2 da tabela da seção 6; as Provas usam o texto exato da migração.
6. O editor de nota do PRB grava só nota privada (`somentePrivada`): o problema não tem solicitante para a resposta pública.
7. O diálogo da TELA-122 oferece só título, serviço, grupo, impacto e urgência; os demais campos ficam na TELA-116.
8. O link "Registrar problema" da revisão da mudança revertida abre em outra aba.
9. "Gerar rascunho de erro conhecido" aparece para quem atende quando não há rascunho próprio editável nem artigo publicado.
10. A entrada "Configuração de mudanças" da moldura é só do gestor de mudanças e do administrador; quem atende chega pelo endereço e lê o aviso do RF-PB23.

11. O gatilho do coordenador chama-se `trg_tarefas_a_decisao_problema`, para rodar antes das guardas de dados (ordem alfabética): quem não pode decidir recebe 42501 sem saber o que falta no problema.
12. APB03b prova a PTASK oculta com quem lê o problema só pela própria PTASK: quem o lê pelo grupo vê todas (RN-366).
13. A lista de serviços da configuração traz os ativos (`servicos` não tem lote de demonstração).
14. A Prova 197 derruba também a PRB10b; a 204, a MUD24; a 273, a PRB10b.

## Premissas e pendências propostas

| Id | Texto |
| --- | --- |
| P-520 | A 0023 e a 0026 entram antes, com o contrato citado no cabeçalho. |
| P-521 | A contagem de incidentes ocultos pode ser mostrada a quem lê o interno do PRB. |
| P-522 | O administrador da TELA-129 não precisa de nomes de quem atende nem de dados de fila. |
| P-523 | Congelamento alterado ou removido não recalcula mudança já agendada; vale na próxima conferência de janela. |
| P-524 | A data e o autor da causa identificada saem da trilha da transição do estado. |
| PEND-520 | TELA-122 em lote, depois da seleção na fila (RN-714). |
| PEND-521 | Painel de contorno no incidente (RN-206). |
| PEND-522 | Aba Histórico do PRB, como `ler_historico_de_mudanca`. |
| PEND-523 | Prazo de PTASK (RF-115). |
| PEND-524 | Sintomas, fatores contribuintes e evidências (RF-113). |
| PEND-525 | `gerar_erro_conhecido` cria rascunho repetido, e o rascunho sem categoria não é visto por quem coordena (a tela deixa gerar outro). |
| PEND-526 | RF-117 contra o grafo: quem resolve. |
| PEND-527 | Quadro da aba "Janelas e regras" e protótipos HTML das TELA-107, 116, 122 e 129. |
| PEND-528 | Reautenticação para ativar modelo (pré-aprovação). |
| PEND-529 | Anonimização não limpa os textos novos do PRB. |
| PEND-530 | `descricao`, serviço e grupo do modelo não podem ser esvaziados (`coalesce` em `salvar_modelo_mudanca`). |
| PEND-531 | `privado.incidentes_do_problema` devolve ids ocultos a quem a chamar; a configuração versionada só expõe `public` e `graphql_public` (conferido no G1; no projeto, a verificar). |
| PEND-532 | Administrador que atende e coordena outro grupo pode transferir o PRB e, em outro comando, decidir como coordenador do novo (aceito pela decisão da C4: o administrador transfere). |
| PEND-533 | Quem lê o interno do PRB e não vê a CHG recebe o id dela em `eventos_atividade.dados` e na trilha projetada da 0026. |
| PEND-534 | PRB marcado como sensível DEPOIS de publicado o artigo não despublica. Hoje não há RPC que marque um registro já criado; a futura função de marcar sensível (RN-030) precisa tratar o artigo de erro conhecido já publicado. O rascunho ligado a PRB sensível por `salvar_artigo` é lido por quem lê os bastidores e não se publica. |

## Rastreabilidade proposta

| RF local | RF do produto | Cobertura planejada |
| --- | --- | --- |
| RF-PB04 a RF-PB08b | RF-110 | total |
| RF-PB09, RF-PB10 | RF-090 | parcial (sem o lote) |
| RF-PB12, RF-PB17 | RF-111, RF-113 | RF-111 total; RF-113 parcial (sem sintomas, fatores e evidências) |
| RF-PB15 | RF-112 | parcial (sem prioridade na lista; desfazer vínculo não existe) |
| RF-PB18 | RF-117 | total, com a divergência 6 |
| RF-PB19 | RF-116 | parcial (faixa na tela; a notificação é do servidor, a verificar) |
| RF-PB20 | RF-114 | parcial (sem editor) |
| RF-PB14 | RF-115 | parcial (sem prazo) |
| RF-PB15, RF-PB21 | RF-116 | total para os vínculos; a criação da mudança é da 0026 |
| RF-PB24, RF-PB25 | RF-132 | total |
| RF-PB26 | RF-139 | parcial (sem exceção nem calendário) |

## 16. Emenda do G1 (`docs/09-seguranca/revisao-spec-0027.md`)

Emenda de 2026-12-22, antes do primeiro commit de código, para cumprir C1 a C9. Cada achado, o que mudou e onde:

| Achado | Condição | Como ficou | Onde |
| --- | --- | --- | --- |
| G0027-01 (alta) | C1 | Corrigido. Lista sempre enviada num campo único; vazia é `'{}'`, nunca ausente; teto de 50 com aviso dos demais. | RF-PB18; APB04d; CT-PB14 |
| G0027-02 (alta) | C2 | Corrigido. Gerar e publicar recusam PRB sensível no banco; a tela esconde o bloco e diz o motivo; controle com PRB não sensível. | RF-PB20, RF-PB33; APB13a a c; Prova 274 |
| G0027-03 (média) | C3 | Corrigido. A sugestão percorre todos os vinculados, com ou sem lista, sem devolver o oculto; PRB10b reescrita. | RF-PB29; APB04c; Prova 273; seção 6 |
| G0027-04 (média) | C4 | Corrigido, com a decisão do orquestrador: transferir exige coordenar o grupo antigo ou ser administrador; decidir exige coordenar o grupo antigo, também no comando único; seis verificações listadas. | RF-PB31; APB07g, h; Provas 201, 271, 272 |
| G0027-05 (média) | C5 | Corrigido. Botão de publicar só com as condições do banco; sem "ou administrador"; lista de categorias na leitura; visibilidade `interno`; campos reenviados; rascunho escolhido por regra; corpo editado é mantido; os três becos saem por "Gerar meu rascunho". | RF-PB20, RF-PB27; APB12c, d; CT-PB13 |
| G0027-06 (média) | C6 | Corrigido. O diálogo usa só `preparar_problema.copia`; mensagem própria para a falta de título. | RF-PB06, RF-PB10; CT-PB15 |
| G0027-07 (média) | C7 | Corrigido. Trilha nas duas tabelas filhas, com o pai nas imagens; contagem antes e depois. | RF-PB32; APB10b a e; Provas 208, 276 |
| G0027-09 (média) | C7 | Corrigido. Coluna `versao` no congelamento, 40001 ao alterar e remover; fim no passado recusado (22023), distinto de encerrado (23514). P-523 confirmada na leitura de 20261209100100: o congelamento só é conferido ao entrar em `aguardando_aprovacao` ou `agendada`, e a CHG já agendada não é reconferida. | RF-PB32; APB09d, e; Provas 275, 277 |
| G0027-08 (média) | C8 | Corrigido. MFA em linha fixa e verificação em toda função nova; fixture isolada com `gestor_de_mudancas` e controle com perfil real; APB03c com id visível; Prova 190 separada (papel) da 279 (MFA). | L1, L27; APB03c, APB08d a l; Provas 190, 279 |
| G0027-10 (média) | C8 | Corrigido. `resultado` só para quem passa na política de `mudancas` da 0026. | RF-PB27; L28; APB03f; Prova 194 |
| G0027-14 (média) | C8 | Corrigido. Nome de pessoa fora do lote sai nulo para o perfil isolado, em linha fixa. | RF-PB27; L29; APB02b; Prova 278 |
| G0027-11 (baixa) | C9 | Contagem definida (corrigido). Ids de CHG em evento e trilha: **risco residual aceito pelo orquestrador** (PEND-533). Motivo: só o id numérico, sem número, título nem estado, a quem já lê o interno do PRB; fechar exigiria recriar o gatilho de eventos e a trilha da 0026. | RF-PB11; PEND-533 |
| G0027-12 (baixa) | C9 | Corrigido: divergência da RN-200, mensagem por causa no `23514`, `atualizado_em` como texto, `?mudanca=` invisível igual a inexistente, teste de vínculos muda junto. | divergência 17; RF-PB08, RF-PB08b; seção 6; CT-PB03 |
| G0027-13 (baixa) | C9 | Corrigido: o falso recusa as duas, e o CT-PB09 as exercita. | seção 11 |

PEND-532, PEND-533 e PEND-534 foram aceitas como residuais depois da conferência da emenda. Pendências do revisor na faixa desta spec: a da transferência vira PEND-532 (o que sobra depois da decisão), a dos ids de CHG é a PEND-533 e a do rascunho se junta à PEND-525. A PEND-534 é nova, desta emenda.

**Texto proposto para a RN-200** (`docs/03-regras-de-negocio/problemas.md`, só a pedido): "O problema criado a partir de incidentes copia título, descrição e serviço do primeiro, salvo se ele for restrito; a categoria é escolhida entre as de problema."

A estimativa passa de 6,0 para 6,75 dias (transporte e sugestão, sensível, transferência, fluxo do erro conhecido, concorrência e trilha, mais as verificações e provas).
