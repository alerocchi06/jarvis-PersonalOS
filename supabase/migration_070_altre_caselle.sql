-- Più caselle di posta insieme (dic 2026): le caselle Google oltre alla principale (es. quella del Università).
-- Un elenco [{ email, refreshToken, aggiunta }] sul profilo; la casella principale resta in google_refresh_token.
-- Da lanciare a mano nel SQL Editor di Supabase (solo Jarvis: Profilo2 e Profilo3 non la usano, il codice regge anche senza).
alter table profile add column if not exists altre_caselle jsonb not null default '[]'::jsonb;
