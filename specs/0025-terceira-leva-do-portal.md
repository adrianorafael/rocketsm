# Spec: Terceira leva do portal do solicitante

| | |
| --- | --- |
| **Spec** | `0025-terceira-leva-do-portal` |
| **Status** | aprovada com condições no G1 (`docs/09-seguranca/revisao-spec-0025.md`); emendada na seção 15 para cumprir C1 a C7 antes do código |
| **Autor** | squad da Fase 5 (analista e arquiteto) |
| **Data** | 2026-12-19 |
| **Versão alvo** | a definir pelo orquestrador no merge (proposta: 0.22.0; as specs 0023 e 0024 podem tomar a versão antes) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

Identificadores: os requisitos desta spec são **RF-O** e os casos **CT-O** (a letra Q ficou com a spec 0023, que também usa P-349 a P-354, PEND-365 a PEND-372, as migrações 20261226100000 e 20261226100100, as Provas 101 a 106 e o ensaio `atendimento.sql` com o prefixo `c2400000`; atribuição do orquestrador em 2026-12-19). Aqui: premissas P-355 a P-361 e, da emenda do G1, P-375 a P-377; pendências PEND-373 a PEND-377 e, da emenda, PEND-390 a PEND-392; migrações 20261227100000 a 20261227100300; Provas 107 a 114 e, da emenda, 130 a 136 (115 a 129 são da 0023); ensaio `portal-solicitante.sql` com as verificações `POR` e as fixtures `c2500000`. A spec não toca em `app/(atendimento)/` nem nas páginas "em construção" da 0023. A versão alvo fica para a integração.

---

## 1. Objetivo

Terceira spec de telas do portal, no modelo das specs 0015 e 0018 e na moldura que elas montaram (`app/(publico)/portais/[portal]/layout.tsx`, `sessaoDoPortal`). Fecha a maior parte da PEND-129 e da PEND-194 no lado do solicitante:

1. **TELA-012** Busca no portal (serviços e artigos, ir direto pelo número).
2. **TELA-019** Relatar um problema (cria INC pelo portal, com artigos sugeridos e "Relatar de novo").
3. **TELA-020** e **TELA-021** Base de conhecimento do portal (lista e artigo), com o HTML só por `lib/dominio/conhecimento/markdown.ts`.
4. **TELA-037** Incidente na visão do solicitante, no lugar do aviso provisório de Minhas solicitações para números INC: conversa pública, prazo (RN-310, sem atraso), confirmar ou recusar a solução, cancelar e relatar de novo.
5. **TELA-038** Cancelar o pedido inteiro, diálogo sobre a TELA-018, com a prévia item a item, o resultado parcial e o erro.
6. O que falta dos padrões **TELA-030** (estados vazios), **TELA-035** (indicadores de carregamento) e **TELA-036** (faixa de modo demonstração) nas telas do portal.
7. Entradas na moldura: busca e "Conhecimento" no cabeçalho, "Relatar um problema" no início (desvio 2 da spec 0015).

Princípio, o mesmo das specs 0015 e 0018: **a tela é casca, a regra está no servidor**. Toda página começa por `sessaoDoPortal` (que chama `exigirSessao`); toda gravação passa por Server Action fina, caso de uso e `lib/dados`; o banco confere de novo tudo o que decide segurança, porque a Data API aceita chamada direta.

### Por que este recorte

As cinco telas dependem de leituras que a RLS de hoje não dá ao solicitante (seção 6.1): sem elas, a TELA-037 seria uma lista de notas sem autor e sem prazo, a TELA-038 não saberia dizer "Será cancelado" e a TELA-012 só acharia artigos. A spec inclui essas leituras (quatro migrações novas, só funções novas, compatíveis com a versão anterior, R10) e deixa de fora o que exige tabela nova ou decisão de produto (seção 3).

## 2. O que já existe e não se repete

- Moldura, sessão, CSP com nonce, foco no `h1`, esqueleto com atraso de 300 ms, `EstadoVazio`, `Faixa`, `Botao`, `Migalhas`, `EtiquetaEstado` (specs 0015 e 0018).
- Base de conhecimento (spec 0010): `public.ler_artigo_do_portal`, `public.buscar_artigos`, `public.sugerir_artigos`, `public.categorias_do_portal`, os casos de uso de `lib/casos-de-uso/conhecimento/leitura.ts` (que já devolvem `corpoHtml` e os campos do erro conhecido por `renderizarMarkdown`) e as Server Actions `lerArtigoDoPortal`, `buscarNoPortal`, `sugerirArtigos` e `categoriasDoPortal` de `app/_acoes/conhecimento.ts`.
- Ações do solicitante sobre o incidente (spec 0004): `public.responder_solucao_incidente` e `public.cancelar_meu_incidente` (as duas `security definer`, com a conferência do solicitante), `public.adicionar_nota` (nota pública pela RLS) e as Server Actions `responderSolucao`, `cancelarMeuIncidente` e `adicionarNota` de `app/_acoes/registros.ts`, todas com `exigirSessao`.
- Cancelamento do pedido (spec 0007): `public.cancelar_minha_requisicao` (cancela o que o solicitante ainda cancela sozinho por `privado.solicitante_cancela_item` e deixa "Pedido de cancelamento" como nota pública nos demais, numa transação) e a Server Action `cancelarRequisicao`.
- Leituras do portal em `lib/dados/portal.ts` (lista, detalhe da REQ filtrado por portal e pessoa, spec 0018, achado 8).
- O caminho de inserção do INC pelo portal na política `tarefas_insert` (REV-010) e o gatilho `privado.antes_inserir_tarefa` (número e prioridade pela matriz).

## 3. Fora de escopo (recortado, com pendência proposta)

- **Anexos no relato** (RF-018): esperam o antivírus (ADR 0022), como no catálogo. A área de anexos não aparece. Pendência existente (spec 0007).
- **Desvio por artigo** ("Isso resolveu meu problema", RN-727, RN-151): não há tabela que grave o desvio nem o painel que o leia (RN-745, fase 2 no painel). O botão não aparece; a sugestão aparece (PEND-373).
- **Avisos do portal e "Me avisar quando resolver"** (RF-016, RN-176): não há tabela de avisos (PEND-122 continua).
- **Avaliação do artigo** (RF-289): Fase 2.
- **Visitante sem sessão** (TELA-011, RF-003, RF-017 para o anônimo): o portal exige sessão (spec 0015, divergência 2). O artigo público continua só para quem entrou (desvio 1).
- **Palavras-chave e sinônimos do item** (RF-013): `itens_catalogo` não tem essas colunas. A busca de serviços procura em nome, descrição curta e descrição (desvio 2; PEND-375).
- **Restante da TELA-018** (andamento, conversa e prazo de cada RITM, "Cancelar item", "Pedir cancelamento", "Não fui atendido", nome da outra pessoa beneficiária): continua com a PEND-194 (atualizada pela PEND-376) e a PEND-195. A leitura da seção 6.1 foi desenhada para servir também ao RITM numa leva seguinte, sem mudar de forma.
- **Detalhe do RITM** (número RITM em Minhas solicitações): continua com o aviso provisório da spec 0015.
- **Sino, feed, menu do perfil com tema e "Sair"** no cabeçalho: as telas deles (TELA-023 a 026) não existem.
- **Limite de 30 submissões por minuto (RN-772) no carrinho e nas notas**: esta spec aplica o limite no relato (RF-O07), no banco. Levar o mesmo ao `submeter_carrinho` e às notas exige cópia de função ou caminho novo e fica pendente (PEND-374).
- **Itens e artigos em destaque no início** (RF-016, RF-019): sem marca de destaque no modelo.

## 4. Requisitos funcionais

**Fonte dos textos (R4).** Os ids de quadro citados vêm de `docs/11-design/telas-portal-acesso-e-sistema.md`. O protótipo HTML só tem, destas telas, a TELA-018 e a TELA-038: os textos entre aspas da TELA-038 vêm dele; a pergunta da urgência vem da RN-301. Os textos entre aspas das TELA-012, 019, 020, 021 e 037 (e a confirmação do relato) são PROPOSTOS aqui, no tom do protótipo, e não foram conferidos no Figma: **texto proposto, quadro a verificar** pela Designer antes da implementação (desvio 7). Onde há id de quadro ao lado de um texto dessas telas, o id indica o estado desenhado, não a fonte do texto.

### Moldura e entradas

- **RF-O01** Cabeçalho do portal (`components/portal/cabecalho-portal.tsx`): a área `busca-area` passa a ter o campo "Buscar no portal" (formulário GET para `portal.buscar`, campo `termo`, `type=search`, rótulo visível só ao leitor de tela, botão com o ícone e o nome "Buscar"); abaixo de 768 px o campo vai para a gaveta do menu. A navegação ganha "Conhecimento" (`portal.artigos`, `aria-current` em `/artigos` e `/artigos/...`). A tecla `/` fora de campo de texto leva o foco para a busca (TELA-010), por um Client Component pequeno, sem script inline.
- **RF-O02** Início do portal: volta a ação rápida "Relatar um problema" (`portal.relatar-problema`) ao lado de "Pedir um serviço", e o vazio da categoria passa a apontar para ela (desvio 15 da spec 0015).
- **RF-O03** TELA-036: com algum lote de demonstração `ativo`, toda página do portal mostra, acima do cabeçalho, a faixa fixa "Instalação com dados de demonstração", que não fecha e não cobre o foco (a faixa empurra o conteúdo; não é `position: fixed` sobre ele). A informação vem de `public.modo_demonstracao_ativo()` (seção 6.1), lida uma vez por requisição em `sessaoDoPortal`. Registro de demonstração (`tarefas.lote_demo_id` não nulo, coluna já legível) mostra o selo "Demonstração" na lista e no detalhe.

### TELA-012 Busca

- **RF-O04** `/portais/[portal]/buscar?termo=...`: título "Resultados para "<termo>"" com o total abaixo ("12 resultados"), o termo no campo, abas "Tudo", "Serviços" e "Artigos" (links com `aria-current`, não `role=tab`: cada aba é uma URL, `&tipo=servicos` ou `&tipo=artigos`), cada resultado com o tipo em texto ("Serviço" ou "Artigo"), o nome como link (serviço vai a `portal.item`, artigo a `portal.artigo`) e a descrição curta ou o resumo. "Tudo" mostra até 10 por grupo com "Ver todos os serviços" e "Ver todos os artigos"; cada aba pagina de 10 em 10. O total é anunciado numa região `aria-live=polite` sempre montada. Termo com menos de 2 ou mais de 200 caracteres mostra a orientação no campo, sem consulta (RN-760).
- **RF-O05** Ir direto pelo número (RN-763): termo no formato de número legível (`REQ`, `RITM` ou `INC`, com ou sem zeros à esquerda, sem diferenciar maiúsculas) redireciona para `portal.solicitacao` quando a leitura devolve o registro como da pessoa (REQ deste portal de que é solicitante, INC de que é solicitante, RITM de que é solicitante ou beneficiária, a mesma regra em M1). O destino é SÓ `rota('portal.solicitacao', { portal, numero: registro.numero })`, com o número devolvido pelo banco, nunca o termo digitado (G0025-13). Fora disso, a busca segue como texto e não revela a existência (RN-762). A normalização do número mora só no SQL (uma porta, sem fixture de paridade).
- **RF-O06** Estados: carregando (`loading.tsx` com o título fixo "Buscando..." dentro do `Esqueleto` e cartões de esqueleto; o `loading.js` não recebe parâmetros, `node_modules/next/dist/docs/app/api-reference/file-conventions/loading.md`, por isso o termo não aparece no carregamento, G0025-07; quadros 38:1940 e 38:2006), vazio ("Nenhum resultado para "<termo>"", "Confira a grafia ou use outra palavra." e o botão "Relatar um problema", quadro 38:2080) e erro ("Não foi possível buscar agora" com "Tentar de novo", que refaz a mesma URL, quadro 38:2212).

