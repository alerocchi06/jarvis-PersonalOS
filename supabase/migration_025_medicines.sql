alter table daily_logs add column if not exists medicines jsonb not null default '{}'::jsonb;
alter table profile add column if not exists medicine_reminders_enabled boolean;
