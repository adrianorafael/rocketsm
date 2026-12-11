# Spec: Notificações e integrações de saída no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0014-notificacoes-e-integracoes-de-saida` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.13.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2, `node:crypto` (AES-256-GCM, HMAC-SHA256), `node:dns` e `node:https` (destino conferido e fixado). Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a falar com sistemas de fora com a mesma disciplina do outbox da spec 0005: webhooks de saída assinados (RF-381, a parte de saída do RF-341), com o destino conferido no cadastro e a cada entrega contra endereço não público (RN-595, PEND-095), nova tentativa, desativação automática e reenvio (RN-596 a RN-598), e o registro de entregas e de chamadas (RF-258, RF-385); a rotação da chave de cifra das integrações com o job `recifrar_segredos` e a versão da chave (ADR 0023 item 4, PEND-093); e a configuração das notificações (RF-340): regras (RF-255) e modelos de mensagem (RF-257) com a lista fechada de variáveis conferida em duas portas, usados pelo despacho e pelo e-mail de troca de endereço (PEND-073). Sem tela (P-050): ficam as Server Actions e as leituras de que as TELA-224, TELA-225, TELA-231, TELA-244 e TELA-245 precisam.

Princípio, o mesmo das specs 0007 a 0013: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). A sessão não grava em nenhuma tabela desta spec: toda escrita é RPC `security definer` que confere o administrador ativo com MFA. As guardas que dependem de dado (destino do webhook, variáveis do modelo) ficam em gatilhos que valem também para o dono, com a porta TypeScript provada pelas mesmas fixtures (`tests/fixtures/saida-casos.json`). Nenhum fato que decide segurança vem de quem chama (spec 0013, desvio 4): o estado da assinatura, a contagem de falhas, a lista de eventos e a carga da entrega saem do banco.

**Recorte.** A spec 0013 deixou para esta RF-331 a RF-337, RF-340, o resto do RF-341, RF-346 e RF-351. Juntos não cabem com qualidade. O eixo escolhido é a saída: tudo que depende de um envio HTTP conferido contra SSRF e de segredo cifrado (webhooks, rotação, Teams) e o que o despacho já usa (regras e modelos). Ficam para a spec 0015 (seção 3), cada um com o motivo: os editores do catálogo (RF-331 a RF-334, versionamento do formulário), portais e marca (RF-335, RF-336, bucket `marca` e limpeza de SVG), SLA e calendários (RF-337), SSO (RF-346, gancho do Auth sem contrato em `node_modules`), kanban (RF-351), Slack (RF-253, RF-382, RF-384: OAuth e API do Slack fora de `node_modules`), o envio ao canal do Teams pelo despacho (RF-254, RN-467) e a edição das origens de entrada.

## 2. O que já existe e não se repete

- As tabelas `webhooks_saida`, `entregas_webhook`, `modelos_mensagem`, `regras_notificacao`, `fila_envios`, `entregas_recebidas` e `origens_integracao` (spec 0002), com RLS ligada, sem política e sem grant para a sessão (só o servidor lê e grava), a trilha de `webhooks_saida` e `regras_notificacao` e o gatilho `privado.recusar_nota_privada_na_saida` em `fila_envios` e `entregas_webhook` (REV-031).
- O outbox e o despacho (spec 0005): `privado.reservar_eventos`, `gravar_despacho`, `reservar_envios`, `concluir_envio`, o tique e a escada de `lib/dominio/filas/atraso.ts` (que já aceita outra escada).
- A cifragem na aplicação (`lib/cifragem.ts`, ADR 0023) com a chave atual e a anterior, e a conferência sintática do destino do Teams (`lib/dominio/configuracao/teams.ts`, spec 0013, divergência 13).
- A entrada da administração (`privado.entrar_na_administracao`, `exigirAdministracao` com 404 e trilha) e a linha ACAO (`privado.registrar_acao_de_pessoas`).

## 3. Fora de escopo

