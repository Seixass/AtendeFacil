import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { disconnectPrisma } from '../src/shared/prisma';
import { parseWebhookPayload } from '../src/integrations/whatsapp/message-parser';
import { prisma, signed, tenantWithPhone, uniq } from './helpers';
import * as docs from './meta-docs-fixtures';

type Tenant = Awaited<ReturnType<typeof tenantWithPhone>>;

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ messages: [{ id: `wamid.OUT-${uniq()}` }] }), { status: 200 }),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});
afterAll(async () => {
  await disconnectPrisma();
});

const wamid = () => `wamid.${uniq()}`;
const contactsOf = (t: Tenant) => prisma().contact.findMany({ where: { tenantId: t.tenantId } });
const conversationOf = (t: Tenant) =>
  prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });

describe('parser com os exemplos oficiais', () => {
  it('lê o exemplo de texto com telefone e BSUID', () => {
    const r = parseWebhookPayload(docs.textWithPhone('PN1', 'wamid.A'));
    expect(r.messages[0]).toMatchObject({
      id: 'wamid.A',
      from: '16505551234',
      from_user_id: docs.BSUID,
      phoneNumberId: 'PN1',
      contactName: 'Sheena Nelson',
    });
  });

  it('aceita mensagem SEM `from` (só BSUID) e herda o nome do contato', () => {
    const r = parseWebhookPayload(docs.textWithUsernameOnly('PN1', 'wamid.B'));
    expect(r.skipped).toBe(0);
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]!.from).toBeUndefined();
    expect(r.messages[0]).toMatchObject({ from_user_id: docs.BSUID, contactName: 'Sheena Nelson' });
  });

  it('descarta mensagem sem nenhum identificador de usuário', () => {
    const payload = docs.textWithPhone('PN1', 'wamid.C');
    const msg = payload.entry[0]!.changes[0]!.value.messages![0] as Record<string, unknown>;
    delete msg.from;
    delete msg.from_user_id;
    const r = parseWebhookPayload(payload);
    expect(r.messages).toHaveLength(0);
    expect(r.skipped).toBe(1);
  });

  it('lê status com e sem recipient_id e o erro oficial', () => {
    expect(parseWebhookPayload(docs.statusSentWithPricing('PN1', 'w1')).statuses[0]!.status).toBe(
      'sent',
    );
    const bsuidOnly = parseWebhookPayload(docs.statusDeliveredBsuidOnly('PN1', 'w2'));
    expect(bsuidOnly.statuses[0]).toMatchObject({ status: 'delivered' });
    expect(bsuidOnly.statuses[0]!.recipient_id).toBeUndefined();
    const failed = parseWebhookPayload(docs.statusFailed('PN1', 'w3')).statuses[0]!;
    expect(failed.errors?.[0]).toMatchObject({ code: 131049 });
  });
});

describe('usuário só com BSUID (nome de usuário adotado)', () => {
  it('guarda a mensagem, cria contato sem telefone e conversa', async () => {
    const t = await tenantWithPhone();
    const id = wamid();
    expect(
      (await signed(docs.textWithUsernameOnly(t.pnid, id, `US.${uniq()}`, 'Olá, sem telefone')))
        .status,
    ).toBe(200);

    const contacts = await contactsOf(t);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ waId: null, name: 'Sheena Nelson' });
    expect(contacts[0]!.bsuid).toMatch(/^US\./);

    const msg = await prisma().message.findUniqueOrThrow({ where: { waMessageId: id } });
    expect(msg.body).toBe('Olá, sem telefone');
    const ev = await prisma().webhookEvent.findUniqueOrThrow({
      where: { idempotencyKey: `msg:${id}` },
    });
    expect(ev.status).toBe('PROCESSED');
  });

  it('responde pelo BSUID usando `recipient` (sem `to`)', async () => {
    const t = await tenantWithPhone();
    const bsuid = `US.${uniq()}`;
    await signed(docs.textWithUsernameOnly(t.pnid, wamid(), bsuid));
    const conv = await conversationOf(t);

    const res = await t.agent
      .post(`/conversations/${conv.id}/messages`)
      .send({ text: 'Oi! Tudo bem?' });
    expect(res.status).toBe(201);
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent).toMatchObject({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      type: 'text',
      recipient: bsuid,
    });
    expect(sent.to).toBeUndefined();
  });

  it('quando o mesmo usuário aparece depois com telefone, completa o mesmo contato', async () => {
    const t = await tenantWithPhone();
    const bsuid = `US.${uniq()}`;
    await signed(docs.textWithUsernameOnly(t.pnid, wamid(), bsuid));

    const withPhone = docs.textWithPhone(t.pnid, wamid());
    const m = withPhone.entry[0]!.changes[0]!.value.messages![0] as Record<string, unknown>;
    m.from_user_id = bsuid;
    (withPhone.entry[0]!.changes[0]!.value.contacts![0] as Record<string, unknown>).user_id = bsuid;
    await signed(withPhone);

    const contacts = await contactsOf(t);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ waId: '16505551234', bsuid });
    expect(await prisma().conversation.count({ where: { tenantId: t.tenantId } })).toBe(1);
    expect(await prisma().message.count({ where: { tenantId: t.tenantId } })).toBe(2);
  });

  it('o banco não aceita contato sem nenhum identificador', async () => {
    const t = await tenantWithPhone();
    await expect(prisma().contact.create({ data: { tenantId: t.tenantId } })).rejects.toThrow();
  });

  it('o mesmo BSUID em empresas diferentes gera contatos separados', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const bsuid = `US.${uniq()}`;
    await signed(docs.textWithUsernameOnly(a.pnid, wamid(), bsuid));
    await signed(docs.textWithUsernameOnly(b.pnid, wamid(), bsuid));
    expect(await contactsOf(a)).toHaveLength(1);
    expect(await contactsOf(b)).toHaveLength(1);
  });

  it('GET /contacts expõe o bsuid e permite buscar por ele', async () => {
    const t = await tenantWithPhone();
    const bsuid = `US.${uniq()}`;
    await signed(docs.textWithUsernameOnly(t.pnid, wamid(), bsuid));
    const res = await t.agent.get('/contacts').query({ search: bsuid.slice(3, 9) });
    expect(res.body.contacts).toHaveLength(1);
    expect(res.body.contacts[0]).toMatchObject({ bsuid, waId: null });
  });
});

