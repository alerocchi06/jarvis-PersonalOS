-- Biglietti/documenti allegati a un appuntamento ("procurare documenti
-- per evento" — concerti, voli, spettacoli...). Un array in base64 sulla
-- riga stessa, non un bucket di storage a parte: per pochi allegati
-- occasionali (una foto del biglietto, non un archivio) tenerli qui
-- evita di dover gestire uno storage a sé per questo soltanto.
alter table appointments add column if not exists documents jsonb not null default '[]';
