-- Registro delle chiamate al modello che costano di più (quelle con
-- ricerca web: "tieni d'occhio", "cercami") — item 127 della lista delle
-- 300 idee, nato dalla sera in cui i test hanno esaurito il credito
-- Anthropic senza che si potesse vedere in anticipo quanto stava
-- consumando ogni singola chiamata.
create table if not exists api_call_log (
  id uuid primary key,
  user_id text not null,
  kind text not null, -- "tieni-docchio" | "cercami" | altro in futuro
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  web_searches integer not null default 0,
  estimated_cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists api_call_log_user_idx on api_call_log (user_id, created_at desc);

alter table api_call_log enable row level security;
