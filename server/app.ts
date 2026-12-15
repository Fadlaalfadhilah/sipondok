import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { getServerSupabaseEnv } from './lib/supabaseServer.ts';
import {
  createSupabaseAdminRouter,
  getSupabaseConnectionStatus,
} from './routes/supabaseAdminRoutes.ts';
import {
  createGoogleAuthApiRouter,
  handleGoogleOAuthCallback,
} from './routes/googleAuthRoutes.ts';
import { createWhatsAppWebhookRouter } from './routes/whatsappWebhookRoutes.ts';

export function createApiApp() {
  const app = express();
  const jsonParser = express.json({
    limit: '8mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  });

  // Mendukung Express standalone maupun serverless Vercel (@vercel/node) yang kadang sudah mem-parsing req.body
  app.use((req, res, next) => {
    const reqWithFlag = req as Request & { _body?: boolean; rawBody?: Buffer };
    if (Buffer.isBuffer(req.body) && !reqWithFlag.rawBody) {
      reqWithFlag.rawBody = req.body;
    }
    if (
      req.body !== undefined &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body)
    ) {
      reqWithFlag._body = true;
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  // Healthcheck
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const status = await getSupabaseConnectionStatus();
      res.json({
        service: 'sipondok-supabase-api',
        configured: status.configured,
        connected: status.connected,
        missingTables: status.missingTables,
      });
    } catch (err) {
      res.status(200).json({
        service: 'sipondok-supabase-api',
        configured: false,
        connected: false,
        missingTables: [],
        error: err instanceof Error ? err.message : 'Healthcheck error',
      });
    }
  });

  // Konfigurasi publik runtime (hanya URL & Publishable/Anon Key, tanpa service_role)
  // agar build produksi (dist/ & Vercel) tetap sinkron dengan Environment Variables server aktif.
  app.get('/supabase-runtime-config.js', (_req: Request, res: Response) => {
    const env = getServerSupabaseEnv();
    const payload = JSON.stringify({
      url: env.url,
      anonKey: env.anonKey,
    }).replace(/</g, '\\u003c');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.send(`window.__SIPONDOK_PUBLIC_CONFIG__ = ${payload};`);
  });

  // Google OAuth routes & popup callback handler
  app.use('/api/auth/google', createGoogleAuthApiRouter());
  app.get(['/auth/callback', '/auth/callback/'], handleGoogleOAuthCallback);

  // Meta WhatsApp Business Platform Cloud API Webhook (GET verification & POST status updates)
  app.use('/api/whatsapp', createWhatsAppWebhookRouter());

  // Supabase Server Admin & Status Routes
  app.use('/api/supabase', createSupabaseAdminRouter());

  // Pastikan endpoint /api/* yang tidak cocok tetap membalas JSON (bukan HTML fallback)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'Endpoint API SIPONDOK tidak ditemukan.',
    });
  });

  return app;
}
