# Revisão de segurança e arquitetura: portão G1 da spec 0027

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001). Objeto: `specs/0027-problemas-no-atendimento.md` no commit `f80b84d` (branch `worktree-agent-ab4fc48418f565fc2`), portão de aprovação da spec (R3), antes de qualquer código. Dependências lidas das cópias de trabalho em que estão sendo escritas, sem commit fixado: `specs/0023-console-do-atendimento.md`, `specs/0026-problemas-e-mudancas-no-atendimento.md` e o parecer `docs/09-seguranca/revisao-spec-0026.md`; também a spec 0009. As decisões 1 a 7 da seção 14 foram tomadas como dadas; nenhuma é reaberta.

Nenhum comando foi rodado contra Supabase ou Vercel reais. A leitura foi contra `supabase/migrations/`, `lib/`, `app/`, `qa/banco/` e `docs/`. Cinco hipóteses foram rodadas num Postgres 16 local com as migrações deste ramo (seção 4).

## 1. Resumo

**Veredito: aprovada com condições.** O desenho está certo no essencial: as leituras novas filtram linha a linha com `privado.pode_ver_tarefa`, o sentido do vínculo `causado_por` não mexe nos consumidores que filtram origem `incidente`, "só o coordenador" passa a valer no banco, e a spec fecha a PEND-404 e a PEND-409. Há dois furos altos que a emenda precisa fechar antes do código: o diálogo de resolução, ligado à Server Action como ela existe hoje, resolve incidentes que a pessoa desmarcou (G0027-01), e a tela nova leva o texto de um PRB sensível a um artigo que todo atendente lê (G0027-02). Os demais são regras ambíguas ou incompletas que, ao pé da letra, falham no banco, e lacunas de verificação.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 2 |
| Média | 9 |
| Baixa | 3 |

O que foi conferido e está correto:

- Nenhuma prova atual de `qa/banco/provar-regressao.sh` sabota `gerar_erro_conhecido`, `conferir_artigo`, `salvar_modelo_mudanca` ou `criar_congelamento`.
- A ressalva do autor sobre a Prova 270 está resolvida: com a condição da linha L19 trocada por `false` numa cópia das migrações, o ensaio inteiro passou (2714 de 2714). Nenhuma verificação do `conhecimento.sql` cai junto, e sem L19 o administrador publica o rascunho sem categoria. A Prova 270 deve esperar só a APB12a.
- `supabase/config.jsonc` expõe só `public` e `graphql_public`: `privado.incidentes_do_problema` não sai pela Data API na configuração versionada (PEND-531; no projeto, a verificar).
- A política `tarefas_update_integracao` só alcança incidente: a integração não muda estado de PRB.
- A spec no commit citado não tem travessão.

## 2. Achados

