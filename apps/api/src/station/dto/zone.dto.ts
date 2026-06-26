import { z } from 'zod';

export const CreateZoneDto = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
});

export type CreateZoneDtoType = z.infer<typeof CreateZoneDto>;

export const AssignStationToZoneDto = z.object({
  zoneId: z.string().uuid(),
});

export type AssignStationToZoneDtoType = z.infer<typeof AssignStationToZoneDto>;
