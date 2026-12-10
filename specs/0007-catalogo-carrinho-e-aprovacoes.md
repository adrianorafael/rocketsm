# Spec: Portais, catálogo, carrinho, requisições e aprovações no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0007-catalogo-carrinho-e-aprovacoes` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-06 |
| **Versão alvo** | 0.6.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a conduzir a jornada J-01 de ponta a ponta, sem tela (P-050): o visitante navega no portal público e o logado no portal que alcança (RN-050 a RN-055, RN-530, P-040); o formulário dinâmico é avaliado e validado a partir da versão do formulário (RN-061 a RN-067); o carrinho aceita, altera e remove linhas dentro do limite de 20 linhas ou 50 itens (RN-068 a RN-075, P-044); a submissão pela função existente `submeter_carrinho` cria a REQ, um RITM por linha ou por beneficiário, as aprovações do primeiro nível e as SCTASK da primeira etapa, e devolve o número, o prazo e o próximo passo de cada item (RN-077 a RN-082, RN-096); o RITM avança pelas aprovações (todos e qualquer um), pelas etapas sequenciais e paralelas do modelo e pela conclusão automática (RN-103 a RN-113, RN-404 a RN-409); o solicitante cancela item e REQ em cascata (RN-118 a RN-121, RF-060) e informa que não foi atendido dentro de 5 dias úteis contados no calendário de expediente, com feriados (RN-012, RN-122, RF-069, fecha a PEND-027).

Princípio desta spec: **o banco é a barreira, o servidor é a mensagem**. Quem tem sessão grava em `itens_carrinho` e chama `submeter_carrinho` pela Data API sem passar pelo Node; por isso a validação do formulário, o limite do carrinho, a autoaprovação e os efeitos das decisões ficam no banco, e a porta TypeScript (Zod gerado da definição) repete a validação para devolver os erros por campo antes de gravar. As duas são provadas pelas mesmas fixtures (`tests/fixtures/formulario-casos.json`), como o relógio de SLA da spec 0005.

## 2. Fora de escopo

