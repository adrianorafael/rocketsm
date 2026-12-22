# Spec 0029: conhecimento interno e busca global

| | |
| --- | --- |
| **Spec** | `specs/0029-conhecimento-interno-e-busca-global.md` |
| **Status** | Decisões tomadas, aguardando G1. Nenhum código nem migração |
| **Autor** | Analista de produto e arquiteto (IA) |
| **Data** | 2026-12-22 |
| **Versão alvo** | A definir na integração (provavelmente 0.25.0 ou depois) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7 (versões declaradas na spec 0023) |
| **Nível de segurança (R7)** | N3 (P-001) |
| **Squad** | Os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |
| **Depende de** | Spec 0023 (moldura e guarda do console), ainda não integrada; specs 0010 (base de conhecimento no banco) e 0025 (artigo no portal), já integradas |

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
- **RF-CO02** A moldura mostra só o que a pessoa pode abrir: "Atendimento" e "Filas" para os três papéis do atendimento; "Conhecimento" e o campo de busca para os cinco.

### Lista (TELA-126)

- **RF-CO03** `/conhecimento`: busca (2 a 200 caracteres), filtros de estado, categoria, público, erro conhecido e "revisão pedida", total, paginação de 25, colunas número, título, estado, público, atualizado; selo "Erro conhecido". Filtros na URL. Ação principal "Escrever artigo" só para quem escreve (o auditor não vê). Estados: carregando (só nos resultados), sem resultados (limpar filtros ou escrever), erro.

### Editor (TELA-127)

- **RF-CO04** `/conhecimento/escrever-artigo` cria; `/conhecimento/<numero>/editar` edita (rota nova em relação à SD-055, P-560). Campos: título, categoria, corpo em Markdown, palavras-chave; recolhidos: resumo, serviço, sintomas, causa, contorno (abertos quando "erro conhecido" está marcado).
- **RF-CO05** A barra de formatação insere Markdown (título, negrito, item de lista, numeração, link). A aba "Prévia" pede o HTML ao servidor (`renderizarMarkdown`, `imagensExternas: 'link'`) e o mostra por `ConteudoDoArtigo`. Ajuda junto do campo: títulos começam em `#` (vira `h2`; começar em `##` salta um nível).
- **RF-CO06** "Salvar como rascunho" grava por `criarArtigo` ou `salvarArtigo` e mostra o horário do salvamento. Sem salvamento automático (P-561). Sair com texto não salvo pede confirmação do navegador. Conflito de versão mantém o que foi digitado e oferece abrir a versão atual em outra aba. Recusa do servidor não limpa o formulário (`onSubmit` com `startTransition`).
- **RF-CO07** "Quem pode ver" é um painel à parte, com ação própria (`definirVisibilidadeDoArtigo`): interno, portal (usuários autenticados) ou público, e os portais (1 a 20). A tela avisa que a mudança **vale na hora**, inclusive para artigo publicado, porque a visibilidade não faz parte da próxima versão. Público só aparece para quem tem `permissoes.tornar_publico` e abre a confirmação com o texto da RN-723 e o nome dos portais.
- **RF-CO08** "Publicar" mostra ao lado o público escolhido. Num artigo novo, a tela salva, define a visibilidade (se não for interno) e publica, em três chamadas; falha no meio deixa um rascunho salvo e a mensagem diz o que ficou feito.
- **RF-CO09** Erro conhecido pede o problema pelo número. O servidor resolve o número para id sob a RLS da pessoa e a tela confirma o título; número que a pessoa não vê e número inexistente têm a mesma mensagem, junto do campo. Depois da primeira publicação, "erro conhecido" e o problema ficam travados (regra da spec 0010).

### Artigo (TELA-128)

- **RF-CO10** `/conhecimento/<numero>` com número canônico em maiúsculas (minúsculas redirecionam, 308). Cabeçalho com estado, versão, data e público; abas Artigo, Vínculos, Versões (na URL, `?aba=`). Artigo que a pessoa não lê: 404 (SD-010).
- **RF-CO11** Ações conforme `permissoes` do banco: "Editar" à vista; "Mais ações": "Duplicar como rascunho", "Ver no portal" (só publicado, visível em portal) e "Arquivar". Arquivar confirma, diz onde o artigo some e que não pode ser desfeito (RN-729).
- **RF-CO12** Faixas: arquivado ("não volta a publicado; duplicar reaproveita"); próxima versão em edição; revisão pedida porque o problema fechou, com "Atualizar" e "Arquivar" (RF-284).
- **RF-CO13** Vínculos: registros que a pessoa abre, com a marca "Usado na resolução" e o total de usos. "Vincular a registro" pede o número e a marca; o servidor resolve sob a RLS e chama `vincular_artigo` (só INC, RITM e PRB que a pessoa atende, artigo publicado).
- **RF-CO14** Versões: lista, comparação de duas versões lado a lado (empilhada abaixo de 768 px, com marcação que não depende só de cor) e "Restaurar versão N". A confirmação diz que restaurar **publica na hora** uma versão nova com o conteúdo da N, e que o rascunho pendente continua.

