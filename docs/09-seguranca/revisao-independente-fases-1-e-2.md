# Revisão independente de segurança: Fases 1 e 2

Revisora: agente de segurança do squad (papel `seguranca`), sem participação na escrita dos documentos revisados. Data: 2026-12-05. Nível do projeto: N3 (P-001).

## 1. Resumo

Foram lidos o esquema executável ([../05-dados/esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql)), as políticas ([../05-dados/politicas-rls.md](../05-dados/politicas-rls.md)), as integrações de entrada e saída ([../07-integracoes/](../07-integracoes/)), as regras gerais, de aprovação e de notas, o modo demonstração e os documentos de segurança e system design citados nos achados. O esquema e os 21 blocos SQL de `politicas-rls.md` foram aplicados num Postgres 16.15 local com os stubs mínimos de `auth`, `storage` e `realtime` (os mesmos do ensaio da Fase 2), e cada hipótese de vazamento foi testada com o papel `authenticated` e claims simulados, ou com o papel `feedsm_integracao`.

Lidos por inteiro: `esquema-sql-inicial.sql`, `politicas-rls.md`, `07-integracoes/entrada-api-webhooks-email.md` e `07-integracoes/saida-chat-email-whatsapp-sms.md`. Consultados por busca, só nos trechos citados na tabela: as regras de negócio de `03-regras-de-negocio` (sensível, portal, aprovação, catálogo e modo demonstração) e os documentos de `09-seguranca` e `10-system-design`.

Não coberto nesta revisão: injeção pelo mapeador de carga das integrações (CTRL-010 a CTRL-012), injeção de HTML nos e-mails de saída, SSRF pela URL de Workflows do Teams, e exportação e busca além da leitura do desenho (nenhum código delas foi testado).

O isolamento de nota privada pelas tabelas principais resiste: o agente da SCTASK não vê o outro RITM, a linha da REQ nem as notas da SCTASK irmã; o beneficiário não vê o RITM alheio; sem `feedsm.origem_id` válido o papel de integração não vê nada. Os problemas estão nas bordas: uma política com subconsulta negada sobre tabela protegida por RLS (dois achados com a mesma causa), regras de negócio que o SQL não implementa (autoaprovação, herança de sensível, público do portal, colunas que o solicitante nunca vê) e escopos do papel de integração mais largos que o documentado.

| Severidade | Quantidade |
| --- | --- |
| ALTO | 3 |
| MÉDIO | 15 (um deles, REV-018, marcado "precisa de validação") |
| BAIXO | 9 |

Achados ALTO, todos provados por teste com a saída real na seção 3:

1. **REV-001**: o administrador e qualquer coordenador leem as violações de SLA de registro sensível, com a justificativa em texto, porque a política nega com `not exists` sobre `tarefas`, que eles não enxergam (RN-030).
2. **REV-002**: o solicitante aprova o próprio pedido; `submeter_carrinho` não exclui solicitante e beneficiário dos aprovadores e `decidir_aprovacao` não confere (RN-415, RN-416, RN-418).
3. **REV-003**: tarefa filha (ITASK, PTASK, CTASK) de registro sensível nasce não sensível; o administrador e grupos com `ler_todos` leem título e descrição dela (RN-030).

Limites desta revisão: a skill `security-audit` não foi rodada nem o SkillSpector, e nada foi testado contra um projeto Supabase real (PostgREST, Storage, Realtime e hook de token reais). Pelo papel de segurança em N3, este relatório é **parcial** e não fecha portão: a auditoria completa fica obrigatória antes do primeiro release (`references/skills-do-ecossistema.md` §5 da skill). Nenhum arquivo do repositório foi alterado além deste relatório.

## 2. Tabela de achados

