import cors from 'cors';
import express, { type Express } from 'express';
import type { AppConfig } from './config.js';
import { AppDatabase } from './db.js';
import { createApiRouter } from './routes/api.js';
import { createWebhookRouter } from './routes/webhooks.js';
import { seedDemoData } from './seed.js';
import { AIEngine } from './services/ai.js';
import { RealtimeHub } from './services/events.js';
import { MetaGraphClient } from './services/meta.js';
import { MessagePipeline } from './services/pipeline.js';

export interface ServerBundle {
  app: Express;
  db: AppDatabase;
  hub: RealtimeHub;
}

export function createApp(config: AppConfig, options?: { seed?: boolean }): ServerBundle {
  const db = new AppDatabase(config.dbPath);
  db.ensureDefaults(config);
  if (options?.seed ?? config.demoMode) {
    seedDemoData(db);
  }

  const ai = new AIEngine(config);
  const meta = new MetaGraphClient(config);
  const hub = new RealtimeHub();
  const pipeline = new MessagePipeline(db, ai, meta, hub);

  const app = express();
  app.use(cors());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      demoMode: config.demoMode,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/webhooks', createWebhookRouter(config, db, meta, pipeline));
  app.use('/api', createApiRouter(config, db, ai, pipeline, hub));

  return { app, db, hub };
}
