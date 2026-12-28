# Spec: Requisições do lado do atendimento e central de aprovações

| | |
| --- | --- |
| **Spec** | `0028-requisicoes-do-agente-e-aprovacoes` |
| **Status** | aprovada com condições no G1 (`docs/09-seguranca/revisao-spec-0028.md`), emendada (seção "Emenda do G1"); decisões na seção 14 |
| **Autor** | analista de produto e arquiteto |
| **Data** | 2026-12-22 |
| **Versão alvo** | 0.24.0 (entrega A) e 0.27.0 (entrega B) |
| **Stack** | a mesma da spec 0023 (Next.js 16.5.0 App Router, React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7). Nenhuma dependência nova. Nenhuma API nova de Next.js ou do Supabase além das que o projeto já usa |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Levar ao código o que o servidor das specs 0007 (catálogo, carrinho e aprovações) e 0012 (repasse) já sabe fazer e que hoje não tem tela para quem atende nem para quem aprova:

1. **Central de aprovações** (TELA-022 e TELA-111, uma rota `/aprovacoes`, P-051): quem decide, com ou sem papel de atendimento.
2. **Uma aprovação** (TELA-042, `/aprovacoes/APRnnnnnnn`): a página que confirma a decisão.
3. **Detalhe do RITM** (TELA-105) no console, e o **cancelamento do pedido pelo agente** (TELA-130).
4. **Pedido em nome de outra pessoa** (TELA-118).
5. O que a spec 0026 deixou para cá: **o delegado e o aprovador do CAB sem papel de agente decidem pela central**, sem abrir a TELA-108 (PEND-403).

Princípio das specs de telas: **a tela é casca, a regra está no servidor**. Identidade só por `getClaims()`, papel só por `public.minha_autorizacao()`, gravação por Server Action e caso de uso, leitura por `lib/dados` com esquema Zod estrito.

### Divisão em entregas e estimativa

As seis telas não cabem numa leva. Uma spec, três entregas, cada uma com o seu portão de release (seção 15). Estimativa na mesma régua da spec 0023 (dias de squad):

| Entrega | Conteúdo | Estimativa |
| --- | --- | --- |
| 0028-A | Migrações 1 e 2, TELA-022, 111 e 042, moldura por perfil, link da moldura do console | 2,5 dias |
| 0028-B | Migrações 3 e 4, TELA-105 e 130 (depende da 0023 integrada) | 2,5 dias |
| 0028-C | Migração 5, TELA-118 | 2 dias |
| **Total** | | **7 dias** |

O restante da TELA-018 (PEND-376) **não cabe** e não entra (seção 3).

## 2. O que já existe e não se repete

| O que | Onde |
| --- | --- |
| `public.decidir_aprovacao(p_aprovacao_id, p_decisao, p_comentario)`: nível corrente, titular ou delegado, envolvido nunca decide, lote de demonstração, justificativa obrigatória quando o nível pede, rejeição com 10 caracteres, mesmo `P0002` para não existe, não é sua, já decidida e nível futuro; grava sempre `canal_decisao = 'app'` | migração `20261207100200` |
| `public.minhas_aprovacoes()`: só as pendentes (diretas e delegadas), sem resumo do pedido | spec 0007 |
| `public.criar_delegacao(...)` e `privado.delegacao_cobre(...)` (escopos aprovacoes, requisicoes, mudancas, itens) | spec 0007 |
| `privado.encerrar_abaixo_do_item`: RITM cancelado ou rejeitado cancela SCTASK abertas e APR pendentes | `20261207100200` |
| `public.cancelar_registro` (invoker, só quem atende o registro, motivo de `motivos_cancelamento` com uso `agente` ou `ambos`), `public.mudar_estado_registro`, `public.atribuir_registro` | specs 0004 e 0007 |
| `privado.pode_ver_tarefa` com a regra da RN-115, `public.cabecalho_requisicao`, `public.resumo_tarefas_irmas` | spec 0004 |
| Repasse de aprovação ao desativar o aprovador (RF-V07) | spec 0012 |
| Server Actions e casos de uso de aprovação em `app/_acoes/catalogo.ts` e `lib/casos-de-uso/catalogo/aprovacoes.ts` | spec 0007 |
| Console (moldura, `sessaoDoAtendimento`, 403 e 404, linha do tempo, editor de nota, diálogos TELA-121, 123 e 132, faixa de conflito) | spec 0023 (em andamento) |

## 3. Fora de escopo (recortado, com pendência proposta)

| Fica de fora | Motivo | Pendência |
| --- | --- | --- |
| Restante da TELA-018 (andamento, conversa, prazo e responsável por item, "Cancelar item", "Pedir cancelamento", "Não fui atendido") e detalhe do RITM no portal | Não cabe na estimativa; a leitura de forma fixa da spec 0025 continua servindo sem mudar de forma | PEND-376 (existente) |
| Correção de respostas do formulário ("Editar variáveis", RN-125, RF-063) | Pede função nova com trilha do valor anterior e nota automática | PEND-540 |
| SCTASK avulsa num RITM ("Criar tarefa avulsa", RN-116) | `criar_tarefa_filha` recusa `item_requisicao`; pede função nova | PEND-541 |
| "Ver no quadro" (kanban), abas Vínculos e Histórico do RITM | Telas que ainda não existem | PEND-542 |
| Detalhe da SCTASK (TELA-109) | A spec 0023 o atribuiu à 0024 | nenhuma nova |
| Aprovação avulsa (RN-410, RF-164) e aprovação de artigo KB (RF-172, fase 2) | Sem servidor; `aprovacoes` só liga a `tarefas` | PEND-543 |
| Lembrete, expiração e rejeição automática (RF-169, RN-413, RN-414) | Sem job; a tela só mostra o prazo e "Venceu em" | PEND-544 |
| Decisão em lote (RF-170) | O design não a desenha | PEND-545 |
| Criar e revogar delegação na tela (RF-168, "Meu perfil") | Não há tela de perfil; a central só mostra a delegação ativa | PEND-546 |
| Botões de decisão no cartão do Teams e link assinado do e-mail (RF-167, RF-384), com o canal correspondente gravado | Não existe o cartão nem o link (nenhum `lib/` ou migração monta URL de aprovação) | PEND-547 |

## 4. Requisitos funcionais

Numeração local `RF-RA`. A coluna de rastreio com os RF de produto está no fim.

### Central de aprovações (TELA-022 e TELA-111)

