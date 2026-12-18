# Reconferência da 0.20.2 (correções da reconferência da 0.20.1)

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec 0021, da 0.20.1, da 0.20.2 nem da ADR 0046 (R19). Faz também o papel de Arquiteto pedido para a ADR 0046. Data: 2026-12-18. Nível do projeto: N3 (P-001).

Base: `git diff bd2e197 f922aa0`, com o commit de controle `180e3cc` (pendências PEND-321 a PEND-326, registro de aprovações e índice das ADRs). Corrige os achados R0201-01 a R0201-05 de `docs/09-seguranca/reconferencia-0.20.1.md` e faz a sonda inversa da PEND-321. Lidos também o desvio 23 e o 31 da spec `specs/0021-telas-de-pessoas-da-administracao.md` e a ADR proposta `docs/00-controle/registro-de-decisoes/0046-proxy-le-papel-so-para-o-404-da-administracao.md`.

Nada rodou contra Supabase ou Vercel reais. As telas rodaram contra o Supabase falso do e2e e um `next start` local, no build do próprio e2e.

## 1. Veredito

**Aprovada com uma ressalva baixa.** Os cinco achados da reconferência da 0.20.1 e a PEND-321 estão corrigidos. A forma com extensão do R0201-01, que era a ressalva média, está fechada: medi 57 formas de caminho cru com o agente, e toda forma que abre uma página da área para a administradora recebe do agente o 404 reescrito, com a CSP com nonce e uma linha de trilha.

A ressalva é o **R0202-01 (baixa)**. A exclusão do `matcher` é por forma de nome, não por existência. Um nome inexistente em `public/fontes/` ou `public/marca/` desenha o 404 HTML da raiz sem a CSP com nonce e sem a correlação. Isso não revela rota nem dado, e o reflexo do caminho e da consulta sai escapado. Mas desmente duas frases da ADR 0046, do CHANGELOG e do AGENTS.md: "só os arquivos que existem de fato" e "nenhuma página dinâmica sai sem a CSP com nonce".

**Portão de release.** A 0.20.2 pode seguir ao portão. O R0202-01 e os outros baixos são de texto ou de defesa em profundidade e podem ir junto ou na próxima versão. O portão continua dependendo do CT-D13 num projeto real (a reescrita e o repasse dos cabeçalhos dela na Vercel, a normalização do caminho na borda, os gatilhos do Auth da 0.20.1) e do revisor humano (R-004).

| Severidade | Achados novos |
| --- | --- |
| Alta | 0 |
| Média | 0 |
| Baixa | 3 |

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `npm ci` | sem erro, 0 vulnerabilidades |
| `npm run lint && npm run typecheck && npm test` | os três passam; 92 arquivos, 1786 testes |
| `NODE_PATH=/opt/node22/lib/node_modules npm run test:e2e` (completo, com build), em `180e3cc` | "2528 verificações, 0 falha(s)", saída 0 |
| Sondas próprias, contra o build do e2e (seção 4) | 57 caminhos crus com o agente e com a administradora, mais RSC, prefetch de segmento, consulta refletida, sem sessão e POST com `next-action` |
| `getMiddlewareMatchers` com o `matcher` antigo e o novo (seção 3) | o antigo derruba os casos do unitário; o regex compilado é o mesmo do build |
| `npm run scan` e travessão (R17) neste parecer | sem acusação |

`180e3cc` é `f922aa0` mais os três arquivos de controle; o código é o mesmo. O ensaio do banco e as provas de regressão não rodaram: a 0.20.2 não tem migração.

A frase do CHANGELOG "com o `matcher` e a decisão da 0.20.1 de volta, a parte da administração do e2e derrubou 113 das 656 verificações" não foi reproduzida. A prova inversa que fiz é a do unitário (seção 3).

As sondas foram scripts fora do repositório. Cada uma sobe o Supabase falso e o `next start -H localhost` do build do e2e, e manda pedidos por `node:http`, sem normalizar o caminho.

