-- TYBO fase 1: pizarra familiar, pagos por conciliar y gastos sin tope

-- 1) Pagos: se marcan en un toque y quedan "por conciliar" hasta cruzarlos con la cartola
alter table public.hogar_payments add column if not exists confirmed boolean not null default false;
comment on column public.hogar_payments.confirmed is 'true = conciliado con la cartola. false = marcado pagado a mano, por confirmar.';

-- 2) Pizarra: tareas y recordatorios de la familia, únicos o periódicos
create table if not exists public.hogar_tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  notes text,
  assignee_member_id uuid references public.family_members(id) on delete set null,
  due_on date,
  repeat text not null default 'none' check (repeat in ('none','daily','weekly','monthly','quarterly','yearly')),
  done_at timestamptz,            -- solo tareas únicas: cuándo se cerró
  last_done_on date,              -- periódicas: última vez hecha
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hogar_tasks_family_idx on public.hogar_tasks (family_id, due_on);
alter table public.hogar_tasks enable row level security;
create policy hogar_tasks_select on public.hogar_tasks for select to authenticated
  using (family_id in (select public.user_family_ids()));
create policy hogar_tasks_write on public.hogar_tasks for all to authenticated
  using (family_id in (select public.user_family_ids_rw())) with check (family_id in (select public.user_family_ids_rw()));

-- 3) Gastos (súper, Rappi…): sin topes. Los "presupuestos" pasan a ser categorías de gasto;
--    la app ya no usa el tope (se conserva el valor por si se quiere volver a usar).
