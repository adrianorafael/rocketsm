# Operação e runbooks

Este documento reúne a rotina de operação de uma instalação do FeedSM e os runbooks para as falhas mais prováveis. Cada runbook tem o mesmo formato: sintoma (o que alguém percebe), diagnóstico (onde olhar e o que procurar), ação (passos concretos, na ordem), verificação (como saber que resolveu) e comunicação (quem avisar, por qual canal, com que conteúdo). Os runbooks valem para qualquer instalação (D-022): o alvo é sempre nomeado pelo slug e pelo ref do inventário de instalações ([atualizacao-de-versoes-em-varias-instalacoes.md](atualizacao-de-versoes-em-varias-instalacoes.md), seção 4). Seguem a skill `development-pattern-for-web-apps`: build quebrado se conserta com o log na mão (R16), banco não volta com o rollback do código (R10), segredo não passa pela conversa (R1), comando com efeito em produção é executado pela pessoa, com o alvo nomeado, nunca com `--yes`.

Fase: rotina e runbooks são **MVP**, salvo onde marcado.

## 1. Convenções

| Item | Convenção |
| --- | --- |
| Identificadores | `RB-nn` para runbooks. Prefixo local, sem faixa no README (ver relatório da Fase 1). |
| Alvo | `SLUG` e `REF` copiados do inventário. Exemplo: `metalpar`, `SEU-PROJECT-REF-DA-METALPAR`. |
| Registro do atendimento operacional | Todo runbook executado vira um INC na instalação interna do fornecedor (o FeedSM operando o próprio FeedSM), com o número do runbook no título. Ex.: INC0000318 "RB-05 metalpar: fila de notificações parada". |
| Nomes de tabelas e jobs | Tabelas conforme `05-dados/esquema-sql-inicial.sql`: `relogios_sla`, `violacoes_sla`, `fila_envios`, `entregas_webhook`, `webhooks_saida`, `origens_integracao`, `entregas_recebidas`, `eventos_recebidos`, `execucoes_job`, `auditoria`. Jobs pelo nome gravado em `execucoes_job.nome` ([filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md), SD-132): `tique` (etapas `sla`, `entradas`, `despacho`, `envios`, `entregas_presas`, `webhooks_saida`, `antivirus`, `retencao`, `contas`, `segredos`, `dados_cifrados` e `resumos_email`; `retencao` e `contas` nas specs 0008, 0011 e 0012, ver RB-14; `webhooks_saida` e `segredos` na spec 0014; `dados_cifrados` na spec 0016; `resumos_email` na spec 0017), `sla` do `pg_cron`, `fechamento_automatico`, `lembretes_aprovacao`, `expiracao_carrinho`, `retencao_lgpd`, `reset_demo`, `verificacao_cotas`, `limpeza_limites`, `limpeza_tecnica`. Não há rota HTTP de agendador: os jobs são Vercel Schedules com alvo `function` (`app/api/interno/tique`, `app/api/interno/lembretes`, `app/api/interno/diario`), privados e sem segredo de chamada, e jobs `pg_cron` (ADR 0020, `estrutura-do-repositorio.md` SD-060). |
| SQL de diagnóstico | Somente leitura, rodado pelo operador no SQL Editor do projeto ou por `psql` com a URL lida de arquivo fora do Git. Nunca colar resultado com dado pessoal em chat ou ticket externo. |
| Fontes | "Conferido": documentação oficial lida em 2026-12-05, com URL. "Segundo a skill": conferido pela skill. "A verificar": não conferido. |

## 2. Rotina de operação

| Tarefa | Frequência | Como | Responsável |
| --- | --- | --- | --- |
| Conferir backups | Diária (automática), revisão semanal | Pro: painel Database, Backups. Free: log do job de dump ([provisionamento-por-empresa.md](provisionamento-por-empresa.md), seção 13.1) | Operador de plantão |
| Ensaio de restauração | **Trimestral** (N3, P-001) e antes do primeiro go-live | RB-03, modo ensaio | Operador, com registro do tempo |
| Conferir inventário contra a realidade | A cada rollout e mensal | `supabase migration list --remote=<ref>` e versão no rodapé | Operador |
| Carregar feriados do ano seguinte | Anual, em novembro | `npm run db:seed -- --referencia --feriados <ano>` (nome provisório) em cada instalação; o administrador revisa os estaduais e municipais | Operador e administrador da instalação |
| Revisar alertas do Dependabot e `npm audit` | Semanal no upstream | Skill, release-e-deploy, seção 4 | Segurança |
| Revisar acessos do fornecedor nas contas dos clientes (Modelo A) | Trimestral | Membros do time Vercel e da organização Supabase | Product Owner |
| Rotação de segredos | Anual, ao sair alguém com acesso, ou após suspeita | RB-12 | Operador |
| Verificar atividade de projetos Free | Semanal | Painel do Supabase; e-mail de aviso de pausa | Operador (RB-10) |
| Revisar log de integrações com erro | Semanal | Painel de integrações da instalação | Administrador da instalação |

## 3. Runbooks

### RB-01: build quebrado na Vercel (R16)

**Sintoma.** Deploy da instalação com estado de erro depois de avançar o espelho para uma tag; produção continua no deploy anterior (a Vercel só troca o domínio quando o build termina). Ou um ramo do upstream com preview vermelho.

**Diagnóstico.**
1. Identificar o deploy que falhou: `vercel ls` no projeto da instalação.
2. Baixar o log **completo** do build: `vercel inspect <url> --logs > /tmp/build-metalpar.log 2>&1` e ler de baixo para cima (subcomandos segundo a skill, conferidos com `--help` em `vercel` 68.0.0; conferir com `--help` na versão em uso).
3. Classificar pela taxonomia da skill (vercel-build-e-correcao, seção 4):

| Classe | Sinais no log | Dono da correção |
| --- | --- | --- |
| Ambiente da instalação | `lib/env.ts` lista variável ausente ou inválida; erro de conexão com o banco | Operador, no painel da instalação; o código não muda |
| Código | `Type error`, `Module not found`, falha de pré-renderização | Desenvolvedor, no upstream |

4. Se a mesma tag passou nas outras instalações e falhou só nesta, a causa quase sempre é ambiente: comparar `vercel env list --environment production` desta instalação com o `.env.example` da tag (comando conferido em vercel.com/docs/environment-variables/manage-across-environments).

**Ação.**
- Ambiente: nomear a variável e o ambiente, cadastrar com `vercel env add NOME --environment production --sensitive` (o valor é digitado pela pessoa, nunca colado em chat) e fazer redeploy. Nunca inventar valor padrão no código.
- Código: reproduzir no upstream com `vercel pull --environment=preview && vercel build`, corrigir a causa raiz, provar localmente (tipos, lint, testes, scanners), um push no ramo de correção, nova tag PATCH. Teto de três voltas; na terceira falha, parar e escalar com a hipótese (skill).
- Proibido: `ignoreBuildErrors`, `@ts-ignore`, apagar teste, redeploy sem mudança.

**Verificação.** Deploy em estado pronto; rodapé com a versão nova; verificação pós-deploy da seção 8 do documento de atualização.

**Comunicação.** Se a janela estourou: e-mail ao contato técnico do cliente ("A atualização para a 1.5.0 foi adiada; a versão 1.4.2 continua no ar sem impacto"). Interno: INC com o trecho do log que fundamentou o diagnóstico, sanitizado (nunca o log inteiro: pode conter valores).

> **Dado** a tag `v1.5.0` implantada com sucesso em `demo` e falhando em `metalpar` com "EMAIL_REMETENTE_PADRAO: não definida",
> **Quando** o operador segue o RB-01,
> **Então** classifica como falha de ambiente, cadastra a variável em Production de `metalpar`, faz redeploy, e nenhum commit é feito no upstream.

