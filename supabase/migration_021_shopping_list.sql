alter table profile add column if not exists shopping_list jsonb default '[]'::jsonb;
alter table profile add column if not exists pantry_stock jsonb default '{}'::jsonb;
