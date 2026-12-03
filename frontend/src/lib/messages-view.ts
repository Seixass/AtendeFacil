import { dayKey } from './format';
import type { Message } from './types';

export interface ViewItem {
  message: Message;
  /** Mostra o separador de dia antes desta mensagem. */
  dayStart: boolean;
  /** Primeira de uma sequência do mesmo remetente (mostra o rótulo e dá mais espaço). */
  groupStart: boolean;
}

const senderOf = (m: Message) => (m.direction === 'INBOUND' ? 'CONTACT' : m.sender);

/** Marca separadores de dia e inícios de sequência (mesmo remetente, mesmo dia, até 5 min entre mensagens). */
export function buildView(messages: Message[]): ViewItem[] {
  return messages.map((message, i) => {
    const prev = messages[i - 1];
    const dayStart = !prev || dayKey(prev.createdAt) !== dayKey(message.createdAt);
    const groupStart =
      dayStart ||
      senderOf(prev!) !== senderOf(message) ||
      new Date(message.createdAt).getTime() - new Date(prev!.createdAt).getTime() > 5 * 60_000;
    return { message, dayStart, groupStart };
  });
}
