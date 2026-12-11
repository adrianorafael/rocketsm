# Revisão das telas do portal da spec 0015 (TELA-010, 013, 014, 015, 016 e 017)

- Papel: Designer revisora (P-053). Não escrevi nenhuma linha destas telas; pela R19, quem escreve não aprova. Conferi e não corrigi código, spec nem controle.
- Data da revisão: 11/12/2026.
- Objeto: as telas da spec 0015 (`specs/0015-telas-do-portal.md`, versão 0.14.0) no ramo `claude/vigilant-faraday-fp30fl`, commit `8dac8e1`.
- Referências: o protótipo HTML aprovado no G4 (`prototipo-html/`, capturado de novo em 1280 e 360) e o arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura (textos dos quadros pelo Plugin API).
- Método: `npm ci`, `next build` e `next start` com as variáveis falsas da CI e o Supabase falso do e2e (`tests/e2e/supabase-falso.mjs`), como o `tests/e2e/portal.e2e.mjs` sobe tudo. Scripts próprios fora do repositório: Playwright com `chromium.launch()` sem trace, axe-core 4.14.1 de `node_modules`, Pillow para as capturas lado a lado. As capturas ficaram no scratchpad da sessão, fora do repositório.
- Os dados do Supabase falso não são os do Figma (portal "Portal de TI", item "Acesso ao sistema financeiro", REQ0001301). Comparei só o texto fixo da interface e a composição; nome de item, contagem, prazo, limite de caracteres e mensagem de campo vêm da definição do item e não contam como divergência.

## 1. Parecer

**Aprovado com ressalvas.**

A base está sólida. Nas 19 páginas e estados, nas quatro variantes (1280 e 360, claro e escuro), o axe-core não acusa nada, não há rolagem lateral, nada transborda da caixa, a CSP bloqueante não registra nenhuma violação e todo alvo tem 44 px efetivos. A J-01 chega à confirmação por clique e só pelo teclado, nas duas larguras. Todo ponto de parada do Tab mostra o anel de foco.

As ressalvas:

- **Achado 1 (alta):** o foco não vai para o `h1` na troca de rota para a categoria, o item, Minhas solicitações e o início. A RF-T04 pede o contrário.
- **Achado 2 (média):** o desvio 12 diz que vários estados não têm quadro, mas o Figma tem quadro para seis deles, com outro texto. O texto escrito aqui não serve onde há quadro.
- **Achados 3 a 6 (média):**
  - o rodapé sem "Política de privacidade";
  - o erro de envio do carrinho pede uma correção que a tela não oferece;
  - o 404 e o erro da raiz não têm saída;
  - "Acompanhar o pedido" termina numa página provisória.

Condição do parecer:

- O achado 1 é corrigido antes do portão de release.
- Os achados médios entram como pendência antes da próxima spec de telas do portal.
- O texto do desvio 12 segue a seção 4 desta revisão.

| Severidade | Quantidade |
| --- | --- |
| Bloqueante | 0 |
| Alta | 1 |
| Média | 5 |
| Baixa | 7 |

As faltas que a spec já declara não contam como achado aqui:

- desvio 2: moldura sem busca, Conhecimento, sino, menu do perfil e "Relatar um problema";
- desvio 7: sem marca de aprovação;
- desvio 8: sem "Esvaziar carrinho";
- RF-008: sem "Solicitar agora", anexos nem artigos relacionados;
- PEND-120: sem `SeletorPessoa`;
- PEND-122: sem destaques nem aviso no início;
- RF-053: sem editar, trocar pessoas e duplicar a linha;
- RF-015: sem prazo e sem a última atualização na lista.

## 2. Achados

### Alta

**Achado 1. Foco no `h1` só funciona em três das sete trocas de rota.**

- Evidência (Playwright, 1280 e 360, clique e teclado, foco lido 2,5 s depois da navegação):
  - início para categoria: foco no `body`;
  - categoria para item: foco no `body`;
  - menu para Minhas solicitações: o foco fica no próprio link;
  - marca para o início: o foco fica no link da marca;
  - item para carrinho, envio para confirmação e "Acompanhar o pedido": o foco vai para o `h1`, como pedido.
- Causa provável: `components/portal/foco-no-titulo.tsx` procura o `h1` no efeito disparado pela troca de `usePathname()`. Nas rotas com `loading.tsx`, nesse instante a tela é o esqueleto, sem `h1`. O efeito sai sem foco e não tenta de novo quando o conteúdo chega.
- Efeito: quem usa leitor de tela ou teclado perde o ponto de partida no meio da J-01, a categoria e o item. A RF-T04 e o handoff, seção 4, pedem o foco no `h1`.
- Correção pedida: mover o foco quando o `h1` do conteúdo novo aparecer, não só quando o caminho muda. Um caso no e2e deve conferir `document.activeElement` depois de cada troca da J-01.

