# Revisão da spec 0018 (telas de entrada, TELA-018 e correções da 0015)

- Papel: revisor de segurança, acessibilidade e fidelidade da squad. Não escrevi nenhuma linha desta spec nem do código dela; pela R19, quem escreve não aprova. Conferi e não corrigi código, spec nem `docs/00-controle`.
- Data da revisão: 11/12/2026.
- Objeto: `specs/0018-telas-de-entrada-e-segunda-leva-do-portal.md` e a implementação no ramo `claude/vigilant-faraday-fp30fl`, ponta `6487b59` (versão 0.17.0), diff desde `fe2695b`: `app/(acesso)/`, `/confirmar-acesso`, `destinoDeVolta` e `comVoltar` (`lib/rotas.ts`), `exigirSessao` (`lib/sessao.ts`), `proxy.ts`, as ações de `app/_acoes/autenticacao.ts`, a TELA-018, o aviso da PEND-167 e o e2e.
- Nível de segurança: N3 (P-001).
- Referências: `docs/11-design/telas-portal-acesso-e-sistema.md`, o protótipo `prototipo-html/telas/tela-018-detalhe-da-requisicao.html` e o arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura (quadros 33:274, 33:164 e 33:625 capturados pelo MCP do Figma).
- Método:
  - `npm ci`; `npm test`; `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e` com o Postgres 16 do sistema.
  - Scripts próprios fora do repositório (scratchpad da sessão), sobre o build do e2e e o Supabase falso de `tests/e2e/supabase-falso.mjs`: uma sonda HTTP dos redirecionamentos com e sem sessão, uma sonda do 403 no navegador e uma conferência com axe-core 4 (regras WCAG 2.2 AA e boas práticas), rolagem lateral, alvos e foco inicial em 320, 360 e 1280 px, claro e escuro.
  - `destinoDeVolta` chamado direto com 27 entradas de ataque (`node --experimental-strip-types`).
  - Leitura das APIs em `node_modules/@supabase/auth-js`, `node_modules/@supabase/ssr` e `node_modules/next` (R4).

## 1. Parecer

**Reprovado**, só pelo achado 1, de correção pequena. O resto é ressalva.

A base é boa: 1533 testes unitários e 1171 verificações do e2e passam, o e2e roda o axe em todas as telas novas nas quatro variantes, e a minha sonda (`/entrar`, `/recuperar-acesso`, o aviso de link inválido e a TELA-018, em seis combinações de largura e tema) também não acusa nada, não há rolagem lateral nem a 320 px, o foco inicial e a ordem de Tab seguem os quadros, a identidade vem só de `getClaims()` e as mensagens continuam neutras. Mas a função que a spec criou para proteger a volta (RF-E06, seção 9) devolve um endereço de outro site, e duas páginas redirecionam para ele sem nova conferência. Em N3 isso é phishing a partir do domínio da empresa, logo depois de a pessoa entrar.

Condição para aprovar:

- O achado 1 é corrigido, com os casos de ataque normalizados no CT-E01, antes de qualquer publicação.
- Os achados 2 a 4 (média) são corrigidos ou entram como pendência com dono antes do portão de release.
- Os achados baixos entram como pendência.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 1 |
| Média | 3 |
| Baixa | 10 |

## 2. Achados

### Achado 1 (alta): redirecionamento aberto pelo `?voltar=` normalizado

`destinoDeVolta` confere a entrada (`startsWith('//')`) mas devolve a saída do `URL` do WHATWG, que remove segmentos de ponto. A entrada passa e a saída começa com duas barras:

| Entrada | Saída |
| --- | --- |
| `/.//evil.example` | `//evil.example` |
| `/a/..//evil.example` | `//evil.example` |
| `/%2e%2e//evil.example` | `//evil.example` |
| `/a/.%2e//evil.example` | `//evil.example` |
| `/..///evil.example` | `///evil.example` |

Evidência:

- `lib/rotas.ts:104` confere a entrada; `lib/rotas.ts:112` devolve `${url.pathname}${url.search}` sem conferir de novo.
- `app/(acesso)/trocar-senha/page.tsx:21` e `app/(acesso)/confirmar-segundo-fator/page.tsx:21` fazem `redirect(voltar ?? rota('inicio'))` com essa saída.
- Sonda contra o build do e2e (`next start` e o Supabase falso, cookie de sessão da Carla):

