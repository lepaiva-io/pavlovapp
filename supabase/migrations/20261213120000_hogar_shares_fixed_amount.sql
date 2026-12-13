alter table public.hogar_shares add column fixed_amount bigint check (fixed_amount is null or fixed_amount >= 0);
comment on column public.hogar_shares.fixed_amount is 'Aporte mensual fijo (CLP). Si es nulo, se usa share × gasto total.';
