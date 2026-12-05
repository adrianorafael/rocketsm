# 0001. O FeedSM é desenvolvido no nível de segurança N3, com o squad completo

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Orquestradora, com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-001, D-008, R-004, skill R7 e R19 |

## Contexto

A skill de desenvolvimento define quatro níveis de segurança. O nível define o tamanho do squad, os controles obrigatórios e se há revisão humana no portão de release. Um ITSM guarda dados pessoais de terceiros (nome, e-mail, telefone, cargo, gestor, pedidos de RH e de acesso) e dados de infraestrutura (servidores, vulnerabilidades, janelas de manutenção). Não há pagamento.

## Decisão

O FeedSM é N3. Valem todos os controles de N2 mais: criptografia de campos sensíveis em repouso, política de retenção e exclusão, exportação de dados do titular, ensaio trimestral de restauração de backup, registro de acesso a dado pessoal, revisão humana de todo código de autenticação e de dado sensível, auditoria completa do `security-audit` antes do primeiro release e a cada mudança de autenticação, dado sensível ou webhook.

Mapeamento do squad do prompt mestre para os papéis da skill:

| Papel no prompt mestre | Papel na skill | Modelo |
| --- | --- | --- |
| Orquestradora / Product Owner | Líder técnico (sessão principal) | Opus |
| Analista de negócio e ITIL | Apoio do arquiteto na Fase 2 da skill (spec) | Opus |
| Arquiteta de software | `arquiteto` | Opus |
| Designer | `designer-ux` | Fable |
| Dev Front-end | `desenvolvedor` (interface) | Opus |
| Dev Back-end e Dados | `desenvolvedor` (dados e servidor) | Opus |
| QA | `qa` | Opus |
| Segurança | `seguranca` | Opus |
| Revisora de código | `revisor-de-codigo` | Opus |
| Documentadora e Release | `documentador` e `release` | Opus |
| Revisor humano | Exigido pelo N3 | Product Owner |

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| N2 | Squad menor, menos custo | Ignora dados de terceiros e pedidos de RH | A skill classifica dado de terceiro como N3 |
| N4 | Controles máximos | Não há pagamento | Exagero sem ganho |

## Consequências

- **Melhora:** controles proporcionais ao dado guardado; independência entre quem escreve e quem verifica.
- **Custa:** mais contextos de agente por funcionalidade; revisão humana em cada release que toca autenticação ou dado sensível.
- **Passa a ser obrigatório:** nome do revisor humano em cada spec que toca autenticação ou dado sensível; risco R-004 registrado.
