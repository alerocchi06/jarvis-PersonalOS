-- Interruttore per le automazioni che girano da sole (centro impostazioni,
-- "Automazioni") — per ora solo il riepilogo mattutino su Telegram, il
-- cron esistente controlla questo campo prima di mandare il messaggio.
alter table profile add column if not exists morning_briefing_enabled boolean not null default true;