- Telas: TELA-224, TELA-225, TELA-231, TELA-244 e TELA-245. Esperam o design aprovado (P-050).
- **Para a spec 0015:** RF-331 a RF-337, RF-346, RF-351 (motivos na seção 1); Slack (RF-253, RF-382, RF-384); o envio ao canal do Teams pelo despacho, com os eventos ligados por grupo (RF-254, RN-467), que esta spec deixa pronto do lado do envio conferido; o modelo escolhido pela regra (`regras_notificacao.modelo_id`), as condições simples e os destinatários extras da RN-471 (pessoa, dono do serviço); "Enviar teste para mim" e "Enviar evento de teste"; o filtro por grupo do webhook (RF-381); a edição, suspensão e rotação das origens de entrada e o payload guardado do registro de chamadas (RF-385); os avisos de conta da PEND-061 (desativação e avisos a administradores e coordenadores), que pedem eventos de conta no outbox; as variáveis do modelo que o despacho ainda não lê (autor, quando, previsão, portal, solicitante, beneficiário, texto da nota pública).
- Regras de notificação de fábrica: a instalação continua sem regra de fábrica (divergência 9).
- O limite de 20 e-mails por hora (RN-463) e o canal "com problema" (RN-470).

## 4. Requisitos funcionais

### Destino de saída (RN-595, CTRL-016, PEND-095)

| # | Requisito |
| --- | --- |
| RF-X01 | Conferência sintática, sem rede, do destino de webhook: `https`, sem usuário nem senha, porta 443 (explícita ou não), host com nome DNS de ao menos dois rótulos ou IP literal público, sem `localhost`, até 2.000 caracteres. Duas portas: `conferirUrlDeSaida` (sobre o `URL` do WHATWG, que normaliza o host) e `privado.url_de_saida_invalida` (sobre a forma normalizada), provadas pelas mesmas fixtures. A classificação de IP é a da spec 0013, movida para `lib/dominio/enderecos.ts`. |
| RF-X02 | Envio conferido (`lib/integracoes/http/saida.ts`): o nome é resolvido uma vez com todos os endereços; se qualquer um cair em faixa não pública (IPv4, IPv6 e IPv4 mapeado), a entrega falha sem abrir conexão com `destino_nao_publico`. A conexão usa o endereço conferido (função `lookup` da requisição `https`, sem segunda resolução), com SNI e certificado do nome. Redirecionamento não é seguido (3xx é falha), tempo limite de 10 s, resposta lida até 64 KB e descartada. O mesmo envio serve ao cadastro (conferência de DNS sem enviar) e às entregas. |

### Webhooks de saída (RF-381, RF-341)

