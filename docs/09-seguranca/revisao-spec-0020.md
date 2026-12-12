# Revisão de segurança e operação: spec 0020

Revisor: agente de segurança e operação do squad, sem participação na escrita da spec nem da implementação (R19). Data: 2026-12-12. Nível do projeto: N3 (P-001). Base revisada: branch `claude/vigilant-faraday-fp30fl`, ponta `edd812f`, versão 0.19.0; implementação em `108e34b`, `841664b` e `056f9f4`.

Nenhum comando foi rodado contra Supabase ou Vercel reais. Tudo o que está abaixo foi reproduzido num Postgres 16 local com as migrações e os stubs de `qa/banco/stubs.sql`, e com um Auth falso local que responde a `POST /auth/v1/admin/generate_link` gravando em `auth.users` como o GoTrue faria (o `generateLink` simulado). O seed e a conferência rodaram pelos scripts de verdade (`node --env-file=... scripts/seed.ts`, `scripts/provisionar/conferir-instalacao.ts`), com o supabase-js e o postgres.js de verdade.

## 1. Resumo

Lidos por inteiro: a spec `specs/0020-provisionamento-e-primeiro-administrador.md`, as migrações `20261219100000` e `20261219100100`, `scripts/seed.ts`, `scripts/provisionar/conferir-instalacao.ts`, `lib/dominio/link-de-acesso.ts`, o trecho novo de `lib/supabase/admin.ts`, `qa/banco/provisionamento.sql`, as Provas 39 a 43 de `qa/banco/provar-regressao.sh`, `docs/provisionamento.md`, o RB-15 de `docs/08-processos/operacao-e-runbooks.md`, o `.env.example`, `lib/env.ts` e as entradas novas do AGENTS.md.

**Veredito: aprovado com ressalvas.** Nenhum achado dá a alguém acesso de administrador na configuração documentada (cadastro aberto desligado, isolamento READ COMMITTED padrão, operador com o arquivo do link). As barreiras centrais estão no banco e funcionam: conta comum, conta com senha, perfil existente, outro administrador e bootstrap concluído são recusados também para o dono, e nenhuma função nova é executável pela sessão, por `anon` ou por `service_role`. As ressalvas são de três tipos: barreiras que a spec declara mais fortes do que são (o metadado do seed, a corrida), uma conferência que pode dizer "ok" ou sair com 0 sem ter conferido nada, e um runbook que deixa o operador conferir ou semear o projeto errado.

Recomendação: corrigir R0020-01 a R0020-05 antes do go-live da primeira empresa. Os demais podem ir para pendência.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 6 |
| Baixa | 6 |

O que foi conferido e está correto:

- **Promoção de conta existente.** Perfil de outra origem (manual, convite, mesmo com o metadado do seed) nunca é promovido; conta do Auth sem perfil e sem o metadado é recusada; conta com senha, mesmo com o metadado, é recusada (PRV02a a PRV02d, reproduzidos à mão).
- **Segundo seed.** Com o perfil do seed pendente, a segunda execução diz "Nada alterado" (0); com e-mail novo e administrador ativo, recusa (1); depois do bootstrap, recusa mesmo sem administrador ativo (PRV08a).
- **Corrida em READ COMMITTED.** Dois seeds simultâneos com e-mails diferentes: um cria, o outro recebe 42501 (T5). A trava `for update` na linha da instalação serializa, e cada comando da função seguinte enxerga o perfil do primeiro.
- **Funções pela sessão.** As seis funções novas só são executáveis pelo dono: a consulta a `pg_proc` e `has_function_privilege` para todos os papéis não superusuários do cluster devolve só `postgres` (T8). PRV05 e PRV09f cobrem `anon`, `authenticated` e `service_role`.
- **Arquivo do link.** `O_WRONLY | O_CREAT | O_EXCL` com modo 0600: com `umask 000` o arquivo nasce `-rw-------` (T1); symlink pendente ou para arquivo existente no caminho é recusado sem seguir o link nem tocar no alvo (T2); caminho dentro do repositório e pasta que é symlink para o repositório são recusados (T2); arquivo aberto antes do Auth; hash fora do formato e Auth fora do ar apagam o arquivo e mostram só o código curto (`sem_link`, `desconhecido`, `ECONNREFUSED`) (T3). Nenhuma linha do terminal tem o link, o e-mail, a chave ou a URL de conexão; a URL de conexão com senha não aparece nem na falha de conexão.
- **Formato do link.** `<site>/confirmar-acesso?token_hash=<hashed_token>&type=invite|recovery`, pelo mesmo `linkDeAcesso` do tique; nunca `action_link` nem `inviteUserByEmail`.
- **Conferência só leitura.** Com `log_statement = all` no cluster, a conferência mandou exatamente `begin read only`, as consultas de catálogo e `commit`; nenhuma função do FeedSM, nenhuma escrita (T7).
- **Idempotência.** Segunda execução "Nada alterado"; `--reenviar-convite` gera `type=recovery` sem novo perfil; o espelho diz "já estava igual"; a retomada da conta criada numa tentativa que falhou grava o perfil e entrega um link de `recovery` (T4).
- **Desbloqueio pelo operador.** Só apaga as duas chaves do limite (`segundo_fator:` e `segundo_fator_dia:`, os mesmos prefixos de `lib/dominio/autenticacao.ts:217` e de `20261218100800`); não toca no fator, na senha, no aal nem nos papéis; recusa com outro administrador ativo e para quem não é administrador; grava trilha como sistema com a referência. Não serve para burlar o segundo fator: quem tem a senha continua precisando do código, e o operador só devolve 50 tentativas num espaço de um milhão de códigos.
- **R4.** `generateLink` com `options.data` e `redirectTo` para `invite`, só `redirectTo` para `recovery`, `properties.hashed_token` e `error.code` conferidos em `node_modules/@supabase/auth-js/dist/module/lib/types.d.ts` (linhas 798 a 850) e `errors.d.ts`. `import.meta.main` (sugerido em R0020-04) conferido em `node_modules/@types/node/module.d.ts:707` (`@since v22.18.0`, experimental), o mesmo piso do `engines`.
- **R17** (busca por travessão sem resultado) e **R18** (nenhuma atribuição nos três commits).
- `npm test`, `npm run db:ensaio` e `npm run db:ensaio:regressao` passam (seção 4, T0).

Não conferido por mim (R4, sem o binário nem projeto): a sintaxe `--remote=$REF` do Supabase CLI 3.5.0 em `docs/provisionamento.md:27-30` (a mesma de `docs/08-processos/atualizacao-de-versoes-em-varias-instalacoes.md`) e `vercel env add ... --sensitive` (`docs/provisionamento.md:68`). Não são achados; ficam a verificar.