### TELA-019 Relatar um problema

- **RF-O07** `/portais/[portal]/relatar-problema`: título "Relatar um problema", campos "O que está acontecendo?" (título, obrigatório, 5 a 200 caracteres), "Descreva o problema" (obrigatório, 10 a 5.000 caracteres na tela; o banco aceita 20.000), "Serviço afetado" (opcional, seleção dos serviços ativos por nome, com "Não sei ou não está na lista") e a pergunta da urgência da RN-301, "Isso impede seu trabalho agora?", em grupo de opções (`fieldset` com `legend`): "Sim, estou parado" (`alta`), "Consigo trabalhar com dificuldade" (`media`), "Não atrapalha agora" (`baixa`), obrigatória e sem resposta marcada de início (RN-301; a heurística H2 cita "Quanto isso atrapalha o seu trabalho", e o texto do quadro 44:5514 fica a verificar). Botões "Enviar" e "Cancelar" (volta ao início do portal). O envio chama a Server Action `relatarProblema`, que recebe o slug do portal (nunca o id), resolve o portal por `lerMoldura` sob a RLS e chama `public.relatar_problema` (seção 6.1). O banco aplica o limite de 30 submissões por minuto por pessoa (RN-772, `54000`), que a tela mostra em faixa: "Muitas solicitações em pouco tempo. Aguarde um minuto." sem perder o que foi digitado (`onSubmit` com `startTransition`, armadilha do React 19).
- **RF-O08** Sugestões (RF-285, RN-726): a partir de 3 caracteres do título e depois de 400 ms sem digitar, a tela chama `sugerirArtigos` com o portal e o serviço escolhido e mostra até 5 artigos (título e resumo, link que abre o artigo na mesma aba e volta ao relato pelo histórico, com os campos preservados no `sessionStorage` da página sob a chave `feedsm-relato:<id da pessoa>`, nunca em cookie nem URL; ao carregar, a página descarta toda chave `feedsm-relato:` que não é da pessoa da sessão, G0025-12). Em 1280 a lista fica na coluna da direita; abaixo de 768 px, logo abaixo do título. A lista é região `aria-live=polite` com o resumo "3 artigos podem ajudar" e nunca recebe o foco sozinha. Limite próprio por pessoa (decisão 6): `sugerirArtigos` reserva vaga por `lib/dados/limite.ts` com a regra nova `{ prefixo: 'sugestao', maximo: 60, janelaSegundos: 60 }` e a chave `sugestao:<id da pessoa>` (nunca pelo IP), ANTES de chamar `sugerir_artigos`. Falha fechada só para a sugestão: sem vaga (log `conhecimento.sugestao_limitada`) ou com o limitador fora (log `conhecimento.sugestao_sem_limite`), a ação devolve lista vazia sem consultar o banco, a região some e o formulário segue sem aviso. Falha da sugestão nunca bloqueia o relato.
- **RF-O09** Erro de validação (quadro 44:5769): faixa de resumo com a lista dos campos e o foco nela, e a mensagem em cada campo por `aria-describedby`. As mensagens do domínio vêm do esquema Zod do caso de uso, num módulo sem Zod para a parte que o cliente importa (armadilha do Zod 4 e da CSP).
- **RF-O10** Confirmação: estado da própria página (como a TELA-016 no carrinho), com o título "Recebemos o seu relato", o número do INC, "Primeira resposta prevista para <data e hora>" quando o banco devolve o prazo de resposta (no fuso da RF-O22), e os botões "Acompanhar" (`portal.solicitacao` com o número) e "Voltar ao início". O foco vai ao título.
- **RF-O11** "Relatar de novo" (RN-171): a TELA-037 de um INC `fechado` leva a `/relatar-problema?de=<numero>`; a página lê o INC pela leitura da RF-O16 e, se for da pessoa e estiver `fechado`, preenche o título com "Retorno de <numero>: <título>" (cortado em 200) e a descrição vazia, e envia `p_relacionado_numero`. O banco confere de novo e cria o vínculo `relacionado`. Número que não serve é ignorado sem mensagem (o formulário abre vazio).

### TELA-020 e TELA-021 Base de conhecimento

