# Revisão do portão G3 (Fase 3: marca, design system e telas)

- Papel: Revisora de UX, acessibilidade e consistência. Não desenhei nenhuma tela; pela R19, quem escreve não aprova.
- Data da revisão: 10/12/2026.
- Objeto: arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, páginas `00` a `10`, e `docs/11-design` no ramo `claude/vigilant-faraday-fp30fl`, com a etapa 3B-4 declarada concluída em `retomada/README.md`.
- Modo: somente leitura no Figma. Nenhum nó foi alterado.

## 1. Parecer

**Aprovado com ressalvas.**

Nenhum achado impede a Fase 4 de começar. O arquivo cobre todos os RF do MVP que pedem interface. Os 123 nós do mapa existem e estão certos, e os seis pontos de partida dos protótipos navegam. Os tokens passam no contraste AA nos dois temas. O bloco `@theme` do handoff confere com o Tailwind 4.3.5 instalado e com as variáveis do Figma.

As ressalvas são de conteúdo fictício e de acabamento:

- O achado 1 (alta) é a divergência de data do REQ0001024. Ela está decidida na seção 3, com a lista de textos a mudar.
- Os achados de severidade média devem ser corrigidos no Figma antes de os quadros serem marcados como prontos para desenvolvimento.
- Enquanto isso, vale a P-050: a Fase 4 constrói com o conteúdo decidido aqui e registra no relatório de fidelidade a divergência pendente no Figma.

| Severidade | Quantidade |
| --- | --- |
| Bloqueante | 0 |
| Alta | 1 |
| Média | 7 |
| Baixa | 8 |
| **Total** | **16** |

## 2. Achados

### Alta

**1. REQ0001024 e RITM0001311 com datas que não fecham entre si nem com a RN-311.**

Evidência no portal:

- REQ enviado em "04/12/2026 às 10:12" em 32 textos: TELA-018, 20 textos; TELA-038, 6; TELA-042, 6.
- RITM0001311 "Aprovado por Henrique Lopes, gestor do Bruno, hoje às 10:48", em 7 textos das TELA-018 e 038.
- TELA-042 (`123:22751`, `123:23068`, `123:23159`): APR0003310 decidida "em 04/12 às 10:48".

Evidência no atendimento:

- O RITM0001311 está "Aberto em 30/11/2026 às 11:17", com meta de 50 h úteis, 86% consumido, "Vence em 7 h 05 min, na segunda 07/12/2026 às 11:17" e "SLA em risco". Ver TELA-105 (`51:11986`, `51:12425`, `51:12856`, `51:13250`, `148:80913`), TELA-109 (`51:13534`, `51:13945`) e TELA-130 (`145:37438`, `145:37592`).
- A aba Aprovações (`51:13250`) mostra outra aprovação para o mesmo item: "APR0003302, Decidida em 01/12/2026 às 10:42".

Pela RN-311, o relógio do RITM começa quando ele entra em `aberto`, isto é, na aprovação.

- Com a aprovação de 04/12 às 10:48 do portal, o prazo seria 11/12 às 10:48, com 7% consumido.
- Com a de 01/12 às 10:42 do atendimento, o prazo seria 08/12 às 10:42.
- Só a aprovação em 30/11 às 11:17 dá os 86% e o prazo de 07/12 às 11:17 que a P-054 fixa.

Os dois lados estão errados. O lado do atendimento erra só na aba Aprovações.

Correção: a da seção 3.

### Média

**2. Contexto dos beneficiários da J-01 diverge entre portal e atendimento.**

| Ponto | Onde | O que diz |
| --- | --- | --- |
| Departamento da Carla | TELA-022 (`45:13527`) | "Pedido por Carla Mendes, Financeiro" |
| Departamento da Carla | TELA-105 (`51:11986`, `51:13250`) e TELA-106 (`47:17896`) | "Carla Mendes, Vendas" |
| Justificativa do pedido | TELA-042 | "Bruno entra no Financeiro na segunda e precisa lançar notas fiscais" |
| Justificativa do pedido | TELA-105 | "Bruno vai acompanhar o fechamento de pedidos do time de Vendas a partir de dezembro" |
| Perfil e prazo do acesso | TELA-022 | "Contas a pagar, consulta e lançamento", "Acesso até 31/03/2027" |
| Perfil e prazo do acesso | J-01 e TELA-105 | Perfil "Consulta", "Sem data de término" |
| Aprovador | TELA-105 (`51:13250`) | Henrique Lopes, "gestor de Contas a Pagar", aprovando pela regra "gestor do centro de custo" de um centro de custo "3120 Vendas" |

Correção:

- Ficar com a versão do atendimento. Ela segue a J-01 no perfil "Consulta" e a J-02 no time da Carla, que é Vendas (INC0004512, "VPN não conecta para o time de Vendas"). O "sem término" vem só da TELA-105.
- Trocar o departamento e o perfil na TELA-022 e a justificativa na TELA-042.
- Descrever Henrique como gestor do centro de custo 3120 Vendas onde hoje diz "gestor de Contas a Pagar", ou mudar a regra exibida para "dono do módulo Financeiro". Basta uma das duas, desde que seja a mesma em todas as telas.

**3. Prazo de aprovação em dia sem expediente.**

