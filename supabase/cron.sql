-- RUNiA · sincronización automática con Garmin cada 20 minutos.
-- Se ejecuta UNA vez, cuando la app ya esté publicada en Vercel.
-- Antes de darle a Run, cambia las dos cosas marcadas con ← :
--   1. la dirección de tu app
--   2. tu CRON_SECRET (el mismo que pusiste en Vercel)

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('runia-sync') where exists (
  select 1 from cron.job where jobname = 'runia-sync'
);

select cron.schedule(
  'runia-sync',
  '*/20 * * * *',
  $$
  select net.http_post(
    url := 'https://TU-APP.vercel.app/api/cron/sync',              -- ← 1
    headers := jsonb_build_object(
      'Authorization', 'Bearer TU_CRON_SECRET',                     -- ← 2
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);