- **RF-RA01.** `/aprovacoes` abre para qualquer pessoa com sessão ativa (e segundo fator, quando o papel exige). Quem tem papel de atendimento vê a moldura do console; quem não tem, a moldura do portal (P-037, P-051). Sem aprovação nenhuma, a página mostra o vazio, nunca 403.
- **RF-RA02.** Abas `Pendentes`, `Decididas` e `Delegadas a mim`, na query string (`?aba=pendentes|decididas|delegadas`). "Delegadas a mim" é o recorte das pendentes em que a pessoa decide por delegação. A contagem aparece na aba.
- **RF-RA03.** Ordem das pendentes: prazo mais próximo primeiro (`prazo_em` crescente, nulos no fim), depois `criado_em` crescente. Decididas: `decidido_em` decrescente. Paginação por cursor, 25 por página.
- **RF-RA04.** Cada item traz o necessário para decidir sem sair da lista: número da APR e do registro, título, tipo, nível "N de M" (quando o fluxo permite saber M), prazo (com "Venceu em" quando passou, em texto e ícone), solicitante, beneficiário (RITM) ou risco e janela (CHG), até três respostas do formulário e "Delegada por <nome>" quando for o caso.
- **RF-RA05.** `Aprovar` grava com um clique, com confirmação curta quando a tecla de atalho é usada (seção 8, divergência 6), e anuncia "Aprovação registrada" sem tirar o foco da lista; o foco vai ao próximo pendente.
- **RF-RA06.** `Rejeitar` abre diálogo com motivo obrigatório (mínimo 10 caracteres, máximo 2000), botão padrão `Voltar`, Esc fecha e devolve o foco ao botão. Em 360 px o diálogo é de tela cheia.
- **RF-RA07.** Quando o nível exige justificativa, `Aprovar` também pede o texto, no mesmo diálogo com outro título.
- **RF-RA08.** Se a decisão volta `P0002` (já decidida, expirada por repasse, registro cancelado ou delegação encerrada), a tela relê a APR (RF-RA14) e troca os botões pelo estado atual; sem leitura possível, mostra "Esta aprovação não está mais disponível para você." e a retira da lista no próximo `refresh`.
- **RF-RA09.** Bloco `Delegação`: mostra a delegação ativa da própria pessoa (para quem e até quando) e a delegação recebida; sem link de criação nesta spec (PEND-546).
- **RF-RA10.** Atalhos `J`, `K`, `A`, `R` e `Enter` (TELA-111) valem só com o foco dentro da lista, nunca dentro de campo de texto ou diálogo, e a página os descreve em texto visível. `A` abre a confirmação em vez de decidir direto.
- **RF-RA11.** O indicador "Aprovações pendentes" da moldura do console (spec 0023, sem link) passa a levar a `/aprovacoes`; o cabeçalho do portal ganha o link "Aprovações" só quando há pendência ou alguma decisão passada. Desde a 0.43.5 (PEND-553), a existência vem de `public.tenho_aprovacoes`, que para na primeira aprovação encontrada, e não da contagem da central.

### Uma aprovação (TELA-042)

- **RF-RA12.** `/aprovacoes/APRnnnnnnn` mostra o que se aprova, para quem, quem pediu, quando, a justificativa e as respostas do formulário (RN-403), com o campo de comentário e os dois botões. **Abrir nunca decide** (o GET só lê; a decisão é Server Action por POST). O texto "Abrir esta página não decide nada: a decisão só vale quando você confirma." aparece em toda abertura, sem citar o Teams (divergência 5).
- **RF-RA13.** Depois de decidir: estado final, "Decisão: Aprovada por você agora" e "Ver minhas aprovações". Já decidida: "Esta aprovação já foi decidida em <data> por <nome>." sem botões (RN-411, RN-421). APR que a pessoa não pode ler: 404.
- **RF-RA14.** A tela e a função de leitura mostram ao aprovador número, título, item, solicitante, beneficiário, respostas do formulário, notas públicas e o histórico das outras aprovações do registro, nunca nota privada nem tarefa (RN-403). Na CHG: título, descrição, justificativa, tipo, risco, janela, planos de implementação, teste e reversão e o histórico (D-4). Esse limite é da tela e da pessoa delegada: o aprovador **titular** é participante do registro e lê pela RLS o que ela já dá (emenda, E4). Anexos do formulário: o servidor não os grava hoje (nada a mostrar).

### Detalhe do RITM (TELA-105)

- **RF-RA15.** `/requisicoes/RITMnnnnnnn` substitui a página "em construção" da spec 0023. Guarda `sessaoDoAtendimento()` (403 para quem não atende); RITM que a RLS esconde dá 404 (P-349).
- **RF-RA16.** Cabeçalho com número, estado, prioridade, título e as ações que o servidor permite: `Concluir item` (só sem SCTASK obrigatória aberta, RN-111, RN-117), `Não concluído` (com motivo), `Colocar em espera`, `Retomar`, `Atribuir`, `Assumir`, `Cancelar pedido`. Ação que o banco recusaria não aparece.
- **RF-RA17.** Aba `Detalhes`: beneficiário e solicitante, respostas do formulário com as perguntas da versão do RITM (`versao_formulario_id`), somente leitura, e o andamento das SCTASK. Painel de resumo: resolução (relógio), beneficiário, solicitante, número da REQ e data, item, grupo, responsável e aberto em.
- **RF-RA18.** Aba `Tarefas`: SCTASK na ordem do modelo com etapa, número, título, grupo, estado, responsável e prazo. SCTASK `pendente` aparece com "Aguardando <número>" e sem relógio (RF-066). SCTASK irmã que a pessoa não pode ver por inteiro aparece só com número, título, grupo, estado e etapa (RN-115), sem link.
- **RF-RA19.** Aba `Aprovações`: cada APR com número, nível, aprovador, estado, decisão, data, canal e "em delegação de" quando houver. Nota "A regra de aprovação vem do item de catálogo."
- **RF-RA20.** Abas `Atividade` e `SLA`: as mesmas da TELA-106 (spec 0023), com a regra de nota privada e pública do RITM (RN-115: quem atende só a SCTASK lê e escreve as duas).
- **RF-RA21.** Sobre os outros itens do mesmo pedido, a tela **nunca** diz quantos são nem que existem além do que a pessoa já pode ver: a lista "Outros itens deste pedido" traz só os RITM visíveis e some quando não há nenhum (RN-115, P-031).
- **RF-RA22.** Gravações reaproveitam `mudar_estado_registro`, `atribuir_registro`, `cancelar_registro` e `assumir_registro` (0023), com a versão (`40001`) e a faixa de conflito da 0023.

### Cancelamento pelo agente (TELA-130)

- **RF-RA23.** O botão `Cancelar pedido` no RITM abre o diálogo "Cancelar o pedido REQnnnnnnn?" com a lista dos itens **que a pessoa atende** e não são terminais, cada um com número, estado, beneficiário e o que acontece (tarefas abertas e aprovações pendentes canceladas, relógios param; tarefas concluídas e aprovações já decididas ficam, RN-120, RN-121). O botão traz a contagem ("Cancelar 3 itens").
- **RF-RA24.** Campos: `Motivo` (lista de `motivos_cancelamento` do tipo `item_requisicao` com uso `agente` ou `ambos`) e `Resposta ao solicitante` (obrigatória, 10 a 2000 caracteres), que vira **nota pública** em cada item cancelado (RN-127). Foco inicial no motivo, nunca no botão de perigo.
- **RF-RA25.** O diálogo mostra sempre, existam ou não outros itens: "Itens deste pedido atendidos por outros grupos continuam e recebem o seu pedido de cancelamento." O retorno cita apenas os itens cancelados (D-5).
- **RF-RA26.** O cancelamento é de uma transação (RN-119): tudo ou nada. Se o conjunto cancelável mudou desde que o diálogo abriu (item novo, estado, versão), a ação falha com a faixa de conflito e recarrega a lista; nada muda.

### Pedido em nome de outra pessoa (TELA-118)

- **RF-RA27.** `/requisicoes/registrar-pedido`, só `agente` e `coordenador` (403 para os demais). Um passo por vez: solicitante, item, formulário (o mesmo da TELA-014), confirmar.
- **RF-RA28.** Solicitante e, quando o item aceita (RN-059), beneficiário escolhidos por combobox de pessoas: busca a partir de 3 caracteres, no máximo 10 resultados, só ativos, sem anonimizados, do mesmo lote de demonstração, com nome e departamento.
- **RF-RA29.** A lista de itens é a que **o solicitante** vê e pode pedir (portal, público, "quem vê", "pode solicitar"), não a do agente. Item fora disso aparece, quando buscado, com o motivo e sem seguir (TELA-118, "item não permitido").
- **RF-RA30.** Ao enviar, o banco cria REQ e RITM com `solicitante_id` = pessoa escolhida, `aberto_por_id` = agente, `canal_abertura` = `agente` (o `check` de `20261205120200` já o aceita), aprovações e tarefas como na submissão normal, e registra na atividade "Pedido aberto por <agente> em nome de <pessoa>.". O solicitante é notificado. Chave de idempotência (RN-079).
- **RF-RA31.** Confirmação com o número da REQ e dos RITM e "O solicitante foi avisado.".

