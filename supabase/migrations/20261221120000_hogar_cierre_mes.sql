-- Cierre de mes: un mes queda "cerrado" cuando alguien de la familia lo cierra a mano.
-- Regla (Esteban, 20/12/2026): cada pago va al mes que cubre y el mes se cierra el día 10 del mes siguiente.
-- El día 10 es el plazo; el cierre real lo marca una persona (puede ser antes o después).
create table if not exists public.hogar_period_closes (
  family_id uuid not null references public.families(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  closed_at timestamptz not null default now(),
  closed_by uuid default auth.uid(),
  primary key (family_id, period)
);
alter table public.hogar_period_closes enable row level security;
create policy hogar_period_closes_select on public.hogar_period_closes for select to authenticated
  using (family_id in (select public.user_family_ids()));
create policy hogar_period_closes_write on public.hogar_period_closes for all to authenticated
  using (family_id in (select public.user_family_ids_rw())) with check (family_id in (select public.user_family_ids_rw()));
