'use client';

import { useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  ConfirmDialog,
  Dropdown,
  ErrorBanner,
  Icon,
  IconButton,
} from '@/components/ui';
import { contactLabel, isWindowOpen } from '@/lib/format';
import { useMessages } from '@/lib/hooks/use-messages';
import { t } from '@/lib/i18n';
import { buildView } from '@/lib/messages-view';
import type { Conversation } from '@/lib/types';
import { Composer } from './composer';
import { MessageList } from './message-list';
import { ModeBadge } from './mode-badge';

export interface ChatActions {
  claim: () => Promise<void>;
  release: () => Promise<void>;
  close: () => Promise<void>;
}

export function ChatPanel({
  conversation,
  currentUserId,
  actions,
  onBack,
  onOpenDetails,
}: {
  conversation: Conversation;
  currentUserId: string;
  actions: ChatActions;
  onBack: () => void;
  onOpenDetails: () => void;
}) {
  const { messages, loading, error, hasOlder, loadOlder, send, reload } = useMessages(
    conversation.id,
  );
  const view = useMemo(() => buildView(messages), [messages]);
  const [confirm, setConfirm] = useState<'release' | 'close' | null>(null);
  const [busy, setBusy] = useState(false);

  const closed = conversation.status === 'CLOSED';
  const windowOpen = isWindowOpen(conversation.lastInboundAt);
  const mine = conversation.assignedTo?.id === currentUserId;
  const humanInCharge =
    conversation.status === 'WITH_AGENT' || conversation.status === 'WAITING_AGENT';

  async function confirmed() {
    if (!confirm) return;
    setBusy(true);
    try {
      await actions[confirm]();
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  return (
    <section
      aria-label={contactLabel(conversation.contact)}
      className="flex h-full min-w-0 flex-1 flex-col"
    >
      <header className="space-y-2 border-b border-line bg-surface/80 px-3 py-3 backdrop-blur sm:px-4">
        <div className="flex items-center gap-2">
          <IconButton icon="back" label={t.inbox.back} className="md:hidden" onClick={onBack} />
          <Avatar name={contactLabel(conversation.contact)} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{contactLabel(conversation.contact)}</h2>
            <p className="truncate text-xs text-muted">
              {conversation.contact.waId ? `+${conversation.contact.waId}` : t.inbox.noPhone}
              {conversation.assignedTo &&
                ` · ${t.inbox.attendant}: ${conversation.assignedTo.name}`}
            </p>
          </div>
          <IconButton
            icon="user"
            label={t.inbox.detailsOpen}
            className="xl:hidden"
            onClick={onOpenDetails}
          />
          {!closed && (
            <Dropdown
              label="Mais ações"
              items={[{ label: t.inbox.close, danger: true, onSelect: () => setConfirm('close') }]}
            />
          )}
        </div>

        {/* Quem está atendendo, sempre visível, com as ações do modo */}
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          <ModeBadge status={conversation.status} />
          <span className="min-w-0 flex-1 text-xs text-muted">
            {t.mode[conversation.status].help}
          </span>
          {!closed && !mine && (
            <Button size="sm" onClick={() => void actions.claim()}>
              {t.inbox.claim}
            </Button>
          )}
          {!closed && conversation.status !== 'BOT' && (
            <Button size="sm" variant="secondary" onClick={() => setConfirm('release')}>
              {t.inbox.release}
            </Button>
          )}
        </div>
        {humanInCharge && !closed && (
          <p className="flex items-center gap-2 rounded-md bg-warning-soft px-3 py-1.5 text-xs text-warning">
            <Icon name="lock" size={14} />
            {t.inbox.automationsBlocked}
          </p>
        )}
      </header>

      <ErrorBanner
        message={error ? `${t.inbox.messagesError} ${error}` : null}
        onRetry={() => void reload()}
      />
      <MessageList
        items={view}
        loading={loading}
        error={error}
        hasOlder={hasOlder}
        onLoadOlder={() => void loadOlder()}
        onRetry={(text) => void send(text).catch(() => undefined)}
      />
      <Composer
        key={conversation.id}
        disabled={closed || !windowOpen}
        windowClosed={!closed && !windowOpen}
        placeholder={
          closed
            ? t.inbox.placeholderClosed
            : !windowOpen
              ? t.inbox.placeholderWindow
              : t.inbox.placeholder
        }
        onSend={send}
      />

      <ConfirmDialog
        open={confirm !== null}
        busy={busy}
        danger={confirm === 'close'}
        title={confirm === 'close' ? t.inbox.confirmCloseTitle : t.inbox.confirmReleaseTitle}
        message={confirm === 'close' ? t.inbox.confirmCloseMsg : t.inbox.confirmReleaseMsg}
        confirmLabel={confirm === 'close' ? t.inbox.close : t.inbox.release}
        onConfirm={() => void confirmed()}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
