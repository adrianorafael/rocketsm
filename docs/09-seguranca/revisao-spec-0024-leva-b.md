# Revisão de segurança e arquitetura: portão G1 da emenda da leva B da spec 0024

Revisor: agente de segurança e arquitetura, sem participação na escrita da emenda (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001). Objeto: seção 17 de `specs/0024-resto-das-telas-do-incidente.md` no commit `68fc120`, antes de qualquer código. As decisões D-B1 a D-B12 foram tomadas como dadas; os achados que tocam nelas pedem só que a emenda as descreva como o banco as fará.

Método: leitura das cópias vigentes em `supabase/migrations/`, de `lib/dados/`, do ensaio (`qa/banco/`) e de `provar-regressao.sh`; consulta de privilégios num Postgres 16 local temporário com todas as migrações; e duas execuções de `qa/banco/rodar.sh` com uma migração de protótipo (só na pasta de rascunho, fora do repositório) que traz o `check` de lote e categoria no `insert`, o P1 automático, os efeitos (atribuição ao coordenador e aviso) e a justificativa em `guardar_resolucao`. O protótipo não é a implementação: os resultados mostram onde a emenda, seguida ao pé da letra, muda o que o ensaio já prova. Nada foi rodado contra projeto real.

## 1. Resumo

**Veredito: aprovada com condições.** A forma geral é boa (guarda única, `definer` só onde precisa, motivos em nota privada, sem coluna de texto livre, P1 sem remarcação). Antes do primeiro commit de código, uma emenda precisa trazer as condições C-B1 a C-B8. Há dois furos altos: uma leitura `invoker` que chama uma função sem `grant` (falharia para todo mundo) e efeitos não declarados do "todo P1 é grave", um deles sobre o limite de e-mail.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 2 |
| Média | 7 |
| Baixa | 3 |

Conferido e correto:

- O `update` direto de `sem_analise_de_causa` já nasce negado: `incidentes` tem `grant update` por coluna (20261205120900, linhas 73 e 74). O `insert` é de tabela, como a emenda diz.
- A escrita em `tarefas.prioridade_ajustada`, no motivo e no piso não tem `grant`; `marcar_piso` roda em função `definer` (o segundo `update` que repõe o piso é necessário).
- `privado.reservar_tentativa_de_limite(text, integer, integer, boolean default true)` devolve `(reserva, total, cabe)`, não levanta erro e exige READ COMMITTED (20261218100300). `p_conta_excedente = false` existe.
- Nomes dos `check`: `eventos_atividade_tipo_evento_check` e `tarefas_canal_abertura_check`.
- `resolver_problema` sobre P1: `privado.incidentes_do_problema` só devolve incidentes com `causado_por` para o próprio problema, logo passam em `guardar_resolucao`.
- `privado.evento_de_webhook` devolve nulo para um tipo `escalado`, e `enfileirar_webhooks` sai com 0.
- `ContextoAcao`/`Contexto` de `lib/dados/registros.ts` é `z.object`, não estrito: chave nova em `contexto_de_acao` não quebra o código da 0.30.1.
- Travas: a leva trava só a linha do registro; a trava do limite vem depois dela e não há caminho que as tome na ordem inversa; `guardar_vinculo` não trava nada em `causado_por`; o e-mail usa trava que não espera. Não achei ciclo novo com `assumir_registro`, `classificar_registro` ou os gatilhos da A1.
- O aviso do `tomar_registro` é só no app, depois da trava; `trg_notificacoes_app_descartar_anonimizado` cobre o destinatário anonimizado. A regra da 0.21.3 sobre `fila_envios` não se aplica.

## 2. Achados

