# Spec 0029: conhecimento interno e busca global

| | |
| --- | --- |
| **Spec** | `specs/0029-conhecimento-interno-e-busca-global.md` |
| **Status** | Aprovada no G1 com as condições C1 a C11, cumpridas na emenda da seção 15. Fase A implementada (ver "Desvios na implementação" e "Verificação"); a fase B (busca) ainda não |
| **Autor** | Analista de produto e arquiteto (IA) |
| **Data** | 2026-12-22 |
| **Versão alvo** | 0.25.0 (fase A) e 0.28.0 (fase B) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7 (versões declaradas na spec 0023) |
| **Nível de segurança (R7)** | N3 (P-001) |
| **Squad** | Os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | Spec 0023 (moldura e guarda do console), integrada na 0.23.0; specs 0010 (base de conhecimento no banco) e 0025 (artigo no portal), já integradas |

## 1. Objetivo

Dar a quem atende e escreve as telas da base de conhecimento (TELA-126, TELA-127, TELA-128) e a busca global do console (TELA-113): registros, artigos e pessoas, só o que a pessoa pode ver.

### Por que este recorte

A spec 0010 já entregou o servidor dos artigos (grafo, versões, visibilidade, vínculos, Markdown seguro) e as Server Actions em `app/_acoes/conhecimento.ts`, sem tela. A spec 0023 deixou a busca e o conhecimento interno fora da moldura (P-350). Falta a tela, duas leituras de apoio e a busca global, que não existe no banco.

Entrega em duas fases, cada uma com revisão própria: **A** (base de conhecimento) e **B** (busca global). A fase A não depende da B.

### Estimativa

Tempo de trabalho de agente, a calibrar pela spec 0023: fase A de 2 a 3 horas, fase B de 1 a 2 horas, mais as voltas de revisão. Não inclui a revisão humana nem a conferência num projeto real.

## 2. O que já existe (reaproveitar, não duplicar)

| Peça | Origem | Uso aqui |
| --- | --- | --- |
| RPCs `criar_artigo`, `salvar_artigo`, `publicar_artigo`, `arquivar_artigo`, `duplicar_artigo`, `definir_visibilidade_artigo`, `restaurar_versao_artigo`, `gerar_erro_conhecido`, `vincular_artigo` | Spec 0010, migrações 20261210100000 a 100200 (`security definer`) | Toda escrita. Nenhuma é recriada (as Provas antigas continuam valendo) |
| `ler_artigo`, `versoes_do_artigo`, `ler_versao_artigo`, `vinculos_do_artigo` | Spec 0010 | TELA-127 e TELA-128 |
| Server Actions, casos de uso, `lib/dados/conhecimento.ts`, `lib/dominio/conhecimento/*` (grafo, Markdown, comparação de versões com teto) | Spec 0010 | Sem mudança de assinatura |
| `ConteudoDoArtigo` (`components/portal/conteudo-do-artigo.tsx`) e o tipo `HtmlSeguro` | Spec 0025 | Único ponto de `dangerouslySetInnerHTML`, também no console e na prévia |
| `Dialogo` e `Selecao` em `components/ui/` | Spec 0025 | Confirmações e filtros |
| Colunas `busca` com índice GIN em `tarefas`, `notas_publicas` e `notas_privadas`; `artigos.busca_texto`; `privado.termo_de_busca`, `privado.consulta_de_prefixo` | Specs 0002 e 0010 | Busca global, sem índice novo |
| `privado.pode_ver_tarefa`, `pode_ler_interno`, `pode_ler_artigo_interno`, `privado.reservar_tentativa_de_limite` | Specs 0002, 0010, 0018 | Visibilidade e limite |
| Moldura e padrões de guarda do console | Spec 0023 | Itens novos na moldura |

## 3. Fora de escopo

- Portal do solicitante (TELA-012 e artigo no portal): já é da spec 0025, sem mudança.
- Envio de imagem no corpo do artigo (RF-280 cita imagens): depende de anexos de artigo (PEND-560).
- Fluxo de revisão e aprovação de artigo e feedback de leitor (RF-288 a RF-290, Fase 2).
- Categorias de conhecimento na administração (a ação `salvarCategoriaDeConhecimento` existe; a tela é da administração).
- Desvincular artigo de registro: não há RPC e o design não desenha.
- Link de artigo interno dentro de nota (TELA-124) e erro conhecido sugerido no incidente (TELA-131): spec 0024.
- Atalhos além de Ctrl+K e Cmd+K (RF-431, Fase 2). Sino, "Novo incidente" e feed.
- Ficha da pessoa para quem não é administrador (decisão D-07).

## 4. Requisitos funcionais

### Acesso e moldura

- **RF-CO01** Grupo de rotas novo `app/(consulta)/`, com layout próprio que usa a mesma moldura do console e a guarda `sessaoDaBase()` (`React.cache`, `exigirPapel` de `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`), chamada antes de ler parâmetros. Sem papel, 403. A guarda da spec 0023 não muda (decisão D-01). Nenhum `loading.tsx` acima da guarda.
- **RF-CO02** A moldura recebe de quem a monta os itens, o destino da marca e se há contagem. "Atendimento", "Filas" e a contagem só para os três papéis do atendimento; "Conhecimento" e o campo de busca para os cinco. Para administrador e auditor sem papel de atendimento, a marca leva a `/conhecimento` e o layout `(consulta)` **não chama** `resumoDoAtendimento()` nem `sessaoDoAtendimento()` (que dariam 403).

### Lista (TELA-126)

- **RF-CO03** `/conhecimento`: busca (2 a 200 caracteres), filtros de estado, categoria, público, erro conhecido e "revisão pedida", total, paginação de 25, colunas número, título, estado, público, atualizado; selo "Erro conhecido". Sem contagem de usos. Filtros na URL. Ação principal "Escrever artigo" só para quem escreve (o auditor não vê). Estados: carregando (só nos resultados), sem resultados (limpar filtros ou escrever), erro.

### Editor (TELA-127)

- **RF-CO04** `/conhecimento/escrever-artigo` cria; `/conhecimento/<numero>/editar` edita (rota nova em relação à SD-055, P-560). **Quando há próxima versão em edição, o editor abre com `proxima_versao.conteudo`, nunca com o publicado**, e a faixa "Há um rascunho da versão N, salvo em <data>". Com `proxima_versao` e sem `conteudo` (quem não lê os bastidores), o formulário não abre e a tela diz por quê. Campos: título, categoria, corpo em Markdown, palavras-chave; recolhidos: resumo, serviço, sintomas, causa, contorno (abertos quando "erro conhecido" está marcado).
- **RF-CO05** A barra de formatação insere Markdown (título, negrito, item de lista, numeração, link). A aba "Prévia" usa a Server Action nova `previaDoArtigo`: guarda de quem escreve (`exigirPapel`), teto de 30.000 caracteres conferido **antes** de renderizar (acima disso, "A prévia vai até 30.000 caracteres."), limite `previa_artigo` de 20 por minuto por pessoa em `lib/dados/limite.ts` (falha fechada), `renderizarMarkdown` com `imagensExternas: 'link'` e `origemDeImagens`, exibida por `ConteudoDoArtigo`. Ajuda junto do campo: títulos começam em `#` (vira `h2`; começar em `##` salta um nível).
- **RF-CO06** "Salvar como rascunho" grava por `criarArtigo` ou `salvarArtigo` e mostra o horário do salvamento. Sem salvamento automático (P-561). Os botões de ação ficam travados enquanto há ação em curso. **Criação única:** assim que `criarArtigo` responde, a tela passa a editar aquele número (estado do editor e URL por `window.history.replaceState`, `node_modules/next/dist/docs/app/getting-started/linking-and-navigating.md`) antes de qualquer outra chamada; um segundo clique ou a repetição depois de falha chama `salvarArtigo`. **Versão adotada:** cada ação (salvar, visibilidade, publicar) devolve a versão e a tela a usa na seguinte, também quando a sequência para no meio; aplicar a visibilidade com texto não salvo não gera conflito no salvamento. Sair com texto não salvo pede confirmação do navegador. Conflito de versão mantém o que foi digitado e oferece abrir a versão atual em outra aba. Recusa do servidor não limpa o formulário (`onSubmit` com `startTransition`).
- **RF-CO07** "Quem pode ver" é um painel à parte, com ação própria (`definirVisibilidadeDoArtigo`): interno, portal (usuários autenticados) ou público, e os portais (1 a 20). A tela avisa que a mudança **vale na hora**, inclusive para artigo publicado, porque a visibilidade não faz parte da próxima versão. Público só aparece para quem tem `permissoes.tornar_publico` e abre a confirmação com o texto da RN-723 e o nome dos portais.
- **RF-CO08** "Publicar" mostra ao lado o público escolhido. Num artigo novo, a tela salva, define a visibilidade (se não for interno) e publica, em três chamadas; falha no meio deixa um rascunho salvo e a mensagem diz o que ficou feito.
- **RF-CO09** Erro conhecido pede o problema pelo número. O servidor resolve o número para id sob a RLS da pessoa e a tela confirma o título; número que a pessoa não vê e número inexistente têm a mesma mensagem, junto do campo. Depois da primeira publicação, "erro conhecido" e o problema ficam travados (regra da spec 0010). Num erro conhecido cujo problema volta como `visivel: false`, o formulário não abre (rascunho ou publicado): "O problema ligado a este erro conhecido não está visível para você. Peça a edição a quem atende o problema.", e "Duplicar como rascunho" não é oferecido (PEND-567).

