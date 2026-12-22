# Estrutura do repositório, convenções, mapa de rotas e variáveis de ambiente

Este documento fixa como o repositório do FeedSM é organizado antes da primeira linha de código: a árvore de pastas do app Next.js, as convenções de nomes de arquivos, componentes, funções, tabelas e rotas, o mapa completo de rotas em português kebab-case (portal, atendimento, feed, painéis, administração, API, webhooks e jobs) e a lista completa de variáveis de ambiente que `lib/env.ts` valida. Ele segue a skill `development-pattern-for-web-apps` (D-025), com os desvios registrados na ADR [0025](../00-controle/registro-de-decisoes/0025-camadas-e-acesso-a-dados.md). Itens usam a faixa `SD-050` a `SD-079`; cada um leva a marca MVP, Fase 2 ou Fase 3. A arquitetura em camadas está em [visao-de-arquitetura.md](visao-de-arquitetura.md).

Atualizado em 2026-12-05, Fase 2.

## 1. Árvore de pastas

### SD-050: layout do repositório (MVP)

```
feedsm/
├── app/                                   # a pasta é a URL (skill R15)
│   ├── layout.tsx                         # html lang="pt-BR", fontes, provedores mínimos
│   ├── page.tsx                           # "/" : decide portal padrão ou página inicial (SD-027)
│   ├── not-found.tsx                      # 404 real
│   ├── error.tsx                          # erro genérico com id de correlação curto
│   ├── globals.css                        # Tailwind 4, tokens em @theme
│   ├── (publico)/                         # sem sessão obrigatória
│   │   ├── entrar/page.tsx
│   │   ├── recuperar-acesso/page.tsx
│   │   ├── redefinir-senha/page.tsx
│   │   ├── aceitar-convite/page.tsx
│   │   ├── politica-de-privacidade/page.tsx
│   │   ├── manutencao/page.tsx            # servida pelo proxy em manutenção, sem sessão
│   │   └── portais/
│   │       ├── page.tsx                   # lista de portais visíveis
│   │       └── [portal]/                  # slug do portal (ADR 0026)
│   │           ├── layout.tsx             # carrega identidade visual do portal
│   │           ├── page.tsx
│   │           ├── catalogo/[categoria]/page.tsx
│   │           ├── itens/[item]/page.tsx
│   │           ├── artigos/
│   │           │   ├── page.tsx           # lista e busca da base do portal
│   │           │   └── [artigo]/page.tsx
│   │           ├── buscar/page.tsx
│   │           └── (solicitante)/         # exige sessão; layout confere
│   │               ├── layout.tsx
│   │               ├── carrinho/page.tsx
│   │               ├── relatar-problema/page.tsx
│   │               └── minhas-solicitacoes/
│   │                   ├── page.tsx
│   │                   └── [numero]/page.tsx
│   ├── (conta)/                           # sessão obrigatória, qualquer papel
│   │   ├── layout.tsx
│   │   ├── trocar-senha/page.tsx
│   │   ├── configurar-segundo-fator/page.tsx
│   │   ├── confirmar-segundo-fator/page.tsx
│   │   ├── feed/page.tsx
│   │   ├── buscar/page.tsx
│   │   ├── aprovacoes/
│   │   │   ├── page.tsx
│   │   │   └── [numero]/page.tsx
│   │   └── meu-perfil/
│   │       ├── page.tsx
│   │       ├── seguranca/page.tsx
│   │       ├── preferencias/page.tsx
│   │       ├── integracoes/page.tsx
│   │       ├── vincular-slack/page.tsx
│   │       └── meus-dados/page.tsx
│   ├── (atendimento)/                     # papel de atendente; layout confere
│   │   ├── layout.tsx                     # menu do console
│   │   ├── atendimento/page.tsx
│   │   ├── filas/…
│   │   ├── kanban/…
│   │   ├── requisicoes/[numero]/…
│   │   ├── tarefas/[numero]/…
│   │   ├── incidentes/…
│   │   ├── problemas/…
│   │   ├── mudancas/…
│   │   ├── conhecimento/…
│   │   ├── paineis/…
│   │   └── registros/[numero]/page.tsx    # resolvedor: 308 para a rota canônica do tipo
│   ├── (administracao)/
│   │   ├── layout.tsx                     # papel administrador ou auditor; MFA conforme instalação
│   │   ├── configuracao-inicial/page.tsx
│   │   └── administracao/…                # ver mapa de rotas, seção 4
│   └── api/
│       ├── saude/route.ts
│       ├── autenticacao/confirmar/route.ts
│       ├── openapi.yaml/route.ts
│       ├── v1/…                           # API REST pública versionada
│       ├── erros-cliente/route.ts         # erros de JavaScript do navegador (SD-091)
│       └── interno/                       # entradas das funções agendadas, sem rota pública (SD-060)
│           ├── tique/route.ts
│           ├── lembretes/route.ts
│           └── diario/route.ts
├── components/
│   ├── ui/                                # primitivos sem domínio: botao, campo, tabela, modal, selo
│   ├── portal/                            # cartao-item, formulario-variaveis, carrinho-resumo
│   ├── registros/                         # cabecalho-registro, linha-do-tempo, nota-publica, nota-privada
│   ├── kanban/                            # quadro-kanban, coluna-kanban, cartao-kanban
│   ├── filas/
│   ├── mudancas/                          # calendario-mudancas, aviso-conflito
│   ├── aprovacoes/
│   ├── feed/
│   ├── paineis/
│   └── administracao/
├── lib/
│   ├── env.ts                             # Zod de toda variável (SD-066)
│   ├── rotas.ts                           # rota('incidente', { numero }) (SD-065)
│   ├── sessao.ts                          # exigirSessao(), exigirPapel(), montar ContextoExecucao
│   ├── supabase/
│   │   ├── servidor.ts                    # criarClienteServidor(): publishable + cookies, 'server-only'
│   │   ├── navegador.ts                   # criarClienteNavegador(): só as duas NEXT_PUBLIC_
│   │   ├── integracao.ts                  # conexão do papel feedsm_integracao, 'server-only'
│   │   └── admin.ts                       # criarClienteAdmin(): só jobs e scripts, 'server-only'
│   ├── dados/                             # acesso a dados, 'server-only', um arquivo por módulo
│   │   ├── tarefas.ts
│   │   ├── catalogo.ts
│   │   ├── aprovacoes.ts
│   │   ├── notas.ts
│   │   ├── anexos.ts
│   │   ├── sla.ts
│   │   ├── integracoes.ts
│   │   ├── envios.ts
│   │   ├── auditoria.ts
│   │   ├── filas.ts                       # reserva de lotes com skip locked pela POSTGRES_URL, só em jobs
│   │   └── limite.ts                      # eventos_limite pela POSTGRES_URL (privado.reservar_tentativa_de_limite)
│   ├── dominio/                           # regras puras, sem next/* nem @supabase/*
│   │   ├── catalogo/
│   │   ├── requisicoes/                   # estado derivado da REQ, modelo de tarefas
│   │   ├── incidentes/
│   │   ├── problemas/
│   │   ├── mudancas/                      # conflito de janela
│   │   ├── aprovacoes/
│   │   ├── prioridade/                    # matriz impacto x urgência
│   │   ├── sla/                           # prazo sobre calendário, pausa
│   │   ├── workflow/                      # transições permitidas (P-002)
│   │   ├── integracoes/                   # mapeador declarativo, deduplicação
│   │   ├── email/                         # threading, anti-loop
│   │   ├── saida/serializador.ts          # projeção pública (ADR 0006)
│   │   └── erros.ts                       # ErroDeDominio e códigos
│   ├── casos-de-uso/                      # orquestração única para todas as portas (ADR 0025)
│   │   ├── contexto.ts
│   │   ├── carrinho/submeter-carrinho.ts
│   │   ├── registros/mudar-estado.ts
│   │   ├── registros/assumir-registro.ts
│   │   ├── notas/adicionar-nota-publica.ts
│   │   ├── aprovacoes/decidir-aprovacao.ts
│   │   ├── integracoes/registrar-alerta.ts
│   │   ├── integracoes/receber-email.ts
│   │   └── jobs/                      # executarJob(nome, contexto): tique, retenção, demonstração, cotas
│   ├── integracoes/                       # adaptadores de fora (skill: padrão Adaptador)
│   │   ├── autenticar.ts                  # chave de API, token de webhook
│   │   ├── email/                         # ProvedorEmailEntrada, envio (L-001)
│   │   ├── slack/                         # assinatura, Block Kit, chat.postMessage
│   │   ├── teams/                         # Adaptive Card para Workflows
│   │   ├── webhooks-saida/
│   │   └── antivirus/                     # L-002
│   ├── observabilidade/
│   │   ├── log.ts                         # log estruturado (SD-080)
│   │   ├── metricas.ts                    # metric() de @vercel/functions (SD-083)
│   │   └── correlacao.ts
│   ├── i18n/
│   │   ├── mensagens/pt-BR.json
│   │   └── formatar.ts                    # Intl por fuso
│   └── seguranca/
│       ├── cifragem.ts                    # segredos recuperáveis (L-007)
│       └── origem.ts                      # origemConfiavel() para Route Handler com cookie (CTRL-023)
├── types/
│   └── banco.ts                           # gerado: supabase gen types (nunca editado à mão)
├── proxy.ts                               # Next 16 (SD-017)
├── next.config.ts                         # cabeçalhos, redirects 301, typedRoutes
├── vercel.json                            # regions ["gru1"] e schedules (filas-jobs-e-sla.md SD-101, SD-104)
├── supabase/
│   ├── config.toml
│   ├── migrations/                        # 20270110120000_cria_tarefas.sql (R10)
│   ├── seed.sql                           # referência sintética para o stack local
│   └── seed/                              # dados de referência (P-025) e lote de demonstração
│       ├── referencia/                    # SLA padrão, calendário, feriados, catálogo inicial
│       └── demonstracao/                  # lote fictício (ADR 0010)
├── scripts/
│   ├── seed.ts                            # npm run db:seed (primeiro administrador e espelho do demo, ADR 0019, spec 0020)
│   ├── scan/                              # os quatro scanners da skill (RNF-108)
│   │   ├── scan-secrets.sh
│   │   ├── scan-sql-injection.sh
│   │   ├── scan-linguagem.sh
│   │   └── scan-doc-sync.sh
│   └── provisionar/                       # PV-15: conferência no MVP (spec 0020), provisionamento na Fase 2
│       ├── ambiente.ts                    # 0.19.1: shell contra --env-file e ref do projeto (seed e conferência)
│       └── conferir-instalacao.ts         # npm run instalacao:conferir, só leitura
├── specs/                                 # specs/0001-fundacao.md em diante (skill R3)
├── docs/                                  # esta documentação (00-controle a 10-system-design)
├── qa/
│   ├── roteiro-de-testes.md               # R11
│   └── dados-de-teste.md
├── tests/
│   ├── unit/                              # Vitest, sem banco: do desenvolvedor
│   ├── integration/                       # Vitest com Supabase local: do QA
│   ├── e2e/                               # Playwright: do QA
│   └── rls/                               # testes de RLS por tabela e papel (RNF-103)
├── .env.example                           # mesmas chaves de lib/env.ts (CT-BOOT-004)
├── .gitignore                             # .env*, .vercel/, supabase/.temp/
├── AGENTS.md
├── CHANGELOG.md
├── README.md
└── package.json
```

