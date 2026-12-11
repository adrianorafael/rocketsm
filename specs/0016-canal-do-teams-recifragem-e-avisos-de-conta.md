# Spec: Canal do Teams pelo despacho, recifragem da chave de dados e avisos de conta pelos modelos, no servidor e sem telas

| | |
| --- | --- |
| **Spec** | `0016-canal-do-teams-recifragem-e-avisos-de-conta` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.15.0 (a spec 0015 saiu como 0.14.0) |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2, `node:crypto` (AES-256-GCM, SHA-256), o envio conferido da spec 0014 (`node:dns`, `node:https`). Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Fechar, no servidor e sem tela (P-050), as três pendências que a PEND-106 marca como prioritárias e que bloqueiam o primeiro release ou deixam um envio sem a defesa da ADR 0039:

1. **Recifragem da chave de dados (PEND-103).** `FEEDSM_CHAVE_DADOS` ganha número de versão e uma etapa própria do tique que recifra as respostas sensíveis do catálogo (RN-625) com a chave atual, com a mesma troca condicionada ao nonce antigo da spec 0014. Até ela existir, `FEEDSM_CHAVE_DADOS_ANTERIOR` não podia sair (RB-12).
2. **Canal do Teams pelo despacho (RF-254, RF-383, RN-467, RN-594, PEND-095, PEND-104).** O grupo escolhe os eventos do canal; o despacho grava a linha do canal na fila com destino indireto (`grupo:<id>`, nunca a URL); o envio decifra a URL só na hora, monta o cartão adaptável com o Markdown neutralizado, respeita 3 envios por segundo por URL e passa pelo envio conferido (DNS conferido e conexão fixada no IP, ADR 0039). O cadastro do canal também passa a resolver o nome.
3. **Avisos de conta pelos modelos (PEND-061).** Os avisos que a administração já grava no aplicativo (papéis de administração, grupo restrito, aprovação repassada ou sem substituto, webhook desativado) saem também por e-mail pelo modelo `aviso_conta_email`; a desativação avisa os coordenadores dos grupos com registros abertos da pessoa (RN-511); o convite e o link de definição de senha saem pelos modelos `conta_convite_email` e `conta_definir_senha_email` quando a instalação tem provedor de e-mail.

Princípio, o mesmo das specs 0007 a 0014: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). Os fatos que decidem quem recebe (que grupo, que evento, se o registro é de demonstração, se o grupo ainda tem o canal) saem do banco; o TypeScript só monta o texto. A guarda da linha do canal fica num gatilho que vale também para o dono, em migração própria (Prova 18). As regras com porta TypeScript (famílias de variáveis do modelo e renderização) têm duas portas provadas pelas mesmas fixtures (`tests/fixtures/canais-casos.json`).

**Recorte.** A PEND-106 lista também RF-331 a RF-337, RF-346, RF-351, Slack, modelo por regra, condições e destinatários extras, "enviar teste", filtro por grupo no webhook, edição das origens de entrada, payload e reprocessamento do RF-385, as variáveis restantes dos modelos e o reenvio de e-mail com o canal "com problema" do RF-258. Juntos não cabem com qualidade. Entra o que bloqueia o release (PEND-103) e o que hoje sai sem a defesa de SSRF ou não sai (PEND-095, PEND-104, PEND-061); o resto vai para a spec 0017 (seção 3), cada um com o motivo.

## 2. O que já existe e não se repete

- `lib/cifragem.ts` com as duas finalidades e a chave anterior só para leitura; a etapa `segredos` (spec 0014) que recifra os segredos de integração; a tabela `respostas_sensiveis` (spec 0002) com `versao_chave`, sem nenhum gravador ainda.
- O canal do Teams por grupo cifrado com AAD `grupos:canal_teams_url_cifrada:<id>` (spec 0013) e a conferência sintática do cadastro (`conferirUrlDoTeams`).
- O despacho e a fila (spec 0005): `privado.reservar_eventos`, `gravar_despacho`, `reservar_envios`, `concluir_envio` e o gatilho REV-031 `privado.recusar_nota_privada_na_saida`; os modelos `<evento>_<canal>` lidos uma vez por lote (spec 0014).
- O envio conferido `postarConferido` (spec 0014, RF-X02): resolve todos os endereços, recusa qualquer um não público, fixa a conexão no endereço conferido, não segue redirecionamento, 10 s e 64 KB.
- O limitador em Postgres (`lib/dados/limite.ts`, `public.eventos_limite`).
- `privado.avisar_pessoas` (spec 0011), que grava o aviso no aplicativo, e o modelo `conta_troca_email` com `privado.modelo_de_conta` (spec 0014).

