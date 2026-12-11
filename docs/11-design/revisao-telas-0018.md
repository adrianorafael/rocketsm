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

## 5. Reconferência (0.17.2)

- Papel: o mesmo revisor, que não escreveu as correções (R19). Não alterei código, spec nem `docs/00-controle`.
- Data: 11/12/2026.
- Objeto: commit `2be9842` (correções) e `c84b922` (emenda da ADR 0043, P-245 a P-251, PEND-197 a PEND-206), ponta `c84b922`, versão 0.17.2.
- Método:
  - `npm ci`; `npm test`; `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e` com o Postgres 16 do sistema; `npm run db:ensaio`. Não rodei `npm run db:ensaio:regressao`.
  - `destinoDeVolta` chamado direto com 76 entradas (`node --experimental-strip-types`), conferindo origem, `//` no início e ponto fixo.
  - Sonda própria fora do repositório (scratchpad), sobre o build do e2e, com uma cópia do Supabase falso que emite sessão com método e horário do `amr` à escolha: 48 ataques de volta por GET em cada página, 5 formas cruas da busca (`voltar` repetido, `voltar[]`), o campo oculto adulterado na ação de entrar, CSRF das duas Server Actions, a janela da recuperação com o relógio, IDOR na TELA-018, e axe-core 4 (WCAG 2.2 AA e boas práticas), CSP, rolagem lateral, alvos e foco inicial em 320, 360 e 1280 px, claro e escuro.
  - Leitura de `node_modules/@supabase/auth-js` 2.120.0, `@supabase/ssr` 0.12.7 e `next` 16.5.0 (R4).

### 5.1 Parecer

**Aprovado com ressalvas.** O achado alto está corrigido: nenhuma das variações de ataque produziu um `Location` fora do domínio, e o ponto fixo é provado no unitário e no e2e. Os médios 2 e 3 estão corrigidos; o 4 está corrigido no que cabe ao app, com o resíduo registrado em pendência. As ressalvas são três achados novos baixos (seção 5.4) e o que fica a verificar num projeto hospedado (PEND-200 a PEND-204). Nada impede a publicação na prévia; os achados 6 e 7 (PEND-197 e PEND-198) continuam condição do portão de go-live, como já registrado.

| Situação | Achados |
| --- | --- |
| Corrigido | 1, 2, 3, 8, 9, 10, 11, 12, 13 |
| Em parte | 4, 5, 14 |
| Não corrigido, com pendência | 6 (PEND-197), 7 (PEND-198) |
| Novos | 3 baixos (N1 a N3) |

Testes: `npm test` 82 arquivos e 1542 casos, todos passam; e2e 1333 verificações, 0 falha; ensaio `TOTAL=2211 PASSOU=2211 FALHOU=0` (CAT17a a CAT17d dentro); busca de travessão sem resultado fora de `node_modules`, `.git` e `.next`.

### 5.2 Situação de cada achado

**1 (alta), corrigido.** `lib/rotas.ts:94` a `:110` confere a entrada e `lib/rotas.ts:131` a `:136` exige que a saída passe pela mesma conferência e saia igual; `app/(acesso)/trocar-senha/page.tsx:21` e `app/(acesso)/confirmar-segundo-fator/page.tsx:21` redirecionam por `destinoOuInicio`, e `app/_acoes/autenticacao.ts:47` também. Todos os usos de `voltar` e de `x-feedsm-caminho` (`grep -rn "voltar\|CABECALHO_DO_CAMINHO" app components lib proxy.ts`) passam por `destinoDeVolta` ou `destinoOuInicio`. Evidência:

- Função direta, 76 entradas, nenhuma com saída de outra origem, começando com `//` ou sem ponto fixo. Recusadas: os cinco casos da tabela do achado 1, `/%2F/`, `/%2f%2f`, `/%5C/`, `/\evil`, `/\t/`, `/\r\n/`, `/\u0000/`, `/x;/..//evil.example`, `/.%2E/%2E%2E//evil.example`, `/a/%2e%2e/%2e%2e//evil`, `/?//...`, `/#//...`, `//evil。example`, `http://evil`, `javascript:...`. Aceitas, todas como caminho interno do próprio site: `/%252F/evil.example` (fica `%252F`), `/%09/evil.example`, `/%00/evil`, `/%20//evil`, `/;//evil.example`, `/。/evil.example` (vira `/%E3%80%82/...`, o `URL` não aplica IDNA no caminho), `/／evil.example` e as barras Unicode (`∕`, `⁄`, `⧸`, codificadas), `/http://evil`, `/javascript:alert(1)` e o caminho com arroba (literal e `%40`).
- Sonda HTTP com a sessão da Carla: 48 ataques e 5 buscas cruas em `/trocar-senha` e `/confirmar-segundo-fator`, 106 respostas, nenhum `Location` fora do domínio (a lista HTTP inclui também `https://evil.example`, `/xn--80ak6aa92e.com`, `//xn--80ak6aa92e.com`, `/%09//evil.example`, `/\u2028//`, `/\u00a0//` e `/%68ttp://evil.example`). Os normalizados voltam `307 Location: /`; os aceitos voltam como caminho interno (`307 /%252F/evil.example`, que o Next responde com 404).
- Ação de entrar com o campo oculto `voltar` adulterado no navegador (`/.//evil.example`, `/%2e%2e//evil.example`, `/\evil.example`, `//evil.example`, `https://evil.example`): o login termina em `/portais/ti`, e nenhuma requisição sai do domínio.

