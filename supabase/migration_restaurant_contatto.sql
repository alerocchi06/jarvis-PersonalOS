-- Un ristorante può avere solo un telefono (WhatsApp/chiamata) e nessun link
-- Restoo: la prenotazione automatica resta solo per chi ha il link.
alter table restaurants add column if not exists phone text;
alter table restaurants alter column restoo_url drop not null;
