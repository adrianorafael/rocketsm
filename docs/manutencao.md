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
| Quem pode abrir uma página ou ação | `exigirSessao`, `exigirPapel` ou `exigirAdministracao` de `lib/sessao.ts` no início; a regra em `decidirAcesso` (`lib/dominio/autenticacao.ts`) | `tests/unit/autorizacao.test.ts`, spec 0003 |
| A prova de que a senha foi trocada | `privado.senhas_conhecidas` e `public.concluir_definicao_de_senha()` (migração `20261205140000`); nunca guardar o hash, só o resumo | AUT31 a AUT42, `npm run db:ensaio:regressao` |
| Papel, lote ou exigência de MFA da sessão | `public.minha_autorizacao()` (nova migração) e `lib/dados/autenticacao.ts`; nunca o claim do JWT | `qa/banco/autenticacao.sql`, CT-A01 a CT-A05 |
| Uma ação de autenticação | `app/_acoes/autenticacao.ts` (porta) e `lib/casos-de-uso/autenticacao/` | `tests/unit/autenticacao-acoes.test.ts` |
| Uma transição de estado | `TRANSICOES` em `lib/dominio/registros/maquina.ts` e a semente de `public.transicoes_estado` em nova migração (as duas iguais) | `tests/unit/registros-paridade.test.ts`, `qa/banco/registros.sql`, spec 0004 |
| Uma ação de registro | `app/_acoes/registros.ts`, `lib/casos-de-uso/registros/`, regra em `lib/dominio/registros/regras.ts`, RPC em nova migração | `tests/unit/registros-casos-de-uso.test.ts`, `npm run test:cobertura` |
| O que sai de um registro para a tela | `serializarRegistro` em `lib/dominio/registros/serializador.ts` (allowlist; nota privada só com `podeLerInterno`) | `tests/unit/registros-serializador.test.ts` |
| Uma mensagem de login ou senha | `MENSAGENS` em `lib/dominio/autenticacao.ts` (pt-BR, sem revelar se o e-mail existe) | CT-A14, CT-A17 |
| Um limite de taxa | `LIMITES` em `lib/dominio/autenticacao.ts` (CTRL-009); contador em `lib/dados/limite.ts` | `tests/unit/limite.test.ts` |
| A renovação da sessão | `lib/supabase/proxy.ts`, chamado por `proxy.ts` | CT-A30 |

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
| Pessoa presa em `/entrar` com sessão válida | `minha_autorizacao()` sem linha (sem perfil) ou `ativo = false` | Perfil não criado, ou conta desativada |
| Login sempre "Não foi possível entrar agora." | Log `autenticacao.limite_indisponivel` | `POSTGRES_URL` errada ou pooler fora: o limitador falha fechado |
| `/api/saude` em 429 | Log `saude.limitada` | Monitor com intervalo curto demais, ou vários monitores atrás do mesmo IP |
| Commit recusado | Mensagem do hook | Hook de `commit-msg` recusa atribuição de IA; `pre-commit` roda os scanners |

## 4. Decisões que limitam a evolução

- [ADR 0025](00-controle/registro-de-decisoes/0025-camadas-e-acesso-a-dados.md): camadas e acesso a dados.
- [ADR 0019](00-controle/registro-de-decisoes/0019-primeiro-admin-por-seed.md): primeiro administrador por convite, nunca senha em variável.
- [ADR 0008](00-controle/registro-de-decisoes/0008-integracoes-por-papel-postgres-dedicado.md): papel `feedsm_integracao` sob RLS.
- Specs [0001](../specs/0001-fundacao.md), [0002](../specs/0002-banco-e-rls.md), [0003](../specs/0003-autenticacao-e-autorizacao.md) e [0004](../specs/0004-nucleo-de-registros.md).

## 5. Dívida técnica registrada

| Item | Por que existe | Risco de deixar | Plano |
| --- | --- | --- | --- |
| CSP em Report-Only | Não há telas para provar a política aplicada | Baixo enquanto não houver tela | Spec da primeira tela |
| Seed é esqueleto | Convite do administrador e marca `troca_de_senha_pendente` ficaram fora da spec 0003 | Baixo: sai com código 2 | Spec do seed e do convite |
| Job `limpeza_limites` (SD-137) não existe | Jobs agendados vêm com a spec de filas | Baixo: `eventos_limite` cresce sem limpeza; o índice por chave e data mantém a contagem rápida | Spec de filas e jobs |
| Sem `/api/autenticacao/confirmar` | A troca do link de recuperação e do convite por sessão vem com a primeira tela de senha | Médio: o link do e-mail ainda não abre sessão | Spec das telas de autenticação |
| `typescript` 6 e `eslint` 9 | Faixas de peer de `eslint-config-next` e plugins | Baixo | Quando os plugins aceitarem as versões novas (Dependabot) |
| Migrações nunca aplicadas num Supabase real | Não há projeto | Médio | CT-B08 a CT-B11 na primeira instalação |