## 2. Achados

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção sugerida |
| --- | --- | --- | --- | --- | --- |
| R0020-01 | média | `supabase/migrations/20261219100000_cria_provisionamento_do_primeiro_administrador.sql:45-53`; `specs/0020-provisionamento-e-primeiro-administrador.md:100` (divergência 3) | **O metadado do seed não é confiável.** `privado.conta_criada_pelo_seed` aceita qualquer conta com `raw_user_meta_data.feedsm_origem = 'seed'` e sem senha. Esse campo é gravável por quem não é o operador: com o cadastro aberto (o padrão de um projeto novo, desligado só no passo 4 do runbook, e que a conferência não consegue ver), `signInWithOtp({ email, options: { data: { feedsm_origem: 'seed' } } })` com a chave publishable cria a conta sem senha e com o metadado (`types.d.ts:577-590`: "This maps to the `auth.users.raw_user_meta_data` column"); depois de entrar, a pessoa ainda o muda por `updateUser`. A afirmação da divergência 3 ("antes do perfil, ninguém entra") é falsa com o cadastro aberto: quem recebe o código no e-mail entra antes do perfil. Impacto limitado: o seed só age sobre a conta de `ADMIN_EMAIL`, e quem controla essa caixa já é a pessoa escolhida (e recuperaria a conta por "Esqueci minha senha" de qualquer jeito). Não há escalada na configuração documentada, mas a barreira que a P-283 e a ADR 0045 propõem não existe, e nenhuma verificação do ensaio a ataca. | T6: conta forjada (metadado do seed, `encrypted_password` nulo, e-mail novo), `privado.provisionar_primeiro_administrador` devolve `criado` | Marcar a conta por um campo que a pessoa não grava: exigir também `auth.users.invited_at is not null` e `last_sign_in_at is null` (o OTP e o cadastro não preenchem `invited_at`; o `generateLink` de convite preenche, a verificar num projeto, PEND-235), ou gravar `app_metadata` pelo `updateUserById` logo depois do `generateLink` e conferir `raw_app_meta_data`. Corrigir a divergência 3. Verificação nova no ensaio com a conta forjada (sem `invited_at`) e Prova que tira a guarda. |
| R0020-02 | média | `scripts/provisionar/conferir-instalacao.ts:90-104` | **A conferência das funções ignora o USAGE no schema.** `has_function_privilege(current_user, oid, 'execute')` não considera o `USAGE` em `privado` (nem em `public` para `eventos_limite`). Um papel com `EXECUTE` nas funções e sem `USAGE` no schema sai "33 de 33" e "[ok]", e a primeira chamada do app falha com `permission denied for schema privado`. É justamente o erro de grant que a PEND-216 quer pegar antes do go-live. | T9: papel sem `USAGE` em `privado`, com `EXECUTE` nas funções: conferência "[ok] ... 33 de 33"; `select privado.fuso_da_instalacao()` pelo mesmo papel: `ERROR: permission denied for schema privado` | Conferir também `has_schema_privilege(current_user, 'privado', 'usage')` e `has_schema_privilege(current_user, 'public', 'usage')` e reprovar o item sem eles. Teste unitário com o fato ausente. |
| R0020-03 | média | `scripts/seed.ts:350`; `scripts/provisionar/conferir-instalacao.ts:284` | **Os dois scripts saem com 0 sem fazer nada.** A guarda `import.meta.url === \`file://${process.argv[1]}\`` compara a URL (com escape de espaço e acento, e com o caminho real) com o caminho cru. Num repositório em pasta com espaço ou acento (por exemplo "Área de Trabalho") ou aberto por symlink, `principal()` nunca roda: nenhuma saída e código 0. Para a conferência, 0 é "nenhum item falhou" (RF-H11): um portão de go-live que passa sem ter lido o banco. Para o seed, o operador vê 0 sem arquivo. O CT-H05 roda de um caminho sem espaço e não pega. A guarda do seed já existia na 0.18.2; a da conferência é nova. | T10: `env -i PATH=$PATH node "<symlink com espaço>/scripts/seed.ts"` e `.../conferir-instalacao.ts`: nenhuma linha, `rc=0`; pelo caminho real, "Seed recusado" e `rc=1` | Trocar a guarda por `if (import.meta.main)` (Node 22.18 em diante, o piso do `engines`; experimental, ver R4 acima) ou por `realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])`. Estender o CT-H05 para rodar por um symlink com espaço no nome. |
| R0020-04 | média | `docs/provisionamento.md:87`, `:111-112`, `:140`; `scripts/seed.ts:114`, `:218`; `package.json` (`db:seed`, `instalacao:conferir`) | **O operador pode semear ou conferir o projeto errado.** (a) `node --env-file` não sobrescreve variável já exportada no shell: um `POSTGRES_URL_NON_POOLING` ou `POSTGRES_URL` de outra instalação no ambiente do operador vence o `seed.env`. (b) O seed mostra o host do Auth, mas nunca o do Postgres, e não confere que os dois são do mesmo projeto; a linha "Projeto:" só sai no fim, depois do espelho, do Auth e do perfil. Com Auth da instalação A e banco da B, o `generateLink` cria a conta em A e o banco recusa (42501), deixando conta órfã em A. (c) O passo 9.6 manda rodar `npm run instalacao:conferir`, que lê o `.env.local` do repositório (em geral o de desenvolvimento) e não o `conferir.env`, apagado no passo 7. (d) Sem `POSTGRES_URL_NON_POOLING`, o seed cai na `POSTGRES_URL`, contra a P-286 e o `.env.example:23-25`. | T11: `X=do_shell node --env-file=t.env` imprime `do_shell`; seed com `POSTGRES_URL_NON_POOLING` exportado no shell usou o do shell e não o do arquivo (`Seed falhou (ECONNREFUSED)`) | Runbook: rodar sempre com `env -i PATH="$PATH" node --env-file=...` e, no 9.6, com o `conferir.env` (guardar até o fim, ou recriar). Seed e conferência: comparar o ref do projeto no host do Postgres (`db.<ref>.supabase.co` ou o usuário `postgres.<ref>` do pooler) com o do `NEXT_PUBLIC_SUPABASE_URL` e recusar divergência (a forma dos hosts está a verificar num projeto); imprimir a linha "Projeto:" antes de qualquer escrita. Exigir `POSTGRES_URL_NON_POOLING` no seed. |
| R0020-05 | média | `docs/provisionamento.md:120-121`, `:140`; `specs/0020-provisionamento-e-primeiro-administrador.md:99` (divergência 2) | **O reenvio não revoga o link anterior, e o runbook o trata como remédio para link perdido.** `--reenviar-convite` pede um `recovery`; no GoTrue, o token de convite e o de recuperação são guardados separados (`confirmation_token` e `recovery_token`), e nada no seed invalida o de convite: pelo que conheço do Auth, o link `type=invite` do primeiro arquivo continua valendo até vencer (a verificar, PEND-235). O runbook diz "o anterior não serve mais (a verificar)" e manda reenviar quando o link foi "perdido ou vencido". Se "perdido" for "pode ter vazado", quem tem o arquivo antigo ainda chega à TELA-006 e define a senha da administradora; quem usar primeiro fica com a conta. Não há procedimento para link vazado. | Leitura do fluxo; não reproduzível sem o Auth real (o Auth falso não modela os tokens) | Conferir no projeto (PEND-235) se o `recovery` invalida o `invite`. Se não invalida: no runbook, tratar link perdido como vazado até prova em contrário, com o procedimento (por exemplo, apagar a conta do Auth e o perfil pendente pelo operador e semear de novo, ou banir até o vencimento) e a validade do link (PEND-239); considerar o reenvio por `invite`, que no GoTrue tende a trocar o token da conta ainda não confirmada (a verificar). Corrigir a divergência 2 e a linha 121. |
| R0020-06 | média | `supabase/migrations/20261219100000_cria_provisionamento_do_primeiro_administrador.sql:106-108`, `:136-141`; `specs/0020-provisionamento-e-primeiro-administrador.md:51` | **"Dois seeds em série" só vale em READ COMMITTED.** A trava `for update` na linha da instalação não muda a linha. Em REPEATABLE READ (ou com `default_transaction_isolation` do papel ou do banco nesse nível), a segunda transação pega a trava depois do commit da primeira, mas a contagem de `outros_administradores` usa o instantâneo do começo da transação, não vê o perfil novo, e cria o segundo administrador. O AGENTS.md já registra esse padrão: as funções que dependem de READ COMMITTED recusam fora dele (`reservar_tentativa_de_limite`, `motivo_de_retencao_de_email`). Precisa de dois operadores e configuração fora do padrão, mas a spec afirma a serialização sem essa condição, e o ensaio não tem a corrida. | T5: dois `psql`, o primeiro segura a transação, o segundo com `default_transaction_isolation=repeatable read`: os dois devolvem `criado`, dois administradores; em READ COMMITTED, o segundo recebe 42501 | Recusar fora de READ COMMITTED (`current_setting('transaction_isolation') <> 'read committed'`, 55000), como as outras funções do projeto, ou trocar o `select ... for update` por um `update public.instalacao set ...` que gere 40001 em REPEATABLE READ. Verificação de duas conexões pelo `dblink` no ensaio, como o LIM14. |
| R0020-07 | baixa | `scripts/seed.ts:224-245`; `specs/0020-provisionamento-e-primeiro-administrador.md:52`; `docs/provisionamento.md:127` | O espelho `permite_demo` é gravado antes de conferir o `--link-em`. A spec (RF-H05) e o runbook dizem que, com o arquivo recusado, "nada muda no Auth nem no banco"; a mensagem do seed diz só "Nada alterado no Auth". Gravar o espelho a cada execução é desejado (RF-H07), mas a frase é falsa. | T2: com o arquivo existente, a saída mostra o espelho e a recusa na mesma execução | Corrigir o texto da spec e do runbook ("nada muda no Auth nem no perfil; o espelho é alinhado") ou conferir o caminho antes do espelho. |
| R0020-08 | baixa | `scripts/seed.ts:265-268` | "Rode de novo: o seed retoma de onde parou" é enganoso em dois casos. (a) O perdedor da corrida (R0020-06, em READ COMMITTED) já deixou a conta convidada no Auth, com o metadado do seed e um token de convite válido; rodar de novo recusa ("Instalação já tem administrador") e a conta órfã fica. (b) Se o perfil foi gravado e a escrita do arquivo falhou (disco cheio), o arquivo é apagado e a nova execução sem `--reenviar-convite` diz "Nada alterado". | T12: dois seeds simultâneos com e-mails diferentes: um `Falhou (42501). Rode de novo...`; a nova execução recusa; `auth.users` mantém a conta do perdedor sem perfil | Mensagem pelo código: 42501 diz "outro seed criou o administrador; apague a conta órfã no painel do Auth"; falha depois de `provisionar` diz "use --reenviar-convite". Linha no runbook para a conta órfã. |
| R0020-09 | baixa | `scripts/seed.ts:247-254`, `:287-289` | Na retomada, o perfil é gravado para `estado.conta_id` (a conta mais antiga com o e-mail, `estado_do_provisionamento`, linha 76) e o link é gerado pelo e-mail, sem conferir que `r.usuarioId` do `generateLink` é a mesma conta. Com duas contas com o mesmo e-mail (usuário de SSO e usuário comum, que o Auth permite), o link pode ser de outra conta que não a promovida. | Leitura | Recusar quando `r.usuarioId !== provisionarDepois` (e o mesmo no reenvio, contra o id do perfil), sem gravar o arquivo. |
| R0020-10 | baixa | `docs/provisionamento.md:79-101`, `:137`, `:140`; `scripts/provisionar/conferir-instalacao.ts:200-204` | Runbook executável, mas com tropeços: (a) no passo 7, antes do seed do passo 8, a conferência sempre sai com 1 (o espelho padrão é `true` e a instalação de cliente tem `FEEDSM_PERMITE_DEMO=false`), o que o operador lê como reprovação; (b) o passo 9.3 apaga o `seed.env`, que o 9.6 ("volte ao passo 8 com `--reenviar-convite`") precisa; (c) sem leitura de `perfis`, a conferência diz "ainda não criado: rode npm run db:seed", quando o certo é "sem leitura pelo papel". | T9: papel sem grant: "[a verificar] Primeiro administrador do seed: ainda não criado: rode npm run db:seed" | (a) Dizer no passo 7 que o item do espelho falha até o passo 8, ou mover a conferência para depois do seed e repetir no fim; (b) apagar o `seed.env` só no fim do passo 9; (c) detalhe "sem leitura pelo papel" quando `leitura.pode` é falso. |
| R0020-11 | baixa | `docs/08-processos/operacao-e-runbooks.md:456`; `20261219100000_...sql:34`; `20261219100100_...sql:28`; `AGENTS.md:100` | R13: (a) a consulta de diagnóstico do RB-15 não lista `segundo_fator_desbloqueado_pelo_operador`, então o operador não vê o desbloqueio anterior que ele mesmo fez; (b) o cabeçalho da 20261219100000 diz "nenhuma das quatro" para cinco funções; (c) o da 20261219100100 cita PRV09e para os grants, que estão em PRV09f; (d) o AGENTS.md:100 ainda diz que `permite_demo` é "gravado no provisionamento como `demo_dedicada`", contra a entrada nova da linha 149 (gravado só por `privado.sincronizar_permite_demo`). | `grep` nas linhas citadas | Acrescentar a ação na consulta; corrigir os dois comentários (em migração nova não se edita a aplicada: só vale se ainda não foi aplicada em nenhum projeto, o que é o caso, "ainda não há projeto hospedado"); alinhar a linha 100 do AGENTS.md. |
| R0020-12 | baixa | `supabase/migrations/20261219100100_cria_desbloqueio_do_segundo_fator_pelo_operador.sql:42-48`; `qa/banco/provar-regressao.sh` (Prova 43) | O desbloqueio pelo operador depende de engenharia social contra o operador (a função não sabe quem pediu). Duas lacunas pequenas: (a) só a recusa com outro administrador tem Prova (43); a recusa de quem não é administrador ativo (PRV09c) não tem, e sem ela o operador desbloqueia qualquer pessoa sem trilha de administrador; (b) a pessoa desbloqueada não recebe aviso; se o pedido veio de quem tem a senha dela, a dona da conta não fica sabendo. A versão do administrador (`public.desbloquear_segundo_fator_usuario`) também não avisa, então é melhoria, não regressão. | Leitura; PRV09c passa | Prova 44 que tira a guarda de administrador ativo e exige PRV09c. Aviso `conta.seguranca` à pessoa nos dois desbloqueios, por `privado.avisar_seguranca_da_conta` (que tem o teto de 10 minutos). |

