# Limites e custos da plataforma (Vercel e Supabase)

Este documento registra os limites reais e atuais da Vercel e do Supabase que afetam o FeedSM, aponta os gargalos prováveis no porte de referência (D-003: 10 a 50 agentes, 200 a 2.000 usuários finais, cerca de 100 simultâneos por instalação) e estima o custo mensal por instalação single-tenant (D-022). Ele trata o risco R-008 e alimenta os ADRs da Fase 2 (e-mail, L-001; antivírus, L-002; filas e agendamento). Todo número tem ao lado a URL oficial e a data de consulta (2026-12-05). O que não foi confirmado em fonte oficial está marcado como **a verificar**, com o link onde conferir. Preços em dólar americano, sem impostos.

Convenção deste documento: os itens de gargalo e de recomendação usam o prefixo local `LC-nn` (limites e custos), porque o README ainda não tem faixa para `10-system-design`. Cada um leva a marca MVP, Fase 2 ou Fase 3.

## 1. Vercel

### 1.1 Planos e preço base

| Item | Hobby | Pro | Enterprise | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- | --- |
| Preço | US$ 0 | US$ 20 por mês (taxa de plataforma, inclui 1 assento que publica e US$ 20 de crédito de uso) | Contrato | https://vercel.com/docs/plans/pro-plan |
| Assento adicional que publica | não se aplica | US$ 20 por mês cada; assento Viewer gratuito | Contrato | https://vercel.com/docs/plans/pro-plan |
| Crédito mensal | não se aplica (franquia fixa por recurso) | US$ 20, expira no fim do mês, vale para todos os recursos medidos desde a primeira unidade | Contrato | https://vercel.com/docs/plans/pro-plan |
| Uso comercial | Só uso "pessoal ou não comercial" (Termos, seção 4) | Permitido | Permitido | https://vercel.com/legal/terms |
| Ao estourar a franquia | A equipe Hobby pode ser pausada; em geral espera 30 dias para voltar a usar o recurso, e não volta sozinha | Cobrança sob demanda depois do crédito | Contrato | https://vercel.com/docs/plans/hobby e https://vercel.com/docs/limits/fair-use-guidelines |
| Repositório Git de organização | Não conecta projeto Hobby a repositório de organização do GitHub | Conecta | Conecta | https://vercel.com/docs/limits |
| Domínio grátis no primeiro ano | Não | 1 domínio em TLD elegível, como .app e .dev; .com.br não está na lista | não se aplica | https://vercel.com/docs/plans/pro-plan |

