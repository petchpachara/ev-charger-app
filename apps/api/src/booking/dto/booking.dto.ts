import { z } from 'zod';

export const CreateBookingDto = z.object({
  connectorId: z.string().uuid(),
  startSlot: z.string().datetime(),
  slotCount: z.number().int().min(1).max(3),
});

export type CreateBookingDtoType = z.infer<typeof CreateBookingDto>;

export const ListBookingsQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListBookingsQueryDtoType = z.infer<typeof ListBookingsQueryDto>;
