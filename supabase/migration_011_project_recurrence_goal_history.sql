-- Tre campi per tre idee della lista "più-avanti":
-- "progetto" raggruppa più task sotto un'etichetta comune (stesso
-- meccanismo del campo "persona" già esistente).
-- "recurrence" segna un task come ricorrente (giornaliero/settimanale/
-- mensile) — completarlo ne crea un altro alla prossima scadenza invece
-- di sparire e basta.
-- "progress_history" su goals tiene uno storico dei progressi nel tempo,
-- append-only, per poterne disegnare un grafico invece del solo valore
-- attuale.
alter table tasks add column if not exists progetto text;
alter table tasks add column if not exists recurrence text;
alter table goals add column if not exists progress_history jsonb not null default '[]';

-- Modalità vacanza: mette in pausa la pressione degli obiettivi di
-- calorie per un periodo, senza spegnere niente a mano uno per uno.
alter table profile add column if not exists vacation_mode boolean not null default false;
alter table profile add column if not exists vacation_until date;
