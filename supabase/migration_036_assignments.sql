-- Incarichi: una tabella sola per "affida qualcosa a Jarvis, lui la segue
-- e ti dice solo quando c'è qualcosa di vero" — invece di sistemi
-- separati per ogni tipo di richiesta. Tre tipi (kind):
--   watch    — un controllo periodico (i "tieni d'occhio" di Impostazioni
--              restano per ora sulla loro colonna profile.ticket_watchlist,
--              più vecchia; unificarli qui è un lavoro a parte, non urgente
--              perché funzionano già)
--   research — una ricerca web una tantum, risultato scritto in "result"
--              e chiusa subito (status = 'done')
--   action   — qualcosa che Jarvis prepara ma NON manda da solo: resta
--              "waiting_approval" finché l'utente non conferma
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
