# Local RLS checks (no Supabase needed)

Runs the repo's migrations in an in-process Postgres (PGlite) with minimal Supabase stubs
(`auth.uid()`, roles anon/authenticated/service_role, `storage.*`). It is an emulation:
a green run proves the SQL and policy logic, NOT the live project's settings.

    npm i --no-save @electric-sql/pglite
    cd tests/rls
    node harness.mjs base       # current migrations: shows today's access
    node harness.mjs harden     # + 20261121 roles/FCM fix
    node harness.mjs proposed   # + supabase/proposed staff-only RLS
    node fcm_switch.mjs         # FCM account-switching behaviour

Prints, per actor (anon, signed-in without role, speaker, admin, superadmin), what each can read/write.

    npm i --no-save embedded-postgres pg   # real PostgreSQL, parallel connections
    node atomic_submit.mjs       # atomic per-email limits, 40-way parallel