Legenda de dono: arquiteta (esquema, RLS, ADR), analista (regras de negócio e requisitos), integrações (07-integracoes), documentadora (consistência entre documentos).

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção recomendada | Dono |
| --- | --- | --- | --- | --- | --- | --- |
| REV-001 | ALTO | `05-dados/politicas-rls.md:495-500` | `violacoes_sla_select` libera coordenador e administrador quando `not exists (select 1 from public.tarefas t where ... and t.sensivel)`. A subconsulta passa pela RLS de `tarefas`; quem não lê o registro sensível não acha a linha, o `not exists` vira verdadeiro e a violação aparece, com `grupo_id`, `responsavel_id` e `justificativa`. Atinge o administrador (RN-030) e o coordenador de qualquer grupo, o que também contraria a matriz da seção 2 (coordenador é G, P, A). | Teste T1 (seção 3.1) | Trocar por função `security definer` que leia `tarefas.sensivel` sem RLS (por exemplo `privado.tarefa_sensivel(id)`), ou exigir `privado.pode_ver_tarefa(tarefa_id)` também no ramo do coordenador. Regra para o QA: nenhuma política nega com `not exists` sobre tabela que tenha RLS. | arquiteta |
| REV-002 | ALTO | `05-dados/esquema-sql-inicial.sql:3947-3975`; `politicas-rls.md:450-461`; `esquema-sql-inicial.sql:4126-4133` | RN-415 (ninguém aprova registro em que é solicitante ou beneficiário, nem por delegação), RN-416 (grupo aprovador exclui solicitante e beneficiário) e RN-418 não estão no SQL. `submeter_carrinho` cria APR para membro do grupo, gestor ou pessoa fixa sem excluir quem pediu ou quem recebe; `decidir_aprovacao` e `decidir_aprovacao_pelo_chat` aceitam a decisão do próprio solicitante. | Teste T2 (seção 3.2): Mariana pede acesso ao ERP para si e aprova a APR0000001 | Em `submeter_carrinho`, excluir `v_uid` e `beneficiario_id` da lista e aplicar a sequência de substituição da RN-415; em `decidir_aprovacao` e na versão do chat, recusar quando o decisor (ou o titular, no caso do delegado) for solicitante ou beneficiário do registro. Caso de teste obrigatório. | arquiteta |
| REV-003 | ALTO | `politicas-rls.md:212-231` (`tarefas_insert`, linha 219); `esquema-sql-inicial.sql:1049-1076` | O atendente cria ITASK, PTASK ou CTASK sob registro sensível com `sensivel = false`; nada no banco herda a marcação do pai. A filha fica legível ao administrador (atalho 2 da política de `tarefas`) e a grupos com `ler_todos` no tipo, contra RN-030 ("membros dos grupos atribuídos ao registro e às suas tarefas"). O mesmo agente que recebe a filha passa a ler o pai sensível pela trava, o que está previsto; o problema é a filha ficar aberta para quem não deveria. | Teste T3 (seção 3.3) | No gatilho `antes_inserir_tarefa`, copiar `sensivel` e `grupo_restrito_id` do pai (e a lista de `grupos_sensiveis_tarefa`) e recusar filha não sensível de pai sensível. | arquiteta |
| REV-004 | MÉDIO | `politicas-rls.md:596-606` | Mesma causa do REV-001: `itens_catalogo_select` usa `not exists (select 1 from acessos_item_catalogo ...)`, e `acessos_item_catalogo_select` só mostra linhas dos grupos da pessoa. Para quem não está no grupo, a restrição "some" e o item restrito aparece para todo logado, com a versão do formulário (`versoes_formulario_select` herda). RN-530 fica sem efeito na leitura; a submissão continua barrada porque `submeter_carrinho` lê sem RLS. | Teste T4 (seção 3.4) | Função `security definer` `privado.pode_ver_item(item_id)` que leia `acessos_item_catalogo` sem RLS. | arquiteta |
| REV-005 | MÉDIO | `esquema-sql-inicial.sql:584-591` e `3880-3898`; `politicas-rls.md:633-641` | `publico_portal` (RN-530) não é lido por nenhuma política nem por `submeter_carrinho`: `portais` é legível a todo logado ativo, os itens do portal também, e o carrinho aceita qualquer `portal_id`. Pessoa fora do público de um portal restrito (ex.: "RH Gestores") pede item dele e escolhe qualquer pessoa ativa como beneficiária. | Teste T5 (seção 3.5) | Função `privado.alcanca_portal(portal_id)` usada em `portais`, `itens_catalogo`, `categorias_catalogo` e no início de `submeter_carrinho`. | arquiteta |
| REV-006 | MÉDIO | `esquema-sql-inicial.sql:3568-3582`; `politicas-rls.md:1012-1015`, `politicas-rls.md:36`, `politicas-rls.md:876` | `privado.integracao_alcanca` não restringe tipo: qualquer registro de grupo alcançado (SCTASK, RITM, PRB, CHG, tarefas filhas) é "alcançado". Com `notas_privadas:ler`, a origem lê notas privadas de SCTASK sem conseguir ler nem a linha do registro, contra a matriz (integração só em INC, REQ e RITM) e contra "SCTASK e notas privadas nunca". O mesmo vale para insert de nota e de anexo e para `integracao_status_registro`. | Teste T6 (seção 3.6): origem "Leitor privado" vê 0 tarefas e lê a nota da SCTASK | Restringir `integracao_alcanca` aos tipos que a API expõe (`incidente`, e `requisicao`/`item_requisicao` criados pela origem) ou exigir que a linha passe em `tarefas_select_integracao`. | arquiteta, integrações |
| REV-007 | MÉDIO | `politicas-rls.md:1002-1010` | `notas_publicas_insert_integracao` aceita `origem = 'email'` só com `integracao_alcanca`, sem escopo e sem conferir que a origem é do tipo `email`. Uma chave com só `registros:status` grava nota pública sem autor em registro alcançado, inclusive em SCTASK, que só pode ter nota privada (RN-368). Em INC, a nota sai por e-mail ao solicitante. | Teste T7 (seção 3.7) | Exigir `origem = 'email'` só quando `origens_integracao.tipo = 'email'` (função `privado.origem_tipo()`), e `tipo_tarefa(tarefa_id)` fora das tarefas filhas em todos os ramos. | arquiteta, integrações |
| REV-008 | MÉDIO | `politicas-rls.md:860-864`; `esquema-sql-inicial.sql:3529-3544` | Confirmado o risco residual já registrado: a conexão `feedsm_integracao` grava qualquer `feedsm.origem_id` ativo sem autenticar, e as políticas passam a valer para aquela origem (inclusive a de chat, ver REV-009). Não é achado novo; registro aqui que o teste confirma e que todas as rotas de integração (webhook, e-mail, Slack) compartilham a credencial, de modo que uma falha em qualquer rota que trata carga hostil vira acesso a todas as origens. | Teste T6 (seção 3.6), último bloco | Implementar `feedsm.origem_prova` (hash da credencial conferido em `origem_atual()`) já na primeira migração, sem esperar a fase seguinte (o próprio `politicas-rls.md:864` deixa a prova de origem para depois da Fase 2). | arquiteta |
| REV-009 | MÉDIO | `esquema-sql-inicial.sql:4032-4058`, `4112-4150`, `2704-2710`; `07-integracoes/saida-chat-email-whatsapp-sms.md:141`, `:149` | As RPCs de chat recebem `p_usuario_id` do chamador. `chat_preparar` só confere que a pessoa tem algum vínculo Slack, não que o `slack_user_id` e o workspace da interação assinada correspondem a ela; `identidades_externas` nem tem coluna de workspace, embora a RN-588 diga que o vínculo guarda `(workspace_id, slack_user_id)`. Com a origem de chat (REV-008), age-se como qualquer pessoa vinculada. Além disso, a aprovação pelo chat não confere MFA (decisão documentada, registrada aqui só para o QA conferir que segue aceita), e o comentário promete recusar aprovação "exige justificativa" (RN-591), mas o código só recusa mudança emergencial. | Leitura do código, linhas citadas | Trocar o parâmetro por `(p_workspace, p_slack_user_id)` e resolver o usuário dentro da função; acrescentar `id_workspace` a `identidades_externas` com chave única `(provedor, workspace, id_externo)`; recusar APR "exige justificativa" quando a coluna existir; aplicar a REV-002 também aqui. | arquiteta, integrações |
| REV-010 | MÉDIO | `politicas-rls.md:133-136`, `141-142`, `220-223` | Pelo ramo do portal, o solicitante grava pela API REST `estado`, `prioridade`, `impacto`, `urgencia` e `grupo_atribuido_id` livres, e o grant de insert em `incidentes` é da tabela inteira (`incidente_grave`, `codigo_resolucao`, `notas_resolucao`, `resolvido_por_id`). Um INC nasce `resolvido`, P1 fora da matriz, num grupo restrito e marcado como incidente grave, o que pode disparar a comunicação de incidente grave e os relógios de P1. | Teste T8 (seção 3.8) | No ramo do portal, exigir `estado = 'novo'`, prioridade nula ou calculada por gatilho a partir da matriz, `grupo_atribuido_id` nulo ou o padrão; grant de insert em `incidentes` só de `id`. | arquiteta |
| REV-011 | MÉDIO | `politicas-rls.md:108-120`; `03-regras-de-negocio/regras-gerais.md:293-297` (RN-035) | O grant de select é da tabela inteira em `tarefas` e `incidentes`. Pela API REST, o solicitante lê `prioridade`, `impacto`, `urgencia`, `motivo_ajuste_prioridade` (texto livre do agente), `observacao_cancelamento` e `incidentes.notas_resolucao`, contra a RN-035 ("nunca veem prioridade, impacto calculado, relógios internos"). A RN-586 fala em "nota de resolução marcada interna", que o esquema não modela. | Teste T9 (seção 3.9) | Grant de select por coluna para `authenticated` e leitura das colunas internas por função para atendentes, ou visão `security_invoker` para o portal; decidir se `notas_resolucao` é pública. | arquiteta, analista |
| REV-012 | MÉDIO | `esquema-sql-inicial.sql:3685-3686` | Endurecimento. `alter default privileges ... in schema public revoke execute on functions from public` não remove o `EXECUTE` padrão de `PUBLIC`: privilégio padrão por schema só soma ao global (documentação de `ALTER DEFAULT PRIVILEGES`). Toda função nova em `public` ou `privado` nasce executável por `anon`, e `public` é exposto pela Data API. | Teste T10 (seção 3.10) | `alter default privileges for role postgres revoke execute on functions from public;` sem `in schema`, mais o `revoke` explícito em cada migração; teste de CI que lista funções executáveis por `anon`. | arquiteta |
| REV-013 | MÉDIO | `politicas-rls.md:212-231` e `306` | Defeito funcional com efeito de segurança. `insert ... returning` do solicitante falha com "new row violates row-level security policy": o `RETURNING` exige a política de select, e o participante só nasce no gatilho `after`. Quebra o `.insert().select()` do supabase-js e a função `security invoker` `abrir_incidente` prevista na seção 5.3, e empurra a implementação para a secret key, que é o caminho que o projeto quer evitar. | Teste T11 (seção 3.11) | Ramo `solicitante_id = (select auth.uid())` na política de select de `tarefas` para INC, REQ e RITM, ou abrir o INC por função `security definer` que confira tudo dentro. | arquiteta |
| REV-014 | MÉDIO | `03-regras-de-negocio/regras-gerais.md:407-411` (RN-657), `455-459` (RN-665); `10-system-design/estrutura-do-repositorio.md:505` | Em instalação mista, a RN-657 permite login das contas fictícias (com senhas conhecidas da apresentação) e a RN-665 diz que "os usuários fictícios veem os dois". Nenhuma função de RLS considera `lote_demo_id`: um perfil do lote com papel `administrador` lê todos os registros e perfis reais não sensíveis. `FEEDSM_PERMITE_DEMO=true` em produção só gera aviso. | Teste T12 (seção 3.12) | Proibir papéis acima de `solicitante` para perfil com `lote_demo_id` em instalação mista, ou excluir dado real para perfil do lote nas funções de RLS; impedir o login de conta fictícia em instalação mista sem exceção; build de produção recusar `FEEDSM_PERMITE_DEMO=true` fora da instalação dedicada. | analista, arquiteta |
| REV-015 | MÉDIO | `07-integracoes/entrada-api-webhooks-email.md:1076` (RN-578); `politicas-rls.md:1104-1116` | Sem DMARC no domínio do remetente, o e-mail "pode abrir registro novo", e `integracao_localizar_solicitante` mapeia o `From` para a pessoa real. Qualquer um abre chamado em nome de um diretor cujo domínio não publica DMARC (o próprio domínio da empresa, se for o caso), e o FeedSM envia "Recebemos seu chamado" à vítima. | Leitura das regras citadas | Remetente não autenticado vira o solicitante padrão da origem, com o endereço informado só como texto e um selo "remetente não verificado". | integrações, analista |
| REV-016 | MÉDIO | `politicas-rls.md:937-948` | `tarefas_insert_integracao` não confere `pai_id`: uma origem com `requisicoes:escrever` cria RITM sob REQ de outra origem ou de um usuário (o gatilho só confere o tipo do pai). O RITM injetado aparece para o solicitante dentro do pedido dele. | Teste T16 (seção 3.16) | Exigir que o pai tenha `origem_integracao_id = privado.origem_atual()`. | arquiteta |
| REV-017 | MÉDIO | `esquema-sql-inicial.sql:2797-2828`; `politicas-rls.md:1346` | O gatilho `recusar_nota_privada_na_saida`, apresentado em 11.2 como a defesa no banco de e-mail, Slack e Teams, deixa passar: nota com menos de 20 caracteres (onde costumam estar senhas), a versão anterior em `versoes_notas_privadas`, nota da SCTASK filha numa mensagem do RITM pai, texto com escape HTML e linha sem `tarefa_id`. O próprio documento admite que só pega cópia literal; o problema é a tabela 11.2 tratá-lo como prova ("busca do texto na fila devolve zero"). | Teste T13 (seção 3.13) | Incluir versões e as notas do pai e das filhas na comparação; comparar texto normalizado (sem HTML, espaços e caixa); baixar o limite; e retirar da tabela 11.2 a ideia de que o gatilho prova isolamento: a prova é o teste por canal (CTRL-004). | arquiteta, documentadora |
| REV-018 | MÉDIO (precisa de validação) | `esquema-sql-inicial.sql:3085`, `3105` | `auditoria.sensivel` é fotografado na inclusão da linha. Se um registro passar a sensível depois (reclassificação de categoria, por exemplo), as linhas antigas de `tarefas` (com `descricao`) e de `notas_publicas` (com `corpo`) continuam `sensivel = false` e legíveis ao administrador. A RN-030 só trata de tirar a marcação; não há regra que diga se um registro pode virar sensível depois, por isso fica para validação. | Teste T14 (seção 3.14) | Decidir a regra; se a reclassificação existir, a política de auditoria deve consultar a sensibilidade atual do registro por função `security definer`, não a coluna fotografada. | analista, arquiteta |
| REV-019 | BAIXO | `esquema-sql-inicial.sql:3996-4001`, `1255-1279`; `politicas-rls.md:313-316` | A SCTASK nasce com `solicitante_id` do pedido; o gatilho inclui o solicitante como participante da SCTASK, e `participantes_select` mostra a ele as linhas (ids das SCTASK, contra RN-035). `regras_notificacao` aceita `tipo_registro = 'tarefa_catalogo'` com destinatário `solicitante`. | Teste T15 (seção 3.15) | Não gravar participante `solicitante` em tarefa filha; check que recuse destinatário `solicitante`/`beneficiario` para tipos de tarefa filha. | arquiteta |
| REV-020 | BAIXO | `esquema-sql-inicial.sql:2510-2512`; `07-integracoes/saida-chat-email-whatsapp-sms.md:21`, `:321`; `politicas-rls.md:1345` | Inconsistência: a RN-580 e a tabela do §7 de saída preveem aviso de nota privada no app e no canal do grupo; o `check` de `regras_notificacao.evento` não aceita `nota_privada`, e `politicas-rls.md` usa essa ausência como prova de isolamento. Quem implementar o aviso vai alargar o `check`, e aí `destinatarios` aceita `solicitante`. | Leitura | Evento `nota_privada` permitido só com destinatários internos (check composto), e 11.2 reescrita. | documentadora, arquiteta |
| REV-021 | BAIXO | `esquema-sql-inicial.sql:2480` | Só `nota_privada` é forçada a `interna`. Evento `anexo` de anexo interno, ou `vinculo` com PRB, pode ser gravado `publica` pelo servidor e o solicitante lê `resumo` e `dados`. | Leitura | Check que ligue `anexo` interno e `vinculo` a `interna`, ou coluna `dados` fora do grant do solicitante. | arquiteta |
| REV-022 | BAIXO | `esquema-sql-inicial.sql:3131-3134`, `3079-3085` | O administrador lê na auditoria o `nome_original` e o `caminho` de anexos internos, que a matriz diz que ele não lê; `vinculos_tarefas` não tem `tarefa_id`, e as linhas dela nunca saem marcadas como sensíveis. | Leitura | Omitir `nome_original` de anexo interno da auditoria lida pelo administrador, ou marcar a linha como sensível; derivar `tarefa_id` de `origem_id` para vínculos. | arquiteta |
| REV-023 | BAIXO | `politicas-rls.md:791-794`, `816-819` | `anon` lê todas as linhas de `itens_catalogo_portais` e `artigos_portais` de portal público, inclusive ids de itens não anônimos e de artigos em rascunho. Revela só ids e contagem. | Leitura | Exigir na política que o item ou artigo também passe na política anônima. | arquiteta |
| REV-024 | BAIXO | `politicas-rls.md:1266-1276`, `1163-1181` | `storage_marca_update` e `storage_marca_delete` não exigem `mfa_satisfeito()` (o insert exige), e a política restritiva de MFA só cobre tabelas de `public`: com MFA obrigatório, uma senha de administrador roubada troca ou apaga a marca, e um agente `aal1` assina tópicos do Realtime (só sinais). | Leitura | Acrescentar `(select privado.mfa_satisfeito())` nas políticas de `storage.objects` e `realtime.messages`. | arquiteta |
| REV-025 | BAIXO | `07-integracoes/entrada-api-webhooks-email.md:94` (RN-555); `politicas-rls.md:1073-1076` | A RN-555 promete comparação do hash em tempo constante depois de localizar pelo prefixo; o SQL compara com `=` no mesmo `where`. Sem impacto prático (é hash de chave de alta entropia), mas o documento afirma o que o código não faz. | Leitura | Ajustar o texto da RN-555 ou localizar pelo prefixo e comparar no servidor. | documentadora |
| REV-026 | BAIXO | `esquema-sql-inicial.sql:3905-3910` | A REQ nunca é sensível, mesmo com RITM sensível, e `p_titulo` é texto livre do solicitante: o título ("Desligamento do João") fica legível ao administrador e a `ler_todos`. | Leitura | REQ herda `sensivel` se algum RITM for sensível, ou título padrão fixo para pedido com item sensível. | arquiteta |
| REV-027 | BAIXO | `esquema-sql-inicial.sql:3805-3823` | `public.saude()` é chamável por `anon` direto em `/rest/v1/rpc/saude`, sem passar pelo limite de taxa da rota `/api/saude`. Consulta barata, mas é uma porta sem limite. | Leitura | Mover para schema não exposto e chamar só pela rota, ou aceitar e registrar. | arquiteta |

## 3. Provas

As saídas abaixo foram copiadas do terminal com rótulos acrescentados para leitura e UUIDs encurtados (`...0a` no lugar de `00000000-0000-0000-0000-00000000000a`).

Ambiente: Postgres 16.15 local, banco `feedsm`, stubs de `auth.uid()` e `auth.jwt()` lendo `request.jwt.claims`, `storage.objects` e `realtime.messages` mínimos. O esquema e as políticas extraídas de `politicas-rls.md` aplicaram sem erro. Cada bloco roda com `set role authenticated` e `teste.como('<uuid>')`, que grava `request.jwt.claims` com `sub` e `role`. Pessoas: Mariana (solicitante, `...0a`), Júlia (agente de Acessos, `...0b`), Igor (agente de Redes, `...0c`), Rafael (administrador, `...0d`), Helena (agente do grupo restrito RH, `...0e`), Otto (coordenador do Service Desk, `...0f`), Bruno (beneficiário de outro RITM, `...10`), membro de "Gestores" (`...11`).

