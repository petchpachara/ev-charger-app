import { z } from 'zod';

export const JoinWaitlistDto = z.object({
  stationId: z.string().uuid(),
  connectorType: z.enum(['AC_TYPE_2', 'DC_CCS2', 'DC_CHADEMO']).optional(),
});

export type JoinWaitlistDtoType = z.infer<typeof JoinWaitlistDto>;
