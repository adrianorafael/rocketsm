# Revisão de segurança da 0.25.0 à 0.29.0 e da leva A2 da spec 0024

Esta revisão junta a primeira parte (0.25.0 e 0.26.0, antes em `revisao-0.26.0.md`, mantida como estava) e a ampliação pedida depois: 0.27.0 (spec 0028, entrega B, `7564cb5`), 0.28.0 (spec 0029, fase B, `7057004`), as telas de mudança da spec 0026 (`1e0d78d`, a sair como 0.29.0) e a leva A2 da spec 0024 no ramo `worktree-agent-a32f5520c6de7f9ed` (`ae13a29`, sobre `1e0d78d`). Os achados da primeira parte são R0260-nn; os da ampliação, R0290-nn.

Revisor: agente de segurança do squad, sem participação na escrita das duas versões (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001).

Objeto, na árvore `6cc1a7e`:

- **0.25.0:** commit `0aaae96`, spec 0029, fase A (base de conhecimento de quem atende), com o parecer `docs/09-seguranca/revisao-spec-0029.md` (condições C3 a C7, C10 e C11);
- **0.26.0:** commit `8ba7209` e o `6cc1a7e`, spec 0024, leva A1 (guardas e vínculos do incidente), com o parecer `docs/09-seguranca/revisao-spec-0024.md` (condições C1 a C9, C16, C17 e a decisão do cancelamento do reaberto).

Os ids são R0260-nn. Nada rodou contra Supabase ou Vercel reais. "Executado" quer dizer num Postgres 16 local com os stubs do ensaio, ou no Node; "lido", só pelo código. O comportamento num projeto hospedado continua **a verificar** (R4).

## 1. Veredito

| Versão | Veredito | Achados |
| --- | --- | --- |
| 0.25.0 (`0aaae96`) | **Segue ao portão de release** | R0260-01 (corrigido na 0.28.0) e R0260-02 |
| 0.26.0 (`6cc1a7e`) | **Segue ao portão de release** | R0260-03 a R0260-06 |
| 0.27.0 (`7564cb5`) | **Segue ao portão de release** | nenhum novo |
| 0.28.0 (`7057004`) | **Segue ao portão de release, com ressalva:** o R0290-01 deve ser corrigido antes de uma instalação real com registros sensíveis | R0290-01 e R0290-02 |
| Telas da spec 0026, futura 0.29.0 (`1e0d78d`) | **Segue ao portão de release, com ressalva:** o R0290-04 deve ser corrigido antes de uma instalação real com mudanças sensíveis | R0290-04 e R0290-05 |
| Leva A2 da spec 0024 (`ae13a29`) | **Aprovada para o merge** | R0290-03 |

| Severidade | Quantidade | Ids |
| --- | --- | --- |
| Crítica ou alta | 0 | |
| Média | 3 (uma já corrigida) | R0290-01 e R0290-04; R0260-01 (corrigido) |
| Baixa | 8 | R0260-02 a R0260-06, R0290-02, R0290-03, R0290-05 |

Os vereditos valem para o que a seção 2 diz que foi rodado ou lido. A regressão inteira e o e2e inteiro são do ponto de controle do orquestrador e **não** foram rodados por mim.

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npx vitest run`, `npm run scan` | saída 0 nos quatro (107 arquivos, 2115 testes) |
| `npm run db:ensaio` | 2842 de 2842 (bateria 479 de 479) |
| Provas 170 a 182, 230, 239, 245 a 249 e 284 a 299 | 35 pegam o furo com a lista exata (nas 175 a 182, 230 e 239, com a `ATD10` desconsiderada na comparação). Na 174 a AIN03a caiu como esperado e a `ATD10a` caiu junto (tempo), então o script a marcou como falha; não foi repetida |
| Ataques próprios pela Data API (sessões simuladas por `teste.como`) | seções 3 e 5 |
| Sabotagens próprias (ensaio inteiro em cada uma) | seção 4 |
| `renderizarMarkdown` com entradas hostis | R0260-01 |
| `npm run db:ensaio:regressao` inteira | **não rodada** |
| `E2E_SO_CONHECIMENTO=1 npm run test:e2e` | 333 verificações, nenhuma falha (inclui o CT-CO15 de status) |
| e2e inteiro e o do atendimento | **não rodados** |
| Entradas hostis em `renderizarMarkdown` (14, com as opções da prévia) | nenhuma gerou `script`, atributo de evento, `javascript:`, `data:` ou URL `//host`; a imagem externa saiu como link |

