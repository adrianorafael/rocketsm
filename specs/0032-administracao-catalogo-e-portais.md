# Spec: Administração do catálogo, dos portais e da marca

| | |
| --- | --- |
| **Spec** | `0032-administracao-catalogo-e-portais` |
| **Status** | proposta, aprovação pendente (G1) |
| **Autor** | squad (analista e arquiteto) |
| **Data** | 2026-12-23 |
| **Base** | 0.32.1 (`ebf55a2`) |
| **Versão alvo** | a decidir na integração |
| **Stack** | Next.js 16.5.0, React 19.3, Supabase (`@supabase/ssr`), zod 4.6.7, Tailwind 4.3. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Prefixos** | requisitos RF-CA, casos CT-CA, ensaio ADC, fixtures `c2f00000`, provas 420 a 439, migrações a partir de 20270111100000 |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

## 1. Objetivo

Dar ao administrador as telas para pôr o portal em operação sem tocar no banco: criar o portal, as categorias, os itens, o formulário, as aprovações e o modelo de tarefas, publicar, e ajustar cor e texto. Hoje o catálogo só se cadastra como dono do banco (spec 0007, seção 2), e nenhuma migração cria portal.

**Entrega em duas partes, com corte declarado.** A **Entrega A** (TELA-209 a 215) é o que falta para operar. A **Entrega B** (TELA-216 e 217, cor e texto) vem depois e não segura o release.

## 2. O que já existe (conferido nas migrações e no código)

| Peça | Situação |
| --- | --- |
| Tabelas `portais`, `publico_portal`, `slugs_antigos_portal`, `categorias_catalogo`, `itens_catalogo`, `itens_catalogo_portais`, `acessos_item_catalogo`, `grupos_acesso_sensivel`, `niveis_aprovacao`, `regras_aprovacao`, `modelos_tarefas`, `etapas_modelo_tarefas`, `versoes_formulario`, `variaveis_item`, `instalacao` | existem, com RLS |
| Escrita pela sessão nessas tabelas | **não há** (nenhum `grant` de insert, update ou delete). Toda escrita é RPC nova |
| RPC de administração reaproveitável | só `public.definir_grupos_sensiveis_item` |
| Consumo (spec 0007): `portal_por_slug`, `formulario_do_item`, `disponibilidade_carrinho`, `submeter_carrinho`, `validar_respostas`, `fluxo_do_item` (foto de aprovações e etapas no RITM, RN-097), `criar_aprovacoes_nivel`, `substituto_aprovacao`, `criar_tarefas_item` (tolera etapa apagada) | prontos; **nenhuma é recriada aqui** |
| Regras no banco: portal com público restrito nunca é anônimo (`trg_portais_publico_restrito`), slug antigo (`trg_portais_slug_antigo`), um portal padrão (`uq_portais_padrao`), `ck_itens_catalogo_sensivel` e `_anonimo`, um nível por número | prontas |
| Trilha automática | `itens_catalogo`, `portais`, `niveis_aprovacao`, `regras_aprovacao`, `instalacao`, `grupos_acesso_sensivel`. As demais não têm gatilho |
| Leitura | `alcanca_portal` exige portal ativo (o administrador não lê o inativo pela Data API); `pode_ver_item` libera tudo ao administrador |
| Identidade no portal | `cor_primaria` e `texto_boas_vindas` chegam a `lib/dados/catalogo.ts`, mas **nenhum componente os usa**; o logotipo é o do FeedSM, fixo |
| Storage | bucket `marca` e políticas criados (sem SVG nas políticas); nenhum código envia arquivo |
| Telas da administração (spec 0021) | moldura, `sessaoDaAdministracao()`, `ComboboxDePessoa`, `MensagemDaAcao`, 404 pelo proxy |
| Formulário na tela | `lib/dominio/portal/formulario.ts` (sem Zod) avalia condição e visibilidade; `components/portal/formulario-do-item.tsx` desenha os campos |

## 3. Fora de escopo

O esquema atual não tem estas coisas e **nenhuma coluna é inventada** para elas (Fase 2; ver pendências):

- Upload de logotipo, favicon, capa e imagem de item (DA-1).
- Situação "desativado" separada de rascunho (só existe `publicado`).
- "Quem vê" e "quem solicita" por departamento ou localidade (só grupos).
- Item em várias categorias ou portais, e subcategorias.
- Destaques, avisos, rodapé e logotipo do tema escuro do portal.
- Grupo de fallback, lembrete e expiração configurável da aprovação (há o substituto do item e o prazo do nível).
- Duplicar, "Pré-visualizar como" (RN-099), conjuntos de variáveis reutilizáveis, diagrama do modelo.
- Arrastar e soltar (só botões "Subir" e "Descer").
- SLA próprio do item e SLA por tarefa (RN-094), modo `maioria`, variável `anexo` e variável sensível.
- Excluir portal, categoria, item ou modelo (desativar ou despublicar).
- Catálogo de conhecimento e categorias de registro (RF-338).

## 4. Requisitos funcionais

### Comum

| # | Requisito |
| --- | --- |
| RF-CA01 | Toda rota fica sob `app/administracao/`, começa por `sessaoDaAdministracao()` antes de ler `params` ou `searchParams`, sem `loading.tsx` no caminho; quem não administra recebe o 404 da rota inexistente; título por `generateMetadata` depois da guarda. A moldura ganha "Catálogo", "Modelos de tarefas", "Portais" e, na Entrega B, "Marca" |
| RF-CA02 | Concorrência otimista: toda leitura para edição devolve `atualizado_em` como **texto**; o salvar o devolve intacto; diferente do banco, `40001` e a faixa "Alguém alterou enquanto você editava. Atualize e refaça." O formulário mantém o digitado quando o servidor recusa. Salvar filhos do item (formulário, aprovações) confere e atualiza o `atualizado_em` do item |
| RF-CA03 | Perfil de demonstração isolado (`privado.perfil_demo_isolado()`): **recusado por inteiro** (`42501`) em todas as RPCs desta spec, como na configuração de mudanças (spec 0027). Portal e item com `lote_demo_id` continuam visíveis ao administrador comum, e as RPCs não gravam essa coluna |