### RB-02: migração falhou

**Sintoma.** `npx supabase db push --remote=$REF` termina com erro durante a atualização de uma instalação.

**Diagnóstico.**
1. Ler a mensagem do CLI. Situações conhecidas, segundo a skill (lidas no código do CLI 2.120.0, não relidas na 3.4.0):

| Mensagem ou situação | Causa | Ação |
| --- | --- | --- |
| Erro SQL no meio de um arquivo | O arquivo roda num lote só: tudo volta, a versão não é registrada, os arquivos seguintes não rodam | Ver passo 3 |
| "Found local migration files to be inserted before the last migration on remote database." | Arquivo com número menor que o último aplicado | No upstream: recriar a migração com número novo (`supabase migration new`) e gerar PATCH |
| "Remote migration versions not found in local migrations directory." | Alguém alterou o schema da instalação por fora (painel) | Incidente de processo: trazer a mudança para um arquivo no upstream; `migration repair` só corrige o registro, não aplica SQL |
| `lock_timeout` ou espera longa | Outra consulta segura o lock | Repetir fora do pico; a migração deve começar com `SET LOCAL lock_timeout` |
| Índice `CONCURRENTLY` que falhou | Índice fica inválido | `DROP INDEX CONCURRENTLY IF EXISTS` numa migração nova e reaplicar |

2. Confirmar o estado: `npx supabase migration list --remote=$REF` mostra até onde foi.
3. Como o código da instalação ainda é o anterior (a migração vem antes do código, AT-11), **a produção não está quebrada**. Não avançar o espelho.

**Ação.**
1. Parar o rollout da versão em todas as instalações (AT-10).
2. Reproduzir num projeto descartável com o dump da instalação restaurado (RB-03, modo ensaio) para entender a falha com volume real.
3. Corrigir **para a frente** com uma migração nova no upstream (nunca editar a que falhou, AT-17), nova tag PATCH ou `rc`, recomeçar da onda 1.
4. Restaurar os dumps do passo 1 da atualização só se a migração tiver deixado dado inconsistente fora de transação (caso do `CONCURRENTLY`), via RB-03.

**Verificação.** `migration list --remote=$REF` com Local igual a Remote depois da correção; verificação pós-deploy completa.

**Comunicação.** Contato técnico: "A atualização foi suspensa antes de qualquer mudança visível; nova data em até 5 dias úteis". Interno: INC e registro no CHANGELOG da correção.

> **Dado** a migração `20261202100000_servico_catalogo_migrar.sql` falhando na `agrosul` com erro de chave duplicada,
> **Quando** o operador consulta `migration list --remote`,
> **Então** a versão `20261202100000` não aparece em Remote, o espelho da `agrosul` continua na `v1.4.2`, e o rodapé continua `1.4.2`.

### RB-03: restauração de backup e ensaio trimestral

**Sintoma (restauração real).** Perda ou corrupção de dados por erro de operação, bug ou conta comprometida, que não se corrige para a frente.
**Sintoma (ensaio).** Agenda trimestral; o inventário mostra "último ensaio" há mais de 90 dias.

**Diagnóstico.**
1. Definir o ponto de restauração desejado (data e hora antes do dano) e quanto dado escrito depois será perdido.
2. Fontes disponíveis: Pro, backups diários dos últimos 7 dias em Database, Backups (conferido em supabase.com/docs/guides/platform/backups); Free, os dumps do job agendado; qualquer plano, os dumps feitos antes da última atualização.
3. Lembrar: backup de banco não inclui objetos do Storage, e restaurar não traz de volta objetos apagados depois do backup (mesma página). Anexos vêm da cópia própria (provisionamento, seção 13.1).

**Ação: ensaio trimestral (CT-MIG-011).**
1. Criar um projeto Supabase descartável (Free), sem conectar a nenhum projeto Vercel.
2. Restaurar os três dumps mais recentes da instalação, com a URL do descartável lida de arquivo fora do Git:

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file backups/metalpar-papeis.sql \
  --file backups/metalpar-schema.sql \
  --command 'SET session_replication_role = replica' \
  --file backups/metalpar-dados.sql \
  --dbname "$URL_DO_PROJETO_DESCARTAVEL"
```

   (Sequência da skill, a partir de supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore.)
3. Cronometrar do início ao fim. Rodar a fumaça contra o descartável: contagem de registros por tipo igual à da origem no horário do dump; um INC aleatório com notas, vínculos e trilha de auditoria; `migration list` igual.
4. Anotar no inventário: data, origem, tempo, resultado. **Apagar o projeto descartável**: ele tem dado real.

**Ação: restauração real.**
1. Ligar o aviso de manutenção do portal da instalação; o projeto fica inacessível durante a restauração pelo painel (conferido em supabase.com/docs/guides/platform/backups).
2. Pro: restaurar pelo painel, no backup mais próximo antes do dano. Free ou dumps: restaurar num **projeto novo**, conferir, e trocar as variáveis da instalação para ele (a integração do Marketplace precisa ser reconectada ao recurso novo; a verificar na página da integração), com redeploy.
3. Reaplicar migrações posteriores ao backup, se houver: `npx supabase db push --remote=<ref>` (a pessoa responde à confirmação).
4. Restaurar anexos da cópia própria para o mesmo caminho de bucket.
5. Senhas de papéis personalizados não vêm no backup diário e precisam ser redefinidas (mesma página): refazer a senha do papel `feedsm_integracao` e atualizar `FEEDSM_INTEGRACAO_POSTGRES_URL` ([provisionamento-por-empresa.md](provisionamento-por-empresa.md), PV-16), e conferir o hook de token (PV-17).
6. Restauração em projeto novo: a configuração do projeto não vem no dump (SMTP próprio, Site URL e Redirect URLs do Auth, provedores de SSO, buckets e políticas de Storage, se não estiverem em migração). Refazer pelas seções 10 e 11 do [provisionamento-por-empresa.md](provisionamento-por-empresa.md) e atualizar o ref no inventário, que muda.

**Verificação.** Fumaça em produção; contagem por tipo coerente com o ponto de restauração; `migration list` Local igual a Remote; versão do app compatível com o schema restaurado.

**Comunicação.** Antes: contato técnico e administradores, com o ponto de restauração e o período de dados que será perdido. Depois: e-mail com o horário de retorno e a lista de ações para os usuários (ex.: "registros abertos entre 14:00 e 15:20 de terça precisam ser reabertos"). Se a causa for incidente de segurança, seguir também RB-08 ou RB-09.

> **Dado** o ensaio trimestral da `agrosul` com os dumps de 2026-12-04,
> **Quando** o operador restaura no projeto descartável e roda a fumaça,
> **Então** a contagem de INC, RITM e CHG é igual à da origem no horário do dump, o tempo é anotado no inventário, e o projeto descartável é apagado no mesmo dia.

### RB-04: SLA não está contando

**Sintoma.** Painel de SLA mostra o mesmo percentual há horas; registros vencidos sem escalonamento; agente relata "o prazo não anda".

**Diagnóstico.**
1. É um registro ou todos? Um só: conferir estado (`em_espera` com motivo que pausa?), estado `pendente` (tarefa aguardando predecessora não conta), calendário associado (feriado, fora do expediente).
2. Todos: verificar os dois caminhos do relógio (ADR 0020). O SLA é avaliado pelo `pg_cron` (`nome = 'sla'`, a cada minuto) e pela etapa `sla` do Schedule `tique` (contagem em `detalhes`):

```sql
select nome, gatilho, chave_execucao, inicio_em, fim_em, resultado,
       itens_processados, restantes, detalhes, erro
