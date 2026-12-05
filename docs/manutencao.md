# Manutenção e evolução: FeedSM

É o documento de quem vai **mexer** no sistema: o README diz o que o app é e como subir; este diz onde mudar cada coisa e como não quebrar (R13).

**Versão atual:** `0.2.0` · **Última migração:** `20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso` · **Revisado em:** `2026-12-05`

---

## 1. Mapa: onde mudar cada coisa

Camadas da ADR 0025: `app/` (entrada) chama `lib/casos-de-uso/`, que usa `lib/dominio/` (puro) e `lib/dados/` (o único que fala com o Supabase, por um cliente recebido no `ContextoExecucao`).

| Para mudar… | Mexa em | E atualize também |
| --- | --- | --- |
| Uma regra de negócio | `lib/dominio/<arquivo>.ts` (puro) e o caso de uso em `lib/casos-de-uso/` | Teste unitário, spec, CHANGELOG |
| Uma consulta | `lib/dados/<arquivo>.ts`, exposto por `criarAcessoDados` em `lib/dados/index.ts` | Teste unitário com cliente falso |
| Uma tabela ou política | Nova migração (`npx supabase migration new <verbo>_<objeto>`), RLS ligada no mesmo arquivo da tabela; nunca editar migração já aplicada | `qa/banco/bateria.sql`, `npm run db:ensaio`, `npm run db:tipos` |
| Uma variável de ambiente | `lib/env.ts`, `.env.example`, painel da Vercel nos três ambientes | README, `tests/unit/env.test.ts` (CT-001 confere as chaves) |
| Um código de erro | `lib/dominio/erros.ts` (código e status HTTP da SD-011) | CT-012 |
| Um campo de log | Lista fechada em `lib/observabilidade/log.ts` (SD-080) | CT-010, revisão de dado pessoal (SD-082) |
| Um cabeçalho de segurança | `next.config.ts` (fixos) ou `lib/seguranca/csp.ts` (CSP com nonce) | CT-026, CT-027 |
| A página de manutenção | `app/(publico)/manutencao/page.tsx`; liberações em `lib/seguranca/manutencao.ts` | CT-022 a CT-024 |
| Uma rota | Pasta em `app/`, nome em `ROTAS` de `lib/rotas.ts`, 301 da antiga em `next.config.ts` | CT-030 |
| O seed | `scripts/seed.ts` (hoje esqueleto, ADR 0019) | CT-B12 |

## 2. Rotina

| Tarefa | Frequência | Como | Responsável |
| --- | --- | --- | --- |
| Atualizar dependências | Quando o Dependabot abrir | Ler o CHANGELOG do pacote, `npm ci`, a CI inteira, preview | a definir |
| Ensaio do banco | Toda mudança de migração | `npm run db:ensaio` (também na CI) | desenvolvedor |
| Ligar a manutenção | Antes de migração com risco | `FEEDSM_MANUTENCAO=true` no painel e novo deploy; `/api/saude` continua no ar | operador |
| Backup e restauração | Ver docs/10-system-design/observabilidade-e-operacao.md | a definir quando houver projeto | operador |

## 3. Como diagnosticar

| Sintoma | Onde olhar primeiro | Causa mais comum |
| --- | --- | --- |
| Build para no `prebuild` | Mensagem de `lib/env.ts` com o nome da variável | Variável ausente num ambiente, ou `POSTGRES_URL` na porta 5432 em Preview ou Production |
| `/api/saude` em 503 | Log `saude.falhou` pelo `id_correlacao` do cabeçalho `x-feedsm-correlacao` | Banco fora, lento além de 250 ms, ou `public.saude()` sem grant |
| Script bloqueado no navegador | Relatório da CSP (Report-Only nesta versão) | Página estática sem o nonce: o layout usa `connection()` para forçar renderização dinâmica |
| Commit recusado | Mensagem do hook | Hook de `commit-msg` recusa atribuição de IA; `pre-commit` roda os scanners |

## 4. Decisões que limitam a evolução

- [ADR 0025](00-controle/registro-de-decisoes/0025-camadas-e-acesso-a-dados.md): camadas e acesso a dados.
- [ADR 0019](00-controle/registro-de-decisoes/0019-primeiro-admin-por-seed.md): primeiro administrador por convite, nunca senha em variável.
- [ADR 0008](00-controle/registro-de-decisoes/0008-integracoes-por-papel-postgres-dedicado.md): papel `feedsm_integracao` sob RLS.
- Specs [0001](../specs/0001-fundacao.md) e [0002](../specs/0002-banco-e-rls.md).

## 5. Dívida técnica registrada

| Item | Por que existe | Risco de deixar | Plano |
| --- | --- | --- | --- |
| Limite de taxa de `/api/saude` (CTRL-009) | Depende de `lib/dados/limite.ts` e do pool de `POSTGRES_URL` | Médio: rota anônima | Spec de autenticação |
| CSP em Report-Only | Não há telas para provar a política aplicada | Baixo enquanto não houver tela | Spec da primeira tela |
| Seed é esqueleto | Convite do administrador vem com a autenticação | Baixo: sai com código 2 | Spec de autenticação |
| `typescript` 6 e `eslint` 9 | Faixas de peer de `eslint-config-next` e plugins | Baixo | Quando os plugins aceitarem as versões novas (Dependabot) |
| Migrações nunca aplicadas num Supabase real | Não há projeto | Médio | CT-B08 a CT-B11 na primeira instalação |
