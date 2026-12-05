# Bootstrap do primeiro administrador

Este documento define como nasce o primeiro administrador de uma instalação do FeedSM sem nenhuma rota aberta de cadastro: o script de seed, as variáveis de ambiente, a troca obrigatória de senha, a recomendação de MFA, o que o seed recusa, a recuperação quando todos os administradores perdem o acesso, os riscos e os testes. Regras na faixa RN-545 a RN-549. Atende o RF-348 de [../02-requisitos/requisitos-funcionais.md](../02-requisitos/requisitos-funcionais.md) e segue a regra R9 e a seção 3 de `references/bootstrap-do-ambiente.md` da skill de padrão de desenvolvimento, com um desvio explicado em RN-546 (onde o papel é gravado). Login e papéis em [autenticacao-e-papeis.md](autenticacao-e-papeis.md).

## 1. Visão geral

```mermaid
sequenceDiagram
  autonumber
  participant Op as Operador
  participant Seed as scripts/seed.ts
  participant Auth as Supabase Auth
  participant BD as Postgres
  participant App as FeedSM
  Op->>Op: vercel env pull .env.local (ADMIN_EMAIL, ADMIN_SENHA_INICIAL, ADMIN_NOME)
  Op->>BD: npm run db:migrate (cria tabelas e a linha única de instalacao)
  Op->>Seed: npm run db:seed
  Seed->>Auth: procura ADMIN_EMAIL
  alt e-mail não existe
    Seed->>Auth: auth.admin.createUser(email, senha, email_confirm, app_metadata.deve_trocar_senha = true)
    Seed->>BD: upsert perfis (origem = 'seed') e papeis_usuario ('administrador')
  else e-mail já existe
    Seed-->>Op: "Nada alterado"
  end
  Op->>App: entra com a senha inicial
  App->>App: deve_trocar_senha = true, redireciona para /trocar-senha
  App->>Auth: updateUser(password), zera a marca, refreshSession, signOut(others)
  App->>BD: instalacao.bootstrap_concluido_em = now()
  App-->>Op: /administracao/checklist-de-go-live com MFA recomendado no topo
```

## 2. Regras

**RN-545 (MVP). Não existe rota de cadastro do primeiro administrador.** Nenhuma página, Route Handler ou Server Action cria administrador quando o banco está vazio. O cadastro aberto do Supabase Auth fica desligado (RN-514). O único caminho é `npm run db:seed`, que exige a secret key do projeto e roda fora do app, por quem opera a instalação. Um pedido a `/configuracao-inicial`, `/primeiro-acesso` ou qualquer rota parecida responde 404.

**RN-546 (MVP). O que o seed faz.** `scripts/seed.ts`, a partir do `seed.ts.template` da skill:

