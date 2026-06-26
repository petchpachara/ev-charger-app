import { z } from 'zod';

export const RegisterDto = z
  .object({
    email: z.string().email().optional(),
    phone: z
      .string()
      .regex(/^0\d{8,9}$/, 'Invalid phone number format')
      .optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])/,
        'Password must contain uppercase, lowercase, number, and special character',
      ),
    displayName: z.string().max(120).optional(),
  })
  .refine((data) => data.email || data.phone, {
    message: 'Either email or phone must be provided',
    path: ['email'],
  });

export type RegisterDtoType = z.infer<typeof RegisterDto>;

export const LoginDto = z.object({
  identifier: z.string().min(1, 'Identifier is required'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginDtoType = z.infer<typeof LoginDto>;

export const RefreshDto = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export type RefreshDtoType = z.infer<typeof RefreshDto>;
