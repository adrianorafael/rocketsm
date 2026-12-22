# Revisão de segurança: portão G1 da spec 0028

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001). Objeto: `specs/0028-requisicoes-do-agente-e-aprovacoes.md` no commit `315f424`, portão de aprovação da spec (R3), antes de qualquer código. As decisões D-1 a D-10 da seção 14 foram tomadas como dadas. Os achados que tocam a D-7 e a D-5 não reabrem a escolha: apertam a forma de cumpri-la.

As pendências propostas são citadas pelo texto, não pelo número.

## 1. Resumo

Foram lidos a spec inteira e, para conferir o que ela diz existir ou faltar, as migrações de que depende: `decidir_aprovacao`, `delegacao_cobre`, `minhas_aprovacoes`, `cancelar_minha_requisicao`, `informar_nao_atendido` e os gatilhos de efeito (`20261207100200`), `criar_aprovacoes_nivel`, `submeter_carrinho`, `motivo_indisponivel` e `formulario_do_item` (`20261207100000`), `pode_ver_tarefa`, `pode_atender_tarefa`, `alcanca_portal`, `pode_ver_item`, `meus_grupos` e `carimbar_lote_demo` (`20261205120500`), as políticas e `cabecalho_requisicao` e `resumo_tarefas_irmas` (`20261205120900`), os gatilhos de participantes (`20261205120200`), `repassar_aprovacoes` (`20261217100500`), `envolvido_no_registro` vigente (`20261209100200`), o `provar-regressao.sh`, `lib/dados/catalogo.ts`, as ações de catálogo, as specs 0023 e 0026 e as regras RN-059, RN-115, RN-118 a RN-120, RN-127, RN-403, RN-415 a RN-427.

Além da leitura, o ensaio do banco da base (sem código da 0028) passou com 2714 de 2714 verificações num Postgres 16 local, e quatro hipóteses foram testadas nesse banco (seção 4).

**Veredito: aprovada com condições.** O desenho geral está certo: a decisão continua só em `decidir_aprovacao`, o GET não decide, o canal não vem do cliente e as leituras são de forma fixa. Mas quatro pontos, implementados como escritos, falham no controle que a própria spec elege: a D-7 deixa a APR presa sem ninguém que decida; o cancelamento pelo agente está sem guarda escrita; o delegado passa a ler todo o histórico de aprovações do titular; e o pedido em nome não diz em que portal nasce nem como refaz a elegibilidade de outra pessoa. A correção de segundo fator da migração 1 é real e foi confirmada.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 4 |
| Média | 7 |
| Baixa | 3 |

O que foi conferido e está correto:

- `decidir_aprovacao` confere usuário ativo, segundo fator, titular ou delegado, nível corrente, envolvido (quem decide e o titular) e lote, trava a APR (`for update`) e responde o mesmo `P0002` para não existe, não é sua, já decidida e nível futuro. Duas decisões na mesma APR não gravam duas vezes.
- `delegacao_cobre` não segue cadeia: a delegada só decide APR cujo `aprovador_id` é quem delegou a ela (RN-420).
- `canal_abertura = 'agente'` já é aceito pelo `check` de `tarefas`.
- O defeito que a migração 1 corrige existe (seção 4, E1).
- Recriar `envolvido_no_registro` não esvazia prova existente: o `provar-regressao.sh` não sabota a cópia de `20261209100200`.

## 2. Achados

### G0028-01 (alta): a D-7 escrita como está deixa a APR sem ninguém que decida

A spec só acrescenta `aberto_por_id` a `privado.envolvido_no_registro` (seção 6). Quem escolhe o aprovador é `criar_aprovacoes_nivel`, que exclui apenas `array[v_ritm.solicitante_id, v_ritm.beneficiario_id]`.

**Cenário.** Rafael, gestor de Carla, abre o pedido em nome dela. O nível é "gestor do solicitante". A APR nasce para Rafael, sem substituição. `decidir_aprovacao` recusa Rafael (envolvido) e recusa também qualquer delegada dele (o titular é envolvido). Não há job de vencimento: o RITM fica em `aguardando_aprovacao` para sempre. O critério 10 e a ARA14 ("a APR vai ao substituto") falham. Em regra de grupo com outros membros, o nível `todos` também trava.

