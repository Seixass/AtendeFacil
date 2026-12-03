import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { localDay } from '../src/modules/dashboard/dashboard.service';
import {
  csvCell,
  defaultRange,
  rangeDays,
  validateRange,
} from '../src/modules/reports/reports.service';
import { disconnectPrisma } from '../src/shared/prisma';
import { app, inboundPayload, PASSWORD, prisma, signed, tenantWithPhone, uniq } from './helpers';

afterAll(async () => {
  await disconnectPrisma();
});

type Tenant = Awaited<ReturnType<typeof tenantWithPhone>>;
const today = () => localDay(new Date());

describe('período', () => {
  it('gera todos os dias, inclusive os extremos', () => {
    expect(rangeDays({ from: '2026-11-29', to: '2026-12-02' })).toEqual([
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(defaultRange('2026-12-30', 30)).toEqual({ from: '2026-12-01', to: '2026-12-30' });
  });

  it('valida formato, ordem, datas inexistentes e limite', () => {
    expect(() => validateRange({ from: '2026-12-01', to: '2026-12-01' })).not.toThrow();
    expect(() => validateRange({ from: '01/12/2026', to: '2026-12-01' })).toThrow();
    expect(() => validateRange({ from: '2026-12-02', to: '2026-12-01' })).toThrow();
    expect(() => validateRange({ from: '2026-02-31', to: '2026-03-01' })).toThrow();
    expect(() => validateRange({ from: '2026-01-01', to: '2026-04-02' })).not.toThrow(); // 92 dias
    expect(() => validateRange({ from: '2026-01-01', to: '2026-04-03' })).toThrow(); // 93 dias
  });

  it('CSV neutraliza fórmulas e escapa aspas/vírgulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+55 11')).toBe("'+55 11");
    expect(csvCell('Ana, Silva')).toBe('"Ana, Silva"');
    expect(csvCell(-3)).toBe('-3');
  });
});

async function addAgent(t: Tenant, name: string) {
  const email = `ag-${uniq()}@exemplo.com`;
  expect(
    (await t.agent.post('/users').send({ name, email, password: PASSWORD, role: 'AGENT' })).status,
  ).toBe(201);
  const agent = request.agent(app);
  expect((await agent.post('/auth/login').send({ email, password: PASSWORD })).status).toBe(200);
  return agent;
}

describe('GET /reports', () => {
  it('exige autenticação e papel de dono/admin', async () => {
    expect((await request(app).get('/reports')).status).toBe(401);
    const t = await tenantWithPhone();
    const agent = await addAgent(t, 'Atendente');
    expect((await agent.get('/reports')).status).toBe(403);
    expect((await agent.get('/reports/export.csv')).status).toBe(403);
  });

  it('rejeita período inválido', async () => {
    const t = await tenantWithPhone();
    expect((await t.agent.get('/reports').query({ from: 'abc', to: today() })).status).toBe(400);
    expect((await t.agent.get('/reports').query({ from: '2020-01-01', to: today() })).status).toBe(
      400,
    );
  });

  it('empresa nova: série completa de 30 dias, tudo zerado e tempos nulos', async () => {
    const t = await tenantWithPhone();
    const res = await t.agent.get('/reports');
    expect(res.status).toBe(200);
    expect(res.body.series).toHaveLength(30);
    expect(res.body.byHour).toHaveLength(24);
    expect(res.body.summary).toMatchObject({ newConversations: 0, inbound: 0, outbound: 0 });
    expect(res.body.summary.firstResponse).toEqual({
      sampleSize: 0,
      averageSeconds: null,
      medianSeconds: null,
    });
    expect(res.body.agents).toEqual([]);
  });

  it('calcula volumes, 1ª resposta, resolução, atendentes e automações', async () => {
    const t = await tenantWithPhone();
    const db = prisma();
    const owner = await db.user.findFirstOrThrow({ where: { email: t.email } });

    // Conversa A: cliente escreve, bot responde após 30s, atendente após 90s, encerrada após 10 min.
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    const conv = await db.conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
    const inboundAt = (await db.message.findFirstOrThrow({ where: { conversationId: conv.id } }))
      .createdAt;
    const at = (s: number) => new Date(inboundAt.getTime() + s * 1000);
    const out = (sender: 'AUTOMATION' | 'AGENT', s: number, sentById?: string) =>
      db.message.create({
        data: {
          tenantId: t.tenantId,
          conversationId: conv.id,
          direction: 'OUTBOUND',
          sender,
          status: 'SENT',
          body: 'x',
          createdAt: at(s),
          sentById,
        },
      });
    await out('AUTOMATION', 30);
    await out('AGENT', 90, owner.id);
    await out('AGENT', 100, owner.id);
    await db.conversation.update({
      where: { id: conv.id },
      data: { status: 'CLOSED', closedAt: at(600), createdAt: inboundAt },
    });
    // Conversa B: cliente escreve e ninguém responde (fora das médias de resposta).
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000002'));
    // Execuções de automação
    const auto = await db.automation.create({
      data: { tenantId: t.tenantId, name: 'Boas-vindas', trigger: 'FIRST_MESSAGE', actions: [] },
    });
    await db.automationExecution.createMany({
      data: [
        { tenantId: t.tenantId, automationId: auto.id, conversationId: conv.id, status: 'SUCCESS' },
        { tenantId: t.tenantId, automationId: auto.id, conversationId: conv.id, status: 'SUCCESS' },
        { tenantId: t.tenantId, automationId: auto.id, conversationId: conv.id, status: 'SKIPPED' },
      ],
    });

    const res = await t.agent.get('/reports');
    expect(res.status).toBe(200);
    const s = res.body.summary;
    expect(s).toMatchObject({
      newConversations: 2,
      closedConversations: 1,
      inbound: 2,
      outbound: 3,
    });
    expect(s.firstResponse).toMatchObject({ sampleSize: 1, averageSeconds: 30 });
    expect(s.firstHumanResponse).toMatchObject({ sampleSize: 1, averageSeconds: 90 });
    expect(s.resolution).toMatchObject({ sampleSize: 1, averageSeconds: 600 });
    expect(res.body.agents).toEqual([
      { id: owner.id, name: 'Dono', messages: 2, conversations: 1 },
    ]);
    expect(res.body.automations).toEqual([
      { id: auto.id, name: 'Boas-vindas', success: 2, failed: 0, skipped: 1 },
    ]);
    expect(res.body.byHour.reduce((n: number, h: { inbound: number }) => n + h.inbound, 0)).toBe(2);
  });

  it('respeita o período: mensagens fora da janela não entram', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    const res = await t.agent.get('/reports').query({ from: '2020-01-01', to: '2020-01-10' });
    expect(res.body.summary).toMatchObject({ newConversations: 0, inbound: 0 });
    expect(res.body.series).toHaveLength(10);
  });

  it('isola empresas: não vê dados de outra', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await signed(inboundPayload(a.pnid, `wamid.${uniq()}`, '5511900000001'));
    expect((await b.agent.get('/reports')).body.summary.inbound).toBe(0);
    expect((await a.agent.get('/reports')).body.summary.inbound).toBe(1);
  });
});

