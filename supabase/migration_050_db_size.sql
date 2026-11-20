-- Quanto spazio sta usando il database, per avvisare prima di avvicinarsi
-- al limite del piano gratuito Supabase (500 MB) — senza questo non c'era
-- modo di saperlo da dentro l'app, solo aprendo la dashboard di Supabase.
-- security definer: la funzione gira con i permessi di chi l'ha creata
-- (serve a leggere pg_database_size, non concesso al ruolo anon/service
-- di default), ma non prende argomenti dall'utente e non espone altro
-- che un numero.
create or replace function database_size_mb()
returns numeric
language sql
security definer
set search_path = public
as $$
  select round(pg_database_size(current_database()) / 1024.0 / 1024.0, 1);
$$;
