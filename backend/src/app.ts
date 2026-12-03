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
import { createWebhookRouter } from './integrations/whatsapp/webhook';
import { processWebhook, setInboundListener } from './modules/whatsapp/inbound.service';
import { whatsappRouter } from './modules/whatsapp/whatsapp.routes';
import { messagesRouter } from './modules/messages/messages.routes';
import { conversationsRouter } from './modules/conversations/conversations.routes';
import { contactsRouter } from './modules/contacts/contacts.routes';
import { eventsRouter } from './modules/events/events.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { reportsRouter } from './modules/reports/reports.routes';
import { automationsRouter } from './modules/automations/automations.routes';
import { handleInboundMessage } from './modules/automations/automation.engine';

export function createApp() {
  const env = getEnv();
  const app = express();
  // Motor de automação reage às mensagens recebidas.
  setInboundListener(handleInboundMessage);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(pinoHttp({ logger }));
  app.use(
    express.json({
      limit: '1mb',
      // Guarda o corpo bruto para validar X-Hub-Signature-256 no webhook.
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());

  app.use(healthRouter);
  app.use(authRouter);
  app.use(usersRouter);
  app.use(tenantsRouter);
  app.use(whatsappRouter);
  app.use(conversationsRouter);
  app.use(messagesRouter);
  app.use(contactsRouter);
  app.use(eventsRouter);
  app.use(automationsRouter);
  app.use(dashboardRouter);
  app.use(reportsRouter);
  app.use(createWebhookRouter(processWebhook));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
