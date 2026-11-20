-- I task guadagnano un secondo modo di essere incasellati, indipendente
-- dalla fascia (urgenza: in ritardo/oggi/questa settimana/più avanti) —
-- "periodo" è un'etichetta più larga e volontaria ("è un obiettivo di
-- questa settimana" / "di questo mese"), non calcolata da una scadenza.
-- Nullo per un task normale, mai obbligatorio.
alter table tasks add column if not exists periodo text;
