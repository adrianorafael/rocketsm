# Revisão de segurança e arquitetura: portão G1 da spec 0032

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec (R19). Data: 2026-12-23. Nível do projeto: N3 (P-001). Objeto: `specs/0032-administracao-catalogo-e-portais.md` no commit `3c1d83d`, portão de aprovação da spec (R3), antes de qualquer código. As decisões DA-1 a DA-8 seguem a recomendação da spec (decisão do Product Owner delegado); só a DA-4 é julgada aqui quanto ao risco.

Nenhum comando foi rodado contra Supabase ou Vercel reais. A leitura foi contra `supabase/migrations/`, `app/`, `lib/` e `qa/banco/`. As sondas rodaram num Postgres 16 local montado por `qa/banco/rodar.sh --manter` com as migrações deste ramo (3264 de 3264 verificações; a regressão não foi rodada). Evidências na seção 4.

## 1. Resumo

**Veredito: aprovada com condições.** O desenho está certo no essencial: nenhuma escrita nova pela sessão fora de RPC, guarda única do administrador, lista fechada de chaves, rascunho fora do que o solicitante lê, sem coluna de URL editável e sem HTML novo. O fluxo guardado no RITM (RN-097) e a versão imutável do formulário protegem os pedidos em voo. Há dois pontos altos: a combinação "visível sem login" com "quem vê restrito a grupos" expõe o item a qualquer visitante (G0032-01), e nada impede que um item ou portal do lote de demonstração aponte para grupo ou pessoa real, e o contrário (G0032-02). Os demais são lacunas do validador, das invariantes, da concorrência e das provas.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 2 |
| Média | 8 |
| Baixa | 4 |

Conferido e correto:

- `authenticated` não tem `insert`, `update` nem `delete` nas tabelas da seção 2, e não lê `variaveis_item`, `modelos_tarefas`, `etapas_modelo_tarefas`, `niveis_aprovacao`, `regras_aprovacao` nem `publico_portal`.
- A lista de trilha automática da seção 2 confere.
- RN-064: `submeter_carrinho` revalida contra a versão vigente; o RITM guarda a versão validada e o `fluxo`. Publicar formulário não altera pedido existente, e a central de aprovações lê a versão do próprio RITM. Excluir etapa ou regra zera a referência (`on delete set null`), e `criar_tarefas_item` e `criar_aprovacoes_nivel` toleram a falta.
- Os leitores da definição não recusam a chave nova `ajuda`: `formulario_do_item` é lido com `z.record`, e a central e o RITM projetam só `rotulo`, `tipo` e `valor`.
- Delegação e sensível: a marca é carimbada no RITM na submissão, e as recusas à pessoa delegada olham o registro. Mudar o item não abre registro sensível já criado.
- LISTA_C17 não muda: nenhuma RPC proposta grava em `tarefas`, `incidentes` ou `vinculos_tarefas` (o padrão da AIN10 não casa com `etapas_modelo_tarefas`). PRV12d e PRV12e não mudam se a função nova de `privado` não receber `grant`.
- As faixas 420 a 439, `c2f00000`, ADC e 20270111 não colidem com o repositório nem com as specs 0031, 0033 e 0034.

## 2. Achados

