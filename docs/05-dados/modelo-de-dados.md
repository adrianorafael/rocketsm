# Modelo de dados do FeedSM

Este documento descreve o modelo de dados do FeedSM: entidades, relações, decisões de modelagem (herança da Task, notas públicas e privadas, numeração, auditoria, feed, SLA, integrações, modo demonstração), índices principais, estimativa de volume e o dicionário de dados completo, tabela por tabela. A fonte executável é [esquema-sql-inicial.sql](esquema-sql-inicial.sql), rascunho da Fase 1 que já roda em ordem num Postgres 16 com os schemas do Supabase simulados; as políticas de acesso estão em [politicas-rls.md](politicas-rls.md) e a retenção em [retencao-e-lgpd.md](retencao-e-lgpd.md). Este documento não tem faixa de IDs própria no README de controle: as decisões são citadas pelo nome da seção e pelas premissas `P-nnn` e decisões `D-nnn`. Tudo aqui é **MVP**, salvo marcação contrária.

## 1. Convenções

| Convenção | Regra | Origem |
| --- | --- | --- |
| Nomes | Tabelas no plural em `snake_case` português, colunas no singular, nomes técnicos do glossário (`item_requisicao`, `tarefa_catalogo`, `em_espera`) | [glossário](../00-controle/glossario.md) |
| Chaves | `bigint generated always as identity`; pessoas por `uuid`, o mesmo de `auth.users` | skill, `schema.sql.template` |
| Domínios | `text` com `check` ou tabela de domínio com FK; nunca `enum` | skill, regra 6 do template |
| Datas | `timestamptz` em UTC; o fuso de exibição vem de `instalacao.fuso` e `perfis.fuso` | P-014 |
| RLS | Ligada logo depois de cada `create table`; nenhuma tabela de `public` sem ela (85 tabelas desde a RN-717; 84 e 4 partições conferidas no catálogo) | P13 da skill |
| Funções | Auxiliares e gatilhos `security definer` no schema `privado`, fora da Data API, com `set search_path = ''` | skill, R5 |
| Single-tenant | Sem `tenant_id`: cada empresa tem projeto Supabase próprio | D-022 |
| Senha | Nunca no app: `auth.users` guarda a credencial; `perfis` guarda o resto | linha de base P3 |
| Exclusão | Registros de atendimento não são apagados: são cancelados, e o titular é anonimizado | [retencao-e-lgpd.md](retencao-e-lgpd.md) |

## 2. Diagramas entidade e relacionamento

Os diagramas estão divididos por área para caber na leitura. Atributos mostrados são os que explicam a relação; a lista completa está no dicionário (seção 18).

### 2.1 Registros: base e extensões

```mermaid
erDiagram
  tarefas ||--o| requisicoes : "estende (REQ)"
  tarefas ||--o| itens_requisicao : "estende (RITM)"
  tarefas ||--o| tarefas_catalogo : "estende (SCTASK)"
  tarefas ||--o| incidentes : "estende (INC)"
  tarefas ||--o| problemas : "estende (PRB)"
  tarefas ||--o| mudancas : "estende (CHG)"
  tarefas ||--o| tarefas_mudanca : "estende (CTASK)"
  tarefas ||--o{ tarefas : "pai_id"
  tarefas }o--|| estados_por_tipo : "tipo, estado"
  tarefas }o--o| motivos_espera : "motivo_espera"
  tarefas }o--o| motivos_cancelamento : "motivo_cancelamento_id"
  incidentes }o--o| codigos_resolucao : "codigo_resolucao"
  tarefas ||--o{ grupos_sensiveis_tarefa : "acesso sensivel"
  tarefas }o--o| origens_integracao : "origem_integracao_id"
  tarefas ||--o{ participantes_tarefa : "participantes"
  tarefas ||--o{ vinculos_tarefas : "origem"
  tarefas ||--o{ vinculos_tarefas : "destino"
  itens_requisicao ||--o{ respostas_sensiveis : "cifradas"
  itens_requisicao }o--|| versoes_formulario : "versao usada"
  tarefas_catalogo }o--o| etapas_modelo_tarefas : "gerada por"
  problemas }o--o| artigos : "erro conhecido"
  tarefas {
    bigint id PK
    text numero UK
    text tipo
    bigint pai_id FK
    text estado
    text prioridade
    uuid solicitante_id FK
    bigint grupo_atribuido_id FK
    uuid responsavel_id FK
    boolean sensivel
    bigint grupo_restrito_id FK
    text canal_abertura
    smallint reatribuicoes
    smallint reaberturas
    boolean prioridade_ajustada
    uuid lote_demo_id FK
  }
  incidentes {
    bigint id PK
    text tipo "sempre incidente"
    boolean incidente_grave
    text chave_correlacao
  }
  itens_requisicao {
    bigint id PK
    bigint item_catalogo_id FK
    uuid beneficiario_id FK
    jsonb respostas
  }
```

ITASK e PTASK não têm extensão: todas as colunas deles estão na base (seção 3).

### 2.2 Pessoas, papéis e grupos

```mermaid
erDiagram
  auth_users ||--|| perfis : "mesmo id"
  perfis ||--o{ papeis_usuario : "tem"
  perfis ||--o{ membros_grupo : "participa"
  grupos ||--o{ membros_grupo : "tem"
  grupos ||--o{ grupos : "pai_id (um nivel)"
  grupos ||--o{ acessos_grupo_tipo : "nivel por tipo (RF-327)"
  grupos }o--o| calendarios : "calendario_id"
  grupos }o--o| definicoes_sla : "SLA padrao"
  perfis ||--o{ delegacoes : "delega"
  perfis }o--o| perfis : "gestor_id"
  perfis ||--o{ identidades_externas : "Slack, Teams"
  perfis {
    uuid id PK
    text nome
    text email
    uuid gestor_id FK
    boolean ativo
    timestamptz anonimizado_em
  }
  papeis_usuario {
    uuid usuario_id PK
    text papel PK
  }
  grupos {
    bigint id PK
    text finalidade
    bigint pai_id FK
    boolean visivel_para_grupo_pai
    boolean restrito
    text canal_chat
  }
  acessos_grupo_tipo {
    bigint grupo_id PK
    text tipo PK
    text nivel
  }
```

### 2.3 Portais, catálogo, formulários e carrinho

```mermaid
erDiagram
  portais ||--o{ categorias_catalogo : "organiza"
  portais ||--o{ itens_catalogo_portais : "exibe"
  itens_catalogo ||--o{ itens_catalogo_portais : "aparece em"
  categorias_catalogo ||--o{ itens_catalogo : "agrupa"
  itens_catalogo ||--o{ variaveis_item : "rascunho"
  itens_catalogo ||--o{ versoes_formulario : "publica"
  itens_catalogo ||--o{ acessos_item_catalogo : "quem ve e pede"
  itens_catalogo }o--o| modelos_tarefas : "usa"
  itens_catalogo ||--o{ grupos_acesso_sensivel : "acesso sensivel"
  itens_catalogo ||--o{ niveis_aprovacao : "aprovacao em serie"
  niveis_aprovacao ||--o{ regras_aprovacao : "quem aprova"
  modelos_tarefas ||--o{ etapas_modelo_tarefas : "etapas"
  portais ||--o{ publico_portal : "publico"
  portais ||--o{ slugs_antigos_portal : "redireciona 301"
  perfis ||--o{ carrinhos : "monta"
  carrinhos ||--o{ itens_carrinho : "contem"
  itens_carrinho }o--|| versoes_formulario : "respostas para"
  portais ||--o{ artigos_portais : "publica"
  artigos ||--o{ artigos_portais : "aparece em"
  itens_catalogo {
    bigint id PK
    boolean publicado
    boolean publico_anonimo
    boolean sensivel
    boolean disponivel_api
    bigint grupo_padrao_id FK
    bigint versao_formulario_atual_id FK
  }
  versoes_formulario {
    bigint id PK
    integer versao
    jsonb definicao
  }
```

### 2.4 Conversa, anexos, aprovações e feed

```mermaid
erDiagram
  tarefas ||--o{ notas_publicas : "conversa"
  tarefas ||--o{ notas_privadas : "interno"
  tarefas ||--o{ anexos : "arquivos"
  notas_publicas ||--o{ anexos : "anexo publico"
  notas_privadas ||--o{ anexos : "anexo interno"
  notas_privadas ||--o{ versoes_notas_privadas : "versao anterior"
  tarefas ||--o{ aprovacoes : "APR"
  perfis ||--o{ aprovacoes : "aprovador"
  regras_aprovacao ||--o{ aprovacoes : "gerou"
  tarefas ||--o{ eventos_atividade : "linha do tempo"
  perfis ||--o{ notificacoes_app : "recebe"
  tarefas ||--o{ fila_envios : "e-mail, Slack, Teams"
  notas_publicas ||--o{ fila_envios : "origem do texto"
  tarefas ||--o{ entregas_webhook : "webhook"
  modelos_mensagem ||--o{ fila_envios : "modelo"
  modelos_mensagem ||--o{ regras_notificacao : "usa"
  eventos_atividade {
    bigint id PK
    bigint tarefa_id FK
    text tipo_evento
    text visibilidade
    text resumo
    uuid id_evento UK
    timestamptz despachado_em
  }
  lembretes_enviados {
    text chave PK
    timestamptz enviado_em
  }
  anexos {
    bigint id PK
    text visibilidade
    text caminho UK
    text verificacao
  }
```

### 2.5 SLA, kanban e visões

```mermaid
erDiagram
  calendarios ||--o{ horarios_expediente : "expediente"
  calendarios ||--o{ feriados : "feriados"
  calendarios ||--o{ definicoes_sla : "conta em"
  definicoes_sla ||--o{ regras_escalonamento : "escala"
  definicoes_sla ||--o{ relogios_sla : "instancia"
  tarefas ||--o{ relogios_sla : "relogios"
  relogios_sla ||--o| violacoes_sla : "violacao"
  perfis ||--o{ visoes_salvas : "dono"
  grupos ||--o{ limites_wip : "WIP"
  estados_por_tipo ||--o{ limites_wip : "coluna"
  grupos ||--o| configuracoes_kanban_grupo : "quadro do grupo"
  relogios_sla {
    bigint id PK
    text estado
    timestamptz prazo_em
    integer meta_minutos
    integer consumido_minutos
    timestamptz ultimo_reinicio_em
    timestamptz proximo_marco_em
    boolean precisa_recalculo
  }
```

### 2.6 Integrações

```mermaid
erDiagram
  origens_integracao ||--o{ mapeamentos_integracao : "mapeia"
  origens_integracao ||--o{ grupos_origem_integracao : "grupos alcancados"
  origens_integracao ||--o{ entregas_recebidas : "fila bruta"
  origens_integracao ||--o{ eventos_recebidos : "alertas"
  origens_integracao ||--o{ chaves_idempotencia : "idempotencia"
  origens_integracao ||--o{ tarefas : "abriu"
  eventos_recebidos }o--o| tarefas : "tarefa_id"
  tarefas ||--o{ mensagens_email : "thread"
  webhooks_saida ||--o{ entregas_webhook : "entregas"
  origens_integracao ||--o| instalacoes_slack : "app do Slack"
  perfis ||--o{ identidades_externas : "conta no chat"
  origens_integracao {
    bigint id PK
    text tipo
    text prefixo UK
    bytea hash_chave UK
    text_array escopos
    text estado
    uuid responsavel_id FK
    uuid solicitante_padrao_id FK
  }
  eventos_recebidos {
    bigint id PK
    text chave_deduplicacao
    text estado
    integer ocorrencias
    timestamptz visto_em
  }
```

### 2.7 Auditoria, LGPD, instalação e demonstração

```mermaid
erDiagram
  auditoria {
    bigint id PK
    timestamptz criado_em PK
    uuid ator_id
    text ator_tipo
    text tabela
    text operacao
    jsonb antes
    jsonb depois
    uuid lote_demo_id
    text canal
    uuid id_correlacao
  }
  execucoes_job {
    bigint id PK
    text nome
    timestamptz inicio_em
    text resultado
    text gatilho
    text chave_execucao
    jsonb detalhes
  }
  acessos_dado_pessoal {
    bigint id PK
    uuid leitor_id
    bigint origem_integracao_id
    uuid titular_id
    text recurso
  }
  perfis ||--o{ solicitacoes_titular : "pede"
  lotes_demo ||--o{ tarefas : "marca"
  lotes_demo ||--o{ perfis : "marca"
  instalacao {
    boolean id PK
    text fuso
    text_array mfa_obrigatorio_papeis
    smallint retencao_registros_anos
    boolean modo_demo_ativo
    bigint grupo_padrao_atendimento_id FK
    bigint grupo_cab_padrao_id FK
  }
```

`auditoria` e `acessos_dado_pessoal` não têm chave estrangeira de propósito (seção 9).

## 3. Herança da Task (P-003)

**Decisão: tabela base `tarefas` com as colunas comuns e uma tabela de extensão 1:1 por tipo que tem colunas próprias, com chave primária compartilhada.** Confirma P-003.

| Critério | Base + extensões 1:1 (escolhida) | Tabela única com colunas de todos os tipos | Tabelas independentes por tipo |
| --- | --- | --- | --- |
| Fila, kanban, busca, SLA e feed sobre todos os tipos | Uma consulta em `tarefas` | Uma consulta | `union all` de nove tabelas em toda tela |
| Colunas esparsas | Nenhuma: cada coluna específica mora no tipo dela | Dezenas de colunas nulas na maior parte das linhas (planos de mudança num INC) | Nenhuma |
| `not null` e `check` por tipo | Naturais na extensão (`mudancas.tipo_mudanca not null`) | Viram `check (tipo <> 'mudanca' or tipo_mudanca is not null)` em série | Naturais |
| Chave estrangeira para "um registro qualquer" (notas, anexos, aprovações, vínculos, SLA) | Uma FK para `tarefas.id` | Uma FK | Impossível sem coluna polimórfica sem FK |
| RLS | Uma regra central (`pode_ver_tarefa`), reaproveitada pelas filhas | Uma regra | Nove conjuntos de políticas para manter iguais |
| Custo | Um `join` 1:1 por chave primária nas telas de detalhe | Nenhum `join` | Nenhum `join`, muita duplicação |
| Integridade do tipo | FK composta `(id, tipo)` com `tipo` constante na extensão | Não se aplica | Não se aplica |

Detalhes que fecham a decisão:

1. **FK composta impede extensão de outro tipo.** `tarefas` tem `unique (id, tipo)`; `incidentes` tem `tipo text default 'incidente' check (tipo = 'incidente')` e `foreign key (id, tipo) references tarefas (id, tipo)`. Um `incidentes` apontando para uma REQ é recusado (testado: erro 23503).
2. **Base sem extensão não chega ao commit.** O gatilho de restrição adiado `trg_tarefas_extensao` confere, no fim da transação, que REQ, RITM, SCTASK, INC, PRB, CHG e CTASK têm a linha de extensão (testado).
3. **Criação atômica por função.** A base e a extensão nascem numa função `security invoker` chamada por `.rpc()` (ex.: `abrir_incidente`), que roda as duas inserções numa transação com a RLS de quem chama. Pela API REST seriam duas requisições sem transação.
4. **Extensão só quando há coluna própria.** ITASK e PTASK usam só colunas da base. Se um dia ganharem colunas, a extensão nasce numa migração de expansão sem tocar nos dados existentes.
5. **Hierarquia por `pai_id` imutável** e conferida no gatilho `trg_tarefas_antes_inserir`: RITM sob REQ, SCTASK sob RITM, ITASK sob INC, PTASK sob PRB, CTASK sob CHG. O `check ck_tarefas_pai` exige pai para tarefas e itens, e nenhum pai para REQ, INC, PRB e CHG.
6. **Estado validado por tabela de domínio.** `foreign key (tipo, estado) references estados_por_tipo` garante que um INC nunca fica `concluida`. O administrador muda o rótulo em `estados_por_tipo.rotulo`, não a lista (P-002).

## 4. Numeração legível por tipo (P-005)

