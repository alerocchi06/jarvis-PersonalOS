-- Prenotazione automatica di un ristorante, ma solo dopo un sì esplicito
-- dell'utente su Telegram — mai prima. Serve un numero di telefono da
-- mettere nel modulo (non c'era ancora da nessuna parte), un elenco di
-- ristoranti registrati a mano (solo per quelli Jarvis prova a prenotare
-- da sola — per tutti gli altri restano i link già esistenti), e una
-- prenotazione "in sospeso" tra il momento in cui Jarvis chiede conferma
-- e il momento in cui la esegue davvero.

alter table profile add column if not exists phone text;
alter table profile add column if not exists email text;

create table if not exists restaurants (
  id uuid primary key,
  user_id text not null,
  name text not null,
  restoo_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists restaurants_user_idx on restaurants (user_id);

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
