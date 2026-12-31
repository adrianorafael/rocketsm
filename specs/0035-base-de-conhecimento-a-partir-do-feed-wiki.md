# Spec: base de conhecimento a partir do Feed Wiki

| | |
| --- | --- |
| **Spec** | `0035-base-de-conhecimento-a-partir-do-feed-wiki` |
| **Status** | aprovada pelo dono do produto em 2026-12-31 ("Trazer para dentro", "Antes do go-live"); desenho decidido pelo orquestrador como delegado do PO |
| **Autor** | squad (analista e arquiteto) |
| **Data** | 2026-12-31 |
| **Base** | 0.49.0 (`dc1f111`, onda de testes verde) |
| **Versão alvo** | 0.50.0 (A), 0.51.0 (B), 0.52.0 (C) |
| **Stack** | Next.js 16.5.0, React 19.3, Supabase, zod 4.6.7, Tailwind 4.3. Dependências novas só na entrega C (seção 10) |
| **Nível de segurança** | N3 (P-001) |
| **Prefixos** | requisitos RF-BC, casos CT-BC, ensaio BCN (`qa/banco/base-wiki.sql`), fixtures `c3500000`, provas 530 a 569, migrações a partir de 20270115100000 |
| **Origem** | o projeto Feed Wiki (`adrianorafael/feed-wiki`, 0.1.0, spec 0001 de lá), lido nesta sessão |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

## 1. Objetivo

Recriar a base de conhecimento do FeedSM com o que o Feed Wiki faz melhor: editor de texto rico em blocos com Markdown como armazenamento, imagens, avisos e blocos recolhíveis, ligação entre artigos com "citado por", histórico de toda gravação com selo encadeado, data de rever, "este artigo ajudou?" e o artigo em `.md`.

**Trazer para dentro, não substituir.** O dono do produto escolheu evoluir a base do próprio FeedSM. Ficam o número `KB0000001`, as categorias com grupo, os portais, a visibilidade (interno, portal, público), a busca global, o erro conhecido, os vínculos com registros, a trilha de `public.auditoria` e as RPCs atuais (R10). Do Feed Wiki vem o código puro e o desenho das telas, nunca o esquema `wiki`, os papéis, o login, os espaços, as pessoas, as integrações ou a trilha dele.

## 2. O que já existe (reaproveitar, não duplicar)

| Peça | Onde | Fica |
| --- | --- | --- |
| Artigo, categoria, rascunho único, versões publicadas | `public.artigos`, `rascunhos_artigo`, `versoes_artigo` (specs 0010 e 0029) | sim, sem coluna removida |
| Leitor de Markdown para HTML com escape completo | `lib/dominio/conhecimento/markdown.ts` (`renderizarMarkdown`, `HtmlSeguro`, CT-O07) | sim, estendido (RF-BC10) |
| Consumidores do leitor | console (`/conhecimento/[numero]`, abas, editor e prévia), portal (`/portais/[portal]/artigos/[artigo]`), `lib/casos-de-uso/conhecimento/leitura.ts` e `telas.ts` | sim, sem mudança de contrato |
| Comparar e restaurar versões publicadas | aba "Versões" (RF-CO14) | sim; ganha as revisões (RF-BC03) |
| Referências a artigos em texto | duas portas da spec 0010 (`conhecimento-casos.json`, KB01) | sim; `[[` grava o número no mesmo formato |
| Busca, termo, normalização | duas portas da spec 0010 | mudam juntas se o texto novo pedir (RF-BC12) |

Provas que já tocam as migrações da base: duas (`provar-regressao.sh`). Nenhuma RPC antiga é recriada (seção 8).

## 3. Fora de escopo

Espaços próprios (as categorias com grupo já fazem isso), API `/api/v1` e integrações por token (o FeedSM é o próprio sistema), login por código, modo de demonstração com PGlite, aprovação de outra pessoa antes de publicar, comentários, edição simultânea, árvore de páginas, tradução, importação do Confluence e do Feed Wiki (PEND-638), busca por significado.

## 4. Requisitos funcionais

### Entrega A: histórico, rever e avaliação (com a caixa de texto atual)

