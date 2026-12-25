-- Rollback for 01_whatsapp_messages.sql. Drops the message log and every row in it.
begin;
drop table if exists public.whatsapp_messages;
commit;
