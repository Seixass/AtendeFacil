import { Router } from 'express';
import { auth, authenticate } from '../auth/auth.middleware';
import { getMetrics } from './dashboard.service';

export const dashboardRouter = Router();

dashboardRouter.get('/dashboard/metrics', authenticate, async (req, res) => {
  res.json(await getMetrics(auth(req).tenantId));
});
