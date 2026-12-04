-- ============================================================================
-- Jarvis — schema completo del database (Supabase / Postgres)
-- ============================================================================
-- Consolida le migrazioni 001–035 in un testo solo, senza ripetizioni.
-- Ogni istruzione è idempotente ("if not exists", "or replace"): si può
-- eseguire sia su un database nuovo sia su quello esistente, senza
-- perdere dati. Le migrazioni numerate restano nella cartella come
-- storia; da qui in avanti le nuove vanno aggiunte SIA come file numerato
-- SIA qui, in fondo alla sezione giusta.
--
-- Regola di sicurezza: ogni tabella ha Row Level Security attiva e
-- NESSUNA policy — solo la chiave di servizio (usata dal server) legge e
-- scrive; la chiave pubblica "anon", da sola, non apre niente.
-- ============================================================================

create extension if not exists vector;
create extension if not exists unaccent;

-- ----------------------------------------------------------------------------
-- Funzioni di utilità
-- ----------------------------------------------------------------------------

-- Minuscolo, senza accenti, senza spazi ai bordi: "Niccolò", "Niccolo" e
-- " niccolò " sono la stessa persona. IMMUTABLE perché usata in colonne
-- generate (unaccent da sola non lo è, ma con il dizionario fisso lo è in
-- pratica). La stessa piegatura la fa lib/store.js (foldName).
create or replace function fold_name(t text) returns text
language sql immutable strict as $$
  select lower(public.unaccent('public.unaccent', btrim(t)))
$$;

-- ----------------------------------------------------------------------------
-- Profilo (una riga per utente: impostazioni, dieta, lista della spesa…)
-- ----------------------------------------------------------------------------
create table if not exists profile (
  user_id text primary key,
  name text not null default '',
  role text not null default '',
  city text not null default '',
  focus text not null default '',
  habits jsonb not null default '[]',
  calorie_goal integer not null default 0
);
alter table profile add column if not exists watchlist jsonb not null default '[]';
alter table profile add column if not exists favorite_team jsonb;
alter table profile add column if not exists morning_briefing_enabled boolean not null default true;
alter table profile add column if not exists weight_reminder_enabled boolean;      -- null = acceso
alter table profile add column if not exists medicine_reminders_enabled boolean;   -- null = acceso
alter table profile add column if not exists meal_reminders_enabled boolean;       -- null = acceso
alter table profile add column if not exists weekly_summary_enabled boolean;       -- null = acceso
alter table profile add column if not exists vacation_mode boolean not null default false;
alter table profile add column if not exists vacation_until date;
alter table profile add column if not exists phone text;
alter table profile add column if not exists email text;
alter table profile add column if not exists gym_schedule jsonb default '{}'::jsonb;
alter table profile add column if not exists diet_plan jsonb;
alter table profile add column if not exists shopping_list jsonb default '[]'::jsonb;
alter table profile add column if not exists pantry_stock jsonb default '{}'::jsonb; -- non più usata dal codice
alter table profile add column if not exists last_telegram_update_id bigint;
alter table profile add column if not exists google_refresh_token text;
alter table profile add column if not exists google_connected_email text;
alter table profile add column if not exists ticket_alerts_enabled boolean not null default false;
alter table profile add column if not exists ticket_alerts_query text;
alter table profile add column if not exists ticket_alerts_last_checked_at timestamptz;
alter table profile add column if not exists ticket_watchlist jsonb not null default '[]'::jsonb;
alter table profile add column if not exists ticket_watchlist_state jsonb not null default '{}'::jsonb;
alter table profile enable row level security;