**Efeito colateral.** `envolvido_no_registro` é a autorização de `informar_nao_atendido`: com a mudança, quem abriu em nome passa a poder reabrir o RITM concluído e escrever "Não fui atendido" como nota pública, se o vir.

**Correção.**

1. Excluir `aberto_por_id` (quando difere do solicitante) também na escolha: `criar_aprovacoes_nivel` (lista `v_excluidos`, que vale para pessoa, grupo e substituto) e `privado.repassar_aprovacoes`. Senão o repasse devolve a APR a quem abriu.
2. A linha de exclusão de `criar_aprovacoes_nivel` é a que a Prova 8 troca por `sed` na cópia de `20261207100000`. Uma cópia nova na migração 5 faz a Prova 8 passar sem a correção: a prova passa a trocar a linha nas duas cópias.
3. `informar_nao_atendido` mantém o alcance atual (solicitante ou beneficiário), ou a emenda diz que quem abriu pode, com o motivo.
4. Separar a ARA14 em três verificações, cada uma com a sua prova: a APR nasce para o substituto; quem abriu não decide por delegação; o repasse não devolve a ele.

### G0028-02 (alta): o cancelamento pelo agente está sem guarda, e a Prova 217 não tem o que sabotar

Na tabela da seção 6, a coluna de guardas de `cancelar_pedido_pelo_agente` não traz papel, alcance do número informado nem lote (usuário ativo e segundo fator vêm do requisito geral da seção 5, e não da tabela). Ela só diz "recalcula o conjunto" e exige que `p_itens` seja igual a ele.

**Cenário.** Uma sessão qualquer chama a função pela Data API com o número de um pedido alheio e `p_itens = '[]'`. O conjunto recalculado para essa pessoa é vazio, `[]` é igual a `[]`, a função não cancela nada e grava a nota de texto fixo em todos os itens não terminais do pedido. Repetível sem limite, em registros que a pessoa não vê, inclusive sensíveis. O mesmo vale para o agente legítimo depois do primeiro cancelamento.

**Sobre as provas.** A prévia é guardada por `pode_atender_tarefa`, que já exige `eh_atendente`. Não existe uma linha de papel separada: a Prova 217 ("tira o papel") passaria sem derrubar a ARA08.

**Correção.**

1. Escrever as guardas na ordem: usuário ativo, segundo fator, o número resolve para um RITM que a pessoa atende (e a REQ sai dele), lote; conjunto vazio dá `P0002` antes de qualquer gravação; `p_itens` vazio dá `22023`. O mesmo `P0002` para todas as recusas de alcance.
2. Dizer se `p_numero` é do RITM ou da REQ (a prévia usa o RITM).
3. Trocar a Prova 217 por uma que tire a recusa do conjunto vazio e outra que tire o segundo fator, com o ataque dentro de `do $x$ ... raise exception` para não mudar o estado das verificações seguintes.
4. A nota de texto fixo sai no máximo uma vez por chamada que de fato cancelou algo.

### G0028-03 (alta): o delegado lê todo o histórico de aprovações do titular

`ler_aprovacao_para_decidir` aceita "a delegada que cobre", e `listar_minhas_aprovacoes` idem. `delegacao_cobre` não olha o estado da APR, e `inclui_pendentes` vale verdadeiro por padrão: ela cobre qualquer APR do titular, decidida ou cancelada, de qualquer data (seção 4, E2).

**Cenário.** Henrique delega a Ana por um dia. Ana abre `APR` por número, em sequência, e lê título, solicitante, beneficiário, respostas do formulário e notas públicas de todos os pedidos que Henrique já decidiu, inclusive itens sensíveis de anos atrás. A linha da APR a delegada já vê pela política `aprovacoes_select`; a exposição nova é o conteúdo do registro. A RN-422 fala só das pendentes, e a RN-030 só libera o sensível a "aprovadores designados".

**Correção.**

