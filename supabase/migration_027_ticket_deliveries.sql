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

alter table profile add column if not exists ticket_watchlist jsonb not null default '[]'::jsonb;
alter table profile add column if not exists ticket_watchlist_state jsonb not null default '{}'::jsonb;
