# Spec: Console do atendimento, primeira leva (moldura, filas e detalhe do incidente)

| | |
| --- | --- |
| **Spec** | `0023-console-do-atendimento` |
| **Status** | aprovada com condições no G1 (`docs/09-seguranca/revisao-spec-0023.md`), emendada (seção "Emenda do G1"); questões abertas decididas pelo orquestrador em 2026-12-19, por delegação do PO (seção 14) |
| **Autor** | squad da Fase 5 (analista e arquiteto) |
| **Data** | 2026-12-19 |
| **Versão alvo** | 0.23.0 |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7, lucide-react (já no projeto). Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004). A Designer dá o parecer das divergências da seção 8 antes do portão |

---

## 1. Objetivo

Primeira spec de telas do console do atendimento (página `06 Atendimento` do Figma), no modelo das specs 0015, 0018 e 0021. Leva ao código o caminho diário de quem atende, sobre o servidor das specs 0004 (núcleo de registros), 0005 (SLA e filas) e 0010 (nota com artigo), que hoje existe sem tela (P-050, spec 0004 seção 2: "o caso de uso de leitura vem com a primeira tela"):

1. **A moldura do console** e a guarda por papel (agente, coordenador, gestor de mudanças), reduzida ao que existe nesta leva, como a moldura da administração da spec 0021.
2. **TELA-100 Visão geral do agente** (`/atendimento`, SD-055).
3. **TELA-101 Fila por equipe** (`/filas/...`): do meu grupo, sem responsável, atribuídos a mim, minhas tarefas e a fila de um grupo, com filtros na query string, ordenação por lista fechada e paginação por cursor.
4. **TELA-106 Detalhe do incidente** (`/incidentes/INC...`): cabeçalho, resumo, abas Detalhes, Tarefas, Atividade (linha do tempo e editor de nota pública e privada), Vínculos (só leitura) e SLA, o menu "Mover para", assumir e atribuir, e os diálogos TELA-132 (espera e resolução), TELA-121 (cancelar) e TELA-123 (tarefa avulsa).

Princípio, o mesmo das specs de telas anteriores: **a tela é casca, a regra está no servidor**. Identidade só por `getClaims()`; papel só por `public.minha_autorizacao()`. Toda gravação passa pelas Server Actions de `app/_acoes/registros.ts` (spec 0004, RF-N17) ou pelas duas novas desta spec; toda leitura passa por um caso de uso, pela camada `lib/dados` e pela RLS da pessoa, com esquema Zod estrito.

### Por que este recorte (e a divisão em 0023 e 0024)

O escopo pedido (moldura, TELA-100, 101, 106 com os diálogos 119, 120, 121, 124, 131, 132 e o menu "Mover para", TELA-112, 125, 115, 123 e 109) não cabe numa leva implementável. A spec 0021 levou três páginas, uma moldura e cinco migrações; aqui são dezesseis telas e diálogos, e mais de dez deles pedem servidor que não existe (seção 6, tabela "O que falta no servidor"). Critério do corte, aplicado tela a tela:

- **Entra na 0023** a tela cuja gravação já existe no servidor e que tem desenho conferível (protótipo HTML em `prototipo-html/telas/` ou diálogo pequeno com quadros listados): moldura, TELA-100, 101, 106 (cinco das sete abas), 121, 123 e 132. O que falta é leitura (quatro RPCs de leitura) e duas gravações pequenas sem regra nova (assumir e classificar).
- **Vai para a 0024** (proposta na seção 15) a tela que pede regra nova no banco (prioridade ajustada, escalonamento, edição e exclusão de nota, menção, propagação ao filho), leitura nova com decisão de produto em aberto (mudança recente no serviço, erro conhecido sugerido) ou que não tem protótipo HTML (TELA-112, 115, 124, 125 e 131): TELA-109, 112, 115, 119, 120, 124, 125, 131, as ações em lote e "Salvar visão" da fila, e as abas Aprovações e Histórico do incidente.

Estimativa da 0023, para conferência do portão: moldura e guarda, meio dia; leituras (migração, `lib/dados`, casos de uso, ensaio), um dia; TELA-100 e TELA-101, um dia; TELA-106 com os diálogos, um dia e meio; e2e e documentação, meio dia. Soma quatro dias e meio, acima do teto de três a quatro dias pedido para a leva, porque a fila e o detalhe dependem das mesmas leituras e separar os dois dobraria a moldura, o falso e o ensaio. Estimativa aceita, sem cortar a TELA-100 (decidido pelo orquestrador em 2026-12-19, por delegação do PO).

## 2. O que já existe e não se repete

- Server Actions `mudarEstado`, `atribuir`, `criarTarefaFilha`, `adicionarNota`, `vincular`, `resolverIncidente` e `cancelar` (`app/_acoes/registros.ts`), com os casos de uso de `lib/casos-de-uso/registros/`, as RPCs de `20261205150100_cria_rpcs_de_registro.sql` (`mudar_estado_registro`, `atribuir_registro`, `criar_tarefa_filha`, `adicionar_nota`, `vincular_registros`, `resolver_incidente`, `cancelar_registro`) e o despacho pós-commit (`after()`, RF-S12).
- `public.contexto_de_acao` (sinais da decisão: `pode_atender`, `pode_ler_interno`, `coordena`, `filhas_abertas`, `versao`), lido por `lerContexto` em `lib/dados/registros.ts`.
- O domínio puro: `decidirTransicao`, `destinosPossiveis` e `aceitaTarefaFilha` (`lib/dominio/registros/maquina.ts`), `decidirNota`, `decidirAtribuicao` e `decidirTarefaFilha` (`regras.ts`), o serializador único (`serializador.ts`, RF-N16, com `notaVisivel` e `serializarRegistro`), as mensagens (`mensagens.ts`) e a matriz de fábrica (`prioridade.ts`).
- A porta TypeScript do relógio e do calendário (`lib/dominio/sla/calendario.ts`: `minutosUteisEntre`, `somarMinutosUteis`, `diasUteisEntre`), provada pelas mesmas fixtures do SQL (`tests/fixtures/sla-casos.json`).
- A RLS de leitura: `tarefas_select` (atalhos 1 a 3 e `pode_ver_tarefa`), o grant por coluna de `tarefas` e a visão `public.tarefas_internas` (prioridade, impacto, ajuste); `notas_publicas_select`, `notas_privadas_select`, `eventos_atividade_select`, `relogios_sla_select`, `vinculos_select`, `participantes_select`, `membros_grupo_select` e `perfis_select` (atendente lê todos os perfis); as tabelas de referência legíveis por todo logado ativo (`<tabela>_select_logado`: `estados_por_tipo`, `motivos_espera`, `codigos_resolucao`, `motivos_cancelamento`, `categorias_registro`, `servicos`, `definicoes_sla`, `calendarios`, `horarios_expediente`, `feriados`, `grupos`).
- `public.minhas_aprovacoes()` (spec 0007), que a TELA-100 só conta.
- A fundação visual das specs 0015 a 0021: `Botao`, `BotaoLink`, `Migalhas`, `Faixa`, `EstadoVazio`, `Esqueleto`, `Icone`, `Selo`, as etiquetas de estado (o tom em `lib/dominio/portal/apresentacao.ts`), `PaginaDeErro`, o diálogo (`components/administracao/dialogo.tsx`), `MensagemDaAcao` e `useMensagemDaLista`, `FocoNoTitulo`, a CSP com nonce que bloqueia, o tema pelo cookie e o e2e contra o Supabase falso.

## 3. Fora de escopo (recortado, com pendência proposta)

- **Para a 0024** (seção 15): TELA-109, 112, 115, 119, 120, 124, 125 e 131; ações em lote e "Salvar visão" (RF-211, RF-201 listas salvas); abas Aprovações e Histórico do incidente; vincular pela tela (a aba Vínculos só lê); pessoas em cópia (RF-190, só leitura aqui); declarar grave (RF-087); atalhos de uma tecla (`N`, `?`, atalhos de nota, RN-773) e a lista de atalhos.
- **Busca global e painel de notificações** (TELA-113 e TELA-114): a barra superior desta leva não tem o campo de busca nem o sino (divergência 2). Ficam para a spec da busca e do feed.
- **Detalhes de RITM, REQ, problema, mudança e tarefa** (TELA-105, 107, 108 e 109): as rotas existem e respondem com a página "em construção" do console (divergência 4), para os links da fila e das abas não quebrarem.
- **Kanban, calendário, central de aprovações, conhecimento interno e painéis** (TELA-102 a 104, 110, 111, 126 a 128, 250 a 253): fora da navegação desta leva.
- **Anexos** (RF-185): continuam recusados até o antivírus (spec 0007).
- **Formatação da nota** (RF-180, negrito, lista, link, código): nesta leva a nota é texto simples, com quebras de linha e escape completo (divergência 9).
- **Página inicial escolhida pela pessoa** (RF-424) e preferência de densidade: `/` leva o atendente ao console pelo padrão do papel (RF-Q03); a escolha é de outra spec.

## 4. Requisitos funcionais

Prefixo desta spec: `RF-Q` e `CT-Q` (as letras F, A, B, N, S, I, C, L, P, K, U, V, W, X, T, Y, Z, E, G, D, H e J estão em uso nas specs 0001 a 0022; R fica livre para a 0024, mas colide com os nomes `R0021-nn` dos pareceres e com os ataques `R`, `S` e `T` do ensaio, por isso a 0024 usa `M`). A letra Q fica com a 0023 (decidido pelo orquestrador em 2026-12-19, por delegação do PO); se outra spec já a tiver tomado, quem troca é a outra.

### Moldura e guarda

- **RF-Q01** As rotas do console ficam no grupo `app/(atendimento)/` (`atendimento/`, `filas/`, `incidentes/`, `requisicoes/`, `tarefas/`, `problemas/`, `mudancas/`, `registros/`), com o layout da moldura em `app/(atendimento)/layout.tsx`. Toda página começa por `sessaoDoAtendimento()` (`app/(atendimento)/_sessao.ts`, `React.cache`), que chama `exigirPapel(['agente', 'coordenador', 'gestor_de_mudancas'])`, ANTES de ler parâmetros ou dados. Nenhum `loading.tsx` acima da guarda nem acima da leitura que decide o 404 (seção 8, divergência 6): o esqueleto vem de `Suspense` dentro da página, depois da guarda.
- **RF-Q02** Quem não tem papel de atendimento (solicitante, administrador e auditor sem um dos três papéis) recebe o 403 renderizado na própria rota pelo `forbidden()` de `exigirPapel` (SD-054, TELA-031), sem trilha nova. O 403 não diz quais papéis faltam.
- **RF-Q03** `/` (`app/page.tsx`): com um dos três papéis, redireciona para `atendimento`; sem eles, segue para o portal como hoje (RN-041 reduzida, divergência 3).
- **RF-Q04** Moldura (`components/atendimento/moldura.tsx`): link "Ir para o conteúdo"; navegação lateral com os itens que existem nesta leva, Atendimento e Filas (com a contagem de "Do meu grupo"), mais "Portal" e, só para quem tem o papel `administrador`, "Administração"; o nome, as iniciais e o papel da pessoa; "Sair" pela Server Action `sair` (`app/_acoes/autenticacao.ts`). A "troca de papel" pedida para a moldura é a troca de área: os links "Portal" (a pessoa como solicitante) e "Administração"; o papel efetivo não se escolhe, vem sempre de `minha_autorizacao()`. Item atual com `aria-current="page"`. De 1024 a 1279 px a navegação recolhe para ícones com nome acessível; abaixo de 1024 px vira folha lateral aberta pelo botão de menu, por `<details>` sem script próprio (como a moldura do portal). A barra superior desta leva tem só o título da área e o botão de menu (divergência 2).
- **RF-Q05** Rotas sem tela nesta leva (`requisicao`, `tarefa`, `problema`, `mudanca`, `/requisicoes/[numero]` e afins) respondem, depois da guarda e de conferir que a pessoa vê o registro (senão 404), com o `EstadoVazio` "Esta página chega na próxima versão." e o resumo do registro (número, título, estado e grupo), mais "Voltar para a fila" (divergência 4).
- **RF-Q06** Resolvedor `/registros/[numero]` (SD-061): 308 para a rota canônica pelo prefixo do número (`INC` para `incidentes`; `REQ` e `RITM` para `requisicoes`; `SCTASK`, `ITASK`, `PTASK` e `CTASK` para `tarefas`; `PRB` para `problemas`; `CHG` para `mudancas`), sem ler o banco; número fora do padrão, 404. Nas páginas de detalhe e no resolvedor, o número em minúsculas ou misto que casa com o padrão vai por `permanentRedirect` (308) para a forma em maiúsculas (SD-028 na página; o tratamento no `proxy.ts` fica pendente, divergência 5).

