-- Jarvis — obiettivi di risparmio collegati al patrimonio vero (Polso
-- finanziario), invece di uno spunta manuale. target_amount e
-- start_net_worth restano null per gli obiettivi normali (di testo,
-- chiusi a mano) — un obiettivo diventa "di risparmio" solo quando
-- target_amount è impostato alla creazione.

alter table goals add column if not exists target_amount numeric;
alter table goals add column if not exists start_net_worth numeric;