from public.execucoes_job
where nome in ('sla', 'tique')
order by inicio_em desc
limit 10;
```

3. Sem linha recente de `sla` (gatilho `pg_cron`): conferir o job `feedsm_sla` em `cron.job` e as falhas em `cron.job_run_details` (supabase.com/docs/guides/cron). Sem linha recente de `tique` (gatilho `schedule`): conferir o Schedule com `vercel schedules executions list tique` (subcomando segundo a skill `vercel:vercel-schedules`, a verificar com `--help`) e o valor de `FEEDSM_PLANO_VERCEL`. Os dois parados ao mesmo tempo aparecem também no alerta de batimento ausente (observabilidade-e-operacao.md SD-086); `/api/saude` não informa fila nem SLA a anônimo (REV-027). Não há rota de agendador nem segredo de chamada para conferir.
4. Conferir se o calendário tem feriados carregados para o ano corrente (rotina anual da seção 2).

**Ação.** Corrigir a causa (agendamento, migração do `pg_cron`, calendário). Executar o recálculo uma vez pelo botão "Recalcular SLA agora" do painel de administração (RF-230, filas-jobs-e-sla.md SD-117), que grava uma linha com `gatilho = 'manual'`. O recálculo usa os horários gravados nos eventos de estado: o relógio é reconstruído, não depende de o job ter rodado no momento.

**Verificação.** Nova linha em `execucoes_job` com `nome = 'sla'` e `resultado = 'ok'` no último minuto, e `tique` com `resultado = 'ok'`; um registro de teste avança no painel; escalonamentos atrasados disparados.

**Comunicação.** Coordenadores dos grupos: "O relógio de SLA ficou parado entre 09:10 e 11:45 e foi recalculado. Alguns registros podem aparecer como vencidos agora". Se o atraso afetou cumprimento contratual, informar o contato técnico.

### RB-05: fila de notificações parada

**Sintoma.** Usuários não recebem e-mail, Slack ou Teams; notificações no app aparecem, as externas não.

**Diagnóstico.**

```sql
select canal, estado, count(*) as qtd, min(criado_em) as mais_antiga
from public.fila_envios
where estado in ('pendente', 'falhou', 'dead_letter')
group by canal, estado
order by mais_antiga;
```

| Resultado | Causa provável |
| --- | --- |
| Muitas `pendente` em todos os canais, mais antiga há mais de 5 min | Etapa `envios` do `tique` não está rodando (mesmo diagnóstico do RB-04 para `nome = 'tique'`; contagem da etapa em `detalhes->'envios'`) |
| Nenhuma linha nova em `fila_envios`, mas registros mudando | Etapa `despacho` parada: `select count(*) from public.eventos_atividade where despachado_em is null and criado_em < now() - interval '5 minutes'` (coluna `despachado_em` pedida em filas-jobs-e-sla.md SD-140) |
| `falhou` ou `dead_letter` só no canal `email` | Provedor de e-mail recusando: chave revogada, domínio não verificado, limite atingido (ADR 0021); ver `ultimo_erro` |
| `falhou` ou `dead_letter` só em `slack` ou `teams` | Token revogado, app removido do workspace, canal arquivado, URL do Workflows apagada |
| Uma pessoa diz que parou de receber e-mail, sem linhas paradas | Limite de 20 e-mails por hora (spec 0017): `select estado, count(*) from public.fila_envios where canal = 'email' and estado in ('retida', 'resumida') and criado_em > now() - interval '1 day' group by 1`. `retida` antiga (mais de 1 h depois da hora em que nasceu) indica a etapa `resumos_email` parada (`detalhes->'etapas'->'resumos_email'` em `execucoes_job`). `suprimida` com `destinatario_inativo` é a pessoa inativa, anonimizada ou do lote de demonstração (ou, desde a 0.16.1, o reenvio de quem não pode mais receber; desde a 0.17.1, também o reenvio cuja linha agrupa um evento interno que a pessoa não lê mais). `suprimida` com `seguranca_na_janela` é o aviso de segurança da conta (`conta.seguranca`) repetido para o mesmo administrador e a mesma pessoa afetada em menos de 10 minutos: só o primeiro sai por e-mail, os avisos no app saem todos, e a pessoa afetada está em `detalhes->>'pessoa_afetada'`. `retida` com `limite_trava_ocupada` é a linha que não conseguiu a trava do endereço em 1 s (outra transação gravando para o mesmo endereço): o tique seguinte decide de novo; se ela persiste por muitos tiques, procure uma transação longa aberta (`pg_stat_activity`). Desde a 0.16.1 não há mais `deadlock detected` por essa trava |
| A pessoa aparece com o canal "com problema" | Falha definitiva do provedor no último e-mail (`public.ler_canais_com_problema`, com o código curto); corrigir o endereço e reenviar pela ação `reenviarEnvio`, que desmarca |

**Ação.** Corrigir a causa. Reenviar as linhas `falhou` e `dead_letter` pelo reenvio manual do painel (filas-jobs-e-sla.md SD-120; no servidor, `public.reenviar_envio` pela ação `reenviarEnvio`, spec 0017), que volta a linha a `pendente` com o mesmo `id_evento`; a unicidade `(id_evento, canal, destino)` impede envio duplo. Notificações com mais de 24 horas: proposta de marcar como `descartado` com registro, para não inundar usuários com mensagens velhas; o app continua mostrando no feed.

**Verificação.** Contagem de `pendente` volta a zero em até 5 minutos; uma notificação de teste chega por e-mail e Slack.

**Comunicação.** Administradores da instalação: período afetado e canais. Usuários: só se o atraso foi superior a 4 horas, por aviso no portal.

### RB-06: webhook de saída falhando

**Sintoma.** Sistema externo do cliente (ex.: ferramenta de BI ou automação) relata que parou de receber eventos; painel de integrações mostra destino com falhas.

**Diagnóstico.**

```sql
select e.webhook_id, w.nome, w.estado, w.falhas_consecutivas,
       e.estado as estado_entrega, e.status_http, count(*) as qtd, max(e.criado_em) as ultima
from public.entregas_webhook e
join public.webhooks_saida w on w.id = e.webhook_id
where e.criado_em > now() - interval '24 hours'
  and (e.status_http >= 400 or e.estado in ('falhou', 'dead_letter'))
