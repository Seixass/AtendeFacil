import type { RequestHandler } from 'express';
import type { Role } from '../../generated/prisma/client';
import { forbidden, unauthorized } from '../../shared/errors';
import { getPrisma } from '../../shared/prisma';
import { ACCESS_COOKIE } from './cookies';
import { verifyAccessToken } from './tokens';

/**
 * Autentica a requisição e define `req.auth`.
 * O papel é lido do banco a cada requisição: remover alguém da empresa vale imediatamente.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const token: string | undefined = req.cookies?.[ACCESS_COOKIE] ?? bearer;
  if (!token) throw unauthorized();

  const { userId, tenantId } = verifyAccessToken(token);
  const membership = await getPrisma().membership.findUnique({
    where: { userId_tenantId: { userId, tenantId } },
    select: { role: true },
  });
  if (!membership) throw unauthorized('Sessão inválida');

  req.auth = { userId, tenantId, role: membership.role };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) throw unauthorized();
    if (!roles.includes(req.auth.role)) throw forbidden('Permissão insuficiente');
    next();
  };

/** Acesso ao contexto autenticado com garantia de tipo. */
export function auth(req: Express.Request) {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
