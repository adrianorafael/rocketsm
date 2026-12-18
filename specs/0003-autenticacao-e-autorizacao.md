# Spec: Autenticação, sessão e autorização no servidor

| | |
| --- | --- |
| **Spec** | `0003-autenticacao-e-autorizacao` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-05 |
| **Versão alvo** | 0.2.0 |
| **Stack** | Next.js 16.5.0, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0 (auth-js 2.120.0), zod 4.6.7, postgres 3.4.10 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a saber quem está na sessão e o que essa pessoa pode fazer, lendo papel e lote sempre do banco. O proxy renova a sessão a cada requisição. Entrar, sair, recuperar acesso, definir senha e verificar o segundo fator existem como Server Actions, sem tela, prontas para as telas do design (P-050). Login, recuperação e `/api/saude` ganham limite de taxa no Postgres (PEND-021, CTRL-009).

## 2. Fora de escopo

- Telas: `/entrar`, `/recuperar-acesso`, `/redefinir-senha`, `/aceitar-convite`, `/trocar-senha`, `/configurar-segundo-fator`, `/confirmar-segundo-fator`, `/feed` e `/administracao` só existem como nomes em `lib/rotas.ts`, marcados em `ROTAS_SEM_TELA` (P-050). Até a tela vir, o link do e-mail cai em 404.
- `/api/autenticacao/confirmar`: a troca do `code` ou do `token_hash` do link de recuperação e do convite por sessão (`exchangeCodeForSession` ou `verifyOtp`). Sem ela, a sessão de recuperação não nasce no servidor; vem com a primeira tela de senha.
- Seed funcional e convite do primeiro administrador (`npm run db:seed` continua esqueleto). Quem liga `perfis.troca_de_senha_pendente` são o seed e o cadastro pelo administrador.
- Cadastro do fator TOTP (`mfa.enroll`): vem com `/configurar-segundo-fator`.
- Demais eventos de RN-519: cadastro e remoção de fator MFA (vêm com o cadastro do fator), concessão e revogação de papel, desativação e reativação, convite, importação CSV e alteração de configuração de autenticação (vêm com as specs da administração). Esta spec grava login de administrador e auditor, troca de senha (`senha_definida`), acesso negado a `/administracao` (RN-532) e sessões encerradas (RN-510).
- Job `limpeza_limites` (SD-137).
- Troca comum de senha em `/meu-perfil/seguranca`, com a senha atual (RN-508).
- SSO e provedores externos.
- Bloqueio de login do perfil de demonstração fora da janela (RN-657): vem com o módulo de demonstração.
- Painel do Auth hospedado (Redirect URLs, limites de e-mail, proteção contra senha vazada): não há projeto ainda.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-A01 | `proxy.ts` renova a sessão com `getClaims()` por um cliente de `@supabase/ssr` próprio (`lib/supabase/proxy.ts`), antes de montar os cabeçalhos da requisição, e copia para a resposta os cookies renovados e os cabeçalhos anti-cache. Em manutenção, não chama o Supabase. Não redireciona nem lê papel. Emendado pela ADR 0046 (`docs/00-controle/registro-de-decisoes/0046-proxy-le-papel-so-para-o-404-da-administracao.md`): lê papel só em `/administracao`, só para escolher a página do 404; não é barreira e continua sem redirecionar. |
| RF-A02 | `lib/sessao.ts` expõe `exigirSessao`, `exigirPapel`, `exigirAdministracao` e `exigirNivelMfa`. A identidade vem de `getClaims()` (`sub`, `aal`, `amr`); papel, lote, conta ativa, MFA exigido e troca pendente vêm de `public.minha_autorizacao()`, que lê `privado.papeis_atuais()`. O claim `app_metadata` e `user_metadata` nunca são lidos para autorizar (ADR 0007, RN-506). |
| RF-A03 | Ordem da decisão (`decidirAcesso`, puro): sem sessão, sem perfil ou conta inativa vai a `/entrar`; troca de senha pendente vai a `/aceitar-convite` (origem convite ou seed) ou `/trocar-senha`; MFA exigido em aal1 vai a `/confirmar-segundo-fator` (com fator) ou `/configurar-segundo-fator`; papel ausente é 403 na própria rota (P-035). |
| RF-A04 | `/administracao` sem o papel responde 404 (P-051) e grava `acesso_negado_administracao` na auditoria (RN-532). Falha da auditoria não muda a resposta. O auditor só entra onde a página passa `['administrador', 'auditor']`. |
| RF-A05 | Entrar com e-mail e senha: Zod; limite `login:<email>` 5 em 15 minutos contado antes do Auth; qualquer falha recebe "E-mail ou senha inválidos."; sucesso zera o contador e pede a auditoria de `login` (o banco grava só para administrador e auditor, RN-519). Limitador fora do ar: falha fechada. |
| RF-A06 | Sair: `signOut({ scope: 'local' })` e redireciona a `/entrar`, mesmo com falha do Auth. |
| RF-A07 | Sair dos outros dispositivos: exige sessão, `signOut({ scope: 'others' })`, audita `sessoes_encerradas_outros` (RN-510, RF-429). |
| RF-A08 | Recuperar acesso: resposta sempre "Se o e-mail estiver cadastrado, enviamos um link."; limites `recuperar:<email>` 3 por hora e `recuperar_ip:<ip>` 20 por hora; estourado ou fora do ar, o link não é pedido (RN-509, CTRL-026). |
| RF-A09 | Redefinir senha: só a sessão com método `recovery` no `amr` validado; outra sessão recebe 403. |
| RF-A10 | Aceitar convite: só com a troca pendente (senão 403), aceita aal1 (a senha vem antes do MFA, RN-508). O primeiro administrador conclui o bootstrap e segue para `/administracao` (RN-547, RN-548). |
| RF-A11 | Troca no primeiro acesso sem a senha atual (RN-508, P-043): só com a troca pendente, senão 403. Em RF-A09 a RF-A11: senha de 12 a 72 caracteres com confirmação igual; `updateUser`, `refreshSession`, `signOut({ scope: 'others' })` e `public.concluir_definicao_de_senha`, que exige senha diferente da que o banco conhecia, zera a marca e audita `senha_definida`. |
| RF-A12 | Verificar TOTP: código de 6 dígitos; `listFactors` e `challengeAndVerify` no primeiro fator verificado; aceita aal1. |
| RF-A13 | `/api/saude` limitada por IP, 300 em 5 minutos, chave `saude_ip:<ip>` (SD-087, igual ao portal anônimo); acima disso 429 com `Retry-After: 300`; contador fora do ar: falha aberta. |
| RF-A14 | `lib/dados/limite.ts`: contador em `public.eventos_limite` pela conexão `POSTGRES_URL`; inserção e contagem num comando; chave `prefixo:valor` normalizada, com hash acima de 200 caracteres; nunca em memória do processo. IP por `lib/seguranca/ip.ts`. |

