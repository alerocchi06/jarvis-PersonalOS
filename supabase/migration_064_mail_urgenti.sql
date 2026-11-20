-- Le mail urgenti, subito (13 nov 2026). Da lanciare UNA volta nell'editor SQL del Supabase di JARVIS, DOPO la migrazione 063 (notifiche) e dopo
-- la sveglia delle ricerche (supabase/cron_ricerche.sql: pg_cron, pg_net e il segreto "jarvis_cron_secret" nel Vault ci sono già).
-- 1) la colonna con l'id della mail, per non avvisare due volte della stessa;
-- 2) la sveglia: ogni 15 minuti, dalle 06 alle 23 circa (ora italiana), chiama /api/cron/mail-urgenti. Se non c'è posta nuova non costa niente.
alter table notifiche add column if not exists rif text;
create index if not exists notifiche_user_tipo_created_idx on notifiche (user_id, tipo, created_at desc);

select cron.schedule(
  'jarvis-mail-urgenti',
  '*/15 5-21 * * *',
  $$
  select net.http_post(
    url := 'https://IL-TUO-JARVIS.vercel.app/api/cron/mail-urgenti',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Per fermarla:  select cron.unschedule('jarvis-mail-urgenti');
-- Per vedere se gira:  select * from cron.job_run_details order by start_time desc limit 10;