## 3. O `matcher` (R0201-01 e R0201-04)

**O compilado é o do build.** O regex que `getMiddlewareMatchers` devolve para as duas entradas é idêntico, caractere a caractere, ao de `.next/server/functions-config-manifest.json` do build do e2e. O Next acrescenta o prefixo opcional `/_next/data/<id>` e os sufixos `.json`, `.rsc` e `.segments/...segment.rsc`; o unitário testa exatamente esse regex.

**O unitário quebra alto se o Next mudar.**

- Módulo removido ou função renomeada: o `require` ou a chamada lança, e o arquivo inteiro falha.
- Lista vazia: os casos que exigem `true` (a área, as páginas com extensão) falham.
- Campo `regexp` renomeado: `new RegExp(undefined)` casa com tudo, e os casos que exigem `false` (os arquivos de `_next/static`, de `public/` e os ícones) falham.
- O teste lê `public/` e `app/` do disco: pasta aninhada ou nome com ponto a mais em `public/marca/` cai na entrada geral e derruba o teste.

**O antigo falha o teste.** Com o `matcher` da 0.20.1, `/administracao/usuarios/x.png`, `/portais/x.png` e `/_next/static/..%2f..%2fadministracao/usuarios` dão `false`, e `/fontes/a.woff2` dá `true`. O unitário da 0.20.2 recusa as quatro.

**O que a sonda mediu.** Toda forma que a administradora abre (200) recebe do agente o 404 com `x-middleware-rewrite: /_nao-encontrado`, a CSP com nonce e uma linha de trilha:

- `/administracao/usuarios` e as formas que o Next normaliza antes do `matcher`: `/./`, `/administracao/./usuarios`, `?x=1`, `?x=1.png`, `/administracao/usuarios/%2e%2e/usuarios`;
- as que começam por uma exclusão: `/fontes/../`, `/fontes/x.woff2/../../`, `/fontes/%2e%2e/`, `/_next/static/%2e%2e/%2e%2e/`, `/_next/static/x/../../../`, `/icon.svg/../`;
- as com extensão no fim: `.png`, `.ico`, `.woff2`, `.txt`, `.js`, `.css`, `.json`, `.map` (na administradora, a casca de erro do `notFound()` da ficha, como antes);
- os pedidos de RSC, de prefetch e de prefetch de segmento (`next-router-segment-prefetch`, e os caminhos `.rsc` e `.segments/_tree.segment.rsc`): o agente recebe o mesmo tamanho e status da rota inexistente da raiz;
- POST com `next-action` do agente em `/administracao/usuarios/x.png`: reescrito.

As formas que não abrem página nenhuma dão o 404 da raiz para os dois, sem trilha: maiúsculas, `%2f`, `%5c`, `%61`, `;` no primeiro segmento, `/_next/static/../`, `/_next/static/.%2e/`, `/marca/..%2f...`, `/apple-icon.png/..%2f...`. A barra dupla, a barra final e a contrabarra literal dão 308 para a forma sem elas, igual para todos, antes do proxy (corpo de 23 bytes, não é página).

Sem sessão, `/administracao/usuarios/x.png` redireciona para `/entrar` e `/administracao/rota-que-nao-existe.png` dá 404: é o resíduo (b) da P-312, como nas outras formas.

**Página dinâmica com extensão.** `/portais/x.png` e `/favicon.ico` passam pelo proxy e saem com a CSP com nonce e a correlação, com e sem sessão. Os arquivos que existem (`_next/static`, as seis fontes, a licença, as quatro marcas e os dois ícones) saem sem o proxy. A exceção está no R0202-01.

## 4. O 404 antes do redirecionamento (R0201-03)