### TELA-209 Catálogo (`/administracao/catalogo`)

| # | Requisito |
| --- | --- |
| RF-CA04 | Abas "Itens" e "Categorias". Itens: busca por nome, filtro por portal e situação (publicado, rascunho), selo com texto, contagem, 25 por página, "Novo item". Categorias: lista por portal com nome, ícone, ordem, ativa; criar e editar em diálogo, ordem por "Subir" e "Descer" |
| RF-CA05 | Categoria: nome 1 a 80, descrição até 300, ícone de lista fechada (os nomes de `components/ui/icone.tsx`), portal fixo depois de criada, ativa ou não. Sem portal cadastrado, o estado vazio leva a "Portais" |

### TELA-210 Editor de item (`/administracao/catalogo/itens/<id>` e `/administracao/catalogo/itens/novo`)

| # | Requisito |
| --- | --- |
| RF-CA06 | Abas "Dados", "Formulário", "Aprovações" e "Tarefas" como links (cada uma é rota ou âncora; a de tarefas escolhe o modelo e abre a TELA-213). Cabeçalho com situação e versão publicada do formulário |
| RF-CA07 | Dados: nome (1 a 160), descrição curta (300), descrição em texto puro (10.000), categoria (define o portal), grupo padrão, modelo de tarefas, por pessoa, aceita outra pessoa, quantidade máxima (1 a 50), sensível com grupo restrito, grupos com acesso sensível (RPC existente), visível sem login. "Quem vê e solicita": todos (sem linha) ou lista de grupos, cada um com a caixa "pode solicitar" |
| RF-CA08 | Os dados **não têm rascunho**: salvar um item publicado vale na hora, e a tela diz isso ("As mudanças valem agora para quem vê o item"). Formulário tem rascunho e publicação; aprovações e tarefas valem para os pedidos seguintes (RN-097) |
| RF-CA09 | "Publicar item" exige: categoria ativa, grupo padrão ativo (RN-095), ao menos uma versão do formulário (pode ser sem perguntas) e, se sensível, grupo restrito. A recusa lista tudo que falta. "Retirar do catálogo" volta a rascunho (RN-098) e desliga "visível sem login" |
| RF-CA10 | Marcar "visível sem login" e desmarcar "sensível" pedem confirmação em diálogo com o texto da RN-053 |

### TELA-211 Editor de formulário (`/administracao/catalogo/itens/<id>/formulario`)

| # | Requisito |
| --- | --- |
| RF-CA11 | Lista de variáveis, propriedades e prévia (abas abaixo de 768 px). Acrescentar, remover, "Subir" e "Descer" com anúncio da posição. Tipos: texto, texto longo, número, data, data e hora, escolha única, escolha múltipla, sim ou não, usuário, grupo, e-mail |
| RF-CA12 | Propriedades: nome técnico, rótulo, ajuda, obrigatória (sempre, nunca, quando), "mostrar quando" (condições unidas por E, escritas em frase), opções e validações do tipo. A ajuda ainda não aparece no portal: esta spec a desenha sob o campo em `formulario-do-item.tsx` (o leitor atual da definição tolera a chave, R10) |
| RF-CA13 | "Salvar rascunho" grava em `variaveis_item` (não muda o que o solicitante vê). "Publicar formulário" confirma, valida (seção 7.2) e cria a versão N+1 em `versoes_formulario`, que passa a ser a atual. `itens_catalogo.rascunho_salvo_em` diz se há rascunho: nulo, o editor mostra a versão atual e não há o que publicar; preenchido, as linhas são o rascunho, mesmo nenhuma (é assim que se publica um formulário sem perguntas). Publicar zera a marca. Linhas de carrinho antigas são revalidadas na submissão (RN-064) |
| RF-CA14 | Erro de definição aponta a variável ("Centro de custo depende de Módulo e precisa vir depois dele") e leva o foco a ela. A mesma função sem Zod valida na tela, na Server Action e, em porta SQL, no banco |
| RF-CA15 | Prévia: desenha o rascunho com os campos do portal, aplicando visibilidade e obrigatoriedade; não envia nada |

### TELA-212 Aprovações (`/administracao/catalogo/itens/<id>/aprovacoes`)

| # | Requisito |
| --- | --- |
| RF-CA16 | Níveis numerados e contíguos (até 10), "Subir" e "Descer"; cada um com modo (todos, qualquer um), prazo em horas (1 a 720, padrão 48), "exige justificativa" e de 1 a 20 regras: gestor do beneficiário, gestor do solicitante, dono de um serviço, grupo, pessoa. Substituto do item (pessoa) |
| RF-CA17 | Item sem nível: "Sem aprovação". Regra de gestor sem substituto pede confirmação: "Sem substituto, pedidos de pessoas sem gestor vão ao coordenador do grupo padrão; sem coordenador, o envio é recusado" |

### TELA-213 Modelos de tarefas (`/administracao/modelos-de-tarefas` e `/administracao/modelos-de-tarefas/<id>`)

| # | Requisito |
| --- | --- |
| RF-CA18 | Lista (nome, etapas, itens que usam, ativo) e "Novo modelo" (`/novo`) |
| RF-CA19 | Editor: etapas em sequência; tarefas da mesma etapa lado a lado com o rótulo "em paralelo". Cada tarefa: título (160, aceita `{{nome_tecnico}}`, `{{beneficiario}}`, `{{solicitante}}`), descrição (2.000), grupo (vazio: o do item), obrigatória, condição por variável (mesma forma do formulário). Etapa sem tarefa não salva; até 50 etapas e 100 tarefas |
| RF-CA20 | O editor mostra quais itens usam o modelo e avisa que vale para os pedidos seguintes. Condição que cita variável que um item não tem aparece como aviso, sem bloquear (o modelo é compartilhado) |