### 3.1 T1: violação de SLA de registro sensível (REV-001)

INC sensível "Denúncia de assédio" no grupo restrito RH (grupo 3), com relógio e violação justificada pelo dono do banco. Leitura por pessoa:

```sql
select (select count(*) from public.tarefas where sensivel), (select count(*) from public.violacoes_sla),
       (select string_agg(justificativa,'|') from public.violacoes_sla);
```

```
user d (administrador)  tarefas sens visiveis=0 violacoes visiveis=1 just=Atraso pela oitiva da vítima Fulana na sindicância
user f (coordenador SD) tarefas sens visiveis=0 violacoes visiveis=1 just=Atraso pela oitiva da vítima Fulana na sindicância
user e (agente RH)      tarefas sens visiveis=1 violacoes visiveis=1 just=Atraso pela oitiva da vítima Fulana na sindicância
user a (solicitante)    tarefas sens visiveis=1 violacoes visiveis=0 just=-
```

### 3.2 T2: autoaprovação (REV-002)

Item "Acesso ERP Financeiro" com nível 1, regra de grupo "Aprovadores ERP", do qual Mariana é membro. Mariana põe o item no carrinho com ela mesma como beneficiária, submete e decide:

```sql
select public.submeter_carrinho(<carrinho>);
select public.decidir_aprovacao((select id from public.aprovacoes where aprovador_id = auth.uid() and estado = 'pendente' limit 1), 'aprovada', null);
```

```
submeter: {"itens": ["RITM0000035"], "requisicao": "REQ0000035"}
APR0000001|aprovada|...0a (aprovador)|...0a (solicitante)|...0a (beneficiário)
```

### 3.3 T3: tarefa filha de registro sensível (REV-003)

Helena (RH) cria uma ITASK sob o INC sensível, atribuída a Redes, com a política de insert do usuário:

```sql
insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, solicitante_id, aberto_por_id, grupo_atribuido_id)
select 'tarefa_incidente', id, 'aberta', 'Coletar logs de acesso do gestor X', 'Caso de assédio contra Y', '...0a', auth.uid(), 4
from public.tarefas where titulo = 'Denúncia de assédio';
```

```
INSERT 0 1
admin le ITASK filha de sensivel: Coletar logs de acesso do gestor X / Caso de assédio contra Y
igor (Redes, grupo da ITASK) le INC pai sensivel: 1
```

### 3.4 T4: item de catálogo restrito (REV-004)

Item "Desligamento de colaborador (gestores)" publicado, com uma linha em `acessos_item_catalogo` só para o grupo "Gestores" (5):

```
user 11 (membro de Gestores) itens restritos visiveis=1 versoes=1
user 0a (solicitante fora)   itens restritos visiveis=1 versoes=1
user 0b (agente fora)        itens restritos visiveis=1 versoes=1
```

### 3.5 T5: público do portal ignorado (REV-005)

Portal "rh-gestores" com `publico_portal` só para o grupo 5; item "Advertência disciplinar" sem restrição própria. Mariana, fora do grupo:

```
portais visiveis a mariana: ti,rh-gestores
submeter: {"itens": ["RITM0000034"], "requisicao": "REQ0000034"}
```

O beneficiário escolhido foi Bruno, que passa a participar de um RITM de "Advertência disciplinar" aberto por uma colega.

### 3.6 T6: escopo do papel de integração e origem gravada à mão (REV-006, REV-008)

Origem 1 "So status" (`{registros:status}`) e origem 2 "Leitor privado" (`{incidentes:ler, notas_privadas:ler}`, `equivalente_agente`), ambas alcançando o grupo Acessos. SCTASK de Acessos com nota privada.

```
-- sem feedsm.origem_id
origem_atual sem set=nulo
tarefas visiveis sem origem=0
notas_priv visiveis sem origem=0
-- autenticada como "Leitor privado"
autentica Leitor=2
tarefas visiveis=0
nota privada lida: PRIVADA da SCTASK acessos: senha temporária 1234 do ERP
-- sem autenticar: select set_config('feedsm.origem_id', '2', true)
sem autenticar, com origem 2 gravada a mao, notas privadas lidas=1
```

### 3.7 T7: nota pública "de e-mail" por origem sem escopo (REV-007)

```sql
select public.integracao_autenticar('AAAAAAAA', <hash da chave>);  -- origem 1, só registros:status
insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id)
values (<id da SCTASK>, 'Nota publica injetada por origem sem escopo de nota', 'email', 1);
```

```
autentica So status=1
INSERT 0 1
2|5|email|sem autor|Nota publica injetada por origem sem escopo de nota
```

### 3.8 T8: solicitante grava campos de controle do INC (REV-010)

```sql
insert into public.tarefas (tipo, estado, titulo, prioridade, impacto, urgencia, solicitante_id, aberto_por_id, canal_abertura, grupo_atribuido_id)
values ('incidente','resolvido','Solicitante forja P1 resolvido no grupo RH','P1','baixo','baixa','...0a','...0a','portal',3);
insert into public.incidentes (id, incidente_grave) select id, true from public.tarefas where titulo like 'Solicitante forja%';
```

```
INC0000034|resolvido|P1|baixo|3|t
```

### 3.9 T9: colunas internas lidas pelo solicitante (REV-011)

Depois de o agente ajustar a prioridade com motivo e preencher a nota de resolução:

```
solicitante le: prioridade=P4 impacto=baixo motivo_ajuste=Usuária reclama demais, rebaixar prioridade notas_resolucao=Interno: credencial do switch trocada para Admin@2026
```

### 3.10 T10: privilégio padrão de funções (REV-012)

Depois de aplicar o esquema inteiro, como `postgres`:

```sql
create function public.f_nova() returns int language sql as 'select 1';
create function privado.f_nova2() returns int language sql as 'select 1';
select has_function_privilege('anon','public.f_nova()','execute'), has_function_privilege('anon','privado.f_nova2()','execute');
```

```
public.f_nova anon|t
privado.f_nova2 anon|t
```

### 3.11 T11: `RETURNING` no INC do portal (REV-013)

```sql
insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura)
values ('incidente','novo','Impressora parada','...0a','...0a','portal') returning numero;
```

```
ERROR:  new row violates row-level security policy for table "tarefas"
```

O mesmo insert sem `returning` passa (T8).

### 3.12 T12: conta do lote de demonstração (REV-014)

Perfil `admin.demo@demo.feedsm.invalid`, com `lote_demo_id` do lote "Empresa Exemplo" e papel `administrador`:

```
admin do lote demo le tarefas reais: 11 perfis reais: 8
```

### 3.13 T13: limites do gatilho de nota privada na saída (REV-017)

Inserção em `fila_envios` (como o despachante faria) com conteúdos derivados de notas privadas:

```
controle (nota da SCTASK copiada na SCTASK): recusado 42501
nota curta < 20 caracteres: ACEITO na fila
versao anterior (versoes_notas_privadas): ACEITO na fila
nota da SCTASK filha em mensagem do RITM pai: ACEITO na fila
mesma nota com escape HTML: ACEITO na fila
sem tarefa_id: ACEITO na fila
```

### 3.14 T14: sensibilidade fotografada na auditoria (REV-018)

INC comum com descrição e nota pública, depois marcado sensível no grupo RH pelo dono do banco (simulando a função de reclassificação):

```
admin ve tarefa? 0
admin le auditoria: tarefas INSERT sensivel=false Na verdade é assédio do gestor X contra a colaboradora Y
admin le auditoria: notas_publicas INSERT sensivel=false Relato detalhado da vítima: ...
```

### 3.15 T15: participações do solicitante em SCTASK (REV-019)

```
5|tarefa_catalogo|solicitante
6|tarefa_catalogo|solicitante
```

Linhas de `participantes_tarefa` visíveis a Mariana pela política `participantes_select` (`usuario_id = auth.uid()`).

### 3.16 T16: RITM criado pela integração sob REQ de usuário (REV-016)

Origem "ERP req" com só `{requisicoes:escrever}`, autenticada pela chave. A REQ0000001 ("REQ teste") foi aberta por Mariana no portal, sem relação com a origem.

```sql
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, canal_abertura, origem_integracao_id)
values ('item_requisicao', <id da REQ0000001>, 'aberto', 'RITM injetado pela API na REQ da Mariana', '...0a', 'api', privado.origem_atual());
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id) values (<id novo>, <item>, <versão>, '...0a');
```

```
origem=34
INSERT 0 1
INSERT 0 1
RITM0000068|RITM injetado pela API na REQ da Mariana|REQ0000001|REQ teste
Mariana ve na REQ: RITM1 ERP, RITM2 notebook, RITM injetado pela API na REQ da Mariana
```

## 4. O que foi verificado e está correto

| Área | Verificação | Como |
| --- | --- | --- |
| Agente da SCTASK (RN-115, RN-367, P-031) | Júlia vê só "RITM1 ERP" e "SCTASK acessos"; lê só a nota privada da própria SCTASK; não vê "RITM2", a linha da REQ nem a SCTASK de Redes; `cabecalho_requisicao` devolve o número da REQ; `resumo_tarefas_irmas` devolve número, título e estado da irmã; `itens_requisicao` só do RITM pai | Teste |
| Beneficiário (RN-034) | Bruno vê só o próprio RITM | Teste |
| Vínculos, aprovações, eventos, relógios e anexos para o agente da SCTASK | Todas as políticas passam por `pode_ver_tarefa` ou `pode_ler_interno` do registro da linha; nenhuma abre o RITM irmão | Leitura das políticas 5.4 a 5.9 |
| Papel de integração sem origem | `origem_atual()` nula e zero linhas em `tarefas` e `notas_privadas` (falha fechada); valor não numérico também vira nulo | Teste e leitura (linhas 3529-3544) |
| `search_path` das funções | Todas as funções `security definer` de `public` e `privado` têm `search_path=""` | Consulta a `pg_proc` |
| `EXECUTE` | Nenhuma função de `public` ou `privado` executável por `anon`, exceto `public.saude()` (intencional, ver REV-027); RPCs de chat e de integração só para `feedsm_integracao`; auxiliares de RLS só para `authenticated` | Consulta a `has_function_privilege` |
| RLS ligada | Nenhuma tabela de `public` sem RLS | Consulta a `pg_class.relrowsecurity` |
| `anon` | Grants só de colunas de vitrine em `instalacao`, `portais`, `categorias_catalogo`, `itens_catalogo`, `artigos`, mais `slugs_antigos_portal` e as tabelas de ligação (ver REV-023); nenhum acesso a `perfis` (sem enumeração de usuários pela Data API) | Consulta a `information_schema` |
| `submeter_carrinho` | Confere `auth.uid()`, ativo, MFA, dono do carrinho, item publicado, versão do item, item no portal do carrinho, `pode_solicitar` e beneficiário ativo; recusa desfaz tudo | Leitura (linhas 3866-3903); o teste exercitou só o caminho aceito |
| Funções de chat | Recusam origem que não é de chat; restauram os claims em todo retorno normal; em erro, a transação aborta e os `set_config(..., true)` caem junto | Leitura (linhas 4032-4161) |
| `integracao_autenticar` | Confere modo, estado, validade e hash; falha grava origem vazia e devolve nulo | Teste do caminho aceito; caminho de falha por leitura |
| Escopo sensível | `ck_origens_escopo_sensivel` exige `equivalente_agente` para os dois escopos de nota privada | Leitura (linha 875) |
| Webhooks de saída | Allowlist de eventos sem nota privada em `webhooks_saida.eventos` e `entregas_webhook.evento`; SSRF tratado no texto da RN-595 e no CTRL-016 (cadastro e cada entrega, faixas privadas, sem redirecionamento) | Leitura |
| Webhooks de entrada e Slack | HMAC sobre o corpo bruto com timestamp de 5 minutos (RN-566), Slack com `v0:` e janela de 5 minutos, comparação em tempo constante no servidor | Leitura |
| E-mail de entrada | Laço e resposta automática (RN-579), quarentena por DMARC `fail`, casamento por assunto só para participante (RN-577) | Leitura |
| Busca | `buscar_registros` como `security invoker`, consulta a `notas_privadas` só para atendente (ADR 0024, SD-135) | Leitura |
| Realtime | Nenhuma tabela na publicação; tópico `interno:<id>` separado de `tarefa:<id>`; sem política de insert para o cliente. Júlia não assina `tarefa:` do RITM2 nem `interno:` da SCTASK de Redes, e assina `interno:` da própria SCTASK (controle); Mariana não assina `interno:` de SCTASK | Leitura (seção 9) e teste da política de `realtime.messages` |
| Saídas por linha semeada | Mariana e Bruno: zero notas privadas, zero versões de nota privada, zero anexos internos, zero eventos internos, zero itens internos de feed, zero vínculos, zero objetos internos do Storage. Júlia: só as notas da própria SCTASK e do RITM pai, uma versão, o anexo interno do RITM1, um evento interno, um objeto do Storage; nada do RITM2 | Teste |
| Storage `anexos` | Leitura do arquivo depende da RLS de `anexos` e de `verificacao = 'limpo'`; envio só com linha pendente da própria pessoa; `ck_anexos_visibilidade` impede anexo público em nota privada | Leitura |
| Modo demonstração em produção de cliente | Carga e remoção só com `FEEDSM_PERMITE_DEMO=true`, conferida a cada operação (RN-651); saídas externas desligadas para dado do lote (RN-658); integrações de entrada não tocam o lote (RN-659) | Leitura (o risco restante está no REV-014) |
| Auditoria | Corpo de nota privada omitido (`registrar_auditoria('corpo')`); segredos omitidos das tabelas de integração; gatilhos de imutabilidade e de `truncate` por partição | Leitura (o ensaio da Fase 2 testou a imutabilidade; não foi refeito aqui) |

