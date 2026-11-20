-- "Jarvis impara dalle correzioni": ogni volta che una cattura finisce nel
-- posto sbagliato e viene spostata a mano (app/api/capture/move), quella
-- correzione oggi si perdeva — il classificatore rifaceva lo stesso
-- errore su una frase simile la volta dopo. Da qui in poi ogni correzione
-- viene registrata e riletta ad ogni nuova classificazione (lib/classify.js),
-- come esempio di "qui hai sbagliato, non ripetere". Solo testo e le due
-- destinazioni coinvolte — niente di sensibile, e la frase originale è
-- già altrove (capture, memoria) per chi la cerca.
create table if not exists classification_corrections (
  id uuid primary key,
  user_id text not null,
  text_snippet text not null,
  wrong_destination text not null,
  correct_destination text not null,
  created_at timestamptz not null default now()
);
create index if not exists classification_corrections_user_idx on classification_corrections (user_id, created_at desc);

alter table classification_corrections enable row level security;