- **RF-O12** `/portais/[portal]/artigos`: título "Base de conhecimento" com o total ("48 artigos"), campo de busca própria (GET, `termo`), filtro "Assunto" por `Selecao` (o componente local de `components/administracao/filtros-de-usuarios.tsx` sobe para `components/ui/selecao.tsx` sem mudar o comportamento, como o `Dialogo`; G0025-10) (categorias de `categorias_do_portal`, com "Todos os assuntos"), e a lista com título (link), resumo, assunto, "Atualizado em <data>" e "<n> min de leitura", da leitura `public.listar_artigos_do_portal` (seção 6.1), 20 por página. Paginação numerada em 1280 e "Carregar mais" abaixo de 768 px (o mesmo componente decide pela largura em CSS; sem script, os dois são links com `pagina`). Estados: carregando, sem resultados ("Nenhum artigo encontrado" com "Relatar um problema") e erro.
- **RF-O13** `/portais/[portal]/artigos/[artigo]` (slug): coluna de leitura de 720 px, `h1` com o título, "Atualizado em <data>" e "<n> min de leitura" no topo, o corpo em HTML que vem SÓ de `corpoHtml` (e `sintomasHtml`, `causaHtml`, `contornoHtml` no erro conhecido, nas seções "Sintomas", "Causa" e "Como contornar"), injetado por um único componente `ConteudoDoArtigo` que recebe o tipo `ConteudoEmHtml` do caso de uso. O HTML é um tipo marcado (`HtmlSeguro = string & { readonly [marca]: true }`, com o símbolo da marca não exportado) que só `renderizarMarkdown` cria; o CT-O07 recusa pela fonte qualquer outra criação (G0025-13). Nenhuma página nem componente recebe `corpo` cru. Coluna lateral com "Não resolveu?" e o botão "Relatar um problema", e "Na mesma categoria" com até 5 artigos (`buscar_artigos` pela categoria, sem o próprio). Artigo arquivado mostra "Este artigo foi arquivado" (RN-729) com o link para a base; interno, rascunho, de outro portal ou inexistente: a página de não encontrado do portal (sob o `loading.tsx` do portal, com status 200 e `noindex`, desvio 5 da spec 0015).
- **RF-O14** Imagem do artigo e CSP: a CSP do portal só aceita imagem do próprio site e do Supabase (`img-src` em `lib/seguranca/csp.ts`). O renderizador ganha a opção `imagensExternas: 'link'`, usada pelas páginas do portal: imagem `https` de outro domínio sai como link de texto "Imagem: <alt>" (com `rel="noopener noreferrer nofollow"`), sem `<img>`, para a página não gerar violação de CSP. Caminho interno e o host do Supabase continuam `<img>`. O host do Supabase vem da mesma configuração que monta a CSP e entra como parâmetro do renderizador (`origemDeImagens`; o domínio é puro e não lê `lib/env.ts`). Interno é o que, resolvido por `new URL(url, base)` contra uma origem fixa, tem a origem da base; URL com `\`, `%5C` (sem diferenciar maiúsculas) ou caractere de controle é recusada (vira texto) em imagem e em link, no portal e na tela do atendente (G0025-05, decisão do orquestrador: corrige nesta leva). Fora da opção `imagensExternas`, a TELA-128 continua como está.

### TELA-037 Incidente na visão do solicitante

- **RF-O15** `/portais/[portal]/minhas-solicitacoes/[numero]` com número INC: migalhas, "<número>" e o estado em etiqueta, o título, a descrição, a conversa com o atendimento (só notas públicas, da mais antiga à mais nova, com autor e horário: "você", o nome de exibição de quem atende com "Atendimento", "Outra pessoa" sem nome, ou "Sistema"), o andamento público (até 20 eventos `publica`) e, ao lado (abaixo em 360), o resumo: "Aberto em", "Serviço", "Com a equipe <grupo>" e "Responsável: <nome>" quando houver, e o prazo (RF-O17). INC de que a pessoa não é solicitante, de outra pessoa ou inexistente: a página de não encontrado do portal, pela mesma resposta (RN-006). O INC abre em qualquer portal que a pessoa alcança, como na lista (P-246 vale só para a REQ); a migalha é a do portal aberto.
- **RF-O16** A página lê por `public.ler_incidente_do_solicitante(p_numero)` (seção 6.1), por um caso de uso que devolve `null` para qualquer recusa; nenhuma outra leitura do INC (nem a Data API sobre `tarefas`) alimenta a tela.
- **RF-O17** Prazo (RF-228, RN-309, RN-310; divergência 7): só o relógio de nível `pedido` do INC, em texto antes da data, pela RN-310 (decisão 8): em curso e com a previsão no futuro, "Previsão de atendimento: <data e hora>."; pausado por `aguardando_usuario`, "Pausado: aguardando sua resposta"; pausado por outro motivo, "Pausado"; nada quando não há relógio, o INC terminou ou a previsão já passou. O solicitante nunca vê violação, "Atrasado", data vencida, percentual, meta, nome da definição nem relógio de tarefa. A frase sai de uma função pura `textoDoPrazo` em `lib/dominio/portal/apresentacao.ts`.
- **RF-O18** Mensagem do solicitante: caixa "Mensagem" com "Enviar mensagem" enquanto o INC não está `fechado` nem `cancelado`, pela Server Action nova `enviarMensagemDoPortal` (seção 7), que chama o mesmo caso de uso de `adicionarNota` com `privada` sempre falso no servidor (o campo não vem do formulário); `adicionarNota` não muda (G0025-10). "Ctrl + Enter envia". Depois do envio, `router.refresh()` e o foco volta à caixa vazia com o aviso "Mensagem enviada." numa região viva.
- **RF-O19** Estado `resolvido` (quadro 122:13674): o cartão "O seu problema foi resolvido?" com a solução registrada (`notas_resolucao`, texto simples escapado, e o rótulo do código) e o prazo para responder ("Se não responder até <data>, o registro fecha sozinho."), botões "Sim, resolveu" (fecha) e "Não, continua", que abre o campo de comentário obrigatório (1 a 2.000 caracteres na tela) e reabre (RF-086), pela Server Action `responderSolucao` com a `versao` lida. Reaberto (`reaberturas > 0` e estado de atendimento, quadro 122:13940): a faixa "Você informou que o problema continua. A equipe voltou a atender.". Versão desatualizada (`40001`): "Este registro mudou enquanto você respondia. Confira e tente de novo." e `router.refresh()`.
- **RF-O20** Estado `fechado` (quadro 122:14106): "Este registro foi encerrado e não pode ser reaberto. Se o problema voltou, relate de novo." com o botão "Relatar de novo" (RF-O11). `cancelado`: só leitura, com o motivo.
- **RF-O21** Cancelar (RF-093, RN-161, P-052, quadros 122:14230 e 122:14404): em `novo`, `em_atendimento` ou `em_espera`, o cartão lateral oferece "Não preciso mais de ajuda", que abre o diálogo "Cancelar o <número>?" com o texto do que acontece ("A equipe para de atender e o registro fica como cancelado."), o campo opcional "Quer contar o motivo?" (até 1.000 caracteres), "Voltar" como padrão e "Cancelar registro". A Server Action `cancelarMeuIncidente` passa a escolher o motivo NO SERVIDOR (o motivo ativo de `incidente` com uso `solicitante`, sem texto obrigatório, de menor `ordem`); o formulário não manda motivo. Abaixo de 768 px o diálogo ocupa a tela (folha), como o quadro.
- **RF-O22** Datas da TELA-037, da TELA-038 e da confirmação do relato no fuso da pessoa (RN-310): `perfis.fuso` da própria pessoa (legível pela Data API) e, se nulo, o `fuso` que as leituras novas devolvem (o da instalação). Fecha a PEND-196 para estas telas; a TELA-018 passa a usar o mesmo.

### TELA-038 Cancelar pedido inteiro

- **RF-O23** Na TELA-018, o cartão "Resumo do pedido" ganha "Cancelar pedido" quando a REQ está `aberta` e a pessoa é a solicitante (a beneficiária que abre o pedido não vê o botão). O botão abre o diálogo (1280) ou a folha (360) "Cancelar o pedido <número>?", com o texto do quadro 122:14439 e a lista de cada item não terminal com o que vai acontecer: "Será cancelado" ou "Em atendimento: só o time pode cancelar", lida na abertura por `public.previa_do_cancelamento_do_pedido` (seção 6.1). O motivo é uma `Selecao` dos motivos ativos de `requisicao` com uso `solicitante` ou `ambos` (Data API, `motivos_cancelamento`) e o campo "Detalhe" (obrigatório quando o motivo exige texto, até 1.000 caracteres); "O motivo vai para cada item cancelado e para o time." Botões "Voltar" (padrão) e "Cancelar pedido" (perigo).
- **RF-O24** Resultado: a Server Action `cancelarRequisicao` devolve os números cancelados e os com pedido registrado; a página fecha o diálogo, faz `router.refresh()` e mostra a faixa no topo com o texto de `textoDoCancelamento(cancelados, pedidos)`: "3 itens cancelados." quando todos; "3 itens cancelados. Os itens RITM0001311 e RITM0001314 já estão em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado neles." no parcial (quadro 122:14715); "Nenhum item pôde ser cancelado agora. Seu pedido de cancelamento foi registrado em <n> itens." quando nenhum. O resultado é o que o banco fez, não a prévia: a faixa vale mesmo que algo tenha mudado entre a abertura e o envio.
- **RF-O25** Erro (quadro 122:14904): falha de dependência mostra dentro do diálogo "Não foi possível cancelar agora. Nada foi alterado. Tente de novo em alguns minutos.", o diálogo continua aberto com o motivo escolhido e o foco vai à faixa. REQ já encerrada (`23514`): "Este pedido já foi encerrado." e `router.refresh()`.

### Padrões (TELA-030 e TELA-035)

- **RF-O26** Cada tela nova usa o `EstadoVazio` nos quatro casos da TELA-030 que lhe cabem (primeiro uso, busca sem resultado, falha ao carregar e conteúdo restrito) no lugar exato do conteúdo; nenhuma tela nova mostra página em branco.
- **RF-O27** TELA-035: esqueleto no formato do conteúdo (lista, cartões, texto do artigo) só depois de 300 ms e com `aria-busy`; ação em andamento no botão ("Enviando...", "Cancelando...") com `aria-disabled` e o rótulo trocado; com movimento reduzido, troca de opacidade. Página com título fixo coloca o título dentro do `Esqueleto` (prop `cabecalho`), pela armadilha do foco no `h1`.

## 5. Requisitos não funcionais

- Os mesmos da 0015 e da 0018: CSP com nonce que bloqueia, nada de atributo `style`, `next/image`, `next/font` nem script inline; 360 px sem rolagem lateral; alvos de 44 px; `prefers-reduced-motion`; claro e escuro; axe sem violação.
- Diálogos com `<dialog>` nativo (o `Dialogo` de `components/administracao/dialogo.tsx` sobe para `components/ui/` sem mudar o comportamento), FORA do formulário da tela (armadilha do `<form>` aninhado), com foco inicial em "Voltar" e devolução do foco ao botão que abriu.
- Client Component nunca importa valor de módulo com Zod (armadilha da CSP).
- Teto das listas: busca e base com `limite` até 50 e `deslocamento` até 1.000 no banco; a tela pede 10 ou 20.

## 6. Modelo de dados

### 6.1 O que falta no servidor (conferido no código e nas migrações em 2026-12-19)

| Falta | Evidência | Proposta |
| --- | --- | --- |
| Criar o INC pelo portal | A política `tarefas_insert` aceita o INC do portal, mas o gatilho `trg_tarefas_extensao` é `deferrable initially deferred` e exige a linha de `incidentes` na mesma transação: duas chamadas da Data API são duas transações. `registrar_incidente` grava `canal_abertura = 'agente'` e a ação exige papel de atendente | `public.relatar_problema` (migração M3) |
| Grupo do INC do portal | RF-014 diz "atribuído ao grupo padrão do serviço"; a política exige `grupo_atribuido_id is null` no portal e nenhum gatilho preenche o grupo (`grupo_suporte_id` do serviço e `instalacao.grupo_padrao_atendimento_id` não são lidos por função nenhuma) | M3 preenche pelo serviço e, sem ele, pelo grupo padrão da instalação (P-355; decisão 2: a `security definer` grava, a política não muda) |
| Limite RN-772 | Nenhuma regra `submissao` em `LIMITES` nem no SQL; `reservar_tentativa_de_limite` é revogada da sessão | M3 chama o limite dentro da função `definer` |
| Vínculo "Relatar de novo" | `vinculos_insert` exige `pode_atender_tarefa(origem_id)`: o solicitante não cria vínculo | M3 cria o `relacionado` depois de conferir que o INC antigo é da pessoa e está `fechado` |
| Prazo do INC para o solicitante (RF-228) | `relogios_sla_select` é só `pode_ler_interno` | `public.ler_incidente_do_solicitante` (M4) devolve a situação e a previsão do relógio de nível `pedido` |
| Nome de quem escreve e de quem atende | `perfis_select` deixa ler só o próprio perfil (e atendentes, administrador e auditor) | M4 devolve só `nome_exibicao` (ou `nome`) dos autores das notas públicas e do responsável, nunca e-mail, telefone ou id de outra pessoa; quem escreve sem papel de atendimento sai como "participante", sem nome (decisão 3) |
| Prévia "Será cancelado" | `privado.solicitante_cancela_item` é revogada da sessão, e a SCTASK que a decide é invisível ao solicitante pela RLS | `public.previa_do_cancelamento_do_pedido` (M4), com a MESMA função que `cancelar_minha_requisicao` usa |
| Busca de serviços | `itens_catalogo` não tem `tsvector`, palavras-chave nem sinônimos; não há RPC de busca de itens | `public.buscar_no_portal` (M1), `security invoker` |
| Lista da base sem critério, total e tempo de leitura | `buscar_artigos` recusa (`22023`) sem termo e sem categoria e não devolve total, assunto nem tempo de leitura | `public.listar_artigos_do_portal` (M2), `security invoker`; `buscar_artigos` fica como está (R10) |
| Faixa de demonstração | `lotes_demo` não tem grant nem política para a sessão | `public.modo_demonstracao_ativo()` (M4) |
| Fuso para o solicitante | `perfis.fuso` é legível (grant de tabela), mas pode ser nulo; `instalacao.fuso` não está no grant | As leituras de M4 devolvem `fuso` (o da pessoa ou o da instalação) |

Nenhuma tabela nova, nenhuma coluna nova, nenhuma política nova. As quatro migrações só criam funções (R10: o código da 0.21.3 não as chama e continua funcionando). Carimbos e nomes, em `supabase/migrations/<AAAAMMDDHHMMSS>_<verbo>_<objeto>.sql` (criadas por `npx supabase migration new` e renomeadas para o carimbo atribuído):

- **M1** `20261227100000_cria_busca_do_portal.sql`
- **M2** `20261227100100_cria_lista_de_artigos_do_portal.sql`
- **M3** `20261227100200_cria_relato_de_problema_pelo_portal.sql`
- **M4** `20261227100300_cria_leituras_do_solicitante.sql`

### 6.2 Funções novas

Todas com `set search_path = ''`, `revoke execute ... from public, anon` e `grant execute ... to authenticated`; nenhuma executável por `anon` (o visitante está fora). Nenhuma recria função existente, em particular nenhuma que uma prova sabota ou remove (armadilha das migrações novas). Nenhuma função nova em `privado` com grant à sessão (a PRV12d e a PRV12e não mudam); se a implementação precisar de auxiliar em `privado`, ele nasce revogado de `public, anon, authenticated, service_role`.

**M1 `public.buscar_no_portal(p_portal_id bigint, p_termo text, p_tipo text default null, p_limite integer default 10, p_deslocamento integer default 0) returns jsonb`**, `stable`, `security invoker` (a RLS da pessoa decide itens e artigos, RN-057, RN-760, RN-762).

- Termo por `privado.termo_de_busca(p_termo, 2)` e `privado.consulta_de_prefixo` (as da spec 0010); termo inválido, `p_tipo` fora de `servicos`, `artigos` ou nulo, limite fora de 1 a 50, deslocamento fora de 0 a 1.000, `p_portal_id` nulo ou portal que `privado.alcanca_portal` recusa: `22023` (G0025-08). Chamada pela página da busca, pelo caso de uso novo `buscarNoPortalCompleto` (`lib/casos-de-uso/portal/busca.ts`); a Server Action `buscarNoPortal`, que só busca artigos por `buscar_artigos`, não muda (G0025-10).
- Serviços: `itens_catalogo` ligados ao portal por `itens_catalogo_portais`, com `to_tsvector('public.feedsm_portugues', ...)` calculado na consulta sobre nome (peso A), descrição curta (B) e descrição (C). Sem coluna nova nem índice: o catálogo de um portal é pequeno (premissa; índice fica pendente se a medição pedir).
- Artigos: os mesmos critérios de `buscar_artigos` com o portal (publicado, `portal` ou `publico`, ligado ao portal).
- Número (RN-763): se o termo casa com `^(req|ritm|inc)\s*0*[0-9]{1,10}$` (sem diferenciar maiúsculas), monta o número no formato de `privado.gerar_numero` (a verificar a largura do zero à esquerda na implementação) e devolve `registro` só quando `tarefas` (sob a RLS) traz a linha e a pessoa é a solicitante (REQ com `portal_id = p_portal_id`, INC, RITM) ou a beneficiária (RITM, por `itens_requisicao`); senão `registro` nulo. A largura do número é a de `privado.gerar_numero` (no mínimo sete dígitos, conferido no G1).
- Forma, lida por `z.strictObject` em `lib/dados/portal.ts`: `{ "servicos": [{ "id", "nome", "descricao_curta" }], "artigos": [{ "numero", "slug", "titulo", "resumo" }], "total_servicos", "total_artigos", "registro": { "numero" } | null }`. Com `p_tipo`, o outro grupo vem vazio e o total dele 0. Os totais contam só o que a RLS mostra.

**M2 `public.listar_artigos_do_portal(p_portal_id bigint, p_termo text default null, p_categoria_id bigint default null, p_limite integer default 20, p_deslocamento integer default 0) returns jsonb`**, `stable`, `security invoker`.

- Sem termo e sem categoria, lista todos os publicados legíveis do portal por `revisado_em` desc; com termo, por relevância; categoria inclui as filhas, como `buscar_artigos`. `p_portal_id` nulo ou fora do alcance, termo inválido, limite ou deslocamento fora da faixa: `22023` (G0025-08; com o portal nulo, a lógica de `buscar_artigos` listaria sem filtro de portal, e o atendente veria o interno).
- Forma (`z.strictObject`): `{ "artigos": [{ "numero", "slug", "titulo", "resumo", "erro_conhecido", "categoria_id", "categoria", "revisado_em", "minutos_de_leitura" }], "total" }`, com `minutos_de_leitura = greatest(1, ceil(palavras do corpo / 200))` calculado no banco (o corpo não sai). Nunca artigo interno, nunca de outro portal.

**M3 `public.relatar_problema(p_portal_id bigint, p_titulo text, p_descricao text, p_urgencia text, p_servico_id bigint default null, p_relacionado_numero text default null, p_id_correlacao uuid default null) returns jsonb`**, `volatile`, `security definer` (precisa preencher o grupo, criar o vínculo e chamar o limite; por isso confere aqui tudo o que a política `tarefas_insert` conferiria).

Ordem, numa transação (a de quem chama):

1. `auth.uid()` nulo, `not privado.usuario_ativo()` ou `not privado.mfa_satisfeito()`: `42501`.
2. Limite RN-772 como PRIMEIRA trava: `privado.reservar_tentativa_de_limite('submissao:' || auth.uid(), 60, 30, false)`; sem vaga, `54000` ("muitas submissões"). A reserva só fica se a transação confirmar: relato recusado adiante não gasta a vaga (o `raise` desfaz o insert do limite). A função do limite recusa fora de READ COMMITTED (`25000`) e põe `lock_timeout` de 2 s na transação. A chave é por pessoa, tomada antes de qualquer trava de linha: não abre ciclo com as travas existentes; a verificação com duas conexões está na seção 15 (G0025-11).
3. Portal: ativo e `privado.alcanca_portal(p_portal_id)` e, com `privado.perfil_demo_isolado()`, do lote (`lote_demo_id is not null`, a regra `lote` de `portais_demo_isolado`); senão `P0002` (a mesma resposta do inexistente; G0025-01).
4. Entradas: título aparado com 1 a 200 caracteres, descrição aparada com 1 a 20.000, `p_urgencia` em `alta`, `media`, `baixa`; senão `22023`. Serviço, se informado: existe, `ativo` e, com `privado.perfil_demo_isolado()`, `dono_id is null or privado.perfil_do_lote(dono_id)` (a regra `dono_opcional` de `servicos_demo_isolado`); senão `22023` (G0025-01).
5. Relacionado, se informado: `tarefas` com esse número, `tipo = 'incidente'`, `solicitante_id = auth.uid()`, `privado.pode_ver_tarefa` e, como nas RPCs irmãs (`cancelar_meu_item`, `cancelar_minha_requisicao`), nunca `privado.perfil_demo_isolado() and not privado.tarefa_do_lote(id)`; senão `P0002`; estado diferente de `fechado`: `23514` (G0025-01).
6. Grupo: `servicos.grupo_suporte_id` do serviço quando o grupo é elegível; senão `instalacao.grupo_padrao_atendimento_id` quando elegível; senão nulo (fica para a triagem). Elegível (G0025-01, G0025-02): `g.ativo and g.finalidade = 'atendimento' and privado.nivel_grupo_tipo(g.id, 'incidente') >= 2 and g.lote_demo_id is not distinct from privado.meu_lote_demo()`: o nível vale `atender_atribuidos` sem linha em `acessos_grupo_tipo` e conta `ler_todos` (3); o lote do grupo é o lote que o INC vai ter (o do perfil isolado, ou nenhum), então o INC do lote nunca cai num grupo real e o INC real nunca cai num grupo do lote. Grupo que não atende incidente nunca recebe o INC. Decisão 2: a política `tarefas_insert` exige `grupo_atribuido_id is null` no INC do portal pela sessão, então quem grava o grupo é esta função `security definer`, nunca a sessão; a política não muda.
7. `insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id, grupo_atribuido_id, servico_id, canal_abertura, portal_id)` com `('incidente', 'novo', ..., null, p_urgencia, auth.uid(), auth.uid(), v_grupo, p_servico_id, 'portal', p_portal_id)`, sem `returning`; o id por `currval(pg_get_serial_sequence('public.tarefas', 'id'))`; `insert into public.incidentes (id)` na mesma transação; o lote de demonstração vem do gatilho existente (`privado.meu_lote_demo()`). `sensivel` falso, sem responsável, `impacto` nulo como no caminho do portal da `tarefas_insert` (REV-010; G0025-10), prioridade pela matriz no gatilho com o impacto `baixo` de reserva (RN-300, RN-301, RN-031).
8. Vínculo: `insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (novo, antigo, 'relacionado')`. Conferido em 20261205150000: `privado.conferir_vinculo` aceita `relacionado` com destino `fechado` e só recusa lote de demonstração diferente nas duas pontas (o INC novo herda o lote da pessoa, o antigo também); `criado_por` vem de `privado.ator_atual()` no gatilho `trg_vinculos_criador`; o evento do vínculo é `interna`.
9. Devolve `{ "id", "numero", "estado", "versao", "primeira_resposta_em", "fuso" }`, com `primeira_resposta_em` do relógio de `metrica = 'resposta'` e nível `pedido` do INC novo (os relógios nascem no gatilho do insert; a verificar no ensaio que já existem no mesmo comando), ou nulo.

Erros na tela: `54000` faixa do limite; `55P03` (a trava do limite ocupada por mais de 2 s) e `25000` (fora de READ COMMITTED), faixa "Não foi possível enviar agora. Tente de novo em alguns segundos." com os campos preservados (G0025-11); `22023` mensagem genérica do formulário (o domínio já barrou antes); `P0002` sem relacionado, "Este portal não está disponível para você."; `P0002` ou `23514` com relacionado, nada é criado e a tela mostra "Não foi possível relacionar ao registro antigo. Envie sem ele ou volte ao registro." (a ação não reenvia sozinha sem o vínculo); outro erro: `falha_de_dependencia`.

**M4 `public.ler_incidente_do_solicitante(p_numero text) returns jsonb`**, `stable`, `security definer`.

- Devolve `null` (nunca erro, para não ser oráculo) quando: sem sessão, conta inativa ou sem MFA satisfeito; número inexistente; tipo diferente de `incidente`; `solicitante_id` diferente de `auth.uid()`; `not privado.pode_ver_tarefa(id)`; ou `privado.perfil_demo_isolado() and not privado.tarefa_do_lote(id)` (cada guarda numa linha própria, que as Provas 107, 131 e 134 tiram). Quem atende e lê o INC pela RLS, mas não é o solicitante, recebe `null` aqui (a tela é do solicitante).
- Forma (`z.strictObject` em `lib/dados/portal.ts`; chave nova exige a chave no esquema no mesmo commit, como em `contexto_de_problema`):
  `{ "id", "numero", "estado", "motivo_espera_do_solicitante": "aguardando_voce" | "outro" | null, "titulo", "descricao", "urgencia", "servico": nome | null, "criado_em", "resolvido_em", "fechado_em", "versao", "reaberturas", "demonstracao": boolean, "equipe": nome do grupo | null, "responsavel": nome | null, "resolucao": { "codigo": rótulo, "texto": notas_resolucao, "responder_ate": confirmacao_prazo_em } | null, "cancelamento": { "motivo": rótulo, "observacao" } | null, "prazo": { "situacao": "em_curso" | "pausado", "previsto_em": timestamptz | null, "aguardando_voce": boolean } | null, "notas": [{ "id", "autor": "voce" | "atendimento" | "participante" | "sistema", "nome": text | null, "criado_em", "editada": boolean, "corpo" }], "andamento": [{ "tipo", "texto", "criado_em" }], "acoes": { "pode_escrever", "pode_responder", "pode_cancelar", "pode_relatar_de_novo" }, "fuso" }`.
- Notas: só `notas_publicas` com `oculta_em` e `excluida_em` nulos, nunca `notas_privadas`; `autor = 'voce'` quando `autor_id = auth.uid()`; `atendimento` quando o autor tem na hora da leitura papel de quem atende (RN-506: `agente`, `coordenador` ou `gestor_de_mudancas`), com `nome_exibicao` (ou `nome`) do perfil SÓ quando ele atende ESTE INC (G0025-03, dentro da decisão 3): é o responsável atual, membro do grupo atribuído atual, ou já foi responsável (evento `atribuido` do INC com `dados.responsavel_para` igual ao autor); fora disso, `atendimento` sem nome; `participante`, SEM nome, para qualquer outra pessoa que escreveu sem papel de atendimento (participante, gestor, beneficiário de outro registro, membro do grupo sem papel); com `privado.perfil_demo_isolado()`, autor fora do lote sai sempre sem nome (G0025-01). O `responsavel` do resumo segue a mesma regra, e `equipe` sai nula para o perfil isolado quando o grupo não é do lote. A regra mora num auxiliar `privado.nome_de_quem_atende(p_pessoa uuid, p_tarefa_id bigint) returns text`, revogado da sessão, com a conferência do papel e a da relação cada uma numa linha própria (Provas 130 e 136); `sistema` sem nome para integração, e-mail sem pessoa e origem `sistema`. Até 200 notas, as mais recentes, em ordem cronológica.
- Andamento (decisão 5): até 20 `eventos_atividade` com `visibilidade = 'publica'`, mais recentes primeiro, com texto FIXO por tipo montado dentro da função, numa lista fechada; o `resumo` livre, `dados` e `ator_id` NUNCA saem (o gatilho de 20261205150000 grava rótulos internos no `resumo`, como "Estado alterado de ... para ..."). A função lê de `dados` só `para`, `motivo_espera` e `reabertura` para escolher o texto, sem devolvê-los. Lista fechada (texto proposto, quadro a verificar):

  | `tipo` devolvido | Evento | Texto |
  | --- | --- | --- |
  | `aberto` | `criado` | "Registro aberto." |
  | `reaberto` | `estado_alterado` com `dados.reabertura` verdadeiro | "Registro reaberto." |
  | `em_atendimento` | `estado_alterado` para `em_atendimento` | "A equipe está atendendo." |
  | `aguardando_voce` | `estado_alterado` para `em_espera` com `motivo_espera = 'aguardando_usuario'` | "Aguardando sua resposta." |
  | `em_espera` | `estado_alterado` para `em_espera` com outro motivo | "Atendimento em espera." |
  | `resolvido` | `estado_alterado` para `resolvido` | "Solução registrada. Confirme se resolveu." |
  | `fechado` | `estado_alterado` para `fechado` | "Registro encerrado." |
  | `cancelado` | `estado_alterado` para `cancelado` | "Registro cancelado." |
  | `mensagem` | `nota_publica` | "Nova mensagem na conversa." |

  Evento de tipo fora da lista (`anexo`, `aprovacao_*`, `sla_*`, `prioridade_alterada`, `atribuido`, que hoje já é sempre `interna`) ou `estado_alterado` para estado fora da lista não aparece. Tipo ou estado novo só entra pela lista, com texto próprio, na função e no esquema Zod (`tipo` é enum fechado) no mesmo commit.
- Prazo (decisão 8, RN-310, G0025-04): UM relógio, o mais recente (`iniciado_em` desc, `id` desc) de `definicoes_sla.nivel = 'pedido'` e `metrica = 'resolucao'` do INC com `concluido_em` nulo. Pausado é `pausado_desde is not null`, QUALQUER que seja o estado (o violado que pausa continua `violado`): `{ "situacao": "pausado", "previsto_em": null, "aguardando_voce": tarefas.motivo_espera = 'aguardando_usuario' }`. Não pausado e `estado = 'em_curso'` com `prazo_em > now()`: `{ "situacao": "em_curso", "previsto_em": prazo_em, "aguardando_voce": false }`. Não pausado e `violado`, ou `em_curso` com `prazo_em <= now()`: `null` (a função nunca devolve atraso nem data vencida). `cumprido`, `cancelado`, sem relógio ou INC terminal: `null`. Nunca meta, percentual, violação nem definição.
- `resolucao` só em `resolvido` e `fechado`; `cancelamento` só em `cancelado`. `acoes` repete as condições das RPCs de escrita (estado e solicitante), só para a tela decidir o que mostrar; as RPCs continuam decidindo.

**M4 `public.previa_do_cancelamento_do_pedido(p_requisicao_id bigint) returns jsonb`**, `stable`, `security definer`.

- As MESMAS guardas de `cancelar_minha_requisicao` (sessão, conta ativa, MFA, `tipo = 'requisicao'`, `solicitante_id = auth.uid()`, `pode_ver_tarefa`, lote), cada uma numa linha própria (a Prova 132 tira a da solicitante): falhando qualquer uma, `null`. REQ não `aberta`: `{ "aberta": false, "itens": [] }`.
- Forma: `{ "aberta": true, "itens": [{ "numero", "titulo", "para_voce": boolean, "sera_cancelado": boolean }] }`, cada RITM não terminal em ordem de id, com `sera_cancelado = privado.solicitante_cancela_item(id)`. Sem nome de outra pessoa beneficiária (PEND-195 continua; decisão 3).

**M4 `public.modo_demonstracao_ativo() returns boolean`**, `stable`, `security definer`: `auth.uid() is not null and privado.usuario_ativo() and exists (select 1 from public.lotes_demo where estado = 'ativo')` (G0025-10). Só o booleano.

### 6.3 Leituras pela Data API (sem migração)

| Leitura | Tabela e colunas | Política |
| --- | --- | --- |
| Serviços do relato | `servicos (id, nome)` com `ativo` | `servicos_select_logado` |
| Motivos do cancelamento | `motivos_cancelamento (id, rotulo, exige_texto, ordem)` com `tipo`, `uso in ('solicitante', 'ambos')` e `ativo` | `motivos_cancelamento_select_logado` |
| Fuso da pessoa | `perfis (fuso)` da própria pessoa | `perfis_select` |
| Selo de demonstração na lista | `tarefas (lote_demo_id)` | grant de coluna já existente |

### 6.4 Ensaio do banco e provas de regressão

Arquivo novo `qa/banco/portal-solicitante.sql` (prefixo das verificações `POR`; prefixo de UUID das fixtures `c2500000`), antes do `configuracao.sql`, que roda por último. Fixtures: INC em atendimento inserido `novo` e levado pela transição na mesma transação, com a extensão (`begin ... commit`); e-mail por `teste.em(...)`; `amr` com `password` marcado `scan-secrets:allow`; claims limpos antes das verificações "sem sessão". Cada verificação que confere "nenhuma linha fora do esperado" exige também que haja linha.

Provas novas em `qa/banco/provar-regressao.sh` (Provas 107 a 114; as 101 a 106 são da spec 0023), cada uma com a linha de forma fixa que a prova troca por `sed` (a implementação fixa e documenta a forma no `AGENTS.md`):

| Prova | Sabotagem | Verificações que precisam cair |
| --- | --- | --- |
| 107 | tira de `ler_incidente_do_solicitante` a conferência `solicitante_id = auth.uid()` | o atendente do grupo recebe `null` (outra pessoa continua barrada por `pode_ver_tarefa`, G0025-06) |
| 108 | tira de `relatar_problema` a conferência de `privado.alcanca_portal` | relato em portal fora do alcance é recusado (ataque num `do $x$ ... raise exception ... $x$`) |
| 109 | troca o limite de `relatar_problema` por nenhum | a 31ª submissão do minuto recebe `54000` (a 31ª num `do $x$ ... raise exception ... $x$`) |
| 110 | troca em `previa_do_cancelamento_do_pedido` a chamada de `privado.solicitante_cancela_item(...)` por `true` | a paridade prévia e efeito (abaixo) falha |
| 111 | tira de `ler_incidente_do_solicitante` o filtro de nota oculta e excluída | nota oculta nunca sai |
| 112 | tira a conferência do estado `fechado` do relacionado | "Relatar de novo" de INC aberto é recusado com `23514` (ataque num `do $x$ ... raise exception ... $x$`) |
| 113 | troca em `ler_incidente_do_solicitante` o texto fixo do andamento por `e.resumo` | o `resumo` com texto único nunca sai |
| 114 | tira de `ler_incidente_do_solicitante` a conferência `prazo_em > now()` | relógio vencido não devolve prazo |
| 130 | tira de `privado.nome_de_quem_atende` a conferência do papel de atendimento | membro do grupo sem papel sai sem nome (G0025-06, C3) |
| 131 | tira de `ler_incidente_do_solicitante` o isolamento do lote e a chamada de `privado.pode_ver_tarefa`, que também confere o lote (por `passa_trava_sensivel`) | perfil isolado não lê INC de fora do lote |
| 132 | tira de `previa_do_cancelamento_do_pedido` a conferência `solicitante_id = auth.uid()` | a beneficiária recebe `null` |
| 133 | tira de `relatar_problema` a posse do relacionado (`solicitante_id = auth.uid()`) | relacionado de outra pessoa recebe `P0002` (ataque num `do $x$ ... raise exception ... $x$`) |
| 134 | tira de `ler_incidente_do_solicitante` a conferência `privado.mfa_satisfeito()` | sem MFA satisfeito recebe `null` |
| 135 | tira de `relatar_problema` a condição de lote do grupo | perfil isolado com serviço de grupo real: INC sem grupo real |
| 136 | tira de `privado.nome_de_quem_atende` a conferência da relação com o registro | agente observador sai sem nome (C3) |

Verificações (`POR01` em diante, numeradas na implementação), no mínimo:

- **Relato**: sem sessão, conta inativa, sem MFA (`42501`); portal inativo e fora do alcance (`P0002`); título vazio e com 201 caracteres, urgência inválida, serviço inativo (`22023`); INC nasce com `canal_abertura = 'portal'`, `impacto` nulo, a urgência pedida, prioridade da matriz, `portal_id`, a extensão em `incidentes`, o grupo do serviço, o grupo padrão sem serviço e nulo sem os dois; relacionado de outra pessoa (`P0002`), de INC não fechado (`23514`), de REQ (`P0002`), de fora do lote para o perfil isolado (`P0002`), e o vínculo `relacionado` criado; grupo elegível (G0025-02): grupo sem linha em `acessos_grupo_tipo` recebe, `ler_todos` recebe, `ler_atribuidos` e `nenhum` não recebem, finalidade `aprovacao` não recebe, inativo não recebe; lote (G0025-01): perfil isolado com serviço de grupo real cria INC sem grupo (ou no grupo do lote, se o padrão da instalação for do lote), serviço com dono real é recusado (`22023`), portal sem lote é recusado (`P0002`), INC real nunca cai em grupo do lote; `impacto` nulo; duas conexões pelo `dblink` (G0025-11): a segunda da mesma pessoa espera a trava consultiva do limite (`wait_event_type = 'Lock'` com `wait_event = 'advisory'`), nunca a linha, e as duas terminam; a 31ª no minuto recebe `54000` e as 30 anteriores passam; relato recusado não gasta a vaga; lote de demonstração no INC do perfil de demonstração; o insert direto pela Data API sem a extensão continua falhando (`23514` no fim da transação).
- **Leitura do INC**: solicitante lê; atendente do grupo, beneficiário de outra coisa e outra pessoa recebem `null`; número de REQ recebe `null`; nota privada com texto único nunca sai; nota oculta e excluída nunca saem; nome do atendente sai sem e-mail (nenhum valor do jsonb contém `chr(64)`); nota pública de quem não tem papel de atendimento sai como `participante` e sem nome; membro do grupo atribuído sem papel sai `participante` sem nome; agente observador (com papel, sem relação com o INC) sai `atendimento` sem nome; agente que já foi responsável sai com nome; o responsável atual sai com nome; o perfil isolado nunca recebe nome de fora do lote (G0025-01, G0025-03); prazo só do nível `pedido` (um relógio de nível `tarefa` com prazo diferente não aparece); `aguardando_usuario` vira `aguardando_voce`; relógio `em_curso` vencido devolve `prazo` nulo e nenhum valor do jsonb contém `atrasado` nem a data vencida; relógio `violado` e pausado sai igual ao não violado e pausado; relógio `violado` correndo sai `null`; com dois relógios de `pedido`, só o mais recente não concluído vale (G0025-04); andamento: um evento público com `resumo` de texto único nunca deixa o texto sair, cada tipo da lista sai com o texto fixo, evento fora da lista (por exemplo `anexo` público) e `estado_alterado` para estado fora da lista não aparecem, e nenhuma chave `resumo`, `dados` ou `ator_id` aparece; perfil de demonstração isolado não lê INC de fora do lote; conta sem MFA satisfeito recebe `null` (Prova 134).
- **Prévia**: só a solicitante; a beneficiária recebe `null`; REQ encerrada devolve `aberta = false`; **paridade**: para uma REQ com um RITM aguardando aprovação, um aberto sem SCTASK em atendimento e um com SCTASK `em_atendimento`, a prévia (guardada com `set_config` num comando) diz `sera_cancelado` exatamente para os números que `cancelar_minha_requisicao` devolve em `cancelados` no comando seguinte.
- **Busca**: item invisível pela RLS não aparece nem conta no total; item de outro portal não aparece; artigo interno e de outro portal não aparecem, também como atendente e como administrador (que leem o interno pela RLS: só o filtro da função barra, G0025-06); número de REQ de outra pessoa e de REQ de outro portal dão `registro` nulo, também como atendente e como administrador; `inc4512` acha o INC da pessoa; o RITM de que a pessoa é beneficiária acha; termo de 1 caractere, portal nulo e portal fora do alcance `22023`.
- **Lista da base**: sem critério devolve os publicados do portal com total; nunca interno, também como atendente e como administrador; portal nulo `22023` (como atendente); `minutos_de_leitura` maior que zero.
- **Demonstração**: falso sem lote ativo, verdadeiro com um; falso sem sessão e para conta inativa; `anon` não executa.
- **Grants**: nenhuma das funções novas executável por `anon`; as `security definer` novas estão em `public`, fora das listas fechadas de `privado` (PRV12d e PRV12e não mudam).

O `rodar.sh` passa a incluir o arquivo; a contagem de verificações no `AGENTS.md` e no README muda junto.

## 7. Telas e rotas

| Tela | Rota (nome em `lib/rotas.ts`) | Arquivo |
| --- | --- | --- |
| TELA-012 | `portal.buscar` `/portais/[portal]/buscar` | `app/(publico)/portais/[portal]/buscar/page.tsx`, `loading.tsx`, `error.tsx` |
| TELA-019 | `portal.relatar-problema` `/portais/[portal]/relatar-problema` | `app/(publico)/portais/[portal]/(solicitante)/relatar-problema/page.tsx` |
| TELA-020 | `portal.artigos` `/portais/[portal]/artigos` | `app/(publico)/portais/[portal]/artigos/page.tsx`, `loading.tsx`, `error.tsx` (num grupo de rotas que não vale para o artigo, como `minhas-solicitacoes/(lista)/`) |
| TELA-021 | `portal.artigo` `/portais/[portal]/artigos/[artigo]` | `app/(publico)/portais/[portal]/artigos/[artigo]/page.tsx` |
| TELA-037 | `portal.solicitacao` (número INC) | a página existente de `minhas-solicitacoes/[numero]`, que passa a escolher por prefixo: REQ (TELA-018), INC (TELA-037), outro (aviso provisório) |
| TELA-038 | diálogo sobre `portal.solicitacao` (número REQ) | Client Component em `components/portal/cancelar-pedido.tsx` |

Rota nova entra em `ROTAS` com a pasta no mesmo commit (CT-030). Nenhuma entra em `ROTAS_SEM_TELA`. `?termo=`, `?tipo=`, `?pagina=`, `?categoria=` e `?de=` são estado de busca e de formulário na URL, não navegação (P-358, na linha da P-241). Os valores passam por esquema Zod no caso de uso; `de` só aceita o formato de número.

Server Actions novas, em `app/_acoes/portal.ts` (novo, todas com `exigirSessao`): `relatarProblema`, `enviarMensagemDoPortal` (o caso de uso de `adicionarNota` com `privada` fixo em falso; `adicionarNota` não muda), `previaDoCancelamentoDoPedido` e `cancelarMeuIncidenteDoPortal` (motivo escolhido no servidor, RF-O21; `cancelarMeuIncidente` não muda, porque a tela do atendente e o código da 0.21.3 a chamam com o motivo). As demais já existem (`responderSolucao`, `cancelarRequisicao`, `sugerirArtigos`). A busca e a base são lidas pelas páginas, pelos casos de uso, sem Server Action (G0025-10).

## 8. Regras de negócio e divergências

1. **INC do portal com grupo** (RF-014 contra REV-010): a política continua proibindo a sessão de escolher grupo; quem escolhe é a função `security definer` `relatar_problema`, pelo serviço e pela instalação; sem os dois, o INC nasce sem grupo (triagem). A política `tarefas_insert` não muda. P-355. Aceita (decisões 2 e 7).
2. **Motivo fixo do cancelamento do INC** (P-052): o quadro diz "Não preciso mais de ajuda"; o motivo do banco é "Não preciso mais" (`20261205120700`). O botão usa o texto do quadro; o motivo gravado é o do banco, escolhido pela ação.
3. **Motivo do cancelamento do pedido**: o quadro mostra um campo de texto livre ("Projeto suspenso"); o banco exige `motivo_id` de `motivos_cancelamento`. A tela usa a seleção mais o detalhe. P-357.
4. **Abas da busca como links**, não `role=tablist`: cada aba é uma URL com resultado próprio (o estado sobrevive ao recarregar e ao voltar).
5. **"Cancelamento pedido" desabilitado** no cartão do RITM depois do parcial (quadro 122:14715): nenhuma leitura diz que o RITM recebeu pedido de cancelamento além da nota pública. O estado aparece só na faixa do resultado (desvio 4).
6. **Datas no fuso da pessoa** (RN-310) também na TELA-018.
7. **"Atrasado" para o solicitante.** A RN-310 diz que o solicitante não vê violação e usa "Previsão de atendimento: <data e hora>"; o RF-228 e a TELA-018 (protótipo: "Atrasado. Prazo previsto era ..."; etapa 3B-4d) mostram "No prazo" e "Atrasado". Vale a RN-310 (decisão 8): o solicitante vê só "Previsão de atendimento: <data e hora>." ou "Pausado", nunca "No prazo", "Atrasado" nem data vencida. Diverge do RF-228 e do protótipo da TELA-018, que a Designer e o PO ajustam no quadro (pelo orquestrador). Aceita (decisão 7).

## 9. Segurança

- Nada que decide segurança vem de quem chama: portal pelo slug resolvido sob a RLS na ação e conferido de novo na função; solicitante, aberto por, canal, impacto, grupo e lote fixados na função; motivo do INC escolhido no servidor; `privada` fixo no portal.
- São quatro funções `security definer`. As três que tocam registro (`relatar_problema`, `ler_incidente_do_solicitante` e `previa_do_cancelamento_do_pedido`) conferem sessão, conta ativa e MFA antes de ler; a leitura do INC e a prévia devolvem `null` para toda recusa (sem oráculo de existência, RN-006, RN-762). `modo_demonstracao_ativo` só exige sessão ativa e devolve um booleano sobre a instalação, sem dado de pessoa nem de registro.
- Exposição nova de dado pessoal: o NOME de exibição de quem atende e de quem escreve a nota pública, só para o solicitante do INC; nunca e-mail, telefone, id ou nome de quem não escreveu nem atende. LGPD (decisão 3): o nome de exibição de quem atende é dado do papel profissional na prestação do serviço que o titular pediu, com base legal na execução do serviço; quem escreve sem papel de atendimento aparece como "participante", sem nome; a outra pessoa beneficiária (PEND-195) continua "outra pessoa", sem nome. Perfil anonimizado sai com o nome anonimizado já gravado (a verificar o texto).
- HTML do artigo só de `renderizarMarkdown`; a página nunca recebe `corpo`. Teste unitário recusa `dangerouslySetInnerHTML` fora de `ConteudoDoArtigo` nas pastas do portal, e o e2e usa um artigo com `<script>`, `<img onerror>`, `style=` e `javascript:` no corpo, que precisa sair escapado e sem violação de CSP.
- Texto livre do INC (título, descrição, notas, solução) sempre como texto do React, nunca como HTML.
- Limite RN-772 no banco para o relato (a Data API chama a função direto); a sugestão de artigos tem limite próprio por pessoa, 60 por minuto, por `lib/dados/limite.ts` (decisão 6), em falha fechada só para a sugestão.
- `sessionStorage` do relato: só título, descrição, serviço e urgência, sob a chave da pessoa, apagado no envio aceito e no "Cancelar"; ao carregar, a página apaga toda chave de rascunho que não é da pessoa da sessão (G0025-12); apagar também no "Sair" fica com a PEND-392.
- Risco residual da Data API (G0025-08): `sugerir_artigos`, `buscar_no_portal` e `listar_artigos_do_portal` são executáveis por `authenticated` direto, sem o limite da Server Action; o custo de cada chamada fica limitado pelo teto de 50 por página, pelo deslocamento até 1.000 e pelo `statement_timeout` do papel `authenticated` (a verificar no projeto). O teto próprio pela Data API fica na PEND-391.
- `resumo`, `dados` e `ator_id` não saem da TELA-037 nem de `ler_incidente_do_solicitante`; pela Data API, a política `eventos_atividade_select` ainda entrega as linhas `publica` com as três colunas ao solicitante (G0025-09, PEND-390).

## 10. Critérios de aceite

- **Dado** Carla no portal Central de TI, **Quando** busca "vpn", **Então** vê serviços e artigos do portal com o tipo em texto e o total anunciado; **Quando** busca "inc456", **Então** abre o INC0000456 dela.
- **Dado** um item restrito a outro grupo, **Quando** Carla busca o nome dele, **Então** ele não aparece nem conta no total.
- **Dado** Carla em "Relatar um problema", **Quando** digita "senha expirada", **Então** vê até 5 artigos sugeridos sem perder o foco do campo; **Quando** envia com "Consigo trabalhar com dificuldade" e o serviço VPN, **Então** vê "Recebemos o seu relato" com o número e o INC nasce em `novo`, urgência `media`, impacto nulo (prioridade pela matriz com o `baixo` de reserva), grupo do serviço VPN.
- **Dado** 30 relatos de Carla no último minuto, **Quando** envia o 31º, **Então** vê "Muitas solicitações em pouco tempo. Aguarde um minuto." com os campos preenchidos.
- **Dado** o INC de Carla `resolvido`, **Quando** ela responde "Não, continua" com comentário, **Então** o INC volta a `em_atendimento` e a página mostra a faixa de reaberto.
- **Dado** o INC de Carla `fechado`, **Quando** ela usa "Relatar de novo" e envia, **Então** o INC novo tem o vínculo `relacionado` ao antigo e o título "Retorno de ...".
- **Dado** o INC de Carla `em_espera` aguardando o usuário, **Quando** ela abre, **Então** vê "Pausado: aguardando sua resposta" e não vê percentual nem nota privada.
- **Dado** o INC de Carla em curso com a previsão já vencida, **Quando** ela abre, **Então** não vê frase de prazo nenhuma (nem "Atrasado", nem a data vencida), e o andamento mostra só os textos fixos da lista.
- **Dado** que Carla já pediu 60 sugestões no minuto, **Quando** digita de novo o título, **Então** a região de sugestões some e ela envia o relato normalmente.
- **Dado** um atendente que lê o INC de Carla pela RLS, **Quando** abre o endereço do portal com o número, **Então** vê a página de não encontrado do portal.
- **Dado** a REQ de Carla com um item aguardando aprovação e um em atendimento, **Quando** ela abre "Cancelar pedido", **Então** vê "Será cancelado" e "Em atendimento: só o time pode cancelar"; **Quando** confirma, **Então** vê a faixa do parcial.
- **Dado** o artigo publicado no portal, **Quando** Carla abre, **Então** lê o corpo formatado e, com uma imagem de outro site, vê o link "Imagem: ..." e nenhuma violação de CSP.
- **Dado** um lote de demonstração ativo, **Quando** qualquer pessoa abre o portal, **Então** vê a faixa "Instalação com dados de demonstração".
- **Dado** cada tela nova em 1280 e 360, claro e escuro, **Quando** o axe roda, **Então** não há violação; alvos de 44 px; sem rolagem lateral; nenhuma violação de CSP.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-O01 | Rotas novas com pasta; `ROTAS_SEM_TELA` coerente | Unitário | `tests/unit/rotas.test.ts` (CT-030) |
| CT-O02 | `textoDoPrazo` (só "Previsão de atendimento", "Pausado: aguardando sua resposta" e "Pausado"; nenhuma saída com "Atrasado" ou "No prazo"), `textoDoCancelamento`, textos da urgência, título de "Relatar de novo" cortado em 200, datas no fuso da pessoa | Unitário | `tests/unit/portal-apresentacao.test.ts` |
| CT-O03 | Leituras novas em `lib/dados/portal.ts` com esquema estrito (chave a mais e a menos falham; `andamento[].tipo` fora da lista fechada e `prazo.situacao` diferente de `em_curso` e `pausado` falham), mapeamento de `54000`, `P0002`, `22023`, `23514` | Unitário | `tests/unit/portal-dados.test.ts` |
| CT-O04 | Casos de uso: relato (entrada, portal pelo slug, nunca id do formulário), leitura do INC (`null` vira não encontrado), motivo do INC escolhido no servidor, prévia, cancelamento; sugestão: a vaga reservada antes de `sugerir_artigos`, chave pelo id da pessoa, sem vaga e limitador fora devolvem lista vazia sem consultar o banco e com o log | Unitário | `tests/unit/portal-casos-de-uso.test.ts` |
| CT-O05 | Ações: `exigirSessao`; `enviarMensagemDoPortal` com `privada` falso mesmo com `privada=true` no formulário; `cancelarMeuIncidente` ignora motivo do formulário; `sugerirArtigos` passa pelo limite `sugestao` (60 por minuto) e a regra está em `LIMITES` | Unitário | `tests/unit/portal-acoes.test.ts` |
| CT-O06 | `renderizarMarkdown` com `imagensExternas: 'link'`: imagem externa vira link com `rel`, interna e do Supabase continuam `<img>`, o padrão antigo não muda; `urlSegura` (G0025-05): `/\\host/x`, `/%5Chost/x`, `/%5chost/x`, controle no caminho e `\\` em qualquer posição viram texto em imagem e em link; interno só com a origem da base depois de resolvido e, pela revisão da 0.22.0, nunca começando por `//` depois de normalizado (`/.//host`, `/..//host`, `/%2e//host`, `/a/..//host`) | Unitário | `tests/unit/conhecimento-dominio.test.ts` (onde já estão os casos do renderizador) |
| CT-O07 | Nenhum `dangerouslySetInnerHTML` nas pastas do portal fora de `ConteudoDoArtigo`; nenhum `corpo` nas props das páginas do artigo; nada de `style`, `next/image`, `next/font`; o tipo marcado `HtmlSeguro` só é criado em `lib/dominio/conhecimento/markdown.ts` (nenhum `as HtmlSeguro` fora dele) | Unitário | `tests/unit/portal-fonte.test.ts` |
| CT-O08 | Ensaio da seção 6.4 | Ensaio do banco | `qa/banco/portal-solicitante.sql` |
| CT-O09 | Provas da seção 6.4 | Prova de regressão | `qa/banco/provar-regressao.sh` |
| CT-O10 | e2e: cabeçalho com busca e "Conhecimento", tecla `/`; busca (resultados, abas, número direto, vazio, erro, carregando); relato (sugestões, sugestão limitada some sem bloquear o envio, rascunho de outra pessoa descartado ao carregar, validação com resumo e foco, limite, confirmação com foco, relatar de novo); base (lista, filtro, paginação e "Carregar mais", sem resultados, erro); artigo (corpo hostil escapado, imagem externa como link, `/\\host` sem `<img>` e sem violação de CSP, arquivado, não encontrado); INC em atendimento, resolvido (sim e não), reaberto, fechado, cancelado, diálogo de cancelar (folha em 360), mensagem enviada, não encontrado para INC de outra pessoa; cancelar pedido (prévia, parcial, erro com o diálogo aberto, REQ encerrada); faixa de demonstração e selo; axe, 44 px, rolagem, CSP e foco em cada tela, 1280 e 360, claro e escuro | E2E | `tests/e2e/portal.e2e.mjs` |
| CT-O11 | O mesmo contra um projeto real (PostgREST e as funções novas sob a RLS, relógio no mesmo comando do insert) | Integração (QA) | a verificar |