### TELA-100 Visão geral do agente

- **RF-Q07** `atendimento` (`/atendimento`): título "Seu dia, <primeiro nome>"; aviso no topo quando há registro da pessoa ou do grupo que vence na próxima hora ("3 registros vencem na próxima hora", com link para a fila filtrada); cinco indicadores, cada um link para a fila já filtrada: Vencem na próxima hora, Com SLA violado, Atribuídos a mim, Minhas tarefas abertas, Aprovações pendentes (este último sem destino nesta leva: número sem link, divergência 4); três blocos, cada um com até 5 linhas e o link "Ver todos": "O que vence primeiro" (atribuídos a mim, por prazo de SLA), "SLA em risco" (do meu grupo) e "Minhas tarefas". Cada bloco carrega em `Suspense` próprio e, se falha, mostra só ele o erro com "Tentar de novo" (H9); vazio explica o que apareceria ali (H10). Foco inicial no título.

### TELA-101 Fila por equipe

- **RF-Q08** Rotas: `filas` (`/filas`, redireciona para `filas.do-meu-grupo`), `filas.do-meu-grupo` (`/filas/do-meu-grupo`, com `?responsavel=nenhum` para "Sem responsável"), `filas.atribuidos-a-mim`, `filas.minhas-tarefas` e `filas.grupo` (`/filas/grupos/[grupo]`, id numérico). Abas Do meu grupo, Sem responsável, Atribuídos a mim e Minhas tarefas, com a contagem de cada uma (RN-712).
- **RF-Q09** Colunas: número (o único link da linha, H5), assunto, estado, prioridade, prazo de SLA e responsável ("Sem responsável" no lugar do vazio); na linha, o selo "Incidente grave" e "1 tarefa aberta" quando houver. Abaixo de 768 px cada linha vira cartão com os mesmos dados. Teclado: Tab chega à tabela; o número é o alvo; setas não são capturadas nesta leva (sem seleção, divergência 7).
- **RF-Q10** Filtros na query string, compartilháveis (RF-201): `tipo` (incidente, item, tarefa, problema, mudança; padrão incidentes, itens e tarefas), `estado` (`abertos`, padrão; `encerrados`; `todos`), `prioridade` (`P1` a `P4`, vários) e `sla` (`em-dia`, `em-risco`, `violado`, `pausado`, `sem-prazo`). Cada filtro ativo é uma ficha removível; "Limpar filtros". Valor desconhecido é descartado sem erro e a ficha não aparece.
- **RF-Q11** Ordenação por lista fechada no servidor (RN-712, RNF-028): `ordenar` em `prazo` (padrão: prazo do relógio em curso mais próximo, depois prioridade, depois `criado_em` mais antigo; sem relógio em curso vai para o fim do nível de prioridade), `prioridade`, `numero`, `atualizado` e `estado`, com `sentido` `asc` ou `desc`. Valor fora da lista volta ao padrão sem erro (critério do RF-201 com `ordenar=senha_hash`). Cabeçalho ordenável com `aria-sort` e a seta.
- **RF-Q12** Paginação por cursor (RN-713): 50 linhas; "Mostrando 50 de 132 registros" e "Carregar mais 50", que acrescenta as linhas seguintes pela Server Action de leitura `lerMaisDaFila` sem mover o foco (anúncio em região viva educada: "50 registros carregados"). O total é exato até 1.000 e "mais de 1.000" acima disso.
- **RF-Q13** Estados: carregando (esqueleto no formato da tabela), vazio por fila (Atribuídos a mim vazio aponta a fila do grupo), sem resultados (oferece limpar os filtros), erro (diz que os filtros foram mantidos, "Tentar de novo") e fora do grupo (`/filas/grupos/[grupo]` de um grupo de que a pessoa não é membro, nem pela hierarquia: "Você não faz parte deste grupo." e nenhuma linha, RF-200). Grupo inexistente ou inativo: 404.

### TELA-106 Detalhe do incidente

- **RF-Q14** `incidente` (`/incidentes/[numero]`). Registro que a pessoa não vê, ou que não é incidente: 404 (SD-010, divergência 1). Registro que a pessoa vê sem leitura interna (atendente que é só o solicitante de um incidente de outro grupo): a página mostra "Você vê este incidente como solicitante." com o link para o portal (`inicio`), sem nenhum dado interno.
- **RF-Q14b** Estados da página: carregando (esqueleto do cabeçalho, do resumo e da aba, em `Suspense` depois da guarda e da leitura que decide o 404); erro da leitura do registro (`error.tsx` do segmento `incidentes/[numero]`, com `PaginaDeErro`, "Tentar de novo" e o id de correlação, sem detalhe do banco, CTRL-045); erro só da linha do tempo ou de uma aba (o bloco mostra o erro e "Tentar de novo", o resto da página continua); aba vazia com o texto do que apareceria ali.
- **RF-Q15** Cabeçalho: número, título, etiquetas de estado e prioridade (com "ajustada" quando `prioridade_ajustada`, só leitura nesta leva), selo "Incidente grave", indicador do relógio mais urgente com texto e ícone ("Vence em 42 min", "Atrasado há 25 min", "Em pausa: usuário", "Cumprido no prazo"). Ação principal: "Assumir" quando sem responsável e a pessoa pode atender; senão "Resolver" quando a transição existe para a pessoa. Menu "Mover para" (RF-Q19) e "Mais ações" com "Cancelar incidente".
- **RF-Q16** Resumo lateral (320 px; abaixo do cabeçalho abaixo de 1024 px; recolhido em 360): solicitante, pessoas em cópia (só nomes), grupo, responsável (com "Atribuir"), canal, categoria, serviço, sistema afetado, aberto em, atualizado em e o SLA.
- **RF-Q17** Abas por link (`?aba=detalhes|tarefas|atividade|vinculos|sla`, padrão `atividade`), com contador só quando maior que zero:
  - **Detalhes**: os campos, com "Editar" para título, descrição, categoria, serviço e sistema afetado (RF-Q24, `classificar_registro`); impacto e urgência só leitura nesta leva (o recálculo da prioridade é da 0024).
  - **Tarefas**: as ITASK do incidente (número, título, grupo, estado, prazo), com "Nova tarefa" (TELA-123) quando `aceitaTarefaFilha`.
  - **Atividade**: a linha do tempo (RF-Q18) e o editor de nota (RF-Q20).
  - **Vínculos**: os vínculos que a pessoa vê (tipo, número, título, estado), só leitura.
  - **SLA**: cada relógio com métrica, definição aplicada, início, vencimento, consumido de meta, pausas (com "Pausado desde 14:32"), situação com texto e ícone (RF-234) e "Por que esta definição": os critérios da definição que casaram (tipo, prioridade e item), sem a ordem de desempate (RF-225 parcial, PEND proposta).
- **RF-Q18** Linha do tempo (RF-183): notas públicas e privadas e eventos de atividade, da mais nova para a mais antiga, com o filtro Tudo, Só notas e Só mudanças, e "Carregar anteriores" (cursor, 30 por vez). Nota pública e nota privada se distinguem por cinco sinais que não dependem de cor (rótulo escrito "Nota pública" ou "Nota privada", ícone, faixa lateral, borda contínua ou tracejada, fundo). Eventos automáticos são linhas discretas com o resumo do evento e o ator. Nota excluída ou oculta aparece como marcador ("Nota excluída por <autor> às 10:05") só para quem lê o interno, como a RLS já devolve. Datas em `America/Sao_Paulo` (`FUSO_DA_INSTALACAO`).
- **RF-Q19** "Mover para": lista só os destinos válidos para a pessoa naquele estado (`destinosPossiveis` filtrado por `decidirTransicao` com os sinais de `contexto_de_acao` e sem os dados que o diálogo pede), cada um com o motivo quando desabilitado. Destino que pede dado abre o diálogo antes de gravar: `em_espera` (TELA-132 espera), `resolvido` (TELA-132 resolução), `cancelado` (TELA-121), `em_atendimento` vindo de `resolvido` (reabertura, diálogo de motivo no padrão da TELA-132, divergência 10). Os demais gravam direto por `mudarEstado`.
- **RF-Q20** Editor de nota (RF-180, RF-181, RN-350, RN-352): abre em "Nota privada"; as abas "Nota privada" e "Resposta ao solicitante" trocam fundo, borda (tracejada na privada), ícone, aviso de quem vai ler e o texto do botão ("Salvar nota privada" ou "Enviar resposta para Carla Mendes e 1 pessoa em cópia"); a escolha nunca muda sozinha; o rascunho de cada destino fica só em memória da página (divergência 8); `Ctrl` + `Enter` envia; "Resposta ao solicitante" desabilitada, com o motivo, em incidente encerrado (RN-011). A nota pública que cita artigo que o solicitante não abriria volta com a mensagem do domínio (spec 0010, RF-K13). Erro ao salvar mantém o texto e oferece tentar de novo.
- **RF-Q21** Diálogos (no padrão do diálogo da spec 0021, fora do `<form>` da tela, foco preso e devolvido, `aria-modal`, largura `modal/largura-media`; folha inferior abaixo de 768 px):
  - **TELA-132 espera**: os cinco motivos ativos de `motivos_espera`, cada um dizendo se pausa o SLA (`pausa_sla`); "Outro" pede texto (mínimo 10 caracteres), gravado como nota privada na mesma transação ("Motivo da espera: ..."); a faixa diz quanto falta e se o relógio para; pergunta opcional ao solicitante, gravada em seguida como nota pública por `adicionarNota`, com a resposta parcial se ela falhar (divergência 11).
  - **TELA-132 resolução**: código de resolução ativo do tipo (sem `duplicado` e `resolvido_pela_origem`), categoria (só quando o incidente não tem, gravada antes por `classificarRegistro`, com a resposta parcial se a resolução falhar, divergência 12) e solução (20 a 5.000 caracteres, com contador), que vai como resposta ao solicitante; tarefa aberta bloqueia, nomeia a ITASK e oferece "Abrir a ITASK..." (RN-160, RN-162).
  - **TELA-121 cancelar**: motivo da lista fechada de `motivos_cancelamento` ativos do tipo e observação opcional (até 1.000); avisa que o solicitante recebe o motivo e que o SLA para; erro diz que nada foi alterado e mantém o que foi digitado.
  - **Atribuir**: grupo (ativos) e responsável opcional (membros ativos do grupo escolhido, lidos de `membros_grupo`), motivo obrigatório quando o grupo muda (RN-008); quando a pessoa deixa de ver o registro (`visivel` falso), a página volta para a fila com a mensagem "INC... foi para <grupo>." (divergência 13, sem quadro próprio).
  - **TELA-123 nova tarefa**: título, descrição, grupo, responsável opcional; o texto diz que a tarefa não altera o modelo; erro junto do campo ("Escolha o grupo que vai fazer a tarefa."). Sem o campo "Posição" (divergência 14).