| Passo | Detalhe |
| --- | --- |
| 1. Validar variáveis | Esquema Zod próprio do seed: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_EMAIL` (e-mail válido), `ADMIN_SENHA_INICIAL` (obrigatória, mínimo 12 caracteres), `ADMIN_NOME` (1 a 120, padrão "Administrador"), `VERCEL_ENV` (opcional). Faltou ou é inválida: lista o que falta, sem imprimir valores, e sai com código 1. Não existe senha padrão. |
| 2. Procurar o e-mail | Pela Auth Admin API. Se existe, não chama `createUser` nem `updateUserById`: a segunda execução não apaga a senha já trocada. |
| 3. Criar no Auth | `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nome }, app_metadata: { deve_trocar_senha: true } })`. Quem guarda o hash é o Supabase Auth. |
| 4. Perfil e papel | `perfis` com `origem = 'seed'` (upsert que não mexe em linha existente) e `papeis_usuario (usuario_id, 'administrador')`. A auditoria registra as duas linhas com `ator_tipo = 'sistema'`, porque a chamada vem sem `auth.uid()`. |
| 5. Conferir o hook | Faz login com a senha inicial num cliente descartável, lê o JWT e avisa "Hook de token não detectado: configure o Custom Access Token Hook antes de liberar o acesso" se `app_metadata.papeis` não vier (RN-507). O aviso não impede o seed. Detalhe do teste do login no seed: Fase 4, **a verificar** se o login direto conta como acesso e dispara a troca de senha. |

Desvio da skill, de propósito: o template grava `app_metadata: { papel: 'admin' }`. No FeedSM o papel mora em `papeis_usuario` e chega ao token pelo hook, como claim `app_metadata.papeis` (RN-506); a RLS lê a tabela. O seed não grava papel em `app_metadata`, só a marca `deve_trocar_senha`. Papel nunca vai em `user_metadata`, que o próprio usuário altera.

As variáveis também constam de `lib/env.ts` (com `ADMIN_EMAIL` obrigatória e `ADMIN_SENHA_INICIAL` e `ADMIN_NOME` opcionais, como no `env.ts.template`) e do `.env.example`, para o teste de paridade de chaves. O seed não importa `lib/env.ts` (que tem `server-only`); valida só o que usa, conforme a skill. `ADMIN_SENHA_INICIAL` se cadastra com `vercel env add ADMIN_SENHA_INICIAL --environment production --sensitive` ou no painel da Vercel, nunca colada em conversa, chamado ou e-mail. Preview e Development têm valores próprios.

Caminho alternativo, escolhido por instalação e registrado no procedimento de provisionamento: com o e-mail transacional do Supabase Auth já configurado, o seed chama `auth.admin.inviteUserByEmail(ADMIN_EMAIL)` em vez de `createUser`. O link do convite é de uso único e a pessoa define a senha nele; nenhuma senha passa por variável e `ADMIN_SENHA_INICIAL` não é usada. Validade do link: **a verificar** em [supabase.com/docs/guides/auth/auth-email-templates](https://supabase.com/docs/guides/auth/auth-email-templates). Proposta de padrão: convite quando o SMTP próprio já estiver pronto no dia da instalação; senha inicial nos demais casos.

**RN-547 (MVP). Troca obrigatória e conclusão do bootstrap.** Com `app_metadata.deve_trocar_senha = true`, o layout da área logada e cada Server Action sensível redirecionam para `/trocar-senha` (conferência por `exigirSessao()` com `getClaims()`, nunca `getSession()`). A nova senha segue a política de RN-500 e não pode ser igual à inicial. Ao gravar: `updateUser({ password })`, `updateUserById(id, { app_metadata: { deve_trocar_senha: false } })` com a secret key no servidor, `refreshSession()` e `signOut({ scope: 'others' })`. Se a pessoa tem o papel `administrador` e `instalacao.bootstrap_concluido_em` está vazio, o servidor grava `now()` nessa coluna. Depois do primeiro login em produção, o operador apaga `ADMIN_SENHA_INICIAL` do ambiente Production da Vercel; o checklist de go-live traz o item manual "Senha inicial removida das variáveis".

**RN-548 (MVP). MFA recomendado e segundo administrador.** Na primeira entrada depois da troca, o painel abre `/administracao/checklist-de-go-live` com dois itens no topo: "Ative a verificação em duas etapas (TOTP) na sua conta" e "Crie um segundo administrador" (proteção contra perda de acesso, RN-518). De fábrica, `instalacao.mfa_obrigatorio_papeis` está vazia (RN-504): se `administrador` já viesse na lista, a política restritiva de MFA esconderia todos os dados do administrador recém-criado até ele cadastrar um fator, inclusive a tela que leva ao cadastro. A ordem recomendada é: trocar a senha, cadastrar o TOTP em `/configurar-segundo-fator`, criar o segundo administrador e só então incluir `administrador` na lista em `/administracao/autenticacao`. Até isso acontecer, o painel mostra a faixa "MFA obrigatório para administradores ainda não configurado" e o checklist de go-live não fica verde.

**RN-549 (MVP). Recusas do seed e recuperação de acesso.**

| Situação | Comportamento |
| --- | --- |
| `ADMIN_SENHA_INICIAL` ausente ou com menos de 12 caracteres | Recusa, saída 1, nenhum usuário criado. |
| `ADMIN_EMAIL` já existe | "Nada alterado", saída 0. Não promove a administrador uma conta comum já existente. |
| `instalacao.bootstrap_concluido_em` preenchido e `ADMIN_EMAIL` não existe | Recusa com "Instalação já tem administrador; crie novos administradores pelo painel." O seed não serve de porta para criar administradores depois do go-live. |
| `--com-exemplos` com `VERCEL_ENV=production` | Recusa (regra da skill). |
| `FEEDSM_PERMITE_DEMO=true` em produção | O seed não carrega lote de demonstração; isso é feito só pelo painel (RN-650 a RN-699). |
| Todos os administradores sem acesso | `npm run db:seed -- --recuperar-acesso`: pede que o operador digite o nome da empresa gravado em `instalacao`, cria (ou reativa) a conta de `ADMIN_EMAIL` com `deve_trocar_senha = true`, concede `administrador` e grava um evento `recuperacao_de_acesso` na auditoria. Com o primeiro login, os coordenadores e o encarregado (DPO) recebem e-mail informando a recuperação. |

A recuperação não aumenta o poder de quem já tem a secret key, que alcança o banco inteiro; ela evita o uso acidental e deixa rastro.

## 3. Riscos

| Risco | Efeito | Mitigação |
| --- | --- | --- |
| Senha inicial vaza (print, chat, histórico de shell) | Alguém entra antes do administrador | Troca obrigatória no primeiro acesso; variável `--sensitive`; remoção depois do primeiro login; preferir convite quando houver SMTP |
| Seed rodado contra o projeto errado | Administrador criado em produção com dados de preview ou o contrário | Projetos e `ADMIN_*` distintos por ambiente; o seed imprime a URL do projeto (sem chave) e o `VERCEL_ENV` antes de agir |
| Hook de token não configurado | Interface não mostra o menu de administração, embora a RLS funcione | Aviso do seed (RN-546, passo 5); item no checklist de go-live |
| Único administrador perde o celular do MFA | Instalação sem administração | Segundo administrador recomendado (RN-548); recuperação de RN-549 |
| Seed usado para promover conta existente | Escalada de privilégio silenciosa | O seed nunca altera conta existente; recuperação é explícita, confirmada e auditada |
| Instalação esquecida com `bootstrap_concluido_em` vazio | Janela longa com senha inicial válida | Checklist de go-live mostra o item em vermelho; o operador confere no mesmo dia do provisionamento |

## 4. Testes

Os casos CT-BOOT-001 a CT-BOOT-012 da skill valem como estão. Casos específicos do FeedSM, com IDs atribuídos pelo roteiro de QA:

| Caso | Aprovado quando |
| --- | --- |
| Seed num banco recém-migrado | Um usuário no Auth, um perfil com `origem = 'seed'`, uma linha em `papeis_usuario` com `administrador`, duas linhas de auditoria com `ator_tipo = 'sistema'` |
| Seed com `ADMIN_EMAIL` de uma conta comum existente | "Nada alterado"; a conta continua sem `administrador` |
| Seed depois do go-live, com e-mail novo | Recusa com a mensagem de RN-549; nenhum usuário criado |
| Login do administrador do seed | Cai em `/trocar-senha`; qualquer outra rota, inclusive `/administracao`, redireciona para lá |
| Chamada direta a uma Server Action de administração antes da troca | Recusada |
| Troca com a mesma senha inicial | Recusada com "A nova senha precisa ser diferente da senha inicial." |
| Depois da troca | `bootstrap_concluido_em` preenchido; outras sessões encerradas; checklist aberto com MFA e segundo administrador no topo |
| JWT do administrador com hook ligado | Contém `app_metadata.papeis` com `administrador` e `app_metadata.ativo = true` |
| Seed sem hook configurado | Mostra o aviso de hook e conclui |
| Acesso a `/configuracao-inicial` com banco vazio | 404 |
| `--recuperar-acesso` com nome da empresa errado | Recusa, nada alterado |
| `--recuperar-acesso` correto | Conta com `administrador`, evento `recuperacao_de_acesso` na auditoria, e-mails enviados após o primeiro login |

## 5. Critérios de aceite

**Dado** um projeto recém-migrado com `ADMIN_EMAIL=rafael.nunes@metalurgicaexemplo.com.br` e `ADMIN_SENHA_INICIAL` de 16 caracteres,
**Quando** o operador roda `npm run db:seed` duas vezes,
**Então** existe um único usuário com esse e-mail, com o papel `administrador`, e a segunda execução imprime "Nada alterado".

**Dado** o seed rodado sem `ADMIN_SENHA_INICIAL`,
**Quando** ele termina,
**Então** a saída é 1, a mensagem diz "Não existe senha padrão: sem ADMIN_SENHA_INICIAL, nenhum administrador é criado." e nenhum usuário foi criado.

**Dado** Rafael entrando pela primeira vez com a senha inicial,
**Quando** tenta abrir `/administracao/usuarios`,
**Então** é levado a `/trocar-senha`; depois da troca, `instalacao.bootstrap_concluido_em` está preenchido e o checklist de go-live abre com "Ative a verificação em duas etapas" no topo.

**Dado** uma instalação com `bootstrap_concluido_em` preenchido,
**Quando** alguém roda o seed com `ADMIN_EMAIL=intruso@example.com`,
**Então** o seed recusa com "Instalação já tem administrador; crie novos administradores pelo painel." e sai com código 1.

**Dado** os dois administradores da instalação sem acesso ao MFA,
**Quando** o operador roda `npm run db:seed -- --recuperar-acesso` e digita "Metalúrgica Exemplo S.A.",
**Então** a conta de `ADMIN_EMAIL` volta com `administrador` e troca de senha obrigatória, e a auditoria registra `recuperacao_de_acesso`.