## 4. Requisitos não funcionais

- Nenhuma mensagem do Auth, do banco ou do driver chega ao usuário nem ao log (CTRL-026, CTRL-045, SD-082). E-mail e senha não vão ao log (CTRL-031).
- Todas as mensagens em pt-BR, uma por situação (R17), em `lib/dominio/autenticacao.ts`.
- Nenhuma chamada desta spec usa a secret key (ADR 0025, CT-032).

## 5. Modelo de dados

Duas migrações, aditivas e idempotentes (R10): `20261205130000_cria_rpcs_de_autenticacao.sql` e `20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql`, que fecha o risco de concluir a troca de senha sem trocar a senha e substitui as duas RPCs abaixo com a mesma assinatura:

| Objeto | Papel |
| --- | --- |
| `public.perfis.troca_de_senha_pendente boolean not null default false` | marca de RN-508. A pessoa não altera a coluna (grant de update por coluna) |
| `public.minha_autorizacao()` | `security definer`, só `authenticated`; uma linha da própria pessoa: ativo, papéis, lote, demo isolado, MFA exigido, troca pendente, origem |
| `public.registrar_evento_de_acesso(p_acao, p_ip, p_id_correlacao)` | linha `ACAO` em `auditoria`, ator sempre `auth.uid()` (não há parâmetro de ator), ações em lista fechada. `login` só grava para administrador e auditor, com o método `password` no claim `amr` de até 300 s, uma vez por `session_id`; `acesso_negado_administracao` não grava para quem é administrador |
| `public.concluir_definicao_de_senha(p_motivo, p_ip, p_id_correlacao)` | só se a senha mudou desde a última vez que o banco a viu (senão erro 42501 e nada muda): zera a marca, conclui `bootstrap_concluido_em` no convite pendente do primeiro administrador, audita `senha_definida` |
| `privado.senhas_conhecidas (usuario_id, resumo, atualizado_em)` | resumo sha256 do hash de `auth.users.encrypted_password`, nunca o hash; RLS ligada, sem grant para `anon`, `authenticated`, `service_role` nem `feedsm_integracao`. Gravado pelo gatilho `perfis_guardar_senha_na_pendencia` quando a marca é ligada e a cada conclusão |