As execuções do ensaio rodaram com a máquina carregada (carga de 14 a 18 em 4 vCPU, com outras execuções ao mesmo tempo). Nessa condição a `ATD10a` (tempo da fila, spec 0023) falhou em algumas execuções, sem relação com o que era provado. Ela já consta como intermitente na seção de verificação da spec 0024; o efeito colateral é que `provar-regressao.sh`, que exige a lista exata, para na primeira prova em que ela falha (aconteceu na Prova 174).

| Ampliação, `1e0d78d`: `npm run teste:entrega` | saída 0 (116 arquivos, 2296 testes; ensaio 3035 de 3035) |
| Ampliação, `ae13a29`: `bash qa/banco/rodar.sh` | 3078 de 3078 |
| Ampliação, `ae13a29`: `npx vitest run` e `npm run typecheck` | 2322 testes em 120 arquivos, sem falhas; typecheck com saída 0 |
| Ampliação, `1e0d78d`: Prova 232 sozinha | ACO05, ACO05b e ACO06, como declarado |
| Ataques próprios à mudança sensível e ao Histórico da mudança | R0290-04 e R0290-05 |
| Ampliação, `ae13a29`: Provas 183 a 189, 280, 281 e 283, `PARALELO=1` | 10 de 10, cada uma com a lista exata |
| Ataques próprios à busca global (Data API, fixtures do incidente) | R0290-01 |
| Sabotagem da busca sem pré-filtro e sem `pode_ver_tarefa` | 3022 de 3035, ACO31a e ACO31b entre as falhas (R0290-02) |
| 15 entradas hostis e 10 de tamanho no `renderizarNota` | nenhuma gerou HTML ativo ou URL `//host`; a mais lenta levou 20 ms; saída até 3,2 vezes a entrada |
| Duas sessões: fechamento pelo tique e `responder_solucao_incidente`, nas duas ordens | tique primeiro: a pessoa recebe `40001` (tela de conflito); pessoa primeiro: o tique pula (`fechados: 0`) e o INC fica em atendimento |
| Objetos (função, política, gatilho, visão, restrição) definidos nas séries `20261228*` e `20261229*` e também em migração de `20261231` em diante (até `ae13a29`) | nenhum: a ordem de aplicação dessas séries não troca cópia vigente |

## 3. Achados

### R0260-01 (média, 0.25.0): a prévia e a página do artigo aceitam uma tabela que gera centenas de MB de HTML

`lib/dominio/conhecimento/markdown.ts`, função `tabela`: cada linha do corpo é completada até o número de colunas do cabeçalho, então a saída cresce com colunas vezes linhas. O teto da prévia (`TETO_DA_PREVIA`, 30.000 caracteres) limita a entrada, não a saída.

**Executado** (Node, máquina carregada):

| Entrada | Colunas | Saída | Tempo |
| --- | --- | --- | --- |
| 20.000 caracteres | 500 | 38 MB | 5 s |
| 30.000 caracteres | 2.500 | 169 MB | 27 s |

Cenário (lido): quem atende cola o texto no editor e abre "Prévia" (`previaDoArtigo`, até 20 por minuto por pessoa). Cada chamada ocupa a função por segundos e tenta devolver a saída inteira. Salvo como corpo (teto de 100.000), o mesmo texto é renderizado sem limite nenhum na página do artigo, na aba "Versões" e no portal (este, anterior à spec; visitante anônimo quando o artigo é público). Pela conta, 100.000 caracteres passam do tamanho máximo de uma string do V8 (não executado).

A PEND-508 e a PEND-565 já registram o limite de tabela e os colchetes (30.000 `[` levaram 1,2 s). O que falta é o efeito na 0.25.0: a seção 9 da spec 0029 diz que o teto e o limite "impedem a segunda porta sem controle", e não impedem.

