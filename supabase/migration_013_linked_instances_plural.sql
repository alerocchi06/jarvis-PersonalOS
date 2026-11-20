-- Sostituisce linked_instance (una riga sola, un legame alla volta) con
-- linked_instances: la stessa istanza può essere collegata a più Jarvis
-- diversi insieme (un fratello, un amico...), una riga per collegamento.
-- La vecchia tabella resta (non si cancella niente), semplicemente non
-- viene più letta né scritta da qui in avanti.
create table if not exists linked_instances (
  id uuid primary key,
  user_id text not null,
  peer_name text,
  peer_url text,
  incoming_secret text,
  outgoing_secret text,
  status text not null default 'invito-generato', -- invito-generato | collegato
  created_at timestamptz not null default now()
);
create index if not exists linked_instances_user_idx on linked_instances (user_id);
create index if not exists linked_instances_secret_idx on linked_instances (user_id, incoming_secret);
alter table linked_instances enable row level security;
