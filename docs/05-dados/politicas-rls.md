# Políticas de RLS do FeedSM

Este documento define quem lê e quem escreve cada tabela do FeedSM no banco, pela Row Level Security do Postgres no Supabase, e como isso se prova em teste. Ele parte das tabelas e das funções auxiliares de [esquema-sql-inicial.sql](esquema-sql-inicial.sql) e segue a skill `development-pattern-for-web-apps` (R5, R7, piso P13): RLS ligada em toda tabela, toda política com `to authenticated` (ou `to anon` onde o portal público exige), `(select ...)` em volta de funções, `using` e `with check` em todo `update`, função `security definer` com `search_path = ''` e verificação no servidor além da RLS. Nível de segurança N3 (P-001). Fase de entrega: tudo aqui é **MVP**, salvo marcação contrária.

Este documento não tem faixa de IDs própria no README de controle. As regras são identificadas pelo nome da política ou da função (por exemplo `notas_privadas_select`), que é estável e aparece igual no SQL, nos testes e na revisão. Regras de negócio citadas vêm de outras faixas (RN-350 a RN-399 para notas, RN-400 a RN-449 para aprovações, RN-500 a RN-549 para acessos).

## 1. Princípios

| Princípio | Como aparece aqui |
| --- | --- |
| Duas camadas, nunca uma só | O servidor confere sessão, papel e registro em toda Server Action e Route Handler; a RLS segura quando o servidor erra e segura quem chama a API REST direto com a chave publishable. |
| A RLS lê tabelas, não o JWT | Papéis e grupos vêm de `papeis_usuario` e `membros_grupo` por funções STABLE. O claim `app_metadata.papeis` no JWT serve à interface. Revogar um papel vale na próxima consulta, sem esperar a validade do token (1 hora por padrão). Ver [autenticacao-e-papeis.md](../06-acessos-e-administracao/autenticacao-e-papeis.md), RN-506. |
| Tudo nasce fechado | `revoke all` de `anon` e `authenticated` em todas as tabelas; cada grant é explícito, de preferência por coluna. |
| Escrita sensível por função | Decidir aprovação, conceder papel, ocultar nota, mudar estado com regra de workflow: funções com validação dentro. Escrita simples (abrir registro, nota, anexo) passa pela RLS com o token do usuário. |
| Nota privada mora num lugar só | O corpo existe só em `notas_privadas.corpo`. Auditoria, feed, fila de envio, webhooks e busca pública não copiam o texto (seção 11). |
| Usuário inativo não vê nada | `privado.usuario_ativo()` é condição de todas as funções de acesso. |

## 2. Matriz papel x tipo de registro x ação

Legenda: **T** todos os registros do tipo; **G** registros atribuídos a um grupo seu, a você, ou de um tipo que seu grupo lê por inteiro (`acessos_grupo_tipo`); **P** registros em que você participa (solicitante, beneficiário, observador); **A** registros em que você é aprovador designado; **F** só pela função própria, nunca por escrita direta; "não" significa negado pela RLS. Registros sensíveis (`tarefas.sensivel`) exigem, além disso, ser membro do `grupo_restrito_id`, ser participante ou ser auditor.

| Papel | Tipo | select | insert | update | delete |
| --- | --- | --- | --- | --- | --- |
| `solicitante` | REQ, RITM | P, A | P (pelo carrinho, função `submeter_carrinho`) | não (cancelar pelo F `cancelar_meu_pedido`) | não |
| `solicitante` | INC | P, A | P (próprio, pelo portal) | não (confirmar resolução por F) | não |
| `solicitante` | PRB, CHG | P, A | não | não | não |
| `solicitante` | SCTASK, ITASK, PTASK, CTASK | A | não | não | não |
| `agente` | todos os tipos de atendimento | G, P, A | G (INC, ITASK, PTASK; RITM só pelo carrinho) | G | não |
| `coordenador` | todos | G, P, A | G | G (inclui reatribuir dentro do grupo e prioridade) | não |
| `gestor_de_mudancas` | CHG, CTASK | T | T | T | não |
| `gestor_de_mudancas` | demais | G, P, A | G | G | não |
| `administrador` | todos, exceto sensíveis | T | F | F (correção auditada) | não |
| `auditor` | todos, inclusive sensíveis | T | não | não | não |
| conta de integração | INC (e notas) | não se aplica: não usa RLS de usuário | F (rota de servidor) | F | não |

| Papel | Nota pública | Nota privada | Anexo público | Anexo interno | Aprovação | Evento do feed | Auditoria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `solicitante` | ler e escrever onde vê o registro | não | ler e enviar onde vê | não | ler as suas e as do registro que vê; decidir as suas por F | públicos dos registros que vê | não |
| `agente` | ler e escrever (G) | ler e escrever (G) | ler e enviar (G) | ler e enviar (G) | ler (G), decidir as suas por F | públicos e internos (G) | não |
| `coordenador` | igual ao agente | igual ao agente | igual | igual | igual | igual | não |
| `gestor_de_mudancas` | igual ao agente, T em CHG | igual, T em CHG | igual | igual | igual | igual | não |
| `administrador` | ler (T sem sensíveis), ocultar por F | não, salvo se for também atendente do grupo | ler | não, salvo atendente | ler (T) | públicos (T) | ler, exceto linhas sensíveis |
| `auditor` | ler (T) | ler (T) | ler (T) | ler (T) | ler (T) | todos (T) | ler (T) |

