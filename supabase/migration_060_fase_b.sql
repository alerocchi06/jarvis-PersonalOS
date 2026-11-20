-- Fase B (nov 2026): due colonne vuote nel profilo, da eseguire a mano nell'SQL Editor di Supabase.
--  expense_rules    — le categorie di spesa imparate dalle tue correzioni: [{ chiave, categoria, n }]
--  automation_rules — le tue regole "se… allora…": [{ id, nome, quando, se, allora, attiva }]
-- Vuote finché non le usi: chi non le usa non vede cambiare nulla.
alter table profile add column if not exists expense_rules jsonb not null default '[]'::jsonb;
alter table profile add column if not exists automation_rules jsonb not null default '[]'::jsonb;
