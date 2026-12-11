# Registro de aprovações

Cada portão do planejamento e do desenvolvimento é registrado aqui com data, o que foi aprovado e por quem. Nenhum agente registra aprovação em nome do Product Owner: quando o Product Owner autoriza seguir sem parar, o portão fica marcado como **autorizado a seguir, revisão pendente** e entra na [lista de pendências](pendencias.md) para revisão no fim.

| Portão | Fase | Data | Situação | Quem | Observações |
| --- | --- | --- | --- | --- | --- |
| G0 | Perguntas de abertura | 2026-12-05 | Respondido | Product Owner | Respostas registradas como D-001 a D-011 em [lacunas-e-premissas.md](lacunas-e-premissas.md) |
| G1 | Fase 1, planejamento em Markdown | 2026-12-05 | Autorizado a seguir, revisão pendente | Product Owner | Instrução de 2026-12-05: "Trabalhe sem parar e tome as melhores decisões. O que precisar crie uma lista de pendências para o final do desenvolvimento." |
| G2 | Fase 2, system design | 2026-12-05 | Autorizado a seguir, revisão pendente | Product Owner (instrução de G1); revisão independente de segurança encerrada pela revisora | Revisão em `09-seguranca/revisao-independente-fases-1-e-2.md`: REV-001 a REV-031, três rodadas de correção, nenhum ALTO ou MÉDIO aberto, 435 testes de banco. BAIXOS REV-028 (sobra), REV-030 e REV-031 em correção. Antes do primeiro release: T6, T10 e T11 em Supabase real, `security-audit` completa e SkillSpector (PEND-019) |
| G3 | Fase 3, marca, design system e telas | Revisora de UX, acessibilidade e consistência (squad); revisor humano pendente | Aprovado com ressalvas pela squad; revisão humana pendente | 2026-12-10 | Parecer em [11-design/revisao-g3.md](../11-design/revisao-g3.md): 0 bloqueantes, 1 alta, 7 médias, 8 baixas. Data do REQ0001024 decidida em 30/11/2026. Designer no Opus por P-053. Ressalvas corrigidas na etapa 3B-5 (alta e as sete médias; baixas 12, 15 e 16 em PEND-042, PEND-043 e Fase 4; P-063 a P-066). Fase 4 autorizada |
| G4 | Fase 4, protótipo HTML | | Aguardando | | |
| G5 | Fase 5, specs, push e produção | | Em andamento | | Portões de spec, push e produção da skill continuam valendo para cada funcionalidade. Specs 0001 (fundação), 0002 (banco e RLS), 0003 (autenticação e autorização no servidor), 0004 (núcleo de registros no servidor), 0005 (SLA, filas de saída e jobs), 0006 (API REST e webhooks de entrada), 0007 (catálogo, carrinho, requisições e aprovações no servidor) 0008 (LGPD: retenção, anonimização e direitos do titular no servidor) 0009 (problemas, mudanças e calendário de mudanças no servidor) 0010 (base de conhecimento no servidor) 0011 (pessoas, grupos, papéis e sessões no servidor) e 0012 (contas no Auth, repasse e importação no servidor): autorizado a seguir, revisão pendente (G1, P-050). Versão 0.11.0. Nenhum deploy feito |

## Autorizações avulsas

| Data | Autorização | Escopo |
| --- | --- | --- |
| 2026-12-05 | Gravar no GitHub mesmo com o repositório ainda público; o renome para `feedsm` será feito depois pelo Product Owner | Push da documentação no ramo de trabalho. Registrado como conflito com a R2 no ADR 0002 e como pendência PEND-001 |