### Servidor que falta (migrações e camadas)

Cinco migrações, na ordem das entregas (seção 6). `lib/dados/aprovacoes.ts`, `lib/dados/requisicoes-atendimento.ts`, casos de uso em `lib/casos-de-uso/{aprovacoes,atendimento,pedido-em-nome}`, regras puras (texto do estado, atalhos, motivo) em `lib/dominio/`. Rotas novas em `lib/rotas.ts`: `aprovacoes`, `aprovacao` (por número), `pedido.registrar`; `requisicao` já existe na 0023. O grupo `app/(conta)/aprovacoes/` recebe a moldura por perfil.

## 5. Requisitos não funcionais

- Segundo fator onde o papel exige, no servidor **e** dentro de toda função `security definer` nova (a política restritiva não roda nelas).
- Funções de leitura `stable`, forma fixa, `null` quando a pessoa não pode ler (mesmo retorno para "não existe" e "não é sua").
- Nenhuma função devolve id de RITM, REQ, pessoa ou grupo que a pessoa não possa ver; identificadores de entrada são números de registro, nunca id interno escolhido pelo cliente, salvo pessoa (uuid do combobox), que o banco revalida.
- Limite de taxa (`lib/dados/limite.ts`) na busca de pessoas (30 por minuto), na lista de itens para o solicitante (60 por minuto) e na submissão em nome (o mesmo teto da submissão normal).
- Sem atributo `style`, sem `next/image`, sem `next/font`, sem script inline (CSP).
- Texto por `generateMetadata` depois da guarda; sem `loading.tsx` acima de página que responde 404 ou 403.

### Acessibilidade (WCAG 2.2 AA)

- Cada item da lista é um `article` com título em nível correto; os botões levam o nome do registro no nome acessível ("Aprovar APR0003310").
- Diálogos com foco preso, Esc fecha, foco devolvido; erro de campo com `aria-describedby` e anúncio.
- Atalhos de tecla única só com o foco na lista (critério 2.1.4); resultado anunciado em região viva montada desde o início.
- Alvo mínimo de 24 px; em 360 px sem rolagem horizontal; contraste nos dois temas.
- Estado nunca só por cor.

## 6. Modelo de dados

Sem tabela nova. Cinco migrações, todas compatíveis com o código anterior (R10: só funções novas ou funções recriadas com o mesmo retorno). Antes de recriar qualquer função, conferir em `qa/banco/provar-regressao.sh` que nenhuma prova a sabota (a verificar no início de cada entrega).

| Migração | Conteúdo |
| --- | --- |
| `20261231100000_fecha_segundo_fator_das_leituras_do_pedido.sql` | `cabecalho_requisicao` e `resumo_tarefas_irmas` passam a exigir `privado.usuario_ativo()` e `privado.mfa_satisfeito()`. Hoje são `security definer` e não conferem o segundo fator (lido em `20261205120900`; o defeito se confirma no ensaio) |
| `20261231100100_cria_leituras_de_aprovacao.sql` | `listar_minhas_aprovacoes`, `ler_aprovacao_para_decidir`, `ler_minha_delegacao` |
| `20261231100200_cria_leitura_do_ritm_do_atendimento.sql` | `ler_ritm_do_atendimento` |
| `20261231100300_cria_cancelamento_do_pedido_pelo_agente.sql` | `previa_do_cancelamento_pelo_agente`, `cancelar_pedido_pelo_agente` |
| `20261231100400_cria_pedido_em_nome.sql` | `buscar_pessoas_para_pedido`, `listar_itens_para_solicitante`, `formulario_do_item_para`, `submeter_pedido_em_nome`, auxiliar `privado.grupos_de(uuid)` |

### O que falta no servidor, função a função

| Função (todas em `public`, `security definer`, `set search_path = ''`, `revoke` de `public` e `anon`, `grant` a `authenticated`) | Guardas, na ordem | Devolve |
| --- | --- | --- |
| `listar_minhas_aprovacoes(p_aba text, p_cursor text)` | usuário ativo, segundo fator; só APR em que a pessoa é titular, delegada (`delegacao_cobre`) ou decisora; envolvido nunca; lote de demonstração | página de itens com o resumo do RF-RA04, contagem por aba e próximo cursor. Aba desconhecida: `22023` |
| `ler_aprovacao_para_decidir(p_numero text)` | as mesmas; a pessoa é `aprovador_id`, `delegado_de_id` ou delegada que cobre | objeto do RF-RA14, com `pode_decidir` e, se decidida, quem e quando; `null` em qualquer recusa |
| `ler_minha_delegacao()` | usuário ativo, segundo fator | a delegação ativa concedida e a recebida, com nome e fim; sem itens nem motivo de terceiros |
| `ler_ritm_do_atendimento(p_numero text)` | usuário ativo, segundo fator, papel `agente`, `coordenador` ou `gestor_de_mudancas` (ou `administrador` e `auditor`, só leitura), `privado.pode_ver_tarefa` no RITM, lote | cabeçalho, item, respostas com rótulos, beneficiário e solicitante, REQ (número e data), itens irmãos **visíveis**, SCTASK (completas ou resumo da RN-115), aprovações, `pode` (atender, assumir, concluir, cancelar, nota) e versão; `null` em recusa |
| `previa_do_cancelamento_pelo_agente(p_numero text)` | `pode_atender_tarefa` no RITM | os itens canceláveis (atendidos pela pessoa e não terminais), com número, estado, beneficiário e versão; `null` em recusa |
| `cancelar_pedido_pelo_agente(p_numero text, p_itens jsonb, p_motivo_id bigint, p_resposta text, p_id_correlacao uuid)` | recalcula o conjunto; trava os RITM da REQ por `for update` na ordem do id; `p_itens` (números e versões) precisa ser **igual** ao conjunto, senão `40001`; `motivo_cancelamento_valido(..., 'item_requisicao', 'agente', p_resposta)`; resposta de 10 a 2000 | números cancelados. Para os demais itens não terminais do pedido, nota pública de texto fixo ("Pedido de cancelamento registrado pela equipe de atendimento."), sem devolver nada sobre eles |
| `buscar_pessoas_para_pedido(p_termo text)` | papel `agente` ou `coordenador`; termo de 3 a 80 | até 10: id, nome, departamento. Sem e-mail |
| `listar_itens_para_solicitante(p_solicitante uuid, p_busca text)` | idem; pessoa ativa e do mesmo lote | itens com o motivo de indisponibilidade quando houver |
| `formulario_do_item_para(p_item_id bigint, p_solicitante uuid)` | idem; o item precisa estar na lista acima | mesma forma de `formulario_do_item`, avaliada para o solicitante |
| `submeter_pedido_em_nome(p_solicitante uuid, p_beneficiario uuid, p_item_id bigint, p_respostas jsonb, p_chave uuid, p_comentario text, p_id_correlacao uuid)` | idem; `pode solicitar` e `quem vê` reavaliados para o solicitante; RN-059 no beneficiário; `privado.validar_respostas`; limites RN-070; mesma transação | `{requisicao, itens}` como na submissão normal; chave repetida do mesmo agente e solicitante devolve a mesma REQ, de outro dá `P0002` |

