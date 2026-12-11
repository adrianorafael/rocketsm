# Spec: Limite de e-mails por hora, alcance das regras de notificação, filtro por grupo no webhook, teste, reenvio e canal com problema, no servidor e sem telas

| | |
| --- | --- |
| **Spec** | `0017-limite-de-email-regras-e-entregas` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.16.0 (a spec 0016 saiu como 0.15.0) |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Fechar, no servidor e sem tela (P-050), a parte da PEND-145 que mexe na fila de saída e no despacho, na ordem de prioridade pedida:

1. **Limite de 20 e-mails por hora (RN-463, PEND-142).** Desde a spec 0016, `privado.avisar_pessoas` manda e-mail a todo chamador. O banco passa a reter, também para o dono, o e-mail que passaria de 20 na hora para o mesmo endereço; ao fim da hora, uma etapa do tique junta os retidos num resumo único ("Você tem 14 atualizações em 9 registros"). Aprovação e incidente grave não contam nem são retidos.
2. **Alcance das regras de notificação (RN-471, RF-255).** Condição simples (prioridade, grupo, serviço, item de catálogo, combinadas com E) e destinatários extras (pessoas, grupos e o dono do serviço), aplicados no despacho com os mesmos filtros de permissão, de autor e de lote de demonstração dos destinatários de hoje.
3. **Filtro por grupo no webhook de saída (RF-381).** A assinatura passa a poder se limitar aos registros de certos grupos.
4. **Enviar teste (RF-257, RF-381).** "Enviar teste para mim" de um modelo de e-mail e "Enviar evento de teste" de um webhook, sem registro real.
5. **Reenvio de e-mail e canal "com problema" (RF-258, RN-470).** O administrador volta à fila um envio em `falhou` ou `dead_letter` ("Tentar agora"); a falha definitiva de e-mail marca o canal da pessoa como "com problema", e o próximo envio bem-sucedido ou o reenvio desmarcam.

Princípio, o mesmo das specs 0007 a 0016: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). O limite é um gatilho em `fila_envios`, o único ponto por onde todo e-mail passa, numa migração própria (Prova 19). A conferência das condições da regra é um gatilho que vale também para o dono, em migração própria (Prova 20), com a porta TypeScript (a validação da Server Action) provada pelas mesmas fixtures (`tests/fixtures/regras-casos.json`).

## 2. O que já existe e não se repete

- A fila `fila_envios` e o despacho (spec 0005): `privado.reservar_eventos`, `gravar_despacho`, `reservar_envios` (sabotada pela Prova 4, nunca recriada), `concluir_envio`; o agrupamento de 2 minutos (RN-599).
- `privado.avisar_pessoas` e `privado.enfileirar_aviso_por_email` (spec 0016), que gravam o aviso por e-mail com o modelo `aviso_conta_email`.
- As regras (`regras_notificacao`, spec 0014) com evento, tipo de registro, papéis destinatários e canais, e as RPCs `ler_regras_notificacao` e `salvar_regra_notificacao`.
- Os webhooks de saída com filtro por tipo (`webhooks_saida.tipos_registro`), `privado.enfileirar_webhooks`, a entrega conferida e o reenvio em lote das `dead_letter` (spec 0014).
- Os modelos de mensagem e `privado.renderizar_modelo` (specs 0014 e 0016), o limitador em Postgres (`lib/dados/limite.ts`) e a linha ACAO (`privado.registrar_acao_de_pessoas`).

## 3. Fora de escopo

