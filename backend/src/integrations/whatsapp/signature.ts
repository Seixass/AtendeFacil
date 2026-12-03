import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Valida o header X-Hub-Signature-256 (`sha256=<hex>`): HMAC-SHA256 do corpo BRUTO com o App Secret.
 * Comparação em tempo constante.
 */
export function verifySignature(
  rawBody: Buffer,
  header: string | undefined,
  appSecret: string,
): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const received = Buffer.from(header.slice('sha256='.length), 'hex');
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function computeSignature(rawBody: Buffer | string, appSecret: string): string {
  return `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
}
