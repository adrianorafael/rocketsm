# Spec: Provisionamento de uma instalação e primeiro administrador

| | |
| --- | --- |
| **Spec** | `0020-provisionamento-e-primeiro-administrador` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 (desenvolvedor de plataforma, que também escreveu a spec e o ensaio, por pedido do orquestrador) |
| **Data** | 2026-12-12 |
| **Versão alvo** | 0.19.0; correções da revisão R19 na 0.19.1 (seção 15); correções baixas da reconferência na 0.19.2 (seção 16); correções da revisão da 0.19.2 na próxima versão (seção 17) |
| **Stack** | Node 22 (remoção de tipos), postgres 3.4.10, @supabase/supabase-js 2.120.0 (@supabase/auth-js 2.120.0), zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Fechar o que bloqueia o go-live do lado do provisionamento:

1. **PEND-210.** O seed do primeiro administrador. Desde a 0.18.2 (PEND-224), só a conta de origem `seed` conclui o bootstrap: sem o seed, a TELA-006 não é alcançada numa instalação nova e o go-live não fecha.
2. **PEND-096.** `instalacao.permite_demo` espelha `FEEDSM_PERMITE_DEMO`, gravado pelo provisionamento, sem grant à sessão.
3. **PEND-150** (acréscimo do orquestrador, base 270ec42). O RB-15 não tinha caminho para o único administrador bloqueado no segundo fator, que é a primeira administradora `seed` com MFA exigido.
4. **PEND-216 e PEND-203.** Um script de conferência dos pré-requisitos, só leitura (grants do papel de `POSTGRES_URL`, extensões, papel de integração, gancho de token, migrações, espelho), com a lista do que o banco não mostra (Site URL, Redirect URLs, modelos de e-mail com `token_hash`, SMTP, gancho ligado).
5. O runbook de provisionamento completo, passo a passo da primeira empresa (`docs/provisionamento.md`).

Princípio: **a barreira mora no banco**. O script é conveniência; quem tem a conexão do dono e chama a função sem ele é recusado do mesmo jeito.

## 2. O que já existe e não se repete

- ADR 0019 (primeiro administrador por seed, nunca senha em variável) e `docs/06-acessos-e-administracao/bootstrap-do-primeiro-admin.md` (RN-545 a RN-549).
- O link montado pelo FeedSM com o `hashed_token` (spec 0019, RF-G01; ADR 0044) e a página `/confirmar-acesso` (spec 0018), que decide o destino pelo estado da conta: a conta `seed` com a troca pendente vai a `/aceitar-convite` pelo link de `invite` ou de `recovery`.
- A TELA-006 (`/aceitar-convite` para a origem `seed`), `public.ler_meu_convite`, `public.registrar_aceite_da_politica` e `public.concluir_definicao_de_senha` (cópias vigentes de 20261218100500 e 20261218100600), que concluem o bootstrap só para a origem `seed`.
- `instalacao.permite_demo` (20261213100300) e o item `demonstracao_bloqueada` do checklist de go-live (`privado.fatos_go_live`, 20261213100400).

## 3. Fora de escopo (recortado, com pendência proposta)

- **`--recuperar-acesso`** (RN-549, todos os administradores sem acesso): fica para a spec da recuperação de emergência (PEND-236 proposta). O seed recusa criar administrador com o bootstrap concluído (PRV08).
- **`--com-exemplos`**: continua saindo com 2, recusado em Production (PEND-237 proposta).
- **`--referencia`**: só avisa; os dados de referência vêm na migração 20261205120700 (os feriados, o SLA e o catálogo inicial da seção 8 do provisionamento ficam com o administrador ou numa spec própria).
- **O e-mail do convite pelo provedor no seed.** O link sai num arquivo para o operador (RF-H05), não por e-mail: o provedor da instalação mora no banco, cifrado, e pode nem estar configurado no dia do provisionamento (P-282 proposta).
- **Ler a configuração do Auth (Site URL, Redirect URLs, modelos, gancho ligado, SMTP).** Exige a Management API com token de acesso pessoal; a conferência lista os itens como manuais (PEND-238 proposta).
- **Script `provisionar.ts` completo (PV-15, Fase 2).** Só a conferência mínima (`instalacao:conferir`).

## 4. Requisitos funcionais

### Seed do primeiro administrador (`npm run db:seed`)

- **RF-H01** O seed valida a própria entrada (esquema Zod, sem imprimir valores): `ADMIN_EMAIL`, `ADMIN_NOME` (padrão "Administrador"), `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL`, `POSTGRES_URL_NON_POOLING` (só ela desde a 0.19.1, sem recuo para a `POSTGRES_URL`), `FEEDSM_PERMITE_DEMO` (obrigatória) e `VERCEL_ENV`. Flags: `--link-em <arquivo>`, `--reenviar-convite`, `--referencia`, `--com-exemplos`. Recusa: saída 1, uma linha por problema.
- **RF-H02** Antes de falar com o Auth, o seed lê o estado por `privado.estado_do_provisionamento(email)`: a linha da instalação, o bootstrap, o espelho, a conta do Auth com o e-mail, se ela foi criada pelo seed, o perfil (origem, ativo, pendente, administrador) e quantos outros administradores ativos existem. Estado fora do esquema estrito: saída 1 ("confira se as migrações estão em dia").
- **RF-H03** Instalação livre (sem conta, sem administrador, bootstrap aberto): o seed abre o arquivo do link, pede `generateLink({ type: 'invite', email, options: { data: { nome, feedsm_origem: 'seed' }, redirectTo: <site>/confirmar-acesso } })`, grava o perfil e o papel por `privado.provisionar_primeiro_administrador(conta, nome)` e escreve no arquivo `<site>/confirmar-acesso?token_hash=<hashed_token>&type=invite`, montado por `linkDeAcesso` (`lib/dominio/link-de-acesso.ts`, o mesmo do tique). Nunca o `action_link`, nunca `inviteUserByEmail`. O link leva a `/confirmar-acesso`, que troca o hash por sessão no POST e manda a conta `seed` pendente à TELA-006. Desde a 0.19.1, logo depois do `generateLink`, o seed grava `app_metadata.feedsm_origem = 'seed'` por `updateUserById`, e na retomada e no reenvio confere que a conta devolvida é a do estado (seção 15).
- **RF-H04** `privado.provisionar_primeiro_administrador(usuario, nome)`, numa transação com a linha da instalação travada (`for update`, dois seeds em série): recusa (42501) com o bootstrap concluído, com perfil existente que não é o do seed pendente, com outro administrador ativo e com conta que o seed não criou (`privado.conta_criada_pelo_seed`: desde a 0.19.1, `raw_app_meta_data.feedsm_origem = 'seed'`, gravado pelo seed com `updateUserById` logo depois do `generateLink`, `invited_at` preenchido, `last_sign_in_at` vazio e senha vazia; seção 15) e, desde a 0.19.1, fora de READ COMMITTED (25000); recusa (22023) nome fora de 1 a 120 caracteres. Cria o perfil `origem = 'seed'`, `troca_de_senha_pendente = true`, com o e-mail lido de `auth.users` (nunca de parâmetro), e o papel `administrador`. A trilha vem dos gatilhos de `perfis` e `papeis_usuario`, com `ator_tipo = 'sistema'`. Reexecução com o perfil do seed pendente: `ja_existia`, nada muda.
- **RF-H05** Entrega do link: só num arquivo novo (`O_CREAT | O_EXCL`, modo 0600), fora do repositório, numa pasta que existe, aberto ANTES do Auth (arquivo existente ou caminho recusado: nada muda no Auth nem no perfil; o espelho do RF-H07 é alinhado mesmo assim, R0020-07). O link nunca vai ao terminal, ao log nem a mensagem de erro; a falha mostra só o código curto (Postgres `code` ou Auth `code`). Falha depois de aberto: o arquivo é apagado. O operador entrega o link à pessoa por canal seguro e apaga o arquivo (runbook, passo 9).
- **RF-H06** Reexecução e recusas (RN-549): bootstrap concluído com conta existente, "Nada alterado" (0); com e-mail novo, "Instalação já tem administrador; convide novos administradores pelo painel." (1). Perfil do seed pendente: "Nada alterado" (0) e, com `--reenviar-convite`, link novo de `recovery` (`type=recovery`, que a TELA-006 aceita desde a emenda da ADR 0044) sem novo perfil. Perfil de outra origem: "Nada alterado" (0), nunca promovido. Outro administrador ativo: recusa (1). Conta do Auth sem perfil: retomada só se foi criada pelo seed (link de `recovery` e perfil), senão recusa (1).
- **RF-H07** PEND-096: depois de ler o estado e antes de decidir, o seed grava o espelho por `privado.sincronizar_permite_demo(FEEDSM_PERMITE_DEMO)` (devolve se mudou; nulo recusado com 22004). Toda execução do seed alinha o espelho, inclusive "Nada alterado". A trilha da instalação registra a mudança como sistema.
- **RF-H08** Nenhuma das funções novas é executável por `public`, `anon`, `authenticated` ou `service_role` (a sessão e a Data API não chegam a elas); o seed usa a conexão do dono (`POSTGRES_URL_NON_POOLING`, "scripts do operador" no `.env.example`).