- Evidência: na TELA-022 (4 quadros, `45:13527`, `45:13659`, `45:13800`, `45:13966`), a APR0003298 diz "Expira amanhã às 18:00". Amanhã é sábado, 05/12.
- A TELA-017 diz que o pedido de aprovação do REQ0001019 saiu em 03/12/2026 às 16:02. Pela RN-412 (3 dias úteis), o prazo é terça, 08/12, às 16:02.
- Correção: "Expira na terça, 08/12, às 16:02" nos 4 textos.

**4. RITM aguardando aprovação mostra SLA "Em pausa".**

- Evidência: na TELA-101 (`41:70`), o RITM0001318 em "Aguardando aprovação" tem o selo "Em pausa: aprovação".
- Pela RN-311, o relógio do RITM ainda não começou, e a P-059 já fixou "Sem prazo correndo" no portal para esse caso.
- Correção: no selo de SLA das filas, usar "Sem prazo: aguardando aprovação", com o estilo neutro e sem o ícone de pausa. Procurar o mesmo selo nas TELA-100, 102, 113 e 114.

**5. O prazo que o catálogo promete para o ERP não é o SLA do RITM0001311.**

- Evidência: o portal promete "Prazo previsto: 2 dias úteis" para o "Acesso ao ERP Financeiro" em cerca de 50 textos:
  - vitrines e catálogo: TELA-010 (4), 011 (2), 013 (2) e 036 (3);
  - item, carrinho e pedido: TELA-014 (11), 015 (14), 018 (8) e 038 (6).
- Equivalências do catálogo: 2 dias úteis são 20 h úteis. É a definição "RITM Acessos ERP P3: 20 h" do exemplo da RN-306 (`prioridade-sla-escalonamento.md`, linha 115), que vale justamente para o RITM0001311.
- O RITM0001311 corre com a meta padrão de 50 h úteis (P-054; TELA-105, "Meta: 50 h úteis"). Nenhuma tela da administração (TELA-218, 219) mostra uma definição de 20 h.
- A TELA-210, editor do Notebook, liga a promessa ao SLA: "Entrega em até 5 dias úteis" e "RITM P3: 8 h e 50 h úteis". Então a promessa do catálogo deve sair da definição que vale.
- Correção recomendada, que mantém a P-054: a promessa do ERP passa a "5 dias úteis" nos cerca de 50 textos acima.
- A alternativa é criar a definição de 20 h na TELA-218 e refazer o RITM0001311 com ela. Isso desfaz os 86% e a P-054, e por isso não a recomendo.
- A promessa da VPN ("1 dia útil", 10 h) também supõe uma definição própria. Ela entra na seção 3, item 4.

**6. Selos cortados na linha da fila (1280).**

- Evidência: na TELA-101 (`41:70`), 9 selos passam da célula e são cortados de 3 a 8 px. São 8 `IndicadorSLA` em células de 160 px (por exemplo `I41:892;39:1842`, `I41:989;39:1842`) e 1 `EtiquetaEstado` em célula de 168 px (`I41:835;39:1828`). Na captura, "Aguardando aprovação", "Em pausa: aprovação" e "Vence em 2 dias úteis" perdem a borda direita.
- A célula vem da `LinhaFila`, então o corte deve se repetir nas outras filas.
- Correção: alargar as colunas Estado e Prazo de SLA da `LinhaFila`, ou deixar o selo encolher com reticências e o texto inteiro no `title`. Depois, conferir por captura as TELA-100, 101, 113 e 122.

**7. Domínios reais e registráveis nos textos de exemplo (R1).**

Evidência:

- Na página 07 há 67 ocorrências de `acme.com.br`, incluindo `servicos.acme.com.br` na URL de entrada da TELA-229 (`83:14333`), `bi.acme.com.br` e `rh.acme.com.br`.
- Também aparecem `empresa.com.br`, `suporte.empresa.com.br`, `filial.empresa.com.br` e `empresa-ti.com.br`.
- Na página 05 há 2 ocorrências de `empresa.com.br`.
- O resto do arquivo usa `aurora.example`, `demo.feedsm.invalid` e `fluxos.exemplo.invalid`.

São domínios que podem ter dono. Também desviam da empresa fictícia (Aurora Alimentos).

Correção: trocar por subdomínios de `aurora.example` (por exemplo `servicos.aurora.example`), ou por `.invalid` onde o endereço não deve parecer navegável.

**8. Estados de carregando, vazio e erro desenhados em poucas telas.**

- Evidência: pela coluna Estados do mapa, há quadro de carregando em 13 das 123 telas, de vazio ou sem resultados em 24 e de erro em 41. Telas de dados importantes não têm nenhum dos três: TELA-100, 105, 107, 108, 109, 110, 200, 206, 209, 218 e 250.
- A regra existe no PADRAO-05 (`padroes.md`, seção 6) e nas TELA-030, 033 e 035. Por isso o achado é de média e não de alta.
- Correção:
  - Em `handoff.md`, escrever que toda região que carrega dados aplica o PADRAO-05 (esqueleto depois de 300 ms com `aria-busy`, `EstadoVazio` nos tipos vazio, sem-resultados, erro e sem-permissao), e citar as telas acima.
  - No Figma, desenhar pelo menos o carregando e o erro da TELA-100 e de um detalhe (TELA-105).

### Baixa

**9. Horário relativo errado no feed.**