| ID | Sev. | Onde | Descrição e cenário | Evidência | Correção |
| --- | --- | --- | --- | --- | --- |
| G0032-01 | alta | RF-CA07, RF-CA10, RF-CA23, seção 8 ("dois atos") | **Exposição anônima.** (a) `formulario_do_item` e `itens_catalogo_select_anon` ignoram `acessos_item_catalogo`: item com "quem vê" restrito a um grupo e "visível sem login" num portal público é lido por qualquer visitante (nome, descrição, perguntas, ajuda e opções). (b) "Dois atos" não fecha: trocar a categoria de um item já marcado para a de um portal público expõe o item sem diálogo. (c) A confirmação é só da tela: a RPC aceita tornar público sem ela. | E1; `formulario_do_item`; política `itens_catalogo_select_anon` | A RPC recusa (`23514`) "visível sem login" junto de qualquer linha em `acessos_item_catalogo`, nas duas ordens (é o mesmo save). Sempre que o resultado passar a ser visível a anônimo (marcar o item, mudar de categoria para portal público, tornar o portal público), a RPC exige `confirma_publico: true`, como o `p_confirmacao` de `definir_visibilidade_artigo`. |
| G0032-02 | alta | RF-CA03, seções 7.1 e 8 | **Referência cruzada entre lote e dado real, em instalação mista.** O administrador comum edita item e portal de demonstração: apontar item do lote para grupo ou aprovador real põe na fila e nas aprovações reais o texto livre digitado por conta de demonstração, e mostra a ela o nome do grupo e do aprovador (`detalhes_do_item`). No sentido contrário, o pedido real vai para aprovador de demonstração que `decidir_aprovacao` recusa, e as FKs `restrict` de `regras_aprovacao` e `grupo_restrito_id` travam a remoção do lote. Recusar o perfil isolado não cobre isso. | `submeter_carrinho` (definer, grava o que o item manda); `criar_aprovacoes_nivel`; 20261230100500 (filtra `lote_demo_id is null` nas opções) | Com `demo_dedicada` falso, toda referência gravada (categoria, portal, grupo padrão, restrito, sensível, de público, de acesso, de aprovação e de etapa; pessoa; serviço; modelo em uso) precisa ter o mesmo lote do objeto, com nulo igual a nulo (`is not distinct from`); as opções das telas seguem o mesmo filtro. Modelo e substituto incluídos. |
| G0032-03 | média | Seção 7.2, RF-CA11, RF-CA14 | **O validador não fecha o que promete.** (a) O item 1 aceita "só as chaves da spec 0007, seção 5", que não têm `ajuda`: como escrito, recusa a chave que o item 2 limita. (b) `erro_do_valor` converte `max_caracteres`, `min_dias`, `max_dias`, `min_escolhas` e `max_escolhas` para `integer`, soma dias à data e converte `inteiro` para booleano: valor fracionário ou enorme derruba todo envio do item. "Inteiros onde couber" sem faixa não basta. (c) Comparação sem `valor` é verdadeira no SQL e falsa no TypeScript. (d) `obrigatoria_quando` igual a `[]` obriga no servidor e a tela desenha opcional. (e) O gatilho `validar_respostas_item` é um terceiro leitor: faz `::boolean` em `obrigatoria` e `sensivel`, e `condicao_visibilidade` gravada como `null` JSON desliga a conferência de obrigatória dele. (f) Variável chamada `beneficiario` ou `solicitante` sombreia o marcador do título da tarefa. (g) A condição da etapa do modelo não tem porta nomeada, e condição malformada pula a tarefa em silêncio. | E2 a E4 | Fixar na 7.2: chaves aceitas, `ajuda` incluída; `obrigatoria`, `sensivel`, `inteiro` e `ativa` booleanos; faixas (`max_caracteres` 1 a 4000, dias de -36500 a 36500, escolhas 0 a 100, inteiros; `minimo` e `maximo` finitos); `rotulo` de opção 1 a 160; `valor` obrigatório e do tipo da variável citada em `igual`, `diferente`, `contem`, `maior` e `menor`; condição vazia recusada ou omitida; até 10 comparações; nomes `beneficiario` e `solicitante` reservados; a definição publicada omite chave nula. `salvar_modelo_de_tarefas` valida a condição da etapa pela mesma função de forma, no banco. Fixtures: toda definição aceita roda em `validar_respostas` sem exceção. |
| G0032-04 | média | RF-CA08, RF-CA09 | **Salvar um item publicado desfaz o que publicar exigiu**: tirar grupo padrão ou categoria, pôr grupo inativo ou de outra finalidade, categoria inativa. Sem grupo padrão, o RITM e as tarefas sem grupo nascem sem fila (RN-095). `fluxo_do_item` ignora `modelos_tarefas.ativo`, e desativar categoria não retira os itens dela. | `fluxo_do_item`; `submeter_carrinho` | `salvar_item_do_catalogo` revalida a RF-CA09 quando o item está publicado. Grupo padrão, restrito, de aprovação e de etapa: ativos, com a finalidade conferida (atendimento, ou a decidida para o grupo aprovador). Dizer o efeito de categoria inativa e de modelo inativo (só impede ligação nova). |
| G0032-05 | média | RF-CA07, RF-CA16, RF-CA22 | **Lista vazia significa "todos".** Tirar o último grupo de `acessos_item_catalogo` ou de `publico_portal` abre o item ou o portal a toda pessoa logada; apagar os níveis desliga a aprovação. Nada pede confirmação nem distingue "todos" de "esqueci de marcar". | Comentários das tabelas; `alcanca_portal`; `pode_ver_item` | A entrada leva o modo explícito (`todos` ou `grupos`); `grupos` com lista vazia é `22023`. Passar de `grupos` para `todos`, e remover todos os níveis de um item publicado, pedem confirmação conferida na RPC. |
| G0032-06 | média | RF-CA02, seção 7.1 | **Concorrência só está descrita para o item.** Mudança só em filhos (público do portal, etapas, acessos, níveis) não mexe no `atualizado_em` do pai sem `update` explícito. Comparar texto com `timestamptz::text` depende do fuso da conexão. `portais` público com `publico_portal` tem escrita cruzada: duas transações passam nos dois gatilhos e deixam portal público restrito. | `recusar_portal_publico_restrito`; armadilha da 0.32 | Toda RPC de escrita: trava a linha do pai (`for no key update`) antes de qualquer leitura ou escrita, compara `timestamptz` com `is distinct from` (nulo em registro existente é `40001`), e atualiza o `atualizado_em` do pai mesmo quando só filhos mudam. Público do portal só muda sob a trava do portal. Ids de filho no `jsonb` (etapa) precisam pertencer ao pai, senão `22023`. `23505` distingue slug de portal padrão pelo nome da restrição. |
| G0032-07 | média | RF-CA03, provas 431 e 432, ADC11 | **A recusa do perfil isolado é linha morta, e as provas dela passam no vazio.** `papeis_atuais` já retira `administrador` do perfil isolado, e `entrar_na_administracao` usa `tem_papel`: tirar a linha nova não muda nada, e as Provas 431 e 432 não derrubam verificação nenhuma. | `papeis_atuais` em 20261205120500 | Não escrever a segunda linha; a ADC11 continua provando a recusa (pela guarda única), e os números 431 e 432 vão para o que falta (seção 3). |
| G0032-08 | média | RF-CA26, Entrega B | **A cor como especificada pode quebrar.** (a) Provável, a verificar: na navegação no cliente, o `<style nonce>` chega com o nonce da requisição nova, e a CSP do documento é a da primeira, que o recusaria. (b) O seletor não está especificado: o escuro tem duas formas em `globals.css`, e um seletor solto pode levar a cor do administrador a ele. (c) Só a cor base tem o contraste conferido, e `-hover` e `-ativo` derivados podem ficar abaixo de 4,5. | `lib/seguranca/csp.ts`; `app/globals.css` | Preferir uma folha de estilo própria (Route Handler `text/css`, carregada por `link`, sem nonce, só com o hexadecimal revalidado e o portal que a pessoa alcança). Se ficar o `<style>`, provar no e2e que ele sobrevive à troca de portal no cliente e ao `router.refresh()`. Seletor restrito ao claro nas duas formas (`data-tema="claro"` e sem atributo dentro de `not (prefers-color-scheme: dark)`). Contraste 4,5 nas três cores. |
| G0032-09 | média | Seções 7.1 e 8, DA-4 | **Trilha que não destaca.** Tornar público, desmarcar sensível, trocar o grupo restrito e trocar aprovadores saem como `update` comum (ou como apaga e insere de regras), quando `definir_grupos_sensiveis_item` já grava a ação `acesso_sensivel_alterado`. Desmarcar sensível deixa a lista de `grupos_acesso_sensivel`, que a submissão continua copiando. Apagar e reinserir regras também zera `regra_aprovacao_id` de todas as APR antigas, com uma linha de trilha cada. | `submeter_carrinho`; FKs de `aprovacoes` | Ações nomeadas com antes e depois (só ids e marcas): `item_tornado_publico`, `portal_tornado_publico`, `acesso_sensivel_alterado` (também para marca e grupo restrito) e `aprovacao_do_item_alterada`. Desmarcar sensível apaga a lista. Nível e regra sem mudança não são apagados. |
| G0032-10 | média | Seção 9 | **Provas insuficientes para o que a spec promete.** Sem prova: confirmação no servidor, exposição de item restrito, lote cruzado, invariantes ao salvar publicado, lista vazia, versão de portal, modelo e categoria, id de etapa de outro modelo, chaves fechadas de portal e de marca (`instalacao` tem `mfa_obrigatorio_papeis`, `demo_dedicada` e os logins). | Seção 9 | Tabela da seção 3. Controle positivo em toda verificação negativa. |
| G0032-11 | baixa | RF-CA22, seção 6 | Portal com slug `novo` fica sem tela de edição (`/administracao/portais/novo`). Reaproveitar o slug antigo de outro portal apaga o redirecionamento dele. | `guardar_slug_antigo` | Reservar `novo` no banco e na porta; avisar ou recusar slug antigo de outro portal. |
| G0032-12 | baixa | RF-CA11, RF-CA13, RF-CA20 | Variável `usuario` ou `grupo` obrigatória sempre torna o item impossível de pedir (`TIPOS_DESENHADOS` não os tem). Publicar formulário pode abortar o envio inteiro de carrinhos antigos, mudar o que o anônimo vê e deixar condição do modelo sem variável. Publicação no meio da submissão cai em `23502` (falha fechada, com mensagem genérica). | `itemBloqueadoPeloPortal`; `submeter_carrinho` lê a versão duas vezes | Aviso na publicação para os três casos; declarar a corrida como resíduo. |
| G0032-13 | baixa | RF-CA25 | `remetente_email_nome` não tem consumidor: o remetente do envio é `EMAIL_REMETENTE_PADRAO`. A tela prometeria um efeito que não existe. Os dados do encarregado são visíveis a anônimo e podem ser apagados depois do go-live que os exigiu. | `lib/casos-de-uso/jobs/dependencias.ts`; `avaliar_go_live` | Tirar o campo ou dizer na tela que ainda não vale. Recusar todo caractere de controle. Com o go-live concluído, o encarregado não fica vazio. |
| G0032-14 | baixa | Seção 7.1 | "Sem execução para `public` e `anon`" deixa `service_role`. A tabela omite `p_id_correlacao`, que a primeira instrução usa. `privado.problema_da_definicao` precisa de `revoke` explícito. | Migrações 20261230100500 e 20261205120600 | `revoke ... from public, anon, service_role` e `grant` a `authenticated`; ADC02z confere os dois papéis; `revoke` também de `authenticated` na função de `privado`. |

