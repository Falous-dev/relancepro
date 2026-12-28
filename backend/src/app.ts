import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config.js';
import type { DB } from './db/database.js';
import type { EmailProvider } from './email/provider.js';
import { createAuthRouter } from './routes/auth.js';
import { createFollowupsRouter } from './routes/followups.js';
import { createPublicRouter } from './routes/public.js';
import { createTemplatesRouter } from './routes/templates.js';

export function createApp(params: {
  db: DB;
  emailProvider: EmailProvider;
  config: AppConfig;
  frontendDistDir?: string;
}): express.Express {
  const { db, emailProvider, config } = params;
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: config.nodeEnv === 'production' ? config.appUrl : true,
      credentials: false,
    })
  );
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      provider: emailProvider.name,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db, config.jwtSecret));
  app.use('/api/templates', createTemplatesRouter(db, config.jwtSecret));
  app.use('/api/followups', createFollowupsRouter(db, emailProvider, config));
  app.use('/', createPublicRouter(db, config));

  // Serve built frontend in production if present
  const distDir =
    params.frontendDistDir ||
    path.resolve(process.cwd(), '../frontend/dist');

  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/t/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