`submeter_pedido_em_nome` não recria `submeter_carrinho`: reusa `privado.fluxo_do_item`, `criar_aprovacoes_nivel`, `criar_tarefas_item` e `detalhes_do_item`. A regra "pode solicitar" hoje vive em `meus_grupos()` de quem chama (`motivo_indisponivel` e `formulario_do_item`): o auxiliar `privado.grupos_de(uuid)` cria uma segunda porta, provada por paridade no ensaio (ARA12). Os auxiliares de `privado` não ganham `grant` a `authenticated` (as listas fechadas PRV12d e PRV12e não mudam).

**Autoaprovação do agente que abre em nome.** `privado.envolvido_no_registro` olha solicitante e beneficiário, não `aberto_por_id`. Um agente que abre o pedido em nome de outra pessoa e é o aprovador dela aprovaria o que ele mesmo pediu. A migração 5 acrescenta `aberto_por_id` ao envolvido quando difere do solicitante (decisão D-7; texto da emenda da RN-415 na seção 14).

**Tarefa de CAB e delegado.** Nada muda nas políticas de `tarefas`: o delegado e o aprovador sem papel de atendimento leem **só** pela função de aprovação (forma fixa), e a TELA-108 continua 404 para o delegado, como a spec 0026 decidiu.

### Ensaio e provas de regressão

Arquivo novo `qa/banco/requisicoes-atendimento.sql`, prefixo de UUID `c2900000`, antes do `configuracao.sql`. Verificações ARA:

| Verificação | Prova |
| --- | --- |
| ARA01 | Sessão em `aal1` de papel com segundo fator obrigatório não lê `cabecalho_requisicao`, `resumo_tarefas_irmas` nem função nova alguma |
| ARA02 | A central traz só as APR de titular e delegado; delegação fora do período, de outro escopo ou de nível futuro não aparece; envolvido nunca aparece |
| ARA03 | Outra pessoa lendo a APR por número recebe `null`; a decidida aparece a quem decidiu e ao titular substituído |
| ARA04 | A leitura do aprovador não traz nota privada, SCTASK nem id de grupo; nota oculta ou excluída fica de fora |
| ARA05 | Aprovador de CHG sem papel lê só a forma do CAB; a TELA-108 pela Data API continua vazia para o delegado |
| ARA06 | Agente só de SCTASK lê o RITM pai e, nas irmãs, só o resumo; o outro RITM da REQ dá `null` e não aparece em `itens_irmaos` |
| ARA07 | Solicitante, atendente de outro grupo e perfil de lote alheio recebem `null` |
| ARA08 | Cancelamento cancela só os itens atendidos, com SCTASK e APR pendentes; concluídos, aprovações decididas e itens de outros grupos continuam; os demais recebem a nota de texto fixo; o retorno não cita nenhum deles |
| ARA09 | Conjunto diferente do confirmado dá `40001` e nada muda (também com um item cancelado em paralelo) |
| ARA10 | Falha no último item desfaz todos (RN-119) |
| ARA11 | Só `agente` e `coordenador` buscam pessoas e abrem pedido em nome; a busca não devolve inativo, anonimizado nem de outro lote |
| ARA12 | Paridade: para cada par (pessoa, item) das fixtures, a lista e o formulário em nome concordam com o que a própria pessoa vê por `formulario_do_item` e `motivo_indisponivel` |
| ARA13 | Pedido em nome grava solicitante e `aberto_por`, cria aprovações e tarefas e recusa item fora do público da pessoa, mesmo que o agente o veja |
| ARA14 | Agente que abriu em nome não decide a aprovação do pedido (D-7); a APR vai ao substituto |

Provas (210 a 229 reservadas; cada uma sabota a linha e espera a verificação falhar; as linhas de forma fixa são escritas na implementação e anotadas no `AGENTS.md`):

| Prova | Sabotagem | Espera falhar |
| --- | --- | --- |
| 210 | Tira o segundo fator de `cabecalho_requisicao` e `resumo_tarefas_irmas` | ARA01 |
| 211 | Tira o segundo fator das três leituras de aprovação | ARA01 |
| 212 | Tira a guarda de titular ou delegado de `ler_aprovacao_para_decidir` | ARA03 |
| 213 | Tira o envolvido da lista | ARA02 |
| 214 | Troca o filtro de nota pública pela de notas todas, na leitura do aprovador | ARA04 |
| 215 | Tira `pode_ver_tarefa` de `ler_ritm_do_atendimento` | ARA06, ARA07 |
| 216 | Tira o filtro de visibilidade dos itens irmãos | ARA06 |
| 217 | Tira o papel da prévia e do cancelamento | ARA08, ARA07 |
| 218 | Cancela por `pode_ver_tarefa` em vez de `pode_atender_tarefa` | ARA08 |
| 219 | Tira a comparação do conjunto | ARA09 |
| 220 | Tira o papel da busca de pessoas | ARA11 |
| 221 | Avalia "pode solicitar" pelo agente em vez do solicitante | ARA12, ARA13 |
| 222 | Tira `aberto_por_id` do envolvido | ARA14 |

223 a 229 ficam livres para a revisão.

## 7. Telas e rotas

| Tela | Rota | Guarda | Moldura | Estados |
| --- | --- | --- | --- | --- |
| TELA-022 e 111 | `/aprovacoes` | sessão ativa e segundo fator | portal ou console (P-051) | carregando, vazio, erro, rejeitar com motivo |
| TELA-042 | `/aprovacoes/[numero]` | idem; 404 fora do alcance | idem | pendente, erro de comentário, aprovada, rejeitada, já decidida |
| TELA-105 | `/requisicoes/[numero]` | `sessaoDoAtendimento()`; 404 fora do alcance | console | carregando, erro, sem permissão, conflito |
| TELA-130 | diálogo em `/requisicoes/[numero]` | `pode_atender_tarefa` | console | motivo vazio, erro, conflito |
| TELA-118 | `/requisicoes/registrar-pedido` (rota proposta; o mapa não define) | `agente` ou `coordenador` (403) | console | sem resultado, item não permitido, enviado |

A rota estática `registrar-pedido` vence a dinâmica `[numero]` no App Router (a verificar em `node_modules/next/dist/docs/` na entrega 0028-C).

## 8. Regras de negócio e divergências

