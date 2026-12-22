-- One-time database role setup for staging (docs/DEPLOYMENT.md setup step 5), run by
-- create-roles.sh through psql as the bootstrap superuser. Safe to re-run: a role is created
-- only if missing, and the passwords are (re)set every time.
-- The passwords arrive through \getenv, never on a command line. psql sends them to the
-- server as literals, so this session first turns off statement logging; a failed statement
-- (and with it a password) can't reach the database log.
SET log_min_error_statement = panic;
SET log_statement = 'none';

\getenv app_pw APP_PW
\getenv migrate_pw MIGRATE_PW
\getenv db POSTGRES_DB

SELECT 'CREATE ROLE liquor_migrate'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'liquor_migrate') \gexec
SELECT 'CREATE ROLE liquor_app'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'liquor_app') \gexec

ALTER ROLE liquor_migrate WITH LOGIN PASSWORD :'migrate_pw';
ALTER ROLE liquor_app WITH LOGIN PASSWORD :'app_pw';
-- On Postgres 16 the public schema belongs to the database owner, so this also makes
-- liquor_migrate the schema's owner.
ALTER DATABASE :"db" OWNER TO liquor_migrate;
