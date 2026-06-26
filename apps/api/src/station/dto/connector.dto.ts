import { z } from 'zod';

const ConnectorTypeEnum = z.enum(['AC_TYPE_2', 'DC_CCS2', 'DC_CHADEMO']);
const PricingTierEnum = z.enum(['AC_STANDARD', 'DC_FAST', 'DC_ULTRA']);
const ConnectorStatusEnum = z.enum([
  'AVAILABLE',
  'OCCUPIED',
  'RESERVED',
  'MAINTENANCE',
  'OFFLINE',
  'FAULTED',
]);

export const CreateConnectorDto = z.object({
  connectorType: ConnectorTypeEnum,
  powerKw: z.number().positive(),
  pricingTier: PricingTierEnum,
  status: ConnectorStatusEnum.optional(),
  ocppConnectorId: z.number().int().positive().optional(),
  chargePointId: z.string().max(100).optional(),
});

export type CreateConnectorDtoType = z.infer<typeof CreateConnectorDto>;

export const UpdateConnectorDto = z.object({
  connectorType: ConnectorTypeEnum.optional(),
  powerKw: z.number().positive().optional(),
  pricingTier: PricingTierEnum.optional(),
  status: ConnectorStatusEnum.optional(),
  ocppConnectorId: z.number().int().positive().optional(),
  chargePointId: z.string().max(100).optional(),
});

export type UpdateConnectorDtoType = z.infer<typeof UpdateConnectorDto>;