| Id | Severidade | Onde (spec) | Achado | Evidência | O que a emenda precisa mudar |
| --- | --- | --- | --- | --- | --- |
| R0024B-01 | alta | 17.3, leitura de mudança recente (linha 681) | `ler_mudancas_recentes_do_servico` é `security invoker` e usa `privado.meu_lote_demo()`, que `authenticated` **não pode executar**. A função falharia com `42501` para todos. A saída fácil (torná-la `definer`) é justamente o que a Prova 253 quer proibir. | 20261205120500, linha 40 (criação) e linha 592 em diante (lista de `grant`, sem ela). No Postgres local: `has_function_privilege('authenticated','privado.meu_lote_demo()','execute')` = falso. | Filtrar o lote sem a função: comparar com `perfis.lote_demo_id` da própria sessão sob `privado.perfil_demo_isolado()` (que tem `grant`), ou conceder `meu_lote_demo` numa linha e registrar o motivo na lista da PRV12d. Recomendo a primeira. Verificação com perfil isolado e real, as duas com `count(*) > 0`. |
| R0024B-02 | alta | 17.3, gravidade (linhas 716 e 717), R10 (723), 17.1 | "Todo P1 é grave" tem três efeitos que a emenda não declara. (a) **Limite de e-mail**: e-mail de registro grave não conta nos 20 por hora (RN-594). Todo P1 passa a ser isento, e qualquer atendente produz P1 pela urgência e pelo impacto; uma rajada de alertas também. (b) **SLA**: a atribuição ao coordenador na criação apaga a atribuição por violação (RN-326) e o evento `atribuido` com `sla_violado`, além de "atribuído sem responsável" no canal. (c) **Assumir**: todo P1 de grupo com coordenador nasce com responsável, e `assumir_registro` passa a responder `ja_assumido` sempre; a tomada com confirmação vira o caminho normal do P1. | `privado.email_conta_no_limite` (20261217100500, linha 28). No ensaio com o protótipo falham `REG58` (`registros.sql`, linha 392) e `LIM13d` (`limites-e-regras.sql`, linha 547: o reenvio de um P1 não é retido). A `a11` (`bateria.sql`, linha 720) **passa no vazio**: o responsável é o coordenador pela gravidade, não pela violação. | O orquestrador decide e a emenda escreve: (a) se a isenção do limite vale para grave automático (recomendo isentar só a declaração manual, ou um teto por registro por hora; qualquer das duas exige mudar `email_conta_no_limite` e ter prova) ou o residual aceito, com o motivo; (b) e (c) se a atribuição automática vale também no P1 automático (recomendo atribuir só na declaração manual e, no automático, só avisar). Em qualquer caso, ajustar `REG58`, `a11` e `LIM13d` no mesmo commit sem enfraquecê-las (fixtures em P2 ou asserção do motivo). |
| R0024B-03 | média | 17.3, `trg_tarefas_registro_guardar` (linha 670) | Como `before insert`, o gatilho recusa **antes** do `with check` da RLS. Vaza se uma pessoa ou um grupo é do lote de demonstração a quem nem pode inserir (ramo do portal) e quebra dois ataques que hoje passam. É a mesma lição da C16 (guarda do vínculo depois da RLS). | No protótipo com `before`: `x029n` (`bateria.sql`, linha 1663) e `T029b` (`ataques4.sql`, linha 18) falham com `23514` no lugar de `42501`. Com `after insert`, as duas passam (segunda execução). | `after insert`, com a mesma condição; corrigir a frase sobre a ordem do nome. Uma verificação em que quem não pode inserir recebe `42501`, e uma prova que volta o gatilho para `before` (molde da 297). |
| R0024B-04 | média | 17.3, P1 automático (linha 716) | `after update of prioridade` dispara quando a coluna está no `SET`, mesmo sem mudar. `alterar_impacto_e_urgencia` sempre grava `prioridade`; um P1 antigo cujo impacto muda sem sair de P1 (ou um `PATCH` com a mesma prioridade) vira grave e manda avisos. Contraria a D-B11. | Semântica do `UPDATE OF` do Postgres; a emenda só diz "prioridade". | O `when` do gatilho com `new.prioridade is distinct from old.prioridade`, verificação (P1 antigo, mudar o impacto mantendo P1, continua sem a marca) e prova que tira a condição. Vale dizer também que o P1 antigo reaberto não vira grave. |
| R0024B-05 | média | 17.3, `escalar_registro`, `definir_incidente_grave`, `alterar_impacto_e_urgencia` (linhas 693 a 718) | (a) Só o ajuste diz em que estados vale. Como são `definer`, nada mais barra escalar, mudar impacto ou declarar grave em `resolvido`, `fechado` ou `cancelado`. (b) O escalonamento funcional aceita grupo `atendimento` ativo que **não atende incidente**: o registro fica sem quem o atenda. O relato do portal já exige o nível. | 20261227100200 (`privado.nivel_grupo_tipo(g.id, 'incidente') >= 2`). `classificar_registro` usa `estado_terminal` (20261226200100). | Fixar a lista de estados de cada função (`23514`); o destino exige nível `atender` em `incidente` (`22023`). Verificação e prova de cada recusa. Dizer o filtro de lote dos coordenadores avisados no hierárquico. |
| R0024B-06 | média | 17.6, Provas 250 a 269 | Como escritas, várias não distinguem a correção ou têm conjunto esperado errado (`provar_sem` exige o conjunto exato). **263**: `AIB16c` por `update` continua `42501` pelo `grant` de coluna mesmo sem o gatilho; só o `insert` distingue. **179**: tirar o gatilho novo inteiro derruba também o `insert` de `sem_analise` (`AIB16c`), não só `AIB14c`. **264**: sem o P1 automático, `AIB14d`, `AIB15` e `AIB16` caem junto se as fixtures dependerem da marca automática. **252, 255, 262, 264**: os alvos são comandos de várias linhas, e `ain_linha` troca uma linha literal; a forma não está fixada. **260** e **266** tiram duas correções de uma vez, e nenhuma fica provada sozinha. | `provar-regressao.sh`, funções `ain_linha`, `prova179` e `provar_sem`; privilégios de `incidentes` conferidos no banco local. | Escrever a linha literal de cada alvo (comando numa linha só ou a linha que abre o `if`); `AIB16c` pelo `insert`; fixtures de 14 a 16 com grave declarado pela função em P2, salvo as que provam o automático; separar 260 e 266 (as provas 270 a 279 estão livres). |
| R0024B-07 | média | 17.6, controles sem prova | Não há verificação nomeada nem prova para: recusa do escalonamento funcional de registro **sensível**; destino de outro lote ou finalidade; filtro de lote da leitura de mudança; `P0002` do perfil isolado nas `definer`; políticas `_mfa`, `_demo_isolado` e `pode_ler_interno` de `escalonamentos` (a bateria só confere que existem); zerar `sem_analise` na reabertura; o gatilho que apaga a marca do ajuste fora da sessão; hierárquico sem o autor; lote dos destinatários dos avisos de grave. | Tabela de casos e de provas da 17.6. | Uma verificação e uma prova (270 a 279) para cada um, com a linha de forma fixa. O arquivo `incidente-registro.sql` entra sob o `\if` das migrações da leva, e a regressão completa roda no portão, porque as verificações novas de usuário inativo mudam o conjunto das Provas 13 e 77. |
| R0024B-08 | média | 17.7, D-B7 e P-585 | "Caso sensível por telefone segue pelo portal" não existe: o relato do portal não pede categoria, e nada no banco marca um incidente como sensível a partir da categoria (só o carrinho copia a lista sensível, para itens). Depois da leva, **não há caminho** para abrir incidente sensível. A recusa continua certa; a justificativa, não. | 20261227100200 (o `insert` não traz `categoria_id` nem `sensivel`); `grupos_sensiveis_tarefa` só é gravada em 20261205120800, 20261207100000 e na herança das filhas. | Corrigir o texto da D-B7 e registrar a falta como pendência (junto da PEND-379), para o PO saber o que aceitou. |
| R0024B-09 | média | 17.3, `escalar_registro` e `definer` de ação | A tabela do 17.5 não cobre o que a Data API já faz e a leva passa a depender: `atendente real` move um incidente real para um grupo do lote (`atribuir_registro` ou `PATCH` em `grupo_atribuido_id`) e vincula `causado_por` a uma CHG de outro lote. A recusa nova vale só no `insert`, e a RPC de registro não confere o lote do `mudanca_id`. | Política `tarefas_update` (20261205120900, linhas 170 a 182) e restritivas `_demo_isolado`, que só prendem o perfil isolado. | Ou estender a conferência ao `update` de `grupo_atribuido_id` e ao `mudanca_id` da RPC, ou declarar o residual na 17.5. Verificação do que for escolhido. |
| R0024B-10 | baixa | 17.3, R10 e D-B12 | "Todo P1 só resolve com PRB ou justificativa, também o criado por webhook": a resolução pela própria origem (alerta `resolvido`, papel `feedsm_integracao`) não passa por `guardar_resolucao`, que só vale para a sessão. | 20261206140000, linhas 434 a 456; 20261229100100 (`when current_user = 'authenticated'`). | Dizer que a regra vale para resolução por pessoa. Nenhum código a mudar. |
| R0024B-11 | baixa | 17.2 e 17.3 | As `definer` travam a linha antes de conferir a permissão: quem atende e não vê o registro pode segurá-lo pelo tempo da chamada e, se outra transação o segura, percebe a espera. O `55P03` e o `25000` que a trava do limite pode devolver não têm mensagem na 17.4. Os e-mails de grave saem pelo modelo editável `aviso_conta_email` e contam no limite dos destinatários (PEND-580), o que pode reter outros e-mails de um administrador numa rajada. | 20261216100200, `privado.enfileirar_aviso_por_email` (sem `tarefa_id`). | Conferir `pode_atender_tarefa` antes e de novo depois da trava (ou aceitar e anotar); mapear os dois erros na tela; juntar o efeito sobre os administradores à PEND-580. |
| R0024B-12 | baixa | 17.3, `tomar_registro` | Falta dizer o resultado quando o registro está sem responsável e `p_responsavel_esperado` não é nulo, e o contrário. `is distinct from` devolve `ja_assumido` com nome nulo. | Texto da função. | Escrever a forma desse retorno no esquema Zod (nome anulável) e a mensagem da tela. |

