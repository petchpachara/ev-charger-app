-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "charging";

-- CreateEnum
CREATE TYPE "charging"."SessionStatus" AS ENUM ('STARTING', 'CHARGING', 'COMPLETING', 'COMPLETED', 'FAILED', 'IDLE');

-- CreateEnum
CREATE TYPE "charging"."TargetMode" AS ENUM ('FULL', 'TARGET_KWH', 'TARGET_MINUTES');

-- CreateTable
CREATE TABLE "charging"."ChargingSession" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "stationId" UUID NOT NULL,
    "bookingId" UUID,
    "status" "charging"."SessionStatus" NOT NULL DEFAULT 'STARTING',
    "startTime" TIMESTAMPTZ,
    "endTime" TIMESTAMPTZ,
    "meterStart" DOUBLE PRECISION,
    "meterEnd" DOUBLE PRECISION,
    "currentKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currentPower" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "targetMode" "charging"."TargetMode",
    "targetValue" DOUBLE PRECISION,
    "idleStartTime" TIMESTAMPTZ,
    "idleFeePerMinute" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "totalIdleFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ocppTransactionId" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ChargingSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChargingSession_userId_status_idx" ON "charging"."ChargingSession"("userId", "status");

-- CreateIndex
CREATE INDEX "ChargingSession_connectorId_status_idx" ON "charging"."ChargingSession"("connectorId", "status");

-- CreateIndex
CREATE INDEX "ChargingSession_status_idx" ON "charging"."ChargingSession"("status");
