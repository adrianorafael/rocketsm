# Spec: Telas de entrada e segunda leva do portal

| | |
| --- | --- |
| **Spec** | `0018-telas-de-entrada-e-segunda-leva-do-portal` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 (desenvolvedor de front-end) |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.17.0 (correções da revisão: 0.17.2) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions, Route Handlers), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Segunda spec de telas, no modelo da 0015 (`specs/0015-telas-do-portal.md`) e do parecer dela (`docs/11-design/revisao-telas-0015.md`). Prioridade, na ordem pedida:

1. **Fechar o laço da PEND-147.** Sem sessão, o portal manda para `/entrar`, que não tem tela: quem tem a sessão vencida e abre um link antigo fica preso no 404 (a revisão pôs a PEND-147 como bloqueio do go-live). Esta spec leva ao código as telas de entrada que o servidor da spec 0003 já sustenta: entrar com e-mail e senha (TELA-001), o segundo fator (TELA-002), recuperar acesso (TELA-003), criar a senha nova pelo link (TELA-004, com a rota que troca o link por sessão) e a troca obrigatória do primeiro acesso (TELA-008). Depois de entrar, a pessoa volta ao endereço de origem (RF-004).
2. **Correções da reconferência da 0015**: PEND-167 (campo obrigatório que o portal não desenha), PEND-168 (texto provisório da política) e PEND-169 (estabilidade do e2e e o texto de "Nenhum portal disponível para você").
3. **TELA-018** (detalhe da requisição), no lugar da página provisória, no que as leituras de hoje sustentam (seção 3 e desvios).

Princípio, o mesmo da 0015: **a tela é casca, a regra está no servidor**. As telas de entrada chamam as Server Actions de `app/_acoes/autenticacao.ts` (spec 0003) sem repetir regra; a identidade vem de `getClaims()` (`lerIdentidade`), nunca de `getSession()` (CTRL-024, CT-033).

## 2. O que já existe e não se repete

- Server Actions `entrar`, `recuperarAcesso`, `redefinirSenha`, `trocarSenhaNoPrimeiroAcesso` e `verificarSegundoFator`, com o limite de taxa no Postgres, a mensagem única de credencial (CTRL-026), a resposta neutra da recuperação e a auditoria (spec 0003, RF-A05 a RF-A12).
- `decidirAcesso` (ordem: sessão, conta ativa, senha pendente, segundo fator, papel) e `exigirSessao` (`lib/sessao.ts`).
- A fundação visual, o e2e com o Supabase falso e a CSP com nonce da spec 0015.
- As ações do solicitante sobre o pedido (spec 0007): `cancelarItem`, `cancelarRequisicao`, `pedirCancelamento` e `informarNaoAtendido`.

## 3. Fora de escopo (recortado, com pendência proposta)

- **TELA-005 e TELA-006 (aceitar convite, primeiro administrador).** O quadro pede o nome de quem convidou, o nome da empresa e o aceite da política, que nenhuma leitura sem senha definida traz, e o servidor não grava o aceite. A rota `aceitar-convite` continua em `ROTAS_SEM_TELA`: quem chega por convite ou pelo seed fica sem tela (PEND-190, bloqueia go-live como a PEND-147).
- **TELA-007 (configurar segundo fator).** O servidor não tem o cadastro do fator (`mfa.enroll`, spec 0003, rastreabilidade de RF-347). Quem tem MFA exigido e nenhum fator cai em `configurar-segundo-fator`, sem tela (PEND-191).
- **Entrar com Google, Microsoft e SSO corporativo** (RF-346): sem fluxo no servidor; os botões não aparecem, como o quadro manda quando o SSO está desligado.
- **TELA-038, TELA-022, TELA-042, cabeçalho completo (busca, Conhecimento, sino, menu de perfil com tema e "Sair"), visitante (TELA-011), busca (TELA-012), editar e duplicar linha do carrinho**: ficam com a PEND-129 (seção 14).
- **Seletor de pessoa e de grupo (PEND-167, primeira forma)**: `public.buscar_pessoas` não existe (PEND-120) e não há leitura de grupos para o solicitante; anexo espera o antivírus. Fica a segunda forma da revisão (seção 6.2, item 1): o aviso no topo do item no lugar de "Adicionar ao carrinho".