## 3. Respostas aos pontos pedidos

1. **Data API**: o que a 17.5 lista está fechado no desenho, com as ressalvas do R0024B-03 (ordem do gatilho), R0024B-09 (lote no `update`) e R0024B-05 (estados). `escalonamentos` sem `grant` de escrita e `eventos_atividade` sem caminho novo de escrita pela sessão.
2. **SQLSTATE antes da guarda**: a ordem geral (guarda, formato, trava, `P0002` uniforme) não distingue inexistente de invisível. O vazamento está no gatilho de `insert` (R0024B-03).
3. **`definer`, `LISTA_C17`, PRV12d e PRV12e**: a emenda manda cada `definer` que grava entrar na lista (no protótipo, `AIN10` acusa as duas funções novas, como deve). Entram: as cinco de ação, `marcar_grave_por_prioridade`, `efeitos_do_incidente_grave` e o gatilho que zera a justificativa. Nenhuma função nova de `privado` precisa de `grant` à sessão, salvo se o R0024B-01 for resolvido concedendo `meu_lote_demo` (então a PRV12d muda).
4. **Travas**: sem deadlock novo (seção 1).
5. **P1 grave, fixtures, webhook, SLA e R10**: R0024B-02, R0024B-04 e R0024B-10. `integracoes.sql`, `canais.sql`, `sla.sql` e os demais passaram com o protótipo; o e2e não foi rodado.
6. **Aviso do `tomar_registro`**: correto (seção 1).
7. **Provas**: R0024B-06 e R0024B-07.
8. **"A verificar"**: resolvidos na seção 1 (limite, nomes dos `check`, `resolver_problema`, consumidores de webhook, mudança de fixtures: sim, `REG58`, `LIM13d` e `a11`). `definicao_sla_aplicavel` não filtra por nível: escolhe entre definições ativas do tipo e da métrica com prioridade nula ou igual, preferindo a do item, depois a com prioridade, depois o menor `id` (20261205120200, linhas 1318 a 1336); a prévia precisa repetir essa ordem. Não conferidos: andamento da 0025, linha do tempo e canal com o tipo `escalado`.

