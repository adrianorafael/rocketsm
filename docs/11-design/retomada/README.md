# Retomada da etapa 3B-4 (fecho da Fase 3)

Este arquivo deixa a etapa 3B-4 retomável por uma designer nova, sem depender da conversa que a iniciou. As duas designers da etapa (modelo Fable, papel exclusivo de Designer pelo prompt mestre) pararam em 2026-12-05 por limite de uso do modelo, com retomada possível a partir de 2026-12-08 22:00 UTC. Pendência: PEND-020.

Como retomar: a designer lê, nesta ordem, [brief-comum.md](brief-comum.md), [brief-designer.md](brief-designer.md), [brief-etapa-3b.md](brief-etapa-3b.md), a seção "Estado na parada" abaixo e o escopo da sua etapa. Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K`. Itens marcados "a conferir pela designer" foram feitos por outro papel enquanto o Fable estava indisponível e precisam da revisão dela.

## Estado na parada

**Situação atual (2026-12-11): portão G4 aprovado com ressalvas (`../revisao-fidelidade-g4.md`) e correções da Designer no Figma concluídas** (P-053). O parecer do G4 não foi editado; o registro está aqui e nos arquivos de telas (`../telas-atendimento.md`, seção 7, item 9; `../telas-portal-acesso-e-sistema.md`, seção 6, último item). Resumo:

| Item | Situação | Evidência |
| --- | --- | --- |
| PEND-086, cargo de Juliana Prado | feito | `Coordenadora de grupo` na `NavLateral` das TELA-116 (`114:58191`, `114:58557`, `114:58825`) e 119 (`114:60706`, `114:60913`, `114:61087`); "coordenadora de grupo do Service Desk N1" na TELA-120 (`114:61450`, `114:61547`) |
| PEND-086, segunda frase de erro da TELA-123 | feito | texto `114:62336` removido de `114:62233`; fica o erro do campo `Grupo` |
| PEND-055, diálogo de 360 mais largo que a tela | feito | `45:13966` passou a diálogo em tela cheia, 360 x 760 |
| PEND-084, parte de design | feito | `55:16856`: `Filtros` (`215:56372`) na linha de navegação e `Registrar mudança` (`215:56381`) em largura toda; `Semana` some em 360. A decisão sobre o desvio da J-03 continua aberta |
| PEND-052, crachá do carrinho | feito | ligação de `carrinho-contagem` e `com-contagem` nas variantes `72:3607`, `72:3632` e `72:3657` do `CabecalhoPortal` (`10:833`); 0 instância divergente na página 05 |
| Varredura | feita | 0 sobreposição entre quadros de topo nas páginas 05 e 06; protótipos com 2, 3 e 1 pontos de partida e 32, 75 e 21 interações nas páginas 05, 06 e 07; 0 travessão em `docs/11-design` |

Decisões de design pendentes do G4, feitas em 2026-12-11:

| Item | Situação | Evidência |
| --- | --- | --- |
| PEND-098, caminho para o payload na TELA-245 a 360 | feito | botão `Ver payload` em cada cartão de `126:22630` (`216:24444`, `216:24448`, `216:24452`, `216:24456`, `216:24460`); quadro novo `216:24514`, payload em tela cheia; interações ligadas na página 07 (21 para 28, ponto de partida da J-04 sem mudança). O cartão inteiro como link fica só como solução provisória do HTML (`../telas-administracao-e-relatorios.md`, seção 7) |
| PEND-089, alvo de remover pessoa da TELA-014 | feito | `SeletorPessoa` `72:2654`: alvo `remover` de 32 x 32 (`216:43047` a `216:43050`) e 12 px entre fichas, 44 px de área efetiva (`../telas-portal-acesso-e-sistema.md`, seção 6) |

Premissas propostas nessas decisões: P-150, a 360 a ação de ver o payload é um botão `Ver payload` visível em cada cartão de entrega, e o payload abre em tela cheia; P-151, o botão de remover de uma ficha de pessoa tem alvo de 32 x 32 e 12 px de espaço até a próxima ficha, o que dá 44 px de área efetiva.

Premissas propostas no G4 (para registro em `docs/00-controle/lacunas-e-premissas.md`, que só se edita com pedido explícito): P-120, o cargo exibido de Juliana Prado no atendimento é "Coordenadora de grupo" (forma curta "Coordenadora" aceita onde o espaço é menor); P-121, em 360 o calendário de mudanças não tem `Semana`, `Filtros` fica na linha de navegação e `Registrar mudança` ocupa a largura toda abaixo dela; P-122, diálogo em 360 abre em tela cheia (quadro de 360 x 760); P-123, o crachá do carrinho segue sempre as propriedades `carrinho-contagem` e `com-contagem` e some com o carrinho vazio. Fica aberto: a propriedade `portal` do `CabecalhoPortal` só está ligada em uma das nove variantes.

**Situação anterior (2026-12-10): portão G3 aprovado com ressalvas (`../revisao-g3.md`) e etapa 3B-5 (correção das ressalvas) concluída** pela designer no Opus (P-053). O que foi feito por achado está em `../revisao-g3.md`, seção "Correções da Designer". Resumo:

| Item | Situação | Evidência |
| --- | --- | --- |
| Achado 1, data do REQ0001024 | feito | 30/11/2026 nos 63 textos das páginas 05 e 06 da lista do parecer; APR0003310 na aba Aprovações da TELA-105 (`51:13250`); RITM0001314 como exemplo de "Atrasado"; exceção da J-01 à P-054 em `../prototipos-e-fluxos.md`, seção 5, item 7, e no diagrama `165:70`. Fecha a pendência 1 da 3B-4b |
| Achados 2 a 7 | feitos | contexto da J-01 unificado com o atendimento (TELA-014, 015, 022, 042 e 105); TELA-022 pela RN-412; selo `IndicadorSLA` `estado=sem-prazo` (`188:31992`) nas 11 linhas do RITM0001318; promessa do ERP em 5 dias úteis (50 textos); colunas da `LinhaFila` alargadas; `aurora.example` e `.invalid` no lugar de `acme.com.br`, `empresa.com.br` e `empresa-ti.com.br` (82 textos) e Aurora no lugar de Acme (43 textos) |
| Achado 8 | feito | carregando e erro das TELA-100 (`190:42117`, `190:42640`) e 105 (`190:43101`, `190:43535`); regra do PADRAO-05 em `../handoff.md`, seção 4.1 |
| Baixos | 9, 13 e 14 feitos; 10, 11 e 16 registrados para a Fase 4 no `handoff.md`; 12 e 15 abertos | ver `../revisao-g3.md` |
| Pronto para desenvolvimento | a verificar | a API recusa escrever `devStatus` ("not yet supported"); marcar à mão no Figma (`../handoff.md`, seção 6, item 6) |
| Varredura | feita | 0 travessão em textos e nomes das páginas 00 a 10 e em `docs/11-design`; 0 domínio registrável nas páginas 00 a 10; 0 sobreposição entre quadros de topo nas páginas 00, 03, 05, 06, 07 e 09; protótipos com 2, 3 e 1 pontos de partida e 32, 75 e 21 interações nas páginas 05, 06 e 07 |

Premissas propostas na 3B-5 (para registro em `docs/00-controle/lacunas-e-premissas.md`, que só se edita com pedido explícito): exceção da J-01 à P-054; selo "Sem prazo: aguardando aprovação" para RITM antes da aprovação; contexto da J-01 (Carla de Vendas, perfil Consulta, centro de custo 3120, sem término, Henrique gestor do centro de custo 3120 Vendas); domínios de exemplo só `aurora.example` e `.invalid`.

Histórico da 3B-4 (concluída em 2026-12-10, antes do G3): as quatro subetapas (3B-4a, 3B-4b, 3B-4c e 3B-4d) fecharam; o que restava aberto está nas pendências de cada subetapa abaixo.

Inventário somente leitura feito em 2026-12-05 após a parada: arquivo íntegro, nenhuma instância sem componente principal nas páginas 00 a 08 e nenhum travessão.

**3B-4a: concluída em 2026-12-06** pela designer no Opus (P-053), com a 3B-4c correndo em paralelo nas páginas 05 a 08. Item por item:

| Item | Situação | Evidência |
| --- | --- | --- |
| 1. NavLateral sem item atual | feito | `103:58341` (expandida) e `103:58378` (recolhida); propriedades `ver-*` ligadas aos itens como nas outras variantes |
| 1. Administração na forma recolhida | conferido | `64:8659` mostra o item marcado (capturas da TELA-226 e da TELA-235); nas demais variantes recolhidas aparece com `ver-administracao` |
| 2. Ícones duplicados | feito | ficaram `71:2684` e `71:2689`; 28 instâncias trocadas (páginas 03, 07 e 08); `72:13069` e `72:13082` apagados; nenhuma instância órfã nas páginas 03 a 08 |
| 3. FaixaAviso, Paginacao, Esqueleto a 328 px | feito | `FaixaAviso` com bloco que quebra de linha e `layout/aviso/mensagem-minima`; `Paginacao` com `com-paginas`; `Esqueleto` com barras que preenchem e `colunas-extras` |
| 3. Alternador a 328 px | decidido, sem mudança | a raiz precisa abraçar o conteúdo nas tabelas das TELA-222 e 224; registrado em `componentes.md`, seção 14 |
| 4. Hover de AreaTexto, Combobox e SeletorPessoa | conferido | `103:58408`, `103:58414`, `103:58421` |
| 5. Variáveis do kanban | feito | `kanban/coluna` em 20 nós das TELA-103 e 104 (`46:7000`, `46:8512`); `kanban/coluna-larga` nas 15 variantes de `ColunaKanbanCabecalho`, `CartaoQuadro` e `CartaoKanban`. A TELA-102 usa colunas que preenchem, sem valor fixo |
| 6. TELA-239 sem item atual | feito | `88:18122` com `atual=nenhum`; o quadro de 360 não tem `NavLateral` |
| 7. Paginacao da TELA-235 em 360 | conferido | `86:16944` com `com-paginas` desligada, 328 px, por captura |
| 8. Link da TELA-002 | feito | `33:343`, `33:376`, `33:412`, `33:450` (P-041) |
| 9. Data da TELA-100 | feito | `43:3247`, `43:3792`, `43:4204`; o dia de referência virou decisão (P-054: sexta, 04/12/2026, 14:12) e o arquivo foi alinhado a ela (linha "Dia de referência" abaixo) |
| 10. SLA P3 | feito | TELA-112 (30 h úteis), TELA-105 (50 h úteis), TELA-109 (20 h úteis). SCTASK0002055: segunda 07/12 às 09:30, 5 h 18 min restantes (`51:13534`, `51:13945`, `51:14348`; linhas da TELA-105 `51:11986`, `51:12425`, `51:12856`). RITM0001311: segunda 07/12 às 11:17, 7 h 05 min restantes, 86% consumido, "SLA em risco" em 20 instâncias (TELA-101, 102, 105, 112, 113, 114 e os dois quadros do diálogo do coordenador) e a linha passou para depois do INC0004514 nas filas ordenadas por prazo (`41:398`, `41:1322`, `41:2173`, `41:2867`, `56:27094`, `56:28035`, `56:28159`, `56:28350`, `56:28523`, `56:28659`) |
| 11. Página 07 após mudança do Botao | conferido | 778 `Botao` e `BotaoIcone` sem quebra; coluna Situação da TELA-226 com 128 px (`83:11839`, `83:12173`) |
| 12. Agente na TELA-251 | feito | `115:4030` (1280 claro, visão do agente); cartão Painel operacional na visão do agente da TELA-250 (`115:36482`); estado sem permissão (`90:3817`) refeito para o agente sem grupo |
| 13. Diálogo do coordenador | feito | `117:30998` (1280) e `117:31700` (360), estados da TELA-102; o botão do cabeçalho virou `Configurar quadro` para caber em 1280 |
| 14. Escuro | feito | 007: `117:47950`, `117:47984`; 008: `117:48015`, `117:48035`; 014: `117:48052`; 015: `117:48099`, `117:48195`; 018: `117:48294`, `117:48432`; 026 já existia (`73:17471`, `73:17632`) |
| Dia de referência (P-054) | feito | Página 06: linha do tempo do INC0004512 recuada um dia (aberto em 03/12 às 16:54, 8 h úteis, vence hoje às 14:54), PRB0000087 com causa em 04/12 e "quatro incidentes em três dias", CHG0000412 enviada em 04/12, erro conhecido atualizado em 04/12. Página 05: previsão do INC0004512 no portal "hoje até 14:54" (era 19:52, fora do expediente), RITM0001314 criado em 04/12 com prazo em 07/12, sessões, catálogo e manutenção (TELA-015, 017, 018, 023, 026, 034). Página 07: datas de 05/12 passaram para 04/12 e horários depois de 14:12 recuaram 20 min, preservando os intervalos (TELA-200, 202, 226, 228 a 237, 240). Página 08: série diária de 21/11 a 04/12, com as colunas giradas para os fins de semana caírem em 21 e 22/11 e 28 e 29/11 (TELA-251 e 252 e a tabela `90:2914`), "Atualizado às 14:12". Páginas 03 e 04: textos de exemplo do `ItemFeed`, `IndicadorSLA`, `SeletorData` e PADRAO-03 |
| Limpeza | feito | `_tmp_snapshot` (`103:58340`) apagado |
| Varredura | feita | 0 travessão nas páginas 02 a 08 e em `docs/11-design`; 0 preenchimento, borda, raio, efeito ou espaçamento sem variável fora das instâncias nas páginas 04 a 08 e nos quadros novos (`117:31623`, `117:31934`, `115:36482`); todas as variáveis de `layout` com sintaxe WEB; nas páginas 02 e 03 ficaram só os passos sem token (6, 3, 9 e 10 px, em `componentes.md`, seção 14), e os de 4, 8, 24 e 40 px foram ligados; nas páginas 05 a 08 só há quadros `TELA-nnn`, rótulos e títulos de seção soltos na página; 0 instância órfã nas páginas 03 e 05 a 08; sobreposições corrigidas (página 03: seções descidas 752 px; página 07: TELA-221 em diante descida 160 px) |

Pendências que ficam da 3B-4a: o `Alternador` sem variante de largura cheia e os espaçamentos de 6 px (e 3, 9, 10 px) sem token (os dois em `componentes.md`, seção 14). A barra do `IndicadorSLA` foi resolvida com a propriedade `progresso` (seção 14). Ficam nos quadros da 3B-4c, que não foram tocados: a TELA-115 com "Vence hoje às 19:52" (fora do expediente; pela P-054 seria "Vence na segunda, 07/12, às 09:32"), a TELA-122 com o RITM0001311 ainda em "Vence em 3 h 05 min" e no prazo, eventos de 05/12 (por exemplo "05/12/2026 às 14:32") e as respostas cumpridas com a barra no padrão 30.

**3B-4d: concluída em 2026-12-06** (resíduos da 3B-4a e da 3B-4c), pela designer no Opus (P-053). Item por item:

| Item | Situação | Evidência |
| --- | --- | --- |
| 1. Larguras 320, 560 e 640 | feito | variáveis `coluna/lateral-compacta`, `modal/largura-media`, `modal/largura-larga` (`138:77319` a `138:77321`), 117 nós ligados; o que vale onde em `fundamentos-e-tokens.md`, seção 11 |
| 1. NavLateral | feito | propriedade de texto corrigida nas nove variantes expandidas; item "Estrutura organizacional" em 64 quadros antigos da página 07 (`componentes.md`, seção 15) |
| 2. Meu perfil | feito | cinco abas em nove quadros de 1280 e seleção `Seção do perfil` em nove de 360 (TELA-024 a 026) |
| 3. TELA-115 | feito | INC0004527, sem responsável, aberto hoje às 13:58 (`114:56970`, `114:57153`, `114:57246`, `114:57417`) |
| 4. Telas novas | feito | TELA-129 (`/mudancas/configuracao`), TELA-130 (cancelar REQ pelo agente), TELA-131 (erro conhecido), TELA-132 (diálogos de motivo), TELA-247 (endereço de e-mail) e aba Microsoft Teams da TELA-230 |
| 5. Ligações parciais | feito | RF-224 (TELA-219), RF-225 (TELA-106, `148:80837`), RF-228 (TELA-017, 018 e 037), RF-371 (TELA-227) |
| 6. RF-408 | feito | TELA-238: `148:25576`, `148:25630`, `148:25938` |
| 7. RF-258 | feito | TELA-244 com as cinco esperas; premissa da contagem em `telas-administracao-e-relatorios.md`, seção 7, item 17 |
| 8. Decisões em aberto | premissas propostas | TELA-022 e 111 (P-051, só registro); abas de 360 das TELA-222, 236 e 242 rolam na horizontal; TELA-253 sem as opções extras; escuro da TELA-100 (`148:80840`) e da TELA-105 (`148:80913`) |
| 9. Varredura | feita | 0 travessão nas páginas 02 a 08 e em `docs/11-design`; 0 preenchimento, estilo de texto ou espaçamento entre itens sem variável nos quadros novos e editados das páginas 06 e 07 (raio, borda e respiro interno não foram varridos nesta etapa); 0 quadro solto (um modelo esquecido na página 07 foi apagado); 0 sobreposição entre nós de topo, rótulos incluídos, nas páginas 05 a 08 |

Pendências que ficam da 3B-4d: o lote do modo demonstração diz "40 pessoas fictícias em 6 grupos" na TELA-238, contra 300 usuários e 12 grupos da RN-654; divergências de conteúdo entre o portal e o atendimento (nomes dos aprovadores do REQ0001024 e estado do RITM0001311, `telas-atendimento.md`, seção 7, item 7); "Pausado" e "Atrasado" do RF-228 sem quadro de exemplo; o "N1" da NavLateral recolhida segue sem propriedade. Todas as quatro foram resolvidas na 3B-4b (itens 1 a 4 da tabela abaixo).

**3B-4b: concluída em 2026-12-10** pela designer no Opus (P-053), com uma parada por limite de uso no meio. Item por item:

| Item | Situação | Evidência |
| --- | --- | --- |
| 1. REQ0001024 e RITM0001311 | feito | Aprovador único Henrique Lopes, gestor de Contas a Pagar, nas TELA-016, 017, 018, 022, 024, 038, 042, 105 e 130; RITM0001311 em atendimento, aprovado às 10:48 pelo Teams (cartões `44:4808`, `44:5115`, `44:5116`, `44:5249`, `122:14439`, `122:14904`, `122:14715`); TELA-022 com APR0003312 do RITM0001313; beneficiários Nogueira e Farias na página 06; botão `Cancelar pedido` no resumo da TELA-018 (`162:16245`). Detalhes em `telas-portal-acesso-e-sistema.md` e `telas-atendimento.md`, seção 7, item 7 |
| 2. TELA-238 | feito | números da RN-654 em cinco quadros (`88:17443`, `88:17635`, `88:17703`, `88:17906`, `148:25630`) |
| 3. Pausado e Atrasado (RF-228) | feito | componente `PrazoPedido` (`159:85786`) com no prazo, pausado e atrasado; as telas seguem com a linha montada à mão (`componentes.md`, seção 16) |
| 4. Sigla da NavLateral recolhida | feito | propriedade `grupo-sigla#159:0` nas nove variantes recolhidas; siglas INF, AI, RED e SG nas instâncias das páginas 06 e 08 |
| 5. Protótipos (página 09) | feito | 128 interações: 32 na página 05, 75 na 06 e 21 na 07; por fluxo, J-01 48 (24 portal, 8 aprovação, 16 atendimento), J-02 35, J-03 24, J-04 21, recontadas por leitura de volta (regra em `prototipos-e-fluxos.md`, seção 3); seis pontos de partida (J-01 em três, por o Figma só navegar na mesma página); diagramas `165:70`, `165:331`, `165:476`, `165:579` e cabeçalho `165:80749`; `prototipos-e-fluxos.md` |
| 6. Handoff (página 10) | feito | quadro `168:70`: tokens e trecho do tema, anatomia de oito componentes, quebras, foco e teclado, ativos e modo Dev; `handoff.md` com o bloco de tema inteiro gerado das variáveis; durações passaram ao namespace `--transition-duration-*` (conferido no `tailwindcss` 4.3.5) |
| 7. Mapa de telas | feito | 123 nós conferidos no Figma (existem, quadro de topo, 1280 px, claro, nome com o ID, página certa); nenhum quadro TELA fora do mapa; colunas `Nó 1280` e `Estados`. O gerador da matriz não foi rodado nesta etapa (outro papel estava mudando o script); a mudança não altera a coluna RF que ele lê |
| 8. Capa, índice e README | feito | página 00 (`25:15`, `25:159`) com a situação de cada página; `README.md` de 11-design revisto |
| 9. Varredura | feita | 0 travessão em textos e nomes das páginas 00 a 10 e em `docs/11-design`; 0 preenchimento, borda, raio, espaçamento ou texto sem variável ou estilo fora de instâncias nas páginas 09 e 10 e no `PrazoPedido`; 0 sobreposição entre quadros de topo nas páginas 00, 03 e 05 a 10 (na 05, os dois quadros de 360 da TELA-018, que cresceram com o texto novo do RITM0001311, invadiam 12 px a TELA-019: as linhas da TELA-019 em diante desceram 240 px; nenhum ID mudou); nas páginas 05 a 08 só há quadros TELA e os rótulos de seção e de quadro (cinco rótulos com nome de camada errado, das TELA-129 a 132 e 247, corrigidos) |

