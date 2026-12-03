'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, ErrorBanner } from '@/components/ui';
import { ApiError, api, errorMessage, post } from '@/lib/api';
import { contactLabel, contactPhone, formatWhen, isWindowOpen } from '@/lib/format';
import type { Conversation, Message } from '@/lib/types';
import { MESSAGE_STATUS_LABEL, StatusBadge } from './status';

interface Props {
  conversation: Conversation;
  /** Incrementa a cada evento SSE da conversa, para recarregar. */
  refreshKey: number;
  currentUserId: string;
  onChanged: () => void;
  /** Volta para a lista (telas pequenas). */
  onBack: () => void;
}

interface MessagePage {
  messages: Message[];
  nextCursor: string | null;
}

export function ChatPanel({ conversation, refreshKey, currentUserId, onChanged, onBack }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const id = conversation.id;

  useEffect(() => {
    let cancelled = false;
    api<MessagePage>(`/conversations/${id}/messages?limit=50`)
      .then((page) => {
        if (cancelled) return;
        setMessages(page.messages);
        setNextCursor(page.nextCursor);
      })
      .catch((err: unknown) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, id]);

  async function loadOlder() {
    if (!nextCursor) return;
    try {
      const page = await api<MessagePage>(
        `/conversations/${id}/messages?limit=50&cursor=${encodeURIComponent(nextCursor)}`,
      );
      setMessages((m) => [...page.messages, ...m]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    try {
      await post(`/conversations/${id}/messages`, { text: body });
      setText('');
    } catch (err) {
      // 422/502 já registram a mensagem; o painel é atualizado pelo evento SSE.
      setError(
        err instanceof ApiError && err.code === 'WINDOW_CLOSED' ? err.message : errorMessage(err),
      );
    } finally {
      setSending(false);
      onChanged();
    }
  }

  const closed = conversation.status === 'CLOSED';
  const windowOpen = isWindowOpen(conversation.lastInboundAt);
  const mine = conversation.assignedTo?.id === currentUserId;

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={onBack}
            aria-label="Voltar para a lista"
            className="rounded-lg px-2 py-1 text-lg text-slate-600 hover:bg-slate-100 md:hidden"
          >
            ←
          </button>
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{contactLabel(conversation.contact)}</h2>
            <p className="text-xs text-slate-500">
              {contactPhone(conversation.contact)}
              {conversation.assignedTo && ` · Atendente: ${conversation.assignedTo.name}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={conversation.status} />
          {!closed && !mine && (
            <Button onClick={() => run(() => post(`/conversations/${id}/assign`, {}))}>
              Assumir
            </Button>
          )}
          {!closed && conversation.status !== 'BOT' && (
            <Button
              variant="secondary"
              onClick={() => run(() => post(`/conversations/${id}/release`))}
            >
              Devolver ao automático
            </Button>
          )}
          {!closed && (
            <Button variant="danger" onClick={() => run(() => post(`/conversations/${id}/close`))}>
              Encerrar
            </Button>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {nextCursor && (
          <div className="text-center">
            <button onClick={loadOlder} className="text-sm text-emerald-700 hover:underline">
              Carregar mensagens anteriores
            </button>
          </div>
        )}
        {messages.map((m) => {
          const out = m.direction === 'OUTBOUND';
          return (
            <div key={m.id} className={`flex ${out ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                  out ? 'bg-emerald-600 text-white' : 'bg-white text-slate-900'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">
                  {m.body ?? `[${m.type.toLowerCase()}]`}
                </p>
                <p
                  className={`mt-1 text-right text-[11px] ${out ? 'text-emerald-100' : 'text-slate-500'}`}
                >
                  {m.sender === 'AUTOMATION' && 'Automático · '}
                  {formatWhen(m.createdAt)}
                  {out && ` · ${MESSAGE_STATUS_LABEL[m.status] ?? ''}`}
                </p>
                {m.status === 'FAILED' && (
                  <p className="mt-1 text-right text-[11px] font-medium text-red-100">
                    {m.errorMessage ?? 'Falha no envio'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="space-y-2 border-t border-slate-200 bg-white p-3">
        <ErrorBanner message={error} />
        {!closed && !windowOpen && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Fora da janela de atendimento de 24h: só é possível responder com um modelo de mensagem
            aprovado (ainda não disponível).
          </p>
        )}
        <div className="flex gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            disabled={closed || !windowOpen}
            rows={2}
            maxLength={4096}
            aria-label="Mensagem"
            placeholder={closed ? 'Conversa encerrada' : 'Digite uma mensagem…'}
            className="min-h-0 flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100"
          />
          <Button type="submit" disabled={closed || !windowOpen || sending || !text.trim()}>
            {sending ? 'Enviando…' : 'Enviar'}
          </Button>
        </div>
      </form>
    </section>
  );
}
