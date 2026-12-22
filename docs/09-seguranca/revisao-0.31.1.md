# Revisão de segurança e código da 0.30.0 à 0.31.1

Revisor: agente de segurança do squad, sem participação na escrita das versões (R19). Data: 2026-12-22. Nível do projeto: N3 (P-001).

Objeto, na árvore `e2aff37`, a partir da 0.29.0 (`6a40dee`):

- **0.30.0** (`9eb6961`): spec 0024, leva A2 (notas formatadas, editar e excluir nota, ITASK), ADR 0047;
- **0.30.1** (`e86c181`): correções R0290-01, R0290-04, R0290-05 e o teto de tabela do Markdown (R0260-01);
- **0.31.0** (`fecbdde`): spec 0027 (problemas no atendimento e configuração de mudanças), migrações `20261230100000` a `100600`, com o parecer G1 em `revisao-spec-0027.md`;
- **0.31.1** (`e2aff37`): PEND-590, migração `20270103100000`, `qa/banco/tarefas-filhas.sql`, Provas 340 a 345.

Os ids são R0311-nn. Nada rodou contra Supabase ou Vercel reais. "Executado" quer dizer num Postgres 16 local com os stubs do ensaio, ou no Node; "lido", só pelo código. O comportamento num projeto hospedado continua **a verificar** (R4).

## 1. Veredito

| Versão | Veredito | Achados |
| --- | --- | --- |
| 0.30.0 | **Segue ao portão de release** | nenhum novo (o R0290-03 continua aberto na PEND-459) |
| 0.30.1 | **Segue ao portão de release** | nenhum novo; a ressalva do R0290-01 e do R0290-04 da revisão anterior fica atendida |
| 0.31.0 | **Segue ao portão de release** | R0311-01, R0311-03 e R0311-04 |
| 0.31.1 | **Segue ao portão de release.** A PEND-590 está fechada | R0311-02 (só a conferência dos dados antigos) |

| Severidade | Quantidade | Ids |
| --- | --- | --- |
| Crítica, alta ou média | 0 | |
| Baixa | 4 | R0311-01 a R0311-04 |

Nenhum achado bloqueia o release. A regressão completa estava rodando em outro processo e **não** é deste revisor.

## 2. O que foi rodado

| O quê | Resultado |
| --- | --- |
| `bash qa/banco/rodar.sh` (154 migrações, aplicadas duas vezes) | 3197 de 3197; bateria 479 de 479 |
| `PARALELO=1 PROVAS="340 341 342 343 344 345" bash qa/banco/provar-regressao.sh` | 6 de 6, cada uma com a lista exata declarada |
| `PARALELO=2 PROVAS="201 271 272 274" bash qa/banco/provar-regressao.sh` (C4 e C2) | 4 de 4: a 201 falha APB07a a d, g, g2 e h; a 271, APB07h; a 272, APB07g; a 274, APB13a e APB13b |
| `npx vitest run` | 2353 de 2354. A única falha é do ambiente: o CT-H14 abre `node_modules/postgres` dentro do worktree, que não tem `node_modules` |
| `npm run scan` | limpo |
| Sonda própria: predicados do pré-filtro da busca, extraídos de `20270102100000`, contra `pode_ver_tarefa` e `pode_ler_interno`, em duas amostras de 60 pessoas por 250 registros | 22.500 pares comparados (só os de quem pode buscar); nenhum registro invisível admitido pelo pré-filtro, que é a direção do R0290-01. A segunda amostra, dirigida a sensíveis, filhas e demonstração, teve só 13 pares visíveis. `demo_dedicada` não foi fixado nem se conferiu haver perfil isolado na amostra: o ramo de demonstração pode não ter sido exercitado, e ali o pré-filtro é de propósito mais estreito que `pode_ver_tarefa` (leva a restritiva) |
| `renderizarMarkdown` com três tabelas hostis (até 100 mil caracteres) | saída de no máximo 2,1 vezes a entrada, em até 60 ms |
| Catálogo: `security definer` de `public` e `privado` sem `search_path` vazio | só `dblink_connect_u`, da extensão do ensaio |
| Objetos das migrações `20261229100500` a `20261230100600` redefinidos em migração de data posterior (e o inverso) | nenhum par entre `20261230*` e `20261231*` em diante: a ordem de aplicação não troca cópia vigente |
| Sondas próprias | R0311-01 |
| `npm run lint`, `typecheck`, `build` | **não rodados** (nenhum código foi mudado por esta revisão) |
| e2e | **não rodado** |
| Regressão completa, e as demais Provas de 190 a 209 e de 270 a 279, a 282, a 316 e a 317 | **não rodadas** por este revisor: a saída delas, para C1 a C8, não foi conferida aqui |