## 3. Pontos pedidos e provas exigidas

1. **RPCs.** `security definer` com a guarda única é o certo (a sessão não tem grant). Faltam lote (G0032-02), versão em todas as escritas (G0032-06) e grants (G0032-14). Sem função de `privado` com grant: PRV12d e PRV12e não mudam.
2. **Validador e RN-064.** G0032-03 e G0032-12. Os pedidos em voo não são afetados; o carrinho falha fechado.
3. **Sensível e delegação.** Nenhuma RPC abre registro existente; G0032-09 cobre a trilha e a lista que sobra.
4. **Portal.** G0032-01, G0032-05, G0032-06, G0032-08 e G0032-11. Texto de boas-vindas como texto do React não tem achado.
5. **Modelos e LISTA_C17.** Sem entrada nova; G0032-03 (g) e G0032-06 (id de etapa).
6. **Telas.** RF-CA01 segue o padrão da 0021; sem achado.

**DA-4 (sem reautenticação para tornar público e mudar aprovadores): aceita com condição.** Nenhuma das duas concede ou toma conta, e o aprovador nunca decide o próprio pedido (RN-415). O risco que sobra é o de uma sessão de administrador roubada desligar aprovação ou publicar item. Fica aceito até a PEND-282 se houver a confirmação conferida na RPC (G0032-01 e G0032-05) e as ações destacadas na trilha (G0032-09).