- Evidência: na TELA-023 (4 quadros), a nota do Rafael no RITM0001314 está "há 12 min". A mesma nota está "hoje às 11:40" na TELA-018, ou seja, 2 h 32 min antes de 14:12.
- Correção: "há 2 h" nos 4 textos, que é a granularidade usada nos outros itens do feed.

**10. Alvos de navegação estrutural com 24 px em 360.**

- Evidência: todas as instâncias de `Migalhas` nos quadros de 360 têm 24 px de altura: 18 na página 05, 3 na 06 e 20 na 07.
- Atendem o mínimo do critério 2.5.8 da WCAG 2.2 (24 px), mas não o alvo de toque de 44 px do projeto (`layout/alvo/toque-minimo`).
- Correção: na Fase 4, área de clique de 44 px de altura para cada link da trilha (respiro vertical), sem mudar o desenho.

**11. Telas de detalhe da J-01 sem quadro de 360.**

- Evidência: as TELA-103, 104, 105, 107 e 109 têm só 1280 e 1536. Isso foi decidido em `telas-atendimento.md`, linha 24 ("360 nas principais"), contra a convenção do brief, que pedia 360 sempre.
- A TELA-105 e a TELA-109 fazem parte da J-01.
- Correção: na Fase 4, o 360 dessas telas segue o da TELA-106 (`47:19809`): resumo antes das abas, abas que rolam na horizontal e ações principais em dois botões. Na revisão de fidelidade, conferir a TELA-105 em 360.

**12. Três redações para a mesma linha de prazo do portal.**

- O RF-228 diz "Previsto para 10/12/2026 até 18:00".
- A RN-310 diz "Previsão de atendimento: <data e hora>".
- As telas dizem "No prazo. Prazo previsto: até 07/12/2026 às 11:17" (TELA-017, 018, 037 e 038; componente `PrazoPedido`, `159:85786`).
- Correção: decisão do Product Owner. A redação das telas é a mais clara para o solicitante, e o RF-228 e a RN-310 podem ser alinhados a ela no próximo passe de documentação.

**13. Contagem de pontos de partida no documento dos protótipos.**

- Evidência: `prototipos-e-fluxos.md`, linha 20, diz "os pontos de partida ficaram só os quatro nomes abaixo", mas a tabela e o arquivo têm seis.
- Lidos no Figma: 2 na página 05, 3 na 06 e 1 na 07.
- Correção: "só os seis nomes abaixo".
- No mesmo documento, a etapa 1 da J-01 é uma busca por "acesso ERP" (`docs/01-produto/personas-e-jornadas.md`, J-01), mas o protótipo começa com um clique no card da TELA-010. A TELA-012 é uma busca por "vpn". Registrar o desvio na seção 4.1 e no diagrama `165:70`, ou ligar o caminho pela busca com um termo de ERP.

**14. Anel de foco descrito de dois jeitos e uma exceção sem registro.**

- `fundamentos-e-tokens.md` (linha 466) propõe o token `--shadow-foco`. `handoff.md` (linha 459) e o bloco de tema usam `outline` com `outline-offset` e não definem `--shadow-foco`.
- O `ItemNav` em foco usa um traço interno de 2 px em `texto/sobre-marca` sobre `superficie/marca`, e não o estilo `foco/anel` dos outros 21 componentes com variante de foco. O contraste é de 15,62:1, então a exceção é boa, mas não está registrada.
- Correção:
  - Em `fundamentos-e-tokens.md`, trocar `--shadow-foco` pela proposta de `outline`.
  - Em `componentes.md` e `handoff.md` (seção 4), registrar a exceção do `ItemNav`.

**15. Itens marcados "a verificar" no handoff continuam abertos.**

Não foram conferidos nesta revisão, porque dependem de navegador ou de outro pacote:

- a ordem de `--color-*: initial` em relação ao `@theme inline`;
- a troca do modo escuro por `[data-tema="escuro"]`;
- o efeito de `--default-font-family: var(--font-interface)` no preflight;
- os nomes dos ícones pela convenção de metadados do Next.js 16;
- o formato do link de compartilhamento do protótipo.

Correção: a Fase 4 confere e registra o resultado no próprio `handoff.md`.

**16. Componentes clicáveis sem foco desenhado.**

- Evidência: 25 dos 55 conjuntos da página 03 não têm propriedade de estado. Entre eles, cinco são clicáveis e não usam nenhum controle que tenha variante de foco:
  - `Migalhas` (links);
  - `Paginacao` (números de página desenhados sem `Botao`);
  - `ItemNotificacao`;
  - `LinhaTarefa`;
  - `EventoCalendario`.
- O `handoff.md` (seção 4) manda aplicar o contorno de foco em `:focus-visible` a todo elemento interativo. Por isso o risco na implementação é baixo.
- Correção:
  - Desenhar a variante `estado=foco` desses cinco componentes.
  - Até lá, citar os cinco no `handoff.md` como cobertos pela regra geral.

## 3. Decisão sobre a data do REQ0001024

**Vale 30/11/2026.** O REQ0001024 foi enviado na segunda, 30/11/2026, às 10:12. Henrique Lopes aprovou a APR0003310 do RITM0001311 pelo Teams no mesmo dia, às 11:17. Nesse momento o RITM entrou em `aberto` e o relógio de 50 h úteis começou (RN-311).

### Por que esta e não 04/12

