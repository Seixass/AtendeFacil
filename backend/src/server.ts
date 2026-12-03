import { createApp } from './app';
import { getEnv } from './config/env';
import { logger } from './shared/logger';

const env = getEnv();
const server = createApp().listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'AtendeFácil backend iniciado');
});

function shutdown(signal: string) {
  logger.info({ signal }, 'Encerrando servidor');
  server.close(() => process.exit(0));
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