| # | Divergência | O que se propõe |
| --- | --- | --- |
| 1 | Os protótipos da TELA-105 e 130 mostram "5 itens", os números de itens de outras pessoas e "Outros 2 itens são de outros grupos": contradiz a RN-115 e o P-031 (nem existência nem contagem) | A RN vence: só o que a pessoa vê; texto genérico no diálogo |
| 2 | TELA-130 tem um campo livre "Motivo"; o servidor exige `motivo_id` de lista | Lista mais "Resposta ao solicitante" (RF-RA24) |
| 3 | TELA-022 diz que o RITM rejeitado "será cancelado"; a RN-105 e o banco dizem `rejeitado` | Texto "O RITM será rejeitado." |
| 4 | RF-170 manda ordenar por antiguidade; TELA-111 ordena por expiração | Expiração (é o que urge); a antiguidade desempata |
| 5 | TELA-042 afirma "Você chegou pelo botão do Microsoft Teams" e grava canal Teams (RN-427); o cartão não existe e o parâmetro de URL é forjável | Não cita o canal; grava `app` (D-2) |
| 6 | TELA-111 dá `A` como aprovação direta; a decisão é imutável (RN-411) | `A` abre a confirmação |
| 7 | TELA-105 desenha "Editar variáveis", "Criar tarefa avulsa" e "Ver no quadro" | Fora desta spec (PEND-540 a 542) |
| 8 | TELA-111 mostra um item de artigo (KB) | Fora (PEND-543) |
| 9 | RF-065 diz "solicitante e beneficiário" na nota de rejeição; o banco já grava a nota pública | Sem mudança; a central só mostra o efeito |
| 10 | TELA-022 e TELA-111 têm abas diferentes ("Decididas" e "Decididas por mim") | Três abas na mesma rota; a moldura muda, o conteúdo não |
| 11 | RF-164 diz que o aprovador "passa a ver o registro"; o titular vê pela RLS (é participante), mas a pessoa delegada não é participante e não vê o RITM nem a CHG | A delegada lê só pela função de forma fixa; a RLS não muda |

Texto proposto para `docs/11-design/mapa-de-telas.md` (não editado aqui): na TELA-105, "Outros itens do pedido aparecem só para quem pode vê-los"; na TELA-130, o campo "Motivo (lista)" e "Resposta ao solicitante", e sem contagem de itens de outros grupos.

## 9. Segurança

- **Ameaça principal: vazar o pedido de outra pessoa.** Toda leitura nova tem forma fixa, guarda própria (papel, segundo fator, visibilidade, lote) e `null` uniforme; nada é montado no TypeScript a partir de consulta ampla.
- **Falsificação de decisão:** a decisão continua só em `decidir_aprovacao`; a central não grava. `GET` nunca decide; a Server Action confere a origem (Next).
- **Canal:** nenhum canal vem do cliente.
- **Autoaprovação:** RN-415 e D-7; o envolvido é reconferido no banco na decisão.
- **Enumeração de pessoas:** busca só para atendente, mínimo de 3 caracteres, teto, sem e-mail, com limite de taxa. Escolher um solicitante revela ao atendente quais itens ele pode pedir: aceito e registrado em log (`pedido_em_nome.itens_listados`, sem o nome).
- **Trilha:** cancelamento e pedido em nome vão para a auditoria e a atividade com o agente como ator. Leitura de registro sensível por aprovador ou delegado: seguir a regra da spec 0023 (trilha da tentativa e do acesso), a verificar o que ela gravou.
- **CTRL-001:** RLS intacta; a conferência no servidor é a função `security definer` de cada leitura e escrita.
- **Revisão adversarial:** a Segurança relê as dez funções novas antes do merge de cada entrega.

## 10. Critérios de aceite

1. **Dado** Henrique, gestor sem papel de agente, com a APR do RITM de Bruno pendente, **Quando** abre `/aprovacoes`, **Então** vê a moldura do portal, o item com as respostas e o prazo, e decide sem abrir outra tela.
2. **Dado** a mesma APR, **Quando** ele rejeita sem motivo ou com 5 caracteres, **Então** o diálogo pede o motivo e nada é gravado; com o motivo, o RITM vai a `rejeitado`, sem SCTASK, e a nota pública aparece ao solicitante.
3. **Dado** Ana delegada de Henrique, **Quando** abre "Delegadas a mim", **Então** vê "Delegada por Henrique Lopes", decide, e a APR registra Ana como aprovadora em delegação.
4. **Dado** um membro do CAB sem papel de atendimento com APR de uma CHG, **Quando** abre a central, **Então** vê risco, janela e planos e aprova; a TELA-108 continua fechada para ele.
5. **Dado** uma APR já decidida por outro, **Quando** abre pelo número, **Então** vê quem decidiu e quando, sem botões; **Quando** outra pessoa qualquer abre o mesmo número, **Então** 404.
6. **Dado** Débora, só do grupo de uma SCTASK, **Quando** abre o RITM, **Então** vê as respostas, as notas e o resumo das irmãs, e nada dos outros itens do pedido, na tela e na chamada direta à API.
7. **Dado** o pedido com três itens, dois do grupo de Rafael, **Quando** Rafael cancela o pedido, **Então** os dois vão a `cancelado` com as tarefas e aprovações, o terceiro continua e recebe a nota de texto fixo, e Rafael não recebe o número dele.
8. **Dado** um item cancelado por outra pessoa entre a abertura do diálogo e o clique, **Quando** confirma, **Então** nada muda e a lista recarrega.
9. **Dado** Rafael ao telefone com Carla, **Quando** abre "Mouse sem fio" em nome dela, **Então** a REQ mostra Carla como solicitante, a atividade registra Rafael como autor, Carla é notificada e o item fora do público de Carla não pode ser enviado.
10. **Dado** o mesmo pedido com Rafael gestor de Carla, **Quando** a aprovação é criada, **Então** ela não vai a Rafael (D-7).

## 11. Casos de teste

| Caso | Nível | O que prova |
| --- | --- | --- |
| CT-RA01 | unitário | Texto e ordem das abas, prazo vencido, "N de M" |
| CT-RA02 | unitário | Atalhos: ignorados em campo e diálogo; `A` pede confirmação |
| CT-RA03 | unitário | Esquemas Zod estritos das leituras; chave a mais ou faltando falha |
| CT-RA04 | unitário | Motivo de rejeição e de cancelamento (limites) na porta TypeScript |
| CT-RA05 | integração (ensaio) | ARA01 a ARA05 |
| CT-RA06 | integração (ensaio) | ARA06 e ARA07 |
| CT-RA07 | integração (ensaio) | ARA08 a ARA10 |
| CT-RA08 | integração (ensaio) | ARA11 a ARA14 |
| CT-RA09 | e2e | Critérios 1 a 3 na moldura do portal |
| CT-RA10 | e2e | Central na moldura do console e CAB sem papel (critério 4) |
| CT-RA11 | e2e | TELA-042: GET não decide; já decidida; 404 |
| CT-RA12 | e2e | TELA-105: ações por sinal, abas, sonda de 404 e 403, nada de itens irmãos ocultos no HTML e no payload |
| CT-RA13 | e2e | TELA-130: motivo vazio, conflito, contagem |
| CT-RA14 | e2e | TELA-118: item não permitido, envio, confirmação |
| CT-RA15 | e2e | axe (claro e escuro), 360 px, violações de CSP zero, só teclado |

### O que o Supabase falso ganha

Falso próprio (`tests/e2e/requisicoes-atendimento-falso.mjs`) com as dez funções nos formatos dos esquemas, um aprovador sem papel, um delegado, um membro do CAB, um agente só de SCTASK, um pedido com três itens de grupos diferentes e uma APR já decidida; `E2E_SO_REQUISICOES=1` roda só esta parte.

## 12. Impacto na documentação e no release

`AGENTS.md` (armadilhas das funções novas e das linhas de forma fixa), `docs/` (RF e RN afetados pelas divergências, depois de aprovadas), `CHANGELOG`, `version` e a lista de comandos (contagem de verificações e provas). Sem variável de ambiente nova. Nenhuma dependência nova. Texto de RN nova sobre autoaprovação do agente que abre em nome (RN-415) e sobre o cancelamento pelo agente (RN-119).

## 13. Evidências

A preencher em cada entrega: saída de `npm run lint && npm run typecheck && npm test && npm run build`, `npm run db:ensaio` e `db:ensaio:regressao`, `npm run scan`, `npm run test:e2e`, e as capturas nos dois temas e em 360 px.