**13 (baixa), corrigido.** `/entrar/`, `/entrar//`, `/entrar/.` e `/confirmar-acesso/` são recusados (`lib/rotas.ts:107`). `/ENTRAR`, `/entrar;x` e `/%65ntrar` passam e, depois do login, caem no 404 do Next (sonda: `404 Página não encontrada`): sem laço nem furo, só cosmético.

**2 (média), corrigido.** `app/(acesso)/forbidden.tsx` e `app/forbidden.tsx` existem, em português e sem estilo inline. Sonda: `/redefinir-senha` com sessão de senha responde 403 com o `h1` "Você não pode abrir esta página" e "Pedir um novo link", sem `style=` no HTML cru, sem violação de CSP e com o axe limpo nas seis variantes; o e2e confere o mesmo nas quatro dele. `app/forbidden.tsx` não é exercitado por nenhuma página hoje (ver N2).

**3 (média), corrigido.** `lib/casos-de-uso/autenticacao/confirmar-acesso.ts:51` a `:73`: o ramo `code` só aceita `redirectType === 'recovery'` e, nos dois ramos, decide o `recovery` recente no `amr` assinado; fora disso, `signOut` local e "link inválido". Conferi que o `signOut({ scope: 'local' })` do auth-js 2.120.0 apaga a sessão guardada antes de chamar o Auth (`GoTrueClient.js:3473` a `:3479`), então uma falha do `/logout` não deixa o cookie da sessão de outro fluxo. O `redirectType` está no retorno em tempo de execução (`GoTrueClient.js:1651`) e não no tipo (`AuthTokenResponse`, `lib/types.d.ts:235`), como a PEND-200 diz. O e2e não exercita o `?code=` (PEND-204).

**4 (média), em parte.** O GET não gasta o link: `app/(acesso)/confirmar-acesso/page.tsx` só desenha "Continuar", e o e2e prova pelo contador do `/verify` do falso. CSRF da Server Action, por HTTP com o `$ACTION_ID_` tirado do HTML:

```
POST confirmarAcesso Origin=http://evil.example -> 500, verify=0, sessão=false
POST confirmarAcesso Origin=null -> 500, verify=0, sessão=false
POST confirmarAcesso Origin=http://<host do app>:3999.evil.example -> 500, verify=0, sessão=false
controle, mesma origem -> 303 /redefinir-senha, verify=1
controle, sem Origin -> 303 /redefinir-senha, verify=1
POST entrar (requisição real do React, repetida) Origin=http://evil.example -> 500, sessão=false
POST entrar Origin=null -> 500, sessão=false
controle, mesma origem -> 200, sessão=true
```

Sem o cabeçalho Origin o Next deixa passar (`action-handler.js:434` a `:439`), mas o navegador sempre manda Origin num POST de outro site; só um cliente fora do navegador, sem os cookies da vítima, chega a esse caso. A página também não pode ser emoldurada (`frame-ancestors 'none'` e `X-Frame-Options: DENY`, `next.config.ts:31` e `:32`). Sobra, e está registrado: o CSRF de login pelo `token_hash` continua a um clique, porque o "Continuar" está no próprio domínio e o `token_hash` não é preso ao navegador (o `?code=` é, pelo verificador PKCE no cookie). Quem manda o próprio link a outra pessoa e a convence a clicar a deixa conectada na conta dele, em "Criar nova senha", agora com o aviso do achado 12 quando havia sessão. PEND-206 (mostrar o e-mail da conta na TELA-004) é a mitigação certa. E com o modelo de e-mail padrão o link passa pelo `/verify` do Auth, que o varredor gasta de qualquer forma (PEND-203).

**5 (baixa), em parte.** A janela está certa e o relógio é o do servidor (`lib/dominio/autenticacao.ts:128` a `:132`, `lib/sessao.ts:153`). Sonda em `/redefinir-senha`:

```
recovery há 0 s -> 200          recovery há 880 s -> 200
recovery há 905 s -> 403        recovery há 20 min -> 403
recovery +50 s (Auth adiantado) -> 200    recovery +70 s -> 403
password, otp, magiclink agora -> 403
```

E a janela que vence entre abrir e salvar: página aberta com o `recovery` de 893 s, 10 s de espera, "Salvar nova senha" responde 403 com o `h1` do 403 e a senha não muda. Com MFA exigido (Marcos, aal1 com `recovery`), `/redefinir-senha` manda a `307 /confirmar-segundo-fator?voltar=%2Fredefinir-senha`. Em parte porque a sessão do link continua valendo como login inteiro, também depois dos 15 minutos (sonda: `/portais/ti` e Minhas solicitações respondem 200 com a sessão de recuperação). É decisão registrada (P-247, spec 0018 linha 111), não furo; dentro dos 15 minutos, a mesma sessão redefine a senha mais de uma vez sem a atual (sonda: duas trocas seguidas com o mesmo cookie, as duas terminam em `/portais/ti`). O `/factors/f1/verify` do falso devolve sessão `aal2` com o método `password` (`sessaoPara(sub, 'aal2')`), sem o `recovery`, então "recuperação com MFA até salvar" não está provada de ponta a ponta (PEND-202).

**6 e 7 (baixa), não corrigidos.** Viraram PEND-197 (limite do login por IP e do segundo fator, prazo go-live) e PEND-198 (enumeração pelo tempo, prévia). Aceito como pendência; continuam condição do go-live.

**8 (baixa), corrigido, com a ressalva N1.** `lib/dados/portal.ts` filtra a REQ pelo `portal_id` na lista e no detalhe, e `lib/casos-de-uso/portal/telas.ts` exige solicitante ou beneficiário no detalhe. A coluna existe no banco real e está no grant por coluna de `authenticated` (`supabase/migrations/20261205120200_cria_registros_e_relogios_de_sla.sql:98`; `20261205120900_cria_politicas_rls.sql:31` a `:36`), então o filtro novo não quebra no Postgres. Sonda IDOR com a sessão da Carla: `REQ0001060` (de outra pessoa), `REQ0001050` (de outro portal), `REQ0001200` pelo portal `lento`, `req0001060`, `REQ0001060%00`, `REQ0001060%20` e `REQ0001060?portal=2`: nenhuma resposta traz o título do pedido alheio; no navegador, o `h1` de `REQ0001060`, `REQ0001050` e `REQ0001200` pelo `lento` é "Página não encontrada", e o da própria `REQ0001200` pelo `ti` é "Pedido REQ0001200". `RITM0002402` não discrimina nada: número que não começa com `REQ` abre o aviso fixo da divergência 9 com o número da URL como título, sem consultar o banco. (O texto do "não encontrado" vai no payload de toda página, então só o `h1` e o título do pedido servem de prova.) No banco, CAT17a, CAT17c e CAT17d passam e não passam no vazio. A leitura da REQ inteira por quem é beneficiário de um só item (permitida agora pelo caso de uso) continua sem verificação no ensaio, como a seção 6 da spec já diz.

**9 a 12 (baixa), corrigidos.** Pelo e2e, nas quatro variantes: o E-mail tem `aria-describedby="aviso-link"` (9); "Mínimo de 12 caracteres." visível e `aria-describedby="erro-senha regra-senha"` com erro, e os placeholders do quadro (10); o campo aceita 73 caracteres e o servidor responde a mensagem de bytes (11, `lib/dominio/autenticacao.ts:206` a `:224`); o aviso "Este navegador já está conectado a uma conta..." só aparece com sessão (12, `tests/e2e/portal.e2e.mjs:360` e `:611`).

**14 (baixa), em parte.** Corrigidos: o TSDoc de `recuperar-acesso.ts:19`, a mensagem em `docs/06-acessos-e-administracao/autenticacao-e-papeis.md:21`, o `README.md:27` (Postgres 16 e Playwright) e as contagens do ensaio (2211) no `AGENTS.md` e no `README.md`. Fica o N3.

### 5.3 Acessibilidade e CSP (sonda própria)

Telas: `/entrar`, `/recuperar-acesso?link=invalido`, `/confirmar-acesso` com e sem sessão aberta, `/redefinir-senha` com a sessão do link, o 403 de `/redefinir-senha` com sessão de senha, a TELA-018 (`REQ0001200`) e o "não encontrado" (`REQ0001060`). Em 320, 360 e 1280 px, claro e escuro (48 páginas): axe sem violação, rolagem lateral 0, nenhuma violação de CSP, nenhum alvo abaixo de 24 px. No HTML cru, conferido em cinco caminhos (`/entrar`, o aviso do link, `/confirmar-acesso`, `/redefinir-senha` e a TELA-018), nenhum `style=`; no DOM das 48 páginas há um só elemento com `style`, o `next-route-announcer` que o próprio Next cria por script (CSSOM, que a CSP não bloqueia), e nenhuma violação de CSP. Foco inicial: no E-mail em `/entrar` e no aviso do link, na Nova senha em `/redefinir-senha`; em `/confirmar-acesso` fica no documento (a tela não tem campo, e o primeiro Tab vai ao "Continuar"), sem efeito.