Pendências que ficam da 3B-4b (a primeira foi fechada na 3B-5 pela decisão da revisora do G3: vale 30/11/2026): (1) a data do REQ0001024. O portal diz "04/12/2026 às 10:12" em 32 textos das TELA-018, 038 e 042, e a TELA-016 é a confirmação do envio; o atendimento diz "Aberto em 30/11/2026 às 11:17" nas TELA-105 (`51:11986`, `51:12425`, `51:12856`, `51:13250`, `148:80913`), 109 (`51:13534`, `51:13945`) e 130 (`145:37438`, `145:37592`), e o SLA de 50 h úteis do RITM0001311 (86% consumido, vence 07/12 às 11:17, "SLA em risco" na TELA-101) só fecha com a abertura em 30/11. A linha "Prazo previsto: até 07/12/2026 às 11:17" do portal faz parte da mesma conta. Mudar qualquer lado mexe em dezenas de textos e na narrativa da J-01; fica para decisão do revisor do G3 qual data vale. (2) Desvios sem gatilho visível no quadro de origem e etapas de jornada sem quadro (lista em `prototipos-e-fluxos.md`, seção 6); rodar `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py` quando o outro papel terminar a mudança no script; marcar os quadros como prontos para desenvolvimento depois do G3.

## Escopo da 3B-4a (consistência final, páginas 02 a 08)