| ID | Sev. | Onde | Descrição e cenário | Evidência | Correção |
| --- | --- | --- | --- | --- | --- |
| G0027-01 | alta | RF-PB18; `app/_acoes/executar.ts`, `camposDe`; `lib/dominio/problemas/entradas.ts` | **Desmarcar não impede a resolução.** O diálogo tem uma caixa de seleção por INC. `camposDe` faz `campos[nome] = valor` a cada entrada, então caixas com o mesmo nome deixam só a ÚLTIMA. Com todas desmarcadas, o campo não vai, e o esquema diz "Ausente: todos os vinculados (RN-215)": o PRB resolve todos os incidentes, inclusive os desmarcados, grava nota pública e muda o estado deles. A lista também é limitada a 50, e a spec pagina os incidentes. | Leitura de `executar.ts` e de `EsquemaResolverProblema`; `resolver_problema` itera `coalesce(p_incidentes, v_vinculados)` | A spec fixa o transporte: a tela manda SEMPRE a lista, num campo único (ou lido por `getAll`), e a lista vazia chega ao banco como `'{}'` (nenhum), nunca como ausente. Dizer o que acontece com mais de 50 incidentes abertos (teto, lotes ou recusa). Casos: desmarcar um de três, desmarcar todos, no unitário da ação e no e2e, conferindo o estado dos desmarcados. |
| G0027-02 | alta | RF-PB20 passo 1; spec 0010, `gerar_erro_conhecido` | **Texto de PRB sensível vira artigo aberto a todo atendente.** `gerar_erro_conhecido` copia título, descrição, causa e contorno sem olhar `sensivel`, e artigo publicado é lido por qualquer atendente (`privado.pode_ler_artigo_interno`). A spec põe isso num botão da TELA-107 e completa a publicação. Um PRB sensível pode existir: a política `tarefas_insert` deixa o atendente gravar `sensivel` com `grupo_restrito_id` de um grupo seu, num grupo em que atende o tipo. O caminho já existia por RPC; a spec o torna o fluxo normal. | 20261210100200: o `select` de `gerar_erro_conhecido` não lê `sensivel`; 20261205120900, política `tarefas_insert`; E1 | Cópia de `gerar_erro_conhecido` que recusa PRB sensível (`23514`), e recusa igual ao publicar artigo de erro conhecido ligado a PRB sensível (o `salvar_artigo` também liga). A TELA-107 esconde o bloco e diz o motivo. Verificações das duas recusas, com o PRB não sensível como controle, e uma prova. |
| G0027-03 | média | RF-PB18, RF-PB29, L8 | **A sugestão de resolução deixa de existir.** A spec diz que o INC oculto "não aparece na lista implícita (a sugestão continua)". Mas a tela manda lista explícita, só com os visíveis: o oculto nunca é iterado, e `sugerir_resolucao_incidente` só roda para quem está na iteração. Na RN-215, o responsável pelo INC que a pessoa não pode resolver recebe a sugestão. A verificação `PRB10b` espera em `pendentes` o `inc3`, de um grupo que a agente da fixture não vê (pela leitura de `pode_ver_tarefa`): com o filtro, ela passa a falhar, e a spec não a cita. | Leitura de `resolver_problema` e de `qa/banco/problemas-e-mudancas.sql`, PRB10b | A cópia percorre os vinculados abertos e chama a sugestão para todo INC que a pessoa não pode resolver, esteja ou não em `p_incidentes`, sem devolver o id do oculto. O desmarcado que ela poderia resolver não recebe nada. Verificação da nota de sugestão no INC oculto com lista explícita, prova que a tira, e a PRB10b reescrita. |
| G0027-04 | média | RF-PB31, decisão 2 | **O gatilho do coordenador está sem as linhas que decidem.** (a) `authenticated` tem grant de update em `estado` e `grupo_atribuido_id`, e um comando só muda os dois: conferir o grupo novo deixa quem coordena outro grupo puxar o PRB e fechá-lo. A conferência precisa ser sobre `old.grupo_atribuido_id`, e grupo nulo recusa. (b) Mesmo com o grupo antigo, quem atende o PRB e coordena outro grupo pode transferir num comando e fechar no seguinte. (c) Não há linha de forma fixa nem verificação para a troca de grupo. (d) Seis verificações existentes caem com o gatilho: três precisam passar a usar um coordenador (`PRB07d`, `PRB11b`, `PRB15b`) e três caem em cascata (`PRB11c`, `PRB12`, `PRB15c`). | E2 e E3 | Fixar na spec: `old.grupo_atribuido_id`, `if not coalesce(privado.coordena_grupo(...), false)`, linha de forma fixa; verificação "muda grupo e estado num comando" e prova que troca `old` por `new`. Registrar (b) como residual ou recusar, na transição protegida, a troca de grupo recente. Listar `PRB07d`, `PRB11b` e `PRB15b` para passarem a usar um coordenador, e conferir que `PRB11c`, `PRB12` e `PRB15c` voltam a passar. |
| G0027-05 | média | RF-PB20, RF-PB27, divergência 14 | **O erro conhecido trava no meio.** (a) Passo 3 aceita "o administrador que também seja atendente", mas ele não passa no RF-PB31 se não coordena o grupo: publica, vincula e recebe `42501` na transição, e a publicação não se desfaz. (b) Passo 2: quem grava categoria precisa de nível 2 no grupo dela; o autor sem esse nível recebe `42501`. (c) Rascunho sem categoria não é lido por outro atendente, nem pelo coordenador: ele vê `tem_rascunho_oculto`, o botão de gerar some, e não há saída pela tela. (d) O contrato não traz as categorias que a pessoa pode escolher, nem a visibilidade do rascunho (a RN-207 diz que o coordenador a escolhe; a tela publicaria a que estiver gravada). (e) `salvar_artigo` regrava `erro_conhecido` e `problema_id` com o que o formulário mandar: a spec não os lista. (f) "Corpo remontado" apaga edição feita à mão. (g) Com rascunhos repetidos (PEND-525), não se diz qual a tela usa. | E4; `salvar_artigo`, `publicar_artigo`, `le_bastidores_artigo` | O passo 3 confere tudo antes de publicar, na mesma condição do banco: coordenador do grupo do PRB E pode publicar. Tirar o "ou administrador" (ou dizer que ele só publica). Definir: a origem da lista de categorias; a visibilidade mostrada ou fixada em `interno`; `p_erro_conhecido => true` e `p_problema_id` sempre reenviados; o que fazer quando o autor não tem nível 2 (mensagem com quem pode agir); qual rascunho entre vários; e a regra do corpo. Casos para (a), (b) e (c). |
| G0027-06 | média | RF-PB06, RF-PB10, RF-PB30 | **A TELA-122 não diz o que faz com INC sensível.** O diálogo abre na página do incidente, que tem o título na mão, e lista "título" entre os campos. Se vier preenchido, o texto do INC sensível vai digitado pelo sistema para um PRB não sensível, e o servidor aceita (ele só recusa a falta do título). Também falta mensagem de domínio para o `22023` de primeiro INC sensível sem título. | Leitura da spec e de `EsquemaRegistrarProblema` (título só obrigatório sem incidentes) | O diálogo usa só `preparar_problema.copia`: com o INC sensível, título vazio e a faixa do RF-PB06. Mensagem própria para a recusa. Caso no e2e que confere o campo vazio e a ausência do texto do INC no HTML do diálogo. |
| G0027-07 | média | RF-PB32, achado 5 da seção 2, APB10b, Prova 208 | **A trilha da configuração fica furada.** `privado.registrar_auditoria` descarta o update em que só muda `atualizado_em`: alterar só as tarefas de um modelo não deixa rastro, e `tarefas_modelo_mudanca` não ganha gatilho. O mesmo com `servicos_congelamento`: trocar só os serviços de um congelamento (o que decide quem fica bloqueado) não aparece. A APB10b ("há linha na trilha") passa só com a linha do insert. | E5; 20261208100100 | Trilha para as duas tabelas filhas (a chave composta grava `registro_id = '?'`: dizer como se identifica o pai) ou registro explícito na RPC, com a lista de tarefas e de serviços antes e depois. Verificações, cada uma com contagem antes e depois: alterar só as tarefas, só os serviços, e remover um congelamento. |
| G0027-08 | média | RF-PB32, seção 9, L12 a L15, ensaio APB, Provas 190 a 205 | **Controles sem linha e sem verificação.** A seção 9 promete MFA em toda leitura e escrita nova (`mfa_satisfeito` na guarda ou `exigir_sessao_ativa`), mas nas funções de configuração nenhuma linha de forma fixa o exige (L12 e L14 só olham papel, e `tem_papel` não olha MFA), e o ensaio só testa sessão sem MFA em `ler_problema_do_atendimento` (APB01b). No perfil isolado, `papeis_atuais` tira `administrador`: se a fixture não tiver `gestor_de_mudancas`, o `42501` da APB08c a h vem do papel e as Provas 203 e 205 não provam nada. A APB03c não exige incidente visível. A Prova 190 tira papel e MFA juntos. | 20261205120500, `papeis_atuais` | Guarda das funções novas de configuração começando por `privado.exigir_sessao_ativa()` (ou a linha com `mfa_satisfeito`), em forma fixa; verificação sem MFA para cada função nova (preparar, ler configuração, salvar, alterar, remover) e prova própria. Fixture isolada com `gestor_de_mudancas` e `agente`, e controle positivo com o perfil real. APB03c com ao menos um id visível. Separar a Prova 190. |
| G0027-09 | média | RF-PB26, `alterar_congelamento`, L16 | **Congelamento sem concorrência e com saída para o passado.** Dois administradores editam a mesma janela e o segundo apaga o que o primeiro fez, serviços incluídos (o modelo tem `40001`, o congelamento não). `alterar` pode gravar `p_fim` no passado: a janela vigente vira "encerrada", que ninguém mais altera nem remove. Remover uma janela vigente libera o que a exceção da RN-264 só o gestor concede, CHG a CHG; é o previsto (RN-263), e por isso a trilha do G0027-07 é condição. | L16 só olha o `v.fim` antigo | Conferência por valor esperado em `alterar` e `remover` (`40001`), recusa de `p_fim <= now()` e de fim antes do início com mensagem própria, distinta de "encerrado". Verificações e prova. Confirmar na P-523 que a CHG normal já agendada não é reconferida contra congelamento novo. |
| G0027-10 | média | RF-PB15, RF-PB27 (`mudancas_causadoras`, `mudancas_que_resolvem`) | **A leitura nova devolve o `resultado` da mudança a quem só vê a CHG.** `resultado` é coluna de `public.mudancas`, que a 0026 (RF-MU38) restringe a quem lê o interno, ao aprovador e ao administrador. Uma função `security definer` com o filtro `pode_ver_tarefa` contorna essa política. | Spec 0026, C4 do parecer; contrato da seção 6 | `resultado` nulo quando a pessoa não passa na política de `mudancas` da 0026 (ou `ler_problema` lê `mudancas` por função invoker). Verificação com participante da CHG sem o interno. |
| G0027-11 | baixa | Seção 9, "Ids ocultos não saem por nenhum caminho"; RF-PB11 | O vínculo de origem PRB grava o evento no PRB com `dados.destino_id`: quem lê o interno do PRB e não vê a CHG recebe o id dela pela Data API (`eventos_atividade`), e a trilha projetada da 0026 devolve `origem_id` e `destino_id` crus. "N incidentes, sendo M abertos" não diz se conta os ocultos. | 20261205150000, `registrar_evento_vinculo` | Escrever o residual (ids de CHG em evento e trilha) ou fechá-lo; dizer que a contagem do cabeçalho é a dos visíveis mais `incidentes_ocultos`, e o que M conta. |
| G0027-12 | baixa | RF-PB08b, RF-PB30, contrato | (a) A RN-200 manda copiar a categoria do INC; o RF-PB30 nunca copia, e a seção 8 não lista a divergência. (b) `lib/dados/problemas.ts` traduz todo `23514` de `registrar_problema` como "incidente já vinculado", inclusive mistura de lote. (c) `p_atualizado_em` tem microssegundos: precisa ir e voltar como texto, nunca como `Date`. (d) `?mudanca=` não diz o que acontece com número que a pessoa não vê: deve dar o mesmo que inexistente, antes de registrar. (e) `tests/unit/registros-vinculos.test.ts` hoje exige recusar PRB para CHG e muda junto. | Leitura | Divergência e texto proposto para a RN-200; mensagem por causa; tipo do parâmetro no contrato; regra do `?mudanca=`. |
| G0027-13 | baixa | CT-PB09, falso do e2e | A premissa do formulário (publicar sem categoria é recusado) só é provada no banco. Se o falso não recusar, o CT-PB09 passa no vazio. | Seção 11 | O falso recusa a publicação sem categoria e a gravação de categoria sem nível, e o CT-PB09 exercita as duas. |
| G0027-14 | média | Seção 9, RF-PB27, RF-PB28; contrato da seção 6 | **"Nomes de fora do lote saem nulos" não tem como ser implementado nem provado.** As funções novas são `security definer` e leem `perfis` como dono (quem abriu o INC, responsável, autor da causa identificada), o que ignora a restritiva `perfis_demo_isolado`. A frase da seção 9 não tem linha de forma fixa, verificação nem prova: o perfil de demonstração isolado pode receber o nome de uma pessoa real (o mesmo padrão do G0025-01 e do G0026-03). | Leitura do contrato e das tabelas L1 a L19, APB e de provas | Dizer quais chaves levam nome, a condição (`perfil_demo_isolado()` e autor fora do lote sai nulo) em linha de forma fixa, a verificação com perfil isolado, com o nome do lote como controle, e uma prova. |