## 5. Pendências para o QA e para a Fase 4

1. Transformar T1 a T16 em casos de teste versionados (os achados confirmados viram `DEF-nnn` no roteiro, gravados pelo QA).
2. Regra de revisão: nenhuma política nega com `not exists` sobre tabela protegida por RLS (REV-001, REV-004); o teste de paridade da seção 11 de `politicas-rls.md` não pega isso, porque compara só `tarefas`.
3. Rodar `security-audit` em auditoria completa e repetir T6, T10 e T11 contra o Supabase real (PostgREST e pooler em modo transação).
4. Reconfirmar cada achado depois da correção (cabe a esta revisora).

## 6. Correções aplicadas

Rodada de correção de 2026-12-05, feita pela arquiteta sobre [../05-dados/esquema-sql-inicial.sql](../05-dados/esquema-sql-inicial.sql) e [../05-dados/politicas-rls.md](../05-dados/politicas-rls.md), com ajustes de texto em 03, 07 e 10. Cada ataque das seções 3.1 a 3.16 virou teste de regressão no bloco 16 da bateria (`v` mais o número do achado), quase sempre com um gêmeo positivo, para que uma correção que negasse tudo não passasse. Resultado num Postgres 16.15 local, esquema e blocos aplicados duas vezes sem erro: 365 verificações, 365 passaram, 0 falharam (273 anteriores e 92 novas; `politicas-rls.md`, seção 11.3). Os testes dos achados ALTO e do REV-004 foram rodados também contra o esquema anterior à correção, onde os ataques passam (`v001a`, `v001b`, `v001d`, `v002a`, `v002c` a `v002f`, `v003b`, `v003c`, `v003e`, `v003f`, `v004a`, `v004b`). A verificação antiga `m2` fazia a solicitante aprovar o próprio RITM; o aprovador passou a ser uma pessoa sem vínculo com o pedido.

Contagem: 26 corrigidos, 1 aceito como risco, 0 não procede. O REV-018 foi validado e procede.

| Achado | Situação | O que mudou | Testes |
| --- | --- | --- | --- |
| REV-001 | corrigido | Função `privado.tarefa_sensivel(id)` (`security definer`) lê a marcação sem RLS; `violacoes_sla_select` e `auditoria_select` passam a usá-la. Nenhuma política do catálogo nega mais com `not exists` sobre tabela com RLS (regra nova nos princípios de `politicas-rls.md`; `v001d` confere no catálogo). | `v001a` a `v001d` |
| REV-002 | corrigido | `submeter_carrinho` tira solicitante e beneficiário dos aprovadores: no grupo, só os remove; nas demais regras, aplica a sequência da RN-415 por `privado.substituto_aprovacao` (gestor do aprovador original, substituto do item, coordenador do grupo padrão), com a observação do motivo. `decidir_aprovacao`, o ramo de delegado de `aprovacoes_select` e `decidir_aprovacao_pelo_chat` recusam decisor ou titular envolvido no registro (`privado.envolvido_no_registro`). | `v002a` a `v002j` |
| REV-003 | corrigido | `antes_inserir_tarefa` copia `sensivel`, `grupo_restrito_id` e a lista de grupos do pai para ITASK, PTASK, CTASK e SCTASK; `proteger_identidade_tarefa` recusa filha divergente do pai; o gatilho `trg_tarefas_sensivel_filhas` propaga a reclassificação do pai. `tarefas_insert` aceita a filha sensível de quem atende o pai. | `v003a` a `v003g` |
| REV-004 | corrigido | `privado.pode_ver_item(id)` (`security definer`) em `itens_catalogo_select`; a versão do formulário herda. | `v004a` a `v004c` |
| REV-005 | corrigido | `privado.alcanca_portal(id)` nas políticas de `portais`, `categorias_catalogo`, `itens_catalogo_portais` e no início de `submeter_carrinho` (portal fora do público dá P0002). | `v005a` a `v005d` |
| REV-006 | corrigido | `integracao_alcanca` só alcança INC criado pela origem ou de grupo alcançado e REQ ou RITM criados pela própria origem; SCTASK e demais tipos ficam fora de notas, anexos e status. | `v006a` a `v006c` |
| REV-007 | corrigido | Nota pública com `origem = 'email'` só quando `privado.origem_tipo() = 'email'`; tarefas filhas continuam fora pelo alcance (REV-006). | `v007a`, `v007b` |
| REV-008 | corrigido | `feedsm.origem_prova` obrigatória: `origem_atual()` compara o SHA-256 da prova com `hash_chave` (chave e token) ou com a nova coluna `hash_prova` (assinatura Slack, Teams, e-mail, webhook). `integracao_autenticar(prefixo, chave)` grava as duas configurações. Risco que resta: quem tiver o segredo da origem e a credencial da conexão, isto é, o servidor inteiro comprometido. | `v008a` a `v008c` |
| REV-009 | corrigido | `identidades_externas` ganhou `id_workspace` e chave única por provedor, workspace e id externo; as RPCs de chat recebem `(p_workspace, p_slack_user_id)`, resolvem a pessoa dentro e conferem que a instalação do workspace é da origem corrente; assinaturas antigas removidas. Coluna `exige_justificativa` em níveis e APRs: o chat recusa, o app exige comentário. REV-002 aplicado ao chat. Aprovar pelo chat sem MFA segue decisão aceita, como já documentado. | `v009a` a `v009e`, `v002h` |
| REV-010 | corrigido | Ramo do portal em `tarefas_insert` exige `estado = 'novo'`, sem pai, sem grupo, sem impacto e prioridade igual à da matriz (o gatilho preenche quando vem nula); `incidentes_insert` de quem não atende só aceita os valores padrão. | `v010a` a `v010e` |
| REV-011 | corrigido | `prioridade`, `impacto`, `prioridade_ajustada` e `motivo_ajuste_prioridade` saíram do grant de select de `authenticated`; quem atende lê pela visão `public.tarefas_internas` (`security_barrier`, filtro de MFA, papel e `pode_ver_tarefa`). Decisões: `notas_resolucao` é pública, porque é a solução que o solicitante recebe (RN-162); `urgencia` foi informada pelo próprio solicitante; `observacao_cancelamento` é o motivo que ele vê. A "nota de resolução marcada interna" da RN-586 não está modelada: a verificar com a analista. | `v011a` a `v011e` |
| REV-012 | corrigido | `alter default privileges for role postgres revoke execute on functions from public` sem `in schema`, mantidos os `revoke` explícitos; o teste cria função nova em `public` e em `privado` e confere que `anon` não executa. | `v012a`, `v012b` |
| REV-013 | corrigido | Atalho 3 em `tarefas_select`: o solicitante ativo lê o próprio INC, REQ ou RITM não sensível, então `insert ... returning` funciona sem a secret key. | `v013a` |
| REV-014 | corrigido | Coluna `instalacao.demo_dedicada` e função `privado.perfil_demo_isolado()`: em instalação mista, perfil do lote não alcança registro nem perfil real, qualquer que seja o papel (trava sensível, atalhos de `tarefas_select` e política restritiva `perfis_demo_isolado`); RN-665 reescrita. Com isso, o login da conta fictícia autorizado pela RN-657 e o aviso de `FEEDSM_PERMITE_DEMO` em produção deixam de expor dado real e ficam como estão. Premissa: o provisionamento grava `demo_dedicada` (a verificar no roteiro de instalação). | `v014a` a `v014d` |
| REV-015 | corrigido | RN-578: remetente sem autenticação vira o solicitante padrão da origem, com o endereço só como texto e o selo "remetente não verificado"; `integracao_localizar_solicitante(email, remetente_verificado)` devolve o padrão quando o remetente não é verificado. | `v015a`, `v015b` |
| REV-016 | corrigido | `tarefas_insert_integracao`: INC e REQ nascem sem pai; RITM só sob REQ criada pela mesma origem (`privado.integracao_criou(pai_id)`). | `v016a` a `v016e` |
| REV-017 | corrigido | O gatilho compara texto normalizado (sem HTML, entidades, espaços e caixa), inclui as notas do registro, do pai, das filhas e as versões anteriores, e baixa o mínimo para 12 caracteres. A tabela 11.2 deixou de tratá-lo como prova: a prova é o teste por canal (CTRL-004). Linhas sem `tarefa_id` continuam sem comparação, registrado em 11.2. | `v017a` a `v017e` |
| REV-018 | corrigido (validado: procede) | A RN-155 já prevê que categoria sensível torna o INC sensível, então um registro pode virar sensível depois de aberto. `auditoria_select` passou a consultar a sensibilidade atual por `privado.tarefa_sensivel(tarefa_id)`, além da coluna fotografada. | `v018a`, `v018b` |
| REV-019 | corrigido | Tarefa filha não ganha participante `solicitante`; check `ck_regras_tarefa_filha` recusa destinatário solicitante ou beneficiário para tipos de tarefa filha. | `v019a` a `v019c` |
| REV-020 | corrigido | `regras_notificacao.evento` aceita `nota_privada` só com destinatários internos e nunca por e-mail (`ck_regras_nota_privada`); 11.2 reescrita. | `v020a`, `v020b` |
| REV-021 | corrigido | Evento `vinculo` só `interna` (`ck_eventos_vinculo`); evento `anexo` de anexo interno forçado a `interna` pelo gatilho `trg_eventos_anexo`. | `v021a` a `v021c` |
| REV-022 | corrigido | Linha de auditoria de anexo interno sai `sensivel = true` (só o auditor lê); `vinculos_tarefas` grava `tarefa_id` a partir de `origem_id`. | `v022a` a `v022c` |
| REV-023 | corrigido | Políticas anônimas de `itens_catalogo_portais` e `artigos_portais` usam `privado.item_vitrine_anonima` e `privado.artigo_vitrine_anonima` (`security definer`, para não recursar na RLS). | `v023a` a `v023c` |
| REV-024 | corrigido | `mfa_satisfeito()` exigido em `storage_marca_update`, `storage_marca_delete` e na política de `realtime.messages`. | `v024a` a `v024d` |
| REV-025 | corrigido | Texto da RN-555 ajustado ao que o código faz: busca pelo prefixo e pelo hash no banco; a comparação em tempo constante fica para o segredo HMAC no servidor. | não se aplica (texto) |
| REV-026 | corrigido | Carrinho com item sensível ignora `p_titulo` e grava título padrão fixo na REQ. | `v026a`, `v026b` |
| REV-027 | aceito como risco (revisto na seção 8) | A justificativa desta linha estava errada: `public.saude()` lê `fila_envios`, `entregas_webhook` e `execucoes_job`, não é uma consulta constante, e a condição de reavaliação já estava cumprida (seção 7.2). Na segunda rodada a função passou a devolver a `anon` só `banco_ok`; ver seção 8. | não se aplica |