Por que funções públicas: o schema `privado` não é exposto pela Data API (`api.schemas` em `supabase/config.jsonc`), e `authenticated` não tem caminho de insert em `auditoria`.

O contador de limite já existe (`public.eventos_limite`, migração `20261205120400`, RLS ligada e sem política): nenhuma tabela nova.

Desvios do modelo da skill e dos documentos, com ADR proposta no relatório:

- **Marca de troca no banco, não em `app_metadata`** (RN-508 diz `app_metadata.deve_trocar_senha`): zerar `app_metadata` exige a secret key, proibida fora de jobs e scripts (CT-032), e a regra "lido do banco" passa a valer também aqui.
- **`experimental.authInterrupts`** em `next.config.ts`: `forbidden()`, que renderiza o 403 na própria rota (P-035), só existe com essa opção no Next 16.5.0.
- **Dependência `postgres` 3.4.10** (tag `v3-latest`; a 4.2.0 é a `latest`, mas a skill cita a 3): o limitador usa `POSTGRES_URL` direto, como o `lib/limite.ts` da skill.

## 6. Telas e rotas

Nenhuma tela. Rotas novas só em `lib/rotas.ts`, em `ROTAS_SEM_TELA`; o teste CT-030 exige pasta em `app/` só para quem não está nesse conjunto.

Arquitetura (ADR 0025): `app/_acoes/autenticacao.ts` (portas, `'use server'`) chama `lib/sessao.ts` e `lib/casos-de-uso/autenticacao/*`, que usam `lib/dominio/autenticacao.ts` (puro) e o objeto `dados` de `lib/dados`. O proxy só renova; quem barra é `lib/sessao.ts` em cada página e Server Action, e o banco, pela RLS.

Emendado pela ADR 0046: além de renovar, o proxy lê `public.minha_autorizacao()` só nas requisições de `/administracao` com sessão e, para quem não tem papel da área, reescreve para o 404 da rota inexistente; não redireciona, não responde 403 e não é barreira (a página, as Server Actions e o banco conferem de novo).

## 7. Regras de negócio

- Modos de falha: limitador do login fora do ar falha fechado ("Não foi possível entrar agora."); na recuperação, a resposta continua neutra e o link não é pedido; em `/api/saude`, falha aberta (o monitor precisa ver o banco).
- A tentativa que estourou também conta: quem insiste durante o bloqueio continua bloqueado.
- Senha gravada e conclusão no banco falhando: a marca pendente fica e a pessoa volta à tela com "Não foi possível salvar a senha."; a segunda tentativa precisa de senha diferente (o Auth recusa a igual com `same_password`).
- Login de quem não é administrador nem auditor não grava auditoria (RN-519); a decisão é do banco.
- Mensagem de limite: RF-345 diz "Muitas tentativas. Tente de novo em 15 minutos."; CTRL-009 diz "Aguarde 15 minutos.". Vale o requisito; a divergência vai para o controle.

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Configuração local** | `supabase/config.jsonc`: TOTP com cadastro e verificação ligados (RN-504) e `/redefinir-senha` nas Redirect URLs; no projeto hospedado, a verificar (MFA exige plano Pro) |
| **Superfície** | Oito Server Actions (CSRF pela conferência de Origin do Next, sem `allowedOrigins`); três RPCs novas, só `authenticated`; `/api/saude` com limite |
| **Autorização** | Papel e lote do banco em toda decisão (RF-A02); 403 na rota, 404 em `/administracao`; aal2 onde `instalacao.mfa_obrigatorio_papeis` exige; RLS continua a última barreira |
| **Sessão** | `getClaims()` confere a assinatura; `getSession()` não é usado no servidor; renovação só no proxy |
| **Limite de taxa** | CTRL-009 no Postgres: login 5/15 min por e-mail; recuperação 3/h por e-mail e 20/h por IP; saúde 300/5 min por IP |
| **Enumeração** | Uma mensagem para toda falha de login; recuperação sempre neutra (CTRL-026) |
| **Segredos** | Nenhum. Ambiente de teste com valores `SEU-` e `SUA-` |
| **Riscos residuais** (aceite pendente do revisor humano, N3) | (1) Fechado pela migração `20261205140000`: zerar a marca ou concluir o bootstrap sem trocar a senha agora é recusado (AUT31 a AUT36), e o login forjado não grava (AUT37 a AUT39). Resta: quem chama a RPC direto ainda grava `sessoes_encerradas_outros` e `acesso_negado_administracao` de si mesmo, e um primeiro `senha_definida` com motivo `recuperacao` quando o banco ainda não conhecia a senha; (2) o IP só é confiável na Vercel (fora dela, `x-forwarded-for` vem do cliente); (3) o tempo de resposta da recuperação pode variar entre e-mail com e sem conta |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