Como ficou na 0.20.0 (spec 0021): a administração mora em `app/administracao/` sem grupo de rotas, com `layout.tsx` (moldura reduzida que cresce a cada leva), `_sessao.ts` (`sessaoDaAdministracao`, uma conferência por requisição com `React.cache`) e `usuarios/` (`page.tsx`, `[usuario]/page.tsx`, `convidar/page.tsx`); nenhum `loading.tsx` em `app/`, em `app/administracao/` e abaixo, para o 404 sair antes do primeiro byte (CT-D12). Os componentes ficam em `components/administracao/` (moldura, tabela, filtros, paginação, ficha, convite, diálogo, reautenticação), os casos de uso em `lib/casos-de-uso/administracao/` (`reautenticacao.ts`, `telas.ts`, `ficha.ts`, `convite.ts`), as regras puras das telas em `lib/dominio/administracao/` (`apresentacao.ts`, `datas.ts`, `entradas.ts`, `ficha.ts`) e o e2e em `tests/e2e/administracao.e2e.mjs`, com o falso em `tests/e2e/administracao-falso.mjs`.

Como ficou na spec 0025 (terceira leva do portal): sob `app/(publico)/portais/[portal]/` entram `buscar/` (`page.tsx`, `loading.tsx` com o título fixo, `error.tsx`), `artigos/(lista)/` (lista com `loading.tsx` e `error.tsx` só dela), `artigos/[artigo]/page.tsx` e `(solicitante)/relatar-problema/page.tsx`; o detalhe `minhas-solicitacoes/[numero]` passa a desenhar o INC (TELA-037) e o cancelamento do pedido (TELA-038). Os componentes ficam em `components/portal/` (`relatar-problema.tsx`, `incidente.tsx`, `detalhe-do-incidente.tsx`, `cancelar-pedido.tsx`, `busca-e-base.tsx`, `conteudo-do-artigo.tsx`, `atalho-da-busca.tsx`), `Dialogo` e `Selecao` sobem para `components/ui/`, os casos de uso em `lib/casos-de-uso/portal/` (`busca.ts`, `solicitante.ts`, `telas.ts`), o acesso em `lib/dados/portal.ts` e o e2e em `tests/e2e/portal-solicitante.e2e.mjs`, com o falso em `tests/e2e/portal-solicitante-falso.mjs`.

Como ficou na spec 0023 (console do atendimento, primeira leva): o grupo `app/(atendimento)/` tem `layout.tsx` (moldura), `_sessao.ts` (`sessaoDoAtendimento`, `React.cache`), `atendimento/`, `filas/`, `incidentes/[numero]/` (com `error.tsx` só dele), `registros/[numero]/page.tsx` (o resolvedor é uma página, depois da guarda) e as páginas "em construção" de `requisicoes/`, `tarefas/`, `problemas/` e `mudancas/`; nenhum `loading.tsx` no grupo nem acima. Os componentes ficam em `components/atendimento/`, as ações em `app/_acoes/atendimento.ts`, os casos de uso em `lib/casos-de-uso/atendimento/`, as regras puras em `lib/dominio/atendimento/`, o acesso em `lib/dados/atendimento.ts` e o e2e em `tests/e2e/atendimento.e2e.mjs`, com o falso em `tests/e2e/atendimento-falso.mjs`.

Como ficou na spec 0026 (telas de mudança, sobre o mesmo grupo): `mudancas/calendario/`, `mudancas/registrar-mudanca/` e `mudancas/[numero]/`; os componentes em `components/atendimento/mudancas/`, as regras puras das telas em `lib/dominio/mudancas/tela.ts`, as referências em `lib/dados/referencias-de-mudanca.ts`, as rotas `mudancas.registrar`, `mudancas.calendario` e `mudanca` em `lib/rotas.ts` e o e2e em `tests/e2e/mudancas.e2e.mjs`, com o falso em `tests/e2e/mudancas-falso.mjs`.

