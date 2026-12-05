# 0017. O Teams no MVP usa Workflows com Adaptive Card e confirmação na página do FeedSM

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-022, D-005, `07-integracoes/saida-chat-email-whatsapp-sms.md` |

## Contexto

Os conectores O365 do Teams foram aposentados (fonte citada em `07-integracoes`). Ações dentro do Teams exigem bot registrado no Entra ID de cada cliente.

## Decisão

MVP: mensagem por Workflows com Adaptive Card; o botão abre a página do FeedSM, que exige sessão e confirma a ação com um clique. Fase 2: bot para assumir e aprovar sem sair do Teams. Slack tem botões interativos já no MVP, com verificação de assinatura.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Bot do Teams no MVP | Experiência igual ao Slack | Registro de app por cliente, consentimento de administrador do Microsoft 365 | Atraso no MVP |

## Consequências

- **Melhora:** Teams no MVP sem dependência do administrador do Microsoft 365 do cliente.
- **Custa:** um clique a mais no Teams.
- **Passa a ser obrigatório:** página de confirmação com checagem de permissão.
