# Spec: Convite, cadastro do segundo fator e limites da entrada

| | |
| --- | --- |
| **Spec** | `0019-convite-segundo-fator-e-limites-de-entrada` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 (desenvolvedor de front-end, que também escreveu a spec e o ensaio, por pedido do orquestrador) |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.18.0 |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0 (@supabase/auth-js 2.120.0), zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Terceira spec de telas, no modelo da 0018 (`specs/0018-telas-de-entrada-e-segunda-leva-do-portal.md`) e do parecer dela (`docs/11-design/revisao-telas-0018.md`). Fecha o restante das telas de entrada que bloqueiam o go-live, na ordem pedida:

1. **PEND-190.** TELA-005 (aceitar convite e criar a senha) e TELA-006 (a mesma rota para o primeiro administrador). Hoje o link do convite não chega ao servidor: `lib/supabase/admin.ts` manda o `redirectTo` para `/redefinir-senha`, que não troca o link por sessão.
2. **PEND-191.** TELA-007 (cadastrar o segundo fator TOTP) com `mfa.enroll`, `challenge` e `verify` no servidor, e o caminho de quem tem MFA exigido e nenhum fator.
3. **PEND-197.** Limite de taxa do login por IP e limite próprio do segundo fator.
4. **PEND-207, PEND-208, PEND-209.** O CAT17b que passava no vazio, o texto do 403 genérico e a seção 12 da spec 0018.

Princípio, o mesmo da 0015 e da 0018: **a tela é casca, a regra está no servidor**. Identidade só por `getClaims()`; papel, lote e exigências só por `public.minha_autorizacao()`.

## 2. O que já existe e não se repete

- Ações e casos de uso de autenticação da spec 0003 e da 0018 (`app/_acoes/autenticacao.ts`, `lib/casos-de-uso/autenticacao/`), `decidirAcesso` e `exigirSessao`.
- A página `/confirmar-acesso` da 0018: o GET só desenha "Continuar"; o POST troca o link por sessão e confere o `amr` assinado (ADR 0043, P-247 a P-249).
- `public.concluir_definicao_de_senha` (spec 0003), que zera a troca pendente e conclui o bootstrap do primeiro administrador.
- A etapa `contas` do tique (spec 0012) e o envio do convite pelo provedor (spec 0016, P-211).
- `lib/dados/limite.ts` com `permitir`, `zerar` e `bloqueado` (spec 0006) e `lib/seguranca/ip.ts`.

## 3. Fora de escopo (recortado, com pendência proposta)

- **O seed do primeiro administrador.** `scripts/seed.ts` continua o esqueleto da fundação (sai com 2): criar a conta, o perfil `origem = 'seed'` e o papel pela secret key exige um projeto do Supabase para conferir (RN-546 a RN-549). A TELA-006 fica pronta e é desenhada para o perfil `origem = 'seed'`; o seed que leva a ela fica para a spec do provisionamento (PEND-210 proposta, bloqueia o go-live).
- **Códigos de recuperação do segundo fator.** O auth-js 2.120.0 tem `mfa.recoveryCodes`, mas o quadro da TELA-007 não tem códigos ("Não há códigos de recuperação na tela", `docs/11-design/telas-portal-acesso-e-sistema.md`) e P-041 manda falar com a administração. PEND-211 proposta.
- **O destino `/administracao` do primeiro administrador** (RN-548): a rota continua em `ROTAS_SEM_TELA`. Sem a caixa "Ativar a verificação em duas etapas agora", o primeiro administrador vai a `/` (divergência 5).
- **Entrar com Google, Microsoft e SSO**, TELA-026 (segurança da conta, trocar ou remover o fator) e a tela de conta bloqueada (PEND-193): sem mudança.

## 4. Requisitos funcionais

### Convite (TELA-005 e TELA-006)

- **RF-G01** O link do convite e o link de definir a senha (reenvio, conta criada antes, modo cadastro) chegam por `/confirmar-acesso?token_hash=<hash>&type=invite` e `...&type=recovery`. Com provedor de e-mail, `lib/supabase/admin.ts` monta o link a partir de `properties.hashed_token` do `generateLink` (o link do FeedSM, não o `action_link` do Auth, que gastaria o link num GET). Sem provedor, o `redirectTo` passa a ser `/confirmar-acesso` e o modelo de e-mail do projeto precisa do `{{ .TokenHash }}` (a verificar, `docs/manutencao.md`).
- **RF-G02** O GET de `/confirmar-acesso` com `type=invite` desenha "Aceitar o convite", o apoio "Para proteger a sua conta, o convite só é usado quando você continua." e "Continuar"; o POST chama `verifyOtp({ token_hash, type: 'invite' })`. Link de convite malformado ou recusado vai a `/aceitar-convite?convite=invalido`.
- **RF-G03** Depois da troca, o destino sai do estado da conta, não do tipo do link: conta ativa com a troca de senha pendente e `origem` `convite` ou `seed` vai a `/aceitar-convite`; senão, o link de recuperação vai a `/redefinir-senha`, e o de convite é recusado (sessão encerrada, aviso de convite inválido). Nos dois tipos, a sessão nova precisa de `invite` ou `recovery` recente no `amr` assinado (15 minutos, 60 s de tolerância, P-247); sem isso, é encerrada (`signOut` local).
- **RF-G04** TELA-005 `/aceitar-convite` (quadros 33:788 e 33:827): título "Boas-vindas, <primeiro nome>", apoio "<quem convidou> convidou você para <nome exibido da instalação>. Crie a sua senha para entrar." (sem quem convidou: "Você recebeu um convite para <instalação>. Crie a sua senha para entrar."; sem o nome da instalação, "o FeedSM"), campo E-mail travado com o endereço do perfil e a ajuda "O e-mail vem do convite e não pode ser trocado aqui.", campos "Senha" (placeholder "Crie uma senha", regra "Mínimo de 12 caracteres.") e "Repetir a senha" ("Digite a senha de novo"), a caixa "Li e aceito a política de privacidade", o link "Ler a política de privacidade" (nova aba, fora do rótulo, para ter 44 px) e o botão "Criar senha e entrar". Foco inicial na senha. Os dados vêm de `public.ler_meu_convite()` (seção 6).
- **RF-G05** TELA-006 (quadros 33:949 e 33:1000), a mesma rota para o perfil `origem = 'seed'`: título "Configure o acesso de administrador", apoio "Você é a primeira pessoa administradora desta instalação. Crie a sua senha. Este link funciona uma única vez.", ajuda do e-mail "O e-mail foi definido na instalação.", a faixa de alerta "Recomendado: ative a verificação em duas etapas. A conta de administrador controla toda a instalação.", a caixa "Ativar a verificação em duas etapas agora" marcada por padrão, a caixa da política e o botão "Criar senha e continuar".
- **RF-G06** A página e a ação exigem sessão ativa (aal1 aceito), a troca pendente, `origem` `convite` ou `seed` e o link recente (RF-G03). Sem a troca pendente, a página vai ao destino. Sem o link recente, a página mostra o estado "convite inválido" (quadros 33:862 e 33:886: "Este convite não vale mais", "O link do convite só pode ser usado uma vez e tem prazo. Peça um novo convite a quem administra o FeedSM na sua empresa.", botão "Voltar para o login", que encerra a sessão) e a ação responde 403.
- **RF-G07** A ação `aceitarConvite` exige a caixa da política (`politica=sim`; sem ela, o erro "Para criar a conta, aceite a política de privacidade." na caixa), registra o aceite por `public.registrar_aceite_da_politica()` ANTES de gravar a senha (a RPC exige a troca pendente; sem o registro, "Não foi possível registrar o aceite da política. Tente de novo." e a senha não é gravada), grava a senha (`definirSenha`, motivo `convite`) e redireciona: com a caixa do segundo fator marcada (só a TELA-006 a desenha), a `/configurar-segundo-fator` com a volta; senão, à volta conferida ou a `/`. O registro é idempotente: uma linha por conta. Desde a 0.18.1 (revisão, achado 1), a conta de convite ou seed com a troca pendente só define a senha por aqui: `/trocar-senha`, `/redefinir-senha` e as duas ações mandam a `/aceitar-convite` (`senhaSoPeloConvite`), e o banco recusa a senha dessa conta sem o aceite gravado, sem o motivo `convite` e sem `invite` ou `recovery` recente no `amr` assinado (`concluir_definicao_de_senha`, migração 20261218100100). Desde a 0.18.2 (reconferência, PEND-225), o banco também recusa o aceite sem `invite` ou `recovery` no `amr` dos últimos 16 minutos (20261218100600), e o bootstrap da instalação só conclui para a conta de origem `seed` (PEND-224, 20261218100500).