Fica para esta revisora reconfirmar cada correção (seção 5, item 4) e repetir T6, T10 e T11 contra o Supabase real.

## 7. Reconfirmação

Reconfirmação feita pela autora dos achados em 2026-12-05, sobre o estado do commit 739bde6. Cluster Postgres 16 próprio, criado só para esta rodada: stubs de `auth`, `storage` e `realtime`, `esquema-sql-inicial.sql` e os 21 blocos SQL de `politicas-rls.md` aplicados duas vezes sem erro. A bateria da arquiteta (`teste_novo.sql`) passou com 365 de 365. Depois dela rodei um roteiro meu de ataques com variações, sem reaproveitar os casos `v001` a `v026`: 75 verificações, 68 passaram e 7 falharam. Uma das falhas era erro do meu teste (R001c: Otto é membro do grupo atribuído ao INC reclassificado e lê o registro legitimamente pela RN-030). As outras seis são achados que continuam abertos: cinco do REV-014 e uma do REV-005. Os nomes R001a a R026b abaixo são as verificações desse roteiro.

Resultado: 24 confirmados, 1 parcial (REV-005), 1 reaberto (REV-014), REV-027 aceito como risco com ressalva no texto, e 1 achado novo (REV-028, BAIXO).

### 7.1 Veredito por achado

| Achado | Veredito | Ataques repetidos e variações | Resultado |
| --- | --- | --- | --- |
| REV-001 | confirmado | Administrador lê violação e relógio de INC sensível e de INC que virou sensível depois (R001a, R001b); varredura de `pg_policies` por `not exists`, `not (select`, `<> all` e `not in (` | Zero linhas. As negações que restam usam funções `security definer` (`tarefa_sensivel`, `envolvido_no_registro`) ou constante (`tipo_tarefa(...) <> all (array[...])`), nenhuma subconsulta sobre tabela com RLS |
| REV-002 | confirmado | Delegado que é o beneficiário decide no app (R002c) e pelo chat (R002f); regra de pessoa fixa igual à solicitante (R002b); beneficiário membro do grupo aprovador (R002a); usuário cria delegação para si (R002d); solicitante troca o beneficiário depois (R002e); sem substituto possível (R002g) | Todos recusados. Sem substituto, a submissão falha com 22023 e nada é aprovado sozinho. A aprovadora sem vínculo decide (R002h, controle) |
| REV-003 | confirmado | Agente fora do RH cria ITASK sob o INC sensível para o próprio grupo (R003a); agente da ITASK filha cria outra filha do pai para outro grupo (R003b) ou transfere a filha (R003c); RITM reclassificado com SCTASKs (R003d a R003f); SCTASK neta sob RITM sensível enviada com `sensivel = false` (R003g, R003g2); troca do grupo restrito do pai (R003h) | Recusados ou propagados. Observação sem risco: grupo acrescentado depois à lista sensível do pai não chega à filha (R003i); nega a mais, não vaza |
| REV-004 | confirmado | Ligação portal-item do item restrito (R004a), além de `v004` | Zero linhas |
| REV-005 | parcial | Categoria do portal restrito (R005a); artigo com visibilidade `portal` ligado só ao portal "rh-gestores" (R005b) | Portais, categorias, itens e carrinho respeitam o público. **Artigos não**: `artigos_select` (`politicas-rls.md:714-720`) libera `visibilidade = 'portal'` para todo logado, sem `alcanca_portal`. Mariana, fora do público, leu "KB0000004 Roteiro de advertência para gestores" com o corpo. Isso contraria `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md:145` ("usuários autenticados dos portais escolhidos que estão no público do portal"). Correção: `privado.artigo_visivel(id)` `security definer` que exija, para `portal`, um portal de `artigos_portais` com `alcanca_portal`; `artigos_portais_select_logado` com a mesma condição. Dono: arquiteta. Severidade do que resta: MÉDIO |
| REV-006 | confirmado | Origem com `notas_privadas:ler` lê notas de RITM, SCTASK e RITM sensível (R006a); origem grava nota em SCTASK do grupo alcançado (R006b); status de RITM alheio do grupo alcançado (R006c) | Só lê nota de INC; o resto foi recusado |
| REV-007 | confirmado | Origem de e-mail grava nota em SCTASK do grupo alcançado (R007a), em INC de grupo não alcançado (R007b) e nota privada (R007c) | Recusados |
| REV-008 | confirmado | Prova de outra origem (R008a); origem suspensa com prova certa (R008b); prova vazia (R008c); o próprio hash como prova (R008d); conexão de integração troca ou lê `hash_prova` e `hash_chave` (R008e, R008f) | Nada vale; sem grant em `origens_integracao`. Origem de chave com a prova certa vale (R008g, controle) |
| REV-009 | confirmado | Usuário Slack sem vínculo (R009a); usuário grava vínculo Slack pela API (R009b); delegação pelo chat (R002f) | Recusados. Aprovar pelo chat sem MFA segue decisão aceita |
| REV-010 | confirmado | Solicitante altera estado e grupo do próprio INC (R010a), abre INC por outro canal (R010b), em nome de outra pessoa (R010c), abre REQ direto (R010d), marca grave depois (R010e) | Recusados |
| REV-011 | confirmado | Solicitante lê `impacto` (R011a), relógio do próprio INC (R011b), evento público que cite prioridade (R011c); `tarefas_internas` para `ler_todos` e administrador em sensível (R011d, R011e), para `anon` (R011f), para agente `aal1` com MFA obrigatório (R011g) | Recusado ou vazio em todos. Opinião na seção 7.2 |
| REV-012 | confirmado | Procedure nova e função com argumento em `public` (R012a, R012b) | Nenhuma executável por `anon` |
| REV-013 | confirmado | Atalho 3 usado para ver SCTASK que tem o `solicitante_id` da solicitante (R013a) | Zero linhas: o atalho exclui tarefa filha |
| REV-014 | reaberto | Administrador do lote, com `aal2`, em instalação mista: auditoria, violações de SLA, papéis, membros de grupo, execuções de job, notas públicas, aprovações e anexos reais; sair do lote editando o próprio perfil (R014a a R014i) | Notas, aprovações, anexos e a edição do perfil estão fechados. **Abertos**: `auditoria_select` (`politicas-rls.md:654-661`) devolve 397 linhas de dado real, entre elas 20 linhas de `perfis` com nome e e-mail de todas as pessoas reais, títulos e descrições de registros e corpos de notas públicas; `violacoes_sla_select` (`:567-578`, ramo do administrador) devolve 5 violações reais com a justificativa; `papeis_select` (`:633`), `membros_grupo_select` (`:641`) e `execucoes_job_select` (`:666`) devolvem 13, 13 e 3 linhas reais. A RN-665 (`regras-gerais.md:457`) promete que o perfil do lote "não alcança registro nem perfil real em nenhuma consulta". Correção: política restritiva `... using (lote_demo_id is not null or not (select privado.perfil_demo_isolado()))` em `auditoria` e `violacoes_sla`, que têm a coluna, e `not (select privado.perfil_demo_isolado())` nas políticas de papéis, membros e execuções; incluir no teste `v014` uma linha por tabela que o administrador lê. Dono: arquiteta. Severidade do que resta: MÉDIO |
| REV-015 | confirmado | Texto da RN-578 (`07-integracoes/entrada-api-webhooks-email.md:1076`) e `v015a`, `v015b` | Remetente não verificado vira o solicitante padrão; o texto proíbe confirmação ao `From`, nota em registro existente e aprovação |
| REV-016 | confirmado | Origem de incidentes cria ITASK sob INC alcançado (R016a); origem de pedidos cria SCTASK sob o próprio RITM (R016b); além de `v016` | Recusados |
| REV-017 | confirmado | Nota curta, versão anterior, nota de filha no pai, HTML (bateria); nota da SCTASK irmã em mensagem do RITM pai | Recusados. Restos fora do que a correção prometeu viram o REV-028 |
| REV-018 | confirmado | INC reclassificado: auditoria de `incidentes` com a nota de resolução, de `anexos` com o nome do arquivo e de `aprovacoes` com o comentário (R018a a R018c) | Administrador lê zero; todas essas linhas têm `tarefa_id` |
| REV-019 | confirmado | SCTASKs criadas por `submeter_carrinho` e participação da solicitante (R013a, `v019`) | Sem participante solicitante em tarefa filha |
| REV-020 | confirmado | Regra de nota privada por e-mail ao grupo, ao observador e ao aprovador (R020a a R020c) | Recusadas pelo check |
| REV-021 | confirmado | Bateria (`v021`) | Observação sem achado: anexo público que o servidor passe a interno depois mantém o evento público "Anexo incluído" (R021a). Não há regra que preveja essa troca; se for criada, o gatilho deve rebaixar o evento |
| REV-022 | confirmado | Bateria (`v022`) | Mesma observação: a linha de auditoria da inclusão do anexo que depois virou interno continua legível ao administrador (R022a), pelo mesmo motivo do REV-018 |
| REV-023 | confirmado | `anon` lê a ligação do item sensível ao portal público (R023a) | Zero linhas |
| REV-024 | confirmado | Agente `aal1` com MFA obrigatório baixa anexo interno do bucket `anexos` (R024a) e assina `interno:7` (R024b) | Recusado; em `aal2` baixa (R024c, controle). O bucket `anexos` fica protegido porque a subconsulta sobre `public.anexos` passa pela política restritiva de MFA |
| REV-025 | confirmado | Texto da RN-555 (`07-integracoes/entrada-api-webhooks-email.md:94`) | Descreve o que o código faz |
| REV-026 | confirmado | Carrinho com um item sensível e um comum, com título livre (R026a); eventos da REQ lidos pelo administrador (R026b) | Título padrão "Pedido com 2 itens"; o único evento da REQ é "Pedido REQ0000012 enviado" |
| REV-027 | aceito como risco, com ressalva | Leitura de `esquema-sql-inicial.sql:4102-4120` | Opinião na seção 7.2 |

### 7.2 Opiniões pedidas

**REV-027 (risco aceito).** Concordo em aceitar: a função devolve três booleanos, nenhum dado pessoal ou de negócio, e o custo é baixo. A justificativa registrada, porém, está errada em dois pontos. A função não é "uma consulta constante": lê `fila_envios`, `entregas_webhook` e `execucoes_job` (`esquema-sql-inicial.sql:4108-4117`). E a condição de reavaliação ("se a função passar a consultar tabelas") já está cumprida. Na prática, `anon` sabe quando o despachante de e-mail e webhook está parado e quando o job de SLA atrasou, o que ajuda alguém a escolher a hora de um ataque. Peço que a arquiteta corrija o texto da seção 6 e escolha entre manter o aceite assim descrito ou devolver a `anon` só `banco_ok`, deixando `fila_ok` e `sla_ok` para a rota `/api/saude` com o segredo do monitor. Fica BAIXO.

