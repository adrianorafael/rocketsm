# Revisão da spec 0019 (convite, cadastro do segundo fator e limites de entrada)

- Papel: revisor de segurança, acessibilidade e fidelidade da squad. Não escrevi nenhuma linha desta spec nem do código dela; pela R19, quem escreve não aprova. Conferi e não corrigi código, spec nem `docs/00-controle`.
- Data da revisão: 12/12/2026.
- Objeto: `specs/0019-convite-segundo-fator-e-limites-de-entrada.md` e a implementação no ramo `claude/vigilant-faraday-fp30fl`, ponta `0e15653` (versão 0.18.0), commits `9789c21`, `6f68346` e `bf15f49`, mais o registro de controle de `0e15653`: `/aceitar-convite` (TELA-005 e TELA-006), `/configurar-segundo-fator` (TELA-007), o tipo `invite` em `/confirmar-acesso`, os limites `login_falha_ip` e `segundo_fator`, a migração `20261218100000` (`public.ler_meu_convite` e `public.registrar_aceite_da_politica`), o link montado pelo `hashed_token` em `lib/supabase/admin.ts` e a ADR 0044.
- Nível de segurança: N3 (P-001).
- Referências: `docs/11-design/telas-portal-acesso-e-sistema.md` (linhas 44 a 46) e o arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura, quadros capturados pelo MCP do Figma: 33:788 (TELA-005, 1280 claro), 33:862 (convite inválido, 1280), 33:949 (TELA-006, 1280), 73:10009 (TELA-007, 1280 claro) e 117:47984 (TELA-007, 360 escuro). Não comparei 33:827, 33:886, 33:1000, 73:10098, 117:47950, 73:10182 e 73:10274.
- Método:
  - `npm ci`; `npm test`; `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e`; `npm run db:ensaio`; `npm run db:ensaio:regressao`; `npm run scan`; a busca de travessão do AGENTS.md.
  - Sonda própria fora do repositório (scratchpad da sessão), sobre o build do e2e (`next start`) com uma cópia do Supabase falso que emite cookie de sessão com pessoa, `aal`, método e horário do `amr` à escolha, e um Postgres 16 local só com `public.eventos_limite`: o contorno do aceite, os cabeçalhos e o log do cadastro do fator, rajadas paralelas no login e no código, o `permitir` do limitador em 40 conexões, e axe-core 4 (WCAG 2.2 AA e boas práticas), rolagem lateral, alvos, foco inicial e violações de CSP nas telas novas em 320, 360 e 1280 px, claro e escuro (30 páginas).
  - Leitura das APIs em `node_modules/@supabase/auth-js` 2.120.0 (R4).

## 1. Parecer

**Reprovado**, pelo achado 1 (alta), de correção pequena no app e com uma parte no banco. O resto é ressalva.

A base é boa: 1573 testes unitários, 1726 verificações do e2e e 2229 do ensaio passam, as trinta provas de regressão pegam o furo que testam, e a minha sonda não acusa nenhuma violação de axe nem de CSP nem rolagem lateral nas telas novas. O link do convite pelo `hashed_token`, a escolha do fator no servidor, o QR conferido e a RPC que só lê a própria linha estão certos. Mas as duas barreiras que a spec diz ter provado no aceite do convite (o link recente, RF-G06, e o aceite da política, RF-G07) têm uma porta lateral: a TELA-008 `/trocar-senha` grava a senha da conta de convite sem nenhuma das duas, inclusive com a sessão de um convite aberto há 30 dias.

Condição para aprovar:

- O achado 1 é corrigido, com casos no CT-G02 e no e2e, antes de qualquer publicação.
- Os achados 2 e 3 (média) são corrigidos ou entram como pendência com dono antes do portão de release.
- Os achados baixos entram como pendência.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 1 |
| Média | 2 |
| Baixa | 7 |

## 2. Achados

### Achado 1 (alta): a conta de convite define a senha por `/trocar-senha`, sem o aceite da política e sem o link recente

`aceitarConvite` exige a troca pendente, a origem `convite` ou `seed`, o link recente e a caixa da política, e grava o aceite antes da senha. A TELA-008 faz a mesma coisa (gravar a primeira senha sem a atual) e só confere a troca pendente:

- `app/(acesso)/trocar-senha/page.tsx:20` e `:21`: `exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true })` e só `trocaDeSenhaPendente`; não olha a origem nem o `amr`.
- `app/_acoes/autenticacao.ts:155` e `:156`: a ação `trocarSenhaNoPrimeiroAcesso` confere só `trocaDeSenhaPendente`.
- `decidirAcesso` manda a conta de convite a `/aceitar-convite` (`lib/dominio/autenticacao.ts:84`), mas isso só vale para as rotas sem `aceitaTrocaPendente`; a TELA-008 aceita a troca pendente.

Sonda contra o build do e2e, com o cookie da Letícia (origem `convite`, troca pendente) e o `invite` no `amr` em três idades:

```
recente:          /aceitar-convite "Boas-vindas, Letícia";      GET /trocar-senha 200 "Crie a sua senha"; envio -> /portais/ti, trocaPendente=false, aceites=0
vencido 20 min:   /aceitar-convite "Este convite não vale mais"; GET /trocar-senha 200 "Crie a sua senha"; envio -> /portais/ti, trocaPendente=false, aceites=0
vencido 30 dias:  /aceitar-convite "Este convite não vale mais"; GET /trocar-senha 200 "Crie a sua senha"; envio -> /portais/ti, trocaPendente=false, aceites=0
```

Efeitos:

- A pessoa entra no portal sem a linha `politica_aceita` na trilha (RN-505, P-262 proposta; em N3, consentimento da LGPD que a spec diz obrigatório).
- A barreira do link recente (RF-G06, seção 9) não vale: quem acha, num navegador compartilhado, a sessão de um convite aberto e abandonado define a senha da conta e fica com ela. É o cenário que o prazo de 15 minutos existe para fechar.
- Primeiro administrador (origem `seed`): pela TELA-008 o motivo é `primeiro_acesso`, e `public.concluir_definicao_de_senha` só conclui o bootstrap com o motivo `convite` (`supabase/migrations/20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql:131`). A instalação fica com `bootstrap_concluido_em` nulo, e o próximo administrador convidado com a senha pendente vê a TELA-006 ("Você é a primeira pessoa administradora", `ler_meu_convite`, `supabase/migrations/20261218100000_cria_leitura_do_convite_e_aceite_da_politica.sql:38` e `:39`) e conclui o bootstrap no lugar dela.
- No banco, nada impede: `public.concluir_definicao_de_senha` (`supabase/migrations/20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql:94` a `:143`) não confere a origem nem o aceite. Como os cookies do `@supabase/ssr` não são `HttpOnly` e a sessão é a da própria pessoa, o convidado também pode chamar o `updateUser` do Auth e a RPC pela Data API sem passar por tela nenhuma. Uma correção só na página não basta para o aceite.

A tabela "Prova das barreiras" da spec (seção 13) não tem a TELA-008, e o CT-G02 só exercita `aceitarConvite`.

Correção sugerida:

1. Na TELA-008 e em `trocarSenhaNoPrimeiroAcesso`, conta de convite (`contaDeConvite`) vai a `/aceitar-convite` (página) ou recebe 403 (ação), como a TELA-005 faz no sentido contrário (`app/(acesso)/aceitar-convite/page.tsx:57`).
2. No banco, numa função nova (sem recriar a de 20261205140000, que nenhuma prova remove, mas por cópia inteira se for recriada): para origem `convite` ou `seed`, `concluir_definicao_de_senha` só zera a troca pendente com a linha `politica_aceita` da própria conta, e só com o motivo `convite`. Verificação nova no `qa/banco/convite.sql` e prova no `provar-regressao.sh`.
3. Casos novos: no CT-G02, a ação da TELA-008 com conta de convite recebe 403; no e2e, a sessão de convite vencida em `/trocar-senha` vai a `/aceitar-convite` e não grava senha.

### Achado 2 (média): os limites de entrada não resistem a requisições paralelas

Dois problemas, com o mesmo efeito: uma rajada passa do limite.

**a) O limite por IP do login é "consulta, depois Auth, depois conta".** `lib/casos-de-uso/autenticacao/entrar.ts:35` só lê (`bloqueado`), a chamada ao Auth vem depois, e a falha só é contada em `:51` (`permitir`), quando o Auth responde. Toda requisição que chega enquanto as anteriores esperam o Auth lê o contador antigo. Sonda com o falso respondendo o `/token` por senha em 300 ms (o Auth real leva centenas de milissegundos para comparar o hash), uma aba por contexto, mesmo `x-vercel-forwarded-for`:

```
0 falhas antes, 40 logins errados em paralelo  -> 40 chegaram ao Auth, 0 barrados, contador=40
29 falhas antes, 30 logins errados em paralelo -> 30 chegaram ao Auth, 0 barrados, contador=59
```

Sem o atraso (falso instantâneo), a mesma rajada parava em 30, porque as requisições se serializavam: o e2e não mede isso. O limite que deveria barrar a "senha comum contra muitas contas" (RF-G12) deixa passar uma rajada inteira por janela, numa instância só.

**b) O `permitir` não é atômico entre conexões.** `lib/dados/limite.ts:97` a `:103` insere e conta num comando, mas, em READ COMMITTED, o comando não vê as inserções ainda não confirmadas das outras conexões. Na mesma instância o pool tem `max: 1` (`lib/dados/limite.ts:146`) e os comandos se enfileiram; entre instâncias da Vercel, não. Sonda, 40 conexões com o comando de `permitir` (mais `pg_sleep(1)` no mesmo comando, para sobreporem):

```
40 vezes total=1  -> 40 aceitas para um máximo de 10
```

Isso vale para `segundo_fator:<usuario>` (RF-G13) e também para `login:<email>`, quando a rajada se espalha por várias instâncias. Medi só no Postgres local; a escala da Vercel sob rajada fica a verificar.

Correção sugerida: no login, contar a tentativa antes do Auth numa chave própria e descontar o acerto, ou reservar antes (`permitir` antes do Auth) e apagar a reserva quando a senha confere; no limitador, serializar por chave (`pg_advisory_xact_lock(hashtext(chave))` na mesma transação do insert e da contagem, sem espera longa, como a armadilha da trava do limite de e-mail no AGENTS.md pede) ou contar com `insert ... on conflict` numa linha por chave e janela. Caso novo no `tests/unit/limite.test.ts` e uma verificação com duas conexões de verdade, no modelo do LIM14 (`dblink`).

### Achado 3 (média): o limite por IP bloqueia o escritório inteiro, e a chave do IP tem buracos

Respostas às perguntas da revisão, cada uma com severidade:

1. **IP compartilhado (média).** 30 credenciais recusadas em 15 minutos bloqueiam todo login daquele IP, também com a senha certa (`entrar.ts:41` e `:42`, provado pelo e2e: "30 falhas pelo mesmo IP bloqueiam até a senha certa"). Num ITSM vendido a empresas, quase todo mundo entra pelo mesmo IP de saída do escritório ou da VPN. Uma pessoa de dentro, ou uma máquina infectada, mantém o escritório inteiro fora com 2 senhas erradas por minuto: a tentativa barrada não conta (`entrar.ts:43`), então o bloqueio dura enquanto a pessoa mantiver o ritmo. Sem ataque, 30 senhas erradas numa segunda-feira de manhã numa empresa grande também bastam. A divergência 8 da spec diz que "um escritório atrás de um IP só não é bloqueado pelos logins certos", mas é bloqueado pelos errados dos outros.
2. **`desconhecido` (baixa, a verificar).** Sem cabeçalho de IP válido, todos dividem `login_falha_ip:desconhecido` (`lib/seguranca/ip.ts:34`, `entrar.ts:31`): 30 falhas de qualquer um bloqueiam o login de todos. Na Vercel o cabeçalho existe sempre (a verificar, desvio 5); localmente o `next start` dá `127.0.0.1` (sonda: chave `login_falha_ip:127.0.0.1`), e não cheguei ao balde comum. Atrás de outro proxy (CDN na frente da Vercel), o IP é o da borda e vale o item 1 em escala maior.
3. **Cabeçalho forjado fora da Vercel (baixa).** `ipDoCliente` aceita `x-vercel-forwarded-for` do cliente quando nada o sobrescreve (o próprio e2e troca de IP assim): quem roda fora da Vercel troca de chave a cada tentativa (burla) ou usa o IP de um escritório (bloqueio direcionado). Já registrado em `lib/seguranca/ip.ts:9` e `:10`.
4. **IPv6 (baixa).** A chave é o endereço inteiro (`lib/dados/limite.ts:49` a `:54`); quem tem um /64 troca de endereço a cada tentativa e nunca enche o balde.
5. **Auth direto (baixa, a verificar).** Os limites do app não valem para quem chama o `/token` e o `/factors/.../verify` do Auth direto com a chave publishable; sobram os limites do próprio Auth, que, para as chamadas vindas do servidor, veem o IP de saída da Vercel e não o da pessoa (linha de base §7, a conferir no painel).

Correção sugerida: bloquear por IP só quem erra contra muitas contas diferentes (contar e-mails distintos por IP, não falhas) ou, ao estourar, pedir uma prova adicional (desafio) em vez de recusar a senha certa; normalizar IPv6 em /64 na chave; com IP desconhecido, não aplicar o bloqueio por IP e registrar o evento, em vez de criar um interruptor global. Registrar na P-260 o efeito no escritório e escolher o número com a administração do cliente.

### Achado 4 (baixa): o GET de `/configurar-segundo-fator` cadastra e remove fatores

Cada carga da página remove os TOTP não verificados e cadastra outro (`lib/casos-de-uso/autenticacao/cadastrar-segundo-fator.ts:41` a `:45`, chamado por `app/(acesso)/configurar-segundo-fator/page.tsx:110`). Sonda: dois GET seguidos da Rita deixam um fator não verificado, o novo.

- Uma navegação de outro site (GET de topo, com o cookie `SameSite=Lax`) troca o segredo de quem está no meio do cadastro: o QR já lido no celular deixa de valer ("O cadastro expirou").
- Se o Auth real recusar o `unenroll` em aal1 (a verificar, PEND-212), a falha só vai ao log (desvio 6) e os fatores se acumulam até `too_many_enrolled_mfa_factors` (`node_modules/@supabase/auth-js/dist/module/lib/error-codes.d.ts:6`): a partir daí a página mostra "Não foi possível preparar o cadastro" para sempre, e quem tem MFA exigido não entra.

Correção sugerida: reaproveitar o fator não verificado recente (por exemplo, menos de 10 minutos) em vez de cadastrar outro a cada GET, ou cadastrar num POST ("Gerar o código"); tratar o acúmulo de não verificados como estado de erro com orientação.

### Achado 5 (baixa): cadastro do fator sem trilha nem aviso

O cadastro e a remoção de fator não gravam evento (`registrarEventoDeAcesso` só aceita `login`, `acesso_negado_administracao` e `sessoes_encerradas_outros`, `lib/dados/autenticacao.ts:437`) nem avisam a pessoa. Quem tem só a senha de uma conta com MFA exigido e ainda sem fator cadastra o próprio aplicativo, sobe a aal2, e o Auth encerra as outras sessões da dona (`lib/types.d.ts:1382` do auth-js); ela não fica sabendo por quê. O primeiro cadastro é confiança no primeiro uso (aceitável), mas em N3 precisa de rastro.

Correção sugerida: `segundo_fator_cadastrado` na lista fechada da auditoria e o aviso `conta.seguranca` por `privado.avisar_seguranca_da_conta` (com a janela de 10 minutos), como as outras mudanças de conta.

### Achado 6 (baixa): limite de códigos sem escalonamento

10 códigos por 15 minutos dão cerca de 960 tentativas por dia por pessoa, sem bloqueio crescente. Com a janela de tolerância do TOTP (o código vizinho também vale, a conferir no Auth), a chance de acertar passa de 0,2% por dia para quem já tem a senha. O Auth tem limite próprio de verificação, mas vê o IP do servidor (achado 3, item 5).

Correção sugerida: bloqueio crescente por pessoa (por exemplo, depois de 3 janelas estouradas, 24 horas e aviso à pessoa e à administração) e registro do estouro na trilha.

### Achado 7 (baixa): fidelidade da TELA-007 e da TELA-006

Capturas da sonda lado a lado com 73:10009 (1280 claro) e 117:47984 (360 escuro):