### Média

**Achado 2. O desvio 12 diz "sem quadro" para estados que o Figma desenha.**

O próprio objeto da spec diz que "os textos são os dos quadros". Quadros encontrados:

| Estado | Quadro | Texto do Figma | Texto da tela |
| --- | --- | --- | --- |
| TELA-015 vazio | 39:5696 | "Seu carrinho está vazio" / "Escolha um serviço no catálogo. Você pode juntar vários serviços e várias pessoas em um único pedido." / botão "Ver o catálogo" | título igual / "Escolha um serviço no catálogo e adicione ao carrinho para pedir." / "Ir ao catálogo" |
| TELA-017 vazio (Abertas) | 44:4326 | "Você não tem solicitações abertas" / "Quando você pedir um serviço ou relatar um problema, o andamento aparece aqui." / "Ver o catálogo" | "Nenhuma solicitação aberta" / "... ele aparece aqui até ser concluído." / "Pedir um serviço" |
| TELA-017 erro | 44:4465 | "Não foi possível carregar as suas solicitações" / "O servidor não respondeu a tempo. Os seus pedidos continuam salvos. Tente de novo em instantes." / "Tentar de novo" | página de erro genérica |
| TELA-017 carregando | 44:4190 | "Carregando as suas solicitações." | "Carregando" (só para leitor de tela) |
| TELA-013 vazio | 56:9174 | "Nenhum serviço desta categoria está disponível para você" / texto de apoio / "Ver todas as categorias" | "Nenhum serviço nesta categoria" / "Os serviços desta categoria não estão disponíveis para você agora." / "Voltar ao início" |
| TELA-013 erro | 56:9322 | "Não foi possível carregar os serviços" / "A conexão falhou. Nada foi perdido. Tente de novo em instantes." / "Tentar de novo" | página de erro genérica |

O texto do vazio da TELA-013 nem está na lista do desvio 12. Os quadros 38:2657 (TELA-013 carregando) e 39:6534 (TELA-015 enviando) também existem.

Correção pedida:

- usar o texto dos quadros;
- para as abas Concluídas e Todas, derivar do quadro 44:4326 (seção 4);
- dar a 013 e 017 o erro do próprio segmento com o texto do quadro, em vez da página genérica;
- corrigir a lista do desvio 12.

**Achado 3. Rodapé sem "Política de privacidade".**

- Evidência: em todas as telas, o rodapé mostra só o nome do portal. O Figma (todos os quadros de 1280 e 360) mostra "Central de TI, Aurora Alimentos" e o link "Política de privacidade".
- A RF-T11 pede o rodapé, e nenhum desvio declara a falta.
- Num produto N3 com dados pessoais, o link da política em toda tela do solicitante é o ponto de acesso do titular.
- Correção pedida: link para a política no rodapé, ou desvio declarado com pendência e data.

**Achado 4. O erro de envio do carrinho pede uma correção que a tela não oferece.**

- Evidência: com `falharProximoEnvio`, a faixa diz "O pedido não foi enviado e nada foi criado. Corrija a linha marcada e envie de novo." A linha marcada diz "Confira os campos destacados.".
- Mas a linha só tem "Remover": "Editar respostas" fica para depois (RF-053 parcial), e não há campo destacado na tela.
- O texto do quadro supõe a ação de editar.
- Correção pedida: enquanto não houver edição, um texto que leve à ação possível, por exemplo "Remova a linha marcada e peça o serviço de novo pelo catálogo.". A linha deve ter um link para o item, se o caso de uso permitir.

**Achado 5. Página não encontrada e erro da raiz sem saída.**

- Evidência:
  - `/portais/nada` (404) mostra só "Página não encontrada" e "Esta página não existe ou não está disponível para você.", sem moldura (desvio 4) e sem nenhum link;
  - `/portais/quebrado` oferece só "Tentar de novo".
- Correção pedida: um link de saída (por exemplo "Ir para o início", para `/`) nas duas páginas da raiz. O texto em si serve (seção 4).

**Achado 6. O fim da J-01 leva a uma página provisória.**

- Evidência: na confirmação, o botão primário "Acompanhar o pedido" abre `/portais/ti/minhas-solicitacoes/REQ0001301`, que diz "O acompanhamento item por item chega na próxima versão do portal...". O caminho útil é o secundário dessa página.
- Correção pedida: até a TELA-018 existir, apontar o botão para Minhas solicitações com o rótulo "Ver minhas solicitações", ou manter a página e aceitar como pendência com data.

### Baixa

**Achado 7. Migalhas do item sem a categoria.**

