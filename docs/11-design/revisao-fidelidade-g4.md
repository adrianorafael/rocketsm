# Revisão de fidelidade do portão G4 (Fase 4: protótipo HTML)

- Papel: Designer revisora (P-053), no Opus. Não escrevi nenhuma linha do protótipo; pela R19, quem escreve não aprova. Conferi e não corrigi o HTML.
- Data da revisão: 11/12/2026.
- Objeto: `prototipo-html/` (63 quadros) e `docs/11-design/fidelidade-fase-4.md` no ramo `claude/vigilant-faraday-fp30fl`, a partir do commit `e8cd094`. Até o `3cbbdb2` nada mudou em `prototipo-html/` nem em `docs/11-design/`.
- Referência: arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura (capturas por `get_screenshot` e leitura de textos e interações pelo Plugin API, sem escrita).
- Método: conferência independente com scripts próprios fora do repositório (Playwright 1.63 com `chromium.launch()` sem opções e `file://`, Pillow e NumPy para a diferença de pixels, axe-core 4.14.1 já presente em `node_modules`). Nada foi instalado. As capturas ficaram no scratchpad da sessão, fora do repositório.

## 1. Parecer

**Aprovado com ressalvas.**

Nenhum achado impede o G4. Os seis pontos de partida navegam de ponta a ponta por clique, por teclado e no tema escuro. O texto confere com o Figma nos quadros amostrados de 1280. As variáveis CSS batem com o bloco `@theme` do handoff. Os números do relatório de quem escreveu se reproduzem.

As ressalvas são de acessibilidade e de responsividade, e três são altas:

- **Achado 1:** campos de busca sem indicador de foco em todas as telas.
- **Achado 2:** rolagem lateral entre 768 e 1279 px, e na TELA-226 já em 1280 px.
- **Achado 3:** sinais de forma da nota privada mais fracos que os do componente.

Condição do parecer:

- Os três achados altos são corrigidos no protótipo antes da revisão humana do G4.
- Os médios entram como pendência antes da spec de cada tela.

O relatório de quem escreveu precisa de correção em sete pontos (seção 4).

Defeitos do HTML e do Figma estão separados. Os do Figma são da Designer e não bloqueiam o protótipo.

| Severidade | No HTML | No Figma | Total |
| --- | --- | --- | --- |
| Bloqueante | 0 | 0 | 0 |
| Alta | 3 | 0 | 3 |
| Média | 6 | 0 | 6 |
| Baixa | 8 | 2 | 10 |
| **Total** | **17** | **2** | **19** |

Pendências que o controle marca "antes do G4" e continuam abertas:

- **PEND-041:** marcar os quadros como prontos no Figma, à mão. Não bloqueia: é só sinalização, e a API recusa a escrita.
- **PEND-053:** decidida aqui, na seção 5.2. A correção no Figma e no HTML entra no próximo passe.
- **PEND-055:** o quadro de 360 continua quebrado no Figma. O HTML está certo (tela cheia), então não bloqueia. A pendência cita o nó errado: `45:13800` é o quadro de 1280; o de 360 é `45:13966` (achado 19).

## 2. Achados

### Alta

**1. Campos de texto sem nenhum indicador de foco (WCAG 2.4.7).**

- Evidência: os 63 arquivos têm ao menos um `<input>` com `outline:none` no atributo `style`, e o contêiner não ganha anel em `:focus-within`.
  - A busca do cabeçalho do portal (`#busca-portal`) e a busca da barra superior do atendimento e da administração ("Buscar registros, pessoas e artigos") recebem o foco por Tab sem nenhuma mudança visível. Capturas da TELA-010 e da TELA-200 com o campo focado.
  - O campo "Adicionar pessoa" da TELA-014 (`39:4224`, `39:4661`) também, no principal formulário da J-01.
  - Conferido também por Tab em quatro telas (TELA-101, 014, 227 e 106), nas duas larguras e nos dois temas. Todo o resto tem anel de 2 px com afastamento de 2 px, e a exceção do `ItemNav` está aplicada.
  - `assets/feedsm.css` tem `.controle:focus-visible`, que nunca dispara, porque o foco fica no `input` de dentro.
- Correção: tirar o `outline:none` dos `input` gerados por `_fonte/` e pôr `.controle:focus-within { outline: 2px solid var(--borda-foco); outline-offset: 2px; }`. Depois, conferir de novo por Tab.

**2. Rolagem lateral de 768 a 1279 px; TELA-226 rola já em 1280.**

- Evidência (Playwright, `scrollWidth` do documento):

| Largura | Arquivos com rolagem lateral | Exemplos |
| --- | --- | --- |
| 1440 | 0 | |
| 1366 | 0 | |
| 1280 | 1 | `tela-226-integracoes.html` (1313 px) |
| 1024 | 7 | TELA-100 (1232), 101 (1194), 226, 227, 229 e 245 |
| 900 | 28 | TELA-014 e 015 (974 px) e outras |
| 768 | 61 de 63 | todas, salvo duas |
| 767 e 360 | 0 | |

- Na TELA-226 (`83:11742`, ponto de partida da J-04), a tabela de origens tem 988 px e passa da borda do cartão. A coluna Situação sai do cartão e a etiqueta "Desativada" fica cortada. No Figma as células quebram linha ("Monitoramento e NOC", "38 recebidas, 0 recusadas") e a tabela cabe. O relatório classifica esse quadro como "visual menor" (4,77%): a diferença de pixels só mede a área comum de 1280 px e não vê o que passa dela.
- Na TELA-101 a 1024 px a fila tem 1194 px. O `componentes.md` (linha da `LinhaFila`) pede que a linha caiba de 1024 a 1536 px sem rolagem horizontal.
- O handoff, seção 3, define as faixas md (768) e lg (1024). O relatório só testou 1440 e 360.
- Correção:
  - Deixar as células das tabelas quebrar linha, como no Figma.
  - Aplicar entre 768 e 1279 px o comportamento das faixas md e lg do handoff: navegação recolhida a partir de 1024; abaixo disso, a mesma gaveta de 360.
  - Repetir a medida de `scrollWidth` em 768, 1024 e 1280.

**3. Nota privada com sinais de forma mais fracos que os do componente.**

- Evidência:
  - Borda tracejada de 1 px no HTML (`.nota-privada` e `.editor-nota--privada` em `assets/feedsm.css`) contra 2 px no Figma (`47:17896`, pixel conferido na borda do editor) e no `componentes.md`: "Tracejada, de 2 px", e no `EditorNotaMovel`, "borda tracejada de 2 px".
  - A 360 (`47:19809`), o Figma usa o `EditorNotaMovel`: dois botões de 44 px em pilha, o aviso completo "Só a equipe de atendimento vai ver. Não vai por e-mail nem aparece no portal." com cadeado, e o botão Salvar nota privada na largura toda.
  - O HTML a 360 mantém o editor de 1280. O aviso fica curto ("Só a equipe de atendimento vai ver."), e o controle segmentado passa 8 px da borda do editor (botão Nota privada termina em 352 px; a caixa, em 344 px). Isso vale nos 13 arquivos que usam o editor do INC0004512 (TELA-106 atividade, 119, 120, 123 e 132).
