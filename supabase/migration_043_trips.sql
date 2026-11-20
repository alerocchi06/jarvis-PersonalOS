-- Viaggi con checklist bagagli (id, destinazione, date, lista da spuntare)
-- — un solo campo jsonb sul profilo, come reading/university: pochi
-- elementi, nessun bisogno di una tabella a parte con le sue query.
alter table profile add column if not exists trips jsonb;
