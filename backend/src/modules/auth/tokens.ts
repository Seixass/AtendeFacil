import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { getEnv } from '../../config/env';
import { unauthorized } from '../../shared/errors';

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

const accessPayload = z.object({ sub: z.string().uuid(), tid: z.string().uuid() });

export function signAccessToken(userId: string, tenantId: string): string {
  return jwt.sign({ tid: tenantId }, getEnv().JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: ACCESS_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): { userId: string; tenantId: string } {
  try {
    const decoded = jwt.verify(token, getEnv().JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    const parsed = accessPayload.parse(decoded);
    return { userId: parsed.sub, tenantId: parsed.tid };
  } catch {
    throw unauthorized('Sessão inválida ou expirada');
  }
}

/** Token de refresh opaco (aleatório). Apenas o hash é persistido. */
export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
