import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../shared/prisma';
import { notFound } from '../../shared/errors';
import { auth, authenticate, requireRole } from '../auth/auth.middleware';

export const tenantsRouter = Router();

tenantsRouter.use('/tenants', authenticate);

const select = { id: true, name: true, slug: true, createdAt: true } as const;

tenantsRouter.get('/tenants/current', async (req, res) => {
  const tenant = await getPrisma().tenant.findUnique({ where: { id: auth(req).tenantId }, select });
  if (!tenant) throw notFound();
  res.json(tenant);
});

tenantsRouter.patch('/tenants/current', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
  const tenant = await getPrisma().tenant.update({
    where: { id: auth(req).tenantId },
    data: { name },
    select,
  });
  res.json(tenant);
});
