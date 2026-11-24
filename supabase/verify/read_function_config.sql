-- READ-ONLY. Shows search_path settings (proconfig) of the functions containment changes.
-- Production: expect NULL for the first three rows before containment, and search_path=public after.
select p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       coalesce(p.proconfig::text, 'NULL') as proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('get_invoice_with_client', 'get_proposal_with_lead', 'decision_accuracy',
                    'submit_lead', 'submit_review')
order by p.proname;
