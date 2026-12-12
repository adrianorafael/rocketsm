# Bootstrap do primeiro administrador

Este documento define como nasce o primeiro administrador de uma instalação do FeedSM sem nenhuma rota aberta de cadastro: o script de seed com convite por e-mail (P-026), as variáveis de ambiente, a definição de senha pelo link do convite, a recomendação de MFA, o que o seed recusa, a recuperação quando todos os administradores perdem o acesso, os riscos e os testes. Regras na faixa RN-545 a RN-549. Atende o RF-348 de [../02-requisitos/requisitos-funcionais.md](../02-requisitos/requisitos-funcionais.md), com a diferença registrada no fim da seção 2, e segue a regra R9 e a seção 3 de `references/bootstrap-do-ambiente.md` da skill de padrão de desenvolvimento, com um desvio explicado em RN-546 (onde o papel é gravado). Login e papéis em [autenticacao-e-papeis.md](autenticacao-e-papeis.md).

**Atualização da spec 0020 (0.19.0).** O seed foi implementado com três mudanças sobre o texto original, registradas como divergências na spec e propostas em P-280 a P-287 e na ADR 0045: (1) o seed não manda e-mail: cria a conta pelo `generateLink` do Auth Admin e grava o link `<site>/confirmar-acesso?token_hash=...&type=invite` num arquivo novo, 0600, fora do repositório, que o operador entrega por canal seguro; nunca `inviteUserByEmail`, nunca o `action_link`, nunca `redirectTo` em `/aceitar-convite` (a página `/confirmar-acesso` decide o destino pelo estado da conta, spec 0019); (2) o perfil e o papel são gravados por `privado.provisionar_primeiro_administrador`, que recusa no banco conta que o seed não criou, perfil existente, outro administrador ativo e bootstrap concluído; (3) `--reenviar-convite` gera um link de `recovery` para a conta `seed` pendente, e `--recuperar-acesso` ficou para depois (PEND-236 proposta). O seed também alinha `instalacao.permite_demo` com `FEEDSM_PERMITE_DEMO` (PEND-096). O passo a passo está em [../provisionamento.md](../provisionamento.md), passos 8 e 9. Onde as seções abaixo divergem disso, vale a spec 0020.

Por que convite e não senha inicial (P-026): a variável de produção marcada como Sensitive na Vercel não volta no `vercel env pull`, então uma senha inicial guardada ali não chega ao seed rodado pelo operador; e uma senha que passa por variável de ambiente fica sujeita a vazar por print, histórico de shell ou chat. Com o convite, nenhuma senha passa pelo operador.

## 1. Visão geral

```mermaid
sequenceDiagram
  autonumber
  participant Op as Operador
  participant Seed as scripts/seed.ts
  participant Auth as Supabase Auth
  participant BD as Postgres
  participant Adm as Primeiro administrador
  participant App as FeedSM
  Op->>BD: supabase db push --remote=<ref> (tabelas e a linha única de instalacao)
  Op->>Seed: env -i ... node --env-file=<seed.env fora do repositório> scripts/seed.ts --projeto <ref> --link-em <arquivo>
  Seed->>BD: privado.estado_do_provisionamento(ADMIN_EMAIL)
  Seed->>BD: privado.sincronizar_permite_demo(FEEDSM_PERMITE_DEMO)
  alt instalação livre
    Seed->>Seed: abre o arquivo novo (O_EXCL, 0600)
    Seed->>Auth: auth.admin.generateLink(invite, data.feedsm_origem = 'seed'), sem e-mail
    Seed->>Auth: auth.admin.updateUserById(conta, app_metadata.feedsm_origem = 'seed')
    Seed->>BD: privado.provisionar_primeiro_administrador(conta, nome)
    Seed->>Op: arquivo com <site>/confirmar-acesso?token_hash=...&type=invite
  else conta ou administrador já existe
    Seed-->>Op: "Nada alterado" (0) ou recusa (1)
  end
  Op-->>Adm: entrega o link por canal seguro e apaga o arquivo
  Adm->>App: /confirmar-acesso, "Continuar", aceite e senha em /aceitar-convite (TELA-006)
  App->>BD: instalacao.bootstrap_concluido_em = now() (só a origem seed, 0.18.2)
  App-->>Adm: /administracao/checklist-de-go-live com MFA recomendado no topo
```

## 2. Regras

**RN-545 (MVP). Não existe rota de cadastro do primeiro administrador.** Nenhuma página, Route Handler ou Server Action cria administrador quando o banco está vazio. O cadastro aberto do Supabase Auth fica desligado (RN-514). O único caminho é `npm run db:seed`, que exige a secret key do projeto e roda fora do app, por quem opera a instalação. Um pedido a `/configuracao-inicial`, `/primeiro-acesso` ou qualquer rota parecida responde 404.