### TELA-214 e TELA-215 Portais (`/administracao/portais`, `/administracao/portais/<slug>`)

| # | Requisito |
| --- | --- |
| RF-CA21 | Lista: nome, endereço em mono, "Pública" ou "Exige login" com ícone e texto, ativo, padrão. "Novo portal" (`/novo`); o primeiro portal nasce padrão |
| RF-CA22 | Configuração: nome, slug (kebab-case, até 60, único; mudar avisa que o endereço antigo redireciona), descrição, quem acessa (todos os autenticados ou grupos), navegação sem login, ativo, padrão. Não se desativa nem se desmarca o padrão sem escolher outro |
| RF-CA23 | Ligar a navegação sem login abre confirmação com a quantidade e a lista dos itens e artigos marcados como públicos daquele portal. Portal com público restrito não pode ser público (RN-530): a tela desabilita e explica |

### TELA-216 e TELA-217 (Entrega B: cor e texto)

| # | Requisito |
| --- | --- |
| RF-CA24 | Identidade do portal (`/administracao/portais/<slug>/identidade-visual`): cor de destaque e texto de boas-vindas (1.000, texto puro), "Usar a cor da instalação". A tela mostra a razão de contraste com branco; abaixo de 4,5 não salva (tela e banco). Prévia |
| RF-CA25 | Marca (`/administracao/marca`): nome da empresa, nome exibido, cor primária (mesma regra), nome do remetente de e-mail (sem quebra de linha), nome e e-mail do encarregado de dados |
| RF-CA26 | Consumo: o início do portal mostra o texto de boas-vindas; no **tema claro**, a cor do portal (ou a da instalação, se diferente do padrão de fábrica `#1F4E79`) substitui `--acao-primaria-fundo`, `-hover` e `-ativo` por um `<style nonce>`; o tema escuro fica com as cores do sistema |

## 5. Requisitos não funcionais

Os das specs 0015 e 0021: WCAG 2.2 AA, teclado em tudo, 320 px sem rolagem horizontal, sem atributo `style`, sem script inline, `Dialogo` fora do `<form>` da tela, mensagens em pt-BR num módulo por área. Leituras com no máximo 200 linhas por lista.

## 6. Telas e rotas

| Tela | Rota | Entrega |
| --- | --- | --- |
| TELA-209 | `/administracao/catalogo` | A |
| TELA-210 | `/administracao/catalogo/itens/novo`, `/administracao/catalogo/itens/<id>` | A |
| TELA-211 | `/administracao/catalogo/itens/<id>/formulario` | A |
| TELA-212 | `/administracao/catalogo/itens/<id>/aprovacoes` | A |
| TELA-213 | `/administracao/modelos-de-tarefas`, `.../novo`, `.../<id>` | A |
| TELA-214 | `/administracao/portais`, `.../novo` | A |
| TELA-215 | `/administracao/portais/<slug>` | A |
| TELA-216 | `/administracao/portais/<slug>/identidade-visual` | B |
| TELA-217 | `/administracao/marca` | B |

Todas por `rota()` em `lib/rotas.ts`. Camadas (ADR 0025): `app/_acoes/administracao-catalogo.ts` chama `lib/casos-de-uso/administracao/catalogo.ts`, que decide em `lib/dominio/catalogo/definicao.ts` (puro, sem Zod) e `lib/dominio/administracao/` e grava por `lib/dados/catalogo-administracao.ts`. Toda Server Action começa por `exigirAdministracao` e valida a entrada com Zod.

## 7. Contratos (só os novos)

### 7.1 RPCs

Todas `security definer`, `set search_path = ''`, sem execução para `public` e `anon`. A primeira instrução é `perform privado.entrar_na_administracao(p_id_correlacao)` (sessão, conta ativa, MFA, papel; `42501`), seguida da recusa do perfil isolado (RF-CA03). Cada linha das duas guardas termina em `-- <nome da RPC>` (como na spec 0023), para a prova tirar uma só. Entrada em `jsonb` com **lista fechada de chaves** (chave a mais: `22023`). Respostas lidas por esquema Zod estrito. Onde não há gatilho de trilha (categoria, rascunho e versão do formulário, modelo, etapas, acessos, público do portal, portal do item), a RPC chama `privado.registrar_acao_de_pessoas`.

| RPC | Faz |
| --- | --- |
| `ler_catalogo_da_administracao(p_busca, p_situacao, p_portal_id, p_pagina)` | itens da página, total, categorias e portais (também inativos) |
| `ler_item_da_administracao(p_item_id)` | item, acessos, grupos sensíveis, rascunho, versão atual, níveis e regras, opções (categorias, grupos, modelos, serviços). Nulo vira 404. Com `rascunho_salvo_em` nulo, o rascunho é a versão atual |
| `ler_modelos_de_tarefas_da_administracao(p_id)` | lista, ou um modelo com etapas e itens que usam |
| `ler_portais_da_administracao(p_slug)` | lista, ou um com grupos, outros portais e o que ficaria público |
| `salvar_categoria_do_catalogo(p_id, p_atualizado_em, p_dados)` | criar ou editar (nome diferente de `salvar_categoria`, que é das categorias de registro) |
| `salvar_item_do_catalogo(p_id, p_atualizado_em, p_dados)` | dados e acessos; `itens_catalogo_portais` é derivado do portal da categoria; `disponivel_api`, `lote_demo_id`, `publicado` e a versão não entram |
| `publicar_item_do_catalogo(p_id, p_atualizado_em, p_publicado)` | RF-CA09 |
| `salvar_rascunho_do_formulario(p_item_id, p_atualizado_em, p_variaveis)` | substitui `variaveis_item` (até 50; só exige nomes técnicos válidos e únicos e tamanhos) |
| `publicar_formulario_do_item(p_item_id, p_atualizado_em)` | monta a definição das linhas, valida (7.2), cria a versão sob `for update` do item |
| `salvar_aprovacoes_do_item(p_item_id, p_atualizado_em, p_niveis, p_substituto_id)` | substitui níveis e regras; `maioria` recusado; grupo e pessoa ativos; `dono_servico` exige `servico_id` |
| `salvar_modelo_de_tarefas(p_id, p_atualizado_em, p_dados)` | modelo e etapas; etapa com `id` é atualizada no lugar |
| `salvar_portal(p_id, p_atualizado_em, p_dados)` | dados, público e padrão (troca o padrão na mesma transação); ordem que respeita o gatilho do público restrito |
| `salvar_identidade_do_portal(p_id, p_atualizado_em, p_cor, p_texto)` | Entrega B |
| `ler_marca_da_instalacao()`, `salvar_marca_da_instalacao(p_atualizado_em, p_dados)` | Entrega B |

