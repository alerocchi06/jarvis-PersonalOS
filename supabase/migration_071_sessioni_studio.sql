-- Solo Jarvis. Evita sovrapposizioni tra sessioni di studio dello stesso utente.
-- Non tocca le righe esistenti: se sono già in conflitto, la transazione fallisce.
begin;
set local lock_timeout = '5s';
set local search_path = public, extensions, pg_catalog;
create extension if not exists btree_gist;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.appointments'::regclass
      and conname = 'jarvis_studio_senza_sovrapposizioni'
  ) then
    alter table public.appointments
      add constraint jarvis_studio_senza_sovrapposizioni
      exclude using gist (
        user_id with =,
        tstzrange(start_at, end_at, '[)') with &&
      ) where (source = 'studio-jarvis');
  end if;
end $$;
commit;
