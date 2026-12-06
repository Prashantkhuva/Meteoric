-- PROPOSED ROLLBACK for 01_mcp_audit_and_confirm.sql. Drops both MCP tables with their indexes.
-- Deletes all MCP audit history and outstanding confirm tokens; export the audit log first if it must be kept.

begin;

drop table if exists public.mcp_confirm_tokens;
drop table if exists public.mcp_audit_log;

commit;
