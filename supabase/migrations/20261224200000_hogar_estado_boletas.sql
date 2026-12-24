-- Estado de cada cuenta en el mes: separa "por pagar", "aún no llega" y "sin deuda este mes".
-- Antes, toda cuenta sin pago se veía como pendiente aunque la boleta no hubiera llegado.

-- Cuándo suele llegar la boleta y si vence en el mes siguiente al que cubre
-- (gastos comunes y tarjetas: el cobro de diciembre se paga en enero).
alter table public.hogar_commitments
  add column if not exists bill_day smallint check (bill_day between 1 and 31), -- null = sin boleta que esperar
  add column if not exists bill_next_month boolean not null default false,
  add column if not exists due_next_month boolean not null default false;

-- Lo que se sabe de la boleta de un mes. Sin fila = se estima con los días de arriba.
create table if not exists public.hogar_bills (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  commitment_id uuid not null references public.hogar_commitments(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  status text not null check (status in ('por_pagar', 'sin_deuda')),
  amount bigint check (amount >= 0),
  due_on date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (commitment_id, period)
);
create index if not exists hogar_bills_family_period on public.hogar_bills (family_id, period);
alter table public.hogar_bills enable row level security;
-- Mismas reglas que hogar_payments: las cuentas personales solo las ve su dueño
create policy hogar_bills_select on public.hogar_bills for select to authenticated
  using (family_id in (select public.user_family_ids()) and commitment_id in (select public.visible_commitment_ids()));
create policy hogar_bills_write on public.hogar_bills for all to authenticated
  using (family_id in (select public.user_family_ids_rw()) and commitment_id in (select public.visible_commitment_ids()))
  with check (family_id in (select public.user_family_ids_rw()) and commitment_id in (select public.visible_commitment_ids()));