- A chave aparece corrida (`JBSWY3DP...`); o quadro agrupa de quatro em quatro (`JBSW Y3DP EHPK ...`), o que ajuda quem digita no celular. "Copiar chave" fica abaixo da chave; no quadro, ao lado (1280).
- O campo do código não tem o placeholder `000 000` nem a ajuda "O código muda a cada 30 segundos." (`components/acesso/formulario-cadastro-fator.tsx:71` a `:85`).
- A nota "Se você perder ou trocar de celular..." é uma faixa com caixa (`Faixa tom="informacao"`, `app/(acesso)/configurar-segundo-fator/page.tsx:137`); no quadro é uma linha de legenda com ícone, sem caixa.
- Os títulos dos passos usam `t-titulo-4`, maiores que os do quadro (corpo em negrito).
- O quadro escuro desenha o QR invertido (módulos claros sobre fundo escuro); a implementação mantém fundo branco nos dois temas. Melhor para a leitura pela câmera: registrar como divergência, não corrigir.
- O apoio sem o nome da instalação é a divergência 7 declarada.
- TELA-006: o quadro 33:949 não tem a caixa da política nem o link "Ler a política de privacidade"; a implementação tem os dois (RF-G05), sem constar nas divergências da seção 8.

Conferem: TELA-005 (33:788) em título, apoio com quem convidou e a instalação, e-mail travado com a ajuda, placeholders, regra, caixa e botão; o link da política fora do rótulo é o desvio 3; o painel sem o nome da instalação é a divergência 4 da 0018. Convite inválido (33:862): ícone, título, texto e "Voltar para o login" iguais.

Correção sugerida: agrupar a chave só na exibição (o botão copia sem espaços), placeholder e ajuda do campo, nota como legenda; listar a caixa da política da TELA-006 e o QR claro no escuro nas divergências.

### Achado 8 (baixa): o IP do aceite vem de quem chama

`public.registrar_aceite_da_politica(p_ip, p_id_correlacao)` grava o `p_ip` recebido (`supabase/migrations/20261218100000_cria_leitura_do_convite_e_aceite_da_politica.sql:51` e `:77`). Pela Data API, o convidado chama a RPC com qualquer IP, e é a única linha que prova o consentimento. É o mesmo padrão das outras RPCs de acesso, e o AGENTS.md diz que fato que decide segurança nunca vem de parâmetro. A política também não tem versão gravada (questão 4, PEND-213 proposta).

Correção sugerida: anotar na trilha que o IP é declarado (ou ler o IP do cabeçalho da requisição da Data API, a verificar) e gravar a versão do documento aceito.

### Achado 9 (baixa): `primeiro_administrador` vale para qualquer administrador antes do bootstrap

`ler_meu_convite` devolve `primeiro_administrador` para toda conta com papel de administrador e troca pendente enquanto `bootstrap_concluido_em` for nulo (`20261218100000_...sql:38` e `:39`), não só para a de origem `seed`. Dois administradores convidados antes do primeiro aceite veem os dois a TELA-006 ("Você é a primeira pessoa administradora"). Com o achado 1, o caso deixa de ser raro.

Correção sugerida: exigir também `p.origem = 'seed'` no cálculo, com verificação no CNV.

### Achado 10 (baixa): documentação e registro (R13)

- ADR 0044 com **Status: Aceita** (`docs/00-controle/registro-de-decisoes/0044-link-de-convite-e-senha-montado-pelo-feedsm.md:5`), registrada em `0e15653`; a spec diz "ADR 0044 proposta" (seção 8, item 1) e, na seção 12, que `docs/00-controle` "não são editados". É o N3 da revisão da 0018 de novo: a spec precisa dizer o que foi registrado e por pedido de quem.
- A decisão 3 da ADR 0044 diz que o aceite exige "`invite` recente no `amr`"; o código aceita `invite` ou `recovery` (`lib/sessao.ts:166` a `:168`, RF-G03).
- O TSDoc das páginas cita quadros que não são os da spec: `app/(acesso)/aceitar-convite/page.tsx:3` (33:828 e 33:934; a spec e o documento de telas dizem 33:827 e 33:949) e `app/(acesso)/configurar-segundo-fator/page.tsx:2` e `:3` (73:10191; a spec diz 73:10009).
- O desvio 8 diz que a página de convite inválido não tem quadro próprio, mas 33:862 e 33:886 existem e a página segue o 33:862.
- A seção 9 diz que cada barreira tem teste que falha sem ela; a do achado 1 não tem nem a barreira.

## 3. O que conferi e está certo

- **Aceite com sessão comum, de outra pessoa ou vencida, pela TELA-005:** `aceitarConvite` (`app/_acoes/autenticacao.ts:133` e `:134`) e a página (`app/(acesso)/aceitar-convite/page.tsx:55` a `:60`) exigem troca pendente, origem de convite e link recente; a sonda confirma "Este convite não vale mais" com o `invite` de 20 minutos e de 30 dias. Sessão de senha (Carla) sem troca pendente segue para o destino. O furo é só a TELA-008 (achado 1).
- **Reaproveitar o link:** depois do aceite a troca pendente zera, e `destinoDoLink` (`lib/dominio/autenticacao.ts:167` a `:171`) recusa o `invite` de conta sem convite pendente e encerra a sessão; um só uso do `token_hash` no Auth fica a verificar (PEND-212).
- **Trocar a senha de conta que não é convite pela TELA-005:** a conta pendente de outra origem vai à TELA-008 (`page.tsx:57`), e a ação dá 403.
- **Cadastrar fator para quem já tem:** `prepararCadastro` e `concluirCadastro` recusam com fator verificado e com a lista em falha (falha fechada); sonda: Marcos em aal1 em `/configurar-segundo-fator` recebe `307 /confirmar-segundo-fator` e continua com um fator. Que o Auth recuse o `enroll` em aal1 de quem já tem fator verificado (chamada direta) fica a verificar.
- **Remover fator de outra pessoa:** o id vem de `listFactors` da própria sessão; nenhum id chega pelo formulário; o `unenroll` vai com o token da pessoa.
- **RPCs `security definer`:** as duas com `search_path = ''`, sem execução para `public` e `anon`, identidade só por `auth.uid()`, `privado.usuario_ativo()` e a conta pendente de convite; `ler_meu_convite` sem parâmetro. Ressalvas nos achados 8 e 9.
- **Segredo TOTP e QR:** a página responde `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`; o segredo está no HTML (é a tela), a `uri` `otpauth` não; o log do `next start` da sonda não tem o segredo nem `otpauth`. O QR passa por `imagemDoQr` (prefixo, `<svg`, tamanho) e vai como `<img>` com `data:` recodificado: o SVG não entra no DOM. A chave é conferida como base32.
- **CSRF:** as ações novas são Server Actions, com a conferência de Origin do Next; `next.config.ts` continua sem `serverActions` nem `allowedOrigins`, como na reconferência da 0018 (onde a sonda deu 500 com Origin de outro site). "Voltar para o login" e "Sair" são POST.
- **`voltar`:** as páginas novas e `aceitarConvite` passam a volta por `destinoDeVolta` e `destinoOuInicio` (`app/(acesso)/aceitar-convite/page.tsx:54` e `:56`, `app/(acesso)/configurar-segundo-fator/page.tsx:108` e `:112`, `app/_acoes/autenticacao.ts:146`), com o ponto fixo provado na reconferência da 0018; `aceitar-convite` entrou em `TELAS_DE_ENTRADA`. Não rodei ataques HTTP de volta nestas duas páginas.
- **R4:** `EmailOtpType` com `'invite'` (`lib/types.d.ts:743`); `listFactors` com `all` (`lib/types.d.ts:1103`); `mfa.enroll` e o prefixo `data:image/svg+xml;utf-8,` do `qr_code` (`GoTrueClient.js:4953` e `:4954`); `AMRMethods` sem `invite` nem `recovery` (`lib/types.d.ts:316`), registrado como a verificar (PEND-212).
- **Acessibilidade (sonda própria):** convite, primeiro administrador, convite inválido, cadastro do fator e `/confirmar-acesso` com `type=invite`, em 320, 360 e 1280, claro e escuro: axe sem violação, rolagem lateral 0, nenhuma violação de CSP, foco inicial na senha (convite) e no código (cadastro). As caixas de seleção medem 20 por 20, dentro do rótulo `label.opcao`, que é o alvo.
- **R17:** a busca de travessão não acha nada; `npm run scan` limpo.
- **Testes:** `npm test`: 82 arquivos, 1573 casos, todos passam. e2e: 1726 verificações, 0 falha. `npm run db:ensaio`: `TOTAL=2229 PASSOU=2229 FALHOU=0` (convite 16 de 16). `npm run db:ensaio:regressao`: as trinta provas pegam o furo. Os números conferem com `AGENTS.md`, `README.md` e `CHANGELOG.md`.