## 4. Condições para a implementação

- **C-B1** (R0024B-01): leitura de mudança recente sem função sem `grant`, com verificação dos dois perfis.
- **C-B2** (R0024B-02): decisão escrita sobre limite de e-mail, atribuição automática e assumir; `REG58`, `a11` e `LIM13d` ajustadas sem perder o que provam; prova para o que se decidir sobre o limite.
- **C-B3** (R0024B-03 e R0024B-04): guarda do registro `after insert`; P1 automático só com prioridade de fato mudada; verificações e provas.
- **C-B4** (R0024B-05): estados por função e nível do grupo destino.
- **C-B5** (R0024B-06 e R0024B-07): tabela de provas refeita com a linha literal de cada alvo, o conjunto esperado conferido e as provas que faltam.
- **C-B6** (R0024B-08 e R0024B-10): texto da D-B7 e da D-B12 conforme o banco.
- **C-B7** (R0024B-09): conferir o lote no `update` e no `mudanca_id`, ou registrar o residual.
- **C-B8** (R0024B-11 e R0024B-12): ajustes baixos, ou risco aceito com o motivo.

C-B1, C-B2 e C-B3 voltam a este revisor para conferência do texto, sem G1 novo. A revisão de código da leva (R19) confere C-B1 a C-B7 no código, no ensaio e na saída de `npm run db:ensaio:regressao`.

