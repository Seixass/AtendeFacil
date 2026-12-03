import type { MessageStatus, MessageType, Prisma } from '../../generated/prisma/client';
import type {
  InboundMessage,
  ParsedWebhook,
  StatusUpdate,
} from '../../integrations/whatsapp/message-parser';
import { publishTenantEvent } from '../../shared/events';
import { logger } from '../../shared/logger';
import { getPrisma } from '../../shared/prisma';

export interface InboundResult {
  tenantId: string;
  conversationId: string;
  messageId: string;
  /** Primeira mensagem do contato nesta conversa. */
  isFirstMessage: boolean;
}

type Outcome = { tenantId?: string; ignored?: boolean; inbound?: InboundResult };

/** Gancho opcional para reagir a mensagens recebidas (ex.: motor de automação, FASE 5). */
export type InboundListener = (result: InboundResult, message: InboundMessage) => Promise<void>;
let inboundListener: InboundListener | undefined;
export const setInboundListener = (fn: InboundListener | undefined) => {
  inboundListener = fn;
};

const MESSAGE_TYPES: Record<string, MessageType> = {
  text: 'TEXT',
  image: 'IMAGE',
  audio: 'AUDIO',
  video: 'VIDEO',
  document: 'DOCUMENT',
  interactive: 'INTERACTIVE',
};

const STATUS_MAP: Record<string, MessageStatus> = {
  sent: 'SENT',
  delivered: 'DELIVERED',
  read: 'READ',
  failed: 'FAILED',
};
const RANK: Partial<Record<MessageStatus, number>> = {
  QUEUED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === 'P2002';

function toDate(ts: string | number | undefined): Date {
  const n = Number(ts);
  const d = Number.isFinite(n) && n > 0 ? new Date(n * 1000) : new Date();
  return d.getTime() > Date.now() ? new Date() : d;
}

/** Garante processamento único por evento (idempotência) e registra o resultado. */
async function runOnce(
  idempotencyKey: string,
  eventType: string,
  payload: object,
  work: () => Promise<Outcome>,
): Promise<Outcome | 'duplicate'> {
  const prisma = getPrisma();
  let eventId: string;
  try {
    eventId = (
      await prisma.webhookEvent.create({
        data: { idempotencyKey, eventType, payload: payload as object },
        select: { id: true },
      })
    ).id;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const existing = await prisma.webhookEvent.findUnique({ where: { idempotencyKey } });
    // Reentrega de evento já tratado é descartada; falhas anteriores são reprocessadas.
    if (!existing || existing.status === 'PROCESSED' || existing.status === 'IGNORED') {
      return 'duplicate';
    }
    eventId = existing.id;
  }

  try {
    const outcome = await work();
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        tenantId: outcome.tenantId ?? null,
        status: outcome.ignored ? 'IGNORED' : 'PROCESSED',
        processedAt: new Date(),
        error: null,
      },
    });
    return outcome;
  } catch (err) {
    logger.error({ err, idempotencyKey }, 'Falha ao processar evento do webhook');
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: 'FAILED',
        error: (err as Error).message.slice(0, 500),
        processedAt: new Date(),
      },
    });
    return { ignored: true };
  }
}

/** Resolve (ou cria) o contato por telefone e/ou BSUID, completando identificadores que faltavam. */
async function resolveContact(
  tx: Prisma.TransactionClient,
  tenantId: string,
  ids: { waId: string | null; bsuid: string | null; name?: string },
) {
  const conditions = [
    ...(ids.waId ? [{ waId: ids.waId }] : []),
    ...(ids.bsuid ? [{ bsuid: ids.bsuid }] : []),
  ];
  const matches = await tx.contact.findMany({ where: { tenantId, OR: conditions } });
  const byPhone = ids.waId ? matches.find((c) => c.waId === ids.waId) : undefined;
  const byBsuid = ids.bsuid ? matches.find((c) => c.bsuid === ids.bsuid) : undefined;
  const contact = byPhone ?? byBsuid;

  if (!contact) {
    return tx.contact.create({
      data: { tenantId, waId: ids.waId, bsuid: ids.bsuid, name: ids.name },
    });
  }
  // Só completa um identificador se nenhum OUTRO contato já o possui (evita violar a unicidade).
  const ambiguous = matches.length > 1;
  const data: Prisma.ContactUpdateInput = {
    ...(ids.name ? { name: ids.name } : {}),
    ...(!ambiguous && !contact.waId && ids.waId ? { waId: ids.waId } : {}),
    ...(!ambiguous && !contact.bsuid && ids.bsuid ? { bsuid: ids.bsuid } : {}),
  };
  return Object.keys(data).length
    ? tx.contact.update({ where: { id: contact.id }, data })
    : contact;
}