## 4. Requisitos funcionais

### Entrada (TELA-001 a TELA-004, TELA-008)

- **RF-E01** Moldura das telas de entrada (`app/(acesso)/layout.tsx`, com as peças comuns em `components/acesso/`): em 1280, painel da marca à esquerda (480 px) com o logotipo e o link "Política de privacidade", formulário à direita; abaixo de 768 px, a marca vira uma faixa no topo e o link da política vai para o fim (quadros 33:120 e 33:164). Sem a moldura do portal e sem sessão exigida.
- **RF-E02** TELA-001 `/entrar`: título "Entrar", apoio "Use o e-mail e a senha da empresa.", campos E-mail e Senha, botão "Entrar", link "Esqueci minha senha". Erro numa faixa única acima do formulário, anunciada como alerta, que não diz qual campo está errado e fecha pelo X ("Fechar o aviso"); o e-mail fica, a senha é apagada (o placeholder vira "Digite a senha de novo", quadro 33:274). Foco inicial no E-mail; depois do erro, na faixa. A página não redireciona quem já tem sessão (desvio 1).
- **RF-E03** TELA-002 `/confirmar-segundo-fator`: título "Confirme que é você", apoio "Digite o código de 6 dígitos que aparece no seu aplicativo autenticador.", campo "Código de verificação" (`inputmode=numeric`, `autocomplete=one-time-code`), botão "Confirmar", o texto "Perdeu o acesso ao aplicativo? Fale com o administrador." (P-041) e o link "Voltar para o login", que encerra a sessão pela ação `sair` (SD-054, nunca GET). Erro no próprio campo, ligado por `aria-describedby`. Foco inicial no código. Exige sessão em aal1 (`aceitaAal1`); sem MFA exigido ou já em aal2, vai ao destino.
- **RF-E04** TELA-003 `/recuperar-acesso`: título "Recuperar acesso", apoio "Informe o seu e-mail. Se ele estiver cadastrado, enviaremos um link para criar uma nova senha.", campo E-mail, botão "Enviar link", link "Voltar para o login". Depois do envio, sempre o estado "link enviado" (quadro 33:560): título "Confira o seu e-mail", "Se <e-mail> estiver cadastrado, o link para criar uma nova senha chega em alguns minutos.", a faixa informativa "Não chegou? Confira a caixa de spam ou peça um novo link daqui a 2 minutos." e o botão "Voltar para o login"; o foco vai para o título. Erro de formato no campo.
- **RF-E05** TELA-004 `/redefinir-senha` e TELA-008 `/trocar-senha`: título "Criar nova senha" (004) ou "Crie a sua senha" (008, primeiro acesso), campos "Nova senha" e "Repetir a nova senha" com os placeholders dos quadros ("Digite a nova senha" e "Digite a senha de novo" na 004, "Digite a nova senha" e "Digite de novo" na 008) e a regra visível antes de digitar e embaixo do erro ("Mínimo de 12 caracteres.", ligada ao campo junto com o erro), sem `maxLength` (a senha acima de 72 bytes UTF-8 recebe a mensagem do servidor no campo), erros no campo, o aviso "Ao salvar, as outras sessões abertas com a sua conta são encerradas." (004) ou "Você só chega às outras páginas depois de salvar a nova senha." e o link "Sair" (008). A TELA-004 exige a sessão do link (`recovery` no `amr`, usado há até 15 minutos; outra sessão recebe o 403 de `app/forbidden.tsx`, em português, com "Pedir um novo link" e "Ir para o início", como a ação); a TELA-008 exige a troca pendente (sem ela, vai ao destino).
- **RF-E06** Volta ao endereço de origem (RF-004). O proxy grava o caminho pedido no cabeçalho da requisição; quando `exigirSessao` redireciona para `entrar`, `confirmar-segundo-fator`, `configurar-segundo-fator`, `trocar-senha` ou `aceitar-convite`, leva o caminho em `?voltar=`. As telas repassam o valor às ações, e as ações redirecionam para ele depois do sucesso. O valor só é aceito se for caminho interno (começa com uma barra só, sem barra invertida, sem controle, até 2.000 caracteres, sem apontar para as próprias telas de entrada), conferido pela função pura `destinoDeVolta`; qualquer outro vira `/`. A conferência vale para a ENTRADA e para a SAÍDA resolvida pelo `URL` (ponto fixo: `destinoDeVolta(destinoDeVolta(x))` é igual a `destinoDeVolta(x)`), recusa a barra codificada (`%2F`, `%5C`) no caminho e compara as telas de entrada sem a barra final (`/entrar/`). Toda página e ação redireciona por `destinoOuInicio`.
- **RF-E07** Destino padrão depois de entrar, do segundo fator e das trocas de senha: `/` (que leva ao portal), no lugar de `/feed`, que não tem tela. O primeiro administrador continua indo a `/administracao` (RN-548).
- **RF-E08** Página `/confirmar-acesso`: o GET do link do e-mail só desenha "Criar nova senha", o apoio "Para proteger a sua conta, o link só é usado quando você continua.", o botão "Continuar" e "Voltar para o login", sem chamar o Auth (link malformado vai direto ao aviso). Com uma sessão já aberta no navegador, a faixa "Este navegador já está conectado a uma conta. Ao continuar, essa sessão é trocada pela do link.". O "Continuar" é um POST (Server Action `confirmarAcesso`, com a conferência de Origin do Next) que troca o link por sessão no servidor, por `exchangeCodeForSession(code)` (link padrão do Auth, fluxo PKCE do `@supabase/ssr`, só com o `redirectType` `recovery`) ou `verifyOtp({ token_hash, type: 'recovery' })` (modelo de e-mail com o `token_hash`), confere o `recovery` recente no `amr` assinado da sessão nova (senão a encerra com `signOut` local) e redireciona para `/redefinir-senha`. Link inválido, vencido ou de outro tipo vai para `/recuperar-acesso?link=invalido`, que mostra a faixa "O link para criar a senha não vale mais. Peça um novo abaixo.". A recuperação passa a pedir o link com destino `/confirmar-acesso`.