## 3. Fora de escopo

- Telas: TELA-230 (aba Teams com os eventos do canal) e as de notificações. Esperam o design aprovado (P-050).
- **Para a spec 0017**, cada um com o motivo:
  - RF-331 a RF-334 (editores do catálogo, versionamento do formulário), RF-335 e RF-336 (portais e marca, bucket `marca`, limpeza de SVG), RF-337 (SLA e calendários), RF-351 (kanban): editores grandes, sem relação com a saída; cada um pede spec própria.
  - RF-346 (SSO): o gancho "Before User Created" do Auth não tem contrato em `node_modules`.
  - Slack (RF-253, RF-382, RF-384): não há fluxo de instalação OAuth no app nem contrato da API do Slack em `node_modules`; a tabela `instalacoes_slack` não tem gravador.
  - Modelo escolhido pela regra (`regras_notificacao.modelo_id`), condições simples e destinatários extras da RN-471: mudam `privado.reservar_eventos`, que junta os destinatários de várias regras.
  - "Enviar teste para mim" e "Enviar evento de teste"; filtro por grupo no webhook de saída (RF-381): mudam `privado.enfileirar_webhooks` e pedem evento sintético.
  - Edição, suspensão e rotação das origens de entrada; payload guardado e reprocessamento do RF-385: pedem categoria de retenção nova para o corpo guardado.
  - Variáveis restantes dos modelos (autor, quando, previsão, portal, solicitante, beneficiário, texto da nota pública com serializador seguro): pedem mais dados de `privado.reservar_eventos` e a rota do registro (PEND-100).
  - Reenvio de e-mail e canal "com problema" do RF-258 (RN-470): pedem a preferência por canal da pessoa (RF-256), que não existe.
- Botões do cartão do Teams ("Abrir no FeedSM", "Assumir", "Aprovar"): não há rota de registro em `lib/rotas.ts` (PEND-100, desvio previsto na divergência 7).
- Mensagem pessoal no Teams (regra com canal `teams` para uma pessoa): exige bot (P-022, Fase 2); continua contando `sem_destino`.
- O limite de 20 e-mails por hora (RN-463).

## 4. Requisitos funcionais

### Recifragem da chave de dados (PEND-103, ADR 0023 item 4, CTRL-019)

| # | Requisito |
| --- | --- |
| RF-Y01 | `FEEDSM_VERSAO_CHAVE_DADOS` (opcional, inteiro de 1 a 32.767, padrão 1) numera a chave atual de dados; toda gravação com a finalidade `dados` passa a levar essa versão. A leitura continua tentando a chave atual e depois a anterior. |
| RF-Y02 | O AAD da resposta sensível é `respostas_sensiveis:valor_cifrado:<item_requisicao_id>:<nome_tecnico>` (`aadDaRespostaSensivel`, divergência 13). Quem vier a gravar a tabela usa a mesma função. |
| RF-Y03 | Etapa `dados_cifrados` do tique: `privado.dados_a_recifrar(versao, lote)` lê até 50 respostas com versão abaixo da atual; cada uma é decifrada (chave atual ou anterior), cifrada de novo com a atual e o mesmo AAD, e gravada por `privado.regravar_dado_cifrado` só se o nonce antigo ainda é o da linha. O que não decifra conta `sem_chave` e fica como está. Funções próprias, sem ampliar as da spec 0014 (R10: o `switch` da 0.13.0 não conhece a coluna nova); lista fechada nas duas pontas. |

### Canal do Teams pelo despacho (RF-254, RF-383, RN-467, RN-594, PEND-095, PEND-104)