## 3. Respostas às perguntas da revisão

| Pergunta | Resposta |
| --- | --- |
| Tomar a instalação promovendo conta existente | Não: perfil existente nunca é promovido e conta sem o metadado é recusada, também pelo dono (T6, PRV02). |
| Segundo seed | Não: "Nada alterado" ou recusa, conforme o estado (T4). |
| Corrida entre dois seeds | Não em READ COMMITTED (T5); sim em REPEATABLE READ (R0020-06). |
| Conta criada pelo Auth com `feedsm_origem` de cadastro aberto ou `user_metadata` | O metadado não é confiável (R0020-01). Não dá acesso a quem não controla a caixa de `ADMIN_EMAIL`. |
| Funções novas pela sessão ou por `service_role` | Não: só o dono executa (T8, PRV05, PRV09f). |
| Vazamento do link | Arquivo 0600 criado atomicamente, sem seguir symlink, mesmo com `umask 000`; nada no terminal, no log nem na mensagem de erro. O que vaza é o link antigo depois do reenvio (R0020-05). |
| Desbloqueio para burlar o segundo fator | Não burla: zera o contador, não o fator (R0020-12 para as lacunas). |
| Conferência só leitura | Sim (T7). Mas pode aprovar sem o grant de schema (R0020-02) e sair com 0 sem rodar (R0020-03). |
| Idempotência | Sim (T4). |
| Runbook de ponta a ponta, contra AGENTS.md, `.env.example` e `lib/env.ts` | Executável com os tropeços de R0020-04, R0020-10 e R0020-11. As variáveis do seed batem com `.env.example` e `lib/env.ts`; a divergência é o recuo para `POSTGRES_URL` (R0020-04 d). |

