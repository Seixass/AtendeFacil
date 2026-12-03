import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { lastDays, localDay } from '../src/modules/dashboard/dashboard.service';
import { disconnectPrisma } from '../src/shared/prisma';
import { app, inboundPayload, prisma, signed, tenantWithPhone, uniq } from './helpers';

afterAll(async () => {
  await disconnectPrisma();
});

type Tenant = Awaited<ReturnType<typeof tenantWithPhone>>;

async function seedOutbound(t: Tenant, sender: 'AGENT' | 'AUTOMATION', createdAt = new Date()) {
  const conv = await prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
  await prisma().message.create({
    data: {
      tenantId: t.tenantId,
      conversationId: conv.id,
      direction: 'OUTBOUND',
      sender,
      status: 'SENT',
      body: 'resposta',
      createdAt,
    },
  });
}

describe('lastDays', () => {
  it('gera N dias consecutivos terminando hoje, no fuso do painel', () => {
    const now = new Date('2026-12-03T02:00:00Z'); // ainda 02/12 à noite em São Paulo (UTC-3)
    const days = lastDays(7, now);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toBe('2026-12-02');
    expect(days[0]).toBe('2026-11-26');
    expect(localDay(now)).toBe('2026-12-02');
  });
});

describe('GET /dashboard/metrics', () => {
  it('exige autenticação', async () => {
    expect((await request(app).get('/dashboard/metrics')).status).toBe(401);
  });

  it('empresa nova: tudo zerado, série completa', async () => {
    const t = await tenantWithPhone();
    const res = await t.agent.get('/dashboard/metrics');
    expect(res.status).toBe(200);
    expect(res.body.conversations.open).toBe(0);
    expect(res.body.messages.series).toHaveLength(7);
    expect(res.body.messages.automationShare).toBe(0);
    expect(res.body.messages.totals).toEqual({ inbound: 0, outbound: 0 });
  });

  it('conta conversas, mensagens, remetentes e execuções', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000002'));
    await seedOutbound(t, 'AUTOMATION');
    await seedOutbound(t, 'AUTOMATION');
    await seedOutbound(t, 'AUTOMATION');
    await seedOutbound(t, 'AGENT');
    // mensagem antiga (fora da janela de 7 dias) não conta
    await seedOutbound(t, 'AGENT', new Date(Date.now() - 30 * 86_400_000));

    const convs = await prisma().conversation.findMany({ where: { tenantId: t.tenantId } });
    await prisma().conversation.update({
      where: { id: convs[0]!.id },
      data: { status: 'WAITING_AGENT' },
    });
    const automation = await prisma().automation.create({
      data: { tenantId: t.tenantId, name: 'x', trigger: 'ANY_MESSAGE', actions: [] },
    });
    await prisma().automationExecution.createMany({
      data: [
        {
          tenantId: t.tenantId,
          automationId: automation.id,
          conversationId: convs[0]!.id,
          status: 'SUCCESS',
        },
        {
          tenantId: t.tenantId,
          automationId: automation.id,
          conversationId: convs[0]!.id,
          status: 'FAILED',
        },
      ],
    });

    const m = (await t.agent.get('/dashboard/metrics')).body;
    expect(m.contacts).toBe(2);
    expect(m.conversations.open).toBe(2);
    expect(m.conversations.byStatus).toMatchObject({ BOT: 1, WAITING_AGENT: 1, CLOSED: 0 });
    expect(m.conversations.newInPeriod).toBe(2);
    expect(m.messages.totals).toEqual({ inbound: 3, outbound: 4 });
    expect(m.messages.outboundBySender).toEqual({ AGENT: 1, AUTOMATION: 3 });
    expect(m.messages.automationShare).toBe(75);
    expect(m.automations.executions).toEqual({ SUCCESS: 1, FAILED: 1, SKIPPED: 0 });
    const today = m.messages.series.at(-1);
    expect(today).toMatchObject({ inbound: 3, outbound: 4 });
  });

  it('não mistura métricas entre empresas', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await signed(inboundPayload(a.pnid, `wamid.${uniq()}`, '5511900000001'));
    const ma = (await a.agent.get('/dashboard/metrics')).body;
    const mb = (await b.agent.get('/dashboard/metrics')).body;
    expect(ma.messages.totals.inbound).toBe(1);
    expect(mb.messages.totals.inbound).toBe(0);
    expect(mb.contacts).toBe(0);
  });
});
