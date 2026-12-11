# Instruções para agentes de IA: FeedSM

Este arquivo é a memória que a próxima sessão não tem.

## Siga o padrão de desenvolvimento

Este projeto é construído sob o
**[Development Pattern for Web Apps](https://github.com/adrianorafael/development-pattern-for-web-apps)**.
Carregue essa skill antes de escrever, revisar, testar, publicar ou implantar qualquer
código aqui. As vinte e uma regras (R1 a R21) valem para toda mudança, inclusive as
"minúsculas". As que mais pesam aqui:

- **R1**: nenhum segredo, URL ou chave real no repositório.
- **R3**: spec antes do código, em `specs/<nnnn>-<slug>.md`, com portão de aprovação.
- **R4**: nunca inventar API de Next.js, Supabase ou Vercel: conferir em `node_modules/**/*.d.ts`, em `node_modules/next/dist/docs/` ou na doc oficial, e marcar "a verificar" o que não deu para conferir.
- **R10**: toda migração compatível com a versão anterior do código.
- **R17**: texto em português do Brasil, **sem travessão** (U+2014 e U+2013) em nada: código, comentários, docs, mensagens. Confira com `LC_ALL=C.UTF-8 grep -rnP "[\x{2014}\x{2013}]" --exclude-dir=node_modules --exclude-dir=.git .`
- **R18**: nenhuma atribuição de IA em commit, pull request, README ou código. O hook `commit-msg` recusa.
- **R19**: quem escreve não aprova.

**Código sem documentação atualizada não está concluído** (R13): comentários, TSDoc, README, `.env.example`, `docs/`, CHANGELOG e `git grep` por cada nome alterado.

## Este projeto especificamente

| | |
| --- | --- |
| **Stack** | Next.js 16.5 (App Router) + React 19.3 + Tailwind 4.3 + Supabase, na Vercel. TypeScript 6.0 e ESLint 9 por faixa de peer dos plugins (ver CHANGELOG) |
| **Nível de segurança (R7)** | **N3** (P-001): dados pessoais de terceiros e de infraestrutura. Squad de oito papéis e revisor humano no portão de release; com uma pessoa só, risco aceito R-004 |
| **Documentação de produto** | `docs/` (índice em `docs/00-controle/README.md`). `docs/00-controle` e `docs/11-design` só se editam com pedido explícito |
| **Banco** | Supabase. `supabase/migrations/` é a fonte canônica (spec 0002); `docs/05-dados` é referência histórica. Ainda não há projeto hospedado |
| **Autorização** | RLS em toda tabela de `public` **e** conferência no servidor (CTRL-001) |
| **Versão** | campo `version` do `package.json` |
| **Configuração** | `lib/env.ts` valida (SD-066, SD-067); `.env.example` lista; valores no painel da Vercel |
| **Scanners** | Os quatro em `scripts/scan/`, cópia adaptada dos da skill (ver "Armadilhas") |
| **Hooks** | Versionados em `.githooks/`. Instale só neste repositório: `git config core.hooksPath .githooks`. Nunca mexa na configuração global do git |

## Convenções deste repositório

- Nomes de tabelas, colunas, funções, variáveis e arquivos em **português**.
- Camadas da ADR 0025: `app/` (Route Handlers, páginas, Server Actions) chama `lib/casos-de-uso/`; o caso de uso recebe um `ContextoExecucao` (SD-006) com `dados` criado por `criarAcessoDados(cliente)`; `lib/dominio/` é puro (não importa Next, Supabase nem `lib/dados`); só `lib/dados/` fala com o banco. O lint recusa as importações erradas.
- No lugar do `lib/db.ts` da skill: `lib/dados/` (consultas) e `lib/supabase/servidor.ts` (cliente com a chave publishable e cookies). Cliente admin e secret key só em jobs, scripts e `lib/supabase/admin.ts` (spec 0012), que só `lib/casos-de-uso/jobs/dependencias.ts` monta.
- Nenhum `process.env` fora de `lib/env.ts` (CT-031). Variável nova entra no esquema, no `.env.example` e no painel no mesmo commit.
- Servidor usa `getClaims()`, nunca `getSession()` (CTRL-024, CT-033).
- Log só por `lib/observabilidade` (`log.info('modulo.acao', {...})`), com a lista fechada de campos da SD-080. `console` é recusado pelo lint fora dali.
- URLs internas só por `rota()` de `lib/rotas.ts` (SD-065). Rota renomeada mantém 301 em `next.config.ts`.
- Interceptação em `proxy.ts` (Next 16): correlação, nonce de CSP, manutenção e renovação da sessão (`lib/supabase/proxy.ts`). O proxy não barra nada.
- Autorização em `lib/sessao.ts`: toda página e Server Action com sessão começa por `exigirSessao`, `exigirPapel` ou `exigirAdministracao` (404 em `/administracao`). Papel e lote vêm SEMPRE de `public.minha_autorizacao()`, nunca de `app_metadata` nem `user_metadata` do JWT (CT-A04 recusa a leitura).
- Limite de taxa só por `lib/dados/limite.ts` (Postgres, `public.eventos_limite`), nunca em memória. IP do cliente só por `lib/seguranca/ip.ts`.
- `forbidden()` depende de `experimental.authInterrupts` em `next.config.ts` (spec 0003).
- Migrações em `supabase/migrations/<AAAAMMDDHHMMSS>_<verbo>_<objeto>.sql`, por `npx supabase migration new`, tabela nova com RLS no mesmo arquivo, nunca editar migração aplicada. `supabase/config.jsonc` (formato do CLI 3.5.0), não `config.toml`.
- Testes unitários em `tests/unit/`, do desenvolvedor; integração em `tests/integration/` e `tests/rls/`, do QA. Casos numerados nas specs (`CT-nnn`, `CT-Bnn`, `CT-Ann`, `CT-Snn`, `CT-Inn`). Cliente do Supabase simulado em `tests/unit/apoio/supabase-falso.ts`; repositório do papel de integração em `tests/unit/apoio/integracao-falsa.ts`.
- `package-lock.json` versionado; `npm ci` na CI; versões exatas; pacote novo conferido com `npm view`.

## Armadilhas já encontradas aqui

- `scan-linguagem.sh` da skill tem travessões literais no próprio código; a cópia daqui usa `$'\xe2\x80\x94'` e `$'\xe2\x80\x93'`.
- `scan-secrets.sh` acusa todo `.sql` versionado; a cópia daqui respeita `.secretscanignore` também nessa conferência. Cada caminho ignorado tem o motivo escrito (personas, e-mails e IPs fictícios da documentação).
- `scan-doc-sync.sh` da skill acusava "migração destrutiva" por qualquer `delete from` do diff (testes, QA, limitador); a cópia daqui olha só `supabase/migrations/` (ADR 0027, item 13; `tests/unit/scan-doc-sync.test.ts`).
- A CSP com nonce só funciona com renderização dinâmica: `app/layout.tsx` chama `await connection()`.
- `scripts/seed.ts` roda direto no Node (remoção de tipos): sem o apelido `@/`, sem `lib/env.ts` e só com sintaxe de tipo apagável.
- O ensaio do banco (`qa/banco/rodar.sh`) roda com stubs do Supabase: papéis, Storage, Realtime e gancho de token reais ficam a verificar num projeto.
- Todo registro nasce no estado inicial do tipo e só muda de estado pelas arestas de `public.transicoes_estado` (spec 0004), inclusive como dono: fixture que precisa de um INC em atendimento insere `novo` e faz a transição na mesma transação. O grafo é o de `lib/dominio/registros/maquina.ts`; mudar um exige mudar o outro (`tests/unit/registros-paridade.test.ts`).
- postgres.js com `${JSON.stringify(x)}::jsonb` manda o parâmetro como `json` e o banco grava uma string JSON: use `::text::jsonb` (lib/dados/filas.ts). `bigint` volta como texto: passe por `Number`.
- Num módulo `'use server'` todo export precisa ser função assíncrona: helper síncrono das ações fica fora (lib/casos-de-uso/jobs/registros-afetados.ts).
- A porta TypeScript do relógio (`lib/dominio/sla/`) e o SQL de `privado.somar_minutos_uteis`, `minutos_uteis_entre` e `aplicar_evento_relogio` são provados pelas mesmas fixtures (`tests/fixtures/sla-casos.json`, lidas por `tests/unit/sla-paridade.test.ts` e por `qa/banco/sla.sql`): mudar um exige mudar o outro.
- RPC `security invoker` que insere em `tarefas` não usa `returning`: a política de leitura relê a linha por função, que não a enxerga no mesmo comando. O id vem de `currval(pg_get_serial_sequence('public.tarefas', 'id'))`.
- No `qa/banco`, `teste.ok('X', f() = 1 and g())` não garante a ordem: o Postgres pode avaliar `g()` antes de `f()`. Guarde o resultado da chamada com `set_config('int.x', ..., true)` e confira depois. Verificação dentro de transação com `rollback` some de `teste.r`: termine com `commit`. Cada arquivo do ensaio usa um prefixo de UUID próprio nas fixtures (`d1000000-...` em `integracoes.sql`) para não colidir com os outros.
- A API e o webhook (spec 0006) autenticam na mesma transação do efeito (`lib/dados/integracao.ts`): nunca chame a conexão de fora dentro do callback de `sql.begin` (com `max: 1`, trava esperando a si mesma).
- O formulário do item tem duas portas, `lib/dominio/catalogo/formulario.ts` e `privado.validar_respostas` (spec 0007), provadas pelas mesmas fixtures (`tests/fixtures/formulario-casos.json`, lidas por `tests/unit/catalogo-paridade.test.ts` e por `qa/banco/catalogo.sql` CAT01): mudar uma exige mudar a outra. Variável sem `tipo` vale `texto` nas duas (definições antigas).
- A submissão revalida cada linha contra a versão VIGENTE do formulário (RN-064), não a da linha: fixture de carrinho precisa das respostas da versão atual (ver a linha do R026 em `qa/banco/ataques/ataques.sql`).
- Fixture JSON com e-mail escreve `@` como `\u0040`: o `scan-secrets.sh` do pre-commit lê o conteúdo staged e não respeita `.secretscanignore` nesse modo.
- Dias úteis de reabertura (PEND-027) vêm de `privado.dias_uteis_entre` pelo calendário do RITM, no contexto (`dias_uteis_desde_termino`); a porta `diasUteisEntre` em `lib/dominio/sla/calendario.ts` é provada pelo bloco `dias_uteis` de `tests/fixtures/sla-casos.json`.
- O cliente do Supabase tipado não cabe num tipo estrutural de `from()` (TS2589): `lib/dados/catalogo.ts` declara `from(tabela): unknown` e estreita por dentro.
- Tabela nova legível pela sessão precisa das restritivas `<tabela>_mfa` e `<tabela>_demo_isolado` na mesma migração: a bateria recusa (w014k, x014p). O laço da migração 20261205120900 só cobriu as tabelas daquela época (spec 0008, desvio 1).
- O corte de retenção tem duas portas, `cortePara` em `lib/dominio/lgpd/retencao.ts` e `privado.corte_por_prazo` (spec 0008), provadas pelas mesmas fixtures (`tests/fixtures/lgpd-casos.json`, lidas por `tests/unit/lgpd-paridade.test.ts` e por `qa/banco/lgpd.sql` LGP01): mudar uma exige mudar a outra.
- Registro ou perfil com `anonimizado_em` grava trilha redigida (`acao = 'lgpd.redigido'`, sem `antes`, só as chaves em `depois`) pela migração 20261208100100; a linha antiga nunca muda e quem a lê passa por `privado.mascarar_carga_auditoria` (ADR 0033 proposta). `carimbar_transicao` reescreve `fechado_em` em todo update: no ensaio, a retenção de registros vencidos roda com `p_agora` adiantado, nunca com `fechado_em` forjado.
- Num arquivo do ensaio, `teste.como(...)` grava os claims na sessão e `reset role` não os apaga: antes de verificar "sem sessão" ou "como sistema", limpe com `select set_config('request.jwt.claims', '', false)`.
- A política `tarefas_insert_integracao` pede `incidentes:escrever` e solicitante também para o webhook: origem de webhook sem os dois falha toda entrega.
- As regras de problema e mudança (spec 0009) têm duas portas: o risco, a janela, o plano e o resultado do nível em `lib/dominio/mudancas/` e em `privado.pontuar_risco`, `faixa_risco`, `janelas_sobrepoem`, `plano_aprovacao_mudanca` e `resultado_nivel_mudanca`, provadas pelas mesmas fixtures (`tests/fixtures/mudancas-casos.json`, lidas por `tests/unit/mudancas-paridade.test.ts` e por `qa/banco/problemas-e-mudancas.sql` MUD01); as guardas de avanço em `lib/dominio/{problemas,mudancas}/guardas.ts` e nos gatilhos de 20261209100100. Mudar uma exige mudar a outra.
- Num gatilho `before` que recusa com 23514, o WITH CHECK da RLS roda depois: o ataque pela Data API recebe 23514, não 42501 (MUD03b).
- Fixture que insere CHG padrão precisa de modelo ativo (`public.modelos_mudanca`); a CHG normal só chega a `agendada` pelo efeito do conjunto de aprovações aprovado, nunca por update direto, nem como dono (Prova 11).
- Ataque que, se passar, mudaria o estado das verificações seguintes vai num `do $x$ ... raise exception ... $x$` (MUD13): com a guarda sabotada pela prova, só a verificação do ataque falha.
- `public.contexto_de_problema` e `contexto_de_mudanca` são lidos por esquema Zod estrito (`lib/dados/problemas.ts`, `lib/dados/mudancas.ts`): chave nova na RPC exige a chave no esquema no mesmo commit, senão a ação falha com `falha_de_dependencia`.
- A base de conhecimento (spec 0010) tem duas portas provadas pelas mesmas fixtures (`tests/fixtures/conhecimento-casos.json`, lidas por `tests/unit/conhecimento-paridade.test.ts` e por `qa/banco/conhecimento.sql` KB01): o grafo do artigo, o termo de busca, o slug, a normalização do texto e as referências a artigos numa nota. Mudar uma exige mudar a outra. Texto longo na fixture vai como `{ "repetir": "...", "vezes": n }`: o arquivo inteiro passa ao `psql -v`, que não aceita argumento acima de 128 KB.
- O corpo do artigo é Markdown guardado como texto; o HTML só sai de `lib/dominio/conhecimento/markdown.ts`, na leitura, com escape completo. Nunca devolva `corpo` cru para a página. A sessão não grava nas tabelas da base: toda escrita é RPC `security definer` (ADR 0035 proposta).
- Uma sabotagem da leitura de artigos também derruba as verificações antigas do REV-005 (R005b, S005a, S005b, w005a, w005d): a Prova 12 as espera junto com KB07a e KB07d.
- As regras de pessoas e grupos (spec 0011) têm duas portas: a combinação de papéis, o ciclo de gestores e a hierarquia do grupo em `lib/dominio/administracao/` e em `privado.papeis_combinam`, `gestor_cria_ciclo` e `hierarquia_de_grupo_valida`, provadas pelas mesmas fixtures (`tests/fixtures/administracao-casos.json`, lidas por `tests/unit/administracao-paridade.test.ts` e por `qa/banco/administracao.sql` ADM01). Mudar uma exige mudar a outra. A combinação de papéis não tem gatilho em `papeis_usuario` (derrubava o REV-029): só a RPC e o `check` do convite a conferem.
- O corte de sessões (RF-349) mora em `privado.usuario_ativo()`: a sessão vale só se começou depois de `perfis.sessoes_encerradas_em`, pelo menor `timestamp` do claim `amr` ou por `auth.sessions` (claim `session_id`), e falha fechada sem início. Toda RPC que tira acesso chama `privado.cortar_sessoes`. No ensaio, `teste.como_sessao(uid, inicio, sessao)` monta o claim; o stub de `auth.sessions` está em `qa/banco/stubs.sql`. A Prova 13 espera exatamente ADM14a a ADM14d.
- O método `password` no `amr` de uma fixture SQL e os e-mails em testes TypeScript são acusados pelo `scan-secrets.sh` do pre-commit (conteúdo staged): marque a linha com `scan-secrets:allow (motivo)`.
- Tarefa de tipo com extensão (incidente) inserida numa fixture precisa da extensão na mesma transação (`begin ... commit`): a conferência `conferir_extensao_tarefa` é adiada para o fim dela.
- O Auth Admin só é chamado pelas etapas `contas` e `retencao` do tique, pelo adaptador `lib/supabase/admin.ts` (`PortaContasExterna`, `PortaLgpdExterna`; spec 0012). Requisição de pessoa nunca fala com o Auth: a RPC grava o pedido em `convites_usuario` ou `pendencias_contas` e o tique entrega. Tipo novo de pedido entra em `privado.reservar_pedidos_de_conta` e no `switch` exaustivo de `jobs/contas.ts`; `privado.reservar_pendencias_contas` fica só com `banir` e `desbanir` (o código da 0.10.0 não sabe os outros). O comportamento real do Auth (reenvio, `email_exists`, troca segura de e-mail, fatores `@experimental`) está a verificar num projeto (PEND-060). Runbook: RB-14.
- `perfis.email` segue o Auth pelo gatilho `trg_auth_users_sincronizar_email` em `auth.users` (spec 0012): a troca pedida pelo administrador só aparece no perfil quando a pessoa confirma. O gatilho pula o endereço `anonimizado+...` e o e-mail de outro perfil. No projeto hospedado, o gatilho em `auth.users` depende do dono das migrações (a verificar).
- `privado.executar_retencao` e `privado.anonimizar_titular` foram recriadas por cópia inteira do corpo (20261212100200 e 20261212100300): mudar uma exige partir da última cópia, não da migração da spec 0008. A anonimização limpa também departamento, localização, corte de sessões, convites (pelo id e pelo e-mail antigo) e trocas pendentes; a Prova 14 espera exatamente CNT14a a CNT14f.
- `desativar_usuario` repassa as aprovações antes de contar as pendências: `aprovacoes_pendentes` da resposta são as que ficaram sem substituto. O substituto sempre substitui quando existe (o efeito do nível só roda numa decisão), e sem substituto a APR continua pendente com aviso aos administradores (spec 0012, divergências 1 a 3).
- No `contas.sql`, o e-mail de fixture sai de `teste.em('nome')` (com `chr(64)`, no schema `teste` e executável por todos): `pg_temp` não é visível para `authenticated`, e o `@` literal num `.sql` staged é acusado pelo `scan-secrets.sh`. Linha de SQL com o padrão `anonimizado+%@feedsm.invalid` leva `scan-secrets:allow`.
- As regras de configuração (spec 0013) têm duas portas: o valor do parâmetro, a matriz completa, a hierarquia de categoria e a avaliação do checklist de go-live em `lib/dominio/configuracao/` e em `privado.parametro_invalido`, `matriz_prioridade_valida`, `hierarquia_de_categoria_valida` e `avaliar_go_live`, provadas pelas mesmas fixtures (`tests/fixtures/configuracao-casos.json`, lidas por `tests/unit/configuracao-paridade.test.ts` e por `qa/banco/configuracao.sql` CFG01). Chave nova de `parametros` só por migração e com a regra nas duas portas: o gatilho `trg_parametros_conferir` recusa chave sem regra, também para o dono (Prova 15, CFG03a a CFG03f).
- `instalacao` é legível por `anon` e por todo logado sem a restritiva do lote: coluna nova com uuid ou referência a `perfis` derruba o x014p. Quem concluiu o go-live fica só na trilha.
- Migração nova não recria função que uma prova anterior sabota ou remove (`privado.registrar_auditoria` da Prova 10, `usuario_ativo` da 13, `anonimizar_titular` da 14): a prova voltaria a passar sem a correção. Por isso a trilha das tabelas com chave por código (`estados_por_tipo`, `motivos_espera`, `codigos_resolucao`, `confirmacoes_go_live`) grava `registro_id = '?'` (spec 0013, desvio).
- Segredo recuperável (URL do Teams e os próximos) só por `lib/cifragem.ts` (ADR 0023): AAD `<tabela>:<coluna>:<id>`, bytes para a RPC como `\x<hex>` (a verificar num projeto), versão 1 até o job `recifrar_segredos`. A RPC grava cifrado, nonce, versão e os quatro últimos caracteres; nenhuma devolve o valor, e as colunas ficam fora do grant de leitura.
- Fato que decide segurança no banco nunca vem de parâmetro de quem chama, nem de administrador: a Data API aceita qualquer valor. O "permite demonstração" do checklist de go-live é `instalacao.permite_demo` (sem grant para a sessão, gravado no provisionamento como `demo_dedicada`); `p_permite_demo` das RPCs ficou só por R10, sem efeito (CFG12, Prova 16).
- `qa/banco/configuracao.sql` roda por último: conclui o go-live, que muda a instalação para sempre. Arquivo novo do ensaio entra antes dele.
- As regras de saída (spec 0014) têm duas portas: o destino do webhook e o IP reservado em `lib/dominio/integracoes/saida.ts` e `lib/dominio/enderecos.ts` e em `privado.url_de_saida_invalida` e `ip_reservado`; o modelo de mensagem em `lib/dominio/notificacoes/modelos.ts` e em `privado.modelo_invalido`. Provadas pelas mesmas fixtures (`tests/fixtures/saida-casos.json`, lidas por `tests/unit/saida-paridade.test.ts` e por `qa/banco/saida.sql` SAI01). O TypeScript confere a URL já normalizada pelo `URL` do WHATWG; o SQL, a forma normalizada. Os gatilhos `trg_webhooks_saida_conferir` (Prova 17) e `trg_modelos_mensagem_conferir` valem também para o dono.
- O AAD do segredo do webhook de saída é `webhooks_saida:segredo_cifrado:<identificador>`, um UUID gerado pela Server Action antes do insert (o id só existe depois), e o segredo anterior da rotação usa o mesmo AAD. Coluna cifrada nova entra no `switch` exaustivo de `aadDoSegredo` (`lib/casos-de-uso/jobs/segredos.ts`) e em `privado.segredos_a_recifrar` e `regravar_segredo`, juntos.
- O destino do webhook passa pelo DNS só no servidor: `conferirDestino` na Server Action e `postarConferido` (`lib/integracoes/http/saida.ts`) a cada entrega, com a conexão fixada no endereço conferido pela opção `lookup` de `https.request`. Nunca use `fetch` para destino que veio do administrador.
- Entrega reservada que o prazo do tique não alcançou volta com `concluir_entrega_webhook(..., 'devolvida', ...)`: sem gastar a tentativa e sem contar falha seguida. As funções dos jobs usam a mesma conexão (`conexaoDosJobs()` em `lib/dados/filas.ts`).
- Fixture JSON com IP de faixa reservada (o `scan-secrets.sh` acusa IPv4 privado no conteúdo staged) leva o campo `"nota": "scan-secrets:allow (motivo)"` na mesma linha do objeto: um objeto por linha em `tests/fixtures/saida-casos.json`.
- Função `stable` (ou a consulta de fora) no mesmo comando de um `insert`/`update` volátil não enxerga o efeito dele: no ensaio, guarde o resultado da chamada com `set_config` num comando e confira no seguinte (CAN03, CAN05).
- O canal do Teams do grupo (spec 0016) sai pela fila com `destino = 'grupo:<id>'` e `destinatario_id` nulo. Quem recebe vem de `privado.destinos_de_canal` (eventos do grupo em `grupos.canal_eventos`, nunca nota privada, grupo inativo ou de demonstração); a URL cifrada só sai por `privado.canal_teams_para_envio` no envio. O gatilho `trg_fila_envios_conferir_canal` recusa a linha fora disso também para o dono (Prova 18). As famílias de variáveis e a renderização têm duas portas (`lib/dominio/notificacoes/modelos.ts` e `privado.variaveis_da_familia`, `renderizar_modelo`), provadas por `tests/fixtures/canais-casos.json` (`tests/unit/canais-paridade.test.ts` e `qa/banco/canais.sql` CAN01).
- O limite do canal (3 por segundo por URL, RN-594) passa por `lib/dados/limite.ts` com a chave `sha256` da URL; sem vez, a linha volta como `sem_provedor` sem gastar tentativa.
- Coluna cifrada com a chave de dados entra no `switch` de `aadDoDadoCifrado` (`lib/casos-de-uso/jobs/dados-cifrados.ts`) e em `privado.dados_a_recifrar` e `regravar_dado_cifrado`, juntos (etapa `dados_cifrados`, `FEEDSM_VERSAO_CHAVE_DADOS`).
- `privado.avisar_pessoas` também enfileira e-mail (`privado.enfileirar_aviso_por_email`, modelo `aviso_conta_email`); desde 20261217100500 ela só chama `privado.avisar_pessoas_com_tipo` com `conta.aviso`. `public.desativar_usuario` e `privado.desativar_webhook_por_falhas` foram recriadas por cópia inteira em 20261216100200: mudar uma exige partir dessa cópia. Grupo inativo recusa tarefa nova: fixture desativa o grupo depois de inserir.
- O limite de 20 e-mails por hora (spec 0017) é o gatilho `trg_fila_envios_vigiar_limite_de_email`: os gatilhos `before` da mesma tabela rodam em ordem alfabética, e o nome faz o limite rodar depois de `trg_fila_envios_sem_nota_privada`. Gatilho novo em `fila_envios` que mude o estado precisa de nome que o ponha antes do limite. A 21ª linha que conta vira `retida`; a etapa `resumos_email` junta as retidas de cada hora fechada num resumo de `id_evento` determinístico (`md5('resumo:' || endereço || ':' || hora)`) e as marca `resumida`. Isenção nova entra em `privado.email_conta_no_limite`; aviso da administração que não pode esperar sai por `privado.avisar_pessoas_com_tipo` com tipo próprio (`conta.seguranca`, `aprovacao.repassada`), nunca por sobrecarga de `avisar_pessoas` (ambígua). Fixture do ensaio com mais de 20 e-mails para o mesmo endereço na mesma hora vê as linhas a partir da 21ª `retida`.
- Últimas cópias inteiras (0.16.1, mudar uma exige partir dela): `public.enviar_teste_modelo` e `enviar_evento_teste_webhook` em 20261217100400; `privado.email_conta_no_limite`, `avisar_pessoas`, `public.definir_papeis_usuario` e `privado.repassar_aprovacoes` em 20261217100500; `privado.vigiar_limite_de_email` em 20261217100800; `public.reenviar_envio` em 20261217100900; `privado.gerar_resumos_email` em 20261217101000; `privado.regra_casa` em 20261217101100.
- A conta do limite (0.16.1) mora numa função só, `privado.motivo_de_retencao_de_email`, usada pelo gatilho, pelo reenvio e pelo tique; a trava por endereço (`privado.travar_endereco_de_email`) nunca espera: `pg_try_advisory_xact_lock` por até 1 s, no máximo uma espera por transação, e, sem ela, a linha fica `retida` com `limite_trava_ocupada`, que `privado.gerar_resumos_email` decide de novo antes de resumir. Nunca troque por `pg_advisory_xact_lock`: duas transações com os mesmos endereços em ordem inversa fazem deadlock (Prova 23). A conta depende de READ COMMITTED (instantâneo novo depois da trava, função volátil); fora dele a linha é retida por trava ocupada. Trava nova que espera, no mesmo caminho, volta a abrir o ciclo.
- O que o gatilho do limite garante, também para o dono: toda linha de e-mail inserida `pendente` ou `falhou` passa pela conta da hora da própria `criado_em`. O dono que grava `criado_em` retroativo coloca a linha numa hora passada (nenhuma função faz isso; o ensaio usa para fixar as horas). O reenvio de e-mail muda a `criado_em` para agora, para contar como envio novo. A Prova 19 remove as duas migrações do gatilho (`20261217100200` e `20261217100800`).
- O `limites-e-regras.sql` (LIM14) abre duas conexões de verdade pelo `dblink` (contrib do Postgres; a CI instala `postgresql-contrib-16`), com horas fixas e `lock_timeout` nas duas, para a trava que esperasse falhar em vez de travar o ensaio. As Provas 23 e 24 trocam `20261217100600` por uma trava que espera e por nenhuma; as Provas 21, 22, 25 e 26 removem uma migração cada, pela função `provar_sem` de `qa/banco/provar-regressao.sh`.
- As condições da regra de notificação (spec 0017) têm duas portas, `motivoDasCondicoes` em `lib/dominio/notificacoes/alcance.ts` e `privado.condicoes_de_regra_invalidas`, provadas pelas mesmas fixtures (`tests/fixtures/regras-casos.json`, lidas por `tests/unit/regras-paridade.test.ts` e por `qa/banco/limites-e-regras.sql` LIM01), e o gatilho `trg_regras_notificacao_conferir_condicoes` vale também para o dono (Prova 20). Mudar uma exige mudar a outra.
- `regra_em_json` e a leitura do webhook de saída são lidas por esquema Zod estrito pelo código da 0.15.0: o alcance da regra e os grupos do webhook têm RPCs de leitura próprias (`ler_alcance_regra_notificacao`, `ler_grupos_webhook_saida`). Coluna nova numa tabela lida por esquema estrito sai por leitura nova, nunca por chave nova na leitura antiga (R10). `privado.reservar_eventos` e `enfileirar_webhooks` foram recriadas por cópia em 20261217100100: mudar uma exige partir dessa cópia.
- Telas (spec 0015): a CSP bloqueia fora do `next dev` e `style-src` só aceita nonce. Nada de atributo `style` (nem `style={{...}}`), `next/image` (grava `style="color:transparent"`; use `<img>` com o `eslint-disable` explicado), `next/font` (grava `<style>` sem nonce; as fontes são `@font-face` em `app/globals.css`) nem script inline (o tema vem do cookie `feedsm-tema` lido no layout). `tests/unit/telas-tema.test.ts` recusa; o e2e conta as violações.
- Valor visual só pelo bloco `@theme` do handoff, copiado sem mudança na seção A de `app/globals.css` (CT-T01 compara com `docs/11-design/handoff.md`); a seção B repete as variáveis do escuro sob `prefers-color-scheme`. Utilitário do Tailwind (camada `utilities`) vence a classe de `@layer components`: não ponha `contents`, `hidden` ou `flex` numa tag cujo `display` a seção C troca por media query.
- O `error.tsx` de um segmento não pega o erro do layout do mesmo segmento, e o `notFound()` do layout sobe para a raiz: `app/error.tsx` e `app/not-found.tsx` existem para o Next não mostrar a página padrão (estilo inline, recusado pela CSP). `notFound()` numa página sob `loading.tsx` sai com status 200 e `noindex`.
- Formulário que chama Server Action e precisa manter o que a pessoa digitou quando o servidor recusa usa `onSubmit` com `preventDefault` e `startTransition(() => despachar(fd))`: com `<form action>`, o React 19 limpa os campos. Função não passa de Server para Client Component: passe o slug e chame `rota()` no cliente.
- A sessão e a moldura do portal são lidas uma vez por requisição por `sessaoDoPortal` (`React.cache` em `app/(publico)/portais/[portal]/_sessao.ts`), no layout e na página.
- O e2e (`npm run test:e2e`) faz `next build` com `NEXT_PUBLIC_SUPABASE_URL` do Supabase falso e sobrescreve `.next/`; o cookie de sessão é o do `@supabase/ssr` (`sb-127-auth-token`, `base64-` mais JSON em base64url) com um JWT ES256 assinado pela chave do JWKS falso. Formato novo numa RPC ou tabela lida pelas telas exige o formato no falso (`tests/e2e/supabase-falso.mjs`).
- O foco no `h1` na troca de rota (`components/portal/foco-no-titulo.tsx`) espera o título fora de `[data-esqueleto]`: um `loading.tsx` que desenha título fixo põe o título dentro do `Esqueleto` (prop `cabecalho`), senão o foco vai para ele e se perde quando o conteúdo chega. `loading.tsx` e `error.tsx` só da lista de Minhas solicitações moram no grupo `minhas-solicitacoes/(lista)/`, para não valerem no pedido.
- Telas de entrada (spec 0018) moram em `app/(acesso)/` com o layout próprio (painel da marca); nelas o foco inicial vai ao primeiro campo (`autoFocus`), não ao `h1`. O endereço de volta só passa por `destinoDeVolta` (`lib/rotas.ts`): o proxy grava o caminho em `x-feedsm-caminho`, `exigirSessao` o leva em `?voltar=`, e as ações redirecionam para ele. Tela de entrada nova entra em `TELAS_DE_ENTRADA`, senão a volta pode apontar para ela. `/entrar` não redireciona quem tem sessão: conta sem perfil ativo entraria em laço.
- O link de recuperação chega por `/confirmar-acesso` (Route Handler GET, `exchangeCodeForSession` ou `verifyOtp` com `token_hash`); o `redirect()` dentro dele leva os cookies da sessão nova. O modelo de e-mail e as Redirect URLs do projeto estão em `docs/manutencao.md` (a verificar).
- O e2e sobe um Postgres 16 local temporário (initdb do sistema, como `user postgres` quando roda como root) só com `public.eventos_limite`, porque o login passa pelo limite de taxa em `lib/dados/limite.ts`; sem ele, o login falha fechado. O Auth falso conhece três pessoas (`EMAILS`, `SENHA_E2E`): Carla sem MFA, Marcos com fator (`CODIGO_TOTP_E2E`) e Pedro com troca pendente; o link `LINK_DE_RECUPERACAO_E2E` abre sessão de recuperação da Carla. O axe só roda com o `<title>` presente e parado (PEND-169).

## Comandos

```bash
npm ci
git config core.hooksPath .githooks
npm run dev
npm run lint && npm run typecheck && npm test && npm run build
npm run scan                     # os quatro scanners
NODE_PATH=<pasta do playwright> npm run test:e2e   # telas do portal contra um Supabase falso (spec 0015)
npm run db:ensaio                # migrações + 2203 verificações num Postgres 16 local
npm run db:ensaio:regressao      # vinte e seis provas: cada ataque falha sem a correção que testa
npm audit --omit=dev --audit-level=critical

# Com o Supabase CLI (exige Docker ou projeto vinculado)
npx supabase start && npm run db:reset:local
npm run db:tipos                 # types/banco.ts do banco local
npm run db:status                # supabase migration list --remote
npm run db:migrate:conferir      # supabase db push --remote --dry-run
```

## O que NUNCA fazer aqui

- Commitar `.env*` (fora `.env.example`), `.vercel/`, dumps ou `node_modules`.
- Desligar a RLS, pôr a secret key no cliente ou usar `--no-verify`.
- Rodar migração em produção sem backup conferido; rodar migração dentro do build; `supabase db reset --remote`.
- Pôr `--yes` num script do Supabase CLI ou trocar o vínculo para produção.
- Construir tela sem a spec e o design aprovados.
- Deixar `Co-Authored-By`, "Generated with" ou link de sessão entrar no histórico (R18).