- Telas, rotas de página e a busca do catálogo (RF-013): esperam o design (P-050).
- A página de confirmação dos botões do Teams e do link de e-mail (RN-424 a RN-426): outra spec. Aqui fica só o caso de uso de decidir.
- "Solicitar agora" (RN-076): exige submeter sem o carrinho, com o mesmo limite e a mesma validação; entra com a página do item.
- "Pedir de novo" (RF-021): Fase 2.
- Modo `maioria` (RN-406, P-048): Fase 2. O banco recusa submeter item com nível em `maioria` (falha fechada) e, se um nível assim existir, o avalia como `todos`.
- Variáveis `anexo` e variáveis marcadas como dado pessoal cifrado (RN-066, RN-625): dependem do antivírus (ADR 0022) e de `lib/cifragem.ts` (ADR 0023). Falha fechada: variável visível desses tipos recusa a linha com `nao_suportado`.
- Expiração do carrinho (RN-074, job diário), lembretes e vencimento de aprovação (RN-412 a RN-414), aprovador desativado (RN-417), "Testar como" (RN-099), SLA próprio por tarefa do modelo (RN-094), correção de variável pelo agente (RN-125), pedido em nome de outra pessoa pelo agente (RF-064), tarefa manual de RITM (RN-116), notificações por e-mail (RN-127, o despacho da spec 0005 já cobre os eventos gerados aqui).
- Administração do catálogo (criar item, publicar versão do formulário, editar modelo e níveis): painel de outra spec. Os testes cadastram como dono do banco.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-C01 | Ler portal pelo slug (RN-050, RN-051, RN-053, ADR 0026): logado só alcança portal ativo do público dele (`privado.alcanca_portal`); anônimo só portal público e ativo. Slug antigo devolve o slug atual para o 301. Portal que a pessoa não alcança e portal inexistente dão o mesmo "não encontrado". |
| RF-C02 | Ler o catálogo do portal: categorias com ao menos um item visível e os itens visíveis (RN-054, RN-057, RN-060), pela RLS. O anônimo vê só itens publicados, públicos e não sensíveis de portal público (REV-023); nunca a contagem dos demais. |
| RF-C03 | Ler o item: `public.formulario_do_item(item)` devolve a versão vigente do formulário (`versao_formulario_atual_id`, ou a maior versão), as marcas do item (por pessoa, aceita outra pessoa, quantidade máxima), `pode_solicitar` (falso para anônimo e para quem só vê, RN-055, RN-058) e o prazo típico do pedido (RN-096). Item que a pessoa não vê: nulo. |
| RF-C04 | Formulário dinâmico (RN-061 a RN-065), igual no domínio e no banco: variáveis em ordem; visibilidade por condição com E (RN-062); obrigatoriedade sempre, nunca ou "quando" (RN-063); variável oculta é descartada e nunca obrigatória (RN-065); chave fora da definição é descartada; tipos e limites de RN-061 (texto até 255 ou menos, texto longo até 4.000, e-mail, número com inteiro, mínimo e máximo, data com mínimo e máximo relativos a hoje, data e hora, escolha única e múltipla entre opções ativas com mínimo e máximo de escolhas, sim ou não com obrigatória exigindo verdadeiro, usuário e grupo). Erro por campo com código estável. |
| RF-C05 | Zod gerado da definição: `esquemaDoFormulario(definicao, hoje)` devolve um esquema Zod cujo `safeParse` dá as respostas saneadas ou as falhas por campo (caminho = nome técnico, mensagem em pt-BR). Nada do cliente é aceito sem passar por ele. |
| RF-C06 | Carrinho (RN-068 a RN-073): um por pessoa e portal, criado na primeira linha; acrescentar e alterar validam a linha contra a versão vigente antes de gravar; remover e esvaziar. Linha de item "por pessoa" tem de 1 a 25 beneficiários distintos e quantidade 1 (RN-071, RN-081); a de item que não é por pessoa tem um beneficiário e quantidade de 1 até a máxima do item (RN-072). Item que não aceita outra pessoa só tem o próprio solicitante como beneficiário (RN-059). |
| RF-C07 | Limite (RN-070, P-044): no máximo 20 linhas e 50 itens, somando beneficiários das linhas por pessoa e quantidades das demais. O domínio recusa antes de gravar e o banco recusa no gatilho de `itens_carrinho` (trava a linha do carrinho) e de novo na submissão: "O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro." |
| RF-C08 | Linha indisponível (RN-075): item não publicado, fora do portal, sem permissão de pedir, beneficiário inativo ou fora do público "quem vê" do item, ou outra pessoa num item que não aceita. `public.disponibilidade_carrinho(carrinho)` devolve o motivo por linha; a submissão pula essas linhas e as deixa no carrinho (RN-077). |
| RF-C09 | Submeter (RN-077 a RN-082) por `public.submeter_carrinho(carrinho, titulo, chave, comentario)`, a função existente com dois parâmetros novos opcionais: revalida cada linha disponível contra a versão vigente (falha de formulário aborta tudo, com a linha e o campo); recusa sem linha válida; idempotente pela chave (RN-079: a mesma chave devolve a mesma REQ, de outra pessoa é "não encontrado"); comentário geral na REQ e como primeira nota pública de cada RITM (RN-078); um RITM por beneficiário em item por pessoa (RN-081); guarda no RITM o fluxo vigente (níveis, regras e etapas, RN-097). Devolve `requisicao`, `itens` (números, como antes) e `detalhes` por RITM: item, beneficiário, estado, prazo e próximo passo ("Aguardando aprovação de ..." ou "Em fila do grupo ...", RN-082). |
| RF-C10 | Prazo do pedido antes de confirmar (J-01 passo 4, RN-096): o resumo do carrinho traz, por linha, o prazo típico da definição de SLA de resolução do RITM que se aplicaria (a mesma ordem de `privado.definicao_sla_aplicavel`: do item primeiro, depois por prioridade), formatado em dias úteis pelo domínio. |
| RF-C11 | Aprovações na submissão (RN-401 a RN-403, RN-415, RN-416, REV-002): primeiro nível criado por `privado.criar_aprovacoes_nivel`, a mesma função usada no avanço; solicitante e beneficiário fora de toda APR, com a sequência de substituição da RN-415 e a observação do motivo. |
| RF-C12 | Decidir (RN-405, RN-407, RN-408, RN-411, RN-418 a RN-421): `public.decidir_aprovacao` com rejeição de motivo de pelo menos 10 caracteres e delegação conforme o escopo (todas, só requisições, só mudanças ou lista de itens) e a escolha de incluir as pendentes. Efeito por gatilho em `aprovacoes`, que vale também para a decisão pelo chat: nível `todos` aprova com todas aprovadas e rejeita com uma rejeição; `qualquer_um` aprova com uma e rejeita com todas; decidido o nível, as pendentes dele vão a `cancelada`; aprovado, nasce o próximo nível do fluxo guardado ou, sem próximo, o RITM vai a `aberto` e as SCTASK nascem; rejeitado, o RITM vai a `rejeitado` com a nota pública "Seu pedido foi rejeitado por ...: motivo" (RN-105). APR avulsa e RITM fora de `aguardando_aprovacao` não mudam de estado. |
| RF-C13 | Delegação (RN-418 a RN-422): `public.criar_delegacao` pelo próprio delegante, para pessoa ativa, não para si, início antes do fim, fim no futuro, até 90 dias. "Minhas aprovações" (`public.minhas_aprovacoes`) lista as próprias e as delegadas dentro do escopo, sem as de registro em que a pessoa é solicitante ou beneficiária (RN-420). |
| RF-C14 | Tarefas do modelo (RN-090 a RN-093, RN-107): ao RITM entrar em `aberto`, `privado.criar_tarefas_item` cria as SCTASK do fluxo guardado: condição por variável avaliada uma vez (RN-092), `{{variavel}}`, `{{beneficiario}}` e `{{solicitante}}` no título e na descrição (RN-090), grupo da etapa ou o padrão do item (RN-093), obrigatória ou opcional; a menor etapa criada nasce `aberta` e as demais `pendente` (etapa sem tarefa é pulada, RN-091). |
| RF-C15 | Avanço (RN-108, RN-109, RN-111 a RN-113), por gatilho: primeira SCTASK em `em_atendimento` leva o RITM `aberto` junto; quando as obrigatórias das etapas anteriores terminam sem `nao_concluida`, a próxima etapa abre; obrigatória `nao_concluida` cancela as pendentes seguintes ("Etapa anterior não concluída: SCTASK..."); com todas terminais, o RITM vai a `nao_concluido` (alguma obrigatória não concluída) ou a `concluido` (alguma concluída, com a nota pública "Seu pedido foi atendido."); todas canceladas não mudam o RITM. |
| RF-C16 | Estado da REQ derivado (RN-100 a RN-102): já existe em `privado.calcular_estado_requisicao` (spec 0002); o domínio ganha a mesma tabela-verdade das 15 combinações e o ensaio a prova no banco. |
| RF-C17 | Cancelamento (RN-118 a RN-121, RF-059, RF-060): o solicitante cancela o próprio RITM em `aguardando_aprovacao` ou `aberto` sem SCTASK em atendimento (`public.cancelar_meu_item`), e a REQ inteira (`public.cancelar_minha_requisicao`), que cancela o que ele pode e registra "Pedido de cancelamento" como nota pública nos demais. RITM cancelado ou rejeitado, por qualquer caminho, cancela as SCTASK não terminais e as APR pendentes (gatilho). Nunca mudam: terminais, APR decididas, notas. O beneficiário e o solicitante fora da janela pedem cancelamento por nota pública. |
| RF-C18 | Informar que não foi atendido (RN-012, RN-122, RF-069): `public.informar_nao_atendido` pelo solicitante ou beneficiário do RITM `concluido` até 5 dias úteis depois do término, com motivo em nota pública; o RITM volta a `em_atendimento` sem responsável; a REQ volta a `aberta` pela derivação. O prazo é conferido no banco também para o agente (gatilho na aresta de reabertura do RITM). |
| RF-C19 | Dias úteis com calendário (PEND-027): `privado.dias_uteis_entre(calendario, de, ate)` e a porta `diasUteisEntre(calendario, de, ate)` contam os dias depois do dia de `de` até o dia de `ate` que têm expediente e não são feriado, no fuso do calendário (24x7 conta todos). Calendário do RITM: o da definição do relógio de resolução; sem relógio, o do grupo atribuído; sem os dois, segunda a sexta sem feriados (premissa P-proposta-1). Fixtures em `tests/fixtures/sla-casos.json`, chave `dias_uteis`, lidas pelo Vitest e pelo ensaio. `public.contexto_de_acao` passa a devolver `dias_uteis_desde_termino`, que a guarda `prazo_reabertura` usa. |
| RF-C20 | Visibilidade da SCTASK (P-031, RN-115): continua por `public.cabecalho_requisicao` e `public.resumo_tarefas_irmas` (spec 0002); o ensaio prova que o agente da SCTASK não acha o outro RITM da mesma REQ e que o resumo das irmãs não traz nota. |
| RF-C21 | Casos de uso e Server Actions sem tela em `app/_acoes/catalogo.ts`: acrescentar, alterar e remover linha, enviar pedido, decidir aprovação, criar delegação, cancelar item, cancelar REQ, pedir cancelamento e informar que não foi atendido. Cada uma: `exigirSessao`, Zod, caso de uso. |