Erros: `42501` sem permissão, `P0002` não encontrado, `40001` versão velha, `22023` entrada inválida (com `detail` de código estável e o campo, nunca texto do banco na tela, CTRL-045), `23514` regra, `23505` slug repetido.

### 7.2 Definição do formulário (duas portas)

`privado.problema_da_definicao(jsonb)` e `problemaDaDefinicao` em `lib/dominio/catalogo/definicao.ts`, com as fixtures `tests/fixtures/definicao-casos.json`. Devolvem o primeiro `{variavel, codigo}`:

1. Lista de 0 a 50 objetos só com as chaves da spec 0007, seção 5.
2. `nome_tecnico` `^[a-z][a-z0-9_]{0,59}$` e único; rótulo 1 a 160; ajuda até 500.
3. Tipo dos aceitos em RF-CA11 (`anexo` recusado); `sensivel` falso (o banco recusaria o envio).
4. Escolha exige 1 a 100 opções, valores únicos de 1 a 100 caracteres, ao menos uma ativa; outros tipos sem opções.
5. `validacao` só com as chaves do tipo, números (inteiros onde couber), mínimo não maior que máximo. Importa: `erro_do_valor` converte esses campos, e valor malformado quebraria todo envio do item.
6. Condição: lista de `{variavel, operador, valor}`, com `variavel` **anterior** na lista (recusa ciclo e referência inexistente), operador da lista, valor ausente em `preenchida` e `nao_preenchida`.

### 7.3 Esquema (só aditivo, R10)

`variaveis_item.obrigatoria_quando jsonb`; `itens_catalogo.rascunho_salvo_em timestamptz`; `categorias_catalogo.atualizado_em` e `modelos_tarefas.atualizado_em` (com o gatilho `definir_atualizado_em`). Nenhuma tabela nova, nenhuma coluna em `instalacao`. O rascunho fica em `variaveis_item`, sem `grant` à sessão (conferir no ADC09), nunca numa coluna de `itens_catalogo`, que o solicitante lê.

## 8. Segurança e ameaças

| Ameaça | Controle |
| --- | --- |
| Quem não administra grava pela Data API | sem `grant` de escrita; toda RPC começa pela guarda; provas 420 a 424 |
| XSS em nome, descrição, rótulo, ajuda, opção, boas-vindas | tudo é texto desenhado pelo React (`whitespace-pre-line` para quebra de linha); **nenhum `dangerouslySetInnerHTML` novo** (CT-O07); sem Markdown nem HTML |
| Injeção de CSS pela cor | `^#[0-9A-Fa-f]{6}$` na coluna, na RPC e de novo no render; só essa cadeia entra no `<style nonce>`; a CSP não muda. A verificar: `<style nonce>` do React 19 com o `x-nonce` do proxy, e o efeito em `telas-tema.test.ts` |
| Prévia de cor sem atributo `style` | `<svg>` com atributo `fill` (a verificar na contagem de violações do e2e) |
| URL ou caminho controlado pelo administrador | nenhum campo de URL ou caminho é editável (`logo_caminho`, `imagem_caminho` fora) |
| Ícone arbitrário | lista fechada |
| Formulário publicado que derruba o envio | validação da seção 7.2 nas duas portas |
| Condição ou texto de tarefa gigante | limites de RF-CA19 e tamanho do `jsonb` até 256 KB por chamada |
| Cabeçalho de e-mail pelo nome do remetente | sem CR, LF, `<` e `>` |
| Item sensível aberto sem querer | confirmação (RF-CA10); o banco mantém `ck_itens_catalogo_*`; registros já criados guardam a própria marca |
| Catálogo exposto sem login | dois atos explícitos (item e portal), ambos confirmados; a vitrine anônima continua a mesma |
| Demonstração alcançando dado real | RF-CA03, provas 431 e 432 |

**Reautenticação (RF-D20 da spec 0021):** nenhuma ação desta spec concede ou toma conta privilegiada, então nenhuma a exige (DA-4). Sem limite de taxa novo (ação de administrador, como na spec 0021). Log sem textos do catálogo.

## 9. Critérios de aceite e casos de teste

### Aceite principal

**Dado** uma instalação sem portal, **quando** o administrador cria o portal "TI", a categoria "Acessos", o item "Acesso ao ERP" com uma pergunta, um nível "gestor do beneficiário" e um modelo com uma tarefa, publica o formulário e o item, **então** Carla abre `/portais/ti`, pede o item, o gestor aprova e a SCTASK nasce, sem nenhum comando no banco.

### Unitários (`tests/unit/`)

- CT-CA01 `problemaDaDefinicao` contra as fixtures, 100% de linhas e ramos.
- CT-CA02 esquemas Zod de entrada: chave a mais, limites, UUID e id.
- CT-CA03 esquemas estritos das leituras contra `tests/fixtures/catalogo-administracao-formatos.json`.
- CT-CA04 contraste e derivação da cor (Entrega B); cor fora do padrão não gera estilo.
- CT-CA05 rotas e telas: `sessaoDaAdministracao` antes de `params`, sem `loading.tsx`, sem `dangerouslySetInnerHTML`, ícones da categoria iguais aos de `Icone`.

