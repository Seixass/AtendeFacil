import { z } from 'zod';

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(8, 'A senha deve ter ao menos 8 caracteres').max(128);

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password,
  companyName: z.string().trim().min(2).max(100),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
  tenantId: z.string().uuid().optional(),
});

export { email as emailSchema, password as passwordSchema };
