-- Un modo di dire che Jarvis riprende ogni tanto nel saluto (item 79) —
-- scelto a mano in Impostazioni, non indovinato dalle catture.
alter table profile add column if not exists catchphrase text;