### Segundo fator (TELA-007)

- **RF-G08** `/configurar-segundo-fator` (quadros 73:10009, 73:10098, 117:47950, 117:47984, 73:10182 e 73:10274): título "Configure a verificação em duas etapas", apoio "A sua empresa exige um segundo fator para o seu acesso. Você faz isto uma vez e leva cerca de 2 minutos." (sem MFA exigido: "Proteja a sua conta com um segundo fator. Você faz isto uma vez e leva cerca de 2 minutos."), três passos numerados ("1. Abra o aplicativo autenticador no celular", "2. Leia o QR code com o aplicativo", com o QR e a chave em texto com "Copiar chave", "3. Digite o código de 6 dígitos que o aplicativo mostra"), campo "Código de verificação", botão "Ativar verificação em duas etapas", a nota "Se você perder ou trocar de celular, peça à administração para remover este fator. No acesso seguinte você cadastra o novo." e "Sair e voltar para o login" (ação `sair`). Foco inicial no código.
- **RF-G09** A página exige sessão ativa com aal1 aceito. Ela lista os fatores pelo Auth; falha da lista (ou do cadastro) mostra o estado de erro ("Não foi possível preparar o cadastro", "Tente de novo em alguns minutos. Se continuar, fale com quem administra o FeedSM na sua empresa.", "Tentar de novo" e "Sair e voltar para o login"), nunca o cadastro. Com fator verificado: em aal2 ou sem MFA exigido, vai ao destino; em aal1 com MFA exigido, a `/confirmar-segundo-fator`. Sem fator verificado, o GET só desenha o primeiro passo e o botão "Começar" (revisão, achado 4: o GET não cadastra nem remove fator); o "Começar" é uma Server Action (POST, `comecarCadastroDoSegundoFator`) que remove os fatores TOTP não verificados (cadastro abandonado), chama `mfa.enroll({ factorType: 'totp', friendlyName: 'Autenticador <hora ISO>', issuer: 'FeedSM' })` e devolve o QR e a chave no estado da ação. A chave aparece em grupos de quatro (`chaveEmGrupos`; "Copiar chave" copia sem espaços), o campo do código tem o exemplo "000 000" e a ajuda "O código muda a cada 30 segundos." e a nota é legenda com ícone, sem caixa (achado 7). O QR do pacote (`data:image/svg+xml;utf-8,` mais o SVG cru) é conferido no servidor (prefixo, `<svg`, até 200 000 caracteres) e recodificado com `encodeURIComponent` num `<img>` (`img-src` da CSP aceita `data:`); a chave precisa ser base32 (`[A-Z2-7]{16,128}`). Formato diferente: o estado de erro.
- **RF-G10** A ação `cadastrarSegundoFator` conta a tentativa no limite do segundo fator, escolhe no servidor o fator TOTP não verificado mais novo da pessoa (nenhum id vem do formulário) e chama `mfa.challengeAndVerify`. Sucesso: a sessão sobe a aal2, `public.registrar_segundo_fator_cadastrado` grava a trilha `segundo_fator_cadastrado` e o aviso `conta.seguranca` à dona por `privado.avisar_seguranca_da_conta` (achado 5; a falha só vai ao log), e a pessoa vai à volta ou a `/`. Desde a 0.18.2 (PEND-218), a RPC só grava com um fator TOTP verificado da própria pessoa criado na última hora em `auth.mfa_factors` (P-275 proposta), uma linha por fator (20261218100700). Código errado: "Código incorreto ou vencido. Digite o código que aparece agora no aplicativo." no campo, sem trocar o QR. Sem fator a confirmar: "O cadastro expirou. Recarregue a página para gerar um novo código."
- **RF-G11** `/confirmar-segundo-fator` com MFA exigido e nenhum fator verificado manda a `/configurar-segundo-fator` (antes, o formulário respondia "Nenhum aplicativo autenticador cadastrado").

### Limites (PEND-197)

