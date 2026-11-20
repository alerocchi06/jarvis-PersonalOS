-- Orario universitario fisso (materie, giorno/ora/aula, validità dal/al)
-- ed esami futuri — un solo oggetto jsonb, non colonne separate: la
-- scheda Università legge/scrive tutto insieme via PATCH /api/profile.
alter table profile add column if not exists university jsonb;