```
com sessão GET /trocar-senha?voltar=%2F.%2F%2Fevil.example%2Fx -> 307 location=//evil.example/x
com sessão GET /confirmar-segundo-fator?voltar=%2F.%2F%2Fevil.example -> 307 location=//evil.example
com sessão GET /confirmar-segundo-fator?voltar=%2Fa%2F..%2F%2Fevil.example -> 307 location=//evil.example
sem sessão GET /trocar-senha?voltar=%2F.%2F%2Fevil.example -> 307 location=/entrar?voltar=%2Ftrocar-senha%3Fvoltar%3D%252F.%252F%252Fevil.example
```

Cadeia para quem não tem sessão (cada salto conferido em separado; a cadeia inteira não rodei no navegador): o link `/trocar-senha?voltar=/.//evil.example` leva a `/entrar` com a volta para `/trocar-senha?...` (caminho interno, aceito; `/trocar-senha` não está em `TELAS_DE_ENTRADA` de `lib/rotas.ts:71`). Depois do login, a ação vai para `/trocar-senha?voltar=...` (`destinoDeVolta('/trocar-senha?voltar=%2F.%2F%2Fevil.example')` devolve o mesmo valor, e o e2e prova que a volta funciona), e a página, sem troca pendente, manda o navegador para `//evil.example`. A pessoa acabou de digitar a senha no domínio certo e cai numa página que pode pedir a senha "de novo". Com sessão viva, basta o link.

O login direto (`/entrar?voltar=/.//evil.example`) não é explorável, por acaso: a página põe `//evil.example` no campo oculto e a segunda conferência, na ação, recusa (`/entrar` com esse `voltar` mostra o campo `voltar=//evil.example` no HTML, e a ação cai em `/`). O CT-E01 (`tests/unit/rotas.test.ts:65` a `:75`) só tem ataques que já falham na entrada; nenhum caso normalizado.

Correção sugerida: conferir a saída, não só a entrada. Por exemplo, depois de resolver, recusar quando `url.pathname.startsWith('//')` ou quando o resultado difere da entrada sem fragmento; ou aplicar `destinoDeVolta` de novo ao resultado e exigir que ele seja ponto fixo. Acrescentar ao CT-E01 os cinco casos da tabela, `/entrar/` (achado 13) e um teste de que `destinoDeVolta(destinoDeVolta(x))` é igual a `destinoDeVolta(x)`. Acrescentar ao e2e a sonda de `/trocar-senha` e `/confirmar-segundo-fator` com a volta normalizada.

### Achado 2 (média): 403 padrão do Next, em inglês e com estilo inline, em `/redefinir-senha`

Sessão sem `recovery` no `amr` que abre `/redefinir-senha` (link antigo, favorito, digitado) recebe a página 403 padrão do Next: "403 This page could not be accessed.", em inglês (R17), sem saída para pedir um link novo, e com `style` inline que a CSP bloqueia.

Evidência: `app/(acesso)/redefinir-senha/page.tsx:18` chama `forbidden()`; não existe `app/forbidden.tsx` nem `app/(acesso)/forbidden.tsx` (`find app -name forbidden.tsx` vazio). Sonda no Chromium com o cookie da Carla: status 403, `h1` "403", texto "This page could not be accessed.", uma violação de CSP ("Applying inline style violates ... style-src"). O e2e não cobre o 403 (`tests/e2e/portal.e2e.mjs:568` só abre a página com a sessão de recuperação). As ações `redefinirSenha`, `aceitarConvite` e `trocarSenhaNoPrimeiroAcesso` (`app/_acoes/autenticacao.ts:90`, `:105`, `:120`) também usam `forbidden()`.

Correção sugerida: `app/forbidden.tsx` no padrão de `app/not-found.tsx`, em português e sem estilo inline; em `/redefinir-senha`, melhor ainda redirecionar para `/recuperar-acesso?link=invalido`, que já explica o que fazer. Um caso do e2e para o 403 com axe e contagem de CSP.

### Achado 3 (média): o `code` de `/confirmar-acesso` aceita qualquer fluxo PKCE