### Correções da 0015

- **RF-E09** PEND-167: item com campo obrigatório que o portal não desenha (usuário, grupo, anexo, sem condição) mostra no topo a faixa de alerta "Este serviço ainda não pode ser pedido pelo portal, porque precisa de uma informação que o portal não coleta. Fale com a equipe de atendimento." e não mostra o formulário nem "Adicionar ao carrinho". Campo opcional continua com o aviso no campo. Campo não desenhável que só fica visível ou obrigatório por condição deixa o formulário aparecer; o envio é barrado no navegador com a mesma mensagem, em faixa de alerta com o foco, antes de chamar o servidor (funções puras `itemBloqueadoPeloPortal` e `camposNaoColetadosAgora`).
- **RF-E10** PEND-168: a política de privacidade provisória acrescenta, com o texto da revisão: "Também guarda registros técnicos de acesso, como data, hora e endereço de rede, para a segurança do serviço, e um cookie que mantém você conectado."
- **RF-E11** PEND-169: o e2e espera o `<title>` da página antes do axe; o apoio de "Nenhum portal disponível para você" passa a "Quando um portal for liberado para você, ele abre aqui.".

### Detalhe do pedido (TELA-018)

- **RF-E12** `/portais/[portal]/minhas-solicitacoes/[numero]` com número de REQ: título "Pedido <número>" com o estado em etiqueta e os itens (RITM) em cartões com número, serviço, estado e "Para: <nome> (você)" ou "Para: Outra pessoa"; caixa "Resumo do pedido" com "Pedido por", "Enviado em" (horário de Brasília) e "Itens" ("2 itens: 1 aguardando aprovação, 1 em atendimento."), à direita em 1280 e no fim em 360 (quadro 44:4808). REQ fora do alcance ou inexistente dá a página de não encontrado. Número que não começa por REQ (INC, RITM) continua com o aviso provisório da 0015, sem consulta. "Acompanhar o pedido" da confirmação aponta para o pedido (PEND-165).

## 5. Requisitos não funcionais