## 4. Evidências

Comandos rodados no worktree da revisão (Node 22.23.5, Postgres 16). O cluster de prova é local (`initdb` temporário, porta local), com `qa/banco/stubs.sql` e todas as migrações de `supabase/migrations/` em ordem. Os e-mails das fixtures são do domínio reservado `exemplo.invalid`.

**T0. Suítes.**

```text
npm test                       Test Files 84 passed (84), Tests 1627 passed (1627)
npm run db:ensaio              TOTAL=2301 PASSOU=2301 FALHOU=0, rc=0
npm run db:ensaio:regressao    rc=0; Provas 39 a 43: falham exatamente PRV02a e PRV02b, PRV04a, PRV08a, PRV02d e PRV09b
```

**T1. Seed numa instalação livre, com `umask 000`.**

```text
$ umask 000; env -i PATH=$PATH node --env-file=seed.env scripts/seed.ts --link-em saida/link1.txt
Projeto: <host do Auth falso> · ambiente: production
instalacao.permite_demo = false (gravado agora), espelho de FEEDSM_PERMITE_DEMO.
Primeiro administrador criado: perfil seed, papel administrador, troca de senha pendente.
Link gravado em .../saida/link1.txt (0600).
rc=0
-rw------- 1 root root 239 link1.txt
<site>/confirmar-acesso?token_hash=<hex>&type=invite
perfis: seed | troca pendente | e-mail em minúsculas; papeis_usuario: administrador
auditoria: instalacao UPDATE, papeis_usuario INSERT, perfis INSERT, todas como sistema
```

**T2. Caminho do arquivo.** Arquivo existente, symlink pendente e symlink para arquivo existente: "--link-em recusado: o arquivo já existe ou não pode ser criado. Nada alterado no Auth.", `rc=1`; o alvo do symlink pendente não foi criado e o do existente não mudou. Dentro do repositório e por pasta symlink para o repositório: "o arquivo do link precisa ficar fora do repositório", `rc=1`.

**T3. Falhas depois de aberto.** Hash fora do formato: "Falhou (sem_link)", `rc=1`; Auth fora do ar: "Falhou (desconhecido)", `rc=1`; URL do Postgres com senha e porta fechada: "Seed falhou (ECONNREFUSED). Nada foi impresso do link nem das credenciais.", `rc=1`. Nos três, nenhum arquivo novo na pasta e nenhuma parte da URL ou do link no terminal.

**T4. Reexecução, reenvio e retomada.** Segunda execução: "Nada alterado: o primeiro administrador já foi criado..." (0). `--reenviar-convite`: "Link novo gerado", arquivo com `type=recovery` (0). Conta do Auth com o metadado do seed e sem perfil (tentativa anterior que falhou): "Conta criada numa tentativa anterior retomada", link `type=recovery` (0).

**T5. Corrida** (função chamada por dois `psql`, o primeiro segura a transação por 2 s):

```text
== read committed
ERROR:  instalação já tem administrador; convide novos administradores pelo painel
criado
administradores: 1
== repeatable read
criado
criado
administradores: 2
```

**T6. Conta forjada** (o que o `signInWithOtp` com `options.data` grava, num banco copiado do de prova):

```sql
insert into auth.users (id, email, encrypted_password, raw_user_meta_data)
values ('e0000000-0000-0000-0000-000000000001', '<e-mail novo>', null, '{"feedsm_origem":"seed"}');
select privado.estado_do_provisionamento('<e-mail novo>') ->> 'conta_do_seed';   -- true
begin; select privado.provisionar_primeiro_administrador('e0000000-...-000000000001', 'Forjada'); rollback;  -- criado
```

**T7. Conferência só leitura**, com `alter system set log_statement = 'all'`: o log do servidor mostra `begin read only`, as consultas de `pg_catalog`, `to_regclass`, `has_*_privilege`, `instalacao`, `perfis` e `commit`; nenhuma outra instrução.

**T8. Execução das funções novas por papel** (todos os papéis não superusuários do cluster): só `postgres`; `proacl` de `provisionar_primeiro_administrador` e `desbloquear_segundo_fator_pelo_operador`: `{postgres=X/postgres}`.

