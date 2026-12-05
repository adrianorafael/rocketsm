\pset tuples_only on
\pset format unaligned
-- Acréscimos da revisora depois de ataques.sql. R001c, R003g e R005b, que ela
-- refez aqui, foram corrigidos direto em ataques.sql.
reset role; select set_config('request.jwt.claims', '', false);
select teste.como('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select teste.ok('R003g2 admin nao le a SCTASK neta', (select count(*) from public.tarefas where titulo = 'Recolher crachá') = 0);
reset role;
select set_config('rv.hex5', (select encode(hash_prova, 'hex') from public.origens_integracao where id = 5), false);
set role feedsm_integracao;
begin; select teste.origem('5', current_setting('rv.hex5')); select teste.ok('R008d o proprio hash como prova nao vale', privado.origem_atual() is null); commit;
reset role;
select teste.ok('R017d2 nota da SCTASK irma (5) em mensagem da SCTASK 4', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'julia@ex.com', 4, 'Nota da irmã Redes: porta 22 liberada no firewall')$q$) = 'bloqueada_nota_privada');
select teste.ok('R017e2 nota da SCTASK 5 em mensagem do RITM 2 (pai)', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'ana@ex.com', 2, 'Nota da irmã Redes: porta 22 liberada no firewall')$q$) = 'bloqueada_nota_privada');
select 'RESULTADO', count(*), count(*) filter (where ok), count(*) filter (where not ok) from teste.r where nome like 'R%';
select 'FALHOU', nome, obs from teste.r where nome like 'R%' and not ok order by n;
