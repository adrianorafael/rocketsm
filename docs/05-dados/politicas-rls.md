# Políticas de RLS do FeedSM

> **Nota (2026-12-05, spec 0002):** a fonte canônica das políticas agora é `supabase/migrations/` (arquivos `20261205120900` a `20261205121200`; as funções auxiliares em `20261205120500`). Os blocos SQL deste documento viraram referência histórica e continuam valendo como explicação de cada política; mudança de política entra como migração nova. Para ensaiar os blocos daqui: `qa/banco/rodar.sh --docs`.

Este documento define quem lê e quem escreve cada tabela do FeedSM no banco, pela Row Level Security do Postgres no Supabase, e como isso se prova em teste. Ele parte das tabelas e das funções auxiliares de [esquema-sql-inicial.sql](esquema-sql-inicial.sql) e segue a skill `development-pattern-for-web-apps` (R5, R7, piso P13): RLS ligada em toda tabela, toda política com `to authenticated` (ou `to anon` onde o portal público exige, ou `to feedsm_integracao` para as rotas de integração), `(select ...)` em volta de funções, `using` e `with check` em todo `update`, função `security definer` com `search_path = ''` e verificação no servidor além da RLS. Nível de segurança N3 (P-001). Fase de entrega: tudo aqui é **MVP**, salvo marcação contrária.

Este documento não tem faixa de IDs própria no README de controle. As regras são identificadas pelo nome da política ou da função (por exemplo `notas_privadas_select`), que é estável e aparece igual no SQL, nos testes e na revisão. Regras de negócio citadas vêm de outras faixas (RN-030 a RN-035 para sensíveis e visibilidade, RN-115 para o caso da SCTASK, RN-350 a RN-399 para notas, RN-400 a RN-449 para aprovações, RN-500 a RN-549 para acessos, RN-550 a RN-579 para integrações). Premissas aplicadas: P-021 (papel de integração), P-029 (auditoria do lote de demonstração), P-030 (bucket `marca`), P-031 (visibilidade do agente da SCTASK).

## 1. Princípios

| Princípio | Como aparece aqui |
| --- | --- |
| Duas camadas, nunca uma só | O servidor confere sessão, papel e registro em toda Server Action e Route Handler; a RLS segura quando o servidor erra e segura quem chama a API REST direto com a chave publishable. |
| A RLS lê tabelas, não o JWT | Papéis e grupos vêm de `papeis_usuario` e `membros_grupo` por funções STABLE. O claim `app_metadata.papeis` no JWT serve à interface. Revogar um papel vale na próxima consulta, sem esperar a validade do token (1 hora por padrão). Ver [autenticacao-e-papeis.md](../06-acessos-e-administracao/autenticacao-e-papeis.md), RN-506. |
| Tudo nasce fechado | `revoke all` de `anon`, `authenticated` e `feedsm_integracao` em todas as tabelas; cada grant é explícito, de preferência por coluna. |
| Escrita sensível por função | Decidir aprovação, conceder papel, ocultar nota, mudar estado com regra de workflow: funções com validação dentro. Escrita simples (abrir registro, nota, anexo) passa pela RLS com o token do usuário. |
| Restrição de coluna é função, não política | RLS escolhe linhas, não colunas. Onde a regra corta colunas (cabeçalho da REQ, resumo das tarefas irmãs, resumo de sensível para o administrador), a leitura é por função `security definer` que devolve só as colunas permitidas (seção 5.13). |
| Nota privada mora num lugar só | O corpo existe só em `notas_privadas.corpo` e, para as versões anteriores de RN-364 e RN-371, em `versoes_notas_privadas`, com a mesma regra de leitura. Auditoria, feed, fila de envio, webhooks e busca pública não copiam o texto (seção 11). |
| Usuário inativo não vê nada | `privado.usuario_ativo()` é condição de todas as funções de acesso. |
| Nenhuma negação por subconsulta sobre tabela com RLS | `not exists (select ... from tabela_com_rls)` numa política vira verdadeiro para quem não enxerga a linha, e a restrição some justamente para quem não deveria passar (REV-001, REV-004). A negação lê por função `security definer` (`privado.tarefa_sensivel`, `privado.pode_ver_item`). O teste `v001d` lista as políticas do catálogo e falha se alguma usar `not exists`. |
| Integração não é usuário | As rotas de integração usam o papel Postgres `feedsm_integracao`, sem `BYPASSRLS`, com políticas próprias por origem (seção 8). A secret key não é usada por rota de integração (CTRL-041). |

## 2. Matriz papel x tipo de registro x ação

Legenda: **T** todos os registros do tipo; **G** registros atribuídos a um grupo seu com nível de leitura (RF-327), registros atribuídos a você, ou de um tipo que seu grupo lê por inteiro (`ler_todos`); **G+** o mesmo, mas exigindo nível `atender_atribuidos` ou `ler_todos` no grupo atribuído; **P** registros em que você participa (solicitante, beneficiário, observador); **A** registros em que você é aprovador designado; **F** só pela função própria, nunca por escrita direta; "não" significa negado pela RLS. Registros sensíveis (`tarefas.sensivel`) exigem também passar na trava `privado.passa_trava_sensivel` (seção 7).

| Papel | Tipo | select | insert | update | delete |
| --- | --- | --- | --- | --- | --- |
| `solicitante` | REQ, RITM | P, A | P (pelo carrinho, função `submeter_carrinho`) | não (cancelar pelo F `cancelar_meu_pedido`) | não |
| `solicitante` | INC | P, A | P (próprio, pelo portal) | não (confirmar resolução por F) | não |
| `solicitante` | PRB, CHG | P, A | não | não | não |
| `solicitante` | SCTASK, ITASK, PTASK, CTASK | A | não | não | não |
| `agente` | todos os tipos de atendimento | G, P, A | G+ (INC, ITASK, PTASK; RITM só pelo carrinho) | G+ | não |
| `coordenador` | todos | G, P, A | G+ | G+ (inclui reatribuir dentro do grupo e prioridade) | não |
| `gestor_de_mudancas` | CHG, CTASK | T | T | T | não |
| `gestor_de_mudancas` | demais | G, P, A | G+ | G+ | não |
| `administrador` | todos, exceto sensíveis | T | F | F (correção auditada) | não |
| `auditor` | todos, inclusive sensíveis | T | não | não | não |
| `feedsm_integracao` | INC, REQ e RITM criados pela origem ou nos grupos alcançados | por escopo (seção 8) | por escopo | por escopo | não |

Níveis de acesso do grupo por tipo (RF-327), gravados em `acessos_grupo_tipo.nivel`:

| Nível | Lê atribuídos ao grupo | Atende atribuídos ao grupo | Lê todos do tipo |
| --- | --- | --- | --- |
| `nenhum` | não | não | não |
| `ler_atribuidos` | sim | não | não |
| `atender_atribuidos` (padrão quando não há linha) | sim | sim | não |
| `ler_todos` | sim | sim | sim |

O nível vale para o membro do grupo e para os membros do grupo pai quando o filho tem `visivel_para_grupo_pai` (P-017). A lista de acesso sensível (RF-330) prevalece sobre os dois: `ler_todos` e herança não abrem registro sensível.

| Papel | Nota pública | Nota privada | Anexo público | Anexo interno | Aprovação | Evento do feed | Auditoria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `solicitante` | ler e escrever onde vê o registro | não | ler e enviar onde vê | não | ler as suas e as do registro que vê; decidir as suas por F | públicos dos registros que vê | não |
| `agente` | ler e escrever (G) | ler (G+), escrever (G+) | ler e enviar (G) | ler e enviar (G+) | ler (G), decidir as suas por F | públicos e internos (G+) | não |
| agente só da SCTASK | ler e escrever no RITM pai | ler e escrever na SCTASK e no RITM pai; nunca nas irmãs | ler e enviar no RITM pai | ler e enviar na SCTASK e no RITM pai | ler as do RITM pai | os do RITM pai e da SCTASK | não |
| agente só da ITASK ou PTASK | ler e escrever no INC ou PRB pai | ler no INC ou PRB pai; ler e escrever na própria tarefa | ler e enviar no pai | ler no pai; ler e enviar na tarefa | ler as do pai | os do pai e da tarefa | não |
| `coordenador` | igual ao agente | igual ao agente | igual | igual | igual | igual | não |
| `gestor_de_mudancas` | igual ao agente, T em CHG | igual, T em CHG | igual | igual | igual | igual | não |
| `administrador` | ler (T sem sensíveis), ocultar por F | não, salvo se for também atendente do grupo | ler | não, salvo atendente | ler (T) | públicos (T) | ler, exceto linhas sensíveis |
| `auditor` | ler (T) | ler (T) | ler (T) | ler (T) | ler (T) | todos (T) | ler (T) |
| `feedsm_integracao` | ler com `incidentes:ler`, `incidentes:escrever` ou `requisicoes:ler`; escrever com `notas_publicas:escrever` | ler só com `notas_privadas:ler`; escrever com `notas_privadas:escrever` ou como nota automática no INC que a origem criou | enviar por escopo | enviar por escopo | não | não | não |

Decisão registrada: o `administrador` configura a instalação e lê os registros, mas **não** lê notas privadas nem registros sensíveis só por ser administrador (RN-030). Para isso precisa estar no grupo, e a inclusão dele no grupo fica na auditoria (`trg_auditoria_membros`). Do registro sensível o administrador vê só número, tipo, estado e grupo, pela função `public.resumo_registros_sensiveis` (seção 5.14). O `auditor` lê tudo, inclusive sensíveis, e cada abertura de registro sensível gera linha em `acessos_dado_pessoal` (RN-627).

## 3. Funções auxiliares

Todas estão em [esquema-sql-inicial.sql](esquema-sql-inicial.sql), seção 22, no schema `privado` (fora da Data API). Características comuns: `stable`, `security definer`, `set search_path = ''`, nomes qualificados, `execute` revogado de `public` e `anon`.

| Função | Retorno | Uso |
| --- | --- | --- |
| `privado.usuario_ativo()` | boolean | Perfil existe, `ativo` e não anonimizado. Base de todas as outras. |
| `privado.papeis_atuais()` | text[] | Papéis da pessoa, sempre com `solicitante`. Vazio se inativa. Em instalação mista, sem `administrador` nem `auditor` para perfil do lote (RN-666, REV-029). |
| `privado.tem_papel(text)` | boolean | Atalho legível para políticas. |
| `privado.eh_atendente()` | boolean | `agente`, `coordenador` ou `gestor_de_mudancas`. |
| `privado.eh_membro_do_grupo(bigint)` | boolean | Pertence ao grupo. |
| `privado.coordena_grupo(bigint)` | boolean | Ativo e coordenador do grupo (`membros_grupo.eh_coordenador`). Decide a escrita do quadro do grupo (RN-717). |
| `privado.meus_grupos()` | bigint[] | Grupos da pessoa e filhos marcados com `visivel_para_grupo_pai` (P-017). |
| `privado.meus_grupos_diretos()` | bigint[] | Só os grupos de que a pessoa é membro, sem herança. Usada na trava sensível (RF-330). |
| `privado.nivel_grupo_tipo(bigint, text)` | smallint | Nível efetivo do grupo no tipo (RF-327): 0 `nenhum`, 1 `ler_atribuidos`, 2 `atender_atribuidos` (sem linha), 3 `ler_todos`. |
| `privado.acessos_atribuidos(text)` | text[] | Pares `grupo:tipo` que a pessoa alcança nos registros atribuídos ao grupo, com nível mínimo `ler` ou `atender`. |
| `privado.tipos_ler_todos()` | text[] | Tipos que algum grupo da pessoa lê por inteiro. |
| `privado.tipo_tarefa(bigint)` | text | Tipo do registro, para políticas de tabelas filhas. |
| `privado.passa_trava_sensivel(bigint)` | boolean | Trava de registro sensível (RN-030, RF-330), detalhada na seção 7. |
| `privado.pode_ver_tarefa(bigint)` | boolean | Regra completa de leitura de um registro, inclusive o caso SCTASK e RITM pai e o de ITASK, PTASK e CTASK com o registro pai. Fonte única para as tabelas filhas. |
| `privado.pode_atender_tarefa(bigint)` | boolean | Pode alterar o registro e escrever nota privada nele. Exige papel de atendente e vínculo por grupo (nível de atendimento), responsabilidade ou pai. Participar não basta. |
| `privado.atende_sctask_do_ritm(bigint)` | boolean | A pessoa atende uma SCTASK filha deste RITM (RN-115, RN-367). Abre leitura e escrita de nota privada no RITM pai, nunca alteração do RITM. |
| `privado.atende_tarefa_filha(bigint)` | boolean | A pessoa atende uma ITASK ou PTASK filha deste INC ou PRB (regras de ITASK em incidentes.md e de PTASK em problemas.md). Abre leitura das notas privadas do pai, nunca escrita nem alteração. |
| `privado.pode_ler_interno(bigint)` | boolean | `pode_atender_tarefa`, `atende_sctask_do_ritm`, `atende_tarefa_filha` ou auditor. Usada no select de nota privada, anexo interno, evento interno, relógio e violação de SLA. |
| `privado.pode_escrever_interno(bigint)` | boolean | `pode_atender_tarefa` ou `atende_sctask_do_ritm`. Usada no insert de nota privada e anexo interno. |
| `privado.eh_delegado_de(uuid)` | boolean | Existe delegação vigente do titular para a pessoa logada. |
| `privado.mfa_satisfeito()` | boolean | Se algum papel da pessoa está em `instalacao.mfa_obrigatorio_papeis`, exige `aal2` no JWT (P-006). |
| `privado.origem_atual()` | bigint | Origem de integração da transação (`feedsm.origem_id`), só se ela existe, está `ativa` e não venceu. Nulo em qualquer outro caso. |
| `privado.origem_tem_escopo(text)` | boolean | A origem atual tem o escopo. |
| `privado.grupos_da_origem()` | bigint[] | Grupos alcançados pela origem atual (`grupos_origem_integracao`, ou todos com `todos_os_grupos`). |
| `privado.integracao_alcanca(bigint)` | boolean | A origem criou o registro ou ele está num grupo alcançado, e não é sensível. |
| `privado.integracao_criou(bigint)` | boolean | A origem atual criou o registro. |
| `privado.item_disponivel_api(bigint)` | boolean | Item de catálogo publicado, marcado `disponivel_api` e não sensível. |
| `privado.tarefa_sensivel(bigint)` | boolean | Sensibilidade atual do registro, lida sem RLS. Usada onde a política precisa negar por sensível (violações de SLA, auditoria): nunca `not exists` sobre `tarefas` (REV-001, REV-018). |
| `privado.pode_ver_item(bigint)` | boolean | Item publicado, num portal que a pessoa alcança e, se restrito em `acessos_item_catalogo`, com `pode_ver` para um grupo dela (RN-530, REV-004, REV-005). |
| `privado.alcanca_portal(bigint)` | boolean | Portal ativo sem linha em `publico_portal`, ou com um grupo da pessoa na lista; administrador sempre (REV-005). |
| `privado.envolvido_no_registro(bigint, uuid)` | boolean | A pessoa é solicitante ou beneficiária do registro. Usada para recusar autoaprovação e esconder a APR do delegado envolvido (RN-415, RN-420, REV-002). |
| `privado.perfil_demo_isolado()` | boolean | Perfil do lote de demonstração numa instalação mista (`instalacao.demo_dedicada = false`): só alcança e só grava dado do lote (REV-014, REV-029). Entra em `papeis_atuais` (descarta `administrador` e `auditor`), em `passa_trava_sensivel`, nos atalhos de `tarefas_select`, nas restritivas da seção 5.15 e do Storage (10.3) e nas funções que leem sem RLS. |
| `privado.artigo_alcanca_portal(bigint)` | boolean | Artigo ligado em `artigos_portais` a um portal que a pessoa alcança (RN-051, REV-005, segunda rodada). Usada por `artigos_select` para a visibilidade `portal` e `publico`. |
| `privado.meu_lote_demo()` | uuid | Lote do perfil isolado; nulo para os demais. Usada pelo gatilho `carimbar_lote_demo`, que preenche `lote_demo_id` do que o perfil do lote grava (REV-029). Não é executável por `authenticated`. |
| `privado.tarefa_do_lote(bigint)`, `privado.perfil_do_lote(uuid)`, `privado.grupo_do_lote(bigint)` | boolean | O registro, a pessoa ou o grupo pertence a um lote de demonstração. Usadas pelas políticas restritivas `*_demo_isolado` da seção 5.15 (RN-665, REV-014). |
| `privado.prioridade_matriz(text, text)` | text | Prioridade da matriz (RN-300). Usada pelo gatilho que preenche a prioridade do INC e pela política do portal (REV-010). |
| `privado.item_vitrine_anonima(bigint)`, `privado.artigo_vitrine_anonima(bigint)` | boolean | Item ou artigo de vitrine anônima, para as tabelas de ligação do portal público sem recursão de políticas (REV-023). Executáveis por `anon`. |
| `privado.origem_tipo()` | text | Tipo da origem atual (REV-007). Só `feedsm_integracao`. |
| `privado.id_correlacao_atual()` | uuid | Lê `feedsm.id_correlacao` da transação; valor malformado vira nulo. Default de `id_correlacao` em fila, entregas, eventos e auditoria (seção 1 do esquema). |
| `privado.chat_preparar(text, text)` e `privado.chat_encerrar(text)` | text e void | Só para as RPCs de chat (seção 8.2): conferem a origem `chat` e o workspace da instalação, resolvem a pessoa pelo par (workspace, usuário Slack), trocam e restauram `request.jwt.claims` dentro da transação. Não são `stable`. A provar no Supabase real. |

As funções do relógio de SLA (`somar_minutos_uteis`, `minutos_uteis_entre`, `aplicar_evento_relogio`, `avaliar_slas` e as demais da seção 13.1 do esquema) também ficam em `privado`, como `security definer` e com `execute` revogado de `public`, `anon` e `authenticated`. Rodam por gatilho ou pelo `pg_cron` e não dependem de quem está logado. Lista completa em [modelo-de-dados.md](modelo-de-dados.md), seção 13.

Por que `security definer` aqui: as funções leem `membros_grupo`, `papeis_usuario`, `participantes_tarefa`, `grupos_sensiveis_tarefa` e `origens_integracao`, que o chamador não lê por inteiro. Como a função ignora a RLS, a regra de quem é a pessoa está **dentro** dela, sempre por `(select auth.uid())` ou pela origem conferida em `privado.origem_atual()`. Nenhuma recebe o id do usuário por parâmetro.

## 4. Privilégios explícitos

