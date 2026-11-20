-- Registro di cosa fa ogni agente (lib/agent.js): una riga per domanda
-- risposta — quale agente, quali strumenti ha usato, se su Claude o su
-- un'AI gratuita, quanti token e quanto è costata. Serve alla schermata
-- "Agenti" e al comando /agenti di Telegram, per capire cosa fa ognuno.
-- `question` è la domanda, accorciata (stesso livello di sensibilità delle
-- catture, che già stanno nel database). Senza questa tabella tutto
-- funziona lo stesso: la scrittura del registro fallisce in silenzio.
create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  agent text not null,
  question text not null default '',
  tools text[] not null default '{}',
  provider text not null default 'claude', -- 'claude' | 'groq' | 'gemini' | 'classico'
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric not null default 0,
  duration_ms integer not null default 0,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists agent_runs_user_idx on agent_runs (user_id, created_at desc);

alter table agent_runs enable row level security;