**Correção proposta:** limitar colunas (por exemplo, 20) e o total de células em `renderizarMarkdown`, com teste de tamanho da saída para 30.000 e 100.000 caracteres. Vale para todos os usos.

**Situação na 0.28.0 (conferida na árvore `1e0d78d`): corrigido.** A tabela de 2500 colunas em 30 mil caracteres agora gera 250 KB em 57 ms (antes, 169 MB em 27 s), e a de 500 colunas, 248 KB em 40 ms.

### R0260-02 (baixa, 0.25.0): no conflito de versão, a pessoa não consegue ver o que a outra gravou sem perder o que digitou

Não há sobrescrita silenciosa (conferido pela leitura: a tela não adota a versão nova depois da recusa, e o segundo "Salvar" é recusado de novo). Mas o link "Abrir a versão atual em outra aba" leva à página do artigo, que num artigo publicado mostra só o corpo publicado e a faixa "Há um rascunho da versão N": a próxima versão que a outra pessoa salvou (`proximaVersaoHtml`) não é desenhada. Para vê-la é preciso recarregar o editor, o que descarta o texto digitado.

**Correção proposta:** desenhar a próxima versão na página do artigo para quem tem o conteúdo, ou fazer o link abrir o editor em outra aba.

### R0260-03 (baixa, 0.26.0): original cancelado deixa os duplicados fechados, sem aviso e sem solução

**Executado**, com um agente sozinho: registra um INC próprio, marca o incidente da solicitante como duplicado dele (`marcar_duplicado`) e cancela o original (`cancelar_registro`). Resultado: o da solicitante fica `fechado`, código `duplicado`, com a nota "Seu registro foi unificado ao INC0000002, que já trata o mesmo assunto."; o INC0000002 fica `cancelado`. O fechado não tem aresta de volta, e nada é propagado, porque só a resolução do original propaga.

Não amplia o poder do agente (ele já cancela um INC nunca reaberto). O problema é a informação: a pessoa fica com um texto que deixou de ser verdade. O mesmo acontece num cancelamento legítimo do original.

**Correção proposta:** ao cancelar um original com duplicados, gravar nota pública neles (texto fixo, "o registro que tratava este assunto foi cancelado, abra outro se precisar"), ou recusar o cancelamento pela sessão enquanto houver duplicado fechado. Decisão de produto.

### R0260-04 (baixa, 0.26.0): guardas do incidente sem verificação

Tiradas uma de cada vez, o ensaio passa (seção 4): a exigência de grupo e categoria para resolver, a de PRB no incidente grave (RF-IN42), a lista de tipos que `desfazer_vinculo` aceita a condição do destino e do lote de demonstração do mesmo `desfazer_vinculo`, e o filtro do lote no aviso aos gestores de mudança. O código vigente está certo (executado: grave sem problema e sem categoria saem com 23514; o caminho legítimo passa). O que falta é a prova de que continua lá.

**Executado** contra cada cópia sabotada, com um agente pela chamada direta: sem a exigência de grupo e categoria, um incidente sem categoria é resolvido; sem a de PRB, um grave é resolvido sem problema; sem a lista de tipos, `desfazer_vinculo` apaga o `resolve` (mudança para problema); sem a condição do destino, o agente apaga o vínculo com um destino sensível que não vê. Nas migrações vigentes as quatro tentativas são recusadas (23514, 23514, 23514 e P0002). Não são mutantes equivalentes. O filtro do lote no aviso não foi atacado.

**Correção proposta:** uma verificação para cada uma, com o controle legítimo, e a sua prova.

### R0260-05 (baixa, 0.26.0): a lista fechada da C17 não vê `MERGE`

A AIN10 procura `update`, `insert into` e `delete from` no `prosrc`. A lista é comparada por `esquema.nome`. **Executado** contra a mesma expressão: `merge into public.tarefas ...` não casa. Ficam de fora também o corpo `begin atomic` (`prosrc` vazio), o SQL dinâmico e a função nova sobrecarregada com o nome de uma listada (a lista é por nome). Hoje não há `merge` nem `begin atomic` nas funções de `public` e `privado` olhadas; o risco é a função futura passar calada.

