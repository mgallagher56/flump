-- Database roles for Flump (E36 H4; runbook: docs/runbooks/database-roles.md).
--
-- Three roles, so a bug or injection in the running app cannot change the schema, rewrite the audit
-- trail or drop its guards:
--   flump_migrator  owns the schema objects and runs migrations (DDL)
--   flump_app       the running backend: read and write rows, no DDL, no TRUNCATE, no UPDATE on
--                   audit_events, read-only on the migrations table
--   flump_readonly  backups and support: SELECT only
--
-- Run as a superuser with psql, in one transaction (a non-superuser cannot hand objects to
-- flump_migrator, and the transaction then fails with nothing changed):
--   psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f scripts/ops/db-roles.sql
-- Idempotent: safe to run again after new tables appear. It sets no passwords: the roles are made
-- LOGIN with no password, so nobody can sign in as them until the owner runs \password for each.
-- Never put a password in this file. Reverting it: docs/runbooks/database-roles.md section 5.

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['flump_migrator', 'flump_app', 'flump_readonly'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r);
    END IF;
  END LOOP;
END
$$;

-- Nobody but the migrator creates objects in the schema.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO flump_migrator;
GRANT USAGE ON SCHEMA public TO flump_app, flump_readonly;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO flump_migrator, flump_app, flump_readonly', current_database());
END
$$;

-- The migrator owns every table, sequence, view and function in public that is not part of an
-- extension (uuid-ossp's functions stay with the extension).
DO $$
DECLARE
  obj record;
BEGIN
  FOR obj IN
    SELECT c.relname, c.relkind
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
       -- A sequence owned by a column follows its table.
       AND NOT (c.relkind = 'S' AND EXISTS (
             SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')))
  LOOP
    EXECUTE format(
      'ALTER %s public.%I OWNER TO flump_migrator',
      CASE obj.relkind
        WHEN 'S' THEN 'SEQUENCE'
        WHEN 'v' THEN 'VIEW'
        WHEN 'm' THEN 'MATERIALIZED VIEW'
        ELSE 'TABLE'
      END,
      obj.relname);
  END LOOP;

  FOR obj IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prokind = 'f'
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO flump_migrator', obj.sig);
  END LOOP;
END
$$;

-- The app: rows only. TRUNCATE, REFERENCES and TRIGGER are never granted.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO flump_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO flump_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO flump_app;
-- The audit trail: no UPDATE at all (the trigger refuses it too), and the app can no longer drop
-- or disable the guard triggers. DELETE still works once a transaction declares a reason
-- (SEC-F), so the guard stops app bugs, not an attacker who can run arbitrary SQL as the app.
-- Moving the purge into a SECURITY DEFINER function is the follow-up that would close that.
REVOKE UPDATE ON public.audit_events FROM flump_app;
-- /health/ready counts applied migrations; only the migrator writes that table.
REVOKE INSERT, UPDATE, DELETE ON public.migrations FROM flump_app;

-- Read-only: backups (pg_dump) and support queries.
GRANT SELECT ON ALL TABLES IN SCHEMA public TO flump_readonly;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO flump_readonly;

-- Objects the migrator creates later get the same grants without running this file again.
ALTER DEFAULT PRIVILEGES FOR ROLE flump_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO flump_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flump_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO flump_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flump_migrator IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO flump_app;
ALTER DEFAULT PRIVILEGES FOR ROLE flump_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO flump_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE flump_migrator IN SCHEMA public
  GRANT SELECT ON SEQUENCES TO flump_readonly;
