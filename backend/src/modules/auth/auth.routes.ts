import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getEnv } from '../../config/env';
import { getPrisma } from '../../shared/prisma';
import { notFound, unauthorized } from '../../shared/errors';
import { auth, authenticate } from './auth.middleware';
import { loginSchema, registerSchema } from './auth.schemas';
import * as service from './auth.service';
import { REFRESH_COOKIE, clearSessionCookies, setSessionCookies } from './cookies';

export const authRouter = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => getEnv().NODE_ENV === 'test',
  message: { error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente mais tarde.' } },
});

const publicSession = (s: service.Session) => ({ user: s.user, tenant: s.tenant, role: s.role });

authRouter.post('/auth/register', limiter, async (req, res) => {
  const session = await service.register(registerSchema.parse(req.body));
  setSessionCookies(res, session.accessToken, session.refreshToken);
  res.status(201).json(publicSession(session));
});

authRouter.post('/auth/login', limiter, async (req, res) => {
  const session = await service.login(loginSchema.parse(req.body));
  setSessionCookies(res, session.accessToken, session.refreshToken);
  res.json(publicSession(session));
});

authRouter.post('/auth/refresh', limiter, async (req, res) => {
  const raw: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof raw !== 'string') throw unauthorized();
  try {
    const session = await service.refresh(raw);
    setSessionCookies(res, session.accessToken, session.refreshToken);
    res.json(publicSession(session));
  } catch (err) {
    clearSessionCookies(res);
    throw err;
  }
});

authRouter.post('/auth/logout', async (req, res) => {
  const raw: unknown = req.cookies?.[REFRESH_COOKIE];
  await service.logout(typeof raw === 'string' ? raw : undefined);
  clearSessionCookies(res);
  res.status(204).end();
});

authRouter.get('/auth/me', authenticate, async (req, res) => {
  const { userId, tenantId, role } = auth(req);
  const prisma = getPrisma();
  const [user, tenant] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    }),
  ]);
  if (!user || !tenant) throw notFound();
  res.json({ user, tenant, role });
});