- Os mesmos da 0015: CSP com nonce que bloqueia, sem `style`, sem `next/image` nem `next/font`, 360 px sem rolagem lateral, alvos de 44 px, `prefers-reduced-motion`.
- Formulários com `onSubmit` e `startTransition` (o React 19 limpa o `<form action>`): o e-mail fica depois do erro.
- Foco: nas telas de entrada, o foco inicial vai ao primeiro campo (quadros, "Foco inicial no campo E-mail") e não ao `h1`; no portal, continua no `h1` na troca de rota.

## 6. Modelo de dados

Nenhuma migração. Leituras novas sob a RLS da sessão, só para a TELA-018:

| Leitura | Tabela e colunas | Política |
| --- | --- | --- |
| Pedido | `tarefas (id, numero, tipo, estado, titulo, criado_em, pai_id, solicitante_id)` com `numero`, `tipo = 'requisicao'` e `portal_id` da moldura; o caso de uso exige que a pessoa seja a solicitante ou a beneficiária de algum item (a RLS deixa atendente, gestor, administrador e auditor lerem mais) | `tarefas_select` (atalho 3); CAT17 do ensaio: solicitante comum não lê a REQ de outro pelo número |
| Lista (TELA-017) | a REQ só no portal em que foi pedida (`portal_id`) | P-246 proposta |
| Itens do pedido | `tarefas (id, numero, estado, titulo)` com `pai_id` e `tipo = 'item_requisicao'`; `itens_requisicao (id, beneficiario_id)` com `id in (...)` | `tarefas_select`, `itens_requisicao_select` (`privado.pode_ver_tarefa(id)`; que o solicitante da REQ vê o RITM de outro beneficiário fica a verificar no ensaio) |

## 7. Telas e rotas

| Tela | Rota (nome em `lib/rotas.ts`) | Arquivo |
| --- | --- | --- |
| TELA-001 | `entrar` `/entrar` | `app/(acesso)/entrar/page.tsx` |
| TELA-002 | `confirmar-segundo-fator` | `app/(acesso)/confirmar-segundo-fator/page.tsx` |
| TELA-003 | `recuperar-acesso` | `app/(acesso)/recuperar-acesso/page.tsx` |
| TELA-004 | `redefinir-senha` | `app/(acesso)/redefinir-senha/page.tsx` |
| TELA-008 | `trocar-senha` | `app/(acesso)/trocar-senha/page.tsx` |
| (link do e-mail) | `confirmar-acesso` `/confirmar-acesso` | `app/(acesso)/confirmar-acesso/page.tsx` e a ação `confirmarAcesso` |
| (403) | qualquer rota com `forbidden()` | `app/forbidden.tsx` |
| TELA-018 | `portal.solicitacao` | `app/(publico)/portais/[portal]/(solicitante)/minhas-solicitacoes/[numero]/page.tsx` |

`aceitar-convite`, `configurar-segundo-fator`, `feed` e `administracao` continuam em `ROTAS_SEM_TELA`.

## 8. Regras de negócio e divergências

1. **Destino depois de entrar é `/`, não `/feed`** (RN-508, D-011): o feed não tem tela. Proposta P-240.
2. **`?voltar=` na URL.** R15 diz que navegação não vai por query string; o endereço de volta não é navegação, é o retorno do RF-004, e só aceita caminho interno (RF-E06). Proposta P-241.
3. **Mensagens do quadro.** "E-mail ou senha inválidos." vira o texto do quadro 33:274, "E-mail ou senha não conferem. Confira os dois campos ou redefina a senha."; "Código inválido. Confira o aplicativo autenticador e tente de novo." vira o do quadro 33:431, "Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.". A mensagem continua única e não revela qual campo (CTRL-026). Proposta P-242.
4. **Painel da marca sem o nome do portal e da empresa.** O quadro mostra "Central de TI da Aurora Alimentos" e um apoio que supõe TI; sem sessão não há portal, e `nome_empresa` não está no grant de `anon`. O painel mostra só a marca e a política. Proposta P-243.
5. **Rota de confirmação do link** (spec 0003, seção 2): `/confirmar-acesso` no lugar de `/api/autenticacao/confirmar`, por R15 (rota em português, descrevendo a ação). Aceita os dois formatos de link; o modelo de e-mail do projeto hospedado e as Redirect URLs ficam a verificar (PEND-192). ADR 0043 proposta.
6. **"Voltar para o login" e "Sair" saem da sessão** pela ação `sair` (POST), não por link: o login com a sessão de aal1 ainda viva mandaria de volta para o segundo fator.
7. **Item com campo obrigatório não desenhável** some do formulário (RF-E09) em vez de deixar a pessoa preencher e falhar no envio. Proposta P-244.
8. **TELA-018 sem andamento, conversa, prazo e ações** (desvios).

