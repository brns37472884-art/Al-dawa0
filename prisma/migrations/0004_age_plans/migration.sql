-- AlterTable
ALTER TABLE "Plan" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'AGE';
ALTER TABLE "Plan" ADD COLUMN "ageMin" INTEGER;
ALTER TABLE "Plan" ADD COLUMN "ageMax" INTEGER;
ALTER TABLE "Plan" ADD COLUMN "isApproved" BOOLEAN NOT NULL DEFAULT false;

-- الباقات القديمة تُحذف نهائيًا؛ FREE تبقى داخلية (لحد التقارير) ولا تُعرض
DELETE FROM "Plan" WHERE "key" IN ('PLUS', 'FAMILY');
UPDATE "Plan" SET "kind" = 'INTERNAL', "isApproved" = false WHERE "key" = 'FREE';
