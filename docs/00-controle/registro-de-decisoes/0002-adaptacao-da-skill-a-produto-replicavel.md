# 0002. A skill de apps pessoais é aplicada ao FeedSM com três adaptações registradas

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Orquestradora, com autorização do Product Owner |
| **Relacionada a** | D-001, D-022, D-025, R-009, PEND-001, skill R2 e R9 |

## Contexto

A skill `development-pattern-for-web-apps` foi escrita para aplicações web pessoais: um repositório, um projeto Vercel, um projeto Supabase. O FeedSM é um produto instalado de forma isolada em várias empresas a partir de um repositório-template. O prompt mestre manda a skill prevalecer em segurança e processo e registrar conflitos em ADR.

## Decisão

A skill vale integralmente, com estas adaptações:

1. **Uma instalação equivale a um "projeto" da skill.** Os três comandos da R9 (`vercel env pull`, `npm run db:migrate`, `npm run db:seed`) valem por instalação. O provisionamento de uma empresa nova é a Fase 0 da skill repetida de forma roteirizada (ver `08-processos/provisionamento-por-empresa.md`).
2. **Migrações e deploy por instalação.** A R10 (expandir, migrar, contrair; migração antes da promoção, com backup, nunca no build) é aplicada em cada instalação, na ordem definida em `08-processos/atualizacao-de-versoes-em-varias-instalacoes.md`. O portão de produção da skill é por instalação, com o alvo nomeado.
3. **Push com repositório público, por exceção.** A R2 exige repositório privado. O Product Owner autorizou em 2026-12-05 gravar no GitHub antes de tornar o repositório privado, porque a sessão do squad não consegue alterar a visibilidade. Enquanto o repositório estiver público, só documentação e código sem segredo são versionados (R1 continua inegociável), e nenhum dado real, nem de demonstração com nomes reais, entra no repositório. A pendência PEND-001 fecha esta exceção.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Esperar o repositório ficar privado para gravar | Cumpre a R2 ao pé da letra | Trabalho fica só no container efêmero e pode ser perdido | O Product Owner preferiu gravar |
| Um repositório por empresa sem template comum | Isolamento máximo | Atualização vira trabalho manual por empresa | Contraria D-022 (replicável) |

## Consequências

- **Melhora:** a skill passa a cobrir o ciclo de vida de várias instalações.
- **Custa:** o portão de produção se repete por instalação.
- **Passa a ser obrigatório:** inventário de instalações; scanner de segredos em todo commit enquanto o repositório estiver público.
