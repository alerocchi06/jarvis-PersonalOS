-- La scuderia preferita per la scheda F1 (item nuovo, richiesto
-- dall'utente) — stesso principio di favorite_team per il calcio, ma un
-- solo campo jsonb invece di colonne separate: qui basta id e nome della
-- scuderia, niente league/leagueId come nel calcio (la F1 ha un solo
-- campionato, non serve distinguerlo).
alter table profile add column if not exists favorite_f1_team jsonb;