**Correção proposta:** acrescentar `merge\s+into`, comparar por assinatura e tratar o `begin atomic` como a AVS05c faz.

### R0260-06 (baixa, 0.26.0): as migrações da 0.26.0 têm data anterior às já publicadas da 0.24.0 e da 0.25.0

As cinco são `20261229...`; a 0.24.0 entregou `20261231...` e a 0.25.0, `20270101...`. O ensaio aplica tudo do zero em ordem de nome, então não vê o caso. Num banco que já tenha a 0.25.0, `supabase db push` (o `npm run db:migrate`, sem `--include-all`) recusa arquivo anterior ao último aplicado: comportamento do CLI **a verificar**. Nenhum `create` de função, gatilho, visão ou política das cinco se repete nas posteriores (comparação por texto). Com as cinco renomeadas para o fim, as migrações aplicam duas vezes e o ensaio passa, mas as `AIN` não rodaram nesse arranjo (o `rodar.sh` as liga pelo nome do arquivo); a repetição com elas foi interrompida. Ainda não há projeto hospedado.

**Correção proposta:** antes do primeiro projeto, conferir o CLI; se recusar, renumerar as cinco para depois da última, ou registrar o `--include-all` no runbook. Daqui em diante, migração nova sempre depois da última.

**Ampliação:** o mesmo vale para as séries `20261228*` (spec 0026) e `20261229100500` a `100700` (leva A2), que entram depois de versões publicadas com data `20261231*` e `20270101*`. Nenhum objeto delas é redefinido nas posteriores.

## 3b. Achados da ampliação (R0290)

### R0290-01 (média, 0.28.0): a busca global conta, por diferença, os registros sensíveis que a pessoa não vê

**Onde:** `supabase/migrations/20270101100100_cria_busca_global.sql`, o teto de 100 chamadas a `pode_ver_tarefa` e `pode_ler_interno` por busca (`c_teto_de_chamadas`). Cada candidato que o pré-filtro deixa passar e a função recusa gasta uma chamada; o total e o `mais` saem do que sobrou.

**Cenário (executado, ataque próprio sobre as fixtures do incidente):** agente do grupo A, com `ler_todos` em incidente. Ele tem 90 incidentes como solicitante com a palavra `quaxor` no título (na fixture, gravados como dono; que a própria pessoa consiga criá-los pelo portal, com o limite de 30 por minuto, foi só lido). As iscas precisam ficar fora do alcance de atendimento dela, para cada uma gastar uma chamada. No grupo B há incidentes sensíveis, restritos ao grupo B, que ele não vê (`select` sob a RLS: 0).

| Termo | Incidentes sensíveis ocultos com o termo | `total` | `mais` |
| --- | --- | --- | --- |
| `plimor` (controle) | nenhum | 90 | falso |
| `quaxor` | 1, mais antigo que os dele | 90 | verdadeiro |
| `quaxor` | 3 mais novos e 1 mais antigo | **87** | verdadeiro |

A queda do `total` é o número exato de registros ocultos, mais novos, que casam o termo. A consulta é por prefixo, então a pessoa pode testar pedaços de nomes e de palavras do título e da descrição (RH, incidente de segurança). Sem as iscas, mais de 100 ocultos já dão `total` 0 com `mais` verdadeiro. O alcance que basta para o oculto virar candidato: `ler_todos` no tipo, acesso ao grupo e tipo do registro com o sensível restrito a outro grupo, ou o papel de gestor de mudanças (lido; só o primeiro foi executado).

A spec 0029 (seção 6.2 e PEND-569) exige que o termo que só casa em invisíveis responda vazio e sem `mais`; o ensaio (ACO29b e ACO29d) só usa invisíveis que o pré-filtro já tira, por isso passa.