describe('demais exemplos oficiais', () => {
  it('tolera `context` (encaminhada) e `referral` (anúncio)', async () => {
    const t = await tenantWithPhone();
    const id = wamid();
    expect((await signed(docs.textWithContextAndReferral(t.pnid, id))).status).toBe(200);
    expect((await prisma().message.findUniqueOrThrow({ where: { waMessageId: id } })).body).toBe(
      'Oi, vim pelo anúncio',
    );
  });

  it('processa várias mensagens de usuários diferentes no mesmo POST (envio em lote)', async () => {
    const t = await tenantWithPhone();
    const payload = docs.textWithPhone(t.pnid, wamid());
    const value = payload.entry[0]!.changes[0]!.value;
    value.messages!.push({
      from: '5511900000002',
      from_user_id: `US.${uniq()}`,
      id: wamid(),
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'text',
      text: { body: 'segundo' },
    } as never);
    await signed(payload);
    expect(await prisma().message.count({ where: { tenantId: t.tenantId } })).toBe(2);
    expect(await contactsOf(t)).toHaveLength(2);
  });

  it('status: sent → delivered (só BSUID) → failed não regride; played é ignorado', async () => {
    const t = await tenantWithPhone();
    await signed(docs.textWithPhone(t.pnid, wamid()));
    const conv = await conversationOf(t);
    const out = (await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' }))
      .body;
    const waId = out.waMessageId as string;
    const statusOf = async () =>
      (await prisma().message.findUniqueOrThrow({ where: { id: out.id } })).status;

    await signed(docs.statusSentWithPricing(t.pnid, waId));
    expect(await statusOf()).toBe('SENT');
    await signed(docs.statusDeliveredBsuidOnly(t.pnid, waId));
    expect(await statusOf()).toBe('DELIVERED');
    await signed(docs.statusPlayed(t.pnid, waId));
    expect(await statusOf()).toBe('DELIVERED');
    await signed(docs.statusFailed(t.pnid, waId));
    expect(await statusOf()).toBe('DELIVERED'); // entregue não vira falha
  });

  it('status failed oficial grava o código 131049 e o título', async () => {
    const t = await tenantWithPhone();
    await signed(docs.textWithPhone(t.pnid, wamid()));
    const conv = await conversationOf(t);
    const out = (await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' }))
      .body;
    await signed(docs.statusFailed(t.pnid, out.waMessageId));
    const m = await prisma().message.findUniqueOrThrow({ where: { id: out.id } });
    expect(m.status).toBe('FAILED');
    expect(m.errorCode).toBe('131049');
    expect(m.errorMessage).toContain('healthy ecosystem engagement');
  });

  it('"delivered" nunca enviado: sent → read direto é aceito', async () => {
    const t = await tenantWithPhone();
    await signed(docs.textWithPhone(t.pnid, wamid()));
    const conv = await conversationOf(t);
    const out = (await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' }))
      .body;
    const read = docs.statusSentWithPricing(t.pnid, out.waMessageId);
    (read.entry[0]!.changes[0]!.value.statuses![0] as Record<string, unknown>).status = 'read';
    await signed(read);
    expect((await prisma().message.findUniqueOrThrow({ where: { id: out.id } })).status).toBe(
      'READ',
    );
  });
});