- **RF-Q22** Assumir (RF-202): botão "Assumir" no cabeçalho, pela Server Action `assumir` (RPC `assumir_registro`, RF-Q25). Se outra pessoa assumiu antes, a faixa diz "Já assumido por Rafael Souza." e a página relê o registro; se a pessoa já é a responsável, nada muda.
- **RF-Q23** Conflito de versão (RN-018, SD-012): a gravação com versão velha não altera nada; a faixa diz "INC0004512 foi alterado por Juliana Prado às 10:42. Confira e tente de novo.", com o autor e a hora do último evento de atividade relido, a página relê o registro e o diálogo ou o editor mantém o que foi digitado.

### Servidor que falta (migrações e camadas)

- **RF-Q24** `public.classificar_registro(p_tarefa_id bigint, p_versao integer, p_titulo text, p_descricao text, p_categoria_id bigint, p_servico_id bigint, p_sistemas_afetados text, p_id_correlacao uuid default null) returns jsonb`, `security invoker`: trava a linha (`for update`), confere a versão (`40001`), recusa nada mudou (`22023`) e grava só essas cinco colunas (grant de update já existe; a RLS `tarefas_update` decide quem). Devolve `{id, versao}`. A trilha é a do gatilho `trg_auditoria_tarefas`; a linha do tempo não ganha evento de campo nesta leva (tipo de evento novo é da 0024). Categoria de tipo diferente do registro ou inativa: `22023`.
- **RF-Q25** `public.assumir_registro(p_tarefa_id bigint, p_id_correlacao uuid default null) returns jsonb`, `security invoker`. A gravação segue o modelo de `atribuir_registro` (invoker, `for update`, o grant de update por coluna, que já cobre `responsavel_id` e `estado`, e os efeitos pelos gatilhos de `public.tarefas` que já existem: `trg_tarefas_transicao` para a aresta, `trg_tarefas_eventos` para o evento, `trg_tarefas_sla_alterar` para o relógio e `trg_auditoria_tarefas` para a trilha; a reserva do outbox, como nas RPCs da spec 0004, a conferir na implementação); as respostas `ja_responsavel` e `ja_assumido` vêm de `assumir_pelo_chat`, sem o preparo do chat. A função confere `eh_atendente`, `pode_atender_tarefa` e `pessoa_no_grupo(grupo, auth.uid())` (`42501`), trava a linha, recusa registro encerrado (`23514`), devolve `{resultado: 'ja_responsavel'}` ou `{resultado: 'ja_assumido', responsavel_id}` sem alterar e, sem responsável, grava `responsavel_id = auth.uid()` e leva `novo`, `aberto` ou `aberta` a `em_atendimento` (RF-081), devolvendo `{resultado: 'assumido', id, versao}`. Não recebe versão: assumir não falha por edição alheia, e a corrida decide pelo `for update` (vale o primeiro, RF-202).
- **RF-Q26** Leituras novas, todas `stable security invoker set search_path = ''`, executáveis só por `authenticated` (revogadas de `public` e `anon`), com a guarda na primeira linha (`auth.uid()` nulo, `privado.usuario_ativo()`, `privado.mfa_satisfeito()` ou `privado.eh_atendente()` falso: `42501`) e a RLS decidindo as linhas:
  - `public.ler_fila_do_atendimento(p_fila text, p_grupo_id bigint, p_filtros jsonb, p_ordem text, p_sentido text, p_cursor jsonb, p_limite integer) returns jsonb`: `p_fila` em `do_meu_grupo`, `sem_responsavel`, `atribuidos_a_mim`, `minhas_tarefas` e `grupo`; `p_ordem` e `p_sentido` só da lista fechada (fora dela, `22023`; o TypeScript corrige para o padrão antes de chamar, RF-Q11), montados por `case` com colunas fixas, nunca por `format('%I')` com o texto de quem chama; `p_limite` de 1 a 100. "Meu grupo" é `grupo_atribuido_id = any (privado.meus_grupos())`; a fila `grupo` devolve `fora_do_grupo: true` e nenhuma linha quando `p_grupo_id` não está em `privado.meus_grupos()`. Cada linha: `id`, `numero`, `tipo`, `titulo`, `estado`, `prioridade` (de `tarefas_internas`), `grupo_id`, `responsavel_id`, `responsavel_nome`, `incidente_grave`, `filhas_abertas`, `atualizado_em`, `criado_em` e o relógio principal (`relogio`: `estado`, `prazo_em`, `pausado_desde`, `consumido_minutos`, `meta_minutos`, `ultimo_reinicio_em`, `calendario_id`, `metrica`, `ultimo_alerta_percentual`, ou nulo). Relógio principal: o de nível `tarefa` para tarefas e o de `resolucao` para os demais, o em curso antes do pausado antes do encerrado. Devolve `{linhas, total, total_limitado, cursor}`; `total` conta até 1.001.
  - `public.resumo_do_atendimento() returns jsonb`: as contagens `do_meu_grupo`, `sem_responsavel`, `atribuidos_a_mim`, `minhas_tarefas`, `vencem_na_proxima_hora` (relógio em curso com `prazo_em` até `now() + 1 hora`, da pessoa ou do grupo) e `sla_violado`, cada uma limitada a 1.001.
  - `public.ler_registro_do_atendimento(p_numero text) returns jsonb`: nulo quando a pessoa não vê o registro; `{pode_ler_interno: false, id, numero, tipo}` quando vê sem leitura interna; senão o registro (colunas de `tarefas`, as de `tarefas_internas`, a extensão de `incidentes`, os nomes do solicitante, do responsável, de quem abriu e do grupo, categoria e serviço, pessoas em cópia), os relógios (com a definição: nome, métrica, prioridade, item, calendário), as filhas, os vínculos visíveis e as contagens das abas.
  - `public.ler_atividade_do_registro(p_tarefa_id bigint, p_filtro text, p_antes jsonb, p_limite integer) returns jsonb`: união de `notas_publicas`, `notas_privadas` e `eventos_atividade` sem os tipos `nota_publica` e `nota_privada` (a nota em si já entra), cada item com `tipo`, `id`, `criado_em`, `ator_id`, `ator_nome`, `corpo` (só nas notas, `null` na nota excluída ou oculta), `editada_em`, `excluida_em`, `oculta_em` e `resumo` (só nos eventos); `p_filtro` em `tudo`, `notas` e `mudancas`; cursor por `(criado_em, tipo, id)`; até 50.
- **RF-Q27** `lib/dados/atendimento.ts` (esquemas Zod estritos das quatro leituras e das duas gravações, SQLSTATE traduzido como em `lib/dados/registros.ts`), `lib/casos-de-uso/atendimento/` (fila, resumo, registro, atividade, assumir, classificar) e `lib/dominio/atendimento/` (puro, sem Zod nos módulos que a tela importa: parse da query string da fila, a lista fechada de ordenação, o texto do relógio, o texto do botão do editor, os destinos do "Mover para"). O registro lido passa por `serializarRegistro` com o leitor de `pode_ler_interno` antes de chegar à página, e cada nota por `notaVisivel`.
- **RF-Q28** Texto do relógio pela porta TypeScript (`lib/dominio/sla/calendario.ts`): "Vence em" e "Atrasado há" em minutos úteis do calendário da definição (`minutosUteisEntre` entre agora e `prazo_em`), em horas e minutos até 24 horas úteis e em dias úteis acima ("Vence em 2 dias úteis"); "em risco" quando o relógio em curso passou de 75% da meta (RN-742), calculado na hora pela porta. Os calendários de uma página são lidos uma vez (`calendarios`, `horarios_expediente`, `feriados` pela Data API). O filtro `sla=em-risco` e o indicador "SLA em risco" do servidor usam a marca do tique (`ultimo_alerta_percentual >= 75`), com o atraso de até um tique (divergência 15).
- **RF-Q29** Server Actions novas em `app/_acoes/atendimento.ts`: `assumir`, `classificarRegistro` (as duas com `exigirPapel(ATENDENTES)`, Zod e o despacho pós-commit como as de `registros.ts`), `lerMaisDaFila` e `lerMaisAtividade` (leitura por POST, com o mesmo Zod da página). Nenhuma mensagem do banco chega ao retorno (CTRL-045).

## 5. Requisitos não funcionais

- Renderização dinâmica (nonce): nada muda em `app/layout.tsx`.
- Densidade compacta em 1280 e 1536; confortável abaixo de 768 px, com alvos de 44 px. 360 px sem rolagem lateral; 1280 como no protótipo (`tela-100`, `tela-101`, `tela-106-*`, `tela-123-*` e `tela-132-*` de `prototipo-html/telas/`).
- Leituras da página em paralelo depois da guarda; a fila e a linha do tempo nunca em laço por linha (nenhuma consulta por registro além das quatro RPCs e dos calendários).
- `lib/dominio/atendimento/` coberto a 100% (linhas, ramos, funções) por `npm run test:cobertura`.
- `prefers-reduced-motion`: sem animação além da opacidade.

### Acessibilidade (WCAG 2.2 AA)

- O axe roda sem violação na TELA-100, na TELA-101 (tabela e cartões), na TELA-106 (cada aba) e em cada diálogo aberto (CT-Q10 a CT-Q13), com o `<title>` presente e parado (PEND-169).
- Um `<main>` por página, `h1` único com o foco na troca de rota (`FocoNoTitulo`), migalhas com `aria-label`, abas como links com `aria-current`, cabeçalhos ordenáveis com `aria-sort`, tabela com `<caption>` visualmente oculta.
- Estado, prioridade e SLA nunca só por cor: texto e ícone em cada indicador; nota pública e privada pelos cinco sinais (RF-Q18).
- Diálogos: `role="dialog"`, `aria-modal`, título ligado por `aria-labelledby`, foco no primeiro campo, preso enquanto aberto e devolvido ao botão que abriu; `Esc` fecha sem gravar.
- Mensagens das ações por `MensagemDaAcao` (regiões vivas sempre montadas); "Carregar mais" e "Carregar anteriores" anunciam a quantidade sem mover o foco.
- Alvos de 44 px abaixo de 768 px; contraste conferido nos dois temas.

## 6. Modelo de dados

Duas migrações, aditivas, sem tabela nova, sem coluna nova e sem mudança de dados; o código da 0.21.3 roda sobre elas sem mudança (R10):

| Migração | Conteúdo |
| --- | --- |
| `20261226100000_cria_leituras_do_atendimento.sql` | `public.ler_fila_do_atendimento`, `public.resumo_do_atendimento`, `public.ler_registro_do_atendimento`, `public.ler_atividade_do_registro` (RF-Q26), com os grants |
| `20261226100100_cria_assumir_e_classificar.sql` | `public.assumir_registro` (RF-Q25), `public.classificar_registro` (RF-Q24), com os grants |

Nenhuma função nova em `privado`; as que as leituras chamam (`usuario_ativo`, `mfa_satisfeito`, `eh_atendente`, `meus_grupos`, `pode_atender_tarefa`, `pessoa_no_grupo`) já são executáveis por `authenticated` (conferido: o `grant` de `20261205120500`, linhas 599 a 606, e o de `pessoa_no_grupo` em `20261205150100`, linha 67); a ATD09 confere por OID que nenhuma `privado` ganhou grant, e as listas fechadas PRV12d e PRV12e não mudam. Nenhum índice novo nesta leva: `idx_tarefas_fila` e `idx_tarefas_responsavel` cobrem os filtros; o plano da fila com mil registros por grupo é medido no ensaio (ATD10, a verificar num projeto).

