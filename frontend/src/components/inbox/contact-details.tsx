import { Avatar, Icon } from '@/components/ui';
import { contactLabel, formatWhen, windowRemaining } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Conversation } from '@/lib/types';
import { ModeBadge } from './mode-badge';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{children}</dd>
    </div>
  );
}

export function ContactDetails({ conversation: c }: { conversation: Conversation }) {
  const left = windowRemaining(c.lastInboundAt);
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={contactLabel(c.contact)} size={48} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{contactLabel(c.contact)}</p>
          <ModeBadge status={c.status} />
        </div>
      </div>
      <dl className="space-y-4">
        <Row label={t.inbox.phone}>{c.contact.waId ? `+${c.contact.waId}` : t.inbox.noPhone}</Row>
        {c.contact.bsuid && <Row label="ID do usuário (BSUID)">{c.contact.bsuid}</Row>}
        <Row label={t.inbox.attendant}>{c.assignedTo?.name ?? '—'}</Row>
        <Row label="Janela de 24h">
          {left ? `Aberta · ${left} restantes` : 'Encerrada (só modelo de mensagem aprovado)'}
        </Row>
        <Row label="Conversa iniciada em">{formatWhen(c.createdAt)}</Row>
        <Row label="Última mensagem">{formatWhen(c.lastMessageAt)}</Row>
      </dl>
      <p className="flex items-start gap-2 rounded-md bg-surface-2 p-3 text-xs text-muted">
        <Icon name="info" size={14} className="mt-0.5 shrink-0" />
        {t.inbox.internalNotesUnavailable}
      </p>
    </div>
  );
}