- Telas: TELA-224, TELA-225, TELA-231 e TELA-244. Esperam o design aprovado (P-050).
- **Recortados, cada um com pendência proposta (PEND-170 em diante):**
  - Modelo escolhido pela regra (`regras_notificacao.modelo_id`): o administrador não cria modelo (só edita os de fábrica, um por evento e canal), então não há outro modelo a escolher. Pede antes o "criar modelo" (PEND-170).
  - Canal de grupo como destinatário de regra (RN-471, último item): o canal do grupo já tem os eventos próprios (spec 0016); juntar os dois pede decidir a precedência (PEND-171).
  - Modelo editável para o resumo da hora: o texto do resumo é fixo no banco (PEND-172).
  - Slack (RF-253, RF-382, RF-384): o desenho é o app próprio de cada empresa com token de bot, `chat.postMessage` e interações assinadas (`07-integracoes/saida-chat-email-whatsapp-sms.md`, seção 3); nada disso mudou desde a spec 0016 e não há contrato da API do Slack em `node_modules` (PEND-173).
  - Edição, suspensão e rotação das origens de entrada; payload guardado e reprocessamento do RF-385: pedem categoria de retenção nova para o corpo guardado e a decisão de reprocessar com a prova da origem vencida (PEND-174).
  - RF-331 a RF-334 (editores do catálogo e versionamento do formulário), RF-335 e RF-336 (portais e marca, bucket `marca`, limpeza de SVG), RF-337 (SLA e calendários): editores grandes, cada um com spec própria (PEND-175 a PEND-177).
  - RF-351 (kanban no servidor): o quadro, as colunas e o limite de WIP pedem spec própria com o design da TELA do kanban (PEND-178).
  - RF-346 (SSO): o gancho "Before User Created" e o provedor SAML do Supabase Auth não têm contrato conferível em `node_modules` (`@supabase/supabase-js` 2.120.0 não declara a configuração do SAML); fica só a nota de desenho na seção 8, a verificar (PEND-179).
  - Variáveis restantes dos modelos (autor, quando, previsão, portal, solicitante, beneficiário, nota pública): pedem a rota do registro (PEND-100) e mais dados de `privado.reservar_eventos` (PEND-180).
  - Preferência por canal da pessoa (RF-256): o "com problema" desta spec só marca e mostra; a tela de preferências mostra quando existir (PEND-181).

## 4. Requisitos funcionais

### Limite de e-mails por hora (RN-463, PEND-142)

| # | Requisito |
| --- | --- |
| RF-Z01 | Gatilho `trg_fila_envios_vigiar_limite_de_email` (antes da inserção em `fila_envios`, também para o dono): linha de e-mail que chega `pendente` e que conta no limite (RF-Z02) é gravada `retida` quando o mesmo endereço (sem diferença de maiúsculas) já tem 20 linhas que contam, criadas na mesma hora do relógio (UTC, divergência 1). As inserções do mesmo endereço se enfileiram por uma trava de transação, para duas inserções simultâneas não passarem juntas da conta. Desde a 0.16.1 (R0017-03, R0017-06, R0017-07): a trava é tentada sem esperar (até 1 s) e, sem ela ou fora de READ COMMITTED, a linha fica `retida` com `limite_trava_ocupada`, decidida de novo pelo tique; a linha que nasce `falhou` também passa pela conta. |
| RF-Z02 | Não contam no limite e nunca são retidas: aprovação (`*.aprovacao_solicitada`, `*.aprovacao_decidida` e `aprovacao.*`), linha de registro com `incidentes.incidente_grave` (lido no banco pelo `tarefa_id`), o próprio resumo (`notificacao.resumo`) e o teste para mim (`notificacao.teste`). Desde a 0.16.1 (R0017-04, premissa proposta): o aviso de segurança da conta "Papéis de administração alterados" (RN-517, `conta.seguranca`) e a "Nova aprovação" do repasse (`aprovacao.repassada`). Desde a 0.16.2 (R0017-12, premissa proposta), o `conta.seguranca` tem teto próprio: no máximo um e-mail por destinatário e pessoa afetada a cada 10 minutos (janela móvel, contando só os e-mails que foram para envio); o seguinte da janela nasce `suprimida` com `seguranca_na_janela` e a pessoa afetada em `detalhes.pessoa_afetada`, e o aviso no app sai sempre. Retida, suprimida, descartada, bloqueada e resumida também não contam. |
| RF-Z03 | Resumo da hora (`privado.gerar_resumos_email(p_agora)`, etapa `resumos_email` do tique): para cada endereço com linhas `retida` de uma hora que já acabou, grava uma linha `notificacao.resumo` com `id_evento` determinístico (endereço e hora; o tique repetido não duplica), assunto "Você tem N atualizações em M registros" e o corpo com uma linha por linha retida (assunto e, quando houver, o número do registro), até 50 linhas. As retidas passam a `resumida` com o id do resumo em `detalhes`. Destinatário inativo, anonimizado ou de lote de demonstração não recebe: as retidas dele viram `suprimida` (`destinatario_inativo`). Desde a 0.16.1 (R0017-05): a retida que chega depois do resumo da hora dela vai a um resumo complementar (id por endereço, hora e menor id), e só vira `resumida` a que está num resumo gravado; antes de resumir, as retidas por trava ocupada são decididas de novo (R0017-03). |