### O que falta no servidor, tela a tela

Conferido no código e nas migrações em 2026-12-19 (`grep` das funções de `public` em `supabase/migrations/`, as RPCs de `20261205150100`, os grants de `20261205120900` e as políticas citadas na seção 2).

| Tela | Existe | Falta | Onde entra |
| --- | --- | --- | --- |
| Moldura e guarda | `exigirPapel`, `forbidden()`, `sair` | nada no banco; `sessaoDoAtendimento`, as rotas em `lib/rotas.ts`, `/` por papel | 0023 |
| TELA-100 | `minhas_aprovacoes` | contagens e as três listas curtas (`resumo_do_atendimento`, `ler_fila_do_atendimento`) | 0023 |
| TELA-101 | RLS de `tarefas` | leitura da fila com prioridade (fora do grant de coluna, só em `tarefas_internas`), relógio, ordenação fechada, cursor e total | 0023 |
| TELA-101 lote e "Salvar visão" | `atribuir_registro` unitário, tabela `visoes_salvas` | ação em lote com resultado por registro (RN-714); leitura e gravação das visões | 0024 |
| TELA-106 leitura | `contexto_de_acao`, serializador | leitura do registro e da linha do tempo (spec 0004 adiou) | 0023 |
| TELA-106 Detalhes | grant de update das colunas | RPC de edição com versão (`classificar_registro`); impacto e urgência com recálculo da prioridade e do SLA (RF-230) | 0023 (classificação); 0024 (impacto e urgência) |
| TELA-106 Assumir | `assumir_pelo_chat` (só pelo chat: `privado.chat_preparar` exige a origem do chat) | `assumir_registro` para a sessão web | 0023 |
| TELA-106 Aprovações e Histórico | `aprovacoes`, `auditoria` | leituras e o desenho do Histórico | 0024 |
| TELA-119 | colunas `prioridade_ajustada` e `motivo_ajuste_prioridade` | RPC de ajuste e de "Voltar à calculada" (fora do grant de update), recálculo do SLA, evento `prioridade_alterada` com o motivo, a regra do coordenador e do gestor de mudanças (RN-302) | 0024 |
| TELA-120 | `regras_escalonamento` (automático) | RPC de escalonamento hierárquico e funcional, tipo de evento novo (o `check` de `eventos_atividade.tipo_evento` não tem), aviso ao coordenador e ao gestor, selo "Escalado" | 0024 |
| TELA-121 | `cancelar_registro` | nada | 0023 |
| TELA-123 | `criar_tarefa_filha` | posição (paralela ou nova etapa ao fim, RF-163) | 0023 sem posição; posição na 0024 |
| TELA-124 | colunas `editada_em`, `excluida_em`, `versoes_notas_privadas` e o gatilho da versão | RPCs de editar e excluir (só grant de insert), prazo de 15 minutos (RN-364), menção (parse, acesso, aviso, evento), "enviar também aos filhos" e a propagação da resolução ao filho (RF-089, spec 0004 adiou) | 0024 |
| TELA-125 | vínculo `causado_por`, `servicos_mudanca` | leitura da mudança fechada nas últimas 48 h no serviço e a decisão de quem a vê (seção 14, questão 2) | 0024 |
| TELA-131 | `sugerir_artigos`, `vincular_artigo` | leitura do erro conhecido do serviço para o incidente e o envio da solução de contorno como resposta | 0024 |
| TELA-132 | `mudar_estado_registro`, `resolver_incidente`, `motivos_espera`, `codigos_resolucao` | texto do "Outro" (vai como nota privada); pergunta ao solicitante na mesma transação | 0023 (com a divergência 11) |
| TELA-112 | `registrar_incidente` | canal (a RPC grava `agente` fixo e o `check` não tem `presencial`), busca de pessoas para o solicitante (`buscar_pessoas` não existe, PEND-120), grupo sugerido pelo serviço (PEND-091) | 0024 |
| TELA-115 | | página de confirmação (SD-062) sobre `assumir_registro` | 0024 |
| TELA-109 | `resumo_tarefas_irmas` | a mesma leitura do registro com o cartão do pai e as variáveis do RITM | 0024 |

### Ensaio e provas de regressão

`qa/banco/atendimento.sql` (prefixo de caso `ATD`, prefixo de UUID `c2400000`, e-mails por `teste.em`), só no modo de migrações e só se `20261226100000` está na pasta, depois de `ultimo-administrador.sql` e antes de `configuracao.sql`:

- **ATD01** a fila do grupo devolve só registros dos grupos da pessoa, na ordem de RN-712 (o P2 que vence em 40 min antes do P3 que vence em 3 h), com o cursor sem repetir nem pular linha entre páginas.
- **ATD02b** caso que só a RLS decide (a função não filtra por ele): a pessoa de demonstração isolada (`perfil_demo_isolado`), membro do grupo, não vê na fila, no resumo, no registro nem na linha do tempo o registro real do grupo (restritiva `_demo_isolado`); e o registro sensível do grupo com `grupo_restrito_id` de outro grupo não aparece para quem não passa pela trava (`passa_trava_sensivel`). A forma exata da fixture sensível é conferida na implementação contra `privado.tarefa_sensivel` (a verificar).
- **ATD02** agente de outro grupo: `grupo` devolve `fora_do_grupo` e zero linhas; `do_meu_grupo` não traz o registro; solicitante sem papel de atendimento recebe `42501` em todas as leituras.
- **ATD03** `p_ordem` e `p_sentido` fora da lista: `22023`, sem erro de SQL dinâmico; `p_limite` fora de 1 a 100: `22023`.
- **ATD04** a linha do tempo para quem não lê o interno (o solicitante pelo atalho 3) não traz nota privada, evento interno nem a contagem deles; `ler_registro_do_atendimento` devolve só `pode_ler_interno: false`.
- **ATD05** nenhuma leitura devolve prioridade, impacto ou motivo do ajuste a quem não passa por `tarefas_internas`.
- **ATD06** `assumir_registro` por duas conexões do `dblink` (`atd_c1`, `atd_c2`, `lock_timeout` de 10 s, a espera da segunda vista em `pg_stat_activity` com a primeira em `pg_blocking_pids`, sem `pg_sleep`): só um responsável; a segunda devolve `ja_assumido` com o id da primeira.
- **ATD07** `assumir_registro` por quem não é membro do grupo: `42501`, nada muda; em registro encerrado: `23514`.
- **ATD08** `classificar_registro` com versão velha: `40001`, nada muda; categoria de outro tipo: `22023`.
- **ATD09** por OID: as seis funções novas são `security invoker`, não executáveis por `anon` nem `service_role`; nenhuma função de `privado` ganhou grant (as contagens de PRV12d e PRV12e continuam 49 e 13).
- **ATD10** medição, não asserção: com 1.000 registros num grupo, o tempo da fila e do resumo e o plano (`explain`) vão para as evidências; nenhum teto nem índice é exigido no ensaio.

Provas novas em `qa/banco/provar-regressao.sh` (a forma fixa das linhas que elas trocam é fixada na implementação e registrada no AGENTS.md, como nas specs anteriores):

| Prova | Sabotagem | Espera falhar |
| --- | --- | --- |
| 101 | `ler_fila_do_atendimento` vira `security definer` | ATD02b, ATD09 |
| 102 | `ler_atividade_do_registro` vira `security definer` | ATD02b, ATD04, ATD09 |
| 103 | tira a conferência da lista fechada e monta a coluna com `format('%I', p_ordem)` no lugar do `case` | ATD03 (a ordem fora da lista deixa de dar `22023`: vira `42703` ou ordena por coluna fora da lista) |
| 104 | `assumir_registro` sem o `for update` e sem a conferência do responsável | ATD06 |
| 105 | `assumir_registro` sem `pessoa_no_grupo` | ATD07 |
| 106 | `classificar_registro` sem a conferência da versão | ATD08 |

## 7. Telas e rotas

| Tela | Rota (nome em `lib/rotas.ts`) | Arquivo |
| --- | --- | --- |
| TELA-100 | `atendimento` `/atendimento` | `app/(atendimento)/atendimento/page.tsx` |
| (redireciona) | `filas` `/filas` | `app/(atendimento)/filas/page.tsx` |
| TELA-101 | `filas.do-meu-grupo` `/filas/do-meu-grupo` | `app/(atendimento)/filas/do-meu-grupo/page.tsx` |
| TELA-101 | `filas.atribuidos-a-mim` `/filas/atribuidos-a-mim` | `app/(atendimento)/filas/atribuidos-a-mim/page.tsx` |
| TELA-101 | `filas.minhas-tarefas` `/filas/minhas-tarefas` (nova, divergência 16) | `app/(atendimento)/filas/minhas-tarefas/page.tsx` |
| TELA-101 | `filas.grupo` `/filas/grupos/[grupo]` | `app/(atendimento)/filas/grupos/[grupo]/page.tsx` |
| TELA-106 e diálogos | `incidente` `/incidentes/[numero]` | `app/(atendimento)/incidentes/[numero]/page.tsx` |
| (em construção) | `requisicao`, `tarefa`, `problema`, `mudanca` | `app/(atendimento)/{requisicoes,tarefas,problemas,mudancas}/[numero]/page.tsx` |
| (resolvedor) | `registro` `/registros/[numero]` | `app/(atendimento)/registros/[numero]/page.tsx` |

`ROTAS_SEM_TELA` não muda. `tests/unit/rotas.test.ts` confere cada pasta. Nenhum arquivo novo em `public/` nem ícone novo em `app/`: o `matcher` do proxy não muda (`tests/unit/proxy-matcher.test.ts`).

## 8. Regras de negócio e divergências

