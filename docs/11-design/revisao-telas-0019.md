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
