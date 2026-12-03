import type { InboundMessage } from '../../integrations/whatsapp/message-parser';
import { logger } from '../../shared/logger';
import { getPrisma } from '../../shared/prisma';
import { closeConversation, requestHuman } from '../conversations/conversations.service';
import { sendConversationText } from '../messages/messages.service';
import type { InboundResult } from '../whatsapp/inbound.service';
import { type Action, actionsSchema } from './automation.schemas';
import { pickAutomation } from './automation.matcher';

/** Limite por conversa/hora: evita que um contato force envios em massa. */
export const MAX_EXECUTIONS_PER_CONVERSATION_PER_HOUR = 20;

const renderOptions = (a: Extract<Action, { type: 'send_options' }>) =>
  `${a.text}\n\n${a.options.map((o, i) => `${i + 1}) ${o}`).join('\n')}`;

async function runAction(tenantId: string, conversationId: string, action: Action) {
  const send = (text: string) =>
    sendConversationText({ tenantId, conversationId, text, sender: 'AUTOMATION' });

  switch (action.type) {
    case 'send_message':
      await send(action.text);
      return;
    case 'send_options':
      await send(renderOptions(action));
      return;
    case 'handoff':
      if (action.text) await send(action.text);
      await requestHuman(tenantId, conversationId);
      return;
    case 'close':
      if (action.text) await send(action.text);
      await closeConversation(tenantId, conversationId);
      return;
  }
}

/**
 * Reage a uma mensagem recebida. Só atua em conversas no modo automático (BOT): se um humano
 * assumiu, aguardando atendente ou encerrada, as regras não interferem. Mensagens enviadas pelas
 * próprias automações nunca chegam aqui (o gancho é de mensagens de ENTRADA).
 */
export async function handleInboundMessage(result: InboundResult, message: InboundMessage) {
  const prisma = getPrisma();
  const { tenantId, conversationId } = result;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, tenantId },
    select: { status: true },
  });
  if (conversation?.status !== 'BOT') return;

  const automations = await prisma.automation.findMany({
    where: { tenantId, isActive: true },
  });
  const chosen = pickAutomation(automations, {
    text: message.type === 'text' ? (message.text?.body ?? null) : null,
    isFirstMessage: result.isFirstMessage,
  });
  if (!chosen) return;

  const record = (status: 'SUCCESS' | 'FAILED' | 'SKIPPED', error?: string) =>
    prisma.automationExecution.create({
      data: {
        tenantId,
        automationId: chosen.id,
        conversationId,
        status,
        error: error?.slice(0, 500) ?? null,
      },
    });

  const recent = await prisma.automationExecution.count({
    where: { tenantId, conversationId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_EXECUTIONS_PER_CONVERSATION_PER_HOUR) {
    await record('SKIPPED', 'Limite de execuções por hora atingido');
    return;
  }

  const actions = actionsSchema.safeParse(chosen.actions);
  if (!actions.success) {
    await record('FAILED', 'Ações da automação inválidas');
    return;
  }

  try {
    for (const action of actions.data) await runAction(tenantId, conversationId, action);
    await record('SUCCESS');
  } catch (err) {
    logger.error({ err, automationId: chosen.id }, 'Falha ao executar automação');
    await record('FAILED', (err as Error).message);
  }
}