group by e.webhook_id, w.nome, w.estado, w.falhas_consecutivas, e.estado, e.status_http;
```

| Status | Causa provável |
| --- | --- |
| 401 ou 403 | O destino rejeita a assinatura: segredo de assinatura trocado de um lado só |
| 404 | URL do destino mudou |
| 5xx ou tempo esgotado | Destino fora do ar |
| Nenhuma tentativa registrada | Destino em `desativada_por_falhas`: 20 entregas seguidas em falha definitiva ou `dead_letter`, ou nenhum sucesso em 72 horas com pendentes (RN-597) |

**Ação.** Ajustar URL ou segredo no painel (o segredo novo é mostrado uma vez); pedir ao responsável do destino que confirme o mesmo valor; reativar o destino; reenviar as entregas falhas do período pelo reenvio manual (RN-598), em ordem, com o mesmo `id_evento`. Conferir que o payload de reenvio continua sem nota privada (R-001).

**Verificação.** Entrega de teste com 2xx; contador de falhas zerado; o destino confirma o recebimento.

**Comunicação.** Responsável técnico do destino e administrador da instalação, com o período sem entrega e o resultado do reenvio.

### RB-07: e-mail de entrada não cria ticket

**Sintoma.** Usuário diz que mandou e-mail para `suporte@metalpar.com.br` e não recebeu número; nenhum INC criado.

**Diagnóstico.**
1. O e-mail chegou ao provedor de entrada? Painel do provedor (L-001): log de mensagens recebidas.
2. Não chegou: DNS. Conferir MX do subdomínio de entrada ou a regra de encaminhamento da caixa (provisionamento, seção 11) com `dig MX suporte.metalpar.com.br +short`.
3. Chegou ao provedor e não ao FeedSM: log da rota `POST /api/v1/webhooks/email-entrada` e a tabela `entregas_recebidas` da origem de e-mail. 401: `EMAIL_ENTRADA_SEGREDO_WEBHOOK` divergente. 5xx: erro de aplicação. Linha em `entregas_recebidas` com `estado = 'pendente'` antiga: etapa `entradas` do `tique` parada (RB-04).
4. Chegou ao FeedSM e foi descartado: log de eventos de integração com o motivo (remetente não cadastrado, anexo bloqueado, tamanho, laço de resposta automática detectado).

**Ação.** Corrigir DNS, segredo ou regra. Para mensagens perdidas no provedor, reprocessar pelo painel do provedor, se ele permitir (a verificar conforme o provedor). Remetente não cadastrado legítimo: o administrador cadastra o usuário ou ajusta a regra (RN-550 a RN-599).

**Verificação.** E-mail de teste de um usuário cadastrado cria INC e recebe resposta com "[INC...]" no assunto; resposta a esse e-mail entra como nota pública no mesmo INC (PA-02 de [processos-de-atendimento.md](processos-de-atendimento.md)).

**Comunicação.** Service Desk N1: período afetado e orientação para conferir a caixa original, se houver cópia. Usuários afetados conhecidos: resposta individual com o número do INC aberto manualmente.

### RB-08: suspeita de vazamento de nota privada (R-001)

**Sintoma.** Solicitante cita, em resposta ou reclamação, um conteúdo que só existia em nota privada; ou teste automatizado de isolamento por canal falha; ou relato de terceiro.

**Diagnóstico (tratar como incidente de segurança desde o início).**
1. Abrir INC interno P1 com `incidente_grave` e acesso restrito (item sensível). Preservar evidências: não apagar a nota, não editar o registro.
2. Identificar o canal de saída: e-mail, Slack e Teams (log do provedor e `fila_envios`), webhook (`entregas_webhook`), exportação, busca, feed, API, Slack ou Teams.
3. Identificar o escopo: quais notas privadas passaram por aquele caminho, desde quando (versão que introduziu o caminho, pelo CHANGELOG), para quais destinatários.

```sql
-- envios cujo corpo contém o texto de uma nota privada do mesmo registro.
-- fila_envios não tem coluna de nota privada; a busca é pelo texto.
select f.id, f.canal, f.destino, f.enviado_em, p.id as nota_privada_id
from public.fila_envios f
join public.notas_privadas p on p.tarefa_id = f.tarefa_id
where f.estado = 'enviado'
  and char_length(p.corpo) >= 20
  and strpos(coalesce(f.assunto, '') || ' ' || f.corpo, p.corpo) > 0
order by f.enviado_em desc;
-- O mesmo para webhooks: entregas_webhook.carga::text no lugar de f.corpo.
-- O gatilho privado.recusar_nota_privada_na_saida já bloqueia essas linhas na
-- gravação (estado bloqueada_nota_privada, REV-031); resultado aqui indica
-- texto reformulado ou gatilho desligado.
```

**Ação.**
1. Conter: desativar o canal afetado na instalação (ex.: desligar notificações por e-mail ou o destino de webhook) e, se o defeito estiver no código, `vercel rollback` para a versão anterior ao caminho vulnerável em **todas** as instalações que rodam a versão afetada (inventário).
2. Corrigir no upstream com teste de isolamento do canal (QA e Segurança, R19), PATCH com a falha nomeada no CHANGELOG.
3. Avaliar com o Product Owner e o cliente se é incidente de segurança com dado pessoal que exige comunicação à ANPD e aos titulares; prazos e forma a verificar em gov.br/anpd (não usar prazo de memória).

**Verificação.** Teste de isolamento do canal passa; repetição do caminho original não expõe a nota; nenhuma nova ocorrência na consulta acima após a correção.

**Comunicação.** Imediata ao Product Owner (revisor humano, D-008) e ao contato técnico do cliente, por telefone e e-mail, com o que se sabe e o que ainda está em apuração. Relatório final com causa, escopo, destinatários e correção. Nada de conteúdo das notas em canais abertos.

> **Dado** um relato de que o solicitante do INC0004512 recebeu por e-mail o texto "GG_FIN_LEITURA", que só existia em nota privada,
> **Quando** o operador executa o RB-08,
> **Então** um INC interno P1 restrito é aberto, o canal de e-mail da instalação é contido em até 1 hora, e o inventário lista todas as instalações na mesma versão para a mesma contenção.

### RB-09: conta de administrador comprometida

**Sintoma.** Login de administrador de origem incomum; alterações em grupos, papéis, integrações ou SLA que ninguém reconhece; alerta do próprio administrador.

**Diagnóstico.**
1. Trilha de auditoria da instalação filtrada pelo usuário e pelas últimas 72 horas: mudanças de papel, criação de origens de integração, exportações, tokens gerados.
2. Logs de autenticação do Supabase Auth (painel, Logs) para o usuário: IPs e horários (a verificar o caminho exato do painel em supabase.com/docs/guides/platform/logs).

**Ação.**
1. Bloquear a conta: desativar o usuário no painel de administração do FeedSM (RF-320 a RF-369), que precisa encerrar as sessões; em paralelo, se necessário, banir pela Auth Admin API com a secret key, num script do operador (`updateUserById` com `ban_duration`, a verificar em supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).
2. Se não há outro administrador ativo, o operador recria o acesso com o procedimento de [bootstrap-do-primeiro-admin.md](../06-acessos-e-administracao/bootstrap-do-primeiro-admin.md) para uma pessoa confirmada pelo contato técnico.
3. Desfazer as alterações maliciosas identificadas na auditoria.
4. Revogar e regenerar tudo que a conta pôde ver ou criar: tokens de origens de integração, segredos de webhook de saída, tokens de canais configurados pelo painel (RB-12).
5. Na volta do usuário legítimo: senha nova e MFA obrigatório (P-006).

**Verificação.** Usuário bloqueado não consegue autenticar; nenhuma ação dele na auditoria depois do bloqueio; integrações funcionando com os segredos novos.

**Comunicação.** Contato técnico do cliente imediatamente; administradores restantes; avaliação de comunicação à ANPD como no RB-08.

### RB-10: projeto Supabase Free pausado

**Sintoma.** Instalação piloto ou de demonstração responde com erro de conexão em toda página; e-mail da Supabase "projeto pausado" na caixa do owner.

**Fatos conferidos** (supabase.com/docs/guides/platform/free-project-pausing): projetos Free com baixa atividade de banco por 7 dias são pausados; a Supabase envia aviso cerca de uma semana antes e confirmação depois; o projeto pode ser restaurado pelo painel em até 90 dias, com dados e configurações; projetos pagos não são pausados por inatividade.

**Diagnóstico.** Painel do Supabase: estado do projeto. Confirmar que não é outro problema (rede, chave revogada).

**Ação.**
1. Painel do Supabase, organização, projeto, "Resume project" e confirmar.
2. Aguardar o projeto ficar saudável; conferir `migration list --remote=<ref>`.
3. Se for piloto com dado real: reavaliar a ida ao plano Pro (D-002, R-003). O aviso de uma semana é o gatilho para essa conversa, não para gerar tráfego artificial.

**Verificação.** Login e fumaça em produção; job de dump agendado volta a rodar com sucesso.

**Comunicação.** Contato técnico: horário da indisponibilidade e recomendação de plano. Na demonstração: só interno.

### RB-11: reset da instalação de demonstração

**Sintoma.** Rotina diária (job `reset_demo`, Schedule `diario-demo` às 03h00 de Brasília, filas-jobs-e-sla.md SD-130 e SD-132) ou apresentação que deixou a demonstração com dados alterados.

**Regra.** O reset **nunca** usa `supabase db reset --remote` (apaga o banco hospedado; a skill proíbe em script). O reset é feito pela própria aplicação, com as funções de lote do modo demonstração (P-008, RF-400 a RF-419, RN-650 a RN-699).

**Diagnóstico.** Conferir que a instalação é a `demo` do inventário e que `FEEDSM_PERMITE_DEMO=true` está só nela. Última execução:

```sql
select gatilho, chave_execucao, inicio_em, fim_em, resultado, detalhes, erro
from public.execucoes_job
where nome = 'reset_demo'
order by inicio_em desc
limit 3;
```

Linha `em_execucao` presa há mais de 6 minutos (3 vezes a duração máxima) vira `erro` com `erro = 'abandonada'` na próxima execução (SD-107); a exclusão mútua pelo índice `uq_execucoes_job_em_execucao` impede dois resets ao mesmo tempo.

**Ação.**
1. O Schedule `diario-demo` chama a função agendada `app/api/interno/diario`, privada e sem rota pública (ADR 0020), que executa o job `reset_demo` só quando `FEEDSM_PERMITE_DEMO=true` e a instalação é a dedicada de demonstração.
2. O job remove o lote de demonstração carregado (uma instalação tem no máximo um lote, RN-652 em diante: registros, notas, anexos, aprovações, vínculos, usuários fictícios; a auditoria do lote fica, P-029) e carrega um lote novo do cenário "Empresa Exemplo", com datas relativas ao dia.
3. Configuração de marca e o administrador real da demo não fazem parte do lote e permanecem.
4. Reset manual: botão "Restaurar demonstração" no painel (`/administracao/modo-demonstracao`), que chama a mesma função com `gatilho = 'manual'`.

**Verificação.** Contagem de registros igual à do cenário padrão (cerca de 900, 300 usuários fictícios); nenhum registro sem identificador de lote além da configuração base; painel de SLA com dados do dia.

**Comunicação.** Nenhuma externa. Falha do reset: aviso no canal interno antes da próxima apresentação agendada.

> **Dado** a instalação `metalpar` com `FEEDSM_PERMITE_DEMO=false`,
> **Quando** o job `reset_demo` é disparado (Schedule ou botão do painel),
> **Então** o job grava em `execucoes_job` a linha `reset_demo` com `resultado = 'erro'` e `erro = 'demonstracao_nao_permitida'`, e nenhum registro é removido.

> **Dado** a instalação `demo` e uma requisição externa a `https://demo.feedsm.com.br/api/interno/diario`,
> **Quando** a requisição chega,
> **Então** recebe 404, porque a função agendada não atende como rota pública (estrutura-do-repositorio.md SD-060, a verificar no preview).

