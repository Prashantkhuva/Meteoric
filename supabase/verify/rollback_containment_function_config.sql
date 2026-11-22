-- Reverses the function search_path settings made by containment_all_in_one.sql.
-- The policy/grant snapshot does NOT capture proconfig, so run this separately.
-- Precondition: BEFORE containment, these functions had no search_path setting (NULL). Verify with
-- supabase/verify/read_function_config.sql on production first; if any shows a value, do not run this.
-- One transaction. Safe to run more than once.

begin;

alter function public.get_invoice_with_client(bigint, text) reset search_path;
alter function public.get_proposal_with_lead(bigint, text) reset search_path;
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'decision_accuracy') then
    execute 'alter function public.decision_accuracy() reset search_path';
  end if;
end $$;

commit;
