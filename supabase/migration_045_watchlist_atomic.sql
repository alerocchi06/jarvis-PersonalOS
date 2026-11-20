-- Stesso principio di migration_044 (lista della spesa) e migration_006
-- (saldo debiti): profile.watchlist è un array jsonb, e POST/PATCH/DELETE
-- di app/api/markets passavano dal giro readState()/updateState()/
-- persistState() — stessa esposizione a due scritture quasi simultanee
-- che si cancellano a vicenda. Qui le voci sono chiavate per "symbol"
-- (testo), non un id — altrimenti stesso schema.

create or replace function watchlist_add_item(
  p_user_id text,
  p_symbol text,
  p_item jsonb
) returns jsonb as $$
  update profile
  set watchlist = case
    when exists (
      select 1 from jsonb_array_elements(coalesce(watchlist, '[]'::jsonb)) as elem
      where elem->>'symbol' = p_symbol
    ) then watchlist
    else coalesce(watchlist, '[]'::jsonb) || jsonb_build_array(p_item)
  end
  where user_id = p_user_id
  returning watchlist;
$$ language sql;

create or replace function watchlist_patch_item(
  p_user_id text,
  p_symbol text,
  p_patch jsonb
) returns jsonb as $$
  update profile
  set watchlist = (
    select jsonb_agg(
      case when elem->>'symbol' = p_symbol
        then elem || p_patch
        else elem
      end
    )
    from jsonb_array_elements(coalesce(watchlist, '[]'::jsonb)) as elem
  )
  where user_id = p_user_id
  returning watchlist;
$$ language sql;

create or replace function watchlist_remove_item(
  p_user_id text,
  p_symbol text
) returns jsonb as $$
  update profile
  set watchlist = (
    select coalesce(jsonb_agg(elem), '[]'::jsonb)
    from jsonb_array_elements(coalesce(watchlist, '[]'::jsonb)) as elem
    where elem->>'symbol' <> p_symbol
  )
  where user_id = p_user_id
  returning watchlist;
$$ language sql;