### Conferência do provisionamento (`npm run instalacao:conferir`)

- **RF-H09** `scripts/provisionar/conferir-instalacao.ts` conecta pela `POSTGRES_URL` (o papel que o app usa) e lê, numa transação `read only`, sem executar função do FeedSM: `has_function_privilege` de cada função de `privado` que a conexão direta chama (`FUNCOES_DA_CONEXAO_DIRETA`, a lista de `lib/dados/{filas,limite,contas,retencao}.ts`, PEND-216); `select`, `insert` e `delete` em `public.eventos_limite`; `pgcrypto` (e `unaccent` e `pg_cron`, criadas só onde existem: sem elas, "a verificar"); `feedsm_integracao` com login e sem BYPASSRLS (PV-16); `public.gancho_token_acesso` executável por `supabase_auth_admin` (PV-17); a última versão de `supabase_migrations.schema_migrations` contra a última de `supabase/migrations`; `instalacao.permite_demo` contra `FEEDSM_PERMITE_DEMO` (PEND-096); o primeiro administrador do seed. Sem o grant de leitura numa tabela, o fato fica ausente (falha ou "a verificar"), sem derrubar a conferência.
- **RF-H10** O que o banco não mostra sai como lista manual, com os valores esperados de `NEXT_PUBLIC_SITE_URL`: Site URL; Redirect URL `<site>/confirmar-acesso`; modelos "Invite user" e "Reset password" com `{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=invite|recovery` (PEND-203; variáveis conferidas em supabase.com/docs/guides/auth/auth-email-templates em 2026-12-12); gancho ligado; SMTP próprio; cadastro aberto desligado.
- **RF-H11** Saída 0 quando nenhum item automático falha, 1 quando algum falha; ambiente inválido: 1 com o nome da variável, sem valor.

### Único administrador bloqueado no segundo fator (PEND-150)

- **RF-H13** `privado.desbloquear_segundo_fator_pelo_operador(usuario, referencia)`, chamada só pelo operador com a conexão do dono (como o seed): apaga as duas chaves do segundo fator da pessoa e grava `segundo_fator_desbloqueado_pelo_operador` na trilha, como sistema, com a referência do chamado (3 a 120 caracteres) e quantas tentativas saíram. Recusa (42501) quando a pessoa não é administradora ativa e quando existe outro administrador ativo (vale o RB-15 com o administrador em aal2); recusa (22023) a referência fora do formato. Não mexe no fator, na senha, no aal nem nos papéis; sem execução para `anon`, `authenticated` e `service_role`. O RB-15 e o runbook mandam primeiro esperar a janela de 24 horas, tratar como RB-09 quando as tentativas não eram da pessoa, e confirmar a identidade pelo contato técnico antes do desbloqueio.

### Runbook

- **RF-H12** `docs/provisionamento.md`: o passo a passo da primeira empresa, do projeto Supabase ao go-live, com cada item que depende do projeto real marcado "a verificar" e a pendência citada. `docs/08-processos/provisionamento-por-empresa.md` (seções 6 a 9 e o GL-09) e `docs/06-acessos-e-administracao/bootstrap-do-primeiro-admin.md` passam a apontar para ele e deixam de dizer `inviteUserByEmail`, `redirectTo` em `/aceitar-convite` e que `CRON_SECRET` não é variável.

## 5. Requisitos não funcionais

- Os dois scripts rodam direto no Node 22 (remoção de tipos): sem o apelido `@/`, sem `lib/env.ts`, imports relativos com `.ts` (`lib/rotas.ts` e `lib/dominio/link-de-acesso.ts` não importam nada). Um teste executa cada um com ambiente vazio e espera a saída 1.
- Nenhum valor de variável, URL de conexão, chave, hash ou link no terminal.
- Nenhuma dependência nova.

## 6. Modelo de dados

Migração `20261219100000_cria_provisionamento_do_primeiro_administrador.sql`, só funções novas (R10: o código 0.18.2 não as chama; nenhuma função existente recriada, as Provas 1 a 38 continuam valendo):

| Função | O que faz |
| --- | --- |
| `privado.conta_criada_pelo_seed(uuid)` | A conta do Auth tem a marca do servidor (`raw_app_meta_data.feedsm_origem = 'seed'`), `invited_at`, nenhuma entrada e senha vazia (0.19.1, migração `20261219100200`; na 0.19.0, `raw_user_meta_data` e senha vazia) |
| `privado.outros_administradores(uuid)` | Perfis ativos, não anonimizados, com `administrador`, fora o dado (sem a exceção do lote de `administradores_ativos`) |
| `privado.estado_do_provisionamento(text)` | O estado do RF-H02, em jsonb |
| `privado.provisionar_primeiro_administrador(uuid, text)` | RF-H04 |
| `privado.sincronizar_permite_demo(boolean)` | RF-H07 |
| `privado.desbloquear_segundo_fator_pelo_operador(uuid, text)` | RF-H13, na migração `20261219100100_cria_desbloqueio_do_segundo_fator_pelo_operador.sql` |

Todas `security definer`, `search_path = ''`, sem execução para `public`, `anon`, `authenticated` e `service_role`. Nenhuma tabela nova. Ensaio: `qa/banco/provisionamento.sql` (PRV01 a PRV09), antes de `saida.sql` e de `configuracao.sql`, com o bootstrap, o espelho e os administradores guardados e devolvidos.

## 7. Telas e rotas

Nenhuma tela nova nem rota nova: o link do seed chega a `/confirmar-acesso` e de lá à TELA-006 (`/aceitar-convite`), das specs 0018 e 0019, já cobertas pelo e2e (Ana, origem `seed`).

## 8. Regras de negócio e divergências

