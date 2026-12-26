-- ROLLBACK for 01_sent_emails_client_fk_set_null.sql.
-- Restores the plain foreign key (no ON DELETE rule). After this, deleting a client that has sent emails
-- fails again until those rows are unlinked by hand.

begin;

alter table public.sent_emails
  drop constraint sent_emails_client_id_fkey,
  add constraint sent_emails_client_id_fkey
    foreign key (client_id) references public.clients (id);

commit;