- **RF-BC01** Toda gravação do rascunho cria uma revisão em `public.revisoes_artigo`: número sequencial por artigo, título, resumo, corpo, sintomas, causa, contorno, autor, comentário opcional (até 300 caracteres), hora e selo. Gravar sem mudança não cria revisão. A publicação marca a revisão publicada.
- **RF-BC02** Revisão nunca muda e nunca some: gatilhos recusam `update`, `delete` e `truncate` com `55000`, também para o dono das tabelas. Perfil não se apaga no FeedSM (a anonimização é no lugar, spec 0008), por isso `autor_id` não tem ação de exclusão.
- **RF-BC03** O selo é `sha256` (função nativa do Postgres) do conteúdo canônico da revisão (artigo, número, título, resumo, corpo, sintomas, causa, contorno, autor, hora) mais o selo da anterior. "Conferir selos" (administrador em aal2) recalcula a corrente de um artigo e aponta a primeira revisão que não bate. A conferência de toda a base sai por artigo, sem tela própria nesta versão.
- **RF-BC04** A aba "Versões" vira "Histórico": lista as revisões (autor, data, comentário, qual foi publicada), compara uma revisão com a anterior, com a publicada ou com outra, e "Restaurar" cria revisão nova no rascunho com o conteúdo antigo. Nada é sobrescrito. As versões publicadas antigas (anteriores à 0.50.0) aparecem como revisões herdadas, sem selo.
- **RF-BC05** "Rever até": ao publicar, quem escreve escolhe a data (opcional, até 3 anos). Passada a data, a leitura do console mostra a faixa "Passou da data de rever" e a lista ganha o filtro "A rever". O portal não mostra a faixa.
- **RF-BC06** "Este artigo ajudou?": quem tem conta responde sim ou não no portal e no console, uma resposta por pessoa e artigo (muda a qualquer hora). O "não" aceita comentário de até 1.000 caracteres, que só quem escreve na categoria, o administrador e o auditor leem. O artigo mostra a quem escreve a contagem e os comentários.
- **RF-BC07** "Baixar em Markdown" entrega o corpo publicado em `.md` (`text/markdown; charset=utf-8`, `nosniff`, nome `KB0000001.md`), pela mesma conferência de leitura da página.
- **RF-BC08** A lista ganha "Meus rascunhos" (artigos com rascunho meu) e "A rever" (publicados com a data vencida, das categorias em que escrevo).

### Entrega B: leitura rica e ligações

- **RF-BC10** O leitor de artigos (`renderizarMarkdown`) passa a entender avisos do GitHub (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), blocos `<details><summary>` (só a forma exata, nunca HTML livre), lista de tarefas e imagens dos anexos (`/anexos/artigos/<id>`). Continua um leitor só, com escape completo e o mesmo tipo `HtmlSeguro`; o CT-O07 fica. Todo artigo publicado do ensaio sai igual ao de antes (fixtures atuais).
- **RF-BC11** Ligação entre artigos: `[[` na caixa de texto (e no menu `/` da entrega C) busca artigo pelas categorias que a pessoa lê e insere `[título](KB0000001)`. O número escrito solto já vira link (spec 0010). Link para artigo que não existe ou que a pessoa não lê sai marcado, com o mesmo texto nos dois casos.
- **RF-BC12** "Citado por": a leitura do console lista os artigos publicados que citam este e que a pessoa lê. As citações moram em `public.referencias_artigo`, refeitas na publicação pela extração das duas portas (spec 0010).
- **RF-BC13** Índice dos títulos à direita (acima de 1024 px) ou no topo, na leitura do console e do portal.

### Entrega C: editor rico e imagens

- **RF-BC20** O editor tem dois modos do mesmo documento: texto rico (TipTap) e Markdown, com prévia. Trocar de modo não perde conteúdo: o que o texto rico não sabe editar aparece como bloco de Markdown intacto. O armazenamento continua Markdown (CommonMark com tabela, riscado, tarefas e link automático).
- **RF-BC21** "/" em linha vazia abre o menu de blocos: texto, títulos 1 a 3, listas, tarefas, citação, aviso, recolhível, código, tabela, imagem, divisor e artigo. A seleção mostra negrito, itálico, riscado, código e link. Atalhos de Markdown ao digitar. Mover bloco com `Alt+Shift+setas` e por botão. Sair com texto não gravado pede confirmação.
- **RF-BC22** Imagem por botão, colar ou arrastar: PNG, JPEG, GIF ou WebP de até 3 MB, tipo pelos primeiros bytes, sem SVG. O texto alternativo é pedido. A imagem fica em `public.anexos_artigo` (ADR 0003 do Feed Wiki: uma permissão só) e é lida por `/anexos/artigos/<id>`, que confere a leitura do artigo pela mesma regra da página; imagem de artigo que a pessoa não lê responde 404.
- **RF-BC23** Modelos ao criar: procedimento do time, orientação ao usuário, solução de problema e política (texto fixo no código).
- **RF-BC24** O JavaScript do editor só baixa na página de edição (`next/dynamic`): a leitura não o carrega.

## 5. Requisitos não funcionais