| Critério | Tudo em 30/11 (escolhida) | Tudo em 04/12 |
| --- | --- | --- |
| Textos a mudar | 63 textos e 7 trocas de variante do `PrazoPedido`, listados abaixo | Mais de 90 textos, e mais trocas de variante |
| Selos de SLA | Nenhum muda | Cerca de 20 selos "SLA em risco" viram "No prazo" |
| Ordem das filas | Não muda | Muda em 10 nós (`41:398`, `41:1322` e os demais da 3B-4a, item 10) |
| Cadeia de tarefas | Não muda | SCTASK0002046, 0002047 e 0002055 (aberta em 03/12 às 09:30, assumida às 14:02) teriam de nascer depois de 04/12 às 10:48, com os prazos de "5 h 18 min" e "4 h 30 min" refeitos |
| P-054 | Já diz "aberto em 30/11 às 11:17"; fica como está | Precisa ser reescrita, em `docs/00-controle`, que só se edita com pedido explícito |
| J-01 | Mantém o RITM0001311 em risco no ponto de partida do atendimento (TELA-101), que é o que a etapa demonstra | Perde o exemplo de risco |

Em 30/11 a J-01 fica assim: Carla pede na segunda, Henrique aprova na mesma manhã e o atendimento corre na semana. Na sexta, 04/12, às 14:12, o item está em risco. Bruno recebe o acesso até segunda, 07/12, às 11:17.

Os quadros da TELA-042 antes da decisão (`123:22751` e o erro de comentário `123:22956`) mostram o momento da aprovação, em 30/11. O mesmo vale para os quadros de compra das TELA-010 a 016 no caminho da J-01. Essa exceção à P-054 ainda não está escrita em lugar nenhum: deve ser registrada em `prototipos-e-fluxos.md` no mesmo passe.

Costura conhecida no protótipo: do quadro "Aprovada" (`123:23068`, "Você aprovou às 11:17") a J-01 vai para a TELA-022. Lá, as aprovações irmãs aparecem como "Venceu em 03/12/2026". Em 30/11 isso é coerente: Henrique decidiu só a do Bruno, e as outras venceram depois. A transição salta quatro dias, como todo protótipo estático, e o diagrama `165:70` deve dizer isso.

### Textos a mudar (63)

**Página 05 (Portal):**

1. "04/12/2026 às 10:12" vira "30/11/2026 às 10:12". São 32 textos:
   - TELA-018 (20), nos quadros `44:4808`, `44:5115`, `44:5116`, `44:5249`, `75:20638`, `75:21113`, `75:21565`, `75:22039`, `117:48294` e `117:48432`;
   - TELA-038 (6);
   - TELA-042 (6).

   Ficam incluídos "Item criado a partir do pedido REQ0001024", "Enviado em" do resumo e "Pedido em" da aprovação.
2. "Aprovado por Henrique Lopes, gestor do Bruno, hoje às 10:48. Com o Service Desk N1." vira "Aprovado por Henrique Lopes, gestor do Bruno, em 30/11 às 11:17. Com o Service Desk N1." São 7 textos: TELA-018 (4) e TELA-038 (3).
3. Na TELA-042, 5 textos:
   - "Aprovada por Henrique Lopes em 04/12 às 10:48, pelo Teams" (2) vira "Aprovada por Henrique Lopes em 30/11 às 11:17, pelo Teams";
   - "Esta aprovação já foi decidida em 04/12 às 10:48" (2) vira "Esta aprovação já foi decidida em 30/11 às 11:17";
   - "Você aprovou às 10:48." (1) vira "Você aprovou às 11:17.".
4. RITM0001314 (Acesso à VPN, sem aprovação): o catálogo promete 1 dia útil (TELA-010, 011, 012, 013, 015 e 036). Aberto em 30/11 às 10:12, o item venceu em 01/12 às 10:12, e em 04/12 ainda está em atendimento. Ele passa a ser o exemplo de "Atrasado" do RF-228, que a 3B-4b registrou sem quadro. São 9 textos:
   - "No prazo. Prazo previsto: até 07/12/2026, 1 dia útil." vira "Atrasado. Prazo previsto era 01/12/2026 às 10:12.", com o `PrazoPedido` em `estado=atrasado`. São 7 textos: TELA-018 (4) e TELA-038 (3).
   - "No prazo. Próximo prazo: Acesso à VPN, até 07/12/2026." vira "Atrasado: Acesso à VPN, previsto para 01/12/2026.". São 2 textos, na TELA-017.

   Não usei a meta padrão de 50 h para manter a VPN no prazo: isso contrariaria os 11 textos da promessa do catálogo.
5. TELA-022, APR0003311 e APR0003312, criadas com o pedido em 30/11 às 10:12: pela RN-412 venceram em 03/12 às 10:12 e, pela RN-414, continuam pendentes. "Expira em 2 dias úteis" vira "Venceu em 03/12/2026 às 10:12". São 8 textos, nos quadros `45:13527`, `45:13659`, `45:13800` e `45:13966`.

   Opcional: nas linhas dos RITM0001312, 1313 e 1315 da TELA-018, o aviso da RN-414 "A aprovação de Henrique Lopes está atrasada.".

**Página 06 (Atendimento):**

6. TELA-105, aba Aprovações (`51:13250`), 2 textos:
   - "APR0003302" vira "APR0003310";
   - "Decidida em 01/12/2026 às 10:42" vira "Decidida em 30/11/2026 às 11:17".