1. **"Sem permissão" do detalhe e do assumir vira 404.** O quadro "sem permissão" da TELA-106 (`48:12521`) diz que o registro é de outro grupo e a quem pedir acesso; o da TELA-115 diz o grupo. Isso confirma que o registro existe para quem não o vê, contra SD-010, RF-083 (404 na chamada direta) e `naoEncontrado()`. Nesta spec: quem não vê o registro recebe o 404 do console; o estado "sem permissão" fica só para quem vê o registro e não pode agir (ações desabilitadas com o motivo). P-349 (decidido pelo orquestrador em 2026-12-19, por delegação do PO): é desvio do design, e a Designer revisa o quadro depois (PEND-372, proposta).
2. **Barra superior sem busca, sem sino e sem "Novo incidente".** Os três levam a telas da 0024 ou de outra spec (TELA-112, 113 e 114). Mostrar o controle sem destino quebra H5; a moldura cresce a cada leva, como a da administração. P-350.
3. **`/` leva o atendente ao console.** RN-041 manda o agente para "Painéis (fila do grupo)" e a RN-765 põe o painel do agente (`/paineis/meu-trabalho`, TELA-252) como padrão de "Painéis"; essa rota ainda não tem tela. SD-055 dá `/atendimento` à TELA-100 como ponto de entrada do console (P-051). Até a página inicial escolhida (RF-424) e os painéis, `/` leva quem tem papel de atendimento a `/atendimento`. P-351 (decidido pelo orquestrador em 2026-12-19, por delegação do PO): vale até existir a página inicial escolhida (RF-424).
4. **Páginas "em construção" para os tipos sem tela** (e "Aprovações pendentes" sem link). Mesmo caminho da P-187 da spec 0015. P-352.
5. **Número em maiúsculas pela página, não pelo proxy.** SD-028 pede o 308 no `proxy.ts` para todo segmento com número. Nesta spec a página de detalhe e o resolvedor fazem o `permanentRedirect` (conferido em `node_modules/next/dist/docs/app/api-reference/functions/permanentRedirect.md`, Next 16.5.0); o proxy fica como pendência proposta, para não mexer no `matcher` nem na reescrita de `/administracao` nesta leva.
6. **Sem `loading.tsx` acima da guarda e do 404.** AGENTS.md registra que `notFound()` numa página sob `loading.tsx` sai com status 200; o mesmo vale para `forbidden()` (a verificar no e2e, CT-Q15). O esqueleto vem de `Suspense` dentro da página, depois da guarda e da leitura que decide o 404; o e2e confere o status 403 e 404 e o corpo.
7. **Fila sem seleção.** A coluna de seleção e a barra de lote saem junto com as ações em lote (0024). "Atribuir a mim" de várias linhas também; uma por vez pelo detalhe.
8. **Rascunho só em memória.** O design guarda o rascunho por destino; guardar texto de nota privada em `localStorage` ou `sessionStorage` deixaria o conteúdo no navegador depois de sair (RF-182). Nesta spec o rascunho vive no estado da página e some ao recarregar (decidido pelo orquestrador em 2026-12-19, por delegação do PO). Não há gravação intermediária: ao sair com texto não enviado, a página avisa pelo `beforeunload` do navegador (sem texto próprio, que os navegadores ignoram). P-353.
9. **Nota em texto simples.** O RF-180 pede formatação básica sanitizada no servidor. O renderizador de Markdown com escape completo existe para artigos (`lib/dominio/conhecimento/markdown.ts`), mas a nota de integração e de e-mail já é texto; aplicar Markdown às notas muda o que o solicitante lê no portal e no e-mail. Nesta spec: texto simples com escape e quebras de linha. Pendência proposta.
10. **Reabertura com diálogo de motivo sem quadro.** `resolvido` para `em_atendimento` exige nota (RF-N03). Sem quadro próprio, o diálogo segue o da espera (TELA-132), com o campo de motivo (mínimo 10) e o botão "Reabrir".
11. **Espera "Outro" e pergunta ao solicitante.** `mudar_estado_registro` grava uma nota só. O texto do "Outro" vai como nota privada na transação da espera; a pergunta ao solicitante, quando preenchida, sai em seguida por `adicionarNota`. Aceito como divergência (decidido pelo orquestrador em 2026-12-19, por delegação do PO), com duas garantias: o estado intermediário é válido (incidente em espera, com o motivo gravado, sem pergunta; nada fica pela metade numa gravação) e, se a segunda gravação falhar, a resposta é parcial como o "Salvar alterações" da spec 0021: a faixa diz o que foi gravado e o que não foi ("O incidente está em espera. A pergunta ao solicitante não foi enviada; o texto continua abaixo para enviar de novo."), o diálogo fecha a parte gravada e o editor recebe a pergunta como resposta ao solicitante, sem perder o texto. A atomicidade fica como PEND-367 (CT-Q17).
12. **Categoria na resolução em dois passos.** `resolver_incidente` não recebe categoria e exige categoria preenchida (RN-155). O diálogo grava a categoria por `classificar_registro` e resolve com a versão nova; aceito como divergência (decidido pelo orquestrador em 2026-12-19, por delegação do PO). O estado intermediário é válido (incidente classificado e ainda aberto; categoria é campo comum de edição) e, se a resolução falhar, a resposta é parcial: a faixa diz "A categoria foi gravada. O incidente não foi resolvido: <motivo>.", o diálogo continua aberto com o código e a solução digitados e a versão relida, pronto para tentar de novo (CT-Q17).
13. **Atribuir sem quadro próprio.** O diálogo de atribuição não foi desenhado (a TELA-101 só cita "Atribuir a alguém" na barra de lote). Usa os campos e o padrão de erro da TELA-123.
14. **Tarefa avulsa sem posição.** `criar_tarefa_filha` não tem posição; a ITASK nasce paralela. O campo "Posição" do quadro sai. Pendência proposta.
15. **"Em risco" do filtro pela marca do tique.** Filtrar em SQL por "75% da meta em minutos úteis" pede `privado.minutos_uteis_entre`, revogada da sessão. As leituras são `security invoker` (a RLS decide as linhas) e não ganham grant em `privado`: o filtro e as contagens usam `ultimo_alerta_percentual >= 75`, gravado pelo tique, e a tela calcula o texto na hora pela porta TypeScript. Entre dois tiques, a linha pode aparecer "em risco" no texto e não no filtro. O atraso é declarado na tela: a ficha do filtro "SLA em risco" e o bloco "SLA em risco" da TELA-100 trazem a nota "Atualizado a cada passada do agendador; pode levar alguns minutos para aparecer." (texto em `lib/dominio/atendimento/`, sem número fixo de minutos, porque o intervalo do tique é configuração). Definição sem marco de 75% nunca entra no filtro (PEND-369). P-354 (decidido pelo orquestrador em 2026-12-19, por delegação do PO).
16. **"Minhas tarefas" com rota própria.** SD-055 não tem `/filas/minhas-tarefas` nem "Sem responsável". A primeira ganha rota (RF-171); a segunda é a fila do grupo com `?responsavel=nenhum`. O SD-055 é atualizado na implementação.
17. **Mapa de telas, seção 2.1.** A divergência da TELA-100 já foi resolvida no SD-055 (P-051); o texto do mapa está desatualizado. Esta spec não edita `docs/11-design`: pendência proposta para a Designer.
18. **Prioridade só leitura.** Impacto, urgência e o ajuste da prioridade ficam só leitura até a 0024 (RF-221, RF-230).

## 9. Segurança

- Toda página e Server Action do console começa pela guarda (`sessaoDoAtendimento` ou `exigirPapel(ATENDENTES)`) antes de ler parâmetros ou dados; 403 para quem não tem o papel; 404 para registro que a pessoa não vê, sem dizer se existe.
- Leituras `security invoker`: a RLS da pessoa decide as linhas; a prioridade só sai por `tarefas_internas`, que filtra por MFA, papel e `pode_ver_tarefa`. Nenhuma função de `privado` ganha grant (ATD09).
- Ordenação e filtros por lista fechada no TypeScript e no banco; nenhum texto de quem chama vira identificador de SQL (Prova 103).
- Nota privada (R-001, RF-182): a linha do tempo só traz o que a RLS devolve; o serializador corta de novo (`notaVisivel`); o rascunho não vai para armazenamento do navegador (divergência 8); a pergunta ao solicitante e a resposta nunca usam o texto da nota privada.
- Gravações pelas Server Actions com a conferência de Origin do Next (CTRL-023); versão conferida no banco (`40001`); mensagens só do domínio (CTRL-045); despacho pós-commit pelas reservas do tique.
- Corrida do assumir decidida pelo `for update` no banco (ATD06), nunca no TypeScript.
- CSP: nenhum atributo `style`, nenhum `next/image`, nenhum script inline (`tests/unit/telas-tema.test.ts`); Client Component não importa valor de módulo com Zod (`lib/dominio/atendimento/` separa os módulos da tela).

## 10. Critérios de aceite

- **Dado** Rafael Souza, agente do Service Desk N1, **Quando** entra pelo `/`, **Então** vai para `/atendimento` e vê "Seu dia, Rafael", os cinco indicadores e os três blocos.
- **Dado** Carla Mendes, só solicitante, **Quando** abre `/filas/do-meu-grupo` ou `/incidentes/INC0004512`, **Então** recebe o 403 da própria rota, sem nenhum dado do registro.
- **Dado** o Service Desk N1 com o INC0004512 (P2, vence em 40 min) e o INC0004514 (P3, vence em 3 h), **Quando** Rafael abre "Do meu grupo", **Então** o INC0004512 aparece antes do INC0004514.
- **Dado** a URL `/filas/do-meu-grupo?ordenar=senha_hash`, **Quando** a página carrega, **Então** a ordenação é a padrão e nenhum erro aparece.
- **Dado** a fila com 132 registros, **Quando** Rafael abre a fila, **Então** vê 50 linhas, "Mostrando 50 de 132 registros" e "Carregar mais 50"; ao carregar mais, vê 100 sem repetição.
- **Dado** a agente Fernanda, de outro grupo, **Quando** abre `/filas/grupos/<id do Service Desk N1>`, **Então** vê "Você não faz parte deste grupo." e nenhuma linha.
- **Dado** o INC0004527 sem responsável, **Quando** Rafael e Débora clicam "Assumir" quase juntos, **Então** o incidente fica com quem chegou primeiro e o outro vê "Já assumido por <nome>.", sem sobrescrita.
- **Dado** Rafael no INC0004512, **Quando** escreve com a aba "Nota privada" e envia, **Então** a nota aparece com o rótulo, o cadeado, a borda tracejada e o fundo da nota privada, e Carla não a vê no portal.
- **Dado** a aba "Resposta ao solicitante", **Quando** Rafael olha o botão, **Então** lê "Enviar resposta para Carla Mendes e 1 pessoa em cópia".
- **Dado** o INC0004512 com a ITASK0000733 aberta, **Quando** Rafael escolhe "Mover para" e "Resolvido", **Então** o diálogo de resolução diz que a ITASK0000733 está aberta e oferece abri-la, sem gravar.
- **Dado** o INC0004512 na versão 6 aberto em duas abas, **Quando** Juliana muda o estado na primeira e Rafael, na segunda, tenta colocar em espera, **Então** nada muda na segunda, a faixa diz "INC0004512 foi alterado por Juliana Prado às 10:42. Confira e tente de novo." e o motivo escolhido continua no diálogo.
- **Dado** `/incidentes/inc0004512`, **Quando** a página é pedida, **Então** responde 308 para `/incidentes/INC0004512`.

## 11. Casos de teste