| # | Requisito |
| --- | --- |
| RF-Y04 | Eventos do canal por grupo (RN-467): `grupos.canal_eventos`, lista fechada `registro_criado`, `atribuido_sem_responsavel`, `sla_alerta`, `sla_violado`, `incidente_grave`, padrão vazia (nada sai até o administrador escolher). `public.definir_eventos_canal_grupo(grupo, eventos, atualizado_em)` grava com a trava e só em grupo com o canal do Teams ligado; `public.ler_eventos_canal_grupo(grupo)` devolve canal, eventos e a lista permitida. Administrador ativo com MFA. |
| RF-Y05 | Cadastro com DNS (PEND-095): ao definir a URL do canal, a Server Action resolve o nome pelo envio conferido e recusa o nome que aponta para rede interna ("Este endereço aponta para uma rede interna e não pode receber mensagens."). |
| RF-Y06 | Despacho: `privado.destinos_de_canal(evento)` devolve, decidido no banco, os grupos que recebem o evento: o grupo atribuído do registro, ativo, com `canal_chat = 'teams'` e URL gravada, e o evento do canal (mapa na divergência 1) na lista dele; nunca registro ou grupo de lote de demonstração nem nota privada. O despacho grava uma linha `teams` por grupo com destino `grupo:<id>`, sem destinatário, com o texto do modelo `<evento>_teams` quando existe e ativo, senão o texto fixo; registro sensível sai sem título (RN-031, RN-457). SLA violado, incidente grave, P1 e aprovação saem na hora; o resto espera os 2 minutos do agrupamento (RN-599). |
| RF-Y07 | Envio (`lib/casos-de-uso/jobs/canal-teams.ts`): lê a URL cifrada por `privado.canal_teams_para_envio(grupo)` (só grupo ativo com o canal ligado), decifra com o AAD da linha, monta o cartão adaptável (divergência 7; Markdown básico neutralizado e corte em 24 KB, RN-594), espera a vez no limite de 3 por segundo por URL (chave com o SHA-256 da URL, nunca a URL; divergência 6) e envia por `postarConferido`. 2xx é `enviado`; 408, 429 (com `Retry-After`), 5xx, tempo, rede e DNS repetem pela escada da fila; 3xx, 4xx, destino não público, canal removido, destino malformado e URL que não decifra são `dead_letter`. A URL nunca vai para log, erro gravado, fila ou resposta. |
| RF-Y08 | Guarda no banco (Prova 18): `trg_fila_envios_conferir_canal` recusa (23514), também para o dono, a linha `teams` cujo destino não é `grupo:<id>` de grupo ativo com o canal ligado, de lote de demonstração ou de nota privada. |

### Avisos de conta pelos modelos (PEND-061, RF-257, RN-465)

| # | Requisito |
| --- | --- |
| RF-Y09 | Famílias de variáveis do modelo (divergência 10): modelo de evento, a lista da spec 0014; `conta_*`, `{{link}}` (obrigatório) e `{{pessoa.nome}}`; `aviso_*`, `{{aviso.titulo}}` e `{{aviso.texto}}`. Duas portas (`motivoDoModeloInvalido`, `privado.modelo_invalido`) pelas fixtures comuns. |
| RF-Y10 | Renderização no banco (divergência 11): `privado.renderizar_modelo(texto, valores)` troca cada `{{ variavel }}` da família numa passada só (o valor inserido nunca é expandido de novo); variável sem valor vira texto vazio. Duas portas (`renderizar`, `privado.renderizar_modelo`) pelas fixtures comuns. |
| RF-Y11 | Aviso por e-mail: `privado.avisar_pessoas` grava, além do aviso no aplicativo, uma linha de e-mail na fila (`conta.aviso`) para cada destinatário ativo, não anonimizado, fora de lote de demonstração e com e-mail, com assunto e corpo do modelo `aviso_conta_email` (ou o texto fixo, se o modelo estiver inativo). O aviso de webhook desativado (spec 0014) passa pelo mesmo caminho, sem o e-mail duplicado. |
| RF-Y12 | Desativação (RN-511): `public.desativar_usuario` avisa, no aplicativo e por e-mail, os coordenadores de cada grupo em que a pessoa tem registros abertos como responsável ("Carlos Lima foi desativado e tem 7 registros abertos no grupo Redes. Redistribua."). A pessoa desativada não recebe aviso (RN-042, divergência 9). |
| RF-Y13 | Convite e definição de senha (RN-505): com provedor de e-mail configurado, a etapa `contas` gera o link pelo Auth (`generateLink` com `invite` ou `recovery`) e envia pelo provedor com o modelo `conta_convite_email` ou `conta_definir_senha_email` (ou o texto de fábrica), com chave de idempotência do hash do link. Sem provedor, o e-mail do próprio Auth, como na spec 0012. O link nunca vai à fila nem ao log. |

