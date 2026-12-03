import type { ConversationStatus } from '../../generated/prisma/client';
import { type Cursor, encodeCursor } from '../../shared/cursor';
import { badRequest, conflict, notFound } from '../../shared/errors';
import { publishTenantEvent } from '../../shared/events';
import { getPrisma } from '../../shared/prisma';

const conversationSelect = {
  id: true,
  status: true,
  lastMessageAt: true,
  lastInboundAt: true,
  createdAt: true,
  assignedTo: { select: { id: true, name: true } },
  contact: { select: { id: true, waId: true, bsuid: true, name: true } },
} as const;

export const messageSelect = {
  id: true,
  direction: true,
  sender: true,
  type: true,
  body: true,
  status: true,
  errorCode: true,
  errorMessage: true,
  createdAt: true,
} as const;

export async function listConversations(
  tenantId: string,
  opts: { status?: ConversationStatus; cursor?: Cursor; limit: number },
) {
  const rows = await getPrisma().conversation.findMany({
    where: {
      tenantId,
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.cursor
        ? {
            OR: [
              { lastMessageAt: { lt: opts.cursor.date } },
              { lastMessageAt: opts.cursor.date, id: { lt: opts.cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
    take: opts.limit,
    select: {
      ...conversationSelect,
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: messageSelect },
    },
  });
  const conversations = rows.map(({ messages, ...c }) => ({
    ...c,
    lastMessage: messages[0] ?? null,
  }));
  const last = conversations.at(-1);
  return {
    conversations,
    nextCursor:
      conversations.length === opts.limit && last
        ? encodeCursor(last.lastMessageAt, last.id)
        : null,
  };
}

export async function getConversation(tenantId: string, id: string) {
  const conversation = await getPrisma().conversation.findFirst({
    where: { id, tenantId },
    select: conversationSelect,
  });
  if (!conversation) throw notFound('Conversa não encontrada');
  return conversation;
}

export async function listMessages(
  tenantId: string,
  conversationId: string,
  opts: { cursor?: Cursor; limit: number },
) {
  await getConversation(tenantId, conversationId);
  const rows = await getPrisma().message.findMany({
    where: {
      tenantId,
      conversationId,
      ...(opts.cursor
        ? {
            OR: [
              { createdAt: { lt: opts.cursor.date } },
              { createdAt: opts.cursor.date, id: { lt: opts.cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: opts.limit,
    select: messageSelect,
  });
  const oldest = rows.at(-1);
  return {
    // Ordem cronológica para exibição
    messages: rows.reverse(),
    nextCursor:
      rows.length === opts.limit && oldest ? encodeCursor(oldest.createdAt, oldest.id) : null,
  };
}

async function transition(
  tenantId: string,
  id: string,
  data: { status: ConversationStatus; assignedToId: string | null },
) {
  const conversation = await getConversation(tenantId, id);
  if (conversation.status === 'CLOSED') throw conflict('Conversa encerrada');
  // `tenantId` no where: nunca altera conversa de outra empresa.
  await getPrisma().conversation.updateMany({ where: { id, tenantId }, data });
  publishTenantEvent(tenantId, { type: 'conversation.updated', conversationId: id });
  return getConversation(tenantId, id);
}

/** Atendente assume a conversa (encaminhamento humano). */
export async function assignConversation(tenantId: string, id: string, userId: string) {
  const member = await getPrisma().membership.findUnique({
    where: { userId_tenantId: { userId, tenantId } },
  });
  if (!member) throw badRequest('Usuário não pertence à empresa');
  return transition(tenantId, id, { status: 'WITH_AGENT', assignedToId: userId });
}

/** Devolve a conversa ao atendimento automático. */
export const releaseConversation = (tenantId: string, id: string) =>
  transition(tenantId, id, { status: 'BOT', assignedToId: null });

/** Sinaliza que o cliente aguarda um atendente humano (usado também pelas automações). */
export const requestHuman = (tenantId: string, id: string) =>
  transition(tenantId, id, { status: 'WAITING_AGENT', assignedToId: null });

export async function closeConversation(tenantId: string, id: string) {
  const conversation = await getConversation(tenantId, id);
  if (conversation.status === 'CLOSED') throw conflict('Conversa já encerrada');
  await getPrisma().conversation.updateMany({
    where: { id, tenantId },
    data: { status: 'CLOSED', assignedToId: null, closedAt: new Date() },
  });
  publishTenantEvent(tenantId, { type: 'conversation.updated', conversationId: id });
  return getConversation(tenantId, id);
}