**A nota privada também conta (executado):** o gestor de mudanças, com 90 iscas, busca `quaxor` e recebe `total` 90 sem `mais`; depois que uma CHG sensível restrita a outro grupo, que ele não vê, ganha uma nota privada com o termo, recebe `total` 89 com `mais`. O ramo de nota privada do pré-filtro também não olha o sensível.

**Severidade:** média, abaixo do G0026-02 (alta), porque não entrega id nem texto, pede dezenas de iscas e um alcance específico, e passa pelo limite de 60 por minuto. Sobe se o dono do produto considerar que nome ou palavra em título sensível é dado crítico.

**Correção:** tirar os sensíveis no próprio pré-filtro, antes dos tetos (a condição de `passa_trava_sensivel` escrita como predicado sobre a linha: responsável, grupo atribuído ou restrito, participante, grupo liberado, filha, pai ou auditor), de modo que a função só confirme o que já é visível; e uma verificação com ocultos sensíveis candidatos, com o controle do `total` e do `mais`.

### R0290-02 (baixa, 0.28.0): a ACO31 não tem prova, mas pode ter

**Onde:** `qa/banco/conhecimento-atendimento.sql` (ACO31a e ACO31b) e a PEND-569.

**Executado:** a Prova 232, que tira só o `pode_ver_tarefa` da busca, derruba ACO05, ACO05b e ACO06, e não a ACO31: o pré-filtro ainda exclui o item irmão (é o que a spec registra). Tirando as duas guardas juntas (pré-filtro e `pode_ver_tarefa`), o ensaio dá 3022 de 3035, com ACO31a e ACO31b entre as 13 falhas. Há precedente de prova que tira duas guardas (Prova 119). **Correção:** acrescentar essa prova, com a lista exata que o ensaio mostrar.

### R0290-03 (baixa, leva A2): o limite de 60 escritas deixa notas públicas de fora, e a recusa não vai ao log

**Onde:** `app/_acoes/atendimento.ts`, `semVaga`. Lido.

O limite cobre nota (nova, editada, excluída), vínculo e duplicado (PEND-511); desfazer vínculo fica de fora por decisão registrada. Também ficam de fora, sem registro, as ações do console que gravam nota pública: a pergunta da espera, a reabertura com motivo, a resolução, o "Não concluído" e o cancelamento do pedido com resposta. Só a espera com pergunta é repetível em laço (esperar, retomar, esperar). E a recusa por limite não grava linha de log: não há como ver o abuso nem calibrar o número. Pela Data API não há limite (risco aceito na própria PEND-511).

**Correção:** passar por `semVaga` a espera com pergunta (e, se o orquestrador quiser o limite sobre toda nota, as demais), e um `log.aviso` com o id de correlação na recusa; ou registrar as exclusões na PEND-511.

### R0290-04 (média, telas da spec 0026): o delegado lê os planos de uma mudança sensível pela Data API

**Onde:** `supabase/migrations/20261228100000_cria_leituras_de_mudanca_do_atendimento.sql`, `privado.aprova_a_mudanca`, usada pela política `mudancas_select` (20261228100200).

**Cenário (executado):** CHG sensível, restrita ao grupo A, aguardando aprovação; aprovadora titular com delegação vigente para um agente do grupo B. O delegado não vê o registro (`select` em `tarefas`: 0) e `ler_mudanca_do_atendimento` devolve nulo, mas `select justificativa, plano_implementacao from public.mudancas where id = ...` devolve o texto das duas colunas. A linha inteira sai do mesmo jeito. Antes da 0026 a política era `pode_ver_tarefa`, que não a entregava.

A spec 0026 (seção 14, decisão 2) manda o delegado ler a linha, sem falar do sensível. A regra que veio depois (PEND-549, spec 0028) nega ao delegado qualquer APR de registro sensível (`privado.papel_na_aprovacao`, `not t.sensivel`): ele não pode listar nem decidir, mas lê o plano. A função também não olha o estado da aprovação (lido): a leitura do titular continua depois da decisão, como a spec pede, e vale para APR de qualquer estado.

**Correção:** no ramo de `delegacao_cobre`, exigir que o registro não seja sensível (cópia nova de `aprova_a_mudanca`), com verificação e prova.