**O código.** `esconderAdministracao` chama `decidirAcesso` com `aceitaAal1` e `aceitaTrocaPendente`. A ordem de `decidirAcesso` é: conta inativa redireciona para `/entrar`; a troca pendente e o aal1 com MFA exigido só redirecionam sem as duas flags; depois o papel. Com as flags, quem não administra cai em `nao_encontrado`, e quem administra em `permitido`. O proxy devolve `false` e a página decide como antes.

**Os papéis em aal1.** `privado.papeis_atuais()` e `privado.usuario_ativo()` não leem `aal` nem `mfa_satisfeito()` (lidos nas últimas cópias, `20261205120500` e `20261211100200`). A AUT09 do ensaio chama `minha_autorizacao()` como administrador em aal1 com MFA exigido e recebe a linha. A decisão vale para o banco real como para o falso.

**Medido no e2e.** Marcos e Rita, em aal1 com MFA exigido, e Pedro, com a senha pendente, recebem o 404 da raiz (corpo e cabeçalhos, fora os da reescrita) com uma linha de trilha. Renata em aal1 vai a `/confirmar-segundo-fator`, e Ana com a senha pendente a `/aceitar-convite`, as duas sem trilha. O unitário cobre os mesmos casos e a conta inativa.

**Sem oráculo novo de papel.** Em aal1, o 404 diz à pessoa que ela não administra. Isso já era legível: `public.minha_autorizacao()` é executável por `authenticated` em aal1 e devolve os papéis. A decisão não abre nada que a Data API não abrisse.

**A trilha uma vez por requisição.** Em cada forma reescrita da seção 3, a sonda contou exatamente uma linha `acesso_negado_administracao` por pedido, também no RSC e no prefetch. A administradora não gera linha.

**Os resíduos (c) a (f) do desvio 23 são honestos.**

| Resíduo | Conferido |
| --- | --- |
| (c) `x-nextjs-rewritten-path` no RSC e no prefetch | o `x-middleware-rewrite` sai em todo pedido reescrito; o `x-nextjs-rewritten-path` foi medido na 0.20.1 e o desvio o declara |
| (d) a leitura do proxy falhando | o código devolve `false` na falha e a página decide; o desvio diz também que quem não administra volta a ser redirecionado em aal1 e com a senha pendente, o que segue de `exigirAdministracao` sem as flags |
| (e) a conta inativa ou a sessão cortada | a primeira linha de `decidirAcesso`; o motivo escrito (não trocar o login por 404 de quem administra e perdeu a sessão) é coerente |
| (f) self-host com o endereço de ligação diferente | medido na 0.20.1; está escrito, com a Vercel a verificar |

## 5. A sonda inversa (PEND-321)

**O que ela prova.** Renata abre a ficha com o token já vencido e o `totp` de 20 minutos atrás no `amr`. O e2e confere que:

- o Auth falso atendeu ao menos uma renovação pelo refresh token;
- o cookie terminou com um token novo, não vencido;
- a ação privilegiada abriu "Confirme que é você" e o papel não mudou.

O que o aplicativo prova aqui é que, depois de uma renovação, a ação decide pelo horário do `totp` no `amr` e não pela idade do token. Um aplicativo que usasse o `iat` do token renovado deixaria a ação passar, e a sonda cairia.

**O que ela não prova.**

- "A renovação não renova o `totp`" é propriedade do falso, que reemite o token com o mesmo `desde`. O comportamento real do Auth está no CT-D13, e o desvio 31 diz isso.
- Que quem renovou foi o proxy, e não o `getClaims` da página. O contador é do Auth falso. Na prática é o proxy, que roda antes, mas a frase "o proxy renovou" afirma mais do que o contador mede.
- A pausa de 540 s com a sessão renovada. O desvio 31 declara que não foi simulada.

O texto do desvio 31 está correto. A observação vai na seção 8.

## 6. Parecer sobre a ADR 0046 (Arquiteto)

**Recomendo "Aceita", com duas condições de texto.** A mudança de estado cabe ao revisor humano (R-004), como a própria ADR diz em "Quem decidiu"; este parecer não edita a ADR nem o controle.