## 4. Comandos para repetir

```bash
npm ci && npm test
NODE_PATH=/opt/node-tools/node_modules npm run test:e2e
npm run db:ensaio && npm run db:ensaio:regressao
# Achado 1, com o build do e2e no ar e um cookie de sessão da Letícia (origem convite,
# troca pendente) emitido pelo Supabase falso com o `invite` no `amr` de 30 dias:
#   GET /aceitar-convite -> "Este convite não vale mais"
#   GET /trocar-senha    -> 200 "Crie a sua senha"; "Salvar e continuar" -> /portais/ti, nenhum aceite gravado
# Achado 2b, num Postgres com public.eventos_limite: 40 psql em paralelo com
#   with nova as (insert ... values ('segundo_fator:sonda') returning 1), espera as (select pg_sleep(1))
#   select (select count(*) ...) + (select count(*) from nova) from espera
#   -> as 40 respondem 1
```

## 5. Reconferência (0.18.1)

- Papel: o mesmo revisor das seções 1 a 4. Não escrevi as correções; conferi e não corrigi código, spec nem `docs/00-controle`.
- Data: 12/12/2026.
- Objeto: ponta `836b36e` (versão 0.18.1), commits `89230f5` e `2af9a0a` (migrações `20261218100100` a `20261218100400`, `senhaSoPeloConvite`, `privado.reservar_tentativa_de_limite`, `chaveDoIp`, `iniciarCadastro`, `public.registrar_segundo_fator_cadastrado`, Provas 31 a 33, ENT01 a ENT03, CNV03c, CNV07) e a emenda da ADR 0044 em `836b36e`.
- Método:
  - `npm ci`; `npm test`; `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e`; `npm run db:ensaio`; `npm run db:ensaio:regressao` (sozinho, sem build nem rajada em paralelo, por causa das verificações com `dblink` e prazo); a busca de travessão do AGENTS.md.
  - Banco próprio da sonda: Postgres 16 com `qa/banco/stubs.sql`, as 75 migrações e `qa/banco/helpers.sql`, para chamar as RPCs como `authenticated` com os claims à escolha (a "RPC direto") e para servir de `POSTGRES_URL` às duas instâncias da sonda (o limitador precisa de `privado.reservar_tentativa_de_limite`).
  - Sonda HTTP refeita sobre o build do e2e: cópia do Supabase falso ATUAL (`tests/e2e/supabase-falso.mjs` da `836b36e`, com a recusa de `concluir_definicao_de_senha` e a RPC da trilha do fator), mais 300 ms no `/token` por senha e um contador de chamadas; duas instâncias `next start` (portas 3999 e 3998) no mesmo banco; Chromium do Playwright; axe-core 4 (WCAG 2.2 AA e boas práticas) e o evento `securitypolicyviolation`.
  - Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura: os sete quadros que a seção 1 não comparou (33:827, 33:886, 33:1000, 73:10098, 117:47950, 73:10182 e 73:10274).

### 5.1 Parecer

**Aprovado com ressalvas.** O achado alto está fechado nas quatro portas do app e no banco, e a rajada paralela não passa do limite, nem numa instância nem em duas. Nenhum achado novo é alto ou médio. Restam ressalvas baixas: três achados antigos corrigidos só em parte (3, 6 e 9), a fidelidade da TELA-007 com uma classe morta, e cinco achados novos baixos.

| Achado | Situação |
| --- | --- |
| 1 (alta) senha do convite por `/trocar-senha` | Corrigido |
| 2 (média) limite com corrida | Corrigido |
| 3 (média) escritório e chave do IP | Em parte (a decisão do número é da P-264) |
| 4 (baixa) GET cadastra fator | Corrigido |
| 5 (baixa) cadastro sem trilha | Corrigido, com a ressalva da PEND-218 |
| 6 (baixa) códigos sem escalonamento | Em parte |
| 7 (baixa) fidelidade da TELA-007 e da TELA-006 | Em parte |
| 8 (baixa) IP do aceite | Corrigido (a versão da política segue na PEND-213) |
| 9 (baixa) `primeiro_administrador` | Em parte |
| 10 (baixa) documentação | Em parte |

### 5.2 Testes

- `npm test`: 82 arquivos, 1588 testes, todos passam.
- e2e: `1805 verificações, 0 falha(s)`.
- `npm run db:ensaio`: `TOTAL=2248 PASSOU=2248 FALHOU=0` (`convite: 24 de 24`, `entrada: 11 de 11`).
- `npm run db:ensaio:regressao`: as 33 provas passam; as novas pegam exatamente o que dizem:
  - `Prova 31 ... falharam: CNV02a CNV02b CNV05a CNV05b CNV05e`
  - `Prova 32 ... falharam: CNV07a CNV07b CNV07c CNV07d CNV07e CNV07g`
  - `Prova 33 ... falharam: ENT02a ENT02b`
- R17: a busca de travessão do AGENTS.md não acha nada.
- Os números conferem com `AGENTS.md`, `README.md` e `CHANGELOG.md` (1588, 1805, 2248, trinta e três provas).

### 5.3 Achado por achado

**1. Corrigido.** As quatro portas mandam a conta de convite ou seed pendente a `/aceitar-convite` antes de gravar qualquer coisa: as páginas (`app/(acesso)/trocar-senha/page.tsx:25`, `app/(acesso)/redefinir-senha/page.tsx:24`) e as ações (`app/_acoes/autenticacao.ts:114` e `:163`), antes de `definirSenha` (`:118` e `:167`). `git grep definirSenha` não acha outra porta (a terceira chamada é `aceitarConvite`, `:148`). No banco, `public.concluir_definicao_de_senha` (`supabase/migrations/20261218100100_exige_aceite_na_senha_do_convite.sql:61` a `:84`) exige o motivo `convite`, a linha `politica_aceita` e `invite` ou `recovery` recente no `amr`.

Sonda da Letícia (convite) e da Ana (seed) por GET, com `invite` recente, de 20 minutos, de 30 dias, `recovery` recente e sessão de senha:

```
Letícia [invite 30 dias]  /aceitar-convite "Este convite não vale mais" | /trocar-senha -> /aceitar-convite "Este convite não vale mais" | /redefinir-senha -> /aceitar-convite "Este convite não vale mais"
Letícia [invite recente]  /trocar-senha -> /aceitar-convite "Boas-vindas, Letícia" | /redefinir-senha -> /aceitar-convite "Boas-vindas, Letícia"
Ana [invite 30 dias]      /trocar-senha -> /aceitar-convite "Este convite não vale mais" | /redefinir-senha -> idem
Ana [senha]               as três -> /aceitar-convite "Este convite não vale mais"
```

Ações direto (o formulário desenhado para o Pedro em `/trocar-senha` e para a Carla em `/redefinir-senha`, o cookie trocado pelo da Letícia ou da Ana antes do envio):

```
ação de /trocar-senha    com Letícia 30 dias: POST=200 url=/aceitar-convite trocaPendente=true aceites=0
ação de /redefinir-senha com Letícia 30 dias: POST=200 url=/aceitar-convite trocaPendente=true aceites=0
ação de /trocar-senha    com Letícia recente: POST=200 url=/aceitar-convite trocaPendente=true aceites=0
ação de /trocar-senha    com Ana 30 dias:     POST=200 url=/aceitar-convite trocaPendente=true aceites=0
ação de /redefinir-senha com Ana 30 dias:     POST=200 url=/aceitar-convite trocaPendente=true aceites=0
```

RPC direto, no banco das migrações, como `authenticated`, conta de convite pendente com `invite` de 30 dias no `amr`:

```
concluir_definicao_de_senha('convite')         -> 42501 senha do convite sem o link recente
concluir_definicao_de_senha('primeiro_acesso') -> 42501 senha do convite fora do aceite
concluir_definicao_de_senha('recuperacao')     -> 42501 senha do convite fora do aceite
troca_de_senha_pendente continua true
```

A senha gravada direto no Auth pelo `updateUser` continua possível e prende a conta ao aceite (PEND-223, risco aceito). Ver o achado novo N1 sobre o aceite.

**2. Corrigido.** `privado.reservar_tentativa_de_limite` (`20261218100300_...sql:40` a `:70`) trava a chave e conta num comando; `permitir` e `reservar` passam por ela (`lib/dados/limite.ts:117` a `:146`); o login reserva o IP antes do Auth (`lib/casos-de-uso/autenticacao/entrar.ts:42`).