### RB-12: rotação de segredos

**Sintoma.** Rotina anual, saída de pessoa com acesso, segredo exposto (colado em chat, commitado, impresso em log) ou execução do RB-09.

**Diagnóstico.** Listar o que precisa girar e em qual instalação. Segredo exposto: tratar como vazado (skill, R1), sem discutir probabilidade.

**Ação por tipo** (ordem da skill: corrigir a causa da exposição primeiro, depois girar):

| Segredo | Passos |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Criar chave nova no painel do Supabase (Settings, API Keys); trocar em Production (e Preview, se existir) da instalação; redeploy; confirmar que tudo usa a nova (log sem erro de autenticação, seed e jobs funcionando); só então apagar a antiga, o que não pode ser desfeito (segundo a skill, a partir de supabase.com/docs/guides/api/api-keys) |
| Senha do banco (`POSTGRES_*`) | Trocar no painel do Supabase; conferir se a integração atualiza as variáveis sozinha ou se é preciso editar (a verificar na página da integração); atualizar a credencial do job de dump; redeploy |
| Senha do papel `feedsm_integracao` (`FEEDSM_INTEGRACAO_POSTGRES_URL`) | `\password feedsm_integracao` no `psql` do dono do banco (PV-16); trocar a variável em Production; redeploy; conferir uma chamada de webhook de teste; a senha antiga para de valer no `\password` |
| `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` | Cadastrar a chave atual em `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR`, a nova no nome principal e subir `FEEDSM_VERSAO_CHAVE_INTEGRACOES` em um; redeploy; a etapa `segredos` do `tique` (spec 0014) recifra em lotes de 50 o canal do Teams dos grupos e os segredos (vigente e anterior) dos webhooks de saída, gravando só se o nonce da linha não mudou no caminho; esperar `detalhes->'etapas'->'segredos'` com `lidos = 0` em `execucoes_job` (e sem `sem_chave`); remover `..._ANTERIOR`; redeploy (ADR 0023, CTRL-019) |
| `FEEDSM_CHAVE_DADOS` | Cadastrar a chave atual em `FEEDSM_CHAVE_DADOS_ANTERIOR`, a nova no nome principal e subir `FEEDSM_VERSAO_CHAVE_DADOS` em um; redeploy; a etapa `dados_cifrados` do `tique` (spec 0016) recifra em lotes as respostas sensíveis (`respostas_sensiveis.valor_cifrado`) abaixo da versão atual, gravando só se o nonce da linha não mudou no caminho; esperar `detalhes->'etapas'->'dados_cifrados'` com `lidos = 0` em `execucoes_job` (e sem `sem_chave`); remover `..._ANTERIOR`; redeploy |
| Provedor de e-mail (`EMAIL_PROVEDOR_CHAVE_API`, `EMAIL_ENTRADA_SEGREDO_WEBHOOK`), antivírus (`ANTIVIRUS_CHAVE_API`), `FEEDSM_ALERTA_OPERADOR_URL`, `FEEDSM_PULSO_URL` | Gerar novo no painel do provedor; trocar na Vercel; redeploy; revogar o antigo |
| Bot token e Signing Secret do Slack, URL do Workflows do Teams | Ficam no banco, cifrados: gerar no Slack ou recriar o fluxo no Teams, cadastrar o novo pelo painel de integrações, revogar o antigo; sem redeploy |
| Tokens de origem de integração (entrada) | Regenerar no painel da instalação (mostrado uma vez); entregar ao responsável da origem pelo cofre da equipe; o antigo deixa de valer |
| Segredos de webhook de saída | Regenerar por destino; combinar com o responsável do destino o momento da troca |
| `VERCEL_TOKEN` de operador | Revogar em Account Settings, Tokens; criar novo com escopo mínimo e expiração; guardar em `.env`, nunca em `--token` |

Toda variável alterada na Vercel só vale para deploys criados depois: redeploy é parte da rotação (skill). Se o segredo foi commitado, limpar o histórico **depois** de girar.

**Verificação.** Funcionalidade de cada segredo testada (login, envio de e-mail, notificação Slack, entrada por webhook, job); o valor antigo não funciona mais.

**Comunicação.** Responsáveis de origens e destinos afetados, com a data da troca. Em rotação por exposição, registrar no INC interno o que foi exposto, onde e quando foi girado.

### RB-13: desativação de integração abusiva

**Sintoma.** Origem de integração criando dezenas de INC por minuto; alerta de limite de requisições; fila do N1 inundada; ou destino de saída recebendo dados indevidos.

**Diagnóstico.**

```sql
select origem_id, count(*) as entregas, min(recebida_em) as desde
from public.entregas_recebidas
where recebida_em > now() - interval '15 minutes'
group by origem_id
order by entregas desc
limit 5;
```