**O que está certo.**

- O trade-off está escrito: o proxy deixa de ser só renovação, em troca de um 404 que nenhuma correção dentro de `app/` consegue igualar. Custo, resíduos e alternativas estão na ADR.
- A regra é estreita: um prefixo, uma lista de papéis num módulo só, uma decisão que só escolhe a página do 404. O proxy nunca redireciona, nunca responde 403 e nunca serve conteúdo. A página, as Server Actions e o banco conferem de novo.
- É coerente com o AGENTS.md ("o proxy não barra nada", camadas da ADR 0025, papel só por `minha_autorizacao()`) e com a premissa da CVE-2025-29927 que a SD-017 cita: pular o proxy não dá acesso a nada.
- O item 3 (o papel antes do segundo fator) não abre oráculo novo (seção 4), e o item 6 (área nova entra no mesmo módulo) protege a próxima área do auditor.
- As duas condições do parecer do Arquiteto da 0.20.1 foram atendidas: a regra tem lugar próprio, e o `matcher` cobre toda forma de caminho que abre uma página da área.

**Condição 1: as duas frases falsas.** O item 5 diz "exclui só os arquivos estáticos que existem de fato por nome", e as Consequências dizem "nenhuma página dinâmica sai sem a CSP com nonce". As duas são desmentidas pelo R0202-01. Corrigir o texto, ou o `matcher`, antes de aceitar.

**Condição 2: o elo de volta.** A spec 0003 ainda diz, no RF-A01, "Não redireciona nem lê papel", e na seção 6 "O proxy só renova". A SD-017 da visão de arquitetura ganhou a frase do `matcher`, mas não o item da leitura do papel. Quem chegar pela spec de origem ou pela SD-017 não acha a ADR (R0202-02).

## 7. Conferência por achado

| Achado | Situação | Evidência e observação |
| --- | --- | --- |
| R0201-01 (média): extensão no caminho escapava do `matcher` | **Resolvido** | Entrada `/administracao/:path*`. Medido em oito extensões, no HTML, no RSC e no prefetch de segmento (seções 3 e 4). O e2e compara com `/administracao/nao/x.png` e com a raiz. |
| R0201-02 (baixa): CHANGELOG da 0.20.1 | **Resolvido** | Abertura para a versão inteira, evidências das telas (91 arquivos, 1780 testes, 2297 verificações, conferidas com a reconferência da 0.20.1), subseções no formato do arquivo. A frase dos cabeçalhos agora diz o que a sonda da época provava (corpo da raiz, cabeçalhos da área). |
| R0201-03 (baixa): resíduos e sonda dos cabeçalhos | **Resolvido** | Resíduos (c) a (f) no desvio 23 (seção 4). A sonda compara os cabeçalhos com os da raiz fora os dois da reescrita, e com os da área inteiros. O caso do MFA exigido em aal1 foi resolvido no código, com o motivo escrito no desvio. |
| R0201-04 (baixa): página dinâmica sem a CSP com nonce | **Em parte** | Páginas com extensão no caminho (`/portais/x.png`) saem com a CSP com nonce. Resta o 404 dos nomes inexistentes nas pastas de `public/` (R0202-01). |
| R0201-05 (baixa): convenção só num desvio | **Resolvido, com o elo pendente** | ADR 0046 proposta e AGENTS.md citando a ADR. Falta o elo de volta na spec 0003 e na SD-017 (R0202-02). |
| PEND-321: sonda inversa | **Feita** | `sondaInversaDaReautenticacao` passa no e2e e prova o que o desvio 31 diz, com os limites da seção 5. |

**O CHANGELOG da 0.20.2.**