- **RF-G12** Login por IP (redação da 0.18.1, revisão, achados 2 e 3): antes de falar com o Auth, `entrar` RESERVA uma vaga em `login_falha_ip:<ip>` (`reservar`: conta e grava num comando, em série com as outras conexões pela trava da chave, `privado.reservar_tentativa_de_limite`); sem vaga, "Muitas tentativas. Tente de novo em 15 minutos." sem chamar o Auth, e a barrada não grava. Credencial recusada: a reserva fica (é a falha contada). Login certo, ou barrado pelo limite do e-mail: a reserva é devolvida. A chave do IPv6 é o /64 (`chaveDoIp`). 100 falhas em 15 minutos por IP (P-264 proposta, no lugar da P-260). Sem IP conhecido (cabeçalho ausente), o limite por IP não se aplica, fica o por e-mail, e o caso vai ao log (`autenticacao.ip_desconhecido`): o balde comum `desconhecido` deixaria qualquer um bloquear o login de todos. Limite fora do ar: falha fechada, com a reserva devolvida.
- **RF-G13** Segundo fator por pessoa: `segundo_fator:<usuario>` conta toda tentativa de código na TELA-002 e na TELA-007 antes do Auth; 10 em 15 minutos (P-261 proposta); estourado, "Muitas tentativas. Espere 15 minutos e digite o código que aparece agora no aplicativo." no campo; o código certo apaga a chave; limite fora do ar: falha fechada. Desde a 0.18.1 (achado 6), também `segundo_fator_dia:<usuario>`, 50 em 24 horas (P-266 proposta), que o código certo não apaga; estourado, "Muitas tentativas hoje. Tente de novo amanhã ou fale com quem administra o FeedSM na sua empresa.". As duas contagens são atômicas (a mesma função da reserva). Desde a 0.18.2 (reconferência, PEND-226; P-276 a P-278 propostas): a janela curta conta primeiro e, se barra, a chave do dia não é tocada; a chave do dia só grava a tentativa que ainda cabe (`reservar`), então só a que chega a conferir o código enche o teto. Quando o teto barra, `public.registrar_teto_do_segundo_fator` confere no banco a chave cheia, grava `segundo_fator_bloqueado` na trilha e avisa a pessoa por `conta.seguranca`, uma vez por bloqueio (20261218100800); o administrador em aal2 desbloqueia por `public.desbloquear_segundo_fator_usuario` (ação `desbloquearSegundoFatorUsuario`, trilha `segundo_fator_desbloqueado_pelo_administrador`, RB-15 em `docs/08-processos/operacao-e-runbooks.md`).

### Correções (PEND-207 a PEND-209)

- **RF-G14** PEND-208: `app/forbidden.tsx` e `app/(acesso)/forbidden.tsx` passam ao texto genérico ("Você não pode abrir esta página", "A sua conta não tem acesso a esta página. Se acha que deveria ter, fale com quem administra o FeedSM na sua empresa.", "Ir para o início"); o texto do link de senha e "Pedir um novo link" ficam só em `app/(acesso)/redefinir-senha/forbidden.tsx`.
- **RF-G15** PEND-207: o CAT17b do ensaio prova que `itens_requisicao` de outra pessoa existe e não é lido (a contagem como dono é maior que zero) e o CAT17e cobre a beneficiária de um só item: lê o RITM dela e não lê o outro RITM do mesmo pedido.
- **RF-G16** PEND-209: a seção 12 da spec 0018 cita as faixas registradas (P-245 a P-251, PEND-197 a PEND-206 e a reconferência PEND-207 a PEND-209).

## 5. Requisitos não funcionais

- Os mesmos da 0015 e da 0018: CSP com nonce que bloqueia, sem `style`, sem `next/image` nem `next/font`, 44 px, 320, 360 e 1280 sem rolagem lateral, claro e escuro, `prefers-reduced-motion`.
- Formulários com `onSubmit` e `startTransition`; senha nunca volta para a tela; o segredo TOTP e a `uri` nunca vão ao log (`lib/observabilidade` só aceita a lista fechada da SD-080).
- O QR é imagem com `alt` ("QR code para o aplicativo autenticador"); a chave em texto é a alternativa para quem não usa a câmera.

## 6. Modelo de dados

Migração `20261218100000_cria_leitura_do_convite_e_aceite_da_politica.sql`, só funções novas (R10: o código 0.17.2 não as chama):

| Função | O que faz | Segurança |
| --- | --- | --- |
| `public.ler_meu_convite()` | Devolve uma linha (`nome`, `email`, `instalacao`, `convidado_por`, `primeiro_administrador`) só para a sessão ativa com a troca pendente e `origem` `convite` ou `seed`; nenhuma linha para o resto | `security definer`, `search_path = ''`, só `auth.uid()` (nenhum parâmetro), `privado.usuario_ativo()`; execução só de `authenticated`. Lê o nome de quem convidou em `convites_usuario.criado_por`, que a RLS esconde do convidado (e a restritiva de MFA esconderia em aal1) |
| `public.registrar_aceite_da_politica(p_ip, p_id_correlacao)` | Grava `politica_aceita` na `auditoria` (`tabela = 'public.perfis'`, `ator_id` e `registro_id` da sessão, `depois` com o documento), uma vez por conta (a segunda chamada devolve true sem gravar) | `security definer`, `search_path = ''`, só a sessão ativa com a troca pendente e `origem` `convite` ou `seed` (senão 42501); o ator nunca vem de parâmetro; depois da senha, a pessoa não tem como repetir |

Nenhuma tabela nova; nenhuma função recriada (nenhuma prova do ensaio é afetada). Ensaio: `qa/banco/convite.sql` (CNV01 a CNV06), antes da configuração.

Correções da revisão (0.18.1), quatro migrações, todas compatíveis com o código 0.18.0 (R10):

| Migração | O que faz |
| --- | --- |
| `20261218100100_exige_aceite_na_senha_do_convite.sql` | Cópia inteira de `public.concluir_definicao_de_senha` (da 20261205140000) que recusa (42501) a senha da conta de convite ou seed com a troca pendente sem o motivo `convite`, sem o aceite `politica_aceita` gravado e sem `invite` ou `recovery` no `amr` assinado há até 16 minutos (60 s de tolerância à frente); e o motivo `convite` de conta de outra origem |
| `20261218100200_ajusta_leitura_do_convite_e_aceite.sql` | Cópias inteiras de `ler_meu_convite` (`primeiro_administrador` só para a origem `seed`, achado 9) e `registrar_aceite_da_politica` (o `p_ip` de quem chama é ignorado e o IP gravado é nulo, achado 8; o parâmetro fica por R10) |
| `20261218100300_cria_reserva_atomica_do_limite.sql` | `privado.reservar_tentativa_de_limite(chave, janela, máximo, conta_excedente)`: trava da chave (`pg_advisory_xact_lock`, espera de até 2 s), conta num comando novo e grava; recusa fora de READ COMMITTED; sem grant para `anon` nem `authenticated` |
| `20261218100400_registra_cadastro_do_segundo_fator.sql` | `public.registrar_segundo_fator_cadastrado(p_id_correlacao)`: só a sessão ativa em aal2 com `totp` recente no `amr`; uma trilha por sessão e o aviso `conta.seguranca` à dona |

Ensaio novo: `qa/banco/entrada.sql` (ENT01 a ENT03, com a corrida de duas conexões pelo `dblink`), as CNV03c e CNV07 em `qa/banco/convite.sql`, e as Provas 31 a 33.

## 7. Telas e rotas

| Tela | Rota | Arquivo |
| --- | --- | --- |
| TELA-005 e TELA-006 | `aceitar-convite` `/aceitar-convite` | `app/(acesso)/aceitar-convite/page.tsx` |
| TELA-007 | `configurar-segundo-fator` | `app/(acesso)/configurar-segundo-fator/page.tsx` |
| (link do e-mail) | `confirmar-acesso` | a página da 0018, com o tipo `invite` |
| (403 do link de senha) | `redefinir-senha` | `app/(acesso)/redefinir-senha/forbidden.tsx` |

