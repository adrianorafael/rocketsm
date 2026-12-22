# Spec: Base de conhecimento no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0010-base-de-conhecimento` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-10 |
| **Versão alvo** | 0.9.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a conduzir o artigo da base de conhecimento (KB) pelas regras de `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`, seção 2 (RN-720 a RN-729), e pelos RF-280 a RF-287 do MVP, sem tela (P-050): o artigo nasce em `rascunho` com o número KB, é editado, publicado e arquivado por quem atende KB pelo grupo da categoria (RF-327), guarda cada publicação como versão imutável, compara e restaura versões, tem visibilidade `interno`, `portal` ou `publico` conferida em toda leitura, pode ser o erro conhecido de um problema (RF-114, RF-284), é buscado e sugerido pelo texto completo e se vincula a incidentes, itens de requisição e problemas.

Princípio desta spec, o mesmo das 0007 e 0009: **o banco é a barreira, o servidor é a mensagem**. A sessão não tem insert nem update nas tabelas da base: toda gravação passa por uma RPC `security definer` que confere quem chama, e as guardas que dependem de dado (transição, requisitos da publicação, erro conhecido, arquivado imutável, versão imutável, árvore de categorias) ficam em gatilhos que valem também para o dono. A leitura é sempre pela RLS (R-006). O domínio repete as guardas para devolver a mensagem antes de gravar; o grafo do artigo, o termo de busca e as referências a artigos numa nota têm duas portas provadas pelas mesmas fixtures (`tests/fixtures/conhecimento-casos.json`).

**Saída segura (R6).** O corpo é Markdown guardado como texto. O HTML é montado no servidor, na leitura, por `lib/dominio/conhecimento/markdown.ts`: todo caractere especial é escapado antes de qualquer marcação, nenhum HTML gravado vale, link só com `https:`, `http:` e `mailto:` (o resto vira texto), sem imagem embutida. Assim um `<script>` gravado direto no banco sai como texto. Nenhuma biblioteca nova.

## 2. O que já existe e não se repete

- As tabelas `artigos` (número KB por P-005, estado, visibilidade, `erro_conhecido`, `problema_id`, `autor_id`), `artigos_portais`, `categorias_conhecimento` e a coluna gerada `busca` (spec 0002), a configuração de texto `public.feedsm_portugues` (P-018) e o número `KBnnnnnnn` por gatilho.
- O acesso por grupo e tipo `privado.nivel_grupo_tipo(grupo, 'artigo')` (RF-327, spec 0003): 0 nenhum, 1 ler os atribuídos, 2 atender os atribuídos (padrão), 3 ler todos.
- O público do portal (`privado.alcanca_portal`, RN-051), o portal público (RN-053, P-007), a leitura anônima pelo contexto da requisição (spec 0007) e o isolamento do lote de demonstração (RN-665).
- A trilha de auditoria por gatilho (`privado.auditar`) e as notificações no aplicativo (`notificacoes_app`, spec 0005).
- Da spec 0009: o vínculo do PRB com o artigo de erro conhecido (`vincular_erro_conhecido`) e a guarda que leva o PRB a `erro_conhecido` só com o artigo publicado (divergência 4 da 0009).
- Da spec 0004: `adicionar_nota` e o caso de uso das notas, onde entra a conferência dos links de artigo na nota pública.

## 3. Fora de escopo

- Telas e rotas: TELA-126 (base interna), TELA-127 (editor), TELA-128 (artigo), TELA-131 (comparar versões), a página do artigo no portal e a navegação por categoria (RF-017). Esperam o design (P-050). Aqui ficam as leituras com os dados de que cada tela precisa.
- Fase 2: RF-288 (revisão e aprovação de artigo), RF-289 (avaliação), RF-290, RN-730 e RN-731.
- RN-727 (desvio por artigo): depende da tela "Relatar um problema" e do painel (RN-745). A sugestão (RF-K16) já devolve o que a tela vai mostrar.
- RN-218 (faixa "Corrigido em" no erro conhecido) e o destaque do selo na lista (RN-208): a leitura devolve `erroConhecido` e o estado do PRB visível; a faixa é tela.
- Imagens no corpo (RF-280 cita imagens): ficam com os anexos e o Storage, que ainda não têm spec. O Markdown daqui não embute imagem.
- Limite de taxa da busca e da leitura anônimas do portal: fica para a spec das telas do portal (questão 5).

