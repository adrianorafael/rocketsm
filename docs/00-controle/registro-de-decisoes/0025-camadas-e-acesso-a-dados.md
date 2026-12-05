# 0025. O código segue camadas UI, ações, domínio e dados, e todo acesso ao banco passa pela camada de dados com o cliente do usuário

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | D-024, D-025, RN-550, RNF-101, ADR 0006, ADR 0007, ADR 0008, skill R5, R7 e R20, `10-system-design/visao-de-arquitetura.md` (SD-004 a SD-007), `10-system-design/estrutura-do-repositorio.md` (SD-050, SD-051) |

## Contexto

A skill manda organizar o código na direção tela, ação, (serviço puro ou acesso a dados), com `lib/db.ts` como único lugar que consulta o banco, sempre pelo cliente com o token do usuário, e a secret key só em seed e manutenção. O FeedSM tem cinco portas de entrada para as mesmas operações de negócio (interface, API REST, webhooks, e-mail de entrada e Slack), e a RN-550 exige que todas passem pelo mesmo serviço de registros. As integrações não têm usuário do Supabase Auth (ADR 0008), e os jobs de SLA e de despacho agem em nome do sistema. Sem uma regra única, cada porta tenderia a escolher o próprio cliente do banco, e a secret key acabaria numa rota "para funcionar" (R-001).

## Decisão

1. Camadas: interface (`app/`, `components/`), entrada (Server Actions e Route Handlers), casos de uso (`lib/casos-de-uso/`), domínio puro (`lib/dominio/`) e acesso a dados (`lib/dados/`, `lib/supabase/`). A dependência aponta só para baixo; `lib/dominio` não importa `next/*`, `@supabase/*`, `lib/dados` nem `lib/casos-de-uso` (SD-005), verificado por lint na CI.
2. Os casos de uso concentram a orquestração. Server Actions, Route Handlers e jobs são adaptadores finos: autenticam o chamador, validam com Zod, montam o `ContextoExecucao` (ator, acesso a dados já ligado ao cliente certo, `id_correlacao`, relógio) e chamam o caso de uso. O acesso a dados entregue no contexto é a implementação concreta única de `lib/dados`, parametrizada pelo cliente; não existe interface por tabela nem implementação trocável, que é a alternativa rejeitada abaixo.
3. Todo acesso ao banco passa por `lib/dados`. O cliente padrão é o do usuário (publishable key e cookies; RLS como a pessoa). As únicas exceções, enumeradas:
   - rotas de integração (`/api/v1/*`, webhooks e e-mail de entrada) usam o papel `feedsm_integracao` sob RLS (ADR 0008), nunca a secret key;
   - jobs, seed e anonimização de conta usam o cliente administrativo, isolado em `lib/supabase/admin.ts`, que a regra de importação só libera para `lib/casos-de-uso/jobs/` e `scripts/`;
   - a conexão `POSTGRES_URL` no pooler serve só a dois usos: o contador de limite de taxa em `eventos_limite` (`lib/dados/limite.ts`) e, dentro de funções agendadas, a reserva de lotes com `for update skip locked` (`lib/dados/filas.ts`, filas-jobs-e-sla.md SD-109). O contador pode ser chamado por qualquer rota; a reserva de lotes, nunca fora de uma função agendada ou do `after()` do despacho (filas-jobs-e-sla.md SD-102).
4. Desvios de nome em relação à skill: `lib/db.ts` vira `lib/dados/<modulo>.ts`; `lib/servicos/` vira `lib/dominio/`; a orquestração sai da Server Action para `lib/casos-de-uso/`; `e2e/` vira `tests/e2e/`. As fábricas mantêm os nomes da skill (`criarClienteServidor`, `criarClienteNavegador`, `criarClienteAdmin`).
5. Esta decisão prevalece sobre os textos que citavam a secret key ou a conexão `POSTGRES_URL` para a entrada de integrações (`08-processos/provisionamento-por-empresa.md` §6 e `05-dados/politicas-rls.md` §8).

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Layout literal da skill, com a Server Action orquestrando | Zero desvio | Orquestração copiada em cinco portas; divergência de regra entre interface e API | Contraria RN-550 |
| Casos de uso com repositórios injetados por interface (portas e adaptadores completos) | Testável sem banco em todas as camadas | Uma abstração a mais por tabela; a skill desaconselha fábrica genérica de repositórios | Abstração prematura; o domínio puro já cobre o que precisa de teste unitário |
| Cliente administrativo nas rotas de integração e nos jobs, com filtros no código | Simples | Um filtro esquecido vaza nota privada | ADR 0008 e R-001 |
| Chamar a Data API direto dos Client Components | Menos código no servidor | Regra de negócio no navegador; a RLS vira a única barreira | Skill R7: permissão no servidor e no banco, as duas |

## Consequências

- **Melhora:** uma operação de negócio tem um único código para todas as portas; a secret key fica em poucos arquivos fáceis de revisar; o domínio é testável sem banco (RNF-102).
- **Custa:** uma pasta a mais (`lib/casos-de-uso`) e o `ContextoExecucao` em toda chamada; desvio de nomes da skill a explicar no `AGENTS.md`.
- **Passa a ser obrigatório:** regra de importações restritas na CI; teste que procura `criarClienteAdmin` fora de `lib/supabase/admin.ts`, `lib/casos-de-uso/jobs/` e `scripts/`; toda Server Action e Route Handler começa por autenticação e validação Zod antes de chamar o caso de uso.
