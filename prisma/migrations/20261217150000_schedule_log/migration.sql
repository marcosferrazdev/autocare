CREATE TABLE "ScheduleLog" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "mileage" DOUBLE PRECISION,
    "photoData" TEXT,
    "thumbData" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScheduleLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ScheduleLog_scheduleId_date_idx" ON "ScheduleLog"("scheduleId", "date");
ALTER TABLE "ScheduleLog" ADD CONSTRAINT "ScheduleLog_scheduleId_fkey"
    FOREIGN KEY ("scheduleId") REFERENCES "MaintenanceSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A última execução já informada vira o primeiro item do histórico.
-- Parcelas e seguro ficam de fora: a data deles é calculada pelas próprias abas.
INSERT INTO "ScheduleLog" ("id", "scheduleId", "date", "mileage", "photoData")
SELECT gen_random_uuid()::text, "id", "lastDoneDate", "lastDoneMileage", "photoData"
FROM "MaintenanceSchedule"
WHERE "lastDoneDate" IS NOT NULL
  AND "type" !~ '^(Financiamento|Empréstimo|Seguro)';
