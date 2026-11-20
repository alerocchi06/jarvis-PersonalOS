-- La pagina Notifiche (13 nov 2026): ogni avviso di ricerche, incarichi e posta viene SALVATO qui, con il testo intero; sul telefono arriva
-- solo una notifica breve che apre la pagina. Una riga per avviso. "letta" serve al pallino "da leggere".
-- Da lanciare a mano nell'SQL editor di Supabase (una volta per database).
create table if not exists notifiche (
  id uuid primary key,
  user_id text not null,
  tipo text not null,            -- "ricerca" | "incarico" | "posta" | "posta_urgente"
  titolo text not null,
  testo text not null default '',
  schermata text,                -- dove porta il tocco dentro l'app (es. "incarichi")
  letta boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifiche_user_created_idx on notifiche (user_id, created_at desc);

alter table notifiche enable row level security;