## 5. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| Não há caminho para abrir incidente sensível (portal e atendimento sem categoria sensível no registro). | R0024B-08 |
| E-mail de grave isento do limite por hora para P1 automático, se o orquestrador aceitar. | R0024B-02 |
| Lote de demonstração não conferido no `update` de grupo nem no `causado_por` pela Data API. | R0024B-09 |

## Conferência da emenda (2026-12-22)

Objeto: seção 17 da spec no commit `ce71b20`. Revisor: agente de segurança e arquitetura, sem participação na escrita da emenda (R19).

Método: leitura das migrações vigentes, do ensaio e de `provar-regressao.sh` deste ramo e do ramo da spec 0027 (ainda não integrado, `f13c275`); o ensaio sem alteração (`TOTAL=3090 PASSOU=3090 FALHOU=0`, mais as 479 da bateria); um `qa/banco/rodar.sh` com a recusa de lote de `privado.conferir_vinculo` retirada de uma cópia das migrações; e sondas em SQL no Postgres local que o ensaio deixou (sessão `authenticated` para os ataques, dono para as fixtures). Cópias e sondas ficaram só na pasta temporária. Não refiz o protótipo de quem escreveu: os resultados dele na 17.6 não foram repetidos. Nada foi rodado contra projeto real.

### Condições