- **RNF-BC01** WCAG 2.2 AA, só pelo teclado, claro e escuro, 1280 e 320 px.
- **RNF-BC02** CSP com nonce, sem atributo `style` (o TipTap roda com `injectCSS: false`, e o `style` colado é retirado), sem HTML do artigo como texto fora de `ConteudoDoArtigo`.
- **RNF-BC03** Corpo até 100.000 caracteres (o teto atual, não o de 200.000 do Feed Wiki).
- **RNF-BC04** Texto em português do Brasil, sem travessão.

## 6. Modelo de dados

| Tabela | Guarda | RLS |
| --- | --- | --- |
| `revisoes_artigo` | revisões (RF-BC01 a 03) | leitura igual à do rascunho (quem escreve na categoria, administrador, auditor); restritivas `_mfa` e `_demo_isolado`; sem escrita pela sessão |
| `avaliacoes_artigo` | "ajudou?" (RF-BC06) | a pessoa lê a própria; quem escreve lê as do artigo; escrita só por RPC |
| `referencias_artigo` | citações (RF-BC12) | lida só por RPC `security definer` que filtra o que a pessoa lê |
| `anexos_artigo` (C) | imagens (RF-BC22) | lida só pela rota, por RPC que confere a leitura do artigo |

`artigos` ganha `rever_ate date` (aditiva). Escrita só por RPCs `security definer` novas, com a guarda numa linha só e a trilha por `privado.registrar_auditoria`: `gravar_revisao_artigo` (grava o rascunho pela porta atual e anexa a revisão), `ler_historico_artigo`, `ler_revisao_artigo`, `restaurar_revisao_artigo`, `conferir_selos_artigo`, `definir_rever_ate_artigo`, `avaliar_artigo`, `ler_avaliacoes_artigo`, `citado_por_artigo` e, na C, `guardar_anexo_artigo` e `ler_anexo_artigo`. A publicação continua por `publicar_artigo`; um gatilho `after update` em `artigos` marca a revisão publicada e refaz as citações (não recria a RPC).

## 7. Telas e rotas

| Rota | Muda |
| --- | --- |
| `/conhecimento` | filtros "Meus rascunhos" e "A rever" |
| `/conhecimento/[numero]` | faixa de rever, "Citado por", índice, avaliação, "Baixar em Markdown", aba "Histórico" |
| `/conhecimento/[numero]/editar` | comentário da gravação, data de rever (A); `[[` (B); editor rico (C) |
| `/conhecimento/[numero]/markdown` | nova (RF-BC07) |
| `/anexos/artigos/[id]` | nova (C); entra no `matcher` sem exceção |
| `/portais/[portal]/artigos/[artigo]` | avaliação e índice |

## 8. Regras e divergências