## 3. Respostas aos pontos pedidos

1. **Autorização.** Papel e sessão estão bem postos nas leituras (L1). "Coordenador no banco" precisa do grupo antigo (G0027-04). Nas funções de configuração, a MFA está prometida, sem linha de forma fixa, verificação nem prova (G0027-08). Lote de demonstração: a spec recusa o perfil isolado nas escritas de configuração; a fixture precisa do papel certo (G0027-08). No lado do problema, falta provar os nomes (G0027-14); o isolamento das linhas vem de `pode_ver_tarefa`, e o artigo gerado recebe o lote pelo gatilho `carimbar_lote_demo`.
2. **Sensibilidade.** A recusa da cópia no registro está certa. Sobram o diálogo (G0027-06) e, mais grave, o artigo (G0027-02). Categoria sensível não marca a tarefa como sensível fora do catálogo: a recusa da L10 é o que há.
3. **Ids ocultos.** Contexto e resolução ficam filtrados; faltam a sugestão (G0027-03), o resultado da CHG (G0027-10) e os ids em evento (G0027-11).
4. **Vínculo nos dois sentidos.** `causado_por` de PRB para CHG não conta o PRB como incidente causado; a APB06c cobre. Os textos da 0026 (CHG para PRB) precisam mudar, como a divergência 15 diz.
5. **Erro conhecido.** A premissa "publicar exige categoria" é verdadeira (E4). O fluxo da tela tem os furos do G0027-05.
6. **Congelamentos.** Escrita com papel certo; faltam concorrência, o fim no passado e a trilha dos serviços (G0027-07, G0027-09).
7. **Concorrência.** Modelo tem conferência por `atualizado_em`; congelamento não tem. Os três comandos do erro conhecido não têm transação (G0027-05).
8. **R10.** As cópias mantêm assinatura e forma. O gatilho do RF-PB31 recusa, para o código anterior, o que a tela anterior não oferece a quem não coordena. `causado_por` é aceitação nova.
9. **Provas no vazio.** A Prova 270 está boa (seção 1). APB08c a h, APB03c e APB10b podem passar no vazio (G0027-07, G0027-08).
10. **Casos que faltam.** Os dos achados acima: caixas desmarcadas, sugestão no oculto, grupo e estado no mesmo comando, PRB sensível no erro conhecido, TELA-122 sensível, MFA na configuração, trilha das tabelas filhas, concorrência de congelamento.