Decisão registrada: o `administrador` configura a instalação e lê os registros, mas **não** lê notas privadas nem registros sensíveis só por ser administrador. Para isso precisa estar no grupo, e a inclusão dele no grupo fica na auditoria (`trg_auditoria_membros`). O `auditor` lê tudo, inclusive sensíveis, e cada abertura de registro sensível gera linha em `acessos_dado_pessoal` (RN-627).

## 3. Funções auxiliares

Todas estão em [esquema-sql-inicial.sql](esquema-sql-inicial.sql), seção 22, no schema `privado` (fora da Data API). Características comuns: `language sql`, `stable`, `security definer`, `set search_path = ''`, nomes qualificados, `execute` revogado de `public` e `anon` e concedido a `authenticated`.

| Função | Retorno | Uso |
| --- | --- | --- |
| `privado.usuario_ativo()` | boolean | Perfil existe, `ativo` e não anonimizado. Base de todas as outras. |
| `privado.papeis_atuais()` | text[] | Papéis da pessoa, sempre com `solicitante`. Vazio se inativa. É o `papel_atual` pedido, em forma de lista porque uma pessoa pode ter vários. |
| `privado.tem_papel(text)` | boolean | Atalho legível para políticas. |
| `privado.eh_atendente()` | boolean | `agente`, `coordenador` ou `gestor_de_mudancas`. |
| `privado.eh_membro_do_grupo(bigint)` | boolean | Pertence ao grupo. |
| `privado.meus_grupos()` | bigint[] | Grupos da pessoa e filhos marcados com `visivel_para_grupo_pai` (P-017). |
| `privado.tipos_com_acesso(text)` | text[] | Tipos que um grupo da pessoa lê (`ler`) ou atende (`atender`) por inteiro. |
| `privado.pode_ver_tarefa(bigint)` | boolean | Regra completa de leitura de um registro, inclusive o caso SCTASK e RITM pai. Fonte única para as tabelas filhas. |
| `privado.pode_atender_tarefa(bigint)` | boolean | Pode escrever nota privada e alterar o registro. Exige papel de atendente e vínculo por grupo, responsabilidade ou tipo. Participar não basta. |
| `privado.eh_delegado_de(uuid)` | boolean | Existe delegação vigente do titular para a pessoa logada. Lê `delegacoes`, que não tem grant para `authenticated`. |
| `privado.pode_ler_interno(bigint)` | boolean | `pode_atender_tarefa` ou auditor. Usada no select de nota privada, anexo interno e evento interno. |
| `privado.mfa_satisfeito()` | boolean | Se algum papel da pessoa está em `instalacao.mfa_obrigatorio_papeis`, exige `aal2` no JWT (P-006). |

Por que `security definer` aqui: as funções leem `membros_grupo`, `papeis_usuario` e `participantes_tarefa`, que o usuário comum não lê por inteiro. Como a função ignora a RLS, a regra de quem é a pessoa está **dentro** dela, sempre por `(select auth.uid())`. Nenhuma recebe o id do usuário por parâmetro.

## 4. Privilégios explícitos

O esquema revoga tudo. Este bloco concede o mínimo. Colunas de controle (`numero`, `versao`, `lote_demo_id`, `criado_em`) nunca recebem grant de escrita.

```sql
-- Leitura geral para logados (a política decide as linhas).
grant select on public.tarefas, public.requisicoes, public.itens_requisicao, public.tarefas_catalogo,
  public.incidentes, public.problemas, public.mudancas, public.tarefas_mudanca,
  public.participantes_tarefa, public.vinculos_tarefas, public.notas_publicas, public.notas_privadas,
  public.anexos, public.aprovacoes, public.eventos_atividade, public.relogios_sla,
  public.notificacoes_app, public.visoes_salvas, public.carrinhos, public.itens_carrinho,
  public.grupos, public.estados_por_tipo, public.motivos_espera, public.matriz_prioridade,
  public.categorias_registro, public.servicos, public.portais, public.categorias_catalogo,
  public.itens_catalogo, public.itens_catalogo_portais, public.acessos_item_catalogo,
  public.versoes_formulario, public.artigos, public.artigos_portais, public.categorias_conhecimento,
  public.auditoria, public.perfis, public.papeis_usuario, public.membros_grupo,
  public.solicitacoes_titular, public.definicoes_sla, public.calendarios, public.feriados
  to authenticated;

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
grant update (telefone, pagina_inicial, portal_inicial_id, fuso) on public.perfis to authenticated;
grant insert (tipo, justificativa, prazo_em) on public.solicitacoes_titular to authenticated;

-- Identidade gerada (identity) exige uso da sequência implícita só para quem insere.
grant usage on all sequences in schema public to authenticated;
```