`aceitar-convite` e `configurar-segundo-fator` saem de `ROTAS_SEM_TELA`; `aceitar-convite` entra em `TELAS_DE_ENTRADA` (nunca destino de volta).

## 8. Regras de negócio e divergências

1. **Link do convite pelo FeedSM** (RF-G01): com provedor, o e-mail leva `/confirmar-acesso?token_hash=...&type=invite`, montado com o `hashed_token`; o `action_link` do Auth passaria pelo `/verify` num GET (varredor de e-mail gastaria o convite) e voltaria com o token no fragmento, que o servidor não lê. A ADR 0044 foi registrada como **Aceita** em `docs/00-controle/registro-de-decisoes/` no commit `0e15653`, pelo controle do projeto (não por esta spec); a emenda da decisão 3 (`invite` ou `recovery` recente, como o código aceita) foi registrada pelo controle em `836b36e`.
2. **Destino pelo estado da conta** (RF-G03): o convidado que pede "Esqueci minha senha" ou recebe o link de senha do reenvio chega à TELA-005, não à TELA-004.
3. **`invite` no `amr`** (RF-G03): o `AMRMethods` do auth-js 2.120.0 não lista `invite` nem `recovery`. Se o Auth real gravar outro método, o convite falha fechado (aviso de convite inválido). A verificar num projeto (PEND-212 proposta); não afrouxar para `otp` sem essa conferência.
4. **Aceite da política na auditoria**, não numa coluna do perfil (RF-G07). Proposta P-262.
5. **Primeiro administrador sem a caixa do segundo fator vai a `/`** (RN-548 manda a `/administracao`, sem tela). Proposta P-263.
6. **TELA-007 sem MFA exigido** (RF-G09): a página aceita o cadastro voluntário, que a TELA-006 oferece. A tela não é barreira: o fator só vale depois do `verify`.
7. **Apoio da TELA-007 sem o nome da instalação nem "para quem atende"**: o quadro supõe o papel e o nome; a sessão em aal1 não tem leitura do nome exibido para a TELA-007 (`ler_meu_convite` só serve ao convite pendente), e a política é por papel (RN-504). O texto diz "A sua empresa exige um segundo fator para o seu acesso.".
8. **Limite do login por IP conta só falhas** (RF-G12): um escritório atrás de um IP só não é bloqueado pelos logins certos. Proposta P-260; na 0.18.1, 100 falhas, a reserva antes do Auth e o IPv6 por /64 (P-264 e P-265 propostas).
9. **TELA-006 com a caixa da política** (RF-G05): o quadro 33:949 não desenha a caixa nem o link "Ler a política de privacidade"; a implementação tem os dois, porque o aceite é exigido de toda conta de convite (RF-G07, RN da LGPD) e a primeira administradora também é titular. Proposta P-268.
10. **QR claro no tema escuro** (RF-G09): o quadro 117:47984 desenha o QR invertido; a implementação mantém módulos escuros sobre fundo branco nos dois temas, a forma que toda câmera lê. Proposta P-269.
11. **Cadastro do fator com "Começar"** (RF-G09, achado 4): os quadros da TELA-007 mostram o QR na chegada; a implementação mostra o primeiro passo e o botão "Começar", e o QR só depois do POST. Proposta P-270.

## 9. Segurança

- Superfície nova: o tipo `invite` no `/confirmar-acesso` (só `token_hash`; o `code` continua só de recuperação), a ação `aceitarConvite` com a sessão do link, o cadastro do fator e duas RPCs.
- Barreiras, cada uma com teste que falha sem ela (seção 13): o `amr` recente de `invite` ou `recovery` na confirmação e no aceite; a conta pendente de convite na página e na ação; a conta de convite fora da TELA-008 e da TELA-004 (página, ação e banco); o cadastro do fator só por POST; a escolha do fator no servidor; o fator verificado que impede novo cadastro; a lista de fatores que falha fechada; o limite do login por IP e o do segundo fator; a RPC que só devolve a linha de quem chama.
- O convite não abre o portal: a sessão do link com a troca pendente só chega a `/aceitar-convite` (`decidirAcesso`; desde a 0.18.1, `/trocar-senha` e `/redefinir-senha` também a mandam ao aceite).
- O IP vem do cabeçalho que a Vercel grava (`x-vercel-forwarded-for`); fora da Vercel, qualquer cliente forja os três cabeçalhos lidos por `lib/seguranca/ip.ts`, e o limite por IP fica só tão bom quanto o proxy da frente (PEND-221 proposta). O limite por e-mail e o do segundo fator não dependem do IP.
- Enumeração: o aviso do convite inválido é o mesmo para link vencido, gasto ou de outra conta.

## 10. Critérios de aceite

