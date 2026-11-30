-- PROPOSED (not in supabase/migrations on purpose). Lead Hunter Phase 1, file 5: OPTIONAL, needs the owner's approval.
-- Postgres gives every role (including the Phase 2 worker) EXECUTE on a function through PUBLIC. The two public share-link
-- functions were open to PUBLIC. This file removes PUBLIC and grants EXECUTE explicitly to the roles that use them today:
-- anon (public share-link pages), authenticated and service_role. Only privileges change: no function body, table or
-- other function is touched. Safe to run twice. Undo: 05_rollback_harden_public_function_execute.sql.
-- Apply order: lead-hunter-test first. Production only after a separate owner approval, then open one invoice and one
-- proposal share link at once to confirm they still load (docs/lead-hunter-phase-1-runbook.md).

begin;

revoke execute on function public.get_invoice_with_client(bigint, text), public.get_proposal_with_lead(bigint, text)
  from public;
grant execute on function public.get_invoice_with_client(bigint, text), public.get_proposal_with_lead(bigint, text)
  to anon, authenticated, service_role;

commit;