### R0290-05 (baixa, telas da spec 0026): o Histórico da mudança entrega o id de registro que a pessoa não vê

**Onde:** `public.ler_historico_de_mudanca`, linhas de `vinculos_tarefas`.

**Executado:** um INC sensível de outro grupo vinculado à CHG; quem lê a CHG e não vê o INC (`select` 0) recebe no Histórico a linha do vínculo com `origem_id` e `destino_id`. Saem só ids internos e o tipo do vínculo, sem número nem título. A lista de colunas é a da spec 0026, mas o Histórico do incidente, para o mesmo caso, omite a linha (condição C12 do G1 da 0024, `visivel`).

**Correção:** omitir a linha de vínculo cuja outra ponta a pessoa não vê, como no incidente.

## 4. Sabotagens próprias

Cada uma rodou o ensaio inteiro numa cópia das migrações. A `ATD10a`, quando falhou, foi desconsiderada (seção 2).

| Sabotagem | Resultado |
| --- | --- |
| `desfazer_vinculo` sem `usuario_ativo()` | passa (mutante equivalente: `pode_atender_tarefa` já exige conta ativa, lido) |
| `desfazer_vinculo` sem a condição do destino e do lote | passa (R0260-04) |
| `desfazer_vinculo` sem a lista de tipos | passa (R0260-04) |
| Resolução sem a exigência de grupo e categoria | passa (R0260-04) |
| Resolução sem a exigência de PRB no grave | passa (R0260-04) |
| Resolução sem recusar código de sistema | passa (`guardar_incidente` já recusa o código de sistema na sessão, lido) |
| Resolvido pode perder a categoria | cai AIN05d |
| Incidente nasce grave por agente | cai AIN07a |
| `avisar_no_app_mudanca_causadora` sem o filtro do lote de demonstração | passa (R0260-04) |

## 5. O que foi conferido e está correto

**0.26.0** (executado, salvo onde diz "lido")

- Solicitante e agente de outro grupo recebem 42501 ao vincular (`duplicado_de` nos dois sentidos, `causado_por`, `relacionado`) com alvo aberto, resolvido, já duplicado, sensível e mudança em rascunho: não há oráculo de estado (C16).
- Resolver sem código é recusado pela atualização direta, por `mudar_estado_registro` e depois de reabrir (o código antigo é limpo).
- Reaberto: o agente não cancela nem fecha como duplicado (42501).
- A coluna `piso_de_prioridade` não tem grant de inclusão, atualização nem leitura (`has_column_privilege` falso nos três) para a sessão; `service_role` não executa o job.
- O fechamento automático relê estado e prazo sob a trava, pulando linha travada (lido, com as Provas 175 e 289). A corrida entre o duplicado e a resolução do original e os duplicados cruzados estão no ensaio (AIN09).
- O texto da solução só é copiado para quem fechou como duplicado, e não sai de original sensível (lido).
- R10: o código da 0.25.0 já exige categoria para resolver (`lib/dominio/registros/maquina.ts`, guarda `categoria`; `resolverComCategoria` grava antes), o motivo `falhou` já existia em `MOTIVOS_PENDENTES`, e o ensaio das integrações passa com a guarda do código para o alerta (lido e ensaio).

**0.25.0** (lido, salvo onde diz "executado")

- Executado: rascunho de um agente não aparece para outro agente na lista, `ler_artigo` e `salvar_artigo` respondem como artigo inexistente (`P0002`) e `ler_versao_artigo` devolve nulo; o solicitante recebe 42501 na lista e nas opções, `P0002` no `ler_artigo` e nenhuma linha em `artigos`.
- Toda página do grupo chama a guarda antes de `params` e `searchParams`; não há `loading.tsx`; artigo invisível e inexistente caem no mesmo `notFound()`.
- A lista é `security definer` com sessão, MFA, papel, leitura interna por linha e lote, e conta o total depois dos filtros; a condição de lote é a mesma da restritiva de `artigos` (Provas 230, 245 a 247).
- As opções do editor filtram categoria pelo nível, portal por alcance e lote, e serviço pela mesma regra de `servicos` (Provas 239, 248 e 249).
- O editor abre na próxima versão, não abre sem o conteúdo dela nem com o problema invisível, cria o rascunho uma vez e adota a versão de cada ação.
- HTML só por `ConteudoDoArtigo` e `renderizarMarkdown`, com imagem externa como link na página, na prévia e nas versões. Sem `style` nem `dangerouslySetInnerHTML` novos.
- `definir_visibilidade_artigo` aceita pela chamada direta portal que a pessoa não alcança: registrado como PEND-568, sem achado novo.
- A prévia exige papel de quem escreve, confere o teto antes de renderizar e o limite falha fechado.
- Restaurar em artigo público pede a confirmação com os portais (só na tela, como a condição C7 pedia).