- **Dado** o link de convite da Letícia, **Quando** ela abre e segue "Continuar", **Então** vê "Boas-vindas, Letícia" com o e-mail travado e o nome de quem convidou; sem marcar a política, vê o erro na caixa; com a política e a senha, entra no portal.
- **Dado** o link de convite vencido, **Quando** segue "Continuar", **Então** vê "Este convite não vale mais".
- **Dado** a primeira administradora pelo link, **Quando** cria a senha com a caixa do segundo fator marcada, **Então** chega à TELA-007; com o código certo, ao destino.
- **Dado** a Rita com MFA exigido e nenhum fator, **Quando** entra, **Então** chega à TELA-007; com o código errado vê o erro no campo e o mesmo QR; com o certo, ao destino.
- **Dado** 100 senhas erradas do mesmo IP, **Quando** a 101ª tentativa chega com a senha certa, **Então** a resposta é "Muitas tentativas" e o Auth não é chamado (0.18.1; antes, 30).
- **Dado** 5 vagas no IP e 12 tentativas em paralelo, **Quando** chegam juntas, **Então** só 5 chegam ao Auth.
- **Dado** a sessão do convite da Letícia (recente, de 20 minutos ou de 30 dias), **Quando** ela abre `/trocar-senha` ou `/redefinir-senha`, **Então** vai a `/aceitar-convite` e nenhuma senha é gravada sem a política.
- **Dado** 10 códigos errados, **Quando** o 11º chega, **Então** "Muitas tentativas" no campo.
- **Dado** qualquer tela nova em 320, 360 e 1280, claro e escuro, **Quando** o axe roda, **Então** nenhuma violação, alvos de 44 px, sem rolagem lateral, nenhuma violação de CSP.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-G01 | Link de acesso com `invite` (só `token_hash`), destino pelo estado da conta, `amr` recente de `invite` ou `recovery`, sessão encerrada sem ele | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-G02 | `aceitarConvite`: conta pendente de convite, link recente, política obrigatória, aceite registrado, destino com e sem a caixa do segundo fator | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-G03 | Cadastro do fator: lista que falha fechada, fator verificado recusa novo cadastro, limpeza do não verificado, fator escolhido no servidor, erro e sucesso | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-G04 | Limite do login por IP (só falhas, antes do Auth, sem zerar) e do segundo fator (TELA-002 e TELA-007) | Unitário | `tests/unit/autenticacao-acoes.test.ts`, `tests/unit/limite.test.ts` |
| CT-G05 | Links do convite e da senha pelo `hashed_token`; `redirectTo` em `/confirmar-acesso` | Unitário | `tests/unit/supabase-admin.test.ts` |
| CT-G06 | `ler_meu_convite` e `registrar_aceite_da_politica`: só a própria linha, só pendente de convite, anon não executa, ator da sessão (CNV01 a CNV06); CAT17b e CAT17e | Ensaio do banco | `qa/banco/convite.sql`, `qa/banco/catalogo.sql` |
| CT-G07 | e2e: convite (Continuar, política, aceite), convite inválido, primeira administradora com o cadastro do fator, MFA exigido sem fator, código errado, limite do login por IP e do código, 403 genérico e o da redefinição; axe, 44 px, rolagem, CSP e foco em 1280, 360 e 320, claro e escuro | E2E | `tests/e2e/portal.e2e.mjs` |
| CT-G09 | Revisão da 0.18.1: conta de convite e seed fora da TELA-008 e da TELA-004 (página e ação), reserva antes do Auth e rajada paralela, 100 por IP, IPv6 por /64, IP desconhecido sem o limite do IP, teto do dia do código, cadastro só por POST, trilha do cadastro, `p_ip` nulo, chave em grupos | Unitário | `tests/unit/autenticacao-acoes.test.ts`, `tests/unit/limite.test.ts` |
| CT-G10 | Revisão da 0.18.1 no banco: senha do convite sem aceite, sem link, com link velho, pelo motivo do primeiro acesso e o motivo do convite em conta manual (CNV07); primeiro administrador só `seed` (CNV03c); reserva atômica em duas conexões, espera limitada e READ COMMITTED (ENT01, ENT02); trilha e aviso do cadastro (ENT03); Provas 31 a 33 | Ensaio do banco | `qa/banco/convite.sql`, `qa/banco/entrada.sql`, `qa/banco/provar-regressao.sh` |
| CT-G11 | e2e da 0.18.1: a sonda da Letícia, o "Começar" do cadastro, a chave em grupos, a ajuda do código, 100 falhas por IP e a rajada paralela | E2E | `tests/e2e/portal.e2e.mjs` |
| CT-G08 | O mesmo contra o Auth real (`invite` no `amr`, `enroll` e `verify`, modelo do e-mail) | Integração (QA) | a verificar |

## 12. Impacto na documentação e no release

- Versão 0.18.0 no `package.json`, no `package-lock.json` e no CHANGELOG; as correções da revisão, 0.18.1; as da reconferência, 0.18.2 (com o RB-15 em `docs/08-processos/operacao-e-runbooks.md`).
- `README.md` (telas), `AGENTS.md` (armadilhas novas e número do ensaio), `docs/manutencao.md` (o link do convite montado pelo FeedSM e o que fica a verificar num projeto), `qa/banco/README.md` (`convite.sql` e o CAT17), a seção 12 da spec 0018 (RF-G16), `docs/09-seguranca/controles-e-lgpd.md` (CTRL-009, seção 5: as duas chaves novas), `docs/10-system-design/estrutura-do-repositorio.md`.
- `docs/00-controle` e `docs/11-design` não são editados por esta spec: P-260 a P-263 e PEND-210 a PEND-214 foram propostos no relatório da 0.18.0; a ADR 0044 foi registrada pelo controle (divergência 1). Na 0.18.1, P-264 a P-274 e PEND-215 a PEND-223 (lista no fim) foram propostos no relatório, e a emenda da ADR 0044 foi registrada pelo controle em `836b36e`. Na 0.18.2, P-275 a P-279 e PEND-230 a PEND-234 (lista no fim) vão propostos no relatório.

## 13. Evidências

Na versão 0.18.0, depois do merge da base: os números estão no CHANGELOG (testes unitários, cobertura, e2e, ensaio do banco e provas de regressão).

### Prova das barreiras

Cada barreira foi sabotada no código e restaurada, um arquivo por vez; o número é de testes que falharam sem ela.

| Barreira | Onde | Falhas sem ela |
| --- | --- | --- |
| Aceite só com sessão aberta pelo link do convite (`sessaoDeLinkRecente`) | `aceitarConvite` | 1 |
| Aceite só para conta de convite ou seed (`contaDeConvite`) | `aceitarConvite` | 1 |
| Aceite gravado antes da senha | `aceitarConvite` | 1 |
| `invite` recente no `amr` do link | `confirmarAcesso` (`linkRecente`) | 2 |
| Destino do link pelo estado da conta | `destinoDoLink` | 2 |
| Quem já tem fator verificado não cadastra outro | `prepararCadastro` | 2 |
| Lista de fatores que falha fecha o cadastro | `prepararCadastro` | 2 |
| Limite de falhas por IP antes do Auth | `entrar` | 1 |
| Limite de códigos do segundo fator | `contarTentativaDeCodigo` | 3 |
| MFA exigido sem fator vai ao cadastro | `/confirmar-segundo-fator` | 1 |
| Link montado com o `hashed_token` para `/confirmar-acesso` | `lib/supabase/admin.ts` | 3 |
| Conta de convite fora da TELA-008 e da TELA-004 (0.18.1, achado 1) | `trocarSenhaNoPrimeiroAcesso`, `redefinirSenha` e as duas páginas | 1 (o teste percorre as quatro portas) |
| Senha do convite só com o aceite e o link no banco (achado 1) | `concluir_definicao_de_senha` (20261218100100) | 6 (Prova 32) |
| Guardas de `ler_meu_convite` e do aceite (PEND-214) | 20261218100200 | 5 (Prova 31) |
| Reserva atômica do limite (achado 2) | `privado.reservar_tentativa_de_limite` | 2 (Prova 33) |
| Bootstrap só pela origem `seed` (0.18.2, PEND-224) | `concluir_definicao_de_senha` (20261218100500) | 1 (Prova 34) |
| Aceite só com o link recente (PEND-225) | `registrar_aceite_da_politica` (20261218100600) | 3 (Prova 35) |
| Trilha do cadastro só com fator novo (PEND-218) | `registrar_segundo_fator_cadastrado` (20261218100700) | 3 (Prova 36) |
| Trilha do teto só com a chave do dia cheia (PEND-226) | `registrar_teto_do_segundo_fator` (20261218100800) | 1 (Prova 37) |
| Desbloqueio só pelo administrador em aal2 (PEND-226) | `desbloquear_segundo_fator_usuario` (20261218100800) | 3 (Prova 38) |
| A tentativa barrada não conta no teto do dia (PEND-226) | `contarTentativaDeCodigo` | 1 |
| Nenhuma variante `sm:` (a quebra não existe no tema; PEND-227) | `tests/unit/telas-tema.test.ts` | 1 |

