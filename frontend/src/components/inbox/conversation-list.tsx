'use client';

import { contactLabel, formatWhen } from '@/lib/format';
import type { Conversation, ConversationStatus } from '@/lib/types';
import { STATUS_LABEL, StatusBadge } from './status';

interface Props {
  conversations: Conversation[];
  selectedId: string | null;
  filter: ConversationStatus | 'ALL';
  hasMore: boolean;
  loading: boolean;
  /** Em telas pequenas, esconde a lista quando uma conversa está aberta. */
  hideOnMobile: boolean;
  onFilter: (f: ConversationStatus | 'ALL') => void;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
}

export function ConversationList({
  conversations,
  selectedId,
  filter,
  hasMore,
  loading,
  hideOnMobile,
  onFilter,
  onSelect,
  onLoadMore,
}: Props) {
  return (
    <aside
      className={`${hideOnMobile ? 'hidden md:flex' : 'flex'} h-full w-full shrink-0 flex-col border-r border-slate-200 bg-white md:w-80`}
    >
      <div className="border-b border-slate-200 p-3">
        <label className="block text-xs font-medium text-slate-500" htmlFor="status-filter">
          Filtrar
        </label>
        <select
          id="status-filter"
          value={filter}
          onChange={(e) => onFilter(e.target.value as ConversationStatus | 'ALL')}
          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        >
          <option value="ALL">Todas</option>
          {(Object.keys(STATUS_LABEL) as ConversationStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {conversations.map((c) => (
          <li key={c.id}>
            <button
              onClick={() => onSelect(c.id)}
              aria-current={c.id === selectedId}
              className={`w-full border-b border-slate-100 px-3 py-3 text-left hover:bg-slate-50 ${
                c.id === selectedId ? 'bg-emerald-50' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{contactLabel(c.contact)}</span>
                <span className="shrink-0 text-xs text-slate-500">
                  {formatWhen(c.lastMessageAt)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm text-slate-600">
                {c.lastMessage?.body ?? '(sem texto)'}
              </p>
              <div className="mt-1.5">
                <StatusBadge status={c.status} />
              </div>
            </button>
          </li>
        ))}
        {!loading && conversations.length === 0 && (
          <li className="p-6 text-center text-sm text-slate-500">Nenhuma conversa ainda.</li>
        )}
        {hasMore && (
          <li className="p-3">
            <button
              onClick={onLoadMore}
              className="w-full rounded-lg border border-slate-300 py-1.5 text-sm hover:bg-slate-50"
            >
              Carregar mais
            </button>
          </li>
        )}
      </ul>
    </aside>
  );
}
