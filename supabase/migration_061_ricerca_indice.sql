-- La ricerca per significato (nov 2026): un indice di vettori per le tue note, i task, le spese e gli appuntamenti.
-- Da eseguire a mano nell'SQL Editor di Supabase. L'estensione "vector" c'è già (la tabella memory ha una colonna embedding).
-- I vettori sono corti (256 numeri) e si calcolano SOLO quando premi "Cerca per significato" nella ricerca.
create extension if not exists vector;

create table if not exists ricerca_indice (
  ref text primary key,                              -- es. "task:<id>", "memoria:<id>"
  user_id text not null,
  kind text not null,
  hash text not null,                                -- impronta del testo: serve a capire se va ricalcolato
  vec vector(256) not null,
  aggiornato timestamptz not null default now()
);
create index if not exists ricerca_indice_user on ricerca_indice (user_id);

-- Restituisce i k elementi più simili (somiglianza coseno: 1 = identico).
create or replace function cerca_indice(qvec vector(256), k int, uid text)
returns table (ref text, kind text, similarity float)
language sql stable as $$
  select r.ref, r.kind, 1 - (r.vec <=> qvec) as similarity
  from ricerca_indice r
  where r.user_id = uid
  order by r.vec <=> qvec
  limit k;
$$;