- `auditoria`: IP e id de correlação nos eventos de acesso, finalidade segurança (RN-519), retenção da auditoria já definida em `docs/05-dados`.
- `eventos_limite`: chave com e-mail ou IP, finalidade segurança (CTRL-009), retenção de 24 h (RNF-081). A limpeza é o job `limpeza_limites` (SD-137, RNF-081), ainda não implementado (dívida em `docs/manutencao.md`); até ele vir, as linhas ficam na tabela.

## 9. Critérios de aceite

```
RF-A02
  DADO um JWT com app_metadata.papeis = ['administrador']
   E  minha_autorizacao() devolvendo papeis = ['solicitante']
  QUANDO a página chama exigirPapel(['administrador'])
  ENTÃO responde 403

RF-A04
  DADO um perfil do lote em instalação mista (papéis sem administrador no banco)
  QUANDO abre /administracao
  ENTÃO responde 404 e a auditoria recebe acesso_negado_administracao

RF-A03
  DADO mfa_exigido = true e a sessão em aal1 com fator verificado
  QUANDO a página chama exigirSessao()
  ENTÃO redireciona para /confirmar-segundo-fator

RF-A08
  DADO qualquer e-mail, com ou sem conta, com ou sem limite estourado
  QUANDO pede a recuperação
  ENTÃO a resposta é "Se o e-mail estiver cadastrado, enviamos um link."

RF-A05
  DADO cinco tentativas de login com o mesmo e-mail em 15 minutos
  QUANDO tenta a sexta, mesmo com a senha certa
  ENTÃO recebe "Muitas tentativas. Tente de novo em 15 minutos." sem chamar o Auth
```

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde | Estado |
| --- | --- | --- | --- | --- |
| CT-A01 | RF-A02: papel forjado no JWT não vale | Unitário | `tests/unit/autorizacao.test.ts` | passa |
| CT-A02 | RF-A02: claim sem papel não nega | Unitário | idem | passa |
| CT-A03 | RF-A02: papel desconhecido descartado | Unitário | idem | passa |
| CT-A04 | RF-A02: nada em `app/`, `lib/` e `proxy.ts` lê `app_metadata` ou `user_metadata` | Arquitetura | idem | passa |
| CT-A05 | RF-A04: perfil do lote em instalação mista, 404 | Unitário | idem | passa |
| CT-A06 a CT-A08 | RF-A03: aal1 recusado onde aal2 é exigido; aal2 e telas de fator aceitos | Unitário | idem | passa |
| CT-A09 | RF-A03: sem sessão, inativo ou sem perfil, `/entrar` | Unitário | idem | passa |
| CT-A10 | RF-A03: 403 sem auditoria | Unitário | idem | passa |
| CT-A11 | RF-A04: 404 de `/administracao`, auditado, inclusive com a auditoria fora | Unitário | idem | passa |
| CT-A12 | RF-A03: troca pendente | Unitário | idem | passa |
| CT-A13 a CT-A16 | RF-A05 | Unitário | `tests/unit/autenticacao-acoes.test.ts` | passa |
| CT-A17, CT-A18 | RF-A08: mensagem neutra e limites | Unitário | idem | passa |
| CT-A19 a CT-A22 | RF-A09 a RF-A11 | Unitário | idem | passa |
| CT-A23 | RF-A06, RF-A07 | Unitário | idem | passa |
| CT-A24 | RF-A12 | Unitário | idem | passa |
| CT-A25 a CT-A27 | RF-A14: chave, fronteira 5/6, parâmetros, falha | Unitário | `tests/unit/limite.test.ts` | passa |
| CT-A28 | RF-A14: IP do cliente | Unitário | idem | passa |
| CT-A29 | RF-A13 | Unitário | `tests/unit/rota-saude.test.ts` | passa |
| CT-A30 | RF-A01 | Unitário | `tests/unit/proxy.test.ts` | passa |
| CT-A31 | RF-A02, RF-A04, RF-A11 no banco: AUT01 a AUT30 (privilégios, claim forjado, lote misto e dedicado, MFA, inativo, auditoria, marca e bootstrap, `eventos_limite` fechado) | Ensaio de banco | `qa/banco/autenticacao.sql` via `qa/banco/rodar.sh` | passa |
| CT-A37 | RF-A05, RF-A11: ataques à conclusão de senha e aos eventos de acesso (AUT31 a AUT42) | Ensaio de banco | idem | passa |
| CT-A38 | CT-A37 pega o furo: sem `20261205140000`, falham exatamente AUT31 a AUT33, AUT36 a AUT40 e AUT42 | Regressão de banco | `qa/banco/provar-regressao.sh` (também na CI) | passa |
| CT-A32 | Contagem da CTE do limitador em Postgres real (1, 2, depois 1 em outra chave) | Ensaio manual, por `psql`, sem o driver `postgres` | Postgres 16 temporário, 2026-12-05 | passa uma vez; sem teste automático |
| CT-A36 | RF-A14: a consulta do limitador pelo driver `postgres` (fronteira 5/6, janela, chaves isoladas) num banco real | Integração (QA) | `tests/integration` | a verificar |
| CT-A33 | RF-A01 e RF-A05 contra o Auth real (cookies, renovação, `signInWithPassword`) | Integração (QA) | projeto Supabase | a verificar |
| CT-A34 | RF-A09: valor `recovery` no `amr` da sessão de recuperação | Integração (QA) | projeto Supabase | a verificar |
| CT-A35 | RF-A14: `prepare: false` no pooler 6543 hospedado | Integração (QA) | projeto Supabase | a verificar |