## 4. Evidências

Postgres 16 local, montado por `qa/banco/rodar.sh --manter` com as migrações deste ramo; os comandos abaixo rodaram depois do ensaio, sobre as fixtures dele.

**E1. Artigo de PRB sensível.** Um PRB com `sensivel` verdadeiro (inserido como dono, na fixture do experimento) teve o artigo gerado e publicado; um atendente de outro grupo, que não vê o PRB, leu o artigo com a descrição dele no corpo (`corpo like '%DADO SENSIVEL%'` verdadeiro). A L19 foi neutralizada só para dispensar a categoria no experimento: com categoria, o fluxo normal publica o mesmo texto.

**E2. Grupo e estado num comando.** Um agente sem coordenação no grupo do PRB, coordenador de outro, rodou um `update public.tarefas set grupo_atribuido_id = <outro>, estado = 'cancelado', ...` pela sessão, e o comando foi aceito (o gatilho da spec ainda não existe; o ponto é que os dois mudam juntos).

**E3. Gatilho do RF-PB31 simulado** numa cópia das migrações (conferindo `old.grupo_atribuido_id`): falham `PRB07d`, `PRB11b`, `PRB11c`, `PRB12`, `PRB15b` e `PRB15c` (2708 de 2714).

**E4. Categoria e rascunho.** O autor sem nível 2 recebe "sem permissão na categoria" em `salvar_artigo`; outro atendente não vê o rascunho sem categoria; o administrador recebe "publicar exige título, corpo e categoria". Com a L19 trocada por `false` numa cópia, `qa/banco/rodar.sh` passa inteiro (2714 de 2714).

