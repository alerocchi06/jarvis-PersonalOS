-- Obiettivo di peso (nov 2026): { target, startWeight, startDate, targetDate? } — il peso che vuoi raggiungere, da dove
-- parti e, se vuoi, entro quando. Serve alla scheda "Obiettivo di peso" in Corpo (la linea del percorso e la proposta
-- settimanale sulle calorie). Vuoto (null) finché non imposti niente: chi non la usa non vede cambiare nulla.
-- Da eseguire a mano nell'SQL Editor di Supabase.
alter table profile add column if not exists weight_goal jsonb;
