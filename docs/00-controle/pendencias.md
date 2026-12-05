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
| PEND-010 | Criar contas e acessos: Vercel, Supabase, Figma, Slack de teste, Microsoft 365 de teste | Fases 3 e 5 | Trabalho local e documentação enquanto isso | Fases 3 e 5 conforme o caso |
