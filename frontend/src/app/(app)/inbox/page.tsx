'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatPanel } from '@/components/inbox/chat-panel';
import { ConversationList } from '@/components/inbox/conversation-list';
import { API_URL, api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Conversation, ConversationStatus } from '@/lib/types';

interface ListPage {
  conversations: Conversation[];
  nextCursor: string | null;
}

export default function InboxPage() {
  const { session } = useAuth();
  const [filter, setFilter] = useState<ConversationStatus | 'ALL'>('ALL');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const reload = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ limit: '30' });
      if (filter !== 'ALL') qs.set('status', filter);
      const page = await api<ListPage>(`/conversations?${qs}`);
      setConversations(page.conversations);
      setNextCursor(page.nextCursor);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  // Tempo real (SSE): recarrega a lista e, se for a conversa aberta, o histórico.
  useEffect(() => {
    const source = new EventSource(`${API_URL}/events`, { withCredentials: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onEvent = (ev: MessageEvent<string>) => {
      const data = JSON.parse(ev.data) as { conversationId: string };
      clearTimeout(timer);
      timer = setTimeout(() => {
        void reload();
        if (data.conversationId === selectedRef.current) setRefreshKey((k) => k + 1);
      }, 150);
    };
    for (const type of ['message.created', 'message.updated', 'conversation.updated']) {
      source.addEventListener(type, onEvent as EventListener);
    }
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [reload]);

  async function loadMore() {
    if (!nextCursor) return;
    const qs = new URLSearchParams({ limit: '30', cursor: nextCursor });
    if (filter !== 'ALL') qs.set('status', filter);
    try {
      const page = await api<ListPage>(`/conversations?${qs}`);
      setConversations((c) => [...c, ...page.conversations]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="flex h-full">
      <ConversationList
        conversations={conversations}
        selectedId={selectedId}
        filter={filter}
        hasMore={nextCursor !== null}
        loading={loading}
        hideOnMobile={selected !== null}
        onFilter={setFilter}
        onSelect={setSelectedId}
        onLoadMore={loadMore}
      />
      {selected && session ? (
        <ChatPanel
          key={selected.id}
          conversation={selected}
          refreshKey={refreshKey}
          currentUserId={session.user.id}
          onChanged={reload}
          onBack={() => setSelectedId(null)}
        />
      ) : (
        <div className="hidden flex-1 place-items-center text-slate-500 md:grid">
          {error ?? 'Selecione uma conversa para começar o atendimento.'}
        </div>
      )}
    </div>
  );
}
