-- Jarvis — registro dei movimenti di Debiti/Crediti.
-- La tabella "debts" tiene solo il saldo corrente per persona; qui si
-- registra ogni singolo movimento che lo ha modificato, per poterli
-- rivedere in ordine cronologico. Tabella di sola aggiunta, come
-- captures/memory/registry: non si cancella né si modifica una riga già
-- scritta.

create table if not exists debt_movements (
  id uuid primary key,
  user_id text not null,
  persona text not null,
  delta numeric not null,
  saldo_dopo numeric not null,
  testo text,
  via text,
  created_at timestamptz not null default now()
);
create index if not exists debt_movements_user_idx on debt_movements (user_id);
create index if not exists debt_movements_persona_idx on debt_movements (user_id, persona);

alter table debt_movements enable row level security;