Regra: editar quadros no lugar; nunca apagar nem recriar um quadro `TELA-nnn` (os protótipos da 3B-4b apontam para os IDs de nó).

Biblioteca (página 03):

1. NavLateral: variante sem item atual; item Administração visível na forma recolhida.
2. Unificar `icone/copy` e `icone/download` duplicados (trocar instâncias, apagar o duplicado).
3. FaixaAviso com ação, Paginacao, Alternador e Esqueleto ajustando a 328 px.
4. Hover em AreaTexto, Combobox e SeletorPessoa.
5. Larguras do kanban (264 e 280) como variáveis de layout.

Telas:

6. TELA-239 sem item atual na navegação.
7. TELA-235 em 360 com a Paginacao corrigida.
8. TELA-002: link "Usar um código de recuperação" vira "Perdeu o acesso ao aplicativo? Fale com o administrador." (P-041).
9. TELA-100: "Sexta-feira, 4 de dezembro de 2026" no lugar da data errada; conferir datas relativas.
10. SLA P3 nas telas de atendimento conforme `03-regras-de-negocio/prioridade-sla-escalonamento.md`.
11. Conferir por captura a página 07 após a mudança de ícone do Botao.
12. TELA-251: variante do agente, só os grupos dele (P-046).
13. Página 06: diálogo do coordenador para configurar o quadro do grupo, em 1280 e 360 (P-049, RN-717).
14. Escuro de TELA-007, 008, 026 e dos estados novos de 014, 015 e 018.

