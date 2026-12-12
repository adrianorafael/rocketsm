# Autenticação e papéis

Este documento define como as pessoas entram no FeedSM (e-mail e senha de fábrica, SSO Google, Microsoft Entra ID e SAML ligáveis, MFA por papel, convites, primeiro acesso, recuperação de senha, sessões, desativação, provisionamento) e o que cada papel de fábrica pode fazer, funcionalidade por funcionalidade. Também decide onde o papel mora e como ele chega à autorização. Regras na faixa RN-500 a RN-519 (a faixa RN-500 a RN-549 é dividida entre os quatro documentos desta pasta: RN-520 a RN-531 em [grupos-e-times.md](grupos-e-times.md), RN-532 a RN-544 em [painel-de-administracao.md](painel-de-administracao.md), RN-545 a RN-549 em [bootstrap-do-primeiro-admin.md](bootstrap-do-primeiro-admin.md)). Base: D-004, P-006, P-013, L-004, a linha de base de segurança da skill e a documentação do Supabase Auth, conferida em 2026-12-05 onde indicado.

## 1. Princípios

| Princípio | Consequência |
| --- | --- |
| Quem autentica é o Supabase Auth | O FeedSM não guarda senha, não calcula hash, não emite token. Sessão em cookie pelo `@supabase/ssr`; identidade no servidor por `getClaims()`, nunca `getSession()` (skill, linha de base §3). |
| Não existe cadastro aberto | Ninguém cria conta sozinho. Contas nascem por convite, importação, administrador, seed do primeiro administrador ou SSO com domínio autorizado. |
| O papel mora em tabela | `public.papeis_usuario` é a fonte de verdade; a RLS e o servidor leem a tabela; o JWT carrega uma cópia para a interface (RN-506). |
| Provedor configurado fora do app | Ligar Google, Microsoft ou SAML no Supabase é passo de operação no painel ou no CLI do Supabase; a tela do FeedSM liga e desliga o uso (botões, domínios, provisionamento). |
| Plano importa | Recursos que exigem plano Pro ou superior aparecem na tela com o aviso "requer Supabase Pro"; pilotos rodam no Free (D-002). |

## 2. Métodos de entrada

### RN-500 E-mail e senha (MVP, padrão de fábrica)

