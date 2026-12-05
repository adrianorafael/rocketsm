# Spec: Banco versionado e RLS

| | |
| --- | --- |
| **Spec** | `0002-banco-e-rls` |
| **Status** | autorizado a seguir, revisão pendente, pela instrução do Product Owner registrada no G1 (P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-05 |
| **Versão alvo** | 0.1.0 |
| **Stack** | Supabase (Postgres 16 nos testes locais), Supabase CLI 3.5.0 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O banco do FeedSM passa a nascer de migrações versionadas do Supabase CLI, com a mesma bateria de RLS que provou o rascunho da Fase 2 rodando sobre elas, localmente e na CI.

## 2. Fora de escopo

- Mudança de esquema ou de política: as migrações reproduzem o rascunho, sem corrigir nem acrescentar nada.
- Seed funcional (convite do primeiro administrador, usuários de teste do QA): só o esqueleto (ADR 0019); o convite vem com a spec de autenticação.
- Aplicar as migrações num projeto Supabase hospedado: não há projeto ainda.
- Testes de integração em `tests/integration` e `tests/rls` contra o Supabase real (T6, T10, T11 de PEND-019).

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-B01 | O esquema está em `supabase/migrations/<AAAAMMDDHHMMSS>_<verbo>_<objeto>.sql`, com prefixos únicos e crescentes, aplicáveis em ordem de nome (SD-052, RNF-105). |
| RF-B02 | Nenhuma migração apaga ou renomeia objeto (R10); toda tabela criada em `public` liga a RLS no mesmo arquivo (CTRL-001, piso P13). |
| RF-B03 | `supabase/migrations/` é a fonte canônica; `esquema-sql-inicial.sql` e `politicas-rls.md` trazem nota no topo e ficam como referência histórica. |
| RF-B04 | `qa/banco/rodar.sh` aplica as migrações duas vezes (idempotência) e roda a bateria e os ataques, saindo 0 só sem falha (RNF-103). O modo `--docs` mantém o ensaio da referência histórica. |
| RF-B05 | A CI roda `qa/banco/rodar.sh` num Postgres 16 do runner, sem segredo. |
| RF-B06 | `npm run db:tipos` gera `types/banco.ts` a partir do banco local. |
| RF-B07 | `npm run db:seed` existe como esqueleto: valida `ADMIN_EMAIL` e as flags, recusa `--com-exemplos` em Production e sai 2 ("não implementado") sem tocar no banco. |

## 4. Requisitos não funcionais

- Ensaio local completo em menos de um minuto numa máquina comum (medido: cerca de 6 s em 2026-12-05).
- Nenhuma URL, chave ou senha real em migração, seed ou teste (R1).

## 5. Modelo de dados

Treze migrações, cortadas por seção do rascunho, sem reordenar nenhuma instrução:

| Migração | Conteúdo |
| --- | --- |
| `20261205120000_cria_extensoes_e_esquemas` | extensões, esquemas e funções utilitárias sem tabela |
| `20261205120100_cria_tabelas_de_configuracao` | instalação, lote de demonstração, pessoas, papéis, grupos, domínios, SLA, portais, catálogo, carrinho, origens de integração |
| `20261205120200_cria_registros_e_relogios_de_sla` | `tarefas` e extensões por tipo, aprovações, notas, anexos, relógios de SLA |
| `20261205120300_cria_kanban_feed_notificacoes_e_integracoes` | kanban, feed, notificações, integrações, base de conhecimento, LGPD |
| `20261205120400_cria_auditoria_e_limite_de_taxa` | auditoria imutável particionada, contador de limite de taxa |
| `20261205120500_cria_funcoes_de_rls_e_gancho_de_token` | funções auxiliares de RLS, Custom Access Token Hook |
| `20261205120600_fecha_privilegios` | papel `feedsm_integracao` e privilégios fechados por padrão |
| `20261205120700_carrega_dados_de_referencia` | dados de referência idempotentes (P-025) |
| `20261205120800_cria_rpcs_da_aplicacao` | RPCs, inclusive `public.saude()` |
| `20261205120900_cria_politicas_rls` | blocos 1 a 18 de `politicas-rls.md`: grants explícitos e políticas de `public` |
| `20261205121000_cria_politicas_do_papel_de_integracao` | bloco 19 (`feedsm_integracao`, ADR 0008) |
| `20261205121100_cria_politicas_do_realtime` | bloco 20: broadcast privado (ADR 0015) |
| `20261205121200_cria_buckets_e_politicas_do_storage` | blocos 21 a 23: buckets `anexos` e `marca` e políticas de `storage.objects` |

Cada arquivo tem cabeçalho com a origem, a nota de fonte canônica, a justificativa R10 (criação inicial) e a idempotência. Desvios do modelo da skill, com ADR proposta no relatório da fase:

- **Corte por seção do rascunho**, não por tabela com políticas no mesmo arquivo: preserva a ordem que já passou nas quatro rodadas de revisão. Entre a migração da tabela e a das políticas, a tabela fica com RLS ligada e sem política, ou seja, fechada (falha segura), e as treze migrações vão juntas na versão 0.1.0.
- **`supabase/config.jsonc`**, não `config.toml`: é o que o `supabase init` do CLI 3.5.0 gera (conferido em 2026-12-05). Mudanças sobre o gerado: `project_id`, cadastro aberto desligado, senha mínima de 12, e os e-mails de exemplo dos comentários trocados por `admin@example.com`.

## 6. Telas e rotas

Nenhuma.

## 7. Regras de negócio

- Migração nova sempre por `npx supabase migration new <verbo>_<objeto>`; nunca editar uma já aplicada num banco hospedado.
- Reaplicar todas as migrações num banco já migrado não falha (é o que o ensaio prova ao aplicar duas vezes).

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | A do esquema já revisado (REV-001 a REV-031); nada novo |
| **Autorização** | RLS em toda tabela de `public`, as mesmas políticas, 620 verificações (479 da bateria, 141 dos ataques) |
| **Segredos** | Nenhum. As "provas" e "segredos" da bateria são fictícios; `.secretscanignore` justifica cada caminho ignorado |
| **Dumps** | `*.sql` ignorado pelo git, com exceção só para migrações, seed, `qa/banco` e `docs/05-dados` |
| **Ameaças** | AM-006 (escalada por RLS) e AM-030 (repúdio: auditoria imutável), cobertas pela bateria |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

Nenhum campo novo; os do rascunho seguem com finalidade e retenção em `docs/05-dados`.

## 9. Critérios de aceite

```
RF-B04
  DADO um Postgres 16 local com unaccent
  QUANDO roda qa/banco/rodar.sh
  ENTÃO imprime "migrações: 13", aplica tudo duas vezes sem erro de SQL
    e termina com TOTAL=620 PASSOU=620 FALHOU=0, código 0

RF-B03
  DADO o banco montado pelas migrações e o montado pelos documentos
  QUANDO se compara o pg_dump --schema-only dos dois
  ENTÃO os arquivos são idênticos
```

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde | Estado |
| --- | --- | --- | --- | --- |
| CT-B01 | RF-B01 | Unitário | `tests/unit/migracoes.test.ts` | passa |
| CT-B02 | RF-B02 (R10) | Unitário | `tests/unit/migracoes.test.ts` | passa |
| CT-B03 | RF-B02 (RLS na mesma migração) | Unitário | `tests/unit/migracoes.test.ts` | passa |
| CT-B04 | RF-B04: 620/620, código 0 | Ensaio de banco | `qa/banco/rodar.sh` | passa |
| CT-B05 | RF-B04: `--docs --sem-ataques`, 479/479 | Ensaio de banco | `qa/banco/rodar.sh --docs` | passa |
| CT-B06 | RF-B03: `pg_dump --schema-only` idêntico | Equivalência | manual, 2026-12-05 | passa |
| CT-B07 | RF-B05: job `banco` verde no GitHub | CI | `.github/workflows/ci.yml` | a verificar |
| CT-B08 | RF-B01 no Supabase real: `supabase db reset` local aplica as treze | Integração (QA) | Docker | a verificar |
| CT-B09 | RF-B06: `npm run db:tipos` gera `types/banco.ts` e o `tsc` passa | Integração | Docker ou projeto | a verificar |
| CT-B10 | RF-B01: `npm run db:migrate:conferir` num projeto de Development | Integração (QA) | projeto Supabase | a verificar |
| CT-B11 | RF-B04 no Supabase real: papéis, extensões e Storage de verdade em vez dos stubs | Integração, RLS (QA) | projeto Supabase | a verificar |
| CT-B12 | RF-B07 | Unitário | `tests/unit/seed.test.ts` | passa |

## 11. Impacto na documentação e no release

- [x] CHANGELOG: seção Migrações com as treze
- [x] Notas de fonte canônica em `docs/05-dados`; `qa/banco/README.md` com o modo de migrações
- [x] `docs/manutencao.md`: última migração no topo
- [ ] Matriz de rastreabilidade (docs/00-controle): texto proposto no relatório da fase, sem edição

## 12. Evidências

| Afirmação | Fonte | Verificado |
| --- | --- | --- |
| `supabase init` gera `supabase/config.jsonc` | `supabase@3.5.0`, execução numa pasta temporária | 2026-12-05 |
| `supabase gen types typescript` usa o banco local por padrão; `--remote` para o hospedado | `supabase@3.5.0`, `--help` | 2026-12-05 |
| `supabase db push --remote` e `--dry-run` | `supabase@3.5.0`, `--help` | 2026-12-05 |
| Esquema das migrações igual ao dos documentos | `pg_dump --schema-only`, 16111 linhas, sem diferença | 2026-12-05 |
| Como o Supabase hospedado aplica cada migração (transação, papéis já existentes, extensões) | não conferido sem projeto | a verificar |

## 13. Questões em aberto

1. Aceitar o corte por seção, com as políticas em migrações à parte (ADR proposta)?
2. Aceitar `config.jsonc` no lugar de `config.toml` (ADR proposta)?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1) |
| **Alterações pedidas** | nenhuma até aqui |
