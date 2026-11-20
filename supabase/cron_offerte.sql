-- Il controllo delle offerte che aspetti, ogni 15 minuti (nov 2026). Stesso meccanismo di cron_ricerche.sql: il database chiama
-- /api/cron/offerte. Se non hai nessuna richiesta aperta risponde subito e non scarica niente. Va lanciato UNA volta nell'editor SQL
-- del Supabase di JARVIS. Il segreto 'jarvis_cron_secret' c'è già se hai lanciato cron_ricerche.sql: altrimenti vedi quel file.
select cron.schedule(
  'jarvis-offerte',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://IL-TUO-JARVIS.vercel.app/api/cron/offerte',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
-- Per fermarla:  select cron.unschedule('jarvis-offerte');