SQL, 40 conexões ao mesmo tempo na mesma chave, máximo 10 (antes: 40 aceitas):

```
segundo_fator:sondaZ        conta_excedente=true:  cabe=10 nao_cabe=30 erros=0 totais=[1..40]
login_falha_ip:198.51.100.9 conta_excedente=false: cabe=10 nao_cabe=30 erros=0 (10 linhas gravadas)
```

App, duas instâncias no mesmo banco, 95 falhas semeadas no IP, 40 logins errados em paralelo (20 por instância, e-mails distintos, Auth falso com 300 ms):

```
IPv4 203.0.113.50:                 Auth=5 credenciais=5 barrados=35 indisponivel=0 contador=100
IPv6, 40 endereços do mesmo /64:   Auth=5 credenciais=5 barrados=35 indisponivel=0 contador=100
```

Devolução da reserva: só o login certo, o barrado pelo e-mail e a falha do limitador devolvem, cada um a própria reserva, pelo id e pela chave (`entrar.ts:46`, `:52`, `:64` e `:79` a `:86`); nenhum id vem do cliente, e a tentativa que chega ao Auth e falha fica. Sonda:

```
99 falhas, Carla com a senha certa: entra; contador=99 (a reserva voltou, nada a menos)
uma falha:                          contador=100
Carla com a senha certa:            "Muitas tentativas"; contador=100
```

Não achei como um atacante devolva reserva alheia nem baixe o contador. A espera de 2 s: a trava dura um comando (contar e gravar), e ninguém de fora a segura entre comandos. Com 200 conexões numa chave inchada a 200 mil linhas (contagem de 15 ms), as 200 terminaram em 3 s sem `55P03`; e o `55P03`, se vier, cai na própria chave inundada, que já estaria bloqueada. Numa instância, o login da Carla levou 372 ms sozinho e 355 ms durante 60 logins na chave `login:alvo` da mesma instância: a fila da conexão única não se notou. Escala real da Vercel segue a verificar.

**3. Em parte.** Corrigido: o IPv6 conta pelo /64 (`lib/seguranca/ip.ts:50` a `:62`; `2001:db8:0:1::5` e `2001:DB8:0:1:ffff:ffff:ffff:ffff` dão `2001:db8:0:1::/64`, `::ffff:203.0.113.7` dá o IPv4) e o login sem IP não cria o balde comum (`entrar.ts:38` e `:39`, log `autenticacao.ip_desconhecido`). Fica o efeito no escritório, só com o número maior (P-264, 100 em 15 minutos): pelo app, 100 senhas erradas de 20 pessoas diferentes num IP, depois a Carla com a senha certa:

```
Auth=100 contador=100 carla=muitas /entrar
```

Uma pessoa de dentro mantém o escritório fora com cerca de 7 senhas erradas por minuto. A sugestão de contar e-mails distintos ou pedir desafio não foi adotada; a P-264 registra a escolha, e a decisão é do PO e do cliente. Também fica: quem tem um /56 ou um /48 (comuns em provedores e em túneis gratuitos) troca de /64 a cada tentativa; `recuperar_ip`, `tique_ip` e `saude_ip` ainda usam `desconhecido` (PEND-220); a API e o webhook ainda leem e depois contam (PEND-222).

**4. Corrigido.** O GET só lê (`prepararCadastro`, `lib/casos-de-uso/autenticacao/cadastrar-segundo-fator.ts:51` a `:55`); cadastrar e remover só pelo POST "Começar" (`iniciarCadastro`, `:63` a `:78`; ação `comecarCadastroDoSegundoFator`, `app/_acoes/autenticacao.ts:189`). Sonda com a Rita (MFA exigido, sem fator):

```
dois GET e um clique vindo de outro site: 200, cache "private, no-cache, no-store, max-age=0, must-revalidate", fatores=0
"Começar" pelo botão:                     POST 200, cache "no-cache, no-store, max-age=0, must-revalidate", fatores=["unverified"]
"Começar" reenviado com Origin de fora:   500, sem o segredo na resposta, fatores 1 -> 1
código certo "123 456":                   /portais/ti, fatores=["verified"], trilha=1
```

O log das instâncias não tem o segredo nem `otpauth`. Com o `unenroll` recusado pelo Auth real (PEND-212), o "Começar" que falha mostra "Não foi possível preparar o cadastro..." com orientação; o acúmulo até `too_many_enrolled_mfa_factors` continua a verificar num projeto.

**5. Corrigido, com ressalva.** `public.registrar_segundo_fator_cadastrado` (`20261218100400_...sql:36` a `:75`) grava a trilha e avisa por `privado.avisar_seguranca_da_conta`. RPC direto:

```
aal1 com totp no amr:                  false
aal2 só com password no amr:           false
aal2 com totp de 301 s:                false
aal2 com totp, sem session_id:         false
aal2 com totp recente (login comum de quem JÁ tinha fator): true
repetir na mesma sessão:               false
outra sessão:                          true
2 linhas na trilha, 2 avisos no app, e-mails conta.seguranca: pendente, suprimida
```

Quem não tem aal2 não forja a linha. Quem tem fator e entra com ele grava, pela Data API, um "segundo fator cadastrado" falso por sessão, com aviso a si mesmo (o e-mail tem a janela de 10 minutos). Está declarado no cabeçalho da migração e na PEND-218; baixo, porque o aviso só vai à própria pessoa, mas a trilha de N3 passa a ter linha que não aconteceu.

**6. Em parte.** O teto de 50 códigos por dia existe (`LIMITES.segundoFatorDia`, `lib/casos-de-uso/autenticacao/verificar-segundo-fator.ts:26` e `:27`), e o acerto não o zera. Não há bloqueio crescente, aviso à pessoa ou à administração nem linha na trilha do estouro (só o log `autenticacao.segundo_fator_limitado`). Ver N2.

**7. Em parte.** Corrigidos: a chave em grupos de quatro (só na tela; o botão copia sem espaços), o exemplo `000 000`, a ajuda "O código muda a cada 30 segundos.", a nota como legenda com ícone, os títulos dos passos em `t-corpo-g-forte`, e as divergências 9 a 11 (caixa da política na TELA-006, QR claro no escuro, "Começar"). Ver N3 e N5.

**8. Corrigido.** `registrar_aceite_da_politica` grava IP nulo (`20261218100200_...sql:79` e `:80`); a sonda chamou com `p_ip` `198.51.100.1` e a trilha ficou com `ip=null`. A versão da política segue na PEND-213; `concluir_definicao_de_senha` e `registrar_evento_de_acesso` ainda gravam o `p_ip` de quem chama (PEND-219).

**9. Em parte.** A leitura está certa: `ler_meu_convite` só diz `primeiro_administrador` para a origem `seed` (`20261218100200_...sql:38` a `:41`; sonda: administrador de origem `convite` lê `false`; CNV03c). A escrita não acompanhou: `concluir_definicao_de_senha` conclui o bootstrap para qualquer administrador com o motivo `convite` (`20261218100100_...sql:101` a `:104`). RPC direto, administrador de origem `convite`, com o aceite e o link recente, `bootstrap_concluido_em` nulo:

```
ler_meu_convite.primeiro_administrador: false
concluir_definicao_de_senha('convite'): true   (bootstrap concluído)
```

A tela diz que ela não é a primeira, e o banco a registra como quem concluiu o bootstrap. Baixo: só acontece com um administrador convidado antes do aceite do `seed`.

**10. Em parte.** Corrigidos: o TSDoc das páginas (`app/(acesso)/aceitar-convite/page.tsx:3`, `app/(acesso)/configurar-segundo-fator/page.tsx:2` e `:3`), o desvio 8, a tabela de barreiras da seção 13 (com a TELA-008, a TELA-004 e as Provas 31 a 33) e a emenda da ADR 0044 (`invite` ou `recovery`), registrada em `836b36e`. Restam:

- A spec ainda chama a ADR de proposta e a emenda de "proposta no relatório", embora as duas estejam registradas: `specs/0019-convite-segundo-fator-e-limites-de-entrada.md:113` ("a emenda vai proposta no relatório da 0.18.1"), `:165` e a questão 2 (`:198`, "a ADR 0044 proposta").
- `AGENTS.md:135` ainda diz que o portão de `/aceitar-convite` é "`invite` recente no `amr`"; o código e a emenda aceitam `invite` ou `recovery` (a armadilha seguinte, sobre `senhaSoPeloConvite`, já diz os dois).