**T9. Conferência como papel sem grants e sem USAGE.** Sem nada: funções, `eventos_limite` e o espelho reprovados, `rc=1` (correto). Com `grant execute on all functions in schema privado` e `select, insert, delete` em `eventos_limite`, mas sem `USAGE` no schema: "[ok] Funções de privado executáveis pelo papel da POSTGRES_URL (...): 33 de 33"; o mesmo papel em `select privado.fuso_da_instalacao()`: `ERROR: permission denied for schema privado`.

**T10. Guarda de execução direta.**

```text
$ ln -s <repositório> "repo com espaço"
$ env -i PATH=$PATH node "repo com espaço/scripts/seed.ts"; echo rc=$?
rc=0
$ env -i PATH=$PATH node "repo com espaço/scripts/provisionar/conferir-instalacao.ts"; echo rc=$?
rc=0
$ env -i PATH=$PATH node <repositório>/scripts/seed.ts
Seed recusado:
  - ADMIN_EMAIL: não definida
```

O mesmo com uma pasta de nome acentuado (`Área/`): `import.meta.url` sai com `%C3%81rea`, diferente de `process.argv[1]`.

**T11. Precedência do ambiente.** `X=do_shell node --env-file=t.env -e 'console.log(process.env.X)'` com `X=do_arquivo` no arquivo imprime `do_shell`. O seed com `POSTGRES_URL_NON_POOLING` exportado no shell (porta fechada) e outro valor no `seed.env` usou o do shell.

**T12. Dois seeds simultâneos pelo script, e-mails diferentes.** Um termina "Primeiro administrador criado"; o outro "Falhou (42501). Rode de novo: o seed retoma de onde parou." Em `auth.users`, as duas contas com o metadado do seed, só uma com perfil. Rodar de novo o perdedor: "Instalação já tem administrador" (1).

## 5. Pendências propostas

| Id | Proposta |
| --- | --- |
| R0020-01 a R0020-05 | Corrigir antes do go-live da primeira empresa (cadastro aberto, grants e projeto certo são exatamente o que o provisionamento confere) |
| R0020-06 | Corrigir junto com R0020-01 (mesma função, mesma migração nova) |
| PEND-235 (acréscimo) | Conferir num projeto: `invited_at` preenchido pelo `generateLink` de convite e vazio no OTP; se o `recovery` invalida o `invite` da mesma conta; se um segundo `invite` para conta não confirmada troca o token |
| R0020-07 a R0020-12 | Pendência ou próxima versão |

## Reconferência da 0.19.1

Revisor: o mesmo agente de segurança e operação da revisão acima, sem participação na escrita das correções (R19). Data: 2026-12-12. Base reconferida: branch `claude/vigilant-faraday-fp30fl`, ponta `d141692`, versão 0.19.1; correções em `4739d9b` a `1d55d70` (seção 15 da spec 0020, CHANGELOG 0.19.1, migrações `20261219100200`, `20261219100300` e `20261219100400`, `scripts/seed.ts`, `scripts/provisionar/ambiente.ts`, `scripts/provisionar/conferir-instalacao.ts`, `qa/banco/provisionamento.sql`, `qa/banco/provar-regressao.sh`, `docs/provisionamento.md`).

Nada foi rodado contra Supabase ou Vercel reais. Como na revisão, o seed e a conferência rodaram pelos scripts de verdade (supabase-js e postgres.js de verdade, `env -i` e `node --env-file`) contra um Postgres 16 local com `qa/banco/stubs.sql` e todas as migrações, e contra um Auth falso local que responde a `POST /auth/v1/admin/generate_link` e a `PUT /auth/v1/admin/users/<id>` gravando em `auth.users` do stub. O Auth falso junta `app_metadata` às chaves existentes e preenche `invited_at` no convite porque foi escrito assim: ele prova a sequência de chamadas do seed, não o comportamento do GoTrue, que continua **a verificar** (PEND-235). O cluster, o Auth falso e os arquivos de prova foram apagados no fim.

### R1. Veredito

**Aprovado com ressalvas.** Os doze achados da revisão estão corrigidos ou, onde a correção depende do Auth real, mitigados e marcados a verificar. As barreiras novas estão no banco e cada uma tem prova que falha sem ela. Nenhuma regressão de segurança encontrada. Os quatro achados novos são baixos: mensagens e conferências que falham fechado, mas sem dizer ao operador o que corrigir, e duas lacunas pequenas na conferência do ambiente do operador. Nenhum bloqueia o go-live da primeira empresa; podem ir para pendência.

| Severidade | Achados novos |
| --- | --- |
| Crítica | 0 |
| Alta | 0 |
| Média | 0 |
| Baixa | 4 (R0020-13 a R0020-16) |

### R2. Situação de cada achado

