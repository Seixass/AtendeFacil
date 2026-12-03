import type { ConversationStatus, MessageStatus } from '@/lib/types';

const STATUS: Record<ConversationStatus, { label: string; style: string }> = {
  BOT: { label: 'Automático', style: 'bg-slate-100 text-slate-700' },
  WAITING_AGENT: { label: 'Aguardando atendente', style: 'bg-amber-100 text-amber-800' },
  WITH_AGENT: { label: 'Em atendimento', style: 'bg-emerald-100 text-emerald-800' },
  CLOSED: { label: 'Encerrada', style: 'bg-slate-200 text-slate-600' },
};

export function StatusBadge({ status }: { status: ConversationStatus }) {
  const s = STATUS[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.style}`}>{s.label}</span>
  );
}

export const STATUS_LABEL: Record<ConversationStatus, string> = {
  BOT: STATUS.BOT.label,
  WAITING_AGENT: STATUS.WAITING_AGENT.label,
  WITH_AGENT: STATUS.WITH_AGENT.label,
  CLOSED: STATUS.CLOSED.label,
};

export const MESSAGE_STATUS_LABEL: Partial<Record<MessageStatus, string>> = {
  QUEUED: 'Enviando…',
  SENT: 'Enviada',
  DELIVERED: 'Entregue',
  READ: 'Lida',
  FAILED: 'Falhou',
};