- 1280: "Portal de TI > Catálogo > item". 360: volta para "Catálogo".
- No Figma, a migalha é "Central de TI > Acessos e identidade > item", e o 360 volta para a categoria.
- "Catálogo" aponta para `#categorias` do início. Não está declarado.

**Achado 8. A faixa de erro do formulário fica dentro do cartão e sem o botão de fechar.**

- No Figma (39:4661) a faixa está acima do formulário, na largura do conteúdo, com o X.
- O texto confere com o padrão do quadro ("Faltam n informações para enviar o pedido: ... Os campos estão marcados abaixo.").

**Achado 9. Linha indisponível do carrinho com outro texto.**

- Figma: "Este item não está mais disponível. Ele saiu do catálogo em 04/12/2026 e fica fora deste envio. Os outros serviços seguem normalmente."
- Tela: "Este item não está mais disponível. Remova do carrinho. Os outros serviços seguem normalmente." O plural vale mesmo com um só serviço restante.
- Na confirmação, com mais de um, sai "ficaram no carrinho por estar indisponível". O correto é "por estarem indisponíveis".

**Achado 10. Confirmação mais curta que o quadro.**

- Sem "Enviamos uma cópia para" seguido do e-mail.
- "Depois disso" com um dos três pontos.
- Se o e-mail não sai, omitir é o certo, mas a falta precisa estar declarada.

**Achado 11. Minhas solicitações em 360 com paginação.**

- O quadro de 360 usa "Carregar mais"; a tela usa "Anterior / 1 / Próxima".
- Funciona e cabe, mas não está declarado.

**Achado 12. O subtítulo do início promete o que a moldura tirou.**

- "Peça um serviço, relate um problema ou consulte um artigo." fica, sem "Relatar um problema" nem Conhecimento (desvio 2).
- Sugestão até a TELA-022: "Peça um serviço do catálogo.".

**Achado 13. Texto de carregando genérico.**

- O esqueleto anuncia "Carregando". O quadro 44:4190 pede "Carregando as suas solicitações.".
- O mesmo vale para outras telas com texto próprio.

## 3. O que foi verificado

### Por inteiro (exaustão, por script)

- **Páginas e estados conferidos (19 × 4 variantes, 76 conferências):**
  - 010 início e vazio;
  - 013 categoria e vazio;
  - 014 item, erro de validação, sem permissão e não encontrado;
  - 015 vazio, com linha, com linha indisponível e erro de envio;
  - 016 confirmação;
  - 017 Abertas, Concluídas e vazio;
  - página provisória do pedido;
  - erro e não encontrado da raiz;
  - carregando, só captura.
- **axe-core** (wcag2a, 2aa, 21a, 21aa, 22aa e best-practice): 0 violações em todas; 0 contrastes incompletos.
- **Rolagem e transbordo:** `scrollWidth` igual a `clientWidth` em todas. Nenhum filho escapa de caixa com borda.
- **CSP:** cabeçalho bloqueante com nonce e `strict-dynamic`, `style-src 'self' 'nonce-...'`, `object-src 'none'`, `frame-ancestors 'none'`. Zero eventos `securitypolicyviolation` nas 76 conferências. Também presentes `x-frame-options`, `nosniff`, HSTS, `referrer-policy` e `permissions-policy`.
- **Alvos:** nenhum controle com área efetiva abaixo de 44 px. A medida foi por `elementFromPoint` a partir do centro; rádio e caixa contam pelo rótulo.
- **Foco:** 62 paradas de Tab em 1280 claro e 56 em 360 escuro, com a J-01 e mais oito páginas. Todas com anel visível.
- **J-01 por clique** nas quatro variantes, até "Pedido REQ0001301 enviado".
- **J-01 só pelo teclado** em 1280 claro e 360 escuro:
  - menu em gaveta pelo Enter;
  - "Pedir um serviço", categoria, item;
  - envio vazio leva o foco ao primeiro campo inválido;
  - seta no `select`, digitação, "Adicionar ao carrinho", "Enviar pedido", confirmação com foco no `h1`.
- **Erros de campo:** `aria-invalid` e `aria-describedby` ligados à mensagem nos três campos. A faixa tem `role="alert"`.
- **Status:** `/portais/nada` 404. Item inexistente 200 com `noindex` (desvio 5 confirmado).
- **Capturas lado a lado** (protótipo à esquerda, tela à direita) de 010, 013, 014, 014 erro, 015, 015 indisponível, 015 erro de envio, 016 e 017, em 1280 e 360. Estados e tema escuro olhados por captura.
- **Texto fixo de cada tela** contra os quadros 38:813, 38:2397, 39:4224, 39:4661, 39:5209, 39:5918, 75:10941, 75:11417, 39:6337, 39:6659 e 44:3889, e os de 360 correspondentes. Fora o listado nos achados e o declarado, o texto confere, inclusive:
  - "Olá, Carla. Como podemos ajudar?", "Preencha o pedido", "Todos os campos são obrigatórios, exceto os marcados como opcional.", "Sobre este serviço", "Adicionar ao carrinho";
  - "Resumo do pedido", "Comentário para a equipe (opcional)", "Enviar pedido", "Continuar no catálogo", "Enviar 1 serviço";
  - "Itens do pedido", "Depois disso", "Acompanhar o pedido", "Voltar ao início";
  - "Minhas solicitações" e o subtítulo, as abas com contagem, "Abrir REQ...", "Mostrando 1 a 3 de 3 registros".

