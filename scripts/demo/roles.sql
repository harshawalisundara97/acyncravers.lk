-- Recreates Supabase's web-API roles on the plain PostgreSQL demo cluster, so that
-- `npm run demo:migrate`'s lock-down check (scripts/demo/lock-down.sql) is meaningful.
-- On hosted Supabase these roles exist and are granted access to new public tables by
-- default; lock-down.sql then revokes it. Without them here the check would pass trivially.
-- Run once by `npm run demo:setup-local`. Safe to run again.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS; END IF;
END $$;

-- Baseline grants, matching Supabase: new tables created later by the owner are reachable
-- by these roles until lock-down.sql revokes it. The owner (postgres) runs both this and
-- lock-down.sql, so the ALTER DEFAULT PRIVILEGES lines here are the exact inverse of that file.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
