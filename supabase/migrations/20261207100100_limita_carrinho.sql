-- ---------------------------------------------------------------------
-- 20261207100100_limita_carrinho.sql
-- Spec 0007, RF-C07 (RN-070, P-044): o carrinho aceita no máximo 20 linhas
-- e 50 itens, somando os beneficiários das linhas por pessoa e as
-- quantidades das demais. Vale para quem grava pela Data API sem passar
-- pelo servidor. A linha do carrinho é travada antes de contar, para duas
-- gravações simultâneas não passarem juntas do limite.
--
-- Em migração própria para a prova de regressão (provar-regressao.sh,
-- Prova 7): sem ela, falham exatamente as verificações do limite gravado
-- pela Data API; a submissão continua recusando pelo próprio limite.
--
-- R10: aditiva (um gatilho novo). Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.conferir_limite_carrinho() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linhas integer;
  v_itens  integer;
begin
  perform 1 from public.carrinhos c where c.id = new.carrinho_id for update;
  select count(*),
         coalesce(sum(case when i.por_pessoa
                           then cardinality(privado.beneficiarios_da_linha(true, ic.beneficiarios, ic.beneficiario_id))
                           else ic.quantidade end), 0)
    into v_linhas, v_itens
    from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
   where ic.carrinho_id = new.carrinho_id;
  if v_linhas > 20 or v_itens > 50 then
    raise exception 'O carrinho aceita até 20 linhas ou 50 itens.' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_limite_carrinho() from public, anon, authenticated;

-- Depois da gravação: a contagem já inclui a linha nova ou alterada.
create or replace trigger trg_itens_carrinho_limite
  after insert or update of carrinho_id, item_catalogo_id, quantidade, beneficiarios, beneficiario_id
  on public.itens_carrinho
  for each row execute function privado.conferir_limite_carrinho();