1. **Link num arquivo, não por e-mail** (RF-H05). A ADR 0019 fala em "convite por e-mail". O seed não manda e-mail: o `generateLink` não envia (conferido na referência do `generateLink`, "without sending it", a verificar no JavaScript num projeto, PEND-060), o modelo do Auth com `{{ .ConfirmationURL }}` gastaria o link num GET, e o provedor da instalação pode não estar configurado. O operador entrega o link. Proposta P-280 e ADR 0045.
2. **Reenvio por `recovery`** (RF-H06). A ADR 0019 cita `--reenviar-convite` sem dizer o tipo. O `invite` para conta que já existe tende a falhar com `email_exists` (a verificar, PEND-060); o `recovery` da conta pendente chega à TELA-006 pela regra do destino (spec 0019, RF-G03). O reenvio NÃO revoga o link anterior de forma conferível: no Auth, o token do convite e o da recuperação são guardados separados, e o de convite pode continuar valendo até o novo ser usado (a verificar, PEND-235). Link perdido é tratado como vazado (`docs/provisionamento.md`, "Link perdido ou vazado"; 0.19.1, R0020-05). Proposta P-281.
3. **Retomada da conta criada pelo seed** (RF-H04, RF-H06). Se o Auth criou a conta e o perfil falhou, a reexecução retoma a conta só com a marca do seed e sem senha. Na 0.19.0 a marca era o `user_metadata`, que a pessoa grava pelo cadastro aberto (`signInWithOtp` com `options.data`) e muda depois de entrar: "antes do perfil, ninguém entra" era falso com o cadastro aberto (R0020-01). Desde a 0.19.1, a marca é `app_metadata` (só o servidor grava), somada a `invited_at` preenchido e nenhuma entrada; a conta que ficou sem a marca (falha entre o `generateLink` e o `updateUserById`) não é retomada e é apagada pelo operador. Proposta P-283 (texto novo proposto no relatório da 0.19.1).
4. **"Nada alterado" sai com 0, recusa com 1** (RN-549). Perfil de outra origem com o e-mail de `ADMIN_EMAIL` é "Nada alterado" (0), como a RN-549 pede; com o bootstrap aberto e outro administrador ativo, recusa (1). Proposta P-284.
5. **O espelho alinha a cada execução do seed, não no tique** (RF-H07). O tique não grava: a fonte é a variável do ambiente do operador, e a conferência mostra divergência. Proposta P-285.
6. **Conferência pela `POSTGRES_URL`, o seed pela `POSTGRES_URL_NON_POOLING`** (RF-H08, RF-H09): a conferência prova os grants do papel que o app usa; o seed precisa do dono das migrações. Se as duas forem o mesmo papel no projeto (Marketplace), a conferência mostra o mesmo resultado. Proposta P-286.
7. **`ADMIN_EMAIL` não aparece no terminal** nem no arquivo (o arquivo diz "a pessoa de ADMIN_EMAIL"). O projeto aparece pelo host (sem chave) e o `VERCEL_ENV`, como pede a tabela de riscos da RN-549. Proposta P-287.

## 9. Segurança

- Superfície nova: cinco funções em `privado` alcançáveis só pelo dono, dois scripts do operador e um arquivo com o link de uso único.
- Barreiras, cada uma com teste que falha sem ela (seção 13): a conta que o seed não criou nunca vira administradora; perfil existente nunca promovido; outro administrador ativo recusa; bootstrap concluído recusa; nenhuma execução para a sessão; o link só do `hashed_token` e no formato; o link só no arquivo novo, 0600, fora do repositório, aberto antes do Auth e apagado na falha; o estado lido antes do Auth, com esquema estrito; a conferência só em transação `read only`; a lista de funções da conferência igual às chamadas de `lib/dados`.
- O arquivo do link é a chave da conta de administrador até ela definir a senha: o runbook manda entregar por canal seguro, apagar e conferir no mesmo dia que a TELA-006 foi usada (o checklist de go-live mostra o bootstrap aberto em vermelho).
- Quem tem a secret key ou a conexão do dono já alcança o banco inteiro; o seed não aumenta esse poder, só evita o erro e deixa trilha.

## 10. Critérios de aceite

- **Dado** um projeto recém-migrado e `ADMIN_EMAIL` sem conta, **Quando** o operador roda `npm run db:seed -- --link-em <arquivo fora do repositório>`, **Então** existe uma conta convidada no Auth, um perfil `seed` pendente com `administrador`, duas linhas de trilha como sistema, e o arquivo (0600) tem `<site>/confirmar-acesso?token_hash=...&type=invite`; o terminal não mostra o link.
- **Dado** o seed rodado duas vezes, **Quando** a segunda termina, **Então** "Nada alterado" e nenhuma conta, perfil ou link novo; com `--reenviar-convite`, um link novo de `recovery`.
- **Dado** a pessoa que abre o link, **Quando** segue "Continuar", aceita a política e cria a senha, **Então** o bootstrap da instalação está concluído e o seed seguinte com outro e-mail recusa.
- **Dado** `ADMIN_EMAIL` de uma conta comum, **Quando** o seed roda, **Então** nada muda e a conta continua sem `administrador`.
- **Dado** `FEEDSM_PERMITE_DEMO=false` e o banco com o padrão `true`, **Quando** o seed roda, **Então** `instalacao.permite_demo` é `false` e a conferência passa nesse item.
- **Dado** o papel da `POSTGRES_URL` sem execução de `privado.reservar_tentativa_de_limite`, **Quando** o operador roda `npm run instalacao:conferir`, **Então** o item das funções falha com o nome dela e a saída é 1.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-H01 | Entrada do seed: variáveis, flags, `--link-em`, e-mail normalizado, `--com-exemplos` em Production | Unitário | `tests/unit/seed.test.ts` |
| CT-H02 | Fluxo do seed: convite, retomada, reenvio, "Nada alterado", recusas, espelho, arquivo descartado, só o código do erro, nada do link no terminal | Unitário | `tests/unit/seed.test.ts` |
| CT-H03 | Caminho do arquivo do link fora do repositório e numa pasta que existe | Unitário | `tests/unit/seed.test.ts` |
| CT-H04 | A fonte do seed usa `linkDeAcesso` e o `hashed_token`, nunca `action_link` nem `inviteUserByEmail`; arquivo `O_EXCL` e 0600 | Unitário | `tests/unit/seed.test.ts` |
| CT-H05 | Os dois scripts rodam direto no Node com ambiente vazio e saem com 1 | Unitário | `tests/unit/seed.test.ts`, `tests/unit/provisionamento.test.ts` |
| CT-H06 | `linkDeAcesso`: formato e hash recusado | Unitário | `tests/unit/provisionamento.test.ts`, `tests/unit/supabase-admin.test.ts` |
| CT-H07 | A lista de funções da conferência é a de `lib/dados`; as extensões e a última migração | Unitário | `tests/unit/provisionamento.test.ts` |
| CT-H08 | `lerFatos` em transação `read only`, sem comando nem função do FeedSM; fatos ausentes sem o grant | Unitário | `tests/unit/provisionamento.test.ts` |
| CT-H09 | `avaliar`: cada pré-requisito faltando reprova o seu item; o que o banco não prova fica a verificar | Unitário | `tests/unit/provisionamento.test.ts` |
| CT-H10 | Banco: estado (PRV01), recusas (PRV02, PRV04, PRV08), criação e reexecução com trilha (PRV03), grants (PRV05), espelho (PRV06), caminho inteiro até o bootstrap (PRV07); desbloqueio do único administrador pelo operador (PRV09); Provas 39 a 43 | Ensaio do banco | `qa/banco/provisionamento.sql`, `qa/banco/provar-regressao.sh` |
| CT-H10 (0.19.1) | PRV01e, PRV02h a PRV02k, PRV10, PRV09c sem outro administrador e PRV09g; Provas 44 a 47 (seção 15) | Ensaio do banco | `qa/banco/provisionamento.sql`, `qa/banco/provar-regressao.sh` |
| CT-H11 | O mesmo contra um projeto real: `generateLink` de `invite` sem e-mail do Auth, metadado em `raw_user_meta_data`, senha vazia da convidada, `recovery` de conta não confirmada, `schema_migrations`, grants do papel da `POSTGRES_URL` | Integração (QA) | a verificar (PEND-235) |

## 12. Impacto na documentação e no release

