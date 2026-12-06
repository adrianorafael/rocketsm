# Lista de pendências para o Product Owner

O Product Owner pediu que o squad trabalhe sem parar e deixe aqui tudo o que depende dele. Cada item diz o que é preciso, por quê, e o que o squad assumiu enquanto isso. Itens resolvidos ficam riscados com a data.

| ID | Pendência | Por que importa | O que o squad assumiu | Bloqueia |
| --- | --- | --- | --- | --- |
| PEND-001 | Tornar o repositório privado e renomear para `feedsm` no GitHub (Settings, General) | R2 da skill; a sessão do squad não tem permissão para alterar as configurações do repositório | Push autorizado com o repositório público. Nenhum segredo é versionado (R1) | Primeiro deploy e qualquer dado real |
| PEND-002 | Revisar e aprovar a Fase 1 (planejamento) | Portão G1 | Autorizado a seguir | Nada, revisão posterior |
| PEND-003 | Definir a retenção padrão (L-003) | LGPD e custo | Proposta em `05-dados/retencao-e-lgpd.md` | Go-live |
| PEND-004 | Decidir se usuários externos entram no MVP (L-004) | Papéis e portal | Fase 2 | Nada no MVP |
| PEND-005 | Decidir o modelo comercial: licença, serviço gerenciado ou os dois (L-006) | Acesso do operador às instalações, procedimento de atualização | Os dois modelos documentados | Provisionamento da primeira empresa |
| PEND-006 | Escolher o provedor de e-mail de envio e de recebimento (L-001) | E-mail para ticket no MVP | Comparação em ADR, escolha recomendada pelo squad | Integração de e-mail |
| PEND-007 | Escolher o provedor de antivírus de anexos (L-002) | Upload seguro | Recomendação em ADR | Upload em produção |
| PEND-008 | Informar os domínios da instalação de demonstração e da primeira empresa (L-005) | DNS, e-mail, SSO | Domínios de exemplo nos documentos | Provisionamento |
| PEND-009 | Aceitar formalmente o risco R-004 (revisor humano único) | N3 exige revisão humana | Registrado como risco aceito | Portão de release |
| PEND-010 | Criar contas e acessos: Vercel (Pro no fim do desenvolvimento, D-012), Supabase, Slack de teste, Microsoft 365 de teste. Figma já conectado (plano Pro) | Fase 5 | Trabalho local e documentação enquanto isso | Fase 5 |
| PEND-011 | Validar a tabela de SLA padrão ITIL (RN-303) | Prazos aparecem para clientes | Proposta do squad em `03-regras-de-negocio/prioridade-sla-escalonamento.md` | Seed de referência |
| PEND-012 | Aceitar o Teams no MVP por cartão com confirmação na página do FeedSM, bot na fase 2 (P-022, ADR 0017) | Estreita a resposta 5 | Assumido | Nada no MVP |
| PEND-013 | Aceitar a exportação LGPD sem notas privadas por padrão (P-028) | Direito de acesso do titular | Assumido | Nada no MVP |
| PEND-014 | Aceitar que a auditoria do lote de demonstração não é apagada (P-029, ADR 0010) | Instalação de demonstração guarda a trilha | Assumido | Nada |
| PEND-015 | Aceitar a revisão de ambientes (P-020): Supabase local no desenvolvimento, um projeto Free para demonstração e um para preview | Limite de dois projetos Free por pessoa dona | Assumido | Fase 5 |
| PEND-016 | Criar o repositório privado `feedsm-operacao` para o dump agendado do plano Free e o inventário de instalações | R-003, ADR 0018 | Documentado em `08-processos/` | Piloto em plano Free |
| PEND-017 | Aceitar o bucket `marca` público como exceção à skill (P-030, ADR 0012) | Skill exige Storage privado | Assumido | Nada |
| PEND-018 | Rever rótulos, mensagens e códigos de fechamento com vocabulário real de Service Desk (pesquisa de domínio da R17) | Texto da interface | Marcados como proposta | Specs da Fase 5 |
| PEND-019 | Revisar e aprovar a Fase 2 (system design) e a revisão de segurança; antes do primeiro release, garantir os testes T6, T10 e T11 num projeto Supabase real, a `security-audit` completa e o SkillSpector | Portão G2 e nível de segurança N3 | Autorizado a seguir; revisão independente encerrada sem ALTO nem MÉDIO | Primeiro release |
| PEND-020 | Decidir se espera a cota do modelo da Designer (Fable), que volta em 2026-12-08 22:00 UTC, ou autoriza outro modelo para o papel de Designer | O prompt mestre reserva as decisões visuais à Designer no Fable; a etapa 3B-4 parou no meio | Esperar: a etapa retoma em 2026-12-08 por [11-design/retomada](../11-design/retomada/README.md); enquanto isso seguem o trabalho documental (a conferir pela designer) e a base da Fase 5 sem interface | Portão G3 e revisão de fidelidade da Fase 4 |
| PEND-021 | Limite de taxa de `/api/saude` (CTRL-009) | Proteção contra abuso da rota sem sessão | Fechada em 2026-12-05 pela spec 0003: contador em `eventos_limite`; login 5 em 15 min por e-mail, recuperação 3 por hora por e-mail e 20 por hora por IP, `/api/saude` 300 em 5 min por IP | Nada |
| PEND-022 | Trocar a CSP de `Report-Only` para aplicada (ADR 0027, item 7) | Linha de base de segurança | Report-Only na fundação | Spec da primeira tela |
| PEND-023 | Casos CT-B08 a CT-B11 (migrações, tipos gerados, gancho de token, Storage e Realtime) num projeto Supabase real | Prova da fundação fora da sandbox | CI verde no GitHub desde 2026-12-05 (run 47578010786: lint, tipos, 48 unitários, build, scanners, 620 de banco). Falta só o Supabase real | Primeiro deploy (depende de PEND-010) |
| PEND-024 | Aceitar os riscos residuais da autenticação (ADR 0028): eventos de acesso gravados pela própria pessoa da lista fechada, IP confiável só atrás da Vercel, variação de tempo na recuperação de acesso | Revisor humano exigido no nível N3 | Registrados na spec 0003 | Primeiro release |
| PEND-025 | Aceitar as três funções security definer das ações do solicitante e o motivo de evento por configuração local (ADR 0029) | Revisor humano exigido no nível N3 | Testadas contra abuso em `qa/banco/registros.sql` | Primeiro release |
| PEND-026 | Provar as RPCs de registro pelo PostgREST real (CT-N24) e confirmar Postgres 15 ou mais novo no projeto (`unique nulls not distinct`) | Prova fora da sandbox | Ensaio local verde em PG16 | Primeiro projeto Supabase |
| PEND-027 | Contar o prazo de reabertura do RITM com o calendário de expediente, incluindo feriados (RN-012) | Hoje conta só dias da semana | Dias da semana | Spec do catálogo e carrinho |
| PEND-028 | Cadastrar `CRON_SECRET` (aleatório, 16 caracteres ou mais) nos três ambientes da Vercel antes do deploy da 0.4.0 | Sem ela o build de Production falha no prebuild, de propósito | Exigida por `lib/env.ts` em Production | Primeiro deploy |
| PEND-029 | Limite de taxa na rota pública do tique (`/api/interno/tique`) e fecho automático de execução presa em `em_execucao` | CTRL-009 e dívida registrada em `docs/manutencao.md` | Rota recusa 401 em tempo constante; execução presa fica só registrada | Primeiro release |
| PEND-030 | Conferir no primeiro preview da Vercel: chegada do `ce-id` e do Bearer pelo alvo `path`, ligar o schedule à mão no Preview, `pg_cron` no plano do Supabase, cadência de 15 min no Hobby | Prova fora da sandbox (ADR 0030) | Ensaio local verde | Primeiro deploy |