### Busca global (TELA-113)

- **RF-CO15** O campo da barra superior e Ctrl+K (Cmd+K no macOS) abrem o painel (tela inteira abaixo de 768 px). `/buscar?termo=` é a página completa, com filtros de tipo, estado e período (7, 30, 90 dias ou tudo) e "ver todos" paginado.
- **RF-CO16** Fontes: registros (número, título, descrição, notas públicas visíveis e, só para quem as lê, notas privadas), artigos publicados legíveis (número, título, palavras-chave, texto) e pessoas (nome, e-mail, departamento). Termo de 2 a 200 caracteres, todas as palavras, por prefixo, sem acento.
- **RF-CO17** Grupos "Registros", "Artigos" e "Pessoas", até 10 por grupo no painel, com a contagem (limitada a 100, mostrada como "100+"). Cada registro: número, título, tipo, grupo e estado, com os mesmos rótulos das filas; e "encontrado em nota privada" quando só a nota privada casou, **sem trecho**.
- **RF-CO18** Número de registro ou de artigo digitado (`inc4512`, `KB150`) vira o primeiro resultado ativo e Enter abre direto (RF-422). Número que a pessoa não vê não gera linha nem mensagem diferente.
- **RF-CO19** Pessoas: nome, e-mail, departamento e cargo, nunca telefone; inativa só para o administrador, com "Inativo"; anonimizada nunca; isolamento da demonstração. O administrador abre a ficha; os demais têm "Copiar e-mail" (D-07).
- **RF-CO20** Teclado: foco no campo, setas mudam o item ativo (`aria-activedescendant`), Enter abre, Esc fecha e devolve o foco. Tab segue a ordem normal da página e chega às abas de tipo, trocadas pelas setas (divergência 3).
- **RF-CO21** Digitação com espera de 300 ms; resposta de termo antigo é descartada. As Server Actions são despachadas uma por vez no cliente (`node_modules/next/dist/docs/app/getting-started/mutating-data.md` e `guides/server-actions.md`, "Sequential dispatch on the client"): a espera e o descarte bastam para este volume.
- **RF-CO22** Limite de 60 buscas por minuto por pessoa, contado **no banco**, dentro da própria RPC (vale também pela Data API). Acima disso, ou com a trava do limite ocupada, a tela diz para tentar de novo, sem resultado parcial.
- **RF-CO23** Vazio: repete o termo, sugere outra grafia ou menos palavras, lembra o atalho do número e oferece "Limpar a busca". Rodapé com as teclas e a frase de que a busca só mostra o que a pessoa pode ver.

## 5. Requisitos não funcionais

- p95 até 1 s na busca (RNF-004), medido com carga (PEND-563). Sem a medição, o requisito fica "a verificar".
- JavaScript inicial do console até 300 KB (RNF-008); editor e painel de busca carregados sob demanda.
- CSP com nonce: sem `style`, `next/image`, `next/font` nem script inline (regras das specs 0015 e 0023). Client Component não importa valor de módulo com Zod.
- **Acessibilidade WCAG 2.2 AA:** painel como diálogo com nome, combobox com listbox e grupos rotulados, contagem anunciada por região viva (sem anunciar a cada tecla), abas com o padrão de tablist, Ctrl+K com modificador (o critério 2.1.4 trata de atalho de tecla só), foco devolvido ao fechar, axe sem violações nas telas novas, 320 px sem rolagem horizontal fora das abas e da comparação.

## 6. Modelo de dados

Duas migrações só de funções (compatíveis com o código anterior, R10). Nenhuma tabela, coluna ou índice novo.

| Migração | Conteúdo |
| --- | --- |
| `20270101100000_cria_leituras_da_base_de_conhecimento.sql` | `public.listar_base_de_conhecimento(...)`: `{total, itens}` com nome da categoria, usos, revisão pedida; `security invoker` (RLS decide; poucas linhas). `public.opcoes_do_editor_de_artigo()`: categorias ativas em que a pessoa escreve (nível 2, ou administrador), portais e serviços ativos; `security definer`, forma fixa |
| `20270101100100_cria_busca_global.sql` | `public.buscar_global(p_termo, p_grupo, p_tipo, p_estado, p_dias, p_limite, p_deslocamento)`; `security definer`, `volatile` |

