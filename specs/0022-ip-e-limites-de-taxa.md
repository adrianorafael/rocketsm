# Spec: IP de quem chama na trilha e limites de taxa por IP

| | |
| --- | --- |
| **Spec** | `0022-ip-e-limites-de-taxa` |
| **Status** | proposta. Não aprovada (G1, P-050): implementada a pedido do orquestrador, revisão pendente |
| **Autor** | squad da Fase 5 (desenvolvedor, que também escreveu a spec, os testes unitários e o ensaio, por pedido do orquestrador) |
| **Data** | 2026-12-18 |
| **Versão alvo** | a próxima depois da 0.20.11 (seção `## [Não lançado]` do CHANGELOG; a versão do `package.json` não muda aqui) |
| **Stack** | Next.js 16.5, postgres 3.4.10, Postgres 16 do ensaio. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Fechar as três pendências de IP e limite de taxa que a revisão da spec 0019 deixou abertas (`docs/11-design/revisao-telas-0019.md`, achados 3 e 8; spec 0019, seção das pendências; P-264 a P-274):

1. **PEND-219.** `public.concluir_definicao_de_senha` e `public.registrar_evento_de_acesso` gravam na trilha o `p_ip` que vem de quem chama. A Data API aceita qualquer valor: quem tem sessão chama a RPC direto e põe na trilha o IP de outra pessoa.
2. **PEND-220.** `recuperar_ip`, `tique_ip` e `saude_ip` usam a chave comum `desconhecido` quando o IP não veio: qualquer um enche o balde e barra todos. `tique_ip` e `saude_ip` também contam o IPv6 por endereço, não pelo /64.
3. **PEND-222.** O bloqueio por falhas de credencial da API e do webhook (`integracao_falha_ip`) lê a contagem e só depois conta a falha: uma rajada paralela passa inteira antes da primeira falha gravada. A chave também não usa o /64.

Princípio: nada que decide segurança vem de quem chama (AGENTS.md, configuração da spec 0013); o limite por IP segue o modelo do login da 0.18.1 (RF-G12 da spec 0019).

## 2. O que já existe e não se repete

- `public.registrar_aceite_da_politica` ignora o `p_ip` e grava IP nulo desde a 20261218100200 (P-271); o código manda `p_ip: null`.
- `privado.reservar_tentativa_de_limite` (20261218100300, P-265, P-274): conta e grava num comando, em série por chave, com espera de até 2 s. `Limitador.reservar` e `Limitador.devolver` (`lib/dados/limite.ts`).
- `chaveDoIp` (`lib/seguranca/ip.ts`): IPv4 inteiro, IPv6 pelo /64, IPv4 mapeado como IPv4.
- O login (`lib/casos-de-uso/autenticacao/entrar.ts`): reserva a vaga do IP antes do Auth, devolve no acerto; sem IP, o limite do IP não se aplica e o fato vai ao log (`autenticacao.ip_desconhecido`).

## 3. Fora de escopo

- **PEND-221** (conferir na Vercel que `x-vercel-forwarded-for` nunca vem do cliente): continua no preview.
- **PEND-229** (escritório atrás de um IP, troca de /64 por quem tem um /48): decisão do Product Owner.
- O IP que a conexão do papel `feedsm_integracao` passa a `integracao_autenticar_api`, `integracao_autenticar_webhook` e `integracao_registrar_entrega`: o `execute` dessas funções é revogado de `public`, `anon` e `authenticated` e concedido só a `feedsm_integracao` (migração 20261206140000, seção 5; a INT confere `authenticated` sem execução), o papel de integração entra só pela conexão do servidor (spec 0006), e o IP vem de `ipDoCliente`. Não muda.
- Guardar o IP do login fora da trilha (log): o log tem a lista fechada de campos da SD-080, sem IP. A ligação entre a linha da trilha e o IP fica pelo `id_correlacao`, nos logs da plataforma (a verificar na Vercel, PEND-221).

## 4. Requisitos funcionais

### IP na trilha (PEND-219)

