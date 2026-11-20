-- Una nota vocale lunga mandata al bot Telegram ("richiamare Marco per il
-- progetto e anche comprare il latte, e sabato ho la palestra") può
-- contenere più cose. L'app le divide e chiede conferma prima di
-- registrarle separate (Parte 6); il bot faceva una cattura sola.
-- Qui i frammenti aspettano il sì dai pulsanti, come le prenotazioni in
-- pending_bookings: ogni riga vive pochi minuti, poi scade.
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