### 5.4 Achados novos

| N | Severidade | Achado |
| --- | --- | --- |
| N1 | Baixa | O aceite da política é gravável com a sessão de convite vencida |
| N2 | Baixa | O teto do dia prende a dona por 24 horas depois do ataque, sem desbloqueio |
| N3 | Baixa | `sm:flex-row` é classe morta: "Copiar chave" nunca fica ao lado da chave |
| N4 | Baixa | O campo do código é limpo depois do erro; os quadros mantêm o valor |
| N5 | Baixa | O e-mail travado da TELA-005 e da TELA-006 não tem a aparência de travado dos quadros |

**N1 (baixa): o aceite da política é gravável com a sessão de convite vencida.** `public.registrar_aceite_da_politica` (`20261218100200_...sql:52` a `:83`) confere a sessão, a troca pendente e a origem, mas não o link recente, e devolve `true` sem gravar quando a linha já existe. RPC direto com o `invite` de 30 dias: `registrar_aceite_da_politica -> true`, trilha `politica_aceita/ip=null`. Quem acha a sessão abandonada grava o consentimento no lugar da pessoa; quando ela aceitar de verdade, nada é gravado, e a única prova do consentimento da LGPD é a linha da sessão abandonada. A senha continua barrada (achado 1). Correção sugerida: a mesma janela do `amr` de `concluir_definicao_de_senha` também no aceite, com verificação no CNV e prova.

**N2 (baixa): o teto do dia prende a dona por 24 horas depois do ataque.** As duas chaves do código usam `permitir`, que conta também a tentativa barrada (`verificar-segundo-fator.ts:26` e `:27`). Sonda: 50 tentativas semeadas, o Marcos com o código certo recebe "Muitas tentativas hoje..." e o contador vai a 51. Quem tem a senha mantém a dona fora do segundo fator enquanto insistir, e ela fica fora por até 24 horas depois da última tentativa (antes da 0.18.1, 15 minutos). Não há desbloqueio pela administração nem passo no `docs/manutencao.md` (`git grep segundo_fator_dia` só acha o caso de uso). Correção sugerida: a chave do dia com a reserva que não conta o excedente (como `login_falha_ip`), aviso à pessoa e à administração no estouro, e um desbloqueio administrativo com trilha.

**N3 (baixa): classe morta na TELA-007.** `components/acesso/formulario-cadastro-fator.tsx:90` usa `sm:flex-row sm:items-center sm:gap-4`, mas `app/globals.css:373` zera a quebra `sm` (`--breakpoint-sm: initial`); a captura de 1280 mostra "Copiar chave" abaixo da chave, e o quadro 73:10009 (e 73:10098, 73:10182) a põe ao lado. O teste de tema não pega classe responsiva sem quebra. Correção sugerida: `md:` e uma verificação de que nenhum `sm:` sobra no código.

**N4 (baixa): o código digitado some depois do erro.** `formulario-cadastro-fator.tsx:58` a `:62` esvazia o campo e devolve o foco; os quadros de erro 73:10182 e 73:10274 mantêm `418 207` no campo com a mensagem abaixo. Esvaziar ajuda quem digita o código novo, mas é divergência não declarada: declarar na seção 8 ou seguir o quadro.

**N5 (baixa): e-mail travado sem a aparência de travado.** O campo é `disabled readOnly` (`components/acesso/formulario-aceitar-convite.tsx:51`), mas a 360 aparece com fundo branco e rótulo escuro, igual aos campos editáveis; os quadros 33:827 e 33:1000 o desenham com fundo cinza e rótulo e texto apagados. A ajuda ("O e-mail vem do convite e não pode ser trocado aqui.") avisa, e o axe não acusa. Correção sugerida: o estado `:disabled` do `.controle` com os tokens do handoff.

Informativo: depois do "Começar", o foco vai ao campo do código (passo 3); quem usa leitor de tela começa depois do QR e da chave. É o mesmo comportamento da 0.18.0 e não há quadro de foco; fica a anotação para a revisão humana.

### 5.5 Fidelidade: os sete quadros que faltavam

| Quadro | Tela | Conferência |
| --- | --- | --- |
| 33:827 | TELA-005, 360 | Título, apoio, ajuda do e-mail, placeholders, regra, caixa, botão e link no rodapé iguais. Divergem: o link "Ler a política de privacidade" fora do rótulo (desvio 3) e o e-mail sem o visual de travado (N5) |
| 33:886 | Convite inválido, 360 | Ícone, título, texto, "Voltar para o login" e o link da política no rodapé iguais |
| 33:1000 | TELA-006, 360 | Título, apoio, ajuda do e-mail, faixa "Recomendado..." com o fechar, caixa "Ativar a verificação em duas etapas agora" marcada e o botão "Criar senha e continuar" iguais. Divergem: a caixa e o link da política (divergência 9, P-268) e o e-mail (N5) |
| 73:10098 | TELA-007, 1280 escuro | Passos, chave em grupos, exemplo, ajuda, botão, legenda e "Sair e voltar para o login" iguais. Divergem: o QR claro (divergência 10, P-269), o "Começar" antes (divergência 11, P-270), "Copiar chave" abaixo (N3) e o apoio sem o nome da instalação (divergência 7) |
| 117:47950 | TELA-007, 360 claro | Igual, salvo o "Começar" e o apoio; a 360 "Copiar chave" fica abaixo da chave também no quadro |
| 73:10182 | TELA-007 com erro, 1280 | Mensagem "Código incorreto ou vencido..." com ícone, borda de erro e posição iguais; o campo vazio diverge (N4); "Copiar chave" abaixo (N3) |
| 73:10274 | TELA-007 com erro, 360 | Como o 73:10182, salvo "Copiar chave", que fica abaixo também no quadro |

### 5.6 Acessibilidade e CSP

Sonda própria em 320, 360 e 1280 px, claro e escuro (42 páginas): convite, primeiro administrador, convite inválido, cadastro do fator no início, com o QR depois do "Começar" e com o erro do código, e `/confirmar-acesso` com `type=invite`. Em todas: axe sem violação, rolagem lateral 0, nenhuma violação de CSP. Foco inicial na senha (convite e primeiro administrador) e no "Começar" (cadastro); depois do "Começar" e do erro, no código. As caixas de seleção medem 20 por 20, dentro do rótulo `label.opcao` (o alvo), como na 0.18.0.

### 5.7 Condições

- Nada impede a prévia.
- Antes do portão de release: N1 e N2 corrigidos ou como pendência com dono; a escolha do limite por IP (achado 3) confirmada pelo PO e pelo cliente; a conclusão do bootstrap só pela origem `seed` (achado 9) ou registrada como decisão.
- Baixas de tela (N3 a N5) e a documentação do achado 10 na próxima correção.

### 5.8 Comandos para repetir

```bash
npm ci && npm test
NODE_PATH=/opt/node-tools/node_modules npm run test:e2e
npm run db:ensaio && npm run db:ensaio:regressao
# RPC direto: banco com qa/banco/stubs.sql, as migrações e qa/banco/helpers.sql; claims com
#   select set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role', 'authenticated', 'aal', 'aal1',
#     'amr', json_build_array(json_build_object('method', 'invite', 'timestamp', extract(epoch from now())::bigint - 2592000)))::text, false);
#   set role authenticated; select public.registrar_aceite_da_politica(); select public.concluir_definicao_de_senha('convite');
# Reserva em paralelo: 40 psql ao mesmo tempo com
#   select * from privado.reservar_tentativa_de_limite('segundo_fator:sonda', 900, 10, true)  -> exatamente 10 com cabe
# Rajada pelo app: duas instâncias next start no mesmo banco, 95 linhas login_falha_ip:<ip> semeadas,
#   40 logins errados em paralelo com x-vercel-forwarded-for -> 5 chegam ao Auth, contador 100
```

## 6. Reconferência (0.18.2)