### Artigo (TELA-128)

- **RF-CO10** `/conhecimento/<numero>` com número canônico em maiúsculas (minúsculas redirecionam, 308). Cabeçalho com estado, versão, data e público; abas Artigo, Vínculos, Versões (na URL, `?aba=`). A leitura usa `lerArtigo` com o parâmetro opcional novo de opções do Markdown: imagem externa vira link (`imagensExternas: 'link'`, `origemDeImagens`), também na próxima versão. `generateMetadata` só escreve o título depois da guarda e da leitura. Artigo que a pessoa não lê e número inexistente saem pelo mesmo `notFound()`, com `app/(consulta)/not-found.tsx` sem `<main>` (mesmo status, cabeçalhos e corpo).
- **RF-CO11** Ações conforme `permissoes` do banco: "Editar" à vista; "Mais ações": "Duplicar como rascunho", "Ver no portal" (só publicado, visível em portal) e "Arquivar". Arquivar confirma, diz onde o artigo some e que não pode ser desfeito (RN-729).
- **RF-CO12** Faixas: arquivado ("não volta a publicado; duplicar reaproveita"); próxima versão em edição; revisão pedida porque o problema fechou, com "Atualizar" e "Arquivar" (RF-284).
- **RF-CO13** Vínculos: registros que a pessoa abre, com a marca "Usado na resolução" e o total de usos. "Vincular a registro" pede o número e a marca; o servidor resolve sob a RLS e chama `vincular_artigo` (só INC, RITM e PRB que a pessoa atende, artigo publicado). Para administrador e auditor sem papel de atendimento, o número sai sem link, com "Abrir o registro exige um papel de atendimento.".
- **RF-CO14** Versões: lista, comparação de duas versões lado a lado (empilhada abaixo de 768 px, com marcação que não depende só de cor) e "Restaurar versão N". A confirmação diz: "A versão N passa a valer agora. O rascunho pendente continua; publicá-lo depois substitui o que você restaurou.". Em artigo **público**, traz também o texto da RN-723, o nome dos portais e a visibilidade que a versão N tinha (`ler_versao_artigo`), e pede marcar a confirmação.

### Busca global (TELA-113)

- **RF-CO15** O campo da barra superior e Ctrl+K (Cmd+K no macOS) abrem o painel (tela inteira abaixo de 768 px). `/buscar?termo=` é a página completa, com filtros de tipo, estado e período (7, 30, 90 dias ou tudo) e "ver todos" paginado.
- **RF-CO16** Fontes: registros (número, título, descrição, notas públicas e, só para quem as lê, privadas; nota oculta ou excluída, pública ou privada, nunca casa), artigos publicados legíveis (número, título, palavras-chave, texto) e pessoas (nome, departamento, e-mail). Termo de 2 a 200 caracteres, todas as palavras, por prefixo, sem acento. Pessoas: regra própria (seção 6.3). Ordem: registros por `tarefas.atualizado_em` decrescente e id (não depende de onde casou, então a nota privada não muda a ordem de quem não a lê); artigos por relevância, `revisado_em` e id; pessoas por nome e id.
- **RF-CO17** Grupos "Registros", "Artigos" e "Pessoas", até 10 por grupo no painel, com a contagem (limitada a 100, mostrada como "100+"). Cada registro: número, título, tipo e estado, com os rótulos das filas; o nome do grupo só para quem tem `pode_ler_interno`, como no console (G0023-06); e "encontrado em nota privada" quando só a nota privada casou, **sem trecho**. Quando o teto de candidatos corta (seção 6.2), o grupo diz "Há mais resultados. Use um termo mais específico.". Para administrador e auditor sem papel de atendimento, a linha do registro não é link e traz "Abrir o registro exige um papel de atendimento."; Enter nela só anuncia a frase.
- **RF-CO18** Número de registro ou de artigo publicado digitado (`inc4512`, `KB150`) vira o primeiro resultado ativo e Enter abre direto (RF-422). A forma canônica completa zeros até sete dígitos, com a mesma lista de prefixos do domínio (`SCTASK`, `CTASK`, `ITASK`, `PTASK`, `RITM`, `REQ`, `INC`, `PRB`, `CHG`, `KB`). Número que a pessoa não vê não gera linha nem mensagem diferente. Artigo arquivado ou em rascunho não abre pela busca (efeito da D-08 sobre a RF-422): abre pela lista da base. Vale o RF-CO17 para quem não abre o console.
- **RF-CO19** Pessoas: nome, e-mail, departamento e cargo, nunca telefone; inativa só para o administrador, com "Inativo"; anonimizada nunca; isolamento da demonstração. O administrador abre a ficha; os demais têm "Copiar e-mail" (D-07).
- **RF-CO20** Teclado: foco no campo, setas mudam o item ativo (`aria-activedescendant`), Enter abre, Esc fecha e devolve o foco. Tab segue a ordem normal da página e chega às abas de tipo, trocadas pelas setas (divergência 3).
- **RF-CO21** Digitação com espera de 300 ms; resposta de termo antigo é descartada. As Server Actions são despachadas uma por vez no cliente (`node_modules/next/dist/docs/app/getting-started/mutating-data.md` e `guides/server-actions.md`, "Sequential dispatch on the client"): a espera e o descarte bastam para este volume.
- **RF-CO22** Limite de 60 buscas por minuto por pessoa, contado **no banco**, dentro da própria RPC (vale também pela Data API). Acima disso, a resposta é `limitado`; `55P03` (trava ocupada, por exemplo duas buscas da mesma pessoa em paralelo) e `25000` viram a mesma faixa "Não foi possível buscar agora. Tente de novo em alguns segundos.", sem resultado parcial.
- **RF-CO23** Vazio: repete o termo, sugere outra grafia ou menos palavras, lembra o atalho do número e oferece "Limpar a busca". Rodapé com as teclas e a frase de que a busca só mostra o que a pessoa pode ver.

## 5. Requisitos não funcionais

