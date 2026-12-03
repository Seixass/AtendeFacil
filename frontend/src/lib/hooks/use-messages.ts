'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, post } from '../api';
import { useRealtimeEvents } from '../realtime';
import type { Message } from '../types';

interface MessagePage {
  messages: Message[];
  nextCursor: string | null;
}

export interface MessagesState {
  messages: Message[];
  loading: boolean;
  error: string | null;
  hasOlder: boolean;
  loadOlder: () => Promise<void>;
  /** Envia com mensagem provisória; lança erro (já traduzido) se o envio for recusado. */
  send: (text: string) => Promise<void>;
  reload: () => Promise<void>;
}

const TEMP_PREFIX = 'tmp-';

export function useMessages(conversationId: string): MessagesState {
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(conversationId);
  current.current = conversationId;

  const reload = useCallback(async () => {
    const id = conversationId;
    try {
      const page = await api<MessagePage>(`/conversations/${id}/messages?limit=50`);
      if (id !== current.current) return;
      // Mantém mensagens provisórias ainda não confirmadas pelo servidor.
      setMessages((prev) => [
        ...page.messages,
        ...prev.filter((m) => m.id.startsWith(TEMP_PREFIX)),
      ]);
      setNextCursor(page.nextCursor);
      setError(null);
    } catch (err) {
      if (id === current.current) setError(errorMessage(err));
    } finally {
      if (id === current.current) setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    setLoading(true);
    setMessages([]);
    void reload();
  }, [reload]);

  useRealtimeEvents((e) => {
    if (e.conversationId === conversationId || e.conversationId === '*') void reload();
  });

  const loadOlder = useCallback(async () => {
    if (!nextCursor) return;
    try {
      const page = await api<MessagePage>(
        `/conversations/${conversationId}/messages?limit=50&cursor=${encodeURIComponent(nextCursor)}`,
      );
      setMessages((m) => [...page.messages, ...m]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [conversationId, nextCursor]);

  const send = useCallback(
    async (text: string) => {
      const tempId = `${TEMP_PREFIX}${crypto.randomUUID()}`;
      const temp: Message = {
        id: tempId,
        direction: 'OUTBOUND',
        sender: 'AGENT',
        type: 'TEXT',
        body: text,
        status: 'QUEUED',
        errorCode: null,
        errorMessage: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((m) => [...m, temp]);
      try {
        await post(`/conversations/${conversationId}/messages`, { text });
      } catch (err) {
        // A provisória sai em qualquer falha. Se o servidor gravou a mensagem como FALHOU (502),
        // a recarga a traz com "tentar de novo"; 422 (janela fechada) não grava nada.
        setMessages((m) => m.filter((x) => x.id !== tempId));
        await reload();
        throw new Error(errorMessage(err));
      }
      setMessages((m) => m.filter((x) => x.id !== tempId));
      await reload();
    },
    [conversationId, reload],
  );

  return { messages, loading, error, hasOlder: nextCursor !== null, loadOlder, send, reload };
}
