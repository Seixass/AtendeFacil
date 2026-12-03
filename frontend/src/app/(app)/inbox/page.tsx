'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChatPanel, type ChatActions } from '@/components/inbox/chat-panel';
import { ContactDetails } from '@/components/inbox/contact-details';
import { ConversationList } from '@/components/inbox/conversation-list';
import { Drawer, EmptyState, useToast } from '@/components/ui';
import { errorMessage, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useConversations } from '@/lib/hooks/use-conversations';
import { useSeen } from '@/lib/hooks/use-seen';
import type { ListTab, OwnerFilter } from '@/lib/inbox-filter';
import { t } from '@/lib/i18n';
import type { ConversationStatus } from '@/lib/types';

export default function InboxPage() {
  const { session } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<ConversationStatus | 'ALL'>('ALL');
  const [owner, setOwner] = useState<OwnerFilter>('ALL');
  const [tab, setTab] = useState<ListTab>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const { items, loading, error, hasMore, loadMore, reload, patch } = useConversations(status);
  const { markSeen, isUnread } = useSeen(session?.tenant.id ?? '');

  const selected = items.find((c) => c.id === selectedId) ?? null;

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      const c = items.find((x) => x.id === id);
      if (c) markSeen(id, c.lastMessageAt);
    },
    [items, markSeen],
  );

  // Conversa aberta nunca fica "nova": marca como vista a cada atualização dela.
  const selectedStamp = selected?.lastMessageAt;
  useEffect(() => {
    if (selectedId && selectedStamp) markSeen(selectedId, selectedStamp);
  }, [selectedId, selectedStamp, markSeen]);

  /** Atualização otimista com desfazer se o servidor recusar. */
  const act = useCallback(
    (
      id: string,
      change: Parameters<typeof patch>[1],
      call: () => Promise<unknown>,
      okMessage: string,
    ): Promise<void> => {
      const undo = patch(id, change);
      return call().then(
        () => {
          toast.success(okMessage);
          void reload();
        },
        (err: unknown) => {
          undo();
          toast.error(errorMessage(err));
        },
      );
    },
    [patch, reload, toast],
  );

  if (!session) return null;

  const actionsFor = (id: string): ChatActions => ({
    claim: () =>
      act(
        id,
        { status: 'WITH_AGENT', assignedTo: { id: session.user.id, name: session.user.name } },
        () => post(`/conversations/${id}/assign`, {}),
        t.inbox.claimedOk,
      ),
    release: () =>
      act(
        id,
        { status: 'BOT', assignedTo: null },
        () => post(`/conversations/${id}/release`),
        t.inbox.releasedOk,
      ),
    close: () =>
      act(
        id,
        { status: 'CLOSED', assignedTo: null },
        () => post(`/conversations/${id}/close`),
        t.inbox.closedOk,
      ),
  });

  return (
    <div className="flex h-full">
      <ConversationList
        conversations={items}
        selectedId={selectedId}
        status={status}
        owner={owner}
        tab={tab}
        search={search}
        currentUserId={session.user.id}
        isUnread={isUnread}
        hasMore={hasMore}
        loading={loading}
        error={error}
        hideOnMobile={selected !== null}
        onStatus={setStatus}
        onOwner={setOwner}
        onTab={setTab}
        onSearch={setSearch}
        onSelect={select}
        onLoadMore={() => void loadMore()}
        onRetry={() => void reload()}
      />
      {selected ? (
        <>
          <ChatPanel
            key={selected.id}
            conversation={selected}
            currentUserId={session.user.id}
            actions={actionsFor(selected.id)}
            onBack={() => setSelectedId(null)}
            onOpenDetails={() => setDetailsOpen(true)}
          />
          <aside
            aria-label={t.inbox.details}
            className="hidden w-72 shrink-0 overflow-y-auto border-l border-line bg-surface/60 p-4 xl:block"
          >
            <ContactDetails conversation={selected} />
          </aside>
          <Drawer open={detailsOpen} onClose={() => setDetailsOpen(false)} title={t.inbox.details}>
            <ContactDetails conversation={selected} />
          </Drawer>
        </>
      ) : (
        <div className="hidden flex-1 place-items-center md:grid">
          <EmptyState icon="chat" title={t.inbox.select} />
        </div>
      )}
    </div>
  );
}
