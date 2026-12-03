import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';

describe('GET /health', () => {
  it('retorna status ok', async () => {
    const res = await request(createApp()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('retorna 404 JSON para rota desconhecida', async () => {
    const res = await request(createApp()).get('/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('retorna 400 para JSON malformado', async () => {
    const res = await request(createApp())
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{ invalido');
    expect(res.status).toBe(400);
  });
});

describe('parseEnv', () => {
  it('rejeita segredos curtos', () => {
    expect(() =>
      parseEnv({ DATABASE_URL: 'x', JWT_ACCESS_SECRET: 'curto', JWT_REFRESH_SECRET: 'curto' }),
    ).toThrow(/Variáveis de ambiente inválidas/);
  });
});