1. A delegada lê e lista somente APR `pendente` e do nível corrente dentro da delegação. Decidida: só se ela é o `aprovador_id` (decidiu). Cancelada: nunca pela delegação.
2. O titular e quem decidiu continuam lendo as suas. Dizer o que a função devolve para `cancelada` e para nível futuro.
3. Escrever na spec se a delegada lê registro sensível. Se a resposta for sim, é emenda da RN-030; se for não, a APR sensível não aparece para ela nem é decidida por ela pela central.
4. ARA03 com três casos (decidida antiga, cancelada, nível futuro) e uma prova que tire a condição de estado, com `count(*) > 0` no controle positivo.

### G0028-04 (alta): o pedido em nome não diz o portal nem como avalia outra pessoa

1. **Portal.** `submeter_pedido_em_nome` não recebe portal. `alcanca_portal`, o motivo `fora_do_portal`, `tarefas.portal_id` e a lista de itens "que o solicitante pode pedir" dependem dele. A TELA-018 só abre a REQ do portal em que foi pedida: com `portal_id` nulo ou escolhido sem regra, o solicitante avisado não acha o pedido.
2. **Segunda porta maior do que a descrita.** `privado.grupos_de(uuid)` não basta. `alcanca_portal` e `pode_ver_item` usam `auth.uid()`, o atalho de `administrador` pelos papéis de quem chama, o `ativo` do portal e o `publicado` do item. `motivo_indisponivel` lê uma linha de carrinho e usa `meus_grupos()`; há ainda `versao_invalida`, quantidade, beneficiário repetido e inativo, o limite da RN-070, a recusa do modo maioria e o REV-029 de `submeter_carrinho`. Cada um que ficar de fora vira um pedido que o solicitante não poderia fazer.
3. **Lote.** A spec exige solicitante "do mesmo lote", mas não diz nada do lote do beneficiário, do item e do portal, que o bloco REV-029 de `submeter_carrinho` confere. `carimbar_lote_demo` carimba o lote de quem chama, então a conferência precisa ser explícita.

**Correção.** Acrescentar `p_portal_id` (com a regra: o solicitante alcança o portal e o item está nele) nas três funções de lista, formulário e submissão. Listar na spec cada conferência de `submeter_carrinho` e como ela vale para o solicitante. Exigir agente, solicitante, beneficiário, item e portal no mesmo lote (ou nenhum em lote), com prova própria. A ARA12 compara a lista e a **submissão** (não só o formulário) com o que a própria pessoa consegue por `submeter_carrinho`, com fixtures de portal restrito, item restrito, solicitante administrador, grupo filho visível ao pai e lote.

### G0028-05 (média): decidir e cancelar em paralelo entram em deadlock, e duas decisões também

`decidir_aprovacao` trava a APR e o gatilho trava o RITM depois. Todo cancelamento trava o RITM e o gatilho atualiza as APR pendentes depois. No modo `qualquer_um`, ou numa rejeição, o gatilho da decisão ainda cancela as APR irmãs. Os dois cruzamentos foram reproduzidos (seção 4, E3) com `40P01`. O defeito é anterior à spec, mas a central cria o uso em que ele acontece, e o cancelamento novo trava vários RITM.

Há um segundo cruzamento possível na função nova, lido no código e não executado: `cancelar_minha_requisicao` trava a REQ e depois os RITM; a spec manda travar só os RITM, e a derivação atualiza a REQ no fim.

`lib/dados/catalogo.ts` traduz `40001`, não `40P01`, e a RF-RA08 só trata `P0002`. Nada é corrompido (a transação desfaz), mas a pessoa recebe erro genérico numa ação irreversível.

**Correção.** Fixar a ordem REQ, RITM, APR: `cancelar_pedido_pelo_agente` trava a REQ primeiro; `decidir_aprovacao` passa a travar o RITM antes da APR (cópia nova, com o R10 e as provas conferidos). Se o orquestrador preferir não recopiar, traduzir `40P01` para "tente de novo" nas duas ações. Verificação com duas conexões pelo `dblink`.

### G0028-06 (média): as provas podem passar no vazio e faltam as das guardas novas