## 9. Segurança

- Toda tela de entrada é servida sem sessão e lê a identidade só por `getClaims()` (`lerIdentidade`); nenhuma usa `getSession()`.
- `voltar` é dado de fora: allowlist de caminho interno (RF-E06), conferida na página e de novo na ação, na entrada e na saída normalizada (ponto fixo), com teste de ataque (`//evil`, `/\evil`, `https://`, `javascript:`, controle C0 e C1, o próprio `/entrar` e `/entrar/`, e os que só viram outro site depois de normalizados: `/.//evil`, `/a/..//evil`, `/%2e%2e//evil`, `/%2F%2Fevil`, unicode). O e2e sonda o `307 Location` de `/trocar-senha` e `/confirmar-segundo-fator` sem seguir o redirecionamento.
- A confirmação do link só aceita `type=recovery` no `token_hash` e o fluxo de recuperação no `code`; o GET não gasta o link (varredores de e-mail, CSRF de login) e o POST tem a conferência de Origin; a sessão só fica se o `amr` assinado tiver `recovery` recente. Só redireciona para caminhos fixos do mapa; nenhuma mensagem do Auth chega à tela (CTRL-026, CTRL-045).
- A sessão do link vale como login no portal (como o próprio Auth a emite), mas só redefine a senha sem a atual durante 15 minutos depois do link (P-247 proposta).
- Recuperação continua neutra: o estado "link enviado" aparece com qualquer e-mail de formato válido.
- Senha nunca volta para a tela: o campo de senha é apagado depois do erro, e as ações não a devolvem.

## 10. Critérios de aceite