### Não verificado

- Os quadros de estado do Figma foram lidos como texto, não comparados por captura.
- Os estados "enviando" (39:6534) e "limite do carrinho" não foram provocados.
- Os erros de console:
  - foram três: um 500, o erro minificado 441 do React e um 404;
  - batem com as rotas simuladas de erro e de não encontrado;
  - não foram atribuídos página a página.
- Leitor de tela real, Firefox e Safari, larguras entre 361 e 1279 px.
- Projeto Supabase real, e-mail de cópia e tempos reais de carregamento.

## 4. Textos do desvio 12 (PEND-126): servem?

| Texto | Serve? | Proposta |
| --- | --- | --- |
| "Seu carrinho está vazio" e "Escolha um serviço no catálogo e adicione ao carrinho para pedir." | Não: há quadro (39:5696) | Texto do quadro; botão "Ver o catálogo" |
| "Nenhum serviço disponível neste portal" e "Quando o catálogo tiver serviços para você, eles aparecem aqui." | Sim | Sem quadro achado; tom certo. Sugiro tirar o cartão "Pedir um serviço" quando não há categoria |
| "Nenhuma solicitação aberta" e o apoio | Não: há quadro (44:4326) | Texto do quadro |
| "Nenhuma solicitação concluída" e "Os pedidos concluídos, cancelados ou recusados aparecem aqui." | Em parte | Pelo padrão do quadro: "Você não tem solicitações concluídas" e o apoio atual |
| "Nenhuma solicitação ainda" e o apoio | Em parte | "Você ainda não tem solicitações" e o apoio do quadro 44:4326 |
| "Não foi possível carregar esta página" e "Tente de novo em instantes. Se continuar, informe o código n ao suporte." | Sim, como erro genérico | Em 013 e 017, o texto dos quadros 56:9322 e 44:4465 |
| "Esta página não existe ou não está disponível para você." | Sim | Não revela se o recurso existe. Falta a saída (achado 5) |
| "Para quem é o pedido" e "Para você, nome" | Sim | Enquanto não houver `SeletorPessoa` |
| "Pedir para outra pessoa chega numa próxima versão do portal." | Não | Promessa de roteiro na tela da pessoa; tirar |
| "Este campo ainda não pode ser preenchido pelo portal. Fale com a equipe de atendimento." | Em parte | Serve se o campo for opcional. Se for obrigatório, a pessoa fica sem como enviar: esconder o item do portal ou declarar o caso |
| "Este pedido gera 1 item, para você." | Sim | Segue o padrão do quadro ("gera 3 itens, um por pessoa") |
| "Item fora do catálogo" | Sim | Nome de reserva da linha |
| "N serviço(s) ficou(aram) no carrinho por estar indisponível" | Sim, com a concordância do achado 9 | |
| Página provisória: "O acompanhamento item por item chega na próxima versão do portal..." e "Ver minhas solicitações" | Em parte | O texto serve como provisório; o problema é o caminho até ela (achado 6) |

## 5. Pendências propostas

| Id | Descrição | Origem |
| --- | --- | --- |
| PEND-160 | Foco no `h1` depois que o conteúdo da rota nova aparece (categoria, item, Minhas solicitações, início), com caso no e2e | Achado 1 |
| PEND-161 | Estados com quadro no Figma usam o texto do quadro (015 vazio, 017 vazio, erro e carregando, 013 vazio e erro); corrigir a lista do desvio 12 | Achados 2 e 13 |
| PEND-162 | Rodapé do portal com "Política de privacidade", ou desvio declarado | Achado 3 |
| PEND-163 | Texto do erro de envio do carrinho coerente com a ação disponível enquanto não houver "Editar respostas" | Achado 4 |
| PEND-164 | Link de saída no 404 e no erro da raiz | Achado 5 |
| PEND-165 | "Acompanhar o pedido" para Minhas solicitações até a TELA-018 | Achado 6 |
| PEND-166 | Diferenças baixas de composição e texto (migalha com categoria, faixa de erro acima do formulário, texto e concordância da linha indisponível, confirmação, "Carregar mais" em 360, subtítulo do início); declarar ou corrigir | Achados 7 a 12 |