Tabelas sem nenhum grant para `authenticated` nem `anon`, de propósito: `respostas_sensiveis`, `eventos_limite`, `fila_envios`, `eventos_recebidos`, `entregas_webhook`, `mensagens_email`, `identidades_externas`, `origens_integracao`, `mapeamentos_integracao`, `webhooks_saida`, `lotes_demo`, `acessos_dado_pessoal`, `parametros`, `delegacoes` (lida por função). O servidor chega nelas pela conexão direta (via 2 da skill), sempre depois de conferir o papel na sessão; as telas de administração listam o que precisam por funções `security definer` que conferem `privado.tem_papel('administrador')` dentro.

## 5. Políticas de exemplo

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

O `format('%I')` cita o identificador vindo do catálogo; nenhum dado de usuário entra no comando (R5).

### 5.2 Registros (`tarefas`)

```sql
drop policy if exists tarefas_select on public.tarefas;
create policy tarefas_select on public.tarefas
  for select to authenticated
  using (
    -- Atalho 1: atendente, registro não sensível do seu grupo.
    ( not sensivel
      and grupo_atribuido_id = any ((select privado.meus_grupos())::bigint[])
      and (select privado.eh_atendente()) )
    -- Atalho 2: administrador ou auditor, registro não sensível.
    or ( not sensivel
      and (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[] )
    -- Regra completa (sensível, participante, SCTASK e RITM pai, hierarquia).
    or privado.pode_ver_tarefa(id)
  );
```

Os dois atalhos são subconjuntos estritos de `pode_ver_tarefa` e existem só por desempenho: resolvem a fila do grupo e as telas do administrador com initPlans, sem chamar a função linha a linha. O teste de paridade (seção 11, linha 2) prova que nenhum atalho libera algo que a função negaria.

```sql
drop policy if exists tarefas_insert on public.tarefas;
create policy tarefas_insert on public.tarefas
  for insert to authenticated
  with check (
    (select privado.usuario_ativo())
    and aberto_por_id = (select auth.uid())
    and (
      -- Portal: o próprio solicitante abre incidente, sem atribuir nada.
      ( tipo = 'incidente' and solicitante_id = (select auth.uid())
        and canal_abertura = 'portal' and responsavel_id is null and not sensivel )
      -- Atendente: abre registro para um grupo seu ou para quem o tipo permite.
      or ( (select privado.eh_atendente())
           and tipo in ('incidente', 'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca')
           and ( grupo_atribuido_id = any ((select privado.meus_grupos())::bigint[])
              or tipo = any ((select privado.tipos_com_acesso('atender'))::text[])
              or (tipo in ('mudanca', 'tarefa_mudanca') and (select privado.tem_papel('gestor_de_mudancas')))
              or (pai_id is not null and privado.pode_atender_tarefa(pai_id)) ) )
    )
  );
-- REQ, RITM e SCTASK nascem só pela função submeter_carrinho (security definer),
-- que valida acesso ao item, gera aprovações e as tarefas do modelo.

drop policy if exists tarefas_update on public.tarefas;
create policy tarefas_update on public.tarefas
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (
    -- Atenção: no with check, função que relê a linha pelo id enxerga a versão
    -- ANTERIOR (instantâneo do comando). Por isso aqui só colunas da linha nova.
    (select privado.eh_atendente())
    and (not sensivel or grupo_restrito_id = any ((select privado.meus_grupos())::bigint[]))
  );
-- Transferir para outro grupo é permitido (escalonamento funcional); depois da
-- transferência o agente deixa de ver o registro, salvo se for o responsável.
-- Sem política de delete: registro não se apaga, se cancela.
```

A transição de estado em si (quais estados seguem quais, guardas) é regra de workflow ([../04-workflows/workflows-por-tipo.md](../04-workflows/workflows-por-tipo.md)). No MVP ela é conferida no servidor e por um gatilho de transição a definir na Fase 2 de especificação; a RLS só decide **quem** pode alterar.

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
                         and t.criado_em > now() - interval '1 minute'));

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

drop policy if exists problemas_select on public.problemas;
create policy problemas_select on public.problemas
  for select to authenticated using (privado.pode_ver_tarefa(id));

drop policy if exists mudancas_select on public.mudancas;
create policy mudancas_select on public.mudancas
  for select to authenticated using (privado.pode_ver_tarefa(id));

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
    and (oculta_em is null or privado.pode_ler_interno(tarefa_id))
  );

drop policy if exists notas_publicas_insert on public.notas_publicas;
create policy notas_publicas_insert on public.notas_publicas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and privado.pode_ver_tarefa(tarefa_id)
  );