- **Dado** uma pessoa sem sessão, **Quando** abre `/portais/nada`, segue "Ir para o início", **Então** chega a `/entrar` com o formulário (200), não ao 404.
- **Dado** Carla sem sessão em `/portais/ti/carrinho`, **Quando** entra com e-mail e senha certos, **Então** volta a `/portais/ti/carrinho`.
- **Dado** a senha errada, **Quando** Carla clica em "Entrar", **Então** vê a faixa "E-mail ou senha não conferem...", o e-mail continua no campo e a senha está vazia.
- **Dado** Marcos com MFA exigido, **Quando** entra, **Então** vai a "Confirme que é você"; com o código errado vê o erro no campo; com o certo volta ao destino.
- **Dado** qualquer e-mail, **Quando** pede o link, **Então** vê "Confira o seu e-mail" com o foco no título.
- **Dado** o link de recuperação válido, **Quando** abre `/confirmar-acesso`, **Então** chega a "Criar nova senha"; com o link inválido, à recuperação com a faixa.
- **Dado** um item com campo obrigatório de usuário, **Quando** Carla abre o item, **Então** vê o aviso e não vê "Adicionar ao carrinho".
- **Dado** Carla com REQ enviada, **Quando** abre "Acompanhar o pedido", **Então** vê o detalhe com os itens.
- **Dado** qualquer tela nova em 1280 e 360, claro e escuro, **Quando** o axe-core roda, **Então** não há violação; alvos de 44 px; sem rolagem lateral; nenhuma violação de CSP.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-E01 | `destinoDeVolta`: caminhos aceitos, ataques recusados (também os normalizados), idempotência, `destinoOuInicio`; `comVoltar` | Unitário | `tests/unit/rotas.test.ts` |
| CT-E02 | Ações de entrada com `voltar` e destino `/`; mensagens do quadro | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-E03 | `exigirSessao` leva o caminho atual em `?voltar=` | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-E04 | `/confirmar-acesso`: código, `token_hash`, tipo errado, outro fluxo PKCE, `amr` sem `recovery` recente (sessão encerrada), falha; o GET não chama o Auth; prazo do `recovery` na redefinição | Unitário | `tests/unit/autenticacao-acoes.test.ts`, `tests/unit/autorizacao.test.ts` |
| CT-E05 | PEND-167: `itemBloqueadoPeloPortal` e `camposNaoColetadosAgora` | Unitário | `tests/unit/portal-apresentacao.test.ts` |
| CT-E06 | Rotas novas com pasta e `ROTAS_SEM_TELA` coerente | Unitário | `tests/unit/rotas.test.ts` (CT-030) |
| CT-E07 | Leitura e caso de uso do detalhe do pedido pelo portal e pela pessoa; data, para quem e resumo dos itens; lista com a REQ só do portal | Unitário | `tests/unit/portal-dados.test.ts`, `tests/unit/portal-apresentacao.test.ts` |
| CT-E10 | Solicitante comum não lê a REQ de outro pelo número, nem os RITM e beneficiários dela (CAT17a a CAT17d) | Ensaio do banco | `qa/banco/catalogo.sql` |
| CT-E08 | e2e: laço sem sessão, entrar (erro, sucesso com volta), segundo fator (erro, sucesso), recuperar (link enviado, link inválido com o aviso ligado ao campo), confirmar o link (GET sem chamar o Auth, "Continuar", sessão antiga recusada, aviso de sessão aberta), redefinir pelo link (placeholders, regra embaixo do erro, senha acima de 72 bytes), 403 em português, sonda do `307 Location` da volta, troca do primeiro acesso, item bloqueado, detalhe do pedido (outro portal e outra pessoa dão não encontrado); axe, 44 px, rolagem, CSP e foco em cada tela, 1280 e 360, claro e escuro | E2E | `tests/e2e/portal.e2e.mjs` |
| CT-E09 | O mesmo contra o Auth real (cookies, PKCE, `verifyOtp`, `amr` de recuperação) | Integração (QA) | a verificar |

## 12. Impacto na documentação e no release

- Versão 0.17.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `README.md` (telas de entrada), `AGENTS.md` (armadilhas novas), `docs/manutencao.md` (modelo de e-mail e Redirect URLs).
- `docs/00-controle`: a ADR 0043, P-240 a P-244 e PEND-190 a PEND-196 foram registradas pelo orquestrador (commit `6487b59`), por pedido dele, não pela implementação. As correções da revisão (0.17.2) foram registradas depois pelo orquestrador como P-245 a P-251, PEND-197 a PEND-206 e a emenda da ADR 0043; a reconferência delas registrou PEND-207 a PEND-209. A implementação não editou `docs/00-controle` (correção desta seção pela spec 0019, RF-G16).

## 13. Evidências

Em 2026-12-11, no worktree da implementação, depois do merge da ponta da base:

- `npm run lint`, `npm run typecheck`, `npm test` (82 arquivos, 1533 casos, já com a base 0.16.1) e `npm run build` (com o ambiente fictício da CI): limpos. Cobertura do domínio em 100% (linhas, ramos, funções, instruções).
- `npm run test:e2e`: 1171 verificações, 0 falha, três rodadas seguidas sem a falha de `document-title` (PEND-169). Capturas das telas novas nas quatro variantes no relatório.
- Prova de que o e2e falha sem cada correção de acessibilidade (uma compilação por grupo de sabotagens): sem `autoFocus` no E-mail, sem `aria-describedby` no código, sem foco no título do link enviado e sem foco no campo com erro da senha nova, 4 falhas de cada (uma por variante, 21 no total com um `document-title` que motivou a espera nova); sem a largura mínima do link de acesso, 8 falhas ("Sair" com 25 px); sem o aviso da PEND-167, 12 falhas; sem o foco na faixa do erro de credenciais, 4; sem o foco no aviso do envio barrado, 4; sem o empilhamento do cartão do item a 360, 2 falhas.
- `npm run scan`, `npm audit --omit=dev --audit-level=critical` e a busca por travessão: limpos.
- Sem migração: `npm run db:ensaio` não se aplica.

