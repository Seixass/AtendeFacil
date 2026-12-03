const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dayTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? time.format(d) : dayTime.format(d);
}

type Identifiable = { name: string | null; waId: string | null; bsuid: string | null };

/** Telefone formatado, ou indicação de que o cliente usa nome de usuário (sem telefone). */
export const contactPhone = (c: Pick<Identifiable, 'waId'>) =>
  c.waId ? `+${c.waId}` : 'Usuário com nome de usuário (sem telefone)';

export const contactLabel = (c: Identifiable) =>
  c.name || (c.waId ? `+${c.waId}` : 'Cliente sem telefone');

export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const isWindowOpen = (lastInboundAt: string | null) =>
  lastInboundAt !== null && Date.now() - new Date(lastInboundAt).getTime() < WINDOW_MS;

/** Duração legível: "45 s", "3 min 20 s", "2 h 05 min", "1 d 4 h". Nulo vira "—". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${String(m % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