Uma sequência nativa do Postgres por tipo (`privado.seq_req`, `seq_ritm`, `seq_sctask`, `seq_inc`, `seq_itask`, `seq_prb`, `seq_ptask`, `seq_chg`, `seq_ctask`, `seq_apr`, `seq_kb`) e a função `privado.gerar_numero(tipo)`, chamada por gatilho `before insert`. O número é `unique` e imutável.

| Propriedade | Como é garantida |
| --- | --- |
| Sem colisão sob concorrência | `nextval` é atômico e não bloqueia: duas sessões nunca recebem o mesmo valor. A restrição `unique` em `numero` é a segunda barreira. |
| Formato | Prefixo e no mínimo sete dígitos: `INC0004512`, `RITM0001311`, `SCTASK0002047`. |
| Passou de 9.999.999 | `lpad` corta texto maior que o tamanho pedido; a função usa `greatest(7, length(n))`, então depois de `INC9999999` vem `INC10000000` (testado). |
| Lacunas | Aceitas. Uma transação desfeita consome o valor. Interpretação adotada para "sem lacuna garantida" de P-005: o produto não promete números contíguos. |
| Imutável | `trg_tarefas_identidade` recusa alteração de `numero`, `tipo` e `pai_id`. |

Alternativa descartada: tabela de contadores com `update ... returning` dentro da transação. Não deixa lacunas, mas serializa toda abertura de registro do mesmo tipo até o commit (uma integração abrindo 200 INCs por minuto num pico de alertas trava o portal). Se o Product Owner exigir números contíguos, é essa a troca, e ela vira ADR.

Instalação nova começa em `0000001` por tipo. Migração de dados de outro ITSM pode ajustar a sequência com `setval` antes da carga (Fase 3).

## 5. Estado derivado da REQ

A REQ não tem workflow próprio (glossário). O gatilho `trg_tarefas_estado_requisicao` recalcula o estado sempre que um RITM é criado ou muda de estado, pela função `privado.calcular_estado_requisicao`:

| Situação dos RITMs | Estado da REQ |
| --- | --- |
| Algum RITM não terminal | `aberta` |
| Todos terminais e pelo menos um `concluido` ou `nao_concluido` | `concluida` |
| Todos terminais e todos `rejeitado` ou `cancelado` | `cancelada` |

`fechado_em` da REQ é preenchido quando ela chega a `concluida` ou `cancelada`. Esta é uma proposta da modelagem; a regra de negócio oficial é da faixa RN-100 a RN-149 ([../03-regras-de-negocio/requisicoes-itens-e-tarefas.md](../03-regras-de-negocio/requisicoes-itens-e-tarefas.md)) e, se divergir, a função muda numa migração.

**Dado** a REQ0001024 com RITM0001311 `concluido` e RITM0001312 `em_atendimento`,
**Quando** o RITM0001312 vai a `cancelado`,
**Então** a REQ0001024 passa a `concluida` com `fechado_em` preenchido no mesmo commit.

## 6. Respostas de variáveis: jsonb validado

| Decisão | Motivo |
| --- | --- |
| Respostas em `itens_requisicao.respostas jsonb` | Cada item de catálogo tem um formulário diferente, criado pelo administrador; coluna por variável exigiria DDL em tempo de execução, proibido pela skill ("Runtime não emite DDL"). |
| Cada RITM aponta para `versoes_formulario` | A versão é imutável: mudar o formulário amanhã não invalida o pedido de ontem, e o relatório sabe que perguntas foram feitas. |
| Validação em duas camadas | Servidor: esquema Zod gerado da versão, com condições de visibilidade, tipos, opções e formatos. Banco: gatilho `trg_itens_requisicao_respostas` recusa chave fora do formulário, obrigatória sem condição vazia, e variável sensível no jsonb comum (testado). |
| Variável sensível fora do jsonb | `respostas_sensiveis`, cifrada no servidor (AES-256-GCM, chave em variável de ambiente validada por `lib/env.ts`), sem grant para `authenticated`; leitura registrada em `acessos_dado_pessoal` (RN-625). |
| Índice `gin (respostas jsonb_path_ops)` | Filtro por resposta (`respostas @> '{"perfil_erp":"compras"}'`) em relatórios. |

Quando usar coluna em vez de jsonb: dado que **todo** RITM tem (beneficiário, quantidade, item, versão), que entra em política de RLS, em chave estrangeira ou em ordenação frequente. Se uma variável virar critério de fila ou de SLA (ex.: "unidade" decidindo o grupo), ela é promovida a coluna numa migração de expansão e preenchida a partir do jsonb.

## 7. Notas públicas e privadas (P-004)

**Decisão: duas tabelas, `notas_publicas` e `notas_privadas`, com políticas distintas.** Confirma a recomendação de P-004.

| Critério | Tabelas separadas (escolhida) | Tabela única com `visibilidade` e visão segura |
| --- | --- | --- |
| Erro de política | Esquecer o filtro numa consulta não vaza: a tabela pública não tem nota privada | Uma política ou visão com filtro errado vaza tudo |
| Embedding do PostgREST | `notas_privadas(*)` embutida passa pela RLS própria | Depende de a visão ter `security_invoker` e de ninguém consultar a tabela base |
| Busca | Índices `tsvector` separados; a busca do portal nem consulta a tabela privada | Índice único com filtro em toda consulta |
| Realtime, fila de envio, webhook | Construtores de saída só conhecem `notas_publicas` | Cada construtor precisa lembrar do filtro |
| Linha do tempo única para o agente | `union all` das duas, ordenado por `criado_em` | Uma consulta |
| Mudar visibilidade de uma nota | Não existe: a edição muda o texto, nunca a tabela | Um `update` |

O custo da escolha (o `union` da linha do tempo) é pequeno e a defesa em profundidade pedida por R-001 é estrutural. O autor edita ou exclui a própria nota só na janela de `parametros.nota_janela_edicao_minutos` (15 minutos, RN-364 e RN-371), pelas funções de servidor, com `editada_em` e `excluida_em` (exclusão lógica). A versão anterior de nota pública vai para a auditoria; a de nota privada vai para `versoes_notas_privadas`, com a mesma regra de leitura da nota, porque a auditoria não guarda corpo de nota privada. O administrador pode ocultar com motivo (`oculta_em`, `oculta_por`, `motivo_ocultar`).

## 8. Anexos

Metadados em `anexos`; arquivo no bucket privado `anexos` (P-015), caminho `tarefas/<tarefa_id>/<uuid>.<ext>` gerado pelo servidor. Fluxo:

1. O servidor confere tamanho (até 25 MB), tipo pelos bytes mágicos e permissão, e insere a linha com `verificacao = 'pendente'` usando o token do usuário (a RLS de `anexos_insert` vale).
2. O servidor cria a URL assinada de upload com o cliente do usuário; a política de `storage.objects` exige a linha pendente dele.
3. A rotina de antivírus (provedor a definir, L-002) marca `limpo` ou `infectado`. Só `limpo` libera download, por URL assinada de 60 segundos.
4. Anexo de nota privada é `interna` por `check` (`ck_anexos_visibilidade`).

