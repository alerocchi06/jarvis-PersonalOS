-- Due riquadri informativi nuovi in Home: mercati che segui e la tua
-- squadra preferita. Solo preferenze dell'utente, stesso posto delle
-- abitudini (colonna jsonb sul profilo) — niente tabelle nuove.
alter table profile add column if not exists watchlist jsonb not null default '[]';
alter table profile add column if not exists favorite_team jsonb;
