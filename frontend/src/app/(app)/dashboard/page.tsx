'use client';

import { useEffect, useState } from 'react';
import { Card, ErrorBanner, Skeleton } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { DashboardMetrics } from '@/lib/types';

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const shortDay = (iso: string) => weekday.format(new Date(`${iso}T12:00:00Z`)).replace('.', '');
const dayMonth = (iso: string) => iso.slice(8) + '/' + iso.slice(5, 7);

function MessagesChart({ series }: { series: DashboardMetrics['messages']['series'] }) {
  const max = Math.max(1, ...series.flatMap((d) => [d.inbound, d.outbound]));
  return (
    <div>
      <div
        className="flex h-40 items-end gap-2 sm:gap-4"
        role="img"
        aria-label="Mensagens recebidas e enviadas por dia"
      >
        {series.map((d) => (
          <div key={d.day} className="flex h-full flex-1 flex-col justify-end">
            <div className="flex flex-1 items-end justify-center gap-1">
              <div
                title={`Recebidas: ${d.inbound}`}
                className="w-full max-w-4 rounded-t bg-info"
                style={{ height: `${(d.inbound / max) * 100}%`, minHeight: d.inbound ? 3 : 0 }}
              />
              <div
                title={`Enviadas: ${d.outbound}`}
                className="w-full max-w-4 rounded-t bg-accent"
                style={{ height: `${(d.outbound / max) * 100}%`, minHeight: d.outbound ? 3 : 0 }}
              />
            </div>
            <p className="mt-2 text-center text-xs text-muted">
              {shortDay(d.day)}
              <span className="hidden sm:block">{dayMonth(d.day)}</span>
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded bg-info" /> Recebidas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded bg-accent" /> Enviadas
        </span>
      </div>
      <table className="sr-only">
        <caption>Mensagens por dia</caption>
        <thead>
          <tr>
            <th>Dia</th>
            <th>Recebidas</th>
            <th>Enviadas</th>
          </tr>
        </thead>
        <tbody>
          {series.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>{d.inbound}</td>
              <td>{d.outbound}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardPage() {
  const [m, setM] = useState<DashboardMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<DashboardMetrics>('/dashboard/metrics')
      .then(setM)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, []);

  return (
    <div className="mx-auto h-full max-w-4xl space-y-6 overflow-y-auto p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold">Painel</h1>
        <p className="text-sm text-muted">Últimos {m?.periodDays ?? 7} dias</p>
      </div>
      <ErrorBanner message={error} onRetry={() => window.location.reload()} />
      {!m && !error && (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-56" />
        </div>
      )}
      {m && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Conversas abertas"
              value={m.conversations.open}
              hint={`${m.conversations.newInPeriod} novas no período`}
            />
            <Stat label="Aguardando atendente" value={m.conversations.byStatus.WAITING_AGENT} />
            <Stat label="Contatos" value={m.contacts} />
            <Stat
              label="Respostas automáticas"
              value={`${m.messages.automationShare}%`}
              hint="das mensagens enviadas"
            />
          </div>

          <Card>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Mensagens por dia</h2>
              <p className="text-sm text-muted">
                {m.messages.totals.inbound} recebidas · {m.messages.totals.outbound} enviadas
              </p>
            </div>
            <MessagesChart series={m.messages.series} />
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <h2 className="mb-2 font-semibold">Conversas por situação</h2>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt>Automático</dt>
                  <dd className="font-medium">{m.conversations.byStatus.BOT}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Aguardando atendente</dt>
                  <dd className="font-medium">{m.conversations.byStatus.WAITING_AGENT}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Em atendimento</dt>
                  <dd className="font-medium">{m.conversations.byStatus.WITH_AGENT}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Encerradas</dt>
                  <dd className="font-medium">{m.conversations.byStatus.CLOSED}</dd>
                </div>
              </dl>
            </Card>
            <Card>
              <h2 className="mb-2 font-semibold">Automações</h2>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt>Executadas com sucesso</dt>
                  <dd className="font-medium">{m.automations.executions.SUCCESS}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Com falha</dt>
                  <dd className="font-medium text-danger">{m.automations.executions.FAILED}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Ignoradas (limite)</dt>
                  <dd className="font-medium">{m.automations.executions.SKIPPED}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Enviadas por atendentes</dt>
                  <dd className="font-medium">{m.messages.outboundBySender.AGENT}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