- Por que alta: a nota privada é o sinal que separa o que o solicitante não pode ver (`componentes.md`, seção da nota). O `EditorNotaMovel` diz que mantém todos os sinais a 360.
- Correção: borda de 2 px nos dois componentes e, abaixo de 768 px, o leiaute do `EditorNotaMovel` com o aviso completo.

### Média

**4. Duas interações do Figma faltam no HTML.**

- Evidência: li no Figma as 128 reações das páginas 05, 06 e 07 (32 + 75 + 21, confere com `prototipos-e-fluxos.md`) e cliquei cada uma no HTML. Resultado: 122 levam ao quadro certo no teste automático, 1 é o avanço temporizado (conferido à parte) e 5 não aconteceram no teste. Dessas 5:
  - Faltam de fato as duas abas "Atividade" de `114:61087` e `114:61694` (prioridade ajustada e escalado), que no Figma voltam a `47:17896`. No HTML a aba Atividade está selecionada e sem `href`, e esses quadros não têm caminho de volta ao incidente pelo Figma.
  - As abas Testar payload e Entregas de `83:14333` ficam atrás do diálogo do token. No HTML o fundo é `inert`, o que é o certo para um modal; o caminho segue pelos botões do diálogo.
  - O REQ0001024 de `44:3889` existe como o link "Abrir REQ0001024" (`data-interacao="44:4808"`); refeito por clique, leva a `tela-018-detalhe-da-requisicao.html`. A falha era só do casamento de texto do meu teste.
- Total: 123 certas por clique, 1 temporizada certa, 2 ausentes e 2 atrás de modal (128).
- Correção: nos dois quadros de aviso, a aba Atividade leva a `tela-106-atividade-nota-privada.html`.

**5. Diálogo do token sem o botão Fechar.**

- Evidência: o Figma tem o X no cabeçalho do diálogo em `83:14333` (1280) e `83:14657` (360). O `tela-229-token-exibido.html` não tem. O D-09 do relatório só cita as divisórias. Esc leva às entregas, como o Concluir.
- Correção: X com `aria-label="Fechar"` e o mesmo destino do Concluir.

**6. Portal a 360: ações lado a lado onde o Figma empilha.**

- Evidência:
  - TELA-014 (`39:4380` e `39:4427` escuro): o Figma empilha Solicitar agora e Adicionar ao carrinho na largura toda. No HTML ficam lado a lado, e "Adicionar ao carrinho" termina em 350 px, 6 px além da borda do cartão (344 px). É a faixa de 71% de diferença em y 1560 nos dois temas.
  - TELA-010 (`38:1178`): o Figma empilha a busca e o botão Buscar. O HTML os põe lado a lado e corta o texto de exemplo do campo ("Busque um serviço ou ar").
  - TELA-042 (`123:22858`): o mesmo, já registrado no relatório.
- Correção: abaixo de 768 px, ações principais do formulário e da busca em pilha, na largura toda.

**7. Cartões da fila a 360 sem parte do conteúdo do Figma (TELA-101, `41:2796`).**

- Evidência: além do "Selecionar" e do "Ordenado por prazo de SLA", que o relatório já lista, faltam no HTML:
  - o selo "Incidente grave" do INC0004498;
  - o contador de tarefas ("1") do INC0004512;
  - o estado em texto com "sem responsável" ("Novo, sem responsável", "Aberta, sem responsável"); no HTML o estado vai como etiqueta, e a falta de responsável só aparece pelo ícone do avatar.
  - O número do registro no Figma é código em cinza, não link azul.
- Correção: o cartão de 360 segue o conteúdo do `CartaoQuadro` e da fila de 360 do Figma (decisão da seção 5.3).

**8. Falhas apontadas pelo axe-core em 360, 1280, claro e escuro.**

| Regra | Impacto | Arquivos | Onde |
| --- | --- | --- | --- |
| `label-content-name-mismatch` (WCAG 2.5.3) | sério | 18 | Botão do avatar "CM" com nome "Perfil de Carla Mendes"; a 360, o link da marca reduzida "SM" |
| `definition-list` e `dlitem` | sério | 6 | TELA-042 (4 quadros), TELA-106 aba SLA e TELA-228: `dt` e `dd` dentro de `div` dentro de `div` no `dl` |
| `listitem` | sério | 2 | TELA-017 e 022: `li` cujo pai tem `role="tabpanel"` |
| `region` | moderado | 7 | Administração a 360: o seletor "Seção da administração" fora de qualquer marco |
| `heading-order` | moderado | 2 | TELA-013 e 110: salto de nível de título |
| `landmark-unique` | moderado | 1 | TELA-010: duas buscas sem nome distinto |
| `aria-allowed-role` | menor | 2 | TELA-017 e 022: `role="tabpanel"` em `ul` |

- Contraste: nenhuma violação nos 63 arquivos nos quatro modos. No escuro, 3.584 nós de texto aprovados em 44 pares distintos; o menor é `#9AA1AE` sobre `#272C36`, com 5,38:1. Nenhum caso ficou incompleto.
- Correção: nome acessível que comece pelo texto visível, ou iniciais marcadas como decorativas e a marca com o nome por extenso visível ao leitor; `dl` com `div` de um nível só nas TELA-042, 106 e 228; lista com `ul` dentro do painel; seletor de seção dentro de `nav`; títulos em ordem.

**9. Alvos de toque a 360 abaixo do handoff.**

- Evidência: medi 1.405 controles visíveis dos 63 arquivos a 360.
  - Os 80 links de `Migalhas` têm 20 px de altura. O handoff, seção 4, pede área de 44 px, e o G3 (achado 10) deixou isso para a Fase 4.
  - Os botões de remover pessoa ("Remover Bruno Tavares") e de remover filtro têm 16 x 16 px.
  - O fechar dos avisos tem 20 x 20 px.
- Esses alvos ficam abaixo dos 24 px da WCAG 2.5.8 sem contar o espaçamento, e abaixo do alvo de 44 px do projeto.
- Correção: área de clique de 44 px (respiro ou pseudo-elemento) nesses três tipos, sem mudar o desenho.

### Baixa

**10. Botões de ação feitos com `<a>`.**

- Evidência: Voltar, Cancelar pedido, Concluir e Fechar dos diálogos são links com `href` para o quadro seguinte. No protótipo isso funciona.
- Correção: nenhuma no protótipo. Na spec de cada tela, ação que muda dado é `<button>`.

**11. Ícone de alerta neutro no diálogo de rejeição (`45:13800`).**

- Evidência: o triângulo é vermelho (crítico) no Figma e cinza escuro no HTML.
- Correção: cor de `estado/critico`.

**12. Coluna ordenada sem destaque e caixa de seleção desmarcada no escuro (TELA-101).**

- Evidência:
  - No Figma o cabeçalho "Prazo de SLA" da coluna ordenada é mais forte que os demais; no HTML é igual aos outros, nos dois temas (`41:70` e `41:1945`).
  - No escuro (`41:1945`), a caixa desmarcada do HTML é preenchida de cinza; no Figma é só o contorno.
  - Hipótese, não medida: o deslocamento vertical de 12 px pesa mais nos 13,43% do escuro que essas duas diferenças, porque as caixas são pequenas e o cabeçalho também difere no claro, que dá 10,70%. Não separei a contribuição de cada uma.
- Correção: peso forte e cor primária no cabeçalho ordenado (com `aria-sort`), e a caixa desmarcada só com contorno nos dois temas.

**13. Bloco do segredo com borda de 1 px (TELA-229).**