**Ficam como estão:** "Aberto em 30/11/2026 às 11:17" (TELA-105, 109 e 130), todos os prazos e selos do RITM0001311 e das SCTASK, a ordem das filas e a linha do portal "No prazo. Prazo previsto: até 07/12/2026 às 11:17".

Também ficam o "Rafael Souza começou o atendimento" do RITM0001314 em 04/12 às 11:32 e o feed da TELA-023. Com a VPN atrasada, o início tardio fica coerente. O relógio de resposta não aparece no portal (RN-310).

A promessa de 2 dias úteis do ERP é tratada à parte, no achado 5, porque existe nas duas datas.

**Documentos** (no mesmo passe da designer):

- `retomada/README.md`: fechar a pendência 1 da 3B-4b.
- `telas-portal-acesso-e-sistema.md`: o item da 3B-4b sobre o REQ0001024 (linha 169).
- `prototipos-e-fluxos.md`, seção 5, item 2: "aprovado por Henrique às 10:48" vira "em 30/11 às 11:17". Registrar também que a J-01 vai de 30/11 (pedido e aprovação) a 04/12 (acompanhamento).

## 4. O que foi visto por inteiro e o que foi amostrado

### Visto por inteiro (exaustão, por script de leitura no Figma ou no repositório)

| Critério | Verificação | Resultado |
| --- | --- | --- |
| 1. Cobertura | Os 218 RF marcados MVP em `docs/02-requisitos/requisitos-funcionais.md` contra a coluna RF do mapa e a lista de exclusões de backend (seção 3.3) | 0 RF do MVP sem tela e fora da exclusão. 6 RF de Fase 2 aparecem em telas (RF-019, 021, 142, 143, 289 e 431), sem problema |
| 1. Mapa | Os 123 nós da coluna `Nó 1280` | Todos existem, são quadros de topo na página indicada, têm 1280 px, estão no modo claro e o nome começa pelo ID. Nenhum quadro `TELA-nnn` fora do mapa nas páginas 05 a 08 |
| 2. Travessão | Textos e nomes de camada das 11 páginas; `docs/11-design` com o comando da R17 | 0 |
| 3. Contraste | Os 59 tokens de `cor`, resolvidos nos modos claro e escuro, em 79 pares de texto e fundo e de componente e fundo | Todos os pares de texto acima de 4,5:1 (menor: 4,99:1, `texto/terciario` sobre `superficie/rebaixada`, claro). Todos os de componente acima de 3:1 (menor: 3,22:1, `marca/brasa` sobre `superficie/elevada`, claro). Confere com `fundamentos-e-tokens.md`, seção 5. `borda/padrao` (1,65:1) aparece só em estado desabilitado, isento pelo critério 1.4.11; os campos usam `borda/forte` (5,70:1). `borda/foco` sobre `acao/primaria/fundo` não encosta, porque o anel tem 2 px de `superficie/base` entre os dois |
| 3. Foco | Variantes `foco` dos 55 conjuntos da página 03 | Os 55 conjuntos foram classificados assim:<br>- 22 têm variante de foco: 21 com o estilo `foco/anel` e o `ItemNav` com traço próprio (achado 14).<br>- 8 têm estado sem foco e não são interativos (etiquetas, indicadores, notas, passos).<br>- 25 não têm estado. Desses, 5 são clicáveis sem foco desenhado (achado 16) e os demais não são interativos ou usam `Botao` e `BotaoIcone`, que têm foco |
| 3. Alvos em 360 | Instâncias de primeiro nível de 19 componentes interativos (`Botao`, `BotaoIcone`, campos, `Aba`, `ItemMenu`, `ItemNav`, `Paginacao`, `Migalhas`, `LinhaFila`, `CartaoKanban` e outros) nos 180 quadros de 360 das páginas 05 a 08: 1.276 instâncias | 0 abaixo de 24 px. 41 abaixo de 44 px, todas `Migalhas` (achado 10).<br>Não medidos: instâncias aninhadas, chips de filtro removíveis, links de texto soltos (por exemplo "Selecionar" na TELA-101 em 360) e componentes fora da lista. Na captura da TELA-101 em 360, os chips e o "Selecionar" parecem ter menos de 44 px de altura; a conferir na revisão de fidelidade |
| 5. Design system | Nós fora de instância nas páginas 05 a 08: preenchimento sólido sem variável, texto sem estilo, gradiente | 0, 0 e 0. Gradiente também 0 nas páginas 00 a 04, 09 e 10 |
| 5. Responsividade | Telas sem quadro de 360 | 5, todas na página 06 (achado 11) |
| 7. Protótipos | Pontos de partida e destinos de toda interação nas páginas 05, 06 e 07 | 6 pontos de partida com os nomes do documento; 32 + 75 + 21 = 128 interações de navegação; nenhum destino inválido ou fora dos quadros de topo da página |
| 8. Handoff | 57 tokens de cor opacos nos dois modos, mais véu e sombra, e as coleções `tipo`, `raio`, `elevacao`, `movimento`, `espaco`, `densidade` e `layout`, contra o bloco de `handoff.md` | 0 diferença de valor ou de nome |
| 8. Tailwind | `node_modules/tailwindcss` | Versão 4.3.5. Os namespaces `--transition-duration`, `--font-weight`, `--radius`, `--shadow`, `--ease`, `--breakpoint`, `--text` e `--spacing` existem em `dist/lib.js`. `calc(infinity * 1px)` está em `dist/lib.js`. `--default-font-family: --theme(--font-sans, initial)` está em `theme.css`. As quebras padrão (md 48rem, lg 64rem, xl 80rem, 2xl 96rem) batem com 768, 1024, 1280 e 1536 px |
| 6. Data do REQ0001024 | Todos os textos das páginas 05 e 06 com REQ0001024, RITM0001311 a 1315, 30/11, 10:12, 10:48, 11:17, 7 h 05, 1 dia útil e os prazos de aprovação | Base da seção 3 |
| 9. Segredos | Todos os textos da página 07 com cara de chave, token ou senha: prefixo `fsm_`, `Bearer`, cadeias de 24 caracteres ou mais e o formato de senha de quatro blocos | Token de webhook só na TELA-229, no `BlocoCodigo` do diálogo de exibição única, em 1280 e 360; o trecho do `alertmanager.yml` usa `<token>`. Chave de API inteira só na TELA-233 (`85:16154`, quadro da chave recém-criada); a lista da TELA-232 (`85:15222`, `85:15533`) mostra só o prefixo (`fsm_k_9aT2` e outros). Senha de demonstração só nos quadros da senha nova da TELA-238 (`148:25630`, `148:25938`) |
| 9. Nota privada no portal | Instâncias de `NotaPrivada` na página 05 | 0 |
| 7. Diagramas | Textos dos quatro diagramas da página 09 (`165:70`, `165:331`, `165:476`, `165:579`) contra as tabelas de `prototipos-e-fluxos.md` e as etapas de J-01 a J-04 em `docs/01-produto/personas-e-jornadas.md` | Passos, nós e contagens batem com o documento. As etapas sem quadro estão marcadas. A J-01 começa por clique e não por busca (achado 13). A J-04 testa depois de ativar, desvio já explicado no documento |

