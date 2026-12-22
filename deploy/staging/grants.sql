-- Privileges for the staging app role (docs/plans/D1-staging-deploy.md § 14, L4).
-- liquor-staging-deploy runs this as the owner role, liquor_migrate, after every
-- `prisma migrate deploy`, so tables a migration adds are covered. Only GRANT and REVOKE:
-- safe to re-run, and it changes no data.

GRANT USAGE ON SCHEMA public TO liquor_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO liquor_app;
-- Ids are cuid strings today, so this is a no-op until a migration adds a sequence.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO liquor_app;

-- AuditLog is append-only. The trigger blocks UPDATE, DELETE and TRUNCATE, but the
-- table's owner can disable it; liquor_app is not the owner and keeps SELECT and INSERT.
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON "AuditLog" FROM liquor_app;

-- Migration history is for Prisma Migrate only.
REVOKE ALL ON "_prisma_migrations" FROM liquor_app;
