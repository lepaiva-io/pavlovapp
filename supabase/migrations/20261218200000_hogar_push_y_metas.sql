-- TYBO fase 2: notificaciones push y metas de ahorro

-- 1) Suscripciones push: una por celular/navegador. Cada persona maneja solo las suyas.
create table if not exists public.hogar_push_subs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists hogar_push_subs_family_idx on public.hogar_push_subs (family_id);
alter table public.hogar_push_subs enable row level security;
create policy hogar_push_subs_own on public.hogar_push_subs for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and family_id in (select public.user_family_ids()));

-- 2) Metas de ahorro (vacaciones, fondo de emergencia…) y sus movimientos
create table if not exists public.hogar_goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  target bigint not null check (target > 0),
  due_on date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.hogar_goal_moves (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  goal_id uuid not null references public.hogar_goals(id) on delete cascade,
  amount bigint not null check (amount <> 0),     -- positivo = se ahorró; negativo = se sacó
  moved_on date not null default current_date,
  note text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hogar_goals_family_idx on public.hogar_goals (family_id);
create index if not exists hogar_goal_moves_goal_idx on public.hogar_goal_moves (goal_id);
alter table public.hogar_goals enable row level security;
alter table public.hogar_goal_moves enable row level security;
do $$
declare t text;
begin
  foreach t in array array['hogar_goals','hogar_goal_moves'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (family_id in (select public.user_family_ids()))', t);
    execute format('create policy %1$s_write on public.%1$s for all to authenticated using (family_id in (select public.user_family_ids_rw())) with check (family_id in (select public.user_family_ids_rw()))', t);
  end loop;
end $$;

-- 3) Tareas programadas: la función hogar-digest se llama cada día a las 9:00 de Chile
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 4) Secretos en Vault (los valores se cargan aparte con vault.create_secret, nunca en el repo):
--    tybo_vapid_private (clave privada VAPID) y tybo_cron_secret (llamada diaria).
--    Solo la función hogar-digest (service_role) puede leerlos.
create or replace function public.tybo_secret(secret_name text) returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = secret_name and name like 'tybo\_%';
$$;
revoke all on function public.tybo_secret(text) from public, anon, authenticated;
grant execute on function public.tybo_secret(text) to service_role;

-- 5) Llamada diaria a las 12:00 UTC (9:00 en Chile en horario de verano; 8:00 en invierno)
select cron.schedule('tybo-digest-diario', '0 12 * * *', $$
  select net.http_post(
    url := 'https://uzeetjebuqucjkndwkzb.supabase.co/functions/v1/hogar-digest',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.tybo_secret('tybo_cron_secret')),
    body := '{}'::jsonb)
$$);