- p95 até 1 s na busca (RNF-004), medido com volume. **A fase B não fecha sem a medição** (seção 6.2).
- JavaScript inicial do console até 300 KB (RNF-008); editor e painel de busca carregados sob demanda.
- CSP com nonce: sem `style`, `next/image`, `next/font` nem script inline (regras das specs 0015 e 0023). Client Component não importa valor de módulo com Zod.
- **Acessibilidade WCAG 2.2 AA:** painel como diálogo com nome, combobox com listbox e grupos rotulados, contagem anunciada por região viva (sem anunciar a cada tecla), abas com o padrão de tablist, Ctrl+K com modificador (o critério 2.1.4 trata de atalho de tecla só), foco devolvido ao fechar, axe sem violações nas telas novas, 320 px sem rolagem horizontal fora das abas e da comparação.

## 6. Modelo de dados

Duas migrações só de funções (compatíveis com o código anterior, R10). Nenhuma tabela, coluna ou índice novo. As três funções novas: `security definer`, `set search_path = ''`, `revoke execute ... from public, anon, service_role` e `grant execute ... to authenticated`, conferidos por OID no ensaio.

| Migração | Conteúdo |
| --- | --- |
| `20270101100000_cria_leituras_da_base_de_conhecimento.sql` | `public.listar_base_de_conhecimento(...)` e `public.opcoes_do_editor_de_artigo()` |
| `20270101100100_cria_busca_global.sql` | `public.buscar_global(p_termo, p_grupo, p_tipo, p_estado, p_dias, p_limite, p_deslocamento)`, `volatile` |

`listar_artigos` continua como está (não devolve total; mudar a forma quebraria o esquema estrito, R10).

### 6.1 As duas leituras da base

As duas são `security definer`. A lista como `invoker` não executaria: `revisao_pedida_em` não está no `grant` de colunas de `public.artigos`.

**`listar_base_de_conhecimento`**, na ordem: (1) sessão ativa; (2) MFA; (3) atendente, administrador ou auditor (senão 42501; a solicitante não recebe nem a lista do portal); (4) entradas (as de `listar_artigos` mais "revisão pedida"; senão 22023); (5) por linha, `privado.pode_ler_artigo_interno(id)` e o lote de `artigos_demo_isolado`. Devolve `{total, itens}`: número, título, estado, visibilidade, erro conhecido, nome da categoria, atualizado, tem próxima versão, revisão pedida. Sem usos (RN-728: o número certo é o de `ler_artigo`).

**`opcoes_do_editor_de_artigo`**, na ordem: (1) sessão ativa; (2) MFA; (3) atendente ou administrador (senão 42501); (4) categorias ativas com `privado.nivel_artigo_na_categoria(id) >= 2`, ou todas as ativas para o administrador; (5) portais ativos, do lote para o perfil isolado e que a pessoa **alcança** (`privado.alcanca_portal`); (6) serviços ativos, com a condição de `servicos_demo_isolado`. Devolve só id e nome (e `publico` no portal). A tela só oferece portais alcançados e mantém, marcados e visíveis, os que o artigo já tem. `definir_visibilidade_artigo` continua aceitando qualquer portal ativo pela chamada direta (PEND-568).

### 6.2 A busca global

**Por que `security definer`.** Numa consulta sob RLS, o Postgres só usa como condição de índice, antes da política, operador marcado `leakproof`. A função do `@@` (`ts_match_vq`) não é (`proleakproof = f`, conferido num Postgres 16 local, como `textlike`; o revisor repetiu). A função passa por cima da RLS e **repete cada guarda**, na ordem:

1. sessão ativa (`privado.usuario_ativo()`), MFA (`privado.mfa_satisfeito()`), um dos cinco papéis; senão 42501;
2. entradas (abaixo); senão 22023;
3. limite `busca:<uid>` por `privado.reservar_tentativa_de_limite` (60 em 60 s, sem gravar o excedente); sem vaga, `{ "limitado": true }`;
4. registros, artigos e pessoas, como segue;
5. contagens depois de todos os filtros, com parada em 101.

**Demonstração (restritivas repetidas inteiras).** Para o perfil isolado (`privado.perfil_demo_isolado()`): registro só com a expressão de `tarefas_demo_isolado` (do lote, e grupo atribuído, solicitante e responsável nulos ou do lote), **além** de `pode_ver_tarefa`, cuja trava é mais fraca; nome do grupo só com a condição de `grupos_demo_isolado`; nota só casa com a condição de `notas_publicas_demo_isolado` ou `notas_privadas_demo_isolado` (`lote_demo_id` preenchido ou tarefa do lote); artigo com `artigos_demo_isolado`; pessoa com `perfis_demo_isolado`.

**Registros: pré-filtro por alcance, teto e ordem.** Valores calculados **uma vez**: `v_total` (administrador ou auditor), `v_alcance` (`privado.acessos_atribuidos('ler')`), `v_tipos` (`privado.tipos_ler_todos()`), `v_atendente`, `v_gestor`, `v_uid`. Três fontes (`tarefas.busca`, `notas_publicas.busca`, `notas_privadas.busca`, as notas reduzidas à tarefa), cada uma assim:

- candidatos = casa o termo **e** passa a restritiva de demonstração **e** o pré-filtro, um superconjunto do que `pode_ver_tarefa` aceita:
  - `v_total`; ou `solicitante_id = v_uid`; ou há linha da pessoa em `participantes_tarefa`;
  - ou `v_atendente` e (`grupo:tipo` em `v_alcance`; ou `responsavel_id = v_uid`; ou `tipo` em `v_tipos`; ou `v_gestor` em CHG e CTASK);
  - ou `v_atendente` e há tarefa **filha**, ou a tarefa **pai**, no alcance ou sob a responsabilidade da pessoa (os casos de RITM por SCTASK, INC, PRB e CHG pela tarefa filha, REQ pelo RITM e tarefa filha pelo pai);
- ordem `atualizado_em desc, id desc`, **teto de 500 candidatos** por fonte (CTE materializada, `limit 501` para saber que cortou);
- decisão sem chamada de função quando a linha cumpre um dos atalhos de `tarefas_select`: `not sensivel` e (`v_total`, ou `v_atendente` e `grupo:tipo` em `v_alcance`);
- as demais passam por `privado.pode_ver_tarefa(id)`, com **teto de 100 chamadas por busca** (somadas as três fontes, contando as de `pode_ler_interno`), na mesma ordem;
- nota privada só vale com `pode_ver_tarefa` (ou o atalho) **e** `privado.pode_ler_interno(id)`, dispensada a chamada no atalho do auditor e quando o `grupo:tipo` está no alcance de atender de um atendente, em registro não sensível.

Qualquer teto atingido marca `mais: true` em registros. Os dois tetos são constantes da migração, ajustáveis pela medição.

O pré-filtro tira os registros alheios antes da função cara, o que encurta o pior caso e reduz o sinal de existência pelo tempo de resposta (não o elimina: o índice ainda percorre o que casa). Com a busca curta, a reserva do limite é confirmada. Riscos que ficam: consulta cancelada por `statement_timeout` desfaz a reserva (PEND-569), e a trava da chave dura a busca inteira (mensagem do RF-CO22).

**Critério de fechamento da fase B (medição com volume).** Script de carga fora da CI (200 mil registros, 1 milhão de notas), `EXPLAIN ANALYZE` da função para: agente sem alcance, agente que vê tudo, auditor e solicitante com papel de agente; termo frequente, raro e só em invisíveis. A migração só é dada como pronta, e a fase B só fecha, com p95 até 1 s e o índice GIN no plano; reprovando, os tetos ou o desenho mudam na spec antes do merge. No ensaio, com volume pequeno (acima de 500): registro visível mais antigo que o teto (a resposta traz `mais: true`) e termo que só casa em registros invisíveis (vazio, sem `mais`).

