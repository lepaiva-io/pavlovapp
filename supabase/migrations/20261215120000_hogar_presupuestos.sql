-- TYBO · Hogar: compromisos vs presupuestos
-- compromiso  = cuenta que hay que pagar (dividendo, gastos comunes, tarjeta). Monto opcional:
--               si es variable queda "por definir" y el monto real se anota al pagar.
-- presupuesto = tope mensual de gasto (Rappi, súper, mascota). Se registran gastos contra el tope.
alter table public.hogar_commitments
  add column kind text not null default 'compromiso' check (kind in ('compromiso','presupuesto')),
  add column paid_with_contribution boolean not null default false,
  alter column amount drop not null;
comment on column public.hogar_commitments.amount is 'Compromiso: monto estimado (nulo = por definir). Presupuesto: tope mensual (nulo = sin tope).';
comment on column public.hogar_commitments.paid_with_contribution is 'Si lo paga un miembro directo: se marca pagado al registrar su aporte del mes.';

-- Gastos registrados contra un presupuesto
create table public.hogar_budget_spends (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  commitment_id uuid not null references public.hogar_commitments(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount bigint not null check (amount > 0),
  spent_on date not null default current_date,
  note text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.hogar_budget_spends (family_id, period);
create index on public.hogar_budget_spends (commitment_id);
alter table public.hogar_budget_spends enable row level security;
create policy hogar_budget_spends_select on public.hogar_budget_spends for select to authenticated
  using (family_id in (select public.user_family_ids()));
create policy hogar_budget_spends_write on public.hogar_budget_spends for all to authenticated
  using (family_id in (select public.user_family_ids_rw())) with check (family_id in (select public.user_family_ids_rw()));
