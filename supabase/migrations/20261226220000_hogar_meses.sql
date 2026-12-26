-- Cuentas que no se pagan todos los meses (contribuciones y derecho de aseo: abril, junio, septiembre y noviembre).
-- Se guardan los meses y no "cada 3 meses" porque esas cuotas no están a la misma distancia entre sí.
alter table public.hogar_commitments
  add column if not exists months smallint[] -- null = todos los meses
  check (months is null or (cardinality(months) > 0 and months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]));