| Condição | Situação | Evidência |
| --- | --- | --- |
| C-B1 | resolvida | A leitura segue `invoker` e não chama `meu_lote_demo()`. No banco local, `authenticated` lê `perfis.lote_demo_id` e as colunas `numero`, `titulo`, `estado`, `fechado_em`, `servico_id` e `lote_demo_id` de `tarefas`, lê `servicos_mudanca` e executa `perfil_demo_isolado`; `meu_lote_demo` continua negada. AIB04d, AIB04e e Prova 272 cobrem os dois perfis. |
| C-B2 | resolvida | P1 não nasce grave. Nenhuma migração atual grava `incidente_grave` verdadeiro por conta própria; `REG58`, `a11` e `LIM13d` ficam como estão; trade-off e PEND-588 escritos. |
| C-B3 | resolvida | Guarda `after insert` (o `with check` da RLS responde antes), AIB02e e Prova 271. O gatilho do P1 automático saiu, e com ele o R0024B-04. |
| C-B4 | resolvida | Tabela de estados por função; destino do funcional com `nivel_grupo_tipo >= 2`; AIB07d, AIB07e, AIB09e, AIB10i, AIB14e, AIB16f e Provas 276 e 277. |
| C-B5 | em parte | Linhas literais fixadas, `AIB16c` pelo `insert`, provas separadas, 176, 177 e 179 ajustadas (nenhuma outra prova sabota linha de `guardar_resolucao`). Faltam: numeração livre (R0024B-15), a prova que a declaração de redundância dispensou sem razão (R0024B-14) e o ajuste da `AIN07d` (R0024B-17). |
| C-B6 | resolvida | D-B7 diz que não há caminho para incidente sensível (PEND-587); a regra do grave vale para a resolução por pessoa. |
| C-B7 | em parte | `guardar_grupo_no_lote` cobre o `PATCH` e `atribuir_registro`, com AIB02f e Prova 273; residual registrado. A afirmação de que `conferir_vinculo` já recusa o `causado_por` entre lotes está **certa** (20261205150000: `23514`, gatilho `after insert` sem `when`; a cópia da 0027 mantém a linha; `authenticated` não tem `update` em `vinculos_tarefas`, nem por coluna, e a tabela não tem política de `update`). Mas nada a prova (R0024B-16). |
| C-B8 | resolvida | Permissão antes e depois da trava, mensagens de `55P03` e `25000`, PEND-580, retorno anulável do `tomar_registro` com AIB06e. |

**Restritivas de demonstração de `escalonamentos` (C11).** A afirmação está certa pela metade. A linha do lote nas `definer` é redundante: `pode_atender_tarefa` aplica `passa_trava_sensivel` ao próprio registro. A restritiva `escalonamentos_demo_isolado` **não é**: `pode_ler_interno` também aceita `atende_tarefa_filha`, que aplica a trava à tarefa filha, não ao registro (R0024B-13 e R0024B-14). A sonda mostrou o `pode_ler_interno`; a tabela `escalonamentos` ainda não existe.

### Achados novos