### Server Actions

| # | Requisito |
| --- | --- |
| RF-Y14 | `lerEventosDoCanalTeams` e `definirEventosDoCanalTeams` em `app/_acoes/configuracao.ts`, com `exigirAdministracao(['administrador'])`, Zod, caso de uso e as mensagens do domínio. |

## 5. Requisitos não funcionais

- `lib/dominio/**` coberto a 100% por `npm run test:cobertura`, sem banco e sem rede. O código de rede do envio ao canal recebe o envio, a decifragem e o limite por injeção nos testes.
- A URL do Teams e o link de convite nunca vão ao log, à trilha, à fila nem ao retorno. O log das etapas grava só contagens e códigos.
- Mensagens em pt-BR num só lugar por domínio (R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Etapa `dados_cifrados` com lote de 50; o envio ao canal usa o lote e o prazo da etapa `envios`.

## 6. Modelo de dados

Quatro migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura existente muda. Nenhuma função que uma prova anterior sabota ou remove é recriada (em especial `privado.reservar_envios`, da Prova 4).

`20261216100000_amplia_canal_de_grupo_e_modelos_de_conta.sql`:

| Objeto | Papel |
| --- | --- |
| `grupos.canal_eventos` (fora do grant de leitura da sessão) | RF-Y04 |
| `privado.modelo_invalido` (recriada com as famílias), `privado.variaveis_da_familia`, `privado.renderizar_modelo` | RF-Y09, RF-Y10 |
| modelos de fábrica `aviso_conta_email`, `conta_convite_email`, `conta_definir_senha_email` | RF-Y11, RF-Y13 |
| `privado.modelos_ativos` (recriada sem os `aviso_*`) | RF-Y06 |

`20261216100100_cria_rpcs_do_canal_de_grupo.sql`: `public.definir_eventos_canal_grupo` e `public.ler_eventos_canal_grupo`, só `authenticated`.

`20261216100200_cria_saida_ao_canal_recifragem_e_avisos.sql`: `privado.destinos_de_canal`, `privado.canal_teams_para_envio`, `privado.dados_a_recifrar`, `privado.regravar_dado_cifrado`, `privado.avisar_pessoas` (recriada com o e-mail), `privado.enfileirar_aviso_por_email`, `privado.desativar_webhook_por_falhas` (recriada sem o e-mail próprio), `privado.avisar_desativacao` e `public.desativar_usuario` (recriada com o aviso), sem execução para `public`, `anon` e `authenticated` nas de `privado`.

`20261216100300_protege_saida_ao_canal.sql`: o gatilho `trg_fila_envios_conferir_canal`. Migração própria para a Prova 18.

Nenhuma tabela nova.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): as Server Actions chamam `lib/casos-de-uso/administracao/configuracao.ts`, que decide em `lib/dominio/configuracao/*` e `lib/dominio/notificacoes/*` (puros), confere o DNS por uma porta (`lib/integracoes/http/saida.ts`) e grava por `lib/dados/configuracao.ts` (só `rpc`). Os jobs falam com o banco por `lib/dados/filas.ts` e com o limitador por `lib/dados/limite.ts`.

## 8. Regras de negócio e divergências

