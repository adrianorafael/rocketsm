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
| REV-027 | aceito como risco | `public.saude()` não lê dado de negócio nem pessoal, é uma consulta constante e barata, e a Data API do Supabase já passa pelo limite do gateway da plataforma. Mover para schema não exposto não muda o que um atacante obtém. Reavaliar se a função passar a consultar tabelas. | não se aplica |

Fica para esta revisora reconfirmar cada correção (seção 5, item 4) e repetir T6, T10 e T11 contra o Supabase real.
