import type { CookieOptions, Response } from 'express';
import { getEnv } from '../../config/env';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS } from './tokens';

export const ACCESS_COOKIE = 'af_access';
export const REFRESH_COOKIE = 'af_refresh';
// O refresh só trafega nas rotas de /auth.
const REFRESH_PATH = '/auth';

function base(): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: getEnv().NODE_ENV === 'production' };
}

export function setSessionCookies(res: Response, access: string, refresh: string) {
  res.cookie(ACCESS_COOKIE, access, { ...base(), path: '/', maxAge: ACCESS_TTL_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, {
    ...base(),
    path: REFRESH_PATH,
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: REFRESH_PATH });
}