- **RF-J01** `public.concluir_definicao_de_senha(p_motivo, p_ip, p_id_correlacao)` grava a linha `senha_definida` com `ip` nulo, qualquer que seja o `p_ip`. Mesma assinatura, mesmo retorno e as mesmas guardas da cópia vigente (20261218100500); o resto da função não muda.
- **RF-J02** `public.registrar_evento_de_acesso(p_acao, p_ip, p_id_correlacao)` grava `login`, `acesso_negado_administracao` e `sessoes_encerradas_outros` com `ip` nulo. Mesma assinatura, mesmo retorno e as mesmas guardas da cópia vigente (20261205140000).
- **RF-J03** O código (`lib/dados/autenticacao.ts`) manda `p_ip: null` às duas RPCs, como já faz no aceite. `MetadadosDeAuditoria.ip` continua no tipo (o contexto da requisição o tem) e não vai ao banco por essas RPCs.

### Chave do IP sem balde comum (PEND-220)

- **RF-J04** Recuperar acesso (`recuperar_ip`), o tique (`tique_ip`) e a saúde (`saude_ip`) chaveiam o IP por `chaveDoIp` (IPv6 pelo /64). Sem IP conhecido, o limite por IP não se aplica e o fato vai ao log com o evento de cada rota e `codigo_erro: 'ip_desconhecido'` (`autenticacao.ip_desconhecido` com `codigo_erro: 'recuperacao'` em recuperar acesso, como no login). Recuperar acesso mantém o limite por e-mail; o tique mantém o segredo; a saúde não tem outra trava (a resposta é neutra).
- **RF-J05** `IP_DESCONHECIDO` sai de `lib/seguranca/ip.ts`: nenhum limite usa mais a chave `desconhecido`. Um teste recusa a volta do nome e da chave nos arquivos de `app/` e `lib/`.

### Falhas de credencial da API e do webhook (PEND-222)

- **RF-J06** Antes de conferir a credencial (e antes do formato dela), a API e o webhook RESERVAM uma vaga em `integracao_falha_ip:<chaveDoIp(ip)>` (`Limitador.reservar`, em série entre conexões; a barrada não grava). Sem vaga: 429 com `Retry-After: 300`, sem ir ao banco de integração. 20 falhas em 5 minutos por IP (RF-I11 da spec 0006, sem mudança de número).
- **RF-J07** A reserva fica só quando a resposta é o 401 da credencial (formato errado, credencial na query, credencial recusada pelo banco, origem desativada entre as transações do webhook). Em qualquer outro caminho a reserva é devolvida: assim que o banco autentica (no começo da transação autenticada, antes do limite da origem e do efeito), e também quando a autenticação lança (banco fora: 503, não é falha de credencial). Uma integração válida nunca se bloqueia sozinha.
- **RF-J08** No webhook, a vaga é uma por requisição: devolvida na primeira transação autenticada. Se uma transação seguinte recusa a credencial (origem desativada no meio), a falha é contada por `permitir` (atômico).
- **RF-J09** Sem IP conhecido, o bloqueio por falhas não se aplica e o fato vai ao log (`integracao.api` ou `integracao.webhook`, `codigo_erro: 'ip_desconhecido'`). O contador fora do ar continua deixando passar com aviso (`limite_indisponivel`, CT-I35): a credencial no banco é a trava.
- **RF-J10** O IP cru (não a chave do /64) continua indo ao banco de integração (`integracao_autenticar_*`, `integracao_registrar_entrega`, parâmetros `inet`).

## 5. Requisitos não funcionais

- Nenhuma dependência nova; nenhuma tabela nova; nenhuma variável nova.
- R10: as duas migrações recriam funções com a mesma assinatura e o mesmo retorno; o código 0.20.11 continua chamando as mesmas RPCs com `p_ip` preenchido, que passa a ser ignorado. Nenhuma coluna muda.

## 6. Modelo de dados

| Migração | O que faz |
| --- | --- |
| `20261223100000_ignora_ip_de_quem_chama_na_senha.sql` | Cópia inteira de `public.concluir_definicao_de_senha` (de 20261218100500) com `null` no lugar de `p_ip` na linha da trilha |
| `20261223100100_ignora_ip_de_quem_chama_nos_eventos_de_acesso.sql` | Cópia inteira de `public.registrar_evento_de_acesso` (de 20261205140000) com `null` no lugar de `p_ip` |