## 4. Requisitos funcionais

### Escrita

| # | Requisito |
| --- | --- |
| RF-K01 | Criar (RF-280, RN-720): `public.criar_artigo` cria o rascunho com título (5 a 200), corpo (até 100.000), resumo (até 500), até 20 palavras-chave de até 40 caracteres, categoria, serviço e os campos do erro conhecido (sintomas, causa e contorno, até 10.000 cada). Nasce `interno` (RN-722) com o número KB na criação. Cria quem é atendente; categoria escolhida exige nível 2 ou mais no grupo dela, ou o administrador. |
| RF-K02 | Editar (RF-280, RN-721): `public.salvar_artigo(artigo, versao, ...)` com a trava otimista. O rascunho nunca publicado muda no lugar; o publicado ganha a próxima versão em `rascunhos_artigo`, e os leitores continuam vendo a versão publicada até a próxima publicação. Editar exige nível 2 ou mais no grupo da categoria, ou o administrador, ou o autor no rascunho ainda sem categoria. Texto normalizado (R6): quebra de linha única, sem caractere de controle, nas duas portas. |
| RF-K03 | Publicar (RF-281, RN-720, RN-721): `public.publicar_artigo(artigo, versao, confirmacao)` publica o rascunho ou a próxima versão e grava a versão imutável em `versoes_artigo` (número, conteúdo, autor, data, restaurada de). Exige título, corpo, categoria e, fora de `interno`, de 1 a 20 portais. Na primeira publicação o slug sai do título (RF-017); colisão leva o sufixo `-kbnnnnnnn`; depois não muda. |
| RF-K04 | Arquivar e duplicar (RF-281, RN-729): `public.arquivar_artigo` leva o rascunho ou o publicado a `arquivado`, terminal; vínculos e versões ficam; a próxima versão em edição fica guardada. `public.duplicar_artigo` cria um rascunho novo, número novo, `interno`, sem portais, com o texto da última versão publicada (ou do rascunho) e `duplicado_de_id`. Arquiva o autor, o coordenador do grupo da categoria ou o administrador; erro conhecido publicado de PRB ainda aberto, só o coordenador do grupo do PRB ou o administrador. |
| RF-K05 | Visibilidade (RF-283, RN-722, RN-723): `public.definir_visibilidade_artigo(artigo, versao, visibilidade, portais, confirmacao)`. `interno` sem portais; `portal` e `publico` com 1 a 20 portais ativos. Tornar público pede a confirmação com o texto da RN-723 e o coordenador do grupo da categoria ou o administrador; a trilha grava quem, quando, de qual para qual. Vale na próxima requisição. |
| RF-K06 | Leitura no portal (RF-017, RF-283, RN-722, RN-729): `public.ler_artigo_do_portal(portal, slug)` devolve o artigo publicado em `portal` ou `publico` ligado àquele portal, se a pessoa alcança o portal; o anônimo lê só o `publico` em portal público. Arquivado devolve "Este artigo foi arquivado" sem o conteúdo; `portal` para o anônimo devolve "entre para ler"; interno, rascunho ou de outro portal, "não encontrado" (404). Sem número do PRB nem vínculos (RN-724). |
| RF-K07 | Versões (RF-287, RN-721): `public.versoes_do_artigo` (lista sem o corpo), `public.ler_versao_artigo` e a comparação linha a linha no servidor (`lib/dominio/conhecimento/versoes.ts`). `public.restaurar_versao_artigo(artigo, versao, numero)` publica uma versão nova com o conteúdo da escolhida e grava "restaurada da versão n"; nenhuma versão é apagada. Lê quem lê os bastidores do artigo, inclusive o auditor. |
| RF-K08 | Categorias (RF-282): `public.salvar_categoria_conhecimento` cria ou altera nome (até 80), pai, ordem, ícone, grupo dono, ativo e os portais. Árvore de dois níveis (o pai não tem pai; categoria com filhas não vira filha), conferida por gatilho. Grava o administrador ou o coordenador do grupo dono. |
| RF-K09 | Categorias no portal (RF-282, RF-017): `public.categorias_do_portal(portal)` devolve as categorias ativas ligadas ao portal que têm ao menos um artigo legível pela pessoa, em ordem manual. |
| RF-K10 | Gerar erro conhecido (RF-114, RF-284, RN-207, RN-725): `public.gerar_erro_conhecido(problema)` cria o rascunho marcado como erro conhecido, ligado ao PRB, `interno`, com sintomas (a descrição), causa e contorno copiados do PRB e o corpo montado com as três seções. Não grava o vínculo no PRB: ele continua por `vincular_erro_conhecido` da spec 0009. Só para PRB que a pessoa atende e que não está `fechado` nem `cancelado`. |
| RF-K11 | Erro conhecido (RF-284, RN-725): publicar exige PRB não cancelado; um só publicado por PRB (índice único e mensagem "O PRBnnnnnnn já tem o erro conhecido KBnnnnnnn. Atualize o artigo existente."); o PRB e a marca não mudam depois da primeira publicação. Publica o coordenador do grupo do PRB ou o administrador. Quando o PRB vai a `fechado`, o autor recebe a notificação "O problema PRBnnnnnnn foi fechado. Revise o erro conhecido KBnnnnnnn" e o artigo ganha `revisao_pedida_em`. |
| RF-K12 | Vincular (RF-286, RN-728): `public.vincular_artigo(artigo, registro, usado_na_resolucao)` liga o artigo publicado a INC, RITM ou PRB que a pessoa atende; repetir só atualiza a marca. A contagem de usos aparece só para quem atende (RN-724). |
| RF-K13 | Link em nota pública (RF-286, RN-728): ao gravar a nota pública, o caso de uso acha as referências a artigos (o número `KBnnnnnnn`, também dentro de `/conhecimento/KB...`, e o slug de `/portais/<portal>/artigos/<slug>`, até 20) e `public.artigos_ilegiveis_no_registro(registro, referencias)` devolve as que o solicitante ou o beneficiário não abririam; havendo alguma, a nota é recusada com "Este artigo é interno e o solicitante não poderá abri-lo: KB.... Tire o link da nota pública." |

