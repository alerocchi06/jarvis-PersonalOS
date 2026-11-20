-- Tentativi di accesso falliti, per frenare chi prova password a raffica
-- sulla pagina di login (un'app con una sola password, esposta su
-- internet). Il cancello (app/api/auth/login) conta i fallimenti degli
-- ultimi 15 minuti: oltre la soglia risponde 429 senza nemmeno
-- confrontare la password. Serverless: la memoria di processo non
-- basta (ogni richiesta può girare su un'istanza diversa), serve una
-- tabella. Le righe vecchie si puliscono da sole a ogni fallimento.
create table if not exists login_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_user_at on login_attempts (user_id, at desc);
alter table login_attempts enable row level security;
