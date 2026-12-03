import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { computeSignature } from '../src/integrations/whatsapp/signature';
import { expect } from 'vitest';
import { getPrisma } from '../src/shared/prisma';

export const app = createApp();
export const SECRET = 'segredo-do-app-de-teste';
export const VERIFY = 'token-de-verificacao-de-teste';
export const PASSWORD = 'senha-segura-123';
export const uniq = () => randomUUID().slice(0, 8);
export const prisma = () => getPrisma();

export async function tenantWithPhone(label = 'Empresa') {
  const agent = request.agent(app);
  const email = `${label.toLowerCase()}-${uniq()}@exemplo.com`;
  const reg = await agent
    .post('/auth/register')
    .send({ name: 'Dono', email, password: PASSWORD, companyName: `Empresa ${label}` });
  const pnid = `pn-${uniq()}`;
  const res = await agent.post('/whatsapp/accounts').send({
    wabaId: `waba-${uniq()}`,
    name: 'Conta teste',
    accessToken: 'EAAG-token-secreto-da-meta',
    phoneNumberId: pnid,
    displayPhone: '+1 555 000 0000',
  });
  expect(res.status).toBe(201);
  return { agent, pnid, tenantId: reg.body.tenant.id as string, email };
}

export function inboundPayload(pnid: string, wamid: string, from = '5511999990000', text = 'olá') {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA',
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: pnid, display_phone_number: '15550000000' },
              contacts: [{ wa_id: from, profile: { name: 'Cliente' } }],
              messages: [
                {
                  id: wamid,
                  from,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: 'text',
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

export function statusPayload(pnid: string, wamid: string, status: string, errors?: unknown[]) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA',
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: pnid },
              statuses: [
                { id: wamid, status, recipient_id: '5511999990000', ...(errors ? { errors } : {}) },
              ],
            },
          },
        ],
      },
    ],
  };
}

export const signed = (payload: unknown, secret = SECRET) => {
  const raw = JSON.stringify(payload);
  return request(app)
    .post('/webhooks/whatsapp')
    .set('Content-Type', 'application/json')
    .set('X-Hub-Signature-256', computeSignature(raw, secret))
    .send(raw);
};