Separar: laço de configuração (ex.: alerta que oscila sem deduplicação), token vazado usado por terceiro (IPs desconhecidos no log), ou ataque.

**Ação.**
1. Desativar a origem no painel da instalação (Administração, Integrações): requisições passam a receber 401 ou 403 e nada é criado. Fase 2: desativação automática ao passar do limite configurado.
2. Fechar em lote os INC criados pela origem no período, com código de resolução "Criado por integração com defeito" e sem notificar os solicitantes (ação em massa do `coordenador`, RF-200 a RF-219).
3. Token vazado: regenerar (RB-12) antes de reativar.
4. Laço: corrigir a predefinição (chave de deduplicação, janela de correlação) com o responsável da origem (PA-08) e testar com "Enviar evento de teste" antes de reativar.
5. Volume de ataque que afeta a instalação inteira: avaliar regra no firewall da Vercel para a rota de entrada (a verificar em vercel.com/docs/vercel-firewall).

**Verificação.** Taxa de eventos da origem igual a zero com ela desativada; fila do N1 normalizada; após reativar, eventos de teste deduplicados corretamente.

**Comunicação.** Responsável da origem (ex.: equipe de monitoramento); coordenador do N1 com a quantidade de registros fechados em lote; contato técnico do cliente se houve indício de token vazado.

### RB-14: pedidos de conta ou pendências da LGPD parados

**Sintoma.** A pessoa cadastrada não recebe o convite ou o link de definição de senha; a desativada continua entrando pelo Auth até o token vencer; a troca de e-mail não chega ao novo endereço; o MFA redefinido não some; a conta anonimizada continua com o e-mail antigo no Auth ou o anexo continua no Storage. A etapa `contas` (specs 0011 e 0012) e a etapa `retencao` (specs 0008 e 0012) do `tique` entregam essas filas ao Auth Admin e ao Storage, pelo adaptador `lib/supabase/admin.ts` com `SUPABASE_SECRET_KEY`.

**Diagnóstico.**

```sql
-- O que as duas etapas gravaram nas últimas execuções do tique.
select inicio_em, resultado, detalhes->'etapas'->'contas' as contas, detalhes->'etapas'->'retencao' as retencao
from public.execucoes_job
where nome = 'tique'
order by inicio_em desc
limit 10;

-- Filas: pedidos de conta, pedidos de banimento, troca de e-mail e fatores, e pendências da LGPD.
select 'convites' as fila, estado, envio_liberado, count(*) as qtd, min(criado_em) as mais_antiga, max(ultimo_erro) as erro
from public.convites_usuario where estado in ('pendente', 'falhou') group by estado, envio_liberado
union all
select 'contas:' || tipo, estado, null, count(*), min(criado_em), max(ultimo_erro)
from public.pendencias_contas where estado in ('pendente', 'falhou') group by tipo, estado
union all
select 'lgpd:' || tipo, case when tentativas >= 10 then 'esgotada' else 'pendente' end, null, count(*), min(criado_em), max(ultimo_erro)
from public.pendencias_lgpd_externas where concluida_em is null group by tipo, tentativas >= 10;
```

| Resultado | Causa provável |
| --- | --- |
| `contas` com `situacao = 'sem_adaptador'` ou `resultado = 'desligada'` | Versão anterior à 0.11.0, ou deploy sem o adaptador: nada é reservado e os pedidos esperam na fila |
| `contas` com `convites_falha` ou `pedidos_falha` e o mesmo `ultimo_erro` em todas as linhas | `SUPABASE_SECRET_KEY` errada ou revogada, ou o Auth fora do ar. O `ultimo_erro` é o `code` curto do Auth (ou o nome do erro, como `AuthRetryableFetchError`), nunca a mensagem; quais códigos o Auth devolve para chave errada está a verificar num projeto (PEND-060) |
| Só `contas:trocar_email` com `sem_provedor_de_email` ou `email_<codigo>` | Sem `EMAIL_PROVEDOR_CHAVE_API` e `EMAIL_REMETENTE_PADRAO` (o link da troca sai pelo provedor da instalação, spec 0012) ou o provedor recusando (RB-05) |
| `convites` `pendente` com `envio_liberado = false` | Importação por CSV confirmada sem "enviar convites": o pedido espera a liberação pelo administrador (`liberar_convites`), não é falha |
| `over_email_send_rate_limit` | Limite de e-mail do Auth do projeto: sem provedor de e-mail na instalação, o convite e o link de senha saem pelo Auth. Com provedor (spec 0016), o link vem de `generateLink` e a mensagem sai pelo provedor com os modelos `conta_convite_email` e `conta_definir_senha_email`; o comportamento do `generateLink` num projeto está a verificar (PEND-060) |
| `estado = 'falhou'` | Cinco tentativas sem sucesso: a linha sai da fila até o administrador reenviar (convite) ou pedir de novo (banimento, troca, MFA) |
| `retencao` com `pendencias_falha`, ou `lgpd:` com `esgotada` (dez tentativas, a pendência sai da fila) | Mesmas causas do Auth para `auth_anonimizar`; para `storage_remover`, bucket ou caminho inexistente |
| `retencao` com `pendencias_sem_adaptador` | Pendência de Storage sem bucket (foto do perfil antes do bucket existir): continua na fila por desenho |

**Ação.** Corrigir a causa (chave no painel da Vercel e redeploy, RB-12; provedor de e-mail, RB-05; limite do Auth no painel do Supabase). As linhas `pendente` voltam a sair no próximo tique sozinhas. Convite `falhou`: reenviar pela ação `reenviarConvite` (volta do zero, `envio_liberado = true`). Troca de e-mail ou MFA `falhou`: o administrador pede de novo. Banimento `falhou`: desativar de novo não pede outro banimento (a pessoa já está inativa); o administrador reativa e desativa, o que pede o desbanimento e o banimento outra vez. Até lá, o corte de sessões no banco já barra a pessoa (spec 0011). Nunca chamar o Auth Admin à mão para "adiantar": a fila conclui a linha e o próximo tique repetiria a chamada.

**Verificação.** `detalhes->'etapas'->'contas'` com `convites_ok` ou `pedidos_ok` e sem falha; a consulta das filas sem linha `pendente` mais antiga que 5 minutos (fora as retidas da importação); a pessoa recebe o link; no painel do Supabase (Authentication), a conta desativada aparece banida e a anonimizada com o endereço `anonimizado+<id>` do domínio `.invalid`.

**Comunicação.** Administradores da instalação: quais pessoas não receberam convite ou link e quando a fila voltou. Se uma conta desativada continuou entrando no período, avisar o contato técnico (o corte de sessões no banco vale mesmo sem o banimento no Auth, spec 0011).

**Registro de acessos da conta (spec 0030).** A etapa `retencao` apaga, uma vez por dia, os acessos com mais de 30 dias: ficam até 31 dias no banco e 30 à vista na tela. No detalhe da etapa, `acessos_apagados` traz o número de linhas e `acessos: <código>` indica falha da limpeza, que não derruba o resto da retenção.

### RB-15: pessoa bloqueada no segundo fator