Documentos: NavLateral nova em `telas-atendimento.md` e `heuristicas-atendimento.md`; variáveis de layout na seção 11 de `fundamentos-e-tokens.md`; entradas dos 7 componentes da 3B-3b e do PassoEtapa em `componentes.md`; tabelas de nós atualizadas. Varredura final de travessão, valores sem variável, quadros soltos e sobreposição.

## Escopo da 3B-4b (protótipos, handoff, capa e mapa de telas)

1. Página `09 Protótipos e Fluxos`: quatro protótipos navegáveis com ponto de partida nomeado e diagrama de fluxo ao lado (caminho feliz e desvios):
   - carrinho para 3 pessoas (J-01);
   - incidente com tarefa para outro grupo (J-02);
   - mudança normal (J-03);
   - conector de monitoramento (J-04).
2. Página `10 Handoff`: tokens para Tailwind 4 com o `@theme` proposto, anatomia dos componentes-chave, breakpoints, foco e teclado, ativos, Dev Mode.
3. `docs/11-design/mapa-de-telas.md`: fonte única dos IDs TELA (colunas ID, Tela, Rota, Perfis, RF, Página Figma, Nó 1280, Estados, Fase). Depois, rodar `python3 scripts/docs/gerar-matriz-de-rastreabilidade.py`.
4. `prototipos-e-fluxos.md` e `handoff.md`.
5. Página `00 Capa e Índice` e o README de 11-design.

