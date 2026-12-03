import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from '../src/shared/crypto';
import { parseWebhookPayload } from '../src/integrations/whatsapp/message-parser';
import { computeSignature, verifySignature } from '../src/integrations/whatsapp/signature';

describe('assinatura X-Hub-Signature-256', () => {
  const body = Buffer.from('{"a":1}');
  const secret = 's3cret';

  it('aceita assinatura válida', () => {
    expect(verifySignature(body, computeSignature(body, secret), secret)).toBe(true);
  });
  it('rejeita corpo adulterado, segredo errado, prefixo ausente e lixo', () => {
    const sig = computeSignature(body, secret);
    expect(verifySignature(Buffer.from('{"a":2}'), sig, secret)).toBe(false);
    expect(verifySignature(body, sig, 'outro')).toBe(false);
    expect(verifySignature(body, sig.replace('sha256=', ''), secret)).toBe(false);
    expect(verifySignature(body, 'sha256=zzzz', secret)).toBe(false);
    expect(verifySignature(body, undefined, secret)).toBe(false);
  });
});

describe('criptografia de segredos (AES-256-GCM)', () => {
  it('faz round-trip e não guarda texto puro', () => {
    const cipher = encryptSecret('EAAG-token-da-meta');
    expect(cipher).not.toContain('EAAG');
    expect(decryptSecret(cipher)).toBe('EAAG-token-da-meta');
  });
  it('detecta adulteração', () => {
    const parts = encryptSecret('abc').split(':');
    parts[3] = Buffer.from('adulterado').toString('base64');
    expect(() => decryptSecret(parts.join(':'))).toThrow();
  });
});

describe('message-parser', () => {
  const payload = {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA',
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'PN1', display_phone_number: '15550000000' },
              contacts: [{ wa_id: '5511999990000', profile: { name: 'Maria' } }],
              messages: [
                {
                  id: 'wamid.1',
                  from: '5511999990000',
                  timestamp: '1700000000',
                  type: 'text',
                  text: { body: 'oi' },
                },
                { from: 'sem-id' },
              ],
              statuses: [{ id: 'wamid.2', status: 'delivered', recipient_id: '5511999990000' }],
            },
          },
        ],
      },
    ],
  };

  it('extrai mensagens, status e nome do contato; descarta itens malformados', () => {
    const r = parseWebhookPayload(payload);
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({
      id: 'wamid.1',
      phoneNumberId: 'PN1',
      contactName: 'Maria',
    });
    expect(r.messages[0]!.text?.body).toBe('oi');
    expect(r.statuses).toHaveLength(1);
    expect(r.skipped).toBe(1);
  });
  it('ignora campos que não são "messages" e lixo', () => {
    const other = structuredClone(payload);
    other.entry[0]!.changes[0]!.field = 'account_update';
    expect(parseWebhookPayload(other).messages).toHaveLength(0);
    expect(parseWebhookPayload(null)).toEqual({ messages: [], statuses: [], skipped: 0 });
    expect(parseWebhookPayload({ entry: 'x' }).messages).toHaveLength(0);
  });
});
