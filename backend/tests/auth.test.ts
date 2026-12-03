import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { disconnectPrisma } from '../src/shared/prisma';

const app = createApp();
const uniq = () => randomUUID().slice(0, 8);
const PASSWORD = 'senha-segura-123';

async function signup(company = 'Barbearia') {
  const agent = request.agent(app);
  const email = `dono-${uniq()}@exemplo.com`;
  const res = await agent
    .post('/auth/register')
    .send({ name: 'Dono', email, password: PASSWORD, companyName: company });
  expect(res.status).toBe(201);
  return { agent, email, body: res.body };
}

afterAll(async () => {
  await disconnectPrisma();
});

describe('registro e login', () => {
  it('cria usuário, empresa e membership OWNER, com cookies httpOnly', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({
        name: 'Ana',
        email: `ana-${uniq()}@exemplo.com`,
        password: PASSWORD,
        companyName: 'Pet Shop',
      });
    expect(res.status).toBe(201);
    expect(res.body.role).toBe('OWNER');
    expect(res.body.tenant.name).toBe('Pet Shop');
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|token/i);
    const cookies = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookies).toMatch(/af_access=.*HttpOnly/i);
    expect(cookies).toMatch(/af_refresh=.*HttpOnly/i);
    expect(cookies).toMatch(/af_refresh=.*Path=\/auth/i);
  });

  it('rejeita e-mail duplicado e senha fraca', async () => {
    const { email } = await signup();
    const dup = await request(app)
      .post('/auth/register')
      .send({ name: 'Xx', email: email.toUpperCase(), password: PASSWORD, companyName: 'Outra' });
    expect(dup.status).toBe(409);
    const weak = await request(app)
      .post('/auth/register')
      .send({
        name: 'Xy',
        email: `w-${uniq()}@exemplo.com`,
        password: '123',
        companyName: 'Outra',
      });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('login válido e inválido', async () => {
    const { email } = await signup();
    const ok = await request(app).post('/auth/login').send({ email, password: PASSWORD });
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/auth/login').send({ email, password: 'errada-errada' });
    expect(bad.status).toBe(401);
    const ghost = await request(app)
      .post('/auth/login')
      .send({ email: `nao-existe-${uniq()}@exemplo.com`, password: PASSWORD });
    expect(ghost.status).toBe(401);
    expect(ghost.body.error.message).toBe(bad.body.error.message);
  });

  it('GET /auth/me exige autenticação', async () => {
    expect((await request(app).get('/auth/me')).status).toBe(401);
    expect((await request(app).get('/auth/me').set('Authorization', 'Bearer lixo')).status).toBe(
      401,
    );
    const { agent, email } = await signup();
    const me = await agent.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
  });
});