### Ensaio (`qa/banco/catalogo-administracao.sql`, antes do `configuracao.sql`)

ADC01 paridade da definição; ADC02a a ADC02o, um por RPC, recusam sem papel, sem MFA e inativo; ADC02z confere pelo OID que `anon` não executa nenhuma; ADC03 categoria; ADC04 item e acessos, portal derivado; ADC05 publicar e suas recusas; ADC06 rascunho e versão, concorrência; ADC07 níveis e regras; ADC08 modelo, etapa apagada com RITM pendente; ADC09 sessão não lê nem grava `variaveis_item` e não grava nas tabelas; ADC10 portal, padrão, slug antigo, público restrito; ADC11a (leituras) e ADC11b (escritas) recusam o perfil isolado; ADC12 trilha; ADC13 jornada completa (aceite); ADC14 identidade e marca (Entrega B).

### Provas (`qa/banco/provar-regressao.sh`, linha de forma fixa, `sem_linha` ou `provar_sem`)

| Prova | Tira | Espera |
| --- | --- | --- |
| 420 | a guarda das leituras do catálogo e do item | os ADC02 dessas duas |
| 421 | a guarda de `salvar_item` e `publicar_item` | os ADC02 dessas duas |
| 422 | a guarda dos dois saves do formulário | os ADC02 dessas duas |
| 423 | a guarda de aprovações, do modelo e da leitura dos modelos | os ADC02 dessas três |
| 424 | a guarda de categoria, portal e da leitura dos portais | os ADC02 dessas três |
| 425 | a conferência do `atualizado_em` do item | ADC06 |
| 426 | a validação na publicação do formulário | ADC06 |
| 427 | a regra "variável anterior" da condição | ADC01 |
| 428 | a regra de `validacao` numérica | ADC01 |
| 429 | a exigência de versão e grupo padrão para publicar item | ADC05 |
| 430 | a recusa de `maioria` e de grupo ou pessoa inativos | ADC07 |
| 431 | a recusa do perfil isolado nas leituras | ADC11a |
| 432 | a recusa do perfil isolado nas escritas | ADC11b |
| 433 | a recusa de desativar o portal padrão | ADC10 |
| 434 | a lista fechada de chaves do item | ADC04 |
| 435 | o `revoke` de `anon` nas RPCs (troca por `grant`) | ADC02z |
| 436 | o portal derivado da categoria | ADC04 |
| 437 | a trilha das tabelas sem gatilho | ADC12 |
| 438 | a regra de contraste no banco (Entrega B) | ADC14 |
| 439 | a guarda de identidade e marca (Entrega B) | ADC02 das três RPCs da Entrega B |

Nenhuma função `privado` nova recebe `grant`: as listas PRV12 não mudam.

### e2e (`tests/e2e/catalogo-administracao.e2e.mjs`, falso em `catalogo-administracao-falso.mjs`, `E2E_SO_ADM_CATALOGO=1`)

CT-CA06 404 para quem não administra, igual ao da rota inexistente; CT-CA07 portal, categoria, item e publicação pela tela; CT-CA08 editor de formulário só pelo teclado, erro de condição com foco, prévia; CT-CA09 aprovações e modelo; CT-CA10 conflito de versão mantém o digitado; CT-CA11 axe, 320 e 360 px, zero violação de CSP; CT-CA12 identidade: contraste bloqueia e a cor chega ao portal (Entrega B).

## 10. Migrações

| Arquivo | Conteúdo |
| --- | --- |
| `20270111100000_amplia_catalogo_para_administracao.sql` | colunas e gatilhos da 7.3, `privado.problema_da_definicao` |
| `20270111100100_cria_leituras_da_administracao_do_catalogo.sql` | as quatro leituras |
| `20270111100200_cria_escrita_de_itens_e_formularios.sql` | categoria, item, publicação, formulário |
| `20270111100300_cria_escrita_de_aprovacoes_modelos_e_portais.sql` | aprovações, modelo, portal |
| `20270111100400_cria_identidade_e_marca.sql` | Entrega B |

Todas idempotentes; o código anterior continua funcionando. Ao entregar: `CHANGELOG.md`, `README.md`, `AGENTS.md` (armadilhas e linhas fixas).

## 11. A verificar

- `<style nonce>` renderizado por Server Component sob a CSP (CT-CA11) e a convivência com o `@theme` (CT-T01).
- Se a política restritiva de MFA e do lote das tabelas tocadas não interfere nas funções definer (o dono não passa pela RLS; o ensaio prova).
- Se algum fluxo existente depende de item com mais de um portal (seed ou fixtures): a derivação da RF-CA07 não pode apagar ligação sem o administrador salvar o item.
- O que mostra um portal cuja categoria está inativa.
- Comportamento num projeto hospedado (PEND de ambiente, como nas demais specs).

## 12. Divergências e decisões abertas

| # | Decisão | Recomendação |
| --- | --- | --- |
| DA-1 | Upload de marca (logotipo, favicon, capa, imagem de item). O bucket existe, mas não há antivírus (ADR 0022), o Storage é só stub no ensaio e inexiste no falso do e2e, e há um só `logo_caminho` para dois temas | **Cortar para a Fase 2**; agora cor e texto. Diverge de RF-336 e do aceite do SVG |
| DA-2 | Dados do item sem rascunho (o quadro da TELA-210 mostra rascunho e publicado) | Aceitar: rascunho só no formulário, com o aviso da RF-CA08 |
| DA-3 | RN-052 pede item em várias categorias e portais; o esquema tem uma categoria | Um portal por item (o da categoria) agora; várias na Fase 2 |
| DA-4 | Exigir reautenticação para "tornar público" ou mudar aprovadores | Não agora; decidir junto da PEND-282 |
| DA-5 | Contraste "nos dois temas" (TELA-216 e 217) | Cor do administrador só no tema claro, conferida contra branco (4,5); o escuro fica com as cores do sistema |
| DA-6 | Reordenar por arrasto (design) | Só "Subir" e "Descer" agora; parecer da Designer |
| DA-7 | "Qualquer subconjunto" de quem solicita (RN-058): o banco não representa "todos veem, só um grupo solicita" | Aceitar a lista de grupos; a regra completa na Fase 2 |
| DA-8 | Duas entregas: A (TELA-209 a 215) e B (216 e 217) | Aceitar; só a A segura o release |