## 14. Decisões

Decididas em 2026-12-22 pelo orquestrador por delegação do PO: as dez recomendações foram aceitas como escritas.

| # | Decisão | Escolha |
| --- | --- | --- |
| D-1 | Uma spec em três entregas (A aprovações, B RITM e cancelamento, C pedido em nome), ou três specs | Uma spec, três entregas; A primeiro, pois destrava o delegado e o CAB (PEND-403) sem depender da 0023 inteira |
| D-2 | Canal da decisão no link do Teams: gravar `app` agora ou criar parâmetro | Gravar `app`; o canal só vira `teams` ou `email` com o link assinado e de uso único (PEND-547). Parâmetro do cliente não é prova |
| D-3 | Outros itens do mesmo pedido no RITM e no diálogo | Só o que a pessoa vê, texto genérico, sem contagem (RN-115) |
| D-4 | O que o aprovador do CAB sem papel de atendimento lê | Na tela e na função: título, descrição, justificativa, tipo, risco, janela, três planos e histórico de aprovações, sem notas, CTASK nem vínculos. O titular segue também a RLS (ajuste do G1, G0028-09) |
| D-5 | Os itens de outros grupos recebem o pedido de cancelamento do agente? | Sim (RF-060), com texto fixo, nunca a resposta livre do agente, e sem informar ao agente que existem |
| D-6 | Variáveis do RITM, SCTASK avulsa e quadro | Fora (PEND-540 a 542) |
| D-7 | Quem abriu em nome pode aprovar o próprio pedido? | Não: acrescentar `aberto_por_id` ao envolvido quando difere do solicitante, e emendar a RN-415 |
| D-8 | Aprovação pela tecla `A` sem confirmação, como no desenho | Com confirmação |
| D-9 | Portal da moldura de quem não atende e tem vários portais | O portal que `lerPortalDeEntrada` já escolhe em `app/page.tsx`; sem portal, moldura sem seletor |
| D-10 | Pedido em nome aceita vários itens (carrinho) | Um item por envio nesta spec; carrinho em nome fica para depois |

Texto proposto para a emenda da RN-415 (D-7), a aplicar em `docs/03-regras-de-negocio/aprovacoes-e-delegacao.md` (não editado aqui):

> Quem abre um pedido em nome de outra pessoa também está envolvido no registro: não decide a aprovação dele, nem por delegação. A aprovação segue para o substituto, pela mesma sequência desta regra.

## 15. Divisão em entregas

- **0028-A** (não depende da 0023, salvo o link da moldura): migrações 1 e 2, `lib/dados/aprovacoes.ts`, `/aprovacoes` e `/aprovacoes/[numero]`, moldura do portal, ARA01 a ARA06, ARA15 e ARA16, Provas 210 a 214 e 223 a 227 (a terceira migração e a do sensível fora da central, `20261231100160`, entraram pela emenda), CT-RA01 a 05, 09, 11 e 15 (CT-RA10, a moldura do console, vai com a B).
- **0028-B** (depois da 0023): migrações 3 e 4, TELA-105 e 130, ARA06 a ARA10, Provas 215 a 219, CT-RA06, 07, 12, 13.
- **0028-C** (depois da B): migração 5, TELA-118, ARA11 a ARA14, Provas 220 a 222, CT-RA08, 14.

## Emenda do G1

Parecer: `docs/09-seguranca/revisao-spec-0028.md` (aprovada com condições). Onde esta seção diverge do texto acima, vale esta seção. As decisões D-1 a D-10 não mudam; a D-4 só teve o texto ajustado (G0028-09).

| Achado | Condição | Como ficou |
| --- | --- | --- |
| G0028-01 | C6 (entrega C) | E6 |
| G0028-02 | C5 (entrega B) | E5 |
| G0028-03 | C1 (entrega A) | E1 |
| G0028-04 | C7 (entrega C) | E7 |
| G0028-05 | C2 (entrega A) | E2 |
| G0028-06 | C3 (entrega A) | E3 |
| G0028-07 | C7 (entrega C) | E7: beneficiário igual a quem abre é recusado |
| G0028-08 | C7 (entrega C) | E7: item fora do público só aparece a quem o agente vê |
| G0028-09 | C4 (entrega A) | E4 |
| G0028-10 | C7 (entrega C) | E7: teto no banco |
| G0028-11 | C3 (entrega A) | E3 |
| G0028-12 | C8 (B e C) | E8 |
| G0028-13 | C8 (B e C) | E8 |
| G0028-14 | C3 (entrega A) | E3 |

### E1. O que a pessoa delegada lê e decide (C1)

- A delegada lê, lista e decide pela central só APR `pendente`, do nível corrente e coberta pela delegação vigente. APR decidida: só se ela mesma a decidiu (é o `aprovador_id`). Cancelada ou de nível futuro: nunca pela delegação.
- O titular (`aprovador_id`) e o titular substituído (`delegado_de_id`) continuam lendo as suas em qualquer estado. Para eles, a cancelada sai com o estado e um motivo de lista fechada (decisão do nível já tomada, registro encerrado, outro), sem botões; a de nível futuro sai com `pode_decidir` falso.
- **Registro sensível: a delegada não lê nem decide** (a RN-030 não é emendada). A recusa vale na leitura, na lista e em `decidir_aprovacao` (mesmo `P0002`). O mesmo vale em `minhas_aprovacoes` e em `decidir_aprovacao_pelo_chat` (`20261231100160`, PEND-549 fechada).
- Verificações: ARA02 (lista e decisão), ARA03 (decidida antiga, cancelada, nível futuro, período, escopo, sensível e envolvido, com controle positivo). Provas 223 (tira o estado da condição da delegação), 224 (tira o sensível) e 227 (tira a migração `20261231100160`; ARA02i e ARA02k).

### E2. Ordem de travas (C2)

`decidir_aprovacao` (cópia nova na migração `20261231100150`) confere sem travar, trava a REQ (quando o registro é um RITM), depois o RITM ou o registro, ambos `for no key update`, e só então a APR, relida com as mesmas condições. Duas decisões no mesmo nível deixam de fazer deadlock. `cancelar_registro` continua travando o RITM antes de a derivação atualizar a REQ: o cruzamento que sobra (decidir e cancelar o último item aberto ao mesmo tempo) devolve `40P01`, que a camada de dados traduz para "tente de novo" nas decisões. O cancelamento pelo agente (entrega B) trava a REQ primeiro. Verificação ARA15 com três conexões pelo `dblink`; Prova 225 (tira as duas travas).

### E3. Segundo fator, provas, foco e contratos (C3)

- Uma verificação de segundo fator por função (ARA01a a ARA01f), cada uma com `mfa_obrigatorio_papeis` preenchido, sessão `aal1` recusada e controle positivo em `aal2`.
- Provas da entrega A: 210 a 214, 223 a 226 (226 tira o lote de demonstração). A 227, antes da entrega C, passou à A (PEND-549). Entrega B: 215 a 219. Entrega C: 220 a 222, 228 e 229. Prova 214: a fixture tem nota privada, e a sabotagem a inclui na leitura.
- Depois de decidir, o foco vai ao **título** do próximo item, nunca a um botão; os botões ficam desabilitados enquanto a ação roda; atalhos e botões ignoram `event.repeat` (CT-RA02, CT-RA09).
- APR cancelada na TELA-042: "Esta aprovação foi cancelada." mais o motivo da lista fechada.
- O id interno da APR sai nas duas leituras (a Server Action recebe o **número** e relê antes de decidir; o `pode_decidir` e a justificativa vêm sempre do servidor, nunca do formulário).
- Anexos do formulário não existem no servidor (ver RF-RA14). O par da chave idempotente do pedido em nome vem de `tarefas.aberto_por_id` e `solicitante_id` da REQ, com o mesmo `P0002` para os demais (entrega C).
- A leitura do aprovador e da delegada **não grava trilha** (como a 0023 decidiu para a tentativa); registrado na PEND-550.