**RN-546 (MVP). O que o seed faz.** `scripts/seed.ts`, a partir do `seed.ts.template` da skill:

| Passo | Detalhe |
| --- | --- |
| 1. Validar variáveis | Esquema Zod próprio do seed: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL` (para montar o link), `POSTGRES_URL_NON_POOLING` (só ela desde a 0.19.1), `FEEDSM_PERMITE_DEMO`, `ADMIN_EMAIL` (e-mail válido), `ADMIN_NOME` (1 a 120, padrão "Administrador"), `VERCEL_ENV` (opcional), a flag `--link-em <arquivo>` e, desde a 0.19.2, `--projeto <ref>`, tirado do inventário e conferido contra a `NEXT_PUBLIC_SUPABASE_URL` (R0020-15). Faltou ou é inválida, variável do shell diferente do arquivo de `--env-file` ou, com arquivo, ausente dele (0.19.2), `NODE_OPTIONS` com `--env-file`, ou Auth e Postgres de projetos diferentes pelo ref (0.19.1): lista o problema, sem imprimir valores, e sai com código 1. Antes de ler o estado, o seed confere que a conexão do dono está em READ COMMITTED (0.19.2, R0020-13). Não existe senha de administrador em variável. |
| 2. Ler o estado e alinhar o espelho | `privado.estado_do_provisionamento(ADMIN_EMAIL)` antes do Auth (instalação, bootstrap, conta, perfil, outros administradores) e `privado.sincronizar_permite_demo(FEEDSM_PERMITE_DEMO)` (spec 0020, PEND-096). O seed não manda e-mail, então não depende do SMTP; o primeiro acesso depois do link sim (modelos e SMTP, `docs/provisionamento.md`, passo 4). |
| 3. Decidir | Conta, perfil ou administrador existente: "Nada alterado" (0) ou recusa (1), conforme RN-549; nada é chamado no Auth. |
| 4. Gerar o link | Abre o arquivo de `--link-em` (novo, 0600, fora do repositório) e chama `auth.admin.generateLink({ type: 'invite', email, options: { data: { nome, feedsm_origem: 'seed' }, redirectTo: <site>/confirmar-acesso } })`, que cria a conta sem senha e não manda e-mail (a verificar, PEND-235 proposta), e logo depois `auth.admin.updateUserById(conta, { app_metadata: { feedsm_origem: 'seed' } })`, a marca que só o servidor grava e que o banco exige para reconhecer a conta do seed (com `invited_at` preenchido, nenhuma entrada e senha vazia; 0.19.1, R0020-01). O `feedsm_origem` de `data` (metadado de usuário) é informativo: a pessoa o grava pelo cadastro aberto. O link escrito no arquivo é `<site>/confirmar-acesso?token_hash=<hashed_token>&type=invite`, montado por `linkDeAcesso`; nunca o `action_link`. Validade: **a verificar** (PEND-239 proposta). |
| 5. Perfil e papel | `privado.provisionar_primeiro_administrador(conta, nome)`: perfil com `origem = 'seed'` e `troca_de_senha_pendente`, e `papeis_usuario (usuario_id, 'administrador')`, com as recusas no banco (spec 0020, RF-H04). A auditoria registra as duas linhas com `ator_tipo = 'sistema'`, porque a chamada vem sem `auth.uid()`. Só depois o link vai ao arquivo; numa falha, o arquivo é apagado. |
| 6. Lembrar o painel | Imprime o lembrete do hook de token (RN-507), da Site URL, da Redirect URL `<site>/confirmar-acesso`, do SMTP e dos modelos com `token_hash`, e o de entregar o arquivo por canal seguro e apagá-lo. `npm run instalacao:conferir` lista os mesmos itens como manuais. |

Desvio da skill, de propósito: o template grava `app_metadata: { papel: 'admin' }`. No FeedSM o papel mora em `papeis_usuario` e chega ao token pelo hook, como claim `app_metadata.papeis` (RN-506); a RLS lê a tabela. O seed não grava papel em `app_metadata`; grava só a marca `feedsm_origem = 'seed'` (0.19.1), que o banco confere antes de criar o primeiro administrador. Papel e marca de confiança nunca vão em `user_metadata` nem em `data` do convite, que o próprio usuário altera.

As variáveis também constam de `lib/env.ts` (com `ADMIN_EMAIL` obrigatória e `ADMIN_NOME` opcional) e do `.env.example`, para o teste de paridade de chaves. O seed não importa `lib/env.ts` (que tem `server-only`); valida só o que usa, conforme a skill. `ADMIN_EMAIL` não é segredo e pode ser variável comum; Preview e Development têm valores próprios.

**RN-547 (MVP). Definição de senha e conclusão do bootstrap.** A rota `/aceitar-convite` aceita só a sessão criada pelo link do convite (e o link de `recovery` da conta `seed` ou de convite com a troca pendente, que `/confirmar-acesso` manda para cá pelo estado da conta, specs 0019 e 0020), conferida por `exigirSessao()` com `getClaims()`, nunca `getSession()`. A senha segue a política de RN-500. Ao gravar: `updateUser({ password })`, `refreshSession()` e `signOut({ scope: 'others' })`. Se a pessoa tem o papel `administrador` e `instalacao.bootstrap_concluido_em` está vazio, o servidor grava `now()` nessa coluna. Sessão de convite sem senha definida não abre nenhuma outra rota: o layout da área logada redireciona para `/aceitar-convite`.

**RN-548 (MVP). MFA recomendado e segundo administrador.** Na primeira entrada depois de definir a senha, o painel abre `/administracao/checklist-de-go-live` com dois itens no topo: "Ative a verificação em duas etapas (TOTP) na sua conta" e "Crie um segundo administrador" (proteção contra perda de acesso, RN-518). De fábrica, `instalacao.mfa_obrigatorio_papeis` está vazia (RN-504): se `administrador` já viesse na lista, a política restritiva de MFA esconderia todos os dados do administrador recém-criado até ele cadastrar um fator, inclusive a tela que leva ao cadastro. A ordem recomendada é: definir a senha, cadastrar o TOTP em `/configurar-segundo-fator`, convidar o segundo administrador pelo painel e só então incluir `administrador` na lista em `/administracao/autenticacao`. Até isso acontecer, o painel mostra a faixa "MFA obrigatório para administradores ainda não configurado" e o checklist de go-live não fica verde.

**RN-549 (MVP). Recusas do seed e recuperação de acesso.**

| Situação | Comportamento |
| --- | --- |
| `ADMIN_EMAIL` ausente ou inválido | Recusa, saída 1, nenhum usuário criado. |
| `ADMIN_EMAIL` já existe | "Nada alterado", saída 0. Não promove a administrador uma conta comum já existente. |
| `instalacao.bootstrap_concluido_em` preenchido e `ADMIN_EMAIL` não existe | Recusa com "Instalação já tem administrador; convide novos administradores pelo painel." O seed não serve de porta para criar administradores depois do go-live. |
| Link não usado dentro da validade ou perdido | `npm run db:seed -- --reenviar-convite --projeto <ref> --link-em <arquivo novo>`: só com o bootstrap aberto e o perfil `seed` ainda pendente; gera um link de `recovery`, que a regra do destino leva à TELA-006 (spec 0020, P-281 proposta). A trilha não registra o reenvio (só o Auth). O reenvio não revoga o link anterior de forma conferível (a verificar, PEND-235): link perdido é tratado como vazado (`docs/provisionamento.md`, "Link perdido ou vazado"). |
| `--com-exemplos` com `VERCEL_ENV=production` | Recusa (regra da skill). |
| `FEEDSM_PERMITE_DEMO=true` em produção | O seed não carrega lote de demonstração; isso é feito só pelo painel (RN-650 a RN-699). |
| Todos os administradores sem acesso | `npm run db:seed -- --recuperar-acesso`: pede que o operador digite o nome da empresa gravado em `instalacao`, convida (conta nova) ou envia link de recuperação (conta existente, método da Auth Admin API **a verificar**) para `ADMIN_EMAIL`, concede `administrador` e grava um evento `recuperacao_de_acesso` na auditoria. Com o primeiro login, os coordenadores e o encarregado (DPO) recebem e-mail informando a recuperação. |

A recuperação não aumenta o poder de quem já tem a secret key, que alcança o banco inteiro; ela evita o uso acidental e deixa rastro.

Diferença com o RF-348: o requisito fala em senha temporária com troca obrigatória no primeiro acesso. A P-026 substitui esse caminho pelo convite por e-mail; o efeito pedido pelo requisito (ninguém além do administrador conhece a senha, e ela é definida por ele no primeiro acesso) se mantém. A diferença está no relatório da arquitetura para o alinhamento do requisito.

## 3. Riscos

| Risco | Efeito | Mitigação |
| --- | --- | --- |
| E-mail do convite interceptado ou encaminhado | Alguém define a senha antes do administrador | Link de uso único e com validade; caixa do administrador sob a política de e-mail da empresa; `bootstrap_concluido_em` mostra quem e quando concluiu, e o checklist pede MFA logo em seguida |
| SMTP não configurado no dia da instalação | Convite não chega | Passo 2 do seed lembra o pré-requisito; o procedimento de provisionamento configura e testa o SMTP antes; `--reenviar-convite` depois de corrigir |
| Seed rodado contra o projeto errado | Administrador convidado em produção com dados de preview ou o contrário | Projetos e `ADMIN_*` distintos por ambiente; o seed imprime a URL do projeto (sem chave) e o `VERCEL_ENV` antes de agir |
| Hook de token não configurado | Interface não mostra o menu de administração, embora a RLS funcione | Lembrete do seed; item manual de `npm run instalacao:conferir` (spec 0020); faixa no painel e item no checklist de go-live |
| Único administrador perde o celular do MFA | Instalação sem administração | Segundo administrador recomendado (RN-548); recuperação de RN-549 |
| Seed usado para promover conta existente | Escalada de privilégio silenciosa | O seed nunca altera conta existente, e `privado.provisionar_primeiro_administrador` recusa no banco conta que o seed não criou e perfil existente (Provas 39 e 42); recuperação é explícita, confirmada e auditada |
| Arquivo do link vazado | Alguém define a senha antes do administrador | Arquivo 0600, fora do repositório, nunca no terminal; entrega por canal seguro e `rm` em seguida; conferência no mesmo dia (spec 0020, RF-H05) |
| Convite esquecido sem uso | Link válido por mais tempo que o necessário | Checklist de go-live mostra `bootstrap_concluido_em` vazio em vermelho; o operador confere no mesmo dia do provisionamento |

## 4. Testes

Os casos CT-BOOT-001 a CT-BOOT-012 da skill valem, trocando a senha inicial pelo convite onde se aplica. Casos específicos do FeedSM, com IDs atribuídos pelo roteiro de QA:

| Caso | Aprovado quando |
| --- | --- |
| Seed num banco recém-migrado | Um usuário convidado no Auth, sem senha; um perfil com `origem = 'seed'`; uma linha em `papeis_usuario` com `administrador`; duas linhas de auditoria com `ator_tipo = 'sistema'`; o link no arquivo de `--link-em` e nenhum e-mail (spec 0020, CT-H02 e PRV03) |
| Seed com `ADMIN_EMAIL` de uma conta comum existente | "Nada alterado"; a conta continua sem `administrador`; nenhum link gerado (CT-H02, PRV02d) |
| Seed depois do go-live, com e-mail novo | Recusa com a mensagem de RN-549; nenhum usuário criado |
| Link do convite usado duas vezes | A segunda tentativa é recusada |
| Sessão de convite antes de definir a senha | Qualquer rota, inclusive `/administracao`, redireciona para `/aceitar-convite`; chamada direta a Server Action de administração recusada |
| Depois de definir a senha | `bootstrap_concluido_em` preenchido; outras sessões encerradas; checklist aberto com MFA e segundo administrador no topo |
| JWT do administrador com hook ligado | Contém `app_metadata.papeis` com `administrador` e `app_metadata.ativo = true` |
| Primeiro login sem hook configurado | Menu de administração ausente; o item do hook ligado na lista manual de `npm run instalacao:conferir` e o GL-29 desmarcado |
| Acesso a `/configuracao-inicial` com banco vazio | 404 |
| `--reenviar-convite` depois do go-live | Recusa, nada alterado |
| `--recuperar-acesso` com nome da empresa errado | Recusa, nada alterado |
| `--recuperar-acesso` correto | Conta com `administrador`, evento `recuperacao_de_acesso` na auditoria, link enviado, e-mails aos coordenadores e ao encarregado após o primeiro login |

## 5. Critérios de aceite

**Dado** um projeto recém-migrado, com SMTP configurado e `ADMIN_EMAIL=rafael.nunes@metalurgicaexemplo.com.br`,
**Quando** o operador roda `npm run db:seed` duas vezes,
**Então** existe um único usuário com esse e-mail, com o papel `administrador`, um único link foi gravado no arquivo de `--link-em` e a segunda execução imprime "Nada alterado" (spec 0020).

**Dado** o seed rodado sem `ADMIN_EMAIL`,
**Quando** ele termina,
**Então** a saída é 1, a mensagem diz "ADMIN_EMAIL: não definida" (sem nenhum valor, spec 0020) e nenhum usuário foi criado.

**Dado** Rafael abrindo o link do convite,
**Quando** tenta abrir `/administracao/usuarios` antes de definir a senha,
**Então** é levado a `/aceitar-convite`; depois de definir, `instalacao.bootstrap_concluido_em` está preenchido e o checklist de go-live abre com "Ative a verificação em duas etapas" no topo.

**Dado** uma instalação com `bootstrap_concluido_em` preenchido,
**Quando** alguém roda o seed com `ADMIN_EMAIL=intruso@example.com`,
**Então** o seed recusa com "Instalação já tem administrador; convide novos administradores pelo painel." e sai com código 1.

**Dado** os dois administradores da instalação sem acesso ao MFA,
**Quando** o operador roda `npm run db:seed -- --recuperar-acesso` e digita "Metalúrgica Exemplo S.A.",
**Então** a conta de `ADMIN_EMAIL` recebe o link para definir nova senha, volta com `administrador`, e a auditoria registra `recuperacao_de_acesso`.