- As contagens conferem: 92 arquivos, 1786 testes, 2528 verificações.
- Nenhuma dependência nova: o `package-lock.json` só muda a versão.
- "As fontes de `public/fontes/`, que passavam pelo proxy, deixam de passar": confirmado com o `matcher` antigo.
- Duas frases estão fortes demais. "Exclui só os arquivos estáticos que existem de fato" é desmentida pelo R0202-01. A frase do "113 das 656" não foi reproduzida.

## 8. Achados novos

### R0202-01 (baixa): a exclusão do `matcher` é por forma de nome, e o 404 de um nome inexistente em `fontes/` ou `marca/` sai sem a CSP com nonce

**Evidência.** A entrada geral exclui `fontes/[\w-]+\.(?:woff2|txt)$` e `marca/[\w-]+\.svg$`, existam os arquivos ou não. Medido no build do e2e:

| Caminho | Status | Corpo | CSP | Correlação |
| --- | --- | --- | --- | --- |
| `/fontes/nao-existe.woff2` | 404 | o 404 HTML da raiz, 13 `<script>` sem atributo `nonce` | só `frame-ancestors 'none'` | não |
| `/marca/nao-existe.svg` | 404 | o mesmo | só `frame-ancestors 'none'` | não |
| `/fontes/nao-existe-XYZ%3Cb%3E.woff2` | 404 | o mesmo | a CSP com nonce (o `%` faz o caminho passar pelo proxy) | sim |
| `/_next/static/nao-existe.js` | 404 | texto "Not Found", 9 bytes | nenhuma | não |

Para `/fontes/*.woff2` e `*.txt`, é uma regressão estreita: o `matcher` da 0.20.1 rodava o proxy ali.

O caminho e a consulta são refletidos no payload do RSC da página. O caminho só pode ter `[\w-]` e o ponto antes da extensão, ou não cai na exclusão. A consulta sai codificada por cento dentro de uma string JSON: `/marca/x.svg?q=</script><script>alert(1)</script>` volta como `%3C%2Fscript%3E%3Cscript%3Ealert(1)...`, sem fechar o `<script>`. Nada de rota da administração nem dado sai por aí.

O desvio é com o texto. A ADR 0046 (item 5 e Consequências), o CHANGELOG da 0.20.2, o AGENTS.md, o comentário do `proxy.ts` e o cabeçalho de `tests/unit/proxy-matcher.test.ts` dizem "só os arquivos que existem de fato" ou "nenhuma página dinâmica sai sem a CSP com nonce". Nem o unitário nem o e2e têm um nome inexistente que caiba na forma (o unitário só tem `/fontes/nao-existe.png`, que já passa pelo proxy).

**Por que baixa.** Não revela rota nem dado, e o reflexo não fecha o contexto de script. É uma página de erro genérica sem a defesa em profundidade da CSP (CTRL-022), em URLs que ninguém do aplicativo gera.

**Correção proposta.** Uma das duas:

1. Aceitar como resíduo: trocar as frases por "exclui por nome os arquivos das pastas de `public/`; um nome inexistente que caiba na forma recebe o 404 da raiz sem a CSP com nonce, sem reflexo que feche o script", na ADR, no CHANGELOG, no AGENTS.md, no `proxy.ts` e no unitário, e pôr o caso no unitário como `false` documentado.
2. Fechar: gerar a exclusão com os nomes exatos de `public/` (o unitário já lê a pasta e pode exigir a lista igual), ou acrescentar em `next.config.ts` uma CSP de reserva restritiva para `/fontes/:path*` e `/marca/:path*`. As duas pedem conferência na documentação instalada (`node_modules/next/dist/docs/`) antes.

### R0202-02 (baixa): a spec 0003 e a SD-017 não apontam para a ADR 0046

**Evidência.**

