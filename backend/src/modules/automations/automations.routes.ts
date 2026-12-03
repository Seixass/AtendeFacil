import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client';
import { notFound } from '../../shared/errors';
import { getPrisma } from '../../shared/prisma';
import { auth, authenticate, requireRole } from '../auth/auth.middleware';
import { createAutomationSchema, updateAutomationSchema } from './automation.schemas';

export const automationsRouter = Router();
automationsRouter.use('/automations', authenticate);

const idParam = z.object({ id: z.string().uuid() });
const write = requireRole('OWNER', 'ADMIN');

automationsRouter.get('/automations', async (req, res) => {
  const automations = await getPrisma().automation.findMany({
    where: { tenantId: auth(req).tenantId },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });
  res.json({ automations });
});

/** Últimas execuções (declarada antes de `/:id`). */
automationsRouter.get('/automations/executions', async (req, res) => {
  const executions = await getPrisma().automationExecution.findMany({
    where: { tenantId: auth(req).tenantId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      status: true,
      error: true,
      createdAt: true,
      conversationId: true,
      automation: { select: { id: true, name: true } },
    },
  });
  res.json({ executions });
});

automationsRouter.post('/automations', write, async (req, res) => {
  const { tenantId } = auth(req);
  const input = createAutomationSchema.parse(req.body);
  const automation = await getPrisma().automation.create({
    data: {
      tenantId,
      name: input.name,
      isActive: input.isActive,
      trigger: input.trigger,
      triggerValue: input.trigger === 'KEYWORD' ? input.triggerValue : null,
      priority: input.priority,
      actions: input.actions as Prisma.InputJsonValue,
    },
  });
  res.status(201).json(automation);
});

automationsRouter.get('/automations/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const automation = await getPrisma().automation.findFirst({
    where: { id, tenantId: auth(req).tenantId },
  });
  if (!automation) throw notFound('Automação não encontrada');
  res.json(automation);
});

automationsRouter.patch('/automations/:id', write, async (req, res) => {
  const { tenantId } = auth(req);
  const { id } = idParam.parse(req.params);
  const input = updateAutomationSchema.parse(req.body);
  const prisma = getPrisma();
  const data: Prisma.AutomationUpdateManyMutationInput = {
    ...(input.name !== undefined && { name: input.name }),
    ...(input.isActive !== undefined && { isActive: input.isActive }),
    ...(input.priority !== undefined && { priority: input.priority }),
    ...(input.actions !== undefined && { actions: input.actions as Prisma.InputJsonValue }),
    ...(input.trigger !== undefined && {
      trigger: input.trigger,
      triggerValue: input.trigger === 'KEYWORD' ? (input.triggerValue ?? null) : null,
    }),
  };
  const result = await prisma.automation.updateMany({ where: { id, tenantId }, data });
  if (result.count === 0) throw notFound('Automação não encontrada');
  res.json(await prisma.automation.findFirstOrThrow({ where: { id, tenantId } }));
});

automationsRouter.delete('/automations/:id', write, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const result = await getPrisma().automation.deleteMany({
    where: { id, tenantId: auth(req).tenantId },
  });
  if (result.count === 0) throw notFound('Automação não encontrada');
  res.status(204).end();
});