### Condições dos pareceres

| Condição | Situação |
| --- | --- |
| 0029 C3 a C6 | Cumpridas nos pontos lidos (ver R0260-02) |
| 0029 C7 | **Parcial:** o teto e o limite existem, mas não seguram a saída (R0260-01) |
| 0029 C10 | Cumprida no que foi lido: controles positivos na ACO, provas 245 a 249 separadas com lista exata, teste estático da guarda e sem `loading.tsx` (CT-CO15), guarda da prévia (CT-CO19) |
| 0029 C11 | Cumprida no que foi visto: `not-found` sem `<main>`, guarda antes de `params`, `search_path` vazio, revoke conferido por OID (ACO15), número canônico (lido); 404 pelo e2e da área |
| 0024 C1 a C6, C8, C14 (parte da A1) e C16 | Cumpridas nos pontos conferidos |
| 0024 C7 e C9 | Parcial: faltam verificações (R0260-04) |
| 0024 C17 | Cumprida, com o alcance do R0260-05 |
| Cancelamento do reaberto | Cumprida (coordenador ou administrador; Prova 298) |

### Ampliação: o que foi conferido

| Área | Conferido | Como |
| --- | --- | --- |
| Busca global (0.28.0) | Guardas (sessão ativa, MFA, papel), limite de 60 por minuto, entradas em listas fechadas, escape de `%`, `_` e barra no e-mail; nota oculta ou excluída não casa; nota privada exige leitura interna; nome do grupo só com o interno; artigos só publicados e legíveis; pessoas sem anonimizada nem telefone, inativa e id só para o administrador | Lido, mais o ensaio; o furo é o R0290-01 |
| Spec 0028, entrega B (0.27.0) | Prévia e cancelamento pelo agente: sessão, MFA, `pode_atender_tarefa`, lote; conjunto e versões conferidos sob trava; resposta de 10 a 2000 caracteres e motivo válido; item de outro grupo só ganha nota de texto fixo | Lido |
| Ordem das travas (0028) | Decisão, chat, cancelamento do item, da requisição e do pedido pelo agente travam o pedido antes do item. A spec 0028 documenta como resto o `cancelar_registro` e o `mudar_estado_registro` de um RITM. O cruzamento entre a conclusão de uma SCTASK (que sobe para o item e o pedido) e o cancelamento de cima para baixo **não foi exercitado**; o `40P01` é traduzido no cancelamento pelo agente (`lib/dados/atendimento.ts`) | Lido; nenhuma corrida executada por mim; Provas 225 e 311 a 315 não repetidas |
| Spec 0026, C1 | As quatro leituras novas exigem MFA e atendente | Lido |
| C2 | `conflitos_mudanca` só devolve ids a quem lê o interno; `salvar_mudanca` e `contexto_de_mudanca` filtram a lista | Lido |
| C3 | Os dois predicados de lote e os congelamentos e nomes fora para o perfil isolado | Lido |
| C4 | `ler_mudanca_do_atendimento` é `security invoker`: CHG invisível devolve nulo. `mudancas_select` segue a decisão da spec, com o furo do R0290-04 | Executado |
| C5 e C6 | **Não conferidas por mim:** a guarda da emergencial e as Provas 140 a 169 não foram abertas; ficam com o ensaio (que passou) e a regressão do ponto de controle | Não conferido |
| C7 | Lista fechada de colunas por tabela e máscara da LGPD; grupo conferido antes do insert; vínculo por número invisível recebe a mesma recusa do inexistente; `p_id_correlacao` repassado. Resta o R0290-05 | Lido e executado (vínculo) |
| C8 | Ajustes baixos; os residuais estão declarados na PEND-412 | Lido |
| Spec 0024, C10 | Perfil de nota fechado no parser; custo e saída dentro do pedido | Executado |
| C11 | Provas da A2 falham sem a correção | Executado (linha da seção 2) |
| C12 | O Histórico confere o lote, omite o vínculo cuja outra ponta a pessoa não lê e não resolve nomes de fora | Lido |
| C13 e C14 | Política restritiva só `for insert`; a nota "Solução: " não se edita nem se exclui; o solicitante edita a própria (decisão da spec) | Lido, AIN11 e AIN12 |
| C15 | `formatos_das_notas_do_incidente` repete as recusas da leitura do incidente e devolve nulo | Lido |
| Nota formatada fora da linha do tempo | Portal: `NotaFormatada` só para os ids marcados. Central de aprovações: texto com as marcas, escapado pelo React (PEND-513). E-mail: só `text`, sem HTML. O portão de nota privada compara também sem as marcas | Lido |