Tabela de provas proposta (mesma faixa; "linha" é a linha de forma fixa tirada ou trocada; prova com mais de uma linha exige uma verificação para cada):

| Prova | Tira | Espera |
| --- | --- | --- |
| 420 | a guarda das quatro leituras | os ADC02 das leituras |
| 421 | a guarda de item, publicação, rascunho e formulário | os ADC02 dessas quatro |
| 422 | a guarda de categoria, aprovações, modelo e portal | os ADC02 dessas quatro |
| 423 | a recusa de público com "quem vê" restrito | ADC04 (anônimo não lê) |
| 424 | a exigência de `confirma_publico` (item, mudança de categoria, portal) | ADC05 e ADC10 |
| 425 | a conferência do `atualizado_em` de item, portal, modelo e categoria | ADC06, ADC10, ADC08, ADC03 |
| 426 | a validação na publicação | ADC06 |
| 427 | a regra "variável anterior" e a exigência de `valor` | ADC01 |
| 428 | as faixas e os tipos de `validacao` | ADC01 |
| 429 | versão e grupo padrão para publicar | ADC05 |
| 430 | `maioria`, grupo ou pessoa inativos, etapa de outro modelo, a confirmação de remover todos os níveis | ADC07, ADC08 |
| 431 | o lote igual nas referências (item e portal) | ADC11a e ADC11b, nos dois sentidos |
| 432 | a revalidação ao salvar item publicado | ADC05 |
| 433 | o portal padrão, o modo `grupos` sem grupo e a confirmação de `grupos` para `todos` (item e portal) | ADC10 e ADC04 |
| 434 | a lista fechada de chaves de item e portal | ADC04, ADC10 |
| 435 | o `revoke` de `anon` e `service_role` | ADC02z |
| 436 | o portal derivado da categoria | ADC04 |
| 437 | a trilha sem gatilho, as ações destacadas e a limpeza da lista sensível ao desmarcar | ADC12, ADC04 |
| 438 | o contraste no banco e a lista fechada de chaves da marca (Entrega B) | ADC14 |
| 439 | a guarda de identidade e marca (Entrega B) | ADC02 das três |

