-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "bsuid" TEXT,
ALTER COLUMN "waId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Contact_tenantId_bsuid_key" ON "Contact"("tenantId", "bsuid");


-- Todo contato precisa de ao menos um identificador (Prisma não modela CHECK)
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_identifier_check" CHECK ("waId" IS NOT NULL OR "bsuid" IS NOT NULL);