**Uso comercial do Hobby (importante).** Os Termos dizem: "You shall only use the Services under a Hobby plan for your personal or non-commercial use" (https://vercel.com/legal/terms, seção 4, consulta em 2026-12-05). A página não define o que é uso comercial, e a seção de exemplos das diretrizes de uso justo veio vazia na consulta (https://vercel.com/docs/limits/fair-use-guidelines). Posts do fórum da comunidade citam essas diretrizes definindo uso comercial como qualquer deployment usado para ganho financeiro de quem participa da produção do projeto, inclusive funcionário ou consultor pago que escreve o código (https://community.vercel.com/t/question-about-commercial-usage/23321, consulta em 2026-12-05); fórum não é fonte oficial. **Leitura da arquitetura, a verificar com a Vercel:** o FeedSM é produto comercial; uma demonstração para cliente em prospecção e um piloto numa empresa são atividades comerciais, então não devem rodar em Hobby. Hobby fica restrito ao ambiente de desenvolvimento pessoal do Product Owner e dos agentes do squad.

### 1.2 Funções (Fluid Compute, padrão em projetos novos)

O FeedSM usa o runtime Node.js com Fluid Compute, que é o padrão para projetos criados desde 23/04/2025 (https://vercel.com/docs/functions/websockets, consulta em 2026-12-05). A página de limites ainda documenta o Edge runtime (25 s para começar a responder, streaming até 300 s); a situação de descontinuação do Edge runtime fica a verificar em https://vercel.com/docs/functions/runtimes/edge. O FeedSM não depende dele.

| Limite | Hobby | Pro | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- |
| Duração padrão | 300 s | 300 s | https://vercel.com/docs/functions/limitations |
| Duração máxima | 300 s | 800 s (GA); 1.800 s em beta | https://vercel.com/docs/functions/limitations |
| Memória e CPU | 2 GB / 1 vCPU (padrão e máximo) | 2 GB / 1 vCPU padrão, até 4 GB / 2 vCPU | https://vercel.com/docs/functions/limitations |
| Corpo da requisição | 4,5 MB (20 MiB em beta público, exige memória de 4 GB, só no Pro e Enterprise) | Igual | https://vercel.com/docs/functions/limitations |
| Corpo da resposta | 4,5 MB, exceto resposta em streaming | Igual | https://vercel.com/docs/functions/limitations |
| Tamanho do pacote (descompactado) | 250 MB; até 5 GB em beta ("large functions") | Igual | https://vercel.com/docs/functions/limitations |
| Descritores de arquivo | 1.024 compartilhados entre execuções concorrentes da instância | Igual | https://vercel.com/docs/functions/limitations |
| Região padrão | `iad1` (Washington, EUA); pode ser trocada | Igual; Pro pode usar várias regiões | https://vercel.com/docs/functions/limitations |
| Invocações incluídas | 1.000.000 por mês | Sem franquia própria: US$ 0,60 por 1.000.000, descontado do crédito | https://vercel.com/docs/plans/hobby e https://vercel.com/docs/limits/fair-use-guidelines |
| Active CPU incluída | 4 CPU-horas por mês | Sem franquia própria: a partir de US$ 0,128 por hora; em `gru1` US$ 0,221 por hora | https://vercel.com/docs/plans/hobby e https://vercel.com/docs/pricing/regional-pricing/gru1 |
| Memória provisionada incluída | 360 GB-horas por mês | Sem franquia própria: a partir de US$ 0,0106 por GB-hora; em `gru1` US$ 0,0183 | https://vercel.com/docs/plans/hobby e https://vercel.com/docs/pricing/regional-pricing/gru1 |
| WebSockets | Disponível em todos os planos; a conexão fecha quando a função atinge a duração máxima; cobrado como função | Igual | https://vercel.com/docs/functions/websockets |

Observação de região: o Supabase do FeedSM fica em `sa-east-1` (São Paulo). A função precisa rodar em `gru1` (São Paulo), não no padrão `iad1`, para não pagar duas travessias continentais por consulta. A tarifa de `gru1` é cerca de 73% maior que a tarifa base (0,221 contra 0,128 por CPU-hora), e mesmo assim o custo absoluto fica em poucos dólares (seção 4).

### 1.3 CDN, tráfego e builds

| Item | Hobby | Pro | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- |
| Fast Data Transfer | 100 GB por mês | Faixa incluída do Flat Rate CDN: 1 TB por mês; sob demanda em `gru1`: US$ 0,22 por GB | https://vercel.com/docs/plans/hobby, https://vercel.com/docs/pricing/flat-rate-cdn, https://vercel.com/docs/pricing/regional-pricing/gru1 |
| Requisições de CDN | 1.000.000 por mês | Faixa incluída: 1.000.000 por mês; faixa seguinte US$ 20 por mês (10 milhões); sob demanda em `gru1`: US$ 3,20 por milhão | https://vercel.com/docs/pricing/flat-rate-cdn e https://vercel.com/docs/pricing/regional-pricing/gru1 |
| Fast Origin Transfer | 10 GB por mês | Sob demanda; em `gru1` US$ 0,41 por GB | https://vercel.com/docs/plans/hobby e https://vercel.com/docs/pricing/regional-pricing/gru1 |
| Builds simultâneos | 1 | Sob demanda até 500 por equipe | https://vercel.com/docs/limits |
| Tempo máximo de build | 45 min | 45 min | https://vercel.com/docs/limits |
| Deployments por dia | 100 | 6.000 | https://vercel.com/docs/limits |
| Domínios por projeto | 50 | Ilimitado (limite brando de 100.000) | https://vercel.com/docs/limits |
| Variáveis de ambiente | Até 1.000 por ambiente; 64 KB no total por deployment (nomes e valores), que é também o máximo de uma variável | Igual | https://vercel.com/docs/limits |
| Logs de execução | 1 hora | 1 dia (30 dias com Observability Plus); Enterprise 3 dias | https://vercel.com/docs/limits |
| Drains de log | Não | Sim | https://vercel.com/docs/plans/hobby |
| Regras de WAF personalizadas | Até 3 | Até 40 | https://vercel.com/docs/plans/hobby |
| Gestão de gastos (Spend Management) | Não se aplica | Sim, sem custo | https://vercel.com/docs/spend-management |

**Divergência a verificar:** o resumo da página https://vercel.com/pricing (consulta em 2026-12-05) indicou 10 milhões de requisições de CDN incluídas no Pro, enquanto https://vercel.com/docs/pricing/flat-rate-cdn e https://vercel.com/docs/plans/pro-plan dizem 1 milhão na faixa incluída. Este documento usa 1 milhão (cenário conservador). Também fica a verificar se o Flat Rate CDN vem ligado por padrão ou se a equipe começa em cobrança sob demanda.

### 1.4 Agendamento, filas e workflows

| Recurso | Situação | Hobby | Pro | Preço | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- | --- | --- |
| Cron Jobs | Legado, será migrado para Schedules | 100 por projeto; no máximo 1 vez por dia; precisão de hora (mais ou menos 59 min) | 100 por projeto; a cada minuto; precisão de minuto | Sem custo próprio; paga a função | https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing |
| Vercel Schedules | Beta, todos os planos; substitui Cron Jobs; aceita fuso IANA | 1.000 por equipe; no máximo a cada 15 min (jitter fixo de 15 min); 500 agendamentos dinâmicos e 5.000 execuções por ciclo | 10.000 por equipe; a cada minuto, jitter de 1 a 15 min | Sem custo próprio; paga a função ou a fila de destino | https://vercel.com/docs/schedules e https://vercel.com/docs/schedules/limits |
| Vercel Queues | Beta, todos os planos | 1.000.000 de operações por mês | Sob demanda | A partir de US$ 0,60 por milhão; em `gru1` US$ 0,96 por milhão; mensagem medida em blocos de 4 KiB | https://vercel.com/docs/queues e https://vercel.com/docs/queues/pricing |
| Limites das filas | não se aplica | Retenção de 60 s a 7 dias (padrão 24 h); atraso até 7 dias; mensagem até 100 MB | Igual | não se aplica | https://vercel.com/docs/queues/pricing |
| Vercel Workflow | Página de preços sem marca de beta (GA) | 50.000 eventos e 1 GB gravado por mês; retenção não disponível | US$ 0,02 por mil eventos (US$ 20 por milhão); US$ 0,50 por GB gravado; US$ 0,50 por GB-mês retido | Funções e filas cobradas à parte | https://vercel.com/docs/workflows/pricing |

### 1.5 Gestão de gastos da Vercel

Fonte: https://vercel.com/docs/spend-management (consulta em 2026-12-05).

- Disponível no Pro sem custo. Orçamento em dólar por ciclo, com escopo de equipe, projeto ou produto.
- Avisos por web e e-mail a 50%, 75% e 100% do orçamento; SMS a 100%. Webhook `budget.reached` assinado com HMAC-SHA1 no cabeçalho `x-vercel-signature`.
- Opção de pausar os deployments de produção ao atingir o orçamento. A verificação roda a cada poucos minutos, então a pausa tem atraso.
- Para clientes novos, a notificação vem ligada com orçamento de US$ 200 por ciclo (https://vercel.com/docs/plans/pro-plan).
- O Pro avisa automaticamente quando o uso chega a 75% do crédito mensal (https://vercel.com/docs/plans/pro-plan).

**Cuidado:** pausar a produção de um ITSM é indisponibilidade total do Service Desk (erro 503 `DEPLOYMENT_PAUSED`). Ver LC-12.

## 2. Supabase

### 2.1 Planos e cotas

Fonte principal: https://supabase.com/pricing (consulta em 2026-12-05), conferida nas páginas de documentação indicadas.

| Item | Free | Pro | Team | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- | --- |
| Preço | US$ 0 | A partir de US$ 25 por mês por organização | A partir de US$ 599 por mês | https://supabase.com/pricing |
| Créditos de compute | não se aplica | US$ 10 por mês por organização (cobre 1 projeto Micro) | US$ 10 por mês | https://supabase.com/docs/guides/platform/manage-your-usage/compute |
| Projetos | 2 projetos Free ativos por pessoa Owner ou Admin, somando todas as organizações; pausados não contam | Cada projeto adicional paga o próprio compute (a partir de cerca de US$ 10) | Igual ao Pro | https://supabase.com/docs/guides/platform/billing-faq |
| Tamanho de banco | 500 MB (cota de cobrança; acima dela, restrição de uso justo com HTTP 402) | Disco de 8 GB com autoescala; acima disso US$ 0,125 por GB | Igual ao Pro | https://supabase.com/pricing e https://supabase.com/docs/guides/platform/database-size |
| Modo somente leitura | Disco a 95% | Disco a 95% depois de esgotar 4 autoescalas em 24 h | Igual ao Pro | https://supabase.com/docs/guides/platform/database-size |
| Egress (sem cache / com cache) | 5 GB / 5 GB | 250 GB / 250 GB; acima, US$ 0,09 / US$ 0,03 por GB | Igual ao Pro | https://supabase.com/docs/guides/platform/manage-your-usage/egress |
| Storage | 1 GB | 100 GB; acima, US$ 0,0213 por GB | Igual ao Pro | https://supabase.com/pricing |
| Upload máximo por arquivo | 50 MB | Até 500 GB | Até 500 GB | https://supabase.com/docs/guides/storage/uploads/file-limits |
| MAU do Auth | 50.000 | 100.000; acima, US$ 0,00325 por MAU | Igual ao Pro | https://supabase.com/pricing |
| MAU de SSO SAML | Não incluso | 50; acima, US$ 0,015 por MAU | Igual ao Pro | https://supabase.com/pricing e https://supabase.com/docs/guides/auth/enterprise-sso/auth-sso-saml |
| SSO SAML 2.0 no Auth do projeto | Não | Sim ("Pro and above") | Sim | https://supabase.com/docs/guides/auth/enterprise-sso/auth-sso-saml |
| MFA TOTP | Gratuito e ligado em todos os projetos | Igual | Igual | https://supabase.com/docs/guides/auth/auth-mfa/totp |
| MFA por telefone | Não | US$ 75 por mês no primeiro projeto, US$ 10 por projeto adicional | Igual ao Pro | https://supabase.com/pricing |
| Realtime: conexões simultâneas | 200 | 500; acima, US$ 10 por mil (pico do ciclo) | Igual ao Pro | https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections |
| Realtime: mensagens por mês | 2 milhões | 5 milhões; acima, US$ 2,50 por milhão | Igual ao Pro | https://supabase.com/pricing |
| Edge Functions: invocações | 500.000 | 2 milhões; acima, US$ 2 por milhão | Igual ao Pro | https://supabase.com/pricing |
| Backup diário | Não incluso (recomenda `supabase db dump`) | 7 dias | 14 dias | https://supabase.com/docs/guides/platform/backups |
| PITR (add-on) | Não | US$ 100 por mês (7 dias), US$ 200 (14 dias), US$ 400 (28 dias); qualquer compute | Igual ao Pro | https://supabase.com/docs/guides/platform/backups |
| Backup inclui objetos do Storage | Não | Não | Não | https://supabase.com/docs/guides/platform/backups |
| Pausa por inatividade | Projeto com baixa atividade num período de 7 dias é pausado, com aviso por e-mail cerca de uma semana antes; restaurável por até 1 ano | Nunca | Nunca | https://supabase.com/docs/guides/platform/free-project-pausing e https://supabase.com/pricing |
| Retenção de logs | 1 dia | 7 dias | 28 dias (Enterprise 90) | https://supabase.com/docs/guides/telemetry/logs |
| Branching | a verificar (preço publicado só para Pro e Team) | US$ 0,01344 por branch por hora (compute Micro), fora do crédito de compute | Igual ao Pro | https://supabase.com/pricing e https://supabase.com/docs/guides/platform/manage-your-usage/branching |
| Domínio personalizado | Não | US$ 10 por domínio por mês por projeto | Igual ao Pro | https://supabase.com/pricing |
| SOC 2 | Não | Não | Sim | https://supabase.com/pricing |
| Região São Paulo | `sa-east-1` disponível | Igual | Igual | https://supabase.com/docs/guides/platform/regions |

Enterprise: preços e cotas sob contrato (https://supabase.com/pricing). Não faz parte do porte D-003.

### 2.2 Compute e conexões por tamanho

Fonte: https://supabase.com/docs/guides/platform/compute-and-disk (consulta em 2026-12-05). Os números de conexão são valores recomendados e podem ser ajustados.

| Compute | Preço por hora | Preço mensal aproximado | CPU | Memória | Conexões diretas ao Postgres | Clientes no pooler |
| --- | --- | --- | --- | --- | --- | --- |
| Nano (só Free) | US$ 0 | US$ 0 | Compartilhada | Até 0,5 GB | 60 | 200 |
| Micro | US$ 0,01344 | US$ 10 | Compartilhada | 1 GB | 60 | 200 |
| Small | US$ 0,0206 | US$ 15 | Compartilhada | 2 GB | 90 | 400 |
| Medium | US$ 0,0822 | US$ 60 | Compartilhada | 4 GB | 120 | 600 |
| Large | US$ 0,1517 | US$ 110 | 2 vCPU dedicadas | 8 GB | 160 | 800 |
| XL | US$ 0,2877 | US$ 210 | 4 vCPU dedicadas | 16 GB | 240 | 1.000 |

Regras de cobrança (https://supabase.com/docs/guides/platform/manage-your-usage/compute): cobrado por hora cheia; os US$ 10 de crédito só abatem compute (não abatem branching nem réplica); compute não é coberto pelo spend cap.

Conexão (https://supabase.com/docs/guides/database/connecting-to-postgres, consulta em 2026-12-05): porta `6543` é o pooler em modo transação, indicado para funções serverless; porta `5432` é conexão direta ou pooler em modo sessão. O pooler compartilhado não aceita prepared statements em modo transação. Conexão direta é IPv6, ou IPv4 com o add-on. No Pro há também um pooler dedicado (PgBouncer).

### 2.3 Realtime por plano

Fonte: https://supabase.com/docs/guides/realtime/limits (consulta em 2026-12-05).

| Limite | Free | Pro (com spend cap) | Pro (sem spend cap) e Team |
| --- | --- | --- | --- |
| Conexões simultâneas | 200 | 500 | 10.000 |
| Mensagens por segundo | 100 | 500 | 2.500 |
| Entradas em canal por segundo | 100 | 500 | 2.500 |
| Canais por conexão | 100 | 100 | 100 |
| Mensagens de presença por segundo | 20 | 50 | 1.000 |
| Payload de Broadcast | 256 KB | 3.000 KB | 3.000 KB |
| Payload de Postgres Changes | 1.024 KB | 1.024 KB | 1.024 KB |

### 2.4 Edge Functions, Cron e Queues do Supabase

| Item | Valor | Fonte (consulta em 2026-12-05) |
| --- | --- | --- |
| Edge Functions: memória | 256 MB | https://supabase.com/docs/guides/functions/limits |
| Edge Functions: duração (relógio) | Free 150 s; Pro e acima 400 s | https://supabase.com/docs/guides/functions/limits |
| Edge Functions: CPU | 2 s por requisição (sem contar I/O assíncrono) | https://supabase.com/docs/guides/functions/limits |
| Edge Functions por projeto | Free 100; Pro 1.000; Team 2.000 | https://supabase.com/docs/guides/functions/limits |
| Supabase Cron (`pg_cron`) | Intervalo de 1 segundo a 1 ano; recomenda no máximo 8 jobs simultâneos e até 10 min por job. Disponibilidade por plano: a verificar | https://supabase.com/docs/guides/cron |
| Supabase Queues (`pgmq`) | Entrega garantida dentro da janela de visibilidade, arquivamento. Disponibilidade por plano e limites: a verificar | https://supabase.com/docs/guides/queues |
| SMTP embutido do Auth | Só entrega para membros da equipe do projeto, 2 mensagens por hora, sem SLA; uso de produção exige SMTP próprio | https://supabase.com/docs/guides/auth/auth-smtp |
| Limite padrão com SMTP próprio | 30 mensagens por hora, ajustável na página de Rate Limits | https://supabase.com/docs/guides/auth/auth-smtp |

### 2.5 Controle de gastos do Supabase

Fonte: https://supabase.com/docs/guides/platform/cost-control e https://supabase.com/docs/guides/platform/billing-faq (consulta em 2026-12-05).

- O Pro vem com **spend cap** ligado por padrão. Ele cobre disco, egress, invocações de Edge Functions, logs, MAU (inclusive SSO), mensagens e conexões de Realtime, transformações de imagem e Storage.
- Não cobre: compute, compute de branching e de réplica, domínio personalizado, IOPS e vazão extras, IPv4, Log Drains, MFA por telefone e PITR.
- Com spend cap ligado, estourar a cota **não gera cobrança, gera restrição** depois de um período de carência: pausa de projeto, banco em somente leitura ou HTTP 402 em todas as requisições.
- O Supabase **não envia alerta por limiar de gasto**: o acompanhamento é pela página de uso da organização e pela fatura prevista.

## 3. Gargalos prováveis no porte D-003

| ID | Gargalo | Limite que pesa | Análise | Tratamento proposto | Fase |
| --- | --- | --- | --- | --- | --- |
| LC-01 | Conexões ao Postgres a partir das funções | Micro: 60 diretas, 200 no pooler; Small: 90 e 400; Medium: 120 e 600 | Com Fluid Compute, uma instância atende várias requisições, mas o número de instâncias cresce com a carga. Pool próprio por instância com conexão direta esgota as 60 conexões do Micro. Chamadas pelo `supabase-js` (PostgREST) não abrem conexão do lado da função. | Leitura e escrita comuns pelo `supabase-js` com o JWT do usuário (RLS). SQL direto só pela porta `6543` (modo transação), pool de no máximo 1 a 2 conexões por instância e prepared statements desligados no cliente. Nunca conexão direta `5432` a partir da Vercel. | MVP |
| LC-02 | Realtime no kanban, nas filas e no feed (D-011) | Free: 200 conexões, 2 milhões de mensagens; Pro com cap: 500 conexões, 5 milhões de mensagens, 500 mensagens/s | Cerca de 100 simultâneos com 1,5 a 2 abas cada dão pico de 150 a 200 conexões: cabe no Pro, encosta no limite do Free. Mensagens estimadas na seção 4: 75 mil (pequeno), 600 mil (médio), 3 milhões (grande) por mês. Postgres Changes com RLS faz uma checagem de autorização por assinante a cada mudança, o que pesa no banco quando muitos agentes olham a mesma fila (detalhe de desempenho a verificar em https://supabase.com/docs/guides/realtime/postgres-changes). | Uma conexão por aba com vários canais. Canais privados de Broadcast autorizados por RLS (Realtime Authorization, a confirmar no ADR) em vez de Postgres Changes por tabela. Payload mínimo (número do registro e versão), e a tela busca o detalhe pela API, assim a nota privada nunca trafega no canal (R-001). | MVP |
| LC-03 | Envio de e-mail | SMTP embutido: 2 por hora e só para a equipe; com SMTP próprio, 30 por hora por padrão no Auth | Convites, redefinição de senha e confirmação (D-004) param no primeiro dia se ficar no SMTP embutido. O volume de notificações do produto (3 mil a 30 mil por mês) não passa pelo Auth: sai do provedor transacional pela aplicação. | SMTP próprio desde o piloto e limite do Auth elevado. Notificações por fila com reenvio e idempotência. Provedor decidido no ADR de L-001. | MVP |
| LC-04 | Relógio de SLA (cron) | Vercel Hobby: Cron 1 vez por dia; Schedules (beta) a cada 15 min; Pro: a cada minuto | Pausa, retomada, alerta de 75% e violação precisam de resolução de minuto. Hobby não atende. | Cálculo de SLA no banco (prazos gravados em colunas, tick por `pg_cron` a cada minuto, disponibilidade por plano a verificar). A Vercel só despacha notificações a partir de uma fila. Alternativa: Vercel Schedules no Pro a cada minuto. | MVP |
| LC-05 | Tamanho de anexos | Função: corpo de 4,5 MB; Storage Free: 50 MB por arquivo e 1 GB no total; P-015: 25 MB por arquivo | Um anexo de 25 MB não passa pela função. No Free, o Storage de 1 GB acaba em cerca de 8 meses no porte pequeno, 2 meses no médio e menos de 1 mês no grande (seção 4). | Upload direto do navegador para o Storage privado com URL assinada de upload, sem passar pela função; upload resumível acima do limite do upload padrão (valor a verificar em https://supabase.com/docs/guides/storage/uploads/resumable-uploads). Varredura antivírus assíncrona antes de liberar o download (L-002). | MVP |
| LC-06 | Egress | Free: 5 GB; Pro: 250 GB | Download de anexos e respostas da API. No grande, 1,3 GB de anexos novos por mês, baixados 2 a 3 vezes, mais tráfego de API: cabe com folga no Pro, aperta no Free. | Cache de assets na CDN da Vercel, paginação nas listas, miniaturas pequenas. Monitorar egress no painel de uso. | MVP |
| LC-07 | E-mail de entrada com anexo (D-006) | Corpo da função: 4,5 MB | Se o provedor de entrada mandar o e-mail inteiro no webhook, mensagem com anexo grande estoura o limite. | Escolher no ADR de L-001 um provedor que entregue os anexos por referência ou API (a verificar por provedor). | MVP |
| LC-08 | Pausa do projeto Free e falta de backup | Free: pausa com baixa atividade em 7 dias; sem backup diário | Demonstração parada por duas semanas volta pausada. Piloto sem backup viola R-003. | Dump agendado diário (R10, D-002), teste mensal de restauração, verificação de atividade antes de apresentação. Go-live só no Pro. | MVP |
| LC-09 | Limite de 2 projetos Free | 2 projetos ativos por pessoa Owner ou Admin, somando organizações | P-020 prevê projetos Supabase separados para preview e para demonstração; com o de desenvolvimento são 3 projetos Free para a mesma pessoa. | Opções: usar pessoas Owner diferentes por finalidade, pausar o projeto que não está em uso (pausado não conta), ou pôr o preview numa organização Pro com branching. Decisão pendente do Product Owner, porque altera P-020. | MVP |
| LC-10 | Logs curtos | Vercel Pro: 1 dia; Supabase Pro: 7 dias | Investigação de incidente de segurança ou de SLA depois de um fim de semana prolongado perde o log de execução. | Trilha de auditoria da aplicação no próprio banco (já prevista no modelo de dados). Drain de logs da Vercel para um destino com retenção maior na Fase 2. | Fase 2 |

## 4. Custo estimado mensal por instalação

### 4.1 Premissas de volume

Volumes de ITSM estimados pela arquiteta para empresas médias com TI interna (D-003). São premissas a validar no piloto, não medições.

| Premissa | Regra | Pequeno (10 agentes, 200 usuários) | Médio (25 agentes, 800 usuários) | Grande (50 agentes, 2.000 usuários) |
| --- | --- | --- | --- | --- |
| Registros principais por mês (INC, RITM, CHG, PRB) | 1,5 por usuário | 300 | 1.200 | 3.000 |
| Tarefas por mês (SCTASK, ITASK, CTASK, PTASK) | 0,8 por registro | 240 | 960 | 2.400 |
| Notas e interações por mês | 6 por registro | 1.800 | 7.200 | 18.000 |
| Anexos por mês | 35% dos registros, 1,5 arquivo cada | 158 | 630 | 1.575 |
| Volume de anexos por mês | 0,8 MB médio | 126 MB | 504 MB | 1,26 GB |
| E-mails enviados por mês | 10 por registro (abertura, atribuição, notas públicas, aprovação, resolução, pesquisa) | 3.000 | 12.000 | 30.000 |
| E-mails por dia útil (22 dias) | não se aplica | 136 | 545 | 1.364 |
| Crescimento do banco por mês | 60 KB por registro (tarefas, notas, auditoria, índice de busca) | 18 MB | 72 MB | 180 MB |
| Invocações de função por mês | 800 por agente por dia útil + 30 por solicitante ativo (50% da base) + 43.200 do despacho por minuto + webhooks de monitoramento (1 mil, 5 mil, 15 mil) | 223.200 | 500.200 | 968.200 |
| Active CPU | 40 ms por invocação | 2,5 h | 5,6 h | 10,8 h |
| Memória provisionada (pessimista, sem compartilhar instância) | 2 GB por 0,4 s por invocação | 49,6 GB-h | 111,2 GB-h | 215,2 GB-h |
| Requisições de CDN | 3 por invocação | 0,67 milhão | 1,5 milhão | 2,9 milhões |
| Fast Origin Transfer (função para a CDN) | 30 KB por invocação | 6,7 GB | 15,0 GB | 29,0 GB |
| Pico de conexões Realtime | 100 simultâneos (D-003) com 1,5 a 2 abas, proporcional ao porte | cerca de 40 | cerca de 100 | cerca de 200 |
| Mensagens Realtime por mês | 25 mudanças por registro vezes assinantes médios (10, 20, 40) | 75 mil | 600 mil | 3 milhões |
| Compute Supabase escolhido | Premissa inicial, ajustar por medição | Micro | Small | Medium |

### 4.2 Decomposição do custo (cenário recomendado: Vercel Pro e Supabase Pro)

**Unidade de cobrança.** Os US$ 25 do Supabase Pro, os US$ 10 de crédito de compute e as cotas (egress, Storage, MAU, Realtime) são **por organização**, não por projeto (https://supabase.com/docs/guides/platform/billing-on-supabase e https://supabase.com/docs/guides/platform/billing-faq). Na Vercel, a taxa de US$ 20 e o crédito são **por equipe** (https://vercel.com/docs/plans/pro-plan). Premissa desta estimativa: cada instalação tem a própria organização Supabase e a própria equipe Vercel (D-022). Se várias instalações dividirem uma organização Supabase Pro e uma equipe Vercel Pro (modelo de serviço gerenciado, L-006), o custo marginal de cada instalação nova cai para o compute do projeto (a partir de cerca de US$ 10 no Micro) mais o uso, mas as cotas passam a ser compartilhadas entre clientes e o faturamento deixa de ser separado por empresa.

Tarifas: `gru1` da Vercel (https://vercel.com/docs/pricing/regional-pricing/gru1), compute do Supabase (https://supabase.com/docs/guides/platform/compute-and-disk), consulta em 2026-12-05.

| Linha | Fórmula | Pequeno | Médio | Grande |
| --- | --- | --- | --- | --- |
| Vercel Pro: taxa de plataforma | US$ 20 fixo (1 assento, US$ 20 de crédito) | 20,00 | 20,00 | 20,00 |
| Vercel: Active CPU | horas x 0,221 | 0,55 | 1,23 | 2,38 |
| Vercel: memória provisionada | GB-h x 0,0183 | 0,91 | 2,03 | 3,94 |
| Vercel: invocações | milhões x 0,60 | 0,13 | 0,30 | 0,58 |
| Vercel: Fast Origin Transfer | GB x 0,41 | 2,75 | 6,15 | 11,91 |
| Vercel: subtotal de uso | soma acima, abatida do crédito de US$ 20 | 4,34 (coberto) | 9,71 (coberto) | 18,81 (coberto, com folga de 1,19) |
| Vercel: CDN acima da faixa incluída | faixa incluída 1 milhão; acima, faixa de US$ 20 ou sob demanda a 3,20 por milhão somada ao subtotal de uso (médio 9,71 + 4,80 = 14,51, coberto; grande 18,81 + 9,29 = 28,10, excedente de 8,10) | 0,00 | 0,00 a 20,00 | 8,10 a 20,00 |
| Vercel: Build CPU Minutes e Deployment Storage | medidos, valores a verificar em https://vercel.com/docs/builds/managing-builds e https://vercel.com/docs/deployment-storage | a verificar | a verificar | a verificar |
| **Vercel total** | não se aplica | **20,00** | **20,00 a 40,00** | **28,10 a 40,00** |
| Supabase Pro: plano | US$ 25 fixo | 25,00 | 25,00 | 25,00 |
| Supabase: compute | preço do tamanho menos US$ 10 de crédito | Micro 10 - 10 = 0,00 | Small 15 - 10 = 5,00 | Medium 60 - 10 = 50,00 |
| Supabase: banco, Storage, egress, MAU, Realtime | dentro das cotas do Pro (8 GB, 100 GB, 250 GB, 100 mil, 500 conexões, 5 milhões) | 0,00 | 0,00 | 0,00 |
| **Supabase total** | não se aplica | **25,00** | **30,00** | **75,00** |
| E-mail, cenário A: Resend Pro | US$ 20 por mês até 50 mil e-mails (https://resend.com/pricing) | 20,00 | 20,00 | 20,00 |
| E-mail, cenário B: Amazon SES | e-mails / 1.000 x 0,10 (https://aws.amazon.com/ses/pricing/) | 0,30 | 1,20 | 3,00 |
| Antivírus de anexos (L-002) | a verificar | a verificar | a verificar | a verificar |
| Domínio `.com.br` | R$ 40 por ano, cerca de R$ 3,33 por mês (fonte secundária; confirmar em https://registro.br) | menos de 1 | menos de 1 | menos de 1 |
| **Total sem antivírus, e-mail cenário A** | não se aplica | **cerca de 65** | **cerca de 70 a 90** | **cerca de 123 a 135** |
| **Total sem antivírus, e-mail cenário B** | não se aplica | **cerca de 45** | **cerca de 51 a 71** | **cerca de 106 a 118** |

Observação sobre o e-mail: o Resend Free (3.000 por mês) limita a 100 e-mails por dia (https://resend.com/pricing), abaixo dos 136 por dia útil do porte pequeno; por isso o cenário A já começa no plano pago. O SES cobra também a entrada (US$ 0,10 por mil mais US$ 0,09 por mil blocos) e US$ 0,12 por GB de anexo enviado. A escolha é do ADR de L-001.

### 4.3 Opcionais que mudam a conta

| Opcional | Custo | Pequeno | Médio | Grande | Fonte (consulta em 2026-12-05) |
| --- | --- | --- | --- | --- | --- |
| PITR de 7 dias | US$ 100 por mês | 100,00 | 100,00 | 100,00 | https://supabase.com/docs/guides/platform/backups |
| SSO SAML para toda a base (D-004) | (usuários - 50) x 0,015 | 2,25 | 11,25 | 29,25 | https://supabase.com/pricing |
| Domínio personalizado no Supabase (URL de login com a marca do cliente) | US$ 10 por mês | 10,00 | 10,00 | 10,00 | https://supabase.com/pricing |
| Assento adicional da Vercel (segunda pessoa que publica) | US$ 20 por mês cada | 20,00 | 20,00 | 20,00 | https://vercel.com/docs/plans/pro-plan |
| Observability Plus (logs por 30 dias) | US$ 1,20 por milhão de eventos | a medir | a medir | a medir | https://vercel.com/docs/plans/pro-plan |
| Compute um nível acima | Small +5, Medium +45, Large +50 sobre a linha base | +5,00 | +45,00 | +50,00 | https://supabase.com/docs/guides/platform/compute-and-disk |

### 4.4 Demonstração e piloto em plano Free

| Linha | Demonstração ou piloto pequeno | Observação |
| --- | --- | --- |
| Vercel | US$ 20 (Pro) | Hobby custa US$ 0, mas os Termos restringem a uso pessoal ou não comercial; demonstração a cliente e piloto são uso comercial (leitura a verificar). Hobby também não roda o relógio de SLA por minuto e não conecta repositório de organização. Hobby só para desenvolvimento pessoal. |
| Supabase | US$ 0 (Free, D-002) | 500 MB de banco, 1 GB de Storage, 5 GB de egress, 200 conexões Realtime, Nano (60 diretas, 200 no pooler), sem backup, pausa por baixa atividade. |
| E-mail | US$ 0 (Resend Free, 3.000 por mês e 100 por dia) ou centavos no SES | Suficiente para demonstração; um piloto pequeno passa de 100 por dia em dia de pico. |
| Antivírus | a verificar | Na demonstração com dados fictícios (P-008), pode ficar desligado; no piloto com dado real, não. |
| **Total** | **cerca de US$ 20 por mês** | Prazo útil do Storage Free num piloto: cerca de 8 meses no porte pequeno, 2 meses no médio, menos de 1 mês no grande. |

## 5. Recomendações

| ID | Recomendação | Fase |
| --- | --- | --- |
| LC-11 | **Plano por fase.** Desenvolvimento pessoal: Vercel Hobby e Supabase Free. Demonstração e piloto: Vercel Pro e Supabase Free com dump diário (D-002, R-003). Produção: Vercel Pro e Supabase Pro, região `gru1` nas funções e `sa-east-1` no banco. Team do Supabase só se o cliente exigir SOC 2 ou retenção de log de 28 dias. | MVP |
| LC-12 | **Gastos na Vercel.** No Pro, o orçamento de equipe conta só o uso além do crédito de US$ 20 (taxa de plataforma e assentos não entram), e o orçamento de projeto conta desde a primeira unidade, inclusive o que o crédito cobre (https://vercel.com/docs/spend-management). Configurar: orçamento de projeto de US$ 25 (perto do uso esperado do porte grande, cerca de US$ 19 a 28) e orçamento de equipe de US$ 20 de excedente, os dois com aviso a 50%, 75% e 100% e webhook para o canal de operação. **Não** ligar "pausar produção" na equipe de produção, porque a pausa derruba o Service Desk; ligar só na equipe de demonstração. | MVP |
| LC-13 | **Gastos no Supabase.** Em produção, manter o spend cap **desligado** depois do go-live, porque o cap ligado transforma estouro de cota em restrição (somente leitura ou HTTP 402), o que é pior que uma cobrança pequena para um ITSM. Compensar a falta de alerta nativo com uma verificação diária do painel de uso (item do processo de operação) e um job que mede o tamanho do banco e do Storage e avisa a 70% das cotas. No piloto Free, o cap não existe: acompanhar as mesmas métricas contra as cotas do Free. | MVP |
| LC-14 | **Agendamento e filas.** Relógio de SLA no banco com `pg_cron` (sujeito à verificação de disponibilidade por plano); despacho de notificações por fila com reenvio. Escolha entre `pgmq` e Vercel Queues (beta) no ADR de filas; não depender de recurso beta sem plano de saída. | MVP |
| LC-15 | **Conexões.** Padrão de acesso ao banco descrito em LC-01 entra na spec de arquitetura e no `lib/env.ts` (URL do pooler na porta `6543` validada por Zod). | MVP |
| LC-16 | **Anexos.** Upload direto ao Storage privado, limite de 25 MB (P-015) configurado no bucket, download só por URL assinada curta depois do antivírus. | MVP |
| LC-17 | **Medição no piloto.** Substituir as premissas da seção 4.1 por números reais depois de 30 dias de piloto e revisar o tamanho de compute. | MVP |
| LC-18 | **Retenção de logs.** Avaliar drain de logs da Vercel e Log Drains do Supabase para retenção de 90 dias quando o cliente exigir. | Fase 2 |

### 5.1 O que monitorar

| Métrica | Onde | Alerta em | Limite de referência |
| --- | --- | --- | --- |
| Gasto do ciclo na Vercel (projeto, desde a primeira unidade; equipe, além do crédito) | Spend Management | 50%, 75%, 100% do orçamento | Orçamentos LC-12 |
| Active CPU e memória provisionada | Painel de uso da Vercel | Crescimento acima de 50% mês a mês | Crédito de US$ 20 |
| Requisições de CDN | Painel de uso da Vercel (`vercel billing usage`) | 80% de 1 milhão | Faixa incluída do Flat Rate CDN |
| Tamanho do banco | Painel de uso do Supabase e job próprio | 70% da cota | 500 MB (Free), 8 GB (Pro) |
| Storage | Painel de uso do Supabase e job próprio | 70% da cota | 1 GB (Free), 100 GB (Pro) |
| Egress | Painel de uso do Supabase | 70% da cota | 5 GB (Free), 250 GB (Pro) |
| Pico de conexões Realtime | Painel de uso do Supabase | 70% da cota | 200 (Free), 500 (Pro com cap) |
| Conexões ao pooler e CPU do banco | Relatórios de observabilidade do Supabase | CPU acima de 70% por 15 min | Tamanho de compute |
| Fila de notificações | Tabela de fila ou painel de Queues | Mensagem mais antiga com mais de 10 min | SLA de notificação |
| Execução do tick de SLA | Histórico do `pg_cron` | Nenhuma execução em 3 min | Resolução de minuto |
| Dump diário (enquanto Free) | Log do job de dump | Falha ou arquivo vazio | R-003 |
| Atividade do projeto Free | Painel do Supabase | Aviso de pausa recebido | Política de pausa |

### 5.2 Critérios de aceite

**Dado** a instalação de produção da empresa fictícia "Transportadora Ipê" com orçamento de equipe de US$ 20 na Vercel, contado sobre o gasto além do crédito mensal,
**Quando** o gasto além do crédito chega a US$ 15,
**Então** os donos da equipe recebem aviso de 75% por e-mail e o webhook `budget.reached` chega ao canal de operação com `thresholdPercent` 75 e `scope` `team`, e nenhum deployment de produção é pausado.

**Dado** o piloto da "Cooperativa Araucária" no Supabase Free, com o Storage em 720 MB,
**Quando** o job diário `verificacao_cotas` roda às 06:00 (`America/Sao_Paulo`),
**Então** o administrador Rafael Moreira recebe a notificação "Storage em 70% da cota do plano Free (720 MB de 1 GB)" e o item aparece no painel operacional.

**Dado** o incidente INC0004512 com anexo de 18 MB enviado pela agente Juliana Prates,
**Quando** o navegador conclui o upload,
**Então** o arquivo foi gravado direto no bucket privado sem passar por função da Vercel, fica com estado "em verificação" e o download só é liberado depois do resultado do antivírus.

**Dado** a instalação de produção com spend cap do Supabase desligado (LC-13),
**Quando** o pico de conexões Realtime do ciclo chega a 520,
**Então** o serviço segue normal, a fatura mostra um pacote de US$ 10 por mil conexões e a revisão mensal de capacidade registra o evento.

## 6. Itens a verificar

| Item | Onde conferir |
| --- | --- |
| Definição de "uso comercial" no Hobby e se demonstração ou piloto comercial se enquadra | https://vercel.com/legal/terms e suporte da Vercel |
| Requisições de CDN incluídas no Pro (1 milhão contra 10 milhões) e se o Flat Rate CDN vem ligado por padrão | https://vercel.com/pricing e https://vercel.com/docs/pricing/flat-rate-cdn |
| `pg_cron` e `pgmq` disponíveis no Free | https://supabase.com/docs/guides/cron e https://supabase.com/docs/guides/queues |
| Branching no Free | https://supabase.com/docs/guides/deployment/branching |
| Limite do upload padrão antes de exigir upload resumível | https://supabase.com/docs/guides/storage/uploads/resumable-uploads |
| Custo de Postgres Changes com RLS por assinante e uso de Broadcast privado | https://supabase.com/docs/guides/realtime/postgres-changes e https://supabase.com/docs/guides/realtime/authorization |
| Preço do antivírus de anexos | ADR de L-002 |
| Preço oficial do domínio `.com.br` | https://registro.br |
| Entrega de anexos de e-mail de entrada por referência no provedor escolhido | ADR de L-001 |