| Caso | O que prova | Tipo | Onde |
| --- | --- | --- | --- |
| CT-Q01 | Parse da query string da fila: tipos, estados, prioridades e SLA conhecidos entram; desconhecidos saem sem erro; ordenação fora da lista volta ao padrão | Unitário | `tests/unit/atendimento-dominio.test.ts` |
| CT-Q02 | Texto do relógio pela porta TypeScript com as fixtures de `sla-casos.json` (vence em, atrasado há, em pausa com o motivo, cumprido, sem prazo; horas e dias úteis; em risco a partir de 75%) | Unitário | `tests/unit/atendimento-dominio.test.ts` |
| CT-Q03 | Destinos do "Mover para" por tipo, estado e papel (`destinosPossiveis` com `decidirTransicao`), com o motivo dos desabilitados e o diálogo de cada destino que pede dado | Unitário | `tests/unit/atendimento-dominio.test.ts` |
| CT-Q04 | Texto do botão do editor por destino (solicitante e quantas pessoas em cópia; registro encerrado desabilita a resposta) | Unitário | `tests/unit/atendimento-dominio.test.ts` |
| CT-Q05 | `lib/dados/atendimento.ts`: esquemas estritos (chave a mais ou faltando vira `FalhaDeDependencia`), tradução dos SQLSTATE (`P0002`, `42501`, `40001`, `22023`, `23514`), o total "mais de 1.000" | Unitário | `tests/unit/atendimento-dados.test.ts` |
| CT-Q06 | Casos de uso: o registro passa por `serializarRegistro` (sem leitura interna, nada interno sai); assumir devolve `ja_assumido` com o nome; conflito de versão relê o último evento | Unitário | `tests/unit/atendimento-casos-de-uso.test.ts` |
| CT-Q07 | Guarda: toda página de `app/(atendimento)/` chama `sessaoDoAtendimento()` antes de `params` e `searchParams`; nenhum `loading.tsx` acima de página que decide 403 ou 404; Server Actions de `atendimento.ts` com `exigirPapel` | Unitário (estático) | `tests/unit/atendimento-telas.test.ts` |
| CT-Q08 | Rotas: cada nome novo tem a pasta; o resolvedor e o 308 de minúsculas por prefixo | Unitário | `tests/unit/rotas.test.ts`, `tests/unit/atendimento-dominio.test.ts` |
| CT-Q09 | `/` leva o atendente a `/atendimento` e o solicitante ao portal | Unitário | `tests/unit/pagina-inicial.test.ts` (novo) |
| CT-Q10 | e2e TELA-100: indicadores, blocos, um bloco com erro e os outros inteiros; axe sem violação; zero `securitypolicyviolation` | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q11 | e2e TELA-101: ordem padrão, filtros por URL e fichas, ordenação com `aria-sort`, "Carregar mais 50", sem resultados, erro, fora do grupo, cartões a 360 px sem rolagem lateral | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q12 | e2e TELA-106: abas, linha do tempo com os cinco sinais, editor nos dois destinos (texto mantido na troca), `Ctrl` + `Enter`, assumir (e "Já assumido por"), atribuir, classificar | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q13 | e2e diálogos: espera (Outro com texto, pergunta), resolução bloqueada e preenchida (com e sem categoria), cancelar com erro mantendo o texto, nova tarefa com erro do grupo, reabrir; foco preso e devolvido | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q17 | e2e e unitário das respostas parciais: o falso faz a segunda gravação falhar (`falharLeitura` ganha o par `falharGravacao(nome)`); na espera, o incidente fica em espera com o motivo, a faixa diz que a pergunta não saiu e o texto vai ao editor como resposta; na resolução, a categoria fica gravada, o incidente continua aberto, a faixa diz as duas coisas e o diálogo mantém código e solução com a versão nova; o caso de uso devolve `{gravado, faltou}` e nunca sucesso total nem erro total nesses casos | e2e e unitário | `tests/e2e/atendimento.e2e.mjs`, `tests/unit/atendimento-casos-de-uso.test.ts` |
| CT-Q18 | e2e da nota do atraso: a ficha "SLA em risco" e o bloco da TELA-100 mostram o aviso do tique | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q14 | e2e conflito de versão: a faixa com o autor e a hora, o texto mantido; na aba Detalhes, o que mudou, e o segundo "Salvar" mantém o que a outra sessão gravou em campo não tocado | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q15 | e2e status e corpo: 403 da solicitante nas rotas do console, 404 do registro invisível e do número inexistente, 308 das minúsculas e do resolvedor (`maxRedirects: 0`) | e2e | `tests/e2e/atendimento.e2e.mjs` |
| CT-Q16 | Banco: ATD01 a ATD10 (com a ATD02b) e as Provas 101 a 106 | Ensaio | `qa/banco/atendimento.sql`, `qa/banco/provar-regressao.sh` |

### O que o Supabase falso ganha

Módulo novo `tests/e2e/atendimento-falso.mjs`, importado por `tests/e2e/supabase-falso.mjs` como o da administração (o falso já atende `/rest/v1/rpc/<nome>` e `/rest/v1/<tabela>`):

- Pessoas: Rafael Souza (agente, Service Desk N1, já existe), Juliana Prado (coordenadora, já existe), Débora Martins (agente do mesmo grupo, para a corrida do assumir) e Fernanda (agente de outro grupo); Carla Mendes como solicitante (já existe). E-mails com a arroba pelo escape Unicode, como os que já existem.
- Registros: o INC0004512 (P2, versão 6, com nota pública, nota privada, uma nota excluída, eventos de estado e de atribuição, a ITASK0000733 aberta e uma pessoa em cópia), o INC0004514, o INC0004527 sem responsável, o RITM0001311, a SCTASK0002047 e mais de 130 registros gerados para a paginação.
- RPCs com o formato dos esquemas de `lib/dados/atendimento.ts`: as quatro leituras (com cursor e total), `assumir_registro` (com a corrida: a segunda chamada devolve `ja_assumido`), `classificar_registro` e as gravações da spec 0004 que as telas chamam (`mudar_estado_registro`, `resolver_incidente`, `cancelar_registro`, `atribuir_registro`, `criar_tarefa_filha`, `adicionar_nota`), com `40001` pela versão.
- Tabelas de referência pela Data API: `motivos_espera`, `codigos_resolucao`, `motivos_cancelamento`, `categorias_registro`, `servicos`, `grupos`, `membros_grupo`, `calendarios`, `horarios_expediente`, `feriados`.
- Auxiliares JS: `mudarPorOutraSessao(numero)` (sobe a versão com o evento de Juliana, para o conflito), `falharLeitura(nome)` (bloco com erro da TELA-100 e erro da fila) e `falharGravacao(nome)` (a próxima chamada da RPC falha, para as respostas parciais do CT-Q17).

## 12. Impacto na documentação e no release

- Versão 0.23.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `README.md` (telas do console), `AGENTS.md` (armadilhas: a guarda do console antes de `params`, sem `loading.tsx` acima do 403 e do 404; as leituras `security invoker` e a lista fechada de ordenação; o "em risco" pela marca do tique; as linhas de forma fixa das Provas 101 a 106; o falso do atendimento; o prefixo `c2400000`), `docs/10-system-design/estrutura-do-repositorio.md` (SD-055: `/filas/minhas-tarefas`, `?responsavel=nenhum`, `/filas` redireciona; SD-061 resolvido na página; SD-028 na página), `qa/banco/README.md` (o arquivo novo, contagem do ensaio e das provas), `.env.example` (sem mudança).
- `docs/00-controle` e `docs/11-design` não são editados por esta spec: as premissas P-349 a P-354 e as pendências propostas (seção "Premissas e pendências propostas") vão para o controle; a seção 2.1 do mapa de telas vai para a Designer.
- O gerador de `docs/00-controle/matriz-de-rastreabilidade.md` lê a seção "Rastreabilidade com os requisitos de produto" das specs; esta spec traz a tabela com o título "Rastreabilidade proposta", que o gerador não lê, e a implementação renomeia a seção quando as coberturas forem medidas.

## 13. Evidências

Implementação no worktree da spec, integrada sobre a 0.22.0 (spec 0025).

- `npm run lint` (0 erro, 0 aviso) e `npm run typecheck`: limpos.
- `npm test`: 102 arquivos, 2048 testes, 0 falha; `lib/dominio/atendimento/` com 100% de linhas, ramos e funções. A meta global de `--coverage` não fecha por módulos de outras specs, que esta não muda.
- `npm run db:ensaio`: 2714 de 2714, das quais 107 de `qa/banco/atendimento.sql` (ATD01 a ATD10).
- Provas de regressão novas: 104 a 106 e 115 a 123, todas com ✅; na mesma rodada, 107 a 114, 130 a 136, a 33 e a 77, também com ✅. A rodada completa fica para a revisão R19 da leva.
- e2e (`NODE_PATH=... npm run test:e2e`): 3783 verificações, 0 falha; com `E2E_SO_ATENDIMENTO=1`, 474 só do console (CT-Q10 a CT-Q15, CT-Q17 e CT-Q18).
- ATD10 (fila e resumo com 200 registros num grupo): fila 2,948 s, resumo 1,010 s, calibração (uma passada de `pode_ler_interno` nas mesmas linhas) 1,085 s, numa máquina local sem outra carga. **O orçamento da G0023-17 (abaixo de 2 s com 1.000 registros) não é atendido**: com 200 a fila já passa de 2 s (desvio 2).

### Prova das barreiras

| Barreira | Verificação | Prova |
| --- | --- | --- |
| Fila `security invoker` | ATD02b, ATD02s, ATD09a | 104 |
| Linha do tempo `security invoker` | ATD02b, ATD02h, ATD04b, ATD09a | 105 |
| Lista fechada da ordem | ATD03a, ATD03b | 106 |
| `for update` do assumir | ATD06c, ATD06d, ATD07e | 115 |
| Responsável já definido no assumir | ATD06c, ATD06d, ATD07e | 116 |
| Só quem é do grupo assume | ATD07a, ATD07h | 117 |
| Versão na classificação | ATD08a, ATD08g, ATD08i | 118 |
| Categoria sensível recusada | ATD08b, ATD08i, ATD08k | 119 |
| Corte de quem lê sem o interno | ATD05a | 120 |
| Nota excluída ou oculta sem corpo | ATD04c | 121 |
| Fila de grupo de que não é membro | ATD02a, ATD02c | 122 |
| Guarda da primeira linha das quatro leituras | ATD02d, ATD02m a ATD02p | 123 |

## 14. Questões decididas

Todas as questões abertas da proposta foram decididas pelo orquestrador em 2026-12-19, por delegação do PO:

1. Quem não vê o registro recebe 404 (SD-010, RF-083), também na TELA-106 e na TELA-115. É desvio do design; a Designer revisa os quadros "sem permissão" depois (PEND-372, proposta; divergência 1, P-349).
2. Na TELA-125 (0024), a mudança recente só aparece se a pessoa enxerga a CHG (leitura `security invoker`, RLS de `tarefas`). Nenhuma função `security definer` mostra CHG que a pessoa não lê.
3. `/` leva o atendente a `/atendimento` até existir a página inicial escolhida (RF-424; divergência 3, P-351).
4. "Em risco" no filtro e nas contagens pela marca do tique, com o atraso declarado na tela e nesta spec (divergência 15, P-354, CT-Q18).
5. A formatação da nota (RF-180) fica para a 0024 e vale também para o portal e o e-mail (divergência 9, PEND-366).
6. As gravações em dois passos (espera com pergunta; categoria e resolução) e o rascunho só em memória são aceitos como divergências, desde que cada estado intermediário seja válido e a tela diga o que gravou quando a segunda gravação falha (divergências 8, 11 e 12, CT-Q17).
7. A atualização do SD-055 e da seção 2.1 do mapa de telas fica como pendência; o orquestrador registra no controle (PEND-370).

A estimativa de quatro dias e meio foi aceita sem cortar a TELA-100, e a letra Q fica com esta spec.

## 15. Divisão: o que fica para a spec 0024 (proposta)

**0024 Console do atendimento, segunda leva** (prefixo `RF-M` e `CT-M`; arquivo de ensaio próprio e provas a partir da primeira livre depois das desta spec; a 107 a 114 são da spec 0025). Escopo proposto, com o servidor que cada parte pede (tabela da seção 6):

