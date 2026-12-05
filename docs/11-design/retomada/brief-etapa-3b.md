# Contexto da etapa 3B-3 (leia além do brief da designer)

Arquivo Figma: fileKey 8BWZwPyLpRqwpVbzWirW8K (https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K). Já existem:
- 01 Marca, 02 Fundamentos (variáveis cor claro/escuro, espaco, raio, tipo, elevacao), 03 Componentes (39 da 3A + 15 da 3B-2, seção 38:4544).
- 05 Portal do Usuário: TELA-001 a 036 (ver docs/11-design/telas-portal-acesso-e-sistema.md).
- 06 Atendimento: TELA-100 a 114 (ver docs/11-design/telas-atendimento.md).
Leia também docs/11-design/README.md, fundamentos-e-tokens.md, componentes.md, heuristicas-aplicadas.md e heuristicas-atendimento.md, e as premissas P-035 a P-038 em docs/00-controle/lacunas-e-premissas.md.

Convenção de quadro: `TELA-nnn | Nome | rota | largura modo | estado`. Larguras 1280 e 360 sempre, 1536 nas telas de trabalho densas; escuro nas telas principais. Densidade compacta para atendimento e administração (360 em confortável, alvos de 44 px). Tudo ligado a variáveis e estilos de texto; nada de valor solto, salvo os já registrados como sem token. Rotas: use as de docs/10-system-design/estrutura-do-repositorio.md; rota que faltar vira "Nova premissa" no relatório.
Outra designer trabalha em paralelo no mesmo arquivo: respeite estritamente as páginas e arquivos que são seus. Não faça commit.
Sem travessão em nenhum texto, nem no Figma (varra os textos da sua página no fim). Relatório final curto em português: telas com IDs e nós, desvios, premissas novas, verificações feitas.