async function processInboundMessage(m: InboundMessage): Promise<Outcome> {
  const prisma = getPrisma();
  const phone = await prisma.phoneNumber.findUnique({
    where: { metaPhoneNumberId: m.phoneNumberId },
  });
  // Número desconhecido ou inativo: não pertence a nenhum tenant ativo.
  if (!phone || !phone.isActive) return { ignored: true };
  const tenantId = phone.tenantId;
  const waId = m.from?.replace(/\D/g, '') || null;
  const bsuid = m.from_user_id ?? null;
  if (!waId && !bsuid) return { tenantId, ignored: true };
  const when = toDate(m.timestamp);

  const attempt = () =>
    prisma.$transaction(async (tx) => {
      const contact = await resolveContact(tx, tenantId, { waId, bsuid, name: m.contactName });
      let conversation = await tx.conversation.findFirst({
        where: {
          tenantId,
          contactId: contact.id,
          phoneNumberId: phone.id,
          status: { not: 'CLOSED' },
        },
      });
      const isFirstMessage = !conversation;
      conversation ??= await tx.conversation.create({
        data: { tenantId, contactId: contact.id, phoneNumberId: phone.id, status: 'BOT' },
      });
      const message = await tx.message.create({
        data: {
          tenantId,
          conversationId: conversation.id,
          direction: 'INBOUND',
          sender: 'CONTACT',
          type: MESSAGE_TYPES[m.type] ?? 'OTHER',
          body: m.text?.body ?? null,
          waMessageId: m.id,
          status: 'RECEIVED',
        },
      });
      // lastMessageAt = hora de recebimento (ordenação). lastInboundAt = horário da mensagem na Meta
      // (base da janela de 24h) e nunca regride: reentrega atrasada não estende a janela.
      const advance = !conversation.lastInboundAt || when > conversation.lastInboundAt;
      await tx.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date(), ...(advance ? { lastInboundAt: when } : {}) },
      });
      return { tenantId, conversationId: conversation.id, messageId: message.id, isFirstMessage };
    });

  // Corrida na criação do contato/conversa (duas mensagens simultâneas do mesmo cliente) gera
  // violação de unicidade: tenta de novo. Se a mensagem já existe, outra execução venceu.
  for (let i = 0; ; i++) {
    try {
      return { tenantId, inbound: await attempt() };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      if (await prisma.message.findUnique({ where: { waMessageId: m.id }, select: { id: true } })) {
        return { tenantId, ignored: true };
      }
      if (i >= 2) throw err;
    }
  }
}

async function processStatus(s: StatusUpdate): Promise<Outcome> {
  const prisma = getPrisma();
  const phone = await prisma.phoneNumber.findUnique({
    where: { metaPhoneNumberId: s.phoneNumberId },
  });
  if (!phone) return { ignored: true };
  const next = STATUS_MAP[s.status];
  if (!next) return { tenantId: phone.tenantId, ignored: true };

  // O filtro por tenant impede que um número atualize mensagens de outra empresa.
  const message = await prisma.message.findFirst({
    where: { waMessageId: s.id, tenantId: phone.tenantId },
  });
  if (!message) return { tenantId: phone.tenantId, ignored: true };

  if (next === 'FAILED') {
    if (message.status === 'DELIVERED' || message.status === 'READ') {
      return { tenantId: phone.tenantId, ignored: true };
    }
    const e = s.errors?.[0];
    await prisma.message.update({
      where: { id: message.id },
      data: {
        status: 'FAILED',
        errorCode: e?.code === undefined ? null : String(e.code),
        errorMessage: (e?.title ?? e?.message ?? null)?.slice(0, 500) ?? null,
      },
    });
  } else {
    // Status só avança (eventos podem chegar fora de ordem).
    if ((RANK[next] ?? 0) <= (RANK[message.status] ?? 0)) {
      return { tenantId: phone.tenantId, ignored: true };
    }
    await prisma.message.update({ where: { id: message.id }, data: { status: next } });
  }
  publishTenantEvent(phone.tenantId, {
    type: 'message.updated',
    conversationId: message.conversationId,
    messageId: message.id,
  });
  return { tenantId: phone.tenantId };
}

/** Ponto de entrada chamado pelo transporte do webhook. */
export async function processWebhook(parsed: ParsedWebhook): Promise<void> {
  for (const m of parsed.messages) {
    const outcome = await runOnce(`msg:${m.id}`, 'message', m, () => processInboundMessage(m));
    if (outcome !== 'duplicate' && outcome.inbound) {
      publishTenantEvent(outcome.inbound.tenantId, {
        type: 'message.created',
        conversationId: outcome.inbound.conversationId,
        messageId: outcome.inbound.messageId,
      });
    }
    if (outcome !== 'duplicate' && outcome.inbound && inboundListener) {
      try {
        await inboundListener(outcome.inbound, m);
      } catch (err) {
        logger.error({ err, messageId: outcome.inbound.messageId }, 'Falha no listener de entrada');
      }
    }
  }
  for (const s of parsed.statuses) {
    await runOnce(`status:${s.id}:${s.status}`, 'status', s, () => processStatus(s));
  }
}
