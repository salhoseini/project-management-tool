import { join } from 'node:path';
import { buildApp } from './app.ts';

const dataDir = process.env.PMT_DATA_DIR ?? join(import.meta.dirname, '..', 'data');

// Listen on loopback only: this server has no login and writes to local files.
await buildApp(dataDir, { logger: true }).listen({ host: '127.0.0.1', port: 3001 });
