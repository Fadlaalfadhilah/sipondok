import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  createServerAdminClient,
  createServerAnonClient,
  extractSupabaseHost,
  getServerSupabaseEnv,
} from '../lib/supabaseServer.ts';

const EPHEMERAL_STATE_KEY = crypto.randomBytes(32);
const STATE_PREFIX = 'sipondok_g1';
const STATE_TTL_MS = 10 * 60 * 1000;
const usedOrPendingNonces = new Map<string, number>();

function getStateSigningKey(): Buffer {
  const raw =
    process.env.SESSION_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (raw) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return EPHEMERAL_STATE_KEY;
}

function cleanupExpiredNonces(now: number) {
  for (const [nonce, expiresAt] of usedOrPendingNonces.entries()) {
    if (expiresAt <= now) {
      usedOrPendingNonces.delete(nonce);
    }
  }
}

function isAllowedAppOrigin(candidate: string): boolean {
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app')
    ) {
      return true;
    }
    const configuredAppUrl = process.env.APP_URL?.trim();
    if (configuredAppUrl) {
      try {
        if (new URL(configuredAppUrl).origin === parsed.origin) {
          return true;
        }
      } catch {
        // Abaikan jika APP_URL tidak valid
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function resolveSafeAppOrigin(
  req: Request,
  requestedOrigin?: string
): string {
  if (requestedOrigin && isAllowedAppOrigin(requestedOrigin)) {
    return new URL(requestedOrigin).origin;
  }

  const forwardedProto = String(
    req.headers['x-forwarded-proto'] || req.protocol || 'https'
  )
    .split(',')[0]!
    .trim();
  const forwardedHost = String(
    req.headers['x-forwarded-host'] || req.headers.host || ''
  )
    .split(',')[0]!
    .trim();

  if (forwardedHost) {
    const candidate = `${forwardedProto === 'http' ? 'http' : 'https'}://${forwardedHost}`;
    if (isAllowedAppOrigin(candidate)) {
      return new URL(candidate).origin;
    }
  }

  const appUrlEnv = process.env.APP_URL?.trim();
  if (appUrlEnv) {
    try {
      return new URL(appUrlEnv).origin;
    } catch {
      // fallback di bawah
    }
  }

  return 'http://localhost:3000';
}

function signGoogleOAuthState(origin: string): string {
  const now = Date.now();
  cleanupExpiredNonces(now);
  const nonce = crypto.randomBytes(16).toString('hex');
  usedOrPendingNonces.set(nonce, now + STATE_TTL_MS);

  const payloadJson = JSON.stringify({ nonce, origin, iat: now });
  const payloadB64 = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStateSigningKey())
    .update(`${STATE_PREFIX}.${payloadB64}`)
    .digest('base64url');

  return `${STATE_PREFIX}.${payloadB64}.${sig}`;
}

function verifyGoogleOAuthState(
  rawState: string
): { ok: true; origin: string } | { ok: false; error: string } {
  const parts = rawState.split('.');
  if (parts.length !== 3 || parts[0] !== STATE_PREFIX || !parts[1] || !parts[2]) {
    return { ok: false, error: 'Parameter state OAuth tidak valid.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', getStateSigningKey())
    .update(`${STATE_PREFIX}.${parts[1]}`)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(parts[2], 'base64url');
  } catch {
    return { ok: false, error: 'Tanda tangan state OAuth rusak.' };
  }

  if (
    expectedSig.length !== actualSig.length ||
    !crypto.timingSafeEqual(expectedSig, actualSig)
  ) {
    return { ok: false, error: 'Verifikasi keamanan state Google OAuth gagal.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as { nonce?: unknown; origin?: unknown; iat?: unknown };

    const now = Date.now();
    cleanupExpiredNonces(now);

    if (
      typeof parsed.iat !== 'number' ||
      now - parsed.iat > STATE_TTL_MS ||
      parsed.iat > now + 60_000
    ) {
      return {
        ok: false,
        error: 'Sesi login Google kedaluwarsa. Silakan klik tombol Masuk dengan Google lagi.',
      };
    }

    if (typeof parsed.origin !== 'string' || !isAllowedAppOrigin(parsed.origin)) {
      return { ok: false, error: 'Origin callback Google OAuth tidak diizinkan.' };
    }

    if (typeof parsed.nonce === 'string' && usedOrPendingNonces.has(parsed.nonce)) {
      usedOrPendingNonces.delete(parsed.nonce);
    }

    return { ok: true, origin: new URL(parsed.origin).origin };
  } catch {
    return { ok: false, error: 'Data state Google OAuth tidak terbaca.' };
  }
}

async function isSupabaseGoogleProviderEnabled(): Promise<boolean> {
  const env = getServerSupabaseEnv();
  if (!env.configured || !env.url || !env.anonKey) {
    return false;
  }

  try {
    const headers: Record<string, string> = { apikey: env.anonKey };
    if (!/^sb_(?:publishable|secret)_/i.test(env.anonKey)) {
      headers.Authorization = `Bearer ${env.anonKey}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${env.url}/auth/v1/settings`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) return false;
    const json = (await res.json().catch(() => null)) as {
      external?: { google?: boolean };
    } | null;
    return Boolean(json?.external?.google);
  } catch {
    return false;
  }
}

function renderPopupCallbackHtml(payload: Record<string, unknown>, statusMessage: string): string {
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeMessage = statusMessage
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Autentikasi Google SIPONDOK</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #123D32;
        color: #F8F5ED;
        font-family: "Times New Roman", Times, Georgia, serif;
        padding: 24px;
        text-align: center;
      }
      .card {
        max-width: 420px;
        border: 1px solid rgba(198, 166, 107, 0.45);
        background: #0E3128;
        padding: 28px 24px;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 18px;
        letter-spacing: 0.06em;
        color: #C6A66B;
      }
      p {
        margin: 0;
        font-size: 14px;
        line-height: 1.5;
        color: #E5DCCB;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>SIPONDOK</h1>
      <p id="status">${safeMessage}</p>
    </div>
    <script>
      (function () {
        var basePayload = ${safePayload};
        var payload = Object.assign({}, basePayload, {
          hash: window.location.hash || '',
          search: window.location.search || ''
        });
        var delivered = false;
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var ch = new BroadcastChannel('sipondok_google_auth');
            ch.postMessage(payload);
            ch.close();
            delivered = true;
          }
        } catch (err) {}
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(payload, window.location.origin);
            delivered = true;
          }
        } catch (err) {}
        if (delivered) {
          setTimeout(function () {
            window.close();
          }, 140);
        } else {
          document.getElementById('status').textContent =
            'Autentikasi selesai. Anda dapat menutup jendela ini atau kembali ke SIPONDOK.';
          setTimeout(function () {
            window.location.href = '/';
          }, 900);
        }
      })();
    </script>
  </body>