## 3. Achados

### R0311-01 (baixa, 0.31.0, alcance ampliado pela 0.31.1): a leitura do problema mostra ao perfil de demonstração o que a restritiva do lote esconde

**Onde:** `supabase/migrations/20261230100000_cria_leituras_de_problema_do_atendimento.sql`, `public.ler_problema_do_atendimento`: as listas `incidentes` (linha 47), `mudancas_causadoras` e `mudancas_que_resolvem` (linhas 77 e 87) e `tarefas` (linhas 91 a 97), e `public.preparar_problema` (linha 151).

As funções são `security definer` e filtram cada linha só por `privado.pode_ver_tarefa`. A regra do perfil isolado é mais estreita: a restritiva `tarefas_demo_isolado` também exige que o grupo, o solicitante e o responsável sejam do lote, e `grupos` tem a sua. O nome da pessoa de fora já sai nulo (G0027-14); o título, o número, o estado e o **nome do grupo** não. A busca global, para o mesmo caso, aplica as duas condições.

A 0.31.1 ampliou o caminho: a filha criada por pessoa real sob registro de demonstração passou a herdar o lote do registro (antes, pela leitura do código, ficava sem lote, e o perfil isolado não a via).

**Executado** (transação desfeita, sobre as fixtures TFL): PRB do lote 1 no grupo do lote; um agente real que atende o registro cria a PTASK para o grupo real `TFL B`; o perfil isolado então vê:

| Caminho | Resultado |
| --- | --- |
| `select` em `tarefas` pela sessão | 0 linhas |
| `select` em `grupos` (`TFL B`) | 0 linhas |
| `ler_problema_do_atendimento(...)->'tarefas'` | `[{"grupo": "TFL B", "titulo": "SONDA ptask grupo real", "responsavel": null, ...}]` |

Sonda, no banco do ensaio (`PG_PORTA=<porta> bash qa/banco/rodar.sh --manter`), como `postgres`:

```sql
begin;
select set_config('request.jwt.claims','',false);
update public.instalacao set demo_dedicada=false;
insert into public.tarefas (tipo,estado,titulo,grupo_atribuido_id,lote_demo_id) values ('problema','novo','SONDA prb demo',(select id from grupos where nome='TFL D'),teste.tfl_uid(901));
insert into public.problemas(id) values ((select id from tarefas where titulo='SONDA prb demo'));
set role authenticated;
select teste.como(teste.tfl_uid(1)::text,'aal2');
select public.criar_tarefa_filha((select id from tarefas where titulo='SONDA prb demo'),'SONDA ptask grupo real',null,(select id from grupos where nome='TFL B'))->>'numero' as filha;
select teste.como(teste.tfl_uid(9)::text,'aal2');
select count(*) as filha_pela_rls from tarefas where titulo='SONDA ptask grupo real';
select count(*) as grupo_pela_rls from grupos where nome='TFL B';
select public.ler_problema_do_atendimento((select numero from tarefas where titulo='SONDA prb demo'))->'tarefas';
reset role;
rollback;
```

Precisa de instalação mista, de perfil de demonstração e de uma pessoa real que tenha mexido num registro de demonstração. O conteúdo fica preso a um registro do lote. Para incidentes, mudanças e `preparar_problema`, o mesmo padrão foi só **lido**; o Histórico da mudança filtra as CTASK do mesmo jeito (lido).

**O que fazer:** nas listas dessas funções, somar a condição da restritiva quando `privado.perfil_demo_isolado()` (grupo, solicitante e responsável do lote), como a busca faz, e anular o nome de grupo de fora. Verificação com o nome do lote como controle, e prova.

### R0311-02 (baixa, 0.31.1): a consulta de conferência da PEND-590 também deixa casos de fora, e o texto só avisa do excesso

**Onde:** `docs/manutencao.md`, seção 6, "Tarefas filhas abertas por quem não atendia o registro" (linhas 158 a 180).