### E4. O titular e a RLS (C4)

O titular é gravado como participante `aprovador` e lê o registro pela Data API, inclusive depois de a APR ser cancelada ou repassada (RN-403: "o acesso dura enquanto a APR existir"). P-540, divergência 11, RF-RA14 e D-4 foram ajustados. Se o titular repassado deve perder o acesso fica na PEND-551.

### E5. Guardas do cancelamento pelo agente (C5, entrega B)

`p_numero` é o número do **RITM** nas duas funções. Ordem de `cancelar_pedido_pelo_agente`: usuário ativo; segundo fator; o RITM existe e a pessoa o atende (a REQ sai dele); lote; trava a REQ e depois os RITM; o conjunto recalculado vazio dá `P0002` antes de qualquer gravação; `p_itens` vazio dá `22023`; todas as recusas de alcance dão o mesmo `P0002`. A nota de texto fixo sai no máximo uma vez por chamada que cancelou algo. A Prova 217 passa a ser duas: tirar a recusa do conjunto vazio (217) e tirar o segundo fator (216, no lugar da sabotagem de itens irmãos, que vai para a 218), com o ataque dentro de um bloco desfeito. A ARA da leitura anota qual caso a Prova 215 espera (atendente de outro grupo) e tem um irmão visível não atendido e outro invisível.

### E6. Quem abriu em nome e a aprovação (C6, entrega C)

`aberto_por_id` (quando difere do solicitante) é excluído também em `criar_aprovacoes_nivel` e em `privado.repassar_aprovacoes`, não só em `envolvido_no_registro`. A cópia de `criar_aprovacoes_nivel` faz a Prova 8 trocar a linha nas duas cópias; a de `repassar_aprovacoes` vai em migração própria, que a Prova 25 passa a remover também. `informar_nao_atendido` mantém o alcance atual (solicitante ou beneficiário): quem abriu em nome não reabre. ARA14 vira três: nasce para o substituto; quem abriu não decide por delegação; o repasse não devolve a ele.

### E7. Pedido em nome (C7, entrega C)

- `p_portal_id` nas três funções de lista, formulário e submissão: o solicitante alcança o portal e o item está nele; `tarefas.portal_id` recebe o mesmo.
- Cada conferência de `submeter_carrinho` vale para o solicitante: portal ativo e público, item publicado, visível e solicitável, versão do formulário, respostas, quantidade, beneficiário ativo, repetido e RN-059, limite RN-070, modo maioria, e lote de agente, solicitante, beneficiário, item e portal (todos no mesmo ou nenhum), com prova própria.
- A paridade (ARA12) compara a lista e a **submissão** com o que a própria pessoa consegue por `submeter_carrinho`.
- `p_beneficiario = auth.uid()` é recusado.
- Item indisponível só aparece se o **agente** o vê (`pode_ver_item`); item sensível visível só ao solicitante entra na lista e no formulário só se o agente também o vê.
- Teto no banco: RN-772, 30 submissões por minuto, chave `submissao:<agente>`, por `privado.reservar_tentativa_de_limite`. As duas leituras ganham o mesmo mecanismo (60 por minuto) e viram `volatile`; o limite não é barreira contra enumeração (`perfis_select` já abre a lista a todo atendente).

### E8. Ajustes baixos (C8, entregas B e C)

- Aviso aos grupos das SCTASK canceladas (RN-120): fica registrado como PEND-552 (hoje nenhum caminho avisa).
- "O solicitante foi avisado." só entra na TELA-118 depois de o ensaio provar a notificação; sem isso, a frase vira "O pedido aparece em Minhas solicitações de <nome>.".
- O autor da nota de texto fixo é quem cancelou (o gatilho preenche); é o desejado, para o outro grupo saber com quem falar.
- O **estado** da REQ não sai de `ler_ritm_do_atendimento` nem do retorno do cancelamento.
- `ler_ritm_do_atendimento` segue a página: só papéis de atendimento (sem `administrador` e `auditor` avulsos).

Premissas e pendências novas da emenda: P-545 (pessoa delegada não lê nem decide registro sensível); PEND-549 (chat e `minhas_aprovacoes` com sensível por delegação, fechada na entrega A), PEND-550 (trilha da leitura do aprovador), PEND-551 (acesso do titular repassado), PEND-552 (aviso das SCTASK canceladas).

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | 2026-12-22 |
| **Por** | revisor de segurança e arquitetura (G1), com o orquestrador por delegação do PO |
| **Forma** | aprovada com condições (C1 a C8) |
| **Alterações pedidas** | as da emenda do G1 |

## Desvios

Entrega A, implementada em 2026-12-22:

1. **Moldura.** Sem a moldura do console (spec 0023, fora do ramo principal), `/aprovacoes` usa a do portal para todos; quem não alcança portal vê só o conteúdo. A moldura do console e o link do indicador (RF-RA11) passam para a entrega B (a 0023, versão 0.23.0, já está integrada neste ramo).
2. **Funções a mais.** `public.contar_minhas_aprovacoes` (abas e link do cabeçalho) e a migração `20261231100150` (decisão: ordem de travas e sensível por delegação).
3. **Sem `loading.tsx`.** O estado "carregando" da TELA-022 não tem esqueleto próprio (seção 5: nada acima de página que responde 404).
4. **Abas sem lista própria para o vencido.** O prazo vencido aparece em texto e ícone no item.
5. **Segunda página.** Só "Próxima página" (cursor); voltar é o botão do navegador.
6. **Testes.** CT-RA10 passa para a B (o aprovador do CAB sem papel, critério 4, fica provado só pelo ensaio, ARA05). O e2e não percorre a justificativa obrigatória, o prazo vencido, a segunda página nem a aprovação cancelada. Os efeitos no banco dos critérios 2 e 3 (RITM rejeitado, APR em delegação) são do ensaio do catálogo.
7. **Sensível por delegação fora da central (PEND-549, fechada).** A migração `20261231100160` copia `public.minhas_aprovacoes` e `public.decidir_aprovacao_pelo_chat` com a mesma regra de `decidir_aprovacao`: a pessoa delegada não lista nem decide APR de registro sensível; o titular continua listando e decidindo, também pelo chat. O papel de integração não chama `minhas_aprovacoes` (só `authenticated` a executa) e o chat decide pelo id, então não precisa ler nada a mais. ARA02i a ARA02m, Prova 227.
8. **PEND-553.** `contar_minhas_aprovacoes` roda em toda página do portal e avalia cada APR já decidida pela pessoa: o custo cresce com o histórico.

Entrega B, implementada em 2026-12-22 (além da emenda abaixo):