- ARA01 ("função nova alguma") só tem prova para 2 funções antigas e 3 leituras de aprovação. Sete funções novas ficam sem. Exigir uma verificação por função, com `mfa_obrigatorio_papeis` preenchido e o controle positivo em `aal2` (senão `null` por falta de permissão conta como sucesso).
- Sem prova: a guarda de lote (em qualquer função), as guardas de `listar_itens_para_solicitante`, `formulario_do_item_para` e `submeter_pedido_em_nome` (a Prova 220 só cobre a busca), a comparação de versão, o texto fixo no lugar da resposta livre nos itens alheios, o retorno que não cita itens alheios e a delegação encerrada.
- Prova 214: sem nota privada na fixture, não falha. Provas 216 e 218: exigem um irmão que a pessoa vê e não atende, e outro que ela não vê.
- Prova 215: tirar `pode_ver_tarefa` só derruba a ARA07 pela atendente de outro grupo; a solicitante continua barrada pelo papel. Anotar qual caso a prova espera.

### G0028-07 (média): o agente escolhe o aprovador e pode ser o beneficiário

**Cenário.** Rafael não pode pedir "Acesso ao ERP". Ele abre em nome de Marta, que pode, com ele mesmo como beneficiário (o item aceita outra pessoa). A regra "gestor do solicitante" manda a APR ao gestor de Marta, não ao de Rafael; Marta só recebe um aviso, depois. Rafael obtém o que não poderia pedir, aprovado por quem não responde por ele.

**Correção.** Recusar `p_beneficiario = auth.uid()` no pedido em nome (quem quer para si usa o portal). Verificação na ARA13 e prova própria. Se o PO quiser permitir, registrar como risco aceito, com a regra de aprovador pelo beneficiário.

### G0028-08 (média): a busca com motivo mostra mais do que o aceite da seção 9 cobre

A seção 9 aceita que escolher um solicitante revela ao atendente quais itens ele pode pedir, e a P-544 diz que quem define a lista é o solicitante. Isso não é reaberto. A RF-RA29 vai além: "quando buscado", mostra também o item **fora** do que o solicitante pode pedir, com o motivo. Assim a busca revela nomes de itens que nem o solicitante nem o agente veem (sensíveis, não publicados, de outro portal). O aceite também não fala de item sensível visível só ao solicitante, cujo formulário sai por `formulario_do_item_para`.

**Correção.** O item com motivo de indisponibilidade só aparece se o **agente** o vê (`pode_ver_item`); o que nenhum dos dois vê não sai nem pelo nome. Dizer no aceite se item sensível visível só ao solicitante entra na lista e no formulário em nome (proposta: só se o agente também o vê). Verificação na ARA12.

### G0028-09 (média): o aprovador titular não lê só pela função de forma fixa

A P-540, a divergência 11 e a RF-RA14 partem de que o aprovador lê pela função. O gatilho `trg_aprovacoes_participante` grava o titular como participante `aprovador`, e `pode_ver_tarefa` abre o RITM por isso. Pela Data API ele lê `tarefas`, `itens_requisicao`, notas públicas, eventos, todas as aprovações e o cabeçalho da REQ, e continua lendo depois de a APR ser cancelada ou repassada (seção 4, E4). A premissa vale só para a delegada. Na CHG, a RF-MU38 da spec 0026 também dá as linhas ao titular.

A RN-403 diz "o acesso dura enquanto a APR existir", e a cancelada existe: não é violação nova.

**Correção.** Corrigir o texto da P-540, da divergência 11, da RF-RA14 e da D-4 (o limite "nunca nota, CTASK nem vínculo" é da tela e da delegada; o titular segue a RLS). A ARA04 e a ARA05 não podem afirmar o contrário. Registrar como pendência se o titular repassado deve perder o acesso.

### G0028-10 (média): os limites de taxa ficam só no TypeScript, e a submissão normal não tem teto

`buscar_pessoas_para_pedido`, `listar_itens_para_solicitante` e a submissão são RPCs com `grant` a `authenticated`: a Data API ignora `lib/dados/limite.ts`. E "o mesmo teto da submissão normal" é a RN-772 (30 por minuto), que hoje o banco só aplica em `relatar_problema`: `submeter_carrinho` não a cumpre (pendência já registrada pela 0025). Copiar a submissão normal é copiar nenhum teto. Cada pedido em nome cria APR, notas e avisos para outra pessoa.

