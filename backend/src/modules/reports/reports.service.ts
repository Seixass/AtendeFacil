import { Prisma } from '../../generated/prisma/client';
import { badRequest } from '../../shared/errors';
import { getPrisma } from '../../shared/prisma';
import { DASHBOARD_TIMEZONE } from '../dashboard/dashboard.service';

export const MAX_REPORT_DAYS = 92;
const DAY_MS = 86_400_000;
const TZ = DASHBOARD_TIMEZONE;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface ReportRange {
  from: string; // YYYY-MM-DD (fuso do painel), inclusivo
  to: string; // YYYY-MM-DD, inclusivo
}

/** Início do dia local (America/Sao_Paulo, sem horário de verão desde 2019: UTC-3). */
const SP_OFFSET_HOURS = 3;
const startOfLocalDay = (iso: string) => new Date(`${iso}T0${SP_OFFSET_HOURS}:00:00.000Z`);

const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export function validateRange(r: ReportRange): void {
  for (const v of [r.from, r.to]) {
    if (!ISO_DAY.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
      throw badRequest('Datas devem estar no formato AAAA-MM-DD');
    }
    // Rejeita datas inexistentes (ex.: 2026-02-31, que o JS normalizaria).
    if (new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) {
      throw badRequest('Data inválida');
    }
  }
  const span = dayDiff(r.from, r.to);
  if (span < 0) throw badRequest('A data inicial deve ser anterior ou igual à final');
  if (span + 1 > MAX_REPORT_DAYS) throw badRequest(`Período máximo: ${MAX_REPORT_DAYS} dias`);
}

export function defaultRange(today: string, days = 30): ReportRange {
  return { from: addDays(today, -(days - 1)), to: today };
}

export const rangeDays = (r: ReportRange) =>
  Array.from({ length: dayDiff(r.from, r.to) + 1 }, (_, i) => addDays(r.from, i));

interface DayRow {
  day: string;
  count: number;
}
interface DurationRow {
  avg: number | null;
  median: number | null;
  n: number;
}

const localDaySql = (col: string) =>
  Prisma.sql`to_char((("${Prisma.raw(col)}" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD')`;

export async function getReport(tenantId: string, range: ReportRange) {
  validateRange(range);
  const prisma = getPrisma();
  const days = rangeDays(range);
  const start = startOfLocalDay(range.from);
  const end = startOfLocalDay(addDays(range.to, 1)); // exclusivo

  const [created, closed, inbound, outbound, hours, firstResponse, humanResponse, resolution] =
    await Promise.all([
      prisma.$queryRaw<DayRow[]>(Prisma.sql`
        SELECT ${localDaySql('createdAt')} AS day, count(*)::int AS count FROM "Conversation"
        WHERE "tenantId" = ${tenantId}::uuid AND "createdAt" >= ${start} AND "createdAt" < ${end} GROUP BY 1`),
      prisma.$queryRaw<DayRow[]>(Prisma.sql`
        SELECT ${localDaySql('closedAt')} AS day, count(*)::int AS count FROM "Conversation"
        WHERE "tenantId" = ${tenantId}::uuid AND "closedAt" >= ${start} AND "closedAt" < ${end} GROUP BY 1`),
      messagesPerDay(tenantId, 'INBOUND', start, end),
      messagesPerDay(tenantId, 'OUTBOUND', start, end),
      prisma.$queryRaw<{ hour: number; count: number }[]>(Prisma.sql`
        SELECT extract(hour FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})::int AS hour, count(*)::int AS count
        FROM "Message"
        WHERE "tenantId" = ${tenantId}::uuid AND direction = 'INBOUND' AND "createdAt" >= ${start} AND "createdAt" < ${end}
        GROUP BY 1`),
      responseTimes(tenantId, start, end, false),
      responseTimes(tenantId, start, end, true),
      prisma.$queryRaw<DurationRow[]>(Prisma.sql`
        SELECT avg(extract(epoch FROM "closedAt" - "createdAt"))::float AS avg,
               (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM "closedAt" - "createdAt")))::float AS median,
               count(*)::int AS n
        FROM "Conversation"
        WHERE "tenantId" = ${tenantId}::uuid AND "closedAt" >= ${start} AND "closedAt" < ${end}`),
    ]);

  const at = (rows: DayRow[], day: string) => rows.find((r) => r.day === day)?.count ?? 0;
  const series = days.map((day) => ({
    day,
    newConversations: at(created, day),
    closedConversations: at(closed, day),
    inbound: at(inbound, day),
    outbound: at(outbound, day),
  }));
  const sum = (k: 'newConversations' | 'closedConversations' | 'inbound' | 'outbound') =>
    series.reduce((t, d) => t + d[k], 0);

  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    inbound: hours.find((h) => h.hour === hour)?.count ?? 0,
  }));

  const agents = await prisma.$queryRaw<
    { id: string; name: string; messages: number; conversations: number }[]
  >(Prisma.sql`
    SELECT u.id::text AS id, u.name, count(*)::int AS messages, count(DISTINCT m."conversationId")::int AS conversations
    FROM "Message" m JOIN "User" u ON u.id = m."sentById"
    WHERE m."tenantId" = ${tenantId}::uuid AND m.sender = 'AGENT' AND m."createdAt" >= ${start} AND m."createdAt" < ${end}
    GROUP BY u.id, u.name ORDER BY messages DESC, u.name`);

  const automations = await prisma.$queryRaw<
    { id: string; name: string; success: number; failed: number; skipped: number }[]
  >(Prisma.sql`
    SELECT a.id::text AS id, a.name,
      count(*) FILTER (WHERE e.status = 'SUCCESS')::int AS success,
      count(*) FILTER (WHERE e.status = 'FAILED')::int AS failed,
      count(*) FILTER (WHERE e.status = 'SKIPPED')::int AS skipped
    FROM "AutomationExecution" e JOIN "Automation" a ON a.id = e."automationId" AND a."tenantId" = e."tenantId"
    WHERE e."tenantId" = ${tenantId}::uuid AND e."createdAt" >= ${start} AND e."createdAt" < ${end}
    GROUP BY a.id, a.name ORDER BY count(*) DESC, a.name`);

  const dur = (r: DurationRow | undefined) => ({
    sampleSize: r?.n ?? 0,
    averageSeconds: r?.avg == null ? null : Math.round(r.avg),
    medianSeconds: r?.median == null ? null : Math.round(r.median),
  });

  return {
    timezone: TZ,
    range,
    summary: {
      newConversations: sum('newConversations'),
      closedConversations: sum('closedConversations'),
      inbound: sum('inbound'),
      outbound: sum('outbound'),
      /** Conversas criadas no período: da 1ª mensagem do cliente à 1ª resposta (bot ou humano). */
      firstResponse: dur(firstResponse[0]),
      /** Idem, mas só a 1ª resposta de um atendente humano. */
      firstHumanResponse: dur(humanResponse[0]),
      /** Encerradas no período: da criação ao encerramento. Só conversas com `closedAt` registrado. */
      resolution: dur(resolution[0]),
    },
    series,
    byHour,
    agents,
    automations,
  };
}

