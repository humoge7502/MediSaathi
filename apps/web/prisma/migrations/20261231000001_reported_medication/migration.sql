-- CreateTable
CREATE TABLE "ReportedMedication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "doseText" TEXT NOT NULL DEFAULT '',
    "frequencyText" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'patient_report',
    "recordedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" DATETIME,
    CONSTRAINT "ReportedMedication_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReportedMedication_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ReportedMedication_patientId_removedAt_idx" ON "ReportedMedication"("patientId", "removedAt");

-- CreateIndex
CREATE INDEX "ReportedMedication_organizationId_idx" ON "ReportedMedication"("organizationId");

