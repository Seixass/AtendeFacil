import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { disconnectPrisma } from '../src/shared/prisma';
import { PASSWORD, app, inboundPayload, prisma, signed, tenantWithPhone, uniq } from './helpers';

afterAll(async () => {
  await disconnectPrisma();
});

type Tenant = Awaited<ReturnType<typeof tenantWithPhone>>;

async function inbound(t: Tenant, from: string, text = 'olá') {
  await signed(inboundPayload(t.pnid, `wamid.${uniq()}`, from, text));
}

async function firstConversationId(t: Tenant) {
  const list = await t.agent.get('/conversations');
  return list.body.conversations[0].id as string;
}

async function addAgent(t: Tenant) {
  const email = `ag-${uniq()}@exemplo.com`;
  const created = await t.agent.post('/users').send({ name: 'Agente', email, password: PASSWORD });
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password: PASSWORD });
  return { agent, userId: created.body.id as string };
}

describe('listagem de conversas e histórico', () => {
  it('lista conversas com contato e última mensagem, mais recentes primeiro', async () => {
    const t = await tenantWithPhone();
    await inbound(t, '5511900000001', 'primeira');
    await inbound(t, '5511900000002', 'segunda');
    const res = await t.agent.get('/conversations');
    expect(res.status).toBe(200);
    expect(res.body.conversations).toHaveLength(2);
    expect(res.body.conversations[0].contact.waId).toBe('5511900000002');
    expect(res.body.conversations[0].lastMessage.body).toBe('segunda');
  });

  it('filtra por status e pagina', async () => {
    const t = await tenantWithPhone();
    for (let i = 1; i <= 3; i++) await inbound(t, `551190000000${i}`);
    const page1 = await t.agent.get('/conversations').query({ limit: 2 });
    expect(page1.body.conversations).toHaveLength(2);
    expect(page1.body.nextCursor).not.toBeNull();
    const page2 = await t.agent
      .get('/conversations')
      .query({ limit: 2, cursor: page1.body.nextCursor });
    expect(page2.body.conversations).toHaveLength(1);
    expect(
      (await t.agent.get('/conversations').query({ status: 'CLOSED' })).body.conversations,
    ).toHaveLength(0);
    expect(page2.body.nextCursor).toBeNull();
    expect((await t.agent.get('/conversations').query({ status: 'INVALIDO' })).status).toBe(400);
    expect((await t.agent.get('/conversations').query({ cursor: 'lixo' })).status).toBe(400);
  });

  it('retorna histórico em ordem cronológica', async () => {
    const t = await tenantWithPhone();
    await inbound(t, '5511900000001', 'um');
    await inbound(t, '5511900000001', 'dois');
    const id = await firstConversationId(t);
    const res = await t.agent.get(`/conversations/${id}/messages`);
    expect(res.body.messages.map((m: { body: string }) => m.body)).toEqual(['um', 'dois']);
    expect(JSON.stringify(res.body)).not.toMatch(/waMessageId/);
  });

  it('não expõe conversas nem mensagens de outra empresa', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await inbound(a, '5511900000001');
    const id = await firstConversationId(a);
    expect((await b.agent.get('/conversations')).body.conversations).toHaveLength(0);
    expect((await b.agent.get(`/conversations/${id}`)).status).toBe(404);
    expect((await b.agent.get(`/conversations/${id}/messages`)).status).toBe(404);
    expect((await request(app).get('/conversations')).status).toBe(401);
    expect((await a.agent.get('/conversations/nao-e-uuid')).status).toBe(400);
  });
});

