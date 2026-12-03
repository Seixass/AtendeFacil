import { Badge, type IconName, type Tone } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { ConversationStatus } from '@/lib/types';

/** Cor + ícone + texto para cada modo: o estado nunca depende só da cor. */
export const MODE_VIEW: Record<ConversationStatus, { tone: Tone; icon: IconName }> = {
  BOT: { tone: 'info', icon: 'bot' },
  WAITING_AGENT: { tone: 'warning', icon: 'clock' },
  WITH_AGENT: { tone: 'accent', icon: 'user' },
  CLOSED: { tone: 'neutral', icon: 'check' },
};

export const modeLabel = (s: ConversationStatus) => t.mode[s].label;

export function ModeBadge({ status }: { status: ConversationStatus }) {
  const v = MODE_VIEW[status];
  return (
    <Badge tone={v.tone} icon={v.icon}>
      {modeLabel(status)}
    </Badge>
  );
}
