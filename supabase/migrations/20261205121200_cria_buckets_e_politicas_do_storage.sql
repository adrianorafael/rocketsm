-- ---------------------------------------------------------------------
-- 20261205121200_cria_buckets_e_politicas_do_storage.sql
-- Buckets anexos (privado) e marca, e as políticas de storage.objects, inclusive o lote de demonstração.
--
-- Origem: docs/05-dados/politicas-rls.md, blocos sql 21 a 23 (seção 10), copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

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