A seção 9 da spec diz que a rota "só aceita `type=recovery`". Isso vale para o `token_hash`; o ramo do `code` troca qualquer código PKCE por sessão (convite, link mágico, confirmação de cadastro, OAuth, se um dia apontarem para cá) e só depois a página nega pelo `amr`, com o 403 do achado 2. A sessão fica criada.

Evidência: `lib/dominio/autenticacao.ts:206` a `:209` (o segundo ramo ignora `tipo`); `lib/casos-de-uso/autenticacao/confirmar-acesso.ts:32` a `:34`; `lib/dados/autenticacao.ts:189` descarta o retorno de `exchangeCodeForSession`. O pacote guarda o tipo do fluxo junto do verificador e o devolve: `node_modules/@supabase/auth-js/dist/module/GoTrueClient.js:1623` (`const [codeVerifier, redirectType] = ...split('/')`) e `:1651` (`data.redirectType`); o literal é `'/recovery'` acrescentado ao verificador quando o link vem de `resetPasswordForEmail` (`node_modules/@supabase/auth-js/dist/module/lib/helpers.js:388` a `:393`). O Supabase falso não tem troca de código PKCE (`tests/e2e/supabase-falso.mjs:189` e `:194` só tratam `grant_type` `password` e `refresh_token`), então o e2e não exercita o ramo do `code`.

Correção sugerida: `trocarCodigoPorSessao` devolve `redirectType`, e o caso de uso só aceita `'recovery'`; com outro tipo, encerra a sessão recém-criada (`signOut` local) e vai para `?link=invalido`. Caso novo no CT-E04.

### Achado 4 (média): o link com `token_hash` é consumido por GET, sem passo de confirmação

`/confirmar-acesso` é um GET que gasta o `token_hash` e grava a sessão. Dois efeitos:

- Varredores de link do e-mail corporativo (as proteções de anexos e links dos provedores fazem GET no link antes da pessoa) gastam o token: a pessoa abre e vê "O link para criar a senha não vale mais". Num ITSM vendido a empresas, é o caminho comum.
- CSRF de login: quem manda o próprio link de recuperação a outra pessoa a deixa conectada na conta de quem mandou, já na tela "Criar nova senha".

Evidência: `app/(acesso)/confirmar-acesso/route.ts:23` a `:30`; ADR 0043 proposta e PEND-192 deixam o modelo de e-mail a verificar.

Correção sugerida (decisão de arquitetura, a verificar num projeto): o GET só mostra uma página com o botão "Continuar", e a troca acontece num POST (Server Action) com a conferência de Origin. Registrar na ADR 0043 a escolha, e no `docs/manutencao.md` o efeito dos varredores se o GET ficar.

### Achado 5 (baixa): a sessão de recuperação vale como login inteiro e sem prazo para trocar a senha

Com `recovery` no `amr`, a sessão navega o portal sem trocar a senha (nada a manda para `/redefinir-senha`), e a ação `redefinirSenha` aceita a troca sem a senha atual durante toda a vida da sessão, inclusive depois da primeira troca. O `amr` continua na sessão depois do `refreshSession` (a verificar no Auth real).

Evidência: `app/_acoes/autenticacao.ts:90` e `app/(acesso)/redefinir-senha/page.tsx:18` só conferem `metodos.includes('recovery')`; `decidirAcesso` (`lib/dominio/autenticacao.ts:76` a `:94`) não olha o `amr`. O claim traz o `timestamp` de cada método (`AMREntry`, `node_modules/@supabase/auth-js/dist/module/lib/types.d.ts:330` a `:332`).

Correção sugerida: aceitar a redefinição só com o `recovery` recente (por exemplo, 15 minutos, pelo `timestamp` do `amr`) e anotar na spec que a sessão do link dá acesso ao portal como o login (ou forçar a tela de criar senha enquanto o `recovery` for recente).

### Achado 6 (baixa): limites de taxa do login e do segundo fator

Fora do diff, mas é o que as telas novas expõem: o login conta só por e-mail (`lib/dominio/autenticacao.ts:113`), sem limite por IP; uma origem tenta uma senha comum contra muitas contas sem barreira, e quem sabe um e-mail bloqueia a pessoa por 15 minutos com cinco tentativas. O segundo fator não tem limite próprio (`lib/casos-de-uso/autenticacao/verificar-segundo-fator.ts:5`) e depende do limite do Auth, a verificar. O e-mail é normalizado (`trim` e `toLowerCase`, `lib/dominio/autenticacao.ts:168` a `:171`), então variação de caixa não fura o limite.

