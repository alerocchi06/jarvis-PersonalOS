-- "Impara dalle correzioni" (migration_048) copriva solo la destinazione
-- sbagliata — item 5 della lista delle 300 idee: estenderlo anche ai
-- campi estratti male (importo, per ora) dentro la destinazione giusta.
-- Tabella a parte invece di allargare classification_corrections: quella
-- ha wrong/correct_destination NOT NULL, un campo estratto male non ha
-- nessuna destinazione sbagliata da registrare.
create table if not exists field_corrections (
  id uuid primary key,
  user_id text not null,
  field text not null, -- "importo" per ora, altri campi in futuro
  text_snippet text not null,
  wrong_value text not null,
  correct_value text not null,
  created_at timestamptz not null default now()
);
create index if not exists field_corrections_user_field_idx on field_corrections (user_id, field, created_at desc);

alter table field_corrections enable row level security;
