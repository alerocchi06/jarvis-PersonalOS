-- Ricette preferite salvate (item 29): un elenco separato da diet_plan,
-- che viene riscritto per intero ad ogni scansione di una nuova scheda —
-- i preferiti non devono sparire quando cambia la dieta.
alter table profile add column if not exists saved_recipes jsonb not null default '[]'::jsonb;