- `specs/0003-autenticacao-e-autorizacao.md`, RF-A01: "Não redireciona nem lê papel."; seção 6: "O proxy só renova; quem barra é `lib/sessao.ts`". Nenhuma das duas cita a ADR 0046. A ADR cita a spec ("Relacionada a"), mas o caminho de volta não existe.
- `docs/10-system-design/visao-de-arquitetura.md`, SD-017: a 0.20.2 editou o parágrafo para o `matcher`, mas a lista "Na ordem" não tem o item da leitura do papel em `/administracao`. O item (5) ainda diz que o proxy "manda para `/entrar` quem chega sem sessão", o que o `proxy.ts` e o RF-A01 negam ("O proxy não redireciona para /entrar"). Esse item é anterior à 0.20.x.

**Por que baixa.** Só documentação, mas é o lugar que o R0201-05 quis consertar: a próxima área com outro papel vai partir da spec 0003 ou da SD-017.

**Correção proposta.** Uma nota no RF-A01 e na seção 6 da spec 0003 (ou na seção de desvios dela), "emendado pela ADR 0046: lê papel só em `/administracao`, só para o 404". Na SD-017, o item da leitura do papel, e o item (5) corrigido para o que o proxy faz.

### R0202-03 (baixa): frases do CHANGELOG e da sonda inversa afirmam mais do que foi medido

**Evidência.**

- CHANGELOG da 0.20.2, Evidências: "Com o `matcher` e a decisão da 0.20.1 de volta, a parte da administração do e2e derrubou 113 das 656 verificações". Não há script, commit nem log que permita repetir a medida, e esta reconferência não a reproduziu.
- `sondaInversaDaReautenticacao` e o desvio 31: "o e2e confere que o proxy renovou". O contador `renovacoesFeitas` é do Auth falso e não distingue a renovação do proxy da do `getClaims` da página.

**Por que baixa.** Nenhum teste está errado; o texto da evidência é que vai além do que mede (R13).

**Correção proposta.** Na frase do CHANGELOG, dizer como repetir a medida (a troca e o comando) ou tirar o número. Na sonda e no desvio 31, "o Auth falso atendeu a renovação", ou conferir no log do proxy, ou no cabeçalho `set-cookie` da primeira resposta, que a renovação saiu dele.

## 9. Observações sem achado

- **A trilha por requisição.** Qualquer pedido de quem não administra a qualquer caminho sob `/administracao` grava uma linha `acesso_negado_administracao`, também `/_next/data/<id>/administracao/usuarios.json`, o prefetch e o RSC. Não há teto. Isso não é vetor novo: a própria `public.registrar_evento_de_acesso` é chamável pela sessão, que já grava eventos de si mesma (risco residual da spec 0003).
- **O unitário depende de um interno do Next.** Está declarado no cabeçalho, com a versão e a data. A prova de comportamento é a do e2e. A comparação com o manifesto do build (seção 3) mostra que hoje os dois concordam.
- **Os caminhos crus na sonda do e2e.** A sonda exige 404 sem a casca de erro, o que já pega uma forma que abra a página sem o proxy (a página daria a casca). Ela não confere a trilha nem o corpo igual ao da raiz, e aceita `comNonce || r.corpo === ''`. A cobertura por forma, com a trilha, é a da minha sonda (seção 3).
- **O axe e a CSP no e2e.** O e2e completo passou com o axe sem violação e sem violação de CSP nas seis variantes, como o CHANGELOG diz.

## 10. Recomendação

1. **A 0.20.2 pode seguir ao portão.** Nenhum achado bloqueia.
2. **Antes de mudar a ADR 0046 para "Aceita":** corrigir as duas frases do R0202-01 (ou o `matcher`) e pôr o elo de volta do R0202-02. São de texto e podem ir no mesmo commit.
3. **Junto ou na próxima versão:** R0202-03.
4. **O portão continua dependendo** do CT-D13 num projeto real (a reescrita relativa e o repasse dos cabeçalhos de reescrita na Vercel, a normalização de caixa e de codificação por cento na borda, os gatilhos do Auth com o `lock_timeout` da 0.20.1, o comportamento do Auth na renovação do token) e do revisor humano (R-004).