Como ficou na spec 0028 (requisições do atendimento e central de aprovações, entrega A): as rotas ficam em `app/(conta)/aprovacoes/` (com `_sessao.ts`, `layout.tsx`, `error.tsx` e `[numero]/`), os componentes em `components/aprovacoes/`, a regra pura em `lib/dominio/aprovacoes/central.ts`, as leituras em `lib/dados/aprovacoes.ts`, o ensaio em `qa/banco/requisicoes-atendimento.sql` e o e2e em `tests/e2e/aprovacoes-falso.mjs` e `aprovacoes.e2e.mjs`.

Pastas `_privadas` (prefixo `_`) ao lado das páginas guardam componentes que só aquela rota usa, sem criar URL (skill `rotas-e-urls.md` §3). As Server Actions de cada rota ficam em `acoes.ts` ao lado da página (`app/(atendimento)/incidentes/[numero]/acoes.ts`) com `'use server'`, ou em `app/_acoes/<modulo>.ts` quando várias rotas as usam.

### SD-051: desvios do layout da skill (MVP)

| Skill | FeedSM | Motivo |
| --- | --- | --- |
| `lib/db.ts` | `lib/dados/<modulo>.ts` | Dezenas de tabelas: um arquivo só passaria de mil linhas; a regra (único lugar que consulta, `server-only`, métodos tipados) não muda |
| `lib/servicos/` | `lib/dominio/` | Mesmo papel (regra pura); nome do vocabulário de camadas de RNF-101 |
| Ação orquestra | `lib/casos-de-uso/` orquestra, a ação é adaptador | RN-550: cinco portas de entrada para as mesmas operações (ADR 0025) |
| `actions/` na raiz | `acoes.ts` ao lado da rota ou `app/_acoes/` | Nome em português; ação perto da tela que a usa |
| `lib/supabase/server.ts`, `browser.ts` | `servidor.ts`, `navegador.ts`, mais `integracao.ts` e `admin.ts` | Português; papel `feedsm_integracao` (ADR 0008); cliente administrativo isolado num arquivo que a regra de importação só libera para jobs e scripts |
| `e2e/` na raiz | `tests/e2e/` | Pedido da Fase 2: todos os testes sob `tests/`; o script `test:e2e` aponta para a pasta |
| `supabase/seed.sql` só | `supabase/seed.sql` e `supabase/seed/` | P-025: referência idempotente permitida em produção; lote de demonstração separado |

Os nomes das funções de fábrica continuam os da skill (`criarClienteServidor`, `criarClienteNavegador`, `criarClienteAdmin`), para os templates valerem sem tradução.

## 2. Convenções de nomes

### SD-052: nomes (MVP)

| Elemento | Convenção | Exemplo |
| --- | --- | --- |
| Pasta de rota | Português, minúsculas, kebab-case, sem acento; coleção no plural; ação no infinitivo | `minhas-solicitacoes`, `registrar-incidente` |
| Segmento dinâmico | Nome do que identifica, em português | `[numero]`, `[portal]`, `[item]`, `[categoria]` |
| Arquivo TypeScript | kebab-case | `quadro-kanban.tsx`, `submeter-carrinho.ts` |
| Componente React | PascalCase em português | `QuadroKanban`, `CartaoItemCatalogo` |
| Função | camelCase, verbo no infinitivo | `submeterCarrinho`, `calcularPrazoSla`, `podeAssumir` |
| Booleano | Pergunta | `estaPausado`, `exigeJustificativa` |
| Constante | MAIÚSCULAS com sublinhado | `LIMITE_LOTE = 500` |
| Tipo | PascalCase | `ContextoExecucao`, `ErroDeDominio` |
| Server Action | Verbo no infinitivo, nome da operação | `assumirRegistro`, `moverCartao` |
| Caso de uso | Mesmo nome da operação de negócio | `lib/casos-de-uso/registros/assumir-registro.ts` exporta `assumirRegistro` |
| Tabela | `snake_case`, plural, nome do esquema canônico | `tarefas`, `fila_envios`, `eventos_recebidos` |
| Coluna | `snake_case`, singular; `_id` para chave estrangeira; `_em` para `timestamptz` | `grupo_id`, `resolvido_em` |
| Função SQL | `snake_case`, schema `privado` para auxiliares de RLS, `public` só para RPC chamada pela aplicação | `privado.pode_ver_tarefa`, `public.submeter_carrinho` |
| Política RLS | `<tabela>_<acao>_<quem>` | `notas_privadas_select_atendente` |
| Migração | `<timestamp>_<verbo>_<objeto>.sql` | `20270110120000_cria_tarefas.sql` |
| Métrica | `modulo.medida[_unidade]`, ASCII, menos de 64 bytes | `registro.criado`, `envio.duracao_ms` |
| Chave de tradução | `modulo.contexto.item` | `incidentes.acoes.assumir` |
| Teste | Requisito no nome | `test('calcula vencimento com feriado de 25/12 (RF-224)')` |
| Endpoint da API | Recurso no plural, português, sem verbo; ação de estado como sub-recurso | `POST /api/v1/incidentes/INC0004512/notas` |

## 3. Mapa de rotas

Legenda de acesso: **Anônimo** (sem sessão), **Sessão** (qualquer usuário logado), **Atendente** (`agente`, `coordenador`, `gestor_de_mudancas`), **Admin** (`administrador`), **Auditor**, **Integração** (credencial de origem), **Agendador** (credencial do job). O acesso real é decidido no servidor e na RLS (SD-009); a coluna diz quem o layout deixa entrar.

### SD-053: portal (MVP)

| Rota | Tela | Acesso | Fonte |
| --- | --- | --- | --- |
| `/` | Portal padrão ou página inicial escolhida (SD-027) | Anônimo, Sessão | RF-001, RF-424 |
| `/portais` | Lista de portais visíveis | Anônimo, Sessão | RF |
| `/portais/central-de-ti` | Página inicial do portal | Anônimo (portal público) ou Sessão | RF-001 |
| `/portais/central-de-ti/catalogo/acessos-e-identidade` | Itens de uma categoria | Idem | RF |
| `/portais/central-de-ti/itens/acesso-ao-erp` | Item do catálogo com formulário | Idem; submeter exige Sessão | RF, P-007 |
| `/portais/central-de-ti/artigos` | Lista e busca da base de conhecimento do portal | Idem | RF-280 |
| `/portais/central-de-ti/artigos/configurar-vpn-no-windows-11` | Artigo de conhecimento | Idem | RF-280 |
| `/portais/central-de-ti/buscar?termo=vpn` | Busca no portal | Idem | RF-420 |
| `/portais/central-de-ti/carrinho` | Carrinho daquele portal (`carrinhos.portal_id`, único por pessoa e portal) | Sessão | RF-050 |
| `/portais/central-de-ti/relatar-problema` | Abrir incidente pelo portal | Sessão | RF-080 |
| `/portais/central-de-ti/minhas-solicitacoes` | REQ, RITM e INC em que a pessoa é solicitante ou beneficiária | Sessão | RF |
| `/portais/central-de-ti/minhas-solicitacoes/REQ0001024` | Acompanhamento da requisição (visão do solicitante) | Sessão | RF |
| `/portais/central-de-ti/minhas-solicitacoes/INC0004512` | Acompanhamento do incidente (visão do solicitante) | Sessão | RF |
| `/minhas-solicitacoes` | Redireciona 307 para as solicitações do portal padrão | Sessão | Nova (pedido da Fase 2) |