**E5. Trilha.** Com o gatilho de `privado.registrar_auditoria` em `modelos_mudanca`, um update só de `atualizado_em` não acrescentou linha à trilha (contagem 1 antes e depois, a do insert). `tarefas_modelo_mudanca` não tem gatilho.

Ficam a verificar na implementação: a precedência do segmento estático `configuracao` sobre `[numero]` em dois grupos de rotas; o que `resolver_problema` faz com `p_incidentes = '{}'`; e tudo o que a spec marca como dependente da 0023 e da 0026.

## 5. Condições para a implementação

A spec é aprovada para implementação quando uma emenda, antes do primeiro commit de código, trouxer:

- **C1** (G0027-01): o transporte da lista de incidentes, com "nenhum" distinto de "todos", o teto e os casos.
- **C2** (G0027-02): a recusa de PRB sensível na geração e na publicação do erro conhecido, com verificação e prova.
- **C3** (G0027-03): a sugestão para todo vinculado que a pessoa não resolve, a PRB10b reescrita, a verificação e a prova.
- **C4** (G0027-04): o RF-PB31 sobre o grupo antigo, em linha de forma fixa, o residual da transferência decidido, a verificação do comando único, a prova e a lista das seis verificações que mudam.
- **C5** (G0027-05): as condições do passo 3 iguais às do banco, a origem das categorias, a visibilidade, os campos reenviados e as saídas dos três becos.
- **C6** (G0027-06): o diálogo da TELA-122 sem texto de INC sensível.
- **C7** (G0027-07 e G0027-09): trilha das tabelas filhas, concorrência do congelamento e fim no passado.
- **C8** (G0027-08, G0027-10 e G0027-14): guardas com MFA em forma fixa, fixtures e controles positivos, o `resultado` sob a política da 0026 e os nomes para o perfil isolado.
- **C9** (G0027-11 a G0027-13): os ajustes baixos, ou cada um registrado como risco aceito pelo orquestrador, com o motivo.