### O que o Supabase falso ganha (`tests/e2e/supabase-falso.mjs`)

- RPCs com os formatos de `lib/dados`: `buscar_no_portal`, `listar_artigos_do_portal`, `ler_artigo_do_portal`, `categorias_do_portal`, `buscar_artigos`, `sugerir_artigos`, `relatar_problema` (com o contador de 30 por minuto e o `54000`), `ler_incidente_do_solicitante` (devolve `null` para quem não é solicitante), `responder_solucao_incidente`, `cancelar_meu_incidente`, `adicionar_nota`, `previa_do_cancelamento_do_pedido`, `cancelar_minha_requisicao` (com o caso de falha para o estado de erro) e `modo_demonstracao_ativo` (com auxiliar para ligar o lote).
- Tabelas `servicos` e `motivos_cancelamento` com os motivos do seed.
- Fixtures: INC de Carla em `em_atendimento`, `em_espera` aguardando usuário, `resolvido`, reaberto, `fechado` e `cancelado`; INC de outra pessoa; REQ com itens nos dois casos da prévia; artigos publicado, arquivado, com erro conhecido, com corpo hostil e com imagem externa; itens visível e restrito.
- `ler_incidente_do_solicitante` com o andamento em `{ tipo, texto, criado_em }` e o prazo em `{ situacao: 'em_curso' | 'pausado', previsto_em, aguardando_voce }`, como a função.
- Auxiliares: `falharProximaLeitura(nome)` para os estados de erro e `submissoesDe(sub)` para o limite; a sugestão limitada sai do Postgres local do e2e (`public.eventos_limite`), semeado por `psqlDoLimite` como no teste dos limites de entrada.

