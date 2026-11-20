-- Indici per le letture "dell'ultimo periodo" (nov 2026): tante schede chiedono solo gli ultimi giorni di spese, catture, pesate e
-- così via, ordinati per data. L'indice solo su user_id costringe il database a scorrere tutte le righe dell'utente; quello
-- composto (utente + data) le trova già in ordine. Con pochi dati non si nota, ma crescono ogni giorno.
-- Additivo e ripetibile (if not exists): si può lanciare più volte e non tocca i dati. Si lancia nell'editor SQL del Supabase.
create index if not exists expenses_user_created_idx on expenses (user_id, created_at desc);
create index if not exists captures_user_created_idx on captures (user_id, created_at desc);
create index if not exists memory_user_created_idx on memory (user_id, created_at desc);
create index if not exists finance_snapshots_user_extracted_idx on finance_snapshots (user_id, extracted_at desc);
create index if not exists debt_movements_user_created_idx on debt_movements (user_id, created_at desc);
create index if not exists tasks_user_completed_idx on tasks (user_id, completed_at);
create index if not exists assignments_user_created_idx on assignments (user_id, created_at desc);