No banco, a mesma sabotagem, feita à mão uma vez na migração `20261218100000` e desfeita: sem a troca pendente e a origem em `public.ler_meu_convite`, falham exatamente CNV02a e CNV02b; sem as duas em `public.registrar_aceite_da_politica`, falham exatamente CNV05a, CNV05b e CNV05e. Na 0.18.1 a prova ficou permanente (Prova 31, sobre a cópia vigente da 20261218100200), com as Provas 32 e 33; são trinta e três. As funções recriadas na 0.18.1 não são removidas por prova anterior; `privado.avisar_seguranca_da_conta` não foi recriada (as Provas 25 e 30 removem a migração dela), e as ENT03 só rodam quando ela existe. O CAT17b0 faz o CAT17b falhar se o RITM da outra pessoa não existir. Na 0.18.2, a 20261218100500 recria `concluir_definicao_de_senha` (a Prova 32 passa a remover também ela) e a 20261218100600 recria `registrar_aceite_da_politica` com as guardas na mesma forma (a Prova 31 as tira também dela); as Provas 34 a 38 tiram só a correção nova; são trinta e oito. As CNV04 e CNV05 passam a chamar o aceite com o link recente, para só a guarda sob teste recusar.

## 14. Questões em aberto

1. O recorte do seed (PEND-210) serve, sabendo que sem ele a TELA-006 não é alcançada numa instalação nova?
2. Aceitar as divergências 1 a 8 (P-260 a P-263)? A ADR 0044 e a emenda dela já estão registradas (divergência 1).
3. Os limites de 100 falhas por IP em 15 minutos (0.18.1), 10 códigos por pessoa em 15 minutos e 50 por dia servem?
4. O aceite da política na auditoria basta para a LGPD, ou a política precisa de versão gravada (PEND-213 proposta)?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Seed fora** (PEND-210 proposta): a TELA-006 funciona para a conta de origem `seed` com a troca pendente, mas o `scripts/seed.ts` ainda não cria o convite do primeiro administrador; numa instalação nova a tela não é alcançada sem esse passo.
2. **Códigos de recuperação do segundo fator fora** (PEND-211 proposta): o quadro da TELA-007 não os pede, e no auth-js 2.120.0 a API `mfa.recoveryCodes` é `@experimental` e só funciona com `auth.experimental.recoveryCodes: true` (a verificar num projeto).
3. **Link da política fora do rótulo da caixa**: "Ler a política de privacidade" abre em outra aba ao lado da caixa, para que o clique no link não marque a caixa e o rótulo continue curto para o leitor de tela.
4. **QR como `<img>` com URL `data:`** (o `qr_code` do `mfa.enroll` já vem como SVG em `data:image/svg+xml`): a CSP permite `data:` em `img-src`, e nenhum SVG entra no DOM. O SVG vem do Auth; o `<img>` não executa script de SVG.
5. **Limite por IP** (redação da 0.18.1): a reserva é feita antes do Auth e falha fechada; a devolução que falha só vai ao log (`autenticacao.reserva_nao_devolvida`; a tentativa fica contada, o lado seguro). Sem cabeçalho de IP, o limite por IP não se aplica e o caso vai ao log; que a Vercel sempre grave o cabeçalho está a verificar (mesma ressalva da seção 5 de `docs/09-seguranca/controles-e-lgpd.md`).
6. **Falha ao remover fator não verificado antigo não impede o cadastro novo**: só vai ao log (`autenticacao.fator_nao_removido`); o fator usado na conclusão é sempre o mais novo não verificado, escolhido no servidor.
7. **Aceite registrado antes da senha** (RF-G07): se a senha falhar depois, o aceite fica na auditoria sem a senha; o aceite seguinte não grava outra linha (idempotente). O contrário deixaria a conta sem a troca pendente e sem aceite.
8. **Quadros** (corrigido na 0.18.1): a página de convite inválido segue os quadros 33:862 (1280) e 33:886 (360), que existem; só a de cadastro indisponível usa o `EstadoVazio` das telas de entrada sem quadro próprio no Figma (como o 403 da 0018, PEND-205).

## Correções da revisão (0.18.1)

Revisão: `docs/11-design/revisao-telas-0019.md`. Uma linha por achado; o detalhe está nas seções acima.

| Achado | Correção |
| --- | --- |
| 1 (alta) TELA-008 grava a senha do convite sem o aceite nem o link | `senhaSoPeloConvite` manda a conta de convite ou seed pendente de `/trocar-senha`, `/redefinir-senha` e das duas ações a `/aceitar-convite`; o banco recusa a senha dela sem aceite, sem o motivo `convite` e sem `invite` ou `recovery` recente no `amr` (20261218100100, Prova 32). O primeiro administrador não conclui o bootstrap por outra porta |
| 2 (média) contagem do limite com corrida entre conexões | `privado.reservar_tentativa_de_limite` com a trava da chave; `permitir` e `reservar` usam a função; o login reserva antes do Auth (20261218100300, ENT02, Prova 33) |
| 3 (média) 30 falhas por IP bloqueiam escritórios; IPv6 por endereço; balde `desconhecido` | 100 falhas, IPv6 por /64 (`chaveDoIp`), sem IP o limite do IP não se aplica e vai ao log; a forja do cabeçalho fora da Vercel está documentada em `lib/seguranca/ip.ts` |
| 4 (baixa) o GET do cadastro cadastrava e removia fator | GET só lê; "Começar" por POST (`comecarCadastroDoSegundoFator`) |
| 5 (baixa) cadastro do fator sem trilha nem aviso | `public.registrar_segundo_fator_cadastrado` (20261218100400, ENT03) |
| 6 (baixa) sem teto diário de códigos | `segundo_fator_dia`, 50 em 24 horas |
| 7 (baixa) fidelidade da TELA-007 e da TELA-006 | chave em grupos de quatro, "000 000", a ajuda, a nota sem caixa; divergências 9 a 11 |
| 8 (baixa) `p_ip` de quem chama gravado no aceite | ignorado; IP nulo (20261218100200); a versão da política continua na PEND-213 |
| 9 (baixa) `primeiro_administrador` para todo administrador convidado | só a origem `seed` (20261218100200, CNV03c) |
| 10 (baixa) ADR 0044, desvio 8, barreiras | divergência 1, desvio 8 e a tabela da seção 13 corrigidos; emenda da ADR registrada pelo controle em `836b36e` (o resto na 0.18.2, PEND-228) |

### Premissas e pendências propostas (0.18.1)

Só propostas; o registro em `docs/00-controle` fica com o controle do projeto.