Cada função num arquivo, para que cada prova remova uma só. A 20261223100000 é a cópia vigente de `concluir_definicao_de_senha`: as Provas 32 e 34, que removem as cópias anteriores, passam a removê-la também (armadilha "Migração nova que recria uma função de uma migração que uma prova remove").

## 7. Telas e rotas

Nenhuma tela nova. Rotas tocadas: `POST /api/interno/tique`, `GET /api/saude`, as da API v1 e `POST /api/v1/webhooks/entrada/[identificador]` (o limite por IP), a Server Action de recuperar acesso (a chave do IP).

## 8. Regras de negócio e divergências

1. **A trilha do login e da senha perde o IP** (RF-J01, RF-J02). A RN-519 pede a trilha do login de administrador e auditor; o IP vinha de quem chama, então nunca foi um fato conferível. O banco não sabe o IP do navegador (a requisição à Data API vem do servidor da Vercel; o cabeçalho que o PostgREST repassa é forjável por quem chama direto, a verificar). Nenhuma tela nem leitura da administração mostra o IP dessas linhas (conferido em `lib/dados/administracao.ts`, `app/administracao`, `components/administracao` e na migração 20261220100000), e o RB-09 já manda buscar IPs nos logs do Auth, não na trilha. Proposta P-341.
2. **Vaga ocupada por requisição válida em andamento** (RF-J06, RF-J07). A reserva antes da credencial ocupa a vaga até o banco autenticar (milissegundos; mais quando a conexão de integração, `max: 1` por instância, está na fila). Um IP com mais de 20 requisições válidas esperando autenticação ao mesmo tempo recebe 429 transitório (`Retry-After: 300`). Antes, o mesmo IP passava, mas uma rajada paralela de credenciais erradas também. O webhook aceita 600 por minuto por identificador: uma origem que mande mais de 20 entregas simultâneas de um IP só (Alertmanager em rajada) é o caso a observar. Proposta P-342 (a verificar com a primeira integração real).
3. **Devolução que falha deixa a vaga** (RF-J07). Se o `devolver` falha depois de a credencial valer (banco do limite fora no meio), a vaga fica contada como falha até a janela de 5 minutos passar, com o aviso `reserva_nao_devolvida`; é o lado seguro, como no login.
4. **Sem IP, sem limite por IP** (RF-J04, RF-J09). Fora da Vercel o cabeçalho é forjável de todo jeito (`lib/seguranca/ip.ts`); na Vercel ele existe sempre (a verificar, PEND-221). O balde comum deixava qualquer um bloquear todos. A saúde sem IP fica sem limite: a resposta é `{"estado":"ok"}` ou `{"estado":"falha"}`, sem dado. Proposta P-343.

## 9. Segurança

- Superfície: nenhuma nova. Duas RPCs da sessão param de aceitar um dado de quem chama; quatro limites deixam de ter balde comum; o bloqueio da integração passa a ser atômico.
- Barreiras com teste que falha sem elas (seção 13): a trilha com IP nulo (CNV10a a CNV10c; Provas 79 e 80); a reserva antes da credencial (CT-J07, rajada paralela); a devolução da reserva na credencial válida (CT-J08); a chave do /64 (CT-J05, CT-J06, CT-J09); nenhum balde `desconhecido` (CT-J04).

## 10. Critérios de aceite

