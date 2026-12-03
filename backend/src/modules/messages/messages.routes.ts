import { Router } from 'express';
import { z } from 'zod';
import { auth, authenticate } from '../auth/auth.middleware';
import { sendConversationText } from './messages.service';

export const messagesRouter = Router();

const params = z.object({ id: z.string().uuid() });
const body = z.object({ text: z.string().trim().min(1).max(4096) });

messagesRouter.post('/conversations/:id/messages', authenticate, async (req, res) => {
  const { tenantId, userId } = auth(req);
  const { id } = params.parse(req.params);
  const { text } = body.parse(req.body);
  const message = await sendConversationText({
    tenantId,
    conversationId: id,
    text,
    sender: 'AGENT',
    userId,
  });
  res.status(201).json(message);
});