**Entradas (listas fechadas).** `p_grupo`: nulo, `registros`, `artigos` ou `pessoas`. `p_tipo`: nulo, ou um dos nove tipos de registro, só com `p_grupo = 'registros'`. `p_estado`: nulo, ou um estado de `public.estados_por_tipo` do `p_tipo` informado; ou, com `p_grupo = 'artigos'`, nulo apenas. `p_dias`: nulo, 7, 30 ou 90, sobre `tarefas.atualizado_em` e `artigos.atualizado_em`. Pessoas só entram sem `p_tipo`, `p_estado` e `p_dias`. `p_limite` 1 a 25 e `p_deslocamento` 0 a 75: "ver todos" pagina até 100 linhas, o mesmo teto do "100+". Qualquer outra combinação: 22023.

**Artigos.** `estado = 'publicado'`, `privado.pode_ler_artigo_interno(id)` e o lote. Sem rascunho nem arquivado (D-08).

**Saída de forma fixa:** número, título, tipo, estado, nome do grupo (só com `pode_ler_interno` e a condição de demonstração), data, onde casou, `mais` e contagens. Sem `id` de registro, sem corpo de nota, sem trecho. O `id` da pessoa só vai para o administrador.

### 6.3 Comparação de pessoas

Nome, `perfis.departamento` (o texto, não `departamento_id`) e a parte local do e-mail são postos em minúsculas, sem acento (`translate` com a lista fixa de letras acentuadas, sem depender da extensão `unaccent`) e quebrados em palavras por tudo que não é `[a-z0-9]`. Cada palavra do termo, normalizada do mesmo jeito, precisa ser prefixo de alguma delas. Termo com `@` compara como prefixo do e-mail inteiro, com `%`, `_` e `\` escapados. Fixture obrigatória: sobrenome que só existe no e-mail (`joao.silva`, achado por "silva" e por "joao.silva"). Inativa só para o administrador; anonimizada nunca; sem telefone.

### 6.4 O que mais não precisa de servidor novo

Resolver número em id (problema do erro conhecido, registro do vínculo) usa `select` em `public.tarefas` pelo cliente da pessoa, sob a RLS.

### 6.5 Ensaio e provas

Arquivo `qa/banco/conhecimento-atendimento.sql` (verificações ACO, fixtures com prefixo `c3000000`), antes do `configuracao.sql`. Toda função nova de `privado` executável pela sessão entraria nas listas das PRV12d e PRV12e (a spec não cria nenhuma).

Regras das verificações: toda negativa de busca tem, **na mesma resposta**, um controle positivo presente e a chave `limitado` ausente; nenhuma persona passa de 60 buscas na janela (o `now()` é o da transação); a paridade exige `count(*) > 0` e cobre registros (contra `tarefas` sob a RLS), artigos (contra `artigos`), pessoas (contra `perfis`) e nome de grupo (contra `grupos`), incluindo o perfil de demonstração misto do G0029-01 (registro do lote atribuído a grupo real e com solicitante real) e a Débora da RN-762 (SCTASK: não acha o RITM irmão pelo número). Fixtures de nota: o termo numa só nota de cada vez (pública oculta, pública excluída, privada oculta, privada excluída), gravadas como dono. A anonimizada mantém o termo num campo que a busca olha. Artigo: rascunho e arquivado da própria autora (estado) e, à parte, o lote. A verificação de sessão ativa (ACO01) entra nas listas das Provas 13 e 77.

| Prova | Tira ou troca | Falham |
| --- | --- | --- |
| 230 | a linha do MFA, nas três funções | ACO02 (busca), ACO20 (lista), ACO24 (opções) |
| 231 | o papel na busca | ACO03 |
| 232 | a chamada a `pode_ver_tarefa` | ACO05, ACO11 (contagem), paridade |
| 233 | `pode_ler_interno` na nota privada | ACO07 |
| 234 | o corte de nota oculta ou excluída, nas duas tabelas | ACO08a a ACO08d |
| 235 | a reserva do limite | ACO14 |
| 236 | o estado publicado nos artigos | ACO09 |
| 237 | o corte da anonimizada | ACO10a |
| 238 | o isolamento de demonstração das pessoas | ACO12 |
| 239 | o nível nas categorias das opções | ACO16 |
| 240 | a restritiva de demonstração do registro | ACO17 |
| 241 | a condição do nome do grupo (interno e demonstração) e a da nota | ACO18, ACO28 |
| 242 | o corte da inativa | ACO10b |
| 243 | o lote nos artigos da busca | ACO19 |
| 244 | o `not sensivel` do atalho | ACO06 |
| 245 | o papel na lista da base | ACO21 |
| 246 | `pode_ler_artigo_interno` na lista | ACO22 |
| 247 | o lote na lista | ACO23 |
| 248 | o papel nas opções | ACO25 |
| 249 | o lote e o alcance nos portais e serviços das opções | ACO26, ACO27 |

A coluna "Falham" traz as verificações principais; como o `provar-regressao.sh` exige a lista exata, cada prova é fechada com a lista completa que o ensaio mostrar (232, 233 e 240 derrubam também paridade, contagem e demonstração), e nenhuma verificação esperada pode faltar. A faixa 230 a 249 fica toda usada: prova nova da revisão pede número ao orquestrador. Cada linha trocada tem forma fixa, sem repetição no cabeçalho.

## 7. Telas e rotas

| Tela | Rota | Papéis | Design (node) |
| --- | --- | --- | --- |
| TELA-113 | painel e `/buscar?termo=` (301 de `/busca` já existe) | os cinco (D-02) | 56:28128, 56:28403, 56:28319 |
| TELA-126 | `/conhecimento` | os cinco | 117:32013, 117:32347, 117:32451, 117:32611 |
| TELA-127 | `/conhecimento/escrever-artigo`, `/conhecimento/<numero>/editar` | quem escreve (sem o auditor) | 117:32797, 117:33056, 117:33197, 117:33475 |
| TELA-128 | `/conhecimento/<numero>` | os cinco; auditor só lê | 117:33771 a 117:35376 |

Os quadros não foram abertos no Figma nesta proposta: as divergências vêm de `docs/11-design/telas-atendimento.md`, `heuristicas-atendimento.md` e do mapa de telas. A conferência visual fica para a implementação.

Camadas (ADR 0025): `app/(consulta)/` (com `not-found.tsx`), `app/_acoes/{conhecimento,busca}.ts` (novas: `previaDoArtigo` e a da busca); `lib/casos-de-uso/{conhecimento,busca}/`; `lib/dominio/busca/` puro (números, rótulos); `lib/dados/{conhecimento,busca}.ts` com esquema Zod estrito; `components/consulta/`. Rotas em `lib/rotas.ts` (`rota()`).

## 8. Regras e divergências

1. **Arquivar.** As heurísticas dizem que "pode ser desfeito"; a RN-729 diz que arquivado não volta. Vale a RN-729.
2. **Grupos da busca.** A RN-760 lista "Incidentes, Requisições, Artigos, Pessoas"; o design, "Registros, Artigos, Pessoas". Vale o design, com o tipo escrito em cada linha (D-03).
3. **Tab.** O design usa Tab para trocar o tipo; isso prende o teclado. Tab segue a ordem normal (D-04).
4. **Nota privada.** A RN-761 aceita "o trecho marcado nota privada"; o design diz que nunca há trecho. Vale o design nesta leva (D-05).
5. **Papéis da busca.** O mapa lista agente, coordenador e gestor; a RF-420 inclui administrador e auditor. Vale a RF-420 (D-02).
6. **Público.** O quadro do editor mostra "interno ou portal"; o servidor tem três visibilidades. A tela tem três (P-562).
7. **Visibilidade fora do "Salvar".** O quadro põe o público no formulário; no servidor ele vale na hora. Painel à parte (RF-CO07).
8. **Comparar versões.** A spec 0010 chama de "TELA-131" a comparação; no mapa, a TELA-131 é o erro conhecido no incidente. A comparação é a aba Versões da TELA-128.
9. **Ctrl+K.** RF-431 é Fase 2; a RN-773 e o design o põem no MVP. Entra só o Ctrl+K (D-06).

## 9. Segurança

- **Autorização:** guarda na página e na ação, e o banco repete (CTRL-001). O auditor não grava: as ações de escrita já o excluem e as RPCs recusam.
- **Sem oráculo:** artigo, registro ou problema que a pessoa não vê responde como inexistente; contagens só do que é visível; itens sensíveis ficam fora (CTRL-046, RN-762).
- **Guarda das ações novas:** prévia (quem escreve) e busca (os cinco papéis) começam por `exigirPapel`. Toda página de `app/(consulta)/` chama `sessaoDaBase()` antes de `params` e `searchParams`, sem `loading.tsx` acima.
- **Prévia:** o teto de 30.000 caracteres e o limite do RF-CO05 impedem a segunda porta sem controle. O retrocesso quadrático de `renderizarMarkdown` em `[` e `![` (PEND-565) foi corrigido na fase B, com varredura linear.
- **XSS:** HTML de artigo só por `lib/dominio/conhecimento/markdown.ts`; título, nome e rótulos são texto do React. Nada de destacar o termo com HTML montado à mão. O teste de fonte CT-O07 passa a cobrir `components/consulta/` e `app/(consulta)/`.
- **Imagens externas:** viram link (CSP e rastreio de leitor), como no portal.
- **Dados pessoais:** o termo pode conter nome ou e-mail. Nunca vai ao log; o limite usa só o id. O termo aparece na URL de `/buscar` e, portanto, no histórico do navegador e nos logs de acesso da hospedagem (a verificar; PEND-564).
- **Diretório de pessoas:** quem atende já lê `perfis` pela política `perfis_select`, inclusive o telefone, pela Data API. A RPC não amplia isso; restringir a coluna é outra decisão (PEND-562).
- **CSRF:** Server Actions com a conferência de Origin do Next.
- **Abuso:** limite no banco (RF-CO22); entradas com teto; comparação de versões com o teto que já existe.
- **Publicação indevida:** público só por coordenador do grupo da categoria ou administrador, com confirmação (conferido no banco desde a spec 0010). Risco que continua: texto de artigo com dado pessoal (anonimização LGPD não reescreve artigo, spec 0010).

## 10. Critérios de aceite

- **Dado** um agente sem acesso ao INC sensível que contém "concentrador vpn", **quando** busca o termo, **então** o registro não aparece nem entra na contagem.
- **Dado** um INC em que só uma nota privada contém o termo, **quando** quem o atende busca, **então** ele aparece com "encontrado em nota privada" e sem trecho; **quando** quem só é participante busca, **então** não aparece.
- **Dado** `inc4512` digitado no painel, **quando** a pessoa vê o registro e tecla Enter, **então** abre `/registros/INC0004512`.
- **Dado** um coordenador num artigo interno, **quando** o torna público, **então** a tela pede a confirmação com o nome dos portais e a mudança vale na hora.
- **Dado** um agente que não coordena o grupo, **quando** edita o artigo, **então** a opção "público" não aparece, e a chamada direta é recusada.
- **Dado** "erro conhecido" marcado sem problema, **quando** envia, **então** o erro fica no campo e nada é gravado.
- **Dado** o KB na versão 4, **quando** restaura a 3, **então** nasce a versão 5 com o conteúdo da 3 e a lista diz "Restaurada da versão 3".
- **Dado** o auditor, **quando** abre um artigo, **então** lê e não vê nenhuma ação de escrita.
- **Dado** o KB0000150 com a próxima versão salva por Ana, **quando** Bruno abre "Editar", **então** vê o texto de Ana com a faixa do rascunho e a data, e salvar não perde o que ela escreveu.
- **Dado** um artigo novo cuja publicação falha, **quando** a pessoa tenta de novo, **então** nenhum segundo KB é criado.
- **Dado** a auditora sem papel de atendimento, **quando** abre a base, busca e tecla Enter num número, **então** nenhum 403 aparece: a linha diz que abrir o registro exige papel de atendimento.
- **Dado** um artigo público, **quando** restaura uma versão escrita quando ele era interno, **então** a confirmação traz o texto da RN-723 e diz que a versão era interna.

## 11. Casos de teste

| Caso | O que prova | Onde |
| --- | --- | --- |
| CT-CO01 | Guarda: cinco papéis entram, solicitante recebe 403; editor recusa o auditor | unitário e e2e |
| CT-CO02 | Lista: filtros na URL, total, paginação, vazio, erro | unitário e e2e |
| CT-CO03 | Editor: criar, salvar, conflito de versão sem perder o texto, recusa sem limpar o formulário | unitário e e2e |
| CT-CO04 | Visibilidade e publicação: confirmação do público, ausência da opção sem permissão, falha no meio das três chamadas | unitário e e2e |
| CT-CO05 | Erro conhecido: número inexistente e invisível com a mesma mensagem; campos travados depois de publicar | unitário e e2e |
| CT-CO06 | Prévia e leitura: artigo hostil não injeta HTML; imagem externa vira link; fonte sem outro `dangerouslySetInnerHTML` | unitário e e2e |
| CT-CO07 | Artigo: faixas, ações por permissão, arquivar, duplicar, vincular | unitário e e2e |
| CT-CO08 | Versões: comparar e restaurar | unitário e e2e |
| CT-CO09 | Busca no painel: teclado, grupos, contagens, "100+", vazio, resposta atrasada descartada | unitário e e2e |
| CT-CO10 | Número direto: formas aceitas e recusadas (paridade entre o domínio e o SQL por fixtures em `tests/fixtures/busca-casos.json`) | unitário e ensaio ACO13 |
| CT-CO11 | `/buscar`: filtros, "ver todos", `/busca` com 301 | e2e |
| CT-CO12 | Limite: a 61ª busca do minuto recebe o aviso; o termo não vai ao log | unitário e ensaio ACO14 |
| CT-CO13 | Banco: ACO01 a ACO29 (guardas, sensível, notas, demonstração, pessoas, teto, forma da resposta sem chaves a mais, `grant` por OID, paridade com a RLS com `count > 0`), pelas regras da seção 6.5 | ensaio |
| CT-CO14 | Acessibilidade: axe nas telas e no painel, 320 px, foco, zero violação de CSP | e2e |
| CT-CO15 | Teste estático: toda página de `app/(consulta)/` chama a guarda antes de `params` e `searchParams`, sem `loading.tsx` acima; as ações novas começam pela guarda; o CT-O07 cobre `components/consulta/` e `app/(consulta)/` | unitário |
| CT-CO16 | Editor abre a próxima versão com a faixa; sem `conteudo`, não abre; erro conhecido com PRB invisível não abre | unitário e e2e |
| CT-CO17 | Criação única (duplo clique e nova tentativa) e sem conflito depois de mudar a visibilidade ou de falha no meio | unitário e e2e |
| CT-CO18 | Restaurar em artigo público (RN-723 e visibilidade da versão) e o texto sobre o rascunho; página do artigo com imagem externa como link | unitário e e2e |
| CT-CO19 | Prévia: acima do teto não renderiza; limite; solicitante e auditora recusados pela chamada direta; auditora sem escrita em todas as ações | unitário |
| CT-CO20 | Termo com metacaracteres de `tsquery` e de `like`; resposta `limitado`, `55P03` e `25000` na tela; "há mais resultados" | unitário, e2e e ensaio ACO29 |
| CT-CO21 | Administrador e auditor: moldura sem "Atendimento", marca para a base, resultado e vínculo sem link, nenhum 403; 404 do artigo invisível igual ao do inexistente (status, cabeçalhos, corpo) | e2e |

O Supabase falso ganha `tests/e2e/conhecimento-falso.mjs` (artigos, versões, vínculos, busca, o artigo hostil e um registro invisível), com `E2E_SO_CONHECIMENTO=1`. O formato de cada RPC segue o esquema Zod.

## 12. Impacto em documentação e release

`AGENTS.md` (armadilhas: busca definer e cada guarda; visibilidade imediata), README, `docs/manutencao.md`, CHANGELOG, versão no `package.json`. Sem variável de ambiente nova. Migrações antes do código.

Texto proposto para os documentos que esta spec não edita (só com pedido explícito):

- `docs/03-regras-de-negocio`, RN-760: "A busca agrupa em Registros (com o tipo em cada linha), Artigos e Pessoas."
- RN-761: "Quando só uma nota privada casa, o resultado diz 'encontrado em nota privada', sem trecho."
- `docs/11-design/telas-atendimento.md`, §128: trocar "arquivar pode ser desfeito" por "arquivar é definitivo; duplicar reaproveita"; §113: "Tab segue a ordem da página; as setas trocam o tipo quando o foco está nas abas."
- Mapa de telas: TELA-113 com os cinco papéis; TELA-127 com a rota `/conhecimento/<numero>/editar`.

## 13. Evidências esperadas

Saída de lint, typecheck, testes, build, scanners, `db:ensaio` (com as ACO), `db:ensaio:regressao` (com as Provas novas) e e2e; capturas em 1280 e 360; a medição com volume da seção 6.2 (fecha a fase B). Num projeto real, a verificar: PostgREST executando função `volatile` em transação de escrita, o limite e o plano da consulta.

## 14. Decisões

Tomadas em 2026-12-22 pelo orquestrador, por delegação do PO: as onze recomendações foram aceitas como escritas.

| Nº | Questão | Decisão |
| --- | --- | --- |
| D-01 | Administrador e auditor entram em `/conhecimento` e na busca sem papel de atendimento? | Sim, por grupo de rotas próprio, sem alargar a guarda da spec 0023 |
| D-02 | Papéis da busca: três (mapa) ou cinco (RF-420)? | Cinco |
| D-03 | Grupos "Registros" ou "Incidentes" e "Requisições" separados? | "Registros", com o tipo escrito |
| D-04 | Tab troca o tipo no painel? | Não; ordem normal de foco |
| D-05 | Trecho de nota privada no resultado? | Não nesta leva; só a indicação |
| D-06 | Ctrl+K nesta leva? | Sim; os demais atalhos ficam na Fase 2 |
| D-07 | O que faz o resultado de pessoa para quem não é administrador? | "Copiar e-mail"; página de pessoa só quando houver desenho |
| D-08 | A busca global inclui rascunhos e arquivados? | Não; só publicados (RF-285), inclusive pelo número. Os demais ficam na lista da base |
| D-09 | Limite da busca | 60 por minuto por pessoa, com espera de 300 ms |
| D-10 | Imagens no corpo nesta leva? | Não (PEND-560) |
| D-11 | Uma entrega ou duas fases? | Duas fases, conhecimento primeiro |

## Aprovação

| Portão | Quem | Status |
| --- | --- | --- |
| G1 | Revisão de segurança e arquitetura; orquestrador por delegação do PO | Aprovada com as condições C1 a C11 (2026-12-22, `docs/09-seguranca/revisao-spec-0029.md`) |

## Desvios na implementação

Fase A (2026-12-22). A fase B tem os desvios próprios, abaixo dos da fase A.

1. **Moldura.** A spec 0023 entregou `MolduraDoAtendimento` com itens fixos. Ela passou a embrulhar `MolduraDoConsole`, e os itens saem de `itensDoConsole`; a contagem do grupo foi movida para `app/(atendimento)/_contagem.tsx`.
2. **Guarda.** O nome no código é `sessaoDoAtendimento` (não muda). A base usa `sessaoDaBase()`, como na RF-CO01.
3. **404.** O grupo `(atendimento)` não tem `not-found.tsx` (o 404 dele sai em `app/not-found.tsx`); a base tem o próprio, sem `<main>`.
4. **Número do artigo.** O `numeroCanonico` do atendimento não trata `KB`; a base tem `numeroDeArtigoCanonico`.
5. **Verificações e provas.** Na fase A, a numeração ACO usa sufixos (26 verificações) e as provas são 230, 239 e 245 a 249. As Provas 231 a 238 e 240 a 244 ficam reservadas para a fase B. A 230 espera hoje ACO20a e ACO24a e precisa esperar também a ACO02 na fase B. As Provas 13 e 77 (antigas) passaram a esperar a ACO01a e a ACO01b.
6. **Restauração.** O botão "Restaurar versão N" fica na versão aberta (`?aba=versoes&v=N`), não em cada linha da lista.
7. **Sair com texto não salvo.** `beforeunload` mais a confirmação no clique em link. O botão voltar do navegador dentro da aplicação não pede confirmação.
8. **Barra de formatação.** Título e listas valem para as linhas inteiras da seleção.
9. **Testes.** Parte dos casos que a seção 11 pede como "unitário e e2e" (CT-CO03, CT-CO04, CT-CO06, CT-CO08, CT-CO16 a CT-CO18) está só no e2e. O CT-CO19 é unitário: teto antes de renderizar, limite e recusa de solicitante e auditora pela chamada direta. Sem teste nenhum: falha no meio das três chamadas da publicação e duplo clique (CT-CO04 e CT-CO17; a criação única é conferida salvando duas vezes), o editor de próxima versão sem `conteudo` (CT-CO16) e "Ver no portal" (CT-CO07).

Fase B (2026-12-22):

10. **Candidatos.** Em vez de três fontes com teto de 500 cada, uma consulta só reúne o que casa e passa na demonstração e no pré-filtro, com um teto de 500 para os registros. Até 5.000 casamentos, ela parte dos casamentos; acima disso, percorre as tarefas da mais recente para a mais antiga. O teto de 100 chamadas continua.
11. **Índice novo.** `idx_tarefas_atualizado` (`atualizado_em desc, id desc`) serve o percurso do termo frequente.
12. **Provas.** Cada uma fechada com a lista que o ensaio mostrou: 232 cai em ACO05, ACO05b (a paridade dos totais de quem lê todos) e ACO06; 241 em ACO06 e ACO18; 244 em ACO06. A condição de demonstração do nome do grupo e da nota é redundante com a restritiva do registro (um registro que passa é do lote, com grupo do lote) e não tem prova própria; a 241 sabota a leitura interna.
13. **Abas.** "Tudo", "Registros", "Artigos" e "Pessoas". "Copiar e-mail" no painel é o que Enter e o clique na linha da pessoa fazem (opção de lista não pode ter botão dentro).
14. **Rótulos de estado.** Problema, mudança e tarefa não têm rótulo em `estadoDe` (as filas mostram o código); o filtro de estado de `/buscar` troca o sublinhado por espaço. Pendência para as filas e a busca juntas.
15. **PEND-569** continua aberta: sem uma segunda transação, a consulta cancelada desfaz a reserva.
16. **Barra superior.** Ela aparece em todas as larguras (antes, só abaixo de 1024 px); no desktop só tem o campo de busca.

## Verificação

Fase A, 2026-12-22, no worktree, contra Postgres 16 local e o Supabase falso. Nada foi conferido num projeto real do Supabase ou da Vercel.

| O quê | Resultado |
| --- | --- |
| Commits | `37c64ce` (merge da 0.23.0), `7691c1b` (banco), `a20fe11` (casos de uso e moldura), `03a81d0` (telas) e os de testes e documentação que vêm depois |
| Lint (sem `.claude/`), typecheck | sem falhas |
| `npx vitest run` | 2069 testes, 103 arquivos, sem falhas |
| `npm run db:ensaio` | 2740 verificações, 26 ACO, sem falhas |
| Provas filtradas | 12, 13, 77, 230, 239 e 245 a 249: cada uma falhou exatamente no esperado |
| `npm run test:e2e` completo | 4115 verificações, 2 falhas intermitentes, nenhuma nos testes da base de conhecimento |

Falhas intermitentes vistas no e2e:

- **Ctrl + Enter na nota privada** (console, 0023): também falha na 0.23.0 sem estas mudanças (commit `5666b00`).
- **React #419 em `/portais/ti/buscar`** (0025): também falha no commit `5666b00`.
- **Editor do atendimento sem resposta em 30 s** (0023): vista uma vez aqui e uma vez no commit `5666b00`.
- **Corpo dos dois 404 do atendimento** (0023): vista duas vezes com estas mudanças e nenhuma em 4 rodadas do `5666b00`; não reapareceu em 12 rodadas seguidas aqui. A causa não foi confirmada.
- **Base de conhecimento:** o corpo dos dois 404 falhou uma vez, sem a diferença capturada (a sonda passou a juntar os blocos do RSC antes de comparar, por hipótese) e "o conflito mantém o que foi digitado" falhou uma vez em cerca de 17 rodadas; a causa não foi identificada (item aberto). Depois dos últimos testes, o e2e só da base passou com 333 verificações; o completo não foi repetido (passa a rodar em ponto de controle).

Não coberto: o desvio 9 e a regressão completa. Das provas antigas, só as que sabotam diretamente um auxiliar usado pelas duas leituras foram conferidas (13 e 77, e a 12). No falso, o artigo invisível é apenas ausente: a igualdade dos dois 404 não prova a RLS (quem prova é o ensaio).

### Fase B (2026-12-22)

**Medição da seção 6.2** (`qa/banco/carga-busca.sql`: 200 mil registros, 1 milhão de notas, 5 mil pessoas, 2 mil artigos; 20 execuções por célula; Postgres 16 local, 4 núcleos, carga de 1,3 a 2,7 no `uptime`, com outro agente rodando ao lado; sem processos paralelos). p95 de relógio, em ms:

| Persona | frequente | raro | só em invisíveis | número | pessoa | só em antigos (extra) |
| --- | --- | --- | --- | --- | --- | --- |
| sem alcance | 726 | 54 | 327 | 48 | 118 | 212 |
| vê tudo | 805 | 230 | 335 | 67 | 89 | **1186** |
| auditor | 206 | 46 | 69 | 48 | 94 | 610 |
| solicitante com papel de agente | 901 | 46 | 334 | 49 | 88 | 312 |

O tempo de CPU do processo do banco ficou a menos de 15 ms do de relógio em cada célula. Nos três termos do critério (frequente, raro, só em invisíveis), as quatro personas ficam abaixo de 1 s, e os índices GIN (`idx_tarefas_busca`, `idx_notas_publicas_busca`, `idx_notas_privadas_busca`) aparecem no plano. **Fora do critério**, o caso extra, um termo frequente que só existe nos registros mais antigos, passa de 1 s para quem vê tudo (1186 ms, mínimo 1010 ms): o percurso por `idx_tarefas_atualizado` atravessa os 200 mil registros. O termo frequente (mais de 5.000 casamentos) não usa o GIN de `tarefas` no percurso. Fica como PEND-570, proposta. Uma medição anterior com a máquina em carga 12 a 15 dava até 3,5 s e não vale. Nada foi medido num projeto real.

**A demonstração do nome do grupo e da nota não tem prova própria** (PEND-569): a condição é redundante com a restritiva do registro, que já exige grupo, solicitante e responsável do lote; tirar só ela não muda resposta nenhuma.

Conferido sobre a main 0.27.0: `npm run teste:entrega` (lint, typecheck, 2211 testes em 114 arquivos com os pisos de cobertura, ensaio do banco com 2948 verificações) sem falhas; Provas 13, 77 e 230 a 249 cada uma caindo exatamente no esperado (a 232 em ACO05, ACO05b e ACO06: a ACO31 não cai com ela, porque o pré-filtro já deixa o item irmão de fora); e2e da base (524), do portal da 0025 (794) e do atendimento (726) sem falhas. Não rodaram o e2e completo nem a regressão completa.


## Premissas e pendências propostas

| Proposta | Texto |
| --- | --- |
| P-560 | A edição de artigo existente tem a rota `/conhecimento/<numero>/editar`. |
| P-561 | O editor salva só por comando da pessoa; sem salvamento automático nesta leva. |
| P-562 | O editor mostra as três visibilidades do servidor. |
| P-563 | A contagem por grupo da busca para em 100 ("100+"). |
| P-564 | Resultado de busca não traz trecho de texto nenhum, só onde casou. |
| P-565 | Quem não vê o artigo recebe 404. |
| PEND-560 | Imagem no corpo do artigo (RF-280): anexo de artigo, origem permitida pela CSP e varredura do arquivo. |
| PEND-561 | Autor sem nível no grupo da categoria e fila de revisão pedida: avisar e listar (além do filtro da lista). |
| PEND-562 | `perfis_select` entrega telefone a qualquer atendente pela Data API, contra o espírito da RN-764. |
| PEND-563 | Teste de carga da busca (RNF-004), condição de fechamento da fase B; a busca do portal (spec 0025) e `listar_artigos` são `invoker` e não usam o índice GIN sob RLS, pela mesma razão da seção 6.2: medir. |
| PEND-564 | O termo na URL de `/buscar` fica nos logs de acesso e no histórico (a verificar na hospedagem). |
| PEND-565 | Fechada na fase B: `renderizarMarkdown` sem retrocesso quadrático em `[`, `![` e espaços (`tests/unit/conhecimento-markdown-desempenho.test.ts`). |
| PEND-566 | `tarefas_select` e as leituras que caem em `pode_ver_tarefa` linha a linha custam milissegundos por registro invisível: medir filas e listas com volume. |
| PEND-567 | Editar erro conhecido cujo PRB a pessoa não vê. |
| PEND-568 | `definir_visibilidade_artigo` aceita pela chamada direta qualquer portal ativo, inclusive o que a pessoa não alcança. |
| PEND-569 | Busca cancelada por `statement_timeout` desfaz a reserva do limite; o tempo limite do papel `authenticated` está a verificar num projeto. Junto: a condição de demonstração do nome do grupo e da nota (Prova 241) e o item irmão (ACO31, RN-762) não têm prova que os derrube, porque a restritiva do registro e o pré-filtro já os cobrem. |
| PEND-570 | Proposta: termo frequente que só existe nos registros mais antigos passa de 1 s para quem vê tudo (p95 1186 ms com 200 mil registros), porque o percurso atravessa a tabela. |

## Rastreabilidade proposta

| Requisito local | RF de produto | Cobertura planejada | Observação |
| --- | --- | --- | --- |
| RF-CO01, RF-CO02 | RF-327 | CT-CO01 | |
| RF-CO03 | RF-281, RF-284 | CT-CO02 | |
| RF-CO04 a RF-CO09 | RF-280, RF-282, RF-283, RF-284 | CT-CO03 a CT-CO06, CT-CO16, CT-CO17, CT-CO19 | RF-280 sem imagens (PEND-560) |
| RF-CO10 a RF-CO14 | RF-281, RF-284, RF-286, RF-287 | CT-CO07, CT-CO08, CT-CO18 | RF-286: o link em nota é da spec 0024 |
| RF-CO15 a RF-CO23 | RF-420, RF-421, RF-422, RF-431 (só Ctrl+K) | CT-CO09 a CT-CO14, CT-CO20, CT-CO21 | RNF-004 a verificar (PEND-563) |

## 15. Emenda do G1 (`docs/09-seguranca/revisao-spec-0029.md`)

Emenda de 2026-12-22, antes de qualquer código, para cumprir as condições C1 a C11 do parecer. Cada achado, a condição e como ficou:

| Achado | Condição | Como ficou | Onde |
| --- | --- | --- | --- |
| G0029-01 (média) | C1 | Corrigido. As restritivas de demonstração de registro, grupo, nota, artigo e pessoa são repetidas inteiras, além de `pode_ver_tarefa`; fixture mista do parecer na paridade; Provas 240 e 241. | 6.2; 6.5 |
| G0029-02 (alta) | C2 | Corrigido no desenho. Pré-filtro por alcance calculado uma vez, teto de 500 candidatos por fonte e de 100 chamadas a `pode_ver_tarefa` e `pode_ler_interno` por busca, atalhos de `tarefas_select`, ordem por atualização, `mais: true`, `55P03` e `25000` com a mesma mensagem. A medição com volume (200 mil e 1 milhão, p95 até 1 s) é o critério de fechamento da fase B. Riscos que sobram na PEND-569. | 6.2; RF-CO16, RF-CO17, RF-CO22; 5 |
| G0029-03 (alta) | C3 | Corrigido. O editor abre `proxima_versao.conteudo` com a faixa; sem `conteudo`, não abre. Aceite e CT-CO16. | RF-CO04; 10; 11 |
| G0029-04 (média) | C4 | Corrigido. A lista passa a `security definer` com sessão, MFA, papel, leitura interna e lote; usos saem da resposta. Verificações e Provas 230 e 245 a 247. | 6.1; 6.5; RF-CO03 |
| G0029-05 (média) | C4 | Corrigido. Guardas, lote e alcance escritos; o atendente só recebe portais que alcança. Provas 230, 239, 248 e 249. A chamada direta a `definir_visibilidade_artigo` fica na PEND-568. | 6.1; 6.5 |
| G0029-06 (média) | C5 | Corrigido. Moldura parametrizada, sem chamar a guarda do atendimento; resultado de registro e vínculo sem link, com o motivo. CT-CO21. | RF-CO02, RF-CO13, RF-CO17, RF-CO18 |
| G0029-07 (média) | C6 | Corrigido. Criação única com troca de URL antes das demais chamadas, versão adotada a cada ação, erro conhecido com PRB invisível não abre (correção no servidor na PEND-567), texto da restauração com rascunho. CT-CO17. | RF-CO06, RF-CO09, RF-CO14 |
| G0029-08 (média) | C7 | Corrigido. RN-723 e visibilidade da versão ao restaurar em público; `lerArtigo` com opções de imagem; prévia com guarda, teto de 30.000 caracteres e limite de 20 por minuto. O retrocesso do renderizador vira a PEND-565. CT-CO18 e CT-CO19. | RF-CO05, RF-CO10, RF-CO14; seção 9 |
| G0029-09 (média) | C8 | Corrigido. Nota oculta ou excluída nunca casa, nas duas tabelas; ordem de cada grupo, coluna do período e listas fechadas de `p_grupo`, `p_tipo`, `p_estado` e `p_dias`. | RF-CO16; 6.2 |
| G0029-10 (média) | C9 | Corrigido. Palavras de nome, departamento (texto) e parte local do e-mail, sem acento, por prefixo; termo com `@` pelo e-mail inteiro. Fixture do sobrenome. | 6.3 |
| G0029-11 (média) | C10 | Corrigido. Controle positivo e `limitado` ausente, paridade com `count > 0` para as quatro fontes, anonimizada e inativa separadas, estado e lote do artigo separados, notas uma a uma, listas exatas, Provas 13 e 77, teste estático e os casos que faltavam. | 6.5; CT-CO15 a CT-CO21 |
| G0029-12 (baixa) | C11 | Corrigido. Nome do grupo só com `pode_ler_interno`, como no console. | RF-CO17; 6.2 |
| G0029-13 (baixa) | C11 | Corrigido. `not-found.tsx` sem `<main>`, título só depois da guarda, 404 igual; `search_path`, `revoke` e conferência por OID; paginação coerente com o "100+"; forma canônica do número e efeito da D-08 sobre a RF-422; RN-760 e RN-761 seguem na lista da seção 12. | RF-CO10, RF-CO18; 6; 12 |

Nenhum achado foi registrado como risco aceito. Ficam a verificar, como no parecer: o tempo limite do papel `authenticated` e o plano da busca num projeto real.

## 16. Emenda da revisão de segurança: invisíveis fora já no pré-filtro (R0290-01)

Emenda de 2026-12-22, depois de `docs/09-seguranca/revisao-0.29.0.md` (PEND-457). Substitui a frase da seção 6.2 que descreve o pré-filtro como superconjunto.

- **Problema:** o candidato invisível gastava o teto de 100 chamadas (e o de 500 candidatos), e a diferença em `total` e `mais` contava registro sensível, ou nota privada, que a pessoa não lê.
- **Correção (migração `20270102100000`, cópia inteira de `public.buscar_global`):** o pré-filtro passa a ser **igual** a `privado.pode_ver_tarefa`, com a trava do sensível de `privado.passa_trava_sensivel`, e o ramo da nota privada igual a `privado.pode_ler_interno`. As chamadas por registro continuam, como segunda conferência. Mudar uma dessas três funções exige mudar o pré-filtro.
- **Verificações:** ACO32a a ACO32c (ocultos candidatos com 99 iscas: `total` 99 e sem `mais`), ACO33a e ACO33b (controles positivos da nota privada e de cada ramo da trava, com o conjunto igual ao da RLS). Provas 128 e 129 (só o pré-filtro) e 282 (alcance e `pode_ver_tarefa`, que derruba a ACO31: R0290-02). As Provas 232, 233 e 244 passam a tirar as duas camadas, porque tirar só a segunda deixou de mudar resposta.
- **Fora desta emenda:** os artigos mantêm o teto de 500 candidatos antes de `pode_ler_artigo_interno`; quem atende lê todo artigo publicado, então não há invisível a contar.

**Remedição do p95** (2026-12-22, `qa/banco/carga-busca.sql`, mesmo volume; Postgres 16.15 local, 4 núcleos, `shared_buffers` de 256 MB, carga de 1,5 a 3 no `uptime`, com outros agentes na máquina). Termo frequente (`conexao`), função antiga e nova alternadas no **mesmo banco**, 4 rodadas, 80 execuções por célula, em ms:

| Persona | antiga p50 / p95 | nova p50 / p95 |
| --- | --- | --- |
| sem alcance | 1001 / 1248 | 898 / 1175 |
| vê tudo | 1110 / 1477 | 1070 / 1209 |
| auditor | 307 / 383 | 279 / 325 |
| solicitante com papel de agente | 1205 / 1549 | 1134 / 1474 |

A correção não piorou a busca. **Mas a meta de p95 abaixo de 1 s não se confirmou nesta máquina**, nem com a função anterior (que a seção 14 media em até 901 ms): três das quatro personas passam de 1 s nas duas versões. Uma terceira passada completa só da função nova, num banco refeito, com a carga entre 1,2 e 1,9, deu no termo frequente 1357 ms (sem alcance), 1481 ms (vê tudo), 320 ms (auditor) e 1529 ms (solicitante com papel de agente), com mínimos de 691 a 850 ms. Os outros termos do critério ficaram abaixo de 1 s nas passadas completas (raro até 417 ms, só em invisíveis até 540 ms na função nova e 606 ms na antiga); o caso extra, só em antigos, deu até 1759 ms para quem vê tudo (PEND-570). Fica em aberto remedir numa máquina ociosa antes de instalação real. De passagem, a carga mostrou o defeito corrigido: quem vê tudo recebia 86 registros no termo frequente, e agora recebe 90.

