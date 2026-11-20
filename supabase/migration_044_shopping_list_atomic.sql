-- Tre funzioni Postgres per la lista della spesa (item trovato in audit),
-- stesso principio di increment_debt_balance (migration 006): profile.
-- shopping_list è un unico array jsonb, e PATCH/PUT/DELETE passavano dal
-- giro readState()/updateState()/persistState() — leggeva l'intera lista,
-- la modificava in JS, poi riscriveva tutta la colonna. Due richieste
-- quasi simultanee su voci diverse (es. spunti "bought" dal telefono
-- mentre aggiungi un alimento a mano dal computer) correvano in
-- parallelo: la seconda leggeva la lista prima che la prima avesse
-- scritto, e la sua scrittura — basata su quello stato vecchio —
-- cancellava l'effetto della prima. Qui ogni operazione è una singola
-- UPDATE che il database serializza da sé anche sotto richieste
-- concorrenti, senza leggere-modificare-scrivere lato JS.

create or replace function shopping_list_patch_item(
  p_user_id text,
  p_item_id uuid,
  p_patch jsonb
) returns jsonb as $$
  update profile
  set shopping_list = (
    select jsonb_agg(
      case when (elem->>'id')::uuid = p_item_id
        then elem || p_patch
        else elem
      end
    )
    from jsonb_array_elements(coalesce(shopping_list, '[]'::jsonb)) as elem
  )
  where user_id = p_user_id
  returning shopping_list;
$$ language sql;

create or replace function shopping_list_add_item(
  p_user_id text,
  p_item jsonb
) returns jsonb as $$
  update profile
  set shopping_list = coalesce(shopping_list, '[]'::jsonb) || jsonb_build_array(p_item)
  where user_id = p_user_id
  returning shopping_list;
$$ language sql;

create or replace function shopping_list_remove_item(
  p_user_id text,
  p_item_id uuid
) returns jsonb as $$
  update profile
  set shopping_list = (
    select coalesce(jsonb_agg(elem), '[]'::jsonb)
    from jsonb_array_elements(coalesce(shopping_list, '[]'::jsonb)) as elem
    where (elem->>'id')::uuid <> p_item_id
  )
  where user_id = p_user_id
  returning shopping_list;
$$ language sql;
