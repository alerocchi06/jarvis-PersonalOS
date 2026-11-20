-- Contatori per due servizi esterni a consumo, entrambi con un tetto duro
-- deciso insieme all'utente (mai spendere soldi veri): la voce di
-- ElevenLabs (10.000 caratteri gratis al mese) e la memoria a lungo
-- termine di Honcho (20$ di credito una tantum, mai rinnovato). Letti e
-- scritti da lib/store.js, mai da un componente o una rotta direttamente.

create table if not exists voice_usage (
  month text primary key, -- "AAAA-MM", fuso di lib/date.js
  characters integer not null default 0
);

create table if not exists honcho_usage (
  id text primary key, -- sempre "total": il credito è a vita, non mensile
  total_usd numeric not null default 0
);
insert into honcho_usage (id, total_usd) values ('total', 0) on conflict (id) do nothing;

alter table voice_usage enable row level security;
alter table honcho_usage enable row level security;