**Sintoma.** A pessoa digita o código do aplicativo autenticador e vê "Muitas tentativas hoje. Tente de novo amanhã ou fale com quem administra o FeedSM na sua empresa."; ela recebeu o aviso "Verificação em duas etapas bloqueada hoje" no app e por e-mail. O teto é de 50 códigos conferidos em 24 horas por pessoa (`segundo_fator_dia:<usuario>`, P-266), contados na confirmação (TELA-002) e no cadastro (TELA-007); a tentativa barrada não conta (0.18.2, PEND-226). Quem tem a senha da pessoa pode encher o teto de propósito. Desde a emenda da PEND-232 (spec 0019, migrações 20261223200000 e 20261223200100), cada administrador ativo, menos a própria pessoa, recebe no mesmo momento o aviso "Verificação em duas etapas bloqueada numa conta", no app e por e-mail (`fila_envios` com `detalhes->>'aviso' = 'segundo_fator_bloqueado_na_administracao'`), com a conta pelo e-mail: é o sinal para começar este runbook, confirmando com a pessoa por outro canal antes de desbloquear.

**Diagnóstico.**

```sql
-- Bloqueios e desbloqueios da pessoa (troque o uuid).
select criado_em, acao, ator_id, depois
from public.auditoria
where registro_id = '<uuid da pessoa>'
  and acao in ('segundo_fator_bloqueado', 'segundo_fator_desbloqueado_pelo_administrador',
               'segundo_fator_desbloqueado_pelo_operador', 'segundo_fator_cadastrado')
order by criado_em desc
limit 20;

-- Tentativas nas duas chaves de limite.
select chave, count(*) as tentativas, min(criado_em) as primeira, max(criado_em) as ultima
from public.eventos_limite
where chave in ('segundo_fator:<uuid da pessoa>', 'segundo_fator_dia:<uuid da pessoa>')
group by chave;
```

| Resultado | Causa provável |
| --- | --- |
| A pessoa não reconhece as tentativas | Alguém tem a senha dela: trate como conta comprometida (troca de senha, encerrar sessões, RB-09 se for administradora) antes de desbloquear |
| A pessoa reconhece (relógio do celular errado, aplicativo de outra conta) | Erro de uso: acertar o relógio do celular ou cadastrar o fator de novo ("Redefinir MFA") |

**Ação.** Um administrador com o próprio segundo fator confirmado (aal2) chama a ação `desbloquearSegundoFatorUsuario` (`public.desbloquear_segundo_fator_usuario`), que apaga as duas chaves da pessoa e grava `segundo_fator_desbloqueado_pelo_administrador` na trilha e, desde a 0.19.2 (migração `20261219100500`, PEND-251), avisa a pessoa no app e por e-mail ("Verificação em duas etapas desbloqueada", `conta.seguranca` com `detalhes->>'aviso' = 'segundo_fator_desbloqueado'`). O e-mail do bloqueio não suprime o do desbloqueio; só outro desbloqueio da mesma pessoa nos 10 minutos anteriores o suprime (`seguranca_na_janela`; o aviso no app sai sempre). Desde a 0.20.3 (migração `20261222100400`, PEND-285 e PEND-296), o texto é fixo (não lê o modelo `aviso_conta_email`), a janela é a de `privado.janelas_de_aviso` para o tipo (o reenvio não a move), e o desbloqueio que não removeu tentativa nenhuma não manda e-mail: só o aviso no app e a trilha. A própria conta não se desbloqueia. A tela da administração de pessoas ainda não existe (PEND-231 proposta) e uma Server Action não se chama à mão: até lá, o caminho é a RPC pela Data API com o token de acesso da sessão do administrador em aal2 (`POST https://<projeto>.supabase.co/rest/v1/rpc/desbloquear_segundo_fator_usuario`, cabeçalhos `apikey` com a chave publishable e `Authorization: Bearer <token do administrador>`, corpo `{"p_usuario": "<uuid da pessoa>"}`; a chave secreta não serve, porque a função exige o administrador da sessão). Nunca apagar `public.eventos_limite` à mão no SQL Editor, que não deixa trilha. Se as tentativas não eram da pessoa, encerre as sessões dela e peça a troca da senha antes de desbloquear.

**Verificação.** A consulta das chaves sem linha; a linha do desbloqueio na trilha com o administrador como ator; o aviso na fila (`fila_envios` com `detalhes->>'aviso' = 'segundo_fator_desbloqueado'` para a pessoa); a pessoa confirma o código. Sem tentativa removida (`tentativas_removidas` 0), não há e-mail na fila, e isso é o esperado.

**Quando a pessoa bloqueada é o único administrador ativo** (a primeira administradora `seed` com MFA exigido, antes do segundo administrador; PEND-150). Ninguém tem aal2 para chamar a ação acima, e a própria conta não se desbloqueia. Caminhos, nesta ordem:

1. **Esperar.** O teto é de 50 códigos em 24 horas corridas: o bloqueio cai sozinho quando as tentativas mais antigas saem da janela (a consulta acima mostra a primeira). Se a pessoa reconhece as tentativas e pode esperar, nada mais é feito.
2. **As tentativas não eram dela.** Trate antes como conta comprometida (RB-09): a pessoa troca a senha por "Esqueci minha senha" (TELA-003 e TELA-004), o que encerra as outras sessões; se a troca pede o segundo fator nesse estado, está a verificar num projeto (PEND-235 proposta), e o operador bane a conta pelo Auth Admin enquanto confirma a identidade (RB-09, passo 1). Só depois siga o passo 3.
3. **Desbloqueio pelo operador, com trilha.** Com a identidade confirmada pelo contato técnico do cliente (nunca só pelo pedido da própria conta) e um chamado aberto, o operador abre `psql` com a conexão do dono das migrações (`POSTGRES_URL_NON_POOLING`, lida de arquivo fora do Git, como no seed) e roda:

```sql
select privado.desbloquear_segundo_fator_pelo_operador('<uuid da pessoa>', '<número do chamado>');
```

   A função (migração `20261219100100`, spec 0020; cópia vigente em `20261222100400`, 0.20.3) apaga só as duas chaves do segundo fator, grava `segundo_fator_desbloqueado_pelo_operador` na trilha, como sistema, com a referência e quantas tentativas saíram, e avisa a pessoa no app e por e-mail ("Verificação em duas etapas desbloqueada", `conta.seguranca`): se o pedido não veio dela, ela fica sabendo (R0020-12). Desde a 0.19.2 o e-mail tem texto próprio e não é suprimido pelo e-mail do bloqueio do dia (PEND-252); desde a 0.20.3 o texto é fixo, a janela é a do tipo, e sem tentativa removida não sai e-mail. Ela recusa (42501) quando a pessoa não é administradora ativa e quando existe outro administrador ativo: aí vale o caminho do administrador acima, com a trilha de quem desbloqueou. Não mexe no fator, na senha, no aal nem nos papéis, e não é executável pela sessão nem pela Data API. Continua proibido apagar `public.eventos_limite` à mão.
4. Logo depois do desbloqueio, a pessoa convida o segundo administrador (RN-548): com dois administradores, o próximo bloqueio volta ao caminho comum.

**Quando a única administradora tem mais de um fator** (PEND-293, P-333). As ações que concedem ou tomam conta privilegiada recusam com `28R02` ("fator não estabelecido": mais de um fator na lista, verificado ou não, de qualquer tipo), e "Redefinir MFA" pede outro administrador. Caminho, com chamado aberto e a identidade confirmada pelo contato técnico do cliente:

1. Se ela consegue entrar, ela mesma remove o aplicativo a mais na TELA-026 (Minha conta, Segurança, a remoção de um dos aplicativos autenticadores), que confere a reautenticação antes. Esse é o caminho comum. Um fator não verificado preso não aparece ali.
2. Se não consegue (o fator a mais é o único que ela tem no celular, ou ficou um fator não verificado preso), o operador remove os fatores a mais pelo Auth Admin do projeto (painel do Supabase, Authentication, Users, a conta, fatores de MFA; ou a API `auth.admin.mfa.deleteFactor`; o caminho do painel e a API estão **a verificar** a cada versão), deixando um só TOTP verificado que ela confirma ter. Nunca pela conexão do dono em `auth.mfa_factors`: o gatilho só marca, e apagar a linha à mão não passa pelo Auth.
3. O conjunto mudou: o relógio dos fatores recomeça, e as ações do RF-D20 esperam 24 horas (`28R02` até lá). A pessoa recebe o aviso de mudança de fatores do tique. Registre no chamado quem confirmou, a hora e os fatores removidos.
4. Depois das 24 horas, ela dá o papel a um segundo administrador (RN-548).