</html>`;
}

export function createGoogleAuthApiRouter(): Router {
  const router = Router();

  router.get('/status', async (req: Request, res: Response) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const serverGoogleEnabled = Boolean(clientId && clientSecret);
    const supabaseGoogleEnabled = await isSupabaseGoogleProviderEnabled();
    const env = getServerSupabaseEnv();
    const origin = resolveSafeAppOrigin(
      req,
      typeof req.query.origin === 'string' ? req.query.origin : undefined
    );

    res.json({
      googleEnabled: serverGoogleEnabled || supabaseGoogleEnabled,
      serverGoogleEnabled,
      supabaseGoogleEnabled,
      supabaseHost: extractSupabaseHost(env.url),
      supabaseCallbackUrl: env.url ? `${env.url}/auth/v1/callback` : null,
      appCallbackUrl: `${origin}/auth/callback`,
    });
  });

  router.get('/url', (req: Request, res: Response) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    if (!clientId || !clientSecret) {
      res.status(503).json({
        error:
          'Login Google server belum dikonfigurasi (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET belum diisi).',
      });
      return;
    }

    const requestedOrigin =
      typeof req.query.origin === 'string' ? req.query.origin : undefined;
    const origin = resolveSafeAppOrigin(req, requestedOrigin);
    const redirectUri = `${origin}/auth/callback`;
    const state = signGoogleOAuthState(origin);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirectUri,
    });
  });

  return router;
}

export async function handleGoogleOAuthCallback(req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const rawState = typeof req.query.state === 'string' ? req.query.state : '';

  // Callback dari Supabase Native OAuth (#access_token=... atau ?code=... tanpa state server SIPONDOK)
  if (!rawState.startsWith(`${STATE_PREFIX}.`)) {
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'supabase' },
        'Menyelesaikan autentikasi Google dengan SIPONDOK...'
      )
    );
    return;
  }

  // Callback dari Server-Side Google OAuth (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET)
  const oauthError =
    typeof req.query.error === 'string' ? req.query.error : undefined;
  if (oauthError) {
    const desc =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : 'Login Google dibatalkan atau ditolak.';
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: desc },
        'Autentikasi Google dibatalkan.'
      )
    );
    return;
  }

  const stateCheck = verifyGoogleOAuthState(rawState);
  if (!stateCheck.ok) {
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: stateCheck.error },
        stateCheck.error
      )
    );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  if (!code) {
    const msg = 'Kode otorisasi Google tidak ditemukan pada callback.';
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: msg },
        msg
      )
    );
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const adminClient = createServerAdminClient();
  const anonClient = createServerAnonClient();

  if (!clientId || !clientSecret) {
    const msg = 'Konfigurasi GOOGLE_CLIENT_ID atau GOOGLE_CLIENT_SECRET server belum tersedia.';
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: msg },
        msg
      )
    );
    return;
  }

  if (!adminClient || !anonClient) {
    const msg =
      'SUPABASE_SERVICE_ROLE_KEY diperlukan di server untuk membuat sesi Supabase dari login Google.';
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: msg },
        msg
      )
    );
    return;
  }

  try {
    const redirectUri = `${stateCheck.origin}/auth/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    } | null;

    if (!tokenRes.ok || !tokenJson?.access_token) {
      throw new Error(
        tokenJson?.error_description ||
          tokenJson?.error ||
          'Gagal menukar kode OAuth Google.'
      );
    }

    const userInfoRes = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    const userInfo = (await userInfoRes.json().catch(() => null)) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    } | null;

    const googleEmail = userInfo?.email?.trim().toLowerCase() || '';
    if (!userInfoRes.ok || !googleEmail || userInfo?.email_verified !== true) {
      throw new Error(
        'Akun Google tidak memiliki alamat email yang terverifikasi.'
      );
    }

    const googleName =
      userInfo.name?.trim() || googleEmail.split('@')[0] || 'Pengguna Google';
    const googlePicture =
      typeof userInfo.picture === 'string' &&
      userInfo.picture.startsWith('https://')
        ? userInfo.picture
        : undefined;

    // Cek apakah email ini sudah terdaftar di profiles agar akun Admin/Wali lama tetap utuh
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('email', googleEmail)
      .maybeSingle();

    if (!existingProfile) {
      await adminClient.auth.admin
        .createUser({
          email: googleEmail,
          email_confirm: true,
          user_metadata: {
            nama_lengkap: googleName,
            full_name: googleName,
            avatar_url: googlePicture,
            auth_provider: 'google',
          },
        })
        .catch(() => undefined);
    }

    const { data: linkData, error: linkErr } =
      await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: googleEmail,
      });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      throw new Error(
        linkErr?.message ||
          'Gagal menyiapkan token sesi Supabase untuk akun Google.'
      );
    }

    const { data: otpData, error: otpErr } = await anonClient.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    });

    if (otpErr || !otpData.session) {
      throw new Error(
        otpErr?.message ||
          'Gagal memverifikasi sesi login Google ke Supabase Auth.'
      );
    }

    res.send(
      renderPopupCallbackHtml(
        {
          type: 'SIPONDOK_GOOGLE_AUTH',
          source: 'server',
          session: {
            access_token: otpData.session.access_token,
            refresh_token: otpData.session.refresh_token,
          },
          googleProfile: {
            email: googleEmail,
            name: googleName,
          },
        },
        `Selamat datang, ${googleName}. Mengalihkan ke SIPONDOK...`
      )
    );
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Gagal menyelesaikan login Google.';
    res.send(
      renderPopupCallbackHtml(
        { type: 'SIPONDOK_GOOGLE_AUTH', source: 'server', error: msg },
        msg
      )
    );
  }
}
