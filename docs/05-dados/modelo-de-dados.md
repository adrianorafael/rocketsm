# Modelo de dados do FeedSM

Este documento descreve o modelo de dados do FeedSM: entidades, relações, decisões de modelagem (herança da Task, notas públicas e privadas, numeração, auditoria, feed, SLA, integrações, modo demonstração), índices principais, estimativa de volume e o dicionário de dados completo, tabela por tabela. A fonte executável é [esquema-sql-inicial.sql](esquema-sql-inicial.sql), rascunho da Fase 1 que já roda em ordem num Postgres 16 com os schemas do Supabase simulados; as políticas de acesso estão em [politicas-rls.md](politicas-rls.md) e a retenção em [retencao-e-lgpd.md](retencao-e-lgpd.md). Este documento não tem faixa de IDs própria no README de controle: as decisões são citadas pelo nome da seção e pelas premissas `P-nnn` e decisões `D-nnn`. Tudo aqui é **MVP**, salvo marcação contrária.

## 1. Convenções

| Convenção | Regra | Origem |
| --- | --- | --- |
| Nomes | Tabelas no plural em `snake_case` português, colunas no singular, nomes técnicos do glossário (`item_requisicao`, `tarefa_catalogo`, `em_espera`) | [glossário](../00-controle/glossario.md) |
| Chaves | `bigint generated always as identity`; pessoas por `uuid`, o mesmo de `auth.users` | skill, `schema.sql.template` |
| Domínios | `text` com `check` ou tabela de domínio com FK; nunca `enum` | skill, regra 6 do template |
| Datas | `timestamptz` em UTC; o fuso de exibição vem de `instalacao.fuso` e `perfis.fuso` | P-014 |
| RLS | Ligada logo depois de cada `create table`; nenhuma tabela de `public` sem ela (69 tabelas e 4 partições conferidas no catálogo) | P13 da skill |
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
  grupos ||--o{ acessos_grupo_tipo : "le ou atende tipo"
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
  modelos_tarefas ||--o{ etapas_modelo_tarefas : "etapas"
  portais ||--o{ publico_portal : "publico"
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
  tarefas ||--o{ aprovacoes : "APR"
  perfis ||--o{ aprovacoes : "aprovador"
  tarefas ||--o{ eventos_atividade : "linha do tempo"
  perfis ||--o{ notificacoes_app : "recebe"
  notas_publicas ||--o{ fila_envios : "origem do texto"
  modelos_mensagem ||--o{ fila_envios : "modelo"
  modelos_mensagem ||--o{ regras_notificacao : "usa"
  eventos_atividade {
    bigint id PK
    bigint tarefa_id FK
    text tipo_evento
    text visibilidade
    text resumo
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
  relogios_sla ||--o{ eventos_relogio_sla : "historico"
  perfis ||--o{ visoes_salvas : "dono"
  grupos ||--o{ limites_wip : "WIP"
  estados_por_tipo ||--o{ limites_wip : "coluna"
  relogios_sla {
    bigint id PK
    text estado
    timestamptz prazo_em
    timestamptz pausado_desde
    integer minutos_pausados
  }
```

### 2.6 Integrações

```mermaid
erDiagram
  origens_integracao ||--o{ mapeamentos_integracao : "mapeia"
  origens_integracao ||--o{ eventos_recebidos : "recebe"
  origens_integracao ||--o{ tarefas : "abriu"
  eventos_recebidos }o--o| tarefas : "resultou em"
  tarefas ||--o{ mensagens_email : "thread"
  webhooks_saida ||--o{ entregas_webhook : "entregas"
  origens_integracao {
    bigint id PK
    text tipo
    text token_prefixo
    bytea token_hash UK
    text_array escopos
  }
  eventos_recebidos {
    bigint id PK
    text chave_deduplicacao
    text resultado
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
  }
  acessos_dado_pessoal {
    bigint id PK
    uuid leitor_id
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
| Mudar visibilidade de uma nota | Não existe no MVP (nota não se edita) | Um `update` |

O custo da escolha (o `union` da linha do tempo) é pequeno e a defesa em profundidade pedida por R-001 é estrutural. Notas não são editáveis no MVP; o administrador pode ocultar com motivo (`oculta_em`, `oculta_por`, `motivo_ocultar`), e o corpo fica guardado para a auditoria.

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
| Quem, quando, antes e depois | Gatilho genérico `privado.registrar_auditoria()` em 19 tabelas grava `ator_id` (`auth.uid()`), `ator_tipo` (`usuario`, `integracao`, `sistema`), `tabela`, `registro_id`, `tarefa_id`, `operacao`, `antes` e `depois` em jsonb. Ações de negócio sem linha alterada (login de administrador, exportação, carga de lote) usam `operacao = 'ACAO'` e `acao`. |
| Sem UPDATE nem DELETE | Gatilho `trg_auditoria_imutavel` levanta erro em qualquer `update` ou `delete`, inclusive do dono. Grants: `service_role` só tem `select` e `insert` (testado: `permission denied` para o `service_role`, erro do gatilho para o `postgres`). |
| Sem FK | Uma FK com `on delete set null` viraria UPDATE na trilha; `ator_id` e `tarefa_id` são valores soltos. |
| Sem cópia de conteúdo sensível | O gatilho recebe as colunas a omitir: `corpo` das notas, `respostas` do RITM, `token_hash`, `segredo_cifrado`. Colunas `busca` e `atualizado_em` nunca entram. |
| Registro sensível | A linha herda `tarefas.sensivel`; só o auditor lê (politicas-rls.md). |
| Retenção sem DELETE | Particionada por ano (`auditoria_2026`, `auditoria_2027`, ...). Expurgo é `drop table auditoria_AAAA` da partição vencida, por migração revisada, depois do prazo de `instalacao.retencao_auditoria_anos` (RN-618). |
| Integração identificada | O servidor faz `set local feedsm.ator_tipo = 'integracao'` e `set local feedsm.origem_integracao_id` antes de gravar. |

Limite conhecido: o dono do banco (`postgres`, usado nas migrações) pode desligar o gatilho ou apagar a partição. Isso é DDL e só acontece por migração versionada e revisada (R10, R13). A mitigação adicional é exportar mensalmente a partição corrente para armazenamento externo de somente gravação (Fase 2, procedimento em `08-processos`).

## 10. Feed: tabela de eventos, não visão derivada

**Decisão: tabela `eventos_atividade` preenchida pelo servidor e por gatilhos, com `visibilidade` (`publica` ou `interna`).**

| Critério | Tabela de eventos (escolhida) | Visão derivada (`union` de notas, auditoria e aprovações) |
| --- | --- | --- |
| Custo de leitura do feed | Um índice por `(tarefa_id, criado_em)` e participantes | `union` de várias tabelas grandes a cada abertura |
| Texto do evento | `resumo` escrito na hora, já sem dado interno | Montado a cada leitura, com risco de expor campo interno |
| Visibilidade | Coluna explícita com `check` (`nota_interna` sempre `interna`) | Regra espalhada em cada ramo do `union` |
| Retenção | Própria (2 anos, RN-619) | Herdada das tabelas de origem |
| Risco | Esquecer de gravar um evento | Vazamento por um ramo mal filtrado |

O feed pessoal é a função `public.meu_feed()` (politicas-rls.md, seção 5.9): eventos dos registros em que a pessoa participa ou é responsável, passando pela RLS.

## 11. Notificações: fila de saída

`notificacoes_app` é a caixa dentro do app. `fila_envios` é a fila de saída (outbox) de e-mail, Slack e Teams: a transação que muda o registro grava a linha na fila; uma rotina agendada envia, com `tentativas`, `proxima_tentativa_em` (espera exponencial) e `estado`. Assim uma falha do provedor não desfaz o atendimento, e nenhum envio sai de dentro de um gatilho. O texto é montado só com campos públicos e `nota_publica_id`; não existe coluna nem regra que referencie nota privada. Regras em RN-450 a RN-499; a rotina agendada e o provedor (L-001) ficam para [../07-integracoes/](../07-integracoes/).

## 12. Integrações

| Tabela | Papel |
| --- | --- |
| `origens_integracao` | Conta de integração (P-013): nunca é usuário. Token mostrado uma vez; guardado só `token_hash` (SHA-256) e `token_prefixo`. Escopos, IPs, validade, revogação. |
| `mapeamentos_integracao` | Regras de um webhook genérico para campos do INC; predefinições `alertmanager` e `grafana` no MVP (P-009). |
| `eventos_recebidos` | `unique (origem_id, chave_deduplicacao)`: o mesmo alerta repetido vira `deduplicado` e incrementa `incidentes.ocorrencias`. Carga guardada 90 dias. |
| `mensagens_email` | Message-ID e In-Reply-To para ligar a resposta por e-mail ao registro certo (D-006). |
| `identidades_externas` | Liga a conta do Slack ou Teams ao perfil, para "assumir" e "aprovar" pelo chat. |
| `webhooks_saida`, `entregas_webhook` | Webhooks de saída com segredo cifrado e histórico de entregas com novas tentativas. A carga nunca inclui nota privada. |

## 13. SLA

| Tabela | Conteúdo |
| --- | --- |
| `calendarios`, `horarios_expediente`, `feriados` | Ex.: "Comercial SP": segunda a sexta, 08:00 a 18:00, `America/Sao_Paulo`, feriados nacionais e de São Paulo. "24x7" com `vinte_quatro_sete = true`. |
| `definicoes_sla` | Por tipo, nível (`pedido` para o que o usuário vê, `tarefa` para o time), métrica, prioridade ou item de catálogo, duração em minutos úteis e estados de pausa. As de fábrica (D-007) vêm com `padrao_itil = true`; valores em RN-300 a RN-349. |
| `regras_escalonamento` | Ex.: a 75% notificar o coordenador; a 100% notificar o grupo e subir prioridade. |
| `relogios_sla` | Um por registro e definição: `prazo_em`, `pausado_desde`, `minutos_pausados`, desfecho. Índice parcial `idx_relogios_sla_vencimento` nos relógios em andamento, para a rotina de alertas. |
| `eventos_relogio_sla` | Cada pausa, retomada e recálculo, com motivo. Explica ao auditor por que o prazo mudou. |

**Dado** o INC0004512 P2 com SLA de resolução de 8 horas úteis no calendário "Comercial SP", aberto às 16:00 de uma sexta,
**Quando** o agente põe em `em_espera` com `aguardando_usuario` às 17:00 e retoma às 10:00 de segunda,
**Então** `relogios_sla.minutos_pausados` soma só o expediente pausado (60 minutos de sexta e 120 de segunda), e `eventos_relogio_sla` tem as linhas `pausar` e `retomar`.

## 14. Modo demonstração (P-008): coluna `lote_demo_id`

**Decisão: coluna `lote_demo_id uuid null references lotes_demo on delete cascade` nas tabelas de dados de negócio**, e não uma tabela de rastreio.

| Critério | Coluna (escolhida) | Tabela de rastreio `(lote, tabela, id)` |
| --- | --- | --- |
| Remoção total | `delete from lotes_demo where id = $1` apaga em cascata | Laço por tabela e id, fácil esquecer uma |
| Linha criada como efeito (eventos, participantes) | Herda o registro pai por FK em cascata | Precisa ser registrada à parte |
| Garantia de não misturar | Consulta `where lote_demo_id is not null` mostra tudo que é fictício | Precisa de `join` |
| Custo | Uma coluna nula e um índice parcial por tabela | Uma tabela grande |

Tabelas com a coluna: `perfis`, `grupos`, `portais`, `itens_catalogo`, `tarefas`, `aprovacoes`, `notas_publicas`, `notas_privadas`, `anexos`, `eventos_atividade`, `artigos`. As demais filhas (extensões, participantes, relógios, vínculos) saem em cascata pelo registro. Usuários fictícios também precisam sair do Supabase Auth: a rotina de remoção apaga os objetos de Storage do lote, depois os usuários pelo Auth Admin API, depois a linha de `lotes_demo` (ordem da skill para Storage e Auth). Linhas de lote não são auditadas linha a linha: a carga e a remoção geram um evento `ACAO` cada. A carga só roda com `FEEDSM_PERMITE_DEMO=true` (P-008), conferido por `lib/env.ts` e pela rotina. Regras de negócio em RN-650 a RN-699.

## 15. Índices principais

| Índice | Consulta que atende | Por quê |
| --- | --- | --- |
| `idx_tarefas_fila (grupo_atribuido_id, estado, prioridade, criado_em)` | Fila do grupo e kanban por grupo | Tela mais usada pelos agentes; também atende o atalho da política de RLS |
| `idx_tarefas_responsavel (responsavel_id, estado)` | "Meus registros" | Segunda tela mais usada |
| `idx_tarefas_solicitante (solicitante_id, criado_em desc)` | "Meus pedidos" no portal | Portal com até 2.000 usuários |
| `idx_tarefas_pai (pai_id)` | RITMs de uma REQ, tarefas de um INC, ramos SCTASK da RLS | FK sem índice automático no Postgres |
| `idx_tarefas_busca gin (busca)` | Busca global (P-018) | Full text com dicionário `portuguese` |
| `idx_participantes_usuario (usuario_id, tarefa_id)` | RLS de solicitante e feed | Toda política de participante filtra por `usuario_id` |
| `idx_membros_grupo_usuario (usuario_id, grupo_id)` | `privado.meus_grupos()` | Chamada uma vez por consulta, mas em toda consulta |
| `idx_notas_publicas_tarefa`, `idx_notas_privadas_tarefa (tarefa_id, criado_em)` | Linha do tempo do registro | Ordenação por data dentro do registro |
| `idx_eventos_tarefa (tarefa_id, criado_em desc)` | Feed e linha do tempo | Paginação por data |
| `idx_aprovacoes_aprovador (aprovador_id, estado)` | "Minhas aprovações pendentes" | Tela do aprovador e lembretes |
| `idx_relogios_sla_vencimento (prazo_em) where estado = 'em_andamento'` | Rotina de alertas e escalonamento | Índice parcial pequeno |
| `idx_fila_envios_pendentes (proxima_tentativa_em) where estado in (...)` | Rotina de envio | Índice parcial |
| `uq_origens_token_hash (token_hash)` | Autenticação de integração | Busca exata por hash |
| `eventos_recebidos unique (origem_id, chave_deduplicacao)` | Deduplicação | Garante idempotência sob concorrência |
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

**Dado** um lote de demonstração com 300 registros, 40 pessoas e 20 anexos,
**Quando** o administrador remove o lote,
**Então** `select count(*) from tarefas where lote_demo_id is not null` devolve 0, os 40 usuários fictícios somem do Auth e os 20 objetos somem do bucket.

## 18. Dicionário de dados

Gerado a partir do catálogo do Postgres depois de aplicar [esquema-sql-inicial.sql](esquema-sql-inicial.sql), com descrição escrita por coluna. "Valores" lista o domínio do `check`. Tipos `text[]` aparecem como `text[]`. As partições `auditoria_AAAA` têm as mesmas colunas de `auditoria`.

#### `acessos_dado_pessoal`

Registro somente inclusão de cada leitura de dado pessoal fora do fluxo normal (perfil completo, resposta sensível, exportação, registro sensível). Exigência do nível N3. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `leitor_id` | uuid | não | não se aplica | Quem leu o dado. |
| `titular_id` | uuid | sim | não se aplica | Titular cujo dado foi lido (sem FK). |
| `recurso` | text | não | não se aplica | Tipo de dado acessado. Valores: `perfil_completo`, `resposta_sensivel`, `exportacao`, `registro_sensivel`, `auditoria`, `relatorio_pessoas`. |
| `referencia` | text | sim | não se aplica | Número do registro ou id do objeto. |
| `finalidade` | text | não | não se aplica | Finalidade. |
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |
| `acessado_em` | timestamptz | não | `now()` | Instante do acesso. |

#### `acessos_grupo_tipo`

Concede a um grupo leitura ou atendimento de todos os registros de um tipo, além dos atribuídos a ele. Ex.: grupo "Gestão de Problemas" com `ler` em `incidente`. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Chave primária. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`. |
| `nivel` | text | não | não se aplica | Nível. Valores: `ler`, `atender`. |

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
| `caminho` | text | não | não se aplica | Caminho do objeto no Storage, gerado pelo servidor. |
| `nome_original` | text | não | não se aplica | Nome do arquivo como enviado (exibição apenas). |
| `mime` | text | não | não se aplica | Tipo MIME conferido pelos bytes. |
| `tamanho` | integer | não | não se aplica | Tamanho em bytes (até 25 MB, P-015). |
| `sha256` | bytea | sim | não se aplica | Hash do arquivo. |
| `verificacao` | text | não | `'pendente'` | Resultado do antivírus (P-015). Valores: `pendente`, `limpo`, `infectado`, `erro`. |
| `verificado_em` | timestamptz | sim | não se aplica | Quando o antivírus respondeu. |
| `enviado_por` | uuid | sim | `auth.uid()` | Quem enviou; preenchido com `auth.uid()`. FK para `perfis`. |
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
| `estado` | text | não | `'pendente'` | Estado atual. Valores: `pendente`, `aprovada`, `rejeitada`, `cancelada`. |
| `etapa` | smallint | não | `1` | Etapa da cadeia de aprovação. |
| `regra` | text | não | `'individual'` | Regra da aprovação. Valores: `individual`, `qualquer_um_do_grupo`, `todos_do_grupo`. |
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
| `estado` | text | não | `'rascunho'` | Estado atual. Valores: `rascunho`, `publicado`, `arquivado`. |
| `visibilidade` | text | não | `'interno'` | Quem pode ler. Valores: `interno`, `portal`, `publico`. |
| `erro_conhecido` | boolean | não | `false` | Marca o artigo como erro conhecido. |
| `problema_id` | bigint | sim | não se aplica | Problema de origem do erro conhecido. FK para `tarefas`. |
| `autor_id` | uuid | sim | não se aplica | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `publicado_em` | timestamptz | sim | não se aplica | Quando foi publicado. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text com dicionário `portuguese` (P-018). |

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
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |

#### `calendarios`

Calendários de expediente usados pelo SLA. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `fuso` | text | não | `'America/Sao_Paulo'` | Fuso IANA, ex.: `America/Sao_Paulo` (P-014). |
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
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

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
| `estados_pausa` | text[] | não | `'{em_espera}'` | Estados em que o relógio pausa. |
| `alerta_percentuais` | smallint[] | não | `'{50,75,90}'` | Percentuais do prazo em que o sistema alerta. |
| `padrao_itil` | boolean | não | `false` | Definição de fábrica (D-007). |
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
| `escopo` | text | não | `'aprovacoes'` | Escopo da delegação. Valores: `aprovacoes`. |
| `inicio_em` | timestamptz | não | não se aplica | Início da vigência. |
| `fim_em` | timestamptz | não | não se aplica | Fim da vigência. |
| `motivo` | text | sim | não se aplica | Motivo informado. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

#### `entregas_webhook`

Cada tentativa de entrega de um webhook de saída, com carga, estado e status HTTP. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `webhook_id` | bigint | não | não se aplica | Webhook. FK para `webhooks_saida`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `carga` | jsonb | não | não se aplica | Corpo JSON recebido ou enviado. |
| `estado` | text | não | `'pendente'` | Estado atual. Valores: `pendente`, `entregue`, `falhou`, `descartado`. |
| `tentativas` | smallint | não | `0` | Número de tentativas feitas. |
| `status_http` | smallint | sim | não se aplica | Status HTTP da resposta. |
| `proxima_tentativa_em` | timestamptz | não | `now()` | Quando a rotina tenta de novo (espera exponencial). |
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
| `tipo_evento` | text | não | não se aplica | Tipo do evento. Valores: `criado`, `estado_alterado`, `atribuido`, `nota_publica`, `nota_interna`, `anexo`, `aprovacao_solicitada`, `aprovacao_decidida`, `sla_alerta`, `sla_violado`, `vinculo`, `prioridade_alterada`. |
| `visibilidade` | text | não | não se aplica | Pública (solicitante vê) ou interna (só quem atende). Valores: `publica`, `interna`. |
| `resumo` | text | não | não se aplica | Texto curto do evento, sem conteúdo de nota privada. |
| `dados` | jsonb | não | `'{}'::jsonb` | Dados estruturados do evento (ids, estados de e para). |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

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
| `carga` | jsonb | não | não se aplica | Corpo JSON recebido ou enviado. |
| `resultado` | text | não | não se aplica | Resultado. Valores: `criado`, `atualizado`, `deduplicado`, `resolvido`, `rejeitado`, `erro`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `erro` | text | sim | não se aplica | Erro resumido. |
| `ip` | inet | sim | não se aplica | Endereço IP de origem. |
| `recebido_em` | timestamptz | não | `now()` | Instante do recebimento. |

#### `eventos_relogio_sla`

Histórico de cada relógio de SLA: início, pausa, retomada, cumprimento, violação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `relogio_id` | bigint | não | não se aplica | Relógio de SLA. FK para `relogios_sla`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. Valores: `iniciar`, `pausar`, `retomar`, `cumprir`, `violar`, `cancelar`, `recalcular`, `alertar`. |
| `motivo` | text | sim | não se aplica | Motivo informado. |
| `ocorrido_em` | timestamptz | não | `now()` | Instante do evento. |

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
| `canal` | text | não | não se aplica | Canal de envio. Valores: `email`, `slack`, `teams`. |
| `destino` | text | não | não se aplica | Endereço de destino (e-mail, canal, webhook do Teams). |
| `destinatario_id` | uuid | sim | não se aplica | Pessoa destinatária. FK para `perfis`. |
| `tarefa_id` | bigint | sim | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `nota_publica_id` | bigint | sim | não se aplica | Nota pública relacionada. FK para `notas_publicas`. |
| `modelo_id` | bigint | sim | não se aplica | Modelo. FK para `modelos_mensagem`. |
| `assunto` | text | sim | não se aplica | Assunto da mensagem. |
| `corpo` | text | não | não se aplica | Corpo final renderizado, só com conteúdo público. |
| `estado` | text | não | `'pendente'` | Estado atual. Valores: `pendente`, `enviando`, `enviado`, `falhou`, `descartado`. |
| `tentativas` | smallint | não | `0` | Número de tentativas feitas. |
| `proxima_tentativa_em` | timestamptz | não | `now()` | Quando a rotina tenta de novo (espera exponencial). |
| `ultimo_erro` | text | sim | não se aplica | Último erro do provedor, sem dado pessoal. |
| `id_externo` | text | sim | não se aplica | Identificador no sistema externo. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `enviado_em` | timestamptz | sim | não se aplica | Quando foi enviado. |

#### `grupos`

Grupos de atendimento, de aprovação e o comitê de mudanças (CAB), com hierarquia opcional de um nível (P-017). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `descricao` | text | sim | não se aplica | Texto descritivo. |
| `finalidade` | text | não | `'atendimento'` | Atendimento, aprovação ou comitê de mudanças. Valores: `atendimento`, `aprovacao`, `cab`. |
| `email` | text | sim | não se aplica | Endereço de e-mail. |
| `pai_id` | bigint | sim | não se aplica | Registro ou item pai. FK para `grupos`. |
| `visivel_para_grupo_pai` | boolean | não | `false` | Membros do grupo pai veem os registros deste grupo (P-017). |
| `restrito` | boolean | não | `false` | Grupo de itens sensíveis. |
| `atribuicao` | text | não | `'manual'` | Regra de atribuição dentro do grupo (rodízio na Fase 2). Valores: `manual`, `rodizio`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |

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
| `usuario_id` | uuid | não | não se aplica | Pessoa. FK para `perfis`. |
| `provedor` | text | não | não se aplica | Provedor de chat. Chave primária. Valores: `slack`, `teams`. |
| `id_externo` | text | não | não se aplica | Identificador no sistema externo. Chave primária. |
| `vinculado_em` | timestamptz | não | `now()` | Quando o vínculo foi feito. |

#### `incidentes`

Extensão 1:1 de `tarefas` para INC. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'incidente'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `incidente`. |
| `incidente_grave` | boolean | não | `false` | Incidente grave (major incident). |
| `codigo_resolucao` | text | sim | não se aplica | Código de resolução. Valores: `resolvido_definitivo`, `solucao_contorno`, `nao_reproduzido`, `duplicado`, `resolvido_pelo_usuario`. |
| `notas_resolucao` | text | sim | não se aplica | Texto de resolução, visível ao solicitante. |
| `resolvido_por_id` | uuid | sim | não se aplica | Quem resolveu. FK para `perfis`. |
| `confirmacao_prazo_em` | timestamptz | sim | não se aplica | Até quando o solicitante confirma a resolução antes do fechamento automático. |
| `chave_correlacao` | text | sim | não se aplica | Chave para correlacionar alertas repetidos ao mesmo incidente. |
| `ocorrencias` | integer | não | `1` | Quantos alertas foram agrupados no incidente. |
| `ultima_ocorrencia_em` | timestamptz | sim | não se aplica | Último alerta agrupado. |

#### `instalacao`

Linha única com a configuração da instalação: empresa, fuso, marca, métodos de login, MFA por papel, retenção, encarregado (DPO), modo demonstração. A migração insere a linha com `nome_empresa = 'Empresa não configurada'`; o primeiro administrador preenche em `/administracao/marca` e o checklist de go-live confere. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | boolean | não | `true` | Sempre `true`: garante linha única. Chave primária. |
| `nome_empresa` | text | não | não se aplica | Razão social ou nome da empresa. |
| `nome_exibido` | text | não | `'FeedSM'` | Nome do produto mostrado na interface. |
| `fuso` | text | não | `'America/Sao_Paulo'` | Fuso IANA, ex.: `America/Sao_Paulo` (P-014). |
| `idioma` | text | não | `'pt-BR'` | Idioma da interface (P-016). Valores: `pt-BR`. |
| `logo_caminho` | text | sim | não se aplica | Caminho da imagem no bucket público `marca`. |
| `favicon_caminho` | text | sim | não se aplica | Ícone do navegador. |
| `cor_primaria` | text | não | `'#1F4E79'` | Cor principal em hexadecimal. |
| `cor_secundaria` | text | não | `'#F2A900'` | Cor de destaque em hexadecimal. |
| `remetente_email_nome` | text | sim | não se aplica | Nome do remetente nos e-mails. |
| `dpo_nome` | text | sim | não se aplica | Nome do encarregado de dados (DPO) da instalação. |
| `dpo_email` | text | sim | não se aplica | E-mail do encarregado de dados da instalação. |
| `mfa_obrigatorio_papeis` | text[] | não | `'{}'` | Papéis que precisam de MFA (aal2) (P-006). |
| `login_senha_ativo` | boolean | não | `true` | Permite e-mail e senha (padrão D-004). |
| `login_google_ativo` | boolean | não | `false` | Mostra o botão Google (exige provedor configurado no Supabase). |
| `login_microsoft_ativo` | boolean | não | `false` | Mostra o botão Microsoft Entra ID (exige provedor configurado). |
| `login_saml_ativo` | boolean | não | `false` | Mostra a entrada SAML (exige conexão SAML e plano Pro ou superior). |
| `dominios_sso` | text[] | não | `'{}'` | Domínios de e-mail aceitos no SSO e no provisionamento sob demanda. |
| `provisionamento_jit` | boolean | não | `false` | Cria o perfil no primeiro login por SSO. |
| `convites_ativos` | boolean | não | `true` | Permite convidar usuários por e-mail. |
| `retencao_registros_anos` | smallint | não | `5` | Anos de retenção após o fechamento (L-003). |
| `retencao_auditoria_anos` | smallint | não | `5` | Anos de retenção da auditoria (L-003). |
| `retencao_logs_dias` | smallint | não | `90` | Dias de retenção de logs técnicos e eventos recebidos. |
| `retencao_notificacoes_dias` | smallint | não | `180` | Dias de retenção da fila de envio e entregas. |
| `modo_demo_ativo` | boolean | não | `false` | Modo demonstração ligado (só com `FEEDSM_PERMITE_DEMO=true`). |
| `bootstrap_concluido_em` | timestamptz | sim | não se aplica | Quando o primeiro administrador concluiu a troca de senha. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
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
| `exige_aprovacao` | text | não | `'nenhuma'` | Regra de aprovação do item. Valores: `nenhuma`, `gestor`, `grupo`, `gestor_e_grupo`. |
| `grupo_aprovacao_id` | bigint | sim | não se aplica | Grupo de aprovação. FK para `grupos`. |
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
| `tipo` | text | não | `'item_requisicao'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `item_requisicao`. |
| `item_catalogo_id` | bigint | não | não se aplica | Item de catálogo. FK para `itens_catalogo`. |
| `versao_formulario_id` | bigint | não | não se aplica | Versão do formulário usada. FK para `versoes_formulario`. |
| `beneficiario_id` | uuid | não | não se aplica | Pessoa para quem o item é pedido. FK para `perfis`. |
| `quantidade` | smallint | não | `1` | Quantidade pedida. |
| `respostas` | jsonb | não | `'{}'::jsonb` | Respostas do formulário em jsonb, validadas contra a versão do formulário. Variáveis sensíveis ficam fora. |

#### `limites_wip`

Limite de trabalho em andamento por grupo, tipo e estado, mostrado no kanban. MVP (WIP opcional).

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
| `estado` | text | não | `'carregando'` | Situação do lote. Valores: `carregando`, `ativo`, `removendo`, `removido`, `falhou`. |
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
| `remetente` | text | sim | não se aplica | Endereço do remetente. |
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
| `tipo` | text | não | `'mudanca'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `mudanca`. |
| `tipo_mudanca` | text | não | não se aplica | Padrão, normal ou emergencial. Valores: `padrao`, `normal`, `emergencial`. |
| `risco` | text | não | `'medio'` | Risco da mudança. Valores: `alto`, `medio`, `baixo`. |
| `justificativa` | text | sim | não se aplica | Justificativa em texto. |
| `plano_implementacao` | text | sim | não se aplica | Plano de implementação. |
| `plano_reversao` | text | sim | não se aplica | Plano de reversão. |
| `plano_teste` | text | sim | não se aplica | Plano de testes. |
| `janela_inicio` | timestamptz | sim | não se aplica | Início da janela de implementação. |
| `janela_fim` | timestamptz | sim | não se aplica | Fim da janela de implementação. |
| `grupo_cab_id` | bigint | sim | não se aplica | Comitê de mudanças que avalia. FK para `grupos`. |
| `resultado` | text | sim | não se aplica | Resultado. Valores: `sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`. |

#### `notas_privadas`

Notas visíveis só para quem atende o registro (e o auditor). Tabela separada das públicas (P-004). MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `autor_id` | uuid | sim | `auth.uid()` | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `origem` | text | não | `'app'` | Canal de origem da linha. Valores: `app`, `api`, `slack`, `teams`, `sistema`. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `oculta_em` | timestamptz | sim | não se aplica | Quando a nota foi ocultada pelo administrador. |
| `oculta_por` | uuid | sim | não se aplica | Quem ocultou. FK para `perfis`. |
| `motivo_ocultar` | text | sim | não se aplica | Motivo obrigatório para ocultar. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text com dicionário `portuguese` (P-018). |

#### `notas_publicas`

Conversa com solicitante e beneficiário. Geram notificação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `tarefa_id` | bigint | não | não se aplica | Registro a que a linha pertence. FK para `tarefas`. |
| `autor_id` | uuid | sim | `auth.uid()` | Quem escreveu; preenchido com `auth.uid()`. FK para `perfis`. |
| `origem` | text | não | `'app'` | Canal de origem da linha. Valores: `app`, `email`, `api`, `slack`, `teams`, `sistema`. |
| `corpo` | text | não | não se aplica | Texto principal. |
| `oculta_em` | timestamptz | sim | não se aplica | Quando a nota foi ocultada pelo administrador. |
| `oculta_por` | uuid | sim | não se aplica | Quem ocultou. FK para `perfis`. |
| `motivo_ocultar` | text | sim | não se aplica | Motivo obrigatório para ocultar. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text com dicionário `portuguese` (P-018). |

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
| `tipo` | text | não | não se aplica | Tipo de origem. Valores: `api_rest`, `webhook_generico`, `alertmanager`, `grafana`, `email`, `slack`, `teams`. |
| `token_prefixo` | text | sim | não se aplica | Primeiros 8 caracteres do token, para identificação. |
| `token_hash` | bytea | sim | não se aplica | SHA-256 do token. O token em claro aparece uma vez, na criação. |
| `escopos` | text[] | não | `'{incidentes:escrever}'` | Allowlist fechada definida em 07-integracoes (ex.: `incidentes:ler`, `incidentes:escrever`, `notas_privadas:ler`). |
| `ips_permitidos` | inet[] | sim | não se aplica | Lista de IPs aceitos; nulo aceita qualquer um. |
| `grupo_padrao_id` | bigint | sim | não se aplica | Grupo que recebe por padrão. FK para `grupos`. |
| `solicitante_padrao_id` | uuid | sim | não se aplica | Solicitante usado quando o evento não identifica uma pessoa. FK para `perfis`. |
| `janela_deduplicacao_minutos` | integer | não | `60` | Janela em que eventos com a mesma chave são agrupados. |
| `auto_resolver` | boolean | não | `false` | Resolver o incidente quando chegar o alerta de normalização. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `ultimo_uso_em` | timestamptz | sim | não se aplica | Último uso do token. |
| `expira_em` | timestamptz | sim | não se aplica | Validade do token. |
| `criado_por` | uuid | sim | não se aplica | Quem criou. FK para `perfis`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `revogado_em` | timestamptz | sim | não se aplica | Quando o token foi revogado. |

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
| `origem` | text | não | `'manual'` | Como o perfil nasceu. Valores: `manual`, `convite`, `csv`, `sso_jit`, `seed`, `demo`. |
| `pagina_inicial` | text | não | `'feed'` | Página inicial escolhida (D-011). Valores: `feed`, `paineis`, `portal`. |
| `portal_inicial_id` | bigint | sim | não se aplica | Portal aberto quando a página inicial é o portal. FK para `portais`. |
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
| `tipo` | text | não | `'problema'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `problema`. |
| `causa_raiz` | text | sim | não se aplica | Causa raiz documentada. |
| `solucao_contorno` | text | sim | não se aplica | Solução de contorno. |
| `artigo_erro_conhecido_id` | bigint | sim | não se aplica | Artigo publicado como erro conhecido. FK para `artigos`. |

#### `publico_portal`

Grupos que enxergam um portal autenticado. Sem linhas, todo usuário logado vê. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `portal_id` | bigint | não | não se aplica | Portal. Chave primária. FK para `portais`. |
| `grupo_id` | bigint | não | não se aplica | Grupo. Chave primária. FK para `grupos`. |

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

Quando notificar quem e por qual canal. Não existe evento de nota interna nesta tabela. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `nome` | text | não | não se aplica | Nome exibido. |
| `tipo_registro` | text | sim | não se aplica | Tipo de registro a que se aplica. Valores: `requisicao`, `item_requisicao`, `tarefa_catalogo`, `incidente`, `tarefa_incidente`, `problema`, `tarefa_problema`, `mudanca`, `tarefa_mudanca`, `aprovacao`. |
| `evento` | text | não | não se aplica | Evento que dispara ou que foi registrado. Valores: `criado`, `estado_alterado`, `atribuido`, `nota_publica`, `aprovacao_solicitada`, `aprovacao_decidida`, `sla_alerta`, `sla_violado`. |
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
| `estado` | text | não | `'em_andamento'` | Estado atual. Valores: `em_andamento`, `pausado`, `cumprido`, `violado`, `cancelado`. |
| `iniciado_em` | timestamptz | não | `now()` | Quando o relógio começou. |
| `prazo_em` | timestamptz | não | não se aplica | Prazo. |
| `pausado_desde` | timestamptz | sim | não se aplica | Desde quando está pausado. |
| `minutos_pausados` | integer | não | `0` | Total pausado acumulado. |
| `concluido_em` | timestamptz | sim | não se aplica | Quando o relógio parou. |
| `violado_em` | timestamptz | sim | não se aplica | Quando o prazo venceu. |
| `ultimo_alerta_percentual` | smallint | não | `0` | Último percentual alertado, para não repetir. |

#### `requisicoes`

Extensão 1:1 de `tarefas` para REQ. O estado da REQ é derivado dos RITMs. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'requisicao'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `requisicao`. |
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
| `criticidade` | text | não | `'media'` | Criticidade do serviço. Valores: `alta`, `media`, `baixa`. |
| `grupo_suporte_id` | bigint | sim | não se aplica | Grupo que dá suporte ao serviço. FK para `grupos`. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |

#### `solicitacoes_titular`

Pedidos de titulares de dados (LGPD): acesso, correção, portabilidade, anonimização, eliminação. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | identidade | Identificador. Chave primária. |
| `titular_id` | uuid | sim | não se aplica | Titular dos dados. FK para `perfis`. |
| `tipo` | text | não | não se aplica | Tipo (domínio fechado). Valores: `acesso`, `correcao`, `portabilidade`, `anonimizacao`, `eliminacao`, `informacao`. |
| `estado` | text | não | `'recebida'` | Estado atual. Valores: `recebida`, `em_analise`, `atendida`, `negada`. |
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
| `canal_abertura` | text | não | `'portal'` | Canal pelo qual o registro chegou. Valores: `portal`, `agente`, `email`, `api`, `webhook`, `monitoramento`, `chat`, `telefone`, `sistema`. |
| `origem_integracao_id` | bigint | sim | não se aplica | Origem de integração envolvida. FK para `origens_integracao`. |
| `portal_id` | bigint | sim | não se aplica | Portal. FK para `portais`. |
| `sensivel` | boolean | não | `false` | Registro sensível (RH, segurança): exige o grupo restrito. |
| `grupo_restrito_id` | bigint | sim | não se aplica | Único grupo que atende registros sensíveis deste item ou registro. FK para `grupos`. |
| `lote_demo_id` | uuid | sim | não se aplica | Lote de demonstração que criou a linha; nulo em dado real (P-008). FK para `lotes_demo`. |
| `versao` | integer | não | `1` | Contador de alterações para trava otimista (o servidor envia a versão lida). |
| `resolvido_em` | timestamptz | sim | não se aplica | Quando foi resolvido. |
| `fechado_em` | timestamptz | sim | não se aplica | Quando chegou a estado terminal. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |
| `atualizado_em` | timestamptz | não | `now()` | Instante da última alteração, por gatilho. |
| `busca` | tsvector | sim | coluna gerada (tsvector) | Vetor de busca full text com dicionário `portuguese` (P-018). |

#### `tarefas_catalogo`

Extensão 1:1 de `tarefas` para SCTASK, com a etapa do modelo que a gerou. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'tarefa_catalogo'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `tarefa_catalogo`. |
| `etapa_modelo_id` | bigint | sim | não se aplica | Etapa do modelo que gerou a tarefa. FK para `etapas_modelo_tarefas`. |
| `ordem` | smallint | não | `1` | Ordem de exibição ou de execução. |

#### `tarefas_mudanca`

Extensão 1:1 de `tarefas` para CTASK, com fase e horário planejado. MVP.

| Coluna | Tipo | Nulo | Padrão | Descrição |
| --- | --- | --- | --- | --- |
| `id` | bigint | não | não se aplica | Identificador. Chave primária. Parte da FK composta para `tarefas`. |
| `tipo` | text | não | `'tarefa_mudanca'` | Tipo (domínio fechado). Parte da FK composta para `tarefas`. Valores: `tarefa_mudanca`. |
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
| `ordenacao` | text | não | `'prioridade'` | Ordenação padrão. Valores: `prioridade`, `prazo_sla`, `criado_em`, `atualizado_em`. |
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
| `eventos` | text[] | não | não se aplica | Eventos assinados. |
| `tipos_registro` | text[] | não | `'{}'` | Tipos de registro filtrados; vazio é todos. |
| `ativo` | boolean | não | `true` | Desativado some das listas de escolha sem perder histórico. |
| `criado_por` | uuid | sim | não se aplica | Quem criou. FK para `perfis`. |
| `criado_em` | timestamptz | não | `now()` | Instante de criação (UTC). |

