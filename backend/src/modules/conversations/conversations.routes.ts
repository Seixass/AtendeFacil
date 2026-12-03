import { Router } from 'express';
import { z } from 'zod';
import { cursorSchema } from '../../shared/cursor';
import { forbidden } from '../../shared/errors';
import { auth, authenticate } from '../auth/auth.middleware';
import * as service from './conversations.service';

export const conversationsRouter = Router();
conversationsRouter.use('/conversations', authenticate);

const idParam = z.object({ id: z.string().uuid() });
const listQuery = z.object({
  status: z.enum(['BOT', 'WAITING_AGENT', 'WITH_AGENT', 'CLOSED']).optional(),
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
const messagesQuery = z.object({
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

conversationsRouter.get('/conversations', async (req, res) => {
  res.json(await service.listConversations(auth(req).tenantId, listQuery.parse(req.query)));
});

conversationsRouter.get('/conversations/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await service.getConversation(auth(req).tenantId, id));
});

conversationsRouter.get('/conversations/:id/messages', async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await service.listMessages(auth(req).tenantId, id, messagesQuery.parse(req.query)));
});

/** Assume a conversa. Body opcional `{ userId }`: só OWNER/ADMIN podem atribuir a outra pessoa. */
conversationsRouter.post('/conversations/:id/assign', async (req, res) => {
  const { tenantId, userId, role } = auth(req);
  const { id } = idParam.parse(req.params);
  const { userId: target } = z
    .object({ userId: z.string().uuid().optional() })
    .parse(req.body ?? {});
  if (target && target !== userId && role === 'AGENT') {
    throw forbidden('Atendentes só podem assumir conversas para si');
  }
  res.json(await service.assignConversation(tenantId, id, target ?? userId));
});

conversationsRouter.post('/conversations/:id/release', async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await service.releaseConversation(auth(req).tenantId, id));
});

conversationsRouter.post('/conversations/:id/close', async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await service.closeConversation(auth(req).tenantId, id));
});