### 5.4 Achados novos

**N1 (baixa): a segunda metade do CAT17b passa no vazio.** `qa/banco/catalogo.sql:625` a `:628` conta `itens_requisicao` com `ir.id in (select t.id from public.tarefas t where t.pai_id = ...)`, e a subconsulta em `tarefas` roda sob a RLS da Helena, que a primeira metade do mesmo `teste.ok` já prova vazia. A contagem dá 0 com qualquer política de `itens_requisicao`: a verificação não testa o que o nome diz ("nem os beneficiários"). Correção sugerida: guardar os ids dos RITM da `req1` com `set_config` antes de `teste.como` e contar `itens_requisicao` por eles; incluir uma verificação do beneficiário de um só item lendo a REQ e os irmãos.

**N2 (baixa): o texto do 403 da raiz é o da recuperação.** `app/forbidden.tsx` usa `TEXTO_DO_403` ("Se você chegou aqui pelo link de criar a senha, ele não vale mais: peça um novo.") e a ação primária "Pedir um novo link", mas atende todo `forbidden()` fora de `(acesso)`, que hoje é `lib/sessao.ts:169` (papel insuficiente em `exigirPapel`, chamado pelas ações de `app/_acoes/registros.ts` e `app/_acoes/problemas.ts`). Quando o espaço de trabalho tiver tela, quem não tem o papel vai ler uma instrução de senha. Nenhuma página atual chega a ele, então o e2e e a minha sonda não o exercitam. Correção sugerida: texto neutro na raiz ("Você não tem permissão para abrir esta página.") e o da recuperação só em `app/(acesso)/forbidden.tsx`; quadro na PEND-205.

**N3 (baixa): a spec contradiz o registro de controle (R13).** `specs/0018-telas-de-entrada-e-segunda-leva-do-portal.md:146` diz que as correções "propõem P-245 a P-259, PEND-197 a PEND-209 e a emenda da ADR 0043 só no relatório, sem editar `docs/00-controle`", mas o commit `c84b922` registrou P-245 a P-251, PEND-197 a PEND-206 e a emenda. É a mesma divergência do último item do achado 14, de novo. Correção: a spec diz os números registrados e quem pediu.

**Observação (R4, a verificar com a PEND-200):** `exchangeCodeForSession(codigo)` sem `flowId` só acha o verificador pela chave antiga `-code-verifier`, que o auth-js 2.120.0 ainda grava numa "janela de depreciação" (`dist/module/lib/helpers.js:301` a `:304` e `:313` a `:320`). Quando o pacote tirar essa gravação, o ramo `?code=` falha fechado (link inválido). A PEND-200 deve conferir isso junto com o `redirectType`. Conferi também: `AMRMethods` (`dist/module/lib/types.js:2` a `:16`) não lista `recovery`, como a spec diz (PEND-201); `forbidden()` em Server Action está na doc do Next (`node_modules/next/dist/docs/app/api-reference/functions/forbidden.md`, "Mutations with Server Actions"); a conferência de Origin das Server Actions trata `Origin: null` como origem diferente (`next/dist/server/app-render/action-handler.js:422` a `:424`). O `setAll` de `lib/supabase/servidor.ts:30` ignora o segundo argumento, que o `@supabase/ssr` 0.12.7 usa para pedir `Cache-Control: private, no-cache, no-store` quando grava os cookies da sessão (`dist/module/types.d.ts:40` a `:58`); na Server Action de `/confirmar-acesso` a resposta é um POST com 303, que não vai a cache, e o proxy já repassa esses cabeçalhos na renovação (`lib/supabase/proxy.ts:57`): fica só como observação.

### 5.5 Comandos para repetir

```bash
npm ci && npm test
NODE_PATH=/opt/node-tools/node_modules npm run test:e2e
npm run db:ensaio
# Achado 1, direto na função (deve imprimir null):
node --experimental-strip-types -e "import('./lib/rotas.ts').then(m => console.log(m.destinoDeVolta('/.//evil.example')))"
# Achado 4, CSRF (com o build do e2e no ar): tire o $ACTION_ID_ de GET /confirmar-acesso?token_hash=x&type=recovery
# e faça POST multipart com Origin: http://evil.example  ->  500, sem chamar o /verify
```