- **Dado** uma sessão de administrador logada há segundos, **Quando** chama `registrar_evento_de_acesso('login', '198.51.100.23')` pela Data API, **Então** a linha `login` existe e o `ip` dela é nulo.
- **Dado** uma sessão que trocou a senha, **Quando** chama `concluir_definicao_de_senha('recuperacao', '198.51.100.23')`, **Então** a linha `senha_definida` existe com `ip` nulo.
- **Dado** um pedido de recuperar acesso, do tique ou da saúde sem cabeçalho de IP, **Quando** chega, **Então** nenhuma chave `*:desconhecido` é contada e o log registra `ip_desconhecido`.
- **Dado** 40 requisições paralelas à API com credencial errada do mesmo IP, **Quando** chegam juntas, **Então** no máximo 20 vão ao banco de integração e as outras recebem 429.
- **Dado** 30 requisições válidas seguidas do mesmo IP, **Quando** terminam, **Então** nenhuma vaga de `integracao_falha_ip` ficou gravada.
- **Dado** dois IPv6 do mesmo /64, **Quando** erram a credencial, **Então** contam na mesma chave.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-J01 | `concluirDefinicaoDeSenha` e `registrarEventoDeAcesso` mandam `p_ip: null` (RF-J03) | Unitário | `tests/unit/autenticacao-acoes.test.ts`, `tests/unit/autorizacao.test.ts`, `tests/unit/administracao-404.test.ts` |
| CT-J02 | Recuperar acesso: chave pelo /64 e, sem IP, só o limite por e-mail e o log (RF-J04) | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-J03 | Tique e saúde: chave pelo /64 e, sem IP, sem limite e com o log (RF-J04) | Unitário | `tests/unit/rota-tique.test.ts`, `tests/unit/rota-saude.test.ts` |
| CT-J04 | Nenhum arquivo de `app/` e `lib/` usa `IP_DESCONHECIDO` nem a chave `desconhecido` de IP (RF-J05) | Unitário | `tests/unit/ip-e-limites.test.ts` |
| CT-J05 | API: reserva antes da credencial; 401 deixa a vaga; 20 falhas dão 429 sem ir ao banco; IPv6 do mesmo /64 na mesma chave (RF-J06, RF-J07) | Unitário | `tests/unit/integracoes-api.test.ts` |
| CT-J06 | Webhook: o mesmo, a vaga devolvida na primeira transação, a falha da origem desativada contada por `permitir` (RF-J06 a RF-J08) | Unitário | `tests/unit/integracoes-webhook.test.ts` |
| CT-J07 | Rajada paralela: 40 credenciais erradas ao mesmo tempo, no máximo 20 chegam ao banco (RF-J06) | Unitário | `tests/unit/integracoes-api.test.ts` |
| CT-J08 | 30 requisições válidas e as respostas 400, 422, 429 da origem e 503 devolvem a vaga; nenhuma fica (RF-J07) | Unitário | `tests/unit/integracoes-api.test.ts`, `tests/unit/integracoes-webhook.test.ts` |
| CT-J09 | Sem IP: nem reserva nem contagem, com o log `ip_desconhecido`; contador fora do ar: passa com aviso (RF-J09) | Unitário | `tests/unit/integracoes-api.test.ts`, `tests/unit/integracoes-webhook.test.ts` |
| CT-J10 | Banco: a senha definida (CNV10a), o login (CNV10b) e o acesso negado (CNV10c) com `p_ip` preenchido gravam `ip` nulo, com a linha existente; as duas assinaturas iguais (CNV10d); Provas 79 e 80, e as 32 e 34 com a CNV10a | Ensaio do banco | `qa/banco/convite.sql`, `qa/banco/provar-regressao.sh` |

## 12. Impacto na documentação e no release

- CHANGELOG (`## [Não lançado]`, `### Segurança`), `AGENTS.md` (armadilhas e contagens), `README.md`, `qa/banco/README.md`, cabeçalho de `qa/banco/provar-regressao.sh`, `.github/workflows/ci.yml` (contagem das provas), `docs/manutencao.md` (`ip_desconhecido` nas rotas novas), comentários de `lib/seguranca/ip.ts`, `LIMITES` e das rotas.
- `docs/00-controle` não é editado: as propostas vão na seção 14.

## 13. Evidências

Os números estão no CHANGELOG. Provas novas:

- **79**: sem 20261223100000, a senha definida volta a gravar o `p_ip`: falha só a CNV10a.
- **80**: sem 20261223100100, o login e o acesso negado voltam a gravar o `p_ip`: falham exatamente CNV10b e CNV10c.
- As Provas 32 e 34 removem também a 20261223100000 (a cópia vigente da mesma função) e esperam também a CNV10a.

