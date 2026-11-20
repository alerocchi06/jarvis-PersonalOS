-- Un incremento sul saldo di una persona in debts, con il movimento
-- registrato nella stessa transazione — non più il giro readState()/
-- updateState()/persistState() lato JS, che leggeva il saldo, lo
-- sommava in JavaScript, poi riscriveva tutto. Due catture quasi
-- simultanee per la stessa persona (o un retry del webhook Telegram)
-- potevano correre in parallelo: la seconda leggeva il saldo prima che
-- la prima avesse scritto, e la sua scrittura vinceva per ultima
-- cancellando l'effetto della prima. È successo davvero il 30 agosto
-- Un saldo che si azzerava con una sola cattura (scrittura concorrente): ora l'incremento è atomico.
-- Qui l'incremento lo fa Postgres in un colpo solo (un upsert con
-- ON CONFLICT), che si serializza da sé anche sotto richieste
-- concorrenti.

alter table debts add column if not exists persona_key text generated always as (lower(persona)) stored;
create unique index if not exists debts_user_persona_key on debts (user_id, persona_key);

create or replace function increment_debt_balance(
  p_user_id text,
  p_persona text,
  p_delta numeric,
  p_now timestamptz,
  p_movement_id uuid,
  p_testo text,
  p_via text
) returns table(debt_id uuid, saldo_dopo numeric) as $$
declare
  v_debt_id uuid;
  v_saldo numeric;
begin
  insert into debts (id, user_id, persona, saldo, updated_at)
  values (gen_random_uuid(), p_user_id, p_persona, p_delta, p_now)
  on conflict (user_id, persona_key)
  do update set saldo = debts.saldo + excluded.saldo, updated_at = excluded.updated_at
  returning id, saldo into v_debt_id, v_saldo;

  insert into debt_movements (id, user_id, persona, delta, saldo_dopo, testo, via, created_at)
  values (p_movement_id, p_user_id, p_persona, p_delta, v_saldo, p_testo, p_via, p_now);

  return query select v_debt_id, v_saldo;
end;
$$ language plpgsql;
