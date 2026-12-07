-- Rollback for 20261207000002_contract_signing. WARNING: deletes every contract record and its audit trail.
-- Export signed PDFs from the 'contracts' bucket first, then delete the bucket in the dashboard.
drop function if exists public.check_contract_otp(bigint, text);
drop table if exists public.contract_otps;
drop table if exists public.contract_events;
drop table if exists public.contracts;