### Alcance das regras (RN-471, RF-255)

| # | Requisito |
| --- | --- |
| RF-Z04 | `regras_notificacao.condicoes` (objeto com as chaves `prioridades`, `grupos`, `servicos`, `itens_catalogo`, cada uma lista não vazia de até 50; chave ausente não filtra) e os destinatários extras `pessoas` (até 50), `grupos_destino` (até 20) e `dono_servico`. Duas portas para a conferência das condições (`motivoDasCondicoes`, `privado.condicoes_de_regra_invalidas`), provadas por `tests/fixtures/regras-casos.json`; o gatilho `trg_regras_notificacao_conferir_condicoes` recusa (23514) também para o dono (Prova 20). |
| RF-Z05 | Casamento: a regra vale para o registro quando cada chave presente casa (E entre chaves, OU dentro da lista): prioridade do registro, grupo atribuído, serviço do registro, item de catálogo do item de requisição. Registro sem o campo não casa com a chave. |
| RF-Z06 | Despacho (`privado.reservar_eventos` recriada por cópia): as regras que não casam saem do cálculo, também os canais das regras de SLA; os destinatários extras passam pelos mesmos filtros (perfil ativo, não anonimizado, mesmo lote de demonstração, permissão de leitura como o destinatário, o autor não recebe). Regra de nota privada não aceita destinatário extra (restrição do esquema). |
| RF-Z07 | `public.ler_alcance_regra_notificacao(id)` e `public.definir_alcance_regra_notificacao(id, atualizado_em, condicoes, pessoas, grupos, dono_servico)`: administrador ativo com MFA, trava pela `atualizado_em`, ids conferidos (pessoa existe, grupo existe), trilha pela auditoria da tabela. RPCs novas, sem mudar `regra_em_json` (R10: o código da 0.15.0 lê a regra por esquema estrito). |

### Filtro por grupo no webhook (RF-381)

| # | Requisito |
| --- | --- |
| RF-Z08 | `webhooks_saida.grupos` (lista de até 50, vazia vale todos). `privado.enfileirar_webhooks` (recriada por cópia) só enfileira quando o grupo atribuído do registro está na lista. `public.definir_grupos_webhook_saida(id, grupos, atualizado_em)` e o campo `grupos` na nova leitura `public.ler_grupos_webhook_saida(id)`. |

### Enviar teste (RF-257, RF-381)

| # | Requisito |
| --- | --- |
| RF-Z09 | `public.enviar_teste_modelo(id)`: só modelo de e-mail ativo ou inativo; renderiza com os valores de exemplo fixos do banco (registro INC0000000 fictício, `aviso.*` e `conta_*` com textos de exemplo, link `https://exemplo.invalid/teste`) e grava uma linha `notificacao.teste` para o e-mail do próprio administrador, lido de `perfis` (nunca de quem chama). A Server Action passa antes pelo limitador (5 por hora por pessoa). Desde a 0.16.1 (R0017-01), a RPC confere o mesmo limite, os dois testes juntos, pela trilha ACAO do ator na última hora, e recusa com `54000`. |
| RF-Z10 | `public.enviar_evento_teste_webhook(id)`: só assinatura ativa; grava uma entrega `feedsm.teste` com carga sintética (`{"teste": true, ...}`, sem registro), que segue a entrega conferida. Mesmo limitador, também na RPC (R0017-01). |

### Reenvio e canal com problema (RF-258, RN-470)

