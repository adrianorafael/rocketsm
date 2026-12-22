-- =====================================================================
-- Spec 0027 (RF-PB31; RN-203): "só o coordenador" também no banco. Transferir
-- o problema exige coordenar o grupo que o tem, ou ser administrador;
-- registrar erro conhecido, fechar, cancelar e reabrir exigem coordenar o
-- grupo antigo, também no comando que muda grupo e estado juntos. Sem sessão
-- (dono e jobs) passa.
-- =====================================================================

create or replace function privado.conferir_decisao_do_problema() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.grupo_atribuido_id is distinct from old.grupo_atribuido_id and old.grupo_atribuido_id is not null and not (coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) or privado.tem_papel('administrador')) then
    raise exception 'só o coordenador do grupo ou o administrador transfere o problema' using errcode = '42501';
  end if;
  if new.estado is distinct from old.estado
     and (new.estado in ('erro_conhecido', 'fechado', 'cancelado')
          or (old.estado = 'resolvido' and new.estado = 'em_analise')) then
    if not coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) then
      raise exception 'só o coordenador do grupo decide o problema' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_decisao_do_problema() from public, anon, authenticated, service_role;
-- O nome põe este gatilho antes das guardas de dados (ordem alfabética): quem
-- não pode decidir recebe 42501 sem saber o que falta no problema.
drop trigger if exists trg_tarefas_a_decisao_problema on public.tarefas;
create trigger trg_tarefas_a_decisao_problema before update of estado, grupo_atribuido_id on public.tarefas
  for each row when (new.tipo = 'problema') execute function privado.conferir_decisao_do_problema();