-- Sem update e sem delete. Ocultar: função public.ocultar_nota (administrador, motivo obrigatório).
```

### 5.6 Notas privadas

```sql
drop policy if exists notas_privadas_select on public.notas_privadas;
create policy notas_privadas_select on public.notas_privadas
  for select to authenticated
  using (privado.pode_ler_interno(tarefa_id));

drop policy if exists notas_privadas_insert on public.notas_privadas;
create policy notas_privadas_insert on public.notas_privadas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and origem = 'app'
    and privado.pode_atender_tarefa(tarefa_id)
  );
```

A tabela fica fora da publicação do Realtime (seção 9), sem gatilho que copie o corpo para outra tabela, e com a auditoria omitindo a coluna `corpo` (`registrar_auditoria('corpo')`). O embedding do PostgREST (`tarefas?select=numero,notas_privadas(corpo)`) aplica a RLS da tabela embutida: o solicitante recebe a lista vazia.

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
    and verificacao = 'pendente'
    and caminho like 'tarefas/' || tarefa_id::text || '/%'
    and ( (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
       or (visibilidade = 'interna' and privado.pode_atender_tarefa(tarefa_id)) )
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
    or privado.eh_delegado_de(aprovador_id)
    or privado.pode_ver_tarefa(tarefa_id)
  );
-- Sem insert, update nem delete diretos.

create or replace function public.decidir_aprovacao(p_aprovacao_id bigint, p_decisao text, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_aprovador uuid;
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
  select a.aprovador_id into v_aprovador
    from public.aprovacoes a
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and ( a.aprovador_id = v_uid
        or exists (select 1 from public.delegacoes d
                    where d.delegado_id = v_uid and d.delegante_id = a.aprovador_id
                      and now() between d.inicio_em and d.fim_em) )
   for update;
  if not found then
    -- Mesmo erro para "não existe", "não é sua" e "já decidida".
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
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

Quando o delegado decide, a linha passa a registrar o delegado em `aprovador_id` e o titular em `delegado_de_id`; a auditoria guarda o antes e o depois. Regras de aprovação e delegação: RN-400 a RN-449.

### 5.9 Feed e eventos de atividade

```sql
drop policy if exists eventos_atividade_select on public.eventos_atividade;
create policy eventos_atividade_select on public.eventos_atividade
  for select to authenticated
  using (
    (visibilidade = 'publica' and privado.pode_ver_tarefa(tarefa_id))
    or (visibilidade = 'interna' and privado.pode_ler_interno(tarefa_id))
  );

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

### 5.10 Perfis, papéis e auditoria

```sql
drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select privado.eh_atendente())
    or (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
  );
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

drop policy if exists auditoria_select on public.auditoria;
create policy auditoria_select on public.auditoria
  for select to authenticated
  using ( (select privado.tem_papel('auditor'))
       or ((select privado.tem_papel('administrador')) and not sensivel) );
```

### 5.11 Catálogo para usuários logados

```sql
drop policy if exists itens_catalogo_select on public.itens_catalogo;
create policy itens_catalogo_select on public.itens_catalogo
  for select to authenticated
  using (
    (select privado.tem_papel('administrador'))
    or ( publicado
         and ( not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = itens_catalogo.id)
            or exists (select 1 from public.acessos_item_catalogo a
                        where a.item_catalogo_id = itens_catalogo.id and a.pode_ver
                          and a.grupo_id = any ((select privado.meus_grupos())::bigint[])) ) )
  );
```

## 6. Portal público: o papel `anon`

Desvio consciente da skill, que diz "anon não recebe nada": P-007 e D-010 pedem navegação anônima no catálogo e nos artigos públicos. O desvio é estreito e vira ADR (relatório final).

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
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));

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
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));

drop policy if exists instalacao_select_marca on public.instalacao;
create policy instalacao_select_marca on public.instalacao
  for select to anon, authenticated using (true);