- Evidência: o aviso "Copie agora" tem borda tracejada de 2 px no Figma e de 1 px no HTML.
- Correção: 2 px, como no achado 3.

**14. Título truncado na barra do aplicativo das TELA-105 e 109 a 360.**

- Evidência: "Detalhe do RIT…" e "Detalhe da tarefa…". O G3 (achado 11) mandou seguir a TELA-106 de 360 (`47:19809`), que põe o número do registro na barra e duas ações principais.
- Fora isso, as TELA-105 e 109 a 360 seguem o padrão: Resumo antes das abas, abas que rolam e ações empilhadas. O G3 pediu essa conferência.
- Correção: título da barra igual ao número do registro.

**15. `README.md` do protótipo diz mais do que o HTML faz.**

- Evidência:
  - "Links e botões com `data-interacao` seguem as reações do protótipo do Figma." Há 241 marcações `data-interacao` em 206 pares de origem e destino, contra 117 pares do Figma.
  - Dos 93 a mais, a maior parte é navegação do cabeçalho e ação do cabeçalho do registro repetida nos quadros derivados (Resolver, Colocar em espera, P2 Alta), o que é razoável. Mas não são reações do Figma.
- Correção: "Links e botões com `data-interacao` levam ao quadro convertido; as reações do Figma estão todas entre eles, menos as duas do achado 4."

**16. Ordem e estilo que o Figma já decide (TELA-038 e TELA-123).**

- Evidência:
  - `122:14715`: no Figma a faixa de cancelamento parcial fica abaixo da trilha e acima do título do pedido; no HTML fica abaixo do título. O relatório a trata como suposição (PEND-051).
  - `114:62233`: a segunda frase de erro é, no Figma, texto vermelho sem ícone; o HTML acrescenta o ícone de erro de campo. O relatório também a trata como suposição.
- Correção: faixa na ordem do Figma. A segunda frase sai pela decisão da seção 5.2; enquanto ficar, sem ícone.

**17. Etiqueta de estado e paginação da TELA-017 (`44:3889`).**

- Evidência: no Figma a etiqueta de estado de cada cartão fica alinhada à direita do cartão; no HTML vem colada ao título. O botão Anterior desabilitado é preenchido de cinza no Figma e só contornado no HTML. É o que o relatório chama de "etiquetas de estado e chips (D-05)"; os cantos conferem (seção 5.1).
- Correção: etiqueta à direita e Anterior desabilitado como no componente `Paginacao`.

### No Figma (para a Designer)

**18. Juliana Prado com dois cargos.**

- Evidência: "Coordenador de grupo" na navegação de `114:60706` e `114:61087`, e "Coordenadora" em `55:16975`. O HTML copia os dois.
- Correção: "Coordenadora de grupo" nos quadros da TELA-119 e 120.

**19. Nó errado na PEND-055 e quadro de 360 quebrado.**

- Evidência: confirmo o D-12. O diálogo de `45:13966` é mais largo que a tela e aparece cortado à esquerda. A PEND-055, em `pendencias.md`, cita `45:13800`, que é o quadro de 1280.
- Correção: na pendência, trocar o nó por `45:13966`; no Figma, abrir o diálogo em tela cheia, como os outros quadros de 360.

## 3. O que foi verificado

### Por inteiro (exaustão, por script)

| Critério | Verificação | Resultado |
| --- | --- | --- |
| Interações | As 128 reações das páginas 05, 06 e 07 lidas no Figma, cada uma clicada no HTML a 1280 e a 360 | 123 certas por clique (122 no teste automático e o REQ0001024 refeito à mão), 1 temporizada certa, 2 ausentes (achado 4), 2 atrás de modal (correto): 128. A 360, as que ficam na navegação lateral saem pelo menu |
| Fluxos | Os seis pontos de partida (J-01 portal, J-01 Teams, J-01 atendimento, J-02, J-03 e J-04), caminho feliz de ponta a ponta sem recarregar | 41 passos certos por clique, 41 por teclado (foco e Enter) e 41 no escuro, com o tema mantido em todos os links |
| Diálogos | Os 16 diálogos, a 1280 e a 360: Esc, destino do Esc contra o Voltar ou Cancelar do Figma, foco inicial e Tab até dar a volta | Nos 16, nas duas larguras, Esc leva ao destino do Figma e o Tab não alcança nenhum elemento da página fora do diálogo; o único passo para fora é a barra do próprio navegador, normal no `showModal` |
| Menu de 360 | Abrir, seguir um link, Esc, nas TELA-010, 108 e 101; seletor de seção da TELA-200 | `aria-expanded` troca, Esc fecha e devolve o foco ao botão Menu, o seletor leva à TELA-226 |
| Rolagem lateral | 63 arquivos em 360, 767, 768, 900, 1023, 1024, 1279, 1280, 1300, 1366 e 1440 | Achado 2 |
| Tokens | As variáveis de `assets/tema.css` contra o bloco da seção 1.1 de `handoff.md` | `:root` 152 de 152 iguais (primitivos e tema claro); escuro 59 de 59 iguais; densidade compacta 10 de 10 iguais; `@theme` 101 iguais. Diferenças aceitas: as 9 linhas `--*: initial` não existem sem Tailwind, e `--radius-total` vale `9999px` contra `calc(infinity * 1px)`, com o mesmo efeito. `feedsm.css` não tem cor fixa, e nenhuma variável usada fica sem definição |
| Acessibilidade | axe-core 4.14.1 (WCAG 2.0, 2.1 e 2.2 A e AA e boas práticas) nos 63 arquivos, em 1280 e 360, claro e escuro | Achado 8; contraste sem falha |
| Alvos de toque | 1.405 controles visíveis a 360 | Achado 9 |
| Travessão | Comando da R17 em `prototipo-html/` e `docs/11-design/` | 0 |
| Dados fictícios | Domínios, e-mails, endereços IP, CPF e telefones em `prototipo-html/` | Só `aurora.example` e subdomínios. O único número com cara de IP é trecho de caminho SVG |
| Segredos | `npm run scan` (os quatro scanners) e busca de padrões de token, `Bearer` e JWT | Limpo. O token de webhook aparece só na TELA-229 e é o texto fictício do Figma (`83:14333`), aceito no G3 |

### Amostrado: 29 quadros

A diferença de pixels usa o mesmo limiar do relatório (canal acima de 48 em 255), para comparar, e um segundo limiar mais fino (acima de 16), como sinal independente. "Olho" quer dizer que olhei os recortes lado a lado; "pixel" quer dizer só a diferença, sem leitura visual detalhada.

