import { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../shared/prisma';

/** Fuso usado para agrupar por dia (MVP: fixo). */
export const DASHBOARD_TIMEZONE = 'America/Sao_Paulo';
export const DASHBOARD_DAYS = 7;

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DASHBOARD_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "YYYY-MM-DD" no fuso do painel. */
export const localDay = (d: Date) => dayFormatter.format(d);

/** Últimos `days` dias (do mais antigo ao de hoje), no fuso do painel. */
export function lastDays(days: number, now = new Date()): string[] {
  return Array.from({ length: days }, (_, i) =>
    localDay(new Date(now.getTime() - (days - 1 - i) * 86_400_000)),
  );
}

interface DayRow {
  day: string;
  direction: 'INBOUND' | 'OUTBOUND';
  count: number;
}

export async function getMetrics(tenantId: string, now = new Date()) {
  const prisma = getPrisma();
  const days = lastDays(DASHBOARD_DAYS, now);
  const since = new Date(now.getTime() - (DASHBOARD_DAYS + 1) * 86_400_000);

  const [statusGroups, contacts, rows, senderGroups, executionGroups, newConversations] =
    await Promise.all([
      prisma.conversation.groupBy({ by: ['status'], where: { tenantId }, _count: { _all: true } }),
      prisma.contact.count({ where: { tenantId } }),
      // Agrupa por dia no fuso do painel. `createdAt` é gravado em UTC (timestamp sem fuso).
      prisma.$queryRaw<DayRow[]>(Prisma.sql`
      SELECT to_char((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${DASHBOARD_TIMEZONE})::date, 'YYYY-MM-DD') AS day,
             direction::text AS direction,
             count(*)::int AS count
      FROM "Message"
      WHERE "tenantId" = ${tenantId}::uuid AND "createdAt" >= ${since}
      GROUP BY 1, 2`),
      prisma.message.groupBy({
        by: ['sender'],
        where: { tenantId, direction: 'OUTBOUND', createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.automationExecution.groupBy({
        by: ['status'],
        where: { tenantId, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.conversation.count({ where: { tenantId, createdAt: { gte: since } } }),
    ]);

  const byStatus = { BOT: 0, WAITING_AGENT: 0, WITH_AGENT: 0, CLOSED: 0 };
  for (const g of statusGroups) byStatus[g.status] = g._count._all;

  const series = days.map((day) => ({
    day,
    inbound: rows.find((r) => r.day === day && r.direction === 'INBOUND')?.count ?? 0,
    outbound: rows.find((r) => r.day === day && r.direction === 'OUTBOUND')?.count ?? 0,
  }));
  const totals = series.reduce(
    (t, d) => ({ inbound: t.inbound + d.inbound, outbound: t.outbound + d.outbound }),
    { inbound: 0, outbound: 0 },
  );

  const sent = { AGENT: 0, AUTOMATION: 0 };
  for (const g of senderGroups) if (g.sender !== 'CONTACT') sent[g.sender] = g._count._all;
  const outboundTotal = sent.AGENT + sent.AUTOMATION;

  const executions = { SUCCESS: 0, FAILED: 0, SKIPPED: 0 };
  for (const g of executionGroups) executions[g.status] = g._count._all;

  return {
    timezone: DASHBOARD_TIMEZONE,
    periodDays: DASHBOARD_DAYS,
    conversations: {
      byStatus,
      open: byStatus.BOT + byStatus.WAITING_AGENT + byStatus.WITH_AGENT,
      newInPeriod: newConversations,
    },
    contacts,
    messages: {
      totals,
      series,
      outboundBySender: sent,
      /** % das mensagens enviadas que partiram de automações (0 se não houve envio). */
      automationShare:
        outboundTotal === 0 ? 0 : Math.round((sent.AUTOMATION / outboundTotal) * 100),
    },
    automations: { executions },
  };
}