- Papel: o mesmo revisor das seções 1 a 5. Não escrevi as correções; conferi e não corrigi código, spec nem `docs/00-controle`.
- Data: 12/12/2026.
- Objeto: ponta `9e5ca2d` (versão 0.18.2), commits `dd70dad`, `e22e9aa`, `541f12c` e `2971a2d`: migrações `20261218100500` a `20261218100800`, `public.registrar_teto_do_segundo_fator`, `public.desbloquear_segundo_fator_usuario` (RPC, ação `desbloquearSegundoFatorUsuario` e RB-15), `lib/casos-de-uso/autenticacao/verificar-segundo-fator.ts`, o stub de `auth.mfa_factors`, CNV08, CNV09, ENT03e a ENT05 e as Provas 34 a 38 (e o ajuste das 31 e 32). As ressalvas conferidas são as da seção 5, registradas como PEND-218 e PEND-224 a PEND-228.
- Método:
  - `npm ci`; `npm test`; `NODE_PATH=/opt/node-tools/node_modules npm run test:e2e`; `npm run db:ensaio`; `npm run db:ensaio:regressao` (sozinho); a busca de travessão do AGENTS.md.
  - Banco próprio da sonda: Postgres 16 com `qa/banco/stubs.sql`, as 79 migrações e `qa/banco/helpers.sql`, chamando as RPCs como `authenticated` com os claims à escolha (a "RPC direto").
  - Sonda HTTP própria sobre o build do e2e: o Supabase falso da `9e5ca2d`, o Postgres do limite com a migração `20261218100300` e `next start`; Chromium do Playwright; axe-core com as marcas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` e `best-practice`, e o evento `securitypolicyviolation`. Contagem das linhas de `public.eventos_limite` depois de cada tentativa de código.
  - Figma `8BWZwPyLpRqwpVbzWirW8K`, só leitura: o quadro 73:10182.

### 6.1 Parecer

**Aprovado.** As seis pendências da seção 5 que cabiam à 0.18.2 estão corrigidas, cada correção do banco com prova que falha sem ela, e as Provas 31 e 32 continuam pegando o que pegavam depois das cópias novas. Nenhum ataque pedido passou. Ficam quatro achados novos baixos e informativos, nenhum que impeça a prévia ou o portão; a PEND-229 (escritório atrás de um IP) segue como decisão do Product Owner, fora desta reconferência.

| Pendência | Situação |
| --- | --- |
| PEND-218 (trilha do fator só com fator novo) | Corrigida (`auth.mfa_factors` real a verificar, PEND-230) |
| PEND-224 (bootstrap só pela origem `seed`) | Corrigida |
| PEND-225 (aceite só com o link recente) | Corrigida |
| PEND-226 (teto do dia, trilha, aviso e desbloqueio) | Corrigida (aviso à administração na PEND-232; tela na PEND-231) |
| PEND-227 (fidelidade da TELA-005 a 007) | Corrigida (resta o rótulo "Copiar chave" em duas linhas, N9) |
| PEND-228 (spec e AGENTS.md com a ADR e o portão) | Corrigida (uma frase antiga no AGENTS.md, N10) |

### 6.2 Testes

- `npm test`: 83 arquivos, 1594 testes, todos passam.
- e2e: `1825 verificações, 0 falha(s)`.
- `npm run db:ensaio`: `TOTAL=2267 PASSOU=2267 FALHOU=0` (`convite: 29 de 29`, `entrada: 25 de 25`).
- `npm run db:ensaio:regressao`: as 38 provas passam; as novas e as ajustadas pegam exatamente o que dizem:
  - `Prova 31 ... falharam: CNV02a CNV02b CNV05a CNV05b CNV05e` (as guardas tiradas também da cópia `20261218100600`, e a prova exige que o link recente continue nela, então a CNV05 falha pela guarda, não pelo link)
  - `Prova 32 ... falharam: CNV07a CNV07b CNV07c CNV07d CNV07e CNV07g CNV08a` (remove `20261218100100` e a cópia `20261218100500`; sem a segunda, a prova passaria no vazio)
  - `Prova 34 ... falharam: CNV08a`
  - `Prova 35 ... falharam: CNV09a CNV09b CNV09c`
  - `Prova 36 ... falharam: ENT03e ENT03f ENT03g`
  - `Prova 37 ... falharam: ENT04a`
  - `Prova 38 ... falharam: ENT05a ENT05b ENT05c`
- R17: a busca de travessão do AGENTS.md não acha nada.
- Os números conferem com `AGENTS.md`, `README.md` e `CHANGELOG.md` (83 e 1594, 1825, 79 migrações e 2267, trinta e oito provas).

### 6.3 Pendência por pendência

**PEND-224 (achado 9). Corrigida.** `public.concluir_definicao_de_senha` só conclui o bootstrap com `p_motivo = 'convite' and v_origem = 'seed'` e o papel de administrador (`20261218100500_...sql:91`); o resto é cópia da `20261218100100`. RPC direto, bootstrap aberto:

```
administrador de origem convite, aceite gravado, invite de 10 s: concluir('convite') -> false; senha_definida gravada; bootstrap_concluido_em continua nulo
administrador de origem csv, pendente:                         concluir('convite') -> 42501 motivo de convite fora do convite
a própria sessão muda perfis.origem para seed:                 permission denied for table perfis
```

CNV08a e CNV08b provam os dois lados; a Prova 34 tira só esta migração.

**PEND-225 (N1). Corrigida.** `public.registrar_aceite_da_politica` exige `invite` ou `recovery` no `amr` dos últimos 960 s (60 s de tolerância à frente), depois das guardas da conta e antes do "já aceitou" (`20261218100600_...sql:48` a `:60`): a sessão vencida não recebe nem o `true` do aceite repetido. RPC direto, conta de convite pendente:

```
invite de 30 dias:            42501 aceite sem o link recente
invite de 1000 s:             42501
otp recente:                  42501
password recente:             42501
invite com horário 1 h à frente: 42501
amr só com nomes ["invite"]:  42501
```

Nenhuma linha `politica_aceita` gravada por essas sessões. O falso do e2e confere a mesma janela.

**PEND-218 (achado 5). Corrigida, com a leitura real a verificar.** `public.registrar_segundo_fator_cadastrado` exige, além do aal2 com `totp` recente e `session_id`, um fator TOTP verificado da própria pessoa criado na última hora em `auth.mfa_factors`, e grava uma linha por sessão e por fator (`20261218100700_...sql:59` a `:78`). RPC direto: login comum de quem tem fator de 30 dias, aal2 e `totp` de 5 s, devolve `false` sem gravar; a sessão não grava em `auth.mfa_factors` (no stub, `permission denied`; no Auth real, a tabela não é exposta à Data API, a verificar). ENT03e a ENT03g cobrem o fator antigo, outra sessão com o mesmo fator e o fator não verificado. As colunas e enums reais e a leitura pelo dono das migrações ficam na PEND-230; sem ela, a RPC falha e só o log registra (o cadastro não muda). Ver N8 sobre o que a trilha não cobre.

**PEND-226 (N2 e achado 6). Corrigida.** No app, a janela curta (`permitir`) conta primeiro e, se barra, a chave do dia não é tocada; a do dia usa `reservar`, que não grava o excedente (`verificar-segundo-fator.ts:35` a `:42`). Sonda HTTP com o Marcos (TELA-002), contando as linhas depois de cada envio:

```
50 no dia, código errado:          "Muitas tentativas hoje..."; dia=50 curta=1
de novo:                           "Muitas tentativas hoje..."; dia=50 curta=2   (antes da 0.18.2: 51, 52...)
49 no dia, código errado:          "Código incorreto..."; dia=50
de novo:                           "Muitas tentativas hoje..."; dia=50
curta com 10, código errado:       "Muitas tentativas. Espere 15 minutos..."; dia=0 curta=11
50 no dia, código CERTO:           "Muitas tentativas hoje..."; dia=50
10 no dia, código certo:           entra no portal; dia=11 curta=0
```

Quem insiste depois do teto não o prolonga: o bloqueio acaba 24 horas depois das tentativas que o encheram, ou antes, pelo administrador.

No banco, `public.registrar_teto_do_segundo_fator` conta ele mesmo `segundo_fator_dia:<auth.uid()>` e só grava com 50 linhas (`20261218100800_...sql:55` a `:61`), uma vez por bloqueio. Forjar pela Data API (RPC direto):

```
insert em public.eventos_limite pela sessão:            permission denied (RLS sem política, sem grant)
privado.reservar_tentativa_de_limite pela sessão:       permission denied for function
registrar_teto com a chave vazia:                        false, nenhuma linha segundo_fator_bloqueado
```

A chave só leva o `sub` da própria sessão: ninguém enche nem registra o teto de outra pessoa. `public.desbloquear_segundo_fator_usuario` passa por `privado.exigir_administrador_aal2()` e recusa a própria conta:

```
administrador aal2 na própria conta (e com o uuid em maiúsculas): 42501 a própria conta
administrador aal1:                                                42501 não autorizado
não administrador aal2:                                            42501 não autorizado
sem sessão:                                                        42501 não autorizado
id inexistente:                                                    usuário não encontrado
outro administrador aal2:                                          {"tentativas_removidas": 50}, trilha com o ator
```

Travar a dona de novo: depois do desbloqueio, 50 tentativas novas gravam o segundo bloqueio e o segundo aviso (`segundo_fator_bloqueado` 2, `segundo_fator_desbloqueado_pelo_administrador` 1; também ENT05f). Quem tem a senha volta a travar em cerca de 75 minutos (10 por 15 minutos); o RB-15 manda tratar a conta como comprometida, encerrar as sessões e trocar a senha antes de desbloquear, que é o que fecha o laço. O aviso à administração no estouro não existe (PEND-232) e a tela do desbloqueio também não (PEND-231). Ver N7.

**PEND-227 (N3 a N5). Corrigida.** `md:flex-row` em `components/acesso/formulario-cadastro-fator.tsx:94`, o teste de tema recusa `sm:`, o campo do código não é mais esvaziado e `.controle:disabled` desenha o e-mail travado (`app/globals.css:569` e `:570`). Sonda:

```
"Copiar chave" a 768, 1024 e 1280 (claro e escuro): ao lado da chave, sem sobreposição, sem rolagem; alvo 56x44 a 768, 105x44 acima
"Copiar chave" a 320 e 360:                         abaixo da chave, alvo 107x44
código "000000" depois do erro:                     continua no campo, com o foco nele
e-mail travado, claro:  fundo rgb(238,240,243) contra rgb(255,255,255) da senha; texto e rótulo rgb(154,161,174)
e-mail travado, escuro: fundo rgb(10,13,18) contra rgb(24,28,36) da senha; texto e rótulo rgb(74,82,96)
```

Comparado com o quadro 73:10182: chave em duas linhas e "Copiar chave" ao lado, como no quadro; o código digitado com a mensagem abaixo, como no quadro. Diverge só o rótulo do botão, que no app quebra em duas linhas (N9).

**PEND-228 (achado 10). Corrigida.** A spec chama a ADR 0044 e a emenda de registradas (`specs/0019-...md:113`, `:165`, questão 2 em `:205`), e o `AGENTS.md` diz `invite` ou `recovery` no portão de `/aceitar-convite`. Ver N10.

### 6.4 Achados novos

| N | Severidade | Achado |
| --- | --- | --- |
| N6 | Baixa | O RB-15 não tem caminho para o administrador único |
| N7 | Baixa | O desbloqueio próprio (ENT05d) não tem prova de regressão |
| N8 | Baixa | A trilha do cadastro do fator depende de o app chamar a RPC |
| N9 | Informativo | "Copiar chave" quebra em duas linhas de 768 a 1280 |
| N10 | Informativo | A armadilha da 0.18.1 no AGENTS.md ainda aponta as cópias antigas |
| N11 | Informativo | O e-mail travado tem contraste de 2,3:1 (claro) e 2,5:1 (escuro) |

**N6 (baixa): o RB-15 não tem caminho para o administrador único.** O desbloqueio exige outro administrador em aal2 e recusa a própria conta, e o RB-15 proíbe apagar `public.eventos_limite` à mão. A primeira administradora (`seed`, MFA exigido) é justamente quem pode ser a única: travada, só espera as 24 horas, e quem tem a senha dela a trava de novo. O RB-09 (seção "se não há outro administrador ativo") aponta o procedimento de bootstrap, mas o RB-15 não o cita. Correção sugerida: uma linha no RB-15 com o caso do administrador único (RB-09, troca de senha pelo operador e, se o bloqueio precisar cair antes, o caminho com trilha).

**N7 (baixa): o desbloqueio próprio não tem prova.** A Prova 38 tira a guarda do administrador em aal2, e nenhuma prova tira a linha `if p_usuario = v_uid` (`20261218100800_...sql:95`); ENT05d passaria a falhar, mas nada no `provar-regressao.sh` exige isso. Na ação há `recusarPropriaConta` com teste unitário; no banco, a barreira só tem a verificação. Correção sugerida: uma prova que troca a linha por `if false then` e espera exatamente ENT05d.

**N8 (baixa): a trilha do cadastro do fator depende de o app chamar a RPC.** O registro e o aviso só acontecem quando a ação da TELA-007 chama `registrar_segundo_fator_cadastrado`. Quem tem a senha de uma conta sem fator verificado pode cadastrar e verificar um fator direto na API do Auth (`/factors`, que o Supabase aceita em aal1 quando não há fator verificado, a verificar num projeto, PEND-212) sem passar pelo app: não há trilha nem aviso, e a dona fica fora da TELA-007 ("quem já tem fator verificado não cadastra outro") até o "Redefinir MFA". Pressupõe a senha, por isso baixa. Correção sugerida: conciliar `auth.mfa_factors` com a trilha numa etapa do tique (a mesma leitura da PEND-230), com aviso à dona quando aparece fator sem linha, ou o gancho do Auth, a verificar.

**N9 (informativo): rótulo em duas linhas.** De 768 a 1280 o botão "Copiar chave" fica ao lado da chave, mas o rótulo quebra ("Copiar" / "chave"; 56 px de largura a 768, 105 px a 1280); no quadro 73:10182 ele fica numa linha. A chave quebrar em duas linhas é igual ao quadro.

**N10 (informativo): armadilha antiga no AGENTS.md.** A armadilha "Últimas cópias inteiras da 0.18.1" ainda diz "mudar uma exige partir dela" para `concluir_definicao_de_senha` (20261218100100) e `registrar_aceite_da_politica` (20261218100200), cujas cópias vigentes são agora 20261218100500 e 20261218100600. A armadilha seguinte, da 0.18.2, diz o certo; a anterior pede uma ressalva para não levar alguém à cópia velha.

**N11 (informativo): contraste do e-mail travado.** O texto do e-mail desabilitado mede 2,28:1 no claro e 2,47:1 no escuro. A WCAG 1.4.3 isenta componente inativo e o axe não acusa, e os tokens são os do handoff (`--texto-desabilitado`); mas o e-mail é a informação que a pessoa precisa conferir no convite. Fica para a revisão humana de design.

### 6.5 Acessibilidade e CSP

Sonda própria em 320, 360 e 1280 px, claro e escuro (36 páginas): TELA-005, TELA-005 com o erro da política, TELA-006, TELA-007 no início, com o QR e com o erro do código. Em todas: axe sem violação (WCAG 2.2 AA e boas práticas), rolagem lateral 0, nenhuma violação de CSP; 130 verificações, nenhuma falha. A TELA-007 com o QR também a 768 e 1024 px: sem rolagem lateral e sem sobreposição. O e2e do repositório cobre as mesmas telas nas seis variantes e passa.

### 6.6 Condições

- Nada impede a prévia nem o portão de release por esta reconferência.
- Seguem abertas, com dono no controle: PEND-229 (decisão do Product Owner e do cliente), PEND-230 (leitura real de `auth.mfa_factors`), PEND-231 a PEND-234 e as anteriores (PEND-212, 219 a 223).
- N6 a N8 na próxima correção, ou como pendência; N9 a N11 a critério do design e da documentação.

### 6.7 Comandos para repetir

```bash
npm ci && npm test
NODE_PATH=/opt/node-tools/node_modules npm run test:e2e
npm run db:ensaio && npm run db:ensaio:regressao
# RPC direto: banco com qa/banco/stubs.sql, as migrações e qa/banco/helpers.sql; claims com
#   select set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role', 'authenticated', 'aal', 'aal1',
#     'amr', json_build_array(json_build_object('method', 'invite', 'timestamp', extract(epoch from now())::bigint - 2592000)))::text, false);
#   set role authenticated; select public.registrar_aceite_da_politica();
#   insert into public.eventos_limite (chave) values ('segundo_fator_dia:' || <uuid>);   -> permission denied
#   select public.desbloquear_segundo_fator_usuario(<o próprio uuid>);                   -> 42501
# Teto pelo app: build do e2e, Supabase falso, Postgres do limite; cookie do Marcos em aal1 (cookiePara);
#   semear 50 linhas segundo_fator_dia:<sub>, enviar um código em /confirmar-segundo-fator -> "Muitas tentativas hoje", ainda 50 linhas
```