Correções da revisão (0.17.2), em 2026-12-11, sobre a base 0.17.1 (`3ef8d42`):

- `npm run lint`, `npm run typecheck`, `npm test` (82 arquivos, 1542 casos, cobertura a 100%) e `npm run build` (ambiente fictício da CI): limpos.
- `npm run test:e2e`: 1333 verificações, 0 falha, com o axe e nenhuma violação de CSP nas quatro variantes, a sonda do `307 Location` e o 403.
- `npm run db:ensaio`: 2211 verificações, 0 falha (CAT17a a CAT17d novas); `npm run db:ensaio:regressao`: as trinta provas pegam o furo sem a correção. Sem migração.
- Prova de que um teste falha sem cada correção de segurança: tabela "Correções da revisão (0.17.2)".
- `npm run scan`, `npm audit --omit=dev --audit-level=critical` e a busca por travessão: limpos.

## 14. Questões em aberto

1. O recorte serve (entrada sem convite e sem cadastro do fator; TELA-018 só leitura)?
2. Aceitar as divergências 1 a 8 (P-240 a P-244) e a ADR 0043 proposta?
3. As mensagens do quadro podem substituir as da spec 0003 (divergência 3)?
4. Conta inativa que acerta a senha volta ao login sem mensagem (desvio 1): basta como está até a tela de conta bloqueada?
5. "Para: Outra pessoa" sem o nome do beneficiário serve até haver leitura do nome (desvio 5)?
6. A data da TELA-018 pode ficar no horário de Brasília até o fuso da instalação ser legível pelo solicitante (desvio 9)?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **`/entrar` não redireciona quem já tem sessão** (RF-E02). Com sessão de conta sem perfil ativo, `exigirSessao` manda para `/entrar` e a página mandaria de volta ao destino: laço. A pessoa vê o formulário; entrar de novo funciona. Efeito colateral: conta inativa que acerta a senha volta ao formulário sem mensagem. Proposta PEND-193.
2. **Mensagens de senha do domínio mantidas.** O quadro 33:625 mostra "A senha tem 9 caracteres..."; ficam as de `lib/dominio/autenticacao.ts` ("A senha precisa ter pelo menos 12 caracteres.", "As duas senhas precisam ser iguais."), que a ação já devolve por campo.
3. **Recuperar acesso sem placeholder** no E-mail: o rótulo basta, e o placeholder do quadro repetia o rótulo.
4. **Faixa "Não chegou?" pode ser fechada** e não tem o reenvio automático em 2 minutos: o texto pede para pedir de novo, e o limite de taxa da recuperação (spec 0003) é quem decide.
5. **TELA-018 só de leitura**: sem andamento, conversa, prazo, responsável, aprovação e cancelamento (TELA-038), e sem o nome de outra pessoa beneficiária ("Outra pessoa"): `perfis_select` só deixa a pessoa ler o próprio perfil. Propostas PEND-194 e PEND-195.
6. **TELA-018 sem `<title>` próprio**, como as outras telas do portal (só "FeedSM").
7. **e2e com Postgres local**: o limite de taxa do login (`lib/dados/limite.ts`) precisa de `public.eventos_limite`; o e2e sobe um Postgres 16 temporário só com essa tabela. Sem o initdb do sistema, o e2e não roda.
8. **Botão "Sair" e "Voltar para o login" com largura mínima de 44 px**: o e2e acusou "Sair" com 25 px.
9. **Data da TELA-018 no fuso de Brasília fixo** (`dataEHora` em `lib/dominio/portal/apresentacao.ts`): o fuso da instalação (spec 0013) só se lê por `public.ler_parametros`, da administração, e não há leitura dele para o solicitante. Instalação em outro fuso mostra a hora de Brasília. Proposta PEND-196.
10. **`/confirmar-acesso` e as duas páginas de 403 sem quadro no Figma** (correções da revisão, 0.17.2). A página "Continuar" usa o `CabecalhoDeAcesso`, a `Faixa` e o `Botao` das telas de entrada; o 403 usa o `EstadoVazio` do portal fora das telas de entrada e o cabeçalho das telas de entrada dentro delas (`app/(acesso)/forbidden.tsx`, sem segundo `<main>`). Proposta: quadros na próxima rodada de design.
11. **Regra da senha sempre visível e placeholders do quadro** (achado 10): "Mínimo de 12 caracteres." fica abaixo do campo também sem erro, e o erro se soma a ela em `aria-describedby`. O limite de 72 é em bytes UTF-8 (o do bcrypt do Auth), não em caracteres: a mensagem diz que letras com acento contam como dois ou mais (achado 11).

