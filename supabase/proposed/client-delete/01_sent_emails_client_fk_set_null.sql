-- PROPOSED (not in supabase/migrations on purpose). Reverse: 01_sent_emails_client_fk_set_null_rollback.sql.
-- Apply to the test project first; production only with approval.
--
-- Bug: deleting a client that has a row in public.sent_emails fails ("Could not delete the client."),
-- because sent_emails.client_id references clients(id) with no ON DELETE rule (NO ACTION). Every other
-- client foreign key (invoices, projects, contracts, whatsapp_messages) is SET NULL, and
-- client_checklists is CASCADE.
--
-- Fix: make the sent_emails link SET NULL, so the email log stays and only loses its client link.
-- No data changes. Constraint name checked on production: sent_emails_client_id_fkey.
-- The same gap exists for sent_emails.lead_id; leads are deleted through delete_lead_with_links, which
-- unlinks the rows itself, so it is left alone here.

begin;

alter table public.sent_emails
  drop constraint sent_emails_client_id_fkey,
  add constraint sent_emails_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete set null;

commit;
