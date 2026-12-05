# 0006. Notas públicas e privadas ficam em tabelas separadas e toda saída externa passa por um serializador único

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad (arquiteta e segurança), com autorização do Product Owner para seguir (G1) |
| **Relacionada a** | P-004, R-001, `03-regras-de-negocio/notas-publicas-e-privadas.md`, `07-integracoes/saida-chat-email-whatsapp-sms.md`, `09-seguranca/controles-e-lgpd.md` |

## Contexto

Uma nota privada que chega ao solicitante destrói a confiança no produto. O risco não está só na tela: está em e-mail, Slack, Teams, webhook, exportação, busca, feed e API.

## Decisão

Duas tabelas, `notas_publicas` e `notas_privadas`, com políticas RLS distintas: o solicitante e o beneficiário não têm nenhuma política de leitura em `notas_privadas`. Toda mensagem que sai do sistema (e-mail, Slack, Teams, webhook de saída, exportação para o titular) é montada por um único módulo de serialização que só conhece `notas_publicas`; nem canal de grupo de agentes recebe texto de nota privada, só o aviso de que há nota nova com link. A busca usa índices separados por tabela e a do solicitante não consulta `notas_privadas`. Integração só lê nota privada com o escopo `notas_privadas:ler`.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Uma tabela com coluna `visibilidade` | Menos tabelas | Um `where` esquecido ou uma política frouxa mistura as duas | Erro de um caractere vira vazamento |
| Separação só na interface | Rápido | Qualquer outro caminho vaza | Contraria o prompt mestre |

## Consequências

- **Melhora:** a pior falha possível de política afeta uma tabela que o solicitante nunca alcança.
- **Custa:** a linha do tempo do registro junta duas fontes; conversão de privada em pública não existe (cria nova nota).
- **Passa a ser obrigatório:** testes de isolamento por canal (e-mail, Slack, Teams, webhook, exportação, busca, feed, API, Realtime) em toda release.
