-- Revisione dello schema (2026-09-16): quattro tabelle erano rimaste senza
-- Row Level Security. Con RLS attiva e nessuna policy, solo la chiave di
-- servizio (server) legge e scrive; senza, la chiave pubblica "anon"
-- avrebbe potuto farlo — e in pending_bookings/ticket_deliveries ci
-- sono chat id Telegram, e-mail e biglietti. linked_instance (singolare)
-- è la prima versione del collegamento tra istanze, sostituita da
-- linked_instances: il codice non la usa più, via.
alter table restaurants enable row level security;
alter table pending_bookings enable row level security;
alter table ticket_deliveries enable row level security;
drop table if exists linked_instance;