**Correção.** Teto na RPC de submissão em nome por `privado.reservar_tentativa_de_limite` (como a `relatar_problema` da 0025), citando a RN-772, o número e a chave `submissao:<agente>`. Para as duas leituras, ou o teto no banco (função `volatile`) ou o risco aceito por escrito. A leitura de `perfis` já é aberta a todo atendente por `perfis_select`: o limite da busca não é barreira contra enumeração, e a spec não deve contá-lo como tal.

### G0028-11 (média): um toque repetido aprova o próximo pedido

A RF-RA05 aprova com um clique, move o foco ao próximo pendente e a decisão é imutável (RN-411). Se o foco cair no botão "Aprovar" seguinte, `Enter` mantido ou repetido decide outro pedido sem leitura.

**Correção.** O foco vai ao título do próximo item, nunca a um botão; botões desabilitados enquanto a ação roda; atalhos e botões ignoram `event.repeat`. CT-RA02 e CT-RA15 com o caso.

### G0028-12 (baixa): o cancelamento e o pedido em nome prometem avisos que ninguém confere

A RN-120 manda notificar os grupos das SCTASK canceladas que estavam em atendimento ou em espera; `privado.encerrar_abaixo_do_item` não notifica, e a spec não trata. A TELA-118 afirma "O solicitante foi avisado.", e `submeter_carrinho` só grava o evento `criado`: se o aviso depende de regra de notificação configurável, a frase pode ser falsa (a verificar na implementação, pelo ensaio). **Correção:** dizer na spec quem avisa, verificar na ARA08 e na ARA13, ou tirar a frase e registrar a pendência.

### G0028-13 (baixa): o estado da REQ e o acesso de leitura ampliado

- Autor da nota de texto fixo nos itens alheios: o gatilho `trg_notas_publicas_autor` preenche `autor_id` com `auth.uid()` mesmo quando a função grava nulo, então o outro grupo e o solicitante veem o nome de quem cancelou. Dizer se é o desejado. A nota não atende relógio de resposta (nenhum gatilho em `notas_publicas` o faz).
- `ler_ritm_do_atendimento` devolve "REQ (número e data)". Manter assim e escrever que o **estado** da REQ nunca sai nela nem no retorno do cancelamento: depois de cancelar tudo o que vê, uma REQ ainda `aberta` revela que há outros itens (RN-115, D-3).
- A função aceita `administrador` e `auditor`, mas a página exige papel de atendimento (403). Ou a função segue a página, ou a spec diz quem a consome.
- "Seguir a regra da spec 0023 (trilha da tentativa e do acesso), a verificar": a 0023 decidiu não gravar a tentativa sobre sensível. Escrever o que a leitura do aprovador e da delegada grava, ou registrar na pendência da trilha.

### G0028-14 (baixa): contratos a fechar

- A RF-RA13 só descreve "já decidida". Falta o texto da APR cancelada (decisão do nível já tomada, item cancelado, repasse).
- O RNF diz que nenhuma função devolve id interno, mas `decidirAprovacao` recebe `aprovacaoId`. Dizer que o id da APR sai nas duas leituras.
- A RN-403 inclui os anexos do formulário; a RF-RA14 não os cita.
- O par (mesmo agente, mesmo solicitante) da chave idempotente precisa vir de `tarefas.aberto_por_id` e `solicitante_id` da REQ, e o mesmo `P0002` para os demais.

## 3. Migrações e R10

As cinco migrações são aditivas. A migração 1 endurece duas funções sem chamador em `lib/` e `app/`: o R10 se mantém. As cópias pedidas pelos achados (`criar_aprovacoes_nivel`, `repassar_aprovacoes`, `envolvido_no_registro`, `decidir_aprovacao`) precisam partir da cópia vigente de cada uma, com a mesma assinatura. Conferir no `provar-regressao.sh` antes de cada uma: a Prova 8 é o caso já achado (G0028-01); a Prova 25 remove `20261217100500`, de onde parte `repassar_aprovacoes` (a correção R0017-04). Uma cópia nova devolve essa correção e faz a Prova 25 passar no vazio: a cópia vai em migração própria, que a Prova 25 passa a remover também.

