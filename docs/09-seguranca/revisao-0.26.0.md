# Revisão de segurança da 0.25.0 e da 0.26.0

Revisor: agente de segurança do squad, sem participação na escrita das duas versões (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001).

Objeto, na árvore `6cc1a7e`:

- **0.25.0:** commit `0aaae96`, spec 0029, fase A (base de conhecimento de quem atende), com o parecer `docs/09-seguranca/revisao-spec-0029.md` (condições C3 a C7, C10 e C11);
- **0.26.0:** commit `8ba7209` e o `6cc1a7e`, spec 0024, leva A1 (guardas e vínculos do incidente), com o parecer `docs/09-seguranca/revisao-spec-0024.md` (condições C1 a C9, C16, C17 e a decisão do cancelamento do reaberto).

Os ids são R0260-nn. Nada rodou contra Supabase ou Vercel reais. "Executado" quer dizer num Postgres 16 local com os stubs do ensaio, ou no Node; "lido", só pelo código. O comportamento num projeto hospedado continua **a verificar** (R4).

**Estado: rascunho.** A revisão foi interrompida antes do fim por decisão do dono do produto (reorganização dos agentes). O que foi verificado está abaixo; o que falta, na seção 7. O veredito é o do que foi visto até a parada.

## 1. Veredito

**0.25.0: segue ao portão de release.** A leitura, a escrita e a lista resistiram. O R0260-01 (média) não é regressão do portal, mas desmente a garantia da condição C7 e deve ser corrigido antes de uma instalação real, sobretudo com portal público.

**0.26.0: segue ao portão de release.** As guardas resistiram aos ataques pela Data API que foram tentados. Só há achados baixos.

| Severidade | Quantidade | Ids | Bloqueia |
| --- | --- | --- | --- |
| Crítica ou alta | 0 | | |
| Média | 1 | R0260-01 | não (ver acima) |
| Baixa | 5 | R0260-02 a R0260-06 | não |

| Versão | Achados |
| --- | --- |
| 0.25.0 | R0260-01 e R0260-02 |
| 0.26.0 | R0260-03 a R0260-06 |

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

### Fora dos achados

- Incidente reaberto antes da migração 20261229100100 continua com o código e a solução da resolução anterior, que passam na guarda na resolução seguinte (lido; não há dado real hoje).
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

## 7. O que falta revisar

- Veredito final e releitura das condições dos dois pareceres linha a linha (a tabela da seção 5 é do que foi lido).
- Tabelas "Focos pedidos que não viraram achado" e "Regressão", no formato da 0.24.0.
- Repetir a Prova 174 sozinha; `npm run db:ensaio:regressao` inteira.
- Ensaio com as cinco migrações da 0.26.0 por último, com as `AIN` ligadas (interrompido).
- e2e do atendimento (telas de vínculo, duplicado e resolução da 0.26.0, não lidas a fundo).
- 0.26.0: corrida entre o fechamento pelo tique e a ação da pessoa e `vincular_registros` em paralelo (só leitura ou não exercitado).
- 0.25.0: auditora e solicitante nas telas e nas Server Actions além do que o e2e cobre; histórico de versões pela chamada direta além do rascunho alheio; CSP com o contador do e2e não conferido por mim.