### Amostrado (por captura de tela e leitura de textos)

Escolhi telas da J-01 e da J-02, as de risco de segurança e as de ação destrutiva, nos dois temas e nas duas larguras:

| Quadro | O que foi olhado | Resultado |
| --- | --- | --- |
| TELA-106 1280 (`47:17896`) e 360 (`47:19809`) | Nota privada contra nota pública; SLA; responsividade | A nota privada tem moldura tracejada ameixa, cadeado, rótulo "Nota privada" e o texto "Só a equipe de atendimento vê. Não vai por e-mail nem aparece no portal", e nunca se confunde com a pública (barra azul sólida e rótulo "Nota pública"). O mesmo vale no editor. O relógio fecha com a P-054: 75% às 12:54 e vencimento às 14:54. O 360 é coerente com o 1280 |
| TELA-101 1280 (`41:70`) e 360 (`41:2796`) | Selos de SLA e prioridade; tabela contra cartões | SLA com ícone e texto (ampulheta, relógio, alerta, pausa) e prioridade com barras e texto: nada depende só de cor. Ordem por prazo coerente. Achados 4 e 6 |
| TELA-229 (`83:14333`) | Segredo exibido uma vez | Aviso "Copie agora. Este valor não aparece de novo", caixa de confirmação, botão "Concluir". Achado 7 (domínio) |
| TELA-238 (`148:25630`) | Senha de demonstração (P-057) | Senha nova só no diálogo, uma vez, com aviso e confirmação; a tela de fundo mostra só "Senha trocada em 01/12/2026" |
| TELA-038 (`122:14439`) | Prevenção de erro em ação destrutiva | O efeito de cada item vem escrito antes da confirmação ("Será cancelado", "Em atendimento: só o time pode cancelar"), com motivo, "Voltar" e "Cancelar pedido" em perigo |
| TELA-018 1280 escuro (`44:5116`) e textos do 1280 claro (`44:4808`) | Tema escuro; conteúdo do pedido | Escuro legível, ação primária anil com texto escuro. Achados 1, 5 e 12 |
| TELA-017, 022, 023 e 042 (textos dos quadros de 1280) | Coerência dos dados fictícios | Achados 2, 3 e 9 |
| TELA-105 (`51:11986`, `51:12856`, `51:13250`) e TELA-109 (`51:14348`) (textos) | Cadeia RITM e SCTASK | O prazo da SCTASK0002055 confere (aberta em 03/12 às 09:30, 20 h úteis, 5 h 18 min restantes). Achado 1 |

Outros critérios:

- **Heurísticas e linguagem:** nos quadros amostrados, os textos estão em português claro, sem jargão de sistema, e as mensagens de erro dizem o que fazer.
- **Estética:** não vi texto de marketing vazio, ícone decorativo sem função nem gradiente.

### Não verificado

- Leitura por leitor de tela e navegação real por teclado. Só serão possíveis com a implementação; as regras de `handoff.md`, seção 5, são especificação.
- Comportamento no navegador dos itens "a verificar" do handoff (achado 15).
- Escuro por captura nas telas que não têm quadro escuro: elas herdam pelas variáveis, conforme a P-059.
- As páginas 01 (Marca), 02 (Fundamentos), 04 (Padrões), 09 e 10 foram varridas por script (travessão, gradiente, protótipos, textos dos diagramas), mas não revistas por captura.
- Segredos nas páginas 05 e 06 por varredura de padrão. Ali só conferi a ausência de nota privada no portal.

