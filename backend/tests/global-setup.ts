import { execSync } from 'node:child_process';
import { startEmbeddedDb } from '../scripts/embedded-db';

export const TEST_DB_PORT = 54329;
export const TEST_DB_URL = `postgresql://atendefacil:atendefacil@localhost:${TEST_DB_PORT}/atendefacil_test`;

/** Sobe um Postgres temporário, aplica as migrations e derruba ao final. */
export default async function setup() {
  const db = await startEmbeddedDb({ port: TEST_DB_PORT, database: 'atendefacil_test' });
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: db.url },
  });
  return async () => {
    await db.stop();
  };
}
