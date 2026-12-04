-- Nomi persona nei debiti senza distinzione di accenti e maiuscole:
-- "Niccolò", "Niccolo" e "niccolò" sono la stessa persona. La chiave
-- persona_key era lower(persona) (migration 006): bastava un accento
-- diverso — dettato a voce, o scritto da un altro Jarvis collegato — per
-- aprire un secondo conto e spezzare il saldo in due.
--
-- fold_name: minuscolo, senza accenti, senza spazi ai bordi. Dichiarata
-- IMMUTABLE (unaccent da sola non lo è, ma con il dizionario fisso lo è
-- in pratica) perché una colonna generata lo richiede. La stessa
-- piegatura la fa il codice in lib/store.js (foldName), per le ricerche.
create extension if not exists unaccent;

create or replace function fold_name(t text) returns text
language sql immutable strict as $$
  select lower(public.unaccent('public.unaccent', btrim(t)))
$$;

-- Prima di rifare la chiave: se esistono già due conti che con la nuova
-- piegatura coincidono, si fondono nel più vecchio (saldo sommato) —
-- altrimenti l'indice unico qui sotto non si può creare.
with dup as (
  select user_id, fold_name(persona) as k, min(id::text)::uuid as keep_id, sum(saldo) as total
  from debts
  group by user_id, fold_name(persona)
  having count(*) > 1
)
update debts d set saldo = dup.total, updated_at = now()
from dup where d.id = dup.keep_id;

delete from debts d
using (
  select id, user_id, fold_name(persona) as k, min(id::text) over (partition by user_id, fold_name(persona)) as keep
  from debts
) x
where d.id = x.id and x.id::text <> x.keep;

alter table debts drop column if exists persona_key;
alter table debts add column persona_key text generated always as (fold_name(persona)) stored;
create unique index if not exists debts_user_persona_key on debts (user_id, persona_key);

-- Anche i movimenti: la scheda li cerca per persona, e devono trovarsi
-- tutti sotto lo stesso nome piegato.
alter table debt_movements add column if not exists persona_key text generated always as (fold_name(persona)) stored;
create index if not exists debt_movements_user_key on debt_movements (user_id, persona_key);
