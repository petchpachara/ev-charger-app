-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "monitoring";

-- CreateEnum
CREATE TYPE "monitoring"."AlertType" AS ENUM ('OFFLINE', 'FAULTED', 'ERROR');

-- CreateEnum
CREATE TYPE "monitoring"."AlertStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "monitoring"."Alert" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "stationId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "operatorId" UUID NOT NULL,
    "type" "monitoring"."AlertType" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "monitoring"."AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "acknowledgedAt" TIMESTAMPTZ,
    "resolvedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Alert_operatorId_status_idx" ON "monitoring"."Alert"("operatorId", "status");

-- CreateIndex
CREATE INDEX "Alert_stationId_createdAt_idx" ON "monitoring"."Alert"("stationId", "createdAt");