Ordem de cada envio ao canal: reserva (já confirmada) → destino `grupo:<id>` → canal lido do banco → decifra → cartão → limite por URL → envio conferido (DNS, IP fixado) → conclusão.

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Mapa dos eventos do canal.** A RN-467 lista cinco eventos de canal; o outbox tem os tipos de `eventos_atividade`, sem "incidente grave". Vale: `criado` → `registro_criado`; `atribuido` com o registro sem responsável no despacho → `atribuido_sem_responsavel`; `sla_alerta` → `sla_alerta`; `sla_violado` → `sla_violado`; `criado`, `estado_alterado`, `atribuido` e `prioridade_alterada` de INC com `incidentes.incidente_grave` → `incidente_grave`. Um evento que cai em dois eventos do canal gera uma linha só por grupo.
2. **Grupo do canal.** A RN-467 fala do "canal do grupo". Vale o grupo atribuído do registro no momento do despacho.
3. **Registro sensível.** A spec 0014 tirou o sensível do webhook; a RN-031 e a RN-457 mandam o canal compartilhado levar o registro sem título. Vale a RN-031: o sensível vai ao canal sem título, descrição nem variáveis (o modelo renderiza o título vazio).
4. **Lote de demonstração.** Nenhum documento trata o canal. Vale a regra do webhook (spec 0014, divergência 7): nada do lote sai da instalação.
5. **Escada do canal.** A RN-470 dá 1, 5, 15, 60 e 240 minutos; a fila usa a escada da SD-120 (spec 0005). Vale a da fila, a mesma do e-mail.
6. **Limite por URL.** A RN-594 limita a 3 por segundo por URL. Vale: a chave do limite é o SHA-256 da URL (dois grupos com a mesma URL dividem o limite; a URL não fica em `eventos_limite`); a linha que não cabe espera a vez dentro do prazo da execução e, sem vez, volta sem gastar tentativa.
7. **Cartão sem botões.** O documento de saída mostra botões `Action.OpenUrl`. Vale: até existir a rota do registro (PEND-100), o cartão leva o assunto em destaque e o corpo, sem botões; o corpo já traz "Abrir:" com o link quando a instalação souber montá-lo.
8. **Teams pessoal.** Regra de notificação com canal `teams` para pessoa continua `sem_destino` (P-022).
9. **Aviso de desativação.** A PEND-061 fala em "aviso de desativação"; a RN-042 diz que usuário desativado não recebe notificações e a RN-511 manda avisar o coordenador. Vale: o aviso vai aos coordenadores dos grupos com registros abertos da pessoa (e aos administradores quando o grupo não tem coordenador ativo); a pessoa não recebe.
10. **Famílias de variáveis.** A spec 0014 tem uma lista só e obriga `{{link}}` em `conta_*`. O aviso não tem link. Vale: prefixo `aviso_` com `aviso.titulo` e `aviso.texto`; `conta_` ganha `pessoa.nome`.
11. **Onde o aviso é renderizado.** O envio não sabe o tipo da linha (`privado.reservar_envios` não o devolve e não pode ser recriada: Prova 4). Vale: o aviso é renderizado no banco, numa porta provada pelas fixtures da renderização do TypeScript.
12. **Convite pelo modelo.** A RN-505 diz que o servidor chama `inviteUserByEmail`. Vale: com provedor de e-mail, `generateLink` e o modelo; sem provedor, o caminho da spec 0012. O comportamento do `generateLink` num projeto fica a verificar (PEND-060).
13. **AAD de chave composta.** A ADR 0023 pede `<tabela>:<coluna>:<id>`; `respostas_sensiveis` tem chave composta. Vale `respostas_sensiveis:valor_cifrado:<item_requisicao_id>:<nome_tecnico>` (o nome técnico não tem `:`).
14. **Recifragem em funções próprias.** Vale uma etapa e funções novas (`dados_cifrados`), sem ampliar `segredos_a_recifrar` e `regravar_segredo` (o código da 0.13.0 em execução durante o deploy não conhece a coluna nova).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Duas Server Actions; duas RPCs públicas novas, só `authenticated`; nenhuma tabela nova; uma etapa nova do tique (`dados_cifrados`) e o ramo `teams` da etapa `envios` |
| **Autorização** | `exigirAdministracao` nas ações (404 e trilha); o banco exige de novo o administrador ativo com MFA |
| **SSRF (RN-595, CTRL-016)** | Cadastro do canal com DNS; a cada envio, o envio conferido da ADR 0039 (todos os endereços conferidos, conexão no endereço conferido, sem redirecionamento, tempo e tamanho limitados) |
| **Segredo** | A URL do canal só existe em claro na memória do envio; a fila guarda `grupo:<id>`; o limite guarda o hash. A recifragem dos dados usa a troca condicionada ao nonce |
| **Fatos do banco** | Grupo, eventos do canal, demonstração, nota privada e o canal ainda ligado saem do banco, no despacho e de novo no envio; o gatilho da Prova 18 vale para o dono |
| **Injeção no cartão** | Texto em `TextBlock` com o Markdown básico neutralizado (RN-594); o JSON é montado por `JSON.stringify`, nunca por concatenação |
| **Link de convite** | Só na memória da etapa `contas` e no e-mail; chave de idempotência do hash |
| **Riscos residuais** | (1) `generateLink` com `invite` e `recovery` conferido nos tipos, comportamento a verificar num projeto (PEND-060). (2) O formato aceito pelo fluxo do Workflows (versão do cartão, resposta 202) a verificar num canal real. (3) A espera pela vez do limite ocupa a execução do tique (no máximo o prazo da etapa) |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Nenhum campo novo de pessoa. O aviso por e-mail leva o nome da pessoa citada (o mesmo texto do aviso no aplicativo) e vai só a administradores ou coordenadores ativos. O cartão do canal não leva nome nem e-mail de pessoa.

