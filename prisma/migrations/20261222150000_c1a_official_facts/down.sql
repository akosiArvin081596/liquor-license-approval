-- Rollback for 20261222150000_c1a_official_facts. Not run by Prisma Migrate. Apply by hand, as the
-- owner role: prisma db execute --file prisma/migrations/20261222150000_c1a_official_facts/down.sql
-- `migrate resolve --rolled-back` refuses an applied migration (P3012), so this file removes the
-- migration's history row itself; a later `migrate deploy` then applies it again.
-- PostgreSQL cannot drop an enum value, so ImportDataset is recreated with its first two values.
BEGIN;

DROP TABLE "MixedBeverageReceipt";
DROP TABLE "FranchiseTaxpayer";

-- Runs of the two Comptroller datasets only; TABC runs and every lead row stay.
DELETE FROM "ImportRun" WHERE "dataset"::text IN ('comptroller_mixed_beverage', 'comptroller_franchise');

ALTER TYPE "ImportDataset" RENAME TO "ImportDataset_c1a_old";
CREATE TYPE "ImportDataset" AS ENUM ('tabc_licenses', 'tabc_pending');
ALTER TABLE "ImportRun" ALTER COLUMN "dataset" TYPE "ImportDataset" USING ("dataset"::text::"ImportDataset");
DROP TYPE "ImportDataset_c1a_old";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261222150000_c1a_official_facts';

COMMIT;