## 5. Correções da Designer

- Papel: Designer (etapa 3B-5), no Opus por autorização do Product Owner (P-053). O parecer acima não foi alterado.
- Data: 10/12/2026. Arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, editado no lugar: nenhum quadro `TELA-nnn` foi apagado nem recriado, e os protótipos continuam apontando para os mesmos nós.
- Conferência: leitura de volta por script depois de cada mudança e captura das TELA-014 (360), 017, 018, 022, 101, 105 (estados novos), 100 (estados novos) e 229, do `PrazoPedido` e do diagrama `165:70`.

| Achado | Situação | O que foi feito |
| --- | --- | --- |
| 1 (alta) | corrigido | Decisão da seção 3 aplicada com a lista exata: "30/11/2026 às 10:12" em 32 textos (TELA-018, 038 e 042); "em 30/11 às 11:17" em 7 textos (TELA-018 e 038); os 5 textos da TELA-042 ("Aprovada por Henrique Lopes em 30/11 às 11:17, pelo Teams", "Esta aprovação já foi decidida em 30/11 às 11:17", "Você aprovou às 11:17."); RITM0001314 como exemplo de "Atrasado" em 9 textos (7 "Atrasado. Prazo previsto era 01/12/2026 às 10:12." nas TELA-018 e 038 e 2 "Atrasado: Acesso à VPN, previsto para 01/12/2026." na TELA-017), cada linha com o ícone `icone/triangle-alert` e o texto em `estado/critico/texto`, que é o estilo da variante `estado=atrasado` do `PrazoPedido` (as telas usam a linha montada à mão, `componentes.md`, seção 16; por isso a "troca de variante" é a troca de ícone e de cor); "Venceu em 03/12/2026 às 10:12" em 8 textos da TELA-022; na TELA-105 (`51:13250`), APR0003310 "Decidida em 30/11/2026 às 11:17". O exemplo do `PrazoPedido` `estado=atrasado` passou a "Atrasado. Prazo previsto era 01/12/2026 às 10:12. A equipe já foi avisada.", e as três variantes passaram a abraçar a altura do texto. Documentos: `retomada/README.md` (pendência 1 da 3B-4b fechada), `telas-portal-acesso-e-sistema.md` (seção 6, item da 3B-5, e linha da TELA-042), `telas-atendimento.md` (seção 7, item 7) e `prototipos-e-fluxos.md` (cabeçalho, seção 5, itens 1, 2 e 7 com a exceção da J-01 à P-054, e seção 4.1); diagrama `165:70` com a passagem de 30/11 para 04/12. O aviso opcional da RN-414 nas linhas dos RITM0001312, 1313 e 1315 da TELA-018 não foi acrescentado |
| 2 | corrigido | Versão do atendimento em todas as telas. Carla Mendes é de Vendas (TELA-022, 12 textos, inclusive a APR0003298). Perfil `Consulta`, centro de custo 3120 e sem data de término: TELA-014 (nove quadros: perfil, centro de custo, "O acesso é temporário?" em `Não`, campo `Acesso até` oculto, ajuda do centro de custo "Aparece porque o perfil escolhido exige centro de custo.", justificativa e contador), TELA-015 (14 textos) e TELA-022 (8 textos). A TELA-014 e a TELA-015 ficavam fora da lista do parecer, mas são o mesmo caminho do protótipo; sem elas a divergência só mudaria de lugar. Justificativa única, a mesma resposta do formulário em todos os RITM: "Bruno, Letícia e Diego vão acompanhar o fechamento de pedidos do time de Vendas a partir de dezembro." nas TELA-014 (7), 042 (6), 105 e 130 (5, no atendimento era só "Bruno vai acompanhar..."). Carla também passou a "Analista de vendas", departamento Vendas, em Meu perfil (TELA-024, 8 textos) e na estrutura organizacional da página 07 (2 textos). Fica um resíduo: na página 07, Henrique Lopes é do departamento Tecnologia da Informação e dono do serviço ERP; não foi mudado, porque a regra de aprovação exibida é a do gestor do centro de custo. Henrique Lopes: "gestor do centro de custo 3120 Vendas" na aba Aprovações da TELA-105 (era "gestor de Contas a Pagar"); no portal ele continua "gestor do Bruno", "da Letícia" e "do Diego". O motivo de rejeição de exemplo da TELA-022 passou a "Diego ainda não concluiu o treinamento do ERP Financeiro." |
| 3 | corrigido | "Expira na terça, 08/12, às 16:02" nos 4 textos da APR0003298 (TELA-022) |
| 4 | corrigido | Variante nova `IndicadorSLA` `formato=compacto, estado=sem-prazo` (`188:31992`): "Sem prazo: aguardando aprovação", estilo neutro, ícone `icone/circle-dashed` (sem a pausa), em duas linhas. Trocadas as 11 instâncias do RITM0001318: TELA-101 (3 quadros), 112 (2), 113 (2), 114 (2) e 122 (2). A TELA-100 e a TELA-102 não tinham o selo |
| 5 | corrigido | Promessa do ERP em "5 dias úteis" em 50 textos: "Prazo previsto: 5 dias úteis" nas TELA-010 (4), 011 (2), 013 (2) e 036 (3), e "Prazo previsto: 5 dias úteis depois da aprovação" nas TELA-014 (11), 015 (14), 018 (8) e 038 (6). Os 2 cartões "Caixa de e-mail compartilhada" da TELA-013 ficaram com 2 dias úteis. A promessa da VPN ("1 dia útil") ficou, como pede a seção 3, item 4 |
| 6 | corrigido | `LinhaFila`: coluna Estado de 168 para 180 px e Prazo de SLA de 160 para 176 px, nas quatro variantes; os 11 cabeçalhos de tabela da página 06 acompanham. Conferido por script: 0 selo passando da célula nas 144 linhas da página 06; captura da TELA-101 |
| 7 | corrigido | Página 07: 79 textos com `acme.com.br`, `empresa.com.br` e `empresa-ti.com.br` passaram a subdomínios de `aurora.example` (por exemplo `servicos.aurora.example` na URL da TELA-229) e o domínio de exemplo errado da TELA-247 passou a `aurora-ti.invalid`; 3 nomes de camada também. Página 03: 1 texto. Página 05: 2 textos (TELA-003). O nome Acme também desviava da empresa fictícia: "Acme Brasil", "RH Acme", "Central de Serviços Acme" e os arquivos `acme-logo-*` passaram a Aurora (43 textos e 10 nomes de camada). Varredura final: 0 ocorrência de `acme`, `empresa.com` ou `empresa-ti` nas páginas 00 a 10. Documento: `telas-administracao-e-relatorios.md` |
| 8 | corrigido no mínimo pedido | Quadros novos, com as reações de protótipo e os pontos de partida de fluxo herdados da cópia removidos (a página 06 segue com 3 fluxos e 75 interações; a 05 com 2 e 32; a 07 com 1 e 21): TELA-100 carregando (`190:42117`) e erro (`190:42640`); TELA-105 carregando (`190:43101`) e erro (`190:43535`). `handoff.md`, seção 4.1: toda região que carrega dados aplica o PADRAO-05, com as TELA-107, 108, 109, 110, 200, 206, 209, 218 e 250 citadas. Coluna Estados do `mapa-de-telas.md` atualizada. As demais telas da lista continuam sem quadro próprio de estado (cobertas pela regra) |
| 9 | corrigido | "há 2 h" nos 4 textos da TELA-023 |
| 10 | registrado | `handoff.md`, seção 4: área de clique de 44 px para os links das `Migalhas` em 360, sem mudar o desenho (Fase 4) |
| 11 | sem mudança | A correção é da Fase 4 e da revisão de fidelidade (360 das TELA-105 e 109 a partir da TELA-106) |
| 12 | aberto | Decisão do Product Owner sobre a redação do RF-228 e da RN-310 |
| 13 | corrigido | `prototipos-e-fluxos.md`: "só os seis nomes abaixo"; desvio da etapa 1 da J-01 (clique no card, não busca) registrado na seção 4.1 e na descrição do diagrama `165:70` |
| 14 | corrigido | `fundamentos-e-tokens.md`: saiu o `--shadow-foco`, vale o `outline`; exceção do `ItemNav` em `componentes.md`, seção 17, e em `handoff.md`, seção 4 |
| 15 | aberto | Itens "a verificar" do handoff, da Fase 4 |
| 16 | registrado | Os cinco componentes citados no `handoff.md`, seção 4, como cobertos pela regra geral; a variante `estado=foco` deles fica para o próximo passe da biblioteca (custo maior que o desta etapa) |

