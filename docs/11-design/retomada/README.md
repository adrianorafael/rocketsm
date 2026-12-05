# Retomada da etapa 3B-4 (fecho da Fase 3)

Este arquivo deixa a etapa 3B-4 retomável por uma designer nova, sem depender da conversa que a iniciou. As duas designers da etapa (modelo Fable, papel exclusivo de Designer pelo prompt mestre) pararam em 2026-12-05 por limite de uso do modelo, com retomada possível a partir de 2026-12-08 22:00 UTC. Pendência: PEND-020.

Como retomar: a designer lê, nesta ordem, [brief-comum.md](brief-comum.md), [brief-designer.md](brief-designer.md), [brief-etapa-3b.md](brief-etapa-3b.md), a seção "Estado na parada" abaixo e o escopo da sua etapa. Arquivo Figma: `8BWZwPyLpRqwpVbzWirW8K`. Itens marcados "a conferir pela designer" foram feitos por outro papel enquanto o Fable estava indisponível e precisam da revisão dela.

## Estado na parada

A preencher com o inventário somente leitura do Figma feito logo após a parada.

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

Ao terminar: relatório, revisão por outro papel e registro do portão G3 em `00-controle/registro-de-aprovacoes.md`.
