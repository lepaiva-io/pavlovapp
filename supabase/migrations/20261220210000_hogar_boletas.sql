-- Foto de la boleta al anotar un gasto: columna con la ruta y bucket privado por familia.
-- Ruta del archivo: <family_id>/<uuid>.jpg
alter table public.hogar_budget_spends add column if not exists receipt_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boletas', 'boletas', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "boletas: ver la familia" on storage.objects for select to authenticated
  using (bucket_id = 'boletas' and (storage.foldername(name))[1] in (select f::text from public.user_family_ids() f));
create policy "boletas: subir la familia" on storage.objects for insert to authenticated
  with check (bucket_id = 'boletas' and (storage.foldername(name))[1] in (select f::text from public.user_family_ids_rw() f));
create policy "boletas: borrar la familia" on storage.objects for delete to authenticated
  using (bucket_id = 'boletas' and (storage.foldername(name))[1] in (select f::text from public.user_family_ids_rw() f));