**REV-011 (a verificar: nota de resolução interna da RN-586).** A correção do grant está certa e testada. A decisão de tornar `notas_resolucao` pública é coerente com a RN-162, mas deixa a RN-586 (`07-integracoes/saida-chat-email-whatsapp-sms.md:65`) prometendo excluir do e-mail uma "nota de resolução marcada interna" que o esquema não tem. Recomendo à analista e à documentadora tirar esse trecho da RN-586 e deixar escrito que a resolução é sempre pública e que conteúdo interno vai em nota privada. Criar a coluna só faz sentido se houver um caso de uso real. Enquanto o texto não muda, o QA não tem como testar a promessa. Sem risco de vazamento hoje.

**REV-014 (a verificar: `demo_dedicada` no provisionamento).** O padrão `false` (`05-dados/modelo-de-dados.md:1162`) falha fechado: uma instalação mal provisionada isola o lote demais, nunca de menos. Por isso a premissa não me preocupa. O que reabre o achado são as cinco políticas da seção 7.1 que não consultam `perfil_demo_isolado()`. Para o roteiro de instalação, peço uma verificação: a instalação dedicada liga `demo_dedicada = true`, e a carga com `FEEDSM_PERMITE_DEMO=true` numa instalação com `demo_dedicada = false` registra o evento `ACAO` com aviso.

### 7.3 Achado novo

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção recomendada | Dono |
| --- | --- | --- | --- | --- | --- | --- |
| REV-028 | BAIXO | `esquema-sql-inicial.sql:2940-2977` | Depois da correção do REV-017, o gatilho `recusar_nota_privada_na_saida` ainda aceita na fila: (a) a nota sem acentos ("trocar amanha" para "trocar amanhã"); (b) a nota com um caractere invisível (U+200B) no meio; (c) a nota de um registro em mensagem de outro registro sem parentesco; (d) a nota da SCTASK irmã em mensagem de uma SCTASK, que sai para o canal de outro grupo (RN-115). A seção 11.2 já não trata o gatilho como prova, por isso é BAIXO. | Roteiro de reconfirmação: R017a, R017b, R017c e R017d aceitos na fila; a nota da SCTASK irmã na mensagem do RITM pai foi recusada | Normalizar também com `unaccent` e retirar caracteres de formato (categoria Cf); para mensagem de SCTASK, comparar também as notas das irmãs; manter o teste por canal (CTRL-004) como prova | arquiteta |

### 7.4 Ambiente e limpeza

Roteiros em `/tmp/claude-0/s/751711410271/scratchpad/rev2/ataques.sql` e `/tmp/claude-0/s/751711410271/scratchpad/rev2/ataques2.sql` (rodam depois da bateria, no mesmo banco). Nada foi testado contra um Supabase real; continua pendente repetir T6, T10 e T11 lá, além da auditoria completa. Cluster parado e pasta de dados apagada ao fim desta rodada.

## 8. Correções da segunda rodada

Rodada de 2026-12-05 sobre o estado do commit a122e00, para o que a seção 7 deixou aberto. Mesmo método: cada ataque da reconfirmação virou teste de regressão no bloco 17 da bateria (`w` mais o número do achado), com gêmeos. Resultado num Postgres 16 local, esquema e os 22 blocos SQL de `politicas-rls.md` aplicados duas vezes sem erro: 390 verificações, 390 passaram, 0 falharam (365 anteriores e 25 novas; `politicas-rls.md`, seção 11.3). Os 25 testes novos rodaram também contra o esquema e as políticas de antes desta rodada: os 17 ataques passam lá e os 8 gêmeos continuam verdes. Uma verificação antiga mudou de propósito: `a9` deixou de esperar o estado do SLA para `anon`.

| Achado | Situação | O que mudou | Testes |
| --- | --- | --- | --- |
| REV-005 (parcial) | corrigido | `artigos_select`: artigo publicado com visibilidade `portal` ou `publico` só para quem alcança um portal ligado a ele, pela nova `privado.artigo_alcanca_portal(id)` (`security definer`), como manda a regra de visibilidade de artigos (`03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`). Atendente segue lendo todo artigo publicado. `artigos_portais` saiu da política genérica de logado e ganhou `artigos_portais_select` com `alcanca_portal`. | `w005a` a `w005d` |
| REV-014 (reaberto) | corrigido | Em vez de corrigir só as cinco políticas apontadas, toda tabela com leitura para `authenticated` ganhou a restritiva `<tabela>_demo_isolado`, escolhida pela forma da tabela: coluna `lote_demo_id`, registro dono (`tarefa_id`, `id` das extensões, pontas do vínculo), pessoa, grupo ou operação (`execucoes_job`, nunca). Novas funções `privado.tarefa_do_lote`, `perfil_do_lote` e `grupo_do_lote`. Ficam de fora, listadas em `politicas-rls.md` 5.15, só a configuração compartilhada sem registro nem pessoa e as tabelas que herdam por subconsulta sob RLS. O teste de catálogo `w014k` falha se surgir tabela com leitura sem o filtro e fora da lista; `w014l` prova que ele acusa uma tabela nova. | `w014a` a `w014l` |
| REV-027 | corrigido | Escolhida a opção recomendada: `public.saude()` devolve a `anon` e a quem não é administrador ou auditor com MFA só `banco_ok`; `fila_ok` e `sla_ok` voltam nulos. A rota `/api/saude` responde `ok` ou `falha`, sem `degradado`; o atraso de fila e de SLA fica no painel técnico (SD-084) e no batimento e vigia mútuo (SD-086). Textos alinhados: SD-087 em `10-system-design/observabilidade-e-operacao.md`, RNF-087 e o runbook de jobs parados. A justificativa errada da seção 6 foi corrigida na própria linha. | `w027a` a `w027c`, `a9` |
| REV-011 (a verificar) | corrigido (texto) | Retirada da RN-586 a "nota de resolução marcada interna"; o texto diz agora que a nota de resolução é sempre pública (RN-162) e que conteúdo interno vai em nota privada. Nenhuma coluna nova. | não se aplica (texto) |
| REV-028 | corrigido em parte; o resto aceito como limite documentado | A normalização tira também acentos (por `translate`, sem depender da extensão `unaccent`) e os caracteres de formato invisíveis (U+00AD, U+200B a U+200F, U+202A a U+202E, U+2060 a U+2064, U+FEFF). A comparação cobre a árvore inteira do registro (raiz, filhas e netas, o que inclui as SCTASK irmãs e as de outro RITM do mesmo pedido) e os registros vinculados a ela. Não compara nota de registro sem parentesco nem vínculo (caso R017c sem vínculo): isso pediria varrer todas as notas privadas da instalação a cada mensagem, desproporcional para uma defesa em profundidade. A prova de isolamento continua sendo o teste por canal (CTRL-004); limite registrado em `politicas-rls.md` 11.2. | `w028a` a `w028f` |

Contagem desta rodada: 5 itens tratados; 4 corrigidos e 1 corrigido em parte, com o resto aceito como limite documentado (REV-028, caso sem parentesco). Pendências que seguem: repetir T6, T10 e T11 e a auditoria completa contra um Supabase real; reconfirmar esta rodada (cabe à revisora).


## 9. Reconfirmação da segunda rodada

Reconfirmação feita pela autora dos achados em 2026-12-05, sobre o commit 17b332d. Usei um cluster Postgres 16 novo, só desta rodada, com stubs, `esquema-sql-inicial.sql` e os 22 blocos de `politicas-rls.md` aplicados duas vezes sem erro. A bateria da arquiteta passou com 390 de 390.

Repeti em banco limpo, depois da bateria, os dois roteiros da seção 7. Restaram só falhas de teste meu: R001c (já explicada na seção 7) e R003g, que inseria fora de transação e esbarrava no gatilho adiado de extensão. A versão corrigida em `ataques2.sql` passa. Os casos do REV-014 que tinham falhado (R014a a R014f) agora passam.

Depois rodei um roteiro novo, `ataques3.sql` (casos S), com o que a coordenação pediu: exceções da seção 5.15, caminhos laterais do perfil do lote (função `security definer`, visão, Realtime e Storage) e quebras do REV-028 dentro da árvore coberta.

Resultado: 2 confirmados (REV-011, REV-027), 1 confirmado com observação (REV-005), 2 parciais (REV-014, REV-028) e 1 achado novo (REV-029, MÉDIO). Aceito o limite documentado do REV-028 para nota sem parentesco, trecho e paráfrase. Não aceito o fechamento do REV-028 enquanto as três quebras baratas da tabela 9.1 continuarem passando.

### 9.1 Veredito por item

| Achado | Veredito | Ataques e variações | Resultado |
| --- | --- | --- | --- |
| REV-005 | confirmado, com observação | Artigo `portal` e artigo `publico` ligados só ao portal restrito (S005a, S005b); artigo ligado também ao portal aberto (S005c); artigo sem portal (S005d); ligação artigo-portal restrito (S005e); membro do público (S005f) | Fora do público: zero linhas, inclusive a ligação. Artigo no portal aberto é lido (controle) e o membro do público lê os dois. Observação, sem achado: se o administrador marcar o portal restrito também como `publico = true`, `anon` passa a ver o portal e o artigo público dele (S005g, S005h), porque as políticas anônimas não leem `publico_portal`. Sugiro um check ou gatilho que recuse `publico = true` em portal com linhas em `publico_portal`, ou que a RN-530 diga qual dos dois vale |
| REV-011 | confirmado | Texto da RN-586 (`07-integracoes/saida-chat-email-whatsapp-sms.md:65`) e o roteiro R011 da seção 7 | A "nota de resolução marcada interna" saiu; o texto diz que a resolução é sempre pública. Grant e visão seguem fechados (R011a a R011g passaram de novo) |
| REV-014 | parcial | Todas as tabelas legíveis (R014a a R014i); `cabecalho_requisicao` e `resumo_tarefas_irmas` de registro real (S014b, S014c); `tarefas_internas` (S014d); `meu_feed` (S014e); Realtime `tarefa:7` e `interno:7` (S014f, S014g); Storage `anexos` (S014h); vínculo e alteração de registro real (S014l, S014m); tabelas de exceção da seção 5.15 | Tabelas, visão, feed, Realtime, Storage `anexos` e as duas funções de registro estão fechados para o perfil do lote; o catálogo `w014k` cobre tabela nova. **Aberto (MÉDIO)**: `public.resumo_registros_sensiveis()` (`politicas-rls.md:858-871`), `security definer`, confere só `tem_papel('administrador')` e MFA. O administrador do lote, com `aal2`, recebeu número, tipo, estado e grupo dos 11 registros sensíveis reais (ex.: "INC10000009 incidente novo RH Confidencial"). **Aberto (BAIXO)**: a lista de exceções inclui `servicos`, que não é "sem pessoa": tem `dono_id`, e o perfil do lote leu "ERP Financeiro" com o UUID real da dona. As demais exceções são configuração ou leem por subconsulta filtrada: `versoes_formulario` devolveu zero linhas reais e `itens_carrinho` só existe pelo carrinho da própria pessoa. Correção: a mesma do REV-029 (papel elevado não vale para perfil do lote em instalação mista), que fecha a função sem mexer nela; e `servicos` na forma "Da pessoa" pela coluna `dono_id`, ou com `dono_id` fora do grant de leitura do perfil do lote |
| REV-027 | confirmado | `anon` sem claims (S027a), agente (S027b), administrador `aal1` com MFA obrigatório (S027c), administrador `aal2` (S027d) | Só `banco_ok` para os três primeiros; o detalhe só com MFA. O texto da seção 6 foi corrigido |
| REV-028 | parcial | Na árvore coberta (INC 10 e INC 7, com vínculo): trecho de nota longa, entidade nomeada e numérica, marcação markdown, espaço não separável, maiúsculas acentuadas, homóglifo cirílico, cópia literal; em `entregas_webhook`, nota com aspas e com quebra de linha | Recusadas: cópia literal, maiúsculas acentuadas, nota sem acento, U+200B, irmã, outro RITM do pedido e vínculo. **Passaram**: (1) em `entregas_webhook`, nota com aspas (`"Rt-0099xx"`) ou com quebra de linha, porque o gatilho compara `carga::text` e o JSON escreve `\"` e `\n`. Esse é o canal que sai para sistema externo; (2) entidade HTML fora das seis decodificadas: `amanh&atilde;` e `amanh&#227;` aparecem iguais no e-mail HTML; (3) espaço não separável U+00A0, que `\s` não pega no Postgres com `C.UTF-8`; (4) trecho de nota longa, markdown no meio e homóglifo. Aceito o limite documentado em `politicas-rls.md` 11.2 para nota sem parentesco nem vínculo, trecho e paráfrase, e ponho o item (4) nessa classe. **Não aceito** (1), (2) e (3): são baratos de corrigir e não estão no limite registrado. Correção: em `entregas_webhook`, comparar os valores de texto da carga (`jsonb_path_query(carga, 'strict $.**')` com `#>> '{}'`) em vez de `carga::text`; decodificar entidades numéricas e nomeadas (ou recusar `&` seguido de nome ou `#` no corpo vindo de nota); trocar U+00A0, U+2007 e U+202F por espaço antes do `\s+`. A seção 11.2 deve citar markdown e homóglifo como paráfrase. Dono: arquiteta. Severidade do que resta: BAIXO |