As verificações ADC11 da recusa do perfil isolado continuam, sem prova própria.

## 4. Evidências

Postgres 16 local, depois do ensaio; E1 em transação desfeita.

**E1. Anônimo lê item restrito.** Portal público, item publicado, marcado público e com uma linha em `acessos_item_catalogo`: com o papel `anon`, `formulario_do_item` e o `select` em `itens_catalogo` devolveram o item.

**E2. Validação malformada.** `validar_respostas` com `max_caracteres` 1.5 levantou `invalid input syntax for type integer`; com `max_dias` 2147483647, `date out of range`.

**E3. Condição.** `condicao_verdadeira` com `igual` sem `valor` devolveu verdadeiro (a porta TypeScript devolve falso); `obrigatoria_quando` `[]` recusou a resposta vazia como `obrigatoria`.

**E4. Marcador sombreado.** `preencher_modelo('para {{beneficiario}}', ...)` com a resposta `beneficiario` saiu com o texto da resposta, não com o nome.

Os demais achados são por leitura do código, inclusive as consequências do G0032-02.

## 5. Condições para a implementação

A spec é aprovada para implementação quando uma emenda, antes do primeiro commit de código da entrega correspondente, trouxer:

- **C1** (G0032-01, A): recusa de público com "quem vê" restrito e `confirma_publico` na RPC nos três caminhos.
- **C2** (G0032-02, A): a regra do lote nas referências e nas opções, nos dois sentidos.
- **C3** (G0032-03, A): a seção 7.2 reescrita com chaves, tipos, faixas, `valor`, nomes reservados e condição de etapa, com as fixtures de paridade.
- **C4** (G0032-04 e G0032-05, A): revalidação do publicado, modo explícito de público e confirmações.
- **C5** (G0032-06, A): trava, comparação de versão, `atualizado_em` do pai e pertencimento dos ids de filho em toda escrita.
- **C6** (G0032-07 e G0032-10, A e B): sem a linha morta, e a tabela de provas da seção 3.
- **C7** (G0032-09 e DA-4, A): as ações destacadas na trilha e a lista sensível limpa.
- **C8** (G0032-08, B): a entrega da cor que sobrevive à navegação, só no claro, com 4,5 nas três cores.
- **C9** (G0032-11 a G0032-14): os ajustes baixos, ou cada um registrado como risco aceito pelo orquestrador, com o motivo.

C1 a C3 voltam a este revisor para conferência do texto da emenda, sem novo G1 completo. A revisão de código de cada entrega (R19) confere as condições no código, no ensaio e na saída das provas.

## 6. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| Reautenticação para tornar item ou portal público e mudar aprovadores, decidida junto da PEND-282. | DA-4 |
| Item já gravado como público e restrito a grupos (seed ou SQL do dono) continua visível a anônimo: a leitura anônima não olha `acessos_item_catalogo`. | G0032-01 |
| Aprovador de pessoa fixa desativado depois de configurado continua recebendo APR nos pedidos novos. | G0032-04 |
| O nome do remetente gravado na instalação não é usado no envio de e-mail. | G0032-13 |
