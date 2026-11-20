-- Collegamento a Gmail per gli avvisi biglietti (task "Procurare documenti
-- per evento"): un solo refresh token per l'unico utente dell'app, mai
-- esposto al client (letto solo lato server, in lib/gmail.js). L'email
-- collegata è solo per mostrare in Impostazioni "connesso come x@example.com"
-- senza dover richiamare Google solo per quello. ticket_alerts_query è il
-- filtro di ricerca facoltativo (nome evento/artista) impostabile in
-- Impostazioni — se vuoto, si cerca in generale.
alter table profile add column if not exists google_refresh_token text;
alter table profile add column if not exists google_connected_email text;
alter table profile add column if not exists ticket_alerts_enabled boolean not null default false;
alter table profile add column if not exists ticket_alerts_query text;
-- Solo le email arrivate DOPO quest'istante contano per il giro successivo
-- — senza questo, ogni controllo ritroverebbe le stesse email vecchie e
-- manderebbe lo stesso avviso su Telegram all'infinito.
alter table profile add column if not exists ticket_alerts_last_checked_at timestamptz;