- Versão 0.19.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `docs/provisionamento.md` (novo, RF-H12), `docs/08-processos/provisionamento-por-empresa.md`, `docs/06-acessos-e-administracao/bootstrap-do-primeiro-admin.md`, `docs/08-processos/operacao-e-runbooks.md` (matriz), `docs/manutencao.md`, `docs/10-system-design/estrutura-do-repositorio.md`, `README.md`, `AGENTS.md`, `.env.example` e o comentário das variáveis do seed em `lib/env.ts`, `qa/banco/README.md`.
- `docs/00-controle` e `docs/11-design` não são editados: P-280 a P-287, a ADR 0045 e PEND-235 a PEND-240 vão propostas no relatório (seção 14).

## 13. Evidências

Os números estão no CHANGELOG (testes unitários, cobertura, ensaio do banco e provas de regressão).

### Prova das barreiras

Cada barreira foi sabotada no código e restaurada, uma por vez; o número é de testes que falharam sem ela (`tests/unit/seed.test.ts`, `provisionamento.test.ts` e `supabase-admin.test.ts`).

| Barreira | Onde | Falhas sem ela |
| --- | --- | --- |
| `--link-em` obrigatório | `executarSeed` | 1 |
| Arquivo do link fora do repositório | `conferirCaminhoDoLink` | 2 |
| Arquivo aberto antes do Auth | `executarSeed` | 1 |
| Link só com o `hashed_token` válido | `executarSeed` | 1 |
| Arquivo apagado na falha | `executarSeed` | 2 |
| Recusa com outro administrador | `executarSeed` | 1 |
| Conta sem perfil só se criada pelo seed | `executarSeed` | 1 |
| Perfil existente nunca promovido | `executarSeed` | 1 |
| Bootstrap concluído recusa e-mail novo | `executarSeed` | 1 |
| Estado em esquema estrito | `executarSeed` | 1 |
| Conferência em transação `read only` | `lerFatos` | 1 |
| Lista de funções completa | `FUNCOES_DA_CONEXAO_DIRETA` | 2 |
| Hash no formato | `linkDeAcesso` | 3 |

No banco, as Provas 39 a 42 tiram uma guarda de `privado.provisionar_primeiro_administrador` cada: sem a conta do seed, falham exatamente PRV02a e PRV02b; sem a recusa com outro administrador, PRV04a; sem a do bootstrap concluído, PRV08a; sem a do perfil existente, PRV02d. A Prova 43 tira a recusa com outro administrador de `privado.desbloquear_segundo_fator_pelo_operador`: falha só PRV09b. Os ataques do ensaio rodam num bloco que desfaz (MUD13): com a guarda sabotada, só a verificação do ataque falha.

Além dos testes, o seed foi exercitado com o postgres.js de verdade contra um Postgres 16 local com as migrações (só o `generateLink` simulado): criou o perfil e o papel, gravou o link `type=invite` num arquivo 0600, disse "Nada alterado" na segunda vez e gerou o `type=recovery` com `--reenviar-convite`. A conferência rodou contra o mesmo banco como dono (todos os itens automáticos aprovados, `pg_cron` e as migrações a verificar) e como um papel sem grants (as funções, `eventos_limite` e o espelho reprovados, saída 1).

## 14. Questões em aberto e propostas

1. O link entregue pelo operador num arquivo (divergência 1, ADR 0045 proposta) serve, ou o Product Owner quer o e-mail pelo provedor da instalação quando ele existir?
2. Aceitar as divergências 2 a 7 (P-281 a P-287)?
3. `--recuperar-acesso` (PEND-236) entra antes do go-live da primeira empresa?
4. O desbloqueio do único administrador pelo operador (RF-H13) fecha a PEND-150, ou o Product Owner prefere só a espera da janela de 24 horas?

Propostas para `docs/00-controle` (não editado por esta spec):

| Id | Proposta |
| --- | --- |
| P-280 | O seed entrega o link do primeiro acesso num arquivo novo, 0600, fora do repositório; nunca no terminal nem por e-mail do Auth |
| P-281 | O reenvio do primeiro acesso é um link de `recovery` para a conta `seed` pendente |
| P-282 | O seed não usa o provedor de e-mail da instalação |
| P-283 | A conta do Auth criada pelo seed é reconhecida pelo metadado `feedsm_origem = 'seed'` e pela senha vazia, e só ela é retomada (texto da 0.19.0; substituição proposta na 0.19.1: marca em `app_metadata`, `invited_at`, nenhuma entrada e senha vazia, seção 15) |
| P-284 | "Nada alterado" sai com 0 e recusa com 1; conta existente de outra origem nunca é promovida |
| P-285 | O espelho `permite_demo` é gravado a cada execução do seed; o tique não grava |
| P-286 | A conferência usa a `POSTGRES_URL`; o seed, a `POSTGRES_URL_NON_POOLING` |
| P-287 | O seed não imprime `ADMIN_EMAIL`; mostra o host do projeto e o `VERCEL_ENV` |
| P-288 | O único administrador bloqueado no segundo fator espera a janela de 24 horas ou é desbloqueado pelo operador, com a conexão do dono, identidade confirmada pelo contato técnico, chamado e trilha; com outro administrador ativo, só o RB-15 |
| PEND-150 | Fechamento proposto pela 0.19.0: RF-H13, RB-15 ("Quando a pessoa bloqueada é o único administrador ativo") e `docs/provisionamento.md`, passo 9; PRV09 e Prova 43 |
| ADR 0045 | Provisionamento do primeiro administrador: barreiras no banco, link num arquivo do operador, conferência só leitura |
| PEND-235 | Conferir num projeto (CT-H11): `generateLink` de `invite` sem e-mail, metadado em `raw_user_meta_data`, senha vazia, `recovery` de conta não confirmada, `supabase_migrations.schema_migrations` |
| PEND-236 | `--recuperar-acesso` do seed (RN-549) |
| PEND-237 | `--com-exemplos` do seed |
| PEND-238 | Conferir a configuração do Auth (Site URL, Redirect URLs, modelos, gancho, SMTP) pela Management API ou registrar a conferência manual no checklist |
| PEND-239 | A validade do link do primeiro acesso (`mailer_otp_exp` do projeto) e o que o operador faz quando vence (hoje: `--reenviar-convite`) |
| PEND-240 | O checklist de go-live (`privado.fatos_go_live`) não tem item para a conferência do provisionamento (`instalacao:conferir`) |

## 15. Correções da 0.19.1 (revisão R19)

A revisão de segurança e operação (`docs/09-seguranca/revisao-spec-0020.md`, aprovada com ressalvas) apontou R0020-01 a R0020-12 (PEND-241 a PEND-250). Esta seção é o portão da correção (R3): o que muda, onde, e como se prova. As seções 4 a 13 continuam valendo, com as mudanças abaixo.