## 14. Questões em aberto e propostas

1. Aceitar a trilha do login e da senha sem IP (divergência 1), ou o Product Owner quer o IP por outro caminho (Server Action que grava pela conexão do servidor, com o IP de `ipDoCliente`)?
2. Aceitar a vaga ocupada pela requisição válida em andamento (divergência 2), ou subir o teto quando a primeira integração real mostrar rajadas?

Propostas para `docs/00-controle` (não editado por esta spec):

| Id | Proposta |
| --- | --- |
| P-341 | O IP de quem chama nunca vai à trilha pelas RPCs da sessão: `concluir_definicao_de_senha`, `registrar_evento_de_acesso` e `registrar_aceite_da_politica` gravam IP nulo |
| P-342 | O bloqueio por falhas de credencial da API e do webhook reserva a vaga antes da credencial e a devolve quando o banco autentica; mais de 20 requisições simultâneas de um IP esperando autenticação recebem 429 transitório |
| P-343 | Sem IP conhecido, nenhum limite por IP se aplica (login, recuperar acesso, tique, saúde, API e webhook) e o fato vai ao log; nunca o balde comum |
| PEND-219, PEND-220, PEND-222 | Fechamento proposto por esta spec |

## Emenda da revisão da 0.21.0 (PEND-354 a PEND-356)

A revisão `docs/09-seguranca/revisao-0.21.0.md` aprovou o G1 com ressalvas. Esta emenda trata as PEND-354 (R0210c-04), PEND-355 (R0210c-02) e PEND-356 (R0210c-05 a R0210c-08). O R0210c-01 (o /64 na integração) e o R0210c-03 (o IP do login) continuam com o Product Owner (seção 14). Casos escritos antes do código.

### Recuperar acesso conta o IP antes do e-mail (PEND-354)

- **RF-J11** `recuperarAcesso` conta primeiro o IP (`recuperar_ip`, 20 por hora pelo `chaveDoIp`). Quando o IP já passou do limite, o e-mail não é contado, como no login: um IP que pede para muitas contas não enche o balde do e-mail de nenhuma delas além das que couberam no dele. Sem IP, conta só o e-mail (RF-J04). A resposta continua neutra.

### Rajada de entregas válidas (PEND-355)

- **RF-J12** A vaga volta sem segurar a conexão de integração: assim que o banco autentica, a devolução começa, e a transação segue sem esperar por ela. A resposta espera a devolução terminar antes de sair. Antes, a ida ao banco do limite rodava dentro da transação, com a conexão `max: 1` presa, e alongava a fila das requisições seguintes.
- **RF-J13** Reserva barrada: uma segunda tentativa depois de 250 ms (`ESPERA_DA_NOVA_RESERVA_MS`), para a fila da conexão andar e as vagas das válidas em voo voltarem. Barrada de novo, o 429 diz qual é o caso pelo banco, nunca pela memória do processo:
  - as vagas gravadas há mais de 30 s (`IDADE_DA_VAGA_ASSENTADA_SEGUNDOS`; nenhuma requisição em voo passa disso) enchem o teto: é o bloqueio por falhas, `Retry-After: 300`, como antes;
  - não enchem: o teto está ocupado por vagas recentes, de requisições em voo (ou falhas de menos de 30 s), e o 429 é transitório: `Retry-After: 2` (`RETRY_AFTER_TRANSITORIO_SEGUNDOS`) e o aviso `vagas_em_voo`;
  - a leitura das vagas assentadas (`Limitador.assentadas`, uma contagem em `public.eventos_limite` sem gravar) falha: `Retry-After: 300`, o lado conservador.
- Nada muda no que a vaga protege: sem vaga, nenhuma credencial é conferida, e no máximo 20 conferências erradas por IP em 5 minutos chegam ao banco de integração (CT-J07). O `Retry-After` só orienta quem chama.
- Desvio (a opção (a) da revisão, a reserva com a conexão de integração em mãos, não foi tomada): ela prenderia a conexão de integração, `max: 1`, durante a espera de até 2 s da trava do limite, e mudaria a RF-J06 (sem vaga, nada vai ao banco de integração). Com várias instâncias da Vercel, as vagas em voo de um IP também não ficariam limitadas a uma. O comportamento do Alertmanager diante do 429 e do `Retry-After` curto fica a verificar na versão em uso, com a primeira integração real (P-342).

