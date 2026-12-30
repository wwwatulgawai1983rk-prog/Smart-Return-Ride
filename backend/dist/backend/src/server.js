"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const app_1 = require("./app");
const database_1 = require("./config/database");
const env_1 = require("./config/env");
const repository_1 = require("./db/repository");
const wsServer_1 = require("./ws/wsServer");
async function bootstrap() {
    const envCheck = (0, env_1.validateProductionEnv)();
    for (const warning of envCheck.warnings) {
        console.warn(`[ENV Warning] ${warning}`);
    }
    if (!envCheck.valid) {
        throw new Error(`Invalid production environment configuration. Missing or unsafe variables: ${envCheck.missingOrInvalid.join(', ')}`);
    }
    const mode = await repository_1.repo.init();
    if (mode === 'postgres') {
        await (0, database_1.runAutoMigrations)();
    }
    const app = (0, app_1.createApp)();
    const server = http_1.default.createServer(app);
    wsServer_1.wsHub.attach(server);
    server.listen(env_1.ENV.PORT, () => {
        console.info(`[SRR Backend] Listening on http://localhost:${env_1.ENV.PORT}/api/v1 (mode=${mode}, env=${env_1.ENV.NODE_ENV})`);
        console.info(`[SRR WebSocket] Listening on ws://localhost:${env_1.ENV.PORT}/ws`);
    });
    const shutdown = async () => {
        console.info('[SRR Backend] Graceful shutdown initiated...');
        server.close(async () => {
            await (0, database_1.closePool)();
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
//# sourceMappingURL=server.js.map