| Id | Severidade | Achado | Evidência | O que fazer |
| --- | --- | --- | --- | --- |
| R0024B-13 | **alta, anterior à leva** | **Qualquer atendente lê o interno de incidente alheio.** Pela Data API, um agente de um grupo insere uma ITASK (ou PTASK) no próprio grupo sob um incidente (ou problema) não sensível de outro grupo, que ele nem vê. A partir daí vê o registro, lê notas privadas, eventos internos e o Histórico, e a filha aberta impede o grupo dono de resolvê-lo. Vale também para o perfil isolado de demonstração sobre registro **real**. O `id` é sequencial. Registro sensível não entra (o `with check` recusa a filha). | `tarefas_insert` (20261205120900, linhas 157 a 162): o ramo de atendente aceita a linha só por o grupo da **filha** ser atendido; `pai_id` não é conferido. Sonda com dois grupos e perfil real: antes, `pode_ler_interno` e `pode_ver_tarefa` falsos e 0 notas; depois do `insert`, os dois verdadeiros, a nota privada do outro grupo lida, `ler_historico_do_registro` respondendo e `filhas_abertas` 1; `pode_atender_tarefa` segue falso (não grava no pai). `criar_tarefa_filha` é `invoker` e exige ao menos ver o pai; o `insert` direto não exige. No perfil isolado sobre INC real, o mesmo, mas as restritivas de lote mantêm fechadas as notas e os eventos (`contexto_de_problema` devolve tamanhos e contagens). Não achei registro em `pendencias.md` nem nas revisões anteriores (a REV-003 tratou só o registro sensível). | Correção obrigatória, em mudança própria: a filha criada pela sessão exige `privado.pode_atender_tarefa(pai_id)` (ou a regra que o dono do requisito fixar para quem delega) e o mesmo lote do pai; verificação e prova, para ITASK, PTASK e CTASK (esta dá `pode_ver_tarefa` da CHG); conferir as ITASK e PTASK já gravadas cujo autor não atendia o pai. |
| R0024B-14 | média (B2) | A 17.6 dispensa a prova de `escalonamentos_demo_isolado` por redundância que não existe. Ela é a única barreira entre o perfil isolado com tarefa filha e os escalonamentos do registro real. | Sonda do R0024B-13, ramo do perfil isolado. | Tirar a declaração de C11 da restritiva; verificação com INC real e ITASK do lote (fixture criada pelo dono, para valer depois de o R0024B-13 ser corrigido) e prova que troca a restritiva por `or true`. |
| R0024B-15 | média (B1) | As Provas 270 a 279 da emenda já são da spec 0027. O parágrafo da confirmação, no fim da 17.9, diz que a leva B usa 250 a 269 e depois 318 em diante, e a 17.6, a D-B10 (17.7) e a 17.10 usam 270 a 279, com 270 a 273 na B1. | `provar-regressao.sh` do ramo da 0027: `provar_sem 270` a `279` (além de 190 a 209). | Renumerar as dez (318 a 327 já têm uso na emenda, 319 e 322 à parte; 328 em diante está livre nos dois ramos). |
| R0024B-16 | média (B1) | A emenda apoia a C-B7 numa guarda que nenhuma verificação exercita. Sem ela, o ensaio inteiro passa. | `rodar.sh` com a linha `raise exception 'vínculo entre demonstração e registro real'` trocada por `null;`: `TOTAL=3090 PASSOU=3090 FALHOU=0`. | Verificação na B1 (CHG legível do lote: `causa = 'falhou'` pela RPC, que entra também no conjunto esperado da Prova 252, e `23514` no `insert` direto) e prova que troca a linha **nas duas cópias** (20261205150000 e, depois de integrada a 0027, 20261230100300), senão passa no vazio. |
| R0024B-17 | média (B2) | "A `AIN07d` passa a usar a função" não basta. O registro `ain.gr` nasce sem impacto nem urgência (abaixo de P2), e `definir_incidente_grave` responde `23514`; e a função chama `avisar_pessoas_com_tipo`, que a Prova 25 remove, então a `AIN07d` passaria a falhar fora do conjunto esperado. | `qa/banco/incidente-atendimento.sql`, `pg_temp.ain_novo` e AIN07; `prova25` em `provar-regressao.sh`. | Fixture em P2 e a parte que declara sob o mesmo `\if` das AIB (ou a Prova 25 passa a esperar `AIN07d`, com o motivo). |
| R0024B-18 | baixa | A RF-IN21 (4.2) ainda diz CHG dos últimos 7 dias; a D-B1 e a 17.3 dizem 48 horas mais implementação e revisão. | Spec, linha da RF-IN21. | Ajustar o texto ou apontar para a seção 17, como na RF-IN25. |

### Veredito

**A implementação da entrega B1 pode começar**, com estas condições, todas sem G1 novo:

1. Renumerar as Provas 270 a 279 antes do primeiro commit (R0024B-15).
2. A B1 traz a verificação e a prova do `causado_por` entre lotes (R0024B-16).
3. O R0024B-13 é corrigido antes do próximo release e antes da integração da B2, em mudança própria ou junto da B1. Registrar como pendência não basta. Ele não nasce da leva, por isso não impede o começo da B1.

**A B2 começa** depois de a emenda acertar o R0024B-14 e o R0024B-17. A revisão de código (R19) confere os dois, a correção do R0024B-13 e as condições C-B1 a C-B7 no código, no ensaio e na saída de `npm run db:ensaio:regressao`.

Pendência proposta, além das da seção 5, até a correção: "Atendente lê o interno de registro alheio e bloqueia a resolução inserindo tarefa filha sob ele pela Data API (R0024B-13), alta."
