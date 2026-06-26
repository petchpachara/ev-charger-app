-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "booking";

-- CreateEnum
CREATE TYPE "booking"."BookingStatus" AS ENUM ('CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'CANCELLED_NO_SHOW');

-- CreateEnum
CREATE TYPE "booking"."WaitlistStatus" AS ENUM ('WAITING', 'NOTIFIED', 'EXPIRED', 'CONVERTED');

-- CreateTable
CREATE TABLE "booking"."Booking" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "stationId" UUID NOT NULL,
    "startTime" TIMESTAMPTZ NOT NULL,
    "endTime" TIMESTAMPTZ NOT NULL,
    "status" "booking"."BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "gracePeriodEnd" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking"."WaitlistEntry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "stationId" UUID NOT NULL,
    "connectorType" "station"."ConnectorType",
    "position" INTEGER NOT NULL,
    "status" "booking"."WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "notifiedAt" TIMESTAMPTZ,
    "expiresAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Booking_userId_status_idx" ON "booking"."Booking"("userId", "status");

-- CreateIndex
CREATE INDEX "Booking_connectorId_startTime_endTime_idx" ON "booking"."Booking"("connectorId", "startTime", "endTime");

-- CreateIndex
CREATE INDEX "Booking_status_gracePeriodEnd_idx" ON "booking"."Booking"("status", "gracePeriodEnd");

-- CreateIndex
CREATE INDEX "WaitlistEntry_stationId_status_position_idx" ON "booking"."WaitlistEntry"("stationId", "status", "position");
