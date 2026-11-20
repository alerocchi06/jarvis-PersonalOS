-- Tentativi di accesso atomici (item trovato in audit di sicurezza).
--
-- Prima: "leggi quanti tentativi, poi decidi, poi scrivi +1" erano tre
-- passi separati. Con molte richieste in parallelo tutte leggevano
-- "0 tentativi" prima che qualcuna scrivesse, e il tetto non scattava:
-- il codice di reset a 6 cifre (un milione di combinazioni) si poteva
-- indovinare. Qui il controllo e l'incremento sono UNA sola istruzione,
-- che il database serializza da sé anche sotto richieste concorrenti.
--
-- Da eseguire a mano nell'SQL Editor di Supabase. Il codice funziona
-- anche PRIMA di questa migrazione (ripiega sul vecchio comportamento e
-- lo scrive nei log): si può eseguire prima o dopo il deploy.

-- 1) Reset password: consuma un tentativo SOLO se il codice esiste, non è
--    scaduto e il tetto non è già raggiunto; restituisce l'hash del codice
--    da confrontare, oppure null se non c'è (più) un tentativo disponibile.
create or replace function consume_password_reset_attempt(
  p_user_id text,
  p_max integer
) returns text as $$
  update profile
  set password_reset_attempts = password_reset_attempts + 1
  where user_id = p_user_id
    and password_reset_code_hash is not null
    and password_reset_expires_at > now()
    and password_reset_attempts < p_max
  returning password_reset_code_hash;
$$ language sql;

-- 2) Inviti di collegamento: quando sono stati creati, per farli scadere.
alter table linked_instances add column if not exists created_at timestamptz not null default now();