| Achado | Correção | Prova |
| --- | --- | --- |
| R0020-01 (PEND-241) | A conta criada pelo seed passa a ser reconhecida só por fatos que a pessoa não grava: `raw_app_meta_data.feedsm_origem = 'seed'` (o seed chama `auth.admin.updateUserById(id, { app_metadata: { feedsm_origem: 'seed' } })` logo depois do `generateLink`; o `generateLink` não aceita `app_metadata`, conferido em `GenerateInviteOrMagiclinkParams`, e `AdminUserAttributes.app_metadata` é "Only a service role can modify"), `invited_at` preenchido, `last_sign_in_at` vazio e senha vazia. O metadado de usuário continua sendo gravado, mas não decide nada. Migração nova `20261219100200` com a cópia inteira de `privado.conta_criada_pelo_seed`. A divergência 3 deixa de dizer "antes do perfil, ninguém entra" | PRV01e, PRV02h a PRV02k (conta forjada pelo cadastro aberto, sem convite, que já entrou, sem a marca do servidor); Prova 44 (sem a migração, falham exatamente essas) |
| R0020-01, retomada | A conta que o `generateLink` criou e a marca não alcançou (falha entre as duas chamadas) não é retomada: o metadado de usuário nunca decide carimbar a marca. O seed diz que a conta ficou órfã e o runbook manda apagá-la no painel do Auth | `tests/unit/seed.test.ts` |
| R0020-02 (PEND-242) | A conferência lê `has_schema_privilege(current_user, 'privado', 'usage')` e o mesmo para `public`; sem o USAGE em `privado`, o item das funções reprova; sem o de `public`, o de `eventos_limite` | `tests/unit/provisionamento.test.ts` |
| R0020-03 (PEND-243) | A guarda de execução direta dos dois scripts passa a `import.meta.main` (Node 22.18, o piso do `engines`; `@types/node` 22.20.7, `module.d.ts`). Experimental no Node 22: a verificar a cada versão do Node | CT-H05 roda cada script por um symlink com espaço e por uma pasta com acento e espera a saída 1 |
| R0020-04 (PEND-244) | (a) Os dois scripts releem os arquivos de `--env-file` (e `--env-file-if-exists`) de `process.execArgv` com `util.parseEnv` e recusam (1) variável exportada no shell com valor diferente do arquivo, só com o nome; o runbook roda com `env -i`. (b) O seed recusa quando o ref do projeto em `NEXT_PUBLIC_SUPABASE_URL` (`<ref>.supabase.co`) difere do ref da `POSTGRES_URL_NON_POOLING` (`db.<ref>.supabase.co` ou o usuário `<papel>.<ref>` do pooler); sem um dos dois no formato, "a verificar" (as formas dos hosts estão a verificar num projeto, PEND-235). A conferência faz o mesmo quando recebe `NEXT_PUBLIC_SUPABASE_URL`. (c) As linhas do projeto saem no terminal antes de qualquer escrita. (d) O seed exige `POSTGRES_URL_NON_POOLING` (sem recuo para a `POSTGRES_URL`, P-286). (e) O passo 9.6 do runbook roda a conferência com o `conferir.env`, guardado até o fim | `tests/unit/provisionamento-ambiente.test.ts`, `tests/unit/seed.test.ts` |
| R0020-05 (PEND-245) | Nenhuma forma de revogar o link anterior é conferível sem o Auth real (o `perfis.id` referencia `auth.users` com `on delete restrict`, então apagar a conta pendente também não é caminho). O runbook trata link perdido como vazado: procedimento próprio, o reenvio entregue e usado na hora, e a conferência de que a senha foi definida pela pessoa; o comportamento dos tokens (`invite` depois do `recovery`) fica a verificar (PEND-235). O seed avisa no reenvio que o link anterior pode continuar valendo. Divergência 2 corrigida | Leitura; a verificar num projeto |
| R0020-06 (PEND-246) | `privado.provisionar_primeiro_administrador` recusa (25000) fora de READ COMMITTED, antes da trava. Migração nova `20261219100300` com a cópia inteira da função (as quatro linhas das Provas 39 a 42 com a mesma forma); as Provas 39 a 42 passam a tirar a guarda das duas cópias | PRV10a (REPEATABLE READ recusado), PRV10b (SERIALIZABLE); Prova 45 (sem a migração, falham exatamente essas) |
| R0020-07 (PEND-247) | Texto: com o arquivo recusado, nada muda no Auth nem no perfil, e o espelho é alinhado (RF-H07). RF-H05 corrigido | Leitura |
| R0020-08 (PEND-247) | A mensagem de falha depende da etapa: antes do Auth, "Nada alterado"; depois do convite e antes do perfil, "conta órfã" (42501: outro seed ou administrador venceu; apagar a conta no painel do Auth); depois do perfil, "use --reenviar-convite com um arquivo novo" | `tests/unit/seed.test.ts` |
| R0020-09 (PEND-248) | Na retomada e no reenvio, a conta devolvida pelo `generateLink` precisa ser a do estado (`conta_id`); senão, `conta_diferente`, sem perfil e sem arquivo | `tests/unit/seed.test.ts` |
| R0020-10 (PEND-249) | Runbook: o item do espelho falha no passo 7 até o passo 8 (dito no passo); `seed.env` e `conferir.env` apagados só no fim do passo 9; a conferência diz "sem leitura pelo papel" quando não pode ler `perfis` | `tests/unit/provisionamento.test.ts` |
| R0020-11 (PEND-249) | A consulta do RB-15 lista `segundo_fator_desbloqueado_pelo_operador`; o AGENTS.md alinha a linha do `permite_demo`. Os cabeçalhos das migrações `20261219100000` ("quatro" funções, são cinco) e `20261219100100` (PRV09e, os grants estão em PRV09f) não são editados (migração aplicada não muda): a correção fica registrada no cabeçalho de `20261219100300` e `20261219100400` | Leitura |
| R0020-12 (PEND-250) | Prova 46 tira a recusa de quem não é administrador ativo de `privado.desbloquear_segundo_fator_pelo_operador` e exige PRV09c, agora sem nenhum outro administrador ativo (antes, a outra guarda recusava junto e a verificação passava no vazio). A pessoa desbloqueada pelo operador recebe o aviso `conta.seguranca` por `privado.avisar_seguranca_da_conta` (só chamada, não recriada; as Provas 25 e 30 removem a migração dela, e o PRV09 só roda quando ela existe). Migração nova `20261219100400` com a cópia inteira da função; a Prova 43 passa a tirar a guarda das duas cópias. O aviso no desbloqueio pelo administrador (`public.desbloquear_segundo_fator_usuario`, que a Prova 38 sabota) fica para pendência, para não recriar a função | PRV09g; Prova 47 (sem a migração, falha só a PRV09g) |

R10: as três migrações só recriam funções de `privado` sem grant para a sessão; o código 0.19.0 continua compatível com o banco, exceto que o seed 0.19.0 (sem a marca em `app_metadata`) passa a ser recusado no banco, que é falhar fechado: nenhuma instalação foi provisionada com ele (ainda não há projeto hospedado).

A verificar num projeto (PEND-235, acréscimo): o `generateLink` de convite preenche `invited_at`; o `updateUserById` com `app_metadata` junta a chave às de `provider` em vez de substituí-las e grava em `raw_app_meta_data`; o OTP e o cadastro aberto não preenchem `invited_at`; se o `recovery` usado invalida o token do `invite`; as formas `db.<ref>.supabase.co` e `<papel>.<ref>` do pooler.

## 16. Correções da 0.19.2 (reconferência e pendências baixas)

A reconferência da 0.19.1 (`docs/09-seguranca/revisao-spec-0020.md`, seção "Reconferência da 0.19.1") aprovou com ressalvas e apontou R0020-13 a R0020-16 (PEND-258 a PEND-261) e as observações O1 a O3; a 0.19.1 deixou abertas PEND-240 e PEND-251 a PEND-256. Esta seção é o portão da correção (R3). As seções 4 a 15 continuam valendo, com as mudanças abaixo.

