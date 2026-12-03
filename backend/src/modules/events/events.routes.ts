import { Router } from 'express';
import { subscribeTenantEvents } from '../../shared/events';
import { auth, authenticate } from '../auth/auth.middleware';

export const eventsRouter = Router();

/** Server-Sent Events: notifica o painel de atendimento sobre mudanças da própria empresa. */
eventsRouter.get('/events', authenticate, (req, res) => {
  const { tenantId } = auth(req);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  const unsubscribe = subscribeTenantEvents(tenantId, (event) => {
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  });
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});