### 9.2 Achado novo

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção recomendada | Dono |
| --- | --- | --- | --- | --- | --- | --- |
| REV-029 | MÉDIO | `politicas-rls.md:1446-1467` (`storage_marca_insert`, `_update`, `_delete`); `politicas-rls.md:858-871`; `05-dados/politicas-rls.md` 5.15, último parágrafo | O isolamento do lote é só de leitura. A seção 5.15 diz que a escrita do perfil do lote em dado real "já é barrada pelas permissivas, que dependem de `pode_ver_tarefa` e das funções de papel". Isso vale para registro, mas não para o que depende só de papel: o administrador do lote continua administrador da instalação real. Com `aal2`, ele apagou o logotipo real em `marca/instalacao/logo-real.png`. A mesma porta vale para a troca da marca e dos portais e para toda função de administração do servidor que confere `tem_papel('administrador')`, como prevê a própria seção 4 ("as telas de administração listam o que precisam por funções `security definer` que conferem `privado.tem_papel('administrador')`"). Pela RN-657 a conta do lote tem senha conhecida da apresentação. | Roteiro `ataques3.sql`, S014o: `delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-real.png'` devolveu 1 linha para o perfil `admin.demo` | Em instalação mista, papel acima de `solicitante` não vale para perfil do lote: `privado.papeis_atuais()` e `privado.tem_papel()` devolvem só papéis "do lote" (ou nenhum) quando `perfil_demo_isolado()`, o que fecha também a função do REV-014; ou recusar por gatilho em `papeis_usuario` papel elevado para perfil com `lote_demo_id` quando `demo_dedicada = false`, como a primeira recomendação do REV-014. Teste de regressão: o administrador do lote não grava em `storage.objects` do bucket `marca`, não chama função de administração e não lê `resumo_registros_sensiveis`. | arquiteta, analista |

### 9.3 Ambiente e limpeza

Roteiros em `/tmp/claude-0/s/751711410271/scratchpad/rev2/` (`ataques.sql`, `ataques2.sql`, `ataques3.sql`, `tudo.sh`), rodados depois da bateria no mesmo banco. Ficam pendentes T6, T10 e T11 e a auditoria completa contra um Supabase real; o Storage e o Realtime aqui são stubs. Cluster parado e pasta de dados apagada ao fim desta rodada.

## 10. Correções da terceira rodada

Rodada de 2026-12-05 sobre o commit 85e5b61, para o que a seção 9 deixou aberto, com as decisões da orquestração. Cada ataque de `ataques3.sql` virou teste de regressão no bloco 18 da bateria (`x` mais o número do achado), com gêmeos e controles. Resultado num Postgres 16 local, esquema e os 23 blocos SQL de `politicas-rls.md` aplicados duas vezes sem erro: 435 verificações, 435 passaram, 0 falharam (390 anteriores e 45 novas; `politicas-rls.md`, seção 11.3). Contra o esquema e as políticas de antes desta rodada, os 26 ataques passam e os outros 19 continuam verdes: gêmeos, controles e caminhos de escrita em registro real que a leitura isolada da segunda rodada e os grants já fechavam (nota, nota privada, vínculo, anexo e objeto de `anexos` em registro real; update e delete de nota, anexo, vínculo e aprovação não têm grant). Ficam como regressão. O teste antigo `w014k` também falha no esquema anterior, porque `servicos` saiu da sua lista de exceções.

| Achado | Situação | O que mudou | Testes |
| --- | --- | --- | --- |
| REV-029 (MÉDIO) | corrigido | Regra nova RN-666, citada na RN-665. Em três camadas. **Papel:** `privado.papeis_atuais()` descarta `administrador` e `auditor` do perfil do lote em instalação mista (e por isso `tem_papel`); fecha marca e portais no Storage, `resumo_registros_sensiveis()`, o detalhe de `saude()` e toda tela de administração. Agente, coordenador e gestor de mudanças continuam. **Linha:** as restritivas da seção 5.15 passaram de leitura a `for all`, com a mesma condição em `using` e `with check`; `tarefas` exige também grupo, solicitante e responsável do lote; `participantes_tarefa` e `membros_grupo` exigem registro, pessoa e grupo do lote. O gatilho `privado.carimbar_lote_demo()` preenche `lote_demo_id` do que o perfil do lote grava, antes da checagem. O Storage ganhou restritivas de insert, update e delete (seção 10.3): nada na `marca`, e em `anexos` só no caminho de registro do lote. **Funções que leem sem RLS:** checagem explícita em `submeter_carrinho` (portal, item e beneficiário do lote), `decidir_aprovacao` e `decidir_aprovacao_pelo_chat` (APR de registro do lote); `privado.calcular_estado_requisicao` deixou de ser executável por `authenticated`. Na instalação dedicada, tudo vale por inteiro. Os testes conferem, como dono, que nenhum dado real mudou e que tudo o que o perfil do lote gravou está no lote. Dois testes de catálogo: escrita para `authenticated` sempre com a restritiva do lote (exceto `itens_carrinho`, que herda de `carrinhos`, e `perfis`, só o próprio), e Storage com as três restritivas. O gancho de token aplica o mesmo filtro ao claim `app_metadata.papeis`; a autorização no servidor já consulta `privado.tem_papel`. `solicitacoes_titular` ficou fechada para o perfil do lote. | `x029a` a `x029z`, `x029aa` a `x029ac` |
| REV-014 (`servicos`) | corrigido | `servicos` saiu das exceções: forma "pessoa opcional", que mostra ao perfil do lote serviço sem dono ou com dono do lote. As exceções ficaram em duas listas: configuração sem pessoa e as que herdam por subconsulta (`itens_carrinho`, `versoes_formulario`). O teste de catálogo `x014p` acusa coluna de pessoa (`uuid` ou FK para `perfis`) em qualquer tabela com leitura para `authenticated` sem a restritiva do lote, fora das que herdam; `w014k` deixou de aceitar `servicos`. A parte do REV-014 em `resumo_registros_sensiveis()` fecha pelo REV-029 (`x029b`). | `x014m` a `x014p`, `w014k` |
| REV-028 (desvios baratos) | corrigido | No webhook, o gatilho compara também os valores de texto da carga (`jsonb_path_query(carga, 'strict $.**')` com `#>> '{}'`), além de `carga::text`. A normalização decodifica entidades nomeadas comuns (letras acentuadas, espaços, aspas, travessões, reticências, ordinais) e numéricas decimais e hexadecimais, com limite de dígitos e de faixa: código fora de 1 a U+10FFFF, ou meio par substituto, vira espaço e nunca derruba a mensagem. U+00A0, U+1680, U+2000 a U+200A, U+2028, U+2029, U+202F, U+205F e U+3000 viram espaço. O limite documentado continua aceito: nota sem parentesco nem vínculo, trecho, paráfrase, markdown no meio e homóglifo; `politicas-rls.md` 11.2 cita os dois últimos como paráfrase. | `x028a` a `x028i` |
| REV-005 (observação) | corrigido | Decisão de produto: portal com público restrito nunca é público. Gatilho `privado.recusar_portal_publico_restrito` nos dois lados (marcar `publico` em portal com `publico_portal` e incluir `publico_portal` em portal público), em qualquer ordem; frase na RN-530 (`06-acessos-e-administracao/grupos-e-times.md`). | `x005e` a `x005g` |

Pendências que seguem: repetir T6, T10 e T11 e a auditoria completa contra um Supabase real (Storage e Realtime aqui são stubs); conferir no Supabase real que nenhum gancho de autenticação usa o papel do JWT para autorizar no servidor (a seção 5.15 diz que a autorização usa sempre a função do banco); reconfirmar esta rodada (cabe à revisora).

## 11. Reconfirmação da terceira rodada

Reconfirmação feita pela autora dos achados em 2026-12-05, sobre o commit 26cb1ed. Montei um cluster Postgres 16 novo, só desta rodada: stubs, `esquema-sql-inicial.sql` e os 23 blocos de `politicas-rls.md` aplicados duas vezes sem erro. A bateria da arquiteta passou com 435 de 435.

Repeti em banco limpo, depois da bateria, os três roteiros anteriores. As únicas falhas foram de teste meu:
- R001c e R003g, já explicadas nas seções 7 e 9;
- R014e, R014g e S014e: contavam todas as linhas e não só as reais, e agora o perfil do lote tem nota, APR e feed do próprio lote, criados pelo bloco 18 da bateria. Conferi como dono que todas essas linhas são de registro do lote.

Depois rodei um roteiro novo, `ataques4.sql` (casos T), com o que a coordenação pediu:
- escrita do perfil do lote por função `security definer`;
- papel no JWT contra papel no banco;
- anexo com caminho forjado;
- decodificador de entidades com carga legítima e com desvios.

Resultado: REV-029, REV-014 (`servicos`), REV-028 (os três desvios da seção 9) e a observação do RN-530 estão **confirmados**. Ficam três itens BAIXO, nenhum ALTO ou MÉDIO aberto: um resto do REV-028 e dois achados novos (REV-030 e REV-031).

### 11.1 Veredito por item