## 12. Impacto na documentação e no release

- Versão no `package.json`, no `package-lock.json` e no CHANGELOG.
- `README.md` (telas novas, contagem do ensaio e das provas), `AGENTS.md` (as linhas de forma fixa das provas novas, o arquivo novo do ensaio e o prefixo, a regra "toda leitura do solicitante que precisa de nome ou prazo é RPC de forma fixa", o `imagensExternas`), `docs/10-system-design/estrutura-do-repositorio.md` (pastas novas), TSDoc das funções e componentes novos, `git grep` por cada nome alterado.
- `docs/00-controle` (premissas, pendências, matriz) e `docs/11-design` (textos sem quadro para a Designer) só pelo orquestrador ou com pedido explícito, como nas specs anteriores.

## 13. Evidências

Implementação de 2026-12-19, no worktree da spec, sobre a 0.21.3 (os números da integração com a spec 0023 são recalculados lá):

- `npm run db:ensaio`: 2604 de 2604, das quais 94 de `qa/banco/portal-solicitante.sql` (POR01 a POR17).
- `npm run db:ensaio:regressao`: 111 provas, todas com ✅ (nenhuma ❌); as quinze novas (107 a 114 e 130 a 136) pegam cada uma o furo que tiram, e a 33 e a 77 esperam também as verificações do arquivo novo.
- `npm test`: 1961 de 1961 (CT-O01 a CT-O07 em `tests/unit/rotas.test.ts`, `portal-*.test.ts`, `conhecimento-dominio.test.ts`, `limite.test.ts` e `portal-fonte.test.ts`).
- e2e (`NODE_PATH=... npm run test:e2e`, CT-O10): 750 verificações só da spec 0025 (E2E_SO_PORTAL_0025=1), 0 falhas.
- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run scan` e a busca por travessão: limpos.

### Desvios da implementação

1. **`55P03` e `25000` do relato** saem com o código `limite_de_taxa` e o texto próprio "Não foi possível enviar agora. Tente de novo em alguns segundos." (G0025-11): a faixa é a do limite (tom de alerta), com outro texto, em vez de um código novo no resultado das ações.
2. **Prova 131 com duas linhas**: o lote do perfil isolado também passa por `privado.pode_ver_tarefa` (`passa_trava_sensivel`), e uma linha cobre a falta da outra; a prova tira as duas.
3. **Datas da base no fuso padrão**: "Atualizado em" da lista e do artigo usam `FUSO_PADRAO`, como a TELA-018 antes da spec; só o relato e o pedido leem o fuso da pessoa.
4. **Selo da lista**: Minhas solicitações lê `tarefas.lote_demo_id` dos números da página sempre (coluna já legível), e não só com a faixa de demonstração ligada.
5. **Título do artigo**: o Markdown mapeia `#` para `h2` (spec 0010); artigo que começa por `##` pula um nível depois do `h1` e o axe acusa `heading-order`. O falso do e2e usa `#`; a regra para quem escreve fica para a TELA-021 do atendente.
6. **Alvos de 44 px no corpo do artigo**: o e2e aplica a exceção "em linha" do critério 2.5.8 da WCAG 2.2 a link no meio do texto de `.conteudo-artigo`.
7. **Migalhas do artigo** começam pelo nome do portal, como as demais telas do portal, em vez de "Início".
8. **Revisão da 0.22.0** (`docs/09-seguranca/revisao-0.22.0.md`): `urlSegura` recusa também o caminho que normaliza para duas barras (R0220-01; CT-O06 e artigo hostil do e2e); o "Cancelar" do relato passou a apagar o rascunho, como a seção 9 já dizia (R0220-03); a paginação só omite o 1 da `pagina` (R0220-04, `tests/unit/portal-paginacao.test.ts`); o ensaio ganhou POR18 a POR22 e as Provas 300 a 309 (R0220-02). Nenhuma migração mudou.

