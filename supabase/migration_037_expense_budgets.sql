-- Budget mensile per categoria di spesa (item 16 della lista): quanto
-- resta in ogni categoria questo mese, non solo quanto hai già speso.
-- Un oggetto {categoria: euro_al_mese}, vuoto finché non imposti niente
-- — chi non lo usa non vede cambiare nulla (CardSpese.js).
alter table profile add column if not exists expense_budgets jsonb not null default '{}'::jsonb;
