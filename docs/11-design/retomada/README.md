# Retomada da etapa 3B-4 (fecho da Fase 3)

Este arquivo deixa a etapa 3B-4 retomável por uma designer nova, sem depender da conversa que a iniciou. As duas designers da etapa (modelo Fable, papel exclusivo de Designer pelo prompt mestre) pararam em 2026-12-05 por limite de uso do modelo, com retomada possível a partir de 2026-12-08 22:00 UTC. Pendência: PEND-020.

Como retomar: a designer lê, nesta ordem, [brief-comum.md](brief-comum.md), [brief-designer.md](brief-designer.md), [brief-etapa-3b.md](brief-etapa-3b.md), a seção "Estado na parada" abaixo e o escopo da sua etapa. Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K`. Itens marcados "a conferir pela designer" foram feitos por outro papel enquanto o Fable estava indisponível e precisam da revisão dela.

## Estado na parada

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
| 9. Data da TELA-100 | feito, com ressalva | `43:3247`, `43:3792`, `43:4204`; a hora dos prazos relativos bate com 14:12, mas o dia não: o resto da página 06 trata 05/12/2026 (sábado) como hoje (pendência abaixo) |
| 10. SLA P3 | metas corrigidas; prazo do RITM0001311 pendente | TELA-112 (30 h úteis), TELA-105 (50 h úteis), TELA-109 (20 h úteis); prazo da SCTASK0002055 recalculado da abertura (03/12 09:30) no expediente de 10 h: segunda 07/12 às 09:30, faltando 5 h 18 min às 14:12 de sexta (TELA-109 `51:13534`, `51:13945`, `51:14348` e as linhas da TELA-105 `51:11986`, `51:12425`, `51:12856`); a nota da atividade passou para 04/12, que é o dia de referência; página 07 já seguia a RN-303 |
| 11. Página 07 após mudança do Botao | conferido | 778 `Botao` e `BotaoIcone` sem quebra; coluna Situação da TELA-226 com 128 px (`83:11839`, `83:12173`) |
| 12. Agente na TELA-251 | feito | `115:4030` (1280 claro, visão do agente); cartão Painel operacional na visão do agente da TELA-250 (`115:36482`); estado sem permissão (`90:3817`) refeito para o agente sem grupo |
| 13. Diálogo do coordenador | feito | `117:30998` (1280) e `117:31700` (360), estados da TELA-102; o botão do cabeçalho virou `Configurar quadro` para caber em 1280 |
| 14. Escuro | feito | 007: `117:47950`, `117:47984`; 008: `117:48015`, `117:48035`; 014: `117:48052`; 015: `117:48099`, `117:48195`; 018: `117:48294`, `117:48432`; 026 já existia (`73:17471`, `73:17632`) |
| Limpeza | feito | `_tmp_snapshot` (`103:58340`) apagado |
| Varredura | feita | 0 travessão nas páginas 02 a 08 e em `docs/11-design`; 0 preenchimento, borda, raio, efeito ou espaçamento sem variável fora das instâncias nas páginas 04 a 08 e nos quadros novos (`117:31623`, `117:31934`, `115:36482`); todas as variáveis de `layout` com sintaxe WEB; nas páginas 02 e 03 ficaram só os passos sem token (6, 3, 9 e 10 px, em `componentes.md`, seção 14), e os de 4, 8, 24 e 40 px foram ligados; nas páginas 05 a 08 só há quadros `TELA-nnn`, rótulos e títulos de seção soltos na página; 0 instância órfã nas páginas 03 e 05 a 08; sobreposições corrigidas (página 03: seções descidas 752 px; página 07: TELA-221 em diante descida 160 px) |

Pendências que ficam da 3B-4a: o `Alternador` sem variante de largura cheia e os espaçamentos de 6 px (e 3, 9, 10 px) sem token (os dois em `componentes.md`, seção 14). A barra do `IndicadorSLA` detalhado tem largura fixa por variante e não aceita ajuste na instância: na TELA-109 mostra cerca de 35% quando o consumo é 73%; corrigir pede uma propriedade ou variável de progresso no componente. A linha do tempo do INC0004512 nas telas da página 06 (e a frase de conteúdo de `telas-atendimento.md`) usa 05/12/2026 como dia útil de referência, mas 05/12/2026 é sábado e a TELA-100 diz sexta, 4 de dezembro (item 9): alinhar as datas desse registro pede uma decisão de qual é o dia de referência, fora do escopo dos 14 itens. Consequência no item 10: o RITM0001311 (aberto em 30/11/2026 às 11:17, meta de 50 h úteis) vence na segunda 07/12/2026 às 11:17 e, às 14:12 de sexta, faltam 7 h 05 min com 86% consumido, ou seja, "SLA em risco" (RN-324); as 22 instâncias de `IndicadorSLA` que mostram "Vence em 3 h 05 min. Vence hoje às 17:17." nas TELA-101, 102, 105, 112, 113, 114 e 122 não foram mudadas porque a troca altera a ordem das filas e o estado do selo, e depende da decisão do dia de referência.

**3B-4b:** não começou. Páginas 09 e 10 vazias, nenhuma interação de protótipo nas páginas 05 a 08, capa e índice da página 00 ainda com o conteúdo da etapa 3A.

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