```

O `check (not publico_anonimo or (publicado and not sensivel))` de `itens_catalogo` impede, já no esquema, marcar como público um item sensível ou não publicado.

## 7. Casos especiais

| Caso | Regra | Onde está |
| --- | --- | --- |
| Agente da SCTASK vê o RITM pai sem ver os outros itens da REQ | `pode_ver_tarefa` libera o RITM que tem uma SCTASK do grupo do agente (ou dele) e o cabeçalho da REQ avó. Os RITMs irmãos não passam por nenhum ramo, então continuam invisíveis. | Ramo "SCTASK" da função |
| Itens sensíveis de RH e segurança | Item de catálogo `sensivel` exige `grupo_restrito_id`. O registro nasce com `tarefas.sensivel = true` e o mesmo grupo. A trava extra exige ser do grupo restrito, participante ou auditor, e vale até para o administrador. As linhas de auditoria do registro herdam `sensivel = true`. | `ck_tarefas_sensivel`, trava da função, `auditoria_select` |
| Beneficiário vê o RITM dele | O gatilho `trg_itens_requisicao_beneficiario` inclui o beneficiário em `participantes_tarefa`; ele vê o próprio RITM e o cabeçalho da REQ, não os RITMs de outros beneficiários da mesma REQ. | Ramos "participante" e "cabeçalho da REQ" |
| Aprovador vê o registro que aprova | O gatilho `trg_aprovacoes_participante` inclui o aprovador como participante `aprovador`, o que libera o registro de qualquer tipo. Notas privadas continuam fechadas para ele (não é atendente pelo registro). | Ramo "aprovador" |
| Delegado de aprovação | Lê a aprovação do titular enquanto a delegação vale; decide pela função `decidir_aprovacao`. Não ganha leitura do registro além do que a própria aprovação mostra, salvo quando a decisão o torna aprovador. | `aprovacoes_select` |
| Auditor só lê | Nenhuma política de insert, update ou delete cita `auditor`; o papel não entra em `eh_atendente`. As funções de escrita recusam quem não tem papel de escrita. | Ausência de política |
| Usuário desativado | `usuario_ativo()` falso zera `papeis_atuais` e `meus_grupos`: todas as políticas negam na consulta seguinte, mesmo com JWT ainda válido. | Funções da seção 3 |
| Solicitante que também é agente | Vê nota privada do próprio INC só se o INC estiver num grupo dele. Em registro sensível de RH sem ser do grupo de RH, não vê. | `pode_atender_tarefa` |
| Contas de integração | Não são usuários e não usam a RLS de usuário. A rota de servidor (`/api/v1/...`, [../07-integracoes/](../07-integracoes/)) valida o token pelo hash, escopo e IP, aplica limite de taxa, e grava pela via 2 marcando `set local feedsm.ator_tipo = 'integracao'` para a auditoria. A rota só cria e atualiza o que o escopo da origem permite e nunca lê nota privada. | Seção 8 |

## 8. Integrações fora da RLS de usuário

A skill reserva a chave secret para seed e exclusão de conta e trata a via 2 (`POSTGRES_URL`) como consulta cuja autorização está no próprio texto. A entrada de integrações usa a via 2 com estas obrigações:

1. Token recebido no cabeçalho, comparado por hash SHA-256 com `origens_integracao.token_hash` (índice único), origem ativa, não revogada, não expirada.
2. Escopo conferido antes de qualquer gravação (allowlist de [07-integracoes](../07-integracoes/entrada-api-webhooks-email.md): `incidentes:escrever`, `notas_publicas:escrever`, `notas_privadas:ler` e outros).
3. Toda consulta filtra pela origem e pelo registro criado por ela (`tarefas.origem_integracao_id = $1`).
4. `set local feedsm.ator_tipo = 'integracao'` e `set local feedsm.origem_integracao_id` na mesma transação, para a auditoria.
5. Resposta nunca devolve campos internos nem notas privadas.

O uso da via 2 para tráfego externo é desvio registrado no relatório como ADR "Entrada de integrações pela conexão direta com autorização própria".

## 9. Realtime

Fatos conferidos em 2026-12-05:

- Postgres Changes entrega `INSERT` e `UPDATE` só a quem pode ler a linha, mas "DELETE events are the exception, because Realtime can't apply RLS to them" ([supabase.com/docs/guides/realtime/postgres-changes](https://supabase.com/docs/guides/realtime/postgres-changes)).
- Broadcast e Presence com canal privado são autorizados por políticas em `realtime.messages`, com o helper `realtime.topic()`; o cliente abre o canal com `private: true`; a RLS de `realtime.messages` já vem ligada e a migração não deve repetir o `alter table ... enable row level security` ([supabase.com/docs/guides/realtime/authorization](https://supabase.com/docs/guides/realtime/authorization)).

Decisão: **nenhuma tabela do FeedSM entra na publicação de Postgres Changes no MVP.** O tempo real usa Broadcast em canais privados que levam só um sinal sem conteúdo (`{"evento":"atualizado","tarefa_id":48211}`); ao receber, a tela busca de novo pela API, com a RLS de sempre. Assim nenhum texto de nota trafega pelo Realtime e o problema do `DELETE` não existe.

Tópicos e políticas:

| Tópico | Quem assina | Exemplo |
| --- | --- | --- |
| `tarefa:<id>` | quem passa em `pode_ver_tarefa(id)` | `tarefa:48211` |
| `fila:<grupo_id>` | membro do grupo | `fila:7` |
| `usuario:<uuid>` | a própria pessoa (notificações, feed) | `usuario:5b1e...` |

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
      or (select realtime.topic()) = 'usuario:' || (select auth.uid())::text
    )
  );
-- Nenhuma política de insert: cliente não publica. Quem envia é o servidor.
```