1. **TELA-112 e TELA-125** Registrar incidente (`/incidentes/registrar-incidente`, diálogo pelo botão "Novo incidente" e página aberta direto, P-051): RPC nova com canal e vínculo `causado_por` na mesma transação (o `registrar_incidente` atual fica para o código anterior, R10; sem sobrecarga do mesmo nome, que a Data API não desempata), o valor `presencial` no `check` de `canal_abertura` (aditivo), busca de pessoas do atendimento (`security invoker` sobre `perfis`, PEND-120 na forma do atendente), grupo pelo serviço (PEND-091), leitura da mudança recente no serviço (questão 2), prévia da prioridade e do SLA pela matriz e pelas definições (legíveis), atalho `N` com a preferência de desligar (RN-773).
2. **TELA-115** Confirmar assumir (`/incidentes/[numero]/assumir`, SD-062): GET só lê, POST pela ação `assumir` desta spec.
3. **TELA-119** Ajustar prioridade e "Voltar à calculada": RPC com a regra do coordenador do grupo e do gestor de mudanças em CHG e CTASK (RN-302), motivo de 10 a 500, recálculo do SLA (RF-230), evento `prioridade_alterada` com o motivo; impacto e urgência editáveis com o recálculo.
4. **TELA-120** Escalar: RPC hierárquica (aviso ao coordenador e ao gestor, sem trocar o grupo) e funcional (troca de grupo com nível), tipo de evento novo no `check` de `eventos_atividade` (aditivo; consumidores do outbox conferidos), selo "Escalado".
5. **TELA-124** Nota: editar e excluir a própria nota por até 15 minutos (RPCs; versão anterior em `versoes_notas_privadas` e na auditoria; anexos deixam de gerar URL), menção com a lista de quem lê (nota privada: quem lê o interno; resposta: quem lê o registro), aviso a quem não tem acesso, notificação e evento, "enviar também aos filhos" no incidente pai e a propagação da resolução ao filho (RF-089, spec 0004 adiou).
6. **TELA-131** Erro conhecido sugerido: leitura do artigo de erro conhecido do serviço para o incidente, "Ver e vincular" pelo `vincular_artigo` e a solução de contorno como resposta ao solicitante.
7. **TELA-109** Detalhe da tarefa: a leitura do registro desta spec com o cartão do pai e as variáveis do RITM (P-031), o resumo das irmãs (`resumo_tarefas_irmas`), só nota privada, encerramento com resultado (RF-067).
8. **TELA-101** ações em lote (RN-714, até 100, resultado por registro) e "Salvar visão" (`visoes_salvas`).
9. **TELA-106** abas Aprovações e Histórico; pessoas em cópia editáveis (RF-190); declarar grave (RF-087); atalhos de nota (RN-773) e a lista de atalhos.

Ficam para depois da 0024 (uma spec por grupo, como na administração): detalhes de RITM, problema e mudança (TELA-105, 107, 108, 116, 117, 118, 122, 129, 130), kanban (TELA-102 a 104), calendário (TELA-110), central de aprovações (TELA-111), busca e notificações (TELA-113, 114) e conhecimento interno (TELA-126 a 128).

## Emenda do G1 (parecer `docs/09-seguranca/revisao-spec-0023.md`)

O portão G1 aprovou a spec com condições (G0023-01 a G0023-18). Esta seção cumpre as condições 1 a 6 e escreve o que os achados de implementação (G0023-09 a G0023-17) pedem. As decisões do orquestrador, por delegação do PO, estão marcadas. **Onde o texto acima diverge desta seção, vale esta seção.** As provas desta spec são a 101 a 106 e, as que sobram, de 115 em diante (a 107 a 114 são da spec 0025). Pendências novas a partir da PEND-378 e premissas a partir da P-362.

### G0023-01: categoria sensível na reclassificação (alta)

Decidido pelo orquestrador em 2026-12-19, por delegação do PO:

- `classificar_registro` recusa categoria com `categorias_registro.sensivel` com `22023` e a mensagem do domínio "Esta categoria é sensível. Peça ao coordenador do grupo para reclassificar." (`MENSAGENS_DO_ATENDIMENTO.categoriaSensivel`).
- A tela não oferece categoria sensível: a aba Detalhes e o diálogo de resolução listam só categorias ativas, do tipo do registro e com `sensivel` falso.
- Caso ATD08b e a Prova 116, que tira a recusa e espera a ATD08b.
- O furo anterior de `registrar_incidente` (spec 0004), que grava `p_categoria_id` sem olhar a marca, não se corrige nesta leva: a 0023 não cria função de registro de incidente, e corrigir exigiria cópia nova da função da spec 0004. Fica a PEND-380 (proposta). A reclassificação sensível de verdade (`security definer`, RN-030, com os grupos de acesso sensível) é a PEND-379 (proposta).

### G0023-02: barreiras internas das leituras com prova (média)

Cada barreira que mora só dentro de uma função nova tem verificação com linha devolvida (`count(*) > 0`, regra do LIM17c) e prova própria:

| Barreira | Verificação | Prova | Linha de forma fixa (a prova troca ou tira) |
| --- | --- | --- | --- |
| Corte de `pode_ler_interno` em `ler_registro_do_atendimento` | ATD05: AGENTE que é só solicitante de um INC de outro grupo recebe a linha (`pode_ler_interno: false`) e nenhum campo interno | 117 | `  if not privado.pode_ler_interno(v_id) then` |
| Corpo nulo da nota excluída ou oculta em `ler_atividade_do_registro` | ATD04c: quem lê o interno vê o marcador da nota excluída e da oculta com `corpo` nulo | 118 | `             case when n.excluida_em is null and n.oculta_em is null then n.corpo end as corpo,` |
| `fora_do_grupo` da fila `grupo` | ATD02c: agente de grupo com nível `ler_todos` em incidente pede a fila de um grupo de que não é membro e recebe `fora_do_grupo` e zero linhas, embora a RLS lhe mostre as linhas | 119 | `  if p_fila = 'grupo' and not (p_grupo_id = any (privado.meus_grupos())) then` |
| Guarda da primeira linha das quatro leituras | ATD02d: solicitante sem papel de atendimento, que vê o próprio INC pelo atalho 3, recebe `42501` nas quatro leituras | 120 | `  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then` (a mesma linha nas seis funções; a prova troca nas quatro leituras) |

A ATD04 passa a usar o mesmo AGENTE só solicitante (a guarda `eh_atendente` deixa ele passar), com nota pública devolvida e nenhuma privada nem evento interno. A ATD05 é a do corte acima.

### G0023-03: assumir pelo grupo pai (média)

- ATD07: o membro do grupo PAI com o subgrupo `visivel_para_grupo_pai` (a fixture confere antes que `pode_atender_tarefa` é verdadeiro para ele) recebe `42501` de `assumir_registro`. A Prova 106 tira `pessoa_no_grupo` e espera a ATD07.
- `ler_registro_do_atendimento` devolve `pode_assumir` (atendente, `pode_atender_tarefa`, `pessoa_no_grupo` do grupo atribuído, sem responsável, estado não terminal). O botão "Assumir" segue esse sinal (ATD07d). A recusa por grupo, se chegar, tem a mensagem do domínio "Só quem é do grupo <grupo> pode assumir este incidente. Nada mudou." (`MENSAGENS_DO_ATENDIMENTO.assumirForaDoGrupo`).

### G0023-04: guarda no layout e 403 e 404 do console (média)

- O layout `app/(atendimento)/layout.tsx` chama `sessaoDoAtendimento()` antes de ler qualquer dado; nome, papel e contagem da moldura vêm depois. O `Suspense` da contagem de "Do meu grupo" envolve só o número na navegação, nunca `{children}`.
- O 403 de quem não atende sai do layout: vale `app/forbidden.tsx` (raiz, com `<main>` próprio), sem a moldura. O 404 do registro invisível e do número inexistente sai da página, pelo mesmo `notFound()` depois da mesma leitura nula: vale `app/(atendimento)/not-found.tsx`, sem `<main>` (a moldura já tem um), com "Voltar para a fila".
- O título das páginas de registro vem de `generateMetadata`, que chama `sessaoDoAtendimento()` e a leitura do registro (a mesma, em `React.cache`) e só depois escreve o número.
- CT-Q07 confere o layout. CT-Q15 compara status, cabeçalhos (fora nonce e correlação) e corpo do 404 do registro invisível com os do número inexistente, e confere o 403 de quem não atende com status 403.

### G0023-05: trilha da tentativa sobre registro sensível (média)

Não existe função de trilha que registre a tentativa sem tabela nova nem grant novo: `public.registrar_evento_de_acesso` tem lista fechada de ações e não recebe o registro, e saber se o número pedido é de registro sensível exige leitura `security definer`. **P-362**: a tentativa sobre registro sensível não vai para a trilha nesta leva; a resposta continua o 404 igual ao do número inexistente. **PEND-378** (proposta): trilha da tentativa (RN-030), com função `security definer` estreita que grave só a tentativa, sem devolver a quem chama se o registro existe.

### G0023-06: quem lê sem o interno (média)

- A página do registro sem leitura interna diz "Você pode ver este incidente, mas não o atendimento interno." e mostra o link "Ver no portal" só quando a pessoa é solicitante do registro (`eh_solicitante` na leitura).
- A fila devolve, por linha, `pode_ler_interno`. Sem ele, a linha vem sem prioridade e sem relógio, e a tela mostra "SLA não disponível para você" no lugar do prazo e "Não disponível" na prioridade.
- RF-Q05 (página em construção) mostra o grupo só com leitura interna.
- **PEND-381** (proposta): a visão `tarefas_internas` filtra por `pode_ver_tarefa`, não por `pode_ler_interno`, e entrega prioridade e impacto a quem lê sem o interno (anterior à spec).

### G0023-07: assumir de outra pessoa e registro sem grupo (média)

Decidido pelo orquestrador em 2026-12-19, por delegação do PO: a RN-010 (tomar de outro responsável com confirmação e aviso ao anterior) não cabe em `assumir_registro`, porque o aviso ao responsável anterior exige chamar `privado.avisar_pessoas_com_tipo` (`security definer`, sem grant à sessão) ou mudar a lista fechada da PRV12d. Nesta leva, `ja_assumido` para e a faixa diz "Já assumido por <nome>.". **PEND-382** (proposta): a tomada com confirmação e aviso vai com a TELA-115 (0024). O RF-202 passa a "parcial" na rastreabilidade.

Registro sem grupo: `assumir_registro` recusa com `22023` antes de conferir o grupo, e a tela diz "Atribua um grupo antes de assumir." com o botão "Atribuir" ao lado (ATD07b, CT-Q06).

### G0023-08: faixa do conflito sem autor (média)

A leitura do registro devolve `atualizado_em`, e a do último evento, o `criado_em`. Se o último evento é anterior a `atualizado_em` (a versão mudou por uma classificação, que não grava evento), a faixa diz "INC0004512 foi alterado às 10:47. Confira e tente de novo.", sem autor. Casos no CT-Q06 e no CT-Q14.

### Achados de implementação (G0023-09 a G0023-17)

- **G0023-09.** `classificar_registro` só aceita incidente (outros tipos, `22023`); registro em estado terminal, `23514`; parâmetro nulo apaga a coluna, salvo o título (obrigatório); serviço ou categoria inativos, de outro tipo ou sensível, `22023`. Casos na ATD08.
- **G0023-10.** As seis funções têm `revoke execute ... from public, anon, service_role` explícito; a ATD09 confere por OID. As funções de `privado` que elas chamam, todas já executáveis por `authenticated`: `usuario_ativo`, `mfa_satisfeito`, `eh_atendente`, `meus_grupos`, `meus_grupos_diretos`, `pode_atender_tarefa`, `pode_ler_interno`, `pessoa_no_grupo` e `estado_terminal`.
- **G0023-11.** ATD06: cada conexão do `dblink` grava os claims de uma pessoa com a sessão válida e troca para `authenticated`; a fixture exige antes que as duas sejam membros e possam atender; a espera vista é a da PRV11a. A Prova 104 tira só o `for update`; a 105, só a conferência do responsável.
- **G0023-12.** Ordem e cursor (P-363, divergência 19): a chave de cada ordenação é uma tupla de textos ordenáveis em `collate "C"`, com nulos trocados por sentinela (prazo nulo vira o maior instante; prioridade nula vira a última). Em `desc`, a ordem é exatamente a inversa.

  | `ordenar` | Chave (asc) |
  | --- | --- |
  | `prazo` (padrão) | prazo do relógio principal em curso, prioridade, `criado_em`, `id` |
  | `prioridade` | prioridade, prazo, `criado_em`, `id` |
  | `numero` | `numero`, `id` |
  | `atualizado` | `atualizado_em`, `id` |
  | `estado` | `estado`, `criado_em`, `id` |

  O cursor é a chave da última linha (array de textos, do tamanho da chave); cursor, filtros ou ordem fora da forma: `22023`. A ATD01 percorre as cinco ordenações nos dois sentidos, sem repetir nem pular linha, com chaves nulas, e a fixture separa as leituras da RN-712 (P1 sem relógio contra P3 com relógio; mesmo prazo com prioridades diferentes).
