-- PROPOSED. Undo of 05_harden_public_function_execute.sql: gives PUBLIC its EXECUTE back on the two share-link functions,
-- restoring the privileges they had before. Nothing else changes. Safe to run twice.

begin;

grant execute on function public.get_invoice_with_client(bigint, text), public.get_proposal_with_lead(bigint, text)
  to public;

commit;
