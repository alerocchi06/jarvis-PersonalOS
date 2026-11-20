-- Base per "due Jarvis collegati": una sola riga, un solo Jarvis con cui
-- si è appaiati (non una lista — per ora un legame alla volta).
-- incoming_secret è quello che DEVE arrivare nelle richieste che ricevi
-- dal Jarvis dell'altra persona (glielo dai tu quando generi l'invito).
-- outgoing_secret è quello che TU mandi quando chiami il suo Jarvis
-- (te lo dà lui quando accetti il suo invito). Due segreti distinti,
-- ognuno generato da chi lo riceve — mai lo stesso nei due sensi.
create table if not exists linked_instance (
  user_id text primary key,
  peer_name text,
  peer_url text,
  incoming_secret text,
  outgoing_secret text,
  status text not null default 'nessuno', -- nessuno | invito-generato | collegato
  created_at timestamptz not null default now()
);