- Ligado em toda instalação nova (`instalacao.login_senha_ativo = true`, D-004).
- Senha mínima de 12 caracteres, sem regra de composição, configurada no Auth (a skill recomenda 12; a documentação desaconselha menos de 8). Proteção contra senhas vazadas (Pwned Passwords) disponível no plano Pro ou acima, ligada quando a instalação estiver no Pro ([supabase.com/docs/guides/auth/password-security](https://supabase.com/docs/guides/auth/password-security), citado pela skill).
- Mensagem única para qualquer falha: "E-mail ou senha não conferem. Confira os dois campos ou redefina a senha." (texto do quadro 33:274, spec 0018, divergência 3, P-242 proposta; antes, "E-mail ou senha inválidos."). Nunca "usuário não encontrado".
- Bloqueio progressivo: 5 tentativas em 15 minutos por e-mail (`eventos_limite`, chave `login:<email>`), além dos limites por IP do próprio Auth.
- Pode ser desligado pelo administrador quando houver SSO ativo, desde que ao menos um administrador mantenha um método alternativo (RN-517).

### RN-501 SSO Google (MVP, ligável)

- Provedor OAuth do Supabase Auth, configurado no painel do Supabase (Authentication > Providers) com client ID e secret do Google Cloud. Passos e campos exatos **a verificar** em [supabase.com/docs/guides/auth/social-login/auth-google](https://supabase.com/docs/guides/auth/social-login/auth-google).
- No FeedSM: `instalacao.login_google_ativo` mostra o botão "Entrar com Google"; `instalacao.dominios_sso` restringe os domínios aceitos (ex.: `metalurgicaexemplo.com.br`).

### RN-502 SSO Microsoft Entra ID (MVP, ligável)

- Provedor "Azure (Microsoft)" do Supabase Auth: aplicação OAuth registrada no Entra ID, segredo, URL de retorno do Supabase na lista do Entra, client ID e secret no painel do Supabase ([supabase.com/docs/guides/auth/social-login/auth-azure](https://supabase.com/docs/guides/auth/social-login/auth-azure), conferido em 2026-12-05).
- Recomendações da mesma página, obrigatórias no FeedSM: configurar a **Azure Tenant URL** `https://login.microsoftonline.com/<tenant-id>` para aceitar só contas do tenant da empresa (o padrão `common` aceita qualquer conta Microsoft), e ligar o claim opcional `xms_edov` para que o Auth saiba se o e-mail é verificado ("Microsoft Entra ID can send out unverified email domains in certain cases").
- `instalacao.login_microsoft_ativo` mostra o botão "Entrar com Microsoft".

### RN-503 SSO SAML 2.0 (Fase 2, ligável)

- Fatos conferidos em [supabase.com/docs/guides/auth/sso/auth-sso-saml](https://supabase.com/docs/guides/auth/sso/auth-sso-saml) (2026-12-05): "SAML 2.0 support is offered on plans Pro and above"; a conexão com o provedor de identidade é feita pelo CLI (`supabase sso add`, `supabase sso list`, `supabase sso update`, `supabase sso remove`) depois de habilitar SAML em Authentication > Providers; mapeamento de atributos por arquivo JSON; cobrança de "$0.015 per SSO MAU" acima da cota do plano.
- Consequência: SAML não roda no plano Free nem é configurável de dentro do FeedSM. O administrador do FeedSM liga `instalacao.login_saml_ativo` (aparece "Entrar com SSO corporativo", que pede o e-mail e chama o login SSO por domínio); a conexão em si é procedimento de operação em `08-processos`.
- Marcado como Fase 2 porque Google e Entra ID cobrem a maioria das empresas do porte D-003 e SAML depende do plano Pro.

### RN-504 MFA por TOTP (MVP, desligado de fábrica, ligável por papel)

- "TOTP MFA API is free to use and is enabled on all Supabase projects by default" ([supabase.com/docs/guides/auth/auth-mfa/totp](https://supabase.com/docs/guides/auth/auth-mfa/totp), conferido em 2026-12-05).
- O Auth marca a sessão com o claim `aal` (`aal1` só senha, `aal2` com segundo fator). Exigir MFA é responsabilidade do app e do banco ([supabase.com/docs/guides/auth/auth-mfa](https://supabase.com/docs/guides/auth/auth-mfa)).
- No FeedSM: `instalacao.mfa_obrigatorio_papeis` (lista de papéis). Exigência em três pontos:
  1. Banco: política restritiva em todas as tabelas com `privado.mfa_satisfeito()` ([../05-dados/politicas-rls.md](../05-dados/politicas-rls.md), seção 5.1).
  2. Servidor: `exigirSessao()` confere `aal` e, se o papel exige e a sessão é `aal1`, redireciona para `/configurar-segundo-fator` (sem fator) ou `/confirmar-segundo-fator` (com fator).
  3. Funções sensíveis (`decidir_aprovacao`, conceder papel, anonimizar) conferem `mfa_satisfeito()` dentro.
- Padrão de fábrica: nenhuma exigência (P-006, D-004), com aviso persistente no painel enquanto `administrador` não estiver na lista (R-002). Recomendação escrita na tela: ligar para `administrador`, `coordenador`, `gestor_de_mudancas` e `agente`.
- Ao ligar MFA para um papel, quem ainda não tem fator recebe o fluxo de cadastro no próximo acesso; não há período de carência no MVP.
- Perda do dispositivo: **sem códigos de recuperação no MVP** (P-041; ficam para a Fase 2). O único caminho de recuperação é o administrador remover os fatores da pessoa pela tela de usuários; no próximo login a pessoa cadastra o fator de novo (se o papel exige MFA, o fluxo de cadastro abre sozinho). A tela de confirmação do segundo fator mostra "Perdeu o acesso ao aplicativo? Fale com o administrador" no lugar de um link de código de recuperação. A chamada do Auth Admin API para remover o fator fica **a verificar** em [supabase.com/docs/reference/javascript/auth-mfa-api](https://supabase.com/docs/reference/javascript/auth-mfa-api). A ação exige `aal2` de quem executa e vai para a auditoria.
- Pela própria pessoa, em `/meu-perfil/seguranca` (RN-510, RF-429, P-042): **trocar o aplicativo autenticador** exige nova verificação (código do fator atual, sessão em `aal2`, e depois o código do fator novo antes de remover o antigo); **remover o fator** só aparece quando a política da instalação não exige MFA para nenhum papel da pessoa.
- O hook "MFA Verification Attempt" (limitar tentativas) só existe nos planos Teams e Enterprise ([supabase.com/docs/guides/auth/auth-hooks](https://supabase.com/docs/guides/auth/auth-hooks)): o FeedSM não depende dele.

## 3. Ciclo de vida da conta

### RN-505 Convites (MVP)

- O administrador convida por e-mail em `/administracao/usuarios/convidar`, informando nome, papéis e grupos. O servidor chama `auth.admin.inviteUserByEmail` (conferido pela skill em `@supabase/auth-js`, `GoTrueAdminApi.d.ts`), grava `perfis` com `origem = 'convite'` e os papéis.
- O link do convite é de uso único e expira no prazo configurado no Auth (prazo e configuração **a verificar** em [supabase.com/docs/guides/auth/auth-email-templates](https://supabase.com/docs/guides/auth/auth-email-templates)). A pessoa define a senha em `/aceitar-convite`.
- Convite pendente aparece na lista de usuários como "Convidado em 05/12/2026, aguardando"; pode ser reenviado ou cancelado.
- `instalacao.convites_ativos = false` esconde o botão (instalação só com SSO e provisionamento sob demanda).

### RN-506 Onde o papel mora (MVP)

**Decisão: tabela própria `papeis_usuario`, fonte de verdade da autorização; cópia em `app_metadata.papeis` no JWT pelo Custom Access Token Hook, só para a interface.**

| Opção | Prós | Contras | Decisão |
| --- | --- | --- | --- |
| Só `app_metadata` (padrão da skill para apps pessoais) | Simples; já vem no JWT | Mudar papel exige a chave secret; revogação só vale quando o token renova (até 1 hora); listar "todos os agentes" exige ler o Auth | Não |
| Tabela + claim pelo hook, RLS lendo o claim | Rápido na RLS | Mesma defasagem de até 1 hora na revogação | Não |
| **Tabela + claim pelo hook, RLS e servidor lendo a tabela** | Revogação vale na próxima consulta; papéis listáveis por SQL; claim útil para menus | Uma consulta indexada por requisição (função STABLE, avaliada uma vez por consulta) | **Sim** |

Fatos que sustentam: o Custom Access Token Hook "runs before a token is issued" e permite incluir claims; está disponível nos planos Free e Pro; é ligado no painel em Authentication > Hooks ([supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook) e [supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac](https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac), conferidos em 2026-12-05). A documentação de RLS avisa que o JWT "is not always up-to-date", o que motivou a leitura da tabela. A função do hook é `public.gancho_token_acesso(event jsonb)` em [../05-dados/esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql), seção 23, executável só por `supabase_auth_admin`.

Regra para quem codar: no servidor, `exigirPapel('administrador')` consulta `privado.tem_papel` pelo cliente do usuário; o claim `app_metadata.papeis` decide apenas o que o menu mostra. Nenhuma política nem Server Action confia em `user_metadata`.

### RN-507 Hook ligado no provisionamento (MVP)

Ligar o hook no painel do Supabase é passo manual fora dos três comandos da R9 (`vercel env pull`, `npm run db:migrate`, `npm run db:seed`). Entra no procedimento de provisionamento de cada instalação (`08-processos`) e no checklist de go-live; o seed lembra o passo no terminal e `npm run instalacao:conferir` o lista entre os itens manuais, porque o banco não mostra se o hook está ligado (spec 0020). Para o ambiente local, a configuração do hook vai em `supabase/config.toml`, conforme a seção "local development" da documentação de hooks (a verificar o formato na Fase 4).

### RN-508 Primeiro acesso (MVP)

| Origem da conta | Primeiro acesso |
| --- | --- |
| Convite | Define a senha no link; se o papel exige MFA, cadastra o fator; vai para a página inicial escolhida (feed por padrão, D-011). |
| Criada pelo administrador com senha provisória ou importada por CSV | `app_metadata.deve_trocar_senha = true`; o layout logado e cada Server Action redirecionam para `/trocar-senha` até a troca (padrão da skill, bootstrap §3). A tela pede só a senha nova e a confirmação, sem a senha atual (P-043). A troca zera a marca pelo servidor e encerra as outras sessões. |
| SSO com provisionamento sob demanda | Perfil criado com papel `solicitante` e dados do provedor; tela de boas-vindas pede telefone (opcional) e página inicial. |
| Seed do primeiro administrador | Ver [bootstrap-do-primeiro-admin.md](bootstrap-do-primeiro-admin.md). |

### RN-509 Recuperação de senha (MVP)

`/recuperar-acesso` chama `resetPasswordForEmail(email, { redirectTo })`; a resposta é sempre "Se o e-mail estiver cadastrado, enviamos um link". O link é de uso único e o prazo é do Auth. O `redirectTo` (`https://<dominio>/redefinir-senha`) precisa estar nas Redirect URLs permitidas. Conta só com SSO não recebe link (o e-mail informa para entrar pelo provedor). Limite de 3 pedidos por hora por e-mail na tabela `eventos_limite`.

### RN-510 Sessões (MVP)

| Item | Comportamento | Fonte |
| --- | --- | --- |
| Token de acesso | 1 hora (padrão), renovado pelo `proxy.ts` enquanto a sessão existir | [supabase.com/docs/guides/auth/sessions](https://supabase.com/docs/guides/auth/sessions) |
| Sessão com prazo máximo (time-box), inatividade e sessão única | "only available on Pro Plans and up"; a checagem acontece na renovação, então a sessão cai depois do prazo **mais** a validade do token | mesma página |
| Proposta para instalações no Pro | Time-box de 7 dias; inatividade de 12 horas; sessão única desligada (agentes usam dois navegadores) | proposta |
| Instalações no Free | Sem time-box nem inatividade; sessão dura até sair ou ser revogada. Registrado como risco aceito no checklist do piloto | D-002 |
| Troca de senha | `signOut({ scope: 'others' })` encerra as outras sessões (escopos conferidos pela skill). Na troca obrigatória do primeiro login (`/trocar-senha`, RN-508) a tela não pede a senha atual, porque a sessão veio do convite ou da senha provisória (P-043); na troca comum, em `/meu-perfil/seguranca`, pede | skill, P-043 |
| Tela de segurança da conta | Rota canônica `/meu-perfil/seguranca` (P-042, RF-429): troca de senha, MFA (troca do aplicativo com nova verificação; remoção só se a política não exige, RN-504), lista de sessões com navegador, sistema, cidade aproximada e acessos dos últimos 30 dias. De onde vem a lista (tabela `auth.sessions` lida pelo servidor ou registro próprio de acessos) fica **a verificar** na Fase 4 | P-042 |
| Botão "Sair dos outros dispositivos" | `signOut({ scope: 'others' })` em `/meu-perfil/seguranca`: encerra as demais sessões e mantém a atual, como na RF-429 | skill, P-042 |
| Revogar sessões de outra pessoa | Administrador desativa a conta (RN-511). Encerrar as sessões de outro usuário pelo Auth Admin API fica **a verificar** | a verificar |

A RLS não depende do fim da sessão: usuário desativado perde acesso a todos os dados na consulta seguinte, mesmo com JWT válido (`privado.usuario_ativo()`).

### RN-511 Usuários desativados (MVP)

- Desativar (`/administracao/usuarios/<id>`, botão "Desativar acesso"): `perfis.ativo = false`, `desativado_em = now()`, e banimento da conta no Auth (`ban_duration` no `updateUserById`, **a verificar** em [supabase.com/docs/reference/javascript/auth-admin-updateuserbyid](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid)).
- Registros dele continuam; atribuições abertas aparecem num aviso para o coordenador redistribuir ("Carlos Lima tem 7 registros abertos").
- Aprovações pendentes dele vão para o delegado vigente; sem delegado, para o gestor dele, e o coordenador do grupo de aprovação é avisado (RN-400 a RN-449).
- Reativar devolve o acesso com os mesmos papéis; após 5 anos inativo, a retenção anonimiza (RN-616).

### RN-512 Usuários externos (Fase 2, proposta para L-004)

Proposta: usuários externos (terceirizados, clientes do cliente) ficam fora do MVP. Na Fase 2 entram como `perfis.tipo_pessoa = 'externo'` (coluna nova em expansão), só com o papel `solicitante`, visíveis apenas no portal marcado para eles, sem acesso a `buscar_pessoas` e sem ver nomes de agentes além do responsável. Até lá, um terceirizado que precisa atender recebe conta comum de agente, com aprovação do administrador. Decisão final do Product Owner no portão da Fase 1.

### RN-513 Provisionamento de usuários

| Forma | Fase | Como |
| --- | --- | --- |
| Manual pelo administrador | MVP | Formulário com nome, e-mail, papéis, grupos, gestor; convite ou senha provisória. |
| Importação CSV | MVP | Arquivo com colunas `nome;email;departamento;cargo;gestor_email;grupos;papeis`, até 2.000 linhas, validado por Zod, prévia com erros por linha antes de gravar, contas criadas por convite (sem senha no arquivo). |
| SSO sob demanda (just-in-time) | MVP | Primeiro login por Google ou Entra ID com e-mail de domínio em `dominios_sso` e `provisionamento_jit = true` cria o perfil com `solicitante`. Sem esses dois, o login é recusado com "Seu acesso ainda não foi liberado. Fale com o Service Desk." |
| SCIM (provisionamento automático pelo Entra ID ou Okta) | Fase 3 | Endpoint SCIM próprio, fora do escopo inicial. |

### RN-514 Cadastro aberto desligado e filtro de domínio (MVP)

- A opção de cadastro público do Supabase Auth fica desligada quando a instalação não usa provisionamento sob demanda.
- Com provisionamento sob demanda, o cadastro precisa aceitar a criação do usuário no primeiro login social; o filtro de domínio é feito pelo hook "Before User Created" (disponível nos planos Free e Pro, [supabase.com/docs/guides/auth/auth-hooks](https://supabase.com/docs/guides/auth/auth-hooks)), que recusa e-mail fora de `dominios_sso` e e-mail não convidado. O formato do evento e da resposta de erro desse hook fica **a verificar** em [supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook). Como o comportamento exato de "cadastro desligado" com provedor social também não foi conferido, a combinação é testada na Fase 4 antes de virar padrão (Nova lacuna no relatório).
- Não existe rota `/cadastro` no app.

## 4. Papéis

### RN-515 Papéis de fábrica (MVP)

Os seis papéis do glossário (P-013): `solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. Aprovador não é papel. Conta de integração não é usuário (RN-518).

### RN-516 Combinação de papéis (MVP)

- Todo usuário ativo tem `solicitante` implícito (`privado.papeis_atuais()` sempre o inclui).
- Papéis se somam: uma pessoa pode ser `agente` e `gestor_de_mudancas`.
- `coordenador` e `gestor_de_mudancas` contam como atendentes (`privado.eh_atendente()`): não precisam de `agente` junto.
- `administrador` não é atendente: para atender registros, recebe também `agente` e entra num grupo. Isso mantém notas privadas e registros sensíveis fora do alcance de quem só configura.
- `auditor` é só leitura e não combina com papéis de escrita na mesma pessoa no MVP (a tela recusa a combinação), para que a leitura de auditoria seja independente.

### RN-517 Proteções do papel administrador (MVP)

- A instalação nunca fica sem administrador ativo: revogar o último ou desativar o último é recusado.
- Conceder ou revogar `administrador` e `auditor` exige `aal2` de quem concede, se MFA estiver ligado para administradores, e gera evento na auditoria e e-mail para todos os administradores.
- Desligar o login por senha exige que todos os administradores tenham um método SSO funcionando, conferido pelo último login.

### RN-518 Contas de integração (MVP)

Ficam em `origens_integracao` (token por hash, escopos, IPs, validade), entram por rotas de servidor com validação própria e não usam a RLS de usuário ([../05-dados/politicas-rls.md](../05-dados/politicas-rls.md), seção 8). Não aparecem na lista de usuários nem consomem licença de agente.

### RN-519 Auditoria de eventos de acesso (MVP)

Vão para `auditoria` com `operacao = 'ACAO'`: login de administrador e auditor, troca de senha, cadastro e remoção de fator MFA, concessão e revogação de papel, desativação e reativação, convite, importação CSV (com contagem), alteração de configuração de autenticação. O log de autenticação do próprio Supabase complementa (retenção por plano, a verificar em [supabase.com/docs/guides/platform/logs](https://supabase.com/docs/guides/platform/logs)).

## 5. Matriz de permissões por papel e funcionalidade

Legenda: **S** sim; **G** só nos registros dos seus grupos, atribuídos a você ou de tipos que seu grupo atende; **P** só nos registros em que participa; **A** só quando designado aprovador; **L** só leitura; **N** não. Registros sensíveis exigem também o grupo restrito (auditor lê sempre). Fase: tudo MVP, salvo indicação.

| Funcionalidade | solicitante | agente | coordenador | gestor_de_mudancas | administrador | auditor |
| --- | --- | --- | --- | --- | --- | --- |
| Navegar portal e catálogo | S | S | S | S | S | S |
| Pedir item, montar carrinho, submeter | S | S | S | S | S | N |
| Abrir incidente pelo portal | S | S | S | S | S | N |
| Ver "Meus pedidos" | P | P | P | P | P | N |
| Nota pública nos próprios pedidos | P | S | S | S | P | N |
| Cancelar o próprio pedido ainda não atendido | P | P | P | P | P | N |
| Confirmar ou reabrir incidente resolvido | P | P | P | P | P | N |
| Aprovar ou rejeitar (APR) | A | A | A | A | A | N |
| Delegar as próprias aprovações | S | S | S | S | S | N |
| Ver filas e kanban | N | G | G | G | L (todos sem sensíveis) | L |
| Assumir registro | N | G | G | G | N | N |
| Abrir INC, ITASK, PTASK em nome de outra pessoa | N | G | G | G | N | N |
| Alterar estado, categoria, serviço, notas de resolução | N | G | G | G | N | N |
| Reatribuir para outro grupo (escalonamento funcional) | N | G | G | G | N | N |
| Reatribuir pessoa dentro do grupo e mudar prioridade fora da matriz | N | N | G | G (CHG) | N | N |
| Nota privada | N | G | G | G | N | L |
| Anexo interno | N | G | G | G | N | L |
| Vincular registros | N | G | G | G | N | N |
| Abrir PRB | N | G | G | G | N | N |
| Abrir CHG | N | G | G | S | N | N |
| Avaliar, aprovar como gestor e agendar CHG; conduzir CAB | N | N | N | S | N | N |
| Calendário de mudanças | L (aprovadas e publicadas) | L | L | S | L | L |
| Base de conhecimento: ler artigos do portal | S | S | S | S | S | S |
| Base de conhecimento: escrever, publicar, marcar erro conhecido | N | S | S | S | N | N |
| Painel operacional (fila, backlog, SLA em risco) | N | G | G | G | L | L |
| Exportar lista de registros (CSV) | N | G | G | G | L | L |
| Ver auditoria de um registro | N | N | G | G (CHG) | L (sem sensíveis) | L |
| Ver trilha de auditoria global | N | N | N | N | L (sem sensíveis) | L |
| Revelar resposta sensível (com finalidade) | N | G | G | G | N | L |
| Feed pessoal e página inicial | S | S | S | S | S | S |
| Visões salvas pessoais | N | S | S | S | S | S |
| Compartilhar visão com o grupo | N | N | G | G | N | N |
| Gerir membros do próprio grupo | N | N | G | N | S | N |
| Painel de administração (usuários, grupos, catálogo, SLA, integrações, marca) | N | N | N | N | S | L (só telas de auditoria e privacidade) |
| Conceder papéis | N | N | N | N | S | N |
| Modo demonstração (carregar e remover lote) | N | N | N | N | S (com `FEEDSM_PERMITE_DEMO=true`) | N |
| Atender pedidos LGPD e anonimizar | N | N | N | N | S (com `aal2`) | L |

## 6. Critérios de aceite

**Dado** a instalação com e-mail e senha de fábrica e Patrícia Gomes convidada como agente do "Service Desk N1",
**Quando** ela abre o link do convite pela segunda vez, depois de já ter definido a senha,
**Então** o link é recusado e a tela oferece "Entrar" e "Esqueci a senha".

**Dado** `mfa_obrigatorio_papeis = {administrador}` e o administrador Rafael Nunes sem fator cadastrado,
**Quando** ele entra com senha,
**Então** é levado a `/configurar-segundo-fator`, nenhuma tela de administração abre, e a API REST devolve `[]` para ele até a sessão chegar a `aal2`.

**Dado** o agente Carlos Lima com o papel `coordenador` revogado às 10:02,
**Quando** ele tenta reatribuir o INC0004512 às 10:03 com o token emitido às 09:30,
**Então** a alteração de responsável dentro do grupo é recusada, embora o claim do token ainda mostre `coordenador`.

**Dado** a instalação com Entra ID ligado, `dominios_sso = {metalurgicaexemplo.com.br}` e `provisionamento_jit = true`,
**Quando** alguém entra com uma conta `@gmail.com` pelo botão Microsoft,
**Então** o acesso é recusado com "Seu acesso ainda não foi liberado. Fale com o Service Desk." e nenhum perfil é criado.

**Dado** a única administradora ativa, Larissa Prado,
**Quando** ela tenta revogar o próprio papel `administrador`,
**Então** a ação é recusada com "A instalação precisa de ao menos um administrador ativo."