1. Nenhuma RPC antiga é recriada: a gravação nova delega à porta atual e acrescenta a revisão, para as provas antigas continuarem alcançando a cópia vigente.
2. Leitura nova sai por RPC nova com esquema Zod estrito; as leituras antigas não ganham chave.
3. Divergência do Feed Wiki: o HTML do artigo continua saindo de `renderizarMarkdown` (texto escapado e marcado), não da árvore para elementos do React. Motivo: um leitor só para console e portal, o CT-O07 e os testes atuais continuam valendo, e a página não muda de contrato.
4. Divergência do Feed Wiki: o selo usa a função `sha256` do Postgres, sem extensão.
5. Emenda da implementação (2026-12-31): a rota das imagens é `/anexos/artigos/<id>`, fora do grupo `(consulta)`. Sob `/conhecimento`, a guarda da base devolveria 403 a quem lê o artigo pelo portal (solicitante). A rota confere a leitura pela mesma `privado.pode_ler_artigo` da página.
6. Emenda da implementação (2026-12-31): o índice (RF-BC13) e as âncoras dos títulos são opção do leitor (`ancoras`), ligada só na leitura do artigo; sem ela a saída é a de antes. As âncoras levam o prefixo `secao-`, para não colidir com os `id` da página. O link para artigo (RF-BC11) também é opção (`artigos`, o mapa dos legíveis); sem o mapa, sai só o rótulo, como antes. Os casos da saída de antes estão em `tests/fixtures/markdown-referencia.json`.
7. Emenda da implementação (2026-12-31): a extração das citações é uma porta só, no banco (`privado.numeros_citados`); o TypeScript extrai os números apenas para pedir os destinos (`artigosCitados`), sem gravar nada. A restauração de versão da spec 0029 copia o conteúdo antigo em `artigos` já publicado; o gatilho da versão anexa a revisão de restauração antes de apontar a revisão no ar.
8. Emenda da implementação (2026-12-31), entrega C: o texto rico entra e sai pela conversão pura `lib/dominio/conhecimento/editor.ts`, bloco a bloco pela mesma gramática do leitor (`fatiarMarkdown`); o bloco que não volta igual pelo leitor fica como Markdown intacto, e o documento que não volta igual abre só no modo Markdown. Sem edição no texto rico, o texto original é o que se grava (nenhuma revisão sem mudança). O esquema do editor tem só o que o leitor desenha: sem riscado, sem lista dentro de lista. Divergência do Feed Wiki: sem `mdast` nem `marked` (a seção 10 aprovou só `@tiptap/*`), e a barra fixa e o menu do "/" no lugar do menu flutuante da seleção (PEND-641). O modo inicial é o Markdown; o texto rico é um botão.
9. Emenda da implementação (2026-12-31), entrega C: as imagens ficam em `public.imagens_artigo` (sem grant para a sessão), enviadas por `POST /anexos/artigos?artigo=<número>` (rota, porque a Server Action para em 1 MB; confere a origem, o teto na leitura do corpo e o tipo pelos bytes) e gravadas por `public.anexar_imagem_artigo` (quem edita o artigo, 60 por hora por pessoa, 200 por artigo); lidas por `public.ler_imagem_artigo` em `GET /anexos/artigos/<id>`, com `nosniff` e CSP própria. Os bytes passam em base64 (PEND-640). Imagem órfã fica até a limpeza (PEND-639). O tipo pelos bytes tem duas portas (`lib/dominio/conhecimento/imagens.ts` e `privado.tipo_da_imagem`) com as fixtures `tests/fixtures/imagens-casos.json`.
10. Emenda da revisão da 0.52.1: o leitor não tem escape, então texto DIGITADO no modo rico com a forma de uma marca (`*x*`, crases, `[a](b)`, `|` numa célula, três crases num bloco de código) é gravado com essa forma e passa a ser lido como marca. A ida e volta provada é a do Markdown para o editor e de volta; o texto digitado no editor é conferido por `mudariaNaLeitura` (`lib/dominio/conhecimento/editor.ts`), 400 ms depois da última edição, e a tela avisa o trecho que seria lido como marca. As regras de digitação do TipTap já transformam `*x*`, `**x**` e crases em marca de verdade; o aviso cobre o que sobra (`[a](b)`, `|` numa célula, texto colado). O alt da imagem já sai sem colchete nem quebra.

## 9. Segurança

| Risco | Requisito |
| --- | --- |
| Controle de acesso | RLS e RPC `definer` com a regra de leitura das categorias; artigo que a pessoa não lê é igual a inexistente, também na imagem, no `.md` e no "citado por" |
| Injeção | Markdown escapado; `<details>` só na forma exata; esquemas de link por lista (`urlSegura`) |
| Integridade | revisão imutável e selo encadeado (RF-BC02, 03) |
| Arquivo enviado | tipo pelos bytes, 3 MB, sem SVG, `nosniff`, CSP própria na rota da imagem, limite de envio por pessoa |
| Dado pessoal | o comentário do "não" é texto livre da pessoa: entra na exportação dela (spec 0030) e, na anonimização do titular, um gatilho em `perfis` (quando `anonimizado_em` é gravado) apaga o comentário dela; `privado.anonimizar_titular` não se recria (Prova 14) |

## 10. Dependências novas (só C)

`@tiptap/*` 3.35.3 (`core`, `pm`, `react`, `starter-kit`, `extension-blockquote`, `extension-list` e `extension-table`), as versões fixadas no Feed Wiki, conferidas por `npm view` e `npm audit --omit=dev` (nenhuma vulnerabilidade) antes de entrar. O `diff` não entrou: a comparação da entrega A usa `compararTextos`.

## 11. Critérios de aceite

1. Quem não escreve na categoria não grava, não restaura e não lê revisão, nem pela ação nem pela Data API.
2. Uma revisão alterada à força no banco (gatilho desligado) é apontada por "Conferir selos".
3. Artigo interno não aparece a quem é de fora em leitura, `.md`, "citado por", imagem nem busca.
4. Os artigos publicados das fixtures atuais saem iguais pelo leitor estendido.
5. Na C, os 652 exemplos do CommonMark passam pelo texto rico e voltam com o mesmo significado ou como bloco intacto.
6. Sem rolagem horizontal em 320 px e sem violação de CSP.

## 12. Casos de teste

Unitários (CT-BC01 a CT-BC20) na entrega; ensaio BCN e provas 530 a 569 e e2e `E2E_SO_CONHECIMENTO=1` ficam para a onda de testes (card), como pedido pelo dono do produto em 2026-12-30.

## Aprovação

| Portão | Quem | Quando |
| --- | --- | --- |
| G1 | dono do produto (escolha de abordagem e prazo) | 2026-12-31 |