function messagesPerDay(
  tenantId: string,
  direction: 'INBOUND' | 'OUTBOUND',
  start: Date,
  end: Date,
) {
  return getPrisma().$queryRaw<DayRow[]>(Prisma.sql`
    SELECT ${localDaySql('createdAt')} AS day, count(*)::int AS count FROM "Message"
    WHERE "tenantId" = ${tenantId}::uuid AND direction = ${direction}::"MessageDirection"
      AND "createdAt" >= ${start} AND "createdAt" < ${end} GROUP BY 1`);
}

/** Tempo até a primeira resposta, por conversa criada no período (conversas sem resposta ficam de fora). */
function responseTimes(tenantId: string, start: Date, end: Date, humanOnly: boolean) {
  const responder = humanOnly ? Prisma.sql`AND o.sender = 'AGENT'` : Prisma.empty;
  return getPrisma().$queryRaw<DurationRow[]>(Prisma.sql`
    WITH t AS (
      SELECT c.id,
        (SELECT min(i."createdAt") FROM "Message" i WHERE i."conversationId" = c.id AND i.direction = 'INBOUND') AS first_in
      FROM "Conversation" c
      WHERE c."tenantId" = ${tenantId}::uuid AND c."createdAt" >= ${start} AND c."createdAt" < ${end}
    ), d AS (
      SELECT extract(epoch FROM (
        SELECT min(o."createdAt") FROM "Message" o
        WHERE o."conversationId" = t.id AND o.direction = 'OUTBOUND' ${responder} AND o."createdAt" >= t.first_in
      ) - t.first_in) AS secs
      FROM t WHERE t.first_in IS NOT NULL
    )
    SELECT avg(secs)::float AS avg,
           (percentile_cont(0.5) WITHIN GROUP (ORDER BY secs))::float AS median,
           count(secs)::int AS n
    FROM d WHERE secs IS NOT NULL`);
}

// ---------- CSV ----------
export type Dataset = 'daily' | 'agents' | 'automations';

/** Evita injeção de fórmula ao abrir no Excel/Sheets: prefixa células que começam com = + - @. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(report: Awaited<ReturnType<typeof getReport>>, dataset: Dataset): string {
  const rows: (string | number)[][] =
    dataset === 'daily'
      ? [
          [
            'dia',
            'novas_conversas',
            'conversas_encerradas',
            'mensagens_recebidas',
            'mensagens_enviadas',
          ],
          ...report.series.map((d) => [
            d.day,
            d.newConversations,
            d.closedConversations,
            d.inbound,
            d.outbound,
          ]),
        ]
      : dataset === 'agents'
        ? [
            ['atendente', 'mensagens_enviadas', 'conversas_atendidas'],
            ...report.agents.map((a) => [a.name, a.messages, a.conversations]),
          ]
        : [
            ['automacao', 'sucesso', 'falha', 'ignorada'],
            ...report.automations.map((a) => [a.name, a.success, a.failed, a.skipped]),
          ];
  // BOM para o Excel reconhecer UTF-8; separador vírgula.
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