| # | Requisito |
| --- | --- |
| RF-X03 | Criar (`public.criar_webhook_saida`): a Server Action confere a URL (RF-X01) e o DNS (RF-X02; "Este endereço aponta para uma rede interna e não pode receber webhooks."), gera o segredo no servidor (`whsec_` mais 32 bytes aleatórios em base64url), cifra com AAD `webhooks_saida:segredo_cifrado:<identificador>` (o identificador é um UUID gerado pela ação antes da gravação, divergência 4) e grava nome, URL, eventos da lista fechada, tipos de registro, texto cifrado, nonce, versão da chave e os quatro últimos caracteres. O segredo em claro volta uma única vez (RN-541). |
| RF-X04 | Editar (`public.salvar_webhook_saida`) nome, URL, eventos e tipos com a trava `atualizado_em`; a URL nova passa pelas duas conferências. Ativar e desativar (`public.definir_situacao_webhook`): reativar zera as falhas consecutivas. |
| RF-X05 | Trocar o segredo (`public.trocar_segredo_webhook`, "Gerar novo segredo"): o vigente passa a anterior por 24 horas e o novo volta em claro uma vez. Durante as 24 horas, a entrega leva as duas assinaturas (`v1=<nova>,v1=<antiga>`, CTRL-019). |
| RF-X06 | Enfileirar (RN-581, RN-582): no despacho, na mesma transação, `privado.enfileirar_webhooks(evento)` grava uma linha de `entregas_webhook` por assinatura ativa que assina o evento e o tipo do registro, com a carga da projeção pública montada no banco (número, tipo, título, estado, prioridade, grupo, código de resolução, data). Mapa de eventos na divergência 6. Nunca nota privada (o evento não existe, RN-580), registro sensível nem registro de lote de demonstração (divergência 7). O mesmo evento não gera duas linhas para a mesma assinatura. |
| RF-X07 | Entregar (etapa `webhooks_saida` do tique): reserva por `for update skip locked` só de assinatura ativa; corpo `{id_evento, tipo, ocorrido_em, instalacao, dados}` com a URL do registro montada no servidor; cabeçalhos `Content-Type`, `User-Agent: FeedSM-Webhook/1.0`, `X-FeedSM-Evento`, `X-FeedSM-Id-Evento`, `X-FeedSM-Tentativa`, `X-FeedSM-Timestamp` e `X-FeedSM-Assinatura` = `v1=` + hex(HMAC-SHA256(segredo, `v1:<timestamp>:<corpo>`)). 2xx entrega; 408, 429, 5xx, tempo e rede repetem pela escada de 1 min, 5 min, 30 min, 2 h, 6 h, 12 h e 24 h com variação de 20% e `Retry-After` até 24 h; o resto (3xx, 4xx, destino não público, segredo que não decifra) é falha definitiva. |
| RF-X08 | Desativar sozinho (RN-597): 20 falhas definitivas ou `dead_letter` seguidas, ou nenhum sucesso em 72 horas desde o último (ou desde a criação) com entrega que falhou agora, mudam a assinatura para `desativada_por_falhas`; os administradores ativos recebem aviso no app e e-mail (`webhook.desativado`). Assinatura desativada não ganha linha nova. |
| RF-X09 | Reenviar (RN-598): `public.reenviar_entrega_webhook(entrega)` volta uma entrega `dead_letter`, `falhou` ou `entregue` a `pendente`, com a carga atual da projeção e o mesmo `id_evento`; `public.reenviar_dead_letter_webhook(webhook, desde, ate)` faz o mesmo com as `dead_letter` do intervalo (até 500). |

### Rotação da chave (ADR 0023 item 4, CTRL-019, PEND-093)

| # | Requisito |
| --- | --- |
| RF-X10 | `FEEDSM_VERSAO_CHAVE_INTEGRACOES` (opcional, inteiro de 1 a 32.767, padrão 1) numera a chave atual; a anterior é a versão de baixo. Toda gravação cifrada passa a levar essa versão. |
| RF-X11 | Etapa `segredos` do tique (`recifrar_segredos`): lê até 50 segredos com versão abaixo da atual (canal do Teams dos grupos, segredo vigente e anterior dos webhooks de saída), decifra com a chave atual ou a anterior, cifra de novo com a atual e o mesmo AAD, e grava só se o nonce antigo ainda é o da linha (troca sem corrida). O que não decifra conta `sem_chave` e fica como está. A lista de colunas é fechada nas duas pontas (`switch` exaustivo e `privado.regravar_segredo`). |

### Notificações (RF-340, RF-255, RF-257, RF-258)

| # | Requisito |
| --- | --- |
| RF-X12 | Modelos (`public.salvar_modelo_mensagem`, `public.restaurar_modelo_mensagem`): assunto, corpo e ativação com a trava `atualizado_em`; código e canal não mudam (modelo novo só por migração). Variáveis entre chaves duplas da lista fechada da divergência 1; variável fora da lista é "Variável inexistente. Use uma das variáveis da lista."; nome que lembra nota privada ou interna é "Variável não permitida para este destinatário."; chave aberta sem fechar é recusada; e-mail exige assunto; modelo de conta exige `{{link}}`. Duas portas: `motivoDoModeloInvalido` e `privado.modelo_invalido`, pelo gatilho `trg_modelos_mensagem_conferir`, que vale também para o dono. "Restaurar modelo de fábrica" volta ao texto gravado na migração. |
| RF-X13 | Uso dos modelos: o despacho lê os modelos ativos e monta assunto e corpo pelo modelo `<evento>_<canal>` quando existe; sem ele, o texto fixo da spec 0005. A renderização é de passada única (o valor inserido nunca é expandido de novo); registro sensível nunca mostra o título, e a nota privada tem sempre o texto fixo, qualquer que seja o modelo (RN-580, RN-331). O e-mail de troca de endereço usa `conta_troca_email` (PEND-073), com o texto de fábrica como reserva; o link continua fora de `fila_envios`. |
| RF-X14 | Regras (`public.salvar_regra_notificacao`): criar e editar nome, tipo de registro, evento, destinatários e canais da lista do esquema, e ativar ou desativar com a trava `atualizado_em`; nada é apagado. As restrições de nota privada e de tarefa filha do esquema continuam valendo. Quem desativou e quando ficam na linha ("Desativada por Marcos Oliveira em 05/12/2026"). |
| RF-X15 | Prévia do modelo (`previsualizarModelo`): função pura com o registro de exemplo; não grava nem envia. |