| # | Requisito |
| --- | --- |
| RF-Z11 | `public.reenviar_envio(id)`: só linha em `falhou` ou `dead_letter`; volta a `pendente` com zero tentativas e próxima tentativa agora; desmarca o "com problema" do destinatário no canal; linha ACAO sem endereço nem corpo. Desde a 0.16.1 (R0017-02): com destinatário, confere de novo perfil ativo, não anonimizado, no mesmo lote, com o mesmo endereço e com a permissão de leitura de hoje; sem isso, a linha vira `suprimida` e a resposta é `{"reenviado": false}`. O e-mail reenviado ganha `criado_em` de agora e passa pela conta do limite como um envio novo. Desde a 0.16.2 (R0017-11), a mensagem é interna quando o evento da linha ou qualquer evento agrupado em `detalhes.eventos` é interno. |
| RF-Z12 | Falha definitiva de e-mail (o provedor diz que não é transitória): a etapa `envios` chama `privado.marcar_canal_com_problema(envio, codigo)`, que grava em `privado.canais_com_problema` (pessoa, canal, código curto, desde) só se a linha está em `dead_letter`, é de e-mail e tem destinatário. Desde a 0.16.1 (R0017-09), a etapa só chama a marca pela falha atribuível ao endereço (`falhaDoEndereco`, hoje o 400 `validation_error` do Resend); 401, 403, cota, rede e 5xx contam em `falhas_do_provedor`, sem marca. O envio bem-sucedido seguinte ao mesmo destinatário e canal desmarca (gatilho). |
| RF-Z13 | `public.ler_canais_com_problema()`: administrador ou auditor; nome, canal, código e desde, sem endereço. |

### Server Actions

| # | Requisito |
| --- | --- |
| RF-Z14 | Em `app/_acoes/notificacoes.ts` e `app/_acoes/integracoes-de-saida.ts`, com `exigirAdministracao(['administrador'])` (leitura do "com problema" também para auditor), Zod, caso de uso e as mensagens do domínio: `lerAlcanceDaRegra`, `definirAlcanceDaRegra`, `enviarTesteDoModelo`, `reenviarEnvio`, `lerCanaisComProblema`, `lerGruposDoWebhook`, `definirGruposDoWebhook`, `enviarEventoDeTesteDoWebhook`. |

## 5. Requisitos não funcionais

- `lib/dominio/**` coberto a 100% por `npm run test:cobertura`, sem banco e sem rede.
- O resumo, o teste e o reenvio nunca devolvem corpo nem endereço à tela; o log das etapas grava só contagens e códigos.
- Mensagens em pt-BR num só lugar por domínio (R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Etapa `resumos_email` com lote de 200 endereços por tique; o índice `idx_fila_envios_email_hora` sustenta a conta do gatilho.

## 6. Modelo de dados

Quatro migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura existente muda. Nenhuma função que uma prova anterior sabota ou remove é recriada (`reservar_envios` da Prova 4, `registrar_auditoria` da 10, `usuario_ativo` da 13, `anonimizar_titular` da 14).

`20261217100000_amplia_fila_regras_e_webhooks.sql`:

| Objeto | Papel |
| --- | --- |
| `fila_envios.estado` aceita `retida` e `resumida`; índice `idx_fila_envios_email_hora` | RF-Z01, RF-Z03 |
| `regras_notificacao.condicoes`, `pessoas`, `grupos_destino`, `dono_servico`; `ck_regras_nota_privada_extras` | RF-Z04, RF-Z06 |
| `webhooks_saida.grupos` | RF-Z08 |
| `entregas_webhook.evento` aceita `feedsm.teste` | RF-Z10 |
| `privado.canais_com_problema` (fora de `public`, sem grant) | RF-Z12 |
| `privado.condicoes_de_regra_invalidas`, `privado.regra_casa` | RF-Z04, RF-Z05 |

`20261217100100_cria_resumo_alcance_teste_e_reenvio.sql`: `privado.email_conta_no_limite`, `privado.gerar_resumos_email`, `privado.reservar_eventos` e `privado.enfileirar_webhooks` (recriadas por cópia), `privado.marcar_canal_com_problema`, o gatilho `trg_fila_envios_desmarcar_problema` e as RPCs públicas da seção 4, só `authenticated`.

`20261217100200_limita_emails_por_hora.sql`: o gatilho `trg_fila_envios_vigiar_limite_de_email`. Migração própria para a Prova 19.

`20261217100300_protege_condicoes_de_regra.sql`: o gatilho `trg_regras_notificacao_conferir_condicoes`. Migração própria para a Prova 20.

Nenhuma tabela nova em `public`.

Correções da revisão independente (0.16.1, `docs/09-seguranca/revisao-spec-0017.md`), migrações novas e aditivas; funções recriadas por cópia inteira da última versão, mesma assinatura e mesmas chaves na resposta (R10):

| Migração | Correção |
| --- | --- |
| `20261217100400_limita_testes_por_hora.sql` | R0017-01: `privado.conferir_limite_de_testes` e as duas RPCs de teste (Prova 21) |
| `20261217100500_isenta_avisos_de_seguranca_e_repasse.sql` | R0017-04: `privado.avisar_pessoas_com_tipo`, `email_conta_no_limite`, `avisar_pessoas`, `public.definir_papeis_usuario` e `privado.repassar_aprovacoes` (Prova 25) |
| `20261217100600_cria_trava_do_limite_de_email.sql` | R0017-03, R0017-06: `privado.travar_endereco_de_email`, a trava que nunca espera (Provas 23 e 24 a trocam) |
| `20261217100700_conta_o_limite_de_email.sql` | `privado.motivo_de_retencao_de_email`, a conta comum do gatilho, do reenvio e do tique |
| `20261217100800_ajusta_limite_de_email.sql` | R0017-03, R0017-06, R0017-07: o gatilho do limite pela conta comum, também para a linha que nasce `falhou` (a Prova 19 remove com a 100200) |
| `20261217100900_reconfere_reenvio.sql` | R0017-02: `public.reenviar_envio` (Prova 22) |
| `20261217101000_completa_resumo_da_hora.sql` | R0017-05, R0017-03: `privado.gerar_resumos_email` |
| `20261217101100_compara_condicoes_como_numero.sql` | R0017-08: `privado.regra_casa` (Prova 26) |

Correções da reconferência (0.16.2, seção 6.3 da revisão), no mesmo molde:

| Migração | Correção |
| --- | --- |
| `20261217101200_reconfere_eventos_agrupados_no_reenvio.sql` | R0017-11: `public.reenviar_envio`, o interno por todos os eventos de `detalhes.eventos` (Prova 29; a Prova 22 remove esta com a 100900) |
| `20261217101300_agrupa_avisos_de_seguranca.sql` | R0017-12: `privado.avisar_seguranca_da_conta` e `public.definir_papeis_usuario`, a janela de 10 minutos do `conta.seguranca` (Prova 30; a Prova 25 remove esta com a 100500) |

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): as Server Actions chamam `lib/casos-de-uso/administracao/notificacoes.ts` e `integracoes-de-saida.ts`, que decidem em `lib/dominio/notificacoes/*` (puro) e gravam por `lib/dados/notificacoes.ts` e `lib/dados/saida.ts` (só `rpc`). O tique fala com o banco por `lib/dados/filas.ts`.