| Quadro | Tela | Modo | Pixels (>48) | Pixels (>16) | Conferência | Nota do relatório confere? |
| --- | --- | --- | --- | --- | --- | --- |
| `41:70` | 101 | 1280 claro | 10,70% | 23,12% | olho | Sim; falta o destaque da coluna ordenada (achado 12) |
| `122:14439` | 038 | 1280 claro | 29,44% (diálogo 9,47%) | 32,77% | olho | Sim: posição do diálogo |
| `122:14904` | 038 | 1280 claro | 27,75% (diálogo 9,86%) | 32,49% | pixel | Número confere; só pixel |
| `45:13800` | 022 | 1280 claro | 4,23% (diálogo 10,27%) | 6,69% | olho | Sim; ícone (achado 11) |
| `145:37438` | 130 | 1280 claro | 7,71% (diálogo 9,42%) | 11,69% | pixel | Número confere; só pixel |
| `145:37592` | 130 | 1280 claro | 7,53% (diálogo 8,88%) | 11,42% | pixel | Número confere; só pixel |
| `51:11986` | 105 | 1280 claro | 6,75% | 9,73% | olho | Sim: botões do cabeçalho e texto deslocado |
| `48:11288` | 106 | 1280 claro | 7,38% | 9,99% | pixel | Número confere; só pixel |
| `39:4661` | 014 | 1280 claro | 5,21% | 7,16% | pixel | Número confere; só pixel |
| `114:61087` | 119 | 1280 claro | 11,12% | 13,71% | olho | Sim: posição do aviso; falta a aba Atividade (achado 4) |
| `55:16975` | 111 | 1280 claro | 6,54% | 9,07% | pixel | Número confere; só pixel |
| `83:12823` | 227 | 1280 claro | 4,98% | 8,51% | pixel | Número confere; só pixel |
| `83:14333` | 229 | 1280 claro | 4,95% (diálogo 9,08%) | 6,86% | olho | Em parte: falta o X (achado 5) |
| `126:23044` | 245 | 1280 claro | 23,67% (diálogo 8,84%) | 29,43% | olho (recorte) | Sim: o conteúdo do diálogo bate; só a posição (D-01) |
| `47:17896` | 106 | 1280 claro | 5,86% | 8,08% | olho | Em parte: borda da nota (achado 3) |
| `83:11742` | 226 | 1280 claro | 4,77% | 12,73% | olho | **Não**: a tabela passa do cartão e a página rola (achado 2) |
| `114:62233` | 123 | 1280 claro | 15,66% | 21,21% | olho | Em parte: ícone na segunda frase de erro (achado 16) |
| `122:14715` | 038 | 1280 claro | 3,64% | 9,38% | olho | Em parte: a faixa não é suposição e está fora da ordem do Figma (achado 16) |
| `123:23159` | 042 | 1280 claro | 1,93% | 3,02% | olho | Sim |
| `114:60706` | 119 | 1280 claro | 22,62% | 26,75% | olho | Sim; o diálogo bate |
| `45:13966` | 022 | 360 claro | 71,00% | 72,00% | olho | Sim (D-12) |
| `47:19809` | 106 | 360 claro | 21,05% | 25,79% | olho | Em parte: faltam o editor de 360 e o aviso (achado 3) |
| `83:14657` | 229 | 360 claro | 31,79% | 63,96% | olho | Em parte: falta o X (achado 5) |
| `41:2796` | 101 | 360 claro | 14,60% | 26,02% | olho | Em parte: falta conteúdo dos cartões (achado 7) |
| `39:4380` | 014 | 360 claro | 13,22% | 17,00% | olho | **Não**: o relatório não anota a fila de ações nem o botão que passa do cartão (achado 6) |
| `41:1945` | 101 | 1280 escuro | 13,43% | 25,77% | olho | Em parte: deslocamento vertical, caixa e cabeçalho (achado 12); a parte de cada um não foi medida |
| `148:80913` | 105 | 1280 escuro | 6,21% | 9,82% | olho | Sim: conteúdo e cores batem; texto deslocado poucos px |
| `38:1178` | 010 | 360 escuro | 6,88% | 11,47% | olho | **Não**: busca e botão lado a lado (achado 6) |
| `39:4427` | 014 | 360 escuro | 12,96% | 17,08% | pixel, por faixa | Faixa pior em y 1560, 71%: os botões do achado 6 |

- A amostra cobre os piores de cada tabela do relatório:
  - 1280 com diálogo: `122:14439`, 29,44%;
  - 1280 sem diálogo: `41:70`, 10,70%;
  - 360: `45:13966`, 71%;
  - escuro: `41:1945`, 13,43%;
  - 360 escuro: `39:4427`, 12,96%.
- Diálogos de um fluxo inteiro: os cinco da J-01 (`45:13800`, `122:14439`, `122:14904`, `145:37438` e `145:37592`, os três do meio só por pixel) e os dois da J-04 (`83:14333` e `126:23044`, ambos olhados no recorte).
- Cinco quadros de 360 e quatro do escuro; três do escuro olhados (`41:1945`, `148:80913` e `38:1178`).
- Dos 29, 21 foram olhados e 8 ficaram só na diferença de pixels.
- Recorte do diálogo: refiz os sete recortes de 1280 que tenho capturados pelas caixas do Figma do `capturar.mjs` e pelas caixas que medi no HTML. Os números batem com os do relatório até a casa centesimal.

### Texto

- 1280: 307 textos do Figma em 13 quadros, lidos pelo Plugin API só nos nós visíveis, foram procurados no HTML. Os 307 estão lá.
  - No `41:70` fiz a conferência nos dois sentidos, com o texto visível na tela: os 98 textos do Figma estão no HTML.
  - Do HTML, só "Ir para o conteúdo" não está no Figma.
- 360: nos dois sentidos, contra o texto visível a 360.
  - `39:4380` e `83:14657` conferem.
  - `47:19809` tem o aviso curto (achado 3), e o Resumo mostra Impacto, Urgência, Canal e Aberto em, que o Figma de 360 esconde.
  - `41:2796` tem as faltas do achado 7.
- Textos que o HTML acrescenta para leitor de tela (D-10): lidos e coerentes. A exceção é o nome do botão do avatar (achado 8).
- Os textos acrescentados estão em português, sem travessão e com dados só fictícios.

### Não verificado

- Os oito quadros marcados "pixel" na tabela acima, sem leitura visual detalhada.
- A ordem de tabulação completa das 63 telas. Fiz em quatro, mais os 16 diálogos.
- Leitor de tela real (NVDA, VoiceOver). O axe não substitui; a D-13 e a PEND-057 continuam.
- Os quadros de 1536 px e as telas do MVP fora dos seis fluxos.
- O 360 escuro fora dos quatro quadros do relatório.

## 4. Divergências com o relatório de quem escreveu

1. **Os números se reproduzem, mas a classificação nem sempre.** Com o mesmo limiar e a mesma janela, cheguei aos mesmos números em todos os 29 quadros (o recorte do diálogo também). Isso prova que a medida é repetível, não que ela vê tudo.
   - O limiar fino (acima de 16) dobra o número em `41:70`, `41:1945` e `83:14657`.
   - A área comum de 1280 esconde o que passa da janela: é o caso de `83:11742` (achado 2).
2. **Seção 4, "1440 e 360 px sem rolagem lateral":** é verdade nessas duas larguras, mas não em 768 a 1279, nem na TELA-226 a 1280 (achado 2).
3. **Seção 5, "anel de 2 px ... em todo controle" e "contraste ... não refiz":** o anel falta nos campos de busca e no "Adicionar pessoa" (achado 1). O contraste eu refiz no escuro e passa (achado 8).
4. **Tabelas de 360:**
   - Faltam observações em `38:1052` e `38:1178` (busca), `39:4380` (ações) e `41:2796` (conteúdo dos cartões); ver os achados 6 e 7.
   - A TELA-018 a 360 aparece com dois números: 3351 px e 10,7% na tabela de 360 claro, e 3355 px e 10,78% na coluna de 360 claro da tabela do escuro.
