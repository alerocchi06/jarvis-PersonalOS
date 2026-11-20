-- Profilo3 dentro il progetto unico (nov 2026, fase E punto 42): le migrazioni che il database di Profilo3 non ha ancora e che il codice si aspetta.
-- Confrontate per contenuto, non per numero. Additivo e ripetibile (if not exists): si può lanciare più volte, non tocca i dati.
-- Si lancia UNA volta nell'editor SQL del Supabase di PROFILO3, prima di pubblicare Profilo3 dal progetto unico.
-- Le colonne 'kind' (entrate) e 'libero_alerts_enabled' ci sono già: sono di Profilo3.


-- ---- profilo: colonne che mancano ----
alter table profile add column if not exists weight_reminder_enabled boolean;
alter table profile add column if not exists google_refresh_token text;
alter table profile add column if not exists google_connected_email text;
alter table profile add column if not exists ticket_alerts_enabled boolean not null default false;
alter table profile add column if not exists ticket_alerts_query text;
alter table profile add column if not exists ticket_alerts_last_checked_at timestamptz;
alter table profile add column if not exists ticket_watchlist jsonb not null default '[]'::jsonb;
alter table profile add column if not exists ticket_watchlist_state jsonb not null default '{}'::jsonb;
alter table profile add column if not exists university jsonb;
alter table profile add column if not exists favorite_f1_team jsonb;
alter table profile add column if not exists weight_goal jsonb;
alter table profile add column if not exists expense_rules jsonb not null default '[]'::jsonb;
alter table profile add column if not exists automation_rules jsonb not null default '[]'::jsonb;

-- ---- biglietti (solo Jarvis, ma il codice la nomina) ----
create table if not exists ticket_deliveries (
  id uuid primary key,
  user_id text not null,
  event_name text not null,
  event_date date not null,
  appointment_id uuid,
  document jsonb,
  email_snippet text,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ticket_deliveries_user_date_idx on ticket_deliveries (user_id, event_date);
alter table ticket_deliveries enable row level security;

-- ---- consumo della memoria (Honcho) ----
create table if not exists voice_usage (
  month text primary key,
  characters integer not null default 0
);
create table if not exists honcho_usage (
  id text primary key,
  total_usd numeric not null default 0
);
insert into honcho_usage (id, total_usd) values ('total', 0) on conflict (id) do nothing;
alter table voice_usage enable row level security;
alter table honcho_usage enable row level security;

-- ---- banca (solo Jarvis) ----
create table if not exists bank_connections (
  id text primary key,
  user_id text not null,
  session_id text not null,
  aspsp_name text not null,
  aspsp_country text not null,
  accounts jsonb not null default '[]',
  valid_until timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bank_connections_user_idx on bank_connections (user_id);
alter table bank_connections enable row level security;
create table if not exists bank_transactions (
  id text primary key,
  user_id text not null,
  connection_id text,
  account_uid text,
  booking_date date,
  amount numeric not null,
  currency text,
  direction text,
  counterparty text,
  description text,
  expense_id text,
  created_at timestamptz not null default now()
);
create index if not exists bank_transactions_user_idx on bank_transactions (user_id, booking_date desc);
alter table bank_transactions enable row level security;

-- ---- agenti e comandi al Mac ----
create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  agent text not null,
  question text not null default '',
  tools text[] not null default '{}',
  provider text not null default 'claude',
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric not null default 0,
  duration_ms integer not null default 0,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists agent_runs_user_idx on agent_runs (user_id, created_at desc);
alter table agent_runs enable row level security;
create table if not exists mac_commands (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  comando text not null,
  argomento text not null default '',
  stato text not null default 'attesa',
  esito text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists mac_commands_user_idx on mac_commands (user_id, stato, created_at);
alter table mac_commands enable row level security;

-- ---- ricerca per significato (serve l'estensione vector) ----
create extension if not exists vector;
create table if not exists ricerca_indice (
  ref text primary key,
  user_id text not null,
  kind text not null,
  hash text not null,
  vec vector(256) not null,
  aggiornato timestamptz not null default now()
);
create index if not exists ricerca_indice_user on ricerca_indice (user_id);
create or replace function cerca_indice(qvec vector(256), k int, uid text)
returns table (ref text, kind text, similarity float)
language sql stable as $$
  select r.ref, r.kind, 1 - (r.vec <=> qvec) as similarity
  from ricerca_indice r
  where r.user_id = uid
  order by r.vec <=> qvec
  limit k;
$$;
alter table ricerca_indice enable row level security;

-- ---- sicurezza: attiva la protezione di riga solo sulle tabelle che esistono ----
do $$
begin
  if to_regclass('public.restaurants') is not null then execute 'alter table restaurants enable row level security'; end if;
  if to_regclass('public.pending_bookings') is not null then execute 'alter table pending_bookings enable row level security'; end if;
end $$;

-- ---- accesso: tentativi di recupero password in un colpo solo, e data di creazione dei collegamenti ----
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
alter table linked_instances add column if not exists created_at timestamptz not null default now();

-- ---- ristoranti: telefono (il link Restoo diventa facoltativo) ----
alter table restaurants add column if not exists phone text;
alter table restaurants alter column restoo_url drop not null;