**Quando não há administrador ativo nenhum** (o papel foi tirado ou a conta desativada, não só o segundo fator bloqueado). O desbloqueio pelo operador não dá papel e recusa quem não é administrador ativo. O caminho é o do dono do banco, com a trava dos administradores e chamado aberto: `docs/provisionamento.md`, passo 8, "Instalação sem administrador ativo" (PEND-358).

**Verificação do caminho do operador.** A consulta das chaves sem linha; na trilha, `segundo_fator_desbloqueado_pelo_operador` com `ator_tipo = 'sistema'` e a referência do chamado (a consulta de diagnóstico acima já lista essa ação, e mostra também os desbloqueios anteriores feitos pelo operador); o aviso na fila (`fila_envios` com `tipo_evento = 'conta.seguranca'` e `detalhes->>'aviso' = 'segundo_fator_desbloqueado'` para a pessoa, `pendente`); a pessoa confirma o código; o chamado registra quem confirmou a identidade.

**Comunicação.** A pessoa, com o que foi encontrado; o contato técnico do cliente se as tentativas não eram dela.

**Desde a 0.20.0 (spec 0021, migrações `20261220100100` a `20261220100400`).** O desbloqueio e as outras ações que concedem ou tomam conta privilegiada pedem, no banco, a reautenticação recente: um token com `totp` de até 10 minutos, na mesma sessão em que o código foi confirmado (o banco lê a sessão do claim `session_id`), com o conjunto de fatores sem mudança há 24 horas ou mais e um só fator. Pela Data API: entrar de novo, ou reconfirmar o código, e usar o token nos 10 minutos seguintes. `28R01` é "confirme o código de novo nesta sessão"; `28R02` é "o conjunto de fatores mudou há menos de 24 horas, ou há mais de um fator" (reconfirmar não resolve). A reconfirmação da administradora conta no teto do dia dela, e quem tem a sessão dela pode esgotá-lo (R0021-15). Pela tela, a TELA-203 (`/administracao/usuarios/<uuid>`) mostra "Bloqueado por tentativas" no cartão de acesso e o botão "Desbloquear segundo fator", que pede o código quando o `totp` da sessão passou de 9 minutos; o caminho do runbook passa a ser esse, e a Data API fica para quando a tela não abre.

**Aviso de fatores ou de senha de uma conta privilegiada.** Os e-mails de texto fixo "Verificação em duas etapas da conta <e-mail> alterada" e "Senha da conta <e-mail> alterada" (`conta.seguranca`, `detalhes->>'aviso'` em `fatores_mudaram` ou `senha_trocada`) dizem que alguém mexeu nos fatores ou na senha da conta. Se a pessoa não confirmar que foi ela, nesta ordem:

1. Outra administradora, reconfirmada, desativa a conta e redefine o segundo fator dela (pela TELA-203, "Desativar acesso" e "Redefinir segundo fator").
2. Espera o tique concluir os dois: `public.pendencias_contas` da pessoa com `banir` e `remover_fatores` em `concluida` (ou a trilha das etapas de contas), e as sessões cortadas (`perfis.sessoes_encerradas_em` preenchido).
3. Reativa a conta: desde a 0.20.0, `reativar_usuario` corta as sessões de novo ao reativar (PEND-300), e a sessão aberta entre o corte da desativação e a entrega do banimento não sobrevive.
4. Avisa a pessoa por outro canal; ela troca a senha pelo link do e-mail logo em seguida e cadastra o fator antes de qualquer outra coisa.

A troca de senha não vem primeiro porque, com fator verificado na conta, o Auth exige `aal2` também na sessão de recuperação, e encerrar as sessões sem banir deixa quem trocou a senha entrar de novo. Sem outra administradora com o fator estabelecido, o passo é do operador (PEND-293); a ação "retomar a conta" é a PEND-299.

```sql
-- Relógio dos fatores, marca da senha e janela dos avisos da pessoa (troque o uuid).
select * from privado.fatores_conhecidos where usuario_id = '<uuid da pessoa>';
select * from privado.senhas_trocadas where usuario_id = '<uuid da pessoa>';
select * from privado.janelas_de_aviso where afetado_id = '<uuid da pessoa>';
```

## 4. Matriz de runbooks

| ID | Runbook | Gravidade típica | Quem executa | Fase |
| --- | --- | --- | --- | --- |
| RB-01 | Build quebrado | Média (produção segue no deploy anterior) | Release e desenvolvedor | MVP |
| RB-02 | Migração falhou | Média | Operador e desenvolvedor | MVP |
| RB-03 | Restauração e ensaio | Alta (real) ou planejada (ensaio) | Operador | MVP |
| RB-04 | SLA parado | Alta | Operador | MVP |
| RB-05 | Fila de notificações parada | Alta | Operador | MVP |
| RB-06 | Webhook de saída falhando | Média | Administrador da instalação e operador | MVP |
| RB-07 | E-mail de entrada não cria ticket | Alta | Operador e TI do cliente | MVP |
| RB-08 | Vazamento de nota privada | Crítica | Operador, Segurança, Product Owner | MVP |
| RB-09 | Administrador comprometido | Crítica | Operador e contato técnico | MVP |
| RB-10 | Supabase Free pausado | Alta no piloto, baixa na demo | Operador | MVP |
| RB-11 | Reset da demonstração | Baixa | Automático, operador na falha | MVP |
| RB-12 | Rotação de segredos | Planejada ou crítica | Operador | MVP |
| RB-13 | Integração abusiva | Alta | Administrador da instalação e operador | MVP (desativação manual), Fase 2 (automática) |
| RB-14 | Pedidos de conta ou pendências da LGPD parados | Alta (desativada ainda entra no Auth) ou média | Operador e administrador da instalação | MVP |
| RB-15 | Pessoa bloqueada no segundo fator | Média (alta se as tentativas não eram dela) | Administrador da instalação | MVP |
| Provisionamento | Instalação nova e primeiro administrador (passo a passo em [../provisionamento.md](../provisionamento.md), spec 0020) | Planejada | Operador | MVP |

## 5. Dependências deste documento

| Assunto | Documento | O que conferir |
| --- | --- | --- |
| Mecanismo de agendamento e tabela de execuções | ADR 0020, `10-system-design/filas-jobs-e-sla.md` (SD-107, SD-132) | RB-04, RB-05, RB-11, RB-14 |
| Etapas `retencao` e `contas`, adaptador do Auth Admin | specs 0008, 0011 e 0012 (`lib/casos-de-uso/jobs/`, `lib/supabase/admin.ts`) | RB-14 |
| Nomes de tabelas (`fila_envios`, `entregas_webhook`, `entregas_recebidas`, `execucoes_job`, `notas_privadas`) | `05-dados/modelo-de-dados.md` | Consultas SQL |
| Desativação de usuário encerra sessões | `06-acessos-e-administracao/` | RB-09 |
| Limites e desativação automática de origens e destinos | `07-integracoes/` (RN-550 a RN-599) | RB-06, RB-13 |
| Funções de lote do modo demonstração | RF-400 a RF-419, RN-650 a RN-699 | RB-11 |
| Comunicação de incidente de segurança (LGPD) | `09-seguranca/controles-e-lgpd.md` | RB-08, RB-09 |
