-- Controllo voli e apertura check-in ogni 15 minuti (dic 2026).
-- Stesso meccanismo di cron_ricerche.sql e cron_offerte.sql: il database chiama /api/cron/voli.
-- Se non ci sono voli in programma risponde subito e non fa chiamate esterne.
-- Va lanciato UNA volta nell'editor SQL del Supabase di JARVIS.
-- Il segreto 'jarvis_cron_secret' esiste già se hai lanciato cron_ricerche.sql o cron_offerte.sql.
select cron.schedule(
  'jarvis-voli',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://IL-TUO-JARVIS.vercel.app/api/cron/voli',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
-- Per fermarla:  select cron.unschedule('jarvis-voli');
-- Per controllare gli ultimi giri: select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'jarvis-voli') order by start_time desc limit 10;
