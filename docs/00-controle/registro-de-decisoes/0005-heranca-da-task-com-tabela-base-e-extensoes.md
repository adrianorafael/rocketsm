# 0005. A hierarquia de registros usa uma tabela base `tarefas` e uma tabela de extensão 1:1 por tipo

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-003, `05-dados/modelo-de-dados.md`, `05-dados/esquema-sql-inicial.sql` |

## Contexto

Fila, kanban, SLA, busca, auditoria, vínculos e feed precisam tratar REQ, RITM, SCTASK, INC, ITASK, PRB, PTASK, CHG e CTASK como uma coisa só, mas cada tipo tem campos próprios (beneficiário e variáveis no RITM, janela e risco na CHG, causa e solução de contorno no PRB).

## Decisão

Tabela base `tarefas` com número, tipo, estado, prioridade, grupo, responsável, pai (`pai_id`), datas e campos comuns. Tabelas de extensão (`requisicoes`, `itens_requisicao`, `tarefas_catalogo`, `incidentes`, `problemas`, `mudancas`, `tarefas_mudanca`) com a mesma chave primária e chave estrangeira composta `(id, tipo)`. ITASK e PTASK não têm campos próprios no MVP e vivem só na base. Um gatilho de restrição adiado garante que nenhum tipo com extensão chegue ao commit sem ela; outro garante a hierarquia (RITM sob REQ, SCTASK sob RITM, ITASK sob INC, PTASK sob PRB, CTASK sob CHG).

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Tabela única com colunas de todos os tipos | Consultas simples | Dezenas de colunas nulas, constraints condicionais difíceis | Esquema frágil e RLS confusa |
| Tabelas independentes por tipo | Isolamento total | Fila, kanban e SLA viram UNION de nove tabelas; vínculos sem chave estrangeira | Contraria o modelo de tarefa base do prompt mestre |

## Consequências

- **Melhora:** uma fila, um kanban, um relógio de SLA e uma política RLS base para todos os tipos.
- **Custa:** leitura do detalhe exige junção com a extensão; inserção em duas tabelas na mesma transação.
- **Passa a ser obrigatório:** criação de registro só por função de domínio que grava base e extensão juntas; teste do gatilho de extensão.