C1, C2 e C4 voltam a este revisor para conferência do texto da emenda, sem novo G1 completo. A revisão de código desta leva (R19) confere C1 a C8 no código, no ensaio e na saída de `npm run db:ensaio:regressao`.

## 6. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| Quem atende um PRB e coordena outro grupo pode transferi-lo e então decidir como coordenador. | G0027-04 |
| Ids de CHG em `eventos_atividade.dados` e na trilha projetada para quem não vê a CHG. | G0027-11 |
| `gerar_erro_conhecido` cria rascunho repetido, e o rascunho sem categoria não é visto por quem coordena (junta à PEND-525). | G0027-05 |

## 7. Conferência da emenda

Data: 2026-12-22. Objeto: a emenda da spec no commit `0d9c77d` (seção 16 e o que ela mudou desde `f80b84d`). Conferidos o texto de C1, C2 e C4, o cumprimento das demais condições e os residuais PEND-532 e PEND-534, contra `app/_acoes/executar.ts`, `lib/dominio/problemas/entradas.ts` e as migrações. O gatilho descrito em L20 e L21 foi simulado numa cópia das migrações (`qa/banco/rodar.sh` com `MIGRACOES`): falham exatamente `PRB07d`, `PRB11b`, `PRB11c`, `PRB12`, `PRB15b` e `PRB15c` (2708 de 2714), as seis que a emenda lista.

