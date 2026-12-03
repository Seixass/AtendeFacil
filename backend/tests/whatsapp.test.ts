import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { computeSignature } from '../src/integrations/whatsapp/signature';
import { disconnectPrisma, getPrisma } from '../src/shared/prisma';

const app = createApp();
const SECRET = 'segredo-do-app-de-teste';
const VERIFY = 'token-de-verificacao-de-teste';
const PASSWORD = 'senha-segura-123';
const uniq = () => randomUUID().slice(0, 8);
const prisma = () => getPrisma();

async function tenantWithPhone(label = 'Empresa') {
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

function inboundPayload(pnid: string, wamid: string, from = '5511999990000', text = 'olá') {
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

function statusPayload(pnid: string, wamid: string, status: string, errors?: unknown[]) {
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

const signed = (payload: unknown, secret = SECRET) => {
  const raw = JSON.stringify(payload);
  return request(app)
    .post('/webhooks/whatsapp')
    .set('Content-Type', 'application/json')
    .set('X-Hub-Signature-256', computeSignature(raw, secret))
    .send(raw);
};

afterAll(async () => {
  await disconnectPrisma();
});

describe('configuração do número WhatsApp', () => {
  it('cadastra, criptografa o token e nunca o devolve', async () => {
    const { agent, pnid } = await tenantWithPhone();
    const list = await agent.get('/whatsapp/phone-numbers');
    expect(list.body.phoneNumbers).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toMatch(/token|cipher|EAAG/i);
    const account = await prisma().whatsAppAccount.findFirstOrThrow({
      where: { phoneNumbers: { some: { metaPhoneNumberId: pnid } } },
    });
    expect(account.accessTokenCipher).not.toContain('EAAG');
  });

  it('AGENT não cadastra; número duplicado dá 409; listagem é isolada por empresa', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const dup = await b.agent.post('/whatsapp/accounts').send({
      wabaId: `waba-${uniq()}`,
      name: 'Dup',
      accessToken: 'EAAG-token-secreto-da-meta',
      phoneNumberId: a.pnid,
      displayPhone: '+1 555 000 0001',
    });
    expect(dup.status).toBe(409);

    const agentEmail = `ag-${uniq()}@exemplo.com`;
    await a.agent.post('/users').send({ name: 'Agente', email: agentEmail, password: PASSWORD });
    const ag = request.agent(app);
    await ag.post('/auth/login').send({ email: agentEmail, password: PASSWORD });
    const denied = await ag.post('/whatsapp/accounts').send({
      wabaId: 'x1',
      name: 'Nope',
      accessToken: 'EAAG-token-secreto-da-meta',
      phoneNumberId: `pn-${uniq()}`,
      displayPhone: '+1 555 000 0002',
    });
    expect(denied.status).toBe(403);

    const listB = await b.agent.get('/whatsapp/phone-numbers');
    expect(listB.body.phoneNumbers).toHaveLength(1);
    expect(listB.body.phoneNumbers[0].metaPhoneNumberId).toBe(b.pnid);
  });
});

describe('webhook GET (verificação)', () => {
  it('devolve o challenge com token correto', async () => {
    const res = await request(app).get('/webhooks/whatsapp').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': VERIFY,
      'hub.challenge': '123456',
    });
    expect(res.status).toBe(200);
    expect(res.text).toBe('123456');
  });
  it('nega token errado, modo errado e parâmetros ausentes', async () => {
    const bad = { 'hub.mode': 'subscribe', 'hub.verify_token': 'errado', 'hub.challenge': '1' };
    expect((await request(app).get('/webhooks/whatsapp').query(bad)).status).toBe(403);
    expect(
      (
        await request(app)
          .get('/webhooks/whatsapp')
          .query({ ...bad, 'hub.mode': 'x', 'hub.verify_token': VERIFY })
      ).status,
    ).toBe(403);
    expect((await request(app).get('/webhooks/whatsapp')).status).toBe(403);
  });
});