`listar_artigos` continua como está (não devolve total; mudar a forma quebraria o esquema estrito, R10).

### Por que a busca global é `security definer`

Numa consulta sob RLS, o Postgres só usa como condição de índice, antes da política, operador marcado `leakproof`. A função do `@@` (`ts_match_vq`) não é: conferido em `pg_proc` de um Postgres 16 local (`proleakproof = f`, como `textlike`). Uma busca `security invoker` sobre `tarefas` avaliaria a política em toda linha antes de olhar o índice GIN, contra a RNF-004. A consulta equivalente numa instalação real fica a verificar com `EXPLAIN` (PEND-563).

Consequência: a função passa por cima da RLS e **tem de repetir cada guarda**, na ordem:

1. sessão ativa (`privado.usuario_ativo()`), MFA (`privado.mfa_satisfeito()`), um dos cinco papéis; senão 42501;
2. entradas (`privado.termo_de_busca(p_termo, 2)`, listas fechadas, `p_limite` 1 a 25, `p_deslocamento` 0 a 100); senão 22023;
3. limite `busca:<uid>` por `privado.reservar_tentativa_de_limite` (60 em 60 s, sem gravar o excedente); sem vaga, resposta `{ "limitado": true }`;
4. registros: candidatos pelos índices, filtrados por `privado.pode_ver_tarefa(id)` (que já aplica a trava de registro sensível e o lote de demonstração); nota privada só casa com `privado.pode_ler_interno(id)` somada à condição anterior (o ramo do auditor nela não passa pelo lote de demonstração); nota pública oculta ou excluída nunca casa;
5. artigos: `estado = 'publicado'` e a mesma condição da política `artigos_select`, com o lote de demonstração;
6. pessoas: RF-CO19, com o isolamento de demonstração da política `perfis_demo_isolado`;
7. contagens calculadas **depois** dos filtros, com parada em 101 linhas visíveis.

A saída é de forma fixa: número, título, tipo, estado, nome do grupo, data e onde casou. Sem `id` de registro, sem corpo de nota, sem trecho, sem nada de linha recusada. O `id` da pessoa só vai para o administrador (link da ficha).

Custo conhecido: para quem vê pouco, um termo frequente percorre muitos candidatos até completar a contagem (PEND-563). Alternativa, se a medição reprovar: pré-filtro pelos grupos da pessoa e teto de candidatos examinados.

### O que mais não precisa de servidor novo

Resolver número em id (problema do erro conhecido, registro do vínculo) usa `select` em `public.tarefas` pelo cliente da pessoa, sob a RLS.

### Ensaio e provas

Arquivo `qa/banco/conhecimento-atendimento.sql` (verificações ACO, fixtures com prefixo `c3000000`), rodado antes do `configuracao.sql`. Toda função nova de `privado` executável pela sessão entraria nas listas das PRV12d e PRV12e (a proposta não cria nenhuma).

| Prova | Tira | Falha esperada |
| --- | --- | --- |
| 230 | a conferência de MFA de `buscar_global` | ACO02 |
| 231 | a conferência de papel | ACO03 |
| 232 | `pode_ver_tarefa` | ACO05, ACO06 (sensível), ACO11 (contagem) |
| 233 | `pode_ler_interno` na nota privada | ACO07 |
| 234 | o corte de nota oculta ou excluída | ACO08 |
| 235 | a reserva do limite | ACO14 |
| 236 | o filtro de artigo publicado e legível | ACO09 |
| 237 | o corte de pessoa anonimizada e de inativa | ACO10 |
| 238 | o isolamento de demonstração das pessoas | ACO12 |
| 239 | o filtro de nível em `opcoes_do_editor_de_artigo` | ACO16 |

As Provas 240 a 249 ficam reservadas para a revisão. Cada linha que uma prova troca tem forma fixa, sem repetição no cabeçalho.

## 7. Telas e rotas

| Tela | Rota | Papéis | Design (node) |
| --- | --- | --- | --- |
| TELA-113 | painel e `/buscar?termo=` (301 de `/busca` já existe) | os cinco (D-02) | 56:28128, 56:28403, 56:28319 |
| TELA-126 | `/conhecimento` | os cinco | 117:32013, 117:32347, 117:32451, 117:32611 |
| TELA-127 | `/conhecimento/escrever-artigo`, `/conhecimento/<numero>/editar` | quem escreve (sem o auditor) | 117:32797, 117:33056, 117:33197, 117:33475 |
| TELA-128 | `/conhecimento/<numero>` | os cinco; auditor só lê | 117:33771 a 117:35376 |