O esquema revoga tudo. Este bloco concede o mínimo. Colunas de controle (`numero`, `versao`, `lote_demo_id`, `criado_em`, `autor_id`, `enviado_por`, `reatribuicoes`, `reaberturas`) nunca recebem grant de escrita para `authenticated`: autor e remetente vêm da sessão pelo gatilho `privado.definir_autor`, e os contadores mudam pelas funções de workflow.

```sql
-- Leitura geral para logados (a política decide as linhas).
grant select on public.requisicoes, public.itens_requisicao, public.tarefas_catalogo,
  public.incidentes, public.problemas, public.mudancas, public.tarefas_mudanca,
  public.participantes_tarefa, public.vinculos_tarefas, public.notas_publicas, public.notas_privadas,
  public.anexos, public.versoes_notas_privadas, public.aprovacoes, public.eventos_atividade, public.relogios_sla, public.violacoes_sla,
  public.notificacoes_app, public.visoes_salvas, public.carrinhos, public.itens_carrinho,
  public.estados_por_tipo, public.motivos_espera, public.matriz_prioridade, public.codigos_resolucao,
  public.motivos_cancelamento, public.categorias_registro, public.servicos, public.portais,
  public.categorias_catalogo, public.itens_catalogo, public.itens_catalogo_portais, public.acessos_item_catalogo,
  public.versoes_formulario, public.artigos, public.artigos_portais, public.categorias_conhecimento,
  public.auditoria, public.perfis, public.papeis_usuario, public.membros_grupo, public.acessos_grupo_tipo,
  public.solicitacoes_titular, public.definicoes_sla, public.calendarios, public.horarios_expediente,
  public.feriados, public.execucoes_job
  to authenticated;
-- tarefas: grant por coluna (RN-035, REV-011). Prioridade, impacto e o motivo
-- do ajuste de prioridade ficam fora: o solicitante e o beneficiário nunca os
-- leem, nem pela API REST. Quem atende lê essas colunas pela visão
-- public.tarefas_internas, abaixo.
revoke select on public.tarefas from authenticated;
grant select (id, numero, tipo, pai_id, estado, motivo_espera, titulo, descricao, urgencia, solicitante_id,
              aberto_por_id, grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
              canal_abertura, origem_integracao_id, portal_id, sensivel, grupo_restrito_id, reatribuicoes,
              reaberturas, motivo_cancelamento_id, observacao_cancelamento, lote_demo_id, versao,
              resolvido_em, fechado_em, criado_em, atualizado_em, busca)
  on public.tarefas to authenticated;
-- Colunas internas para atendentes, administrador e auditor. A visão roda com
-- os direitos do dono (ignora a RLS de tarefas), por isso o filtro inteiro
-- está nela: MFA, papel e pode_ver_tarefa linha a linha. security_barrier
-- impede que um filtro do chamador rode antes e vaze linhas por erro.
create or replace view public.tarefas_internas with (security_barrier = true) as
  select t.id, t.prioridade, t.impacto, t.prioridade_ajustada, t.motivo_ajuste_prioridade
    from public.tarefas t
   where (select privado.mfa_satisfeito())
     and ( (select privado.eh_atendente())
        or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[] )
     and privado.pode_ver_tarefa(t.id);
revoke all on public.tarefas_internas from public, anon, authenticated;
grant select on public.tarefas_internas to authenticated;

-- Grupo sem a URL cifrada do Teams (segredo recuperável, CTRL-018).
grant select (id, nome, descricao, finalidade, email, pai_id, visivel_para_grupo_pai, restrito, atribuicao,
              calendario_id, definicao_sla_padrao_id, canal_chat, canal_slack_id, ativo, criado_em, atualizado_em)
  on public.grupos to authenticated;

-- Configuração visível sem login (tela de entrada, portal público, política de privacidade).
grant select (id, nome_exibido, logo_caminho, favicon_caminho, cor_primaria, cor_secundaria,
              login_senha_ativo, login_google_ativo, login_microsoft_ativo, login_saml_ativo,
              dpo_nome, dpo_email)
  on public.instalacao to anon, authenticated;

-- Escrita pelo usuário, coluna a coluna.
grant insert (tipo, pai_id, estado, titulo, descricao, impacto, urgencia, prioridade, solicitante_id,
              aberto_por_id, grupo_atribuido_id, responsavel_id, categoria_id, servico_id,
              sistemas_afetados, canal_abertura, portal_id, sensivel, grupo_restrito_id)
  on public.tarefas to authenticated;
grant update (estado, motivo_espera, titulo, descricao, impacto, urgencia, prioridade,
              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
              resolvido_em, fechado_em)
  on public.tarefas to authenticated;
grant insert on public.incidentes, public.problemas, public.mudancas, public.tarefas_mudanca,
  public.tarefas_catalogo to authenticated;
grant update (incidente_grave, codigo_resolucao, notas_resolucao, resolvido_por_id, confirmacao_prazo_em)
  on public.incidentes to authenticated;
grant insert (tarefa_id, corpo) on public.notas_publicas to authenticated;
grant insert (tarefa_id, corpo) on public.notas_privadas to authenticated;
grant insert (tarefa_id, nota_publica_id, nota_privada_id, visibilidade, caminho, nome_original, mime, tamanho, sha256)
  on public.anexos to authenticated;
grant insert (origem_id, destino_id, tipo) on public.vinculos_tarefas to authenticated;
grant update (lida_em) on public.notificacoes_app to authenticated;
grant insert, update, delete on public.visoes_salvas, public.carrinhos, public.itens_carrinho to authenticated;
-- Quadro do grupo (RN-717): a política decide quem lê e quem grava.
grant select, insert, update, delete on public.limites_wip, public.configuracoes_kanban_grupo to authenticated;
grant update (telefone, nome_exibicao, foto_caminho, pagina_inicial, painel_inicial, portal_inicial_id, tema, densidade, fuso)
  on public.perfis to authenticated;
grant insert (tipo, justificativa, prazo_em) on public.solicitacoes_titular to authenticated;

-- Identidade gerada (identity) exige uso da sequência implícita só para quem insere.
grant usage on all sequences in schema public to authenticated;
```

Tabelas sem nenhum grant para `authenticated` nem `anon`, de propósito: `respostas_sensiveis`, `eventos_limite`, `fila_envios`, `entregas_webhook`, `webhooks_saida`, `mensagens_email`, `identidades_externas`, `origens_integracao`, `grupos_origem_integracao`, `mapeamentos_integracao`, `entregas_recebidas`, `eventos_recebidos`, `chaves_idempotencia`, `lotes_demo`, `acessos_dado_pessoal`, `parametros`, `delegacoes` (lida por função), `grupos_sensiveis_tarefa` e `grupos_acesso_sensivel` (lidas pela trava sensível), `niveis_aprovacao` e `regras_aprovacao` (lidas pela função de submissão e pela tela de administração), `instalacoes_slack` (segredos cifrados do Slack, ADR 0023) e `lembretes_enviados` (idempotência dos avisos, SD-129). O servidor chega nelas pela conexão direta (via 2 da skill), sempre depois de conferir o papel na sessão; as telas de administração listam o que precisam por funções `security definer` que conferem `privado.tem_papel('administrador')` dentro. As tabelas de integração recebem grants só para `feedsm_integracao` (seção 8).

## 5. Políticas

### 5.1 MFA por papel: política restritiva em toda tabela