### Leituras (administrador ativo com MFA)

| # | Requisito |
| --- | --- |
| RF-X16 | `public.ler_webhooks_saida()`: assinaturas com URL, eventos, tipos, estado, falhas, último sucesso, "segredo terminado em", versão da chave e se há segredo anterior válido, nunca o segredo. |
| RF-X17 | `public.ler_entregas_webhook(webhook, estado, limite)`: as últimas entregas (até 200) com evento, estado, tentativas, último status HTTP, erro resumido e datas, sem carga nem resposta (RN-598). |
| RF-X18 | `public.ler_registro_de_entregas(canal, estado, limite)`: linhas de `fila_envios` com tipo do evento, canal, estado, tentativas, erro resumido, número do registro, nome do destinatário e datas, sem assunto, corpo nem endereço (RF-258). |
| RF-X19 | `public.ler_chamadas_de_origem(origem, so_falhas, limite)`: entregas recebidas de uma origem com estado, tentativas, erro, tamanho e datas, sem corpo nem IP (RF-385). |
| RF-X20 | `public.ler_modelos_mensagem()` e `public.ler_regras_notificacao()`, com a lista de variáveis permitidas e quem desativou cada regra. |
| RF-X21 | Server Actions sem tela em `app/_acoes/notificacoes.ts` e `app/_acoes/integracoes-de-saida.ts`, uma por caso de uso, com `exigirAdministracao(['administrador'])`, Zod, caso de uso e as mensagens do domínio. |

## 5. Requisitos não funcionais

- `lib/dominio/notificacoes/`, `lib/dominio/integracoes/` e `lib/dominio/enderecos.ts` cobertos a 100% por `npm run test:cobertura`, sem banco e sem rede; o código de rede (`lib/integracoes/http/saida.ts`) recebe o resolvedor e o transporte por injeção nos testes.
- Segredo do webhook e URL do Teams nunca vão ao log, à trilha, à resposta (fora a única exibição do segredo novo) nem a `fila_envios`. O log das etapas grava só contagens e códigos.
- Mensagens em pt-BR num só lugar por domínio (R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Etapa `webhooks_saida` com lote de 25 e o mesmo prazo de execução da etapa `envios`; etapa `segredos` com lote de 50.

## 6. Modelo de dados

Quatro migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura existente muda, nenhuma função que uma prova anterior sabota é recriada.

`20261214100000_amplia_notificacoes_e_webhooks_de_saida.sql`:

| Objeto | Papel |
| --- | --- |
| `webhooks_saida.identificador`, `segredo_final`, `segredo_anterior_cifrado`, `segredo_anterior_nonce`, `segredo_anterior_versao`, `segredo_anterior_ate`, `atualizado_em` | RF-X03 a RF-X05 |
| `modelos_mensagem.assunto_fabrica`, `corpo_fabrica` e os modelos de fábrica (eventos por `email` e `app`, e `conta_troca_email`) | RF-X12, RF-X13 |
| `regras_notificacao.atualizado_em`, `desativada_em`, `desativada_por` | RF-X14 |
| `privado.modelo_invalido`, `privado.url_de_saida_invalida` | duas portas |
| gatilho `trg_modelos_mensagem_conferir`, trilha de `modelos_mensagem` | RF-X12 |

`20261214100100_cria_rpcs_de_notificacoes_e_saida.sql`: as RPCs públicas de RF-X03 a RF-X05, RF-X09, RF-X12, RF-X14 e RF-X16 a RF-X20, só `authenticated`.

`20261214100200_cria_entrega_de_webhooks_e_recifragem.sql`: `privado.carga_webhook`, `enfileirar_webhooks`, `reservar_entregas_webhook`, `concluir_entrega_webhook`, `modelos_ativos`, `modelo_de_conta`, `segredos_a_recifrar` e `regravar_segredo`, sem execução para `public`, `anon` e `authenticated`.

`20261214100300_protege_destino_de_webhook.sql`: o gatilho `trg_webhooks_saida_conferir` com `privado.url_de_saida_invalida`. Migração própria para a Prova 17.

Nenhuma tabela nova.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): as Server Actions chamam `lib/casos-de-uso/administracao/notificacoes.ts` e `integracoes-de-saida.ts`, que decidem em `lib/dominio/notificacoes/*` e `lib/dominio/integracoes/*` (puros), conferem o DNS por uma porta (`lib/integracoes/http/saida.ts`), cifram por `lib/cifragem.ts` e gravam por `lib/dados/notificacoes.ts` e `lib/dados/saida.ts` (só `rpc`). Os jobs falam com o banco por `lib/dados/filas.ts`.

