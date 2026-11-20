alter table profile add column if not exists gym_schedule jsonb default '{}'::jsonb;