5. **Suposições da seção 3:** nenhuma das cinco é suposição, porque o Figma decide todas.
   - P3 e P4: as cores conferem pixel a pixel em `41:70`: P3 com fundo `#FEF5DC` e texto `#7A4708`, P4 com fundo `#EEF0F3` e texto `#3D4450`.
   - A pessoa JP: está na navegação de `114:60706`.
   - O tom informativo da faixa "já decidida": `123:23159`.
   - A faixa de `122:14715`: o Figma a põe acima do título, e o HTML diverge (achado 16).
   - O estilo da segunda frase de erro de `114:62233`: no Figma, texto vermelho sem ícone; o HTML acrescenta o ícone (achado 16).
6. **`pendencias.md`, PEND-055:** o nó citado é o de 1280 (achado 19).
7. **D-05, chips em pílula:** não encontrei o desvio descrito (seção 5.1); a diferença real da TELA-017 é a do achado 17.

## 5. Decisões e recomendações

### 5.1 Desvios D-01 a D-13

| Desvio | Parecer | Recomendação |
| --- | --- | --- |
| D-01 posição do diálogo | Aceito. O recorte confirma que o conteúdo bate (8,84% a 10,27% nos sete quadros) | Manter a P-081. No produto, diálogo com altura máxima da janela e rolagem no corpo: o de `122:14904` tem 794 px e quase não cabe numa janela de 800 |
| D-02 abas como links | Aceito | Manter a P-082 |
| D-03 fonte em subconjunto | Aceito | No produto, conferir o subconjunto com acentos e o `ç` (a verificar) |
| D-04 largura de 1280 | Aceito para a medida | A conferência de que nada quebra precisa incluir 768 e 1024 (achado 2) |
| D-05 chips em pílula | Não se confirma | Nas TELA-013, 017 e 022 do HTML não há filtro em pílula: a única forma de pílula é o avatar e o contador das abas, que são pílula também no Figma (`44:3889`, `45:13800`, conferido ampliado); a `EtiquetaEstado` tem canto de 4 px nos dois. O que diverge na TELA-017 é a posição da etiqueta e a paginação (achado 17). O relatório deve retirar o D-05 ou dizer a que elemento se refere |
| D-06 aviso fixo | Aceito | Manter a P-081 |
| D-07 duas frases de erro | Decidido na 5.2 | |
| D-08 crachá do carrinho | Aceito: o HTML segue a propriedade e está certo | O Figma corrige (PEND-052) |
| D-09 diálogo do token | Aceito quanto às divisórias, que vêm do componente Modal | Acrescentar o X (achado 5) |
| D-10 nomes acessíveis | Aceito; textos lidos | Corrigir o nome do avatar e da marca (achado 8) |
| D-11 360 por CSS geral | Aceito como técnica do protótipo | Conteúdo de 360 decidido na 5.3 |
| D-12 quadro de 360 quebrado | Aceito: o HTML está certo | O Figma corrige (achado 19) |
| D-13 tabelas em cartão | Concordo | No produto, marcação de lista própria a 360 (PEND-057). Vale também para a TELA-245 |

### 5.2 Suposições da PEND-051 e PEND-053

| Suposição | Decisão |
| --- | --- |
| Tons de P3 e P4 | Confirmados: são os do Figma |
| Faixa de cancelamento parcial (`122:14715`) | O Figma decide: a faixa fica abaixo da trilha e **acima** do título do pedido. O HTML a põe abaixo do título; mudar para a ordem do Figma (achado 16). É a mensagem do que acabou de acontecer e vem antes do resto |
| Pessoa JP na TELA-119 | Confirmada: Juliana Prado é a coordenadora que ajusta a prioridade (P-057, a ação some para quem não tem permissão). No HTML ela aparece na navegação de `114:61087` e no texto da atividade e do aviso (`_fonte/telas/atendimento.mjs`); não achei uma lista de histórico com as iniciais JP, como o relatório sugere. Cargo no achado 18 |
| Segunda mensagem de erro da TELA-123 (PEND-053) | Duplicada. Fica só a do campo Grupo, "Escolha o grupo que vai fazer a tarefa.", ligada por `aria-describedby`. A segunda linha sai do Figma e do HTML. Até o Figma mudar, o HTML pode tirá-la; enquanto ficar, sem ícone, como no Figma (achado 16) |
| Faixa "já decidida" informativa | Confirmada: é a do Figma |

### 5.3 PEND-056: o produto segue o 360 do Figma?

Regra usada: segue o Figma quando o que ele esconde continua alcançável a 360. Quando esconder tira uma função, só com resposta da Designer de onde ela fica.

| Ponto | Decisão | Por quê |
| --- | --- | --- |
| Título da página (`h1`) | Segue o Figma no visual: o `h1` fica, oculto visualmente (`visualmente-oculto`) abaixo de 768 px, e a barra do aplicativo mostra o título curto | O foco vai para o `h1` na troca de quadro (handoff, seção 4); ele não pode sair do documento |
| Botões do calendário (Semana, Filtros, Registrar mudança) | **Em aberto.** Semana pode seguir o Figma (some, a agenda substitui a grade). Filtros e Registrar mudança ficam no HTML até a Designer mostrar onde estão a 360. Não capturei o quadro de 360 do calendário para ver se há outro caminho | "Registrar mudança" é desvio da J-03; esconder sem outro caminho tira a função |
| Trilha do registro | Segue o Figma: a 360 vira um link de volta ao nível de cima ("Incidentes"), com área de 44 px | A função (subir um nível) fica, e o alvo resolve o achado 9 |
| "Selecionar" e "Ordenado por prazo de SLA" na fila | Segue o Figma: entram no HTML | Devolvem a ação em lote a 360 e dizem a ordem, que o cabeçalho escondido não diz mais |
| Conteúdo do cartão da fila | Segue o Figma (achado 7) | O selo de incidente grave e o "sem responsável" são informação de triagem |
| Resumo do registro a 360 (Impacto, Urgência, Canal, Aberto em) | Segue o Figma: esses campos ficam na aba Detalhes | Continuam alcançáveis |
| Cartões de entrega da TELA-245 | Segue o Figma: duas linhas por entrega e o detalhe em Ver payload | Nada se perde; o detalhe já existe no diálogo |

## 6. Texto proposto para o controle

Não editei `docs/00-controle`. Proponho a quem mantém o controle:

**Registro de aprovações, linha G4:**

| G4 | Fase 4, protótipo HTML | Designer revisora (P-053, squad); revisor humano pendente | Aprovado com ressalvas pela squad; revisão humana pendente | 2026-12-11 | Parecer em [11-design/revisao-fidelidade-g4.md](../11-design/revisao-fidelidade-g4.md): 0 bloqueantes, 3 altas, 6 médias, 8 baixas no HTML e 2 baixas no Figma. 128 interações conferidas (2 ausentes), seis fluxos de ponta a ponta, texto e tokens conferidos. Altas (foco dos campos de busca, rolagem lateral de 768 a 1279 px, sinais da nota privada) a corrigir antes da revisão humana. PEND-051 e 053 decididas no parecer; PEND-056 decidida salvo o calendário de 360 (fica na PEND-084); PEND-080 a PEND-087 |

**Pendências:**

