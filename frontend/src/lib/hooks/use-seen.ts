'use client';

import { useCallback, useEffect, useState } from 'react';

const KEY = 'af-seen';

type SeenMap = Record<string, string>;

function read(): SeenMap {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as SeenMap;
  } catch {
    return {};
  }
}

/**
 * "Visto por último" por conversa, guardado só NESTE navegador. O backend ainda não
 * registra leitura por atendente; por isso a indicação de "nova" é local e booleana
 * (não há contagem confiável de mensagens não lidas).
 */
export function useSeen(tenantId: string) {
  const storeKey = `${KEY}:${tenantId}`;
  const [seen, setSeen] = useState<SeenMap>({});

  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(storeKey) ?? '{}') as SeenMap);
    } catch {
      setSeen(read());
    }
  }, [storeKey]);

  const markSeen = useCallback(
    (conversationId: string, lastMessageAt: string) => {
      setSeen((prev) => {
        if (prev[conversationId] && prev[conversationId]! >= lastMessageAt) return prev;
        const next = { ...prev, [conversationId]: lastMessageAt };
        try {
          localStorage.setItem(storeKey, JSON.stringify(next));
        } catch {
          /* sem armazenamento: vale só nesta sessão */
        }
        return next;
      });
    },
    [storeKey],
  );

  /** Nova = última mensagem é do cliente e chegou depois do último "visto". */
  const isUnread = useCallback(
    (c: { id: string; lastMessageAt: string; lastMessage?: { direction: string } | null }) =>
      c.lastMessage?.direction === 'INBOUND' && (seen[c.id] ?? '') < c.lastMessageAt,
    [seen],
  );

  return { markSeen, isUnread };
}
