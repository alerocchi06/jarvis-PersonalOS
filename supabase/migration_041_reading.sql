-- Libri che si stanno leggendo o si vogliono leggere (titolo, autore,
-- stato, pagine/pagina a cui si è arrivati, voto a fine lettura) — un
-- solo campo jsonb sul profilo, come university: pochi elementi, nessun
-- bisogno di una tabella a parte con le sue query.
alter table profile add column if not exists reading jsonb;