### Pendências propostas (sem número)

- Upload de marca com antivírus e logotipo por tema.
- Situação "desativado" do item e exclusão de rascunho nunca usado.
- Público por departamento e localidade.
- Item em várias categorias e subcategorias.
- Destaques, avisos e rodapé do portal.
- Grupo de fallback, lembrete e expiração da aprovação.
- Duplicar, "Pré-visualizar como", conjuntos reutilizáveis, diagrama e arrasto.
- SLA do item e da tarefa pela tela.

## 13. Estimativa

Sem medição anterior para comparar; é uma estimativa por tamanho, para um agente, com o ensaio e o e2e da área.

| Bloco | Estimativa |
| --- | --- |
| Migrações, portas da definição e ensaio ADC com provas | 2 a 3 h |
| Camadas e TELA-209, 210, 214, 215 | 2 a 3 h |
| TELA-211, 212, 213 | 2 a 3 h |
| e2e, documentação e correções | 1 a 2 h |
| **Entrega A** | **7 a 11 h** (um dia cheio, sem folga) |
| **Entrega B** | 2 a 3 h |

A revisão (R19) é à parte. Se o dia apertar, cortar nesta ordem: Entrega B; prévia da TELA-211; edição de modelo existente além de criar.

## 14. Aprovação

**Decisões (Product Owner delegado, 2026-12-23):** DA-1 a DA-8 seguem a recomendação da seção 12: upload de imagens vai para a Fase 2, um portal por item, só "Subir" e "Descer", entregas A e B.

**G1 (2026-12-23):** aprovada com as condições C1 a C9 de `docs/09-seguranca/revisao-spec-0032.md`, por emenda antes do código. A DA-4 é aceita com condição (C1, C4 e C7).

## 15. Emenda do G1 (C1 a C9)

Escrita antes do código. Onde diverge das seções 4 a 9, esta emenda vale. A tabela de provas vigente é a da seção 3 de `docs/09-seguranca/revisao-spec-0032.md`, não a da seção 9.

### 15.1 C1: nada vira visível sem login sem confirmação, e "quem vê" restrito nunca é público

1. A RPC recusa (`23514`, `publico_restrito`) "visível sem login" junto de qualquer linha em `acessos_item_catalogo` (os dois vêm no mesmo `salvar_item_do_catalogo`, por isso vale nas duas ordens). Publicar, salvar dados e mudar a categoria passam pela mesma conferência.
2. **Leitura (PEND-610):** a regra vale também para o que já está gravado. `privado.item_vitrine_anonima` passa a exigir nenhuma linha em `acessos_item_catalogo` (dela dependem `formulario_do_item` anônimo e `itens_catalogo_portais_select_anon`), e `itens_catalogo_select_anon` passa a chamá-la. A linha com `publico_anonimo` e "quem vê" restrito fica gravada, mas o anônimo não a lê.
3. Todo resultado que passa a ser visível a anônimo exige `confirma_publico: true` nos `p_dados`: marcar o item; mudar a categoria de um item marcado para a de um portal público e ativo; publicar o item marcado não existe (`ck_itens_catalogo_anonimo` exige publicado); tornar o portal público ou reativar um portal público; criar portal público. Sem ela, `23514` com o detalhe `confirmacao_publico`.
4. "Visível sem login" num item não publicado é `23514` (o banco já recusa). "Retirar do catálogo" desliga a marca.

### 15.2 C2: lote de demonstração igual nas referências

Com `instalacao.demo_dedicada` falso, toda referência gravada precisa ter o mesmo lote do objeto (`is not distinct from`; nulo é o dado real), e as opções das telas seguem o mesmo filtro. Com `demo_dedicada` verdadeiro, nada muda.

| Objeto | Lote do objeto | Referências conferidas |
| --- | --- | --- |
| Portal | `portais.lote_demo_id` | grupos do público; portal padrão precisa ser real |
| Categoria | o do portal (não tem coluna) | portal |
| Item | `itens_catalogo.lote_demo_id` (item novo: nulo) | categoria, grupo padrão, restrito, sensíveis, de acesso, pessoa substituta, grupos e pessoas dos níveis, serviço, modelo de tarefas |
| Modelo de tarefas | não tem coluna: é o lote comum dos grupos das etapas e dos itens que o usam; divergir é recusa | grupos das etapas e itens que o usam |
| Serviço (regra `dono_servico`) | não tem coluna: é real; o dono, se houver, precisa ter o lote do item | só item real |

`definir_grupos_sensiveis_item` é recriada por cópia com a mesma conferência. Referência de outro lote é `23514`, detalhe `lote`.

### 15.3 C3: a definição do formulário (substitui a seção 7.2)

Duas portas: `privado.problema_da_definicao(jsonb)` e `problemaDaDefinicao` em `lib/dominio/catalogo/definicao.ts` (puro, sem Zod, porque o editor é Client Component e `formulario.ts` importa o Zod), com as fixtures `tests/fixtures/definicao-casos.json`. `validar_respostas` e `comparacao_verdadeira` não são recriadas: as divergências (c), (d) e (e) do G0032-03 ficam fechadas recusando na definição. Devolvem o primeiro `{variavel, codigo}`, na ordem da lista.

