import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

const app = createApiApp();

export function normalizeVercelRequestUrl(rawUrl: string | undefined): string {
  const sourceUrl = rawUrl || '/';
  if (!sourceUrl.includes('__path=')) {
    return sourceUrl;
  }
  try {
    const parsed = new URL(sourceUrl, 'http://localhost');
    const targetPath = parsed.searchParams.get('__path');
    if (!targetPath) {
      return sourceUrl;
    }
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    const normalizedPath = targetPath.startsWith('/')
      ? targetPath
      : `/${targetPath}`;
    return `${normalizedPath}${qs ? `?${qs}` : ''}`;
  } catch {
    return sourceUrl;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  req.url = normalizeVercelRequestUrl(req.url);
  return app(
    req as Parameters<typeof app>[0],
    res as Parameters<typeof app>[1]
  );
}
