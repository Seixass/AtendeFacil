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

const dayFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Chave do dia local ("2026-12-03"), usada para agrupar mensagens. */
export const dayKey = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "Hoje", "Ontem" ou a data por extenso. */
export function dayLabel(iso: string, now = new Date()): string {
  const diff = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / 86_400_000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return dayFmt.format(new Date(iso));
}

export const formatClock = (iso: string): string => time.format(new Date(iso));

/** Tempo restante da janela de 24h: "5 h 12 min", "42 min" ou null se encerrada. */
export function windowRemaining(lastInboundAt: string | null, now = Date.now()): string | null {
  if (!lastInboundAt) return null;
  const left = WINDOW_MS - (now - new Date(lastInboundAt).getTime());
  if (left <= 0) return null;
  const min = Math.floor(left / 60_000);
  return min >= 60
    ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
    : `${Math.max(min, 1)} min`;
}
