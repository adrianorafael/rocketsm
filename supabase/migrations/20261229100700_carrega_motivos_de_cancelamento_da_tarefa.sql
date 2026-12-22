-- Spec 0024, leva A2 (PEND-512): motivos de cancelamento da tarefa de
-- incidente. A carga de referência (20261205120700) só trouxe motivos de
-- requisição, item e incidente, e sem motivo o banco recusa o cancelamento da
-- ITASK (RN-118). São linhas de configuração: a administração edita e
-- desativa. Compatível com o código anterior, que não cancela ITASK.
insert into public.motivos_cancelamento (tipo, rotulo, uso, exige_texto, ordem)
values ('tarefa_incidente', 'Não é mais necessária', 'agente', false, 1),
       ('tarefa_incidente', 'Aberto em duplicidade', 'agente', false, 3),
       ('tarefa_incidente', 'Outro', 'agente', true, 9)
on conflict do nothing;
