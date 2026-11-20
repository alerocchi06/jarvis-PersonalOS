-- Jarvis — bozze di email in attesa di conferma.
-- Una cattura ("manda una mail a...") scrive qui, non manda niente da
-- sola: la bozza resta finché non arriva un sì esplicito (dal pulsante in
-- dashboard o dal pulsante "Manda" su Telegram). Tabella corta e
-- volatile — le righe si cancellano subito dopo l'invio o lo scarto, non
-- è un registro storico come captures/memory.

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
