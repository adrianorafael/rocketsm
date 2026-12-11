-- =====================================================================
-- Spec 0016: canal do Teams pelo despacho, parte 4 (guarda da fila).
--
-- O banco é a barreira (RF-Y08): uma linha do Teams só entra na fila, ou
-- muda de destino, se aponta para um grupo (`grupo:<id>`) ativo, fora do
-- lote de demonstração, com o canal do Teams ligado, e se não vem de nota
-- privada nem do lote. Vale para o dono: o TypeScript não é a barreira.
-- A Prova 18 remove este arquivo e espera exatamente as falhas CAN08.
-- Só aditiva (R10): o código anterior não grava linha do Teams.
-- =====================================================================

create or replace function privado.conferir_saida_ao_canal() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_grupo bigint;
begin
  if new.canal <> 'teams' then
    return new;
  end if;
  if new.destino !~ '^grupo:[1-9][0-9]{0,18}$' then
    raise exception 'destino do canal inválido' using errcode = '23514';
  end if;
  if new.lote_demo_id is not null or new.tipo_evento ~ '\.nota_privada$' then
    raise exception 'saída ao canal recusada' using errcode = '23514';
  end if;
  v_grupo := substr(new.destino, 7)::bigint;
  if not exists (select 1 from public.grupos g
                  where g.id = v_grupo and g.ativo and g.lote_demo_id is null and g.canal_chat = 'teams'
                    and g.canal_teams_url_cifrada is not null) then
    raise exception 'grupo sem canal do Teams' using errcode = '23514';
  end if;
  if new.tarefa_id is not null and exists (select 1 from public.tarefas t where t.id = new.tarefa_id and t.lote_demo_id is not null) then
    raise exception 'saída ao canal recusada' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_saida_ao_canal() from public, anon, authenticated;

create or replace trigger trg_fila_envios_conferir_canal before insert or update of canal, destino, tarefa_id on public.fila_envios
  for each row execute function privado.conferir_saida_ao_canal();
