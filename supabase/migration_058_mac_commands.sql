-- Coda dei comandi per il Mac (lib/macCommands.js, mac-companion/). Il
-- server ci mette un comando SOLO dopo che hai toccato Conferma; il
-- programma sul Mac (se è acceso) lo prende, lo esegue e ne scrive l'esito.
-- Un comando non ritirato entro 2 minuti scade e non viene mai eseguito.
create table if not exists mac_commands (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  comando text not null,
  argomento text not null default '',
  stato text not null default 'attesa', -- attesa | in_corso | fatto | errore | scaduto
  esito text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists mac_commands_user_idx on mac_commands (user_id, stato, created_at);

alter table mac_commands enable row level security;