### Os informativos (PEND-356)

- **RF-J14** (R0210c-06) A reserva que cai em `55P03` (a trava consultiva da chave ocupada por mais de 2 s, `lock_timeout` de `privado.reservar_tentativa_de_limite`) falha fechada: 429 transitório (`Retry-After: 2`) e o aviso `limite_ocupado`. A contenção numa chave de IP é o próprio sinal da rajada. As outras falhas do contador (banco fora) continuam deixando passar com o aviso `limite_indisponivel` (CT-I35, RF-J09): a credencial no banco é a trava. O código chega pela `cause` da `FalhaDeDependencia` de `lib/dados/limite.ts`.
- **RF-J15** (R0210c-07) `ipDoCliente` recusa o endereço com zona (`%`, como `fe80::1%eth0`): o `net.isIP` do Node o aceita, mas o `::inet` do Postgres dá 22P02, e a API e o webhook respondiam 500. Recusado, o cabeçalho conta como sem IP (RF-J04 e RF-J09: o limite por IP não se aplica, e o fato vai ao log). Só fora da Vercel o cabeçalho pode trazer a zona.
- **RF-J16** (R0210c-05) A CNV10 cobre também `sessoes_encerradas_outros`, a terceira ação do RF-J02: CNV10e, e a Prova 80 passa a esperar CNV10b, CNV10c e CNV10e.
- **RF-J17** (R0210c-08) A AVS05c (`qa/banco/avisos.sql`, a busca de chamadoras das funções antigas do aviso de segurança) tira os comentários numa passada só, da esquerda para a direita, com os comentários de linha e de bloco (aninhados), as strings entre aspas simples e os identificadores entre aspas duplas como alternativas do mesmo laço. Fora das strings e dos identificadores, `--` abre comentário de linha mesmo com `/*` depois, como no lexer do Postgres. O corpo entre `$$` continua lido: é onde a chamada mora. A AVS05c também acusa todo identificador Unicode (`U&"`) em função de `public` ou `privado`, que nenhuma usa. Fica de fora o que já estava (SQL dinâmico montado em pedaços, política, visão, outro schema), mais o corpo entre `$tag$` aninhado dentro de outra string.

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-J11 | Um IP pede a recuperação de 200 contas, três vezes cada: só as que couberam no IP têm o e-mail contado; uma conta além do teto do IP recebe o link depois, de outro IP (RF-J11) | Unitário | `tests/unit/autenticacao-acoes.test.ts` |
| CT-J12 | A devolução começa sem segurar a transação e termina antes da resposta; 30 entregas válidas simultâneas do mesmo IP, com a conexão de integração em fila de uma transação por vez, dão 30 respostas 202 e nenhuma vaga fica (o C1 da revisão, no CT-J08) (RF-J12, RF-J13) | Unitário | `tests/unit/integracoes-webhook.test.ts` |
| CT-J13 | Reserva barrada duas vezes: 20 falhas com mais de 30 s dão `Retry-After: 300`; 20 vagas recentes dão `Retry-After: 2` e o aviso `vagas_em_voo`; a leitura das assentadas falhando dá 300; a segunda tentativa que cabe segue (RF-J13) | Unitário | `tests/unit/integracoes-api.test.ts`, `tests/unit/integracoes-webhook.test.ts` |
| CT-J14 | `55P03` na reserva: 429 com `Retry-After: 2` e `limite_ocupado`, sem ir ao banco de integração; outro erro do contador continua deixando passar (RF-J14) | Unitário | `tests/unit/integracoes-api.test.ts` |
| CT-J15 | `ipDoCliente` com `fe80::1%eth0` em cada cabeçalho: null, ou o próximo cabeçalho válido; a API com esse cabeçalho não responde 500 (RF-J15) | Unitário | `tests/unit/ip-e-limites.test.ts`, `tests/unit/rota-api-v1.test.ts` |
| CT-J16 | CNV10e: `sessoes_encerradas_outros` com `p_ip` preenchido grava a linha com `ip` nulo; Prova 80 com CNV10b, CNV10c e CNV10e (RF-J16) | Ensaio do banco | `qa/banco/convite.sql`, `qa/banco/provar-regressao.sh` |
| CT-J17 | AVS05c com dois controles novos em `pg_temp` (`-- /*` antes do parêntese, achado só pela limpeza numa passada; `U&"`, achado pela recusa do identificador Unicode) e duas provas: a 92 cria a chamadora da SB1 da revisão (`-- /*` e, na linha seguinte, o parêntese e `-- */`) e a 93 a da SB2 (`privado.U&"avisar\005Fseguranca_da_conta"(`); cada uma derruba só a AVS05c (RF-J17) | Ensaio do banco | `qa/banco/avisos.sql`, `qa/banco/provar-regressao.sh` |

