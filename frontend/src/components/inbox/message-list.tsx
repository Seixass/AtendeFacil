'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, EmptyState, Icon, Skeleton, cx } from '@/components/ui';
import { dayLabel, formatClock } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { ViewItem } from '@/lib/messages-view';
import type { Message } from '@/lib/types';

const NEAR_BOTTOM_PX = 80;

function Bubble({
  message,
  groupStart,
  onRetry,
}: {
  message: Message;
  groupStart: boolean;
  onRetry: (text: string) => void;
}) {
  const inbound = message.direction === 'INBOUND';
  const auto = message.sender === 'AUTOMATION';
  const failed = message.status === 'FAILED';
  const style = inbound
    ? 'bg-surface-2 text-fg'
    : auto
      ? 'bg-info-soft text-fg border border-info/30'
      : 'bg-accent text-accent-fg';
  const meta = inbound ? 'text-muted' : auto ? 'text-muted' : 'text-accent-fg/80';

  return (
    <div
      className={cx(
        'af-rise flex',
        inbound ? 'justify-start' : 'justify-end',
        groupStart ? 'mt-3' : 'mt-0.5',
      )}
    >
      <div
        className={cx(
          'max-w-[85%] rounded-lg px-3 py-2 text-sm sm:max-w-[75%]',
          style,
          failed && 'ring-2 ring-danger',
        )}
      >
        {!inbound && groupStart && (
          <p className={cx('mb-0.5 flex items-center gap-1 text-[11px] font-semibold', meta)}>
            <Icon name={auto ? 'bot' : 'user'} size={11} />
            {auto ? t.inbox.sentAuto : t.inbox.attendant}
          </p>
        )}
        <p className="whitespace-pre-wrap break-words">
          {message.body ?? `[${message.type.toLowerCase()}]`}
        </p>
        <p className={cx('mt-1 flex items-center justify-end gap-1 text-[11px]', meta)}>
          {formatClock(message.createdAt)}
          {!inbound && <DeliveryMark status={message.status} />}
        </p>
        {failed && (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-sm bg-danger-soft px-2 py-1 text-xs text-danger">
            <span>{message.errorMessage ?? t.inbox.failed}</span>
            {message.body && (
              <button
                type="button"
                onClick={() => onRetry(message.body!)}
                className="font-semibold underline"
              >
                {t.inbox.retry}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Estado de envio sempre com ícone E texto acessível. */
function DeliveryMark({ status }: { status: Message['status'] }) {
  const label = t.message.status[status];
  const icon =
    status === 'QUEUED'
      ? 'clock'
      : status === 'FAILED'
        ? 'alert'
        : status === 'SENT'
          ? 'check'
          : 'checks';
  return (
    <span className={cx('inline-flex items-center gap-0.5', status === 'READ' && 'font-semibold')}>
      <Icon name={icon} size={12} />
      <span>{label}</span>
    </span>
  );
}

export function MessageList({
  items,
  loading,
  error,
  hasOlder,
  onLoadOlder,
  onRetry,
}: {
  items: ViewItem[];
  loading: boolean;
  error: string | null;
  hasOlder: boolean;
  onLoadOlder: () => void;
  onRetry: (text: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prev = useRef<{ first?: string; last?: string; count: number; height: number }>({
    count: 0,
    height: 0,
  });
  const [pending, setPending] = useState(0);
  const [announce, setAnnounce] = useState('');

  const scrollToBottom = (smooth = false) => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setPending(0);
  };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const first = items[0]?.message.id;
    const last = items.at(-1)?.message.id;
    const p = prev.current;

    if (p.count === 0 && items.length > 0) {
      scrollToBottom(); // primeira carga da conversa
    } else if (first !== p.first && last === p.last) {
      el.scrollTop += el.scrollHeight - p.height; // histórico antigo inserido no topo: mantém a posição
    } else if (last !== p.last) {
      const added = items.slice(p.count).filter((i) => i.message.direction === 'INBOUND');
      const mine = items.at(-1)?.message.direction === 'OUTBOUND';
      if (atBottom.current || mine) scrollToBottom(true);
      else setPending((n) => n + Math.max(added.length, 1));
    }
    prev.current = { first, last, count: items.length, height: el.scrollHeight };
  }, [items]);

  // Anuncia a chegada de mensagem do cliente para leitores de tela.
  const lastMsg = items.at(-1)?.message;
  useEffect(() => {
    if (lastMsg && lastMsg.direction === 'INBOUND' && prev.current.count > 1)
      setAnnounce(t.inbox.newMessageAnnounce);
    const id = setTimeout(() => setAnnounce(''), 2000);
    return () => clearTimeout(id);
  }, [lastMsg?.id]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
          if (atBottom.current) setPending(0);
        }}
        className="h-full overflow-y-auto px-3 py-4 sm:px-5"
        role="log"
        aria-label="Mensagens da conversa"
      >
        {hasOlder && (
          <div className="text-center">
            <Button variant="ghost" size="sm" onClick={onLoadOlder}>
              {t.inbox.olderMessages}
            </Button>
          </div>
        )}
        {loading && items.length === 0 && (
          <div className="space-y-3" aria-busy="true" aria-label={t.common.loading}>
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
            <Skeleton className="h-10 w-3/5" />
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <EmptyState
            icon="chat"
            title="Sem mensagens ainda"
            description="O histórico desta conversa aparece aqui."
          />
        )}
        {items.map(({ message, dayStart, groupStart }) => (
          <div key={message.id}>
            {dayStart && (
              <p className="my-3 text-center text-xs font-medium text-muted">
                <span className="rounded-full bg-surface-2 px-3 py-1">
                  {dayLabel(message.createdAt)}
                </span>
              </p>
            )}
            <Bubble message={message} groupStart={groupStart} onRetry={onRetry} />
          </div>
        ))}
      </div>

      {pending > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <Button
            size="sm"
            className="pointer-events-auto shadow-float"
            onClick={() => scrollToBottom(true)}
          >
            {t.inbox.newMessages(pending)} <Icon name="down" size={14} />
          </Button>
        </div>
      )}
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
    </div>
  );
}