| ID | Item | Origem | Impacto | Quando |
| --- | --- | --- | --- | --- |
| PEND-080 | Indicador de foco nos campos de busca e no "Adicionar pessoa" (`.controle:focus-within`, sem `outline:none`) | G4, achado 1 | Falha da WCAG 2.4.7 em todas as telas | Antes da revisão humana do G4 |
| PEND-081 | Sem rolagem lateral de 768 a 1279 px e na TELA-226 a 1280; células de tabela quebram linha | G4, achado 2 | Layout quebrado em tablet e na largura de referência | Antes da revisão humana do G4 |
| PEND-082 | Nota privada com tracejado de 2 px e `EditorNotaMovel` abaixo de 768 px (aviso completo, botões em pilha) | G4, achados 3 e 13 | Sinal de privacidade mais fraco que o do componente | Antes da revisão humana do G4 |
| PEND-083 | Aba Atividade de `114:61087` e `114:61694`, X do diálogo do token, faixa de `122:14715` acima do título, segunda frase de erro de `114:62233` sem ícone, etiqueta de estado e paginação da TELA-017 | G4, achados 4, 5, 16 e 17 | Interação e leiaute do Figma ausentes | Próximo passe do protótipo |
| PEND-084 | 360 do portal e da fila conforme o Figma e a seção 5.3 do parecer (ações em pilha, cartão da fila, Selecionar, link de volta, `h1` oculto); a Designer mostra onde ficam Filtros e Registrar mudança no calendário de 360 | G4, achados 6 e 7, seção 5.3; herda o resto da PEND-056 | HTML e Figma divergem a 360; função da J-03 a 360 indefinida | Próximo passe do protótipo; o calendário antes da spec da tela |
| PEND-085 | Falhas do axe-core (nome do avatar e da marca, `dl` das TELA-042, 106 e 228, `li` das TELA-017 e 022, marco do seletor de seção, ordem de títulos) e alvos de 44 px a 360 (trilha, remover, fechar aviso) | G4, achados 8 e 9 | Acessibilidade | Próximo passe do protótipo |
| PEND-086 | Figma: cargo de Juliana Prado nas TELA-119 e 120, tirar a segunda frase de erro da TELA-123, quadro `45:13966`; corrigir o nó da PEND-055 para `45:13966` | G4, achados 18 e 19 e seção 5.2 | Conteúdo do Figma | Designer, próximo passe |
| PEND-087 | Corrigir `fidelidade-fase-4.md` (seção 4 sobre rolagem lateral, seção 5 sobre foco e contraste, notas de `83:11742`, `39:4380`, `38:1178` e `41:2796`, número da TELA-018 a 360, suposições que o Figma decide, D-05 e a causa dos 13,43% do escuro) e a frase do `data-interacao` no `prototipo-html/README.md` | G4, seção 4 e achado 15 | Documento diz mais do que o protótipo faz (R13) | Com a PEND-080 |

Fechamentos propostos:

- **PEND-051:** fechada pela seção 5.2.
- **PEND-053:** fechada pela decisão da seção 5.2; a correção fica na PEND-086.
- **PEND-056:** fechada pela seção 5.3, salvo o calendário de 360, que passa para a PEND-084 com o resto da execução.

## 7. Reconferência

- Data: 11/12/2026, sobre o `45625cb`. O autor corrigiu as ressalvas nos commits `a1b205f` a `94e72d8`; o resumo dele está em `docs/00-controle/pendencias.md` (PEND-080 a 085, 087 e 089).
- Método: os meus próprios scripts e medidas, refeitos do zero, fora do repositório. Não usei os números do autor. O Figma foi capturado de novo, porque a Designer também mudou quadros (PEND-086). Nada instalado; HTML, Figma e `docs/00-controle` sem edição.

### 7.1 Resultado por pendência

| Pendência | Situação | Evidência |
| --- | --- | --- |
| PEND-080, foco (achado 1) | **Confirmada** | Nenhum `outline:none` inline nos 63 arquivos. Percorri todo controle por Tab desde o "Ir para o conteúdo", nos 63 arquivos, em quatro modos (1280 claro, 1024 claro, 768 escuro e 360 escuro): 1.420, 1.420, 948 e 893 paradas, e todas mudam o contorno, a sombra, a borda ou o fundo do controle ou do contêiner. A única "falha" do script é o próprio link de pulo, que serviu de ponto de partida e aparece ao receber o foco. Capturas da busca do portal (TELA-010) e da busca da barra superior (TELA-101) com o anel de 2 px |
| PEND-081, rolagem lateral (achado 2) | **Confirmada, com ressalva** | `scrollWidth` do documento igual à janela nos 63 arquivos, nas 11 larguras (360, 767, 768, 900, 1023, 1024, 1279, 1280, 1300, 1366 e 1440), claro e escuro: 0 de 1.386. A TELA-226 a 1280 cabe no cartão e as células quebram linha como no Figma (3,18%). Mas uma medida nova, de conteúdo que passa da borda da própria caixa, acha três casos que a medida da janela não vê (achado 20) |
| PEND-082, nota privada (achados 3 e 13) | **Confirmada a 360 e a 1280; falha de 768 a cerca de 815 px** | Tracejado de 2 px no editor, nas notas e no bloco do segredo (estilo computado). A 360 (`47:19809`), o editor segue o `EditorNotaMovel`: aviso completo com cadeado, botões de 44 px e Salvar na largura toda, dentro da borda. De 768 a 815 px, o aviso sai do editor (achado 20) |
| PEND-083 (achados 4, 5, 16 e 17) | **Confirmada** | As 128 reações do Figma clicadas de novo: a 1280, 125 certas. As 3 que sobram são as já explicadas: o REQ0001024, refeito por clique, leva à TELA-018; e as duas abas atrás do modal do token. As abas Atividade de `114:61087` e `114:61694` levam a `47:17896`. O diálogo do token tem o X "Fechar" para as entregas. `122:14715`: faixa acima do título, como no Figma (3,42%). `114:62233`: uma frase de erro só, a do campo Grupo, como no Figma atual. TELA-017 (`44:3889`): etiqueta de estado à direita e Anterior desabilitado preenchido (2,38%) |
| PEND-084, 360 (achados 6 e 7, seção 5.3) | **Confirmada, salvo um ponto** | TELA-014 a 360 (`39:4380`): Solicitar agora e Adicionar ao carrinho empilhados na largura toda, dentro do cartão. A faixa pior continua em y 1560 por deslocamento vertical, não por leiaute. TELA-101 a 360 (`41:2796`): Selecionar, "Ordenado por prazo de SLA", "Incidente grave", contador de tarefas, "Novo, sem responsável" e número em código, como no Figma. TELA-022 a 360 (`45:13966`, quadro refeito): 0,94%, com o ícone vermelho. Calendário de 360 (`55:16856`, desenhado agora): Filtros e Registrar mudança no lugar do Figma. Os seis fluxos passam de novo por clique, os 16 diálogos a 1280 e a 360 também (Esc e Tab), e o menu de 360 abre, fecha com Esc e devolve o foco. A exceção é a TELA-245 a 360 (achado 21) |
| PEND-085, axe-core e alvos (achados 8 e 9) | **Confirmada** | axe-core 4.14.1 nos 63 arquivos em 1280 e 360, claro e escuro: 0 violação nas 252 execuções. Ficam 76 casos de contraste "incompleto" em 17 arquivos, só a 360, e o mesmo número nos dois temas. São abas que rolam para fora da janela e texto por trás de diálogo aberto; o axe não acha o fundo, não é falha. Alvos medidos pela área que responde ao toque (`elementFromPoint` a partir do centro), não pela caixa. Fechar aviso, remover anexo e remover filtro dão 44 x 44 px; o link de volta da trilha passa de 44 px; os botões de remover pessoa da TELA-014 dão 44 x 32 px, acima dos 24 px da WCAG 2.5.8 (a exceção da PEND-089). Os links de texto de 20 px de altura ("Abrir REQ0001024", números de registro) ficam no mínimo da WCAG pelo espaçamento; não eram ressalva |
| PEND-087, relatório e README | **Confirmada em parte** | O `fidelidade-fase-4.md` retira o D-05, corrige rolagem, foco e contraste e traz os números novos. A frase do `data-interacao` no `README.md` do protótipo está certa. O relatório repete, porém, a medida que deixou passar o achado 20 (só `scrollWidth` do documento), e diz que a 360 da TELA-245 "o detalhe fica em Ver payload", o que não é verdade (achado 21) |
| PEND-089, exceções | De acordo | Remover pessoa a 44 x 32 px de área efetiva e caixa desmarcada preenchida no escuro: baixas, decisão da Designer |