Correção sugerida: limite de login por IP, como o da recuperação (`recuperarIp`), e um limite por usuário no `verificarSegundoFator`; conferir o limite de verificação de MFA do Auth num projeto (PEND nova).

### Achado 7 (baixa): enumeração pelo tempo de resposta

A resposta da recuperação e do login é a mesma, mas o tempo depende do Auth: e-mail cadastrado faz o Auth enviar a mensagem (recuperação) e comparar o hash (login); e-mail inexistente volta antes. Não medi contra o Auth real (o falso responde em tempo constante).

Evidência: `lib/casos-de-uso/autenticacao/recuperar-acesso.ts:38` espera o `resetPasswordForEmail`; `lib/casos-de-uso/autenticacao/entrar.ts:34` espera o `signInWithPassword`.

Correção sugerida: medir no projeto hospedado (CT-E09); se a diferença aparecer, a recuperação pode responder antes de esperar o Auth (`after()` do Next) e o login pode ter um piso de tempo.

### Achado 8 (baixa): TELA-018 mostra qualquer REQ que a RLS deixe ler, em "Minhas solicitações" de qualquer portal

A lista (`lib/dados/portal.ts:207` a `:211`) filtra `solicitante_id` da pessoa; o detalhe (`lib/dados/portal.ts:254` e `:255`) lê a REQ só pelo número. O portal só exige sessão, sem papel (`app/(publico)/portais/[portal]/_sessao.ts`, `exigirSessao()` sem `papeis`). Atendente, gestor pela hierarquia, administrador e auditor com acesso ao portal abrem nele, sob "Minhas solicitações", a REQ de outra pessoa ("Pedido por: Outra pessoa"), e a REQ de um portal aparece sob o slug de outro (o `portal_id` não é conferido). Não é vazamento além da RLS: `tarefas_select` (`supabase/migrations/20261205120900_cria_politicas_rls.sql:108` a `:133`) já dá essa leitura a esses papéis, e só o atalho 3 é do solicitante. O e2e não prova nada sobre IDOR: o Supabase falso não tem RLS. Na bateria do `qa/banco` achei só a verificação do `returning` do solicitante (`qa/banco/bateria.sql:1285`, v013a); não achei verificação de que o solicitante A não lê a REQ do solicitante B pelo número, que é a pergunta desta tela (a verificar no ensaio; o atalho 3 a sustenta pela coluna `solicitante_id`). A leitura dos itens de outro beneficiário continua "a verificar no ensaio", como a própria seção 6 da spec diz.

Correção sugerida: no portal, filtrar o detalhe pelo solicitante ou pelo beneficiário (como a lista) e pelo `portal_id` da moldura, e responder "não encontrado" no resto; o atendente vê a REQ no espaço de trabalho dele. Uma verificação no `qa/banco` para o solicitante lendo o RITM de outro beneficiário.

### Achado 9 (baixa): o aviso de link inválido não é anunciado

Em `/recuperar-acesso?link=invalido`, a faixa "O link para criar a senha não vale mais" é `role="status"` já presente no carregamento, e o foco vai direto para o E-mail (`autoFocus`). Região viva presente no carregamento não é anunciada pelos leitores de tela; quem navega pelo campo não ouve o motivo.

Evidência: `components/acesso/formulario-recuperar.tsx:63` e `:77`; minha sonda: foco inicial `email` nas seis combinações.

Correção sugerida: ligar a faixa ao campo (`aria-describedby` com o id da faixa) ou mandar o foco para a faixa quando `linkInvalido`.

### Achado 10 (baixa): regra da senha repetida e que some no erro

Em `/redefinir-senha`, o apoio diz "Use pelo menos 12 caracteres. Uma frase fácil de lembrar é uma boa escolha." e a ajuda do campo repete "Mínimo de 12 caracteres. Uma frase fácil de lembrar é uma boa senha."; o quadro 33:625 tem só "Mínimo de 12 caracteres." na ajuda. Com erro, a ajuda é trocada pelo erro e o `aria-describedby` deixa de apontar para a regra. O quadro também tem os placeholders "Digite a nova senha" e "Digite a senha de novo", que a tela não tem; na TELA-008 o quadro 73:10480 tem "Digite a nova senha" e "Digite de novo", também ausentes (captura `008-trocar-senha-360-claro.png`).