### Fora do e2e (declarado)

A sugestão limitada pelo Postgres (CT-O04 e CT-O05 cobrem a falha fechada nos testes unitários), a REQ já encerrada no diálogo do pedido e os estados de carregamento da busca e da base (o título fixo está nos `loading.tsx`, por `CarregandoComTitulo`, sem verificação própria).

### A verificar

CT-O11 (num projeto), o PostgREST real com as RPCs novas e os grants, o `statement_timeout` do papel `authenticated` (PEND-391), o escape do `<title>` montado por `generateMetadata` e o corpo de `trg_tarefas_transicao_carimbos`.

## 14. Decisões (antes questões em aberto)

Todas decidido pelo orquestrador em 2026-12-19, por delegação do PO.

1. **Recorte**: serve. A TELA-018 continua sem andamento, conversa e ações por item, e o RITM fica com o aviso provisório.
2. **Grupo do INC do portal**: o do serviço; sem ele, o grupo padrão da instalação; sem os dois, o INC nasce sem grupo (triagem). Como a política `tarefas_insert` impede a sessão de gravar o grupo no INC do portal, quem grava é a `security definer` `relatar_problema` (M3, passo 6; divergência 1). A política não muda.
3. **LGPD e N3**: o solicitante vê o nome de exibição de quem atende (papel profissional na prestação do serviço que ele pediu; base legal: execução do serviço). Quem escreve sem papel de atendimento aparece como "participante", sem nome. A outra pessoa beneficiária (PEND-195) continua sem nome ("outra pessoa", desvio 6). Seções 6.2 e 9.
4. **RN-772**: só no relato agora; o carrinho e as notas públicas ficam na pendência proposta.
5. **Andamento**: o `resumo` livre dos eventos NÃO vai ao solicitante. Texto fixo por tipo de evento, montado em `ler_incidente_do_solicitante`, com lista fechada; tipo fora da lista não aparece (seção 6.2, verificações e Provas 113 e 114 da seção 6.4).
6. **Sugestão de artigos**: limite próprio por pessoa por `lib/dados/limite.ts`, 60 por minuto, em falha fechada só para a sugestão: sem vaga ou sem limitador, nada é sugerido e o formulário segue (RF-O08, seção 9, CT-O04, CT-O05).
7. **Divergências 1 a 7 e o estado de busca na URL** (`?termo=` e os demais da premissa): aceitos.
8. **Prazo**: vale a RN-310. O solicitante não vê violação nem "Atrasado"; a divergência com o RF-228 e com o protótipo da TELA-018 fica registrada (divergência 7, RF-O17, seção 6.2).