describe('refresh token', () => {
  it('rotaciona o token e detecta reuso', async () => {
    const first = await request(app)
      .post('/auth/register')
      .send({
        name: 'Rot',
        email: `rot-${uniq()}@exemplo.com`,
        password: PASSWORD,
        companyName: 'Rotação',
      });
    const oldCookie = (first.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('af_refresh='))!
      .split(';')[0]!;

    const rotated = await request(app).post('/auth/refresh').set('Cookie', oldCookie);
    expect(rotated.status).toBe(200);
    const newCookie = (rotated.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('af_refresh='))!
      .split(';')[0]!;
    expect(newCookie).not.toBe(oldCookie);

    // reuso do token antigo: falha e revoga o novo também
    expect((await request(app).post('/auth/refresh').set('Cookie', oldCookie)).status).toBe(401);
    expect((await request(app).post('/auth/refresh').set('Cookie', newCookie)).status).toBe(401);
  });

  it('logout invalida o refresh token', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({
        name: 'Out',
        email: `out-${uniq()}@exemplo.com`,
        password: PASSWORD,
        companyName: 'Saída',
      });
    const cookie = (res.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('af_refresh='))!
      .split(';')[0]!;
    expect((await request(app).post('/auth/logout').set('Cookie', cookie)).status).toBe(204);
    expect((await request(app).post('/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });

  it('refresh sem cookie retorna 401', async () => {
    expect((await request(app).post('/auth/refresh')).status).toBe(401);
  });
});

describe('usuários da empresa e permissões', () => {
  it('OWNER cria agente; agente não pode criar usuários', async () => {
    const { agent } = await signup();
    const agentEmail = `agente-${uniq()}@exemplo.com`;
    const created = await agent
      .post('/users')
      .send({ name: 'Agente', email: agentEmail, password: PASSWORD, role: 'AGENT' });
    expect(created.status).toBe(201);

    const agentSession = request.agent(app);
    await agentSession.post('/auth/login').send({ email: agentEmail, password: PASSWORD });
    const denied = await agentSession
      .post('/users')
      .send({ name: 'Outro', email: `o-${uniq()}@exemplo.com`, password: PASSWORD });
    expect(denied.status).toBe(403);
    expect((await agentSession.get('/users')).status).toBe(200);
  });

  it('ADMIN não cria nem remove ADMIN; ninguém remove o OWNER', async () => {
    const { agent } = await signup();
    const adminEmail = `admin-${uniq()}@exemplo.com`;
    await agent
      .post('/users')
      .send({ name: 'Admin', email: adminEmail, password: PASSWORD, role: 'ADMIN' });
    const admin = request.agent(app);
    await admin.post('/auth/login').send({ email: adminEmail, password: PASSWORD });

    const mkAdmin = await admin.post('/users').send({
      name: 'Admin2',
      email: `a2-${uniq()}@exemplo.com`,
      password: PASSWORD,
      role: 'ADMIN',
    });
    expect(mkAdmin.status).toBe(403);

    const list = await admin.get('/users');
    const owner = list.body.users.find((u: { role: string }) => u.role === 'OWNER');
    expect((await admin.delete(`/users/${owner.membershipId}`)).status).toBe(403);
  });

  it('remover usuário revoga o acesso imediatamente', async () => {
    const { agent } = await signup();
    const email = `rem-${uniq()}@exemplo.com`;
    const created = await agent.post('/users').send({ name: 'Rem', email, password: PASSWORD });
    const member = request.agent(app);
    await member.post('/auth/login').send({ email, password: PASSWORD });
    expect((await member.get('/users')).status).toBe(200);

    expect((await agent.delete(`/users/${created.body.membershipId}`)).status).toBe(204);
    expect((await member.get('/users')).status).toBe(401);
  });
});

describe('isolamento entre empresas', () => {
  it('cada empresa vê apenas os próprios usuários e dados', async () => {
    const a = await signup('Empresa A');
    const b = await signup('Empresa B');
    const listA = await a.agent.get('/users');
    const listB = await b.agent.get('/users');
    expect(listA.body.users).toHaveLength(1);
    expect(listB.body.users).toHaveLength(1);
    expect(listA.body.users[0].email).toBe(a.email);
    expect((await a.agent.get('/tenants/current')).body.name).toBe('Empresa A');
  });

  it('não é possível remover usuário de outra empresa (404)', async () => {
    const a = await signup('Empresa A');
    const b = await signup('Empresa B');
    const victim = (await b.agent.get('/users')).body.users[0];
    const res = await a.agent.delete(`/users/${victim.membershipId}`);
    expect(res.status).toBe(404);
    expect((await b.agent.get('/users')).body.users).toHaveLength(1);
  });

  it('tenantId enviado pelo cliente é ignorado', async () => {
    const a = await signup('Empresa A');
    const b = await signup('Empresa B');
    const res = await a.agent.post('/users').send({
      name: 'Intruso',
      email: `i-${uniq()}@exemplo.com`,
      password: PASSWORD,
      tenantId: b.body.tenant.id,
    });
    expect(res.status).toBe(201);
    expect((await b.agent.get('/users')).body.users).toHaveLength(1);
    expect((await a.agent.get('/users')).body.users).toHaveLength(2);
  });

  it('login com tenantId de empresa alheia é negado', async () => {
    const a = await signup('Empresa A');
    const b = await signup('Empresa B');
    const res = await request(app)
      .post('/auth/login')
      .send({ email: a.email, password: PASSWORD, tenantId: b.body.tenant.id });
    expect(res.status).toBe(403);
  });
});
