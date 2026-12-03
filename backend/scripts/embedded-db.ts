/**
 * PostgreSQL embarcado para desenvolvimento e testes em ambientes sem Docker.
 * Em produção/uso normal, use o PostgreSQL do docker-compose.yml.
 */
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface EmbeddedDbOptions {
  port: number;
  database: string;
  /** Diretório de dados. Se omitido, usa um diretório temporário. */
  dataDir?: string;
  user?: string;
  password?: string;
}

export async function startEmbeddedDb(opts: EmbeddedDbOptions) {
  const user = opts.user ?? 'atendefacil';
  const password = opts.password ?? 'atendefacil';
  const databaseDir = opts.dataDir ?? mkdtempSync(join(tmpdir(), 'atendefacil-pg-'));
  const initialised = existsSync(join(databaseDir, 'PG_VERSION'));

  // Pacote ESM-only: import dinâmico a partir deste módulo CommonJS.
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const pg = new EmbeddedPostgres({
    databaseDir,
    user,
    password,
    port: opts.port,
    persistent: Boolean(opts.dataDir),
    onLog: () => {},
    onError: () => {},
  });

  if (!initialised) await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase(opts.database);
  } catch {
    // banco já existe
  }

  const url = `postgresql://${user}:${password}@localhost:${opts.port}/${opts.database}`;
  return {
    url,
    stop: async () => {
      await pg.stop();
      // Diretório temporário (não persistente) é descartado ao parar.
      if (!opts.dataDir) rmSync(databaseDir, { recursive: true, force: true });
    },
  };
}
