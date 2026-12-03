import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../shared/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors';
import { auth, authenticate, requireRole } from '../auth/auth.middleware';
import { emailSchema, passwordSchema } from '../auth/auth.schemas';
import { hashPassword } from '../auth/password';

export const usersRouter = Router();

usersRouter.use('/users', authenticate);

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(['ADMIN', 'AGENT']).default('AGENT'),
});

const idParam = z.object({ id: z.string().uuid() });

// Todas as consultas filtram por `tenantId` do contexto autenticado, nunca do cliente.
usersRouter.get('/users', async (req, res) => {
  const { tenantId } = auth(req);
  const members = await getPrisma().membership.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
  res.json({
    users: members.map((m) => ({
      membershipId: m.id,
      role: m.role,
      createdAt: m.createdAt,
      ...m.user,
    })),
  });
});

usersRouter.post('/users', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const { tenantId, role: actorRole } = auth(req);
  const input = createSchema.parse(req.body);
  if (input.role === 'ADMIN' && actorRole !== 'OWNER') {
    throw forbidden('Apenas o proprietário pode criar administradores');
  }
  const prisma = getPrisma();
  if (await prisma.user.findUnique({ where: { email: input.email } })) {
    throw conflict('E-mail já cadastrado');
  }
  const passwordHash = await hashPassword(input.password);
  try {
    const membership = await prisma.membership.create({
      data: {
        role: input.role,
        tenant: { connect: { id: tenantId } },
        user: { create: { name: input.name, email: input.email, passwordHash } },
      },
      select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } },
    });
    res
      .status(201)
      .json({ membershipId: membership.id, role: membership.role, ...membership.user });
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') throw conflict('E-mail já cadastrado');
    throw err;
  }
});

usersRouter.delete('/users/:id', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const { tenantId, userId, role: actorRole } = auth(req);
  const { id } = idParam.parse(req.params);
  const prisma = getPrisma();

  // `tenantId` no filtro: membership de outra empresa é indistinguível de inexistente.
  const target = await prisma.membership.findFirst({ where: { id, tenantId } });
  if (!target) throw notFound('Usuário não encontrado');
  if (target.userId === userId) throw badRequest('Você não pode remover a si mesmo');
  if (target.role === 'OWNER') throw forbidden('O proprietário não pode ser removido');
  if (target.role === 'ADMIN' && actorRole !== 'OWNER') {
    throw forbidden('Apenas o proprietário pode remover administradores');
  }

  await prisma.$transaction([
    prisma.membership.delete({ where: { id: target.id } }),
    prisma.refreshToken.updateMany({
      where: { userId: target.userId, tenantId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  res.status(204).end();
});