### Fora dos achados

- Incidente reaberto antes da migração 20261229100100 continua com o código e a solução da resolução anterior, que passam na guarda na resolução seguinte (lido; não há dado real hoje).
- A `ATD10a` passou a usar o menor de várias medidas na 0.28.0; a PEND-456 pode ser fechada se a regressão do ponto de controle não a repetir.
- `marcar_duplicado` cruzado em paralelo pode terminar em `40P01`, que o código traduz; `vincular_registros` não foi exercitado em paralelo.

## 6. Pendências propostas

| Proposta | Origem | Conteúdo |
| --- | --- | --- |
| PEND-450 | R0260-01 | Limite de colunas e de células em `renderizarMarkdown` (junto da PEND-508), antes de instalação real |
| PEND-451 | R0260-02 | Ver a próxima versão de outra pessoa sem perder o texto digitado |
| PEND-452 | R0260-03 | O que acontece com os duplicados quando o original é cancelado |
| PEND-453 | R0260-04 | Verificações e provas das guardas de resolução e de `desfazer_vinculo` |
| PEND-454 | R0260-05 | `MERGE`, assinatura e `begin atomic` na lista fechada da C17 |
| PEND-455 | R0260-06 | Ordem das migrações para o `db push` |
| PEND-456 | Seção 2 | `ATD10a` instável para a regressão inteira sob carga |
| PEND-457 | R0290-01 | Sensíveis fora já no pré-filtro da busca, com verificação de ocultos candidatos; antes de instalação real |
| PEND-458 | R0290-04 e R0290-05 | Delegado sem leitura de mudança sensível e vínculo invisível fora do Histórico da mudança; antes de instalação real |
| PEND-459 | R0290-02 e R0290-03 | Prova que tira as duas guardas da ACO31; limite e log das escritas do console. A faixa reservada acabou: se o orquestrador quiser uma pendência por achado, faltam dois números |

## 7. O que ficou sem revisar

- `npm run db:ensaio:regressao` inteira e o e2e inteiro (ponto de controle do orquestrador). A Prova 174, que parou por causa da `ATD10a`, não foi repetida sozinha.
- Telas da 0.27.0, da 0.28.0, da spec 0026 e da A2: nem no navegador, nem o e2e delas. Na A2 li as Server Actions do atendimento; as de busca e de mudança (`app/_acoes/busca.ts` e `mudancas.ts`) não foram lidas.
- Spec 0026, C5 e C6, e nenhuma prova de 140 a 169 executada por mim.
- Corridas: cancelamento contra conclusão de SCTASK e contra decisão; `vincular_registros` em paralelo.
- 0.25.0 com auditora e solicitante nas Server Actions além do que o e2e cobre.
- R0290-01 pelo acesso de grupo com sensível restrito (lido, não executado); R0290-04 com APR cancelada (lido).
