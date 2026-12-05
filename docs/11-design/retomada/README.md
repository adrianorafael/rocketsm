# Retomada da etapa 3B-4 (fecho da Fase 3)

Este arquivo deixa a etapa 3B-4 retomável por uma designer nova, sem depender da conversa que a iniciou. As duas designers da etapa (modelo Fable, papel exclusivo de Designer pelo prompt mestre) pararam em 2026-12-05 por limite de uso do modelo, com retomada possível a partir de 2026-12-08 22:00 UTC. Pendência: PEND-020.

Como retomar: a designer lê, nesta ordem, [brief-comum.md](brief-comum.md), [brief-designer.md](brief-designer.md), [brief-etapa-3b.md](brief-etapa-3b.md), a seção "Estado na parada" abaixo e o escopo da sua etapa. Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K`. Itens marcados "a conferir pela designer" foram feitos por outro papel enquanto o Fable estava indisponível e precisam da revisão dela.

## Estado na parada

Inventário somente leitura feito em 2026-12-05 após a parada. O arquivo está íntegro: nenhuma instância com componente principal ausente nas páginas 00 a 08 e nenhum travessão. As amostras TELA-010, 106, 226 e 251 foram conferidas por captura, sem quebra.

**3B-4a, item por item:**

| Item | Situação | Evidência |
| --- | --- | --- |
| 1. NavLateral sem item atual | feito | 103:58341 (expandida) e 103:58378 (recolhida) |
| 1. Administração na forma recolhida | provavelmente feito | 64:8659 em uso na TELA-226 e na TELA-235; confirmar |
| 2. Ícones duplicados | não feito | `icone/copy` 71:2684 e 72:13069 (2 instâncias); `icone/download` 71:2689 e 72:13082 |
| 3. FaixaAviso, Paginacao, Alternador e Esqueleto a 328 px | não feito no componente | as instâncias das telas 360 foram ajustadas uma a uma |
| 4. Hover de AreaTexto, Combobox e SeletorPessoa | feito | 103:58408, 103:58414, 103:58421 |
| 5. Variáveis do kanban | parcial | `kanban/coluna` e `kanban/coluna-larga` criadas, ainda não ligadas aos quadros 44:11010, 44:11968, 44:12898, 46:7000 |
| 6. TELA-239 sem item atual | não feito | instância 88:18122 ainda com `atual=atendimento` |
| 7. Paginacao da TELA-235 em 360 | provavelmente feito | 86:16745 com 328 px; conferir por captura |
| 8. Link da TELA-002 | não feito | 33:362 e 33:390 |
| 9. Data da TELA-100 | não feito | 3 ocorrências na página 06 |
| 10. SLA P3 | a conferir | não há texto "SLA P3"; conferir os prazos mostrados contra RN-303 |
| 11. Página 07 após mudança do Botao | não conferido | amostra TELA-226 sem quebra; o selo "Desativada" da linha Zabbix encosta na borda da tabela |
| 12. Agente na TELA-251 | não feito | não feito |
| 13. Diálogo do coordenador na página 06 | não feito | não feito |
| 14. Escuro | 014, 015, 018 e 026 existem; 007 e 008 não feitos | 39:4381, 39:5407, 44:5116, 73:17471 |
| Limpeza | a fazer | apagar o texto oculto `_tmp_snapshot` (103:58340) na página 03 |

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
