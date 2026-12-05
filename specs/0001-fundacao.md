# Spec: Fundação do aplicativo

| | |
| --- | --- |
| **Spec** | `0001-fundacao` |
| **Status** | autorizado a seguir, revisão pendente, pela instrução do Product Owner registrada no G1 (P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-05 |
| **Versão alvo** | 0.1.0 |
| **Stack** | Next.js 16.5 (App Router) + React 19.3 + Tailwind 4.3 + Supabase, na Vercel |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O operador sobe o FeedSM com ambiente validado, logs rastreáveis, cabeçalhos de segurança, página de manutenção e verificação de saúde, antes de existir qualquer tela de negócio.

## 2. Fora de escopo

- Qualquer tela ou componente visual além da página de manutenção em texto puro (as telas esperam o design, docs/11-design).
- Sessão e autenticação no `proxy.ts` (`getClaims()`, renovação de cookie): vêm com a spec de autenticação (SD-017, SD-054, CTRL-024).
- Limite de taxa de `/api/saude` (CTRL-009): depende de `lib/dados/limite.ts` e de `POSTGRES_URL`; fica pendente, registrado na seção 13.
- `error.tsx`, `not-found.tsx` e `global-error.tsx`: esperam o design.
- Canonicalização de caixa e barra final de URL (CT-UI-023): vem com a primeira rota de negócio.
- `test:e2e` (Playwright) e `instalacao:conferir`: sem tela e sem instalação real ainda.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-F01 | O build e o start recusam subir sem as variáveis obrigatórias, listando cada nome ausente ou inválido, nunca o valor (SD-066, R9). |
| RF-F02 | `.env.example` lista exatamente as chaves que `lib/env.ts` valida, sem valor real. |
| RF-F03 | As regras por ambiente da SD-067 valem: Production exige as variáveis "Sim em P", recusa `FEEDSM_MODO_TESTE` e o antivírus desligado fora de demonstração; Production e Preview só aceitam o pooler (porta 6543). |
| RF-F04 | Todo log sai como uma linha JSON com os campos fixos da SD-080 e só os campos da lista fechada; segredo e dado pessoal não chegam ao log (SD-082, CTRL-031). |
| RF-F05 | Toda requisição tem um id de correlação: o recebido em `x-feedsm-correlacao`, se for UUID, ou um novo; ele volta na resposta e vai em cada log (SD-081). |
| RF-F06 | Erros de domínio têm código estável e status HTTP fixo (SD-011); falha de dependência é distinguível de erro do usuário. |
| RF-F07 | Toda resposta leva os cabeçalhos da linha de base (CTRL-022) e uma CSP com nonce por requisição, sem `unsafe-inline` nem `unsafe-eval`. |
| RF-F08 | Com `FEEDSM_MANUTENCAO=true`, toda página responde 503 com a página de manutenção, `Retry-After` e sem cache; `/api/saude` continua respondendo. |
| RF-F09 | `GET /api/saude` responde só `200 {"estado":"ok"}` ou `503 {"estado":"falha"}`, sem cache, em até 250 ms de espera pelo banco, lendo `public.saude()` pela camada de dados (REV-027, SD-087, RNF-087, ADR 0025). |
| RF-F10 | Toda URL interna sai de `rota()`, por nome, com parâmetros codificados; nome ou parâmetro errado não compila ou lança (SD-065, R15). |
| RF-F11 | As camadas da ADR 0025 são conferidas por lint e teste: `process.env` só em `lib/env.ts`, cliente admin e secret key só em jobs e scripts, `getSession` nunca no servidor. |
| RF-F12 | A CI roda instalação limpa, lint, tipos, testes, build, os quatro scanners, `npm audit` e o ensaio do banco em todo push e pull request, sem segredo. |

## 4. Requisitos não funcionais

- Disponibilidade e monitor externo leem `/api/saude` (RNF-015, RNF-087); a rota não revela qual dependência caiu (REV-027).
- Logs estruturados e correlação (RNF-085, RNF-092); retenção fica com a Vercel (RNF-086).
- Código em camadas e testado (RNF-101, RNF-102); scanners em toda entrega (RNF-108).
- Sem JavaScript próprio na página de manutenção; o Next injeta só o seu runtime, com o nonce.

## 5. Modelo de dados

Nenhuma tabela nova. A rota de saúde chama a função `public.saude()` já criada em `20261205120800_cria_rpcs_da_aplicacao.sql` (spec 0002); só `banco_ok` é lido.

## 6. Telas e rotas

| Rota | O que faz | Onde |
| --- | --- | --- |
| `/manutencao` | Página de texto puro, `noindex`; 503 quando servida pelo proxy | `app/(publico)/manutencao/page.tsx` |
| `GET /api/saude` | Verificação de saúde | `app/api/saude/route.ts` |
| todas | Correlação, nonce de CSP, manutenção | `proxy.ts` |
| redirecionamentos 301 | Rotas antigas da SD-064 | `next.config.ts` |

Sem tela de negócio: os quatro estados não se aplicam. Desenho e revisão de telas (R21) ficam para as specs que as trouxerem.

## 7. Regras de negócio

- Variável vazia conta como ausente.
- `ADMIN_EMAIL` é opcional para o app; só o seed a exige (spec 0002).
- `FEEDSM_ANTIVIRUS=desligado` só com `FEEDSM_PERMITE_DEMO=true`.
- Manutenção libera `/manutencao`, `/api/saude`, `/_next/` e arquivos com extensão; o resto vira 503 com `Retry-After: 600`.

## 7b. Linguagem (R17)

Única frase de interface: a da página de manutenção, para quem abre o sistema e encontra a parada ("O FeedSM está passando por uma manutenção programada. Tente de novo em alguns minutos."). Tom neutro, sem travessão. O resto do vocabulário vem do glossário (docs/00-controle/glossario.md).

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Nova superfície** | `GET /api/saude`, anônima |
| **Autorização** | Nenhuma por desenho (monitor externo); a RPC roda com a chave publishable, sob RLS |
| **Vazamento** | Só `estado`; nem mensagem do banco, nem fila, nem SLA (REV-027). Log de falha sem mensagem do erro, só nome e quadros da pilha (SD-082) |
| **Cabeçalhos** | HSTS, `nosniff`, `frame-ancestors 'none'`/`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` em `next.config.ts`; CSP com nonce em `proxy.ts`, em modo Report-Only nesta versão (seção 13) |
| **Segredos** | Validados por `lib/env.ts` com `server-only`; nenhum valor em mensagem de erro |
| **OWASP Top 10** | A02 Security Misconfiguration: cabeçalhos e CSP (CT-025 a CT-027). A05 Injection: id de correlação recebido só passa se for UUID (CT-008). A09 Logging Failures: lista fechada (CT-010). As outras categorias não têm superfície nesta spec |
| **Ameaças** | AM-010 e AM-024 (CSP com nonce), AM-029 e AM-034 (segredo e dado pessoal em log), AM-017 e AM-021 (abuso da rota anônima: limite pendente, CTRL-009) |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

Nenhum campo pessoal novo. `usuario_id` (UUID) é o único identificador que o log aceita, e só quando houver sessão; e-mail, nome, IP e corpo de requisição são descartados pela lista fechada.

## 9. Critérios de aceite

```
RF-F01
  DADO um ambiente sem NEXT_PUBLIC_SUPABASE_URL
  QUANDO roda npm run build
  ENTÃO o prebuild para com "NEXT_PUBLIC_SUPABASE_URL: não definida" e nenhum valor impresso

RF-F08
  DADO FEEDSM_MANUTENCAO=true
  QUANDO alguém abre /filas
  ENTÃO recebe 503, Retry-After 600, Cache-Control no-store e a página de manutenção,
    e GET /api/saude continua respondendo

RF-F09 (negativo)
  DADO o banco fora do ar ou lento além de 250 ms
  QUANDO o monitor chama GET /api/saude
  ENTÃO recebe 503 {"estado":"falha"}, sem mensagem do banco, e o log tem saude.falhou
    com o id de correlação
```

Os demais RF têm aceite direto nos casos da seção 10.

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-001 | RF-F02 | Unitário | `tests/unit/env.test.ts` |
| CT-002 a CT-004 | RF-F01 | Unitário | `tests/unit/env.test.ts` |
| CT-005, CT-006 | RF-F03 | Unitário | `tests/unit/env.test.ts` |
| CT-007, CT-008 | RF-F05 | Unitário | `tests/unit/observabilidade.test.ts` |
| CT-009 a CT-011 | RF-F04 | Unitário | `tests/unit/observabilidade.test.ts` |
| CT-012 | RF-F06 | Unitário | `tests/unit/erros.test.ts` |
| CT-013 a CT-018 | RF-F09 (domínio, dados, caso de uso) | Unitário | `tests/unit/saude.test.ts` |
| CT-019, CT-020 | RF-F09 (rota) | Unitário | `tests/unit/rota-saude.test.ts` |
| CT-021 | RF-F05 (proxy) | Unitário | `tests/unit/proxy.test.ts` |
| CT-022 a CT-024 | RF-F08 | Unitário | `tests/unit/proxy.test.ts` |
| CT-025 a CT-027 | RF-F07 | Unitário | `tests/unit/proxy.test.ts` |
| CT-028 a CT-030 | RF-F10 | Unitário | `tests/unit/rotas.test.ts` |
| CT-031 a CT-033 | RF-F11 | Unitário | `tests/unit/arquitetura.test.ts` |
| CT-034 | RF-F12: primeira execução verde da CI no GitHub | CI | a verificar |
| CT-035 | RF-F09 contra um projeto Supabase real | Integração (QA) | a verificar: não há projeto |

## 11. Impacto na documentação e no release

- [x] Versão 0.1.0 e CHANGELOG em "Não publicado"
- [x] README, AGENTS.md e `docs/manutencao.md`
- [x] `.env.example` com toda a SD-066, mais `FEEDSM_MANUTENCAO` (proposta de ajuste da SD-066)
- [ ] Roteiro de QA (`qa/roteiro-de-testes.md`): CT-034 e CT-035, pelo QA

## 12. Evidências

| Afirmação | Fonte | Verificado |
| --- | --- | --- |
| `proxy.ts` exporta `proxy`, roda em Node por padrão | `next@16.5.0`, `dist/docs/app` (convenção de arquivo `proxy`) | 2026-12-05 |
| `NextResponse.rewrite(url, { status, request: { headers } })` | `next@16.5.0`, `MiddlewareResponseInit` no `.d.ts` | 2026-12-05 |
| O Next lê o nonce do cabeçalho de CSP da requisição, inclusive Report-Only | `next@16.5.0`, `dist/server/app-render/get-script-nonce-from-header.js` | 2026-12-05 |
| `connection()` força renderização dinâmica | `next@16.5.0`, `dist/docs/app` (função `connection`) | 2026-12-05 |
| `rpc().abortSignal()` existe | `@supabase/postgrest-js` em `@supabase/supabase-js@2.120.0`, `.d.ts` | 2026-12-05 |
| `createServerClient` com `cookies.getAll/setAll` | `@supabase/ssr@0.12.7`, `.d.ts` | 2026-12-05 |

## 13. Questões em aberto

1. CSP: passar de Report-Only para aplicada depois da primeira rodada de telas? *(proposta: sim, na spec da primeira tela; ADR a abrir)*
2. Limite de taxa de `/api/saude` (CTRL-009): implementar com `lib/dados/limite.ts` na spec de autenticação, que traz o pool de `POSTGRES_URL`? *(proposta: sim)* Feito na spec 0003 (RF-A13).
3. `FEEDSM_MANUTENCAO` entra na SD-066? *(proposta: sim)*

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1) |
| **Alterações pedidas** | nenhuma até aqui |