1. Lista de 0 a 50 objetos, só com as chaves `nome_tecnico`, `rotulo`, `ajuda`, `tipo`, `obrigatoria`, `obrigatoria_quando`, `condicao_visibilidade`, `opcoes`, `validacao`, `sensivel` (senão `chave`; o que não é objeto, `formato`).
2. `nome_tecnico` `^[a-z][a-z0-9_]{0,59}$` (`nome`), único (`nome_repetido`), e diferente de `beneficiario` e `solicitante` (`nome_reservado`). `rotulo` texto de 1 a 160 (`rotulo`); `ajuda`, se houver, texto de até 500 (`ajuda`).
3. `tipo` obrigatório, um dos onze do RF-CA11 (`tipo`; `anexo` recusado).
4. `obrigatoria` e `sensivel`, se houver, booleanos; `sensivel` verdadeiro é recusado (`booleano`, `sensivel`).
5. `opcoes`: só em escolha, lista de 1 a 100 objetos `{valor, rotulo, ativa}` (`ativa` booleano, se houver), `valor` 1 a 100 único, `rotulo` 1 a 160, ao menos uma ativa. Nos outros tipos, ausente ou nula (`opcoes`).
6. `validacao` (objeto, só as chaves do tipo; `validacao`): texto e texto longo, `max_caracteres` inteiro de 1 a 4000; número, `minimo` e `maximo` de -1e15 a 1e15, `inteiro` booleano; data, `min_dias` e `max_dias` inteiros de -36500 a 36500; escolha múltipla, `min_escolhas` e `max_escolhas` inteiros de 0 a 100; o mínimo não passa do máximo. Os demais tipos não aceitam chave. No SQL, inteiro é o texto sem ponto nem expoente (mais estrito que o JavaScript só para chamada direta à Data API).
7. Condição (`obrigatoria_quando` e `condicao_visibilidade`): ausente ou nula, ou lista de 1 a 10 objetos `{variavel, operador, valor}` (`condicao`; lista vazia recusada), `variavel` **anterior** na lista (`referencia`), `operador` da lista (`operador`), `valor` ausente em `preenchida` e `nao_preenchida` e presente e do tipo da variável citada nos demais (`valor`): texto, texto longo, e-mail, data, data e hora, escolha única e usuário pedem texto; número e grupo pedem número; sim ou não pede booleano; escolha múltipla pede lista de textos em `igual` e `diferente` e texto em `contem`. `contem` só em variável de texto ou escolha múltipla; `maior` e `menor` só em número, data e data e hora (senão `operador`).
8. A definição publicada omite chave nula (nunca grava `null` JSON) e o corpo inteiro tem até 256 KB.
9. A condição de etapa do modelo passa por `privado.problema_da_condicao(jsonb)` e `problemaDaCondicao` (mesma forma: lista de 1 a 10, chaves, operador, `valor` presente ou ausente conforme o operador, e do tipo texto, número, booleano ou lista de textos), sem a regra da variável anterior, porque o modelo é compartilhado.

Toda definição aceita roda em `privado.validar_respostas` sem exceção (ensaio ADC01).

### 15.4 C4 a C7 e C9

- **C4:** salvar um item publicado revalida o RF-CA09 (categoria ativa, grupo padrão ativo e de atendimento, versão publicada, restrito se sensível). Grupo padrão, restrito e de etapa: ativo e de `atendimento`; grupo aprovador: ativo, `atendimento` ou `aprovacao`. Desativar categoria não retira itens publicados (eles somem da navegação; salvar um deles exige categoria ativa); modelo inativo só impede ligação nova. Público do item e do portal vem com `modo` (`todos` ou `grupos`; `grupos` vazio é `22023`); passar de `grupos` para `todos` exige `confirma_todos: true`; remover todos os níveis de um item publicado exige `confirma_sem_aprovacao: true`.
- **C5:** toda RPC de escrita trava o pai com `for no key update` antes de ler ou gravar, compara `timestamptz` com `is distinct from` (nulo em registro existente é `40001`) e atualiza o `atualizado_em` do pai mesmo quando só os filhos mudam. Id de filho (etapa) que não é do pai é `22023`. `23505` distingue slug de portal padrão pelo nome da restrição.
- **C6:** nenhuma linha própria para o perfil isolado (a guarda única já o recusa: `papeis_atuais` tira `administrador` dele); a ADC11 continua provando a recusa.
- **C7:** ações nomeadas na trilha, com antes e depois só de ids e marcas: `item_tornado_publico`, `portal_tornado_publico`, `acesso_sensivel_alterado` (marca, grupo restrito e lista) e `aprovacao_do_item_alterada`. Desmarcar sensível apaga a lista de `grupos_acesso_sensivel` do item. Nível e regra sem mudança não são apagados.
- **C9:** slug `novo` reservado no banco e na porta, e slug antigo de outro portal é recusado (G0032-11); a publicação do formulário avisa de `usuario` ou `grupo` obrigatória sempre, de carrinhos com versão antiga, de item anônimo e de condição do modelo sem variável, e a corrida com a submissão fica como resíduo (falha fechada, G0032-12); G0032-13 é da entrega B; `revoke` de `public`, `anon` e `service_role` nas RPCs e de todos, `authenticated` incluído, nas funções de `privado` (G0032-14), com `p_id_correlacao` em toda RPC de escrita.
- **C8** é da entrega B.

A Prova 423 tem duas linhas, cada uma com a sua verificação: a recusa na gravação (ADC04) e o filtro na leitura (ADC02, PEND-610).

## 16. Desvios da implementação (entrega A)