describe('encaminhamento humano', () => {
  it('assume, devolve ao bot e encerra', async () => {
    const t = await tenantWithPhone();
    await inbound(t, '5511900000001');
    const id = await firstConversationId(t);

    const assigned = await t.agent.post(`/conversations/${id}/assign`).send({});
    expect(assigned.status).toBe(200);
    expect(assigned.body.status).toBe('WITH_AGENT');
    expect(assigned.body.assignedTo.name).toBe('Dono');

    const released = await t.agent.post(`/conversations/${id}/release`);
    expect(released.body.status).toBe('BOT');
    expect(released.body.assignedTo).toBeNull();

    const closed = await t.agent.post(`/conversations/${id}/close`);
    expect(closed.body.status).toBe('CLOSED');
    expect((await t.agent.post(`/conversations/${id}/assign`).send({})).status).toBe(409);
    expect((await t.agent.post(`/conversations/${id}/close`)).status).toBe(409);
  });

  it('nova mensagem após encerrar abre uma nova conversa', async () => {
    const t = await tenantWithPhone();
    await inbound(t, '5511900000001');
    await t.agent.post(`/conversations/${await firstConversationId(t)}/close`);
    await inbound(t, '5511900000001', 'voltei');
    const open = await t.agent.get('/conversations').query({ status: 'BOT' });
    expect(open.body.conversations).toHaveLength(1);
    expect(await prisma().conversation.count({ where: { tenantId: t.tenantId } })).toBe(2);
  });

  it('atendente só assume para si; admin pode atribuir a outro membro; alvo precisa ser da empresa', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    await inbound(a, '5511900000001');
    const id = await firstConversationId(a);
    const ag = await addAgent(a);
    const other = await addAgent(a);

    expect(
      (await ag.agent.post(`/conversations/${id}/assign`).send({ userId: other.userId })).status,
    ).toBe(403);
    expect((await ag.agent.post(`/conversations/${id}/assign`).send({})).body.assignedTo.id).toBe(
      ag.userId,
    );

    const byOwner = await a.agent
      .post(`/conversations/${id}/assign`)
      .send({ userId: other.userId });
    expect(byOwner.body.assignedTo.id).toBe(other.userId);

    const outsider = (await b.agent.get('/users')).body.users[0].id as string;
    expect(
      (await a.agent.post(`/conversations/${id}/assign`).send({ userId: outsider })).status,
    ).toBe(400);
    expect((await b.agent.post(`/conversations/${id}/close`)).status).toBe(404);
  });
});

describe('contatos', () => {
  it('cria, normaliza telefone, busca e edita', async () => {
    const t = await tenantWithPhone();
    const created = await t.agent
      .post('/contacts')
      .send({ waId: '+55 (11) 91234-5678', name: 'Joana' });
    expect(created.status).toBe(201);
    expect(created.body.waId).toBe('5511912345678');
    expect((await t.agent.post('/contacts').send({ waId: '5511912345678' })).status).toBe(409);
    expect((await t.agent.post('/contacts').send({ waId: '123' })).status).toBe(400);

    expect((await t.agent.get('/contacts').query({ search: 'joa' })).body.contacts).toHaveLength(1);
    expect((await t.agent.get('/contacts').query({ search: '91234' })).body.contacts).toHaveLength(
      1,
    );
    expect((await t.agent.get('/contacts').query({ search: '%$#' })).status).toBe(200);

    const patched = await t.agent
      .patch(`/contacts/${created.body.id}`)
      .send({ name: 'Joana Silva' });
    expect(patched.body.name).toBe('Joana Silva');
  });

  it('isola contatos entre empresas', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const c = await a.agent.post('/contacts').send({ waId: '5511912345678', name: 'Joana' });
    expect((await b.agent.get('/contacts')).body.contacts).toHaveLength(0);
    expect((await b.agent.get(`/contacts/${c.body.id}`)).status).toBe(404);
    expect((await b.agent.patch(`/contacts/${c.body.id}`).send({ name: 'Hack' })).status).toBe(404);
    expect((await a.agent.get(`/contacts/${c.body.id}`)).body.name).toBe('Joana');
    // mesmo telefone em outra empresa é permitido
    expect((await b.agent.post('/contacts').send({ waId: '5511912345678' })).status).toBe(201);
  });
});

describe('eventos em tempo real (SSE)', () => {
  it('exige autenticação', async () => {
    expect((await request(app).get('/events')).status).toBe(401);
  });

  it('entrega eventos apenas da própria empresa', async () => {
    const a = await tenantWithPhone('A');
    const b = await tenantWithPhone('B');
    const server = http.createServer(app).listen(0);
    const port = (server.address() as AddressInfo).port;

    const login = await request(app)
      .post('/auth/login')
      .send({ email: a.email, password: PASSWORD });
    const cookie = (login.headers['set-cookie'] as unknown as string[])
      .map((c) => c.split(';')[0])
      .join('; ');

    let received = '';
    const req = http.get({ port, path: '/events', headers: { Cookie: cookie } }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (received += chunk));
    });

    await new Promise((r) => setTimeout(r, 300));
    await inbound(b, '5511900000009', 'de outra empresa');
    await inbound(a, '5511900000001', 'da minha empresa');
    await new Promise((r) => setTimeout(r, 300));

    req.destroy();
    server.close();
    expect(received).toContain('event: message.created');
    expect(received.match(/event: message\.created/g)).toHaveLength(1);
    expect(received).not.toContain('de outra empresa');
  });
});