| Item | Veredito | Ataques e variações | Resultado |
| --- | --- | --- | --- |
| REV-029 | confirmado | Agente do lote posto por engano num grupo real: lê, abre e assume INC real (T029a a T029c). Chat com vínculo Slack do lote: assumir INC real e aprovar APR real (T029d, T029e). APR de registro real com o admin do lote como aprovador, no app (T029f, T029g). `submeter_carrinho` em portal real e com beneficiário real no portal do lote (T029h, T029i). Objeto na `marca` (T029j), anexo do lote com caminho de registro real (T029k), objeto direto na pasta de registro real e com zeros à esquerda no id (T029n, T029o) | Tudo recusado. Como dono: nenhum registro real aberto ou assumido pelo lote, nenhuma APR real decidida, nenhum objeto do lote na `marca` (T029p: 0, 0, 0). `resumo_registros_sensiveis()` devolve zero ao admin do lote, e o detalhe de `saude()` sumiu para ele. As funções `security definer` executáveis por `authenticated` são seis (`cabecalho_requisicao`, `resumo_tarefas_irmas`, `resumo_registros_sensiveis`, `submeter_carrinho`, `decidir_aprovacao`, `saude`), mais as duas de chat para `feedsm_integracao`; todas foram atacadas e nenhuma escreve ou lê dado real pelo perfil do lote |
| REV-029, JWT x banco | confirmado | Solicitante com claim `app_metadata.papeis = [administrador, auditor]` e `user_role` forjado (T029q). Admin do lote com claim de administrador e `role = service_role` no JWT (T029r). Saída do gancho de token para o admin do lote (T029s). Instalação trocada para dedicada e de volta para mista (T029t, T029u) | Nenhuma política lê o papel do JWT (`pg_policies` sem `auth.jwt()`), e `tem_papel` lê só `papeis_usuario`. O gancho não põe `administrador` no claim do lote. Ao voltar para mista, o papel cai na hora, sem esperar o token expirar. Fica para o Supabase real (seção 10, pendência já registrada) conferir que o proxy e o servidor nunca autorizam pelo claim |
| REV-014 (`servicos`) | confirmado | Serviço com dona real e serviço sem dono, lidos pelo admin do lote | Só o serviço sem dono aparece ("Rede corporativa"); "ERP Financeiro", da dona real, some. `x014p` cobre coluna de pessoa em tabela nova |
| REV-028 | confirmado, com resto BAIXO | Os desvios da seção 9 refeitos (S028): aspas e quebra de linha no JSON do webhook, `&atilde;`, `&#227;`, U+00A0. Variações novas (T028): decimal com zeros à esquerda (`&#00000111;`, oito dígitos), hexadecimal com zeros (`&#x000006F;`, sete dígitos), referência numérica sem ponto e vírgula (`&#111re`). Cargas legítimas que poderiam quebrar o decodificador: `&#0;`, `&#99999999;`, `&#x110000;`, `&#xD800;`, `&#;`, `&#x;`, `&amp;#65;`, URL com `&#frag`, emoji e CJK. Desempenho com 6 mil entidades distintas | Os desvios da seção 9 agora são recusados. Nenhuma carga legítima caiu: todas entraram na fila, sem erro. A mensagem de 6 mil entidades levou 157 ms, e o check de 50 mil caracteres do corpo limita o pior caso. **Resto**: as três variações novas passam. O navegador decodifica as três, então um e-mail HTML com elas mostra a nota. O motivo é o limite `{1,7}` e `{1,6}` de dígitos e o `;` obrigatório. Correção: aceitar zeros à esquerda antes do limite (`&#0*([0-9]{1,7})`, `&#[xX]0*([0-9A-Fa-f]{1,6})`) e o `;` opcional, como faz o HTML5. `&ATILDE;` passa, mas não é entidade válida e o navegador mostra o texto literal, sem vazamento. BAIXO, dono arquiteta. O limite documentado em 11.2 continua aceito |
| RN-530 (observação do REV-005) | confirmado | Marcar `publico` em portal com público restrito (S005g, S005h); incluir `publico_portal` em portal público | Recusado nos dois sentidos pelo gatilho `recusar_portal_publico_restrito` |

### 11.2 Achados novos

| ID | Sev. | Arquivo e linha | Descrição | Prova | Correção recomendada | Dono |
| --- | --- | --- | --- | --- | --- | --- |
| REV-030 | BAIXO | `esquema-sql-inicial.sql:1711` (`anexos.caminho`); `politicas-rls.md:462-470` (`anexos_insert`) e 10.3 | `caminho` só exige `like 'tarefas/<tarefa_id>/%'`. Um segmento `..` passa: o perfil do lote gravou a linha e o objeto `tarefas/55/../7/travessia.png`, e a solicitante real fez o mesmo a partir do próprio INC 54, apontando para a pasta do INC 7. Aqui não houve leitura nem escrita de dado alheio: o Storage local é stub e a chave fica literal. Mas o id da pasta deixa de identificar o registro, e um cliente, CDN ou ferramenta de backup que normalize o caminho pode tratar o objeto como do INC 7. | `ataques4.sql`, retestes de T029l e T029m: as quatro inserções devolveram 1 linha | Check em `anexos.caminho`: `caminho ~ '^tarefas/[0-9]{1,18}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'` (sem `..`, sem barra extra); a mesma expressão nas restritivas de Storage da seção 10.3. No Supabase real, conferir como a API do Storage trata `..` na chave (com T6) | arquiteta |
| REV-031 | BAIXO | `esquema-sql-inicial.sql` (`recusar_nota_privada_na_saida`); `07-integracoes/saida-chat-email-whatsapp-sms.md:53` | Falso positivo que derruba mensagem legítima. Um agente gravou como nota privada do INC 10 a assinatura padrão ("Atenciosamente, Equipe de TI da Metalúrgica"). A partir daí, o aviso legítimo de resolução daquele INC, e de toda a árvore e dos vínculos, foi recusado com 42501. Nenhum documento diz o que o despachante faz com essa recusa. Se a linha da fila nasce na mesma transação da ação (outbox), resolver o chamado pode falhar inteiro; se nasce depois, o aviso some sem alerta. O defeito não vaza nada: é de disponibilidade e de diagnóstico. | `ataques4.sql`: "T028 falso positivo", insert recusado com "conteúdo de saída contém nota privada do registro 10" | Registrar em `saida-chat-email-whatsapp-sms.md` e no serializador (CTRL-003): a recusa nunca desfaz a ação do agente; a linha vai para um estado `bloqueada_nota_privada`, com alerta de segurança ao coordenador e evento interno no registro, sem novas tentativas. Opcional: ignorar na comparação as notas iguais a trechos de modelo de mensagem (`modelos_mensagem`) | integrações, arquiteta |

### 11.3 Portão G2

**A revisão pode ser considerada encerrada para o portão G2.** Dos 31 achados:
- os três ALTO (REV-001 a REV-003) e todos os MÉDIO estão corrigidos e reconfirmados por ataque repetido com variações, inclusive os reabertos REV-005, REV-014 e REV-029;
- REV-027 está corrigido;
- ficam abertos só três itens BAIXO: o resto do REV-028, o REV-030 e o REV-031. Nenhum deles expõe nota privada, registro sensível ou dado real por caminho que o produto use hoje. Podem seguir como pendência rastreada para a Fase 4, com dono, sem bloquear o portão.

O encerramento vale para o G2 e não substitui o que o N3 exige antes do primeiro release, que continua obrigatório:
- repetir T6, T10 e T11 contra um Supabase real (PostgREST, pooler em modo transação, Storage, Realtime e gancho de token reais), incluindo o tratamento de `..` na chave do Storage (REV-030) e a confirmação de que nenhum ponto do servidor autoriza pelo claim do JWT;
- rodar a skill `security-audit` em auditoria completa e o SkillSpector;
- transformar os roteiros desta revisão (`/tmp/claude-0/s/751711410271/scratchpad/rev2/ataques.sql`, `ataques2.sql`, `ataques3.sql` e `ataques4.sql`) em casos versionados do QA, já que a pasta de trabalho é temporária.

Até lá, o estado deste relatório segue **parcial** para o papel de segurança em N3.

### 11.4 Ambiente e limpeza

Cluster próprio desta rodada, parado e com a pasta de dados apagada ao fim. Nenhum outro arquivo do repositório foi alterado por esta revisora. Os arquivos de `11-design` que aparecem modificados no `git status` não são desta revisão.

## 12. Correções da quarta rodada

Rodada de 2026-12-05 sobre o commit 26cb1ed, para os três BAIXO que a seção 11 deixou abertos e para o pedido de versionar os testes, com as decisões da orquestração. Resultado pelo script novo `qa/banco/rodar.sh` (Postgres 16 temporário, esquema e os 23 blocos de `politicas-rls.md` aplicados duas vezes sem erro): **bateria 464 de 464 e ataques da revisora 141 de 141, 605 de 605, código de saída 0**. Contra o esquema e as políticas do commit 26cb1ed, o mesmo script devolve 1, com 547 de 605: na bateria falham as 18 verificações antigas que agora exigem bloqueio no lugar de erro e 21 das 29 novas (as 8 que passam lá são gêmeos, controles e casos que o esquema antigo já recusava, como barra inicial e upload sem linha pendente); nos ataques falham as 19 sondas de saída, que lá saem com erro.

| Achado | Situação | O que mudou | Testes |
| --- | --- | --- | --- |
| REV-030 (BAIXO) | corrigido | Check em `anexos.caminho`: `^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$`, mais `ck_anexos_caminho_tarefa` (o segundo segmento é o `tarefa_id` da linha). Recusa `..`, barra dupla, barra inicial, subpasta, pasta de outro registro e id com zero à esquerda. A mesma expressão em `anexos_insert`, `anexos_insert_integracao`, `storage_anexos_insert` e nas três restritivas do lote da seção 10.3 (que passaram a avaliar `tarefa_do_lote` só depois do padrão, por `case`); na `marca`, `^(instalacao\|portais/<id>)/<nome>$` no insert e no update. O tratamento de `..`, `//` e `/` inicial pela API do Storage real ficou marcado **a verificar com T6** em `politicas-rls.md`, seção 10.2 | `y030a` a `y030m` (13) |
| REV-028 (resto) | corrigido | O decodificador numérico de `privado.normalizar_texto_saida` aceita zeros à esquerda em decimal e hexadecimal (os zeros são descartados antes de medir o tamanho) e referência sem o ponto e vírgula final, como o HTML. Referência fora do Unicode, substituta ou só de zeros vira espaço, sem erro. As entidades de letra acentuada passaram a ser decodificadas sem caixa (`&ATILDE;`, caso da revisora em T028). Os caracteres invisíveis das expressões regulares estão escritos como `\uXXXX` | `y028a` a `y028f` (6), inclusive uma chamada direta ao decodificador; T028 nos ataques |
| REV-031 (BAIXO) | corrigido | Decisão da orquestração: o gatilho não recusa mais. A linha fica em `fila_envios` ou `entregas_webhook` com `estado = 'bloqueada_nota_privada'` e `motivo_bloqueio` (id da nota e do registro, nunca o texto); assunto e corpo, ou a carga, viram aviso de retenção; nenhuma nova tentativa (o estado está fora dos índices de pendentes e o gatilho ignora troca de estado ou conteúdo, salvo `descartado`). Troca só de estado (o despachante marcando `enviado`) não compara de novo, para que uma nota privada escrita depois não reescreva o que já saiu. O gatilho novo `privado.alertar_bloqueio_saida` avisa no app os coordenadores ativos do grupo do registro (sem coordenador, os administradores), só perfis do mesmo lote do registro, sem o texto. Documentado em `07-integracoes/saida-chat-email-whatsapp-sms.md` (seção 1.1), `10-system-design/filas-jobs-e-sla.md` (SD-120 com o painel técnico, SD-121 com critério de aceite, SD-140), `modelo-de-dados.md` e `politicas-rls.md` (8.4 e 11.2). Não foi criado evento em `eventos_atividade`: o tipo novo entraria no despachante e geraria saída a partir do próprio bloqueio; o alerta e o painel cobrem o diagnóstico | `y031a` a `y031j` (10); `o1`, `o3`, `v017a` a `v017d`, `w028a` a `w028e` e `x028a` a `x028g` passaram a exigir o bloqueio, e os 6 controles a exigir `pendente` |
| Testes versionados | feito | `qa/banco/` com `rodar.sh`, `README.md`, `stubs.sql`, `helpers.sql` (harness), `bateria.sql` e `ataques/ataques.sql` a `ataques4.sql`. Os ataques ficaram à parte, no formato da revisora, porque converter as sondas informativas custaria mais do que ajuda; rodam com `ON_ERROR_STOP`. Correções de teste: R001c, R003g, R014e, R014g e S014e, apontadas na seção 11, e R005b (KB achado pelo título), R008d (só a versão de `ataques2.sql`), S014a (coluna inexistente), S005g0 (RN-530 agora recusa), T029e (a recusa sai como `P0002`), carrinho repetido, caminho de anexo, destino Slack e nonce de webhook. As sondas de saída R017, S028 e T028, que só imprimiam linhas afetadas e com o bloqueio passariam a imprimir 1 em qualquer caso, viraram verificações do estado gravado, com os limites documentados (trecho, markdown, homóglifo) como `pendente` | 141 verificações de ataque |

Uma armadilha de teste apareceu: a coordenadora criada para o REV-031 no grupo do INC 10 mudou a escolha de aprovador do R002g dos ataques, que rodam depois. O bloco 19 remove a coordenadora no fim.

Pendências que seguem, sem mudança: T6, T10 e T11 e a auditoria completa contra um Supabase real (inclusive o `..` no Storage, REV-030), o SkillSpector e, como opcional do REV-031, ignorar na comparação as notas iguais a trechos de `modelos_mensagem` (**a verificar** na Fase 4).