| Pendência | Correção | Prova |
| --- | --- | --- |
| PEND-258 (R0020-13) | O seed lê `current_setting('transaction_isolation')` pela própria conexão (porta nova e obrigatória `isolamento`, sem mexer no esquema estrito de `estado_do_provisionamento`) antes de ler o estado, de gravar o espelho e de falar com o Auth. Fora de READ COMMITTED, recusa (1) e diz o que corrigir: o `default_transaction_isolation` do papel ou do banco. O 25000 que ainda chegue do banco ganha mensagem própria em `mensagemDaFalha` | `tests/unit/seed.test.ts` |
| PEND-259 (R0020-14) | Quando algum arquivo de `--env-file` (ou `--env-file-if-exists` que existe) foi lido, toda variável que o script lê e que está no processo sem estar em nenhum arquivo é recusada, só pelo nome: com arquivo, tudo vem do arquivo. Sem arquivo lido (o `npm run db:seed` sem `.env.local`, o CT-H05), nada muda | `tests/unit/provisionamento-ambiente.test.ts` |
| PEND-260 (R0020-15) | `--projeto <ref>` obrigatório no seed, conferido em `conferirEntrada` antes de qualquer conexão e em todo caminho (o espelho é gravado até no "Nada alterado"): igual ao ref de `NEXT_PUBLIC_SUPABASE_URL` (`<ref>.supabase.co`) ou, fora dessa forma (banco local, domínio próprio), igual ao host dela. A recusa não mostra o valor esperado (copiar da mensagem desfaria o portão). O runbook manda tirar o ref do inventário da instalação, nunca do `seed.env`, e o passo 8.3 deixa de pedir Ctrl+C | `tests/unit/seed.test.ts` |
| PEND-261 (R0020-16) | `lerFatos` deixa de resolver nome em schema: o USAGE de `privado`, `public` e `supabase_migrations`, a tabela `eventos_limite`, o gancho, as tabelas do perfil e `schema_migrations` saem dos catálogos (`pg_namespace`, `pg_class`, `pg_proc`) e de `has_*_privilege` por OID, que não exigem USAGE. A leitura de `instalacao`, `perfis` e `schema_migrations` só roda com o USAGE do schema. Sem USAGE em `public`, o item de `eventos_limite` reprova com "sem USAGE no schema public" em vez de parar com 42501 | `tests/unit/provisionamento.test.ts` (dublê que recusa nome qualificado sem o USAGE); conferência de verdade num Postgres 16 local com um papel sem USAGE em `public` (CHANGELOG) |
| PEND-255 (O2) | O `engines` já pede Node 22.18; `.npmrc` com `engine-strict=true` faz o `npm ci` (local, CI e build) recusar Node anterior. Como o runbook roda `node scripts/seed.ts` direto, sem o npm, os dois scripts recusam (1) quando `import.meta.main` não é booleano (`execucaoDireta` em `scripts/provisionar/ambiente.ts`). O `engine-strict` no build da Vercel está a verificar | `tests/unit/provisionamento-ambiente.test.ts` |
| PEND-256 | O Node 22.23.5 recusa `--env-file` e `--env-file-if-exists` em `NODE_OPTIONS` ("is not allowed in NODE_OPTIONS"). Como o `engines` é aberto para cima, os dois scripts também recusam `NODE_OPTIONS` que cite `--env-file`: o arquivo vai na linha de comando do `node`. A recusa do Node fica a verificar a cada versão | `tests/unit/provisionamento-ambiente.test.ts` (o comportamento do Node e o do script) |
| PEND-251 (O3) | O desbloqueio pelo administrador (`public.desbloquear_segundo_fator_usuario`) avisa a pessoa no app e por e-mail. Migração nova `20261219100500` com a cópia inteira da função (de `20261218100800`; mesma assinatura e mesma resposta, R10; `registrar_teto_do_segundo_fator` não é copiada, a Prova 37 continua sobre ela). A Prova 38, que tira a guarda do administrador em aal2 por `sed`, passa a tirá-la das duas cópias | ENT06a; Prova 38 (com as duas cópias, o mesmo conjunto ENT05a a ENT05c) |
| PEND-252 | Função nova `privado.avisar_desbloqueio_do_segundo_fator(afetado, titulo, texto)` na mesma migração, com texto próprio no e-mail (sem a frase das "mudanças nos papéis", que mora em `privado.avisar_seguranca_da_conta`, removida pelas Provas 25 e 30: recriá-la faria as duas passarem sem a correção) e janela própria: o e-mail do desbloqueio continua `conta.seguranca` (a isenção do limite por hora fica em `privado.email_conta_no_limite`, que a Prova 25 remove), leva `detalhes.aviso = 'segundo_fator_desbloqueado'` e só é suprimido por outro e-mail de desbloqueio da mesma pessoa nos últimos 10 minutos. Decisão: o desbloqueio quase sempre vem minutos depois do bloqueio, e é o momento em que a dona precisa saber (se não pediu, alguém tem a senha dela); por isso o e-mail do bloqueio não o suprime. O teto próprio continua (o administrador pela Data API, ou o operador, pode repetir o desbloqueio em laço: um e-mail por pessoa a cada 10 minutos, o aviso no app sempre; R0017-12). Sentido inverso, aceito: o e-mail do desbloqueio entra na janela antiga de `avisar_seguranca_da_conta`, que pode suprimir o e-mail de um bloqueio novo nos 10 minutos seguintes (o aviso no app sai sempre, e a trilha grava). O desbloqueio pelo operador passa a usar a mesma função: terceira cópia inteira de `privado.desbloquear_segundo_fator_pelo_operador` (de `20261219100400`) na mesma migração. As Provas 43 e 46 tiram a guarda das três cópias; a Prova 47 remove `20261219100400` e `20261219100500` (falham também as verificações novas); a Prova 48 remove só `20261219100500` | ENT06a a ENT06c, PRV09h; Prova 48 |
| PEND-254 | Ensaio da corrida de dois seeds por duas conexões de verdade (`dblink`, como o LIM14 e o ENT02), com duas contas válidas do seed, `lock_timeout` nas duas: a primeira cria e segura a trava da instalação; a segunda espera, vê o administrador e é recusada (42501). Prova 49: sem o `for update` da linha da instalação nas duas cópias, as duas viram administradoras. A recusa com outro administrador também segura a corrida: a Prova 40 passa a falhar também nela | PRV11a e PRV11b; Provas 40 e 49 |
| PEND-240 | Item novo do checklist de go-live do operador, GL-31, em `docs/08-processos/provisionamento-por-empresa.md` (seção 15) e no passo 10 do runbook: `npm run instalacao:conferir` (pelo `conferir.env`, com `env -i`) sai com 0 no dia do go-live. Não vai ao checklist do banco (`privado.avaliar_go_live`): o código 0.19.1 lê os itens por esquema Zod estrito (`z.enum` em `lib/dados/configuracao.ts`), então item novo quebraria a versão anterior (R10); exigiria mudar a `check` de `confirmacoes_go_live`, as duas portas e as fixtures da spec 0013 e a tela de design travado (`docs/11-design`); e o administrador da empresa não tem como atestar um script que só o operador roda | Leitura |

R10: a migração `20261219100500` cria uma função de `privado` sem grant para a sessão e recria duas funções com a mesma assinatura e a mesma resposta; o código 0.19.1 continua compatível. Nenhuma tabela, coluna ou `check` muda. Os scripts mudam só para o operador: o seed passa a exigir `--projeto`.

Nenhuma migração nova recria função que uma prova remove inteira: a 20261219100500 só chama funções existentes e copia `public.desbloquear_segundo_fator_usuario` (sabotada por `sed` pela Prova 38) e `privado.desbloquear_segundo_fator_pelo_operador` (sabotada pelas Provas 43 e 46, removida pela 47), e as provas passam a alcançar as cópias novas.

A verificar: o `engine-strict` do `.npmrc` no build da Vercel; a recusa de `--env-file` em `NODE_OPTIONS` a cada versão do Node; o comportamento do Auth real (PEND-235, sem mudança).

## 17. Correções da revisão da 0.19.2 (R0020-18 a R0020-22 e pendências do operador)

A revisão da 0.19.2 (`docs/09-seguranca/revisao-spec-0020.md`, seção "Revisão da 0.19.2") aprovou com ressalvas e apontou R0020-17 a R0020-22. A R0020-17 (supressão inversa) foi tratada pela 0.20.3 (PEND-263). Esta seção é o portão da correção das demais e das pendências do operador que ficaram abertas (PEND-262, PEND-264, PEND-265, PEND-267, PEND-286 a PEND-290). As seções 4 a 16 continuam valendo, com as mudanças abaixo.