describe('webhook POST (recebimento)', () => {
  it('rejeita sem assinatura ou com assinatura inválida', async () => {
    const body = inboundPayload('qualquer', `wamid.${uniq()}`);
    expect((await request(app).post('/webhooks/whatsapp').send(body)).status).toBe(401);
    expect((await signed(body, 'segredo-errado')).status).toBe(401);
  });

  it('registra contato, conversa e mensagem no tenant dono do número', async () => {
    const t = await tenantWithPhone();
    const wamid = `wamid.${uniq()}`;
    expect(
      (await signed(inboundPayload(t.pnid, wamid, '5511988887777', 'quero agendar'))).status,
    ).toBe(200);

    const msg = await prisma().message.findUniqueOrThrow({
      where: { waMessageId: wamid },
      include: { conversation: { include: { contact: true } } },
    });
    expect(msg.tenantId).toBe(t.tenantId);
    expect(msg.body).toBe('quero agendar');
    expect(msg.direction).toBe('INBOUND');
    expect(msg.conversation.contact.waId).toBe('5511988887777');
    expect(msg.conversation.contact.name).toBe('Cliente');
    expect(msg.conversation.lastInboundAt).not.toBeNull();

    const ev = await prisma().webhookEvent.findUniqueOrThrow({
      where: { idempotencyKey: `msg:${wamid}` },
    });
    expect(ev.status).toBe('PROCESSED');
    expect(ev.tenantId).toBe(t.tenantId);
  });

  it('é idempotente: reentrega não duplica mensagem', async () => {
    const t = await tenantWithPhone();
    const wamid = `wamid.${uniq()}`;
    const payload = inboundPayload(t.pnid, wamid);
    expect((await signed(payload)).status).toBe(200);
    expect((await signed(payload)).status).toBe(200);
    expect(await prisma().message.count({ where: { waMessageId: wamid } })).toBe(1);
    expect(await prisma().webhookEvent.count({ where: { idempotencyKey: `msg:${wamid}` } })).toBe(
      1,
    );
  });

  it('reutiliza a conversa aberta do mesmo contato', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`));
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`));
    expect(await prisma().conversation.count({ where: { tenantId: t.tenantId } })).toBe(1);
    expect(await prisma().message.count({ where: { tenantId: t.tenantId } })).toBe(2);
  });

  it('ignora número desconhecido sem criar dados', async () => {
    const wamid = `wamid.${uniq()}`;
    expect((await signed(inboundPayload(`desconhecido-${uniq()}`, wamid))).status).toBe(200);
    expect(await prisma().message.count({ where: { waMessageId: wamid } })).toBe(0);
    const ev = await prisma().webhookEvent.findUniqueOrThrow({
      where: { idempotencyKey: `msg:${wamid}` },
    });
    expect(ev.status).toBe('IGNORED');
  });

  it('o mesmo cliente falando com duas empresas gera dados separados', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await signed(inboundPayload(a.pnid, `wamid.${uniq()}`, '5511900000001'));
    await signed(inboundPayload(b.pnid, `wamid.${uniq()}`, '5511900000001'));
    const ca = await prisma().contact.findMany({
      where: { waId: '5511900000001', tenantId: a.tenantId },
    });
    const cb = await prisma().contact.findMany({
      where: { waId: '5511900000001', tenantId: b.tenantId },
    });
    expect(ca).toHaveLength(1);
    expect(cb).toHaveLength(1);
    expect(ca[0]!.id).not.toBe(cb[0]!.id);
  });

  it('payload malformado com assinatura válida responde 200 e não grava nada', async () => {
    const before = await prisma().webhookEvent.count();
    expect((await signed({ foo: 'bar' })).status).toBe(200);
    expect(await prisma().webhookEvent.count()).toBe(before);
  });
});

