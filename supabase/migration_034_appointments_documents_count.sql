-- Quanti allegati ha un appuntamento, calcolato dal database: il
-- calendario (ricaricato ogni 90 secondi dalla Home) ne ha bisogno solo
-- per il badge 🎫, e per averlo scaricava le foto intere — 1,9 MB a
-- ogni giro, cioè i 500 MB-1 GB al giorno di banda visti dal 5
-- settembre 2026, quando è stato caricato il primo biglietto.
alter table appointments add column if not exists documents_count int
  generated always as (jsonb_array_length(documents)) stored;
