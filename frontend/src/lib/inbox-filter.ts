import { contactLabel } from './format';
import type { Conversation } from './types';

export type OwnerFilter = 'ALL' | 'MINE' | 'NONE';
export type ListTab = 'ALL' | 'UNREAD';

/** Busca local: nome, telefone/BSUID e prévia da última mensagem (acentos e caixa ignorados). */
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function filterConversations(
  items: Conversation[],
  opts: {
    search: string;
    owner: OwnerFilter;
    tab: ListTab;
    currentUserId: string;
    isUnread: (c: Conversation) => boolean;
  },
): Conversation[] {
  const q = norm(opts.search.trim());
  return items.filter((c) => {
    if (opts.owner === 'MINE' && c.assignedTo?.id !== opts.currentUserId) return false;
    if (opts.owner === 'NONE' && c.assignedTo) return false;
    if (opts.tab === 'UNREAD' && !opts.isUnread(c)) return false;
    if (!q) return true;
    const hay = norm(
      [
        contactLabel(c.contact),
        c.contact.waId ?? '',
        c.contact.bsuid ?? '',
        c.lastMessage?.body ?? '',
      ].join(' '),
    );
    return hay.includes(q);
  });
}