Propostas para `docs/00-controle` (não editado por esta emenda):

| Id | Proposta |
| --- | --- |
| P-345 | Recuperar acesso conta o IP antes do e-mail; o e-mail só conta quando o IP coube |
| P-346 | O 429 da reserva barrada da integração diz o caso: `Retry-After: 300` quando as vagas com mais de 30 s enchem o teto (falhas), `Retry-After: 2` quando não (vagas em voo) ou quando a trava do limite cai em `55P03` (falha fechada) |
| P-347 | `ipDoCliente` recusa endereço com zona; o cabeçalho conta como sem IP |
| PEND-354, PEND-355, PEND-356 | Fechamento proposto por esta emenda (a PEND-355 com o comportamento do Alertmanager a verificar na primeira integração real) |

## Emenda da revisão da 0.21.2 (PEND-359, R0212-03)

Status desta emenda: **aguardando aprovação** (R3, R19). Quem escreveu não aprova.

A revisão `docs/09-seguranca/revisao-0.21.2.md` (seção 4.5) executou duas chamadoras do aviso antigo que a AVS05c deixava passar: um literal entre `$tag$` no corpo muda a leitura do resto. Com `v text := $q$'$q$;`, o apóstrofo do literal abre uma string falsa, e o comentário de linha entre o nome e o parêntese fica guardado como texto (SB-A). Com `v := $q$--$q$;` antes da chamada na mesma linha, o `--` do literal vira comentário e come a chamada (SB-A2). É alarme contra descuido, não contra quem esconde (a mesma classe do R0210c-08), e a correção é a opcional da revisão.

- **RF-J18** (R0212-03) A AVS05c limpa o corpo SEM o delimitador de fora (`prosrc`; `pg_get_functiondef` só no corpo `begin atomic`, em que o `prosrc` é vazio) e trata o literal entre `$tag$` como string (até o mesmo `$tag$`, ou até o fim sem fechamento), mais uma alternativa do laço da RF-J17. No texto limpo, procura o NOME sozinho, entre limites de palavra, sem exigir o parêntese: o comentário já saiu na limpeza, e um nome dentro de string continua acusado (nenhuma função vigente o tem). A busca no texto cru de `pg_get_functiondef`, com o parêntese, continua; a limpeza de `pg_get_functiondef` inteiro sai (o corpo limpo a substitui, e nela o corpo entre `$function$` viraria uma string só). Fica de fora o que já estava na RF-J17.

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-J18 | AVS05c com dois controles novos em `pg_temp` (`$q$'$q$` na declaração e o comentário de linha entre o nome e o parêntese; `$q$--$q$` e a chamada na mesma linha), achados só pelo nome no corpo limpo, e duas provas: a 99 cria a chamadora da SB-A e a 100 a da SB-A2; cada uma derruba só a AVS05c (RF-J18) | Ensaio do banco | `qa/banco/avisos.sql`, `qa/banco/provar-regressao.sh` |

A PEND-359 fica com o R0212-03 resolvido por esta emenda; os outros itens dela (R0212-02, R0212-05 e R0212-07) estão na emenda da PEND-358 da spec 0021.
