import { z } from 'zod';

export const CreateStationDto = z.object({
  name: z.string().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().max(500).optional(),
  operatingHoursStart: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Must be HH:MM format')
    .optional(),
  operatingHoursEnd: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Must be HH:MM format')
    .optional(),
  facilities: z.array(z.string()).optional(),
});

export type CreateStationDtoType = z.infer<typeof CreateStationDto>;

export const UpdateStationDto = z.object({
  name: z.string().min(1).max(200).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  address: z.string().max(500).optional(),
  operatingHoursStart: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Must be HH:MM format')
    .optional(),
  operatingHoursEnd: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Must be HH:MM format')
    .optional(),
  facilities: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateStationDtoType = z.infer<typeof UpdateStationDto>;