## 8. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão e papel → domínio → DNS (só destino) → cifra (só segredo) → RPC → banco (permissão, gatilhos de guarda, trava).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Lista de variáveis.** A RN-465, o RF-257, o painel (3.7) e o documento de saída (seção 8) trazem quatro listas diferentes. Vale a forma com ponto do documento de saída e do painel, limitada ao que o despacho lê hoje: `registro.numero`, `registro.tipo`, `registro.titulo`, `registro.estado`, `registro.prioridade`, `evento.frase` e `link`. As demais (autor, quando, previsão, portal, solicitante, beneficiário, texto da nota pública) ficam para a spec 0015, quando o despacho as ler.
2. **Duas mensagens de variável.** A RN-465 diz "Variável inexistente. Use uma das variáveis da lista."; o RF-257, "Variável não permitida para este destinatário". Vale: a segunda para nome com `priv` ou `intern` (tentativa de ler nota privada), a primeira para o resto.
3. **Escada do webhook.** RF-258 e RN-470 dão 1, 5, 15, 60 e 240 minutos para notificações; RF-381 e RN-596, a escada longa para webhooks. Vale para o webhook a RN-596 (sete degraus até 24 h); a fila de e-mail segue a da SD-120 (spec 0005).
4. **AAD do segredo novo.** A ADR 0023 pede `<tabela>:<coluna>:<id>`, mas o id da linha só existe depois do insert e o segredo é `not null`. Vale: coluna `identificador uuid` gerada pela Server Action antes da gravação, no lugar do id; o segredo anterior guarda o AAD com que nasceu (o da coluna vigente).
5. **Falha definitiva.** RN-596 diz que 4xx não repete; RN-595 manda contar destino não público para a RN-597. Vale: 3xx, 4xx (fora 408 e 429), destino não público e segredo que não decifra são definitivos (`dead_letter`, conta falha seguida).
6. **Mapa de eventos.** O catálogo de webhooks tem dez eventos e o outbox tem os tipos de `eventos_atividade`. Vale: INC `criado` → `incidente.criado`; INC `estado_alterado` para `resolvido` → `incidente.resolvido`, para `fechado` → `incidente.fechado`, outro → `incidente.atualizado`; INC `atribuido` e `prioridade_alterada` → `incidente.atualizado`; `nota_publica` de qualquer tipo → `nota_publica.criada` (sem o texto da nota, divergência 8); REQ `criado` → `requisicao.criada`; RITM `estado_alterado` → `item_requisicao.atualizado`; `aprovacao_decidida` → `aprovacao.decidida`; CHG `estado_alterado` para `agendada` → `mudanca.agendada`, para `fechada` → `mudanca.fechada`.
7. **Registro sensível e demonstração.** O RF-381 não fala deles. Vale: registro sensível (RN-031) e de lote de demonstração não geram entrega; o sistema de fora não tem como conferir a restrição, e o lote não pode sair da instalação.
8. **Texto da nota pública no webhook e no modelo.** O exemplo do documento de saída mostra a nota no e-mail; a spec 0005 decidiu que o despacho nunca leva corpo de nota. Vale nesta spec: nem o modelo nem a carga do webhook levam o texto da nota; a variável fica para a spec 0015, com o serializador lendo a nota pública.
9. **Regras de fábrica.** O RF-255 diz que a instalação vem com regras de fábrica; o esquema não as tem e ligá-las muda o que toda instalação manda por e-mail no primeiro deploy. Vale: esta spec entrega o editor e os modelos de fábrica; o conjunto de regras de fábrica fica para a decisão do portão (questão 3).
10. **Modelo pela regra.** `regras_notificacao.modelo_id` existe; a RN-465 diz "cada evento e canal tem um modelo". Vale a RN-465: o modelo é o do evento e do canal; a coluna da regra fica sem efeito até a spec 0015.
11. **Desativado por quem.** O RF-340 mostra "Desativada por Marcos Oliveira em 05/12/2026". Vale: colunas `desativada_em` e `desativada_por` na regra, limpas ao reativar; a trilha guarda o histórico.
12. **Reenvio depois da escada.** A RN-598 manda reenviar com a tentativa incrementada. Vale: o reenvio é uma tentativa a mais, sem nova escada; se falhar de novo de forma transitória, volta a `dead_letter`.
13. **Porta do destino.** A RN-595 permite "443 ou lista de portas permitidas" e não há lista. Vale: só 443.

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dezesseis Server Actions; quinze RPCs públicas novas, só `authenticated`; nenhuma tabela nova; duas etapas novas do tique (`webhooks_saida`, `segredos`) |
| **Autorização** | `exigirAdministracao` em toda ação (404 e trilha); o banco exige de novo o administrador ativo com MFA |
| **SSRF (RN-595)** | Conferência sintática nas duas portas e no gatilho; DNS no cadastro; a cada entrega, todos os endereços resolvidos conferidos e a conexão feita no endereço conferido, sem redirecionamento, com tempo e tamanho limitados |
| **Segredo** | Gerado no servidor, cifrado na aplicação com AAD da linha (ADR 0023), exibido uma vez; o banco nunca vê o claro; a rotação recifra com troca condicionada ao nonce antigo |
| **Fatos do banco** | Estado da assinatura, falhas, eventos assinados e carga saem do banco; o reenvio monta a carga de novo no banco |
| **Nota privada** | Não há evento de webhook nem variável de modelo que a leia; a nota privada tem texto fixo em qualquer modelo; o gatilho REV-031 continua nas duas filas |
| **Riscos residuais** | (1) A fixação do IP pela função `lookup` de `https.request` está conferida nos tipos (`net.TcpSocketConnectOpts.lookup`, `LookupFunction`) e provada com servidor local; o comportamento com o proxy da Vercel fica a verificar num deploy. (2) `bytea` como `\x<hex>` pela Data API, a mesma da spec 0013 (PEND-094). (3) Sem limite de 3 por segundo por URL (RN-594) até o envio ao Teams |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Nenhum campo novo de pessoa além de `regras_notificacao.desativada_por` (finalidade: auditoria da configuração). A carga do webhook não leva nome nem e-mail de pessoa (só o nome do grupo); a leitura do registro de entregas mostra o nome do destinatário, nunca o endereço.