## 8. Regras de negócio e divergências

Ordem de cada e-mail na fila: inserção → gatilho de nota privada (REV-031) e gatilho do limite → `pendente` ou `retida` → envio ou resumo ao fim da hora.

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Hora do limite.** A RN-463 diz "por hora" e "resumo enviado ao fim da hora"; o aceite usa 10h00 a 11h00. Vale a hora cheia do relógio (UTC, igual à de Brasília em horas cheias) contada pela criação da linha, não uma janela móvel: o resumo sai no primeiro tique depois da virada.
2. **O que é "e-mail do FeedSM".** Vale toda linha de e-mail da fila: eventos de registro, avisos da administração (`conta.aviso`, `webhook.desativado`) e avisos de SLA. O convite e o link de senha que saem pelo Auth (spec 0012) não passam pela fila e ficam fora.
3. **Isenção.** A RN-463 isenta "aprovações e incidente grave". Vale: aprovação pedida, decidida e lembrete; registro marcado incidente grave no momento da inserção. Avisos de segurança da conta (papel de administração, RN-517) contavam na 0.16.0; desde a 0.16.1, pela recomendação da revisão (R0017-04), não contam, como premissa proposta ao PO (seção 14).
4. **Retido que não sai.** A RN-463 não diz o que acontece com o retido de quem foi desativado na hora. Vale: suprimido, como a fila faz com destinatário sem permissão (RF-258).
5. **Condições.** A RN-471 lista tipo, prioridade, grupo, serviço e item de catálogo; o tipo já existe (`tipo_registro`). Vale E entre as chaves e OU dentro de cada lista; registro sem o campo não casa.
6. **Destinatários extras.** A RN-471 lista pessoa, grupo, coordenador, dono do serviço e canal de grupo; o RF-255 lista papéis e "lista fixa". Vale: papéis de hoje mais pessoas fixas, grupos fixos (os membros) e o dono do serviço; canal de grupo recortado (PEND-171). Os extras passam pela mesma permissão de leitura: pessoa sem acesso ao registro não recebe.
7. **Regras de SLA.** O despacho de SLA usa os papéis do relógio e os canais de todas as regras do evento. Vale: só os canais das regras que casam; sem nenhuma, `app` e `email` como hoje; os extras das regras de SLA que casam também recebem.
8. **Com problema.** A RN-470 manda marcar o canal "nas preferências", que não existem (RF-256). Vale: tabela fora de `public`, lida pela administração; nada deixa de ser enviado por causa da marca.
9. **Teste do webhook.** O catálogo de eventos não tem evento de teste. Vale `feedsm.teste`, aceito só para a entrega de teste; não é assinável.
10. **SSO (RF-346), só desenho.** O caminho esperado é o provedor SAML do Supabase Auth com o gancho "Before User Created" recusando quem não tem convite. Nada foi implementado: o contrato não está em `node_modules` (a verificar em https://supabase.com/docs/guides/auth/enterprise-sso).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Oito Server Actions; oito RPCs públicas novas, só `authenticated` (a 0.16.0 dizia nove; corrigido na 0.16.1, R0017-10); nenhuma tabela nova em `public`; uma etapa nova do tique (`resumos_email`) e uma chamada nova na etapa `envios` |
| **Autorização** | `exigirAdministracao` nas ações (404 e trilha); o banco exige de novo o administrador ativo com MFA (auditor só na leitura do "com problema") |
| **Inundação (RN-463)** | O limite está no banco, no único ponto de entrada da fila, também para o dono; a conta usa o endereço, não o perfil, e a trava de transação impede a corrida. O aviso de segurança da conta, isento, tem a janela de 10 minutos por destinatário e pessoa afetada (R0017-12, Prova 30); duas chamadas simultâneas para a mesma pessoa ficam em série pela trava da linha do perfil |
| **Fatos do banco** | Incidente grave, grupo atribuído, serviço, item de catálogo, dono do serviço, e-mail do teste e permissão de leitura saem do banco; quem chama só escolhe ids, conferidos |
| **Teste** | Só para o próprio e-mail do administrador; carga do webhook sintética, sem dado de registro; limite de 5 por hora na Server Action e na RPC (R0017-01, Prova 21) |
| **Reenvio** | Só `falhou` e `dead_letter`; nunca `bloqueada_nota_privada`, `suprimida`, `retida` nem `enviado`; destinatário conferido de novo e limite por hora como envio novo (R0017-02, Prova 22); interno por todos os eventos agrupados na linha (R0017-11, Prova 29) |
| **Riscos residuais** | (1) A hora cheia permite até 40 e-mails em dois minutos na virada (divergência 1). (2) O resumo lista os assuntos dos retidos, que já tinham passado pela permissão do destinatário no despacho. (3) A trava por endereço serializa as inserções do mesmo endereço; desde a 0.16.1 ela nunca espera mais de 1 s e não forma deadlock (Prova 23): sob disputa, a linha fica retida por trava ocupada até o tique seguinte, um atraso, nunca uma perda. (4) O dono que grava `criado_em` retroativo põe a linha numa hora passada; nenhuma função faz isso (R0017-07). (5) O endereço inexistente costuma voltar como bounce assíncrono, que só o webhook do provedor traria: a verificar (CT-Z09) |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Nenhum campo novo de pessoa em `public`. `privado.canais_com_problema` guarda o id da pessoa, o canal e um código curto do provedor, sem endereço; sai na anonimização pelo gatilho `trg_perfis_limpar_canais_com_problema` (a linha de `perfis` fica, só ganha `anonimizado_em`; a chave estrangeira com `on delete cascade` cobre a remoção física) e não é lida pela sessão.

## 10. Critérios de aceite

```
RF-Z01, RF-Z03 (RN-463)
  DADO um coordenador que recebeu 20 e-mails entre 10h00 e 10h40
  QUANDO surgem mais 5 eventos até 11h00
  ENTÃO os 5 ficam retidos e, no primeiro tique depois das 11h00, ele recebe um único resumo com os 5

RF-Z02
  DADO o mesmo coordenador com 20 e-mails na hora
  QUANDO chega a aprovação pedida para ele ou o aviso de um incidente grave
  ENTÃO o e-mail sai na hora

RF-Z01 (Prova 19)
  DADO o dono do banco gravando a 21ª linha de e-mail da hora para o mesmo endereço
  QUANDO grava
  ENTÃO a linha fica retida

RF-Z05, RF-Z06 (RN-471)
  DADO a regra "INC P1 do serviço ERP Protheus avisa a dona do serviço"
  QUANDO nasce um INC P1 do ERP Protheus
  ENTÃO Fernanda recebe; num INC P2 do mesmo serviço, não

RF-Z08 (RF-381)
  DADO o webhook filtrado pelo grupo Redes
  QUANDO um INC de outro grupo é criado
  ENTÃO nenhuma entrega é gravada para ele

RF-Z11, RF-Z12 (RN-470)
  DADO o e-mail recusado como endereço inexistente
  QUANDO a etapa de envios conclui
  ENTÃO a linha vai a dead_letter, o canal de e-mail da pessoa fica com problema, e o reenvio do administrador o desmarca
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-Z01 | RF-Z04, RF-Z05: conferência das condições e entradas | Unitário | `tests/unit/regras-alcance.test.ts` |
| CT-Z02 | Paridade da conferência das condições com o banco pelas fixtures | Unitário e banco | `tests/unit/regras-paridade.test.ts`, `qa/banco/limites-e-regras.sql` (LIM01) |
| CT-Z03 | RF-Z03, RF-Z12: etapas `resumos_email` e marcação na etapa `envios` com repositórios falsos | Unitário | `tests/unit/limites-e-regras-casos-de-uso.test.ts` |
| CT-Z04 | RF-Z07 a RF-Z11, RF-Z13, RF-Z14: casos de uso, dados e ações | Unitário | `tests/unit/limites-e-regras-casos-de-uso.test.ts` |
| CT-Z05 | Domínios a 100% | Cobertura | `npm run test:cobertura` |
| CT-Z06 | Banco: limite e isenções, resumo, alcance no despacho, filtro por grupo, teste, reenvio, com problema, RPCs por papel | Ensaio de banco | `qa/banco/limites-e-regras.sql` |
| CT-Z07 | Prova 19: sem `20261217100200` e `20261217100800`, a 21ª linha da hora sai `pendente` e falham exatamente as LIM04, LIM14a, LIM14b e LIM14d | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-Z08 | Prova 20: sem `20261217100300`, o dono grava condição com chave desconhecida, lista vazia, valor fora do domínio e lista longa, e falham exatamente as LIM08 | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-Z09 | E-mail real recusado pelo provedor como definitivo (qual código o Resend devolve para o endereço inválido, e o bounce assíncrono) e o resumo num provedor real | Integração (QA) | preview, a verificar |
| CT-Z10 | Correções da revisão (0.16.1): limite de testes na RPC (LIM12), reenvio reconferido (LIM13), trava sem espera e corrida com duas conexões (LIM14), avisos isentos (LIM15), casamento por número (LIM16), linha que nasce falhou (LIM04e), resumo complementar (LIM05h) | Ensaio de banco | `qa/banco/limites-e-regras.sql` |
| CT-Z11 | Provas 21 a 26: cada correção de segurança da revisão derruba exatamente as suas verificações quando sai | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-Z13 | Correções da reconferência (0.16.2): o reenvio com evento interno agrupado (LIM13e) e o aviso de segurança sem rajada, as 30 chamadas da sondagem T18 (LIM17) | Ensaio de banco | `qa/banco/limites-e-regras.sql` |
| CT-Z14 | Provas 27 a 30: o resumo complementar, a conferência do isolamento, os eventos agrupados no reenvio e a janela do aviso de segurança derrubam exatamente as suas verificações quando saem | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-Z12 | Falha do provedor ou da configuração não marca a pessoa; o limite de testes recusado pelo banco vira `limite_de_taxa` | Unitário | `tests/unit/canal-com-problema.test.ts`, `tests/unit/limites-e-regras-casos-de-uso.test.ts` |

## 12. Impacto na documentação e no release

- Versão 0.16.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- Nenhuma variável de ambiente nova (`.env.example` sem mudança, conferido).
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md` e o runbook (`docs/08-processos/operacao-e-runbooks.md`): contagens, Provas 19 e 20, etapa nova e armadilhas.
- `docs/00-controle` (premissas P-220 em diante, ADR 0042 proposta, pendências PEND-170 em diante, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

Em 2026-12-11, no worktree já juntado com a base (a7c1990):

- `npm run lint`, `npm run typecheck` e `npm run build` (com as variáveis fictícias da CI) sem erro.
- `npm run test:cobertura`: 81 arquivos, 1497 testes; `lib/dominio/**` a 100% (linhas, ramos, funções e instruções).
- `npm run db:ensaio`: 60 migrações, 2184 verificações, nenhuma falha; `limites-e-regras.sql` com 93 (LIM01 a LIM11).
- `npm run db:ensaio:regressao`: vinte provas; a Prova 19 derruba exatamente LIM04a a LIM04d e a Prova 20 exatamente LIM08a a LIM08e.
- `npm run scan`, `npm audit --omit=dev --audit-level=critical` (0 vulnerabilidades) e a busca por travessão limpos.
- CT-Z09 (provedor real) fica a verificar num preview.

## 14. Questões em aberto

1. Aceitar as dez decisões da seção 8 (P-220 em diante propostas)?
2. Os avisos de segurança da conta (papel de administração concedido, RN-517) devem ficar fora do limite como as aprovações? A 0.16.1 os isenta pela recomendação da revisão (R0017-04), como premissa proposta; a 0.16.2 limita a rajada a um e-mail por destinatário e pessoa afetada a cada 10 minutos (R0017-12, decisão do orquestrador, premissas P-236 e P-237 propostas). O PO confirma ou desfaz.
3. Aceitar a ADR 0042 proposta (limite no gatilho da fila por endereço e hora cheia, retido e resumido como estados da fila, resumo montado no banco)?
4. O recorte e a lista das pendências servem?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. O gatilho do limite se chama `trg_fila_envios_vigiar_limite_de_email`, não `trg_fila_envios_limitar_email`: o Postgres dispara os gatilhos `before` da mesma tabela em ordem alfabética, e o limite precisa rodar depois de `trg_fila_envios_sem_nota_privada`, para não reter (e depois resumir) uma linha que o bloqueio da nota privada mudaria. Linha `bloqueada_nota_privada` não conta nem é retida.
2. `privado.marcar_canal_com_problema` recebe também o código curto do provedor (até 60 caracteres), gravado em `canais_com_problema.codigo`; o envio corta antes.
3. A marca do canal com problema sai na anonimização por gatilho (`trg_perfis_limpar_canais_com_problema`), não pela chave estrangeira: a anonimização não apaga a linha de `perfis` (seção 9b corrigida).
4. Os casos CT-Z03 e CT-Z04 ficaram num só arquivo, `tests/unit/limites-e-regras-casos-de-uso.test.ts`.
5. As isenções do limite (RF-Z02) moram numa função própria, `privado.email_conta_no_limite(tipo, tarefa)`, usada pelo gatilho e pela conta; a Prova 19 remove só o gatilho.
6. Correções da revisão (0.16.1): o reenvio de e-mail muda a `criado_em` da linha para agora (a conta e o resumo são pela `criado_em`), então o registro de entregas mostra a hora do reenvio e a retenção conta dali. A resposta `{"reenviado": false}` sinaliza a linha suprimida, sem chave nova (R10). A retida por trava ocupada (`limite_trava_ocupada`) é decidida de novo dentro de `privado.gerar_resumos_email`, para o tique da 0.16.0 também a alcançar. O teste do ensaio com duas conexões usa o `dblink` do contrib do Postgres (`postgresql-contrib-16` na CI).

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-Z01 a RF-Z03 | RF-251 | parcial | Limite de 20 e-mails por hora com resumo (RN-463, que nenhum RF cita; o canal e-mail é o mais próximo). |
| RF-Z04 a RF-Z07 | RF-255 | parcial (servidor; tela pendente) | Condições e destinatários extras; modelo por regra e canal de grupo recortados. |
| RF-Z09 | RF-257 | parcial (servidor; tela pendente) | Enviar teste para mim. |
| RF-Z11 a RF-Z13 | RF-258 | parcial (servidor; tela pendente) | Reenvio e canal com problema. |
| RF-Z08, RF-Z10 | RF-381 | parcial (servidor; tela pendente) | Filtro por grupo e evento de teste. |
