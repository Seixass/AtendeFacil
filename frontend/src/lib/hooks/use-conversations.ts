'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import { useRealtimeEvents } from '../realtime';
import type { Conversation, ConversationStatus } from '../types';

interface ListPage {
  conversations: Conversation[];
  nextCursor: string | null;
}

/** Lista de conversas com filtro por situação (feito no servidor), paginação e atualização em tempo real. */
export function useConversations(status: ConversationStatus | 'ALL') {
  const [items, setItems] = useState<Conversation[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const query = useCallback(
    (cursor?: string) => {
      const qs = new URLSearchParams({ limit: '30' });
      if (status !== 'ALL') qs.set('status', status);
      if (cursor) qs.set('cursor', cursor);
      return api<ListPage>(`/conversations?${qs}`);
    },
    [status],
  );

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const page = await query();
      if (id !== requestId.current) return; // resposta de um filtro antigo
      setItems(page.conversations);
      setNextCursor(page.nextCursor);
      setError(null);
    } catch (err) {
      if (id === requestId.current) setError(errorMessage(err));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  // Vários eventos seguidos viram uma única recarga.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useRealtimeEvents(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void reload(), 150);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    try {
      const page = await query(nextCursor);
      setItems((c) => {
        const known = new Set(c.map((x) => x.id));
        return [...c, ...page.conversations.filter((x) => !known.has(x.id))];
      });
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [nextCursor, query]);

  /** Atualização otimista local; devolve a função que desfaz. */
  const patch = useCallback((id: string, change: Partial<Conversation>) => {
    let before: Conversation | undefined;
    setItems((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        before = c;
        return { ...c, ...change };
      }),
    );
    return () => {
      if (before) setItems((list) => list.map((c) => (c.id === id ? before! : c)));
    };
  }, []);

  return { items, loading, error, hasMore: nextCursor !== null, loadMore, reload, patch };
}