| Número | Proposta |
| --- | --- |
| P-264 | 100 falhas de login por IP em 15 minutos; o IPv6 conta pelo /64; sem IP conhecido, o limite do IP não se aplica (fica o por e-mail) e o caso vai ao log |
| P-265 | A vaga do IP é reservada antes do Auth e devolvida na senha certa e quando o limite do e-mail barra; a barrada pelo IP não grava; a devolução que falha deixa a tentativa contada |
| P-266 | Teto de 50 códigos do segundo fator por pessoa em 24 horas, que o acerto não zera |
| P-267 | No banco, a senha da conta de convite ou seed exige `invite` ou `recovery` no `amr` há até 960 s (os 15 minutos do app mais 60 s de relógio) e até 60 s à frente |
| P-268 | TELA-006 com a caixa e o link da política (divergência 9) |
| P-269 | QR claro também no tema escuro (divergência 10) |
| P-270 | Cadastro do fator com "Começar" (divergência 11) |
| P-271 | O aceite da política grava IP nulo; o `p_ip` de quem chama fica só por R10 |
| P-272 | `primeiro_administrador` só para a origem `seed` |
| P-273 | A trilha do cadastro do fator: uma por `session_id`, só em aal2 com `totp` (ou `mfa/totp`) no `amr` há até 300 s; a falha do registro não desfaz o cadastro |
| P-274 | A reserva espera a trava da chave por até 2 s e só roda em READ COMMITTED; fora disso, falha fechada |
| PEND-215 | Conferir num projeto que o Auth mantém o `amr` (método e horário) depois da renovação do token: o banco o lê para concluir a senha do convite e para a trilha do fator |
| PEND-216 | Conferir num projeto que o papel da `POSTGRES_URL` executa `privado.reservar_tentativa_de_limite` (dono das migrações); sem isso, o login falha fechado |
| PEND-217 | O e-mail do aviso `conta.seguranca` (modelo `aviso_conta_email`) fala de papéis; o cadastro do fator precisa de texto próprio |
| PEND-218 | Ler `auth.mfa_factors` para conferir que o `totp` recente é de um fator novo, não de uma confirmação comum |
| PEND-219 | `concluir_definicao_de_senha` e `registrar_evento_de_acesso` ainda gravam o `p_ip` de quem chama |
| PEND-220 | `recuperar_ip`, `tique_ip` e `saude_ip` ainda usam o balde comum `desconhecido` sem IP |
| PEND-221 | Conferir na Vercel que `x-vercel-forwarded-for` nunca vem do cliente; fora da Vercel os três cabeçalhos são forjáveis (documentado em `lib/seguranca/ip.ts`) |
| PEND-222 | O limite de falhas por IP da API e do webhook (`integracao_falha_ip`) ainda lê e depois conta, sem /64 |
| PEND-223 | A senha da conta de convite ainda pode ser gravada no Auth direto (`updateUser` com o token da sessão do link); o banco só recusa concluir, e a conta continua presa ao aceite no app |

## Correções da reconferência (0.18.2)

Reconferência: seção 5 de `docs/11-design/revisao-telas-0019.md`. A PEND-229 (o bloqueio do escritório por IP e a troca de /64 por quem tem um /48) é decisão do Product Owner e não muda aqui.

| Pendência | Correção |
| --- | --- |
| PEND-218 (achado 5) | `registrar_segundo_fator_cadastrado` só grava com fator TOTP verificado da própria pessoa criado na última hora em `auth.mfa_factors`, uma linha por fator (20261218100700, ENT03e a ENT03g, Prova 36); o stub da tabela em `qa/banco/stubs.sql` |
| PEND-224 (achado 9) | `concluir_definicao_de_senha` conclui o bootstrap só para a origem `seed` (20261218100500, CNV08, Prova 34); o AUT21 usa a conta do provisionamento |
| PEND-225 (N1) | `registrar_aceite_da_politica` exige `invite` ou `recovery` no `amr` dos últimos 16 minutos, antes da linha já gravada (20261218100600, CNV09, Prova 35); o falso do e2e confere o mesmo |
| PEND-226 (N2 e achado 6) | A tentativa barrada não conta no teto do dia (`reservar` na chave do dia, depois da janela curta); o estouro grava a trilha e avisa a pessoa (`registrar_teto_do_segundo_fator`); o administrador em aal2 desbloqueia (`desbloquear_segundo_fator_usuario`, ação `desbloquearSegundoFatorUsuario`, sem tela); RB-15 (20261218100800, ENT04 e ENT05, Provas 37 e 38) |
| PEND-227 (N3 a N5) | "Copiar chave" ao lado da chave a partir de `md` e o teste que recusa qualquer `sm:`; o código digitado fica no campo depois do erro, com o foco; o e-mail travado com fundo rebaixado, borda padrão e texto e rótulo apagados (`.controle:disabled`, tokens do quadro 33:792) |
| PEND-228 (achado 10) | divergência 1, seções 12 e 14 e `AGENTS.md` com a ADR 0044 e a emenda registradas e o portão `invite` ou `recovery` |

### Premissas e pendências propostas (0.18.2)

Só propostas; o registro em `docs/00-controle` fica com o controle do projeto.

| Número | Proposta |
| --- | --- |
| P-275 | A trilha do cadastro do fator exige, além da aal2 com `totp` recente, um fator TOTP verificado da pessoa criado na última hora (do "Começar" ao código certo), e grava uma linha por fator |
| P-276 | A tentativa barrada (pela janela curta ou pelo teto) não conta no teto do dia: só a que chega a conferir o código; insistir depois do teto não prolonga o bloqueio |
| P-277 | O estouro do teto grava `segundo_fator_bloqueado` e avisa só a pessoa (`conta.seguranca`, com a janela de e-mail da 0.17.1), uma vez a cada 24 horas ou até o desbloqueio; o banco confere a chave cheia, nada vem de quem chama |
| P-278 | O desbloqueio do segundo fator é do administrador em aal2, nunca da própria conta; apaga as duas chaves (`segundo_fator` e `segundo_fator_dia`) e grava a trilha; sem aviso à pessoa |
| P-279 | O aceite da política usa a mesma janela da senha do convite (P-267), e o bootstrap da instalação só conclui pela conta de origem `seed` (como a leitura, P-272) |
| PEND-230 | Conferir num projeto `auth.mfa_factors`: o nome `user_id`, os enums de `factor_type` e `status`, o `created_at` gravado no `enroll` e a leitura pelo dono das migrações (sem ela, a trilha do cadastro falha fechada e só vai ao log) |
| PEND-231 | Tela da administração de pessoas com "Desbloquear o segundo fator" (hoje só a Server Action e o RB-15), quando houver design |
| PEND-232 | Aviso à administração no estouro do teto do dia (hoje só a pessoa é avisada; a trilha fica para a consulta) |
| PEND-233 | O aviso do bloqueio e o do cadastro usam o modelo `aviso_conta_email`, que fala de papéis (mesma causa da PEND-217): texto próprio para os avisos do segundo fator |
| PEND-234 | Quem leva mais de uma hora entre o "Começar" e o código certo cadastra o fator sem a trilha (só o log `autenticacao.cadastro_do_fator_nao_registrado`): conferir num projeto se o Auth limpa o fator não verificado antes disso e, se não, passar o id do fator escolhido no servidor |

