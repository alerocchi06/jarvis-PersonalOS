-- Il "colpetto" ogni minuto che fa andare avanti le ricerche approfondite anche a pagina chiusa (nov 2026).
-- Il piano gratuito di Vercel non permette lavori programmati più frequenti di uno al giorno, quindi ci pensa il database di
-- Supabase, che ha una sveglia incorporata e gratuita (pg_cron) e sa chiamare un indirizzo web (pg_net).
-- Va lanciato UNA volta, nell'editor SQL del Supabase di JARVIS (non di Profilo2 o Profilo3). Prima:
--   1) Supabase → Database → Extensions: attiva "pg_cron" e "pg_net".
--   2) Inventa un segreto lungo (nel Terminale: openssl rand -hex 32). Mettilo su Vercel come variabile RICERCHE_CRON_SECRET (Jarvis,
--      Production) e qui sotto al posto di TUO_CRON_SECRET: DEVE essere lo stesso valore. Su Vercel il CRON_SECRET di sempre è
--      nascosto (non si può leggere), ed è meglio così: questo segreto vale solo per la sveglia delle ricerche.
-- Cosa fa: ogni minuto chiama /api/cron/ricerche. Se non c'è nessuna ricerca in corso risponde subito e non costa niente; se ce n'è
-- una, fa un passo (una ricerca web, pochi centesimi) e va avanti finché non ha finito. Non avvia mai ricerche nuove da sola.

select vault.create_secret('TUO_CRON_SECRET', 'jarvis_cron_secret', 'Segreto per le rotte /api/cron di Jarvis');

select cron.schedule(
  'jarvis-ricerche',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://IL-TUO-JARVIS.vercel.app/api/cron/ricerche',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Per fermarla quando vuoi:   select cron.unschedule('jarvis-ricerche');
-- Per vedere se gira:         select * from cron.job_run_details order by start_time desc limit 10;