1. A porta da definição devolve `{posicao, codigo}` (posição de 1 a 50 na lista; 0 para o corpo inteiro), não `{variavel, codigo}` de C3: a variável com nome inválido ou repetido não tem nome confiável para apontar. A tela leva a posição à pergunta e escreve o texto por `mensagemDoProblema`.
2. `confirma_sem_aprovacao` é parâmetro próprio de `public.salvar_aprovacoes_do_item` (`p_confirma_sem_aprovacao`), não chave de `p_dados`: a RPC recebe os níveis como lista, sem objeto de dados em volta.
3. As recusas saem com o código no `detail` (`privado.catalogo_recusa(errcode, detalhe)`), e a camada de dados traduz pelo SQLSTATE e pelo `detail` (`mensagemDaRecusaDoCatalogo` em `lib/dominio/catalogo/administracao.ts`), não só pelo SQLSTATE como `lib/dados/rpc.ts`: `requisitos:<lista>` e `definicao:<posição>:<código>` dizem o que falta.
4. A prévia do formulário ("Pré-visualizar como", TELA-211) ficou de fora desta entrega, como o plano de corte previa; o editor aponta a pergunta com problema antes de publicar pela mesma porta do banco.
5. O rascunho do formulário pode estar incompleto (só nome técnico e tipo são conferidos na gravação); a definição inteira é conferida na publicação, na tela e no banco.
6. Os testes das telas são o e2e (`tests/e2e/catalogo-administracao.e2e.mjs`, `E2E_SO_ADM_CATALOGO=1`, falso em `tests/e2e/catalogo-administracao-falso.mjs`), e a forma real das quatro leituras está em `tests/fixtures/catalogo-administracao-formatos.json`, gerada no ensaio.

## 17. Emenda da entrega B (2026-12-28): cor e texto

Decisões do orquestrador como delegado do PO, com as condições C8 e G0032-13 da revisão:

**Corte.** Os quadros do Figma da TELA-216 e da TELA-217 vão além do RF-CA24 e do RF-CA25. Ficam de fora: logotipos, favicon, cor de destaque, rodapé, link da política e o nome exibido. Também fica de fora o nome do remetente (G0032-13), porque nada o lê: o envio usa `EMAIL_REMETENTE_PADRAO`. A tela não desenha controle sem efeito. Tudo isso vai para a PEND-637 (Fase 2).

**TELA-216**, aba "Identidade visual" do portal (`/administracao/portais/<slug>/identidade-visual`), com a aba "Configuração" ao lado:

- Cor primária: vazia herda a da instalação, e "Usar a cor da instalação" limpa o campo.
- Texto de boas-vindas: até 1.000 caracteres, texto puro, sem caractere de controle além da quebra de linha.
- A razão de contraste do texto branco sobre a cor aparece em número. Abaixo de 4,5, o botão de salvar fica preso, e o banco também recusa.
- Prévia do botão principal no tema claro (o cabeçalho do portal tem fundo neutro e não muda). O escuro fica com as cores do sistema (RF-CA26), e a tela diz isso em vez de mostrar uma prévia escura.

**TELA-217**, Marca (`/administracao/marca`):

- Só a cor primária da instalação, com a mesma regra e a mesma prévia.
- O nome da empresa e o encarregado têm um só escritor, a identificação da spec 0034 (`salvar_identificacao_da_instalacao`, com a regra de depois do go-live). A marca leva até ela por link e não grava esses campos.

**Banco.** A migração é `20270114101700_cria_identidade_e_marca.sql`. O nome da seção 10, `20270111100400`, ficaria antes de migrações já aplicadas (desvio).

- `ler_identidade_do_portal(p_id)` devolve `{cor_primaria, texto_boas_vindas, atualizado_em, cor_da_instalacao}`.
  - É leitura nova, porque `ler_portais_da_administracao` é lida por esquema estrito (R10).
- `salvar_identidade_do_portal(p_id, p_atualizado_em, p_cor, p_texto)` grava os dois campos.
- `ler_marca_da_instalacao()` devolve `{cor_primaria, atualizado_em}`.
- `salvar_marca_da_instalacao(p_atualizado_em, p_dados)` aceita em `p_dados` só a chave `cor_primaria` (lista fechada; chave a mais é `22023`).
- As quatro usam a guarda `privado.entrar_na_administracao(null)`, travam a linha com `for no key update` e comparam o `atualizado_em` com `is distinct from` (`40001`).
- Recusas: contraste abaixo de 4,5 dá `23514` com `detail` `contraste`; formato fora da regra dá `22023`.
- A trilha fica com o gatilho de auditoria das duas tabelas.

**Contraste em duas portas.** A razão de contraste do branco sobre a cor, pela fórmula da WCAG 2.2 com luminância relativa, fica em `lib/dominio/catalogo/marca.ts` (puro, sem Zod) e em `privado.contraste_com_branco(text)`. As duas portas são provadas pelas mesmas fixtures (`tests/fixtures/marca-casos.json`, com cores dos dois lados de 4,5), comparadas com duas casas decimais.

**Derivação de hover e ativo (C8).** Hover e ativo saem por aritmética inteira, um canal de cada vez: 85% e 70% do valor, arredondados para baixo. Escurecer só aumenta o contraste com o branco, então as três cores passam de 4,5 quando a base passa. O teste confere as três.

**Entrega da cor (C8).**

- O layout do portal emite `<link rel="stylesheet" href="/estilos/marca?cor=RRGGBB">` só quando a cor vale: a do portal, ou a da instalação se diferente do padrão de fábrica `#1F4E79`.
- O Route Handler `app/estilos/marca/route.ts` não lê o banco. Ele revalida o hexadecimal (formato e contraste) e responde `text/css`.
  - A resposta tem `Cache-Control: public, max-age=31536000, immutable`: o endereço muda com a cor.
  - O conteúdo troca `--acao-primaria-fundo`, `-hover` e `-ativo` dentro de `[data-marca]`.
  - O seletor vale só no tema claro, nas duas formas: `html[data-tema="claro"] [data-marca]`, e `html:not([data-tema]) [data-marca]` dentro de `@media not (prefers-color-scheme: dark)`.
  - Cor inválida ou abaixo de 4,5 dá corpo vazio.
- A CSP já aceita `'self'` em `style-src`: sem nonce, o `<link>` sobrevive à navegação no cliente. Um `<link>` que fique no documento depois de sair do portal não pinta nada fora de `[data-marca]`.
- O início do portal mostra o texto de boas-vindas num parágrafo abaixo do título, que não muda.

**Ensaio e provas.**

- ADC14: contraste no banco, as quatro RPCs, recusas e paridade.
- ADC02 das quatro RPCs novas.
- Prova 438: a regra de contraste. Prova 439: a guarda.