A consulta trata como legítima a filha cujo autor é HOJE membro do grupo do pai, responsável por ele ou administrador. Ficam fora da lista, sem aviso:

- o membro do grupo do pai que só LIA o tipo (antes da correção criava a filha para outro grupo, e a regra nova o recusa);
- quem entrou no grupo do pai, virou responsável ou ganhou o papel depois de criar a filha;

O texto diz que o resultado são "candidatas", e explica só os falsos positivos. Quem roda e recebe zero linhas conclui que não houve abuso. **Lido.**

**O que fazer:** escrever que a lista vazia não prova a ausência de abuso e, para uma resposta completa, partir da trilha (`public.auditoria`, inclusões de tarefa filha por sessão) e conferir o atendimento na data. Ainda não há projeto hospedado, então não há dado antigo hoje.

### R0311-03 (baixa, 0.30.0 e 0.31.0): migrações novas com data anterior à de versões já publicadas, de novo

**Onde:** `supabase/migrations/20261229100500` a `100700` (0.30.0) e `20261230100000` a `100600` (0.31.0).

A 0.24.0 a 0.29.0 publicaram `20261231*` e `20270101*`, e a 0.30.1, `20270102*`. O R0260-06 pediu que migração nova entrasse sempre depois da última (PEND-455). Num banco que já tenha a 0.30.1, o `supabase db push` sem `--include-all` deve recusar as sete da 0.31.0: comportamento do CLI **a verificar**. Conferido que nenhum objeto delas é redefinido nas posteriores, então aplicar fora de ordem não troca cópia vigente, e o CHANGELOG continua certo sobre o código anterior (R10). Ainda não há projeto hospedado.

**O que fazer:** antes do primeiro projeto, renumerar ou registrar o `--include-all` no runbook (PEND-455), e conferir na CI que migração nova tem data maior que a da última publicada.

### R0311-04 (baixa, 0.31.0, herdado da spec 0009): `resolver_problema` aceita versão nula e pula a conferência

**Onde:** `supabase/migrations/20261230100100_filtra_incidentes_ocultos_do_problema.sql`, linha 33: `if v.versao <> p_versao then`.

Com `p_versao` nulo, a comparação dá nulo e o `40001` não sai. A aplicação sempre manda a versão (Zod), então só a Data API chega aí, e quem chega já pode gravar. A função do congelamento, da mesma versão, usa `is distinct from`; a cópia de `resolver_problema` manteve a forma antiga. O retorno ainda responde `versao: null`. **Lido.**

**O que fazer:** `is distinct from` na próxima cópia, com verificação. Vale varrer as outras RPCs da spec 0009 com a mesma forma.

## 4. O que foi conferido e está correto

### 0.31.1 (PEND-590)

| Ponto | Conclusão | Como |
| --- | --- | --- |
| Reparentar pela Data API | `pai_id`, `tipo` e `lote_demo_id` não têm grant de `update`: a restritiva só de `insert` basta | Lido (grants) |
| Outros caminhos que criam filha | `criar_tarefa_filha` é `security invoker` e passa pela política; as `security definer` que gravam em `tarefas` (`submeter_carrinho`, `criar_tarefas_item`, `relatar_problema`) não recebem `pai_id` de quem chama; a integração só cria item sob requisição que ela criou | Executado (catálogo) e lido |
| Registro principal com `pai_id` | `ck_tarefas_pai` recusa | Executado (catálogo) |
| Ordem dos gatilhos | `antes_inserir_tarefa`, `filha_lote`, `grupo_ativo`, `lote_demo`: o lote do pai entra antes do carimbo de quem cria | Executado (catálogo) |
| MFA, conta ativa e lote | `tarefas_mfa` e `tarefas_demo_isolado` continuam restritivas; `pode_abrir_filha` compara o lote | Executado (ensaio TFL) |
| Provas | Não passam no vazio: TFL01d e TFL05f exigem a contagem das linhas | Executado |
| R10 | Mesma RPC, migração aditiva | Lido |

### 0.31.0 (condições do G1)