## 11. Impacto na documentação e no release

- [x] CHANGELOG: Adicionado, Migrações, Dependências
- [x] `AGENTS.md`, `README.md`, `qa/banco/README.md`: contagens e o papel do proxy
- [x] `docs/manutencao.md`: última migração e mapa
- [ ] `docs/00-controle` (PEND-021, matriz, P-itens) e `docs/11-design`: texto proposto no relatório da fase, sem edição
- [ ] ADRs dos três desvios da seção 5: propostas no relatório

## 12. Evidências

| Afirmação | Fonte | Verificado |
| --- | --- | --- |
| O proxy renova com `getClaims()`, grava cookies na requisição e na resposta, não confia em `getSession()` | https://supabase.com/docs/guides/auth/server-side/nextjs | 2026-12-05 (texto lido; o trecho de código da página não veio: a verificar) |
| `setAll(cookies, headers)` entrega os cabeçalhos anti-cache | `@supabase/ssr@0.12.7`, `dist/main/types.d.ts` | 2026-12-05 |
| `getClaims`, `signOut({ scope })` com padrão `global`, `resetPasswordForEmail`, `updateUser`, `refreshSession`, `mfa.listFactors`, `mfa.challengeAndVerify`; códigos `invalid_credentials`, `same_password`, `weak_password` | `@supabase/auth-js@2.120.0`, `GoTrueClient.d.ts`, `lib/types.d.ts`, `lib/error-codes.d.ts` | 2026-12-05 |
| `amr` aceita `string[]` ou `{ method, timestamp }[]` | `@supabase/auth-js@2.120.0`, `JwtPayload.amr` | 2026-12-05 |
| `forbidden()` exige `experimental.authInterrupts` | `next@16.5.0`, `dist/docs/.../forbidden.md` e `authInterrupts.md` | 2026-12-05 |
| `x-vercel-forwarded-for` igual ao `x-forwarded-for`, que a Vercel sobrescreve | https://vercel.com/docs/headers/request-headers | 2026-12-05 |
| `postgres(url, { prepare })` e tag parametrizada | `postgres@3.4.10`, `types/index.d.ts` | 2026-12-05 |
| `prepare: false` necessário no pooler em modo transação | supabase.com/docs/guides/database/connecting-to-postgres (citado pela skill) | a verificar no projeto |
| Valor exato `recovery` no `amr` da sessão aberta pelo link | não conferido sem projeto | a verificar |
| O dono das funções `security definer` (`postgres`) lê `auth.users.encrypted_password` no projeto hospedado; o hash muda a cada `updateUser({ password })` | não conferido sem projeto | a verificar |
| O cliente do servidor, logo depois de `signInWithPassword`, chama a RPC com o token novo (`amr` com `password` recente e `session_id`) | não conferido sem projeto | a verificar (CT-A33) |
| Teto de 72 caracteres de senha no Auth | limite do bcrypt citado pela skill | a verificar |
| Limites de MFA do Auth hospedado (desafio e verificação por IP) | linha de base §7 | a verificar no painel |
| IP confiável no preview da Vercel | não conferido | a verificar |

