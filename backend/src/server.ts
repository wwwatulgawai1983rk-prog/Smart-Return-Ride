import http from 'http';
import { createApp } from './app';
import { closePool, runAutoMigrations } from './config/database';
import { ENV } from './config/env';
import { repo } from './db/repository';
import { wsHub } from './ws/wsServer';

async function bootstrap() {
  const mode = await repo.init();
  if (mode === 'postgres') {
    await runAutoMigrations();
  }
  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(ENV.PORT, () => {
    console.info(
      `[SRR Backend] Listening on http://localhost:${ENV.PORT}/api/v1 (mode=${mode}, env=${ENV.NODE_ENV})`
    );
    console.info(`[SRR WebSocket] Listening on ws://localhost:${ENV.PORT}/ws`);
  });

  const shutdown = async () => {
    console.info('[SRR Backend] Graceful shutdown initiated...');
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch(err => {
  console.error('[SRR Backend] Fatal startup error:', err);
  process.exit(1);
});
