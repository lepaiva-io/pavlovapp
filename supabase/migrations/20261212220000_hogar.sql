-- TYBO · sección Hogar (finanzas familiares)
-- Todo cuelga de families/family_members (mismo modelo que Aurora).

-- 0) Cierra un hueco previo: un usuario podía insertarse a sí mismo en cualquier familia.
--    Ahora solo puede hacerlo como primer miembro de una familia recién creada.
create or replace function public.family_is_empty(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.family_members where family_id = fid);
$$;
revoke all on function public.family_is_empty(uuid) from public, anon;
grant execute on function public.family_is_empty(uuid) to authenticated;

drop policy if exists fm_insert on public.family_members;
create policy fm_insert on public.family_members for insert to authenticated
  with check (
    (user_id = auth.uid() and public.family_is_empty(family_id))
    or family_id in (select public.user_family_ids())
  );

-- Familias con permiso de escritura (owner/member; viewer solo lee)
create or replace function public.user_family_ids_rw()
returns setof uuid language sql stable security definer set search_path = public as $$
  select family_id from public.family_members where user_id = auth.uid() and role in ('owner','member');
$$;
revoke all on function public.user_family_ids_rw() from public, anon;
grant execute on function public.user_family_ids_rw() to authenticated;

-- 1) Parte de cada miembro en el gasto común
create table public.hogar_shares (
  member_id uuid primary key references public.family_members(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  display_name text not null,
  share numeric(5,4) not null default 0.5 check (share >= 0 and share <= 1),
  color text
);

-- 2) Cuentas y tarjetas. owner_user_id no nulo = personal: solo su dueño la ve.
create table public.hogar_accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  kind text not null default 'cuenta' check (kind in ('cuenta','tarjeta')),
  bank text,
  number_hint text,               -- p. ej. últimos dígitos, para reconocer la cartola
  owner_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3) Compromisos mensuales. payer_member_id nulo = sale de la cuenta común.
create table public.hogar_commitments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  category text not null default 'Otros',
  amount bigint not null check (amount >= 0),
  payer_member_id uuid references public.family_members(id) on delete set null,
  payment_method text,
  due_day int check (due_day between 1 and 31),
  notes text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- 4) Pago de un compromiso en un mes (existe = pagado)
create table public.hogar_payments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  commitment_id uuid not null references public.hogar_commitments(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount bigint not null,
  paid_on date not null default current_date,
  transaction_id uuid,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (commitment_id, period)
);

-- 5) Aporte mensual de cada miembro a la cuenta común
create table public.hogar_contributions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null references public.family_members(id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount bigint not null,
  transferred_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (member_id, period)
);

-- 6) Documentos familiares: solo el enlace (OneDrive), nunca el archivo
create table public.hogar_documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  category text not null default 'Otros',
  url text check (url is null or url ~* '^https://'),
  holder text,
  expires_on date,
  notes text,
  created_at timestamptz not null default now()
);

-- 7) Importaciones de cartolas y sus movimientos
create table public.hogar_imports (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  account_id uuid not null references public.hogar_accounts(id) on delete cascade,
  filename text,
  rows_total int not null default 0,
  rows_new int not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.hogar_transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  account_id uuid not null references public.hogar_accounts(id) on delete cascade,
  import_id uuid references public.hogar_imports(id) on delete set null,
  txn_date date not null,
  description text not null,
  channel text,
  amount bigint not null,          -- negativo = cargo, positivo = abono
  balance bigint,
  category text,
  commitment_id uuid references public.hogar_commitments(id) on delete set null,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  unique (account_id, dedupe_key)
);
alter table public.hogar_payments
  add constraint hogar_payments_txn_fkey foreign key (transaction_id) references public.hogar_transactions(id) on delete set null;

create index on public.hogar_commitments (family_id);
create index on public.hogar_payments (family_id, period);
create index on public.hogar_contributions (family_id, period);
create index on public.hogar_documents (family_id);
create index on public.hogar_transactions (account_id, txn_date desc);
create index on public.hogar_transactions (family_id);
create index on public.hogar_imports (account_id);
create index on public.hogar_shares (family_id);

-- RLS
alter table public.hogar_shares enable row level security;
alter table public.hogar_accounts enable row level security;
alter table public.hogar_commitments enable row level security;
alter table public.hogar_payments enable row level security;
alter table public.hogar_contributions enable row level security;
alter table public.hogar_documents enable row level security;
alter table public.hogar_imports enable row level security;
alter table public.hogar_transactions enable row level security;

-- Tablas compartidas por la familia: leer = miembro; escribir = owner/member
do $$
declare t text;
begin
  foreach t in array array['hogar_shares','hogar_commitments','hogar_payments','hogar_contributions','hogar_documents'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (family_id in (select public.user_family_ids()))', t);
    execute format('create policy %1$s_write on public.%1$s for all to authenticated using (family_id in (select public.user_family_ids_rw())) with check (family_id in (select public.user_family_ids_rw()))', t);
  end loop;
end $$;

-- Cuentas: las comunes las ve la familia; las personales, solo su dueño
create or replace function public.visible_account_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select a.id from public.hogar_accounts a
   where a.family_id in (select public.user_family_ids())
     and (a.owner_user_id is null or a.owner_user_id = auth.uid());
$$;
revoke all on function public.visible_account_ids() from public, anon;
grant execute on function public.visible_account_ids() to authenticated;

create policy hogar_accounts_select on public.hogar_accounts for select to authenticated
  using (family_id in (select public.user_family_ids()) and (owner_user_id is null or owner_user_id = auth.uid()));
create policy hogar_accounts_write on public.hogar_accounts for all to authenticated
  using (family_id in (select public.user_family_ids_rw()) and (owner_user_id is null or owner_user_id = auth.uid()))
  with check (family_id in (select public.user_family_ids_rw()) and (owner_user_id is null or owner_user_id = auth.uid()));

create policy hogar_imports_all on public.hogar_imports for all to authenticated
  using (account_id in (select public.visible_account_ids()) and family_id in (select public.user_family_ids_rw()))
  with check (account_id in (select public.visible_account_ids()) and family_id in (select public.user_family_ids_rw()));
create policy hogar_transactions_select on public.hogar_transactions for select to authenticated
  using (account_id in (select public.visible_account_ids()));
create policy hogar_transactions_write on public.hogar_transactions for all to authenticated
  using (account_id in (select public.visible_account_ids()) and family_id in (select public.user_family_ids_rw()))
  with check (account_id in (select public.visible_account_ids()) and family_id in (select public.user_family_ids_rw()));
