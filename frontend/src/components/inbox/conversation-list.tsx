'use client';

import { useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  EmptyState,
  ErrorBanner,
  Icon,
  Input,
  Select,
  Skeleton,
  Tabs,
  cx,
} from '@/components/ui';
import { contactLabel, formatWhen } from '@/lib/format';
import { filterConversations, type ListTab, type OwnerFilter } from '@/lib/inbox-filter';
import { t } from '@/lib/i18n';
import type { Conversation, ConversationStatus } from '@/lib/types';
import { ModeBadge, modeLabel } from './mode-badge';
import { VirtualList } from './virtual-list';

export const VIRTUALIZE_ABOVE = 100;
const ROW_HEIGHT = 84;
const STATUSES: ConversationStatus[] = ['BOT', 'WAITING_AGENT', 'WITH_AGENT', 'CLOSED'];

interface Props {
  conversations: Conversation[];
  selectedId: string | null;
  status: ConversationStatus | 'ALL';
  owner: OwnerFilter;
  tab: ListTab;
  search: string;
  currentUserId: string;
  isUnread: (c: Conversation) => boolean;
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  hideOnMobile: boolean;
  onStatus: (s: ConversationStatus | 'ALL') => void;
  onOwner: (o: OwnerFilter) => void;
  onTab: (t: ListTab) => void;
  onSearch: (q: string) => void;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function ConversationList(p: Props) {
  const [showFilters, setShowFilters] = useState(false);
  const visible = useMemo(
    () =>
      filterConversations(p.conversations, {
        search: p.search,
        owner: p.owner,
        tab: p.tab,
        currentUserId: p.currentUserId,
        isUnread: p.isUnread,
      }),
    [p.conversations, p.search, p.owner, p.tab, p.currentUserId, p.isUnread],
  );
  const unreadCount = useMemo(
    () => p.conversations.filter(p.isUnread).length,
    [p.conversations, p.isUnread],
  );
  const filtering = p.search !== '' || p.owner !== 'ALL' || p.tab !== 'ALL' || p.status !== 'ALL';

  const row = (c: Conversation) => {
    const unread = p.isUnread(c);
    const selected = c.id === p.selectedId;
    return (
      <button
        onClick={() => p.onSelect(c.id)}
        aria-current={selected ? 'true' : undefined}
        className={cx(
          'flex h-full w-full items-start gap-3 border-b border-line px-3 py-3 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2',
          selected && 'bg-accent-soft',
        )}
      >
        <Avatar name={contactLabel(c.contact)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className={cx('truncate', unread ? 'font-semibold' : 'font-medium')}>
              {contactLabel(c.contact)}
            </span>
            <span className="shrink-0 text-xs text-muted">{formatWhen(c.lastMessageAt)}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-sm text-muted">
            {c.lastMessage?.direction === 'OUTBOUND' && <Icon name="send" size={12} />}
            <span className="truncate">{c.lastMessage?.body ?? t.inbox.noText}</span>
          </span>
          <span className="mt-1.5 flex items-center gap-2">
            <ModeBadge status={c.status} />
            {unread && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-info">
                <span aria-hidden="true" className="size-2 rounded-full bg-info" />
                Nova
              </span>
            )}
          </span>
        </span>
      </button>
    );
  };

  const loadMore = p.hasMore && (
    <div className="p-3">
      <Button variant="secondary" className="w-full" onClick={p.onLoadMore}>
        {t.inbox.loadMore}
      </Button>
    </div>
  );

  return (
    <aside
      aria-label={t.inbox.listLabel}
      className={cx(
        p.hideOnMobile ? 'hidden md:flex' : 'flex',
        'h-full w-full shrink-0 flex-col border-r border-line bg-surface/60 md:w-80',
      )}
    >
      <div className="space-y-3 border-b border-line p-3">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-[2.1rem] text-muted">
            <Icon name="search" size={16} />
          </span>
          <Input
            label={t.inbox.search}
            type="search"
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
            className="pl-9"
            hint={t.inbox.searchHint}
          />
        </div>
        <Tabs
          label={t.inbox.listLabel}
          value={p.tab}
          onChange={p.onTab}
          items={[
            { value: 'ALL', label: t.inbox.filterAll },
            { value: 'UNREAD', label: 'Novas', count: unreadCount },
          ]}
        />
        <button
          type="button"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((s) => !s)}
          className="text-xs font-medium text-muted underline-offset-2 hover:text-fg hover:underline"
        >
          {showFilters ? 'Ocultar filtros' : `Mais filtros${filtering ? ' (ativos)' : ''}`}
        </button>
        {showFilters && (
          <div className="grid grid-cols-2 gap-2">
            <Select
              label={t.inbox.filterMode}
              value={p.status}
              onChange={(e) => p.onStatus(e.target.value as ConversationStatus | 'ALL')}
            >
              <option value="ALL">{t.inbox.filterAll}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {modeLabel(s)}
                </option>
              ))}
            </Select>
            <Select
              label={t.inbox.filterOwner}
              value={p.owner}
              onChange={(e) => p.onOwner(e.target.value as OwnerFilter)}
            >
              <option value="ALL">{t.inbox.ownerAll}</option>
              <option value="MINE">{t.inbox.ownerMine}</option>
              <option value="NONE">{t.inbox.ownerNone}</option>
            </Select>
          </div>
        )}
      </div>

      {p.error && (
        <div className="p-3">
          <ErrorBanner message={`${t.inbox.loadError} ${p.error}`} onRetry={p.onRetry} />
        </div>
      )}

      {p.loading ? (
        <div className="space-y-3 p-3" aria-busy="true" aria-label={t.common.loading}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : visible.length === 0 && !p.error ? (
        <EmptyState
          icon="chat"
          title={filtering ? t.inbox.emptyFiltered : t.inbox.empty}
          description={filtering ? undefined : t.inbox.emptyHelp}
          action={
            filtering ? (
              <Button
                variant="secondary"
                onClick={() => {
                  p.onSearch('');
                  p.onOwner('ALL');
                  p.onTab('ALL');
                  p.onStatus('ALL');
                }}
              >
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      ) : visible.length > VIRTUALIZE_ABOVE ? (
        <VirtualList
          label={t.inbox.listLabel}
          className="min-h-0 flex-1 overflow-y-auto"
          items={visible}
          rowHeight={ROW_HEIGHT}
          getKey={(c) => c.id}
          renderRow={row}
          footer={loadMore}
        />
      ) : (
        <ul aria-label={t.inbox.listLabel} className="min-h-0 flex-1 overflow-y-auto">
          {visible.map((c) => (
            <li key={c.id} style={{ minHeight: ROW_HEIGHT }}>
              {row(c)}
            </li>
          ))}
          {loadMore && <li>{loadMore}</li>}
        </ul>
      )}
    </aside>
  );
}