-- ----------------------------------------------------------------------------
-- Task e persone
-- ----------------------------------------------------------------------------
create table if not exists tasks (
  id uuid primary key,
  user_id text not null,
  title text not null,
  note text,
  fascia text not null,
  temperatura text not null default 'tiepido',
  persona text,
  tags jsonb not null default '[]',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table tasks add column if not exists periodo text;
alter table tasks add column if not exists progetto text;
alter table tasks add column if not exists recurrence text;
create index if not exists tasks_user_idx on tasks (user_id);
alter table tasks enable row level security;

create table if not exists people (
  id uuid primary key,
  user_id text not null,
  name text not null,
  organization text,
  type text,
  metadata jsonb not null default '{}'
);
alter table people add column if not exists birthday date;
alter table people add column if not exists phone text;
create index if not exists people_user_idx on people (user_id);
alter table people enable row level security;

-- ----------------------------------------------------------------------------
-- Catture, memoria, registro
-- ----------------------------------------------------------------------------
create table if not exists captures (
  id uuid primary key,
  user_id text not null,
  text text not null,
  destination text not null,
  urgency text,
  via text,
  created_at timestamptz not null default now()
);
create index if not exists captures_user_idx on captures (user_id);
alter table captures enable row level security;

create table if not exists memory (
  id uuid primary key,
  user_id text not null,
  text text not null,
  source text,
  embedding vector(1536),   -- previsto per la ricerca per somiglianza; oggi il codice non lo usa
  created_at timestamptz not null default now()
);
create index if not exists memory_user_idx on memory (user_id);
create index if not exists memory_embedding_idx on memory using hnsw (embedding vector_cosine_ops);
alter table memory enable row level security;

create or replace function match_memoria(query_embedding vector(1536), match_count int, match_user_id text)
returns table (id uuid, text text, source text, created_at timestamptz, similarity float)
language sql stable
as $$
  select id, text, source, created_at, 1 - (embedding <=> query_embedding) as similarity
  from memory
  where user_id = match_user_id and embedding is not null
  order by embedding <=> query_embedding
  limit match_count;
$$;

create table if not exists registry (
  id uuid primary key,
  user_id text not null,
  type text not null,
  detail text,
  at timestamptz not null default now()
);
create index if not exists registry_user_idx on registry (user_id);
alter table registry enable row level security;

-- ----------------------------------------------------------------------------
-- Log giornaliero (abitudini, pasti, salute, farmaci: una riga per giorno)
-- ----------------------------------------------------------------------------
create table if not exists daily_logs (
  date date not null,
  user_id text not null,
  habits jsonb not null default '{}',
  meals jsonb not null default '[]',
  health jsonb not null default '{}',
  primary key (date, user_id)
);
alter table daily_logs add column if not exists medicines jsonb not null default '{}'::jsonb;
alter table daily_logs enable row level security;

-- ----------------------------------------------------------------------------
-- Obiettivi
-- ----------------------------------------------------------------------------
create table if not exists goals (
  id uuid primary key,
  user_id text not null,
  section text not null check (section in ('week', 'month')),
  text text not null,
  done boolean not null default false,
  progress text
);
alter table goals add column if not exists target_amount numeric;
alter table goals add column if not exists start_net_worth numeric;
alter table goals add column if not exists progress_history jsonb not null default '[]';
create index if not exists goals_user_idx on goals (user_id);
alter table goals enable row level security;

-- ----------------------------------------------------------------------------
-- Finanze: spese, istantanee del patrimonio, debiti/crediti
-- ----------------------------------------------------------------------------
create table if not exists expenses (
  id uuid primary key,
  user_id text not null,
  description text not null,
  amount numeric,
  created_at timestamptz not null default now(),
  source text
);
alter table expenses add column if not exists warranty_until date;
alter table expenses add column if not exists payment_method text;
alter table expenses add column if not exists affects_net_worth boolean default true;
create index if not exists expenses_user_idx on expenses (user_id);
alter table expenses enable row level security;

create table if not exists finance_snapshots (
  id uuid primary key,
  user_id text not null,
  net_worth numeric not null,
  currency text not null default 'EUR',
  reference_date text,
  categories jsonb not null default '[]',
  note text default '',
  source text,
  extracted_at timestamptz not null default now()
);
create index if not exists finance_snapshots_user_idx on finance_snapshots (user_id);
alter table finance_snapshots enable row level security;

create table if not exists debts (
  id uuid primary key,
  user_id text not null,
  persona text not null,
  saldo numeric not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists debts_user_idx on debts (user_id);
alter table debts enable row level security;

create table if not exists debt_movements (
  id uuid primary key,
  user_id text not null,
  persona text not null,
  delta numeric not null,
  saldo_dopo numeric not null,
  testo text,
  via text,
  created_at timestamptz not null default now()
);
create index if not exists debt_movements_user_idx on debt_movements (user_id);
create index if not exists debt_movements_persona_idx on debt_movements (user_id, persona);
alter table debt_movements enable row level security;

-- Prima di creare la chiave unica: due conti che con la piegatura
-- coincidono si fondono nel primo (saldo sommato). Senza duplicati non fa
-- niente.
with dup as (
  select user_id, fold_name(persona) as k, min(id::text)::uuid as keep_id, sum(saldo) as total
  from debts
  group by user_id, fold_name(persona)
  having count(*) > 1
)
update debts d set saldo = dup.total, updated_at = now()
from dup where d.id = dup.keep_id;

delete from debts d
using (
  select id, user_id, fold_name(persona) as k, min(id::text) over (partition by user_id, fold_name(persona)) as keep
  from debts
) x
where d.id = x.id and x.id::text <> x.keep;

-- Chiave di persona senza accenti/maiuscole (fold_name), unica per utente:
-- l'incremento atomico qui sotto si appoggia a questa unicità.
alter table debts add column if not exists persona_key text generated always as (fold_name(persona)) stored;
create unique index if not exists debts_user_persona_key on debts (user_id, persona_key);
alter table debt_movements add column if not exists persona_key text generated always as (fold_name(persona)) stored;
create index if not exists debt_movements_user_key on debt_movements (user_id, persona_key);

-- Incremento del saldo e registrazione del movimento in un colpo solo,
-- che si serializza da sé anche sotto richieste concorrenti — il giro
-- "leggi, somma in JavaScript, riscrivi" ha azzerato un conto una volta.
create or replace function increment_debt_balance(
  p_user_id text,
  p_persona text,
  p_delta numeric,
  p_now timestamptz,
  p_movement_id uuid,
  p_testo text,
  p_via text
) returns table(debt_id uuid, saldo_dopo numeric) as $$
declare
  v_debt_id uuid;
  v_saldo numeric;
begin
  insert into debts (id, user_id, persona, saldo, updated_at)
  values (gen_random_uuid(), p_user_id, p_persona, p_delta, p_now)
  on conflict (user_id, persona_key)
  do update set saldo = debts.saldo + excluded.saldo, updated_at = excluded.updated_at
  returning id, saldo into v_debt_id, v_saldo;

  insert into debt_movements (id, user_id, persona, delta, saldo_dopo, testo, via, created_at)
  values (p_movement_id, p_user_id, p_persona, p_delta, v_saldo, p_testo, p_via, p_now);

  return query select v_debt_id, v_saldo;
end;
$$ language plpgsql;

-- ----------------------------------------------------------------------------
-- Appuntamenti (con i biglietti allegati) e bozze di e-mail
-- ----------------------------------------------------------------------------
create table if not exists appointments (
  id uuid primary key,
  user_id text not null,
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  source text,
  created_at timestamptz not null default now()
);
alter table appointments add column if not exists documents jsonb not null default '[]';
alter table appointments add column if not exists apple_event_url text;
-- Quanti allegati, calcolato dal database: il calendario lo legge ogni
-- 90 secondi e non deve scaricare le foto per contarle.
alter table appointments add column if not exists documents_count int
  generated always as (jsonb_array_length(documents)) stored;
create index if not exists appointments_user_idx on appointments (user_id);
create index if not exists appointments_start_idx on appointments (user_id, start_at);
alter table appointments enable row level security;

create table if not exists email_drafts (
  id uuid primary key,
  user_id text not null,
  to_address text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists email_drafts_user_idx on email_drafts (user_id);
alter table email_drafts enable row level security;

-- ----------------------------------------------------------------------------
-- Collegamento con un'altra istanza (Jarvis ↔ Profilo2)
-- ----------------------------------------------------------------------------
create table if not exists linked_instances (
  id uuid primary key,
  user_id text not null,
  peer_name text,
  peer_url text,
  incoming_secret text,
  outgoing_secret text,
  status text not null default 'invito-generato', -- invito-generato | collegato
  created_at timestamptz not null default now()
);
create index if not exists linked_instances_user_idx on linked_instances (user_id);
create index if not exists linked_instances_secret_idx on linked_instances (user_id, incoming_secret);
alter table linked_instances enable row level security;
drop table if exists linked_instance; -- prima versione, non più usata

-- ----------------------------------------------------------------------------
-- Ristoranti e prenotazione automatica (Restoo)
-- ----------------------------------------------------------------------------
create table if not exists restaurants (
  id uuid primary key,
  user_id text not null,
  name text not null,
  restoo_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists restaurants_user_idx on restaurants (user_id);
alter table restaurants enable row level security;

create table if not exists pending_bookings (
  id uuid primary key,
  user_id text not null,
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  party_size integer not null,
  date_time timestamptz not null,
  status text not null default 'in-attesa', -- in-attesa | confermato | annullato | scaduto | fallito
  telegram_chat_id text,
  telegram_message_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists pending_bookings_user_idx on pending_bookings (user_id);
alter table pending_bookings enable row level security;

-- ----------------------------------------------------------------------------
-- Biglietti trovati in Gmail
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- Telegram: catture multiple in attesa di conferma
-- ----------------------------------------------------------------------------
create table if not exists pending_captures (
  id uuid primary key,
  user_id text not null,
  original text not null,
  fragments jsonb not null,
  telegram_chat_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists pending_captures_user_idx on pending_captures (user_id);
alter table pending_captures enable row level security;

-- ----------------------------------------------------------------------------
-- Login: tentativi falliti (freno a chi prova password a raffica)
-- ----------------------------------------------------------------------------
create table if not exists login_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_user_at on login_attempts (user_id, at desc);
alter table login_attempts enable row level security;

-- ----------------------------------------------------------------------------
-- Incarichi: affida qualcosa a Jarvis (migration 036)
-- ----------------------------------------------------------------------------
create table if not exists assignments (
  id uuid primary key,
  user_id text not null,
  kind text not null check (kind in ('watch', 'research', 'action')),
  title text not null,
  params jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'waiting_approval', 'done', 'dismissed', 'failed')),
  result text,
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  completed_at timestamptz
);
create index if not exists assignments_user_status_idx on assignments (user_id, status);
alter table assignments enable row level security;

-- Budget per categoria di spesa (migration 037)
alter table profile add column if not exists expense_budgets jsonb not null default '{}'::jsonb;

-- Ricette preferite salvate (migration 038)
alter table profile add column if not exists saved_recipes jsonb not null default '[]'::jsonb;

-- Un modo di dire tuo che Jarvis riprende ogni tanto nel saluto (migration 039)
alter table profile add column if not exists catchphrase text;
