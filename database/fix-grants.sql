-- ============================================================================
-- Civic Complaint Platform — one-time fix for `42501 permission denied`
--
-- Symptom: the backend holds the Supabase secret key, yet every PostgREST call
-- returns   403 {"code":"42501","message":"permission denied for table ..."}.
-- The tables were created without default privileges for service_role, so the
-- role needs explicit grants. `database/schema.sql` now includes them; run this
-- file once in the Supabase SQL editor on projects created before that change.
--
-- Idempotent: safe to re-run.
-- ============================================================================

grant usage on schema public to service_role;

grant select, insert, update, delete on public.users_private    to service_role;
grant select, insert, update, delete on public.departments      to service_role;
grant select, insert, update, delete on public.complaints       to service_role;
grant select, insert, update, delete on public.admin_config     to service_role;
grant select, insert, update, delete on public.notification_log to service_role;

grant usage, select on all sequences in schema public to service_role;

-- Keep the audit copy of the single admin email in sync with ADMIN_EMAIL
-- in backend/.env (the API enforces the env var; this row is the record).
update public.admin_config
   set allowed_email = 'admin@civic.com'
 where id;

insert into public.admin_config (id, allowed_email)
values (true, 'admin@civic.com')
on conflict (id) do nothing;
