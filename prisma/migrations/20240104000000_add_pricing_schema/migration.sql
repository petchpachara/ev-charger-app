-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "pricing";

-- CreateEnum
CREATE TYPE "pricing"."PaymentStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "pricing"."PricingConfig" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "connectorType" VARCHAR(50) NOT NULL,
    "pricingTier" VARCHAR(50) NOT NULL,
    "peakRatePerKwh" DOUBLE PRECISION NOT NULL,
    "offPeakRatePerKwh" DOUBLE PRECISION NOT NULL,
    "peakHoursStart" VARCHAR(5) NOT NULL,
    "peakHoursEnd" VARCHAR(5) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing"."Payment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "energyCost" DOUBLE PRECISION NOT NULL,
    "idleFee" DOUBLE PRECISION NOT NULL,
    "status" "pricing"."PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "providerRef" VARCHAR(200),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing"."Invoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "paymentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "invoiceNumber" VARCHAR(30) NOT NULL,
    "energyKwh" DOUBLE PRECISION NOT NULL,
    "durationMinutes" DOUBLE PRECISION NOT NULL,
    "ratePerKwh" DOUBLE PRECISION NOT NULL,
    "energyCost" DOUBLE PRECISION NOT NULL,
    "idleFee" DOUBLE PRECISION NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PricingConfig_pricingTier_isActive_idx" ON "pricing"."PricingConfig"("pricingTier", "isActive");

-- CreateIndex
CREATE INDEX "Payment_userId_createdAt_idx" ON "pricing"."Payment"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "pricing"."Payment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON "pricing"."Invoice"("invoiceNumber");

-- CreateIndex
CREATE INDEX "Invoice_userId_issuedAt_idx" ON "pricing"."Invoice"("userId", "issuedAt");

-- AddForeignKey
ALTER TABLE "pricing"."Invoice" ADD CONSTRAINT "Invoice_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "pricing"."Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
