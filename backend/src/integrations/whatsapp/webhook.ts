import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { getEnv } from '../../config/env';
import { AppError, forbidden, unauthorized } from '../../shared/errors';
import { logger } from '../../shared/logger';
import { type ParsedWebhook, parseWebhookPayload } from './message-parser';
import { verifySignature } from './signature';

export type WebhookHandler = (parsed: ParsedWebhook) => Promise<void>;

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Camada de transporte do webhook (verificação, assinatura, parsing).
 * Regras de negócio ficam no `handler` injetado.
 */
export function createWebhookRouter(handler: WebhookHandler): Router {
  const router = Router();

  // Verificação do endpoint (hub.mode / hub.verify_token / hub.challenge)
  router.get('/webhooks/whatsapp', (req, res) => {
    const expected = getEnv().META_WEBHOOK_VERIFY_TOKEN;
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (
      expected &&
      mode === 'subscribe' &&
      typeof token === 'string' &&
      typeof challenge === 'string' &&
      safeEqual(token, expected)
    ) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    throw forbidden('Verificação do webhook falhou');
  });

  router.post('/webhooks/whatsapp', async (req, res) => {
    const secret = getEnv().META_APP_SECRET;
    // Falha fechada: sem segredo configurado, nada é aceito.
    if (!secret)
      throw new AppError(503, 'WEBHOOK_NOT_CONFIGURED', 'META_APP_SECRET não configurado');
    const signature = req.headers['x-hub-signature-256'];
    if (
      !req.rawBody ||
      typeof signature !== 'string' ||
      !verifySignature(req.rawBody, signature, secret)
    ) {
      throw unauthorized('Assinatura inválida');
    }

    const parsed = parseWebhookPayload(req.body);
    if (parsed.skipped > 0) logger.warn({ skipped: parsed.skipped }, 'Itens de webhook ignorados');
    await handler(parsed);
    res.sendStatus(200);
  });

  return router;
}
