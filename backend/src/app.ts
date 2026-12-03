import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { getEnv } from './config/env';
import { logger } from './shared/logger';
import { errorHandler, notFoundHandler } from './shared/error-handler';
import { healthRouter } from './modules/health/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { tenantsRouter } from './modules/tenants/tenants.routes';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(pinoHttp({ logger }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(healthRouter);
  app.use(authRouter);
  app.use(usersRouter);
  app.use(tenantsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
