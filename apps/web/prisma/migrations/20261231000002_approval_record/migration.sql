-- CreateTable
CREATE TABLE "ApprovalRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT,
    "prescriptionId" TEXT NOT NULL,
    "fieldIndex" INTEGER NOT NULL,
    "decision" TEXT NOT NULL,
    "actorId" TEXT,
    "actorLabel" TEXT NOT NULL DEFAULT 'pharmacist',
    "note" TEXT NOT NULL DEFAULT '',
    "decidedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ApprovalRecord_prescriptionId_fieldIndex_idx" ON "ApprovalRecord"("prescriptionId", "fieldIndex");

-- CreateIndex
CREATE INDEX "ApprovalRecord_organizationId_decidedAt_idx" ON "ApprovalRecord"("organizationId", "decidedAt");

