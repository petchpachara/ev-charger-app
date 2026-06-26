import { z } from 'zod';

export const StartSessionDto = z.object({
  connectorId: z.string().uuid(),
  bookingId: z.string().uuid().optional(),
  targetMode: z.enum(['FULL', 'TARGET_KWH', 'TARGET_MINUTES']).optional(),
  targetValue: z.number().positive().optional(),
});

export type StartSessionDtoType = z.infer<typeof StartSessionDto>;

export const StopSessionParamsDto = z.object({
  id: z.string().uuid(),
});

export type StopSessionParamsDtoType = z.infer<typeof StopSessionParamsDto>;

export const SessionHistoryQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type SessionHistoryQueryDtoType = z.infer<typeof SessionHistoryQueryDto>;