| ID | Situação | Evidência reproduzida |
| --- | --- | --- |
| R0020-01 | Corrigido (comportamento do Auth real a verificar) | `privado.conta_criada_pelo_seed` (cópia em `20261219100200`) exige marca em `raw_app_meta_data`, `invited_at`, `last_sign_in_at` nulo e senha vazia; `raw_user_meta_data` não decide mais nada. A conta forjada da revisão (T6: só o metadado de usuário, sem senha) agora é recusada (PRV01e, PRV02h). Mutação de cada uma das quatro condições, uma por vez, no banco de prova (RC1): sem a da senha passa só a conta com senha; sem a da marca, só a sem marca; sem a do convite, só a sem convite; sem a da entrada, só a que já entrou. Cada fixture de PRV02b e PRV02i a PRV02k difere da conta do seed num fato só, então nenhuma condição fica sem verificação. R4: `AdminUserAttributes.app_metadata` "Only a service role can modify" (`node_modules/@supabase/auth-js/dist/module/lib/types.d.ts:476-482`, auth-js 2.120.0); `UserAttributes` só tem `data` (`:460`), que é `raw_user_meta_data` (`:455`, `:464`); `GenerateInviteOrMagiclinkParams.options` é `Pick<GenerateLinkOptions, 'data' \| 'redirectTo'>` (`:798-803`), sem `app_metadata`; `signInWithOtp` só aceita `data` (`:577-601`). Nenhum outro caminho do código grava `app_metadata`: `git grep` por `app_metadata` e `raw_app_meta_data` em `lib/`, `app/`, `scripts/` e `supabase/` só acha a chamada do seed e o gancho de token, que mexe no claim do JWT, não na coluna. Seed de verdade (RC2): conta com `{"provider", "providers", "feedsm_origem": "seed"}`, perfil `seed` pendente, link `type=invite` no arquivo 0600. Falha entre o `generateLink` e a marca (RC3): "Falhou ao marcar a conta como do seed ... ficou órfã", sem arquivo; a nova execução recusa ("conta no Auth sem perfil que não foi criada pelo seed"), sem retomar pelo metadado de usuário. Janela entre as duas chamadas: o token do convite só existe na memória do seed, e a conta sem a marca nunca é retomada; a falha nessa janela deixa conta órfã, não conta promovível. Ver a observação O1 |
| R0020-02 | Corrigido | RC4: papel com EXECUTE nas 33 funções e sem USAGE em `privado`: "[falhou] Funções de privado ... sem USAGE no schema privado ...; 33 de 33 com EXECUTE", saída 1 (na revisão, "[ok]"). Sem USAGE em `public`, a conferência também sai com 1, mas por outro caminho (R0020-16) |
| R0020-03 | Corrigido | RC5: `node "<pasta Área de Trabalho>/<symlink 'repo com espaço'>/scripts/seed.ts"` e o mesmo para `conferir-instalacao.ts`, com ambiente vazio: "Seed recusado" e "Conferência recusada", saída 1 (na revisão, nada e 0). Nenhum outro script tem a guarda antiga (`git grep 'file://${process.argv'` vazio). `import.meta.main` conferido como `true` no Node 22.23.5. Ver a observação O2 |
| R0020-04 | Corrigido em parte | (a) RC6: `POSTGRES_URL_NON_POOLING` exportado no shell, diferente do `seed.env`: recusado, só com o nome, saída 1. `util.parseEnv` lê igual ao `node --env-file` (aspas simples, duplas e crase, `export`, comentário no fim da linha, `#` dentro de aspas, `\n`, espaço em volta do `=`, valor vazio: as oito formas iguais); com vários `--env-file`, o último vence nos dois. `--env-file` não é aceito em `NODE_OPTIONS`, então não há arquivo fora de `execArgv`. Mas a variável que falta no arquivo e existe no shell passa sem aviso (R0020-14). (b) RC6: ref da API diferente do usuário `postgres.<ref>` do pooler: recusado antes de conectar. Fora das duas formas, "a verificar" e segue (decisão documentada). (c) As linhas do projeto saem antes de qualquer escrita, mas não dão tempo de interromper (R0020-15). (d) Sem `POSTGRES_URL_NON_POOLING`, "não definida", saída 1. (e) Passo 9.6 com o `conferir.env`, guardado até o 9.7 |
| R0020-05 | Corrigido em parte (mitigação; revogação a verificar) | O seed avisa no reenvio que o link anterior pode continuar valendo (RC7); a divergência 2 da spec e o runbook não dizem mais que o anterior "não serve mais"; o runbook ganhou "Link perdido ou vazado", que trata o perdido como vazado e detecta o uso por outra pessoa pela trilha. A consulta do item 1 roda no banco de prova (`public.auditoria`, `criado_em`, `acao = 'politica_aceita'`, ação gravada por `20261218100600`). A prevenção (o reenvio revogar o `invite`, ou banir a conta durante o reenvio) continua a verificar num projeto (PEND-235): é detecção depois do fato, não barreira |
| R0020-06 | Corrigido | `20261219100300` recusa (25000) fora de READ COMMITTED antes da trava. RC8: com `default_transaction_isolation = 'repeatable read'` no banco, o seed de verdade recebe 25000 e nenhum perfil é gravado. Em READ COMMITTED, o padrão do Postgres e da conexão do postgres.js do seed (`max: 1`, comandos fora de transação explícita), o seed cria o administrador (RC2), e dois seeds simultâneos com e-mails diferentes deixam um só administrador (RC9). A recusa não quebra o seed real; quebra a mensagem dele (R0020-13) |
| R0020-07 | Corrigido | RF-H05 (spec, linha 52), runbook (tabela do passo 8) e a mensagem do seed dizem que o espelho é alinhado mesmo com o arquivo recusado (RC7) |
| R0020-08 | Corrigido | RC9: o perdedor da corrida diz "Falhou (42501): o banco recusou ... A conta criada agora no Auth ficou órfã: apague a conta de ADMIN_EMAIL no painel do Auth ...", saída 1; rodar de novo diz "Instalação já tem administrador" (`scripts/seed.ts`, `sair(1, ...)`). Falha da marca: mensagem própria (RC3). Falha depois do perfil: "use --reenviar-convite e um arquivo novo" (`tests/unit/seed.test.ts`). O runbook tem "Conta órfã no Auth" |
| R0020-09 | Corrigido | RC10: Auth falso que devolve outro id no `recovery`: "Falhou no Auth (conta_diferente)", saída 1, sem arquivo; com o id certo, "Link novo gerado" |
| R0020-10 | Corrigido | (a) e (b) no texto do passo 7 e do 9; (c) RC4: papel sem leitura de `perfis`: "[a verificar] Primeiro administrador do seed: sem leitura de instalacao, perfis ou papeis_usuario pelo papel" |
| R0020-11 | Corrigido | A consulta do RB-15 lista `segundo_fator_desbloqueado_pelo_operador` (`docs/08-processos/operacao-e-runbooks.md:457`); o AGENTS.md:100 diz "gravado só por `privado.sincronizar_permite_demo`". Os dois cabeçalhos errados das migrações aplicadas ficam como estão, com a correção registrada nos cabeçalhos de `20261219100300` e `20261219100400`: aceito (migração aplicada não muda) |
| R0020-12 | Corrigido | (a) Prova 46 tira a recusa de quem não é administrador das duas cópias e PRV09c roda sem nenhum outro administrador ativo, então não passa mais no vazio. (b) RC11: numa instalação recém-semeada, com só a administradora do seed, o desbloqueio pelo operador zera as quatro tentativas, grava a trilha como sistema e avisa a pessoa no app e por e-mail (`conta.seguranca`, `pendente`, `detalhes.pessoa_afetada`); o segundo desbloqueio na janela de 10 minutos também funciona e o e-mail nasce `suprimida`, sem abortar a função. O aviso no desbloqueio pelo administrador continua pendente (decisão documentada) |

### R3. Provas de regressão e cópias inteiras

- As Provas 39 a 42 tiram cada guarda das DUAS cópias de `privado.provisionar_primeiro_administrador` (`20261219100000` e a vigente `20261219100300`) por `sem_guarda`, que confere por `grep`, arquivo por arquivo, que a guarda sumiu e que o resto ficou, e devolve 1 se o `sed` não alcançou uma cópia. A Prova 43 faz o mesmo nas duas cópias do desbloqueio (`20261219100100` e `20261219100400`). Nenhuma migração nova recria função que uma prova anterior remove inteira; `20261219100400` só chama `privado.avisar_seguranca_da_conta` (removida pelas Provas 25 e 30), e o PRV09 só roda quando ela existe.
- Nenhuma verificação nova passa no vazio: PRV09c agora sem nenhum outro administrador; PRV10a e PRV10b usam uma conta válida numa instalação livre, dentro de `do ... raise exception`, então sem a guarda a função criaria o administrador e a verificação falharia sem mudar o estado; PRV09g exige a notificação com o título do desbloqueio, que nenhuma outra verificação do arquivo produz. A metade de e-mail da PRV09g não confere o assunto e aceita a linha `suprimida` (RC11), o que não a deixa vazia porque a metade do app é específica.
- Resultado: `npm run db:ensaio:regressao` saiu com 0, as 47 provas pegam o furo, e cada uma das Provas 39 a 47 falha exatamente no conjunto declarado: 39, PRV02a, PRV02b e PRV02h a PRV02k; 40, PRV04a; 41, PRV08a; 42, PRV02d; 43, PRV09b; 44, PRV01e e PRV02h a PRV02k; 45, PRV10a e PRV10b; 46, PRV09c; 47, PRV09g. As Provas 25 e 30, que pulam o PRV09, continuam passando com os conjuntos delas.