## Emenda da triagem do segundo fator (PEND-151, PEND-217, PEND-232 a PEND-234)

Triagem das pendências que esta spec propôs, contra o estado do banco depois da 0.20.3. Só a PEND-232 muda comportamento; a PEND-151 só pedia prova; a PEND-217 e a PEND-233 estavam resolvidas pela 0.20.3; a PEND-234 está coberta por outra trilha, com resíduo.

| Pendência | Situação | Evidência ou correção |
| --- | --- | --- |
| PEND-151 (N7 da reconferência) | Corrigida (só prova) | Prova 85: troca `  if p_usuario = v_uid then` por um `if` falso nas quatro cópias de `public.desbloquear_segundo_fator_usuario` (20261218100800, 20261219100500, 20261220100400 e 20261222100400) e falha só a ENT05d |
| PEND-217 | Já resolvida pela 0.20.3 (PEND-296) | O aviso do cadastro sai por `privado.avisar_seguranca_por_tipo(afetado, 'segundo_fator_cadastrado')` (20261222100100), com título "Verificação em duas etapas ativada" e texto fixo no `case` de 20261222100000, sem ler `modelos_mensagem`; AVS01c prova o texto com o modelo `aviso_conta_email` neutralizado, e a Prova 64 (as funções antigas de volta) o derruba |
| PEND-233 | Já resolvida pela 0.20.3 (PEND-296) | O bloqueio sai pelo tipo `segundo_fator_bloqueado` (20261222100200) e o cadastro pelo `segundo_fator_cadastrado`, os dois com texto próprio que não fala de papéis; AVS01a e AVS01c com o modelo neutralizado, ENT06b (o desbloqueio sem "papéis"), Prova 64 |
| PEND-232 | Corrigida por esta emenda | RF-G12 e CT-G12, abaixo |
| PEND-234 | Coberta pela 0.20.0 por outra trilha (spec 0021, RF-D25), com resíduo; fechar é decisão do controle | O gatilho `trg_mfa_factors_registrar_mudanca` (cópia vigente da função em 20261221100000) grava, a cada mudança de `status` de um fator (a verificação do cadastro, qualquer que seja o tempo desde o "Começar"), a trilha `segundo_fator_conjunto_mudou` como sistema e move o relógio do conjunto; a etapa `fatores` do tique avisa a pessoa por e-mail e no app ("Verificação em duas etapas alterada"). Provas: TAD14b (o update de status move o relógio), TAD14f (uma trilha por mudança), TAD14d (o aviso do tique), Provas 56 e 61. A linha própria `segundo_fator_cadastrado` (com a sessão e o fator) continua exigindo o fator criado na última hora (P-275): não foi estendida, porque o banco não tem um fato por fator que diga "verificado agora" sem confiar em quem chama (o id do fator vindo da sessão reabriria a PEND-218). Resíduo: a trilha do gatilho é do sistema, sem a sessão nem o fator; os dois pedidos da pendência (conferir num projeto se o Auth limpa o fator não verificado antes de uma hora, e a linha `segundo_fator_cadastrado` para o cadastro demorado) continuam abertos, e a criação do gatilho em `auth.mfa_factors` e a leitura pelo dono das migrações num projeto continuam a verificar (CT-D13 da spec 0021, PEND-230) |

### PEND-232: aviso à administração no estouro do teto do dia

- **RF-G12** Quando `public.registrar_teto_do_segundo_fator` grava o bloqueio (`segundo_fator_bloqueado`, uma vez a cada 24 horas ou até o desbloqueio, P-277), avisa também cada administrador ativo, menos a própria pessoa bloqueada, pelo tipo novo `segundo_fator_bloqueado_na_administracao` de `privado.avisar_seguranca_por_tipo`: título "Verificação em duas etapas bloqueada numa conta", texto fixo com a conta pelo e-mail do perfil (nunca pelo nome) e o caminho do RB-15 (confirmar com a pessoa por outro canal; se não foi ela, encerrar as sessões e pedir a troca da senha antes do desbloqueio); aviso no app sempre; e-mail `conta.seguranca` (isento do limite por hora) com a janela de 10 minutos por administrador, pessoa e tipo em `privado.janelas_de_aviso`, a mesma regra dos outros tipos (um aviso da administração não segura o da pessoa, nem o contrário). O administrador bloqueado recebe só o aviso da pessoa.
- Migrações: `20261223200000` (cópia inteira de `privado.avisar_seguranca_por_tipo` com o tipo novo; as linhas da janela e da vez com a mesma forma) e `20261223200100` (cópia inteira de `public.registrar_teto_do_segundo_fator` que chama os dois tipos). R10: mesmas assinaturas e mesma resposta; os tipos antigos têm o mesmo texto e os mesmos destinatários.
- Provas: a 86 tira a chamada nova e falham exatamente AVS07a a AVS07c; as Provas 65, 66 e 70 passam a trocar as linhas da janela nas duas cópias de `avisar_seguranca_por_tipo` (a 66 espera também AVS07a e AVS07b); a 37 troca a conferência da chave cheia também na cópia nova do teto; a 64 remove também a cópia nova do teto (espera também as AVS07). `tests/unit/segundo-fator-teto.test.ts` confere a cópia nova contra `LIMITES`.

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-G12 | O bloqueio avisa cada administrador por e-mail e no app, com texto fixo e a conta pelo e-mail, e nunca a própria pessoa como administração (AVS07a); o segundo bloqueio em 10 minutos avisa no app e suprime o e-mail na janela (AVS07b); o administrador bloqueado recebe só o aviso da pessoa, e os outros, o da administração (AVS07c); Prova 86 | Ensaio do banco | `qa/banco/avisos.sql`, `qa/banco/provar-regressao.sh` |
| CT-G13 | A recusa do desbloqueio da própria conta tem prova de regressão (Prova 85, ENT05d) | Ensaio do banco | `qa/banco/entrada.sql`, `qa/banco/provar-regressao.sh` |
| CT-G14 | A cópia vigente do teto (20261223200100) tem o prefixo, o 50 e as 24 horas de `LIMITES` | Unitário | `tests/unit/segundo-fator-teto.test.ts` |

Premissa proposta (o registro fica com o controle): **P-277 revista**: o estouro do teto grava `segundo_fator_bloqueado` e avisa a pessoa e, pelo tipo próprio, cada administrador ativo menos ela (`conta.seguranca`, texto fixo, janela de 10 minutos por destinatário, pessoa e tipo), uma vez a cada 24 horas ou até o desbloqueio; o banco confere a chave cheia, nada vem de quem chama. A PEND-232 fica resolvida; a PEND-151, a PEND-217 e a PEND-233 também, pelas evidências acima; a PEND-234 fica coberta com resíduo, e fechá-la ou reescrevê-la é decisão do controle.