Decisões: o carrinho e as solicitações ficam sob o portal porque o carrinho é por portal no modelo (`unique (usuario_id, portal_id)`) e a identidade visual acompanha a navegação; a confirmação de envio do pedido não tem rota própria: é um estado da tela do carrinho, seguido de redirecionamento ao detalhe da REQ em `minhas-solicitacoes/<numero>`; "solicitações" cobre REQ e INC, por isso o nome `minhas-solicitacoes` (do RF) prevalece sobre `minhas-requisicoes`. A visão do solicitante de um registro mostra só a projeção pública; a visão do agente fica no console (SD-055).

### SD-054: autenticação e conta (MVP)

| Rota | Tela | Acesso | Fonte |
| --- | --- | --- | --- |
| `/entrar` | Login (senha, SSO conforme instalação) | Anônimo | RF, CTRL-026 |
| `/recuperar-acesso` | Pedido de redefinição | Anônimo | Skill R15 |
| `/redefinir-senha` | Nova senha, sem token no caminho | Anônimo com sessão de recuperação | Skill R15 |
| `/aceitar-convite` | Aceite do convite (TELA-005) e do primeiro administrador (TELA-006): senha, aceite da política (gravado na auditoria antes da senha) e, para o administrador, o segundo fator marcado. Exige conta de convite ou seed com a troca pendente e `invite` ou `recovery` recente no `amr` assinado (o banco confere o mesmo no aceite desde a 0.18.2); `?convite=invalido` mostra "Este convite não vale mais" (`app/(acesso)/aceitar-convite/page.tsx`, spec 0019) | Sessão aberta pelo link do convite | 06-acessos, spec 0019 |
| `/confirmar-acesso` | Página do link do e-mail: o GET só mostra "Continuar" (não gasta o link); o POST (Server Action `confirmarAcesso`) troca o código (`exchangeCodeForSession`, só do fluxo de recuperação) ou o `token_hash` de recuperação (`verifyOtp`) por sessão, exige o `recovery` recente no `amr` e redireciona para `/redefinir-senha`; desde a spec 0019 também o `token_hash` de convite (`invite` recente no `amr`, para `/aceitar-convite`); link ruim vai a `/recuperar-acesso?link=invalido`, e o de convite a `/aceitar-convite?convite=invalido` (spec 0018, RF-E08; o nome substitui `/api/autenticacao/confirmar`, ADR 0043 proposta; modelo de e-mail e Redirect URLs a verificar num projeto) | Anônimo | Spec 0018 |
| `/trocar-senha` | Troca de senha, inclusive a obrigatória no primeiro login, que não pede a senha atual (P-043). A conta de convite ou seed com a troca pendente vai a `/aceitar-convite`, aqui e em `/redefinir-senha` (revisão da 0019, achado 1) | Sessão | 06-acessos, RN-508 |
| `/configurar-segundo-fator`, `/confirmar-segundo-fator` | Cadastro do TOTP (TELA-007: QR, chave, código; o fator não verificado é escolhido no servidor) e confirmação do código; quem tem o MFA exigido e nenhum fator vai do confirmar para o cadastro. Os dois contam no limite `segundo_fator` (10 em 15 min por pessoa) e no `segundo_fator_dia` (50 por dia, só as tentativas que chegam a conferir o código; o estouro vai à trilha com aviso, e o administrador desbloqueia, RB-15); o GET do cadastro só lê, e o QR sai do POST "Começar" (revisão da 0019) (`app/(acesso)/`, specs 0018 e 0019) | Sessão, inclusive aal1 | 06-acessos, spec 0019 |
| `/configuracao-inicial` | Assistente do primeiro administrador | Admin | bootstrap-do-primeiro-admin |
| `/meu-perfil` | Dados e preferências da pessoa | Sessão | RF-420 |
| `/meu-perfil/seguranca` | Senha, MFA (troca do aplicativo, remoção só sem exigência), sessões e "Sair dos outros dispositivos" | Sessão | RF-429, RN-510, P-042 |
| `/meu-perfil/preferencias` | Página inicial, fuso, notificações | Sessão | RF-424 |
| `/meu-perfil/integracoes` | Vínculos de Slack | Sessão | RN-589 |
| `/meu-perfil/vincular-slack` | Confirmação do vínculo (SD-063) | Sessão | RN-588 |
| `/meu-perfil/meus-dados` | Direitos do titular (LGPD) | Sessão | retencao-e-lgpd (`/meus-dados`) |
| `/politica-de-privacidade` | Política | Anônimo | RNF |
| `/manutencao` | Página de manutenção, servida pelo `proxy.ts` quando a instalação está em manutenção | Anônimo, sem sessão | Nova |
| Sair | Server Action `sair()`, nunca rota GET | Sessão | Skill R15 |

Não existe rota `/primeiro-acesso`: ela responde 404 (RN-545); a troca de senha do primeiro login usa `/trocar-senha` e o primeiro administrador entra por `/aceitar-convite` (ADR 0019). Acesso negado não tem rota própria: o 403 é renderizado na própria rota pedida, sem redirecionar. Não existe rota de cadastro aberto (`/cadastro` em `autenticacao-e-papeis.md` fica condicionada a convite ligado e é a mesma `/aceitar-convite`; ADR 0019, P-026).

### SD-055: console de atendimento (MVP)

| Rota | Tela | Acesso | Fonte |
| --- | --- | --- | --- |
| `/atendimento` | Visão geral do atendente (TELA-100): o que vence primeiro, minhas filas e aprovações; ponto de entrada do console | Atendente | P-051 |
| `/filas` | Redireciona para `/filas/do-meu-grupo` (spec 0023) | Atendente | RF-200 |
| `/filas/do-meu-grupo?prioridade=P1,P2&sla=em-risco` | Fila dos grupos da pessoa, com filtros em query string; `?responsavel=nenhum` é "Sem responsável" (spec 0023) | Atendente | RF-200 |
| `/filas/atribuidos-a-mim` | Registros e tarefas da pessoa | Atendente | RF-200 |
| `/filas/minhas-tarefas` | Tarefas da pessoa (spec 0023) | Atendente | RF-171 |
| `/filas/grupos/7` | Fila de um grupo (id numérico: `grupos` não tem slug) | Atendente | Nova |
| `/kanban` | Quadro padrão da pessoa | Atendente | RF-205 |
| `/kanban/visoes` | Visões do quadro: as pessoais de cada atendente e, para o coordenador, a configuração do quadro dos grupos que coordena (WIP, raia padrão, colunas exibidas), sem entrar na administração (RF-351, RN-717, P-049) | Atendente; configuração do grupo só Coordenador | RF-351 |
| `/kanban/visoes/12` | Visão salva (`visoes_salvas`) por equipe, tipo ou pai | Atendente | RF-205 |
| `/requisicoes/REQ0001024` | Requisição (visão do atendente) | Atendente | RF |
| `/requisicoes/RITM0001311` | Item da requisição | Atendente | RF (`/requisicoes/RITM0001311`) |
| `/tarefas/SCTASK0002047` | Tarefa de atendimento; mesma rota para ITASK, PTASK e CTASK | Atendente | Nova (nenhum documento definia) |
| `/incidentes` | Lista de incidentes | Atendente | RF-080 |
| `/incidentes/registrar-incidente` | Abrir incidente pelo console | Atendente | RF |
| `/incidentes/INC0004512` | Incidente | Atendente | RF |
| `/incidentes/INC0004512/assumir` | Página de confirmação (Teams, link de e-mail); o efeito é Server Action | Atendente | SD-062 |
| `/problemas`, `/problemas/registrar-problema`, `/problemas/PRB0000087` | Problemas | Atendente | RF-110 |
| `/mudancas/registrar-mudanca` | Registrar mudança normal, padrão ou emergencial (TELA-117, spec 0026); aceita `?tipo=` e `?incidente=` | Atendente | RF-130 |
| `/mudancas/CHG0000412` | Mudança (TELA-108, spec 0026): abas em `?aba=`, `?acao=reagendar` | Atendente | RF-130 |
| `/mudancas` | Lista de mudanças (ainda sem página; use a fila filtrada por tipo) | Atendente | RF-130 |
| `/mudancas/calendario` | Calendário de mudanças com conflitos (TELA-110, spec 0026): `?de=`, `?visao=lista` e filtros na query string; o acesso do auditor fica para depois | Atendente, Auditor | RF-140 |
| `/mudancas/configuracao` | Janelas e regras do gestor de mudanças | `gestor_de_mudancas`, Admin | grupos-e-times |
| `/aprovacoes`, `/aprovacoes/APR0003310` | Aprovações da pessoa (qualquer aprovador designado) | Sessão | RF-160 |
| `/conhecimento`, `/conhecimento/escrever-artigo`, `/conhecimento/KB0000150` | Base de conhecimento interna | Atendente (leitura de público por portal) | RF-280 |
| `/registros/INC0004512` | Resolvedor: 308 para a rota canônica pelo prefixo | Sessão | SD-061 |