Exclusão de anexo segue a ordem da skill: objeto no Storage primeiro, linha depois. Backups do banco não incluem o Storage ("Database backups do not include objects you store via the Storage API", [supabase.com/docs/guides/platform/backups](https://supabase.com/docs/guides/platform/backups), citado pela skill).

## 9. Auditoria imutável

| Requisito | Solução |
| --- | --- |
| Quem, quando, antes e depois | Gatilho genérico `privado.registrar_auditoria()` em 35 tabelas (registros, notas, anexos, aprovações, pessoas, papéis, grupos e toda a configuração da área de administração) grava `ator_id` (`auth.uid()`), `ator_tipo` (`usuario`, `integracao`, `sistema`), `tabela`, `registro_id`, `tarefa_id`, `operacao`, `antes` e `depois` em jsonb, mais `canal` (de `feedsm.canal`: ações pelo Slack gravam `slack`, RN-593) e `id_correlacao` (de `feedsm.id_correlacao`, o mesmo identificador do log, SD-081). Ações de negócio sem linha alterada (login de administrador, exportação, carga de lote) usam `operacao = 'ACAO'` e `acao`. |
| Sem UPDATE, DELETE nem TRUNCATE | Gatilhos por linha em cada partição recusam `update` e `delete`, e gatilhos por comando recusam `truncate`, na tabela e direto na partição, inclusive do dono. Grants: `service_role` só tem `select` e `insert` (testado: `permission denied` para o `service_role`, erro do gatilho para o `postgres`; [politicas-rls.md](politicas-rls.md), seção 11.3). |
| Sem FK | Uma FK com `on delete set null` viraria UPDATE na trilha; `ator_id` e `tarefa_id` são valores soltos. |
| Sem cópia de conteúdo sensível | O gatilho recebe as colunas a omitir: `corpo` das notas privadas, `respostas` do RITM, `hash_chave`, `hash_prova`, `segredo_cifrado`, `segredo_nonce` e `ultimo_uso_em` das origens, `canal_teams_url_cifrada` e o nonce dos grupos, o segredo dos webhooks de saída e os textos cifrados de `instalacoes_slack`. Colunas `busca` e `atualizado_em` nunca entram. |
| Registro sensível | A linha herda `tarefas.sensivel`; só o auditor lê (politicas-rls.md). |
| Retenção sem DELETE | Particionada por ano (`auditoria_2026`, `auditoria_2027`, ...). Expurgo é `drop table auditoria_AAAA` da partição vencida, por migração revisada, depois do prazo de `instalacao.retencao_auditoria_anos` (RN-618). |
| Integração identificada | A rota de integração grava pelo papel `feedsm_integracao` com `set_config('feedsm.origem_id', ...)` e `set_config('feedsm.origem_prova', ...)` na transação (sem a prova, a origem não vale); o gatilho lê esse valor e grava `ator_tipo = 'integracao'` e `origem_integracao_id` ([politicas-rls.md](politicas-rls.md), seção 8). |
| Lote de demonstração (P-029) | Linhas de lote também são auditadas e levam `lote_demo_id` (da linha, do registro pai ou de `feedsm.lote_demo_id`); a remoção do lote não apaga a trilha, e a tela de auditoria esconde essas linhas por padrão. A coluna não tem FK, para a remoção não virar `update` na trilha. |

Limite conhecido: o dono do banco (`postgres`, usado nas migrações) pode desligar o gatilho ou apagar a partição. Isso é DDL e só acontece por migração versionada e revisada (R10, R13). A mitigação adicional é exportar mensalmente a partição corrente para armazenamento externo de somente gravação (Fase 2, procedimento em `08-processos`).

## 10. Feed: tabela de eventos, não visão derivada

**Decisão: tabela `eventos_atividade` preenchida pelo servidor e por gatilhos, com `visibilidade` (`publica` ou `interna`).**

| Critério | Tabela de eventos (escolhida) | Visão derivada (`union` de notas, auditoria e aprovações) |
| --- | --- | --- |
| Custo de leitura do feed | Um índice por `(tarefa_id, criado_em)` e participantes | `union` de várias tabelas grandes a cada abertura |
| Texto do evento | `resumo` escrito na hora, já sem dado interno | Montado a cada leitura, com risco de expor campo interno |
| Visibilidade | Coluna explícita com `check` (`nota_privada` sempre `interna`) | Regra espalhada em cada ramo do `union` |
| Retenção | Própria (2 anos, RN-619) | Herdada das tabelas de origem |
| Risco | Esquecer de gravar um evento | Vazamento por um ramo mal filtrado |

O feed pessoal é a função `public.meu_feed()` (politicas-rls.md, seção 5.9): eventos dos registros em que a pessoa participa ou é responsável, passando pela RLS.

## 11. Notificações: fila de saída

`notificacoes_app` é a caixa dentro do app. `fila_envios` é a fila de saída (outbox) de e-mail, Slack e Teams, uma linha por evento, canal e destino (`unique (id_evento, canal, destino)`); `entregas_webhook` é a de webhooks, uma linha por evento e webhook (`unique (id_evento, webhook_id)`). A transação que muda o registro grava as linhas; uma rotina agendada envia, com `tentativas`, `proxima_tentativa_em` (espera exponencial) e `estado`, até `dead_letter`; sem permissão no momento do envio, a linha vai a `suprimida` com `motivo_supressao` (RN-583). Assim uma falha do provedor não desfaz o atendimento, e nenhum envio sai de dentro de um gatilho. O texto é montado só com campos públicos e `nota_publica_id`; não existe coluna nem regra que referencie nota privada, e o gatilho `privado.recusar_nota_privada_na_saida` bloqueia a linha cujo corpo ou carga tenha o texto de uma nota privada da árvore do registro ou de registro vinculado: `estado = 'bloqueada_nota_privada'`, `motivo_bloqueio` com o id da nota, conteúdo retido, sem nova tentativa e com alerta aos coordenadores do grupo, sem desfazer a ação de origem (REV-031). Regras em RN-450 a RN-499; a rotina agendada e o provedor (L-001) ficam para [../07-integracoes/](../07-integracoes/).

Outbox de domínio (ADR 0020, SD-100 e SD-119): a linha de `eventos_atividade` gravada na mesma transação da mudança é o evento. Ela nasce com `id_evento` (único) e `despachado_em` nulo; o despachante lê as não despachadas pelo índice parcial `idx_eventos_nao_despachados`, grava as linhas de `fila_envios`, `notificacoes_app` e `entregas_webhook` com o mesmo `id_evento` e marca `despachado_em`. `fila_envios.detalhes` guarda as chaves dos eventos absorvidos pelo agrupamento de RN-599. Avisos que não nascem de mudança de registro (lembrete de aprovação, aviso de fechamento automático, aviso de carrinho, cota e webhook desativado) não passam por `eventos_atividade`: o job grava a chave em `lembretes_enviados` e, só se a chave for nova, a linha de `fila_envios` com `tipo_evento` `aprovacao.lembrete`, `incidente.aviso_fechamento`, `carrinho.aviso_expiracao`, `instalacao.cota` ou `webhook.desativado`. `fila_envios`, `entregas_webhook`, `eventos_atividade` e `eventos_recebidos` guardam o `id_correlacao` da requisição que as criou (padrão `privado.id_correlacao_atual()`, que devolve nulo para valor ausente ou malformado). Os índices de pendentes incluem `enviando`, para a reserva vencida voltar à fila (SD-109).

`execucoes_job` registra cada execução de job (SD-107): `gatilho` (`pg_cron`, `schedule`, `pos_commit`, `manual`), `chave_execucao` com índice único por job (a reentrega do mesmo `executionId` não roda de novo), `restantes` e `detalhes` (contagens, nunca conteúdo). O índice único parcial `uq_execucoes_job_em_execucao` impede duas execuções simultâneas de `retencao_lgpd`, `reset_demo`, `verificacao_cotas` e `expiracao_carrinho`.

## 12. Integrações

| Tabela | Papel |
| --- | --- |
| `origens_integracao` | Conta de integração (P-013, P-021): nunca é usuário. Chave mostrada uma vez; guardados só `prefixo` e `hash_chave` (SHA-256); nas origens sem chave, `hash_prova` (SHA-256 do segredo de verificação), que a rota repete em `feedsm.origem_prova` para a origem valer no banco (REV-008); segredo HMAC cifrado. Escopos da allowlist de 07, responsável humano, solicitante padrão (P-024), estado `ativa`, `suspensa` ou `revogada`, validade, IPs. |
| `grupos_origem_integracao` | Grupos alcançados pela origem (ou `todos_os_grupos`). |
| `entregas_recebidas` | Fila bruta de entrada, processada de forma assíncrona. |
| `chaves_idempotencia` | Chave de idempotência por origem, com hash do corpo e resposta, por 24 horas. |
| `mapeamentos_integracao` | Regras de um webhook genérico para campos do INC; predefinições `alertmanager` e `grafana` no MVP (P-009). |
| `eventos_recebidos` | Estado do alerta por origem e chave de deduplicação (`disparado` ou `resolvido`), com `ocorrencias`, `primeiro_em`, `visto_em` e `tarefa_id`; índice único parcial em `(origem_id, chave_deduplicacao) where estado = 'disparado'` (RN-571 a RN-576). |
| `mensagens_email` | Message-ID e In-Reply-To para ligar a resposta por e-mail ao registro certo (D-006). |
| `identidades_externas` | Liga a conta do Slack ou Teams ao perfil, para "assumir" e "aprovar" pelo chat. A chave natural é o trio provedor, workspace (`id_workspace`) e id externo, para que o mesmo id de outro workspace não resolva a pessoa (REV-009). |
| `instalacoes_slack` | App do Slack instalado: workspace, bot token e Signing Secret cifrados na aplicação (AES-256-GCM, ADR 0023), cada um com nonce de 12 bytes, e `versao_chave`. Ligada a uma origem de tipo `chat` (modo `assinatura_slack`, escopo `chat:acoes`), pela qual as rotas do Slack chamam `assumir_pelo_chat` e `decidir_aprovacao_pelo_chat` com o workspace e o usuário do Slack; a função confere que a instalação do workspace pertence à origem corrente (SD-022, REV-009). Sem grant para `authenticated` nem `anon`. |
| `webhooks_saida`, `entregas_webhook` | Webhooks de saída com segredo cifrado (com `segredo_nonce` e `versao_chave`), `ultimo_sucesso_em` para a regra das 72 horas (RN-597) e histórico de entregas com novas tentativas. A carga nunca inclui nota privada. |

Segredos recuperáveis seguem o formato da ADR 0023: coluna cifrada `bytea`, nonce `bytea` de 12 bytes e `versao_chave smallint`, com `check` que exige os três juntos. Vale para `webhooks_saida`, `origens_integracao.segredo_cifrado`, `grupos.canal_teams_url_cifrada` (com `canal_teams_url_nonce` e `canal_teams_versao_chave`) e `instalacoes_slack`. `entregas_recebidas.proxima_tentativa_em` permite a espera entre tentativas na fila de entrada (SD-122); `erro` passa a ser estado final, depois de 5 tentativas.

## 13. SLA

| Tabela | Conteúdo |
| --- | --- |
| `calendarios`, `horarios_expediente`, `feriados` | Ex.: "Comercial SP": segunda a sexta, 08:00 a 18:00, `America/Sao_Paulo`, feriados nacionais e de São Paulo. "24x7" com `vinte_quatro_sete = true`. |
| `definicoes_sla` | Por tipo, nível (`pedido` para o que o usuário vê, `tarefa` para o time), métrica, prioridade ou item de catálogo, duração em minutos úteis e estados de pausa. As de fábrica (D-007) vêm com `padrao_itil = true`; valores em RN-300 a RN-349. |
| `regras_escalonamento` | Ex.: a 75% notificar o coordenador; a 100% notificar o grupo e subir prioridade. |
| `relogios_sla` | Um por registro e definição: `meta_minutos` (cópia da definição no nascimento, RN-308), `consumido_minutos` até `ultimo_reinicio_em`, `prazo_em`, `proximo_marco_percentual` e `proximo_marco_em`, `pausado_desde`, `minutos_pausados` (só informativo, minutos corridos), `violado_por_reclassificacao` (RN-321, RN-332), `precisa_recalculo` (RN-319) e situação (`em_curso`, `pausado`, `cumprido`, `violado`, `cancelado`, RN-317). Índice parcial `idx_relogios_sla_marco` por `proximo_marco_em`. Cada evento fica em `eventos_relogio_sla` e na auditoria (`trg_auditoria_relogios_sla`). |
| `violacoes_sla` | Uma linha por relógio vencido, com meta, prazo, responsável e grupo no momento, e a justificativa gravada uma vez (RN-325 a RN-327). |

Funções (esquema, seção 13.1; desenho em [../10-system-design/filas-jobs-e-sla.md](../10-system-design/filas-jobs-e-sla.md), SD-110 a SD-118), todas em `privado`, sem execução para `anon` e `authenticated`:

| Função | O que faz |
| --- | --- |
| `somar_minutos_uteis(calendario, inicio, minutos)` | Prazo em horas úteis no fuso do calendário, pulando fim de semana e feriado; 24x7 soma minutos corridos; início fora do expediente começa no próximo minuto útil (RN-304, RN-311, RN-318, RN-319). Calendário sem expediente falha na hora. |
| `minutos_uteis_entre(calendario, de, ate)` | Minutos úteis em `[de, ate)`; 0 se invertido. |
| `aplicar_evento_relogio(relogio, evento, momento, nova_definicao)` | `iniciar`, `pausar`, `retomar`, `reabrir`, `cumprir`, `cancelar`, `reclassificar`, `recalcular`; grava `eventos_relogio_sla`. Evento sem efeito não grava nada. |
| `definir_proximo_marco`, `marcos_sla` | Próximo marco entre `alerta_percentuais`, 100 e os percentuais das regras de escalonamento ativas. |
| `iniciar_relogios`, `definicao_sla_aplicavel` | Cria os relógios de resposta e resolução com a definição mais específica (item, depois prioridade). |
| `avaliar_slas(lote)` | Tique por comparação (SD-115): recalcula os marcados, dispara cada marco vencido uma vez (`sla_alerta`), registra a violação no horário do prazo (`violacoes_sla`, `sla_violado`), reatribui ao coordenador quando a definição permite e não há responsável (RN-326, `definicoes_sla.reatribuir_coordenador`), e informa `tique_atrasado` (vigia de SD-108). |
| `executar_job_sql('sla')` | Alvo do `pg_cron` a cada minuto; grava `execucoes_job`. |

Gatilhos: `trg_tarefas_sla_inserir` (INC e PRB nascem com relógio), `trg_tarefas_sla_alterar` (estado, motivo de espera e prioridade: pausa só com motivo que pausa, para em `resolvido` e nos terminais, reabre, reclassifica), `trg_feriados_recalculo` e `trg_horarios_recalculo` (marcam `precisa_recalculo`). O padrão de `alerta_percentuais` passou a `{50,75}` (SD-116). As ações de `regras_escalonamento` (notificar, subir prioridade) ficam com o despachante, que lê os eventos `sla_alerta` e `sla_violado`.

**Dado** o INC0004512 P2 aberto na segunda 07/12/2026 às 10h00 com relógio de resolução de 480 minutos úteis no "Expediente padrão",
**Quando** ele entra em `em_espera` com `aguardando_usuario` às 14h00 e volta para `em_atendimento` na terça 08/12/2026 às 09h30,
**Então** `relogios_sla.consumido_minutos = 240`, `prazo_em` é 08/12/2026 16h30Z (13h30 em Brasília) e `eventos_relogio_sla` tem `pausar` e `retomar` (testado, [politicas-rls.md](politicas-rls.md) seção 11.3).

## 14. Modo demonstração (P-008): coluna `lote_demo_id`

**Decisão: coluna `lote_demo_id uuid null references lotes_demo on delete cascade` nas tabelas de dados de negócio**, e não uma tabela de rastreio.

| Critério | Coluna (escolhida) | Tabela de rastreio `(lote, tabela, id)` |
| --- | --- | --- |
| Remoção total | `delete from lotes_demo where id = $1` apaga em cascata | Laço por tabela e id, fácil esquecer uma |
| Linha criada como efeito (eventos, participantes) | Herda o registro pai por FK em cascata | Precisa ser registrada à parte |
| Garantia de não misturar | Consulta `where lote_demo_id is not null` mostra tudo que é fictício | Precisa de `join` |
| Custo | Uma coluna nula e um índice parcial por tabela | Uma tabela grande |

Tabelas com a coluna (14): `perfis`, `grupos`, `portais`, `itens_catalogo`, `tarefas`, `aprovacoes`, `notas_publicas`, `notas_privadas`, `anexos`, `eventos_atividade`, `artigos`, `fila_envios`, `violacoes_sla` e `auditoria` (nesta, sem FK e só para filtrar da interface as linhas do lote, que não são apagadas, conforme P-029). As demais filhas (extensões, participantes, relógios, vínculos) saem em cascata pelo registro. Usuários fictícios também precisam sair do Supabase Auth: a rotina de remoção apaga os objetos de Storage do lote, depois os usuários pelo Auth Admin API, depois a linha de `lotes_demo` (ordem da skill para Storage e Auth). Linhas de lote são auditadas como as demais, com `lote_demo_id` preenchido, e a remoção do lote não apaga essas linhas (P-029); a carga e a remoção geram também um evento `ACAO` cada. A carga só roda com `FEEDSM_PERMITE_DEMO=true` (P-008), conferido por `lib/env.ts` e pela rotina. Numa instalação com dados reais (`instalacao.demo_dedicada = false`), quem tem perfil do lote enxerga só linhas do lote, mesmo sendo administrador do lote: a função `privado.perfil_demo_isolado()` entra em `passa_trava_sensivel`, nos atalhos de `tarefas_select` e numa política restritiva `*_demo_isolado`, de leitura e escrita, em toda tabela com política para `authenticated`, exceto a configuração sem pessoa listada em [politicas-rls.md](politicas-rls.md), seção 5.15 (RN-665, REV-014). O mesmo perfil não exerce `administrador` nem `auditor` (`papeis_atuais`), e o gatilho `carimbar_lote_demo` põe no lote tudo o que ele grava (RN-666, REV-029). Portal com público restrito nunca é público (gatilho `recusar_portal_publico_restrito`, RN-530). Regras de negócio em RN-650 a RN-699.

Colunas internas de `tarefas`: `prioridade`, `impacto`, `prioridade_ajustada` e `motivo_ajuste_prioridade` não têm grant de leitura para `authenticated` na tabela; quem atende lê essas quatro pela visão `public.tarefas_internas` (dona `postgres`, `security_barrier`, com o filtro de MFA, papel e `pode_ver_tarefa` dentro dela), de modo que o solicitante não as lê pela API ([politicas-rls.md](politicas-rls.md), seção 4, REV-011).

## 15. Índices principais

| Índice | Consulta que atende | Por quê |
| --- | --- | --- |
| `idx_tarefas_fila (grupo_atribuido_id, estado, prioridade, criado_em)` | Fila do grupo e kanban por grupo | Tela mais usada pelos agentes; também atende o atalho da política de RLS |
| `idx_tarefas_responsavel (responsavel_id, estado)` | "Meus registros" | Segunda tela mais usada |
| `idx_tarefas_solicitante (solicitante_id, criado_em desc)` | "Meus pedidos" no portal | Portal com até 2.000 usuários |
| `idx_tarefas_pai (pai_id)` | RITMs de uma REQ, tarefas de um INC, ramos SCTASK da RLS | FK sem índice automático no Postgres |
| `idx_tarefas_busca gin (busca)` | Busca global (P-018, ADR 0024) | Full text com a configuração `public.feedsm_portugues` (cópia de `portuguese` com `unaccent`), pesos A no número e título e B na descrição; notas com peso C; artigos A no título e B no corpo. Se a extensão `unaccent` não existir no projeto (a verificar no Supabase), a configuração nasce igual a `portuguese`, sem tirar acento, e a migração seguinte acrescenta o mapeamento |
| `idx_participantes_usuario (usuario_id, tarefa_id)` | RLS de solicitante e feed | Toda política de participante filtra por `usuario_id` |
| `idx_membros_grupo_usuario (usuario_id, grupo_id)` | `privado.meus_grupos()` | Chamada uma vez por consulta, mas em toda consulta |
| `idx_notas_publicas_tarefa`, `idx_notas_privadas_tarefa (tarefa_id, criado_em)` | Linha do tempo do registro | Ordenação por data dentro do registro |
| `idx_eventos_tarefa (tarefa_id, criado_em desc)` | Feed e linha do tempo | Paginação por data |
| `idx_aprovacoes_aprovador (aprovador_id, estado)` | "Minhas aprovações pendentes" | Tela do aprovador e lembretes |
| `idx_relogios_sla_marco (proximo_marco_em) where proximo_marco_em is not null` | `avaliar_slas` a cada minuto | O tique só compara horário, sem calendário (SD-110) |
| `idx_eventos_nao_despachados (id) where despachado_em is null` | Despachante do outbox | Parcial: só o que falta despachar |
| `uq_execucoes_job_chave`, `uq_execucoes_job_em_execucao` | Início de job | Idempotência por ocorrência e exclusão mútua |
| `idx_fila_envios_pendentes (proxima_tentativa_em) where estado in (...)` | Rotina de envio | Índice parcial |
| `uq_origens_hash_chave (hash_chave)`, `uq_origens_prefixo (prefixo)` | Autenticação de integração | Busca exata por prefixo e hash |
| `uq_eventos_recebidos_disparado (origem_id, chave_deduplicacao) where estado = 'disparado'` | Deduplicação | Garante idempotência sob concorrência |
| `idx_itens_requisicao_respostas gin (respostas jsonb_path_ops)` | Relatórios por resposta | Contenção em jsonb |
| `idx_*_lote_demo (...) where lote_demo_id is not null` | Remoção e conferência do lote | Parcial: custo zero em produção |
| `idx_auditoria_tarefa (tarefa_id, criado_em)` | Histórico do registro | Herdado por cada partição |

Regra da skill aplicada: toda FK e toda coluna usada em política tem índice (conferido no esquema).

## 16. Estimativa de volume para o porte D-003

Base: 10 a 50 agentes, 200 a 2.000 usuários, cerca de 100 simultâneos. Cenário de cálculo: empresa com 1.500 usuários e 30 agentes.

| Item | Por mês | Em 5 anos (retenção L-003 proposta) | Tamanho estimado |
| --- | --- | --- | --- |
| INC | 1.500 | 90.000 | não se aplica |
| REQ | 700 | 42.000 | não se aplica |
| RITM | 1.000 | 60.000 | não se aplica |
| SCTASK, ITASK, PTASK, CTASK | 2.200 | 132.000 | não se aplica |
| PRB e CHG | 15 e 60 | 4.500 | não se aplica |
| `tarefas` (total) | cerca de 5.500 | cerca de 330.000 | 2 KB por linha com índices e `tsvector`: cerca de 0,7 GB |
| Notas (públicas e privadas) | 22.000 | 1,3 milhão | 1 KB: cerca de 1,3 GB |
| `eventos_atividade` | 35.000 | 840.000 (retenção de 2 anos) | 0,4 KB: cerca de 0,35 GB |
| `auditoria` | 80.000 | 4,8 milhões | 0,5 KB: cerca de 2,4 GB |
| `relogios_sla` e eventos | 20.000 | 1,2 milhão | cerca de 0,2 GB |
| `fila_envios` e entregas | 30.000 | 180.000 (retenção de 180 dias) | cerca de 0,2 GB |
| Banco total | não se aplica | não se aplica | cerca de 5 a 6 GB no quinto ano |
| Anexos no Storage | 1.700 arquivos de 500 KB em média | 100.000 arquivos | cerca de 50 GB |

Leitura: o banco cabe no Postgres sem motor externo de busca (P-018) e com RLS por função, desde que os índices acima existam. O plano Free do Supabase não comporta produção (limites de banco e Storage do plano a verificar em [supabase.com/pricing](https://supabase.com/pricing)), o que confirma D-002 (Pro em produção) e entra em `limites-e-custos.md` (R-008).

## 17. Critérios de aceite do modelo

**Dado** duas sessões abrindo incidentes ao mesmo tempo pelo portal e pela integração do Alertmanager,
**Quando** as duas inserções acontecem no mesmo milissegundo,
**Então** recebem números distintos (por exemplo INC0004512 e INC0004513) e nenhuma espera a outra.

**Dado** um agente que tenta gravar `incidentes` com o id de uma REQ,
**Quando** o banco recebe a inserção,
**Então** ela é recusada pela FK composta `(id, tipo)`.

**Dado** a auditoria do INC0004512 com 14 linhas,
**Quando** alguém com a chave secret tenta apagar ou alterar uma linha,
**Então** recebe `permission denied`, e a contagem continua 14.

**Dado** um lote de demonstração com 300 usuários fictícios (35 da TI), cerca de 900 registros e 20 anexos (RN-652, RN-654),
**Quando** o administrador remove o lote,
**Então** `select count(*) from tarefas where lote_demo_id is not null` devolve 0, os 300 usuários fictícios somem do Auth, as linhas de `auditoria` com aquele `lote_demo_id` continuam lá (P-029) e os 20 objetos somem do bucket.

## 18. Dicionário de dados

Gerado a partir do catálogo do Postgres depois de aplicar [esquema-sql-inicial.sql](esquema-sql-inicial.sql), com descrição escrita por coluna. "Valores" lista o domínio do `check`. Tipos `text[]` aparecem como `text[]`. As partições `auditoria_AAAA` têm as mesmas colunas de `auditoria`.

#### `acessos_dado_pessoal`

Registro somente inclusão de cada leitura de dado pessoal fora do fluxo normal (perfil completo, resposta sensível, exportação, registro sensível). Exigência do nível N3. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `leitor_id` | uuid | sim | não se aplica | Pessoa que leu o dado; nula quando quem leu foi uma chave de integração. |
| `origem_integracao_id` | bigint | sim | não se aplica | Chave de integração que leu o dado; sem FK, para sobreviver à remoção da origem. |
| `titular_id` | uuid | sim | não se aplica | Titular cujo dado foi lido (sem FK). |
| `tarefa_id` | bigint | sim | não se aplica | Registro lido, quando houver; sem FK. |
| `recurso` | text | não | não se aplica | Tipo de dado acessado. Valores: `perfil_completo`, `resposta_sensivel`, `exportacao`, `registro_sensivel`, `auditoria`, `relatorio_pessoas`, `consulta_api`, `anexo`, `direito_titular`. |
| `referencia` | text | sim | não se aplica | Número do registro ou id do objeto. |
| `finalidade` | text | não | não se aplica | Finalidade. |
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |
| `id_correlacao` | uuid | sim | não se aplica | Identificador da requisição, o mesmo do log e da resposta de erro (CTRL-045). |
| `acessado_em` | timestamptz | não | `now()` | Instante do acesso. |

#### `acessos_grupo_tipo`

Concede a um grupo leitura ou atendimento de todos os registros de um tipo, além dos atribuídos a ele. Ex.: grupo "Gestão de Problemas" com `ler` em `incidente`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Chave primária. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`, `artigo`. |
| `nivel` | text | não | não se aplica | Nível. Valores: `nenhum`, `ler_atribuidos`, `atender_atribuidos`, `ler_todos`. |

#### `acessos_item_catalogo`

Quem vê e quem pode solicitar um item de catálogo. Sem linhas, todo usuário logado vê e solicita. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. Chave primária. FK para `itens_catalogo`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |
| `pode_ver` | boolean | não | `true` | O grupo vê o item. |
| `pode_solicitar` | boolean | não | `true` | O grupo pode pedir o item. |

#### `anexos`

Metadados de cada arquivo anexado. O arquivo fica no bucket privado `anexos` do Storage, no caminho `tarefas/<tarefa_id>/<uuid>.<ext>`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `nota_publica_id` | bigint | sim | não se aplica | Nota pública relacionada. FK para `notas_publicas`. |
| `nota_privada_id` | bigint | sim | não se aplica | Nota privada a que o anexo pertence. FK para `notas_privadas`. |
| `visibilidade` | text | não | não se aplica | Pública ou interna; interna quando ligada a nota privada. Valores: `publica`, `interna`. |
| `caminho` | text | não | não se aplica | Caminho do objeto no Storage, gerado pelo servidor. Único. Check (REV-030): só `tarefas/<tarefa_id>/<nome>`, com o id do próprio registro e nome de letras, dígitos, ponto, hífen e sublinhado que começa por letra ou dígito; recusa `..`, barra dupla, barra inicial e subpasta. |
| `nome_original` | text | não | não se aplica | Nome do arquivo como enviado (exibição apenas). |
| `mime` | text | não | não se aplica | Tipo MIME conferido pelos bytes. |
| `tamanho` | integer | não | não se aplica | Tamanho em bytes (até 25 MB, P-015). |
| `sha256` | bytea | sim | não se aplica | Hash do arquivo. |
| `verificacao` | text | não | `'pendente'::text` | Resultado do antivírus (P-015). Valores: `pendente`, `limpo`, `infectado`, `erro`. |
| `verificado_em` | timestamptz | sim | não se aplica | Quando o antivírus respondeu. |
| `verificacao_tentativas` | smallint | não | `0` | Tentativas de verificação do antivírus; depois de 4 falhas fica `erro` (ADR 0022). |
| `verificacao_proxima_em` | timestamptz | não | `now()` | Próxima tentativa de verificação pelo tique (1, 5, 30 min, 2 h). |
| `enviado_por` | uuid | sim | não se aplica | Quem enviou; preenchido com `auth.uid()`. FK para `perfis`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. FK para `origens_integracao`. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `aprovacoes`

Aprovação como entidade própria (APR), ligável a qualquer registro. Uma linha por aprovador e etapa. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `numero` | text | não | não se aplica | Número APR (P-005). |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `aprovador_id` | uuid | não | não se aplica | Quem decide (ou decidiu, se por delegação). FK para `perfis`. |
| `delegado_de_id` | uuid | sim | não se aplica | Titular original quando a decisão foi por delegação. FK para `perfis`. |
| `grupo_aprovacao_id` | bigint | sim | não se aplica | Grupo de aprovação. FK para `grupos`. |
| `estado` | text | não | `'pendente'::text` | Estado atual. Valores: `pendente`, `aprovada`, `rejeitada`, `cancelada`. |
| `regra_aprovacao_id` | bigint | sim | não se aplica | Referência FK para `regras_aprovacao`. |
| `tipo_aprovador` | text | não | `'pessoa_fixa'::text` | De que regra veio o aprovador. Valores: `gestor_beneficiario`, `gestor_solicitante`, `dono_servico`, `grupo`, `pessoa_fixa`. |
| `conjunto` | smallint | não | `1` | Conjunto de aprovações do registro (uma nova submissão abre outro conjunto). |
| `nivel` | smallint | não | `1` | Nível da série; só o nível corrente decide (RN-401). |
| `modo` | text | não | `'todos'::text` | Modo do nível: todos aprovam, qualquer um basta ou maioria. Valores: `todos`, `qualquer_um`, `maioria` (este só na Fase 2, P-048; a tela do MVP não o oferece). |
| `observacao` | text | sim | não se aplica | Observação do sistema (ex.: decidida por outro membro do grupo). |
| `exige_justificativa` | boolean | não | `false` | Copiado do nível ao criar a APR: decidir exige comentário e fica fora do chat. |
| `comentario` | text | sim | não se aplica | Comentário da decisão; obrigatório na rejeição. |
| `canal_decisao` | text | sim | não se aplica | Canal em que a decisão foi tomada. Valores: `app`, `email`, `slack`, `teams`. |
| `decidido_em` | timestamptz | sim | não se aplica | Quando a decisão foi tomada. |
| `prazo_em` | timestamptz | sim | não se aplica | Prazo. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `artigos`

Artigos da base de conhecimento (KB), com marcação de erro conhecido ligado a um problema. MVP (revisão e aprovação de artigo na Fase 2).

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `numero` | text | não | não se aplica | Número KB (P-005). |
| `titulo` | text | não | não se aplica | Título curto. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `categoria_id` | bigint | sim | não se aplica | Categoria. FK para `categorias_conhecimento`. |
| `estado` | text | não | `'rascunho'::text` | Estado atual. Valores: `rascunho`, `publicado`, `arquivado`. |
| `visibilidade` | text | não | `'interno'::text` | Quem pode ler. Valores: `interno`, `portal`, `publico`. |
| `erro_conhecido` | boolean | não | `false` | Marca o artigo como erro conhecido. |
| `problema_id` | bigint | sim | não se aplica | Problema de origem do erro conhecido. FK para `tarefas`. |
| `autor_id` | uuid | sim | não se aplica | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `publicado_em` | timestamptz | sim | não se aplica | Quando foi publicado. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text gerado com a configuração `public.feedsm_portugues` (sem acento, ADR 0024) e pesos por campo. |

#### `artigos_portais`

Em quais portais um artigo aparece. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `artigo_id` | bigint | não | não se aplica | Artigo. Chave primária. FK para `artigos`. |
| `portal_id` | bigint | não | não se aplica | Portal. Chave primária. FK para `portais`. |

#### `auditoria`

Trilha imutável (somente inclusão), particionada por ano, preenchida por gatilho. Quem, quando, tabela, operação, antes e depois. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador (com `criado_em`, chave da partição). Chave primária. |
| `criado_em` | timestamptz | não | `now()` | Instante do evento; chave de partição anual. Chave primária. |
| `ator_id` | uuid | sim | não se aplica | Quem agiu (id de perfil, sem FK para não virar alteração na trilha). |
| `ator_tipo` | text | não | não se aplica | Natureza de quem agiu. Valores: `usuario`, `integracao`, `sistema`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. |
| `tabela` | text | não | não se aplica | Tabela alterada. |
| `registro_id` | text | não | não se aplica | Id da linha alterada, como texto. |
| `tarefa_id` | bigint | sim | não se aplica | Registro afetado, quando houver (sem FK). |
| `operacao` | text | não | não se aplica | Operação. Valores: `INSERT`, `UPDATE`, `DELETE`, `ACAO`. |
| `acao` | text | sim | não se aplica | Nome da ação de negócio quando a operação é `ACAO` (ex.: `lote_demo.carregar`). |
| `antes` | jsonb | sim | não se aplica | Linha antes da operação, sem colunas omitidas. |
| `depois` | jsonb | sim | não se aplica | Linha depois da operação, sem colunas omitidas. |
| `sensivel` | boolean | não | `false` | Herdado do registro; só o auditor lê. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). |
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |
| `canal` | text | sim | não se aplica | Canal da ação, de `feedsm.canal` (ações pelo Slack gravam `slack`, RN-593). Valores: `app`, `api`, `webhook`, `email`, `slack`, `teams`, `sistema`. |
| `id_correlacao` | uuid | sim | não se aplica | Identificador da requisição, de `feedsm.id_correlacao` (SD-081); sem FK. |

#### `calendarios`

Calendários de expediente usados pelo SLA. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `fuso` | text | não | `'America/Sao_Paulo'::text` | Fuso IANA, ex.: `America/Sao_Paulo` (P-014). |
| `vinte_quatro_sete` | boolean | não | `false` | Calendário corrido, sem expediente. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `carrinhos`

Carrinho aberto de uma pessoa num portal. Some ao submeter (vira REQ). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `usuario_id` | uuid | não | não se aplica | Pessoa. FK para `perfis`. |
| `portal_id` | bigint | não | não se aplica | Portal. FK para `portais`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `categorias_catalogo`

Categorias do catálogo de cada portal ("Acessos", "Equipamentos", "Facilities"). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `portal_id` | bigint | não | não se aplica | Portal. FK para `portais`. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `icone` | text | sim | não se aplica | Nome do ícone. |
| `ordem` | smallint | não | `0` | Ordem de exibição ou de execução. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `categorias_conhecimento`

Categorias da base de conhecimento, com um nível de pai. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `pai_id` | bigint | sim | não se aplica | Registro ou item pai. FK para `categorias_conhecimento`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `categorias_registro`

Categorias operacionais de INC, PRB, CHG e RITM ("Rede > VPN"). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Valores: `incidente`, `problema`, `mudanca`, `item_requisicao`. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `pai_id` | bigint | sim | não se aplica | Registro ou item pai. FK para `categorias_registro`. |
| `sensivel` | boolean | não | `false` | Registros desta categoria nascem sensíveis. |
| `grupo_restrito_id` | bigint | sim | não se aplica | Único grupo que atende registros sensíveis deste item ou registro. FK para `grupos`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `chaves_idempotencia`

Chaves de idempotência por origem (RN-560 em diante, 07-integracoes): guarda o hash do corpo e a resposta da primeira chamada por 24 horas. Sem grant para usuários; lida e gravada pelo papel `feedsm_integracao` só na própria origem.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. Chave primária. FK para `origens_integracao`. |
| `chave` | text | não | não se aplica | Chave. Chave primária. |
| `hash_corpo` | bytea | não | não se aplica | SHA-256 do corpo da primeira chamada; corpo diferente com a mesma chave devolve 422. |
| `estado` | text | não | `'em_andamento'::text` | Primeira chamada em processamento ou concluída. Valores: `em_andamento`, `concluida`. |
| `status_http` | smallint | sim | não se aplica | Status HTTP da resposta. |
| `corpo_resposta` | jsonb | sim | não se aplica | Resposta devolvida na primeira chamada, repetida nas seguintes. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `expira_em` | timestamptz | não | `(now() + '24:00:00'::interval)` | Validade do token. |

#### `codigos_resolucao`

Domínio editável de códigos de resolução (RN-163, RF-339). O administrador muda rótulo, ordem e ativação e cria códigos; os de sistema (`de_sistema`) não mudam nem se desativam.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `codigo` | text | não | não se aplica | Código técnico estável. Chave primária. |
| `tipo` | text | não | `'incidente'::text` | Tipo de registro a que o código se aplica. Valores: `incidente`, `problema`. |
| `rotulo` | text | não | não se aplica | Texto exibido na interface, configurável. |
| `de_sistema` | boolean | não | `false` | Código usado por regra automática; não muda nem se desativa. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `ordem` | smallint | não | `0` | Ordem de exibição ou de execução. |

#### `configuracoes_kanban_grupo`

Configuração do quadro de um grupo (RN-717, P-049): raia padrão e colunas exibidas. O WIP do grupo fica em `limites_wip`. Sem linha, vale o padrão global de `/administracao/kanban`. Mesma RLS de `limites_wip`: membros do grupo, administrador e auditor leem; grava quem coordena o grupo ou o administrador; restritiva do lote pela forma "Do grupo"; auditada. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`, apagada em cascata. |
| `raia_padrao` | text | sim | não se aplica | Raia com que o quadro do grupo abre (RN-705). Valores: `responsavel`, `prioridade`, `tipo`, `grupo`; nulo = sem raias. |
| `colunas_exibidas` | text[] | não | as quatro colunas normalizadas | Colunas mostradas no quadro do grupo, de 1 a 6, entre `novo_ou_aberto`, `em_atendimento`, `em_espera`, `resolvido_ou_concluido` (RN-701), `pendente` e `cancelados` (RN-703). |
| `atualizado_em` | timestamptz | não | `now()` | Última mudança, pelo gatilho `definir_atualizado_em`. |

#### `definicoes_sla`

Definições de SLA: tipo de registro, nível (pedido ou tarefa), métrica, prioridade ou item, duração e calendário. As padrão ITIL vêm marcadas com `padrao_itil` (D-007). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `tipo_registro` | text | não | não se aplica | Tipo de registro a que se aplica. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`. |
| `nivel` | text | não | não se aplica | Nível. Valores: `pedido`, `tarefa`. |
| `metrica` | text | não | não se aplica | Resposta ou resolução. Valores: `resposta`, `resolucao`. |
| `prioridade` | text | sim | não se aplica | Prioridade calculada pela matriz impacto x urgência. Valores: `P1`, `P2`, `P3`, `P4`. |
| `item_catalogo_id` | bigint | sim | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `duracao_minutos` | integer | não | não se aplica | Prazo em minutos úteis do calendário. |
| `calendario_id` | bigint | não | não se aplica | Calendário de expediente. FK para `calendarios`. |
| `estados_pausa` | text[] | não | `'{em_espera}'::text[]` | Estados em que o relógio pausa. |
| `alerta_percentuais` | smallint[] | não | `'{50,75}'::smallint[]` | Percentuais do prazo em que o sistema alerta; 100% é sempre marco (SD-116). |
| `padrao_itil` | boolean | não | `false` | Definição de fábrica (D-007). |
| `reatribuir_coordenador` | boolean | não | `true` | Em 100%, sem responsável, atribui ao coordenador do grupo (RN-326); falso desliga. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `delegacoes`

Delegação temporária de aprovações de uma pessoa para outra. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `delegante_id` | uuid | não | não se aplica | Quem delega. FK para `perfis`. |
| `delegado_id` | uuid | não | não se aplica | Quem recebe a delegação. FK para `perfis`. |
| `escopo` | text | não | `'aprovacoes'::text` | Escopo da delegação. Valores: `aprovacoes`. |
| `inicio_em` | timestamptz | não | não se aplica | Início da vigência. |
| `fim_em` | timestamptz | não | não se aplica | Fim da vigência. |
| `motivo` | text | sim | não se aplica | Motivo informado. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `entregas_recebidas`

Fila bruta de entrada das integrações: cada POST de webhook, API ou e-mail aceito vira uma linha antes do processamento assíncrono. Lida e gravada pelo papel `feedsm_integracao` só na própria origem.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `id_entrega` | uuid | não | `gen_random_uuid()` | Identificador público da entrega, devolvido ao emissor. |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. FK para `origens_integracao`. |
| `corpo` | jsonb | não | não se aplica | Texto principal. |
| `tamanho_bytes` | integer | não | não se aplica | Tamanho do corpo recebido. |
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |
| `estado` | text | não | `'pendente'::text` | Situação da entrada; `erro` é final, depois de 5 tentativas. Valores: `pendente`, `processando`, `processada`, `erro`, `descartada`. |
| `tentativas` | smallint | não | `0` | Número de tentativas feitas. |
| `erro` | text | sim | não se aplica | Erro resumido. |
| `recebida_em` | timestamptz | não | `now()` | Quando chegou. |
| `proxima_tentativa_em` | timestamptz | não | `now()` | Próxima tentativa de processamento (SD-122); reserva com espera. |
| `processada_em` | timestamptz | sim | não se aplica | Quando o processador terminou. |

#### `entregas_webhook`

Cada tentativa de entrega de um webhook de saída, com carga, estado e status HTTP. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `id_evento` | uuid | não | `gen_random_uuid()` | Identificador do evento; o destinatário deduplica por ele. |
| `webhook_id` | bigint | não | não se aplica | Webhook. FK para `webhooks_saida`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. Valores: `incidente.criado`, `incidente.atualizado`, `incidente.resolvido`, `incidente.fechado`, `nota_publica.criada`, `requisicao.criada`, `item_requisicao.atualizado`, `aprovacao.decidida`, `mudanca.agendada`, `mudanca.fechada`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `carga` | jsonb | não | não se aplica | Corpo JSON recebido ou enviado. |
| `estado` | text | não | `'pendente'::text` | Estado atual. Valores: `pendente`, `enviando`, `entregue`, `falhou`, `dead_letter`, `suprimida`, `descartado`, `bloqueada_nota_privada` (REV-031). |
| `motivo_bloqueio` | text | sim | não se aplica | Por que a entrega foi bloqueada: id da nota privada e do registro, nunca o texto (REV-031). Até 300 caracteres. |
| `tentativas` | smallint | não | `0` | Número de tentativas feitas. |
| `status_http` | smallint | sim | não se aplica | Status HTTP da resposta. |
| `ultimo_erro` | text | sim | não se aplica | Último erro do provedor, sem dado pessoal. |
| `proxima_tentativa_em` | timestamptz | não | `now()` | Quando a rotina tenta de novo (espera exponencial). |
| `id_correlacao` | uuid | sim | `privado.id_correlacao_atual()` | Identificador da requisição que criou a linha (SD-081), o mesmo do log; padrão `privado.id_correlacao_atual()`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `entregue_em` | timestamptz | sim | não se aplica | Quando a entrega teve sucesso. |

#### `estados_por_tipo`

Tabela de domínio dos estados canônicos por tipo (glossário). O administrador muda só o rótulo (P-002). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `tipo` | text | não | não se aplica | Tipo de registro. Chave primária. |
| `estado` | text | não | não se aplica | Estado técnico (glossário). Chave primária. |
| `rotulo` | text | não | não se aplica | Texto exibido na interface, configurável. |
| `terminal` | boolean | não | `false` | Estado terminal. |
| `ordem` | smallint | não | não se aplica | Ordem de exibição ou de execução. |

#### `etapas_modelo_tarefas`

Etapas de um modelo de tarefas. Mesma `ordem` corre em paralelo; ordem maior espera as menores. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `modelo_id` | bigint | não | não se aplica | Modelo. FK para `modelos_tarefas`. |
| `ordem` | smallint | não | não se aplica | Ordem de exibição ou de execução. |
| `titulo` | text | não | não se aplica | Título curto. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `grupo_id` | bigint | não | não se aplica | Grupo. FK para `grupos`. |
| `condicao` | jsonb | sim | não se aplica | Condição simples em JSON para criar a etapa. |
| `prazo_minutos` | integer | sim | não se aplica | Prazo sugerido da etapa. |

#### `eventos_atividade`

Linha do tempo de cada registro e fonte do feed pessoal (D-011), com visibilidade pública ou interna. Nunca guarda corpo de nota privada. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `ator_id` | uuid | sim | não se aplica | Quem agiu (id de perfil, sem FK para não virar alteração na trilha). FK para `perfis`. |
| `tipo_evento` | text | não | não se aplica | Tipo do evento. Valores: `criado`, `estado_alterado`, `atribuido`, `nota_publica`, `nota_privada`, `anexo`, `aprovacao_solicitada`, `aprovacao_decidida`, `sla_alerta`, `sla_violado`, `vinculo`, `prioridade_alterada`. |
| `visibilidade` | text | não | não se aplica | Pública (solicitante vê) ou interna (só quem atende). Valores: `publica`, `interna`. |
| `resumo` | text | não | não se aplica | Texto curto do evento, sem conteúdo de nota privada. |
| `dados` | jsonb | não | `'{}'::jsonb` | Dados estruturados do evento (ids, estados de e para). |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `id_evento` | uuid | não | `gen_random_uuid()` | Identificador do evento de domínio (outbox, ADR 0020), copiado para `fila_envios` e `entregas_webhook`. |
| `despachado_em` | timestamptz | sim | não se aplica | Quando o despachante leu o evento; nulo = a despachar (SD-119). |
| `id_correlacao` | uuid | sim | `privado.id_correlacao_atual()` | Identificador da requisição que criou a linha (SD-081), o mesmo do log; padrão `privado.id_correlacao_atual()`. |

#### `eventos_limite`

Contador de limite de taxa das rotas próprias (linha de base P15). Sem política: só o servidor. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `chave` | text | não | não se aplica | Chave. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `eventos_recebidos`

Eventos recebidos por integração de entrada, para deduplicação por `(origem_id, chave_deduplicacao)` e diagnóstico. Carga guardada 90 dias. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. FK para `origens_integracao`. |
| `chave_deduplicacao` | text | não | não se aplica | Chave calculada pelo mapeamento (ex.: fingerprint do Alertmanager). |
| `chave_correlacao` | text | sim | não se aplica | Chave para correlacionar alertas repetidos ao mesmo incidente. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `estado` | text | não | `'disparado'::text` | Alerta disparado ou resolvido na origem. Valores: `disparado`, `resolvido`. |
| `ocorrencias` | integer | não | `1` | Quantas vezes o alerta chegou enquanto disparado (RN-571). |
| `primeiro_em` | timestamptz | não | `now()` | Primeira ocorrência do alerta. |
| `visto_em` | timestamptz | não | `now()` | Última ocorrência do alerta. |
| `resolvido_em` | timestamptz | sim | não se aplica | Quando foi resolvido. |
| `ultimo_payload` | jsonb | sim | não se aplica | Corpo da última ocorrência, truncado. |
| `ultima_entrega_id` | bigint | sim | não se aplica | Referência FK para `entregas_recebidas`. |
| `id_correlacao` | uuid | sim | `privado.id_correlacao_atual()` | Identificador da requisição que criou a linha (SD-081), o mesmo do log; padrão `privado.id_correlacao_atual()`. |

#### `eventos_relogio_sla`

Histórico de cada relógio de SLA: início, pausa, retomada, cumprimento, violação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `relogio_id` | bigint | não | não se aplica | Relógio de SLA. FK para `relogios_sla`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. Valores: `iniciar`, `pausar`, `retomar`, `cumprir`, `violar`, `cancelar`, `recalcular`, `alertar`, `reabrir`, `reclassificar`. |
| `motivo` | text | sim | não se aplica | Motivo informado. |
| `ocorrido_em` | timestamptz | não | `now()` | Instante do evento. |

#### `execucoes_job`

Uma linha por execução de job agendado (SLA, notificações, retenção, limpeza), com início, fim, resultado e itens processados. Leitura para administrador e auditor; usada pelos runbooks de 08-processos (RB-04).

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome do job (ex.: `sla`, `notificacoes`). |
| `inicio_em` | timestamptz | não | `now()` | Início da execução. |
| `fim_em` | timestamptz | sim | não se aplica | Fim da execução; nulo enquanto roda. |
| `resultado` | text | não | `'em_execucao'::text` | Resultado da execução. Valores: `em_execucao`, `ok`, `parcial`, `erro`. |
| `itens_processados` | integer | não | `0` | Quantidade de itens tratados. |
| `erro` | text | sim | não se aplica | Erro resumido, sem dado pessoal. |
| `gatilho` | text | sim | não se aplica | Quem disparou a execução. Valores: `pg_cron`, `schedule`, `pos_commit`, `manual`. |
| `chave_execucao` | text | sim | não se aplica | Chave da ocorrência (executionId do Schedules ou janela AAAA-MM-DD); única por job. |
| `restantes` | integer | sim | não se aplica | Itens que ficaram para a próxima execução. |
| `detalhes` | jsonb | não | `'{}'::jsonb` | Contagens por etapa ou tabela, nunca conteúdo. |

#### `feriados`

Feriados de cada calendário. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `calendario_id` | bigint | não | não se aplica | Calendário de expediente. FK para `calendarios`. |
| `data` | date | não | não se aplica | Data. |
| `nome` | text | não | não se aplica | Nome exibido. |

#### `fila_envios`

Fila de saída (outbox) de e-mail, Slack e Teams, processada por rotina agendada com novas tentativas. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `id_evento` | uuid | não | `gen_random_uuid()` | Identificador do evento de origem; único com canal e destino. |
| `tipo_evento` | text | não | `'registro.atualizado'::text` | Tipo do evento de origem, ou do aviso sem mudança de registro: `aprovacao.lembrete`, `incidente.aviso_fechamento`, `carrinho.aviso_expiracao`, `instalacao.cota`, `webhook.desativado`. |
| `canal` | text | não | não se aplica | Canal de envio. Valores: `email`, `slack`, `teams`. |
| `destino` | text | não | não se aplica | Endereço de destino (e-mail, canal, webhook do Teams). |
| `destinatario_id` | uuid | sim | não se aplica | Pessoa destinatária. FK para `perfis`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `nota_publica_id` | bigint | sim | não se aplica | Nota pública relacionada. FK para `notas_publicas`. |
| `modelo_id` | bigint | sim | não se aplica | Modelo. FK para `modelos_mensagem`. |
| `assunto` | text | sim | não se aplica | Assunto da mensagem. |
| `corpo` | text | não | não se aplica | Corpo final renderizado, só com conteúdo público. |
| `estado` | text | não | `'pendente'::text` | Situação do envio. Valores: `pendente`, `enviando`, `enviado`, `falhou`, `dead_letter`, `suprimida`, `descartado`, `bloqueada_nota_privada` (REV-031: sem nova tentativa, só pode ir a `descartado`). |
| `motivo_supressao` | text | sim | não se aplica | Por que a entrega foi suprimida (RN-583). |
| `motivo_bloqueio` | text | sim | não se aplica | Por que a linha foi bloqueada: id da nota privada e do registro, nunca o texto (REV-031). Até 300 caracteres. |
| `tentativas` | smallint | não | `0` | Número de tentativas feitas. |
| `proxima_tentativa_em` | timestamptz | não | `now()` | Quando a rotina tenta de novo (espera exponencial). |
| `ultimo_erro` | text | sim | não se aplica | Último erro do provedor, sem dado pessoal. |
| `id_externo` | text | sim | não se aplica | Identificador no sistema externo. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `detalhes` | jsonb | não | `'{}'::jsonb` | Chaves dos eventos absorvidos pelo agrupamento (RN-599), nunca conteúdo. |
| `id_correlacao` | uuid | sim | `privado.id_correlacao_atual()` | Identificador da requisição que criou a linha (SD-081), o mesmo do log; padrão `privado.id_correlacao_atual()`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `enviado_em` | timestamptz | sim | não se aplica | Quando foi enviado. |

#### `grupos`

Grupos de atendimento, de aprovação e o comitê de mudanças (CAB), com hierarquia opcional de um nível (P-017). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `finalidade` | text | não | `'atendimento'::text` | Atendimento, aprovação ou comitê de mudanças. Valores: `atendimento`, `aprovacao`, `cab`. |
| `email` | text | sim | não se aplica | Endereço de e-mail. |
| `pai_id` | bigint | sim | não se aplica | Registro ou item pai. FK para `grupos`. |
| `visivel_para_grupo_pai` | boolean | não | `false` | Membros do grupo pai veem os registros deste grupo (P-017). |
| `restrito` | boolean | não | `false` | Grupo de itens sensíveis. |
| `atribuicao` | text | não | `'manual'::text` | Regra de atribuição dentro do grupo (rodízio na Fase 2). Valores: `manual`, `rodizio`. |
| `calendario_id` | bigint | sim | não se aplica | Calendário padrão do grupo. FK para `calendarios`. |
| `definicao_sla_padrao_id` | bigint | sim | não se aplica | SLA padrão do grupo quando o item ou a regra não define outro. FK para `definicoes_sla`. |
| `canal_chat` | text | não | `'nenhum'::text` | Canal de chat do grupo para avisos sem conteúdo de nota privada. Valores: `nenhum`, `slack`, `teams`. |
| `canal_slack_id` | text | sim | não se aplica | Id do canal do Slack. |
| `canal_teams_url_cifrada` | bytea | sim | não se aplica | URL do Workflow do Teams, cifrada; sem grant de leitura para usuários. |
| `canal_teams_url_nonce` | bytea | sim | não se aplica | Nonce de 12 bytes da URL cifrada do Teams (ADR 0023). |
| `canal_teams_versao_chave` | smallint | sim | não se aplica | Versão da chave de cifragem da URL do Teams (rotação, CTRL-019). |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `grupos_acesso_sensivel`

Lista de grupos com acesso a registros sensíveis de um item de catálogo ou de uma categoria (RF-330). Copiada para `grupos_sensiveis_tarefa` quando o registro nasce.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `item_catalogo_id` | bigint | sim | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `categoria_id` | bigint | sim | não se aplica | Categoria. FK para `categorias_registro`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. FK para `grupos`. |

#### `grupos_origem_integracao`

Grupos alcançados por uma origem de integração (RN-556). Vazia com `origens_integracao.todos_os_grupos` falso significa nenhum grupo.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. Chave primária. FK para `origens_integracao`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |

#### `grupos_sensiveis_tarefa`

Cópia, por registro, da lista de grupos com acesso sensível do item ou da categoria (RF-330). Lida pela trava `privado.passa_trava_sensivel`; sem grant para usuários.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. Chave primária. FK para `tarefas`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |

#### `horarios_expediente`

Faixas de horário por dia da semana de um calendário (0 domingo, 6 sábado). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `calendario_id` | bigint | não | não se aplica | Calendário de expediente. Chave primária. FK para `calendarios`. |
| `dia_semana` | smallint | não | não se aplica | Dia da semana. Chave primária. |
| `inicio` | time | não | não se aplica | Início da faixa. Chave primária. |
| `fim` | time | não | não se aplica | Fim da faixa. |

#### `identidades_externas`

Vínculo entre um perfil e a conta dele no Slack ou no Teams, para ações pelo chat. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Chave da linha. Chave primária. |
| `usuario_id` | uuid | não | não se aplica | Pessoa. FK para `perfis`. |
| `provedor` | text | não | não se aplica | Provedor de chat. Valores: `slack`, `teams`. |
| `id_workspace` | text | sim | não se aplica | Workspace ou tenant do provedor; obrigatório no Slack e no Teams, para que o mesmo id de usuário em outro workspace não resolva a pessoa (REV-009). |
| `id_externo` | text | não | não se aplica | Identificador no sistema externo. |
| `vinculado_em` | timestamptz | não | `now()` | Quando o vínculo foi feito. |

#### `incidentes`

Extensão 1:1 de `tarefas` para INC. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'incidente'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `incidente`. |
| `incidente_grave` | boolean | não | `false` | Incidente grave (major incident). |
| `codigo_resolucao` | text | sim | não se aplica | Código de resolução. FK para `codigos_resolucao`. |
| `notas_resolucao` | text | sim | não se aplica | Texto de resolução, visível ao solicitante. |
| `resolvido_por_id` | uuid | sim | não se aplica | Quem resolveu. FK para `perfis`. |
| `confirmacao_prazo_em` | timestamptz | sim | não se aplica | Até quando o solicitante confirma a resolução antes do fechamento automático. |
| `chave_correlacao` | text | sim | não se aplica | Chave para correlacionar alertas repetidos ao mesmo incidente. |
| `ocorrencias` | integer | não | `1` | Quantos alertas foram agrupados no incidente. |
| `ultima_ocorrencia_em` | timestamptz | sim | não se aplica | Último alerta agrupado. |

#### `instalacao`

Linha única com a configuração da instalação: empresa, fuso, marca, métodos de login, MFA por papel, retenção, encarregado (DPO), modo demonstração. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | boolean | não | `true` | Sempre `true`: garante linha única. Chave primária. |
| `nome_empresa` | text | não | não se aplica | Razão social ou nome da empresa. |
| `nome_exibido` | text | não | `'FeedSM'::text` | Nome do produto mostrado na interface. |
| `fuso` | text | não | `'America/Sao_Paulo'::text` | Fuso IANA, ex.: `America/Sao_Paulo` (P-014). |
| `idioma` | text | não | `'pt-BR'::text` | Idioma da interface (P-016). Valores: `pt-BR`. |
| `logo_caminho` | text | sim | não se aplica | Caminho da imagem no bucket público `marca`. |
| `favicon_caminho` | text | sim | não se aplica | Ícone do navegador. |
| `cor_primaria` | text | não | `'#1F4E79'::text` | Cor principal em hexadecimal. |
| `cor_secundaria` | text | não | `'#F2A900'::text` | Cor de destaque em hexadecimal. |
| `remetente_email_nome` | text | sim | não se aplica | Nome do remetente nos e-mails. |
| `dpo_nome` | text | sim | não se aplica | Nome do encarregado de dados (DPO) da instalação. |
| `dpo_email` | text | sim | não se aplica | E-mail do encarregado de dados da instalação. |
| `mfa_obrigatorio_papeis` | text[] | não | `'{}'::text[]` | Papéis que precisam de MFA (aal2) (P-006). |
| `login_senha_ativo` | boolean | não | `true` | Permite e-mail e senha (padrão D-004). |
| `login_google_ativo` | boolean | não | `false` | Mostra o botão Google (exige provedor configurado no Supabase). |
| `login_microsoft_ativo` | boolean | não | `false` | Mostra o botão Microsoft Entra ID (exige provedor configurado). |
| `login_saml_ativo` | boolean | não | `false` | Mostra a entrada SAML (exige conexão SAML e plano Pro ou superior). |
| `dominios_sso` | text[] | não | `'{}'::text[]` | Domínios de e-mail aceitos no SSO e no provisionamento sob demanda. |
| `provisionamento_jit` | boolean | não | `false` | Cria o perfil no primeiro login por SSO. |
| `convites_ativos` | boolean | não | `true` | Permite convidar usuários por e-mail. |
| `retencao_registros_anos` | smallint | não | `5` | Anos de retenção após o fechamento (L-003). |
| `retencao_auditoria_anos` | smallint | não | `5` | Anos de retenção da auditoria (L-003). |
| `retencao_logs_dias` | smallint | não | `90` | Dias de retenção de logs técnicos e eventos recebidos. |
| `retencao_notificacoes_dias` | smallint | não | `180` | Dias de retenção da fila de envio e entregas. |
| `modo_demo_ativo` | boolean | não | `false` | Modo demonstração ligado (só com `FEEDSM_PERMITE_DEMO=true`). |
| `demo_dedicada` | boolean | não | `false` | Instalação só de demonstração. Falso numa instalação com dados reais: aí o administrador de um lote fictício vê só o lote (RN-665, REV-014). Definido no provisionamento. |
| `grupo_padrao_atendimento_id` | bigint | sim | não se aplica | Referência FK para `grupos`. |
| `grupo_cab_padrao_id` | bigint | sim | não se aplica | Referência FK para `grupos`. |
| `bootstrap_concluido_em` | timestamptz | sim | não se aplica | Quando o primeiro administrador concluiu a troca de senha. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `instalacoes_slack`

App do Slack instalado por workspace, com bot token e Signing Secret cifrados na aplicação (ADR 0023). Sem grant. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `origem_id` | bigint | não | não se aplica | Origem de tipo `chat` pela qual as rotas do Slack agem no papel `feedsm_integracao`. FK para `origens_integracao`. |
| `id_workspace` | text | não | não se aplica | Identificador do workspace do Slack. |
| `nome_workspace` | text | sim | não se aplica | Nome exibido do workspace. |
| `id_app` | text | sim | não se aplica | Identificador do app do Slack. |
| `bot_token_cifrado` | bytea | não | não se aplica | Bot token cifrado com AES-256-GCM e a chave de integrações; fora da auditoria. |
| `bot_token_nonce` | bytea | não | não se aplica | Nonce de 12 bytes do bot token. |
| `signing_secret_cifrado` | bytea | não | não se aplica | Signing Secret cifrado, usado para conferir a assinatura das interações; fora da auditoria. |
| `signing_secret_nonce` | bytea | não | não se aplica | Nonce de 12 bytes do Signing Secret. |
| `versao_chave` | smallint | não | `1` | Versão da chave de cifragem dos dois segredos. |
| `ativa` | boolean | não | `true` | Instalação em uso. |
| `instalado_por` | uuid | sim | não se aplica | Administrador que instalou ou trocou os segredos. FK para `perfis`. |
| `instalado_em` | timestamptz | não | `now()` | Momento da instalação. |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `itens_carrinho`

Itens no carrinho, cada um com beneficiário e respostas do formulário. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `carrinho_id` | bigint | não | não se aplica | Carrinho. FK para `carrinhos`. |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `versao_formulario_id` | bigint | não | não se aplica | Versão do formulário usada. FK para `versoes_formulario`. |
| `beneficiario_id` | uuid | não | não se aplica | Pessoa para quem o item é pedido. FK para `perfis`. |
| `quantidade` | smallint | não | `1` | Quantidade pedida. |
| `respostas` | jsonb | não | `'{}'::jsonb` | Respostas do formulário em jsonb, validadas contra a versão do formulário. Variáveis sensíveis ficam fora. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `itens_catalogo`

Itens de catálogo: nome, descrição, categoria, publicação, visibilidade anônima, sensibilidade, grupo padrão, aprovação e modelo de tarefas. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao_curta` | text | sim | não se aplica | Resumo para o cartão do catálogo. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `categoria_id` | bigint | sim | não se aplica | Categoria. FK para `categorias_catalogo`. |
| `publicado` | boolean | não | `false` | Visível no catálogo. |
| `publico_anonimo` | boolean | não | `false` | Visível sem login em portal público (P-007). |
| `sensivel` | boolean | não | `false` | Exige restrição extra de acesso. |
| `grupo_restrito_id` | bigint | sim | não se aplica | Único grupo que atende registros sensíveis deste item ou registro. FK para `grupos`. |
| `grupo_padrao_id` | bigint | sim | não se aplica | Grupo que recebe por padrão. FK para `grupos`. |
| `modelo_tarefas_id` | bigint | sim | não se aplica | Modelo de tarefas do item. FK para `modelos_tarefas`. |
| `aprovador_substituto_id` | uuid | sim | não se aplica | Aprovador usado quando o aprovador da regra não existe ou está inativo. FK para `perfis`. |
| `disponivel_api` | boolean | não | `false` | Pode ser pedido pela API (`requisicoes:escrever`); nunca em item sensível. |
| `versao_formulario_atual_id` | bigint | sim | não se aplica | Versão publicada em uso. FK para `versoes_formulario`. |
| `imagem_caminho` | text | sim | não se aplica | Imagem do cartão. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `itens_catalogo_portais`

Em quais portais um item aparece. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. Chave primária. FK para `itens_catalogo`. |
| `portal_id` | bigint | não | não se aplica | Portal. Chave primária. FK para `portais`. |

#### `itens_requisicao`

Extensão 1:1 de `tarefas` para RITM, com beneficiário, versão do formulário e respostas em jsonb. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'item_requisicao'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `item_requisicao`. |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `versao_formulario_id` | bigint | não | não se aplica | Versão do formulário usada. FK para `versoes_formulario`. |
| `beneficiario_id` | uuid | não | não se aplica | Pessoa para quem o item é pedido. FK para `perfis`. |
| `quantidade` | smallint | não | `1` | Quantidade pedida. |
| `respostas` | jsonb | não | `'{}'::jsonb` | Respostas do formulário em jsonb, validadas contra a versão do formulário. Variáveis sensíveis ficam fora. |

#### `lembretes_enviados`

Chaves de lembretes e avisos já enviados (SD-129): idempotência dos avisos que não nascem de mudança de registro. Retenção de 180 dias. Sem grant. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `chave` | text | não | não se aplica | Chave do lembrete, como `apr:APR0003310:vespera`. Chave primária. Chave primária. |
| `enviado_em` | timestamptz | não | `now()` | Quando o aviso foi enfileirado. |

#### `limites_wip`

Limite de trabalho em andamento por grupo, tipo e estado, mostrado no kanban. MVP (WIP opcional). Membros do grupo, administrador e auditor leem; grava quem coordena o grupo (`privado.coordena_grupo`, na RLS) ou o administrador, pela tela do kanban (`/kanban/visoes`) ou por `/administracao/kanban` (RN-717). Restritiva do lote de demonstração pela forma "Do grupo" e auditoria de cada mudança.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |
| `tipo` | text | não | não se aplica | Tipo de registro. Chave primária. Parte da FK composta para `estados_por_tipo`. |
| `estado` | text | não | não se aplica | Estado (coluna do kanban). Chave primária. Parte da FK composta para `estados_por_tipo`. |
| `limite` | smallint | não | não se aplica | Limite de cartões na coluna. |

#### `lotes_demo`

Lotes de dados fictícios do modo demonstração (P-008), removíveis por inteiro. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` | Identificador. Chave primária. |
| `descricao` | text | não | não se aplica | Texto descritivo. |
| `estado` | text | não | `'carregando'::text` | Situação do lote. Valores: `carregando`, `ativo`, `removendo`, `removido`, `falhou`. |
| `carregado_por` | uuid | sim | não se aplica | Quem carregou o lote. |
| `carregado_em` | timestamptz | não | `now()` | Quando o lote foi carregado. |
| `removido_em` | timestamptz | sim | não se aplica | Quando o lote foi removido. |
| `totais` | jsonb | não | `'{}'::jsonb` | Contagem de linhas por tabela do lote. |

#### `mapeamentos_integracao`

Regras de mapeamento de uma origem de webhook para campos de incidente, inclusive as predefinições Alertmanager e Grafana (P-009). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. FK para `origens_integracao`. |
| `predefinicao` | text | sim | não se aplica | Predefinição usada. Valores: `alertmanager`, `grafana`, `generico`. |
| `regras` | jsonb | não | não se aplica | Regras de mapeamento em JSON. |
| `versao` | integer | não | `1` | Versão do mapeamento. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `matriz_prioridade`

Matriz impacto x urgência que calcula a prioridade P1 a P4. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `impacto` | text | não | não se aplica | Impacto no negócio. Chave primária. Valores: `alto`, `medio`, `baixo`. |
| `urgencia` | text | não | não se aplica | Urgência para o negócio. Chave primária. Valores: `alta`, `media`, `baixa`. |
| `prioridade` | text | não | não se aplica | Prioridade calculada pela matriz impacto x urgência. Valores: `P1`, `P2`, `P3`, `P4`. |

#### `membros_grupo`

Pertencimento de pessoas a grupos, com marcação de coordenador e participação no rodízio. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |
| `usuario_id` | uuid | não | não se aplica | Pessoa. Chave primária. FK para `perfis`. |
| `eh_coordenador` | boolean | não | `false` | Coordena o grupo. |
| `recebe_rodizio` | boolean | não | `true` | Entra no rodízio de atribuição (Fase 2). |
| `adicionado_em` | timestamptz | não | `now()` | Instante da inclusão. |

#### `mensagens_email`

Message-ID de cada e-mail trocado, para o threading de e-mail para ticket (D-006). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `message_id` | text | não | não se aplica | Cabeçalho Message-ID. |
| `em_resposta_a` | text | sim | não se aplica | Cabeçalho In-Reply-To. |
| `direcao` | text | não | não se aplica | Entrada ou saída. Valores: `entrada`, `saida`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `nota_publica_id` | bigint | sim | não se aplica | Nota pública relacionada. FK para `notas_publicas`. |
| `origem_id` | bigint | sim | não se aplica | Origem de integração ou registro de origem do vínculo. FK para `origens_integracao`. |
| `remetente` | text | sim | não se aplica | Endereço do remetente. |
| `situacao` | text | não | `'processada'::text` | Destino da mensagem: processada, quarentena, descartada ou enviada (RN-579). Valores: `processada`, `quarentena`, `descartada`, `enviada`. |
| `motivo` | text | sim | não se aplica | Motivo da quarentena ou do descarte. |
| `autenticacao` | jsonb | sim | não se aplica | Resultado de SPF, DKIM e DMARC (RN-578). |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `modelos_mensagem`

Modelos de mensagem por canal, com variáveis de substituição. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `codigo` | text | não | não se aplica | Código técnico estável. |
| `canal` | text | não | não se aplica | Canal de envio. Valores: `email`, `slack`, `teams`, `app`. |
| `assunto` | text | sim | não se aplica | Assunto da mensagem. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `modelos_tarefas`

Modelos de tarefas reutilizáveis entre itens de catálogo. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `motivos_cancelamento`

Domínio editável de motivos de cancelamento por tipo de registro (RF-339).

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`. |
| `rotulo` | text | não | não se aplica | Texto exibido na interface, configurável. |
| `uso` | text | não | `'ambos'::text` | Quem pode usar o motivo. Valores: `solicitante`, `agente`, `ambos`. |
| `exige_texto` | boolean | não | `false` | Exige observação livre ao cancelar. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `ordem` | smallint | não | `0` | Ordem de exibição ou de execução. |

#### `motivos_espera`

Motivos de espera do glossário, com rótulo e se pausam o SLA configuráveis. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `codigo` | text | não | não se aplica | Código técnico estável. Chave primária. Valores: `aguardando_usuario`, `aguardando_fornecedor`, `aguardando_mudanca`, `aguardando_aprovacao`, `outro`. |
| `rotulo` | text | não | não se aplica | Texto exibido na interface, configurável. |
| `pausa_sla` | boolean | não | `true` | O motivo pausa o relógio. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `mudancas`

Extensão 1:1 de `tarefas` para CHG: tipo de mudança, risco, planos, janela, CAB e resultado. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'mudanca'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `mudanca`. |
| `tipo_mudanca` | text | não | não se aplica | Padrão, normal ou emergencial. Valores: `padrao`, `normal`, `emergencial`. |
| `risco` | text | não | `'medio'::text` | Risco da mudança. Valores: `alto`, `medio`, `baixo`. |
| `justificativa` | text | sim | não se aplica | Justificativa em texto. |
| `plano_implementacao` | text | sim | não se aplica | Plano de implementação. |
| `plano_reversao` | text | sim | não se aplica | Plano de reversão. |
| `plano_teste` | text | sim | não se aplica | Plano de testes. |
| `janela_inicio` | timestamptz | sim | não se aplica | Início da janela de implementação. |
| `janela_fim` | timestamptz | sim | não se aplica | Fim da janela de implementação. |
| `grupo_cab_id` | bigint | sim | não se aplica | Comitê de mudanças que avalia. FK para `grupos`. |
| `resultado` | text | sim | não se aplica | Resultado. Valores: `sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`. |

#### `niveis_aprovacao`

Níveis de aprovação em série (RN-400 a RN-405): por item de catálogo ou por tipo e risco de mudança, com o modo do nível e o prazo.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `item_catalogo_id` | bigint | sim | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `tipo_mudanca` | text | sim | não se aplica | Padrão, normal ou emergencial. Valores: `normal`, `emergencial`. |
| `risco_mudanca` | text | sim | não se aplica | Risco da mudança a que o nível se aplica. Valores: `alto`, `medio`, `baixo`. |
| `nivel` | smallint | não | não se aplica | Posição na série de aprovações. |
| `modo` | text | não | não se aplica | Todos aprovam, qualquer um basta ou maioria. Valores: `todos`, `qualquer_um`, `maioria` (este só na Fase 2, P-048; a tela do MVP não o oferece). |
| `prazo_horas` | smallint | não | `48` | Prazo para decidir antes do lembrete e do escalonamento. |
| `exige_justificativa` | boolean | não | `false` | O aprovador precisa escrever comentário ao decidir; a decisão não pode sair pelo chat (REV-009). |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `notas_privadas`

Notas visíveis só para quem atende o registro (e o auditor). Tabela separada das públicas (P-004). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `autor_id` | uuid | sim | não se aplica | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. FK para `origens_integracao`. |
| `origem` | text | não | `'app'::text` | Canal de origem da linha. Valores: `app`, `api`, `slack`, `teams`, `sistema`. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `editada_em` | timestamptz | sim | não se aplica | Última edição na janela permitida (RN-364). |
| `excluida_em` | timestamptz | sim | não se aplica | Exclusão lógica na janela permitida (RN-371). |
| `oculta_em` | timestamptz | sim | não se aplica | Quando a nota foi ocultada pelo administrador. |
| `oculta_por` | uuid | sim | não se aplica | Quem ocultou. FK para `perfis`. |
| `motivo_ocultar` | text | sim | não se aplica | Motivo obrigatório para ocultar. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text gerado com a configuração `public.feedsm_portugues` (sem acento, ADR 0024) e pesos por campo. |

#### `notas_publicas`

Conversa com solicitante e beneficiário. Geram notificação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `autor_id` | uuid | sim | não se aplica | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. FK para `origens_integracao`. |
| `origem` | text | não | `'app'::text` | Canal de origem da linha. Valores: `app`, `email`, `api`, `slack`, `teams`, `sistema`. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `editada_em` | timestamptz | sim | não se aplica | Última edição na janela permitida (RN-364). |
| `excluida_em` | timestamptz | sim | não se aplica | Exclusão lógica na janela permitida (RN-371). |
| `oculta_em` | timestamptz | sim | não se aplica | Quando a nota foi ocultada pelo administrador. |
| `oculta_por` | uuid | sim | não se aplica | Quem ocultou. FK para `perfis`. |
| `motivo_ocultar` | text | sim | não se aplica | Motivo obrigatório para ocultar. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text gerado com a configuração `public.feedsm_portugues` (sem acento, ADR 0024) e pesos por campo. |

#### `notificacoes_app`

Caixa de notificações dentro do app. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `destinatario_id` | uuid | não | não se aplica | Pessoa destinatária. FK para `perfis`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `titulo` | text | não | não se aplica | Título curto. |
| `texto` | text | sim | não se aplica | Texto da notificação. |
| `lida_em` | timestamptz | sim | não se aplica | Quando foi lida. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `origens_integracao`

Contas de integração (não são usuários): token guardado só como hash, escopos, IPs, grupo e solicitante padrão. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `tipo` | text | não | não se aplica | Tipo de origem. Valores: `api_rest`, `webhook_generico`, `alertmanager`, `grafana`, `email`, `chat`. |
| `modo_autenticacao` | text | não | não se aplica | Como a origem se autentica. Valores: `chave_api`, `token_cabecalho`, `hmac_sha256`, `basic`, `provedor_email`, `assinatura_slack`. |
| `identificador_publico` | text | sim | não se aplica | Identificador na URL do webhook (`whk_...`). |
| `prefixo` | text | sim | não se aplica | Prefixo da chave de API, para localizar e exibir. |
| `hash_chave` | bytea | sim | não se aplica | SHA-256 da chave inteira; a chave aparece uma vez, na criação (RN-553). |
| `hash_prova` | bytea | sim | não se aplica | SHA-256 do segredo de verificação das origens que não usam chave (Slack, Teams, e-mail, webhook); a função que valida a assinatura repete o segredo em `feedsm.origem_prova` (REV-008). |
| `segredo_cifrado` | bytea | sim | não se aplica | Segredo HMAC cifrado no servidor. |
| `segredo_nonce` | bytea | sim | não se aplica | Nonce de 12 bytes do segredo cifrado (ADR 0023). |
| `versao_chave` | smallint | sim | não se aplica | Versão da chave de cifragem do segredo. |
| `escopos` | text[] | não | `'{incidentes:escrever}'::text[]` | Escopos da allowlist de 07-integracoes. |
| `equivalente_agente` | boolean | não | `false` | Marcação exigida para escopos de nota privada (RN-558). |
| `todos_os_grupos` | boolean | não | `false` | Alcança todos os grupos, marcado explicitamente (RN-556). |
| `responsavel_id` | uuid | não | não se aplica | Responsável humano pela origem (RN-556). FK para `perfis`. |
| `solicitante_padrao_id` | uuid | sim | não se aplica | Solicitante usado quando o evento não identifica uma pessoa. FK para `perfis`. |
| `grupo_padrao_id` | bigint | sim | não se aplica | Grupo que recebe por padrão. FK para `grupos`. |
| `endereco_email` | text | sim | não se aplica | Endereço da caixa de entrada, para origem do tipo `email`. |
| `portal_id` | bigint | sim | não se aplica | Portal. FK para `portais`. |
| `tipo_registro_criado` | text | não | `'incidente'::text` | Tipo de registro criado pela origem. Valores: `incidente`, `item_requisicao`. |
| `politica_remetente` | text | não | `'quarentena'::text` | O que fazer com remetente desconhecido. Valores: `quarentena`, `aceitar_dominios`. |
| `dominios_aceitos` | text[] | não | `'{}'::text[]` | Domínios aceitos com a política `aceitar_dominios`. |
| `ips_permitidos` | cidr[] | sim | não se aplica | Lista de IPs aceitos; nulo aceita qualquer um. |
| `exige_idempotencia` | boolean | não | `true` | Exige o cabeçalho de idempotência nas criações. |
| `auto_resolver` | boolean | não | `false` | Resolver o incidente quando chegar o alerta de normalização. |
| `janela_reincidencia_horas` | smallint | não | `4` | Janela de reincidência do alerta (RN-572). |
| `janela_correlacao_minutos` | smallint | não | `30` | Janela de correlação de alertas (RN-573). |
| `estado` | text | não | `'suspensa'::text` | Ativa, suspensa ou revogada; nasce suspensa. Valores: `ativa`, `suspensa`, `revogada`. |
| `validade_ate` | timestamptz | sim | não se aplica | Fim da validade da credencial (até 730 dias). |
| `ultimo_uso_em` | timestamptz | sim | não se aplica | Último uso da credencial. |
| `criado_por` | uuid | sim | não se aplica | Quem criou. FK para `perfis`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `revogado_em` | timestamptz | sim | não se aplica | Quando o token foi revogado. |
| `revogado_por` | uuid | sim | não se aplica | Quem revogou. FK para `perfis`. |

#### `papeis_usuario`

Papéis de fábrica de cada pessoa (P-013). Fonte de verdade da autorização. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `usuario_id` | uuid | não | não se aplica | Pessoa. Chave primária. FK para `perfis`. |
| `papel` | text | não | não se aplica | Papel. Chave primária. Valores: `solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. |
| `concedido_por` | uuid | sim | não se aplica | Quem concedeu. FK para `perfis`. |
| `concedido_em` | timestamptz | não | `now()` | Quando o papel foi concedido. |

#### `parametros`

Parâmetros gerais chave e valor (prazo de confirmação de INC, limites de anexo, paginação). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `chave` | text | não | não se aplica | Nome do parâmetro. Chave primária. |
| `valor` | jsonb | não | não se aplica | Valor em JSON. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `participantes_tarefa`

Quem participa de cada registro (solicitante, beneficiário, observador, aprovador, responsável). Mantida por gatilhos e usada pela RLS e pelo feed. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. Chave primária. FK para `tarefas`. |
| `usuario_id` | uuid | não | não se aplica | Pessoa. Chave primária. FK para `perfis`. |
| `papel` | text | não | não se aplica | Papel. Chave primária. Valores: `solicitante`, `beneficiario`, `observador`, `aprovador`, `responsavel`. |
| `incluido_em` | timestamptz | não | `now()` | Quando a pessoa entrou como participante. |

#### `perfis`

Perfil de cada usuário, com o mesmo id de `auth.users`. Sem senha. Remoção do titular é anonimização. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | uuid | não | não se aplica | Identificador. Chave primária. FK para `users`. |
| `nome` | text | não | não se aplica | Nome completo. |
| `email` | text | não | não se aplica | E-mail de contato, cópia do Auth para listagens; único entre perfis não anonimizados. |
| `telefone` | text | sim | não se aplica | Telefone de contato. |
| `cargo` | text | sim | não se aplica | Cargo. |
| `departamento` | text | sim | não se aplica | Departamento. |
| `localidade` | text | sim | não se aplica | Unidade ou cidade. |
| `gestor_id` | uuid | sim | não se aplica | Gestor imediato, usado em aprovação por gestor. FK para `perfis`. |
| `vip` | boolean | não | `false` | Pessoa com atendimento prioritário. |
| `ativo` | boolean | não | `true` | Inativo perde todo acesso pela RLS na consulta seguinte. |
| `desativado_em` | timestamptz | sim | não se aplica | Quando o usuário foi desativado. |
| `anonimizado_em` | timestamptz | sim | não se aplica | Quando o titular foi anonimizado. |
| `origem` | text | não | `'manual'::text` | Como o perfil nasceu. Valores: `manual`, `convite`, `csv`, `sso_jit`, `seed`, `demo`. |
| `nome_exibicao` | text | sim | não se aplica | Nome de exibição escolhido pela pessoa (RN-769). |
| `foto_caminho` | text | sim | não se aplica | Foto do perfil no Storage. |
| `pagina_inicial` | text | não | `'feed'::text` | Página inicial escolhida (RN-765). Valores: `feed`, `paineis`, `portal`. |
| `painel_inicial` | text | não | `'meu_trabalho'::text` | Painel aberto quando a página inicial é Painéis (RN-765). Valores: `meu_trabalho`, `operacional`. |
| `portal_inicial_id` | bigint | sim | não se aplica | Portal aberto quando a página inicial é o portal. FK para `portais`. |
| `tema` | text | não | `'sistema'::text` | Tema claro, escuro ou do sistema (RN-766). Valores: `claro`, `escuro`, `sistema`. |
| `densidade` | text | não | `'confortavel'::text` | Densidade das listas (RN-767). Valores: `confortavel`, `compacta`. |
| `fuso` | text | sim | não se aplica | Fuso IANA, ex.: `America/Sao_Paulo` (P-014). |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `portais`

Portais de serviço (D-010), cada um com slug, identidade visual, público ou não. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `slug` | text | não | não se aplica | Trecho da URL em kebab-case, ex.: `atendimento-ti`. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `publico` | boolean | não | `false` | Navegável sem login (P-007). |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `padrao` | boolean | não | `false` | Marca o item padrão. |
| `logo_caminho` | text | sim | não se aplica | Caminho da imagem no bucket público `marca`. |
| `imagem_capa_caminho` | text | sim | não se aplica | Imagem de capa do portal. |
| `cor_primaria` | text | sim | não se aplica | Cor principal em hexadecimal. |
| `cor_secundaria` | text | sim | não se aplica | Cor de destaque em hexadecimal. |
| `texto_boas_vindas` | text | sim | não se aplica | Texto de boas-vindas do portal. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `problemas`

Extensão 1:1 de `tarefas` para PRB. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'problema'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `problema`. |
| `origem_problema` | text | não | `'reativo'::text` | Problema reativo (nasce de incidentes) ou proativo. Valores: `reativo`, `proativo`. |
| `causa_raiz` | text | sim | não se aplica | Causa raiz documentada. |
| `solucao_contorno` | text | sim | não se aplica | Solução de contorno. |
| `artigo_erro_conhecido_id` | bigint | sim | não se aplica | Artigo publicado como erro conhecido. FK para `artigos`. |

#### `publico_portal`

Grupos que enxergam um portal autenticado. Sem linhas, todo usuário logado vê. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `portal_id` | bigint | não | não se aplica | Portal. Chave primária. FK para `portais`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |

#### `regras_aprovacao`

Quem aprova em cada nível (RN-402): gestor do beneficiário, gestor do solicitante, dono do serviço, grupo ou pessoa fixa. Cada regra gera uma ou mais linhas em `aprovacoes`.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nivel_id` | bigint | não | não se aplica | Referência FK para `niveis_aprovacao`. |
| `tipo_aprovador` | text | não | não se aplica | De onde vem o aprovador. Valores: `gestor_beneficiario`, `gestor_solicitante`, `dono_servico`, `grupo`, `pessoa_fixa`. |
| `grupo_id` | bigint | sim | não se aplica | Grupo. FK para `grupos`. |
| `pessoa_id` | uuid | sim | não se aplica | Referência FK para `perfis`. |
| `servico_id` | bigint | sim | não se aplica | Serviço afetado. FK para `servicos`. |

#### `regras_escalonamento`

Ações de escalonamento por percentual consumido de uma definição de SLA. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `definicao_sla_id` | bigint | não | não se aplica | Definição de SLA. FK para `definicoes_sla`. |
| `percentual` | smallint | não | não se aplica | Percentual do prazo que dispara a ação. |
| `acao` | text | não | não se aplica | Ação executada. Valores: `notificar_responsavel`, `notificar_coordenador`, `notificar_grupo`, `reatribuir_grupo`, `subir_prioridade`. |
| `grupo_alvo_id` | bigint | sim | não se aplica | Grupo de destino da ação. FK para `grupos`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `regras_notificacao`

Quando notificar quem e por qual canal. Não existe evento de nota privada nesta tabela. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `tipo_registro` | text | sim | não se aplica | Tipo de registro a que se aplica. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`, `aprovacao`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. Valores: `criado`, `estado_alterado`, `atribuido`, `nota_publica`, `nota_privada`, `aprovacao_solicitada`, `aprovacao_decidida`, `sla_alerta`, `sla_violado`. |
| `destinatarios` | text[] | não | não se aplica | Papéis que recebem. |
| `canais` | text[] | não | não se aplica | Canais de envio. |
| `modelo_id` | bigint | sim | não se aplica | Modelo. FK para `modelos_mensagem`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `relogios_sla`

Um relógio por registro e definição de SLA, com prazo, pausa e desfecho. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `definicao_sla_id` | bigint | não | não se aplica | Definição de SLA. FK para `definicoes_sla`. |
| `estado` | text | não | `'em_curso'::text` | Situação do relógio (RN-317). Valores: `em_curso`, `pausado`, `cumprido`, `violado`, `cancelado`. |
| `iniciado_em` | timestamptz | não | `now()` | Quando o relógio começou. |
| `prazo_em` | timestamptz | não | não se aplica | Prazo. |
| `pausado_desde` | timestamptz | sim | não se aplica | Desde quando está pausado. |
| `minutos_pausados` | integer | não | `0` | Minutos corridos em pausa, só para relatório; o cálculo usa `consumido_minutos`. |
| `concluido_em` | timestamptz | sim | não se aplica | Quando o relógio parou. |
| `violado_em` | timestamptz | sim | não se aplica | Quando o prazo venceu. |
| `ultimo_alerta_percentual` | smallint | não | `0` | Último percentual alertado, para não repetir. |
| `meta_minutos` | integer | não | não se aplica | Meta copiada da definição no nascimento (RN-308); muda só por reclassificação. |
| `consumido_minutos` | integer | não | `0` | Minutos úteis consumidos até `ultimo_reinicio_em`. |
| `ultimo_reinicio_em` | timestamptz | sim | não se aplica | Último início ou retomada; nulo quando pausado ou parado. |
| `proximo_marco_percentual` | smallint | sim | não se aplica | Próximo percentual a disparar. |
| `proximo_marco_em` | timestamptz | sim | não se aplica | Horário do próximo marco, comparado pelo tique (SD-110). |
| `violado_por_reclassificacao` | boolean | não | `false` | Violação causada por reclassificação (RN-321), separada nos relatórios (RN-332). |
| `precisa_recalculo` | boolean | não | `false` | Marcado por feriado ou expediente alterado (RN-319); o tique recalcula em lotes. |

#### `requisicoes`

Extensão 1:1 de `tarefas` para REQ. O estado da REQ é derivado dos RITMs. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'requisicao'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `requisicao`. |
| `submetida_em` | timestamptz | não | `now()` | Quando o carrinho foi submetido. |
| `entregar_ate` | date | sim | não se aplica | Data desejada de entrega informada no carrinho. |

#### `respostas_sensiveis`

Respostas de variáveis marcadas como sensíveis (ex.: CPF, data de nascimento), cifradas no servidor. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `item_requisicao_id` | bigint | não | não se aplica | RITM. Chave primária. FK para `itens_requisicao`. |
| `nome_tecnico` | text | não | não se aplica | Variável respondida. Chave primária. |
| `valor_cifrado` | bytea | não | não se aplica | Valor cifrado (AES-256-GCM). |
| `nonce` | bytea | não | não se aplica | Vetor de inicialização da cifra. |
| `versao_chave` | smallint | não | `1` | Versão da chave de cifra, para rotação. |

#### `servicos`

Serviços de negócio e sistemas (CMDB leve). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `criticidade` | text | não | `'media'::text` | Criticidade do serviço. Valores: `alta`, `media`, `baixa`. |
| `grupo_suporte_id` | bigint | sim | não se aplica | Grupo que dá suporte ao serviço. FK para `grupos`. |
| `dono_id` | uuid | sim | não se aplica | Dono do serviço, usado como aprovador na regra `dono_servico`. FK para `perfis`. |
| `janela_manutencao` | text | sim | não se aplica | Janela de manutenção do serviço, em texto livre. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `slugs_antigos_portal`

Slugs anteriores de portal, para responder 301 ao endereço antigo (ADR 0026). Preenchida pelo gatilho de `portais`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `slug` | text | não | não se aplica | Slug anterior do portal. Chave primária. Chave primária. |
| `portal_id` | bigint | não | não se aplica | Portal que usa o slug atual. FK para `portais`. |
| `substituido_em` | timestamptz | não | `now()` | Quando o slug foi trocado. |

#### `solicitacoes_titular`

Pedidos de titulares de dados (LGPD): acesso, correção, portabilidade, anonimização, eliminação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `titular_id` | uuid | sim | não se aplica | Titular dos dados. FK para `perfis`. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Valores: `acesso`, `correcao`, `portabilidade`, `anonimizacao`, `eliminacao`, `informacao`. |
| `estado` | text | não | `'recebida'::text` | Estado atual. Valores: `recebida`, `em_analise`, `atendida`, `negada`. |
| `justificativa` | text | sim | não se aplica | Justificativa em texto. |
| `prazo_em` | timestamptz | não | não se aplica | Prazo. |
| `atendida_por` | uuid | sim | não se aplica | Quem atendeu o pedido. FK para `perfis`. |
| `atendida_em` | timestamptz | sim | não se aplica | Quando o pedido foi atendido. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `tarefas`

Tabela base de todo registro (REQ, RITM, SCTASK, INC, ITASK, PRB, PTASK, CHG, CTASK): número, estado, prioridade, pessoas, grupo, sensibilidade, busca. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `numero` | text | não | não se aplica | Número legível por tipo (P-005), gerado por gatilho, imutável. |
| `tipo` | text | não | não se aplica | Tipo do registro (glossário). Parte da FK composta para `estados_por_tipo`. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`. |
| `pai_id` | bigint | sim | não se aplica | Pai na hierarquia: RITM > REQ, SCTASK > RITM, ITASK > INC, PTASK > PRB, CTASK > CHG. Imutável. FK para `tarefas`. |
| `estado` | text | não | não se aplica | Estado canônico do tipo; validado pela FK `(tipo, estado)`. Parte da FK composta para `estados_por_tipo`. Valores: `em_espera`. |
| `motivo_espera` | text | sim | não se aplica | Motivo quando o estado é `em_espera`. FK para `motivos_espera`. |
| `titulo` | text | não | não se aplica | Título curto. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `impacto` | text | sim | não se aplica | Impacto no negócio. Valores: `alto`, `medio`, `baixo`. |
| `urgencia` | text | sim | não se aplica | Urgência para o negócio. Valores: `alta`, `media`, `baixa`. |
| `prioridade` | text | sim | não se aplica | Prioridade calculada pela matriz impacto x urgência. Valores: `P1`, `P2`, `P3`, `P4`. |
| `solicitante_id` | uuid | sim | não se aplica | Quem pede. FK para `perfis`. |
| `aberto_por_id` | uuid | sim | não se aplica | Quem registrou (pode ser o agente em nome do solicitante). FK para `perfis`. |
| `grupo_atribuido_id` | bigint | sim | não se aplica | Grupo responsável pela fila. FK para `grupos`. |
| `responsavel_id` | uuid | sim | não se aplica | Pessoa responsável. FK para `perfis`. |
| `categoria_id` | bigint | sim | não se aplica | Categoria. FK para `categorias_registro`. |
| `servico_id` | bigint | sim | não se aplica | Serviço afetado. FK para `servicos`. |
| `sistemas_afetados` | text | sim | não se aplica | Sistemas afetados em texto livre (CMDB leve). |
| `canal_abertura` | text | não | `'portal'::text` | Canal pelo qual o registro chegou. Valores: `portal`, `agente`, `email`, `api`, `webhook`, `monitoramento`, `chat`, `telefone`, `sistema`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. FK para `origens_integracao`. |
| `portal_id` | bigint | sim | não se aplica | Portal. FK para `portais`. |
| `sensivel` | boolean | não | `false` | Registro sensível (RH, segurança): exige o grupo restrito. |
| `grupo_restrito_id` | bigint | sim | não se aplica | Único grupo que atende registros sensíveis deste item ou registro. FK para `grupos`. |
| `reatribuicoes` | smallint | não | `0` | Quantas vezes mudou de grupo (RN-008). |
| `reaberturas` | smallint | não | `0` | Quantas vezes foi reaberto (RN-012). |
| `prioridade_ajustada` | boolean | não | `false` | Prioridade mudada fora da matriz (RN-302). |
| `motivo_ajuste_prioridade` | text | sim | não se aplica | Justificativa do ajuste de prioridade. |
| `motivo_cancelamento_id` | bigint | sim | não se aplica | Motivo do cancelamento. FK para `motivos_cancelamento`. |
| `observacao_cancelamento` | text | sim | não se aplica | Observação livre do cancelamento. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `versao` | integer | não | `1` | Contador de alterações para trava otimista (o servidor envia a versão lida). |
| `resolvido_em` | timestamptz | sim | não se aplica | Quando foi resolvido. |
| `fechado_em` | timestamptz | sim | não se aplica | Quando chegou a estado terminal. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text gerado com a configuração `public.feedsm_portugues` (sem acento, ADR 0024) e pesos por campo. |

#### `tarefas_catalogo`

Extensão 1:1 de `tarefas` para SCTASK, com a etapa do modelo que a gerou. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'tarefa_catalogo'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `tarefa_catalogo`. |
| `etapa_modelo_id` | bigint | sim | não se aplica | Etapa do modelo que gerou a tarefa. FK para `etapas_modelo_tarefas`. |
| `ordem` | smallint | não | `1` | Ordem de exibição ou de execução. |

#### `tarefas_mudanca`

Extensão 1:1 de `tarefas` para CTASK, com fase e horário planejado. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'tarefa_mudanca'::text` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `tarefa_mudanca`. |
| `fase` | text | não | não se aplica | Fase da tarefa de mudança. Valores: `planejamento`, `implementacao`, `teste`, `revisao`. |
| `planejado_inicio` | timestamptz | sim | não se aplica | Início planejado. |
| `planejado_fim` | timestamptz | sim | não se aplica | Fim planejado. |

#### `variaveis_item`

Rascunho editável das variáveis do formulário de um item. Ao publicar, vira `versoes_formulario`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `nome_tecnico` | text | não | não se aplica | Nome técnico em snake_case, chave da resposta. |
| `rotulo` | text | não | não se aplica | Texto exibido na interface, configurável. |
| `ajuda` | text | sim | não se aplica | Texto de ajuda abaixo do campo. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Valores: `texto`, `texto_longo`, `numero`, `data`, `data_hora`, `escolha_unica`, `escolha_multipla`, `sim_nao`, `usuario`, `grupo`, `email`, `anexo`. |
| `obrigatoria` | boolean | não | `false` | Resposta obrigatória. |
| `sensivel` | boolean | não | `false` | Exige restrição extra de acesso. |
| `ordem` | smallint | não | `0` | Ordem de exibição ou de execução. |
| `opcoes` | jsonb | sim | não se aplica | Opções de escolha. |
| `validacao` | jsonb | sim | não se aplica | Regras de validação do campo em JSON. |
| `condicao_visibilidade` | jsonb | sim | não se aplica | Condição em JSON para mostrar o campo. |

#### `versoes_formulario`

Versões imutáveis do formulário de um item. Cada RITM aponta para a versão com que foi pedido. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `versao` | integer | não | não se aplica | Número sequencial por item. |
| `definicao` | jsonb | não | não se aplica | Lista JSON das variáveis congelada na publicação. |
| `publicado_por` | uuid | sim | não se aplica | Quem publicou a versão. FK para `perfis`. |
| `publicado_em` | timestamptz | não | `now()` | Quando foi publicado. |

#### `versoes_notas_privadas`

Versão anterior de cada nota privada editada ou excluída, gravada por gatilho e imutável; leitura sob `pode_ler_interno` (RN-364, RN-371). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nota_id` | bigint | não | não se aplica | Nota privada alterada. FK para `notas_privadas`. |
| `tarefa_id` | bigint | não | não se aplica | Registro da nota, copiado para a política de leitura. FK para `tarefas`. |
| `operacao` | text | não | não se aplica | Tipo de alteração. Valores: `edicao`, `exclusao`. |
| `corpo_anterior` | text | não | não se aplica | Texto da nota antes da alteração; fica fora da auditoria genérica. |
| `alterado_por` | uuid | sim | não se aplica | Pessoa que alterou a nota. |
| `registrado_em` | timestamptz | não | `now()` | Momento da alteração. |

#### `vinculos_tarefas`

Vínculos entre registros: `causado_por`, `resolve`, `duplicado_de`, `relacionado`, `pai_filho`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `origem_id` | bigint | não | não se aplica | Origem de integração ou registro de origem do vínculo. FK para `tarefas`. |
| `destino_id` | bigint | não | não se aplica | Registro de destino do vínculo. FK para `tarefas`. |
| `tipo` | text | não | não se aplica | Tipo de vínculo (glossário). Valores: `causado_por`, `resolve`, `duplicado_de`, `relacionado`, `pai_filho`. |
| `criado_por` | uuid | sim | não se aplica | Quem criou. FK para `perfis`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `violacoes_sla`

Uma linha por relógio de SLA vencido (RN-325 a RN-327), com a meta, o prazo, o responsável e o grupo no momento da violação e a justificativa, gravada uma vez. Imutável fora a justificativa; só linhas de lote de demonstração podem ser apagadas.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `relogio_id` | bigint | não | não se aplica | Relógio de SLA. FK para `relogios_sla`. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `definicao_sla_id` | bigint | não | não se aplica | Definição de SLA. FK para `definicoes_sla`. |
| `metrica` | text | não | não se aplica | Resposta ou resolução. Valores: `resposta`, `resolucao`. |
| `meta_minutos` | integer | não | não se aplica | Meta do SLA no momento da violação. |
| `prazo_em` | timestamptz | não | não se aplica | Prazo. |
| `violado_em` | timestamptz | não | `now()` | Quando o prazo venceu. |
| `prioridade` | text | sim | não se aplica | Prioridade calculada pela matriz impacto x urgência. Valores: `P1`, `P2`, `P3`, `P4`. |
| `responsavel_id` | uuid | sim | não se aplica | Pessoa responsável. FK para `perfis`. |
| `grupo_id` | bigint | sim | não se aplica | Grupo. FK para `grupos`. |
| `justificativa` | text | sim | não se aplica | Justificativa, gravada uma vez (RN-325). |
| `justificado_por` | uuid | sim | não se aplica | Quem justificou. FK para `perfis`. |
| `justificado_em` | timestamptz | sim | não se aplica | Quando justificou. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |

#### `visoes_salvas`

Visões salvas de lista, kanban e calendário (filtros, agrupamento, raias, colunas), pessoais ou compartilhadas com um grupo. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `dono_id` | uuid | não | não se aplica | Dono da visão. FK para `perfis`. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `formato` | text | não | não se aplica | Formato da visão. Valores: `lista`, `kanban`, `calendario`. |
| `filtros` | jsonb | não | `'{}'::jsonb` | Filtros da visão em JSON validado pelo servidor. |
| `agrupar_por` | text | sim | não se aplica | Campo que define as colunas do kanban. Valores: `estado`, `grupo`, `responsavel`, `prioridade`, `pai`. |
| `raias_por` | text | sim | não se aplica | Campo das raias do kanban. Valores: `responsavel`, `prioridade`, `tipo`, `grupo`. |
| `colunas` | jsonb | sim | não se aplica | Colunas visíveis e larguras. |
| `ordenacao` | text | não | `'prioridade'::text` | Ordenação padrão. Valores: `prioridade`, `prazo_sla`, `criado_em`, `atualizado_em`. |
| `compartilhada_grupo_id` | bigint | sim | não se aplica | Grupo com quem a visão é compartilhada. FK para `grupos`. |
| `padrao` | boolean | não | `false` | Marca o item padrão. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

#### `webhooks_saida`

Webhooks de saída configurados pelo administrador, com segredo de assinatura cifrado. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `url` | text | não | não se aplica | URL HTTPS de destino. |
| `segredo_cifrado` | bytea | não | não se aplica | Segredo HMAC cifrado no servidor. |
| `segredo_nonce` | bytea | não | não se aplica | Nonce de 12 bytes do segredo HMAC cifrado (ADR 0023). |
| `versao_chave` | smallint | não | `1` | Versão da chave de cifragem do segredo. |
| `ultimo_sucesso_em` | timestamptz | sim | não se aplica | Última entrega com 2xx; base da regra das 72 horas (RN-597). |
| `eventos` | text[] | não | não se aplica | Eventos assinados. |
| `tipos_registro` | text[] | não | `'{}'::text[]` | Tipos de registro filtrados; vazio é todos. |
| `estado` | text | não | `'ativa'::text` | Ativo ou desativado. Valores: `ativa`, `desativada_por_falhas`, `desativada`. |
| `falhas_consecutivas` | smallint | não | `0` | Falhas seguidas; ao limite, o webhook é desativado. |
| `criado_por` | uuid | sim | não se aplica | Quem criou. FK para `perfis`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