Os quadros não foram abertos no Figma nesta proposta: as divergências vêm de `docs/11-design/telas-atendimento.md`, `heuristicas-atendimento.md` e do mapa de telas. A conferência visual fica para a implementação.

Camadas (ADR 0025): `app/(consulta)/` e `app/_acoes/{conhecimento,busca}.ts`; `lib/casos-de-uso/{conhecimento,busca}/`; `lib/dominio/busca/` puro (números, rótulos); `lib/dados/{conhecimento,busca}.ts` com esquema Zod estrito; `components/consulta/`. Rotas em `lib/rotas.ts` (`rota()`).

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
| CT-CO13 | Banco: ACO01 a ACO16 (guardas, sensível, nota privada, demonstração, pessoas, forma da resposta sem chaves a mais; para cada persona, todo registro devolvido também sai num `select` em `tarefas` sob a RLS) | ensaio |
| CT-CO14 | Acessibilidade: axe nas telas e no painel, 320 px, foco, zero violação de CSP | e2e |

O Supabase falso ganha `tests/e2e/conhecimento-falso.mjs` (artigos, versões, vínculos, busca, o artigo hostil e um registro invisível), com `E2E_SO_CONHECIMENTO=1`. O formato de cada RPC segue o esquema Zod.

## 12. Impacto em documentação e release

`AGENTS.md` (armadilhas: busca definer e cada guarda; visibilidade imediata), README, `docs/manutencao.md`, CHANGELOG, versão no `package.json`. Sem variável de ambiente nova. Migrações antes do código.

Texto proposto para os documentos que esta spec não edita (só com pedido explícito):

- `docs/03-regras-de-negocio`, RN-760: "A busca agrupa em Registros (com o tipo em cada linha), Artigos e Pessoas."
- RN-761: "Quando só uma nota privada casa, o resultado diz 'encontrado em nota privada', sem trecho."
- `docs/11-design/telas-atendimento.md`, §128: trocar "arquivar pode ser desfeito" por "arquivar é definitivo; duplicar reaproveita"; §113: "Tab segue a ordem da página; as setas trocam o tipo quando o foco está nas abas."
- Mapa de telas: TELA-113 com os cinco papéis; TELA-127 com a rota `/conhecimento/<numero>/editar`.

## 13. Evidências esperadas

Saída de lint, typecheck, testes, build, scanners, `db:ensaio` (com as ACO), `db:ensaio:regressao` (com as Provas novas) e e2e; capturas em 1280 e 360; `EXPLAIN ANALYZE` da busca com volume. Num projeto real, a verificar: PostgREST executando função `volatile` em transação de escrita, o limite e o plano da consulta.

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
| D-08 | A busca global inclui rascunhos e arquivados? | Não; só publicados (RF-285). Os demais ficam na lista da base |
| D-09 | Limite da busca | 60 por minuto por pessoa, com espera de 300 ms |
| D-10 | Imagens no corpo nesta leva? | Não (PEND-560) |
| D-11 | Uma entrega ou duas fases? | Duas fases, conhecimento primeiro |

## Aprovação

| Portão | Quem | Status |
| --- | --- | --- |
| G1 | Product Owner | Pendente |

## Desvios na implementação

A preencher.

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
| PEND-563 | Teste de carga da busca (RNF-004) e conferência do plano; a busca do portal (spec 0025) e `listar_artigos` são `invoker` e não usam o índice GIN sob RLS, pela mesma razão da seção 6: medir. |
| PEND-564 | O termo na URL de `/buscar` fica nos logs de acesso e no histórico (a verificar na hospedagem). |

## Rastreabilidade proposta

| Requisito local | RF de produto | Cobertura planejada | Observação |
| --- | --- | --- | --- |
| RF-CO01, RF-CO02 | RF-327 | CT-CO01 | |
| RF-CO03 | RF-281, RF-284 | CT-CO02 | |
| RF-CO04 a RF-CO09 | RF-280, RF-282, RF-283, RF-284 | CT-CO03 a CT-CO06 | RF-280 sem imagens (PEND-560) |
| RF-CO10 a RF-CO14 | RF-281, RF-284, RF-286, RF-287 | CT-CO07, CT-CO08 | RF-286: o link em nota é da spec 0024 |
| RF-CO15 a RF-CO23 | RF-420, RF-421, RF-422, RF-431 (só Ctrl+K) | CT-CO09 a CT-CO14 | RNF-004 a verificar (PEND-563) |