| Condição | Situação | Como |
| --- | --- | --- |
| C1 (lista de incidentes) | O diálogo manda o campo sempre, com teto de 50; vazio é nenhum | Lido |
| C2 (PRB sensível sem artigo) | Recusa na geração e na publicação (gatilho, também para o dono) | Lido e ensaio |
| C3 (sugestão ao oculto) | Primeiro laço sobre todos os vinculados; o id oculto não volta | Lido |
| C4 (só o coordenador) | Gatilho sobre `old.grupo_atribuido_id`, com `coalesce`; residual aceito na PEND-532 | Lido e ensaio |
| C5 e C6 (telas) | Publicar confere antes; o diálogo usa só a cópia do servidor | Lido |
| C7 (trilha e concorrência) | As duas tabelas filhas gravam trilha com o id do pai na carga; `versao` com `is distinct from`; fim no passado recusado | Executado (trilha) e lido |
| C8 (MFA, papel, demonstração) | `exigir_sessao_ativa` confere o MFA; nomes de pessoa anulados. Resta o R0311-01 | Lido e executado |
| C9 (ajustes baixos) | **Não conferida item a item** | |
| R10 | Cópias com as mesmas assinaturas; as leituras antigas de congelamento montam os campos um a um, sem devolver a linha inteira, então a coluna `versao` não chega a esquema estrito | Lido |
| `causado_por` de PRB para CHG | Os consumidores filtram a origem incidente; o estado da mudança continua em `guardar_vinculo` | Lido |

### 0.30.1

| Correção | Conclusão | Como |
| --- | --- | --- |
| R0290-01 | Pré-filtro igual a `pode_ver_tarefa` e a `pode_ler_interno`; nenhuma função da regra mudou depois | Executado |
| R0290-04 | A delegação exige registro não sensível; a leitura do problema usa a mesma função para o `resultado` | Lido e ensaio |
| R0290-05 | Vínculo com ponta invisível omitido antes do limite da página | Lido e ensaio |
| R0260-01 | 20 colunas e 5.000 células; acima disso, texto escapado | Executado |

As Provas 282, 316 e 317 não foram repetidas por este revisor.

### 0.30.0

`git diff ae13a29..9eb6961` só tem documentação e versão: o código da leva A2 é o revisado em `revisao-0.29.0.md`. Como aquela revisão não viu o R0024B-13 na mesma superfície, as migrações `20261229100500` e `100600` foram relidas aqui, com três perguntas (**lido**):

- a sessão não tem `update` nem `delete` nas tabelas de nota (só `insert` de `tarefa_id`, `corpo` e `formato`, e o formato é preso por política restritiva): editar e excluir passam só pelas RPCs, que conferem autor, visibilidade, MFA, lote, estado e janela;
- `ler_linha_do_tempo` e `ler_tarefa_de_incidente` são `invoker`; o Histórico, `definer`, confere a guarda antes, filtra a outra ponta do vínculo antes do limite e filtra por lote os nomes de grupo e de pessoa; `formatos_das_notas_do_incidente` só devolve ids de nota pública do próprio solicitante;
- todas conferem MFA e conta ativa.

A ADR 0047 está como proposta e descreve o que o código faz.

### Fora dos achados

- O R0290-03 (limite de escritas sem a pergunta da espera e sem log da recusa) continua como estava, na PEND-459.
- `README.md`, linha 5, ainda diz "versão 0.20.0" (anterior a este intervalo; R13).
- A PEND-591 (filha sob registro encerrado pela Data API) e a PEND-592 (botão "Nova tarefa" e o coordenador) descrevem o que foi visto.

## 5. Pendências propostas

Só o texto; os números são do orquestrador, e `docs/00-controle` não foi editado.

| Texto proposto | Origem | Severidade | Portão |
| --- | --- | --- | --- |
| `ler_problema_do_atendimento` e `preparar_problema` aplicam a restritiva do lote nas listas e anulam o nome do grupo de fora, para o perfil de demonstração, com verificação e prova | R0311-01 | Baixa | Release com demonstração em instalação mista |
| A conferência das filhas antigas (`docs/manutencao.md`, seção 6) diz que a lista vazia não prova a ausência de abuso e indica a busca pela trilha | R0311-02 | Baixa | Release |
| Juntar à PEND-455: as migrações da 0.30.0 e da 0.31.0 repetem o caso; conferir a ordem na CI | R0311-03 | Baixa | Release |
| `resolver_problema` confere a versão com `is distinct from`; varrer as RPCs da spec 0009 | R0311-04 | Baixa | Nada |