**Veredito: condições cumpridas.** C1 a C9 estão no texto, e a implementação pode começar pela parte deste revisor. Ficam quatro observações, nenhuma delas bloqueante.

| Condição | Situação | Conferência |
| --- | --- | --- |
| C1 | cumprida | `camposDe` mantém o campo vazio como texto, o pré-processamento o leva a `[]`, `[]` não é trocado por `null` no caso de uso (`e.incidentes ?? null`) nem em `executarAcao`, e `resolver_problema` com `'{}'` não itera nenhum incidente. O teto de 50 e o aviso dos demais estão escritos. |
| C2 | cumprida | L23 fica no ramo de publicação de `conferir_artigo`, que alcança a primeira publicação e cada versão nova; L24 recusa a geração. Há controle com PRB não sensível e a Prova 274. |
| C3 | cumprida | `motivo_incidente_pendente` testa `sem_permissao` antes de categoria e de tarefas abertas: o INC oculto e aberto sempre recebe a sugestão. A PRB10b está reescrita. |
| C4 | cumprida | L20 e L21 usam `old.grupo_atribuido_id` com `coalesce`; o comando único está coberto pela APB07h e pela Prova 271; as seis verificações conferem. |
| C5 a C7 | cumpridas | Passo 3 igual ao banco, lista de categorias, visibilidade e campos reenviados; diálogo só com `preparar_problema.copia`; trilha nas quatro tabelas, coluna `versao` e recusa do fim no passado. |
| C8 e C9 | cumpridas | MFA em linha fixa com verificação, fixtures com o papel certo, `resultado` sob a regra da 0026 (a verificar quando ela entrar) e nomes do perfil isolado; baixos corrigidos ou declarados. |

**Residuais.**

- **PEND-532: aceitável.** Só o administrador que atende o PRB e coordena outro grupo faz os dois passos, e um administrador já pode se tornar coordenador pela administração de grupos. Os dois comandos ficam na trilha.
- **PEND-534: aceitável.** A sessão não tem grant de update em `sensivel`, e um PRB não é tarefa filha: e as migrações não têm hoje RPC que marque um registro já criado (o comentário da política `tarefas_update` prevê uma função do administrador ou do coordenador, RN-030): marcar um PRB depois da publicação é ação do dono do banco. Quando essa função existir, ela precisa tratar o artigo já publicado; a PEND-534 deve dizer isso. O rascunho ligado por `salvar_artigo` só leva o que a pessoa digitou (a tela esconde o bloco e nada é copiado), e não se publica.
- **PEND-533** (ids de CHG em evento e trilha): aceitável, pelo motivo escrito na seção 16.

**Observações para a implementação** (cabem nos desvios, sem nova emenda):

1. **L25** (`if v.versao <> p_versao then`) deixa passar `p_versao` nulo, que a Data API aceita: a conferência de concorrência é pulada por quem já pode gravar. Usar `is distinct from`, como na L17, e somar 1 a `versao` ao alterar. Severidade baixa.
2. Na cópia de `resolver_problema`, a sugestão sai **só** do primeiro passo. Se o laço da lista mantiver a chamada de hoje, o INC visível e marcado que a pessoa não resolve recebe duas notas. A APB04c deve contar uma.
3. O RF-PB10 diz que todos os valores do diálogo vêm de `preparar_problema.copia`, mas `copia` não tem o grupo: incluir `grupo_id` ou dizer de onde o grupo vem.
4. Na **Prova 279**, sabotar a L27 trocando por `v_uid := auth.uid();`, e não apagando a linha: sem `v_uid`, caem gravações que não são do caso. A cópia de `definir_situacao_modelo` usa hoje `perform privado.exigir_sessao_ativa();`, sem atribuir: a forma fixa precisa caber nela também.

A coluna `versao` não quebra o código anterior (R10): as leituras de congelamento de 20261209100000 e da 0026 montam o JSON chave a chave, e `lib/` não lê a tabela direto.
