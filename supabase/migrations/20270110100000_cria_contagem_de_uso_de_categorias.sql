-- Spec 0031 (RF-M14, RF-M15, seção 6, C4): quantos registros usam cada
-- categoria comum, para a TELA-242. Registro sensível e categoria sensível
-- ficam fora (RN-525): a tela diz "ao menos <n>", nunca um total.
--
-- R10: só função nova; ler_categorias_e_servicos e o esquema dela não
-- mudam. Idempotente.

create or replace function public.contar_uso_de_categorias() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null); -- contar_uso_de_categorias
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'registros', x.n) order by c.id)
      from public.categorias_registro c
      join (select t.categoria_id, count(*) as n from public.tarefas t
             where t.categoria_id is not null
               and not t.sensivel -- registro sensivel fora
             group by t.categoria_id) x on x.categoria_id = c.id
     where not c.sensivel -- categoria sensivel fora
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.contar_uso_de_categorias() from public, anon, service_role; -- revoke da contagem
grant execute on function public.contar_uso_de_categorias() to authenticated;
