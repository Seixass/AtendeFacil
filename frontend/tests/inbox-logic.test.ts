import { describe, expect, it } from 'vitest';
import { filterConversations } from '@/lib/inbox-filter';
import { dayLabel, formatDuration, windowRemaining } from '@/lib/format';
import { buildView } from '@/lib/messages-view';
import type { Conversation, Message } from '@/lib/types';

const conv = (id: string, over: Partial<Conversation> = {}): Conversation => ({
  id,
  status: 'BOT',
  lastMessageAt: '2026-12-03T12:00:00.000Z',
  lastInboundAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  assignedTo: null,
  contact: { id: `c-${id}`, waId: '5511999990001', bsuid: null, name: 'Ana Souza' },
  lastMessage: null,
  ...over,
});

const base = { currentUserId: 'u1', isUnread: () => false };

describe('filterConversations', () => {
  const list = [
    conv('1'),
    conv('2', { contact: { id: 'c2', waId: null, bsuid: 'US.123ABC', name: 'João Álvares' } }),
    conv('3', {
      assignedTo: { id: 'u1', name: 'Eu' },
      lastMessage: { body: 'Quero o orçamento' } as Message,
    }),
    conv('4', { assignedTo: { id: 'u2', name: 'Outro' } }),
  ];

  it('busca ignorando acento e caixa, por nome, telefone, BSUID e texto', () => {
    const f = (search: string) =>
      filterConversations(list, { ...base, search, owner: 'ALL', tab: 'ALL' }).map((c) => c.id);
    expect(f('joao alvares')).toEqual(['2']);
    expect(f('us.123')).toEqual(['2']);
    expect(f('999990001')).toEqual(['1', '3', '4']);
    expect(f('ORÇAMENTO')).toEqual(['3']);
    expect(f('zzz')).toEqual([]);
  });

  it('filtra por responsável', () => {
    const f = (owner: 'ALL' | 'MINE' | 'NONE') =>
      filterConversations(list, { ...base, search: '', owner, tab: 'ALL' }).map((c) => c.id);
    expect(f('MINE')).toEqual(['3']);
    expect(f('NONE')).toEqual(['1', '2']);
    expect(f('ALL')).toHaveLength(4);
  });

  it('aba "novas" usa o predicado de não lida', () => {
    const r = filterConversations(list, {
      ...base,
      isUnread: (c) => c.id === '4',
      search: '',
      owner: 'ALL',
      tab: 'UNREAD',
    });
    expect(r.map((c) => c.id)).toEqual(['4']);
  });
});

const msg = (id: string, at: string, over: Partial<Message> = {}): Message => ({
  id,
  direction: 'INBOUND',
  sender: 'CONTACT',
  type: 'TEXT',
  body: id,
  status: 'RECEIVED',
  errorCode: null,
  errorMessage: null,
  createdAt: at,
  ...over,
});

describe('buildView', () => {
  it('abre grupo ao trocar de remetente, de dia ou após 5 min', () => {
    const v = buildView([
      msg('a', '2026-12-02T15:00:00'),
      msg('b', '2026-12-02T15:01:00'),
      msg('c', '2026-12-02T15:02:00', { direction: 'OUTBOUND', sender: 'AUTOMATION' }),
      msg('d', '2026-12-02T15:03:00', { direction: 'OUTBOUND', sender: 'AGENT' }),
      msg('e', '2026-12-02T15:20:00', { direction: 'OUTBOUND', sender: 'AGENT' }),
      msg('f', '2026-12-03T09:00:00', { direction: 'OUTBOUND', sender: 'AGENT' }),
    ]);
    expect(v.map((i) => i.groupStart)).toEqual([true, false, true, true, true, true]);
    expect(v.map((i) => i.dayStart)).toEqual([true, false, false, false, false, true]);
  });

  it('lista vazia', () => expect(buildView([])).toEqual([]));
});

describe('datas e durações', () => {
  const now = new Date('2026-12-03T15:00:00');
  it('dayLabel', () => {
    expect(dayLabel('2026-12-03T01:00:00', now)).toBe('Hoje');
    expect(dayLabel('2026-12-02T23:59:00', now)).toBe('Ontem');
    expect(dayLabel('2026-11-20T10:00:00', now)).toContain('novembro');
  });

  it('windowRemaining', () => {
    const t0 = Date.parse('2026-12-03T12:00:00Z');
    expect(windowRemaining(null, t0)).toBeNull();
    expect(windowRemaining('2026-12-03T11:00:00Z', t0)).toBe('23 h 00 min');
    expect(windowRemaining('2026-12-02T12:00:01Z', t0)).toBe('1 min');
    expect(windowRemaining('2026-12-02T12:00:00Z', t0)).toBeNull();
  });

  it('formatDuration', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(200)).toBe('3 min 20 s');
    expect(formatDuration(7500)).toBe('2 h 05 min');
    expect(formatDuration(100_000)).toBe('1 d 3 h');
  });
});