### Leitura

| # | Requisito |
| --- | --- |
| RF-K14 | Artigo para quem atende (TELA-128): `public.ler_artigo(numero)` devolve conteúdo, estado, visibilidade, portais, versão publicada, se há a próxima versão em edição, autor, data da última revisão, PRB (número e estado só se a pessoa o lê, RN-724), contagem de usos, revisão pedida e as permissões (editar, publicar, arquivar, tornar público), calculadas no banco. O caso de uso devolve o corpo e a próxima versão já em HTML seguro. |
| RF-K15 | Busca (RF-285, RN-760): `public.buscar_artigos(termo, portal, categoria, pagina)` procura em título (peso A), palavras-chave (B), resumo (C), corpo e campos do erro conhecido (D), com todas as palavras como prefixo, só nos publicados que a pessoa lê, 10 por página. Termo de 2 a 200 caracteres ou uma categoria. O termo nunca vai cru ao `to_tsquery`: cada palavra entra entre aspas. |
| RF-K16 | Sugestão (RF-285, RN-726): `public.sugerir_artigos(termo, servico, portal)` devolve até 5 publicados que a pessoa lê, a partir de 3 caracteres, por título, palavras-chave e resumo, qualquer palavra como prefixo, com o erro conhecido do mesmo serviço primeiro. |
| RF-K17 | Base interna (TELA-126): `public.listar_artigos(termo, estado, categoria, visibilidade, erro_conhecido, limite, deslocamento)`, 20 por página na ação (até 100 no banco), só para quem atende e o auditor. |
| RF-K18 | Server Actions sem tela em `app/_acoes/conhecimento.ts`, uma por caso de uso: `exigirPapel` (atendimento: agente, coordenador, gestor de mudanças e administrador; leitura interna também o auditor; categoria, coordenador e administrador), `exigirSessao` para a sugestão, o contexto da requisição (com ou sem sessão) para o portal; Zod; caso de uso; mensagens do domínio. |
| RF-K19 | HTML seguro (R6): títulos, parágrafos, listas, citação, código em linha e em bloco, tabelas simples, negrito, itálico e links com esquema permitido; tudo o mais vira texto escapado. |
| RF-K20 | Guardas do banco, que leem dados e não quem chama: transição pelo grafo `rascunho → publicado`, `rascunho → arquivado`, `publicado → arquivado`; publicar exige título, corpo e categoria; erro conhecido só ligado a problema, publicado só com PRB não cancelado, um por PRB; arquivado não muda (só a marca de revisão gravada pelo sistema); versão imutável; árvore de dois níveis. Vetor de busca mantido por gatilho. |

