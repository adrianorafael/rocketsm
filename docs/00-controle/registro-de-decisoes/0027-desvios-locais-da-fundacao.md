# 0027. Desvios locais da fundação da Fase 5 (bootstrap, migrações, CI)

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G1, P-050) |
| **Relacionada a** | Skill `development-pattern-for-web-apps` (Fase 0, R1, R5, R15), ADR 0025, SD-050, SD-066, SD-068, `specs/0001-fundacao.md`, `specs/0002-banco-e-rls.md`, `specs/0003-autenticacao-e-autorizacao.md` (item 13) |

## Contexto

O bootstrap da Fase 5 seguiu os modelos da skill, mas treze pontos ficaram diferentes do modelo, seja pela versão atual das ferramentas, seja por decisões anteriores do projeto. Esta ADR reúne todos para que nenhum fique implícito.

## Decisão

| # | Desvio | Motivo | Até quando |
| --- | --- | --- | --- |
| 1 | Variável nova `FEEDSM_MANUTENCAO`, que liga a página de manutenção servida pelo `proxy.ts` | A página `/manutencao` (P-035) precisa de um interruptor sem novo deploy de código. A SD-066 passa a listá-la | Permanente |
| 2 | Scanners adaptados: `scan-linguagem` usa escapes no lugar dos caracteres de travessão literais, e `scan-secrets` respeita `.secretscanignore` também nos `.sql` versionados, com o motivo escrito ao lado de cada caminho | O arquivo do scanner não pode conter os caracteres que proíbe; os SQL de teste citam nomes de colunas de segredo sem valor | Permanente |
| 3 | Migrações cortadas por seção do esquema revisado, com as políticas em arquivos separados das tabelas | Preserva a ordem do rascunho que passou por quatro rodadas de revisão. Entre os dois arquivos a tabela fica fechada, porque a RLS é ligada sem política | Migrações novas seguem a skill: tabela e política no mesmo arquivo |
| 4 | `supabase/config.jsonc` no lugar de `config.toml` | É o formato que o `supabase init` do CLI 3 gera | Enquanto o CLI usar esse formato |
| 5 | TypeScript 6.0 e ESLint 9 fixados | São as faixas aceitas pelos plugins de lint do Next | Revisar a cada atualização do Dependabot |
| 6 | Script `typecheck` acrescentado à SD-068. `test:e2e` e `instalacao:conferir` só entram quando houver tela e instalação | Escopo da fundação | Spec da primeira tela e do provisionamento |
| 7 | CSP em modo `Report-Only` | Ainda não há tela para validar a política aplicada | Spec da primeira tela (PEND-022) |
| 8 | `ADMIN_EMAIL` opcional no app, obrigatório só no seed | O app não usa a variável em execução (ADR 0019) | Permanente |
| 9 | Ator `anonimo` no contexto de execução dos casos de uso | `/api/saude` e o portal público rodam sem sessão (extensão da SD-006) | Permanente |
| 10 | Camada de dados em `lib/dados/` e cliente em `lib/supabase/servidor.ts`, no lugar de `lib/db.ts` e `server.ts` | ADR 0025 e nomes em português (SD-052) | Permanente |
| 11 | `AGENTS.md` resumido às regras mais usadas, com referência à skill para as 21 | Evita duplicar a skill | Permanente |
| 12 | Hooks em `.githooks/`, ligados por `git config core.hooksPath .githooks` no próprio repositório | Não altera a configuração global da máquina | Permanente |
| 13 | `scan-doc-sync` adaptado: a regra de "migração destrutiva" (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM`, `RENAME`) olha só o diff de `supabase/migrations/*.sql` (e `migrations/*.sql`), não o diff inteiro. Prova em `tests/unit/scan-doc-sync.test.ts` | A regra da skill acusava `delete from` em testes de banco, no limitador de taxa e em fixtures de QA, falso positivo que travava todo commit da spec 0003 | Permanente; vale propor a correção à skill |

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Reescrever as migrações no formato da skill (tabela e política juntas) | Reabriria a ordem revisada e exigiria nova rodada de revisão de segurança, sem ganho de proteção |
| CSP aplicada desde já | Sem tela não há como provar que a política não quebra a interface |
| Seguir os modelos da skill sem nenhum desvio | Vários deles não batem com as versões atuais das ferramentas |

## Consequências

- **Melhora:** os desvios ficam explícitos e datados, e cada um tem condição de saída.
- **Custa:** quem compara o projeto com a skill precisa ler esta ADR; os itens 3, 6 e 7 voltam a ser revistos nas specs seguintes.
