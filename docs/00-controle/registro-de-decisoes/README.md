# Registro de decisões de arquitetura (ADR)

Um arquivo por decisão que atravessa o projeto, numerado em sequência. Decisão aceita não é reescrita: se mudar, uma nova ADR a substitui e a antiga é marcada como substituída.

| ADR | Decisão | Status |
| --- | --- | --- |
| [0001](0001-nivel-n3-e-squad-completo.md) | Nível de segurança N3 e squad completo | Aceita |
| [0002](0002-adaptacao-da-skill-a-produto-replicavel.md) | Adaptação da skill a produto replicável | Aceita |
| [0003](0003-single-tenant-por-empresa.md) | Instalação isolada por empresa | Aceita |
| [0004](0004-estados-fixos-no-mvp.md) | Estados fixos no MVP, workflow configurável na fase 3 | Aceita |
| [0005](0005-heranca-da-task-com-tabela-base-e-extensoes.md) | Herança da Task com tabela base e extensões | Aceita |
| [0006](0006-notas-privadas-separadas-e-serializador-unico.md) | Notas privadas separadas e serializador único de saída | Aceita |
| [0007](0007-papel-em-tabela-lida-pela-rls.md) | Papel em tabela lida pela RLS | Aceita |
| [0008](0008-integracoes-por-papel-postgres-dedicado.md) | Integrações por papel Postgres dedicado | Aceita |
| [0009](0009-feed-como-tabela-de-eventos.md) | Feed como tabela de eventos | Aceita |
| [0010](0010-modo-demonstracao-por-lote.md) | Modo demonstração por lote | Aceita |
| [0011](0011-auditoria-imutavel-particionada.md) | Auditoria imutável particionada | Aceita |
| [0012](0012-bucket-de-marca-publico.md) | Bucket de marca público (exceção à skill) | Aceita |
| [0013](0013-anonimizacao-em-vez-de-exclusao.md) | Anonimização em vez de exclusão | Aceita |
| [0014](0014-numeracao-por-sequencias-nativas.md) | Numeração por sequências nativas | Aceita |
| [0015](0015-realtime-por-broadcast-privado.md) | Realtime por Broadcast privado | Aceita |
| [0016](0016-mapeador-de-payload-declarativo.md) | Mapeador de payload declarativo | Aceita |
| [0017](0017-teams-por-workflows-no-mvp.md) | Teams por Workflows no MVP | Aceita |
| [0018](0018-distribuicao-por-upstream-e-espelhos.md) | Distribuição por upstream e espelhos | Aceita |
| [0019](0019-primeiro-admin-por-seed.md) | Primeiro administrador por seed | Aceita |
| [0020](0020-filas-jobs-e-timers-de-sla.md) | Outbox no Postgres, tique no Vercel Schedules, despacho após o commit, SLA no banco com `pg_cron` | Aceita |
| [0021](0021-provedor-de-email.md) | Resend recomendado atrás do adaptador `ProvedorEmail` (escolha final: PEND-006) | Aceita |
| [0022](0022-antivirus-de-anexos.md) | Antivírus por API externa com quarentena até a varredura (escolha final: PEND-007) | Aceita |
| [0023](0023-cifragem-de-segredos-de-integracao.md) | Segredos recuperáveis cifrados na aplicação com AES-256-GCM | Aceita |
| [0024](0024-busca-com-postgres-full-text.md) | Busca com Postgres full text respeitando a RLS | Aceita |
| [0025](0025-camadas-e-acesso-a-dados.md) | Camadas UI, ações, domínio e dados | Aceita |
| [0026](0026-portal-por-caminho.md) | Portal resolvido por caminho `/portais/<slug>` | Aceita |
| [0027](0027-desvios-locais-da-fundacao.md) | Desvios locais da fundação da Fase 5 (bootstrap, migrações, CI) | Aceita |
| [0028](0028-decisoes-da-autenticacao-no-servidor.md) | Decisões da autenticação no servidor (spec 0003) | Aceita |
| [0029](0029-acoes-do-solicitante-e-motivos-de-evento.md) | Ações do solicitante por função security definer e motivos de evento por configuração local | Aceita |
| [0030](0030-tique-por-schedules-com-alvo-path.md) | Tique pelo Vercel Schedules com alvo path e CRON_SECRET (substitui o item 2 da ADR 0020) | Aceita |
| [0031](0031-webhook-processado-na-requisicao.md) | Webhook processado na própria requisição pelo papel de integração | Aceita |
| [0032](0032-banco-e-a-barreira-servidor-e-a-mensagem.md) | O banco é a barreira, o servidor é a mensagem | Aceita |
| [0033](0033-trilha-imutavel-e-eliminacao.md) | Trilha de auditoria imutável e direito de eliminação | Aceita |
| [0034](0034-guardas-por-gatilho-e-acoes-do-gestor.md) | Guardas de problema e mudança por gatilho e ações do gestor em security definer | Aceita |
| [0035](0035-base-de-conhecimento-gravada-por-funcao-e-html-na-leitura.md) | Base de conhecimento gravada só por função e HTML montado na leitura | Aceita |
| [0036](0036-pessoas-grupos-e-papeis-por-funcao-e-auth-admin-pelo-tique.md) | Pessoas, grupos e papéis gravados por função e Auth Admin só pelo tique | Aceita |
| [0037](0037-adaptador-auth-admin-no-tique.md) | Adaptador do Auth Admin e do Storage só no tique; perfil segue o Auth por gatilho | Aceita |
| [0038](0038-configuracao-por-funcao-e-segredo-cifrado-na-aplicacao.md) | Configuração gravada só por função, trava otimista e segredo cifrado na aplicação | Aceita |
| [0039](0039-saida-conferida-e-fixada-e-segredo-de-webhook-cifrado.md) | Saída para destino externo conferida e fixada; segredo de webhook cifrado na aplicação | Aceita |
| [0040](0040-csp-obrigatoria-e-telas-sem-estilo-em-linha.md) | CSP obrigatória e telas sem estilo em linha | Aceita |
| [0041](0041-canal-do-grupo-pela-fila-com-destino-indireto.md) | Canal do grupo pela fila de saída com destino indireto | Aceita |
| [0042](0042-limite-de-email-na-fila-e-alcance-no-despacho.md) | Limite de e-mail na fila e alcance da regra no despacho | Aceita |
| [0043](0043-rota-do-link-de-email-do-auth.md) | Rota do link de e-mail do Auth | Aceita |
| [0044](0044-link-de-convite-e-senha-montado-pelo-feedsm.md) | Link de convite e de senha montado pelo FeedSM | Aceita |
| [0045](0045-provisionamento-do-primeiro-administrador.md) | Provisionamento do primeiro administrador | Aceita |
| [0046](0046-proxy-le-papel-so-para-o-404-da-administracao.md) | Proxy lê papel só para o 404 da administração | Proposta |
| [0047](0047-nota-com-markdown-restrito.md) | Nota com Markdown restrito | Proposta |
