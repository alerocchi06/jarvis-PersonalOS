-- Reimpostazione della password via un codice mandato su Telegram (vedi
-- lib/auth.js, app/api/auth/forgot-password e reset-password) — mai
-- lette con select("*") su profile, sempre con una select scoped a
-- queste sole colonne (lib/store.js), così l'hash non finisce mai
-- nell'oggetto che readProfile() restituisce al client.

alter table profile add column if not exists dashboard_password_hash text;
alter table profile add column if not exists password_reset_code_hash text;
alter table profile add column if not exists password_reset_expires_at timestamptz;
alter table profile add column if not exists password_reset_attempts integer not null default 0;
alter table profile add column if not exists password_reset_requested_at timestamptz;