## 10. Critérios de aceite

```
RF-X03 (RF-381)
  DADO Marcos cadastrando um destino https com IP literal da faixa 10/8
  QUANDO salva
  ENTÃO vê "Use um endereço público com HTTPS" e nada é gravado, também para quem grava direto no banco

RF-X02, RF-X07 (RN-595)
  DADO uma assinatura cujo nome passa a resolver para 169.254.169.254
  QUANDO chega a próxima entrega
  ENTÃO a entrega falha sem conexão aberta, com "destino_nao_publico", e conta para a RN-597

RF-X07 (RF-381)
  DADO o destino respondendo 503 três vezes e 200 na quarta
  QUANDO as tentativas terminam
  ENTÃO a entrega fica entregue com 4 tentativas e o mesmo X-FeedSM-Id-Evento em todas

RF-X05, RF-X16 (RF-341)
  DADO o webhook com segredo salvo
  QUANDO Marcos reabre a configuração
  ENTÃO vê "Segredo terminado em" com os quatro últimos caracteres, nunca o valor

RF-X12 (RF-257)
  DADO Marcos editando o modelo de nota pública
  QUANDO usa {{nota.texto_privado}}
  ENTÃO recebe "Variável não permitida para este destinatário." e nada muda, também para o dono do banco

RF-X14 (RF-340)
  DADO Marcos desativando uma regra
  QUANDO abre a lista de regras
  ENTÃO vê a regra desativada com o nome dele e a data, e o despacho deixa de usá-la

RF-X11 (PEND-093)
  DADO a chave trocada com FEEDSM_VERSAO_CHAVE_INTEGRACOES=2 e a anterior configurada
  QUANDO o tique roda
  ENTÃO os segredos da versão 1 passam à versão 2, continuam decifrando e o texto cifrado muda
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-X01 | RF-X01, RF-X12, RF-X13, RF-X15: destino, validação e renderização do modelo, prévia, entradas Zod | Unitário | `tests/unit/saida-dominio.test.ts` |
| CT-X02 | Paridade do destino e do modelo com o banco pelas fixtures | Unitário e banco | `tests/unit/saida-paridade.test.ts`, `qa/banco/saida.sql` (SAI01) |
| CT-X03 | RF-X02: envio conferido com resolvedor e servidor locais (IP privado recusado sem conexão, IP fixado, 3xx, tempo, tamanho) | Unitário | `tests/unit/http-saida.test.ts` |
| CT-X04 | RF-X07, RF-X08, RF-X11: etapas do tique com repositório e envio falsos (assinatura, dupla assinatura, escada, definitiva, prazo, recifragem) | Unitário | `tests/unit/jobs-webhooks-saida.test.ts` (as duas etapas e o tique) |
| CT-X05 | RF-X03 a RF-X21: dados, casos de uso e Server Actions com o cliente simulado; despacho com modelos | Unitário | `tests/unit/saida-casos-de-uso.test.ts`, `tests/unit/jobs-despacho-e-envio.test.ts` |
| CT-X06 | Domínios a 100% | Cobertura | `npm run test:cobertura` |
| CT-X07 | Banco: SAI02 em diante, cada RPC como administrador, auditor, agente, sem MFA e pela Data API; enfileirar, reservar, concluir, RN-597, reenvio, recifragem, trilha sem segredo | Ensaio de banco | `qa/banco/saida.sql` |
| CT-X08 | Prova 17: sem `20261214100300`, a RPC e o dono gravam IP literal privado, `localhost`, porta fora da 443, credencial na URL e o endereço de metadados, e falham exatamente SAI05a a SAI05h | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-X09 | Entrega real a um receptor público e a fixação do IP atrás do proxy da Vercel | Integração (QA) | preview, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.13.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `lib/env.ts` e `.env.example` com `FEEDSM_VERSAO_CHAVE_INTEGRACOES` (opcional, padrão 1: a CI não precisa dela).
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, Prova 17, etapas novas do tique, rotação da chave e armadilhas.
- `docs/00-controle` (premissas a partir de P-160, ADR 0039 proposta, pendências a partir de PEND-100, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

Medidas em 2026-12-11, no ramo da spec, com as variáveis fictícias da CI:

- `npm run lint` e `npm run typecheck`: sem erro.
- `npm test`: 72 arquivos, 1346 testes. `npm run test:cobertura`: 100% de instruções, ramos, funções e linhas no escopo do `vitest.config.ts` (`lib/dominio/**`, `lib/dominio/enderecos.ts` incluído).
- `npm run build`: sem erro.
- `npm run db:ensaio`: 52 migrações aplicadas duas vezes, 2017 verificações, 185 de `qa/banco/saida.sql` (SAI01 a SAI09), nenhuma falha.
- `npm run db:ensaio:regressao`: as dezessete provas; na Prova 17, sem `20261214100300`, falham exatamente SAI05a a SAI05h.
- `npm run scan`: os quatro scanners limpos. `npm audit --omit=dev --audit-level=critical`: 0 vulnerabilidades.
- Busca de travessões (R17): nada.

## 14. Questões em aberto

1. Aceitar as treze decisões da seção 8 (P-160 em diante propostas)?
2. Aceitar a ADR 0039 proposta (destino de saída conferido em duas portas e fixado na conexão; segredo de webhook gerado e cifrado na aplicação com identificador prévio; rotação por versão com troca condicionada)?
3. Quais regras de fábrica ligar (a tabela da seção 7 do documento de saída), e a partir de que versão?
4. O recorte e a lista da spec 0015 servem?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Contagem da superfície.** A seção 9 previa dezoito Server Actions e dezesseis RPCs; saíram dezesseis ações (dez de webhooks, registros e chamadas em `app/_acoes/integracoes-de-saida.ts`, seis de modelos e regras em `app/_acoes/notificacoes.ts`) e quinze RPCs públicas. A seção 9 foi corrigida.
2. **Sem URL do registro no corpo do webhook (RF-X07).** Ainda não existe rota de registro em `lib/rotas.ts` (as telas são da Fase 5 seguinte); o corpo leva `{id_evento, tipo, ocorrido_em, instalacao, dados}` e o link entra com a rota, na 0015.
3. **`devolvida` na conclusão da entrega.** `privado.concluir_entrega_webhook` aceita um quinto resultado, `devolvida`: a linha reservada que o prazo da execução não alcançou volta a `pendente` sem gastar a tentativa e sem contar falha seguida. Sem ele, um tique curto gastaria a escada sem tentar.
4. **Testes das etapas num arquivo só.** CT-X04 previa `tests/unit/jobs-segredos.test.ts`; os testes da recifragem ficaram em `tests/unit/jobs-webhooks-saida.test.ts`, com a etapa de entrega e o tique. A tabela da seção 11 foi corrigida.
5. **DNS do canal do Teams.** O envio conferido (RF-X02) serve ao webhook; a URL do Teams continua com a conferência sintática da spec 0013 no cadastro. A conferência de DNS dela entra com o envio ao Teams pelo despacho, na 0015.
6. **Prova 17 sem o destino `http`.** O check antigo da coluna (`url like 'https://%'`) já recusava `http` antes da spec, com o mesmo 23514; o caso ficou em SAI03b, fora da Prova.
7. **Porta TypeScript do destino sem o último rótulo numérico.** O `URL` do WHATWG já recusa o host cujo último rótulo é número (lança), então o ramo morto saiu de `motivoDaUrlDeSaida`; o SQL mantém a conferência, e a fixture usa um host com sublinhado para o motivo `host`.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-X14, RF-X20 | RF-255 | parcial (servidor; tela pendente) | Criar, editar, ativar e desativar regras com quem desativou. Sem regras de fábrica (divergência 9), condição simples nem destinatários extras. |
| RF-X12, RF-X13, RF-X15, RF-X20 | RF-257 | parcial (servidor; tela pendente) | Modelos por evento e canal com a lista fechada nas duas portas, restaurar e prévia; usados pelo despacho. Variáveis que o despacho não lê ficam para a 0015. |
| RF-X18 | RF-258 | parcial (servidor; tela pendente) | Registro de entregas sem corpo nem endereço. Reenvio de e-mail e o canal "com problema" ficam pendentes. |
| RF-X12 a RF-X15, RF-X18, RF-X20 | RF-340 | parcial (servidor; tela pendente) | Regras, modelos e registro de entregas. Canais de grupo por evento ficam com o Teams pelo despacho na 0015. |
| RF-X03 a RF-X05, RF-X16, RF-X17 | RF-341 | parcial | Webhooks de saída com segredo exibido uma vez e "terminado em", e a rotação. Slack e a edição das origens de entrada ficam para a 0015. |
| RF-X01 a RF-X09, RF-X16, RF-X17 | RF-381 | parcial (servidor; tela pendente) | Assinatura HMAC, destino conferido no cadastro e a cada entrega, escada, desativação e reenvio. Sem filtro por grupo nem evento de teste. |
| RF-X19 | RF-385 | parcial (servidor; tela pendente) | Chamadas por origem com resultado e erro. O payload guardado para diagnóstico e o reprocessamento ficam para a 0015. |