## Escopo da 3B-4c (telas que faltam para o MVP)

O mapa de telas ([../mapa-de-telas.md](../mapa-de-telas.md), seção 3) achou 29 RF do MVP que pedem interface e não têm tela, e 24 com provável cobertura sem ligação nos documentos. Antes do G3:

1. Desenhar as 29 da seção 3.1. Os grupos maiores são:
   - registro de problema e de mudança, nos três tipos;
   - base de conhecimento interna: editor, publicação, versões, erro conhecido;
   - diálogos do detalhe: ajustar prioridade, escalar, cancelar, criar problema, tarefa avulsa, editar ou excluir nota, menção;
   - visão do incidente pelo solicitante, com reabertura;
   - pedido em nome de outra pessoa;
   - estrutura organizacional, categorias e serviços;
   - vínculo do Slack, `/meu-perfil/meus-dados` e as páginas de confirmação dos botões do Teams;
   - entregas de notificação e de integração;
   - caixa de saída da demonstração.
2. Conferir as 24 da seção 3.2 e ligar os RF nos documentos de telas.
3. Corrigir os textos antigos apontados na seção 4 (ex.: RN-070 nas TELA-014 e 015, P-044).

Ao terminar: relatório, revisão por outro papel e registro do portão G3 em `00-controle/registro-de-aprovacoes.md`.
