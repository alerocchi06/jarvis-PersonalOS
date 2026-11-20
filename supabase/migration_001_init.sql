-- Jarvis — migrazione iniziale (Percorso Completo)
-- Richiede l'estensione "vector" già attiva.

create table if not exists profile (
  user_id text primary key,
  name text not null default '',
  role text not null default '',
  city text not null default '',
  focus text not null default '',
  habits jsonb not null default '[]',
  calorie_goal integer not null default 0
);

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
create index if not exists tasks_user_idx on tasks (user_id);

create table if not exists people (
  id uuid primary key,
  user_id text not null,
  name text not null,
  organization text,
  type text,
  metadata jsonb not null default '{}'
);
create index if not exists people_user_idx on people (user_id);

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

create table if not exists memory (
  id uuid primary key,
  user_id text not null,
  text text not null,
  source text,
  embedding vector(1536),
  created_at timestamptz not null default now()
);
create index if not exists memory_user_idx on memory (user_id);

create table if not exists registry (
  id uuid primary key,
  user_id text not null,
  type text not null,
  detail text,
  at timestamptz not null default now()
);
create index if not exists registry_user_idx on registry (user_id);

create table if not exists daily_logs (
  date date not null,
  user_id text not null,
  habits jsonb not null default '{}',
  meals jsonb not null default '[]',
  health jsonb not null default '{}',
  primary key (date, user_id)
);

-- Obiettivi come tabella vera: sul database non serve il trucco della data
-- sentinella che il Percorso Locale usa per evitare di aggiungere struttura
-- a un file JSON. Qui la struttura non costa nulla.
create table if not exists goals (
  id uuid primary key,
  user_id text not null,
  section text not null check (section in ('week', 'month')),
  text text not null,
  done boolean not null default false,
  progress text
);
create index if not exists goals_user_idx on goals (user_id);

-- Aggiunto rispetto allo schema base della guida: le schede Debiti/Crediti,
-- Spese e Finanze-a-mano costruite durante il Percorso Locale.
create table if not exists debts (
  id uuid primary key,
  user_id text not null,
  persona text not null,
  saldo numeric not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists debts_user_idx on debts (user_id);

create table if not exists expenses (
  id uuid primary key,
  user_id text not null,
  description text not null,
  amount numeric,
  created_at timestamptz not null default now(),
  source text
);
create index if not exists expenses_user_idx on expenses (user_id);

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

-- Ricerca per somiglianza (Parte 6, memoria) — l'operatore di distanza non
-- si esprime con le query normali del client, per questo serve una funzione.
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

create index if not exists memory_embedding_idx on memory using hnsw (embedding vector_cosine_ops);

-- Protezione a livello di riga, in negazione totale: nessuna policy creata
-- significa che solo la chiave di servizio (che scavalca RLS) può leggere
-- o scrivere. La chiave pubblica, da sola, non apre niente.
alter table profile enable row level security;
alter table tasks enable row level security;
alter table people enable row level security;
alter table captures enable row level security;
alter table memory enable row level security;
alter table registry enable row level security;
alter table daily_logs enable row level security;
alter table goals enable row level security;
alter table debts enable row level security;
alter table expenses enable row level security;
alter table finance_snapshots enable row level security;