| Pendência | Correção | Prova |
| --- | --- | --- |
| PEND-262 e PEND-290 (R0020-22) | `lerFatos` lê, por OID e sem resolver nome, se o papel da `POSTGRES_URL` está sujeito à RLS em `instalacao`, `perfis` ou `papeis_usuario` (`row_security_active(oid)`: a tabela tem RLS ligada e o papel não é superusuário, não tem BYPASSRLS e não é dono sem FORCE). Sujeito à RLS, a conferência não lê as três tabelas e o item novo "Leitura da instalação sem RLS" reprova com o remédio (rodar com o papel dono das tabelas, como a `POSTGRES_URL` do Supabase hospedado, a verificar, PEND-235); os itens do espelho e do primeiro administrador reprovam com "não conferido", nunca com "linha ausente" nem "ainda não criado". Os itens dos grants continuam com o papel do app: se o papel do app é o sujeito à RLS, a conferência roda duas vezes, uma com a `POSTGRES_URL` do app (grants) e uma com a do dono (as três tabelas), e o GL-31 pede as duas. O GL-31 e o passo 10.2 do runbook apontam só o arquivo da instalação (`env -i ... node --env-file=<conferir.env> ... --projeto <ref>`), sem o parêntese do `npm run instalacao:conferir`, e dizem quais itens "a verificar" o operador confere à mão | CT-H12; conferência de verdade num Postgres 16 local com papel sujeito à RLS (CHANGELOG) |
| PEND-286 (R0020-18) | Portão do projeto em `scripts/provisionar/ambiente.ts` (`portaoDoProjeto`), comum ao seed e à conferência: `--projeto` igual ao projeto da `NEXT_PUBLIC_SUPABASE_URL` (como na 0.19.2) e a URL do Postgres amarrada a ele. Quando as duas URLs trazem o ref (`<ref>.supabase.co`; `db.<ref>.supabase.co` ou usuário `<papel>.<ref>`), ele precisa ser o mesmo, e portanto o do `--projeto`. Com uma delas fora dessas formas (banco local, domínio próprio no Auth ou no Postgres, forma nova do pooler), recusa, a menos que o operador confirme o host da URL do Postgres pelo inventário em `--postgres <host:porta>` (o `host` da URL, com a porta quando ela tem). A recusa diz o que fazer e nunca mostra o valor esperado. A conferência ganha `--projeto` e `--postgres`, e a `NEXT_PUBLIC_SUPABASE_URL` passa a ser obrigatória nela | CT-H13 |
| PEND-287 (R0020-19) | As variáveis que o postgres.js 3.4.10 lê do ambiente (as que completam a URL, `PGHOST`, `PGPORT`, `PGUSER`, `PGUSERNAME`, `PGPASSWORD`, `PGDATABASE`, `PGAPPNAME`, `PGTARGETSESSIONATTRS`, e as das opções padrão, `'PG' + chave`, de `PGMAX` a `PGTARGET_SESSION_ATTRS`, entre elas `PGSSL`; `node_modules/postgres/src/index.js`) entram na lista de `divergenciasDoAmbiente` do seed e da conferência: com algum `--env-file` lido, a que vem só do shell é recusada pelo nome, como as demais. Não entram nos esquemas Zod. Dentro do próprio arquivo elas continuam valendo (o arquivo é o da instalação); a URL completa (host, porta, usuário e banco) fica como proposta | CT-H14 (inclusive a lista conferida contra o código do postgres.js instalado) |
| PEND-264 | PRV11 sem `pg_sleep`: o ensaio guarda o pid da segunda conexão e espera, por até 5 s (`clock_timestamp()`, com `pg_stat_clear_snapshot()` a cada volta), que `pg_stat_activity` a mostre com `wait_event_type = 'Lock'`; a PRV11a exige que a espera tenha sido vista. A Prova 49 continua: sem o `for update`, a segunda conexão não espera e a PRV11a falha também por isso | PRV11a; Provas 40 e 49 |
| PEND-289 (R0020-21) | PRV12a: `privado.avisar_desbloqueio_do_segundo_fator` existe e não é executável por `anon`, `authenticated` nem `service_role` (por OID; a de `privado.avisar_seguranca_por_tipo` já é a AVS05b). PRV12b: nenhuma função `privado.avisar%` executável por esses papéis. PRV12c: nada de `privado` executável por `anon` ou `service_role` fora de uma lista fechada. Prova 69: a migração 20261219100500 com `grant` no lugar do `revoke` da função | PRV12a a PRV12c; Prova 69 (e a PRV12a nas Provas 47 e 48, que removem a migração da função) |
| PEND-265, PEND-288 e PEND-267 (R0020-20) | `engines.node` `^22.18.0 \|\| >=24.2.0`: `import.meta.main` entrou no v24.2.0 e no v22.18.0 (nodejs.org/api/esm.html, conferido em 2026-12-18; no 24.1.0 é `undefined`, executado). `NODE_SEM_SUPORTE` cita as duas faixas. A CI ganha um job no Node 22.18.0 exato com `npm ci`, lint, typecheck e `npm test` (o CT-H05 roda os scripts no Node do job). O build da Vercel com `engine-strict` no Node 24 ou 26 fica a verificar em `docs/manutencao.md` | CT-H15; `npm ci`, lint, typecheck e `npm test` rodados no Node 22.18.0 (CHANGELOG) |

R10: nenhuma migração nova; o banco não muda. Os scripts mudam só para o operador: a conferência passa a exigir `--projeto` e a `NEXT_PUBLIC_SUPABASE_URL`, e os dois scripts exigem `--postgres` quando a URL do Postgres não traz o ref.

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-H12 | RLS nas tabelas da instalação: a conferência não lê as três tabelas, reprova com o remédio e não diz "ainda não criado" | Unitário | `tests/unit/provisionamento.test.ts` |
| CT-H13 | Portão do projeto: ref do Postgres igual ao `--projeto`, forma desconhecida recusada sem `--postgres` e aceita com o host certo, recusa sem ecoar o esperado; conferência com `--projeto` | Unitário | `tests/unit/provisionamento-ambiente.test.ts`, `tests/unit/seed.test.ts`, `tests/unit/provisionamento.test.ts` |
| CT-H14 | `PG*` só do shell recusadas pelo nome; a lista é a que o postgres.js instalado lê | Unitário | `tests/unit/provisionamento-ambiente.test.ts` |
| CT-H15 | `engines` com as duas faixas e a mensagem do Node sem `import.meta.main` | Unitário | `tests/unit/provisionamento-ambiente.test.ts` |

### PEND-253, proposta (não implementada)

Descartar a conta `seed` pendente pelo operador exige migração nova com função `security definer` sobre a conta de administrador (N3), guardas com prova cada uma (conta do seed, troca pendente, bootstrap aberto, nunca entrou, sem `politica_aceita`), decisão sobre a trilha e sobre o perfil (o `on delete restrict` de `perfis` segura a conta do Auth) e o comportamento do Auth real ainda a verificar (PEND-235). Não é pequena: fica para uma spec própria. Proposta: `privado.descartar_conta_do_seed(p_usuario uuid, p_chamado text)`, só pelo dono, em READ COMMITTED, que recusa fora das guardas acima, tira o papel `administrador`, desativa o perfil com `sessoes_encerradas_em = now()`, grava a trilha como sistema com o chamado e devolve o id da conta para o operador apagá-la no painel do Auth; como o seed e `provisionar_primeiro_administrador` tratam depois um perfil `seed` inativo fica para essa spec. Runbook novo no passo 8 ("Descartar a conta do primeiro acesso").

## 18. Correções da revisão da 0.20.4 (R0204-01, R0204-02, R0204-04 e R0204-07 a R0204-09)

A revisão da 0.20.4 (`docs/09-seguranca/revisao-0.20.4.md`) aprovou com ressalvas. Esta seção é o portão da correção dos achados dos scripts (PEND-333, PEND-334, PEND-336 e PEND-339). Os do ensaio do banco (PEND-335, PEND-337 e PEND-338) ficam fora dela. As seções 4 a 17 continuam valendo, com as mudanças abaixo. Esta seção **substitui** a frase da seção 17 (PEND-287) "dentro do próprio arquivo elas continuam valendo": nenhuma `PG*` vale mais, venha de onde vier.

