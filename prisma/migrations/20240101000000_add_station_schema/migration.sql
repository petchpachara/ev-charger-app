-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "station";

-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum: ConnectorType
CREATE TYPE "station"."ConnectorType" AS ENUM ('AC_TYPE_2', 'DC_CCS2', 'DC_CHADEMO');

-- CreateEnum: PricingTier
CREATE TYPE "station"."PricingTier" AS ENUM ('AC_STANDARD', 'DC_FAST', 'DC_ULTRA');

-- CreateEnum: ConnectorStatus
CREATE TYPE "station"."ConnectorStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE', 'OFFLINE', 'FAULTED');

-- CreateTable: Station
CREATE TABLE "station"."Station" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(200) NOT NULL,
    "location" geometry(Point, 4326) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "address" TEXT,
    "operatingHoursStart" VARCHAR(5),
    "operatingHoursEnd" VARCHAR(5),
    "facilities" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "operatorId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Connector
CREATE TABLE "station"."Connector" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "stationId" UUID NOT NULL,
    "connectorType" "station"."ConnectorType" NOT NULL,
    "powerKw" DOUBLE PRECISION NOT NULL,
    "pricingTier" "station"."PricingTier" NOT NULL,
    "status" "station"."ConnectorStatus" NOT NULL DEFAULT 'AVAILABLE',
    "ocppConnectorId" INTEGER,
    "chargePointId" VARCHAR(100),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Connector_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Zone
CREATE TABLE "station"."Zone" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StationZone
CREATE TABLE "station"."StationZone" (
    "stationId" UUID NOT NULL,
    "zoneId" UUID NOT NULL,

    CONSTRAINT "StationZone_pkey" PRIMARY KEY ("stationId", "zoneId")
);

-- CreateIndex: GIST index on Station.location for spatial queries
CREATE INDEX "Station_location_idx" ON "station"."Station" USING GIST ("location");

-- CreateIndex: Station.isActive
CREATE INDEX "Station_isActive_idx" ON "station"."Station" ("isActive");

-- CreateIndex: Connector.stationId
CREATE INDEX "Connector_stationId_idx" ON "station"."Connector" ("stationId");

-- CreateIndex: Connector.status
CREATE INDEX "Connector_status_idx" ON "station"."Connector" ("status");

-- CreateIndex: Connector compound (chargePointId, ocppConnectorId)
CREATE INDEX "Connector_chargePointId_ocppConnectorId_idx" ON "station"."Connector" ("chargePointId", "ocppConnectorId");

-- CreateIndex: Zone.name unique
CREATE UNIQUE INDEX "Zone_name_key" ON "station"."Zone" ("name");

-- AddForeignKey: Connector → Station
ALTER TABLE "station"."Connector"
    ADD CONSTRAINT "Connector_stationId_fkey"
    FOREIGN KEY ("stationId") REFERENCES "station"."Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: StationZone → Station
ALTER TABLE "station"."StationZone"
    ADD CONSTRAINT "StationZone_stationId_fkey"
    FOREIGN KEY ("stationId") REFERENCES "station"."Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: StationZone → Zone
ALTER TABLE "station"."StationZone"
    ADD CONSTRAINT "StationZone_zoneId_fkey"
    FOREIGN KEY ("zoneId") REFERENCES "station"."Zone"("id") ON DELETE CASCADE ON UPDATE CASCADE;
