import { z } from 'zod';

export const EstimatePricingDto = z.object({
  pricingTier: z.string().min(1),
  kwh: z.coerce.number().positive(),
});

export type EstimatePricingDtoType = z.infer<typeof EstimatePricingDto>;

export const PaginationDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type PaginationDtoType = z.infer<typeof PaginationDto>;

export const RetryPaymentParamsDto = z.object({
  id: z.string().uuid(),
});

export type RetryPaymentParamsDtoType = z.infer<typeof RetryPaymentParamsDto>;

export const InvoiceParamsDto = z.object({
  id: z.string().uuid(),
});

export type InvoiceParamsDtoType = z.infer<typeof InvoiceParamsDto>;