### 7.2 Quadros olhados de novo contra o Figma atual

| Quadro | Tela | Modo | Pixels (>48) | Leitura |
| --- | --- | --- | --- | --- |
| `39:4380` | 014 | 360 | 13,95% | Botões em pilha, como no Figma; o resto é deslocamento vertical (o nome do anexo quebra em duas linhas) |
| `44:3889` | 017 | 1280 | 2,38% | Confere |
| `45:13966` | 022 | 360 | 0,94% | Confere |
| `122:14715` | 038 | 1280 | 3,42% | Confere |
| `47:17896` | 106 | 1280 | 7,65% | Confere; 6 px mais alto pelas bordas de 2 px, como o autor anota |
| `47:19809` | 106 | 360 | 21,09% | Editor e aviso conformes. A 360, os rótulos "Resposta ao solicitante" e "Nota privada" quebram em duas linhas; no Figma cabem numa (achado 22). Atribuir e Mais ações ficam, pela seção 5.3 |
| `114:61087` | 119 | 1280 | 12,90% | Confere; aba Atividade com destino e aviso no canto (D-06) |
| `114:62233` | 123 | 1280 | 17,26% | Confere; diferença da posição do diálogo (D-01) |
| `83:11742` | 226 | 1280 | 3,18% | Confere; tabela dentro do cartão |
| `41:2796` | 101 | 360 | 14,18% | Confere com o Figma; o HTML acrescenta a linha Filtros, Salvar visão e kanban (seção 5.3) e mostra mais cartões |
| `55:16856` | 110 | 360 | 12,51% | Estrutura e botões do Figma (achado 22) |
| `126:22630` | 245 | 360 | olho | Cartões como no Figma, mas sem caminho para o payload (achado 21) |

### 7.3 Achados novos

**20. (Média) Conteúdo que sai da própria caixa entre 768 e 1024 px.**

- Evidência: medi, nos 63 arquivos, todo filho que passa da borda de uma caixa com borda e sem rolagem própria, a 360, 768, 1024 e 1280.
  - De 768 a cerca de 815 px, o editor de nota do INC0004512 (TELA-106, 119, 120, 123 e 132) tem 376 px. O aviso "Só a equipe de atendimento vai ver..." fica espremido numa coluna à direita dos botões e sai 39 px do tracejado a 768. Ele passa por cima da borda do cartão do Resumo. Na resposta ao solicitante, o aviso de quem recebe sai 66 px. A 820 px, já cabe.
  - A 1024 px, o botão "Restaurar o exemplo" da TELA-228 sai 20 px do cartão do payload.
  - A 768 px, o rótulo "Congelamento: fechamento contábil" do calendário passa 13 px da etiqueta.
- Por que média: é o aviso de privacidade da nota (achado 3) que fica fora do lugar, numa faixa estreita de largura. A 360 e a 1280, que o Figma desenha, está certo.
- Correção:
  - Abaixo de cerca de 900 px, o aviso vai para a linha de baixo dos botões, como no `EditorNotaMovel`.
  - Na TELA-228, as duas ações quebram linha.
  - A etiqueta de congelamento quebra o texto.
  - Medir de novo por caixa, não só pelo `scrollWidth` do documento.

**21. (Média) TELA-245 a 360 sem caminho para o payload (J-04, passo 4).**

- Evidência: a 360, a coluna Ações da tabela de entregas fica escondida. Os seis "Ver payload" de `tela-245-entregas.html` e `tela-245-falhas-24h.html` têm 0 x 0 px, e o cartão da entrega não é link. O clique das reações `126:22258` e `126:22742` para `126:23044` falha a 360; antes da PEND-084, passava. O quadro de 360 do Figma (`126:22630`) também não mostra o Ver payload. Por isso a decisão da seção 5.3 ("o detalhe já existe no diálogo") não vale como está.
- Correção: o cartão da entrega abre o payload (link no cartão inteiro, com área de 44 px), ou o "Ver payload" fica visível no cartão. A Designer decide no Figma de 360; até lá, o HTML mantém o botão.

**22. (Baixa) Diferenças de 360 que sobram.**

- Na TELA-106 (`47:19809`), os rótulos do controle segmentado e o "Nota privada" do cabeçalho da nota quebram em duas linhas. No Figma ficam numa.
- No calendário (`55:16856`):
  - os ícones da legenda são cinza no HTML e coloridos (azul, vermelho, âmbar) no Figma;
  - o congelamento vira uma faixa à parte no HTML, onde o Figma o põe no título do dia ("Qui, 10/12. Congelamento: fechamento contábil");
  - o número da mudança é link azul no HTML e código cinza no Figma, com o cartão inteiro clicável.
- Correção: no próximo passe do protótipo, como o Figma.

### 7.4 Veredito atualizado

**Aprovado com ressalvas**, agora sem nenhum achado alto aberto. As três altas do parecer (foco, rolagem lateral e nota privada) se confirmam corrigidas a 360 e a 1280, e a condição do parecer para a revisão humana está cumprida. Ficam abertas:

- duas médias novas (achados 20 e 21);
- uma baixa nova (achado 22);
- as baixas da PEND-089;
- a correção do relatório de fidelidade sobre a TELA-245 a 360 e sobre a medida por caixa.

Nenhuma bloqueia a revisão humana do G4. As duas médias devem ser corrigidas antes da spec das telas 106 e 245.

Texto proposto para o controle (não editei `docs/00-controle`):

- **Registro de aprovações, linha G4, coluna de observação:** acrescentar "Reconferência em 11/12/2026 (seção 7 do parecer): altas corrigidas e confirmadas; PEND-080 a 085 confirmadas; PEND-087 em parte; dois achados médios novos (PEND-090 e 091)".
- **PEND-080, 081, 082, 083, 084 e 085:** fechadas pela reconferência, com a ressalva da 081 e da 082 passada à PEND-090 e a da 084 à PEND-091.
- **PEND-087:** fica aberta só para o relatório de fidelidade: medida por caixa e a TELA-245 a 360.
- **Novas:**