| Pendência | Correção | Prova |
| --- | --- | --- |
| PEND-333 (R0204-01) | **URL completa.** `conferirUrlDoPostgres` (`scripts/provisionar/ambiente.ts`), nos dois scripts, exige na URL do Postgres host, porta, usuário e banco explícitos (o banco é um nome só, sem `/`) e recusa fragmento (`#`) e qualquer parâmetro na query fora de uma lista fechada, que hoje é só `sslmode`. O postgres.js 3.4.10 copia toda chave da query que não é opção dele (`options`, `host`, `user`, `database` e qualquer outra) para os parâmetros de inicialização, e eles vencem o usuário e o banco da URL (`StartupMessage` em `node_modules/postgres/src/connection.js`). Quais chaves as URLs reais do Supabase trazem fica **a verificar** (PEND-235). **Nenhuma `PG*`.** Toda variável de `VARIAVEIS_DO_POSTGRES_JS` presente no processo ou num arquivo de `--env-file` é recusada pelo nome (`variaveisDoPostgresNoProcesso`), com ou sem arquivo. Com a URL completa, nenhuma é necessária. **Portão sobre a conexão.** O portão compara o destino da URL com `postgres(url, OPCOES_DA_CONEXAO).options`, o que o postgres.js usaria de fato, e só então decide. O objeto é montado sem abrir conexão: o postgres.js 3.4.10 só conecta na primeira consulta (`connection.connect` chamado pela fila, conferido no código instalado). A conferência exige um host só, e host, porta, usuário e banco iguais aos da URL. Exige também nenhum parâmetro de inicialização além de `application_name` igual a `postgres.js` e o TLS igual ao do `sslmode` da URL. Os dois scripts abrem a conexão com as mesmas `OPCOES_DA_CONEXAO`. **Pooler.** `--postgres` é recusado quando o host é de pooler compartilhado do Supabase (o nome normalizado, em minúsculas e sem o ponto final, é `pooler.supabase.com` ou termina em `.pooler.supabase.com`). Ali o projeto só sai do usuário, e confirmar o host não amarra nada. Por isso o Auth em domínio próprio com o Postgres no pooler é recusado: nada amarra o ref | CT-H16, CT-H17, CT-H18 |
| PEND-334 (R0204-02) | O ref do usuário `<papel>.<ref>` só vale com o host na forma do pooler (`^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$`, depois da normalização; forma **a verificar**, PEND-235). Com o host direto (`db.<ref>.supabase.co`), o ref vem do host, e um usuário `<papel>.<outro>` nele é recusado como ref diferente. Host com vírgula, crua ou codificada (`%2C`), é recusado: o WHATWG URL e o postgres.js o leem de jeitos diferentes. Fora das duas formas, o portão cai no `--postgres`, que vale para host próprio | CT-H17 |
| PEND-336 (R0204-04) | `--papel app` e `--papel dono` na conferência (só nela: o seed recusa o argumento). Com `app`, se o papel está sujeito à RLS, os três itens das tabelas (a leitura sem RLS, o espelho do demo e o primeiro administrador) saem "a verificar: conferir na rodada do dono (--papel dono)" e não reprovam; os grants do app (funções de `privado`, `eventos_limite`) são julgados. Com `dono`, o item da leitura sem RLS é exigido (reprova sujeito à RLS) e os dois itens dos grants saem "a verificar: os grants do app valem pela rodada --papel app", sem reprovar. Os demais itens (extensões, `feedsm_integracao`, gancho, migração) valem nas duas. Sem `--papel`, o comportamento da seção 17. `--papel` sem valor ou com outro valor é recusado. Uma linha antes dos itens mostra o modo e o nome do papel conectado (`current_user`): o script não distingue a URL do dono passada como `app`, e o operador confere o papel pelo inventário. O GL-31 e o runbook (passos 7 e 10.2) passam a pedir, com o papel do app sujeito à RLS, as duas rodadas com saída 0 e o nome de cada papel anotado | CT-H19 |
| PEND-339 (R0204-07 a R0204-09) | O runbook deixa de citar a recusa inexistente "não é do projeto de --projeto". `ProjetoDoPostgres` fica só com `mesmo` e `host_confirmado`, e `linhaDoPostgres` perde os ramos `diferente` e `a_verificar` (ninguém volta a aceitar "a verificar"). Host IPv6 literal (`[...]`) é recusado de forma clara: o postgres.js 3.4.10 o lê como `[`. O runbook manda usar `localhost` ou `127.0.0.1` no banco local. A CI roda o job do Node mínimo numa matriz com os dois pisos do `engines`. **Achado ao rodar a suíte no 24.2.0** (binário oficial, SHA-256 conferido): ali `import.meta.main` vale `false` num `.ts` chamado como script (só o `.mjs` dá `true`), e o seed e a conferência saíam com 0 sem fazer nada, o furo da R0020-03 de volta; no 24.3.0 e no 22.18.0 vale `true`. Por isso o `engines` passa a `^22.18.0 \|\| >=24.3.0` (o `npm ci` com `engine-strict` recusa o 24.2.0), a matriz é 22.18.0 e 24.3.0, e `execucaoDireta` confere também a versão (`versaoComSuporte`): Node fora da faixa sai com 1 e `NODE_SEM_SUPORTE`, mesmo com `import.meta.main` booleano | CT-H16 (IPv6), CT-H20 |

R10: nenhuma migração nova; o banco não muda. Os scripts mudam só para o operador. A URL do Postgres no arquivo precisa vir completa e só com `sslmode` na query; `PG*` no ambiente ou no arquivo passa a ser recusada; a conferência ganha `--papel`; o Node 24.2.0 deixa de ser aceito (nele os scripts não rodavam).

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-H16 | URL do Postgres completa: sem usuário, sem porta, sem banco, com banco com `/`, com fragmento, com `options`, `host`, `user` ou `database` na query, com IPv6 literal; `sslmode` aceito; nenhuma recusa ecoa valor | Unitário | `tests/unit/provisionamento-ambiente.test.ts`, `tests/unit/seed.test.ts`, `tests/unit/provisionamento.test.ts` |
| CT-H17 | Ref do usuário só no pooler (`postgres.refa` com `evil.invalid` cai no `--postgres`), multi-host com vírgula crua e `%2C` recusado, `--postgres` recusado no pooler (inclusive em maiúsculas e com ponto final), Auth em domínio próprio com o pooler recusado, usuário de outro ref no host direto recusado | Unitário | `tests/unit/provisionamento-ambiente.test.ts`, `tests/unit/seed.test.ts`, `tests/unit/provisionamento.test.ts` |
| CT-H18 | `PG*` no arquivo ou no processo, com ou sem arquivo, recusada pelo nome; o portão sobre `postgres(url).options` pega a `PG*` que só o postgres.js vê (`process.env` com `PGSSL`, fora do ambiente conferido) e a chave da query que vira parâmetro de inicialização | Unitário | `tests/unit/provisionamento-ambiente.test.ts`, `tests/unit/seed.test.ts`, `tests/unit/provisionamento.test.ts` |
| CT-H19 | `--papel app` e `--papel dono`: o que cada modo julga, o que sai "a verificar", a saída 0 de cada rodada, a recusa do valor errado e do `--papel` no seed | Unitário | `tests/unit/provisionamento.test.ts`, `tests/unit/seed.test.ts` |
| CT-H20 | `ProjetoDoPostgres` só com os dois valores; a CI com a matriz 22.18.0 e 24.3.0 no job do Node mínimo; `engines` `^22.18.0 \|\| >=24.3.0`; Node 24.2.0 (e o resto fora da faixa) recusado por `execucaoDireta` mesmo com `import.meta.main` booleano | Unitário | `tests/unit/provisionamento-ambiente.test.ts` |