describe('atualização de status', () => {
  async function outboundMessage(t: Awaited<ReturnType<typeof tenantWithPhone>>, wamid: string) {
    const conv = await prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
    return prisma().message.create({
      data: {
        tenantId: t.tenantId,
        conversationId: conv.id,
        direction: 'OUTBOUND',
        sender: 'AGENT',
        status: 'SENT',
        body: 'resposta',
        waMessageId: wamid,
      },
    });
  }

  it('avança sent → delivered → read e não regride com evento atrasado', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`));
    const wamid = `wamid.out-${uniq()}`;
    const msg = await outboundMessage(t, wamid);

    await signed(statusPayload(t.pnid, wamid, 'read'));
    expect((await prisma().message.findUniqueOrThrow({ where: { id: msg.id } })).status).toBe(
      'READ',
    );
    await signed(statusPayload(t.pnid, wamid, 'delivered'));
    expect((await prisma().message.findUniqueOrThrow({ where: { id: msg.id } })).status).toBe(
      'READ',
    );
  });

  it('registra falha com código de erro', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`));
    const wamid = `wamid.out-${uniq()}`;
    const msg = await outboundMessage(t, wamid);
    await signed(
      statusPayload(t.pnid, wamid, 'failed', [{ code: 131047, title: 'Re-engagement message' }]),
    );
    const updated = await prisma().message.findUniqueOrThrow({ where: { id: msg.id } });
    expect(updated.status).toBe('FAILED');
    expect(updated.errorCode).toBe('131047');
  });

  it('um número não atualiza mensagens de outra empresa', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await signed(inboundPayload(a.pnid, `wamid.${uniq()}`));
    const wamid = `wamid.out-${uniq()}`;
    const msg = await outboundMessage(a, wamid);
    await signed(statusPayload(b.pnid, wamid, 'read'));
    expect((await prisma().message.findUniqueOrThrow({ where: { id: msg.id } })).status).toBe(
      'SENT',
    );
  });
});

describe('envio de mensagens', () => {
  const fetchMock = vi.fn();
  beforeEach(() => vi.stubGlobal('fetch', fetchMock));
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  async function openConversation(t: Awaited<ReturnType<typeof tenantWithPhone>>) {
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511977776666'));
    return prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
  }

  it('envia pela Graph API configurada com o token da empresa e marca como SENT', async () => {
    const t = await tenantWithPhone();
    const conv = await openConversation(t);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          messaging_product: 'whatsapp',
          contacts: [{ input: 'x', wa_id: 'x' }],
          messages: [{ id: 'wamid.SAIDA' }],
        }),
        { status: 200 },
      ),
    );

    const res = await t.agent
      .post(`/conversations/${conv.id}/messages`)
      .send({ text: 'Olá! Como posso ajudar?' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('SENT');
    expect(res.body.waMessageId).toBe('wamid.SAIDA');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`https://graph.facebook.com/v26.0/${t.pnid}/messages`);
    expect(init.headers.Authorization).toBe('Bearer EAAG-token-secreto-da-meta');
    expect(JSON.parse(init.body)).toMatchObject({
      messaging_product: 'whatsapp',
      to: '5511977776666',
      type: 'text',
      text: { body: 'Olá! Como posso ajudar?' },
    });
    const updated = await prisma().conversation.findUniqueOrThrow({ where: { id: conv.id } });
    expect(updated.status).toBe('WITH_AGENT');
  });

  it('bloqueia envio fora da janela de 24h (422) sem chamar a Meta', async () => {
    const t = await tenantWithPhone();
    const conv = await openConversation(t);
    await prisma().conversation.update({
      where: { id: conv.id },
      data: { lastInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    const res = await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('WINDOW_CLOSED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falha da Meta vira 502 e a mensagem fica FAILED', async () => {
    const t = await tenantWithPhone();
    const conv = await openConversation(t);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Token expirado', code: 190 } }), {
        status: 401,
      }),
    );
    const res = await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' });
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('EAAG');
    const failed = await prisma().message.findFirstOrThrow({
      where: { conversationId: conv.id, direction: 'OUTBOUND' },
    });
    expect(failed.status).toBe('FAILED');
    expect(failed.errorCode).toBe('190');
  });

  it('falha de rede também vira 502', async () => {
    const t = await tenantWithPhone();
    const conv = await openConversation(t);
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(
      (await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' })).status,
    ).toBe(502);
  });

  it('não envia em conversa de outra empresa (404) e exige autenticação e texto válido', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const conv = await openConversation(a);
    expect(
      (await b.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' })).status,
    ).toBe(404);
    expect(
      (await request(app).post(`/conversations/${conv.id}/messages`).send({ text: 'oi' })).status,
    ).toBe(401);
    expect(
      (await a.agent.post(`/conversations/${conv.id}/messages`).send({ text: '   ' })).status,
    ).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