### SD-056: feed, painéis e busca (MVP; painel gerencial na Fase 2)

| Rota | Tela | Acesso | Fase |
| --- | --- | --- | --- |
| `/feed` | Feed pessoal (D-011) | Sessão | MVP |
| `/paineis` | Lista de painéis | Atendente, Admin, Auditor | MVP |
| `/paineis/meu-trabalho` | Painel pessoal | Atendente | MVP |
| `/paineis/operacional` | Fila, backlog, SLA em risco, volume (P-012); o agente vê só os próprios grupos (RF-300, RF-303, P-046) | Agente, Coordenador, Admin, Auditor | MVP |
| `/paineis/gerencial` | MTTR, reincidência, sucesso de mudança | Coordenador, Admin, Auditor | Fase 2 |
| `/buscar?termo=erp` | Busca global (RLS) | Sessão | MVP |

A RF cita `/busca?termo=`. O nome canônico passa a ser `/buscar` (ação no infinitivo, como `/portais/<slug>/buscar`), com 301 de `/busca`.

### SD-057: administração (MVP)

Rotas do painel em `06-acessos-e-administracao/painel-de-administracao.md`, unificadas:

| Rota | Tela |
| --- | --- |
| `/administracao` | Visão geral, versão, avisos (MFA, plano Free, checklist) |
| `/administracao/checklist-de-go-live` | Checklist GL |
| `/administracao/parametros` | Parâmetros gerais |
| `/administracao/marca` | Identidade da instalação |
| `/administracao/autenticacao` | Senha, SSO, MFA, convites |
| `/administracao/usuarios`, `/administracao/usuarios/convidar`, `/administracao/usuarios/importar`, `/administracao/usuarios/<id>` | Usuários |
| `/administracao/papeis` | Papéis |
| `/administracao/grupos`, `/administracao/grupos/novo`, `/administracao/grupos/<id>` | Grupos |
| `/administracao/portais`, `/administracao/portais/<slug>`, `/administracao/portais/<slug>/identidade-visual` | Portais |
| `/administracao/catalogo`, `/administracao/catalogo/categorias`, `/administracao/catalogo/itens/<id>`, `/administracao/catalogo/itens/<id>/formulario`, `/administracao/catalogo/itens/<id>/aprovacoes` | Catálogo |
| `/administracao/modelos-de-tarefas`, `/administracao/modelos-de-tarefas/<id>` | Modelos de tarefas |
| `/administracao/categorias` | Categorias de registro (INC, PRB, CHG) |
| `/administracao/servicos` | Serviços afetados |
| `/administracao/estados-e-motivos` | Rótulos de estado e motivos de espera |
| `/administracao/prioridade` | Matriz impacto x urgência |
| `/administracao/sla`, `/administracao/sla/<id>` | Definições de SLA |
| `/administracao/calendarios`, `/administracao/calendarios/<id>` | Calendários e feriados |
| `/administracao/kanban` | Visões globais do kanban: mapeamento de colunas normalizadas, janela dos terminais e padrões de fábrica dos quadros (RF-351, RN-717, P-049); o coordenador ajusta o próprio grupo em `/kanban/visoes` |
| `/administracao/notificacoes/regras`, `/administracao/notificacoes/modelos` | Regras e modelos de mensagem |
| `/administracao/integracoes`, `/administracao/integracoes/entrada/nova`, `/administracao/integracoes/entrada/<id>`, `/administracao/integracoes/saida/<id>` | Origens e destinos. O teste de payload é uma aba e o token exibido uma vez é um diálogo de `/administracao/integracoes/entrada/<id>`, sem rota própria (P-049) |
| `/administracao/integracoes/canais` | Canais de chat (Slack, Teams) da instalação (P-049) |
| `/administracao/chaves-de-api`, `/administracao/chaves-de-api/nova` | Chaves de API |
| `/administracao/privacidade-e-retencao` | Retenção, solicitações do titular |
| `/administracao/auditoria` | Trilha de auditoria (Admin e Auditor) |
| `/administracao/saude-tecnica` | Painel técnico: filas, jobs, integrações (RNF-088, SD-084) |
| `/administracao/modo-demonstracao` | Lote de demonstração (P-008) |
| `/administracao/configuracao/exportar` | Exportação de configuração |

`<id>` é o identificador numérico interno (aceitável: rota autorizada por papel, skill `rotas-e-urls.md` §2). Divergência: `/grupos/<id>`, citado no painel de administração como atalho, passa a ser só `/administracao/grupos/<id>`. `/administracao/saude-tecnica` é nova.

### SD-058: API REST pública (MVP)

Contrato em `07-integracoes/entrada-api-webhooks-email.md` §2.4. Rotas sob `/api/v1/`, recursos no plural, número legível como identificador:

| Método e rota | Escopo | Fase |
| --- | --- | --- |
| `GET /api/v1/incidentes`, `POST /api/v1/incidentes` | `incidentes:ler`, `incidentes:escrever` | MVP |
| `GET /api/v1/incidentes/INC0004512`, `PATCH /api/v1/incidentes/INC0004512` | Idem | MVP |
| `GET /api/v1/incidentes/INC0004512/notas`, `POST .../notas-publicas`, `POST .../notas-privadas` | `incidentes:ler` (privadas só com `notas_privadas:ler`), `notas_publicas:escrever`, `notas_privadas:escrever` | MVP |
| `GET /api/v1/registros/REQ0001024/status`, `GET /api/v1/registros/RITM0001311/status` | `registros:status` (contrato em `07-integracoes`) | MVP |
| `GET /api/v1/requisicoes/REQ0001024`, `GET /api/v1/itens-requisicao/RITM0001311` (leitura completa) | `requisicoes:ler` (escopo a criar no esquema e no OpenAPI) | Fase 2 |
| `GET /api/v1/mudancas`, `GET /api/v1/mudancas/CHG0000412` | `mudancas:ler` (escopo a criar no esquema e no OpenAPI) | Fase 2 |
| `GET /api/v1/erros/<codigo>` | Público (documentação do erro) | MVP |
| `GET /api/openapi.yaml` | Público | MVP |

A lista completa de endpoints e escopos é a do OpenAPI de `07-integracoes`; este mapa só fixa o padrão de nome. Nenhuma tela mora sob `/api/` (skill R15).

### SD-059: webhooks e interações de entrada (MVP)

