import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_EXECUTIONS_PER_CONVERSATION_PER_HOUR } from '../src/modules/automations/automation.engine';
import { disconnectPrisma } from '../src/shared/prisma';
import { PASSWORD, app, inboundPayload, prisma, signed, tenantWithPhone, uniq } from './helpers';

type Tenant = Awaited<ReturnType<typeof tenantWithPhone>>;
const FROM = '5511955554444';

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ messages: [{ id: `wamid.AUTO-${uniq()}` }] }), { status: 200 }),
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

const say = (t: Tenant, text: string, from = FROM) =>
  signed(inboundPayload(t.pnid, `wamid.${uniq()}`, from, text));

async function createAutomation(t: Tenant, body: Record<string, unknown>) {
  const res = await t.agent.post('/automations').send(body);
  expect(res.status).toBe(201);
  return res.body as { id: string };
}

const sentTexts = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).text.body as string);
const conversationOf = (t: Tenant) =>
  prisma().conversation.findFirstOrThrow({ where: { tenantId: t.tenantId } });

describe('motor de automação', () => {
  it('boas-vindas com opções no primeiro contato e não repete na segunda mensagem', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Boas-vindas',
      trigger: 'FIRST_MESSAGE',
      actions: [
        {
          type: 'send_options',
          text: 'Olá! Como podemos ajudar?',
          options: ['Agendar', 'Preços', 'Falar com atendente'],
        },
      ],
    });

    expect((await say(t, 'oi')).status).toBe(200);
    expect(sentTexts()).toEqual([
      'Olá! Como podemos ajudar?\n\n1) Agendar\n2) Preços\n3) Falar com atendente',
    ]);

    const out = await prisma().message.findFirstOrThrow({
      where: { tenantId: t.tenantId, direction: 'OUTBOUND' },
    });
    expect(out.sender).toBe('AUTOMATION');
    expect(out.status).toBe('SENT');
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe(
      'Bearer EAAG-token-secreto-da-meta',
    );

    await say(t, 'tudo bem?');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const exec = await prisma().automationExecution.findMany({ where: { tenantId: t.tenantId } });
    expect(exec).toHaveLength(1);
    expect(exec[0]!.status).toBe('SUCCESS');
  });

  it('palavra-chave "3" encaminha para atendente e a automação deixa de agir', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Atendente',
      trigger: 'KEYWORD',
      triggerValue: '3, atendente',
      actions: [{ type: 'handoff', text: 'Certo, já chamamos alguém.' }],
    });
    await createAutomation(t, {
      name: 'Qualquer coisa',
      trigger: 'ANY_MESSAGE',
      priority: 9999,
      actions: [{ type: 'send_message', text: 'Recebemos sua mensagem.' }],
    });

    await say(t, '3');
    expect(sentTexts()).toEqual(['Certo, já chamamos alguém.']);
    expect((await conversationOf(t)).status).toBe('WAITING_AGENT');

    await say(t, 'alô?');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('não age quando um humano assumiu a conversa', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Eco',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'auto' }],
    });
    await say(t, 'primeira');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const conv = await conversationOf(t);
    await t.agent.post(`/conversations/${conv.id}/assign`).send({});
    await say(t, 'segunda');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('menor prioridade vence; automação inativa é ignorada', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Geral',
      trigger: 'ANY_MESSAGE',
      priority: 100,
      actions: [{ type: 'send_message', text: 'geral' }],
    });
    const specific = await createAutomation(t, {
      name: 'Preço',
      trigger: 'KEYWORD',
      triggerValue: 'preço',
      priority: 10,
      actions: [{ type: 'send_message', text: 'tabela de preços' }],
    });

    await say(t, 'qual o preço?');
    expect(sentTexts()).toEqual(['tabela de preços']);

    await t.agent.patch(`/automations/${specific.id}`).send({ isActive: false });
    fetchMock.mockClear();
    await say(t, 'qual o preço?');
    expect(sentTexts()).toEqual(['geral']);
  });

  it('encerra o atendimento com despedida', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Tchau',
      trigger: 'KEYWORD',
      triggerValue: 'tchau',
      actions: [{ type: 'close', text: 'Até logo!' }],
    });
    await say(t, 'tchau');
    expect(sentTexts()).toEqual(['Até logo!']);
    expect((await conversationOf(t)).status).toBe('CLOSED');
  });

  it('automações de outra empresa não disparam', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await createAutomation(a, {
      name: 'Só da A',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'da A' }],
    });
    await say(b, 'oi');
    expect(fetchMock).not.toHaveBeenCalled();
    await say(a, 'oi');
    expect(sentTexts()).toEqual(['da A']);
  });

  it('falha da Meta registra FAILED e o webhook continua respondendo 200', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Eco',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'auto' }],
    });
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ error: { message: 'Token expirado', code: 190 } }), {
          status: 401,
        }),
    );
    expect((await say(t, 'oi')).status).toBe(200);
    const exec = await prisma().automationExecution.findFirstOrThrow({
      where: { tenantId: t.tenantId },
    });
    expect(exec.status).toBe('FAILED');
    expect(exec.error).toBeTruthy();
    expect(exec.error).not.toContain('EAAG');
  });

  it('limita execuções por conversa/hora (SKIPPED)', async () => {
    const t = await tenantWithPhone();
    const automation = await createAutomation(t, {
      name: 'Eco',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'auto' }],
    });
    await say(t, 'oi');
    fetchMock.mockClear();
    const conv = await conversationOf(t);
    await prisma().automationExecution.createMany({
      data: Array.from({ length: MAX_EXECUTIONS_PER_CONVERSATION_PER_HOUR }, () => ({
        tenantId: t.tenantId,
        automationId: automation.id,
        conversationId: conv.id,
        status: 'SUCCESS' as const,
      })),
    });
    await say(t, 'de novo');
    expect(fetchMock).not.toHaveBeenCalled();
    const last = await prisma().automationExecution.findFirstOrThrow({
      where: { tenantId: t.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    expect(last.status).toBe('SKIPPED');
  });

  it('mensagens que não são texto só disparam gatilhos sem palavra-chave', async () => {
    const t = await tenantWithPhone();
    await createAutomation(t, {
      name: 'Palavra',
      trigger: 'KEYWORD',
      triggerValue: 'oi',
      actions: [{ type: 'send_message', text: 'x' }],
    });
    const payload = inboundPayload(t.pnid, `wamid.${uniq()}`, FROM, 'oi');
    const msg = payload.entry[0]!.changes[0]!.value.messages![0] as Record<string, unknown>;
    msg.type = 'image';
    delete msg.text;
    await signed(payload);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('API de automações', () => {
  it('CRUD completo, com validação', async () => {
    const t = await tenantWithPhone();
    const bad = await t.agent
      .post('/automations')
      .send({ name: 'Ruim', trigger: 'KEYWORD', actions: [{ type: 'send_message', text: 'x' }] });
    expect(bad.status).toBe(400);

    const created = await createAutomation(t, {
      name: 'Horário',
      trigger: 'KEYWORD',
      triggerValue: 'horário',
      actions: [{ type: 'send_message', text: 'Seg a sex, 9h às 18h' }],
    });
    expect((await t.agent.get('/automations')).body.automations).toHaveLength(1);
    expect((await t.agent.get(`/automations/${created.id}`)).body.name).toBe('Horário');

    const patched = await t.agent
      .patch(`/automations/${created.id}`)
      .send({ name: 'Horário de funcionamento', priority: 5 });
    expect(patched.body).toMatchObject({
      name: 'Horário de funcionamento',
      priority: 5,
      triggerValue: 'horário',
    });

    const toAny = await t.agent
      .patch(`/automations/${created.id}`)
      .send({ trigger: 'ANY_MESSAGE' });
    expect(toAny.body.triggerValue).toBeNull();

    expect((await t.agent.delete(`/automations/${created.id}`)).status).toBe(204);
    expect((await t.agent.get(`/automations/${created.id}`)).status).toBe(404);
  });

  it('AGENT lê mas não escreve; exige autenticação', async () => {
    const t = await tenantWithPhone();
    const email = `ag-${uniq()}@exemplo.com`;
    await t.agent.post('/users').send({ name: 'Agente', email, password: PASSWORD });
    const ag = request.agent(app);
    await ag.post('/auth/login').send({ email, password: PASSWORD });
    const auto = await createAutomation(t, {
      name: 'Geral',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'x' }],
    });

    expect((await ag.get('/automations')).status).toBe(200);
    expect(
      (
        await ag
          .post('/automations')
          .send({
            name: 'Nova',
            trigger: 'ANY_MESSAGE',
            actions: [{ type: 'send_message', text: 'x' }],
          })
      ).status,
    ).toBe(403);
    expect((await ag.patch(`/automations/${auto.id}`).send({ isActive: false })).status).toBe(403);
    expect((await ag.delete(`/automations/${auto.id}`)).status).toBe(403);
    expect((await request(app).get('/automations')).status).toBe(401);
  });

  it('isola automações e execuções entre empresas', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const auto = await createAutomation(a, {
      name: 'Da A',
      trigger: 'ANY_MESSAGE',
      actions: [{ type: 'send_message', text: 'x' }],
    });
    await say(a, 'oi');

    expect((await b.agent.get('/automations')).body.automations).toHaveLength(0);
    expect((await b.agent.get(`/automations/${auto.id}`)).status).toBe(404);
    expect((await b.agent.patch(`/automations/${auto.id}`).send({ isActive: false })).status).toBe(
      404,
    );
    expect((await b.agent.delete(`/automations/${auto.id}`)).status).toBe(404);
    expect((await b.agent.get('/automations/executions')).body.executions).toHaveLength(0);

    const own = await a.agent.get('/automations/executions');
    expect(own.body.executions).toHaveLength(1);
    expect(own.body.executions[0].automation.name).toBe('Da A');
    expect((await a.agent.get(`/automations/${auto.id}`)).body.isActive).toBe(true);
  });
});
