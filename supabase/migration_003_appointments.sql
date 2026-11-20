-- Jarvis — appuntamenti aggiunti tramite cattura (dashboard o Telegram).
-- Restano separati dai calendari iCal in sola lettura (CALENDAR_ICAL_URLS):
-- la scheda Calendario li unisce in visualizzazione, ma questa tabella è
-- l'unica scrivibile. Tabella di sola aggiunta, come captures/memory: non
-- si modifica né si cancella una riga già scritta (per ora).

create table if not exists appointments (
  id uuid primary key,
  user_id text not null,
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  source text,
  created_at timestamptz not null default now()
);
create index if not exists appointments_user_idx on appointments (user_id);
create index if not exists appointments_start_idx on appointments (user_id, start_at);

alter table appointments enable row level security;
