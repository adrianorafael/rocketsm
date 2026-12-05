# 0004. No MVP os estados de cada tipo de registro são fixos e só os rótulos são configuráveis

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Orquestradora, com autorização do Product Owner |
| **Relacionada a** | P-002, D-024, glossário seção 2, `04-workflows/workflows-por-tipo.md` |

## Contexto

O prompt mestre diz que pais e tarefas têm workflow próprio de estados e transições, e pede uma ADR sobre workflows fixos ou configuráveis. Workflow configurável exige editor visual, versionamento de definição, migração de registros em andamento e testes de SLA e de RLS para combinações arbitrárias.

## Decisão

No MVP cada tipo tem uma lista fixa de estados e transições, definida em código e em tabela de domínio, com rótulos e motivos de espera editáveis pelo administrador. O que o administrador configura no MVP é o **modelo de tarefas** de cada item de catálogo (quais tarefas, em sequência ou em paralelo, para qual grupo, com condição simples sobre variáveis) e as **aprovações** por item. Workflow configurável (estados e transições criados pelo administrador) fica para a fase 3.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Workflow configurável desde o MVP | Flexibilidade total | Meses de trabalho, superfície de erro grande, SLA imprevisível | Contraria D-024 |
| Estados fixos sem rótulo configurável | Mais simples ainda | Empresas usam vocabulário próprio | O custo do rótulo configurável é baixo |

## Consequências

- **Melhora:** kanban, SLA, relatórios e RLS sobre estados conhecidos; testes determinísticos.
- **Custa:** empresas com processo muito particular precisam esperar a fase 3.
- **Passa a ser obrigatório:** a fase 3 precisa de migração de registros em andamento quando um workflow mudar.