## 4. Requisitos não funcionais

- `lib/dominio/catalogo/`, `lib/dominio/requisicoes/` e `lib/dominio/aprovacoes/` cobertos a 100% (linhas, ramos, funções) por `npm run test:cobertura`, sem banco; `lib/dominio/sla/` e `lib/dominio/registros/` continuam a 100%.
- Validação linear no tamanho da definição e das respostas; nenhuma expressão regular com retrocesso aplicada a resposta (só a do e-mail, sem quantificador aninhado).
- Mensagens em pt-BR num só lugar por módulo (R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Nenhuma chamada usa a secret key (ADR 0025).

## 5. Modelo de dados

Três migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura removida sem a nova aceitar a chamada antiga.

`20261207100000_cria_catalogo_carrinho_e_fluxo.sql`:

| Objeto | Papel |
| --- | --- |
| `itens_catalogo.por_pessoa`, `aceita_outra_pessoa`, `quantidade_maxima` | RN-081, RN-059, RN-072 (máximo 50, desvio 3) |
| `itens_carrinho.beneficiarios uuid[]`, `atualizado_em` | Lista da linha por pessoa (1 a 25); data para a expiração (RN-074, job futuro) |
| `etapas_modelo_tarefas.obrigatoria`, `grupo_id` anulável; `tarefas_catalogo.obrigatoria` | RN-090, RN-093, RN-112 |
| `itens_requisicao.fluxo jsonb` | Níveis, regras e etapas vigentes na submissão (RN-097) |
| `requisicoes.chave_envio uuid` único, `comentario` | RN-079, RN-078 |
| `delegacoes.escopo` (`aprovacoes`, `requisicoes`, `mudancas`, `itens`), `itens_catalogo_ids`, `inclui_pendentes` | RN-419, RN-422 |
| `privado.condicao_verdadeira`, `privado.validar_respostas`, `privado.dias_uteis_entre`, `privado.calendario_do_registro` | RF-C04, RF-C19 |
| `privado.motivo_indisponivel`, `privado.criar_aprovacoes_nivel`, `privado.criar_tarefas_item`, `privado.prazo_do_item`, `privado.detalhes_do_item` | RF-C08, RF-C11, RF-C14, RF-C10, RF-C09 |
| `public.formulario_do_item`, `public.disponibilidade_carrinho`, `public.submeter_carrinho` (nova assinatura com padrões) | RF-C03, RF-C08, RF-C09 |

`20261207100100_limita_carrinho.sql`: gatilho `trg_itens_carrinho_limite` (RF-C07), em migração própria para a prova de regressão.

`20261207100200_cria_efeitos_de_aprovacao_e_tarefas.sql`: gatilhos `trg_aprovacoes_efeito` (RF-C12), `trg_tarefas_catalogo_avanco` (RF-C15), `trg_itens_requisicao_encerrado` (RF-C17) e `trg_itens_requisicao_reabertura` (RF-C18); `public.decidir_aprovacao` (mesma assinatura), `public.criar_delegacao`, `public.minhas_aprovacoes`, `public.cancelar_meu_item`, `public.cancelar_minha_requisicao`, `public.informar_nao_atendido` e `public.contexto_de_acao` (mesma assinatura, uma chave a mais).

Todas `security definer` com `set search_path = ''`; as públicas conferem `auth.uid()`, conta ativa e MFA (a política restritiva de MFA não alcança função definer), as privadas não têm execução para `public`, `anon` e `authenticated`.

### Formato da definição do formulário

`versoes_formulario.definicao` é a lista das variáveis na ordem do formulário. Cada uma: `nome_tecnico`, `rotulo`, `tipo`, `obrigatoria` (booleano), `obrigatoria_quando` (condição), `condicao_visibilidade` (condição), `opcoes` (lista de `{valor, rotulo, ativa}`), `validacao` (`max_caracteres`, `minimo`, `maximo`, `inteiro`, `min_dias`, `max_dias`, `min_escolhas`, `max_escolhas`), `sensivel`. Condição: lista de comparações `{variavel, operador, valor}` unidas por E; operadores `igual`, `diferente`, `contem`, `preenchida`, `nao_preenchida`, `maior`, `menor`. Condição de etapa do modelo (`etapas_modelo_tarefas.condicao`): a mesma forma.

## 6. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/catalogo.ts` chama `lib/sessao.ts` e `lib/casos-de-uso/catalogo/*`, que decidem em `lib/dominio/{catalogo,requisicoes,aprovacoes}/*` (puro) e gravam e leem por `lib/dados/catalogo.ts` (RLS e RPC, cliente da pessoa).

## 7. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão → domínio (validação, limite, quem pode) → RPC ou tabela pela RLS → banco (validação, limite, gatilhos, transição, versão).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Combinação de condições**: RF-010 cita "todas ou qualquer"; RN-062 diz só E no MVP (OU na Fase 2). Vale RN-062.
2. **Beneficiário desativado na submissão**: RF-055 aborta o pedido inteiro; RN-075 e RN-077 marcam a linha como indisponível, pulam e enviam as outras. Vale RN-075 e RN-077 (regra do carrinho, mais específica, e igual à da linha inativada). A falha de formulário continua abortando tudo (RN-077).
3. **Quantidade**: RN-072 aceita até 99 por linha; RN-070 limita a 50 itens "somando beneficiários e quantidades" e o esquema já limita `quantidade` a 50. Vale: a quantidade conta nos 50 e o máximo por linha é 50.
4. **Grupo da tarefa por variável**: RF-161 admite; RN-093 deixa para a Fase 2. Vale RN-093.
5. **Prazo da reabertura**: RN-012 diz "5 dias úteis" sem calendário; PEND-027 pede o calendário de expediente com feriados. Vale a PEND-027, com o calendário da RF-C19.
6. **Motivo da rejeição**: a função da spec 0002 aceitava qualquer texto não vazio; RN-408 exige 10 caracteres. Vale RN-408.
7. **Formulário da submissão**: RN-064 valida "com o esquema do formulário vigente naquele momento"; a linha guarda a versão em que foi adicionada. Vale RN-064: a submissão valida contra a versão vigente e o RITM guarda essa versão (RN-067 continua valendo, porque a versão é imutável).
8. **Nível com modos misturados** (só por cadastro manual): avaliado como `todos`, o mais restritivo.

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dez Server Actions; nove RPCs públicas novas ou alteradas, só `authenticated` (`formulario_do_item` também `anon`); quatro gatilhos; nenhuma tabela nova |
| **Confiança** | Nada do cliente vale sem o banco: respostas, versão, quantidade, beneficiários e linhas são revalidados em `submeter_carrinho` e no gatilho do carrinho, mesmo gravados pela Data API |
| **Autoaprovação (REV-002)** | Uma função só cria APR (`criar_aprovacoes_nivel`), na submissão e no avanço; `decidir_aprovacao` continua recusando quem é solicitante ou beneficiário, também por delegação |
| **Efeitos** | Por gatilho `security definer`, para valer nos dois caminhos de decisão (app e chat); trava a linha do RITM antes de avaliar o nível |
| **Idempotência** | A chave de outra pessoa é "não encontrado", nunca a REQ dela |
| **Leitura** | Funções definer devolvem só o que a regra manda: nomes de aprovadores e do grupo no próximo passo (RN-082), nunca notas nem tarefas |
| **Desvio** | Ações do solicitante em `security definer`, no molde da ADR 0029 (ADR 0032 proposta no relatório) |
| **Riscos residuais** | (1) o prazo de reabertura usa o calendário do relógio, que o administrador pode trocar depois da conclusão; (2) variáveis de usuário e grupo são conferidas como pessoa ativa e grupo ativo, sem o filtro opcional por grupo ou departamento (RN-061), que fica para o editor do formulário |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

Respostas do formulário já existiam em `itens_carrinho` e `itens_requisicao`. Novo: a lista de beneficiários da linha e o comentário geral da REQ. Variável marcada como dado pessoal cifrado fica fora (seção 2).

## 9. Critérios de aceite

```
RF-C04
  DADO "Qual módulo do ERP?" visível só quando "Tipo de acesso" é igual a "erp"
  QUANDO a linha chega com tipo "email" e módulo "financeiro"
  ENTÃO o módulo é descartado e a linha é aceita (RN-065)

RF-C07
  DADO um carrinho com 3 linhas que somam 48 itens
  QUANDO a pessoa grava pela Data API uma linha por pessoa com 5 beneficiários
  ENTÃO o banco recusa com 23514 e o carrinho continua com 3 linhas

RF-C09
  DADO a linha "Acesso ao ERP" (por pessoa) com Bruno, Camila e Diego
  QUANDO Ana envia o pedido
  ENTÃO nascem 3 RITM, cada um com o próprio beneficiário e a APR do gestor dele

RF-C11
  DADO a gestora Helena que pede para Igor e para si, com regra "gestor do beneficiário"
  QUANDO a submissão cria as aprovações
  ENTÃO nenhuma APR é dela; as duas vão ao gestor dela, com "Aprovador original é o solicitante"

RF-C12
  DADO um nível "qualquer um" com 3 aprovadores
  QUANDO o primeiro aprova
  ENTÃO as outras duas APR vão a cancelada e o RITM vai a aberto com as SCTASK da primeira etapa

RF-C15
  DADO etapas 1 (duas obrigatórias) e 2
  QUANDO a segunda da etapa 1 conclui
  ENTÃO a etapa 2 passa de pendente a aberta; e com a última concluída, o RITM vai a concluido

RF-C18
  DADO um RITM concluído na sexta antes do feriado de segunda
  QUANDO o beneficiário informa que não foi atendido no sexto dia corrido útil pelo calendário
  ENTÃO o banco aceita se a contagem com o feriado der até 5, e recusa com 23514 depois disso
```

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-C01 a CT-C12 | RF-C04, RF-C05: visibilidade, obrigatoriedade condicional, descarte, tipos e limites, Zod gerado, mensagens | Unitário | `tests/unit/catalogo-formulario.test.ts` |
| CT-C13 | RF-C04: paridade com o banco pelas fixtures | Unitário e banco | `tests/unit/catalogo-paridade.test.ts`, `qa/banco/catalogo.sql` (CAT01) |
| CT-C14 a CT-C18 | RF-C06 a RF-C08, RF-C10: linha, limite, indisponível, prazo em dias úteis | Unitário | `tests/unit/catalogo-carrinho.test.ts` |
| CT-C19 a CT-C22 | RF-C15, RF-C16, RF-C17: derivação (15 combinações), etapas, desfecho, quem cancela | Unitário | `tests/unit/requisicoes.test.ts` |
| CT-C23 a CT-C25 | RF-C12, RF-C13: resultado do nível, delegação, motivo | Unitário | `tests/unit/aprovacoes.test.ts` |
| CT-C26 | RF-C19: dias úteis pelo calendário, paridade | Unitário e banco | `tests/unit/sla-paridade.test.ts`, `qa/banco/catalogo.sql` (CAT02) |
| CT-C27 a CT-C30 | RF-C01, RF-C03, RF-C06, RF-C09, RF-C12, RF-C13, RF-C17, RF-C18, RF-C21: casos de uso, dados e ações com o cliente simulado | Unitário | `tests/unit/catalogo-casos-de-uso.test.ts` |
| CT-C31 | Banco (CAT03 em diante): portal e item para anônimo e logado, formulário, limite, por pessoa, indisponível, idempotência, comentário, fluxo guardado, autoaprovação, níveis, efeitos, etapas, conclusão, cancelamentos, reabertura com feriado, delegação, P-031 | Ensaio de banco | `qa/banco/catalogo.sql` |
| CT-C32 | Prova 7: sem a migração `20261207100100`, falham exatamente as verificações do limite gravado pela Data API | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-C33 | Prova 8: com a exclusão do solicitante sabotada em `criar_aprovacoes_nivel`, falham exatamente as verificações de autoaprovação | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-C34 | RPCs pelo PostgREST real | Integração (QA) | projeto Supabase, a verificar |

## 11. Impacto na documentação e no release

- Versão 0.6.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, comandos e armadilhas.
- `docs/00-controle` (fechamento da PEND-027, divergências da seção 7, premissas, ADR 0032, matriz) e `docs/11-design`: texto proposto no relatório, sem edição.

## 12. Evidências

Na entrega da 0.6.0 (2026-12-06):

- `npm test`: 587 testes; `npm run test:cobertura`: 100% de linhas, ramos, funções e instruções em `lib/dominio/{registros,integracoes,sla,filas,notificacoes,catalogo,requisicoes,aprovacoes}`.
- `npm run db:ensaio`: 994 de 994 (bateria 479, ataques 141, autenticação 42, registros 64, SLA 73, integrações 49, catálogo 146), com as migrações aplicadas duas vezes.
- `npm run db:ensaio:regressao`: as oito provas passam; a 7 derruba exatamente CAT06a, CAT06b e CAT06c, e a 8 exatamente CAT08a, CAT08b, R002b, R002g e v002d.
- `npm run lint`, `npm run typecheck`, `npm run build` (com as variáveis falsas da CI) e `npm run scan` limpos.

## 13. Questões em aberto

1. Aceitar a premissa do calendário da reabertura (RF-C19)?
2. Aceitar as oito decisões da seção 7?
3. Aceitar a falha fechada de `anexo`, dado pessoal cifrado e `maioria` até as specs que os habilitam?
4. A verificar no primeiro projeto Supabase: as RPCs pelo PostgREST real (CT-C34), inclusive o carrinho pela Data API em `lib/dados/catalogo.ts` (recurso embutido `itens_catalogo(por_pessoa)`, `update` e `delete` com `select().maybeSingle()` sob a RLS) e o `error.details` com o JSON da linha recusada em `submeter_carrinho`.

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Variável sem `tipo`** vale `texto` em `privado.validar_respostas` e em `validarRespostas` (R10): as definições gravadas antes desta spec (inclusive as das fixtures da revisora) não têm o campo. Com tipo desconhecido, a variável continua recusada (`nao_suportado`).
2. **Fixture do ataque R026** (`qa/banco/ataques/ataques.sql`): a linha do carrinho ganhou `respostas`, porque a submissão passou a validar contra a versão vigente (divergência 7). O ataque continua o mesmo; o comentário na linha explica.
3. **`quantidade_maxima` padrão 1** nos itens existentes: item antigo aceita uma unidade por linha até o painel do catálogo ajustar. Aditivo (R10).
4. **`from()` tipado como `unknown`** em `ClienteCatalogo` (`lib/dados/catalogo.ts`): comparar o construtor genérico do postgrest-js com um tipo estrutural estoura a profundidade do TypeScript (TS2589). O módulo estreita por dentro, com a forma conferida no cabeçalho.
5. **Leituras sem Server Action**: `resumirCarrinho` (RF-C08, RF-C10) e `listarMinhasAprovacoes` (RF-C13) são casos de uso prontos para as telas; ação de leitura só faz sentido com a página (Server Component), que espera o design.
6. **Despacho pós-commit**: as ações de catálogo não chamam o despacho imediato de `app/_acoes/registros.ts`, porque a submissão devolve números, não ids. Os eventos saem no tique seguinte (spec 0005).
7. **Pedido de cancelamento** usa `public.adicionar_nota` (spec 0004), sem RPC nova; o caso de uso confere antes se a pessoa é solicitante ou beneficiária e se o item está aberto.
8. **Formulário recusado na submissão**: o banco devolve linha, campo e código, sem o rótulo; a ação devolve o campo com uma mensagem genérica ("Este campo não vale mais como foi preenchido..."). Ao acrescentar ou alterar a linha, a mensagem é a do campo, com o rótulo.
9. **Item fora do portal ao acrescentar**: o caso de uso não confere o portal do item; a linha grava (é dado da própria pessoa) e `privado.motivo_indisponivel` a marca `fora_do_portal`, e a submissão a pula (RN-075).
10. **RF-C02 sem leitor TypeScript**: a leitura do catálogo do portal (categorias e itens visíveis) é a própria RLS de `categorias_catalogo`, `itens_catalogo` e `itens_catalogo_portais`, provada em `qa/banco/catalogo.sql` (portal e item para anônimo e logado) e na bateria (`anon` e portal público). A consulta em `lib/dados/` entra com a tela do portal, que define colunas, ordem e paginação; a tabela da seção 10 foi corrigida.
11. **Mensagens do 22023**: na decisão, 22023 vira motivo curto se for rejeição e justificativa que faltou se for aprovação; na submissão, carrinho vazio, comentário longo e item com nível por maioria chegam com o mesmo SQLSTATE, e a mensagem cobre os casos ("O carrinho está vazio ou tem um item que ainda não pode ser pedido...").
12. **Numeração dos casos de teste**: os `describe` dos testes unitários seguem a tabela da seção 10 (CT-C14 a CT-C18 no carrinho, CT-C19 a CT-C22 nas requisições, CT-C23 a CT-C25 nas aprovações, CT-C27 a CT-C30 nos casos de uso).

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-C01, RF-C02 | RF-003 | parcial (servidor; tela pendente) | Anônimo só alcança portal público e ativo e vê só itens publicados, públicos e não sensíveis, pela RLS. Artigos públicos e as páginas ficam pendentes. |
| RF-C03, RF-C21 | RF-004 | parcial (servidor; tela pendente) | `pode_solicitar` é falso para anônimo e toda ação exige sessão. O retorno ao item depois do login é da tela. |
| RF-C02 | RF-005 | parcial | Categorias com ao menos um item visível e item em mais de um portal, pela RLS. Subcategoria e ordem definida pelo administrador não foram conferidas; sem leitor TypeScript (desvio 10). |
| RF-C02, RF-C03, RF-C08 | RF-006 | parcial (servidor; tela pendente) | "Pode ver" pela RLS e `pode_solicitar` na leitura, no carrinho e na submissão. O aviso no item espera o design. |
| RF-C03, RF-C10 | RF-008 | parcial (servidor; tela pendente) | Formulário vigente, marcas do item e prazo típico. A página, os artigos relacionados e "Solicitar agora" ficam pendentes (seção 2). |
| RF-C04, RF-C05 | RF-009 | parcial | Tipos de RN-061 iguais no domínio e no banco. A variável `anexo` é recusada com `nao_suportado` até o antivírus (seção 2). |
| RF-C04 | RF-010 | parcial | Condições de exibição e de obrigatoriedade reavaliadas no servidor; variável oculta descartada. Só a combinação "todas" (E) existe; "qualquer" não. |
| RF-C04, RF-C05, RF-C09 | RF-011 | parcial | Esquema gerado da definição, aplicado ao acrescentar a linha e de novo na submissão. Anexo e dado pessoal cifrado recusados; a API de requisição não existe. |
| RF-C06, RF-C08 | RF-051 | parcial (servidor; tela pendente) | Beneficiário por linha, item que não aceita outra pessoa, beneficiário ativo e no público do item. A restrição de quem pede para outra pessoa em item sensível não foi conferida. |
| RF-C06, RF-C07, RF-C09 | RF-052 | parcial (servidor; tela pendente) | Até 25 beneficiários por linha, um RITM por beneficiário, limite de 20 linhas e 50 itens. Duplicar a linha é da tela. |
| RF-C06, RF-C10 | RF-053 | parcial (servidor; tela pendente) | Alterar e remover linha, com o prazo por linha. A página do carrinho espera o design. |
| RF-C09, RF-C11, RF-C14 | RF-055 | parcial | Uma transação, revalidação contra a versão vigente com a linha e o campo, idempotência pela chave. Linha indisponível é pulada e fica no carrinho (RN-077), em vez de abortar tudo como diz o requisito. |
| RF-C16 | RF-056 | parcial | A derivação é da spec 0002; aqui o domínio ganhou a mesma tabela-verdade e o ensaio a prova no banco. |
| RF-C12, RF-C14, RF-C15 | RF-057 | parcial | Nascimento conforme a aprovação, avanço pelas SCTASK, `concluido` e `nao_concluido` automáticos. A nota pública com o motivo da SCTASK não concluída não foi conferida. |
| RF-C17, RF-C21 | RF-059 | parcial (servidor; tela pendente) | Cancelamento na janela, pedido de cancelamento por nota pública e cascata para SCTASK e APR pendentes. |
| RF-C17 | RF-060 | parcial (servidor; tela pendente) | Cancela o que a pessoa pode, nota pública nos demais, cascata; terminais e decididas não mudam. |
| RF-C20 | RF-062 | parcial | Provado no banco que o agente da SCTASK não acha o outro RITM e que o resumo das irmãs não traz nota; as funções são da spec 0002. API, busca e kanban ficam com as suas specs. |
| RF-C12 | RF-065 | total | RITM vai a `rejeitado`, nenhuma SCTASK nasce e o motivo vira nota pública (CAT12i). |
| RF-C18, RF-C19 | RF-069 | parcial (servidor; tela pendente) | "Informar que não foi atendido" em até 5 dias úteis pelo calendário, RITM sem responsável e REQ de volta a `aberta`. A reabertura pelo agente e pelo coordenador é a do grafo da spec 0004. |
| RF-C14, RF-C15 | RF-160 | parcial | Etapas sequenciais e paralelas, futuras em `pendente`, avanço automático. SLA próprio por tarefa do modelo e edição do modelo ficam fora (seção 2). |
| RF-C14 | RF-161 | parcial | Condição por variável avaliada uma vez na criação. Grupo vindo de variável do tipo grupo não foi conferido. |
| RF-C11, RF-C12 | RF-164 | parcial | APR do RITM com decisão e efeito por gatilho. APR avulsa pelo agente e os outros alvos ficam pendentes. |
| RF-C11 | RF-165 | parcial | Níveis em série, "todos" e "qualquer um", solicitante e beneficiário fora de toda APR (RN-415). Configuração pelo painel fora; "maioria" é Fase 2. |
| RF-C12 | RF-166 | parcial | "Todos" e "qualquer um", com as pendentes do nível canceladas. "Maioria" é Fase 2 (P-048). |
| RF-C12 | RF-167 | parcial | Caso de uso de decidir, com motivo obrigatório na rejeição. Página, link do e-mail, Slack e Teams ficam pendentes (seção 2). |
| RF-C13 | RF-168 | parcial | Delegação pelo próprio delegante, para pessoa ativa, até 90 dias, com as pendentes opcionais. Delegação pelo administrador e o texto "em delegação de" não foram conferidos. |
| RF-C13 | RF-170 | parcial (servidor; tela pendente) | `minhas_aprovacoes` com as próprias e as delegadas no escopo. A página e a decisão em lote esperam o design. |
| RF-C06 | RF-050 | parcial (servidor; tela pendente) | Carrinho no banco, um por pessoa e portal, linha validada antes de gravar. A expiração em 30 dias com aviso é job de outra spec (seção 2); contador e anúncio são da tela. |
| RF-C06, RF-C17, RF-C18 | RF-058 | parcial | Beneficiário distinto por linha; o beneficiário pede cancelamento e informa que não foi atendido. A visibilidade de cada um é a RLS da spec 0002, e as notificações ao beneficiário não foram conferidas. |
| RF-C09 | RF-228 | parcial | A submissão devolve o prazo de cada RITM. A data prevista e o estado do SLA no portal não existem. |