Fechamento:

- Prontos para desenvolvimento: **a verificar**. A API de plugins lê `devStatus` nos quadros, mas recusa a escrita ("set node.devStatus is not yet supported"). A marcação dos quadros do MVP fica para quem editar o arquivo à mão (`handoff.md`, seção 6, item 6).
- Varredura de travessão: 0 em textos e nomes de camada das páginas 00 a 10 e 0 em `docs/11-design` (comando da R17).
- Sobreposição entre quadros de topo: 0 nas páginas 00, 03, 05, 06, 07 e 09 depois das mudanças (na 03, a seção "Dados do registro" cresceu com a variante nova e as seções seguintes desceram 40 px).
- Domínios: 0 domínio registrável (`.com`, `.com.br`, `.net`, `.org`, `.io`, `.br`) nos textos das páginas 00 a 10, por varredura de padrão. Em `docs/11-design`, fora este parecer, nenhum `acme` ou `empresa.com.br`.
- Capa (página 00): situação das páginas 04 a 10 passou a "G3 com ressalvas, corrigida na 3B-5"; `README.md` de 11-design acompanha.
- Fica fora de `docs/11-design`: o exemplo da RN-306 (`prioridade-sla-escalonamento.md`, "RITM Acessos ERP P3: 20 h") contradiz a promessa de 5 dias úteis; alinhar no próximo passe de documentação.
- Premissas propostas para `docs/00-controle/lacunas-e-premissas.md` (não editado nesta etapa): exceção da J-01 à P-054 (30/11 para pedido e aprovação, 04/12 para o resto); selo "Sem prazo: aguardando aprovação" para RITM cujo relógio não começou; contexto da J-01 (Carla de Vendas, perfil Consulta, centro de custo 3120, sem término, Henrique gestor do centro de custo 3120 Vendas); domínios de exemplo só em `aurora.example` e `.invalid`, e a empresa fictícia é sempre a Aurora Alimentos.
- O gerador da matriz não foi rodado.
