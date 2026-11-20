-- Messaggi del telefono visti dal Mac (lib/messaggiMac.js, mac-companion/). Una riga per numero di telefono:
-- SOLO l'ultimo scambio, quanti messaggi negli ultimi 30 giorni e in quanto tempo rispondi di solito.
-- Il testo dei messaggi non viene mai letto dal programma sul Mac, quindi non è qui e non può esserci.
create table if not exists messaggi_contatti (
  user_id text not null,
  numero text not null,
  ultimo_at timestamptz not null,
  ultimo_da_me boolean not null default false,
  scambi integer not null default 0,
  risposta_media_min integer,
  aggiornato_at timestamptz not null default now(),
  primary key (user_id, numero)
);

alter table messaggi_contatti enable row level security;