Como o servidor envia o sinal (função de banco ou endpoint REST de Broadcast com a chave secret) fica **a verificar** em [supabase.com/docs/guides/realtime/broadcast](https://supabase.com/docs/guides/realtime/broadcast). A opção "Allow public access" das configurações do Realtime precisa ficar desligada para que só canais privados existam (mesma página de autorização). O custo de RLS na entrada do canal é citado pela documentação ("Increased RLS complexity can impact database performance and connection time"): por isso o tópico carrega o id e a política faz uma chamada só.

## 10. Storage

Bucket `anexos`, privado, limite de 26.214.400 bytes (P-015) e lista de tipos de `parametros.anexo_tipos_permitidos`. Caminho `tarefas/<tarefa_id>/<uuid>.<ext>`, gerado pelo servidor, nunca pelo nome do arquivo.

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

-- Enviar = existir a linha pendente criada pelo servidor em nome desta pessoa.
drop policy if exists storage_anexos_insert on storage.objects;
create policy storage_anexos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'anexos'
    and exists (select 1 from public.anexos a
                 where a.caminho = storage.objects.name and a.verificacao = 'pendente'
                   and a.enviado_por = (select auth.uid()))
  );
-- Sem update (sem upsert) e sem delete pelo cliente.
```

Logos e imagens de portal ficam em outro bucket (`marca`), público para leitura, gravado só pelo servidor: imagem de vitrine não é dado pessoal. O bucket `anexos` nunca vira público.

## 11. Como testar

Os testes rodam na Fase 5 (QA) com `npm run test:integration` contra o Supabase local e, para os de API, com `curl` no projeto de preview, como manda a skill (CT-SEC-031 e CT-SEC-032). Os identificadores `CT-nnn` serão atribuídos na Fase 5; aqui ficam as linhas obrigatórias.

### 11.1 Testes obrigatórios por tabela

| # | Tabela ou função | Teste | Esperado |
| --- | --- | --- | --- |
| 1 | todas | Sem login, `GET /rest/v1/<tabela>?select=*` com a chave publishable | Erro de permissão ou `[]`, exceto as cinco tabelas de vitrine, que devolvem só linhas públicas |
| 2 | `tarefas` | Paridade: para 6 usuários de teste (um por papel) e 200 registros sintéticos, comparar `select id from tarefas` com `select id from tarefas where privado.pode_ver_tarefa(id)` | Conjuntos idênticos |
| 3 | `tarefas` | Solicitante A lê, altera e cancela o INC de B pelo id | `[]` nas três; linha de B intacta |
| 4 | `tarefas` | Agente de "Infraestrutura" lê INC do "Service Desk N1" | `[]` |
| 5 | `tarefas` | Agente atribui o próprio INC a um grupo restrito de que não é membro | Recusado (`with check`) |
| 6 | `tarefas` | Solicitante insere INC com `responsavel_id` preenchido | Recusado |
| 7 | `itens_requisicao` | REQ0001024 com RITM0001311 (Ana) e RITM0001312 (Bruno); agente com SCTASK0002047 do RITM0001311 | Vê RITM0001311 e o cabeçalho da REQ0001024; não vê RITM0001312 |
| 8 | `itens_requisicao` | Bruno, beneficiário do RITM0001312 | Vê RITM0001312 e a REQ; não vê RITM0001311 |
| 9 | `tarefas` | Registro sensível de RH: administrador sem ser do grupo RH | `[]`; auditor vê e gera linha em `acessos_dado_pessoal` |
| 10 | `notas_privadas` | Solicitante lê as notas privadas do próprio INC (direto, por embedding e por `meu_feed`) | `[]` nos três caminhos |
| 11 | `notas_privadas` | Solicitante insere nota privada no próprio INC | Recusado |
| 12 | `notas_privadas` | Aprovador do CHG0000412 lê notas privadas da mudança | `[]` |
| 13 | `notas_publicas` | Nota oculta pelo administrador, lida pelo solicitante | `[]`; agente do grupo ainda lê |
| 14 | `anexos` | Anexo interno de nota privada: solicitante lê a linha e pede URL assinada | `[]` e recusa ao criar a URL |
| 15 | `anexos` | Anexo com `verificacao = 'pendente'` pedido por outro participante | Recusa ao criar a URL |
| 16 | `storage.objects` | Upload em `tarefas/<id de registro alheio>/x.pdf` sem linha pendente | Recusado |
| 17 | `aprovacoes` | A chama `decidir_aprovacao` na aprovação de B | "aprovação não encontrada"; nada muda |
| 18 | `aprovacoes` | Delegado decide dentro e fora do período da delegação | Aceito dentro; recusado fora |
| 19 | `eventos_atividade` | Evento `nota_interna` lido pelo solicitante | `[]` |
| 20 | `auditoria` | Agente lê auditoria; administrador lê linha sensível | `[]` nos dois |
| 21 | `auditoria` | `update` e `delete` com o papel `service_role` | `permission denied`; com o dono `postgres`, o gatilho recusa |
| 22 | `papeis_usuario` | Agente insere `administrador` para si | Recusado (sem grant) |
| 23 | `perfis` | Usuário altera a própria coluna `ativo` ou `vip` | Recusado (grant só de colunas de preferência) |
| 24 | todas | Usuário desativado com JWT ainda válido | `[]` em todas as leituras na consulta seguinte |
| 25 | todas | Papel `agente` em `mfa_obrigatorio_papeis`, sessão `aal1` | `[]` e recusa de escrita; com `aal2`, normal |
| 26 | portal | Item publicado mas `publico_anonimo = false`, lido sem login | `[]` |
| 27 | portal | Item público num portal com `publico = false` | `[]` |
| 28 | portal | `anon` lê `versoes_formulario`, `grupos` ou `definicoes_sla` | Erro de permissão |
| 29 | `realtime.messages` | Solicitante assina `tarefa:<id de INC alheio>` e `fila:7` | Assinatura recusada |
| 30 | `vinculos_tarefas` | Solicitante do INC0004512 ligado ao PRB0000087 lista vínculos | `[]` (não vê o PRB) |

### 11.2 Isolamento de nota privada por canal

R-001 pede prova em todo caminho de saída. Cada linha é um teste que insere a nota privada "Senha do switch core: trocar amanhã" no INC0004512 e procura o texto do lado do solicitante.

| Canal | Como o texto poderia vazar | Teste e resultado esperado |
| --- | --- | --- |
| API REST direta | `GET notas_privadas` | `[]` (linha 10) |
| Embedding PostgREST | `tarefas?select=*,notas_privadas(*)` | Lista embutida vazia |
| Feed | `meu_feed()` e evento `nota_interna` | Evento invisível; nenhum `resumo` contém o texto |
| Auditoria | `antes` e `depois` com o corpo | `registrar_auditoria('corpo')` omite; busca do texto em `auditoria` devolve zero linhas |
| Notificação no app | `notificacoes_app.texto` | Nenhuma regra de notificação aceita o evento `nota_interna` (o `check` de `regras_notificacao.evento` não o lista) |
| E-mail, Slack, Teams | `fila_envios.corpo` | Fila montada só de campos públicos e `nota_publica_id`; busca do texto na fila devolve zero |
| Webhook de saída | `entregas_webhook.carga` | Construtor da carga não lê `notas_privadas`; busca do texto devolve zero |
| E-mail para ticket (resposta) | Citação da conversa anterior no e-mail | Modelo cita só notas públicas |
| Busca global | `busca` de `notas_privadas` | Busca do solicitante passa pela RLS; zero resultados |
| Exportação (CSV, portabilidade LGPD) | Exportar "meus registros" | Exportação roda com o token do titular; arquivo sem o texto |
| Realtime | Postgres Changes ou Broadcast | Tabela fora da publicação; sinal sem conteúdo |
| Anexo da nota | URL assinada do anexo interno | Recusada (linha 14) |
| Ações pelo chat | "Ver detalhes" no Slack | Resposta montada como para o solicitante, sem nota privada |
| Relatórios | Painel operacional | Consultas de painel não leem `notas_privadas` |

### 11.3 Como estes rascunhos foram exercitados

Em 2026-12-05, [esquema-sql-inicial.sql](esquema-sql-inicial.sql) e todos os blocos SQL deste documento foram aplicados duas vezes seguidas (para conferir que reexecutam) num Postgres 16.15 local, com um schema `auth` mínimo (`auth.uid()` e `auth.jwt()` lendo `request.jwt.claims`, como a skill descreve) e `storage.objects` e `realtime.messages` simulados. Com nove pessoas de teste (beneficiárias, solicitantes, agentes de três grupos, administrador, auditor e agente de RH) e uma REQ com dois RITMs, uma SCTASK, um INC com notas e um RITM sensível:

| Verificação | Resultado observado |
| --- | --- |
| Paridade da política de `tarefas` com `pode_ver_tarefa` (linha 2) | Idêntica para as nove pessoas |
| Beneficiária do RITM 1 | Vê a REQ e o próprio RITM; não vê o RITM do colega |
| Agente com a SCTASK | Vê REQ, RITM pai e SCTASK; não vê o RITM irmão |
| Administrador | Não vê o RITM sensível nem a nota privada |
| Auditor | Vê tudo, inclusive sensível e nota privada |
| Solicitante do INC | Vê nota pública e evento público; nota privada e evento interno invisíveis; inserir nota privada recusado; junção com `notas_privadas` devolve 0 |
| Auditoria | 37 linhas, nenhuma com o texto das notas; `delete` com `service_role` recusado por privilégio; `update` como dono recusado pelo gatilho |
| Estado derivado da REQ | `aberta` com um RITM aberto; `concluida` e `fechado_em` preenchido quando todos terminaram |
| Respostas | Variável sensível no jsonb comum e obrigatória ausente recusadas |
| Extensão de outro tipo e base sem extensão | Recusadas |
| MFA para `agente` | `aal1` vê 0 registros; `aal2` vê os seus |
| `anon` | Vê só o item público do portal público; 0 quando o portal deixa de ser público; sem acesso a `versoes_formulario` |
| Usuário desativado | 0 registros com o mesmo JWT |
| Aprovação | Terceiro recebe "aprovação não encontrada"; o aprovador decide; número `APR0000001` gerado |
| Storage | Solicitante não lê o objeto do anexo interno; o agente lê |
| Realtime | Solicitante assina `tarefa:<seu INC>` e não assina `fila:1`; agente assina a fila dele e não a tarefa alheia |
| Numeração | Depois de `INC9999999` veio `INC10000000` |

Dois defeitos encontrados no próprio rascunho e corrigidos antes desta versão: (a) a política de aprovações lia `delegacoes` direto, sem grant, e falhava com `permission denied` para todos; virou a função `privado.eh_delegado_de`; (b) o `with check` de `tarefas_update` chamava uma função que relê a linha pelo id e por isso enxergava a versão anterior; passou a usar só colunas da linha nova. Nada disso foi testado contra um projeto Supabase real: fica para a Fase 4, com os `curl` de CT-SEC-031 e CT-SEC-032.

## 12. Desempenho da RLS e mitigação

Porte D-003: cerca de 100 usuários simultâneos, até 50 agentes, por volta de 66 mil registros por ano (estimativa em [modelo-de-dados.md](modelo-de-dados.md), seção 16).

| Risco | Mitigação |
| --- | --- |
| Função chamada por linha em listas grandes | Atalhos com initPlan na política de `tarefas` (fila do grupo e telas do administrador); `pode_ver_tarefa` só para o que sobra. Listas paginadas com no máximo 100 linhas. |
| `auth.uid()` avaliado por linha | Sempre `(select auth.uid())` e `(select privado.meus_grupos())`, o que vira initPlan, como recomenda a página de RLS do Supabase ([supabase.com/docs/guides/database/postgres/row-level-security](https://supabase.com/docs/guides/database/postgres/row-level-security)). |
| Subconsultas de participantes e membros | Índices `idx_participantes_usuario (usuario_id, tarefa_id)`, `idx_membros_grupo_usuario (usuario_id, grupo_id)`, chave primária `(tarefa_id, usuario_id, papel)`. |
| Contagens de painel sobre a base inteira | Funções de painel `security definer` que conferem o papel e agregam por grupo, em vez de `count(*)` passando pela RLS linha a linha. |
| Funções marcadas incorretamente como VOLATILE | Todas as auxiliares são `STABLE`: o planejador pode reaproveitar o resultado dentro da consulta. |
| Cache por sessão | Não há cache de sessão no Postgres com o pooler em modo transação. O "cache" é o initPlan por consulta. Se as medições da Fase 4 mostrarem gargalo, a alternativa é materializar `meus_grupos` num claim do JWT, aceitando a defasagem até a renovação do token, decisão que exigiria ADR. |
| RLS do Realtime na entrada do canal | Tópico com id direto e uma chamada de função por assinatura. |

Meta a medir na Fase 4: fila de um grupo com 25 linhas em menos de 150 ms no banco com 300 mil registros (`explain analyze` com o papel `authenticated` e claims simulados).

## 13. Critérios de aceite

**Dado** o INC0004512 aberto por Mariana Souza com a nota privada "Verificar logs do firewall FW-SP-02" escrita por Carlos Lima (Service Desk N1),
**Quando** Mariana abre o registro no portal, consulta o feed e recebe o e-mail de atualização,
**Então** nenhuma das três saídas contém o texto da nota, e o evento aparece para Carlos como "Nota interna adicionada por Carlos Lima".

**Dado** a REQ0001024 com RITM0001311 (acesso ao ERP para Ana Ribeiro) e RITM0001312 (notebook para Bruno Alves), e a SCTASK0002047 do RITM0001311 atribuída ao grupo "Acessos e Identidade",
**Quando** Júlia Castro, agente de "Acessos e Identidade", abre a REQ0001024,
**Então** ela vê o cabeçalho da REQ e o RITM0001311, e o RITM0001312 não aparece na lista nem por acesso direto ao id.

**Dado** o administrador Rafael Nunes, que não é membro do grupo "RH Confidencial",
**Quando** ele busca o RITM0001400 (desligamento, item sensível),
**Então** a busca não devolve o registro e a auditoria de configuração continua acessível a ele.

**Dado** a instalação com `mfa_obrigatorio_papeis = {administrador, agente}`,
**Quando** um agente entra só com senha (`aal1`) e chama a API REST de `tarefas`,
**Então** recebe `[]` e o app o leva à tela de cadastro do segundo fator.

**Dado** o item "Solicitar crachá" publicado, marcado como público e associado ao portal público "Atendimento Facilities",
**Quando** um visitante sem login abre o portal e depois desmarca-se a opção pública do portal,
**Então** primeiro vê nome e descrição do item, sem as variáveis, e depois da mudança recebe lista vazia.