## 10. Critérios de aceite

```
RF-Y03 (PEND-103)
  DADO a chave de dados trocada com FEEDSM_VERSAO_CHAVE_DADOS=2 e a anterior configurada
  QUANDO o tique roda
  ENTÃO as respostas sensíveis da versão 1 passam à 2, continuam decifrando e o texto cifrado muda

RF-Y06 (RN-467)
  DADO o grupo "Redes" com canal no Teams e só o evento "SLA violado" ligado
  QUANDO um INC do grupo é criado
  ENTÃO nada é gravado para o canal

RF-Y06, RF-Y07 (RN-031, RN-457)
  DADO o RITM sensível atribuído ao grupo "RH Operações", com canal e "atribuído sem responsável" ligado
  QUANDO o evento é enviado
  ENTÃO o cartão traz o número e a frase, sem o título

RF-Y07 (PEND-095)
  DADO o canal cujo nome passa a resolver para um endereço da rede interna
  QUANDO chega o próximo envio
  ENTÃO nada é enviado, a linha vai a dead_letter com "destino_nao_publico"

RF-Y07 (PEND-104)
  DADO 25 linhas para a mesma URL
  QUANDO o tique roda
  ENTÃO nunca saem mais de 3 no mesmo segundo e as 25 saem na mesma execução, se o prazo couber

RF-Y08 (Prova 18)
  DADO o dono do banco gravando uma linha teams com a URL no destino, de lote de demonstração ou de nota privada
  QUANDO grava
  ENTÃO recebe 23514

RF-Y11, RF-Y12 (PEND-061)
  DADO Carlos Lima, responsável por 7 registros abertos do grupo Redes
  QUANDO Marcos o desativa
  ENTÃO a coordenadora de Redes recebe o aviso no aplicativo e o e-mail pelo modelo, e Carlos não recebe nada
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-Y01 | RF-Y02, RF-Y04, RF-Y07, RF-Y09, RF-Y10: AAD, eventos do canal, destino, cartão, famílias e renderização | Unitário | `tests/unit/canais-dominio.test.ts` |
| CT-Y02 | Paridade das famílias e da renderização com o banco pelas fixtures | Unitário e banco | `tests/unit/canais-paridade.test.ts`, `qa/banco/canais.sql` (CAN01) |
| CT-Y03 | RF-Y03, RF-Y07: etapas com repositório, envio e limite falsos (recifragem, cartão, limite por URL, definitiva, transitória, prazo) | Unitário | `tests/unit/jobs-canal-e-dados.test.ts` |
| CT-Y04 | RF-Y05, RF-Y06, RF-Y13, RF-Y14: despacho com canal, cadastro com DNS, convite pelo modelo, dados e ações | Unitário | `tests/unit/jobs-despacho-e-envio.test.ts`, `tests/unit/configuracao-casos-de-uso.test.ts`, `tests/unit/supabase-admin.test.ts` |
| CT-Y05 | Domínios a 100% | Cobertura | `npm run test:cobertura` |
| CT-Y06 | Banco: CAN02 em diante, RPCs por papel, destinos do canal, envio, recifragem, avisos por e-mail, desativação | Ensaio de banco | `qa/banco/canais.sql` |
| CT-Y07 | Prova 18: sem `20261216100300`, o dono grava linha `teams` com a URL no destino, de grupo sem canal, de lote de demonstração e de nota privada, e falham exatamente as CAN08 | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-Y08 | Envio real a um fluxo do Workflows e o convite por `generateLink` num projeto | Integração (QA) | preview, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.15.0 no `package.json`, no `package-lock.json` e no CHANGELOG, acima da 0.14.0 da spec 0015.
- `lib/env.ts`, `.env.example` e `tests/unit/apoio/ambiente.ts` com `FEEDSM_VERSAO_CHAVE_DADOS` (opcional, padrão 1).
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md` e o runbook da rotação (`docs/08-processos/operacao-e-runbooks.md`, RB-12): contagens, Prova 18, etapa nova, rotação da chave de dados e armadilhas.
- `docs/00-controle` (premissas a partir de P-200, ADR 0041 proposta, pendências a partir de PEND-140, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

- `npm test`: 78 arquivos e 1448 testes; `npm run test:cobertura` com `lib/dominio/**` a 100% (CT-Y01 a CT-Y05).
- `npm run db:ensaio`: 56 migrações e 2091 verificações, 74 delas de `qa/banco/canais.sql` (CT-Y02, CT-Y06).
- `npm run db:ensaio:regressao`: dezoito provas; a Prova 18 derruba exatamente CAN08a a CAN08g (CT-Y07).
- Lint, typecheck, build com as variáveis falsas da CI, os quatro scanners, `npm audit --omit=dev --audit-level=critical` e a busca por travessão sem achados.
- CT-Y08 (fluxo real do Workflows e `generateLink` num projeto) fica a verificar no preview.

## 14. Questões em aberto

1. Aceitar as catorze decisões da seção 8 (P-200 em diante propostas)?
2. Aceitar a ADR 0041 proposta (canal de grupo pela fila com destino indireto, URL decifrada só no envio, limite pelo hash da URL; AAD de chave composta; aviso renderizado no banco em duas portas)?
3. O recorte e a lista da spec 0017 servem?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. A linha do Teams que não teve vez no limite da URL volta pela mesma saída do envio sem provedor (`concluir_envio(..., 'sem_provedor', ...)` com `erro = 'limite_do_canal'` e próxima tentativa imediata) e entra na contagem `devolvidos` da etapa `envios`, sem gastar tentativa. A spec não dizia por qual saída voltava.
2. A espera pela vez no limite (passos de 350 ms, até o prazo da etapa; sem prazo, até 5 s) ocupa o tempo do tique; o que não coube volta pelo desvio 1. Medir no preview se o volume real pede outra estratégia.
3. As verificações do ensaio que leem o efeito de uma função volátil guardam o resultado com `set_config` num comando e conferem no seguinte (o instantâneo do Postgres não mostra o efeito no mesmo comando): CAN03 e CAN05. Armadilha registrada no `AGENTS.md`.
4. O grupo inativo recusa tarefa nova, então a fixture do grupo inativo (CAN03f, CAN08c) desativa o grupo depois de inserir o registro.
5. A neutralização de Markdown escapa também colchetes, então `[INC-1]` sai como `\[INC-1\]` no cartão. Se o Teams mostra a barra invertida, é a verificar no preview (CT-Y08).

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-Y04, RF-Y06 a RF-Y08 | RF-254 | parcial (servidor; tela pendente) | Canal do Teams pelo despacho com DNS, IP fixado, limite por URL e Markdown neutralizado. Sem botões até a rota do registro (PEND-100). |
| RF-Y04, RF-Y05, RF-Y14 | RF-383 | parcial (servidor; tela pendente) | Eventos do canal por grupo e DNS no cadastro. |
| RF-Y04 | RF-325 | parcial (servidor; tela pendente) | Eventos do canal do grupo. |
| RF-Y06, RF-Y11 | RF-340 | parcial (servidor; tela pendente) | Canal de grupo por evento e avisos de conta pelos modelos. |
| RF-Y09, RF-Y10 | RF-257 | parcial (servidor; tela pendente) | Famílias de variáveis e renderização no banco. Variáveis restantes ficam para a 0017. |
| RF-Y13 | RF-322 | parcial | Convite pelo modelo com provedor; comportamento do `generateLink` a verificar. |
| RF-Y11, RF-Y12 | RF-321 | parcial | Desativação avisa os coordenadores por aplicativo e e-mail. |
| RF-Y11 | RF-328 | parcial | E-mail aos administradores na troca de papel de administração (RN-517). |