Evidência: `app/(acesso)/redefinir-senha/page.tsx:21`; `components/acesso/formulario-senha-nova.tsx:15`, `:53` e `:55`; captura `004-redefinir-senha-erro-360-escuro.png` do e2e.

Correção sugerida: ajuda igual ao quadro ("Mínimo de 12 caracteres."), mantida abaixo do erro, com `aria-describedby="erro-senha regra-senha"`; placeholders do quadro.

### Achado 11 (baixa): `maxLength={72}` corta a senha colada sem aviso

Os campos de senha nova têm `maxLength={72}` (`components/acesso/formulario-senha-nova.tsx:49` e `:65`); o navegador corta a frase colada em 72 caracteres e a mensagem `senhaLonga` do servidor (`lib/dominio/autenticacao.ts:180`) nunca aparece. Quem colou 80 caracteres acha que a senha é a frase inteira; no login o campo aceita 256 (`components/acesso/formulario-entrar.tsx:71`), e o que acontece com o excesso depende do Auth (a verificar). O limite do esquema conta caracteres, e o do bcrypt conta bytes: 72 letras acentuadas passam do limite do Auth.

Correção sugerida: tirar o `maxLength` dos campos de senha nova e deixar o servidor responder com `senhaLonga`; contar bytes UTF-8 no esquema.

### Achado 12 (baixa): `/confirmar-acesso` com cookie de sessão de outra conta

Sem efeito de segurança novo, mas registro: abrir um link de recuperação num navegador já conectado troca a sessão sem aviso (consequência do achado 4). Fica a decisão da ADR 0043.

### Achado 13 (baixa): `/entrar/` passa como destino de volta

`destinoDeVolta('/entrar/')` devolve `/entrar/`, que o Next redireciona para `/entrar`: depois do login, a pessoa vê o formulário de novo. Não é laço nem furo, mas a lista de `TELAS_DE_ENTRADA` não cobre a barra final. Correção: comparar o caminho sem a barra final.

### Achado 14 (baixa): documentação (R13)

- `lib/casos-de-uso/autenticacao/recuperar-acesso.ts:19` ainda documenta o `destino` como "URL absoluta de /redefinir-senha"; agora é `/confirmar-acesso`.
- `docs/06-acessos-e-administracao/autenticacao-e-papeis.md:21` ainda traz a mensagem antiga "E-mail ou senha inválidos." (divergência 3, P-242 proposta): atualizar junto com a aprovação.
- `README.md:27` descreve o e2e como "das telas do portal (spec 0015)" e não diz que ele precisa do Postgres 16 do sistema (desvio 7 da spec).
- `specs/0018-telas-de-entrada-e-segunda-leva-do-portal.md:142` diz que `docs/00-controle` fica "sem edição" com P-240 a P-259 e PEND-190 a PEND-209; o commit `6487b59` editou `docs/00-controle` com P-240 a P-244 e PEND-190 a PEND-196. A spec precisa dizer o que de fato foi registrado e por pedido de quem (AGENTS.md: `docs/00-controle` só com pedido explícito).

## 3. O que conferi e está certo

