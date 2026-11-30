import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  createSupabaseAdminRouter,
  getSupabaseConnectionStatus,
} from './server/routes/supabaseAdminRoutes.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', async (_req, res) => {
    const status = await getSupabaseConnectionStatus();
    res.json({
      service: 'sipondok-supabase-api',
      configured: status.configured,
      connected: status.connected,
      missingTables: status.missingTables,
    });
  });

  // Supabase Server Admin & Status Routes
  app.use('/api/supabase', createSupabaseAdminRouter());

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SIPONDOK] Server berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[SIPONDOK] Gagal menjalankan server:', err);
  process.exit(1);
});