## Correções da revisão (0.17.2)

Achados de `docs/11-design/revisao-telas-0018.md`, em 2026-12-11:

| Achado | Correção | Prova |
| --- | --- | --- |
| 1 e 13 (alta): volta aberta a outro site | `destinoDeVolta` confere a saída normalizada e só aceita ponto fixo; recusa barra codificada (`%2F`, `%5C`), controles C0 e C1, barra invertida e caminho acima de 2000 caracteres; tira a barra final antes de comparar com as telas de entrada. `trocar-senha` e `confirmar-segundo-fator` passam por `destinoOuInicio` | CT-E01 (unitário) e a sonda do `307 Location` no e2e |
| 2: 403 em inglês com estilo inline | `app/forbidden.tsx` e `app/(acesso)/forbidden.tsx` em português, com saída | e2e: título, "Pedir um novo link", nenhum ` style=` e axe nas quatro variantes |
| 3: `?code=` de qualquer fluxo PKCE | só o fluxo de recuperação (`redirectType`, a verificar) e, decisivo, `recovery` recente no `amr` assinado | CT-E04 |
| 4: GET gastava o link | GET desenha "Continuar"; a troca é Server Action (POST, com a conferência de Origin do Next) | CT-E04 (o GET não chama o Auth) e o e2e (contador do Auth falso) |
| 5: sessão comum redefinia a senha | `redefinirSenha` exige `recovery` no `amr` há até 15 min (60 s de tolerância de relógio) | CT-A22 e o e2e com o link antigo (403) |
| 8: TELA-018 sem filtro de pessoa e portal | lista e detalhe filtram pelo `portal_id` do portal aberto; o detalhe exige solicitante ou beneficiário | `tests/unit/portal-dados.test.ts`, e2e (REQ0001050 e REQ0001060) e CAT17a a CAT17d no ensaio. A RLS já recusava a REQ de outra pessoa: sem migração |
| 9: aviso do link inválido mudo | faixa com `id="aviso-link"` no `aria-describedby` do E-mail | e2e |
| 10 e 11: regra e teto da senha | desvio 11 | CT-E07 e e2e |
| 12: troca silenciosa de sessão | "Este navegador já está conectado a uma conta..." na página "Continuar" | e2e |
| 14: documentação | `docs/manutencao.md`, `docs/10-system-design/estrutura-do-repositorio.md`, `README.md`, `AGENTS.md` e TSDoc | |
| 6 e 7 | não corrigidos: pendências propostas no relatório (limite do login por IP e do MFA; enumeração por tempo) | |

Prova de que um teste falha sem cada correção de segurança (sabotagem e restauração, um arquivo por vez): sem o ponto fixo, 3 falhas em `rotas.test.ts`; aceitando qualquer `redirectType`, 1 falha; sem a recência no link, 1; sem a recência na ação, 1 (CT-A22); com o GET chamando o Auth, 1; sem o filtro de pessoa no detalhe, 1; sem o filtro de portal nos dados, 2. No e2e, com a função sem o ponto fixo e as duas páginas redirecionando para a volta sem a segunda conferência (o código anterior), a sonda do `307 Location` acusa 10 falhas (os cinco ataques normalizados em cada página). O 403 (achado 2) é coberto pelo e2e, sem sabotagem própria.

A verificar num projeto: `AMRMethods` do `@supabase/auth-js` 2.120.0 não lista `recovery`, e o portão dos achados 3 e 5 depende dele. Se o Auth real gravar outro método na sessão do link (`otp`, por exemplo, no `verifyOtp`), a recuperação falha fechada (403); o portão não deve ser afrouxado para `otp` sem essa conferência, porque reabriria o achado 5 para qualquer sessão de código por e-mail.
