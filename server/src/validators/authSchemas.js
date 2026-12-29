import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name must be 80 characters or fewer'),
  email: z.string().trim().email('Enter a valid email address').max(254, 'Email must be 254 characters or fewer'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be 128 characters or fewer'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Password is required').max(128),
});

export const googleSubjectPattern = /^[\x21-\x7E]{1,255}$/;
export const googleStartSchema = z.strictObject({
  intent: z.enum(['login', 'register']),
  returnTo: z.string().max(512).optional(),
});

export const googleLinkStartSchema = z.strictObject({});
export const googleLinkConfirmSchema = z.strictObject({
  confirmed: z.literal(true),
  password: loginSchema.shape.password,
});
