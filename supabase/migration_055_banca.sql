-- Collegamento al conto (la tua banca) via Enable Banking: la connessione attiva e
-- l'elenco dei movimenti già importati (serve a non importarli due volte).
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