describe('quem enviou / quando encerrou', () => {
  it('resposta de atendente grava sentById; encerrar grava closedAt', async () => {
    const t = await tenantWithPhone();
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    const conv = await prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
    // Meta simulada
    const { vi } = await import('vitest');
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ messages: [{ id: `wamid.O${uniq()}` }] }), { status: 200 }),
    );
    const sent = await t.agent.post(`/conversations/${conv.id}/messages`).send({ text: 'oi' });
    vi.unstubAllGlobals();
    expect(sent.status).toBe(201);
    const owner = await prisma().user.findFirstOrThrow({ where: { email: t.email } });
    expect(
      (await prisma().message.findUniqueOrThrow({ where: { id: sent.body.id } })).sentById,
    ).toBe(owner.id);

    expect((await t.agent.post(`/conversations/${conv.id}/close`)).status).toBe(200);
    expect(
      (await prisma().conversation.findUniqueOrThrow({ where: { id: conv.id } })).closedAt,
    ).not.toBeNull();
  });
});

describe('GET /reports/export.csv', () => {
  it('exporta CSV diário com cabeçalho, BOM e uma linha por dia', async () => {
    const t = await tenantWithPhone();
    const res = await t.agent
      .get('/reports/export.csv')
      .query({ from: '2026-12-01', to: '2026-12-03' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain(
      'relatorio-daily-2026-12-01_2026-12-03.csv',
    );
    const lines = res.text.replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe(
      'dia,novas_conversas,conversas_encerradas,mensagens_recebidas,mensagens_enviadas',
    );
    expect(lines).toHaveLength(4);
  });

  it('CSV de atendentes neutraliza nome malicioso', async () => {
    const t = await tenantWithPhone();
    const db = prisma();
    const evil = await db.user.create({
      data: {
        name: '=cmd|calc',
        email: `e-${uniq()}@exemplo.com`,
        passwordHash: 'x',
        memberships: { create: { tenantId: t.tenantId, role: 'AGENT' } },
      },
    });
    await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, '5511900000001'));
    const conv = await db.conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });
    await db.message.create({
      data: {
        tenantId: t.tenantId,
        conversationId: conv.id,
        direction: 'OUTBOUND',
        sender: 'AGENT',
        status: 'SENT',
        sentById: evil.id,
      },
    });
    const res = await t.agent.get('/reports/export.csv').query({ dataset: 'agents' });
    expect(res.text).toContain("'=cmd|calc,1,1");
  });
});
