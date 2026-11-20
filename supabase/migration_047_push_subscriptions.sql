-- Notifiche push del browser (Web Push), al posto degli avvisi che
-- prima Jarvis mandava su Telegram — una riga per dispositivo iscritto
-- (telefono, computer): un avviso arriva a tutti quelli attivi insieme,
-- non solo all'ultimo.
create table if not exists push_subscriptions (
  id uuid primary key,
  user_id text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists push_subscriptions_endpoint_idx on push_subscriptions (endpoint);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;