Política restritiva soma condição com E a todas as permissivas. A documentação de MFA do Supabase usa esse padrão com o claim `aal` ([supabase.com/docs/guides/auth/auth-mfa](https://supabase.com/docs/guides/auth/auth-mfa), seção "Enforce rules for MFA logins", conferido em 2026-12-05).

```sql
do $$
declare
  v_tabela text;
begin
  for v_tabela in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and c.relname not in ('eventos_limite')
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
  end loop;
end;
$$;
```

O `format('%I')` cita o identificador vindo do catálogo; nenhum dado de usuário entra no comando (R5). A política é só `to authenticated`: o papel `feedsm_integracao` não tem sessão de pessoa nem fator de MFA.

### 5.2 Registros (`tarefas`)

```sql
drop policy if exists tarefas_select on public.tarefas;
create policy tarefas_select on public.tarefas
  for select to authenticated
  using (
    -- Atalho 1: atendente, registro não sensível atribuído a um grupo seu com
    -- nível de leitura no tipo (RF-327).
    -- Os atalhos repetem o isolamento do lote de demonstração em instalação
    -- mista (REV-014), que pode_ver_tarefa faz em passa_trava_sensivel.
    ( not sensivel
      and (grupo_atribuido_id::text || ':' || tipo) = any ((select privado.acessos_atribuidos('ler'))::text[])
      and (select privado.eh_atendente())
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Atalho 2: administrador ou auditor, registro não sensível.
    or ( not sensivel
      and (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Atalho 3 (REV-013): o próprio solicitante de INC, REQ e RITM, pela
    -- coluna. Sem ele, o RETURNING do insert do portal falha, porque o
    -- participante só nasce no gatilho after e pode_ver_tarefa lê o
    -- instantâneo anterior ao comando. SCTASK fica de fora (REV-019).
    or ( not sensivel
      and tipo in ('incidente', 'requisicao', 'item_requisicao')
      and solicitante_id = (select auth.uid())
      and (select privado.usuario_ativo())
      and (lote_demo_id is not null or not (select privado.perfil_demo_isolado())) )
    -- Regra completa (sensível, participante, SCTASK e RITM pai, hierarquia).
    or privado.pode_ver_tarefa(id)
  );
```

Os três atalhos são subconjuntos estritos de `pode_ver_tarefa` e existem só por desempenho: resolvem a fila do grupo e as telas do administrador com initPlans, sem chamar a função linha a linha. O teste de paridade (seção 11, linha 2) prova que nenhum atalho libera algo que a função negaria, inclusive com grupos em `nenhum` e em `ler_atribuidos`.

```sql
drop policy if exists tarefas_insert on public.tarefas;
create policy tarefas_insert on public.tarefas
  for insert to authenticated
  with check (
    (select privado.usuario_ativo())
    and aberto_por_id = (select auth.uid())
    and origem_integracao_id is null
    -- Tarefa filha herda sensivel e grupo_restrito_id do pai no gatilho
    -- antes_inserir_tarefa (REV-003); quem atende o pai sensível cria a filha.
    and (not sensivel
         or grupo_restrito_id = any ((select privado.meus_grupos_diretos())::bigint[])
         or (pai_id is not null and privado.pode_atender_tarefa(pai_id)))
    and (
      -- Portal: o próprio solicitante abre incidente em 'novo', sem escolher
      -- grupo, responsável, impacto nem prioridade (REV-010). A prioridade
      -- vem da matriz pelo gatilho, com a urgência que ele respondeu (RN-301).
      ( tipo = 'incidente' and solicitante_id = (select auth.uid())
        and canal_abertura = 'portal' and responsavel_id is null and not sensivel
        and estado = 'novo' and pai_id is null and grupo_atribuido_id is null and impacto is null
        and prioridade = privado.prioridade_matriz('baixo', coalesce(urgencia, 'media')) )
      -- Atendente: abre registro para um grupo em que atende o tipo.
      or ( (select privado.eh_atendente())
           and tipo in ('incidente', 'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca')
           and ( (grupo_atribuido_id::text || ':' || tipo) = any ((select privado.acessos_atribuidos('atender'))::text[])
              or (tipo in ('mudanca', 'tarefa_mudanca') and (select privado.tem_papel('gestor_de_mudancas')))
              or (pai_id is not null and privado.pode_atender_tarefa(pai_id)) ) )
    )
  );
-- REQ, RITM e SCTASK nascem só pela função submeter_carrinho (security definer),
-- que valida acesso ao item, gera aprovações, as tarefas do modelo e copia a
-- lista de grupos sensíveis do item para grupos_sensiveis_tarefa.

drop policy if exists tarefas_update on public.tarefas;
create policy tarefas_update on public.tarefas
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (
    -- Atenção: no with check, função que relê a linha pelo id enxerga a versão
    -- ANTERIOR (instantâneo do comando). Por isso aqui só colunas da linha nova.
    (select privado.eh_atendente())
    and (not sensivel
         or grupo_restrito_id = any ((select privado.meus_grupos_diretos())::bigint[])
         or grupo_atribuido_id = any ((select privado.meus_grupos_diretos())::bigint[]))
  );
-- Transferir para outro grupo é permitido (escalonamento funcional); depois da
-- transferência o agente deixa de ver o registro, salvo se for o responsável.
-- sensivel e grupo_restrito_id não têm grant de update: só a função do
-- administrador ou do coordenador muda (RN-030).
-- Sem política de delete: registro não se apaga, se cancela.
```

`public.submeter_carrinho(p_carrinho_id, p_titulo)` está na seção 26 do esquema. O system design (SD-140) a descreve como `security invoker`; aqui ela é `security definer`, porque o solicitante não tem grant de insert em `tarefas`, `requisicoes`, `itens_requisicao`, `aprovacoes` nem `grupos_sensiveis_tarefa`, e abrir esses grants só para o carrinho alargaria a superfície. Por ser definer, a função refaz por dentro tudo que a RLS faria: confere `auth.uid()`, `privado.usuario_ativo()` e `privado.mfa_satisfeito()` (a política restritiva de MFA da seção 5.1 não vale dentro de função definer), que o carrinho é da pessoa, e, linha a linha, item publicado, versão do item, item do portal do carrinho, `pode_solicitar` por `privado.meus_grupos()` e beneficiário ativo. Qualquer recusa desfaz a transação inteira. A RITM nasce com prioridade P3 fixa e só o primeiro nível de aprovação é criado; os níveis seguintes e a condição de etapa ficam com o workflow.

A transição de estado em si (quais estados seguem quais, guardas) é regra de workflow ([../04-workflows/workflows-por-tipo.md](../04-workflows/workflows-por-tipo.md)). No MVP ela é conferida no servidor e por um gatilho de transição a definir na especificação; a RLS só decide **quem** pode alterar.

### 5.3 Extensões 1:1

Mesmo padrão para `requisicoes`, `itens_requisicao`, `tarefas_catalogo`, `incidentes`, `problemas`, `mudancas` e `tarefas_mudanca`: quem vê a base vê a extensão; quem atende altera.

```sql
drop policy if exists incidentes_select on public.incidentes;
create policy incidentes_select on public.incidentes
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists incidentes_insert on public.incidentes;
create policy incidentes_insert on public.incidentes
  for insert to authenticated
  with check (exists (select 1 from public.tarefas t
                       where t.id = incidentes.id and t.aberto_por_id = (select auth.uid())
                         and t.criado_em > now() - interval '1 minute')
              -- Quem não atende abre INC sem marca de grave nem resolução (REV-010).
              and ( (select privado.eh_atendente())
                 or (not incidente_grave and codigo_resolucao is null and notas_resolucao is null
                     and resolvido_por_id is null and confirmacao_prazo_em is null) ));

drop policy if exists incidentes_update on public.incidentes;
create policy incidentes_update on public.incidentes
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (privado.pode_atender_tarefa(id));

drop policy if exists itens_requisicao_select on public.itens_requisicao;
create policy itens_requisicao_select on public.itens_requisicao
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists requisicoes_select on public.requisicoes;
create policy requisicoes_select on public.requisicoes
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists tarefas_catalogo_select on public.tarefas_catalogo;
create policy tarefas_catalogo_select on public.tarefas_catalogo
  for select to authenticated using (privado.pode_ver_tarefa(id));

-- Desde a spec 0026 (RF-MU38, Emenda do G1, G0026-04; migração
-- 20261228100200), a linha de problemas e de mudancas (plano, justificativa,
-- risco, causa raiz) só sai para quem lê o interno do registro; o titular e o
-- delegado do conjunto de aprovação leem a CHG que aprovam, também depois da
-- decisão (privado.aprova_a_mudanca); o administrador lê o que vê. O
-- participante comum e o agente da CTASK de outro grupo veem só a linha de
-- tarefas (o resumo).
drop policy if exists problemas_select on public.problemas;
create policy problemas_select on public.problemas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );

drop policy if exists mudancas_select on public.mudancas;
create policy mudancas_select on public.mudancas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or privado.aprova_a_mudanca(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );

drop policy if exists tarefas_mudanca_select on public.tarefas_mudanca;
create policy tarefas_mudanca_select on public.tarefas_mudanca
  for select to authenticated using (privado.pode_ver_tarefa(id));
```

A base e a extensão nascem na mesma transação por uma função `security invoker` (por exemplo `public.abrir_incidente(...)`), chamada por `.rpc()`. Como roda com os direitos de quem chama, a RLS das duas tabelas vale dentro dela. O gatilho adiado `trg_tarefas_extensao` recusa o commit de uma base sem extensão.

`respostas_sensiveis` não tem grant: o servidor lê pela via 2 depois de `pode_atender_tarefa` (consultada com o token do usuário) e grava a linha de `acessos_dado_pessoal` na mesma transação.

### 5.4 Participantes e vínculos

```sql
drop policy if exists participantes_select on public.participantes_tarefa;
create policy participantes_select on public.participantes_tarefa
  for select to authenticated
  using (usuario_id = (select auth.uid()) or privado.pode_ver_tarefa(tarefa_id));

drop policy if exists vinculos_select on public.vinculos_tarefas;
create policy vinculos_select on public.vinculos_tarefas
  for select to authenticated
  using (privado.pode_ver_tarefa(origem_id) and privado.pode_ver_tarefa(destino_id));

drop policy if exists vinculos_insert on public.vinculos_tarefas;
create policy vinculos_insert on public.vinculos_tarefas
  for insert to authenticated
  with check (privado.pode_atender_tarefa(origem_id) and privado.pode_ver_tarefa(destino_id));
```

O vínculo só aparece para quem vê as duas pontas: um INC do solicitante ligado a um PRB que ele não vê não revela o número do problema.

### 5.5 Notas públicas

```sql
drop policy if exists notas_publicas_select on public.notas_publicas;
create policy notas_publicas_select on public.notas_publicas
  for select to authenticated
  using (
    privado.pode_ver_tarefa(tarefa_id)
    and ((oculta_em is null and excluida_em is null) or privado.pode_ler_interno(tarefa_id))
  );

drop policy if exists notas_publicas_insert on public.notas_publicas;
create policy notas_publicas_insert on public.notas_publicas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and origem_integracao_id is null
    and privado.pode_ver_tarefa(tarefa_id)
    -- Tarefas filhas só têm nota privada (RN-368).
    and privado.tipo_tarefa(tarefa_id) not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
  );
-- Sem update e sem delete diretos. Editar e excluir na janela (RN-364, RN-371):
-- funções public.editar_nota e public.excluir_nota. Ocultar: public.ocultar_nota
-- (administrador, motivo obrigatório).
```

O agente que só tem a SCTASK passa em `pode_ver_tarefa` do RITM pai e por isso responde ao solicitante no RITM (RN-115, RN-367).

### 5.6 Notas privadas

```sql
drop policy if exists notas_privadas_select on public.notas_privadas;
create policy notas_privadas_select on public.notas_privadas
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id));

drop policy if exists versoes_notas_privadas_select on public.versoes_notas_privadas;
create policy versoes_notas_privadas_select on public.versoes_notas_privadas
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id));

drop policy if exists notas_privadas_insert on public.notas_privadas;
create policy notas_privadas_insert on public.notas_privadas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and origem_integracao_id is null
    and privado.pode_escrever_interno(tarefa_id)
  );
```

A tabela fica fora da publicação do Realtime (seção 9), sem gatilho que copie o corpo para outra tabela, e com a auditoria omitindo a coluna `corpo` (`registrar_auditoria('corpo')`). A versão anterior de uma nota privada editada ou excluída na janela (RN-364, RN-371) vai para `versoes_notas_privadas` pelo gatilho `trg_notas_privadas_versao`, legível por quem lê a nota e pelo auditor, sem ampliar quem lê. O embedding do PostgREST (`tarefas?select=numero,notas_privadas(corpo)`) aplica a RLS da tabela embutida: o solicitante recebe a lista vazia. O agente da SCTASK lê as notas privadas da própria SCTASK (pode atendê-la) e as do RITM pai (`atende_sctask_do_ritm`); as das SCTASK irmãs não passam em nenhuma das duas funções (RN-367).

### 5.7 Anexos

```sql
drop policy if exists anexos_select on public.anexos;
create policy anexos_select on public.anexos
  for select to authenticated
  using (
    ( (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
      or (visibilidade = 'interna' and privado.pode_ler_interno(tarefa_id)) )
    -- Antes do antivírus, só quem enviou e quem atende veem os metadados.
    and (verificacao = 'limpo' or enviado_por = (select auth.uid()) or privado.pode_atender_tarefa(tarefa_id))
  );

drop policy if exists anexos_insert on public.anexos;
create policy anexos_insert on public.anexos
  for insert to authenticated
  with check (
    enviado_por = (select auth.uid())
    and origem_integracao_id is null
    and verificacao = 'pendente'
    and caminho ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and split_part(caminho, '/', 2) = tarefa_id::text
    and ( (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
       or (visibilidade = 'interna' and privado.pode_escrever_interno(tarefa_id)) )
    and (nota_privada_id is null or exists (select 1 from public.notas_privadas n
                                             where n.id = nota_privada_id and n.tarefa_id = anexos.tarefa_id))
    and (nota_publica_id is null or exists (select 1 from public.notas_publicas n
                                             where n.id = nota_publica_id and n.tarefa_id = anexos.tarefa_id))
  );
-- A coluna verificacao muda só pelo processo de antivírus (via 2, servidor).
```

### 5.8 Aprovações

```sql
drop policy if exists aprovacoes_select on public.aprovacoes;
create policy aprovacoes_select on public.aprovacoes
  for select to authenticated
  using (
    aprovador_id = (select auth.uid())
    -- RN-420: APR de registro em que o delegado é solicitante ou beneficiário
    -- não aparece para ele.
    or (privado.eh_delegado_de(aprovador_id) and not privado.envolvido_no_registro(tarefa_id, (select auth.uid())))
    or privado.pode_ver_tarefa(tarefa_id)
  );
-- Sem insert, update nem delete diretos. As linhas nascem de niveis_aprovacao
-- e regras_aprovacao (RN-400 a RN-405) pela função de submissão.

create or replace function public.decidir_aprovacao(p_aprovacao_id bigint, p_decisao text, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_aprovador uuid;
  v_tarefa bigint;
  v_justificativa boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovada', 'rejeitada') then
    raise exception 'decisão inválida' using errcode = '22023';
  end if;
  if p_decisao = 'rejeitada' and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'rejeição exige comentário' using errcode = '22023';
  end if;
  select a.aprovador_id, a.tarefa_id, a.exige_justificativa into v_aprovador, v_tarefa, v_justificativa
    from public.aprovacoes a
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and ( a.aprovador_id = v_uid
        or exists (select 1 from public.delegacoes d
                    where d.delegado_id = v_uid and d.delegante_id = a.aprovador_id
                      and now() between d.inicio_em and d.fim_em) )
     -- Só o nível corrente do conjunto decide (série, RN-401).
     and not exists (select 1 from public.aprovacoes b
                      where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                        and b.nivel < a.nivel and b.estado = 'pendente')
   for update;
  if not found then
    -- Mesmo erro para "não existe", "não é sua", "já decidida" e "nível futuro".
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415 e RN-420 (REV-002): quem decide e o titular nunca são solicitante
  -- nem beneficiário do registro. Mesmo erro, para não revelar nada.
  if privado.envolvido_no_registro(v_tarefa, v_uid) or privado.envolvido_no_registro(v_tarefa, v_aprovador) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- REV-029, RN-666: perfil do lote em instalação mista só decide APR de
  -- registro do lote (a função lê sem RLS).
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_tarefa) then
    raise exception 'aprovação fora do lote de demonstração' using errcode = '42501';
  end if;
  if v_justificativa and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'esta aprovação exige justificativa' using errcode = '22023';
  end if;
  update public.aprovacoes
     set estado = p_decisao, comentario = left(p_comentario, 2000), decidido_em = now(),
         canal_decisao = 'app',
         delegado_de_id = case when v_aprovador <> v_uid then v_aprovador end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
end;
$$;
revoke execute on function public.decidir_aprovacao(bigint, text, text) from public, anon;
grant execute on function public.decidir_aprovacao(bigint, text, text) to authenticated;
```

Quando o delegado decide, a linha passa a registrar o delegado em `aprovador_id` e o titular em `delegado_de_id`; a auditoria guarda o antes e o depois. O modo do nível (`todos`, `qualquer_um`, `maioria`) é avaliado pela função de avanço do workflow depois de cada decisão. Regras de aprovação e delegação: RN-400 a RN-449.

### 5.9 Feed, eventos de atividade, SLA e violações

```sql
drop policy if exists eventos_atividade_select on public.eventos_atividade;
create policy eventos_atividade_select on public.eventos_atividade
  for select to authenticated
  using (
    (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
    or (visibilidade = 'interna' and privado.pode_ler_interno(tarefa_id))
  );

drop policy if exists relogios_sla_select on public.relogios_sla;
create policy relogios_sla_select on public.relogios_sla
  for select to authenticated using (privado.pode_ler_interno(tarefa_id));

drop policy if exists violacoes_sla_select on public.violacoes_sla;
create policy violacoes_sla_select on public.violacoes_sla
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id)
         -- Administrador: violações de registro não sensível. A sensibilidade
         -- vem de função security definer, nunca de "not exists" sobre
         -- tarefas, que passa pela RLS e some para quem não lê o registro
         -- (REV-001).
         or ((select privado.tem_papel('administrador')) and not privado.tarefa_sensivel(tarefa_id))
         -- Coordenador: violações dos grupos de que é membro (matriz: G).
         or ((select privado.tem_papel('coordenador'))
             and grupo_id = any ((select privado.meus_grupos())::bigint[])
             and not privado.tarefa_sensivel(tarefa_id)));
-- A justificativa (RN-325) é gravada pela função public.justificar_violacao,
-- que confere coordenador do grupo; o gatilho privado.proteger_violacao_sla
-- aceita uma justificativa só e recusa qualquer outra alteração.

-- Feed pessoal (D-011): eventos dos registros em que a pessoa participa ou que
-- atende. security invoker: a RLS acima vale dentro da função.
create or replace function public.meu_feed(p_antes timestamptz default null, p_limite integer default 30)
returns table (id bigint, tarefa_id bigint, numero text, tipo_evento text, visibilidade text,
               resumo text, ator_id uuid, criado_em timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.tarefa_id, t.numero, e.tipo_evento, e.visibilidade, e.resumo, e.ator_id, e.criado_em
  from public.eventos_atividade e
  join public.tarefas t on t.id = e.tarefa_id
  where (e.tarefa_id in (select p.tarefa_id from public.participantes_tarefa p where p.usuario_id = (select auth.uid()))
         or t.responsavel_id = (select auth.uid()))
    and (p_antes is null or e.criado_em < p_antes)
  order by e.criado_em desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;
revoke execute on function public.meu_feed(timestamptz, integer) from public, anon;
grant execute on function public.meu_feed(timestamptz, integer) to authenticated;
```

### 5.10 Perfis, papéis, grupos e auditoria

```sql
drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select privado.eh_atendente())
    or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
  );
-- REV-014: perfil do lote de demonstração em instalação mista só vê perfis
-- do lote e o próprio (restritiva: soma com E às permissivas).
drop policy if exists perfis_demo_isolado on public.perfis;
create policy perfis_demo_isolado on public.perfis
  as restrictive for select to authenticated
  using (lote_demo_id is not null or id = (select auth.uid()) or not (select privado.perfil_demo_isolado()));
-- Solicitante escolhe beneficiário pela função public.buscar_pessoas(termo),
-- security definer, que devolve só id, nome, departamento e cargo de perfis ativos.

drop policy if exists perfis_update_proprio on public.perfis;
create policy perfis_update_proprio on public.perfis
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists papeis_select on public.papeis_usuario;
create policy papeis_select on public.papeis_usuario
  for select to authenticated
  using (usuario_id = (select auth.uid())
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);
-- Conceder e revogar papel: função public.conceder_papel / revogar_papel,
-- que exige administrador com aal2 e impede o último administrador de se revogar.

drop policy if exists membros_grupo_select on public.membros_grupo;
create policy membros_grupo_select on public.membros_grupo
  for select to authenticated
  using (usuario_id = (select auth.uid())
         or (select privado.eh_atendente())
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists acessos_grupo_tipo_select on public.acessos_grupo_tipo;
create policy acessos_grupo_tipo_select on public.acessos_grupo_tipo
  for select to authenticated
  using (grupo_id = any ((select privado.meus_grupos())::bigint[])
         or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria
  for select to authenticated
  using ( (select privado.tem_papel('auditor'))
       -- sensivel é a fotografia da inclusão; o registro pode virar sensível
       -- depois (categoria sensível, RN-155), por isso vale também a
       -- sensibilidade atual (REV-018).
       or ((select privado.tem_papel('administrador')) and not sensivel
           and (tarefa_id is null or not privado.tarefa_sensivel(tarefa_id))) );
-- A tela de auditoria esconde por padrão as linhas com lote_demo_id preenchido
-- (P-029) e oferece o filtro "incluir demonstração"; as linhas nunca são apagadas.
-- Exceção escrita (spec 0026, C7 da Emenda do G1, PEND-413): a trilha da CHG
-- é lida, projetada, por quem lê o interno dela, só por
-- public.ler_historico_de_mudanca (security definer): tarefas da CHG e das
-- CTASK visíveis, mudancas, aprovacoes e vinculos_tarefas, colunas de negócio
-- por lista fechada (privado.colunas_do_historico_de_mudanca), carga por
-- privado.mascarar_carga_auditoria, sem ip nem id_correlacao, e o autor fora
-- do lote nulo para o perfil isolado. A tabela continua só do auditor e do
-- administrador.

drop policy if exists execucoes_job_select on public.execucoes_job;
create policy execucoes_job_select on public.execucoes_job
  for select to authenticated
  using ((select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

drop policy if exists solicitacoes_titular_select on public.solicitacoes_titular;
create policy solicitacoes_titular_select on public.solicitacoes_titular
  for select to authenticated
  using (titular_id = (select auth.uid()) or (select privado.tem_papel('administrador')));

drop policy if exists solicitacoes_titular_insert on public.solicitacoes_titular;
create policy solicitacoes_titular_insert on public.solicitacoes_titular
  for insert to authenticated
  with check (titular_id = (select auth.uid()) and estado = 'recebida');
```

### 5.11 Catálogo, conhecimento e tabelas de referência para logados

```sql
drop policy if exists itens_catalogo_select on public.itens_catalogo;
create policy itens_catalogo_select on public.itens_catalogo
  for select to authenticated
  -- REV-004: a restrição por grupo é lida sem RLS, dentro da função (o "not
  -- exists" sobre acessos_item_catalogo sumia para quem não é do grupo).
  -- REV-005: o item precisa estar num portal que a pessoa alcança.
  using (privado.pode_ver_item(id));

-- Portais e categorias: só os que a pessoa alcança (publico_portal, RN-530).
drop policy if exists portais_select on public.portais;
create policy portais_select on public.portais
  for select to authenticated using (privado.alcanca_portal(id));
drop policy if exists categorias_catalogo_select on public.categorias_catalogo;
create policy categorias_catalogo_select on public.categorias_catalogo
  for select to authenticated using (privado.alcanca_portal(portal_id));
drop policy if exists itens_catalogo_portais_select on public.itens_catalogo_portais;
create policy itens_catalogo_portais_select on public.itens_catalogo_portais
  for select to authenticated using (privado.alcanca_portal(portal_id) and privado.pode_ver_item(item_catalogo_id));

-- Ligação artigo e portal só dos portais que a pessoa alcança (REV-005).
drop policy if exists artigos_portais_select on public.artigos_portais;
create policy artigos_portais_select on public.artigos_portais
  for select to authenticated
  using (privado.alcanca_portal(portal_id) or (select privado.eh_atendente()));

drop policy if exists acessos_item_catalogo_select on public.acessos_item_catalogo;
create policy acessos_item_catalogo_select on public.acessos_item_catalogo
  for select to authenticated
  using (grupo_id = any ((select privado.meus_grupos())::bigint[]) or (select privado.tem_papel('administrador')));

drop policy if exists versoes_formulario_select on public.versoes_formulario;
create policy versoes_formulario_select on public.versoes_formulario
  for select to authenticated
  using (exists (select 1 from public.itens_catalogo i where i.id = item_catalogo_id));

drop policy if exists artigos_select on public.artigos;
create policy artigos_select on public.artigos
  for select to authenticated
  using (
    -- REV-005 (segunda rodada): portal e público só para quem alcança um
    -- portal ligado ao artigo (RN-051, kanban-conhecimento-relatorios-e-busca.md).
    (estado = 'publicado' and (select privado.eh_atendente()))
    or (estado = 'publicado' and visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(id))
    or (select privado.eh_atendente()) and autor_id = (select auth.uid())
    or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
  );

-- Tabelas de referência: leitura para qualquer logado ativo; escrita só pelas
-- funções do painel de administração.
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['estados_por_tipo', 'motivos_espera', 'matriz_prioridade',
    'codigos_resolucao', 'motivos_cancelamento', 'categorias_registro', 'servicos',
    'categorias_conhecimento',
    'definicoes_sla', 'calendarios', 'horarios_expediente', 'feriados', 'grupos']
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select_logado', v_tabela);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select privado.usuario_ativo()))',
      v_tabela || '_select_logado', v_tabela);
  end loop;
  -- portais, categorias_catalogo e itens_catalogo_portais têm política própria
  -- (público do portal, REV-005); a política genérica antiga sai.
  foreach v_tabela in array array['portais', 'categorias_catalogo', 'itens_catalogo_portais', 'artigos_portais'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select_logado', v_tabela);
  end loop;
end;
$$;

drop policy if exists instalacao_select_marca on public.instalacao;
create policy instalacao_select_marca on public.instalacao
  for select to anon, authenticated using (true);
```

`grupos` é legível por inteiro para logados (nome, finalidade, canal) porque o formulário e a fila mostram o grupo; a URL do Teams fica de fora pelo grant de colunas da seção 4.

### 5.12 Linhas da própria pessoa

```sql
drop policy if exists notificacoes_app_select on public.notificacoes_app;
create policy notificacoes_app_select on public.notificacoes_app
  for select to authenticated using (destinatario_id = (select auth.uid()));
drop policy if exists notificacoes_app_update on public.notificacoes_app;
create policy notificacoes_app_update on public.notificacoes_app
  for update to authenticated
  using (destinatario_id = (select auth.uid())) with check (destinatario_id = (select auth.uid()));

drop policy if exists visoes_salvas_select on public.visoes_salvas;
create policy visoes_salvas_select on public.visoes_salvas
  for select to authenticated
  using (dono_id = (select auth.uid())
         or compartilhada_grupo_id = any ((select privado.meus_grupos())::bigint[]));
drop policy if exists visoes_salvas_insert on public.visoes_salvas;
create policy visoes_salvas_insert on public.visoes_salvas
  for insert to authenticated with check (dono_id = (select auth.uid()));
drop policy if exists visoes_salvas_update on public.visoes_salvas;
create policy visoes_salvas_update on public.visoes_salvas
  for update to authenticated
  using (dono_id = (select auth.uid())) with check (dono_id = (select auth.uid()));
drop policy if exists visoes_salvas_delete on public.visoes_salvas;
create policy visoes_salvas_delete on public.visoes_salvas
  for delete to authenticated using (dono_id = (select auth.uid()));

-- Quadro do grupo (RN-717, P-049): WIP em limites_wip, raia padrão e colunas
-- em configuracoes_kanban_grupo. Membro do grupo (ou dos grupos que ele vê
-- por herança), administrador e auditor leem; grava quem coordena o grupo,
-- conferido no banco por privado.coordena_grupo, ou o administrador (visões
-- globais, /administracao/kanban). MFA pela restritiva da seção 5.1; lote
-- pela restritiva da seção 5.15 (forma "Do grupo").
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['limites_wip', 'configuracoes_kanban_grupo'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select', v_tabela);
    execute format('create policy %I on public.%I for select to authenticated using ('
      || 'grupo_id = any ((select privado.meus_grupos())::bigint[])'
      || ' or (select privado.papeis_atuais()) && array[''administrador'', ''auditor'']::text[])',
      v_tabela || '_select', v_tabela);
    execute format('drop policy if exists %I on public.%I', v_tabela || '_escrita', v_tabela);
    execute format('create policy %I on public.%I for all to authenticated'
      || ' using (privado.coordena_grupo(grupo_id) or (select privado.tem_papel(''administrador'')))'
      || ' with check (privado.coordena_grupo(grupo_id) or (select privado.tem_papel(''administrador'')))',
      v_tabela || '_escrita', v_tabela);
  end loop;
end;
$$;

drop policy if exists carrinhos_proprios on public.carrinhos;
create policy carrinhos_proprios on public.carrinhos
  for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

drop policy if exists itens_carrinho_proprios on public.itens_carrinho;
create policy itens_carrinho_proprios on public.itens_carrinho
  for all to authenticated
  using (exists (select 1 from public.carrinhos c where c.id = carrinho_id and c.usuario_id = (select auth.uid())))
  with check (exists (select 1 from public.carrinhos c where c.id = carrinho_id and c.usuario_id = (select auth.uid())));
```

Visão compartilhada com o grupo é lida pelos membros e alterada ou apagada só pelo dono (RN-715, RN-716; o compartilhamento é Fase 2).

### 5.13 Restrição de colunas: REQ e tarefas irmãs (RN-115, RN-367, P-031)

A RLS não corta colunas. Para o agente que só atende a SCTASK e para o beneficiário de um RITM, a REQ e as tarefas irmãs aparecem por funções que devolvem só as colunas que a regra permite:

| Quem | O que vê da REQ | O que vê das SCTASK irmãs | O que não vê |
| --- | --- | --- | --- |
| Agente da SCTASK | número, solicitante, data (`cabecalho_requisicao`) | número, título, grupo, estado e etapa (`resumo_tarefas_irmas`) | os outros RITMs da REQ; as notas e anexos internos das irmãs; a linha inteira da REQ |
| Beneficiário do RITM | número, solicitante, data | nada | os outros RITMs da REQ |
| Solicitante da REQ, atendente de um RITM dela, administrador, auditor, grupo com `ler_todos` | a REQ inteira pela RLS | pela RLS, conforme o caso | não se aplica |

```sql
create or replace function public.cabecalho_requisicao(p_requisicao_id bigint)
returns table (numero text, solicitante_id uuid, solicitante_nome text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.numero, r.solicitante_id, p.nome, r.criado_em
  from public.tarefas r
  left join public.perfis p on p.id = r.solicitante_id
  where r.id = p_requisicao_id and r.tipo = 'requisicao'
    and ( privado.pode_ver_tarefa(r.id)
       or exists (select 1 from public.tarefas i
                   where i.pai_id = r.id and i.tipo = 'item_requisicao' and privado.pode_ver_tarefa(i.id)) );
$$;

create or replace function public.resumo_tarefas_irmas(p_tarefa_id bigint)
returns table (numero text, titulo text, grupo_nome text, estado text, etapa smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.numero, s.titulo, g.nome, s.estado, tc.ordem
  from public.tarefas eu_t
  join public.tarefas s on s.pai_id = eu_t.pai_id and s.tipo = 'tarefa_catalogo' and s.id <> eu_t.id
  join public.tarefas_catalogo tc on tc.id = s.id
  left join public.grupos g on g.id = s.grupo_atribuido_id
  where eu_t.id = p_tarefa_id and eu_t.tipo = 'tarefa_catalogo'
    and privado.pode_ver_tarefa(eu_t.id)
  order by tc.ordem, s.numero;
$$;

revoke execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) from public, anon;
grant execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) to authenticated;
```

As duas funções não recebem id de usuário: a regra de quem pode chamar está dentro, por `pode_ver_tarefa`, que lê `auth.uid()`. Número que a pessoa não alcança devolve zero linhas, igual a número inexistente.

### 5.14 Registro sensível para o administrador (RN-030, RF-330)

```sql
create or replace function public.resumo_registros_sensiveis()
returns table (numero text, tipo text, estado text, grupo_nome text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.numero, t.tipo, t.estado, g.nome, t.criado_em
  from public.tarefas t
  left join public.grupos g on g.id = t.grupo_atribuido_id
  where t.sensivel and privado.tem_papel('administrador') and privado.mfa_satisfeito();
$$;
revoke execute on function public.resumo_registros_sensiveis() from public, anon;
grant execute on function public.resumo_registros_sensiveis() to authenticated;
```

O administrador sabe que o registro existe e em que grupo está (para corrigir atribuição ou lista de acesso), sem título, descrição, notas ou respostas. Para ler o conteúdo, alguém o inclui no grupo restrito, o que fica na auditoria.

### 5.15 Lote de demonstração em instalação mista (RN-665, RN-666, REV-014, REV-029)

A RN-665 promete que, em instalação mista (`instalacao.demo_dedicada = false`), o perfil do lote não alcança registro nem perfil real em nenhuma consulta, qualquer que seja o papel; a RN-666 completa que ele também não grava nada fora do lote. Três camadas:

1. **Papel.** Para o perfil do lote em instalação mista, `privado.papeis_atuais()` descarta `administrador` e `auditor` (e por isso `tem_papel` também). Toda política, função `security definer` e tela de administração que confere esses papéis fica fechada para ele: marca e portais no Storage, `resumo_registros_sensiveis()`, o detalhe de `saude()`, a configuração. Agente, coordenador e gestor de mudanças continuam valendo, porque leitura e escrita deles passam pelas duas camadas seguintes. Na instalação dedicada, os papéis valem por inteiro. O gancho `gancho_token_acesso` aplica o mesmo filtro ao claim `app_metadata.papeis`, que é só para a interface; a autorização no servidor usa `exigirPapel`, que consulta `privado.tem_papel` (autenticacao-e-papeis.md).
2. **Linha.** Uma política restritiva `<tabela>_demo_isolado`, `for all`, com a mesma condição em `using` e em `with check`, em **toda** tabela que tenha política permissiva para `authenticated`, escolhida pela forma da tabela. Vale para leitura e para insert, update e delete. O gatilho `privado.carimbar_lote_demo()` preenche `lote_demo_id` do que o perfil do lote grava (antes da checagem da política), então escrever dentro do lote funciona e escrever fora dele é recusado. Para quem não é do lote, `perfil_demo_isolado()` é falso e nada muda.
3. **Funções que leem sem RLS.** `submeter_carrinho` recusa portal, item ou beneficiário fora do lote; `decidir_aprovacao` e `decidir_aprovacao_pelo_chat` recusam APR de registro fora do lote; `cabecalho_requisicao`, `resumo_tarefas_irmas` e `meu_feed` já dependem de `pode_ver_tarefa`. `privado.calcular_estado_requisicao` deixou de ser executável por `authenticated`.

| Forma | Condição | Tabelas |
| --- | --- | --- |
| `tarefas` | A linha é do lote, e grupo atribuído, solicitante e responsável, quando preenchidos, também | `tarefas` |
| Tem `lote_demo_id` | A própria linha é do lote | `grupos`, `itens_catalogo`, `artigos`, `portais` |
| Tem `lote_demo_id` e `tarefa_id` | A linha ou o registro dela é do lote (linha filha gravada sem a coluna continua visível dentro do lote) | `anexos`, `aprovacoes`, `auditoria`, `eventos_atividade`, `notas_privadas`, `notas_publicas`, `violacoes_sla` |
| Filha de registro | O registro (`tarefa_id`, ou `id` nas extensões, ou as duas pontas do vínculo) é do lote | `relogios_sla`, `versoes_notas_privadas`, `incidentes`, `requisicoes`, `itens_requisicao`, `problemas`, `mudancas`, `tarefas_catalogo`, `tarefas_mudanca`, `vinculos_tarefas` |
| Registro e pessoa | O registro e a pessoa são do lote | `participantes_tarefa` |
| Pessoa e grupo | A pessoa e o grupo são do lote | `membros_grupo` |
| Da pessoa | A pessoa da linha é do lote | `papeis_usuario`, `carrinhos`, `notificacoes_app`, `visoes_salvas` |
| Pessoa opcional | Sem pessoa, ou pessoa do lote | `servicos` (`dono_id`) |
| Do grupo | O grupo da linha é do lote | `acessos_grupo_tipo`, `acessos_item_catalogo`, `limites_wip`, `configuracoes_kanban_grupo` |
| Operação e direito do titular | Nunca, para o perfil do lote (conta fictícia não tem dado pessoal real a pedir, e o pedido iria para a fila do administrador real) | `execucoes_job`, `solicitacoes_titular` |
| `perfis` | `perfis_demo_isolado` (seção 5.10) para leitura; a escrita é só do próprio perfil, e `lote_demo_id` não muda pelo usuário | `perfis` |

Ficam sem filtro, de propósito, duas listas. **Configuração sem pessoa**, que o lote usa para funcionar e que não tem coluna de pessoa: `calendarios`, `categorias_catalogo`, `categorias_conhecimento`, `categorias_registro`, `codigos_resolucao`, `definicoes_sla`, `estados_por_tipo`, `feriados`, `horarios_expediente`, `instalacao`, `matriz_prioridade`, `motivos_cancelamento`, `motivos_espera`, `slugs_antigos_portal`, e as ligações só de ids `itens_catalogo_portais` e `artigos_portais`. **Herdam por subconsulta** sob RLS uma tabela já filtrada: `itens_carrinho` (por `carrinhos`; o beneficiário é conferido em `submeter_carrinho`) e `versoes_formulario` (por `itens_catalogo`; `publicado_por` é de quem publicou o item do lote). Os testes de catálogo da seção 11.3 falham se aparecer tabela com política permissiva para `authenticated` fora das listas e sem a restritiva, ou se uma tabela da lista de configuração ganhar coluna de pessoa (`uuid` ou FK para `perfis`).

```sql
do $$
declare
  v_par text[];
  v_cond text;
  v_demo constant text := 'not (select privado.perfil_demo_isolado())';
begin
  foreach v_par slice 1 in array array[
    ['tarefas', 'tarefas'],
    ['grupos', 'lote'], ['itens_catalogo', 'lote'], ['artigos', 'lote'], ['portais', 'lote'],
    ['anexos', 'lote_tarefa'], ['aprovacoes', 'lote_tarefa'], ['auditoria', 'lote_tarefa'],
    ['eventos_atividade', 'lote_tarefa'], ['notas_privadas', 'lote_tarefa'], ['notas_publicas', 'lote_tarefa'],
    ['violacoes_sla', 'lote_tarefa'],
    ['relogios_sla', 'tarefa_id'], ['versoes_notas_privadas', 'tarefa_id'],
    ['incidentes', 'id'], ['requisicoes', 'id'], ['itens_requisicao', 'id'], ['problemas', 'id'],
    ['mudancas', 'id'], ['tarefas_catalogo', 'id'], ['tarefas_mudanca', 'id'], ['vinculos_tarefas', 'vinculo'],
    ['participantes_tarefa', 'tarefa_pessoa'], ['membros_grupo', 'pessoa_grupo'],
    ['papeis_usuario', 'usuario_id'], ['carrinhos', 'usuario_id'],
    ['notificacoes_app', 'destinatario_id'], ['visoes_salvas', 'dono_id'], ['solicitacoes_titular', 'nunca'],
    ['servicos', 'dono_opcional'],
    ['acessos_grupo_tipo', 'grupo_id'], ['acessos_item_catalogo', 'grupo_id'],
    ['limites_wip', 'grupo_id'], ['configuracoes_kanban_grupo', 'grupo_id'],
    ['execucoes_job', 'nunca']]
  loop
    v_cond := case v_par[2]
      when 'tarefas' then v_demo || ' or (lote_demo_id is not null'
                         || ' and (grupo_atribuido_id is null or privado.grupo_do_lote(grupo_atribuido_id))'
                         || ' and (solicitante_id is null or privado.perfil_do_lote(solicitante_id))'
                         || ' and (responsavel_id is null or privado.perfil_do_lote(responsavel_id)))'
      when 'lote' then 'lote_demo_id is not null or ' || v_demo
      when 'lote_tarefa' then 'lote_demo_id is not null or ' || v_demo
                              || ' or (tarefa_id is not null and privado.tarefa_do_lote(tarefa_id))'
      when 'tarefa_id' then v_demo || ' or privado.tarefa_do_lote(tarefa_id)'
      when 'id' then v_demo || ' or privado.tarefa_do_lote(id)'
      when 'vinculo' then v_demo || ' or (privado.tarefa_do_lote(origem_id) and privado.tarefa_do_lote(destino_id))'
      when 'tarefa_pessoa' then v_demo || ' or (privado.tarefa_do_lote(tarefa_id) and privado.perfil_do_lote(usuario_id))'
      when 'pessoa_grupo' then v_demo || ' or (privado.perfil_do_lote(usuario_id) and privado.grupo_do_lote(grupo_id))'
      when 'dono_opcional' then v_demo || ' or dono_id is null or privado.perfil_do_lote(dono_id)'
      when 'grupo_id' then v_demo || ' or privado.grupo_do_lote(grupo_id)'
      when 'nunca' then v_demo
      else v_demo || format(' or privado.perfil_do_lote(%I)', v_par[2])
    end;
    execute format('drop policy if exists %I on public.%I', v_par[1] || '_demo_isolado', v_par[1]);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      v_par[1] || '_demo_isolado', v_par[1], v_cond, v_cond);
  end loop;
end;
$$;
```

Os nomes de tabela e de coluna vêm da lista fixa acima, citados por `%I`; nenhum dado de usuário entra no comando. A primeira versão desta seção era só de leitura e dizia que a escrita do perfil do lote em dado real já era barrada pelas permissivas; a reconfirmação (REV-029) mostrou que isso valia para registro, não para o que depende só de papel, como a marca no Storage. Por isso a política passou a `for all`, o papel elevado deixou de valer e o Storage ganhou a restritiva da seção 10.3.

## 6. Portal público: o papel `anon`

Desvio consciente da skill, que diz "anon não recebe nada": P-007 e D-010 pedem navegação anônima no catálogo e nos artigos públicos. O desvio é estreito e está registrado como ADR.

Regras: grant só de colunas de vitrine; política exige item publicado, marcado como público, não sensível, num portal público e ativo; nenhuma função do schema `privado` é chamada para `anon`. Variáveis do formulário, grupos, modelo de tarefas e SLA nunca são legíveis sem login.

```sql
grant select (id, slug, nome, descricao, publico, ativo, logo_caminho, imagem_capa_caminho,
              cor_primaria, cor_secundaria, texto_boas_vindas)
  on public.portais to anon;
grant select (id, portal_id, nome, descricao, icone, ordem, ativo) on public.categorias_catalogo to anon;
grant select (id, nome, descricao_curta, descricao, categoria_id, imagem_caminho, publicado, publico_anonimo, sensivel)
  on public.itens_catalogo to anon;
grant select on public.itens_catalogo_portais to anon;
grant select (id, numero, titulo, corpo, categoria_id, estado, visibilidade, publicado_em) on public.artigos to anon;
grant select on public.artigos_portais to anon;

drop policy if exists portais_select_anon on public.portais;
create policy portais_select_anon on public.portais
  for select to anon using (publico and ativo);

drop policy if exists categorias_catalogo_select_anon on public.categorias_catalogo;
create policy categorias_catalogo_select_anon on public.categorias_catalogo
  for select to anon
  using (ativo and exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));

drop policy if exists itens_catalogo_portais_select_anon on public.itens_catalogo_portais;
create policy itens_catalogo_portais_select_anon on public.itens_catalogo_portais
  for select to anon
  -- REV-023: só a ligação de item de vitrine anônima. A conferência é por
  -- função: um exists sobre itens_catalogo voltaria a esta tabela pela
  -- política anônima de itens_catalogo (recursão).
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo)
         and privado.item_vitrine_anonima(item_catalogo_id));

drop policy if exists itens_catalogo_select_anon on public.itens_catalogo;
create policy itens_catalogo_select_anon on public.itens_catalogo
  for select to anon
  using (
    publicado and publico_anonimo and not sensivel
    and exists (select 1 from public.itens_catalogo_portais ip
                  join public.portais p on p.id = ip.portal_id
                 where ip.item_catalogo_id = itens_catalogo.id and p.publico and p.ativo)
  );

drop policy if exists artigos_select_anon on public.artigos;
create policy artigos_select_anon on public.artigos
  for select to anon
  using (
    estado = 'publicado' and visibilidade = 'publico'
    and exists (select 1 from public.artigos_portais ap
                  join public.portais p on p.id = ap.portal_id
                 where ap.artigo_id = artigos.id and p.publico and p.ativo)
  );

drop policy if exists artigos_portais_select_anon on public.artigos_portais;
create policy artigos_portais_select_anon on public.artigos_portais
  for select to anon
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo)
         and privado.artigo_vitrine_anonima(artigo_id));

-- Slug antigo (ADR 0026): a rota resolve /portais/<slug antigo> para 301.
-- anon só resolve slug de portal público e ativo; logado resolve qualquer um
-- (portais é legível para logados, seção 5.11). Escrita só pelo gatilho.
grant select on public.slugs_antigos_portal to anon, authenticated;
drop policy if exists slugs_antigos_portal_select_anon on public.slugs_antigos_portal;
create policy slugs_antigos_portal_select_anon on public.slugs_antigos_portal
  for select to anon
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));
drop policy if exists slugs_antigos_portal_select_logado on public.slugs_antigos_portal;
create policy slugs_antigos_portal_select_logado on public.slugs_antigos_portal
  for select to authenticated using ((select privado.usuario_ativo()));
```

O `check (not publico_anonimo or (publicado and not sensivel))` de `itens_catalogo` impede, já no esquema, marcar como público um item sensível ou não publicado. A leitura de `instalacao` por `anon` (nome, logo, cores, provedores de login, encarregado) está na seção 5.11, limitada pelo grant de colunas da seção 4.

## 7. Casos especiais

| Caso | Regra | Onde está |
| --- | --- | --- |
| Agente da SCTASK (RN-115, RN-367, P-031) | Vê a SCTASK que atende e o RITM pai inteiro, com notas públicas e privadas, e escreve notas nos dois. Não altera o RITM pai. Não vê os outros RITMs da REQ nem a linha da REQ; vê o cabeçalho da REQ (número, solicitante, data) e o resumo das SCTASK irmãs (número, título, grupo, estado, etapa) só pelas funções da seção 5.13. Notas privadas e anexos internos das irmãs ficam fechados. | `pode_ver_tarefa` (ramo SCTASK), `atende_sctask_do_ritm`, `cabecalho_requisicao`, `resumo_tarefas_irmas` |
| Agente da ITASK ou PTASK | Vê o INC ou PRB pai inteiro e lê as notas privadas dele; não altera o pai nem escreve nota privada nele. O agente da CTASK vê a linha de `tarefas` da CHG, sem as notas privadas dela; desde a spec 0026 (RF-MU38), a linha de `mudancas` (plano, justificativa, risco) só sai para quem lê o interno, e o agente da CTASK de outro grupo vê o resumo (PEND-414). Os incidentes vinculados ao PRB, que a regra de PTASK também abre, ainda não têm ramo próprio na função (lacuna registrada). | `pode_ver_tarefa` (ramo das tarefas filhas), `atende_tarefa_filha` |
| Registro sensível (RN-030, RF-330) | Item ou categoria sensível exige `grupo_restrito_id`; o registro nasce com `tarefas.sensivel = true`, o grupo restrito e a cópia da lista `grupos_acesso_sensivel` em `grupos_sensiveis_tarefa`. A trava exige ser membro **direto** do grupo restrito, de um grupo da lista ou do grupo atribuído, participante, responsável ou auditor. Herança de grupo pai, `ler_todos` e o papel de administrador não passam. As linhas de auditoria do registro herdam `sensivel = true`. | `passa_trava_sensivel`, `auditoria_select`, `resumo_registros_sensiveis` |
| Níveis por tipo (RF-327) | `nenhum` fecha o tipo para o grupo, `ler_atribuidos` lê sem atender, `atender_atribuidos` (padrão) lê e atende, `ler_todos` lê todos do tipo e atende os atribuídos. | `nivel_grupo_tipo`, `acessos_atribuidos`, `tipos_ler_todos` |
| Beneficiário vê o RITM dele | O gatilho `trg_itens_requisicao_beneficiario` inclui o beneficiário em `participantes_tarefa`; ele vê o próprio RITM e o cabeçalho da REQ, não os RITMs de outros beneficiários da mesma REQ. | Ramo "participante", `cabecalho_requisicao` |
| Aprovador vê o registro que aprova | O gatilho `trg_aprovacoes_participante` inclui o aprovador como participante `aprovador`, o que libera o registro de qualquer tipo. Notas privadas continuam fechadas para ele. | Ramo "aprovador" |
| Delegado de aprovação | Lê a aprovação do titular enquanto a delegação vale; decide pela função `decidir_aprovacao`. | `aprovacoes_select` |
| Auditor só lê | Nenhuma política de insert, update ou delete cita `auditor`; o papel não entra em `eh_atendente`. | Ausência de política |
| Usuário desativado | `usuario_ativo()` falso zera `papeis_atuais` e `meus_grupos`: todas as políticas negam na consulta seguinte, mesmo com JWT ainda válido. | Funções da seção 3 |
| Solicitante que também é agente | Vê nota privada do próprio INC só se o INC estiver num grupo em que ele atende. Em registro sensível de RH sem ser do grupo de RH, não vê. | `pode_atender_tarefa` |
| Lote de demonstração (P-029) | Remover o lote apaga os registros do lote em cascata; as linhas de auditoria ficam, marcadas com `lote_demo_id`, e a tela de auditoria as esconde por padrão. | `registrar_auditoria`, gatilhos append-only |
| Contas de integração | Não são usuários: papel `feedsm_integracao` com políticas por origem. | Seção 8 |

## 8. Integrações: o papel `feedsm_integracao` (P-021)

As rotas de integração ([../07-integracoes/entrada-api-webhooks-email.md](../07-integracoes/entrada-api-webhooks-email.md), seção 1.1, opção B) conectam ao banco com um papel Postgres próprio, `feedsm_integracao`, criado em [esquema-sql-inicial.sql](esquema-sql-inicial.sql), seção 24: `nologin noinherit nobypassrls` no esquema; o provisionamento dá `login` e senha, guardada só em `FEEDSM_INTEGRACAO_POSTGRES_URL` no servidor. A RLS vale para ele como para qualquer papel sem `BYPASSRLS`. A secret key do Supabase e a conexão do dono não são usadas por rota de integração (CTRL-041).

### 8.1 Como a rota identifica a origem

1. Chave de API (`chave_api`, `token_cabecalho`): a rota extrai o prefixo e chama `public.integracao_autenticar(prefixo, chave)` dentro de uma transação. A função calcula o SHA-256 da chave, confere estado `ativa`, validade e hash, grava `set_config('feedsm.origem_id', <id>, true)` e `set_config('feedsm.origem_prova', <chave>, true)` (valem até o fim da transação), atualiza `ultimo_uso_em` e devolve o id; qualquer falha devolve nulo e a rota responde 401 sem distinguir o motivo (RN-555).
2. Webhook com HMAC ou Basic: a rota chama `public.integracao_localizar_webhook(identificador_publico)`, recebe o modo e o segredo cifrado, decifra com a chave do servidor, confere a assinatura em tempo constante e então grava `feedsm.origem_id` e, em `feedsm.origem_prova`, o segredo decifrado.
3. E-mail e Slack: depois de conferir SPF, DKIM e DMARC (RN-578) ou a assinatura do Slack, a rota grava a origem e, como prova, o segredo do provedor ou o signing secret.
4. Toda consulta seguinte da transação passa pelas políticas desta seção. `privado.origem_atual()` só devolve a origem se ela existe, está `ativa`, não venceu e o SHA-256 de `feedsm.origem_prova` bate com `hash_chave` (chave de API) ou com `origens_integracao.hash_prova` (demais modos, gravado no cadastro; `ck_origens_prova` o exige para origem ativa). Sem origem válida ou sem prova, tudo nega.

Prova de origem (REV-008): gravar `feedsm.origem_id` à mão, sem a credencial da origem, não vale mais nada (testes `v008a` a `v008c`). Risco residual que continua: o servidor que decifra os segredos (com `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES`) e tem `FEEDSM_INTEGRACAO_POSTGRES_URL` pode provar qualquer origem; uma falha numa rota que trata carga hostil não basta mais para assumir outra origem, mas um comprometimento do servidor inteiro sim.

### 8.2 Escopos e o que cada um abre no banco

| Escopo (07) | Tabelas e operações abertas para a origem |
| --- | --- |
| `incidentes:ler` | select em `tarefas`, `incidentes`, `notas_publicas` e anexos públicos de INC criados pela origem ou atribuídos a grupo alcançado |
| `incidentes:escrever` | insert de INC (`tarefas` e `incidentes`) com `origem_integracao_id` da própria origem; update de colunas permitidas de INC alcançado; select dos INC que a própria origem criou |
| `notas_publicas:escrever` | insert em `notas_publicas` de registro alcançado |
| `notas_privadas:ler` | select em `notas_privadas` de registro alcançado (escopo sensível, exige `equivalente_agente`) |
| `notas_privadas:escrever` | insert em `notas_privadas` de registro alcançado (escopo sensível) |
| `requisicoes:escrever` | insert de REQ e RITM de item `disponivel_api`, publicado e não sensível |
| `requisicoes:ler` | select de REQ e RITM criados pela origem; SCTASK e notas privadas nunca |
| `registros:status` | só a função `public.integracao_status_registro(numero)`: número, tipo, estado, prioridade e datas |
| todos | insert e select das próprias linhas em `entregas_recebidas`, `eventos_recebidos`, `chaves_idempotencia` e `mensagens_email` |
| `chat:acoes` (só origem de `tipo = 'chat'`) | nenhuma tabela; só `public.assumir_pelo_chat` e `public.decidir_aprovacao_pelo_chat`, que conferem a origem, o vínculo em `identidades_externas` e então rodam com a identidade da pessoa vinculada, sob a RLS dela (a provar no Supabase real) |

A origem de chat (`origens_integracao.tipo = 'chat'`, `modo_autenticacao = 'assinatura_slack'`, restrição `ck_origens_chat`) existe para a ADR 0025: o app do Slack assina o pedido, a rota confere a assinatura com o signing secret de `instalacoes_slack` e chama a RPC com `feedsm.origem_id` e a prova da origem de chat, passando o workspace e o usuário Slack da interação assinada (nunca o id da pessoa, REV-009). `privado.chat_preparar(workspace, usuario_slack)` confere que o workspace é o da instalação ligada à origem e resolve a pessoa em `identidades_externas`. A RPC troca `request.jwt.claims` e `request.jwt.claim.sub` pelos da pessoa vinculada só dentro da transação (`privado.chat_preparar`) e os restaura no fim (`privado.chat_encerrar`), de modo que `pode_atender_tarefa` e as regras de aprovação são as mesmas da tela. A auditoria grava `canal = 'slack'`, o usuário vinculado e a origem. Risco residual: quem obtém a conexão de integração e a origem de chat age como qualquer pessoa com vínculo Slack; por isso o escopo é exclusivo da origem `chat`, as duas funções só são executáveis por `feedsm_integracao`, a ação pelo chat se limita a assumir e aprovar (recusar, aprovação que exige justificativa e mudança emergencial ficam na tela; solicitante e beneficiário nunca aprovam, REV-002) e o comportamento real de `auth.uid()` com a troca de claims no Supabase fica a provar na Fase 4.

"Alcançado" é `privado.integracao_alcanca`: criado pela origem, ou atribuído a um grupo de `grupos_origem_integracao` (ou a qualquer grupo com `todos_os_grupos`), e nunca sensível. Nota automática do processador de alertas (RN-572 a RN-575) no INC que a própria origem criou dispensa o escopo de nota (`privado.integracao_criou`), sempre com `origem = 'sistema'`.

### 8.3 SQL

```sql
-- Privilégios do papel de integração, coluna a coluna.
grant select on public.tarefas, public.incidentes, public.requisicoes, public.itens_requisicao,
  public.notas_publicas, public.notas_privadas, public.anexos, public.entregas_recebidas,
  public.eventos_recebidos, public.chaves_idempotencia, public.mensagens_email
  to feedsm_integracao;
grant select (id, nome) on public.grupos to feedsm_integracao;
grant insert (tipo, pai_id, estado, titulo, descricao, impacto, urgencia, prioridade, solicitante_id,
              grupo_atribuido_id, categoria_id, servico_id, sistemas_afetados, canal_abertura,
              origem_integracao_id, portal_id)
  on public.tarefas to feedsm_integracao;
grant update (estado, motivo_espera, descricao, impacto, urgencia, prioridade, resolvido_em)
  on public.tarefas to feedsm_integracao;
grant insert (id, chave_correlacao) on public.incidentes to feedsm_integracao;
grant update (codigo_resolucao, notas_resolucao, chave_correlacao, ocorrencias, ultima_ocorrencia_em)
  on public.incidentes to feedsm_integracao;
grant insert (id) on public.requisicoes to feedsm_integracao;
grant insert (id, item_catalogo_id, versao_formulario_id, beneficiario_id, quantidade, respostas)
  on public.itens_requisicao to feedsm_integracao;
grant insert (tarefa_id, corpo, origem, origem_integracao_id) on public.notas_publicas, public.notas_privadas
  to feedsm_integracao;
grant insert (tarefa_id, nota_publica_id, nota_privada_id, visibilidade, caminho, nome_original, mime,
              tamanho, sha256, origem_integracao_id)
  on public.anexos to feedsm_integracao;
grant insert, update on public.entregas_recebidas, public.eventos_recebidos, public.chaves_idempotencia
  to feedsm_integracao;
grant insert on public.mensagens_email to feedsm_integracao;
grant usage on all sequences in schema public to feedsm_integracao;

-- Registros.
drop policy if exists tarefas_select_integracao on public.tarefas;
create policy tarefas_select_integracao on public.tarefas
  for select to feedsm_integracao
  using (
    not sensivel
    and (
      -- O que a própria origem criou (necessário também para o RETURNING do insert).
      ( origem_integracao_id = (select privado.origem_atual())
        and ( (tipo = 'incidente' and ((select privado.origem_tem_escopo('incidentes:ler'))
                                       or (select privado.origem_tem_escopo('incidentes:escrever'))))
           or (tipo in ('requisicao', 'item_requisicao') and ((select privado.origem_tem_escopo('requisicoes:ler'))
                                                             or (select privado.origem_tem_escopo('requisicoes:escrever')))) ) )
      -- INC de grupo alcançado.
      or ( tipo = 'incidente'
           and grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[])
           and ((select privado.origem_tem_escopo('incidentes:ler'))
                or (select privado.origem_tem_escopo('incidentes:escrever'))) )
    )
  );

drop policy if exists tarefas_insert_integracao on public.tarefas;
create policy tarefas_insert_integracao on public.tarefas
  for insert to feedsm_integracao
  with check (
    origem_integracao_id = (select privado.origem_atual())
    and not sensivel and responsavel_id is null and aberto_por_id is null
    and solicitante_id is not null
    and canal_abertura in ('api', 'webhook', 'monitoramento', 'email')
    and (grupo_atribuido_id is null or grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[]))
    and ( (tipo = 'incidente' and pai_id is null and (select privado.origem_tem_escopo('incidentes:escrever')))
       or (tipo = 'requisicao' and pai_id is null and (select privado.origem_tem_escopo('requisicoes:escrever')))
       -- REV-016: RITM só sob REQ que a própria origem criou.
       or (tipo = 'item_requisicao' and (select privado.origem_tem_escopo('requisicoes:escrever'))
           and privado.integracao_criou(pai_id)) )
  );

drop policy if exists tarefas_update_integracao on public.tarefas;
create policy tarefas_update_integracao on public.tarefas
  for update to feedsm_integracao
  using (tipo = 'incidente' and (select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id))
  with check (tipo = 'incidente' and not sensivel
              and (origem_integracao_id = (select privado.origem_atual())
                   or grupo_atribuido_id = any ((select privado.grupos_da_origem())::bigint[])));

-- Extensões.
drop policy if exists incidentes_select_integracao on public.incidentes;
create policy incidentes_select_integracao on public.incidentes
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = incidentes.id));
drop policy if exists incidentes_insert_integracao on public.incidentes;
create policy incidentes_insert_integracao on public.incidentes
  for insert to feedsm_integracao
  with check (exists (select 1 from public.tarefas t
                       where t.id = incidentes.id and t.origem_integracao_id = (select privado.origem_atual())));
drop policy if exists incidentes_update_integracao on public.incidentes;
create policy incidentes_update_integracao on public.incidentes
  for update to feedsm_integracao
  using ((select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id))
  with check ((select privado.origem_tem_escopo('incidentes:escrever')) and privado.integracao_alcanca(id));

drop policy if exists requisicoes_select_integracao on public.requisicoes;
create policy requisicoes_select_integracao on public.requisicoes
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = requisicoes.id));
drop policy if exists requisicoes_insert_integracao on public.requisicoes;
create policy requisicoes_insert_integracao on public.requisicoes
  for insert to feedsm_integracao
  with check (exists (select 1 from public.tarefas t
                       where t.id = requisicoes.id and t.origem_integracao_id = (select privado.origem_atual())));

drop policy if exists itens_requisicao_select_integracao on public.itens_requisicao;
create policy itens_requisicao_select_integracao on public.itens_requisicao
  for select to feedsm_integracao
  using (exists (select 1 from public.tarefas t where t.id = itens_requisicao.id));
drop policy if exists itens_requisicao_insert_integracao on public.itens_requisicao;
create policy itens_requisicao_insert_integracao on public.itens_requisicao
  for insert to feedsm_integracao
  with check (privado.item_disponivel_api(item_catalogo_id)
              and exists (select 1 from public.tarefas t
                           where t.id = itens_requisicao.id and t.origem_integracao_id = (select privado.origem_atual())));

-- Notas.
drop policy if exists notas_publicas_select_integracao on public.notas_publicas;
create policy notas_publicas_select_integracao on public.notas_publicas
  for select to feedsm_integracao
  using (oculta_em is null and excluida_em is null
         and exists (select 1 from public.tarefas t where t.id = notas_publicas.tarefa_id));

drop policy if exists notas_publicas_insert_integracao on public.notas_publicas;
create policy notas_publicas_insert_integracao on public.notas_publicas
  for insert to feedsm_integracao
  with check (
    autor_id is null and origem_integracao_id = (select privado.origem_atual())
    and ( (origem = 'api' and (select privado.origem_tem_escopo('notas_publicas:escrever')) and privado.integracao_alcanca(tarefa_id))
       -- REV-007: nota "de e-mail" só pela origem do tipo email.
       or (origem = 'email' and (select privado.origem_tipo()) = 'email' and privado.integracao_alcanca(tarefa_id))
       or (origem = 'sistema' and privado.integracao_criou(tarefa_id)) )
  );

drop policy if exists notas_privadas_select_integracao on public.notas_privadas;
create policy notas_privadas_select_integracao on public.notas_privadas
  for select to feedsm_integracao
  using ((select privado.origem_tem_escopo('notas_privadas:ler')) and privado.integracao_alcanca(tarefa_id));

drop policy if exists notas_privadas_insert_integracao on public.notas_privadas;
create policy notas_privadas_insert_integracao on public.notas_privadas
  for insert to feedsm_integracao
  with check (
    autor_id is null and origem_integracao_id = (select privado.origem_atual())
    and ( (origem = 'api' and (select privado.origem_tem_escopo('notas_privadas:escrever')) and privado.integracao_alcanca(tarefa_id))
       or (origem = 'sistema' and privado.integracao_criou(tarefa_id)) )
  );

-- Anexos.
drop policy if exists anexos_select_integracao on public.anexos;
create policy anexos_select_integracao on public.anexos
  for select to feedsm_integracao
  using (origem_integracao_id = (select privado.origem_atual())
         or (visibilidade = 'publica' and verificacao = 'limpo'
             and exists (select 1 from public.tarefas t where t.id = anexos.tarefa_id)));

drop policy if exists anexos_insert_integracao on public.anexos;
create policy anexos_insert_integracao on public.anexos
  for insert to feedsm_integracao
  with check (
    enviado_por is null and origem_integracao_id = (select privado.origem_atual())
    and verificacao = 'pendente'
    and caminho ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and split_part(caminho, '/', 2) = tarefa_id::text
    and privado.integracao_alcanca(tarefa_id)
    and ( (visibilidade = 'publica' and ((select privado.origem_tem_escopo('notas_publicas:escrever'))
                                        or (select privado.origem_tem_escopo('incidentes:escrever'))))
       or (visibilidade = 'interna' and (select privado.origem_tem_escopo('notas_privadas:escrever'))) )
  );

-- Filas de entrada da própria origem.
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['entregas_recebidas', 'eventos_recebidos', 'chaves_idempotencia', 'mensagens_email']
  loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_origem', v_tabela);
    execute format(
      'create policy %I on public.%I for all to feedsm_integracao '
      'using (origem_id = (select privado.origem_atual())) with check (origem_id = (select privado.origem_atual()))',
      v_tabela || '_origem', v_tabela);
  end loop;
end;
$$;

-- Autenticação por chave (RN-553 a RN-556). Recebe a chave em claro e grava
-- na transação a origem e a prova (REV-008): privado.origem_atual() confere o
-- hash da prova, de modo que gravar feedsm.origem_id à mão não basta.
drop function if exists public.integracao_autenticar(text, bytea);
create or replace function public.integracao_autenticar(p_prefixo text, p_chave text)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  select o.id into v_id from public.origens_integracao o
   where o.prefixo = p_prefixo and o.hash_chave = sha256(convert_to(coalesce(p_chave, ''), 'UTF8'))
     and o.modo_autenticacao in ('chave_api', 'token_cabecalho')
     and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now());
  if v_id is null then
    perform set_config('feedsm.origem_id', '', true);
    perform set_config('feedsm.origem_prova', '', true);
    return null;
  end if;
  perform set_config('feedsm.origem_id', v_id::text, true);
  perform set_config('feedsm.origem_prova', p_chave, true);
  update public.origens_integracao set ultimo_uso_em = now()
   where id = v_id and (ultimo_uso_em is null or ultimo_uso_em < now() - interval '1 minute');
  return v_id;
end;
$$;

-- Localiza webhook ou caixa de e-mail ativa; o servidor confere a assinatura.
create or replace function public.integracao_localizar_webhook(p_identificador text)
returns table (id bigint, tipo text, modo_autenticacao text, segredo_cifrado bytea, ips_permitidos cidr[])
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.tipo, o.modo_autenticacao, o.segredo_cifrado, o.ips_permitidos
  from public.origens_integracao o
  where (o.identificador_publico = p_identificador or lower(o.endereco_email) = lower(p_identificador))
    and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now());
$$;

-- Solicitante do registro: pessoa ativa pelo e-mail informado, senão o
-- solicitante padrão da origem (P-024, RN-551). Na origem de e-mail, só
-- remetente autenticado (DMARC pass alinhado, RN-578) vira a pessoa; os
-- demais ficam com o solicitante padrão e o endereço vai só como texto,
-- com o selo "remetente não verificado" (REV-015).
drop function if exists public.integracao_localizar_solicitante(text);
create or replace function public.integracao_localizar_solicitante(p_email text, p_remetente_verificado boolean)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.id from public.perfis p
      where lower(p.email) = lower(p_email) and p.ativo and p.anonimizado_em is null
        and (coalesce(p_remetente_verificado, false) or privado.origem_tipo() <> 'email')),
    (select o.solicitante_padrao_id from public.origens_integracao o where o.id = privado.origem_atual()))
  where privado.origem_atual() is not null;
$$;

-- registros:status: só estado, prioridade e datas.
create or replace function public.integracao_status_registro(p_numero text)
returns table (numero text, tipo text, estado text, prioridade text, criado_em timestamptz,
               atualizado_em timestamptz, resolvido_em timestamptz, fechado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.numero, t.tipo, t.estado, t.prioridade, t.criado_em, t.atualizado_em, t.resolvido_em, t.fechado_em
  from public.tarefas t
  where t.numero = upper(p_numero)
    and privado.origem_tem_escopo('registros:status') and privado.integracao_alcanca(t.id);
$$;

revoke execute on function public.integracao_autenticar(text, text), public.integracao_localizar_webhook(text),
  public.integracao_localizar_solicitante(text, boolean), public.integracao_status_registro(text)
  from public, anon, authenticated;
grant execute on function public.integracao_autenticar(text, text), public.integracao_localizar_webhook(text),
  public.integracao_localizar_solicitante(text, boolean), public.integracao_status_registro(text)
  to feedsm_integracao;
```

As políticas de `incidentes`, `requisicoes`, `itens_requisicao`, `notas_publicas` e `anexos` para a integração usam `exists (select 1 from public.tarefas ...)`: a subconsulta passa pela política `tarefas_select_integracao`, então a extensão e a nota pública só aparecem quando o registro aparece. Notas privadas não seguem esse atalho: exigem o escopo `notas_privadas:ler` explicitamente. Respostas da API nunca devolvem `respostas_sensiveis`, SCTASK nem colunas internas; isso é conferido no servidor além da RLS (CTRL-005).

### 8.4 Nota privada nunca vai para a saída

O texto de nota privada não entra em `fila_envios` nem em `entregas_webhook`. A camada estrutural é o serializador único de saída (CTRL-003, [../09-seguranca/controles-de-seguranca.md](../09-seguranca/controles-de-seguranca.md)), que monta a carga só de campos públicos e de `notas_publicas`. A camada de defesa no banco é o gatilho `privado.recusar_nota_privada_na_saida`, em `fila_envios` e `entregas_webhook`: a linha cujo corpo ou carga contenha o texto (12 caracteres ou mais, depois de normalizado) de uma nota privada da árvore do registro ou de registro vinculado fica no estado `bloqueada_nota_privada`, com `motivo_bloqueio` citando a nota pelo id, o conteúdo substituído por um aviso de retenção e nenhuma nova tentativa (REV-031). A gravação não falha: a ação de quem gerou o evento nunca é desfeita. O gatilho `privado.alertar_bloqueio_saida` avisa no app os coordenadores ativos do grupo atribuído do registro (sem coordenador ativo, os administradores), sem o texto da nota, e o painel técnico lista as linhas bloqueadas ([../10-system-design/filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md)). Linha bloqueada só pode ir a `descartado`; o gatilho ignora qualquer outra troca de estado ou de conteúdo. O gatilho não prova ausência de vazamento parcial ou reformulado; a prova por conteúdo fica no teste de CTRL-004.

## 9. Realtime

Fatos conferidos em 2026-12-05:

- Postgres Changes entrega `INSERT` e `UPDATE` só a quem pode ler a linha, mas "DELETE events are the exception, because Realtime can't apply RLS to them" ([supabase.com/docs/guides/realtime/postgres-changes](https://supabase.com/docs/guides/realtime/postgres-changes)).
- Broadcast e Presence com canal privado são autorizados por políticas em `realtime.messages`, com o helper `realtime.topic()`; o cliente abre o canal com `private: true`; a RLS de `realtime.messages` já vem ligada e a migração não deve repetir o `alter table ... enable row level security` ([supabase.com/docs/guides/realtime/authorization](https://supabase.com/docs/guides/realtime/authorization)).

Decisão: **nenhuma tabela do FeedSM entra na publicação de Postgres Changes no MVP.** O tempo real usa Broadcast em canais privados que levam só um sinal sem conteúdo (`{"evento":"atualizado","tarefa_id":48211}`); ao receber, a tela busca de novo pela API, com a RLS de sempre. Assim nenhum texto de nota trafega pelo Realtime e o problema do `DELETE` não existe.

| Tópico | Quem assina | Exemplo |
| --- | --- | --- |
| `tarefa:<id>` | quem passa em `pode_ver_tarefa(id)` | `tarefa:48211` |
| `fila:<grupo_id>` | membro do grupo | `fila:7` |
| `usuario:<uuid>` | a própria pessoa (notificações, feed) | `usuario:5b1e...` |
| `interno:<id>` | quem passa em `pode_ler_interno(id)`: sinal de nota privada e de evento interno, que não pode ir para `tarefa:<id>` porque o solicitante assina esse tópico e a simples existência do sinal revelaria a nota (SD-014, R-001) | `interno:48211` |

```sql
drop policy if exists realtime_assinar on realtime.messages;
create policy realtime_assinar on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (
      ( (select realtime.topic()) like 'tarefa:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.pode_ver_tarefa(split_part((select realtime.topic()), ':', 2)::bigint) )
      or ( (select realtime.topic()) like 'fila:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.eh_membro_do_grupo(split_part((select realtime.topic()), ':', 2)::bigint) )
      or ( (select realtime.topic()) like 'interno:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.pode_ler_interno(split_part((select realtime.topic()), ':', 2)::bigint) )
      or (select realtime.topic()) = 'usuario:' || (select auth.uid())::text
    )
    -- MFA por papel também no Realtime (REV-024): a política restritiva da
    -- seção 5.1 só cobre tabelas de public.
    and (select privado.mfa_satisfeito())
  );
-- Nenhuma política de insert: cliente não publica. Quem envia é o servidor.
```

Como o servidor envia o sinal (função de banco ou endpoint REST de Broadcast) fica **a verificar** em [supabase.com/docs/guides/realtime/broadcast](https://supabase.com/docs/guides/realtime/broadcast). A opção "Allow public access" das configurações do Realtime precisa ficar desligada para que só canais privados existam (mesma página de autorização).

## 10. Storage

### 10.1 Bucket `anexos` (privado)

Limite de 26.214.400 bytes (P-015) e lista de tipos de `parametros.anexo_tipos_permitidos`. Caminho `tarefas/<tarefa_id>/<uuid>.<ext>`, gerado pelo servidor, nunca pelo nome do arquivo.

Fato conferido: as políticas de `storage.objects` controlam upload, download, listagem e a **criação** de URL assinada; o download ou upload por URL assinada não confere política de novo, "because Storage checked the policies when it created the URL" ([supabase.com/docs/guides/storage/security/access-control](https://supabase.com/docs/guides/storage/security/access-control), conferido em 2026-12-05).

Decisão: o servidor cria as URLs assinadas **com o cliente do usuário** (token dele), nunca com a chave secret. Assim a política abaixo decide, e a URL de download vive 60 segundos.

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 26214400,
        array['application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'text/csv',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Ler o arquivo = conseguir ler a linha de anexos (a subconsulta passa pela RLS
-- de public.anexos) e o arquivo já ter passado no antivírus.
drop policy if exists storage_anexos_select on storage.objects;
create policy storage_anexos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'anexos'
    and exists (select 1 from public.anexos a where a.caminho = storage.objects.name and a.verificacao = 'limpo')
  );

-- Enviar = existir a linha pendente criada em nome desta pessoa.
drop policy if exists storage_anexos_insert on storage.objects;
create policy storage_anexos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'anexos'
    -- REV-030: mesmo padrão do check de public.anexos.caminho.
    and name ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and exists (select 1 from public.anexos a
                 where a.caminho = storage.objects.name and a.verificacao = 'pendente'
                   and a.enviado_por = (select auth.uid()))
  );
-- Sem update (sem upsert) e sem delete pelo cliente.
```

### 10.2 Bucket `marca` (público para leitura, P-030)

Logos, favicons e imagens de capa da instalação e dos portais. Imagem de vitrine não é dado pessoal. É o **único** bucket público; `anexos` nunca vira público.

| Regra | Valor |
| --- | --- |
| Leitura | pública (URL direta do CDN), só nas pastas `instalacao/` e `portais/<id>/` |
| Tamanho máximo | 2.097.152 bytes (2 MB, a capa); o limite de 512 KB do logo é verificado pela função de envio, porque o bucket só aceita um limite |
| Tipos aceitos | `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`, `image/x-icon` |
| Quem grava PNG, JPEG, WebP e ICO | administrador logado com `aal2`, pela própria sessão |
| Quem grava SVG | só o servidor, depois de sanitizar o arquivo (remover script, `foreignObject`, eventos e referências externas), com a chave secret, num job que confere o papel de administrador antes; SVG enviado pelo token do usuário é recusado pela política |
| Substituir e apagar | administrador, nas mesmas pastas |

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 2097152,
        array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/x-icon'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Listagem e download pela API (o CDN público não consulta política).
drop policy if exists storage_marca_select on storage.objects;
create policy storage_marca_select on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'marca' and (storage.foldername(name))[1] in ('instalacao', 'portais'));

drop policy if exists storage_marca_insert on storage.objects;
create policy storage_marca_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'marca'
    and (storage.foldername(name))[1] in ('instalacao', 'portais')
    and name ~ '^(instalacao|portais/[1-9][0-9]{0,17})/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
    and lower(name) ~ '\.(png|jpe?g|webp|ico)$'
    and (select privado.tem_papel('administrador'))
    and (select privado.mfa_satisfeito())
  );

drop policy if exists storage_marca_update on storage.objects;
create policy storage_marca_update on storage.objects
  for update to authenticated
  using (bucket_id = 'marca' and (select privado.tem_papel('administrador')) and (select privado.mfa_satisfeito()))
  with check (bucket_id = 'marca' and (storage.foldername(name))[1] in ('instalacao', 'portais')
              and name ~ '^(instalacao|portais/[1-9][0-9]{0,17})/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
              and lower(name) ~ '\.(png|jpe?g|webp|ico)$' and (select privado.tem_papel('administrador'))
              and (select privado.mfa_satisfeito()));

drop policy if exists storage_marca_delete on storage.objects;
create policy storage_marca_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'marca' and (select privado.tem_papel('administrador')) and (select privado.mfa_satisfeito()));
```

O limite de tamanho e a lista de tipos do bucket são conferidos pelo Storage no upload; a política acrescenta a extensão do nome e o formato do caminho.

**Formato do caminho (REV-030).** Em `anexos`, o check de `public.anexos.caminho` e as políticas de Storage só aceitam `tarefas/<id>/<nome>`: o segundo segmento é o id do próprio registro (de 1 a 18 dígitos, sem zero à esquerda) e o nome começa por letra ou dígito e só tem letras, dígitos, ponto, hífen e sublinhado, sem barra. Isso recusa o segmento `..`, a barra dupla, a barra inicial e o terceiro nível de pasta. Na `marca`, o mesmo vale para `instalacao/<nome>` e `portais/<id>/<nome>`. O comportamento do Supabase real é **a verificar com T6**: se a API do Storage normaliza ou recusa `..`, `//` e `/` inicial antes de gravar `storage.objects.name` (e, portanto, antes da política), e se `storage.foldername()` trata esses casos como o stub usado no ensaio local. A conferência do tipo pelo conteúdo (assinatura do arquivo) e a sanitização do SVG ficam no servidor.

### 10.3 Lote de demonstração no Storage (REV-029)

Em instalação mista, o perfil do lote não grava, troca nem apaga objeto fora do lote: na `marca`, nunca (o papel de administrador já não vale para ele, seção 5.15, e esta política é a checagem explícita); em `anexos`, só no caminho `tarefas/<id>/` de registro do lote. A leitura de `anexos` já depende da linha de `public.anexos`, filtrada pela seção 5.15.

```sql
drop policy if exists storage_demo_isolado_insert on storage.objects;
create policy storage_demo_isolado_insert on storage.objects
  as restrictive for insert to authenticated
  with check (
    not (select privado.perfil_demo_isolado())
    or (bucket_id = 'anexos'
        and case when name ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
                 then privado.tarefa_do_lote(split_part(name, '/', 2)::bigint)
                 else false end)
  );
drop policy if exists storage_demo_isolado_update on storage.objects;
create policy storage_demo_isolado_update on storage.objects
  as restrictive for update to authenticated
  using (
    not (select privado.perfil_demo_isolado())
    or (bucket_id = 'anexos'
        and case when name ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
                 then privado.tarefa_do_lote(split_part(name, '/', 2)::bigint)
                 else false end)
  );
drop policy if exists storage_demo_isolado_delete on storage.objects;
create policy storage_demo_isolado_delete on storage.objects
  as restrictive for delete to authenticated
  using (
    not (select privado.perfil_demo_isolado())
    or (bucket_id = 'anexos'
        and case when name ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'
                 then privado.tarefa_do_lote(split_part(name, '/', 2)::bigint)
                 else false end)
  );
```

## 11. Como testar

Os testes definitivos rodam na Fase 5 (QA) com `npm run test:integration` contra o Supabase local e, para os de API, com `curl` no projeto de preview, como manda a skill (CT-SEC-031 e CT-SEC-032). Os identificadores `CT-nnn` serão atribuídos na Fase 5; aqui ficam as linhas obrigatórias e o resultado do ensaio feito nesta fase.

### 11.1 Testes obrigatórios

| # | Tabela ou função | Teste | Esperado |
| --- | --- | --- | --- |
| 1 | todas | Sem login, `GET /rest/v1/<tabela>?select=*` com a chave publishable | Erro de permissão ou `[]`, exceto as tabelas de vitrine, que devolvem só linhas públicas |
| 2 | `tarefas` | Paridade: para cada pessoa de teste, comparar `select id from tarefas` com `select id from tarefas where privado.pode_ver_tarefa(id)`, com grupos em `nenhum`, `ler_atribuidos`, `atender_atribuidos` e `ler_todos` | Conjuntos idênticos |
| 3 | `tarefas` | Solicitante A lê, altera e cancela o INC de B pelo id | `[]` nas três; linha de B intacta |
| 4 | `tarefas` | Agente de "Infraestrutura" lê INC do "Service Desk N1" | `[]` |
| 5 | `tarefas` | Agente atribui o próprio INC a um grupo restrito de que não é membro | Recusado (`with check`) |
| 6 | `tarefas` | Solicitante insere INC com `responsavel_id` preenchido | Recusado |
| 7 | SCTASK | REQ0001024 com RITM0001311 (Ana) e RITM0001312 (Bruno); RITM0001311 com SCTASK de "Acessos" e SCTASK de "Redes"; Júlia, de "Acessos" | Vê a própria SCTASK e o RITM0001311 com as notas privadas; não vê RITM0001312, a linha da REQ, a SCTASK de "Redes" nem as notas dela; `cabecalho_requisicao` devolve número, solicitante e data; `resumo_tarefas_irmas` devolve só número, título, grupo, estado e etapa; não altera o RITM |
| 8 | `itens_requisicao` | Bruno, beneficiário do RITM0001312 | Vê o próprio RITM e o cabeçalho da REQ; não vê RITM0001311, a linha da REQ nem SCTASK |
| 9 | sensível | Registro sensível de RH: administrador sem ser do grupo RH; membro do grupo pai por herança; grupo com `ler_todos` | `[]` para os três; administrador vê só o resumo; auditor vê e gera linha em `acessos_dado_pessoal` |
| 10 | `notas_privadas` | Solicitante lê as notas privadas do próprio INC (direto, por embedding e por `meu_feed`) | `[]` nos três caminhos |
| 11 | `notas_privadas` | Solicitante insere nota privada no próprio INC | Recusado |
| 12 | `notas_privadas` | Aprovador do CHG0000412 lê notas privadas da mudança | `[]` |
| 13 | `notas_publicas` | Nota oculta pelo administrador, lida pelo solicitante | `[]`; agente do grupo ainda lê |
| 14 | `anexos` | Anexo interno de nota privada: solicitante lê a linha e pede URL assinada | `[]` e recusa ao criar a URL |
| 15 | `anexos` | Anexo com `verificacao = 'pendente'` pedido por outro participante | Recusa ao criar a URL |
| 16 | `storage.objects` | Upload em `tarefas/<id de registro alheio>/x.pdf` sem linha pendente | Recusado |
| 17 | `aprovacoes` | A chama `decidir_aprovacao` na aprovação de B | "aprovação não encontrada"; nada muda |
| 18 | `aprovacoes` | Delegado decide dentro e fora do período; aprovador do nível 2 tenta decidir antes do nível 1 | Aceito dentro; recusado fora e antes do nível |
| 19 | `eventos_atividade` | Evento `nota_privada` lido pelo solicitante | `[]` |
| 20 | `auditoria` | Agente lê auditoria; administrador lê linha sensível | `[]` nos dois |
| 21 | `auditoria` | `update`, `delete` e `truncate` com `service_role`, com o dono, na tabela e direto na partição | Recusados; contagem igual antes e depois |
| 22 | `papeis_usuario` | Agente insere `administrador` para si | Recusado (sem grant) |
| 23 | `perfis` | Usuário altera a própria coluna `ativo` ou `vip`; altera `tema` e `densidade` | Recusado; aceito |
| 24 | todas | Usuário desativado com JWT ainda válido | `[]` em todas as leituras na consulta seguinte |
| 25 | todas | Papel `agente` em `mfa_obrigatorio_papeis`, sessão `aal1` | `[]` e recusa de escrita; com `aal2`, normal |
| 26 | portal | Item publicado mas `publico_anonimo = false`, lido sem login | `[]` |
| 27 | portal | Item público num portal com `publico = false`; artigo com visibilidade `portal` ou em rascunho | `[]` |
| 28 | portal | `anon` lê `versoes_formulario`, `grupos`, `tarefas` ou coluna interna de item | Erro de permissão |
| 29 | `realtime.messages` | Solicitante assina `tarefa:<id de INC alheio>` e `fila:7` | Assinatura recusada |
| 30 | `vinculos_tarefas` | Solicitante do INC0004512 ligado ao PRB0000087 lista vínculos | `[]` (não vê o PRB) |
| 31 | integração | Origem sem `notas_privadas:ler` lê notas privadas de INC alcançado; origem com o escopo lê notas fora dos grupos alcançados | `[]` nos dois; com escopo e grupo alcançado, lê |
| 32 | integração | Origem cria INC em grupo não alcançado, com `origem_integracao_id` de outra origem ou sensível | Recusado nos três |
| 33 | integração | Origem suspensa, valor inválido em `feedsm.origem_id`, transação sem origem, hash errado | Nada aparece |
| 34 | saída | `fila_envios` ou `entregas_webhook` com o texto de uma nota privada do mesmo registro | Linha gravada com `estado = 'bloqueada_nota_privada'`, sem erro (REV-031) |
| 35 | lote de demonstração | Carregar e remover um lote | Registros somem; auditoria fica, marcada com `lote_demo_id` |
| 36 | `violacoes_sla` | Segunda justificativa; apagar violação fora de lote | Recusados |
| 37 | `storage.objects` | `anon` lista o bucket `marca`; administrador envia PNG e SVG; agente envia PNG | Só as pastas públicas; PNG aceito; SVG e agente recusados |
| 38 | `versoes_notas_privadas` | Nota privada editada e depois excluída; solicitante, administrador, agente do grupo e auditor leem as versões | Duas versões; só o agente e o auditor leem |
| 39 | `privado.somar_minutos_uteis` | Sexta 16h mais 240 min; 24x7; fora do expediente; virada de expediente; feriado na segunda; calendário sem horário | Segunda 10h; sábado 02h; começa no próximo expediente; terça 08h30; terça 12h; erro na hora |
| 40 | `relogios_sla` | Pausa por `aguardando_usuario`, retomada, reabertura, reclassificação de prioridade, `aguardando_fornecedor` | Consumido guardado e marco limpo na pausa; prazo recalculado na retomada (SD-118); reabertura retoma de onde parou (RN-316); reclassificação usa a definição nova e pode violar na hora (RN-321); fornecedor não pausa (RN-314) |
| 41 | `privado.avaliar_slas` | Rodar três vezes com o relógio passando de 50% e do prazo; rodar de novo; grupo sem coordenador | Um alerta, uma violação, um evento `sla_violado` interno; reexecução não repete; reatribui ao coordenador só se não houver responsável (RN-326) |
| 42 | `public.submeter_carrinho` | Carrinho com três beneficiários; item sem `pode_solicitar`; carrinho alheio; papel com MFA em `aal1` | Três RITM, um por beneficiário, com SCTASK do modelo; as três recusas sem REQ nem RITM pela metade |
| 43 | `realtime.messages` | Solicitante assina `interno:<id>` do próprio INC; agente do grupo; agente de outro grupo | Recusado; aceito; recusado |
| 44 | chat | Agente sem acesso assume pelo chat; não aprovador decide; origem que não é de chat chama; `authenticated` chama | Recusado nos quatro; claims da pessoa não ficam na transação |
| 45 | `slugs_antigos_portal` | Renomear o slug de portal público e resolver o antigo sem login | Slug antigo encontrado para o 301 (ADR 0026) |
| 46 | `violacoes_sla` | Administrador e coordenador leem violação de registro sensível (REV-001) | `[]`; agente do grupo restrito lê |
| 47 | aprovação | Solicitante membro do grupo aprovador submete; decide no app, como delegado e pelo chat (REV-002) | Sem APR para ele; substituição pela RN-415; as três decisões recusadas; aprovador sem vínculo decide |
| 48 | tarefa filha | Agente do RH cria ITASK sob INC sensível com `sensivel = false`; tira a marcação da filha; reclassifica o pai (REV-003) | Filha nasce sensível; administrador não lê; alteração isolada recusada; a filha segue o pai |
| 49 | catálogo | Item restrito a um grupo e portal com `publico_portal`, lidos e pedidos por quem está fora (REV-004, REV-005) | `[]` nos dois e recusa da submissão; membro do grupo vê |
| 50 | integração | Nota privada de SCTASK com `notas_privadas:ler`; nota "de e-mail" sem ser origem de e-mail; `feedsm.origem_id` sem prova; RITM sob REQ alheia (REV-006 a REV-008, REV-016) | Recusa ou `[]` em todos; os gêmeos com a origem certa passam |
| 51 | `tarefas` | Solicitante abre INC `resolvido`, P1, em grupo restrito ou com `incidente_grave`; `insert ... returning`; lê prioridade (REV-010, REV-011, REV-013) | Recusados; o `returning` funciona; prioridade só pela visão `tarefas_internas`, para quem atende |
| 52 | demonstração | Administrador do lote em instalação mista lê registros e perfis reais (REV-014) | `[]`; na instalação dedicada, lê |
| 53 | saída | Nota curta, versão anterior, nota da SCTASK na mensagem do RITM, HTML e caixa trocada (REV-017) | Bloqueados (REV-031); mensagem legítima com palavras da nota fica `pendente` |
| 54 | catálogo das políticas | Nenhuma política com `not exists` (REV-001, REV-004) | Zero políticas |

### 11.2 Isolamento de nota privada por canal

R-001 pede prova em todo caminho de saída. Cada linha é um teste que insere a nota privada "Senha do switch core: trocar amanhã" no INC0004512 e procura o texto do lado do solicitante.

| Canal | Como o texto poderia vazar | Teste e resultado esperado |
| --- | --- | --- |
| API REST direta | `GET notas_privadas` | `[]` (linha 10) |
| Embedding PostgREST | `tarefas?select=*,notas_privadas(*)` | Lista embutida vazia |
| Feed | `meu_feed()` e evento `nota_privada` | Evento invisível; nenhum `resumo` contém o texto |
| Auditoria | `antes` e `depois` com o corpo | `registrar_auditoria('corpo')` omite; busca do texto em `auditoria` devolve zero linhas |
| Notificação no app | `notificacoes_app.texto` | Regra de evento `nota_privada` só aceita destinatários internos (`responsavel`, `grupo_atribuido`, `coordenador`) e nunca e-mail (`ck_regras_nota_privada`, RN-580, REV-020); o aviso diz só "Nova nota privada em INC0004512". Teste: o solicitante não recebe notificação com o texto |
| E-mail, Slack, Teams | `fila_envios.corpo` | Serializador único (CTRL-003). A prova é o teste do canal: montar a mensagem de cada evento do registro e procurar o texto (CTRL-004). O gatilho `recusar_nota_privada_na_saida` é só defesa em profundidade: bloqueia a linha, sem desfazer a ação (REV-031), quando o texto normalizado (sem HTML; entidades nomeadas comuns e numéricas, decimais e hexadecimais, decodificadas, inclusive com zeros à esquerda e sem o ponto e vírgula final; sem caixa, acentos, caracteres de formato invisíveis; espaços Unicode, como U+00A0 e U+202F, e espaços repetidos reduzidos a um) contém uma das notas privadas ou versões anteriores de toda a árvore do registro (raiz, filhas, netas, o que inclui SCTASK irmãs) e dos registros vinculados a ela, a partir de 12 caracteres (REV-017, REV-028). No webhook, compara também os valores de texto da carga JSON, sem aspas nem escapes. Não pega paráfrase (inclusive marcação markdown no meio e homóglifo, como o "o" cirílico), trecho menor que a nota, nem nota de registro sem parentesco nem vínculo: comparar com todas as notas da instalação a cada mensagem custaria uma varredura por envio, desproporcional para uma defesa que não é a prova |
| Webhook de saída | `entregas_webhook.carga` | Não existe evento de nota privada na allowlist; o mesmo gatilho é defesa em profundidade, não prova |
| Integração de entrada | `GET /api/v1/.../notas` | Sem `notas_privadas:ler`, zero (linha 31) |
| E-mail para ticket (resposta) | Citação da conversa anterior no e-mail | Modelo cita só notas públicas |
| Busca global | `busca` de `notas_privadas` | Busca do solicitante passa pela RLS; zero resultados |
| Exportação (CSV, portabilidade LGPD) | Exportar "meus registros" | Exportação roda com o token do titular; arquivo sem o texto |
| Realtime | Postgres Changes ou Broadcast | Tabela fora da publicação; sinal sem conteúdo |
| Anexo da nota | URL assinada do anexo interno | Recusada (linha 14) |
| Ações pelo chat | "Ver detalhes" no Slack | Resposta montada como para o solicitante, sem nota privada |
| Relatórios | Painel operacional | Consultas de painel não leem `notas_privadas` |

### 11.3 Ensaio desta versão (resultado real)

Em 2026-12-05, [esquema-sql-inicial.sql](esquema-sql-inicial.sql) e todos os blocos SQL deste documento (21 na Fase 2, 22 depois da segunda rodada da revisão, 23 depois da terceira e da quarta) foram aplicados duas vezes seguidas, sem erro (para conferir que reexecutam), num Postgres 16.15 local com stubs mínimos: schema `auth` (`auth.uid()` e `auth.jwt()` lendo `request.jwt.claims`), `storage.buckets` e `storage.objects` com `storage.foldername()`, e `realtime.messages` com `realtime.topic()`. Depois rodou uma bateria com 15 pessoas de teste, 9 grupos (um restrito com grupo pai, um em `nenhum`, um em `ler_atribuidos`, um em `ler_todos`), uma REQ com dois RITMs e três SCTASK em grupos diferentes, uma ITASK de outro grupo, notas privadas no RITM pai, no RITM irmão, na SCTASK e na SCTASK irmã, quatro INC, um RITM sensível e quatro origens de integração. Na Fase 2 (system design SD-100 a SD-140 e ADRs 0020 a 0026) a mesma bateria foi refeita do zero, no mesmo dia, sobre o esquema novo (84 tabelas, 4 partições de auditoria, 0 tabelas sem RLS, 35 gatilhos de auditoria) e ganhou 87 verificações: calendários de expediente com feriado, um INC P4 e um RITM com relógio, um carrinho com três beneficiários, uma origem de chat com vínculo Slack e um portal renomeado. A configuração `feedsm_portugues` foi criada com `unaccent`, que estava disponível no Postgres local; sem a extensão, o esquema cria a configuração só com o radical português (busca sem tirar acento), como documentado em [modelo-de-dados.md](modelo-de-dados.md), seção 15. Depois da revisão independente de segurança ([../09-seguranca/revisao-independente-fases-1-e-2.md](../09-seguranca/revisao-independente-fases-1-e-2.md)), a bateria foi refeita do zero mais uma vez, no mesmo dia, com as correções, e ganhou 92 verificações (bloco 16): cada ataque provado pela revisora virou teste de regressão, quase sempre com um gêmeo positivo, para que uma correção que negasse tudo não passasse. Os testes dos três achados ALTO e do REV-004 foram rodados também contra o esquema e as políticas de antes da correção: os ataques passaram lá (por exemplo, `v001a`, `v002a`, `v002e`, `v003b`, `v003c` e `v004a` falham no esquema antigo) e são recusados no novo. O catálogo final tem as mesmas 84 tabelas, 4 partições, 0 tabelas sem RLS e 35 gatilhos de auditoria, mais a visão `tarefas_internas`. Na segunda rodada (reconfirmação da revisora, seção 7 do relatório), a bateria ganhou mais 25 verificações (bloco 17) com os ataques que ela deixou abertos (REV-005 em artigos, REV-014 em cinco políticas, REV-027 e REV-028), e as políticas ganharam um bloco SQL (seção 5.15). Os 25 testes também rodaram contra o esquema e as políticas de antes da segunda rodada: os 17 ataques passam lá e os 8 gêmeos continuam verdes. Na terceira rodada (seção 9 do relatório), a bateria ganhou mais 45 verificações (bloco 18) para REV-029, `servicos` no REV-014, os três desvios baratos do REV-028 e a RN-530, e as políticas ganharam o bloco do Storage (seção 10.3). Contra o esquema e as políticas de antes da terceira rodada, os 26 ataques passam e os outros 19 (gêmeos, controles e caminhos que a leitura isolada e os grants já fechavam) continuam verdes; `w014k` também passa a falhar lá, porque `servicos` saiu da lista de exceções. Update e delete de nota, anexo, vínculo e aprovação nem têm grant para `authenticated`; o teste `x029y` confere, como dono, por resumo de cada tabela e do Storage, que nenhuma linha real mudou. Os ensaios limpam `request.jwt.claims` antes de cada carga feita como dono, porque o gatilho `carimbar_lote_demo` leria a sessão do perfil do lote que ficou para trás. Para o insert de registro na fila real, o teste roda com `set constraints all immediate`, senão o esquema antigo aceitaria a linha e só a recusaria no commit, pelo gatilho de extensão. Na quarta rodada (seção 12 do relatório), a bateria ganhou mais 29 verificações (bloco 19) para o REV-030 (caminho de anexo e da `marca`), o resto do REV-028 (zeros à esquerda e referência sem ponto e vírgula) e o REV-031 (bloqueio no lugar da recusa, troca só de estado sem nova comparação, alerta só a perfis do lote do registro); as 18 verificações antigas que esperavam erro `42501` do gatilho de saída (`o1`, `o3`, `v017a` a `v017d`, `w028a` a `w028e`, `x028a` a `x028g`) passaram a exigir o estado `bloqueada_nota_privada`, e os 6 controles de falso positivo (`o2`, `o4`, `v017e`, `w028f`, `x028h`, `x028i`) passaram a exigir `pendente`, porque uma linha gravada e bloqueada também conta como "1 linha". A bateria e os ataques da revisora agora estão versionados em [`qa/banco/`](../../qa/banco/README.md) e rodam com um comando só, `qa/banco/rodar.sh`, que sobe um Postgres temporário, aplica o esquema e os 23 blocos duas vezes e devolve código de saída diferente de zero em qualquer falha. Contra o esquema e as políticas de antes da quarta rodada (commit 26cb1ed), a bateria fica em 425 de 464: falham as 18 antigas convertidas, porque lá o gatilho recusa com erro, e 21 das 29 novas, entre elas `y028f`, que chama o decodificador direto; as 8 novas que passam lá são os gêmeos e controles (`y030g`, `y030m`, `y028e`), a barra inicial e o upload sem linha pendente, que o `like 'tarefas/%'` e a política antiga já recusavam (`y030c`, `y030h`, `y030l`), `y031e`, que não acha alerta nenhum para conferir, e `y031i`, porque lá o gatilho nem disparava na troca de estado. Os ataques ficam em 122 de 141: falham as 19 sondas de saída, que lá saem com erro em vez de bloqueio. Depois, a pendência da RN-717 ganhou esquema e RLS (`configuracoes_kanban_grupo`, políticas em `limites_wip`, função `privado.coordena_grupo`, seção 5.12) e mais 15 verificações (`z717a` a `z717o`), no fim do bloco 19. Cada verificação grava passou ou falhou numa tabela de resultados; nada foi contado à mão.

**Resultado: 479 verificações da bateria, 479 passaram, 0 falharam** (186 da Fase 1, 87 da Fase 2, 92 da revisão independente, 25 da segunda rodada, 45 da terceira, 29 da quarta e 15 do quadro do grupo, RN-717). Os ataques da revisora, rodados em seguida no mesmo banco, somam mais 141 verificações, 141 passaram: 620 de 620 pelo `qa/banco/rodar.sh`, com código de saída 0. Saída das duas aplicações sem nenhuma linha `ERROR`. Duas verificações antigas mudaram de propósito. `a9` da Fase 2 esperava que `anon` recebesse da `public.saude()` o estado do SLA; agora confere só `banco_ok`, e o detalhe passou para `w027b` (administrador). E `m2` fazia a Paula, solicitante do RITM 2, aprovar a APR dele, que é exatamente a autoaprovação do REV-002; o aprovador passou a ser o Sérgio, sem vínculo com o pedido, e a tentativa da solicitante virou `v002e`.

| Bloco | Verificações | Passaram | O que cobre |
| --- | --- | --- | --- |
| Paridade da política de `tarefas` com `pode_ver_tarefa` | 15 | 15 | Uma por pessoa, inclusive os quatro níveis de RF-327 |
| (a) Agente da SCTASK e beneficiário | 31 | 31 | RITM irmão, SCTASK irmã e notas dela invisíveis; RITM pai e notas dele visíveis; colunas exatas das duas funções; gêmeos positivos (Igor vê o RITM irmão, Lucas vê a SCTASK irmã, Paula vê a REQ) |
| Agente da ITASK | 6 | 6 | Vê o INC pai e lê as notas privadas dele; não altera o pai nem escreve nota privada nele; o agente do INC altera a ITASK |
| Sensível | 13 | 13 | Administrador, grupo pai por herança e `ler_todos` não veem; RH e auditor veem; resumo para o administrador |
| Níveis por tipo (RF-327) | 9 | 9 | `ler_atribuidos` lê e não altera; `nenhum` não lê; `ler_todos` lê e não altera de outro grupo |
| Solicitante e nota privada | 9 | 9 | Nota privada recusada, junção vazia, autor pela sessão, preferências de perfil |
| (b) Papel `feedsm_integracao` | 34 | 34 | Sem escopo não lê nota privada; com escopo não lê fora dos grupos; criação, atualização e notas automáticas; recusas de grupo, origem forjada e sensível; autenticação por hash; auditoria com `ator_tipo = 'integracao'` |
| (c) Auditoria imutável | 12 | 12 | `update`, `delete` e `truncate` recusados como dono, na tabela e direto na partição `auditoria_2026`, e como `service_role`; contagem intacta; sem texto de nota |
| Lote de demonstração (P-029) | 3 | 3 | Auditoria marcada com `lote_demo_id` e mantida depois da remoção do lote |
| Violação de SLA | 6 | 6 | Uma justificativa só; sem exclusão fora de lote; leitura só por quem atende |
| Nota privada na saída | 5 | 5 | Gatilho em `fila_envios` e `entregas_webhook` (linha bloqueada desde a quarta rodada); allowlist de eventos |
| (d) `anon` e portal público | 9 | 9 | Só o portal público, só o item publicado e público, só o artigo publicado e público; erro de permissão no resto |
| Aprovação, MFA, desativado, Storage, Realtime | 16 | 16 | Inclui o bucket `marca` |
| Versões de nota (RN-364, RN-371) | 8 | 8 | Edição e exclusão de nota privada geram versão imutável, lida por quem lê a nota e pelo auditor, não pelo solicitante nem pelo administrador; auditoria sem o texto privado e com a versão anterior da nota pública |
| Integridade herdada | 10 | 10 | Estado derivado da REQ, respostas sensíveis e obrigatórias, extensão de outro tipo, base sem extensão, numeração acima de 7 dígitos, feed e Realtime |
| (Fase 2) Horas úteis | 10 | 10 | `somar_minutos_uteis` com fim de semana, 24x7, fora do expediente, virada de expediente e feriado; `minutos_uteis_entre`; calendário sem horário falha; `authenticated` não executa |
| (Fase 2) Relógio de SLA | 17 | 17 | Meta e prazo no nascimento, marco de 50%, pausa e retomada (SD-118), reabertura (RN-316), reclassificação (RN-321), `aguardando_fornecedor` não pausa (RN-314), eventos gravados pelos gatilhos de `tarefas` |
| (Fase 2) Avaliação, saúde e jobs | 16 | 16 | Alerta e violação uma vez só, evento `sla_violado` interno, vigia do tique (SD-108), recálculo por feriado novo, reatribuição ao coordenador (RN-326), `execucoes_job` pelo `pg_cron`, `public.saude()` por `anon` |
| (Fase 2) Carrinho | 16 | 16 | Três beneficiários geram três RITM com SCTASK do modelo; aprovação de nível 1; recusa sem `pode_solicitar`, carrinho alheio e MFA em `aal1`, sem deixar nada pela metade; `anon` não executa |
| (Fase 2) Realtime interno | 4 | 4 | `interno:<id>` negado ao solicitante e ao agente de outro grupo, aceito para o agente do grupo; `tarefa:<id>` segue para o solicitante |
| (Fase 2) Ações pelo chat | 11 | 11 | Assumir e aprovar com a permissão da pessoa vinculada, repetição idempotente (RN-592), recusas, claims restaurados, auditoria com `canal = 'slack'` |
| (Fase 2) Slug antigo de portal | 3 | 3 | Renomear guarda o antigo; `anon` resolve; slug reutilizado sai da lista |
| (Fase 2) Outbox, lembretes e jobs | 6 | 6 | `id_evento` e `despachado_em`, correlação malformada vira nula, `lembretes_enviados` idempotente, aviso novo em `fila_envios`, índices únicos de `execucoes_job` |
| (Fase 2) Busca sem acento | 4 | 4 | Solicitante acha o próprio INC sem acento e não alcança nota privada; agente acha; pesos A e B |
| (Revisão) REV-001 violação de SLA de sensível | 4 | 4 | Administrador e coordenador não leem; agente do grupo restrito lê; nenhuma política do catálogo usa `not exists` |
| (Revisão) REV-002 autoaprovação | 10 | 10 | Solicitante fora do grupo aprovador; grupo vazio vai ao substituto; gestor do beneficiário que é o solicitante vai ao gestor dele, com o motivo; recusa no app, como delegado e pelo chat; aprovador sem vínculo decide |
| (Revisão) REV-003 tarefa filha de sensível | 7 | 7 | Filha herda sensível, grupo restrito e lista; administrador não lê; agente da filha lê e atende; alteração isolada recusada; reclassificação do pai propaga nos dois sentidos |
| (Revisão) REV-004 e REV-005 catálogo e portal | 7 | 7 | Item restrito e versão invisíveis para quem está fora; portal com público e item dele invisíveis e submissão recusada; gêmeos para os membros |
| (Revisão) REV-006 a REV-008, REV-015, REV-016 integração | 15 | 15 | Nota privada de SCTASK e status de SCTASK fora do alcance; nota "de e-mail" só pela origem de e-mail; origem sem prova ou com prova errada não vale; remetente não verificado vira o solicitante padrão; RITM só sob REQ da própria origem |
| (Revisão) REV-009 chat | 5 | 5 | Workspace errado recusado; aprovação que exige justificativa fora do chat e sem comentário no app; assinaturas antigas removidas |
| (Revisão) REV-010, REV-011, REV-013 `tarefas` | 11 | 11 | INC do portal só em `novo`, com prioridade da matriz e extensão padrão; `insert ... returning` funciona; prioridade e motivo do ajuste fora do alcance do solicitante e lidos por quem atende pela visão interna |
| (Revisão) REV-012 privilégio padrão | 2 | 2 | Função nova em `public` e em `privado` não nasce executável por `anon` |
| (Revisão) REV-014 demonstração | 4 | 4 | Administrador do lote em instalação mista não lê registro nem perfil real; lê o lote; na dedicada, lê tudo |
| (Revisão) REV-017 saída | 5 | 5 | Nota curta, versão anterior, nota da SCTASK filha e HTML bloqueados; controle de falso positivo |
| (Revisão) REV-018 a REV-024, REV-026 | 22 | 22 | Auditoria pela sensibilidade atual; sem participante solicitante em SCTASK; regras de notificação; eventos de vínculo e de anexo; anexo interno fora da auditoria do administrador; ligações do portal público; MFA no Realtime e na marca; título da REQ com item sensível |
| (Segunda rodada) REV-005 artigos | 4 | 4 | Artigo `portal` e `publico` ligado só ao portal restrito invisível para quem está fora do público, inclusive a ligação; membro do público lê |
| (Segunda rodada) REV-014 lote em todas as tabelas | 12 | 12 | Administrador do lote com `aal2` não lê auditoria, violações, papéis, membros, execuções, relógios, extensões, grupos e portais reais; lê os próprios papéis e o INC do lote; administrador real segue lendo; instalação dedicada sem filtro; teste de catálogo e prova de que ele acusa tabela nova sem filtro |
| (Segunda rodada) REV-027 saúde | 3 | 3 | `anon` e solicitante recebem só `banco_ok`; administrador recebe fila e SLA |
| (Segunda rodada) REV-028 saída | 6 | 6 | Nota sem acento, com U+200B, de SCTASK irmã, de SCTASK de outro RITM do pedido e de registro vinculado bloqueadas; mensagem legítima sem acento passa |
| (Terceira rodada) REV-029 papel e escrita do lote | 29 | 29 | Administrador do lote sem `administrador` e `auditor`, sem resumo de sensíveis, sem detalhe de saúde, sem gravar nem apagar na `marca`; agente do lote, membro de grupo real, não insere, altera nem apaga registro, nota, nota privada, vínculo, anexo, aprovação nem objeto do Storage real, não cria INC na fila real, não submete carrinho de portal real nem decide APR real; dono confere que nada real mudou e que tudo o que o lote gravou está no lote; gêmeos: INC, nota, anexo e upload no lote, carrinho do portal do lote, APR do lote, instalação dedicada; catálogo de escrita e do Storage |
| (Terceira rodada) REV-014 `servicos` | 4 | 4 | Perfil do lote não lê serviço com dono real e lê o sem dono; pessoa real lê; catálogo acusa coluna de pessoa em tabela sem filtro do lote |
| (Terceira rodada) REV-028 desvios baratos | 9 | 9 | Webhook com aspas e com quebra de linha, entidade nomeada, decimal e hexadecimal, U+00A0 e U+202F bloqueados; entidades inválidas e webhook legítimo passam |
| (Terceira rodada) RN-530 portal | 3 | 3 | Portal restrito não vira público; portal público não ganha público restrito; edição normal segue |
| (Quarta rodada) REV-030 caminho | 13 | 13 | Anexo com `..`, barra dupla, barra inicial, terceiro nível, pasta de outro registro e id com zero à esquerda recusado pelo check; perfil do lote não grava objeto com `..`; as seis políticas de Storage exigem o formato; `marca` com `..`, barra dupla e barra inicial recusada; gêmeos aceitos em `anexos` e na `marca` |
| (Quarta rodada) REV-028 resto | 6 | 6 | Entidade decimal e hexadecimal com zeros à esquerda e sem ponto e vírgula bloqueadas; decodificador chamado direto; referência longa, só de zeros ou incompleta não derruba mensagem legítima |
| (Quarta rodada) REV-031 bloqueio | 10 | 10 | Nota pública e linha da fila gravadas na mesma transação; motivo pelo id, sem o texto; linha bloqueada não volta para a fila nem troca o conteúdo; alerta só à coordenadora do grupo, sem o texto; webhook com carga retida; descarte pelo painel; coluna `motivo_bloqueio` nas duas tabelas; troca só de estado não bloqueia linha já gravada; sem coordenador, alerta aos administradores reais e não ao do lote |
| (Quarta rodada) RN-717 quadro do grupo | 15 | 15 | Coordenador grava raia padrão, colunas e WIP do próprio grupo; coluna fora da lista recusada; membro comum lê e não grava; coordenador de outro grupo não lê nem grava, e grava o próprio (gêmeo); solicitante não lê; administrador ajusta qualquer grupo; perfil do lote posto como coordenador de grupo real não lê nem grava, e grava o quadro do grupo do lote (gêmeo); valores intactos e mudanças na auditoria. Sem as duas tabelas na restritiva da seção 5.15, falham `z717l`, `z717m`, `z717o` e os dois testes de catálogo (`w014k`, `x029t`) |
| (Ataques da revisora) `qa/banco/ataques/` | 141 | 141 | `ataques.sql` a `ataques4.sql`, prefixos R, S e T, mantidos à parte com as correções de teste que a revisora apontou (R001c, R003g, R014e, R014g, S014e) e outras (R005b, R008d, S014a, T029e; ver [`qa/banco/README.md`](../../qa/banco/README.md)). As sondas de saída (R017, S028, T028), que só imprimiam linhas afetadas, viraram verificações do estado gravado, porque com o bloqueio uma linha gravada e bloqueada também conta como uma linha |

Três defeitos apareceram no ensaio e foram corrigidos antes desta versão, além de duas lacunas de regra: o agente da ITASK e da PTASK não via o registro pai, como pedem incidentes.md e problemas.md (ganhou o ramo e a função `atende_tarefa_filha`); e RN-364 e RN-371 pedem a versão anterior da nota na trilha, enquanto a auditoria omite o corpo de nota privada (a versão passou a ir para `versoes_notas_privadas`, e a auditoria de nota pública passou a guardar o corpo):

1. O gatilho `privado.recusar_nota_privada_na_saida` usava uma expressão `case` que citava `new.assunto` e `new.carga` juntas; em plpgsql isso falha na tabela que não tem uma das colunas. Passou a ter um ramo por tabela.
2. A restrição `ck_origens_escopo_sensivel` cobria só `notas_privadas:ler`; a RN-558 trata `notas_privadas:escrever` com o mesmo cuidado, e a restrição passou a cobrir os dois.
3. O ensaio mostrou que, se a conexão de integração carregasse um JWT de pessoa, o gatilho `definir_autor` preencheria `autor_id` e as políticas de integração (que exigem `autor_id is null`) negariam. O comportamento é o desejado (falha fechada); fica registrado que a conexão de integração nunca envia `request.jwt.claims`.

Na Fase 2 o ensaio achou um defeito e duas armadilhas de teste:

4. A semente marcava `aguardando_fornecedor` com `pausa_sla = true`, contra RN-314 (espera por fornecedor não pausa). Passou a `false`.
5. Uma função volátil chamada no mesmo comando que confere o resultado não enxerga as linhas que ela mesma inseriu (instantâneo do comando). A bateria guarda o retorno primeiro e confere depois; o código de produção que chamar `avaliar_slas` e ler o efeito deve fazer o mesmo.
6. `feedsm_integracao` não tem `usage` no schema `auth`; a verificação de que os claims foram restaurados lê `current_setting('request.jwt.claims')` direto.

Na rodada da revisão, a reprodução no esquema antigo pegou uma armadilha na própria bateria: buscar o id de um registro por subconsulta já sob o papel testado devolve nulo quando a pessoa não enxerga o registro, e o teste passaria sem provar nada. Os ids passaram a ser lidos antes, como dono.

Limites do ensaio: os stubs não reproduzem o Supabase inteiro (PostgREST, Storage real, Realtime real, hook de token). Nada disso foi testado contra um projeto Supabase real: fica para a Fase 4, com os `curl` de CT-SEC-031 e CT-SEC-032. A bateria está versionada em `qa/banco/` desde a quarta rodada; a Fase 5 a transforma em testes de integração contra o Supabase local.

## 12. Desempenho da RLS e mitigação

Porte D-003: cerca de 100 usuários simultâneos, até 50 agentes, por volta de 66 mil registros por ano (estimativa em [modelo-de-dados.md](modelo-de-dados.md), seção 16).

| Risco | Mitigação |
| --- | --- |
| Função chamada por linha em listas grandes | Atalhos com initPlan na política de `tarefas` (fila do grupo e telas do administrador); `pode_ver_tarefa` só para o que sobra. Listas paginadas com no máximo 100 linhas. |
| `auth.uid()` avaliado por linha | Sempre `(select auth.uid())`, `(select privado.acessos_atribuidos('ler'))` e `(select privado.origem_atual())`, o que vira initPlan, como recomenda a página de RLS do Supabase ([supabase.com/docs/guides/database/postgres/row-level-security](https://supabase.com/docs/guides/database/postgres/row-level-security)). |
| Lista de pares `grupo:tipo` | No máximo grupos da pessoa vezes 10 tipos, calculada uma vez por consulta. |
| Subconsultas de participantes e membros | Índices `idx_participantes_usuario (usuario_id, tarefa_id)`, `idx_membros_grupo_usuario (usuario_id, grupo_id)`, chave primária `(tarefa_id, usuario_id, papel)`. |
| Contagens de painel sobre a base inteira | Funções de painel `security definer` que conferem o papel e agregam por grupo, em vez de `count(*)` passando pela RLS linha a linha. |
| Funções marcadas incorretamente como VOLATILE | Todas as auxiliares são `STABLE`: o planejador pode reaproveitar o resultado dentro da consulta. |
| Cache por sessão | Não há cache de sessão no Postgres com o pooler em modo transação. O "cache" é o initPlan por consulta. Se as medições da Fase 4 mostrarem gargalo, a alternativa é materializar `meus_grupos` num claim do JWT, aceitando a defasagem até a renovação do token, decisão que exigiria ADR. |
| Gatilho de nota privada na saída | Uma busca por `strpos` nas notas privadas do mesmo registro, por linha da fila; um registro tem poucas notas. Índice `idx_notas_privadas_tarefa`. |
| RLS do Realtime na entrada do canal | Tópico com id direto e uma chamada de função por assinatura. |

Meta a medir na Fase 4: fila de um grupo com 25 linhas em menos de 150 ms no banco com 300 mil registros (`explain analyze` com o papel `authenticated` e claims simulados).

## 13. Critérios de aceite

**Dado** o INC0004512 aberto por Mariana Souza com a nota privada "Verificar logs do firewall FW-SP-02" escrita por Carlos Lima (Service Desk N1),
**Quando** Mariana abre o registro no portal, consulta o feed e recebe o e-mail de atualização,
**Então** nenhuma das três saídas contém o texto da nota, e o evento aparece para Carlos como "Nota privada adicionada por Carlos Lima".

**Dado** a REQ0001024 com RITM0001311 (acesso ao ERP para Ana Ribeiro) e RITM0001312 (notebook para Bruno Alves), e o RITM0001311 com a SCTASK0002047 de "Acessos e Identidade" e a SCTASK0002048 de "Redes",
**Quando** Júlia Castro, agente de "Acessos e Identidade", abre a SCTASK0002047,
**Então** ela vê o RITM0001311 inteiro com as notas privadas dele, o cabeçalho da REQ0001024 (número, solicitante e data) e a SCTASK0002048 só com número, título, grupo, estado e etapa; o RITM0001312 e as notas privadas da SCTASK0002048 não aparecem nem por acesso direto ao id.

**Dado** o administrador Rafael Nunes, que não é membro do grupo "RH Confidencial",
**Quando** ele busca o RITM0001400 (desligamento, item sensível),
**Então** a busca não devolve o registro, a lista de sensíveis do painel mostra só número, tipo, estado e grupo, e a auditoria de configuração continua acessível a ele.

**Dado** a chave "Integração ERP" com o escopo `incidentes:ler`, sem `notas_privadas:ler`, e o grupo "Service Desk N1",
**Quando** a rota de integração consulta as notas do INC0004512 pelo papel `feedsm_integracao`,
**Então** o banco devolve só as notas públicas; com `notas_privadas:ler` concedido, devolve também as privadas desse INC e continua sem devolver as de registros de "Infraestrutura".

**Dado** a instalação com `mfa_obrigatorio_papeis = {administrador, agente}`,
**Quando** um agente entra só com senha (`aal1`) e chama a API REST de `tarefas`,
**Então** recebe `[]` e o app o leva à tela de cadastro do segundo fator.

**Dado** o item "Solicitar crachá" publicado, marcado como público e associado ao portal público "Atendimento Facilities",
**Quando** um visitante sem login abre o portal e depois desmarca-se a opção pública do portal,
**Então** primeiro vê nome e descrição do item, sem as variáveis, e depois da mudança recebe lista vazia.

**Dado** um lote de demonstração carregado e depois removido pelo administrador,
**Quando** o auditor abre a auditoria com o filtro "incluir demonstração",
**Então** as linhas do lote continuam lá, marcadas com o lote, e nenhuma operação de `update`, `delete` ou `truncate` na auditoria é aceita, nem pelo dono do banco.