| Método e rota | Quem chama | Autenticação |
| --- | --- | --- |
| `POST /api/v1/webhooks/entrada/whk_3mF8qL2zT9` | Ferramenta de monitoramento | Token de cabeçalho ou HMAC (CTRL-007) |
| `POST /api/v1/webhooks/email-entrada` | Provedor de e-mail de entrada | Segredo do provedor (L-001) |
| `POST /api/v1/integracoes/slack/interacoes` | Slack | Signing Secret (HMAC v0) |

Divergência resolvida na consolidação: `08-processos/processos-de-atendimento.md` citava `/api/integracoes/entrada/alertmanager-producao` e agora usa a forma canônica. A forma canônica é `/api/v1/webhooks/entrada/<identificador público whk_...>`: o identificador não é sequencial nem descreve a origem (RN-564). O prefixo `/api/` fica fora da canonicalização de caixa do `proxy.ts`, porque `whk_3mF8qL2zT9` diferencia maiúsculas.

### SD-060: jobs sem rota HTTP pública (MVP)

O ADR 0020 ([filas-jobs-e-sla.md](filas-jobs-e-sla.md) SD-101 a SD-105) decidiu Vercel Schedules com alvo `function`, que é privado e não tem URL. Por isso não existem rotas `/api/agendador/*` no MVP. Os jobs são funções de `lib/casos-de-uso/jobs/`, chamadas por `executarJob(nome, contexto)`. As entradas das funções agendadas ficam em `app/api/interno/tique/route.ts`, `app/api/interno/lembretes/route.ts` e `app/api/interno/diario/route.ts`, com o gatilho `schedule/v1beta` declarado no `vercel.json` (filas-jobs-e-sla.md SD-132). Pela skill `vercel:vercel-schedules`, uma função com esse gatilho não atende como rota pública; isso fica **a verificar** no deploy de preview (https://vercel.com/docs/schedules), com o critério: uma requisição externa a `/api/interno/tique` recebe 404. Nomes dos jobs conforme `execucoes_job.nome` (filas-jobs-e-sla.md SD-132):

| Job | Agendador | Nome antigo em runbook |
| --- | --- | --- |
| `tique` (SLA, entradas pendentes, despacho de eventos, envios, webhooks de saída, antivírus) | Vercel Schedules a cada minuto no Pro, 15 min no Hobby | `/api/agendador/sla`, `/api/agendador/notificacoes` (RB-04, RB-05) |
| `privado.avaliar_slas`, fechamento automático, expurgos SQL | `pg_cron` | Não se aplica |
| `retencao_lgpd`, `expiracao_carrinho`, `reset_demo`, `verificacao_cotas`; `lembretes_aprovacao` a cada 15 min | Vercel Schedules diário, `America/Sao_Paulo` | `/api/agendador/demo-reset` (RB-11) |

Plano de saída (SD-105 de lá): se o Schedules mudar, o mesmo handler vira Cron Job com rota `POST /api/agendador/<job>` protegida por `CRON_SECRET`; só então essas rotas passam a existir. A variável `CRON_SECRET` já existe desde a spec 0005, para o `POST /api/interno/tique`. RB-04, RB-05 e RB-11 já usam os nomes de job acima (alinhados na consolidação).

Rotas técnicas fora de `/api/v1` (parte do mapa de rotas):

| Rota | Quem chama | Proteção | Fase |
| --- | --- | --- | --- |
| `GET /api/saude` | Monitor externo do operador (RNF-015) | Anônima; resposta só com o estado (SD-087 de observabilidade-e-operacao.md); limite de taxa por IP (CTRL-009) | MVP |
| `POST /api/erros-cliente` | `reportError` do navegador (SD-091 de observabilidade-e-operacao.md) | Anônima: corpo validado por Zod (campos fixos, até 2 KB), limite de taxa por IP (CTRL-009), nunca grava no banco, só no log | MVP |
| `GET` e `POST /confirmar-acesso` | Link de e-mail do Supabase Auth (página em `app/(acesso)/confirmar-acesso/page.tsx` e Server Action `confirmarAcesso`, spec 0018; o GET não chama o Auth) | Token de uso único do Auth, gasto só no POST com a conferência de Origin | MVP |

### SD-061: rota canônica por tipo de registro (MVP)

| Prefixo | Rota do atendente | Rota do solicitante |
| --- | --- | --- |
| REQ, RITM | `/requisicoes/<numero>` | `/portais/<slug>/minhas-solicitacoes/<numero>` |
| SCTASK, ITASK, PTASK, CTASK | `/tarefas/<numero>` | Não se aplica (solicitante não vê tarefa) |
| INC | `/incidentes/<numero>` | `/portais/<slug>/minhas-solicitacoes/<numero>` |
| PRB | `/problemas/<numero>` | Não se aplica |
| CHG | `/mudancas/<numero>` | Não se aplica |
| APR | `/aprovacoes/<numero>` | `/aprovacoes/<numero>` |
| KB | `/conhecimento/<numero>` | `/portais/<slug>/artigos/<slug-do-artigo>` |

O número legível é o identificador da URL (P-005), validado pelo padrão do prefixo da coleção; prefixo errado na coleção (`/incidentes/CHG0000412`) responde 404. `/registros/<numero>` resolve qualquer prefixo e redireciona com 308, para a busca e para links montados fora do FeedSM. Links em e-mail para solicitante usam a rota do portal pelo qual o registro foi aberto (ou o padrão).

### SD-062: ação com efeito nunca é GET (MVP)

`/incidentes/INC0004513/assumir` (citado em `07-integracoes`) é uma **página de confirmação**: mostra o registro e o botão "Assumir", que chama a Server Action `assumirRegistro`. Abrir o link não muda nada, mesmo com prefetch, robô de pré-visualização do Teams ou antivírus de e-mail (skill `rotas-e-urls.md` §2, ADR 0017). Vale igual para `/aprovacoes/APR0003310`: a decisão é Server Action.

### SD-063: código de vínculo do Slack fora do caminho e da query string (MVP)

A RN-588 propunha `/perfil/vincular-slack?codigo=...` (alinhada na consolidação). Token em query string vai para log, histórico e `Referer` (skill R15). Proposta: o link enviado pelo Slack é `/meu-perfil/vincular-slack#c=<codigo>`. O fragmento não é enviado ao servidor nem gravado em log de acesso; um Client Component lê o fragmento, apaga-o da barra (`history.replaceState`) e o envia pela Server Action `confirmarVinculoSlack` depois do login. O código continua de uso único, 10 minutos, guardado como hash (CTRL-020). Se o login interromper o fluxo, o código é guardado em `sessionStorage` só até a confirmação.

### SD-064: redirecionamentos de nomes antigos (MVP)

Em `next.config.ts`, `statusCode: 301` (skill `rotas-e-urls.md` §3):

| De | Para |
| --- | --- |
| `/portal/:slug*` | `/portais/:slug*` |
| `/portais/:portal/minhas-requisicoes/:resto*` | `/portais/:portal/minhas-solicitacoes/:resto*` |
| `/fila` | `/filas` |
| `/busca` | `/buscar` |
| `/perfil/:resto*`, `/minha-conta/:resto*` | `/meu-perfil/:resto*` |
| `/meus-dados` | `/meu-perfil/meus-dados` |

Não há redirecionamento para `catalogo/<item>`: o RF usa essa forma num exemplo e passa a usar `/portais/<portal>/itens/<item>`; `catalogo/<categoria>` continua sendo a página da categoria.

### SD-065: URLs geradas por `rota()` (MVP)

`lib/rotas.ts` mantém o mapa único (`'incidente': '/incidentes/[numero]'`, `'portal.item': '/portais/[portal]/itens/[item]'`). Nenhum `href` é escrito à mão duas vezes; e-mails, mensagens de Slack e Teams também usam `rota()` com `NEXT_PUBLIC_SITE_URL`. A combinação com `typedRoutes` fica a conferir no `.d.ts` da versão do projeto (skill `rotas-e-urls.md` §3).

## 4. Variáveis de ambiente

### SD-066: lista completa validada por `lib/env.ts` (MVP)

Escopo: **P** Production, **Pv** Preview (projetos do fornecedor e homologação opcional de cliente), **D** Development. "Obrigatória" vale para os escopos indicados; `lib/env.ts` aplica a regra por `VERCEL_ENV` (SD-067). Segredo: cadastrar com `--sensitive` em P e Pv.

| Variável | Obrigatória | Escopo | Segredo | Fornecida por | Uso | Situação |
| --- | --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Sim | P, Pv, D | Não | Integração Supabase | Clientes do usuário | Conferida (provisionamento §4.1) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sim | P, Pv, D | Não (só alcança o que a RLS permite) | Integração Supabase | Clientes do usuário | Conferida |
| `SUPABASE_SECRET_KEY` | Sim | P, Pv, D | Sim | Integração Supabase | `lib/supabase/admin.ts`: jobs, seed, Auth Admin API | Conferida; uso restrito por SD-007 |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Não | P, Pv, D | Não | Integração Supabase | Não lidas; declaradas para o `.env.example` bater | Conferida |
| `SUPABASE_JWT_SECRET` | Não | P, Pv, D | Sim | Integração Supabase | Não lida pelo app (SD-022 descarta emitir JWT) | Conferida |
| `POSTGRES_URL` | Sim | P, Pv, D | Sim | Integração Supabase | `lib/dados/limite.ts` e `lib/dados/filas.ts` (pooler 6543); Zod exige a porta 6543 em Production e Preview (LC-15) | Conferida |
| `POSTGRES_URL_NON_POOLING` | Não | P, Pv, D | Sim | Integração Supabase | Só o dump agendado e scripts do operador, fora das funções (o seed da spec 0020) | Conferida |
| `POSTGRES_PRISMA_URL`, `POSTGRES_USER`, `POSTGRES_HOST`, `POSTGRES_PASSWORD`, `POSTGRES_DATABASE` | Não | P, Pv, D | Sim (exceto usuário, host e banco) | Integração Supabase | Não lidas | Conferida |
| `FEEDSM_INTEGRACAO_POSTGRES_URL` | Sim | P, Pv, D | Sim | Operador (senha do papel `feedsm_integracao` criada no provisionamento, PV-16) | `lib/supabase/integracao.ts`, porta 6543 | Provisionamento §6 e §7.1 |
| `NEXT_PUBLIC_SITE_URL` | Sim | P, Pv, D | Não | Operador | URL canônica, links em e-mail e chat | Conferida |
| `FEEDSM_INSTALACAO_SLUG` | Sim | P, Pv, D | Não | Operador | Campo `instalacao` dos logs e métricas, inventário | Provisionamento |
| `FEEDSM_PERMITE_DEMO` | Sim (`true` ou `false`) | P, Pv, D | Não | Operador | Libera o lote de demonstração (P-008); o seed grava o espelho em `instalacao.permite_demo` (spec 0020) | Provisionamento |
| `FEEDSM_PLANO_VERCEL` | Sim (`pro` ou `hobby`) | P, Pv, D | Não | Operador | Cadência do tique no `vercel.ts` e limiar do vigia mútuo (filas-jobs-e-sla.md SD-108, SD-132) | Nova (alinhada a SD-132) |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` | Sim | P, Pv, D | Sim | Operador (gerada, 32 bytes base64) | Segredos recuperáveis de integração (SD-030, CTRL-018) | ADR 0023 (fecha L-007); provisionamento §6 |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR` | Não | P, Pv | Sim | Operador | Leitura durante a rotação da chave (controles §4) | ADR 0023 |
| `FEEDSM_CHAVE_DADOS` | Sim | P, Pv, D | Sim | Operador (gerada, 32 bytes base64) | Respostas de variáveis sensíveis do catálogo (RN-625) | ADR 0023 (alinhada na consolidação) |
| `FEEDSM_CHAVE_DADOS_ANTERIOR` | Não | P, Pv | Sim | Operador | Leitura durante a rotação | ADR 0023 |
| `FEEDSM_ANTIVIRUS` | Não | Só a instalação de demonstração | Não | Operador | `desligado` dispensa a varredura com dado fictício; recusada fora da instalação de demonstração | ADR 0022 (alinhada na consolidação) |
| `EMAIL_PROVEDOR_CHAVE_API` | Sim em P | P, Pv | Sim | Fornecedor ou cliente | Envio transacional | Nome provisório até L-001 |
| `EMAIL_REMETENTE_PADRAO` | Sim em P | P, Pv | Não | Cliente | Remetente (`FeedSM Metalpar <suporte@metalpar.com.br>`) | Provisionamento |
| `EMAIL_ENTRADA_SEGREDO_WEBHOOK` | Sim em P se e-mail de entrada ligado | P, Pv | Sim | Provedor de entrada | Autenticação de `/api/v1/webhooks/email-entrada` | Nome provisório até L-001 |
| `ANTIVIRUS_CHAVE_API` | Sim em P com dado real | P, Pv | Sim | Fornecedor | Verificação de anexos | Nome provisório até L-002 |
| `FEEDSM_ALERTA_OPERADOR_URL` | Sim em P | P, Pv | Sim | Operador | Canal externo de alerta técnico (SD-086) | Nova, nome provisório |
| `FEEDSM_PULSO_URL` | Não | P | Sim | Operador | Batimento do tique para monitor externo (SD-086) | Nova, nome provisório |
| `CRON_SECRET` | Sim em P | P | Sim | Operador | `Authorization: Bearer` do agendador ao `POST /api/interno/tique` (`vercel.json`, spec 0005) | Voltou com a spec 0005 |
| `FEEDSM_LOG_NIVEL` | Não (padrão `info`) | P, Pv, D | Não | Operador | Nível mínimo do log (SD-080) | Nova |
| `FEEDSM_MODO_TESTE` | Não | Só build de teste (CI, D) | Não | CI | Liga a rota interna de disparo de job para o E2E; recusada com `VERCEL_ENV=production` (estrategia-de-testes.md) | Nova (alinhada na consolidação) |
| `ADMIN_EMAIL` | Sim para o seed | P, Pv, D | Não | Cliente | Primeiro administrador, criado pelo seed com o link num arquivo (ADR 0019, spec 0020) | Skill e provisionamento |
| `ADMIN_NOME` | Não | P, Pv, D | Não | Cliente | Nome do primeiro administrador | Skill |
| `VERCEL_ENV` | Definida pela Vercel | P, Pv | Não | Vercel | Regras por ambiente; diagnóstico só fora de produção | Segundo a skill |
| `VERCEL_GIT_COMMIT_SHA` | Definida pela Vercel | P, Pv | Não | Vercel | Campo `versao` dos logs (a verificar em https://vercel.com/docs/environment-variables/system-environment-variables) | A verificar |
| `VERCEL_TOKEN` | Não | Só a máquina de quem diagnostica | Sim | Pessoa | Diagnóstico de build (R16); nunca no painel | Skill |

Fora de `lib/env.ts`, de propósito:

| Variável | Motivo |
| --- | --- |
| `QA_SENHA_DE_TESTE` | Só `scripts/seed.ts --com-exemplos` lê, só em Pv e D; o seed recusa com `VERCEL_ENV=production` (skill) |
| `ADMIN_SENHA_INICIAL` | Não usada: o primeiro administrador nasce por convite (ADR 0019). Provisionamento §6 alinhado na consolidação |
| `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN` | No banco, cifrados, configurados pelo painel (SD-030). Provisionamento §6 alinhado na consolidação |
| `TEAMS_APP_ID`, `TEAMS_APP_SENHA` | O MVP usa a URL do Workflows guardada cifrada no banco (ADR 0017); credencial de bot só na Fase 2 |

Acréscimo da fundação (ADR 0027): `FEEDSM_MANUTENCAO` (opcional, `true` liga a página `/manutencao` servida pelo `proxy.ts`). A lista executável fica em `.env.example` e `lib/env.ts`, comparados pelo teste CT-001.

### SD-067: regras do esquema (MVP)

- Variável marcada "Sim em P" é opcional no Zod e exigida por `superRefine` quando `VERCEL_ENV === 'production'`, com mensagem que diz qual falta e onde cadastrar, nunca o valor (template `env.ts` da skill).
- `NEXT_PUBLIC_` só nas duas do Supabase e em `NEXT_PUBLIC_SITE_URL` (skill R1). `scan-secrets.sh` reprova `NEXT_PUBLIC_` seguido de `SECRET`, `TOKEN`, `CHAVE`, `SENHA`, `PASSWORD`.
- `FEEDSM_PERMITE_DEMO` é `z.enum(['true','false'])`, transformado em booleano; com `true` em P, o build passa mas o painel mostra o aviso permanente "Instalação com modo demonstração permitido" (R-005).
- `POSTGRES_URL` e `FEEDSM_INTEGRACAO_POSTGRES_URL` recusam a porta 5432 quando `VERCEL_ENV` é `production` ou `preview`. Em desenvolvimento com Supabase local (P-020), a regra não se aplica, porque a porta do pooler local é outra.
- `.env.example` tem exatamente as chaves do esquema, com placeholder obviamente falso (CT-BOOT-004).

### SD-068: scripts do `package.json` (MVP)

Acréscimo da fundação (ADR 0027): `typecheck`. `test:e2e` entrou com a primeira tela (spec 0015) e `instalacao:conferir` com o provisionamento (spec 0020).


Os da skill (`dev`, `build`, `lint`, `test`, `test:integration`, `check:env`, `prebuild`, `db:migrate`, `db:migrate:conferir`, `db:status`, `db:reset:local`, `db:seed`, `db:seed:exemplos`) mais:

| Script | Comando proposto |
| --- | --- |
| `test:e2e` | `playwright test tests/e2e` |
| `test:rls` | `vitest run tests/rls` (Supabase local) |
| `db:tipos` | `supabase gen types typescript > types/banco.ts`, sem `--local` nem `--linked`, que estão depreciadas no CLI 3.x, cujo padrão já é o banco local (skill `bootstrap-do-ambiente.md`); opções a verificar com `--help` |
| `db:seed -- --projeto <ref> [--postgres <host:porta>] --link-em <arquivo>` | Primeiro administrador e espelho `permite_demo` (spec 0020); `--referencia` só avisa (os dados de referência vêm na migração) |
| `instalacao:conferir -- --projeto <ref>` | `node scripts/provisionar/conferir-instalacao.ts` (PV-15, MVP mínimo, spec 0020): só leitura, pela `POSTGRES_URL` do `.env.local` (desenvolvimento); numa instalação, pelo `conferir.env` com `env -i` (docs/provisionamento.md, passo 7). `--postgres <host:porta>` quando a URL do Postgres não é do Supabase (seção 17) |

Nenhum script leva `--yes`; nenhum alcança produção (skill R10).

## 5. Critérios de aceite

> **Dado** o mapa `lib/rotas.ts` e a pasta `app/`,
> **Quando** a CI roda o teste de rotas,
> **Então** toda pasta de rota está em português, minúsculas e kebab-case, nenhuma página fica sob `/api/`, e toda entrada de `rota()` aponta para uma pasta que existe.

> **Dado** o link `/portal/central-de-ti/itens/acesso-ao-erp` guardado por Marina Costa,
> **Quando** ela o abre,
> **Então** recebe 301 para `/portais/central-de-ti/itens/acesso-ao-erp`.

> **Dado** a agente Juliana Prates recebendo no Teams o card do INC0004513 com o botão "Assumir",
> **Quando** o pré-visualizador do Teams abre o link e, depois, ela clica,
> **Então** a pré-visualização não altera o registro, e o registro só muda quando Juliana confirma na página `/incidentes/INC0004513/assumir`.

> **Dado** um build de Production sem `FEEDSM_INTEGRACAO_POSTGRES_URL`,
> **Quando** o `prebuild` roda `lib/env.ts`,
> **Então** o build falha com a linha "FEEDSM_INTEGRACAO_POSTGRES_URL: não definida" e as instruções de cadastro, sem imprimir valor nenhum.

> **Dado** `POSTGRES_URL` apontando para a porta 5432 e `VERCEL_ENV=production`,
> **Quando** `npm run check:env` roda,
> **Então** a validação falha com "POSTGRES_URL precisa usar o pooler na porta 6543".

## 6. Divergências encontradas e como foram unificadas

| Onde | Divergência | Unificação |
| --- | --- | --- |
| `03-regras-de-negocio/catalogo-e-carrinho.md` e pedido da Fase 2 | `/portal/<slug>` (singular) | `/portais/<slug>`, como no RF e no painel (convenção 6 da R15), com 301 |
| RF | `/portais/central-ti` e `/portais/central-de-ti` | `central-de-ti` |
| RF | `/portais/central-de-ti/catalogo/acesso-ao-erp` como item | Item em `itens/<item>`; `catalogo/<categoria>` é a categoria |
| Pedido da Fase 2 | `/carrinho`, `/minhas-requisicoes` soltos | Sob o portal; `minhas-solicitacoes` |
| Pedido da Fase 2 | `/fila` | `/filas` (RF), com 301 |
| RF | `/busca?termo=` | `/buscar?termo=` |
| RF, 06-acessos, 05-dados, 07-integracoes | `/meu-perfil`, `/minha-conta/seguranca`, `/meus-dados`, `/perfil/vincular-slack` | Tudo sob `/meu-perfil` |
| 07-integracoes | `?codigo=` na URL de vínculo | Fragmento `#c=` (SD-063) |
| 07-integracoes | `/incidentes/INC0004513/assumir` | Mantida como página de confirmação (SD-062) |
| 08-processos/processos-de-atendimento | `/api/integracoes/entrada/alertmanager-producao` | `/api/v1/webhooks/entrada/whk_...` |
| 08-processos/operacao-e-runbooks | `/api/agendador/sla`, `/api/agendador/notificacoes`, `/api/agendador/demo-reset`, `CRON_SECRET` | Jobs sem rota (`tique`, `reset_demo`), conforme ADR 0020 |
| 06-acessos | `/cadastro` | Sem rota de cadastro aberto (ADR 0019) |
| 06-acessos/painel | `/grupos/<id>` | `/administracao/grupos/<id>` |
| Todos | Nenhuma rota para SCTASK, ITASK, PTASK, CTASK | `/tarefas/<numero>` |
| Provisionamento §6 x 07-integracoes x CTRL-018 | `FEEDSM_CHAVE_CIFRAGEM` x `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` | `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` |
| Provisionamento §6 | Falta `FEEDSM_INTEGRACAO_POSTGRES_URL` | Acrescentar |
| Provisionamento §6 | `SLACK_*`, `TEAMS_APP_*`, `ADMIN_SENHA_INICIAL` | Fora do ambiente (SD-066) |
| Provisionamento §6 | `SUPABASE_SECRET_KEY` usada pela entrada de integrações | Só jobs e seed (SD-007, ADR 0008) |