## 5. Requisitos não funcionais

- `lib/dominio/conhecimento/` coberto a 100% (linhas, ramos, funções, instruções) por `npm run test:cobertura`, sem banco; os demais domínios continuam a 100%.
- Mensagens em pt-BR num só lugar (`mensagens.ts`, R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Nenhuma chamada usa a secret key (ADR 0025). Nenhuma dependência nova.
- A comparação de versões tem teto (`TETO_DA_COMPARACAO`, 4.000.000 células): acima disso devolve "remover tudo, incluir tudo" em vez de gastar memória.

## 6. Modelo de dados

Três migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura removida; a coluna gerada `busca` continua.

`20261210100000_cria_base_de_conhecimento.sql`:

| Objeto | Papel |
| --- | --- |
| `artigos.slug`, `resumo`, `palavras_chave`, `servico_id`, `sintomas`, `causa`, `contorno`, `versao`, `versao_publicada`, `revisado_em`, `arquivado_em`, `arquivado_por_id`, `duplicado_de_id`, `revisao_pedida_em`, `busca_texto` | RF-K01 a RF-K11, RF-K15 |
| `categorias_conhecimento.ordem`, `icone`, `grupo_id` | RF-K08 e o acesso por RF-327 |
| `public.categorias_conhecimento_portais` | categorias por portal (RF-282) |
| `public.versoes_artigo` (imutável por gatilho) | RF-K03, RF-K07 |
| `public.rascunhos_artigo` | a próxima versão em edição (RN-721) |
| `public.vinculos_artigo` (artigo, registro, usado na resolução, quem, quando) | RF-K12 |
| `privado.nivel_artigo_na_categoria`, `le_bastidores_artigo`, `pode_ler_artigo_interno`, `pode_editar_artigo`, `pode_publicar_artigo`, `pode_arquivar_artigo`, `pessoa_alcanca_portal`, `artigo_legivel_por` | acesso (RF-327, RN-722, RN-728) |
| `privado.transicao_artigo_valida`, `termo_de_busca`, `consulta_de_prefixo`, `slug_do_titulo` | regras com porta TypeScript |
| gatilhos `trg_artigos_preparar`, `trg_artigos_conferir`, `trg_categorias_conhecimento_niveis`, `trg_versoes_artigo_imutavel` e a trilha de `artigos`, `categorias_conhecimento` e `vinculos_artigo` | RF-K20 |
| índices `uq_artigos_slug`, `uq_artigos_erro_conhecido_publicado` (um publicado por PRB), GIN em `busca_texto` | |

Toda tabela nova com RLS, as restritivas `_mfa` e `_demo_isolado` e as políticas no mesmo arquivo. A sessão só tem `select` (por coluna em `artigos`).

`20261210100100_protege_leitura_de_artigos.sql`: a política `artigos_select` é recriada como `(estado = 'publicado' and visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(id)) or privado.pode_ler_artigo_interno(id)` (antes só o autor lia o rascunho; agora os bastidores seguem o grupo da categoria) e a leitura passa a ser por coluna: `problema_id`, `autor_id` e as colunas de bastidor saem do grant da sessão (RN-724) e o atendente as lê por `ler_artigo`. A política do anônimo (publicado, `publico`, num portal público ativo) não muda; ele ganha as colunas novas de leitura. Migração própria para a Prova 12.

`20261210100200_cria_rpcs_de_conhecimento.sql`: as vinte RPCs públicas (dez de escrita em `security definer`, que conferem `auth.uid()`, conta ativa, MFA, lote de demonstração e `privado.pode_*`; leituras em `security invoker` sob a RLS, salvo `ler_artigo` e `privado.situacao_artigo_no_portal`, definer porque devolvem colunas que a sessão não lê ou dizem "arquivado" sem confirmar artigo interno) e o gatilho `trg_tarefas_erro_conhecido_fechado`.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/conhecimento.ts` chama `lib/sessao.ts` (ou o contexto da requisição, no portal) e `lib/casos-de-uso/conhecimento/{artigos,leitura}.ts`, que decidem em `lib/dominio/conhecimento/*` (puro) e gravam por `lib/dados/conhecimento.ts` (só `rpc`). O caso de uso das notas (`lib/casos-de-uso/registros/notas.ts`) ganhou a conferência do RF-K13.

## 8. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão e papel → sinais do banco (`ler_artigo`; invisível é 404) → domínio (`decidir*`) → RPC → banco (permissão, gatilhos de guarda, trava, versão).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Quem torna o artigo público.** RF-283 dá a visibilidade ao agente e ao coordenador; RN-053 (catálogo) e o workflow do artigo pedem o coordenador para expor sem login. Vale: `portal` quem publica; `publico` só o coordenador do grupo da categoria ou o administrador (R-006).
2. **Quem publica o erro conhecido.** RF-284 diz agente e coordenador; RN-203 e RN-207 deixam o erro conhecido com o coordenador do PRB. Vale: o coordenador do grupo do PRB ou o administrador; o agente gera e edita o rascunho.
3. **Quando o autor é avisado.** RF-284 e RN-725 dizem "quando o PRB vai a `fechado`"; RN-218 fala da resolução. Vale `fechado` (RF-284, com o texto do aceite).
4. **Publicar o erro conhecido move o PRB?** RN-725 diz que a publicação leva o PRB a `erro_conhecido`; a spec 0009 (divergência 4, RN-207) deixou a transição com o coordenador. Vale a 0009: publicar não move o PRB; a transição confere a publicação.
5. **Anônimo e artigo interno.** RF-283 diz 404; RN-722 diz que o `portal` leva ao login. Vale as duas: interno, rascunho e de outro portal são 404; `portal` devolve "entre para ler" (`exige_login`).
6. **Três visibilidades e a TELA-127.** A TELA-127 mostra interno e portal; RN-722 e RF-283 têm as três. O servidor aceita as três; a tela decide como oferecer o `publico` (P-071 proposta).
7. **Quem lê o rascunho.** RF-280 diz "visível só para agentes"; RF-327 e RN-720 dão o acesso pelo grupo da categoria. Vale RF-327: o autor, quem tem nível 1 ou mais no grupo da categoria, o administrador e o auditor leem rascunho, arquivado e a próxima versão; todo atendente lê o publicado, inclusive o interno (RN-722).
8. **Categoria sem grupo.** RF-327 não diz quem atende KB numa categoria sem grupo dono. Vale: só o administrador edita e publica; o autor edita o próprio rascunho enquanto não escolhe a categoria.
9. **Categoria sem portal.** RF-282 associa categoria a portais; não diz o que acontece com a categoria sem portal. Vale: não aparece na navegação de nenhum portal (o artigo dela continua na busca do portal em que foi publicado).
10. **Categoria vazia.** Como no catálogo (RN-053), a categoria só aparece no portal com ao menos um artigo legível pela pessoa.
11. **Duplicar.** RN-729 não diz a visibilidade da cópia. Vale `interno` e sem portais: tornar visível de novo é ato explícito (RN-723).
12. **Slug.** RF-017 usa o endereço `/portais/<slug>/artigos/<slug-do-artigo>` (estrutura-do-repositorio.md) sem dizer de onde vem o slug do artigo. Vale: do título na primeira publicação (minúsculas, sem acento, hífens, até 80), com o sufixo do número na colisão; estável depois, para não quebrar links.
13. **Arquivar com a próxima versão em edição.** Não está nas regras. Vale: a próxima versão fica guardada e não é publicada; duplicar parte da última versão publicada.
14. **PRB do erro conhecido depois de publicado.** RN-725 não diz se muda. Vale: o PRB e a marca de erro conhecido não mudam depois da primeira publicação ("Duplique o artigo para ligar a outro problema").
15. **RN-727 (desvio por artigo).** Está no MVP, mas depende da tela "Relatar um problema" e do painel. Fica para a spec das telas do portal (questão 4).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dezenove Server Actions; vinte RPCs públicas novas (dez de escrita `security definer`, só `authenticated`; as de leitura do portal também para `anon`); quatro tabelas novas, todas com RLS, `_mfa` e `_demo_isolado` |
| **Autorização** | Papel do banco para entrar na ação; `privado.pode_*` pelo grupo da categoria (RF-327) e pelo grupo do PRB; a RLS em toda leitura (página, busca, sugestão, lista, versões, vínculos, link em nota) |
| **R-006** | O artigo `interno` nunca sai pela sessão de quem não atende nem pelo anônimo; a Prova 12 mostra que, sem o filtro de visibilidade e de portal, o solicitante lê o interno e o de outro portal (KB07a, KB07d e as verificações antigas do REV-005) |
| **Saída (R6)** | HTML montado na leitura com escape completo e lista fechada de esquemas de link; nada do banco vai cru para a página |
| **Busca** | O termo nunca vai cru ao `to_tsquery`: palavras separadas e citadas por `quote_literal`, até 12 |
| **Escrita** | A sessão não tem insert nem update nas tabelas da base; só funções definer com a regra (ADR 0035 proposta) |
| **RN-724** | `ler_artigo` devolve o número do PRB só a quem o lê e a contagem de usos só a quem atende; o portal não devolve nenhum dos dois |
| **Riscos residuais** | (1) a busca e a leitura anônimas do portal não têm limite de taxa (questão 5); (2) a anonimização da spec 0008 não alcança o texto livre dos artigos (podem citar pessoas, como as notas); (3) o comportamento da Data API do Supabase sobre as funções `anon` fica a verificar num projeto |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Campos de pessoa novos: `arquivado_por_id`, `versoes_artigo.autor_id`, `rascunhos_artigo.editado_por_id`, `vinculos_artigo.vinculado_por_id` (ids). O autor do artigo aparece para quem atende, não no portal. O texto livre do artigo pode citar pessoas: risco residual 2, e a confirmação do `publico` (RN-723) pede que não cite.

## 10. Critérios de aceite

```
RF-K03 (RN-720)
  DADO o rascunho sem categoria
  QUANDO o agente o publica
  ENTÃO recebe "Escolha uma categoria antes de publicar" e o artigo continua em rascunho

RF-K02 (RN-721)
  DADO o artigo publicado na versão 3
  QUANDO o agente edita e salva sem publicar
  ENTÃO o solicitante continua lendo a versão 3 e o artigo mostra a próxima versão em edição

RF-K06 (RF-283)
  DADO o artigo interno
  QUANDO o anônimo abre o endereço dele no portal
  ENTÃO recebe 404; o publico no portal público ele lê

RF-K11 (RN-725)
  DADO o PRB com o erro conhecido KB publicado
  QUANDO outro artigo de erro conhecido do mesmo PRB é publicado
  ENTÃO recebe "O PRBnnnnnnn já tem o erro conhecido KBnnnnnnn. Atualize o artigo existente."

RF-K11 (RF-284)
  DADO o erro conhecido publicado ligado ao PRB
  QUANDO o PRB vai a fechado
  ENTÃO o autor recebe "O problema PRBnnnnnnn foi fechado. Revise o erro conhecido KBnnnnnnn"

RF-K13 (RN-728)
  DADO o artigo interno
  QUANDO o agente grava uma nota pública com o link dele
  ENTÃO a nota é recusada com "Este artigo é interno e o solicitante não poderá abri-lo"

RF-K07 (RF-287)
  DADO o artigo na versão 4
  QUANDO o coordenador restaura a versão 2
  ENTÃO nasce a versão 5 com o conteúdo da 2, marcada "restaurada da versão 2"

RF-K04 (RN-729)
  DADO o artigo arquivado
  QUANDO o solicitante busca o título no portal
  ENTÃO não recebe o artigo; duplicar cria um rascunho com número novo e o mesmo texto
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-K01 a CT-K08 | RF-K02 a RF-K07, RF-K12: grafo e decisões de cada ação com as mensagens | Unitário | `tests/unit/conhecimento-dominio.test.ts` |
| CT-K09 a CT-K12 | RF-K13, RF-K15, RF-K16, RF-K19: termo, referências, Markdown seguro, entradas | Unitário | `tests/unit/conhecimento-dominio.test.ts` |
| CT-K13 | RF-K20: paridade do grafo, do termo, do slug, da normalização e das referências com o banco pelas fixtures | Unitário e banco | `tests/unit/conhecimento-paridade.test.ts`, `qa/banco/conhecimento.sql` (KB01) |
| CT-K14 a CT-K18, CT-K20 | RF-K01 a RF-K19: dados (tradução e formato), escrita, leitura com HTML seguro, nota pública, Server Actions com o cliente simulado | Unitário | `tests/unit/conhecimento-casos-de-uso.test.ts` |
| CT-K19 | RF-K05, RF-K06: leitura pela RLS como solicitante, anônimo, agente de outro grupo e auditor | Ensaio de banco | `qa/banco/conhecimento.sql` (KB07) |
| CT-K19b | `lib/dominio/conhecimento` a 100% | Cobertura | `npm run test:cobertura` |
| CT-K20b | Banco: KB02 em diante, cada regra como administrador, auditor, coordenador, agente, agente de outro grupo, agente só leitor, solicitante, anônimo, pela Data API e com MFA em aal1 | Ensaio de banco | `qa/banco/conhecimento.sql` |
| CT-K21 | Prova 12: com o filtro de visibilidade e de portal sabotado em `20261210100100`, falham exatamente KB07a, KB07d e as do REV-005 (R005b, S005a, S005b, w005a, w005d) | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-K22 | RPCs e leitura anônima pelo PostgREST real | Integração (QA) | projeto Supabase, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.9.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`: contagens, Prova 12 e armadilhas.
- `docs/00-controle` (premissas P-070 a P-073, divergências da seção 8, ADR 0035, PEND-040 do limite de taxa, matriz) e `docs/11-design`: texto proposto no relatório, sem edição.

## 13. Evidências

| Conferência | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` (com as variáveis falsas da CI) | limpos |
| `npm test` | 56 arquivos, 858 testes, 0 falhas, com a spec 0009 integrada (101 da base de conhecimento, em 3 arquivos) |
| `npm run test:cobertura` | 100% de linhas, ramos, funções e instruções nos domínios incluídos, inclusive `conhecimento` |
| `npm run db:ensaio` | 36 migrações, 1449 verificações, 0 falhas (139 de `conhecimento.sql`, 191 de `problemas-e-mudancas.sql`) |
| `npm run db:ensaio:regressao` | as doze provas passam (a Prova 12 espera exatamente KB07a, KB07d, R005b, S005a, S005b, w005a e w005d) |
| `npm run scan` | segredos, SQL concatenado e linguagem limpos; travessão: nenhum |

## 14. Questões em aberto

1. Aceitar as quinze decisões da seção 8 (P-070, com P-071 para a TELA-127 e P-073 para o slug estável)?
2. Aceitar que tornar público e publicar o erro conhecido fiquem com o coordenador (P-072)?
3. Aceitar a ADR 0035 (gravação da base só por funções definer, sem insert nem update da sessão)?
4. RN-727 (desvio por artigo) entra na spec das telas do portal?
5. Limite de taxa para a busca e a leitura anônimas do portal (PEND-040 proposta): por IP, com `lib/dados/limite.ts`, na spec das telas do portal?
6. A anonimização (spec 0008) deve alcançar o texto dos artigos?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Fixture da spec 0009 com categoria.** `qa/banco/problemas-e-mudancas.sql` publicava o erro conhecido por update direto sem categoria; com a guarda da RN-720 (`privado.conferir_artigo`) o banco recusa até o dono. A fixture passa a criar a categoria "PM categoria" e a gravá-la na mesma atualização. Nenhuma verificação da 0009 mudou.
2. **Falso positivo do `scan-doc-sync.sh`.** O scanner acusa "migração destrutiva" pelo `delete from` dentro das funções (troca dos portais de um artigo e de uma categoria). Nenhuma tabela, coluna ou linha existente é apagada pela migração; registrado no CHANGELOG.
3. **Prova 12 sabota uma cláusula anterior.** A cláusula de visibilidade e portal da `artigos_select` já existia em `20261205120900`; por isso caem também as verificações do REV-005. O que esta spec restringe de novo (bastidores pelo grupo da categoria, leitura por coluna) é provado pelo ensaio (KB07, KB03) mas não tem prova de sabotagem própria.
4. **Fixtures longas.** O texto do teto da comparação e do corpo máximo vai nas fixtures como `{ "repetir": "...", "vezes": n }`: o arquivo inteiro passa ao `psql -v` e um argumento passa de 128 KB.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-K06, RF-K09, RF-K15 | RF-017 | parcial (servidor; tela pendente) | Leitura do artigo pelo endereço do portal, categorias do portal e busca. A página e a navegação esperam o design. |
| RF-K10, RF-K11 | RF-114 | parcial | Gerar o rascunho de erro conhecido a partir do PRB e publicar com as guardas da RN-725; a transição do PRB continua com o coordenador (divergência 4, como na spec 0009). |
| RF-K01, RF-K02, RF-K19 | RF-280 | parcial (servidor; tela pendente) | Criar e editar com trava, próxima versão e HTML seguro. Imagens no corpo esperam os anexos (fora de escopo). |
| RF-K03, RF-K04 | RF-281 | parcial (servidor; tela pendente) | Publicar, arquivar terminal e duplicar como rascunho. |
| RF-K08, RF-K09 | RF-282 | parcial (servidor; tela pendente) | Árvore de dois níveis, ordem, ícone, portais e grupo dono (divergências 8 a 10). |
| RF-K05, RF-K06 | RF-283 | parcial (servidor; tela pendente) | Três visibilidades conferidas na RLS, confirmação do público na trilha (divergências 1, 5 e 6). |
| RF-K10, RF-K11 | RF-284 | parcial (servidor; tela pendente) | Campos, PRB obrigatório e não cancelado, um publicado por PRB, aviso ao autor no fechamento (divergências 2 a 4). O selo na lista e no INC espera a tela. |
| RF-K15, RF-K16 | RF-285 | parcial (servidor; tela pendente) | Busca e sugestão sob a RLS, erro conhecido do mesmo serviço primeiro. A espera de 400 ms e o painel do INC são da tela. |
| RF-K12, RF-K13 | RF-286 | parcial (servidor; tela pendente) | Vínculo com "usado na resolução", contagem só para quem atende, link em nota pública recusado quando o solicitante ou o beneficiário não abriria. |
| RF-K07 | RF-287 | parcial (servidor; tela pendente) | Versões imutáveis, comparação linha a linha e restauração como versão nova. |

## Emenda: teto das tabelas do Markdown (PEND-450 e PEND-508)

Emenda de 2026-12-22 (R0260-01). Uma tabela vale como tabela com até **20 colunas** (`MAXIMO_DE_COLUNAS`) e enquanto couber em **5.000 células no documento** (`MAXIMO_DE_CELULAS`, contando o cabeçalho). Acima disso, as linhas dela saem como bloco de texto escapado, como foram escritas: nada some e a saída segue o tamanho da entrada. Vale para todos os usos de `renderizarMarkdown` (página do artigo, prévia, versões e portal). Testes em `tests/unit/conhecimento-markdown-desempenho.test.ts`.
