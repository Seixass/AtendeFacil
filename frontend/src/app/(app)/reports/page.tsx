'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, EmptyState, ErrorBanner, Skeleton } from '@/components/ui';
import { t } from '@/lib/i18n';
import { api, download, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDuration } from '@/lib/format';
import type { DurationStat, ReportData } from '@/lib/types';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));
const dayMonth = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

const PRESETS = [
  { label: '7 dias', days: 7 },
  { label: '30 dias', days: 30 },
  { label: '90 dias', days: 90 },
];

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

const durationHint = (d: DurationStat) =>
  d.sampleSize === 0
    ? 'sem dados no período'
    : `mediana ${formatDuration(d.medianSeconds)} · ${d.sampleSize} conversa${d.sampleSize > 1 ? 's' : ''}`;

function Bars({
  items,
  label,
}: {
  items: { key: string; label: string; value: number }[];
  label: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      <div className="flex h-32 items-end gap-px" role="img" aria-label={label}>
        {items.map((i) => (
          <div
            key={i.key}
            title={`${i.label}: ${i.value}`}
            className="flex-1 rounded-t bg-info"
            style={{ height: `${(i.value / max) * 100}%`, minHeight: i.value ? 2 : 0 }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{items[0]?.label}</span>
        <span>{items.at(-1)?.label}</span>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {items.map((i) => (
            <tr key={i.key}>
              <td>{i.label}</td>
              <td>{i.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportsPage() {
  const { session } = useAuth();
  const allowed = session?.role === 'OWNER' || session?.role === 'ADMIN';
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(daysAgo(0));
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<ReportData>(`/reports?from=${from}&to=${to}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    if (allowed) void load();
    // Carrega só na entrada; depois, ao clicar em Aplicar ou nos atalhos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  if (!allowed) {
    return (
      <EmptyState
        icon="lock"
        title={t.common.noPermission}
        description="Relatórios estão disponíveis apenas para proprietários e administradores."
      />
    );
  }

  const exportCsv = (dataset: 'daily' | 'agents' | 'automations') =>
    download(`/reports/export.csv?dataset=${dataset}&from=${from}&to=${to}`, 'relatorio.csv').catch(
      (err: unknown) => setError(errorMessage(err)),
    );

  const s = data?.summary;
  return (
    <div className="mx-auto h-full max-w-5xl space-y-6 overflow-y-auto p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold">Relatórios</h1>
        <p className="text-sm text-muted">
          Horários no fuso {data?.timezone ?? 'America/Sao_Paulo'} · período máximo de 92 dias
        </p>
      </div>

      <Card>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <label className="text-sm">
            <span className="block text-xs font-medium text-muted">De</span>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 rounded-lg border border-line px-2 py-1.5"
              required
            />
          </label>
          <label className="text-sm">
            <span className="block text-xs font-medium text-muted">Até</span>
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 rounded-lg border border-line px-2 py-1.5"
              required
            />
          </label>
          <Button type="submit" disabled={loading}>
            {loading ? 'Carregando…' : 'Aplicar'}
          </Button>
          <div className="flex gap-1">
            {PRESETS.map((p) => (
              <Button
                key={p.days}
                type="button"
                variant="secondary"
                onClick={() => {
                  setFrom(daysAgo(p.days - 1));
                  setTo(daysAgo(0));
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </form>
      </Card>

      <ErrorBanner message={error} onRetry={() => void load()} />
      {!data && !error && (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-48" />
        </div>
      )}

      {data && s && (
        <>
          <p className="text-sm text-muted">
            Período exibido: {dayMonth(data.range.from)} a {dayMonth(data.range.to)}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Novas conversas" value={s.newConversations} />
            <Stat label="Encerradas" value={s.closedConversations} />
            <Stat label="Mensagens recebidas" value={s.inbound} />
            <Stat label="Mensagens enviadas" value={s.outbound} />
            <Stat
              label="1ª resposta (bot ou humano)"
              value={formatDuration(s.firstResponse.averageSeconds)}
              hint={durationHint(s.firstResponse)}
            />
            <Stat
              label="1ª resposta humana"
              value={formatDuration(s.firstHumanResponse.averageSeconds)}
              hint={durationHint(s.firstHumanResponse)}
            />
            <Stat
              label="Tempo até encerrar"
              value={formatDuration(s.resolution.averageSeconds)}
              hint={durationHint(s.resolution)}
            />
          </div>
          <p className="text-xs text-muted">
            Valores grandes são médias; a mediana ao lado resiste a casos extremos. Conversas
            encerradas antes do registro de horário de encerramento não entram no tempo até
            encerrar, e mensagens de atendentes antigas não têm autoria.
          </p>

          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Mensagens recebidas por dia</h2>
              <Button variant="secondary" onClick={() => void exportCsv('daily')}>
                Exportar CSV
              </Button>
            </div>
            <Bars
              label="Mensagens recebidas por dia"
              items={data.series.map((d) => ({
                key: d.day,
                label: dayMonth(d.day),
                value: d.inbound,
              }))}
            />
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold">Horários de pico (mensagens recebidas)</h2>
            <Bars
              label="Mensagens recebidas por hora do dia"
              items={data.byHour.map((h) => ({
                key: String(h.hour),
                label: `${String(h.hour).padStart(2, '0')}h`,
                value: h.inbound,
              }))}
            />
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Atendentes</h2>
                <Button variant="secondary" onClick={() => void exportCsv('agents')}>
                  Exportar CSV
                </Button>
              </div>
              {data.agents.length === 0 ? (
                <p className="text-sm text-muted">Nenhuma resposta de atendente no período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th className="py-1">Nome</th>
                      <th className="py-1 text-right">Mensagens</th>
                      <th className="py-1 text-right">Conversas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.agents.map((a) => (
                      <tr key={a.id} className="border-t border-line">
                        <td className="py-1.5">{a.name}</td>
                        <td className="py-1.5 text-right">{a.messages}</td>
                        <td className="py-1.5 text-right">{a.conversations}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Automações</h2>
                <Button variant="secondary" onClick={() => void exportCsv('automations')}>
                  Exportar CSV
                </Button>
              </div>
              {data.automations.length === 0 ? (
                <p className="text-sm text-muted">Nenhuma automação executada no período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th className="py-1">Nome</th>
                      <th className="py-1 text-right">Sucesso</th>
                      <th className="py-1 text-right">Falha</th>
                      <th className="py-1 text-right">Ignorada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.automations.map((a) => (
                      <tr key={a.id} className="border-t border-line">
                        <td className="py-1.5">{a.name}</td>
                        <td className="py-1.5 text-right">{a.success}</td>
                        <td className="py-1.5 text-right text-danger">{a.failed}</td>
                        <td className="py-1.5 text-right">{a.skipped}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
