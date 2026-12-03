import { randomBytes } from 'node:crypto';
import type { Role } from '../../generated/prisma/client';
import { getPrisma } from '../../shared/prisma';
import { conflict, forbidden, unauthorized } from '../../shared/errors';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './password';
import { REFRESH_TTL_SECONDS, generateRefreshToken, hashToken, signAccessToken } from './tokens';

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; email: string };
  tenant: { id: string; name: string; slug: string };
  role: Role;
}

const slugify = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'empresa';

async function issueSession(userId: string, tenantId: string): Promise<Session> {
  const prisma = getPrisma();
  const membership = await prisma.membership.findUnique({
    where: { userId_tenantId: { userId, tenantId } },
    include: { user: true, tenant: true },
  });
  if (!membership) throw forbidden('Usuário não pertence à empresa');

  const refreshToken = generateRefreshToken();
  await prisma.refreshToken.create({
    data: {
      userId,
      tenantId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
    },
  });

  return {
    accessToken: signAccessToken(userId, tenantId),
    refreshToken,
    user: { id: membership.user.id, name: membership.user.name, email: membership.user.email },
    tenant: {
      id: membership.tenant.id,
      name: membership.tenant.name,
      slug: membership.tenant.slug,
    },
    role: membership.role,
  };
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
  companyName: string;
}): Promise<Session> {
  const prisma = getPrisma();
  if (await prisma.user.findUnique({ where: { email: input.email } })) {
    throw conflict('E-mail já cadastrado');
  }
  const passwordHash = await hashPassword(input.password);
  const slug = `${slugify(input.companyName)}-${randomBytes(3).toString('hex')}`;

  try {
    const { user, tenant } = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash },
      });
      const tenant = await tx.tenant.create({ data: { name: input.companyName, slug } });
      await tx.membership.create({ data: { userId: user.id, tenantId: tenant.id, role: 'OWNER' } });
      return { user, tenant };
    });
    return await issueSession(user.id, tenant.id);
  } catch (err) {
    // Corrida entre dois cadastros com o mesmo e-mail.
    if ((err as { code?: string }).code === 'P2002') throw conflict('E-mail já cadastrado');
    throw err;
  }
}

export async function login(input: {
  email: string;
  password: string;
  tenantId?: string;
}): Promise<Session> {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { memberships: { orderBy: { createdAt: 'asc' } } },
  });
  if (!user) {
    await verifyAgainstDummy(input.password);
    throw unauthorized('E-mail ou senha inválidos');
  }
  if (!(await verifyPassword(user.passwordHash, input.password))) {
    throw unauthorized('E-mail ou senha inválidos');
  }
  const membership = input.tenantId
    ? user.memberships.find((m) => m.tenantId === input.tenantId)
    : user.memberships[0];
  if (!membership) throw forbidden('Usuário sem acesso a nenhuma empresa');
  return issueSession(user.id, membership.tenantId);
}

/** Rotaciona o refresh token. Reuso de token já revogado derruba todas as sessões do usuário. */
export async function refresh(rawToken: string): Promise<Session> {
  const prisma = getPrisma();
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });
  if (!stored) throw unauthorized('Sessão inválida');

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Sessão inválida');
  }
  if (stored.expiresAt <= new Date()) throw unauthorized('Sessão expirada');

  // Apenas uma requisição concorrente consegue revogar; as demais falham.
  const revoked = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (revoked.count !== 1) throw unauthorized('Sessão inválida');

  try {
    return await issueSession(stored.userId, stored.tenantId);
  } catch {
    throw unauthorized('Sessão inválida');
  }
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await getPrisma().refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