1. **Concluir item.** O botão só aparece sem nenhuma SCTASK aberta: a spec 0004 recusa a conclusão com qualquer filha aberta, obrigatória ou não (RF-RA16 dizia "obrigatória").
2. **Não concluído.** O motivo (mínimo de 10 caracteres) vai como resposta ao solicitante (nota pública), na mesma transação.
3. **Sem link na aba Aprovações.** O número da APR é texto: `/aprovacoes/[numero]` dá 404 a quem não aprova.
4. **Carregando.** A TELA-105 não tem esqueleto de página (nada acima de quem responde 404); só a linha do tempo usa `Suspense`.
5. **Falso do e2e.** As funções do RITM entram em `tests/e2e/atendimento-falso.mjs` e não num falso próprio; o fluxo roda com `E2E_SO_ATENDIMENTO=1`. Ações por sinal são provadas no unitário e no ensaio.
6. **CT-RA10.** O e2e prova a moldura do console e o link do indicador; o membro do CAB sem papel (critério 4) continua provado pelo ensaio (ARA05).

7. **Achados da revisão da 0.24.0, incluídos nesta entrega.** R0231-06 (PEND-444): ARA17 a ARA19, Provas 311 a 313. R0231-07 (PEND-445): `20261231100360` (o cancelamento do item trava o pedido antes), `20261231100370` (o chat na ordem da decisão), `40P01` traduzido nos cancelamentos do portal, ARA20 e ARA21, Provas 314 e 315; a Prova 227 passa a remover também a 370. Ficam `cancelar_registro` e `mudar_estado_registro` de um RITM, que travam o item antes do pedido (nenhuma tela os usa num item aguardando aprovação).

Verificação da entrega B: ver o CHANGELOG e o relatório da entrega.

### Desvios da entrega C

- Há uma RPC a mais, `listar_portais_para_solicitante`, que devolve também o nome do solicitante: a tela precisa do portal (E7) e não confia em nome vindo do endereço.
- `submeter_pedido_em_nome` recebe `p_portal_id` e `p_item_id`, sem quantidade (um item, quantidade 1) e devolve `{requisicao, itens, repetido}`, sem os aprovadores.
- A conferência de RPC da lista de itens deixa o item sensível de fora para quem não o vê, também quando só o solicitante vê.
- Os casos do ensaio chamam-se ARA22 (papel, busca e teto; o ARA11 da spec, porque ARA11 é o repasse da entrega B), ARA12, ARA13 e ARA14.
- A spec não descreve as sabotagens 228 e 229 da entrega C: a 229 implementada tira o lote de demonstração (a "prova própria" da E7). Provas além de 220, 221, 222 e 229: 380 (criação da aprovação), 381 (repasse), 382 ("não fui atendido"), 383 (papel no envio), 384 (quem abre como beneficiário) e 385 (teto). A 228 continua a da entrega B e passou a remover também a cópia nova do repasse, como a 25. A 8 sabota também a cópia nova de `criar_aprovacoes_nivel`.

## Emenda da entrega B (antes do código)

1. **PEND-555 (decisão do PO, alta).** O repasse de uma aprovação de registro sensível na desativação de quem aprova pula a delegação, como a RN-030: vale o substituto de `privado.substituto_aprovacao`, o gestor de mudanças ou o aviso de falta de substituto. Migração `20261231100350`, que copia `privado.repassar_aprovacoes` da cópia vigente (20261217100500) com a mesma assinatura e as mesmas chaves. Prova 228 (remove só essa migração); a Prova 25, que remove a 20261217100500, passa a remover também a 350.
2. **Numeração das provas.** A E5 deixa seis sabotagens para cinco números. A troca de `pode_atender_tarefa` por `pode_ver_tarefa` no cancelamento e na prévia, que era a antiga 218, vira a Prova 310 (os números 220 a 222 e 229 são da entrega C; a faixa 230 a 249 é da spec 0029).
3. **Numeração das verificações.** ARA06a e ARA06b já são da entrega A. A entrega B usa ARA07 (leitura do RITM), ARA08 a ARA10 (cancelamento) e ARA11 (repasse).
4. **Corte da leitura do RITM.** Além do papel de atendimento e de `pode_ver_tarefa`, a função exige `privado.pode_ler_interno` (como o console da 0023): quem só é solicitante, beneficiário ou aprovador do RITM, mesmo com papel de atendimento, recebe `null` e usa o portal.
5. **Cabeçalho do RITM.** Os relógios, a prioridade, o grupo e o responsável vêm de `ler_registro_do_atendimento` (0023); `ler_ritm_do_atendimento` traz o que é do item (perguntas, beneficiário, REQ, irmãos, tarefas, aprovações, o que pode e a versão).

## Premissas e pendências propostas

- **PEND-554 (proposta, anterior a esta spec).** No e2e completo, a busca do portal com falha simulada (`/portais/ti/buscar?termo=vpn`, spec 0025) às vezes acusa o erro 419 do React no console do navegador. Aparece também na base `3aa7b7e`, sem as mudanças desta spec. Investigar na spec 0025; não corrigido aqui.

- **PEND-555 (proposta, questão aberta).** Na desativação de quem aprova, `privado.repassar_aprovacoes` (spec 0012) escolhe primeiro a pessoa delegada vigente por `delegacao_cobre`, sem olhar se o registro é sensível, e ela passa a ser a titular da aprovação repassada: lê e decide. A regra da delegação desta spec não cobre o repasse. Decidir se o repasse de registro sensível pula a delegação.

P-540 a P-559 e PEND-540 a PEND-559 estão reservados para esta spec; o controle os registra.

| Proposta | Texto |
| --- | --- |
| P-540 | A pessoa delegada lê o registro só pela função de forma fixa da aprovação. O aprovador titular é participante e mantém o que a RLS já dá, inclusive depois de a APR ser cancelada ou repassada; a tela dele é a mesma função. A RLS de `tarefas` não muda. |
| P-541 | A tela do atendimento nunca informa a quantidade nem a existência de itens do mesmo pedido que a pessoa não vê (RN-115, P-031). |
| P-542 | Canal de decisão é `app` enquanto não houver link assinado de e-mail ou cartão do Teams. |
| P-543 | Quem abre em nome de outra pessoa é envolvido no registro para fins de aprovação (D-7). |
| P-544 | O pedido em nome tem um item por envio; o solicitante, não o agente, define o que pode ser pedido. |
| PEND-540 | Corrigir respostas do formulário pelo agente (RN-125). |
| PEND-541 | SCTASK avulsa num RITM (RN-116). |
| PEND-542 | Abas Vínculos e Histórico e "Ver no quadro" do RITM. |
| PEND-543 | Aprovação avulsa (RN-410) e aprovação de artigo (RF-172) na central. |
| PEND-544 | Lembrete, expiração e rejeição automática de aprovação (RF-169). |
| PEND-545 | Decisão em lote (RF-170). |
| PEND-546 | Criar e revogar delegação em "Meu perfil" (RF-168). |
| PEND-547 | Link assinado do e-mail e cartão do Teams com o canal correspondente (RF-167, RF-384). |
| PEND-548 | Conferir o segundo fator das demais funções `security definer` antigas que leem registro (o achado da migração 1 sugere uma varredura). |

## Rastreabilidade proposta

| Requisito local | RF de produto | Cobertura planejada | Observação |
| --- | --- | --- | --- |
| RF-RA01 a RA11 | RF-164, RF-166, RF-168, RF-170 | CT-RA01, 02, 09, 10 | RF-168 e 170 parciais (PEND-545, 546) |
| RF-RA12 a RA14 | RF-167, RF-384, RF-065 | CT-RA05, 11 | RF-167 só pelo app |
| RF-RA15 a RA22 | RF-062, RF-063, RF-066, RF-067, RF-229, RF-234 | CT-RA06, 12 | RF-063 sem edição |
| RF-RA23 a RA26 | RF-060 | CT-RA07, 13 | cascata do agente |
| RF-RA27 a RA31 | RF-064 | CT-RA08, 14 | RN-059 |