Identificadores: a letra Q ficou com a spec 0023; esta usa O (RF-O, CT-O), P-355 a P-361, PEND-373 a PEND-377, migrações 20261227100000 a 20261227100300 e Provas 107 a 114 (atribuição do orquestrador em 2026-12-19). Versão alvo: definida na integração.

## 15. Emenda do G1 (`docs/09-seguranca/revisao-spec-0025.md`)

Emenda de 2026-12-19, antes do primeiro commit de código, para cumprir as condições C1 a C7 do parecer. Cada achado, o que mudou e onde:

| Achado | Condição | Tratamento | Onde |
| --- | --- | --- | --- |
| G0025-01 (alta) | C1 | Corrigido. Em M3, o portal precisa ser do lote para o perfil isolado, o serviço segue a regra `dono_opcional`, o relacionado segue a conferência das RPCs irmãs e o grupo só vale com o mesmo lote que o INC vai ter (`lote_demo_id is not distinct from privado.meu_lote_demo()`). Em M4, autor, responsável e grupo fora do lote saem sem nome para o perfil isolado. Verificações do lote e Prova 135. | 6.2 M3 passos 3 a 6; M4 notas; 6.4; P-375 |
| G0025-02 (média) | C2 | Corrigido. Grupo elegível: `ativo`, `finalidade = 'atendimento'` e `privado.nivel_grupo_tipo(g.id, 'incidente') >= 2`, com as verificações sem linha, `ler_todos`, `ler_atribuidos`, `nenhum`, `aprovacao` e inativo. | 6.2 M3 passo 6; 6.4 |
| G0025-03 (média) | C3 | Corrigido dentro da decisão 3. O nome sai só de quem tem papel de atendimento e atende ESTE INC (responsável atual, membro do grupo atribuído ou já responsável pela trilha de `atribuido`); com papel e sem relação, "Atendimento" sem nome. Auxiliar `privado.nome_de_quem_atende`, revogado da sessão. Provas 130 e 136. | 6.2 M4 notas; 6.4; P-376 |
| G0025-04 (média) | C4 | Corrigido. Um relógio só (o mais recente não concluído), pausa por `pausado_desde` em qualquer estado, `violado` correndo e `em_curso` vencido devolvem `null`. Verificações do violado pausado e correndo. | 6.2 M4 prazo; 6.4 |
| G0025-05 (média) | C5 | Corrigido nesta leva, para o portal e para o atendente (decisão do orquestrador). `urlSegura` classifica pela origem resolvida e recusa `\`, `%5C` e controle; o host do Supabase entra como parâmetro `origemDeImagens`. Casos no CT-O06 (`tests/unit/conhecimento-dominio.test.ts`) e no artigo hostil do e2e. | RF-O14; CT-O06; CT-O10; P-377 |
| G0025-06 (média) | C6 | Corrigido. Provas 130 a 136; "nunca interno" e "REQ de outra pessoa" também como atendente e administrador; a Prova 107 lista só o atendente; os ataques das Provas 108, 109, 112 e 133 em `do $x$ ... raise exception ... $x$`. | 6.4 |
| G0025-07 (baixa) | C7 | Corrigido. O carregamento da busca tem título fixo "Buscando...": `loading.js` não recebe parâmetros (doc local do Next 16.5). | RF-O06 |
| G0025-08 (baixa) | C7 | Corrigido em parte e o resto em pendência. M1 e M2 recusam portal nulo ou fora do alcance com `22023`, com verificação como atendente. O teto pela Data API não é barato: as três leituras são `stable` (o PostgREST as roda em transação só de leitura, a verificar, e o limite grava em `eventos_limite`) e `sugerir_artigos` teria de ser recriada; risco residual declarado na seção 9 e PEND-391 (decisão do orquestrador: "se for barato; senão pendência"). | 6.2 M1 e M2; seção 9; PEND-391 |
| G0025-09 (baixa) | C7 | Pendência, pela regra do orquestrador. Conferido em 2026-12-19: nenhum código TypeScript da sessão (telas, ações, casos de uso, `lib/dados`) nem o Supabase falso do e2e lê `eventos_atividade` (`git grep eventos_atividade -- lib app components tests/e2e` vazio); mas `public.meu_feed` (`security invoker`, 20261205120900) lê `resumo` e `ator_id` como a sessão, a verificação `p6` da bateria lê `resumo` como solicitante, e a spec 0023 (em paralelo) devolve `resumo` ao atendente. O grant por coluna não separa o solicitante do atendente: tirar as três colunas quebraria o feed e a leitura do atendente. Escopo da regra na seção 9 ("na tela e na função") e PEND-390. | seção 9; PEND-390 |
| G0025-10 (baixa) | C7 | Corrigido. Ação única `enviarMensagemDoPortal` (RF-O18 e seção 7); regra do RITM única em RF-O05 e M1 (solicitante ou beneficiária); a busca é lida pelo caso de uso `buscarNoPortalCompleto`, sem reusar `buscarNoPortal`; `impacto` nulo como no REV-010; `modo_demonstracao_ativo` com `auth.uid() is not null and privado.usuario_ativo()`; CT-O06 em `tests/unit/conhecimento-dominio.test.ts`; `Selecao` sobe para `components/ui/selecao.tsx`. O cancelamento do INC pelo portal ganha ação própria `cancelarMeuIncidenteDoPortal`, para `cancelarMeuIncidente` (da tela do atendente e da 0.21.3) não mudar de contrato (R10). | RF-O05, RF-O12, RF-O18; 6.2; seção 7; CT-O06 |
| G0025-11 (baixa) | C7 | Corrigido. Verificação com duas conexões pelo `dblink` (a segunda da mesma pessoa espera a trava consultiva, nunca a linha); `55P03` e `25000` com faixa própria de "tente de novo em alguns segundos". | 6.2 M3; 6.4 |
| G0025-12 (baixa) | C7 | Corrigido. Chave do rascunho com o id da pessoa e descarte do que não é dela ao carregar; o apagamento no "Sair" fica com a PEND-392 (o "Sair" não existe). Caso no e2e. | RF-O08; seção 9; CT-O10; PEND-392 |
| G0025-13 (baixa) | C7 | Corrigido. `ConteudoEmHtml` passa a ter o tipo marcado `HtmlSeguro`, criado só pelo renderizador (o CT-O07 recusa a criação fora dele); o redirecionamento do número usa só `registro.numero` devolvido pelo banco. | RF-O05, RF-O13; CT-O07 |

Ficam a verificar, como no parecer: o escape do `<title>` montado por `generateMetadata` (caso no e2e com `<` e aspas no termo), o `statement_timeout` do papel `authenticated` no projeto (PEND-391) e o corpo de `trg_tarefas_transicao_carimbos`.

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | pendente (R3) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios do design (declarados antes da implementação)

1. **Artigo público sem login** (RF-017, critério do visitante): o portal exige sessão; o artigo `publico` só é lido por quem entrou. Fica com a TELA-011 (PEND-129).
2. **Busca de serviços sem palavras-chave e sinônimos** (RF-013): procura em nome, descrição curta e descrição.
3. **Autor do artigo** no topo da TELA-021 (heurística H1 da tela): `ler_artigo_do_portal` não devolve autor; aparece só a data e o tempo de leitura.
4. **"Cancelamento pedido"** no cartão do RITM depois do parcial: só na faixa do resultado (divergência 5).
5. **Prazo ou data em cada linha da busca** (heurística da TELA-012): só artigos têm data; serviço sem prazo (o prazo do item não tem leitura para o solicitante, PEND-124).
6. **Itens do pedido no diálogo** sem o nome de outra pessoa beneficiária ("Acesso ao ERP Financeiro, Bruno Tavares" vira "Acesso ao ERP Financeiro, para outra pessoa"), mantido pela decisão 3.
7. **Textos propostos, quadro a verificar** (R4): todos os textos entre aspas das TELA-012, 019, 020, 021 e 037 (seção 4) e, sem quadro nenhum, a confirmação do relato, o aviso de limite, "Nenhum item pôde ser cancelado agora...", "Este pedido já foi encerrado.", o link "Imagem: <alt>", o vazio da base, as mensagens de versão desatualizada e de relacionado recusado, "Mensagem enviada.".

## Premissas e pendências propostas

| Id | Tipo | Texto proposto |
| --- | --- | --- |
| P-355 | Premissa | O INC do portal recebe o grupo de suporte do serviço escolhido e, sem serviço ou sem grupo ativo de atendimento, o grupo padrão de atendimento da instalação; sem os dois, nasce sem grupo (triagem). A sessão nunca escolhe o grupo: grava a `security definer` `relatar_problema`. |
| P-356 | Premissa | Toda leitura do portal que precisa de nome de outra pessoa ou de relógio de SLA é RPC `security definer` de forma fixa, que devolve `null` para qualquer recusa e é lida por esquema Zod estrito. |
| P-357 | Premissa | O motivo do cancelamento do pedido pelo solicitante é escolhido na lista de `motivos_cancelamento`, com detalhe livre; o motivo do cancelamento do INC pelo solicitante é escolhido pelo servidor. |
| P-358 | Premissa | Termo, tipo, página, categoria e o número de "Relatar de novo" vão na URL como estado de busca, conferidos por esquema, na linha da P-241. |
| P-359 | Premissa | Imagem externa do artigo vira link no portal enquanto a CSP só aceita imagem do próprio site e do Supabase. |
| P-360 | Premissa | O solicitante vê o prazo do INC só como previsão de atendimento ou pausa (RN-310); violação e atraso nunca saem da função de leitura. |
| P-361 | Premissa | O andamento do registro para o solicitante usa texto fixo por tipo de evento, numa lista fechada; o `resumo` livre dos eventos é interno. |
| PEND-373 | Pendência | Desvio por artigo (RN-727): tabela, gravação pelo "Isso resolveu" e painel. |
| PEND-374 | Pendência | RN-772 no `submeter_carrinho` e nas notas públicas, no banco (decisão 4). |
| PEND-375 | Pendência | Palavras-chave e sinônimos do item (RF-013) e índice da busca de serviços se a medição pedir. |
| PEND-376 | Pendência | Restante da TELA-018 e detalhe do RITM com a leitura de forma fixa da seção 6.2 (atualiza a PEND-194). |
| PEND-377 | Pendência | Imagem externa do artigo na CSP (proxy de imagem ou lista de hosts), se o produto quiser a imagem na página. |
| P-375 | Premissa | O INC do portal só cai em grupo do mesmo lote de demonstração que ele (o real em grupo real, o do lote em grupo do lote) e de nível pelo menos `atender_atribuidos` em incidente; fora disso, nasce sem grupo. |
| P-376 | Premissa | O solicitante vê o nome de quem atende só quando a pessoa atende ESTE registro (responsável atual, membro do grupo atribuído ou já responsável); quem tem papel e não atende sai como "Atendimento", sem nome. |
| P-377 | Premissa | A URL do Markdown é classificada pela origem depois de resolvida; barra invertida, `%5C` e caractere de controle nunca viram atributo. |
| PEND-390 | Pendência | Tirar `resumo`, `dados` e `ator_id` de `eventos_atividade` (e `autor_id` de `notas_publicas`) da leitura do solicitante pela Data API sem tirar do atendente: o grant por coluna vale para todo `authenticated`, e `public.meu_feed` (security invoker) e a leitura da atividade da spec 0023 leem as colunas (G0025-09). |
| PEND-391 | Pendência | Teto próprio pela Data API (ou medida de custo registrada) para `sugerir_artigos`, `buscar_no_portal` e `listar_artigos_do_portal`; o `statement_timeout` do papel `authenticated` no projeto, a verificar (G0025-08). |
| PEND-392 | Pendência | Apagar o rascunho do relato no "Sair" quando o menu do perfil (TELA-026) existir (G0025-12). |

## Rastreabilidade com os requisitos de produto

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-O04, RF-O05, RF-O06 | RF-013 | parcial | Sem palavras-chave e sinônimos do item; visitante fora. |
| RF-O07 a RF-O11 | RF-014 | parcial | Sem anexos e sem o desvio "Isso resolveu". |
| RF-O15 | RF-015 | parcial | INC com detalhe; RITM continua com o aviso provisório. |
| RF-O12, RF-O13 | RF-017 | parcial | Só com sessão. |
| RF-O23 a RF-O25 | RF-060 | parcial | Pelo lado do solicitante; o cancelamento pelo agente tem a TELA-130. |
| RF-O19, RF-O20, RF-O11 | RF-086 | parcial | "Não, continua" e "Relatar de novo" pelo portal; a resposta ao e-mail antigo fica com a entrada por e-mail. |
| RF-O21 | RF-093 | parcial | Lado do solicitante. |
| RF-O17, RF-O22 | RF-228 | parcial | INC, sem "No prazo" nem "Atrasado" (RN-310, decisão 8); RITM fica com a PEND-194. |
| RF-O12 | RF-282 | parcial | Navegação por categoria no portal. |
| RF-O12, RF-O13 | RF-283 | parcial | Visibilidade por portal com sessão. |
| RF-O08 | RF-285 | parcial | Sugestão com limite por pessoa (decisão 6), sem o registro do desvio. |
| RF-O03 | RF-404 | parcial | Faixa e selo no portal; demais áreas com as telas delas. |