### R4. Achados novos

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção sugerida |
| --- | --- | --- | --- | --- | --- |
| R0020-13 | baixa | `scripts/seed.ts:245`; `supabase/migrations/20261219100300_exige_read_committed_no_provisionamento.sql` | **O seed só descobre o isolamento errado depois de criar a conta no Auth, e manda rodar de novo em laço.** A guarda nova recusa no `provisionar`, a última chamada do fluxo: antes dela o seed já criou a conta convidada e gravou a marca. A mensagem do 25000 cai no caso genérico, "Falhou (25000). Rode de novo: a conta marcada como do seed é retomada.", e rodar de novo dá o mesmo 25000 até alguém achar o `default_transaction_isolation` do papel ou do banco. Falha fechado (nenhum perfil), e a retomada funciona depois de corrigir, mas a mensagem não diz o que corrigir e cada tentativa pede um link novo ao Auth. | RC8: banco com `default_transaction_isolation = 'repeatable read'`: duas execuções com "Falhou (25000). Rode de novo ...", conta no Auth com a marca e sem perfil; depois de `alter database ... reset`, "Conta criada numa tentativa anterior retomada" (0) | Conferir o isolamento antes do Auth (por exemplo `select current_setting('transaction_isolation')` na porta do estado, sem mexer no esquema estrito de `estado_do_provisionamento`) e recusar com "a conexão do dono não está em READ COMMITTED (default_transaction_isolation)"; mensagem própria para 25000 em `mensagemDaFalha` |
| R0020-14 | baixa | `scripts/provisionar/ambiente.ts:78` | **A conferência do ambiente só olha as variáveis que o arquivo tem.** `divergenciasDoAmbiente` filtra `doArquivo[nome] !== undefined`: se o `seed.env` (ou o `conferir.env`) esquece uma linha, o valor exportado no shell é usado sem aviso, que é o caso de R0020-04 (a) com um passo a menos. Com `POSTGRES_URL_NON_POOLING` de outra instalação no shell e ausente do arquivo, o seed conectou no banco do shell. A conferência do ref pega o caso quando os dois hosts estão nas formas do Supabase; fora delas (banco local, domínio próprio, IPv4 dedicado), nada barra. O runbook com `env -i` evita, mas a conferência no código existe justamente para quem não usar `env -i`. | RC6: `env -i PATH=... POSTGRES_URL_NON_POOLING=<porta fechada> node --env-file=<seed.env sem a linha>`: o seed seguiu, "Projeto: ...", "a verificar", e falhou só ao conectar (ECONNREFUSED) | Quando há `--env-file`, recusar também variável lida pelo script que vem do processo e não de nenhum arquivo (só o nome), ou exigir que toda variável obrigatória do esquema esteja num arquivo |
| R0020-15 | baixa | `docs/provisionamento.md:122`; `scripts/seed.ts:270`, `:281` | **"Interrompa (Ctrl+C) antes de qualquer outra linha" não é executável.** O seed mostra as duas linhas do projeto e segue no mesmo instante para `sincronizarDemo` (escrita no banco), o `generateLink` e a marca: no Auth falso, a execução inteira levou menos de um segundo. A linha cumpre a letra de R0020-04 (c), mas não é um portão; com o ref "a verificar", nada separa o operador do projeto errado. | RC2: a saída inteira do convite aparece de uma vez | Portão de verdade: argumento obrigatório com o projeto esperado (por exemplo `--projeto <ref ou host do Auth>`), conferido contra `NEXT_PUBLIC_SUPABASE_URL` antes de qualquer leitura, ou confirmação interativa quando o ref é "a verificar"; corrigir o passo 8.3 do runbook |
| R0020-16 | baixa | `scripts/provisionar/conferir-instalacao.ts:113-118`, `:187-188` | **Sem USAGE no schema `public`, a conferência morre com 42501 em vez de reprovar o item.** A consulta de `eventos_limite` (`to_regclass('public.eventos_limite')` e `has_table_privilege` pelo nome) levanta "permission denied for schema public" antes de `avaliar`; o ramo `f.schemas.public` falso nunca é alcançado num banco de verdade e só é provado pelo fato simulado do teste unitário. A saída é "Conferência falhou (42501). Nada foi alterado.", com 1: fecha certo, mas sem dizer qual grant falta, que é o propósito do item (PEND-216). | RC4: `revoke usage on schema public` do papel e de `public`: "Conferência falhou (42501)", saída 1; o log do servidor mostra o erro na consulta de `eventos_limite` | Ler o USAGE de `public` antes e pular as consultas que dependem dele quando falta (ou usar `has_table_privilege` por OID de `pg_class` com `relnamespace`), para o item reprovar com o detalhe; teste com o papel sem USAGE de verdade no ensaio ou no CT-H07 |

### R5. Observações a verificar (sem achado)

- **O1. `invited_at` não prova que o convite criou a conta.** Pelo que conheço do GoTrue (a verificar, PEND-235), o `generateLink` de `invite` para um e-mail com conta ainda não confirmada não recusa: reaproveita a conta e preenche `invited_at`, e o seed marca o id que o Auth devolve. Uma conta criada pelo cadastro aberto com o e-mail de `ADMIN_EMAIL` entre a leitura do estado e o `generateLink` (uma janela de milissegundos) ficaria com os quatro fatos se fosse por `signInWithOtp` (sem senha, sem entrada). Não dá acesso a quem não controla a caixa de `ADMIN_EMAIL`, o mesmo limite da revisão; pelo `signUp` com senha, a conta é recusada no banco e fica órfã. Fora da janela, a leitura do estado antes do Auth recusa a conta já existente. Acrescentar à PEND-235: o comportamento do `invite` com conta não confirmada.
- **O2. `import.meta.main` fora do piso.** Num Node 22 anterior ao 22.18 com `--experimental-strip-types`, `import.meta.main` é `undefined` e os dois scripts voltariam a sair com 0 sem fazer nada. Sem a flag, o Node anterior nem roda `.ts`, e o `engines` pede 22.18 (o npm não o impõe sem `engine-strict`). Risco pequeno; uma guarda que recusa quando `import.meta.main` não é booleano fecharia.
- **O3.** O desbloqueio pelo administrador (`public.desbloquear_segundo_fator_usuario`) continua sem aviso à pessoa; está registrado como pendência na seção 15 da spec.