| ID | Item | Origem | Impacto | Quando |
| --- | --- | --- | --- | --- |
| PEND-090 | Conteúdo fora da caixa de 768 a 1024 px: aviso da nota privada e da resposta no editor do INC0004512 (768 a 815 px), "Restaurar o exemplo" da TELA-228 (1024 px), etiqueta de congelamento do calendário (768 px) | G4, reconferência, achado 20 | Aviso de privacidade fora do editor em tablet | Antes da spec da TELA-106 |
| PEND-091 | TELA-245 a 360: caminho para o payload (cartão clicável ou Ver payload visível), no Figma `126:22630` e no HTML | G4, reconferência, achado 21 | Passo 4 da J-04 inalcançável a 360 | Antes da spec da TELA-245 |
| PEND-092 | 360 da TELA-106 e do calendário: rótulos numa linha, ícones da legenda coloridos, congelamento no título do dia, número da mudança como código | G4, reconferência, achado 22 | Fidelidade visual | Próximo passe do protótipo |

## 8. Segunda reconferência

- Data: 11/12/2026, sobre o `118f703`. O autor corrigiu nos commits `d2cfd5d` a `acfb084`. A Designer decidiu a PEND-089 e a PEND-098 no Figma em `13d7570` (P-150 e P-151).
- Método: scripts meus, fora do repositório. Rodei o `_fonte/transbordo.mjs` do autor só para comparar com os meus resultados. Recapturei do Figma os quadros `126:22630`, `216:24514`, `55:16856`, `47:19809` e `39:4380`. Nada instalado; HTML, Figma e `docs/00-controle` sem edição.

### 8.1 Resultado por pendência

| Pendência | Situação | Evidência |
| --- | --- | --- |
| PEND-097, conteúdo fora da caixa (achado 20) | **Confirmada** | Rodei o meu script de caixa com borda nos 63 arquivos, claro e escuro, em 13 larguras (360, 767, 768, 800, 820, 900, 1023, 1024, 1100, 1279, 1280, 1366 e 1440): 0 caso. O `scrollWidth` do documento dá 0 nas 11 larguras e nos dois temas. Para cobrir o limite que o autor declara (caixa sem borda), medi também sobreposição de texto com texto em 7 larguras. Os únicos casos são texto cortado com reticências (`.truncar` na fila e na visão geral) e rótulos ocultos ao leitor, que não aparecem na tela. O `transbordo.mjs` do autor também dá 0 nas 12 larguras e nos dois temas |
| PEND-098, payload a 360 (achado 21) | **Confirmada** | Os cartões seguem `126:22630` (11,48%) e o payload segue `216:24514` (7,70%), em tela cheia. Os dois números são iguais aos do relatório. Cliquei a 360 os 7 "Ver payload" (5 na TELA-245 de entregas, 2 na de falhas), nos dois temas. Cada um tem 102 x 44 px e abre `tela-245-payload.html` em diálogo, com o tema mantido. Por teclado, Enter abre e Esc volta às entregas. A J-04 inteira passa a 360 por clique (6 de 6 passos), e os seis fluxos a 1280 também. A 360, a J-03 para no item "Aprovações" da navegação lateral, que fica no menu: é limite do meu script, não do protótipo |
| PEND-089, alvos da TELA-014 | **Confirmada** | No `SeletorPessoa`, as fichas têm 38 px e 12 px entre si (passo de 50 px), e o X fica num alvo de 32 x 32 encostado na borda direita da ficha, como em `216:43047` a `216:43050`. A área efetiva a 360, medida por `elementFromPoint` a partir do centro, dá 44 x 44 px nos três botões |
| PEND-099, calendário e TELA-106 a 360 (achado 22) | **Confirmada** | Calendário (`55:16856`, 10,28%, antes 12,51%): congelamento no título do dia, número da mudança como código, legenda com ícones na cor do tom e o cartão inteiro clicável. Testei pelo centro e pelos cantos dos 6 cartões. TELA-106 (`47:19809`): "Resposta ao solicitante" e "Nota privada" numa linha só, no editor e no cabeçalho das notas |
| PEND-087, relatório de fidelidade | **Confirmada** | O `fidelidade-fase-4.md` agora só afirma o que conferi. Saiu a frase falsa sobre o Ver payload. Os números de `126:22630` e `216:24514` batem com os meus. A medida por caixa está descrita com os seus limites. Os alvos do `SeletorPessoa` e os 44 px do Ver payload estão certos. Uma ressalva de leitura: os 44 x 44 px das fichas valem a 360; a 1280, a área é a da caixa, 32 x 32, que é o que o handoff pede fora do toque |
| Regressão | Nenhuma | axe-core 4.14.1 nos 63 arquivos, em 1280 e 360, claro e escuro: 0 violação. Tab nos 63 arquivos em 1280 claro, 1024 claro, 768 escuro e 360 escuro (1.420, 1.398, 948 e 898 paradas): todo controle muda ao receber o foco. A única "falha" do script é o link de pulo, que serviu de ponto de partida, como na seção 7 |

### 8.2 Foco por Tab no cartão do calendário

- A 360 nos dois temas e a 1280, o Tab passa pelos seis cartões, um por vez: o número da mudança é o único focável de cada cartão e o link cobre o cartão todo.
- **Achado 23 (baixa): dois anéis no mesmo cartão.** O link do número tem o seu anel de 2 px e o cartão ganha outro, por `.evento-calendario:focus-within`. Aparecem os dois ao mesmo tempo, a 360 e a 1280 (captura do CHG0000405 no escuro).
  - Correção: um anel só, o do cartão, porque o link cobre o cartão inteiro. Tirar o anel do link dentro de `.evento-calendario`.

### 8.3 Diferenças baixas que sobram (para o próximo passe, sem nova pendência obrigatória)

- **Achado 24 (baixa):**
  - `216:24514`: a faixa de erro do payload tem o X de fechar no Figma; no HTML não tem.
  - `39:4380` e TELA-014: no Figma, a ficha de pessoa é preenchida e sem contorno, e "Adicionar pessoa" fica na mesma linha da última ficha. No HTML, a ficha tem contorno escuro e o campo vai para uma linha nova.
  - `55:16856`: os ícones da legenda têm a cor certa, mas traço mais fino e tom mais claro que no Figma.

### 8.4 Veredito

**Aprovado com ressalvas, só baixas abertas.** As pendências PEND-087, 089, 097, 098 e 099 estão confirmadas. Não há achado alto nem médio aberto no HTML. Nenhum achado bloqueia a revisão humana do G4. Os achados 23 e 24 são baixos e cabem no próximo passe do protótipo.

Texto proposto para o controle (não editei `docs/00-controle`):

- **Fechar** PEND-087, 089, 097, 098 e 099: "confirmada pela revisora do G4 na segunda reconferência (seção 8 do parecer)".
- **Linha G4, coluna de observação:** acrescentar "Segunda reconferência em 11/12/2026 (seção 8): PEND-087, 089, 097, 098 e 099 confirmadas; só baixas abertas (achados 23 e 24)".
- **Nova pendência**, com o próximo número livre:

| ID | Item | Origem | Impacto | Quando |
| --- | --- | --- | --- | --- |
| PEND-1xx | Um anel de foco só no cartão do calendário; X na faixa de erro do payload de 360; ficha de pessoa sem contorno e "Adicionar pessoa" na linha da última ficha; traço dos ícones da legenda do calendário | G4, segunda reconferência, achados 23 e 24 | Visual | Próximo passe do protótipo |