- **getSession:** nenhum uso no servidor (`grep -rn "getSession(" app lib components proxy.ts` vazio fora de comentários); a identidade vem de `getClaims()` por `lerIdentidade`.
- **CSRF:** as ações seguem com a conferência de Origin do Next (`next.config.ts` não tem `serverActions` nem `allowedOrigins`); "Sair" e "Voltar para o login" são POST (`components/acesso/comum.tsx:26`).
- **Cabeçalho do caminho:** `proxy.ts` sobrescreve `x-feedsm-caminho` com o caminho da requisição, e o valor ainda passa por `destinoDeVolta`.
- **`/confirmar-acesso` com `token_hash`:** só `type=recovery`; `token_hash=x&type=invite` e `code=abc` inválido vão para `?link=invalido` (sonda: 307). Valores do link restritos a `[A-Za-z0-9._-]{1,512}`. Os destinos são fixos.
- **MFA depois da troca de senha:** `redefinirSenha` não aceita aal1, então quem tem MFA exigido passa pelo segundo fator antes de redefinir; `trocarSenhaNoPrimeiroAcesso` aceita aal1 e o destino seguinte volta a exigir aal2. `definirSenha` encerra as outras sessões.
- **Mensagens:** credencial errada, formato inválido e conta inexistente dão a mesma faixa (CTRL-026); a recuperação responde igual com qualquer e-mail de formato válido, também com o limite estourado.
- **R4:** `exchangeCodeForSession(authCode)` em `GoTrueClient.d.ts:856`; `verifyOtp` com `VerifyTokenHashParams` e `EmailOtpType` com `'recovery'` em `lib/types.d.ts:736` a `:743`; `redirect()` em Route Handler leva os cookies por `appendMutableCookies` (`next/dist/server/route-modules/app-route/module.js:267` e `:303`); o redirecionamento de Server Action para endereço de outra origem vira navegação completa no cliente (`server-action-reducer.js:254`), o que confirma o efeito do achado 1.
- **Cookies:** os do `@supabase/ssr` com os padrões do pacote (`path=/`, `SameSite=Lax`, sem `HttpOnly` e sem `Secure` explícito, `node_modules/@supabase/ssr/dist/module/utils/constants.js:1` a `:7`), como na 0015; a CSP com nonce é o que segura a leitura por script. Não mudou nesta spec.
- **Acessibilidade (sonda própria):** `/entrar`, `/recuperar-acesso`, `/recuperar-acesso?link=invalido` e a TELA-018 em 320, 360 e 1280, claro e escuro: axe sem violação, rolagem lateral 0, nenhum alvo abaixo de 24 px, foco inicial no E-mail. Ordem de Tab em `/entrar`: e-mail, senha, Entrar, Esqueci minha senha, Política de privacidade, como o quadro (sem os botões de SSO, recortados).
- **Fidelidade** (capturas do e2e lado a lado com os quadros do Figma pelo MCP):
  - TELA-001, 1280 erro (33:274) e 360 (33:164): título, apoio, faixa de erro com X, placeholder "Digite a senha de novo", ordem e cores conferem; o painel sem o nome do portal é a divergência 4 declarada; os botões de SSO, o recorte da seção 3.
  - TELA-002, 1280 erro (33:431): textos, erro no campo, "Perdeu o acesso ao aplicativo?" e "Voltar para o login" conferem; a tela apaga o código errado, o quadro o mantém (escolha do RF-E03, sem efeito).
  - TELA-003, link enviado (33:560) contra a captura 1280 escuro: título, texto com o e-mail, faixa informativa com X e botão secundário conferem.
  - TELA-004 (33:625) e TELA-008 (73:10480): composição confere; ressalvas no achado 10.
  - TELA-018, 1280 (44:4808) e o protótipo contra as capturas 1280 claro e 360 escuro: migalhas, título com etiqueta, cartões com número, serviço e estado, "Para:", resumo à direita em 1280 e no fim em 360 conferem no que a spec recorta (andamento, conversa, prazo, cancelamento e o nome da outra pessoa ficam fora pelos desvios 5 e 8). Diferenças sem efeito: o quadro mostra o avatar com iniciais antes do nome, a tela um ícone; o protótipo escreve "Itens 5: ..." e a tela "5 itens: ..." como a RF-E12.
  - Não comparei com quadro: os escuros das telas de entrada além do 003 (o Figma só tem escuro da 001 e da 008) e o estado de link inválido, que não tem quadro (desvio declarado).
- **R17:** a busca por travessão no repositório não acha nada; o único texto fora do português é o do achado 2.
- **Testes:** `npm test`: 82 arquivos, 1533 casos, todos passam. `npm run test:e2e`: 1171 verificações, 0 falha.

## 4. Comandos para repetir

```bash
npm ci
npm test
NODE_PATH=/opt/node-tools/node_modules npm run test:e2e
# Achado 1, direto na função:
node --experimental-strip-types -e "import('./lib/rotas.ts').then(m => console.log(m.destinoDeVolta('/.//evil.example')))"
# Achado 1, contra o build do e2e (Supabase falso na porta 54399, next start na 3999, cookie da Carla):
#   GET /trocar-senha?voltar=%2F.%2F%2Fevil.example  ->  307 Location: //evil.example
```