- **G0023-13.** "Do meu grupo" e "Sem responsável" usam `privado.meus_grupos_diretos()` (RN-712 separa "Do meu grupo e subgrupos"); P-364. **PEND-383** (proposta): a fila "Do meu grupo e subgrupos".
- **G0023-14.** (a) A nota privada da ITASK não entra na linha do tempo do pai nesta leva; (b) o bloco "SLA em risco" usa só o relógio principal. As duas são divergência 20 e **PEND-384** (proposta). (c) A rastreabilidade ganha RF-170, RF-187, RF-088, RF-091, RF-182 e RF-227. (d) "Mover para" mostra `fechado` desabilitado com "Para fechar como duplicado, vincule o original (próxima versão)."; (e) a TELA-121 lista só motivos ativos do tipo com `uso` `agente` ou `ambos` e exige a observação quando `exige_texto`. Casos no CT-Q03 e no CT-Q13.
- **G0023-15.** O falso do console tem pessoas próprias em `tests/e2e/atendimento-falso.mjs`, sem mexer nas da administração: Rafaela Costa (agente) e Joana Prado (coordenadora), as duas no grupo "Service Desk N1" do console; Otávio Lima (agente de outro grupo); a Carla Mendes do portal como solicitante.
- **G0023-16.** O resolvedor `/registros/<numero>` fica atrás da guarda do console; e-mail ao solicitante continua com o link do portal (P-365). Se o controle adotar o link do resolvedor no e-mail do atendente (PEND-128), nada muda aqui.
- **G0023-17.** O resumo da moldura e o da TELA-100 são uma chamada por requisição (`React.cache`). Orçamento da ATD10: fila e resumo com 1.000 registros num grupo abaixo de 2 s cada no ensaio local, registrado nas evidências; o teto real fica a verificar num projeto.

### Divergências novas

19. **Ordem padrão da fila** (P-363). A RN-712 diz "menor prazo primeiro, depois prioridade" e também "sem relógio vai para o fim do seu nível de prioridade", que só vale com a prioridade como primeira chave. Esta spec segue a primeira frase: sem relógio em curso, a linha vai para o fim da fila, ordenada por prioridade. **PEND-385** (proposta): o PO confirma a leitura.
20. **Linha do tempo e "SLA em risco" sem as tarefas e sem os relógios de resposta** (G0023-14 a e b; PEND-384).

### Premissas e pendências da emenda

| Id | Texto |
| --- | --- |
| P-362 | A tentativa sobre registro sensível não vai para a trilha nesta leva (G0023-05). |
| P-363 | Ordem padrão da fila: prazo em curso, depois prioridade; sem relógio, o fim da fila (divergência 19). |
| P-364 | "Do meu grupo" e "Sem responsável" só com os grupos diretos da pessoa (G0023-13). |
| P-365 | O e-mail ao solicitante continua com o link do portal; o resolvedor é só do console (G0023-16). |
| PEND-378 | Trilha da tentativa sobre registro sensível (RN-030). |
| PEND-379 | Reclassificação para categoria sensível pelo coordenador (`security definer`, RN-030). |
| PEND-380 | `registrar_incidente` (spec 0004) grava categoria sensível sem tornar o incidente sensível. |
| PEND-381 | `tarefas_internas` filtra por `pode_ver_tarefa`, não por `pode_ler_interno`. |
| PEND-382 | Assumir de outro responsável com confirmação e aviso ao anterior (RN-010, TELA-115). |
| PEND-383 | Fila "Do meu grupo e subgrupos" (RN-712, RN-523). |
| PEND-384 | Nota da tarefa na linha do tempo do pai e relógios de resposta no "SLA em risco". |
| PEND-385 | Leitura da ordem padrão da RN-712 (divergência 19). |

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | pendente (G1) |
| **Alterações pedidas** | pendente |

## Desvios na implementação

1. **Numeração das provas.** Valem 104 a 106 e 115 a 123 (tabela da seção 13), não os números da seção 6 e da emenda do G1: 101 a 103 já estavam em uso no ramo principal, e 107 a 114 são da spec 0025.
2. **ATD10** mede 200 registros, não 1.000, e a asserção é relativa (a fila custa no máximo 5 passadas de `pode_ler_interno` nas mesmas linhas, e o resumo, 3), no lugar do teto de 2 s da G0023-17, para não depender da máquina. O custo por linha vem de conferências de `privado` que esta spec não muda; antes de publicar para grupos grandes é preciso medir num projeto e tratar o custo (a numerar pelo controle).
3. **Diálogos abaixo de 768 px** (RF-Q21): são o mesmo diálogo centralizado da spec 0021, sem a folha inferior.
4. **Integração com a spec 0025.** `Dialogo` passou a morar em `components/ui/`; os falsos do e2e das duas specs têm nomes em comum, roteados por registro e por pessoa em `tests/e2e/supabase-falso.mjs`.
5. **Revisão da 0.24.0, aba Detalhes (R0231-01, CT-Q14).** A Server Action recebe só os campos que a pessoa mudou; no conflito, a tela mostra o que mudou, atualiza os não tocados e só então grava. A RPC não mudou.
6. **Revisão da 0.24.0, categoria sensível (R0231-04).** A migração `20261226200200` recusa com `23514`, por gatilho, a categoria sensível por update em registro que não é sensível (ATD11, Prova 124; a Prova 119 passa a tirar também o gatilho). O insert continua na PEND-380.
7. **Revisão da 0.24.0, quem lê sem o interno (R0231-02) e 404 (R0231-03).** "Ver no portal" só para o solicitante, como na G0023-06, e o `not-found.tsx` do grupo, como na G0023-04.
8. **Revisão da 0.24.0, guardas (R0231-05).** ATD12 e ATD13 com as Provas 125 a 127. Sem prova própria, por serem redundantes: `usuario_ativo()` (já aplicada por `eh_atendente`), `pode_atender_tarefa` no assumir (o `for update` já passa pela política `tarefas_update`) e o `b.interno` do relógio (a RLS de `relogios_sla`).

## Premissas e pendências propostas

P-349 a P-354 e PEND-365 a PEND-371 estão reservados para esta spec (decidido pelo orquestrador em 2026-12-19, por delegação do PO); o controle os registra. A PEND-372 é proposta nova, a numerar pelo controle.

| Proposta | Texto |
| --- | --- |
| P-349 | Quem não vê o registro recebe 404 no console, também onde o design desenha "sem permissão"; o estado "sem permissão" é só de quem vê e não pode agir (divergência 1). |
| P-350 | A moldura do console mostra só o que existe na leva; busca, sino e "Novo incidente" entram com as telas deles (divergência 2). |
| P-351 | `/` leva quem tem papel de atendimento a `/atendimento` até a página inicial escolhida (divergência 3). |
| P-352 | Detalhes sem tela respondem com "Esta página chega na próxima versão." e o resumo do registro (divergência 4). |
| P-353 | O rascunho do editor de nota fica só em memória da página (divergência 8). |
| P-354 | "Em risco" no filtro e nas contagens pela marca do tique; o texto da tela pela porta TypeScript (divergência 15). |
| PEND-365 | SD-028 no `proxy.ts` (308 de todo segmento com número em minúsculas); nesta leva só a página e o resolvedor fazem. |
| PEND-366 | Formatação básica da nota (RF-180) na 0024, valendo também para o portal e o e-mail. |
| PEND-367 | Espera com "Outro" e pergunta ao solicitante numa transação só (divergência 11). |
| PEND-368 | Posição da tarefa avulsa (RF-163, divergência 14). |
| PEND-369 | "Em risco" para definição de SLA sem marco de 75% (divergência 15). |
| PEND-370 | SD-055 (`/filas/minhas-tarefas`, `?responsavel=nenhum`, `/filas` redireciona) e seção 2.1 do mapa de telas desatualizada pela P-051 (divergências 16 e 17); o orquestrador registra no controle. |
| PEND-371 | "Por que esta definição" com a ordem de desempate (RF-225): a definição não guarda a ordem nem o grupo que o quadro cita. |
| PEND-372 (proposta, a numerar) | Revisão pela Designer dos quadros "sem permissão" da TELA-106 (`48:12521`) e da TELA-115, que o console troca pelo 404 (divergência 1, P-349). |
| PEND-091 e PEND-128 | Continuam abertas: o grupo pelo serviço é da TELA-112 (0024); o link do registro em e-mails e webhooks pode passar a usar `/registros/<numero>` (RF-Q06) já nesta leva, decisão do controle. |

## Rastreabilidade com os requisitos de produto

Coberturas declaradas na proposta, não remedidas requisito a requisito na implementação; o que está como "parcial" diz o que falta.

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-Q07, RF-Q26 | RF-171 | parcial | Minhas tarefas na TELA-100 e na fila; o detalhe da tarefa é da 0024. |
| RF-Q08 a RF-Q13, RF-Q26 | RF-200 | parcial | Filas prontas, ordem padrão, colunas, cursor; "Minhas aprovações" sem tela. |
| RF-Q10, RF-Q11 | RF-201 | parcial | Filtros e ordenação; listas salvas na 0024. |
| RF-Q22, RF-Q25 | RF-202 | parcial | Assumir com "Já assumido por"; a tomada de outro responsável com confirmação e aviso é da 0024 (PEND-382). |
| RF-Q07 | RF-170 | parcial | Visão geral do agente; o feed é de outra spec. |
| RF-Q07 | RF-187 | parcial | Visão geral do agente; o feed é de outra spec. |
| RF-Q14 a RF-Q21 | RF-088 | parcial | Detalhe do incidente, nota privada e pausa do relógio; ver a emenda do G1. |
| RF-Q14 a RF-Q21 | RF-091 | parcial | Detalhe do incidente, nota privada e pausa do relógio; ver a emenda do G1. |
| RF-Q14 a RF-Q21 | RF-182 | parcial | Detalhe do incidente, nota privada e pausa do relógio; ver a emenda do G1. |
| RF-Q14 a RF-Q21 | RF-227 | parcial | Detalhe do incidente, nota privada e pausa do relógio; ver a emenda do G1. |
| RF-Q14 a RF-Q19 | RF-081 | parcial | Transições pela tela; o SLA de resposta na primeira nota não é desta spec. |
| RF-Q21 | RF-083 | total | Atribuição com motivo na troca de grupo. |
| RF-Q21 | RF-084 | parcial | Espera com motivo e Outro; a retomada automática (RN-315) não é desta spec. |
| RF-Q21 | RF-085 | parcial | Resolução com código, categoria e bloqueio por tarefa aberta. |
| RF-Q21 | RF-093 | total | Cancelamento pelo agente. |
| RF-Q21 | RF-163 | parcial | Tarefa avulsa sem posição. |
| RF-Q18, RF-Q20 | RF-180 | parcial | Resposta ao solicitante; sem formatação. |
| RF-Q18, RF-Q20 | RF-181 | total | Editor e linha do tempo com os cinco sinais. |
| RF-Q18 | RF-183 | parcial | Linha do tempo com filtros; mudança de campo sem evento. |
| RF-Q17, RF-Q28 | RF-234 | total | Aba SLA com os relógios. |
| RF-Q17 | RF-225 | parcial | Definição e critérios; sem a ordem de desempate. |
| RF-Q15, RF-Q28 | RF-229 | parcial | Relógio de tarefa na fila; o detalhe da tarefa é da 0024. |
| RF-Q17, RF-Q24 | RF-082 | parcial | Categoria, serviço e sistema afetado editáveis; grupo pelo serviço na 0024. |