### R6. Evidências

Node 22.23.5, Postgres 16, worktree na ponta `d141692`. E-mails do domínio reservado `exemplo.invalid`; hosts, chaves e hashes omitidos.

```text
npm test                       Test Files 85 passed (85), Tests 1654 passed (1654)
npm run lint                   sem erro
npm run typecheck              sem erro
npm run db:ensaio              TOTAL=2309 PASSOU=2309 FALHOU=0, rc=0
npm run db:ensaio:regressao    rc=0; 47 provas; 39 a 47 com os conjuntos exatos da seção R3
```

**RC1. Mutação das condições da conta do seed.** Numa transação desfeita no fim, quatro contas que diferem da do seed num fato só e a função recriada sem uma condição de cada vez: "sem senha: aceitas=m4", "sem marca: aceitas=m3", "sem convite: aceitas=m1", "sem entrada: aceitas=m2" (cada conta aceita é exatamente a que tem aquele fato errado).

**RC2. Seed de verdade numa instalação livre** (`env -i PATH=... HOME=... node --env-file=<seed.env> scripts/seed.ts --link-em <fora do repositório>`, `umask 000`):

```text
Projeto: <host do Auth falso> · ambiente: production
Postgres (POSTGRES_URL_NON_POOLING): a verificar se é o mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (host fora do formato do Supabase).
instalacao.permite_demo = false (gravado agora), espelho de FEEDSM_PERMITE_DEMO.
Primeiro administrador criado: perfil seed, papel administrador, troca de senha pendente.
Link gravado em <arquivo> (0600).
rc=0
-rw------- <arquivo>; conteúdo: <site>/confirmar-acesso?token_hash=<hex>&type=invite
auth.users: encrypted_password vazio, raw_app_meta_data {"provider", "providers", "feedsm_origem": "seed"}, invited_at preenchido, last_sign_in_at nulo
perfis: seed, troca pendente
```

**RC3. Falha da marca** (Auth falso com `PUT /admin/users/<id>` em 500): "Falhou ao marcar a conta como do seed (desconhecido). A conta criada agora no Auth ficou órfã: ...", sem arquivo; Auth de volta, nova execução: "Recusado: ADMIN_EMAIL tem conta no Auth sem perfil que não foi criada pelo seed ...". A conta ficou com `feedsm_origem` só em `raw_user_meta_data`.

**RC4. Conferência como papel `rev_app`** (EXECUTE nas funções de `privado`, select, insert e delete em `eventos_limite`, USAGE em `public`, sem USAGE em `privado`, sem leitura de `perfis`): "[falhou] Funções de privado ... sem USAGE no schema privado (o EXECUTE não basta: permission denied for schema); 33 de 33 com EXECUTE"; "[a verificar] Primeiro administrador do seed: sem leitura de instalacao, perfis ou papeis_usuario pelo papel: a verificar"; saída 1. Com USAGE em `privado` e sem USAGE em `public` (revogado também de `public`): "Conferência falhou (42501). Nada foi alterado.", saída 1; no log do servidor, `ERROR: permission denied for schema public` na consulta que começa por `select to_regclass('public.eventos_limite') is not null as existe`.

**RC5. Guarda de execução direta.** Pasta "Área de Trabalho" com symlink "repo com espaço" para o worktree: seed e conferência com ambiente vazio saem com "recusado" e 1.

**RC6. Ambiente do operador.** Shell com `POSTGRES_URL_NON_POOLING` diferente do arquivo: "Seed recusado: POSTGRES_URL_NON_POOLING: o valor exportado no shell é diferente do arquivo de --env-file ...", 1. Arquivo sem a linha e shell com uma porta fechada: o seed seguiu e falhou em "Seed falhou (ECONNREFUSED)", 1. `NEXT_PUBLIC_SUPABASE_URL` de um ref e usuário do pooler de outro: "... são de projetos diferentes do Supabase (ref diferente)", 1, antes de conectar. Arquivo com as oito formas de linha (aspas, `export`, comentários, `\n`, espaço no `=`, vazio): `process.env` igual a `util.parseEnv` em todas. `NODE_OPTIONS=--env-file=...`: "is not allowed in NODE_OPTIONS".

**RC7. Arquivo do link e vazamentos**, repetidos depois da mudança de `entregar`: arquivo existente (conteúdo intacto), symlink pendente (alvo não criado) e caminho dentro do repositório: "--link-em recusado ... Nada alterado no Auth nem no perfil (o espelho foi alinhado).", 1. Auth fora do ar: "Falhou no Auth (desconhecido). Nada foi gravado no perfil ...", 1, sem arquivo. URL do Postgres com senha e porta fechada: "Seed falhou (ECONNREFUSED). Nada foi impresso do link nem das credenciais.", 1; na saída, nenhuma ocorrência da senha, do e-mail, da chave nem de `token_hash`. Em nenhum dos casos o banco ganhou conta ou perfil. Reenvio: "Link novo gerado", arquivo com `type=recovery` e o aviso de que o link anterior pode continuar valendo.

**RC8. Isolamento.** `alter database t set default_transaction_isolation = 'repeatable read'`: o seed criou e marcou a conta, e saiu com "Falhou (25000). Rode de novo: a conta marcada como do seed é retomada.", 1; a segunda execução, o mesmo; nenhum perfil. Depois do `reset`: "Conta criada numa tentativa anterior retomada", 0, link `type=recovery`.

**RC9. Dois seeds simultâneos pelo script, e-mails diferentes, READ COMMITTED.** Um "Primeiro administrador criado"; o outro "Falhou (42501): o banco recusou o primeiro administrador ... A conta criada agora no Auth ficou órfã ...", 1. Uma conta com perfil, a outra sem.

**RC10. Conta diferente.** Auth falso que devolve outro id no `recovery`: "Falhou no Auth (conta_diferente) ...", 1, sem arquivo.

**RC11. Desbloqueio pelo operador no primeiro dia.** Banco recém-semeado, só a administradora do seed, quatro tentativas em `eventos_limite`: `{"tentativas_removidas": 4}`; trilha `segundo_fator_desbloqueado_pelo_operador` como sistema; notificação "Verificação em duas etapas desbloqueada"; `fila_envios` com `conta.seguranca`, e-mail, `pendente`, `detalhes.pessoa_afetada`. Segundo desbloqueio em seguida: `{"tentativas_removidas": 1}`, e-mail `suprimida`, notificação no app de novo.

### R7. Pendências propostas

| Id | Proposta |
| --- | --- |
| R0020-13 a R0020-16 | Pendência ou próxima versão; nenhum bloqueia o go-live |
| PEND-235 (acréscimo) | O `generateLink` de `invite` com conta não confirmada (recusa ou reaproveita, e se preenche `invited_at`), O1 |
