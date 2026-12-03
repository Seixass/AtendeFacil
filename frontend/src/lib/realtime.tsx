'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { API_URL } from './api';

export type RealtimeEventType = 'message.created' | 'message.updated' | 'conversation.updated';
export interface RealtimeEvent {
  type: RealtimeEventType;
  conversationId: string;
  messageId?: string;
}
export type RealtimeState = 'connecting' | 'open' | 'reconnecting';

interface RealtimeApi {
  state: RealtimeState;
  /** Registra um ouvinte; devolve a função que o remove. */
  subscribe: (fn: (e: RealtimeEvent) => void) => () => void;
}

const EVENTS: RealtimeEventType[] = ['message.created', 'message.updated', 'conversation.updated'];
const Ctx = createContext<RealtimeApi | null>(null);

/**
 * Uma única conexão SSE para o app todo. O navegador reconecta sozinho; aqui só
 * acompanhamos o estado para avisar o usuário e notificamos quem se inscreveu.
 * Ao reabrir após uma queda, emitimos um evento sintético para os ouvintes recarregarem
 * (eventos perdidos durante a queda não são reenviados pelo servidor).
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RealtimeState>('connecting');
  const listeners = useRef(new Set<(e: RealtimeEvent) => void>());

  useEffect(() => {
    const source = new EventSource(`${API_URL}/events`, { withCredentials: true });
    let wasDown = false;
    const emit = (e: RealtimeEvent) => listeners.current.forEach((fn) => fn(e));

    source.onopen = () => {
      setState('open');
      if (wasDown) emit({ type: 'conversation.updated', conversationId: '*' });
      wasDown = false;
    };
    source.onerror = () => {
      wasDown = true;
      setState('reconnecting');
    };
    for (const type of EVENTS) {
      source.addEventListener(type, (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent<string>).data) as Omit<RealtimeEvent, 'type'>;
          emit({ type, ...data });
        } catch {
          /* evento malformado: ignora */
        }
      });
    }
    return () => source.close();
  }, []);

  const subscribe = useCallback((fn: (e: RealtimeEvent) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const value = useMemo(() => ({ state, subscribe }), [state, subscribe]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRealtime(): RealtimeApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useRealtime fora do RealtimeProvider');
  return ctx;
}

/** Chama `handler` a cada evento (sempre a versão mais recente do handler). */
export function useRealtimeEvents(handler: (e: RealtimeEvent) => void): void {
  const { subscribe } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}
