import { WhatsAppApiError, sendTextMessage } from '../../integrations/whatsapp/cloud-api';
import { decryptSecret } from '../../shared/crypto';
import { AppError, conflict, notFound } from '../../shared/errors';
import { publishTenantEvent } from '../../shared/events';
import { logger } from '../../shared/logger';
import { getPrisma } from '../../shared/prisma';

export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface SendTextInput {
  tenantId: string;
  conversationId: string;
  text: string;
  sender: 'AGENT' | 'AUTOMATION';
  /** Atendente que enviou (quando sender = AGENT). */
  userId?: string;
}

/**
 * Envia texto livre numa conversa. Só é permitido dentro da janela de 24h após a última
 * mensagem do contato; fora dela seria necessário um template aprovado (não implementado).
 */
export async function sendConversationText(input: SendTextInput) {
  const prisma = getPrisma();
  // Filtra por tenant: conversa de outra empresa equivale a inexistente.
  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, tenantId: input.tenantId },
    include: { contact: true, phoneNumber: { include: { whatsappAccount: true } } },
  });
  if (!conversation) throw notFound('Conversa não encontrada');
  if (conversation.status === 'CLOSED') throw conflict('Conversa encerrada');
  if (!conversation.phoneNumber.isActive) throw conflict('Número de WhatsApp inativo');

  const lastInbound = conversation.lastInboundAt;
  if (!lastInbound || Date.now() - lastInbound.getTime() >= SERVICE_WINDOW_MS) {
    throw new AppError(
      422,
      'WINDOW_CLOSED',
      'Fora da janela de atendimento de 24h. Só é possível enviar um modelo de mensagem aprovado.',
    );
  }

  const accessToken = decryptSecret(conversation.phoneNumber.whatsappAccount.accessTokenCipher);

  const message = await prisma.message.create({
    data: {
      tenantId: input.tenantId,
      conversationId: conversation.id,
      direction: 'OUTBOUND',
      sender: input.sender,
      type: 'TEXT',
      body: input.text,
      status: 'QUEUED',
      sentById: input.sender === 'AGENT' ? (input.userId ?? null) : null,
    },
  });

  try {
    const { waMessageId } = await sendTextMessage({
      phoneNumberId: conversation.phoneNumber.metaPhoneNumberId,
      accessToken,
      // Contato sem telefone (usuário com nome de usuário): responde pelo BSUID.
      ...(conversation.contact.waId
        ? { to: conversation.contact.waId }
        : { recipient: conversation.contact.bsuid ?? undefined }),
      body: input.text,
    });
    const [sent] = await prisma.$transaction([
      prisma.message.update({ where: { id: message.id }, data: { status: 'SENT', waMessageId } }),
      prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: new Date(),
          ...(input.sender === 'AGENT' && conversation.status !== 'WITH_AGENT'
            ? { status: 'WITH_AGENT' as const, assignedToId: input.userId ?? null }
            : {}),
        },
      }),
    ]);
    publishTenantEvent(input.tenantId, {
      type: 'message.created',
      conversationId: conversation.id,
      messageId: sent.id,
    });
    return sent;
  } catch (err) {
    const apiErr = err instanceof WhatsAppApiError ? err : undefined;
    logger.error({ err, messageId: message.id }, 'Falha ao enviar mensagem pelo WhatsApp');
    await prisma.message.update({
      where: { id: message.id },
      data: {
        status: 'FAILED',
        errorCode: apiErr?.code ?? null,
        errorMessage: (apiErr?.message ?? 'Erro desconhecido').slice(0, 500),
      },
    });
    throw new AppError(
      502,
      'WHATSAPP_SEND_FAILED',
      'Não foi possível enviar a mensagem pelo WhatsApp',
      {
        messageId: message.id,
      },
    );
  }
}
