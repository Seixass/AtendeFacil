import { resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { startEmbeddedDb } from './embedded-db';

async function main() {
  const db = await startEmbeddedDb({
    port: 5432,
    database: 'atendefacil',
    dataDir: resolve(__dirname, '../../.pgdata'),
  });
  console.log(`PostgreSQL embarcado pronto: ${db.url}`);
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: db.url },
  });
  console.log('Migrations aplicadas. Ctrl+C para encerrar.');
  const stop = async () => {
    await db.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30);
}

void main();