## 4. Evidências

Banco: Postgres 16 local temporário com `stubs.sql`, as migrações da base e as fixtures do ensaio, mais cinco pessoas fictícias e um RITM com duas APR de titulares diferentes.

**E1. Segundo fator em `cabecalho_requisicao`.** Com `mfa_obrigatorio_papeis = {solicitante}` e sessão `aal1` da dona do pedido: `select` em `public.tarefas` devolve 0 linhas; `cabecalho_requisicao` devolve 1. `resumo_tarefas_irmas` tem o mesmo corpo sem a conferência (leitura de `20261205120900`; não executada).

**E2. Delegação sobre APR decidida.** APR criada há 200 dias e decidida há 100; delegação criada agora por um dia: `privado.delegacao_cobre` devolve verdadeiro.

**E3. Deadlock.** Uma terceira sessão segurou a linha do RITM por 3 s para alargar a janela. (a) `qualquer_um`: as duas titulares chamam `decidir_aprovacao`; uma recebe `40P01`, a outra grava. (b) `todos`: um `update` de estado para `cancelado` pelo dono do banco (o mesmo caminho de gatilho do cancelamento) contra `decidir_aprovacao`; a decisão recebe `40P01`, o cancelamento grava.

**E4. Titular com APR cancelada.** Sessão da titular (só papel `solicitante`) depois de a APR dela ir a `cancelada`: 1 linha em `tarefas`, `itens_requisicao`, `notas_publicas` e `eventos_atividade`, 2 em `aprovacoes`, 1 no `cabecalho_requisicao`, 0 em `notas_privadas`.

Nenhum comando contra Supabase ou Vercel reais. Não foram executados: o caminho de `resumo_tarefas_irmas` sem segundo fator, o cenário da APR presa (sai do código lido) e o envio de avisos.

## 5. Condições para a implementação

A spec é aprovada quando uma emenda, antes do primeiro commit de código da entrega indicada, trouxer:

- **C1** (entrega A; G0028-03): o que a delegada lê por estado e nível, a regra para sensível, as verificações e a prova.
- **C2** (entrega A; G0028-05): a ordem de travas REQ, RITM, APR, ou a tradução de `40P01`, com a verificação de duas conexões.
- **C3** (entrega A; G0028-06, G0028-11, G0028-14): uma verificação de segundo fator por função com controle em `aal2`, as provas que faltam em cada entrega, o foco fora do botão e os contratos.
- **C4** (entrega A; G0028-09): o texto da P-540, da divergência 11, da RF-RA14 e da D-4 ajustado ao que a RLS já dá ao titular.
- **C5** (entrega B; G0028-02): as guardas do cancelamento na ordem, a recusa do conjunto vazio e as provas no lugar da 217.
- **C6** (entrega C; G0028-01): a exclusão de quem abriu na criação e no repasse, a Prova 8 ajustada, o alcance de `informar_nao_atendido` e as três verificações.
- **C7** (entrega C; G0028-04, G0028-07, G0028-08, G0028-10): o portal, a paridade pela submissão, o lote, o beneficiário diferente de quem abre, o item fora do público limitado ao que o agente vê, a regra do sensível e o teto no banco com o número.
- **C8** (entregas B e C; G0028-12, G0028-13): os ajustes baixos, ou cada um registrado como risco aceito pelo orquestrador com o motivo.

A revisão de código de cada entrega (R19) confere as condições dela no código, no ensaio e na saída de `npm run db:ensaio:regressao`.

## 6. Pendências propostas

| Texto proposto | Origem |
| --- | --- |
| Decidir se o aprovador titular perde a leitura do registro quando a APR dele é cancelada ou repassada. | G0028-09 |
| Aviso aos grupos das SCTASK canceladas em atendimento ou em espera (RN-120). | G0028-12 |
