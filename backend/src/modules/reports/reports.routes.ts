import { Router } from 'express';
import { z } from 'zod';
import { auth, authenticate, requireRole } from '../auth/auth.middleware';
import { localDay } from '../dashboard/dashboard.service';
import { defaultRange, getReport, toCsv } from './reports.service';

export const reportsRouter = Router();

// Relatórios expõem desempenho de atendentes: restritos a OWNER/ADMIN.
reportsRouter.use('/reports', authenticate, requireRole('OWNER', 'ADMIN'));

const query = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  dataset: z.enum(['daily', 'agents', 'automations']).default('daily'),
});

function range(q: z.infer<typeof query>) {
  const d = defaultRange(localDay(new Date()));
  return { from: q.from ?? (q.to ? q.to : d.from), to: q.to ?? d.to };
}

reportsRouter.get('/reports', async (req, res) => {
  const q = query.parse(req.query);
  res.json(await getReport(auth(req).tenantId, range(q)));
});

reportsRouter.get('/reports/export.csv', async (req, res) => {
  const q = query.parse(req.query);
  const r = range(q);
  const csv = toCsv(await getReport(auth(req).tenantId, r), q.dataset);
  res
    .type('text/csv; charset=utf-8')
    .set(
      'Content-Disposition',
      `attachment; filename="relatorio-${q.dataset}-${r.from}_${r.to}.csv"`,
    )
    .send(csv);
});
