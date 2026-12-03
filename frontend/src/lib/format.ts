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

export const contactLabel = (c: { name: string | null; waId: string }) => c.name || `+${c.waId}`;

export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const isWindowOpen = (lastInboundAt: string | null) =>
  lastInboundAt !== null && Date.now() - new Date(lastInboundAt).getTime() < WINDOW_MS;