## 13. Questões em aberto

1. Aceitar que `privado.tem_papel()` não seja chamado pelo servidor: o pedido citava `papeis_atuais()` e `tem_papel()`; o servidor lê `papeis_atuais()` por `public.minha_autorizacao()` e confere o papel em memória sobre essa lista (a RLS continua usando `tem_papel()`)?
2. Aceitar a marca de troca em `perfis.troca_de_senha_pendente` no lugar de `app_metadata.deve_trocar_senha` (ADR proposta)?
3. Aceitar `experimental.authInterrupts` para o 403 de P-035 (ADR proposta)?
4. Aceitar `postgres` 3.4.10 em vez da 4.x (ADR proposta)?
5. Resolvida: a conclusão exige resumo do hash diferente do conhecido (migração `20261205140000`).

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-A05, RF-A08, RF-A14 | RF-345 | parcial (servidor; tela pendente) | Login com mensagem única e limite de 5 em 15 minutos por e-mail; recuperação sempre neutra, com limites por e-mail e IP. Faltam as telas `/entrar` e `/recuperar-acesso`, a rota de confirmação do link (seção 2) e a proteção contra senha vazada do Auth hospedado (a verificar). |
| RF-A03, RF-A12 | RF-347 | parcial (servidor; tela pendente) | MFA exigido por papel leva a confirmar ou a configurar o fator, e o TOTP é verificado. Faltam o cadastro do fator (`mfa.enroll`), a configuração pelo administrador, o aviso persistente no painel e o aal2 nas ações sensíveis da administração. |
| RF-A10, RF-A11 | RF-348 | parcial | Aceitar o convite define a senha e grava `bootstrap_concluido_em`. O seed funcional, o envio do convite e a recusa de um segundo administrador ficam fora (seção 2). |
| RF-A07, RF-A11 | RF-429 | parcial (servidor; tela pendente) | "Sair dos outros dispositivos" e a troca obrigatória do primeiro acesso encerram as outras sessões. Faltam a tela `/meu-perfil/seguranca`, a troca comum com a senha atual, cadastro, troca e remoção do fator e a lista de sessões. |
| RF-A02, RF-A04 | RF-320 | parcial (servidor; tela pendente) | Autorização conferida em cada página e Server Action pelo papel do banco; `/administracao` sem o papel responde 404 e audita; o auditor só entra onde a página permite. As seções do painel não existem. |
| RF-A04, RF-A05, RF-A11 | RF-343 | parcial | Grava na trilha o login de administrador e auditor, a senha definida, o acesso negado à administração e as sessões encerradas. Login com falha, os demais eventos, a consulta e a exportação ficam para as specs da administração. |
