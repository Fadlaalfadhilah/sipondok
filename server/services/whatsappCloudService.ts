import crypto from 'node:crypto';
import type { LogPengirimanRow } from '../../src/types/sipondok.ts';

export type WhatsAppDeliveryStatus = NonNullable<
  LogPengirimanRow['delivery_status']
>;

export interface WhatsAppIntegrationConfig {
  configured: boolean;
  readyToSend: boolean;
  webhookVerifyReady: boolean;
  webhookSignatureProtected: boolean;
  apiVersion: string;
  defaultTemplateName: string;
  defaultTemplateLanguage: string;
  hasAccessToken: boolean;
  hasPhoneNumberId: boolean;
  hasBusinessAccountId: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  maskedPhoneNumberId: string | null;
  maskedBusinessAccountId: string | null;
  webhookCallbackUrl: string;
  missingSecrets: string[];
}

export interface WhatsAppTemplateComponentsResult {
  templateName: string;
  templateLanguage: string;
  parameters: string[];
  previewText: string;
  graphPayload: {
    messaging_product: 'whatsapp';
    recipient_type: 'individual';
    to: string;
    type: 'template';
    template: {
      name: string;
      language: { code: string };
      components: Array<{
        type: 'body';
        parameters: Array<{ type: 'text'; text: string }>;
      }>;
    };
  };
}

export interface WebhookStatusUpdate {
  metaMessageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestampIso: string;
  recipientId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

const DEFAULT_API_VERSION = 'v21.0';
const DEFAULT_TEMPLATE_NAME = 'pengingat_tagihan_santri';
const DEFAULT_TEMPLATE_LANG = 'id';

function maskIdentifier(value: string): string | null {
  const clean = value.trim();
  if (!clean) return null;
  if (clean.length <= 6) return `${clean.slice(0, 2)}***`;
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function normalizeAppOrigin(rawOrigin?: string): string {
  const candidate = (rawOrigin || process.env.APP_URL || '').trim();
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

export function getWhatsAppIntegrationConfig(
  origin?: string
): WhatsAppIntegrationConfig {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const wabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ?? '').trim();
  const appSecret = (process.env.WHATSAPP_APP_SECRET ?? '').trim();
  const verifyToken = (process.env.WHATSAPP_VERIFY_TOKEN ?? '').trim();
  const apiVersion =
    (process.env.WHATSAPP_API_VERSION ?? '').trim() || DEFAULT_API_VERSION;
  const defaultTemplateName =
    (process.env.WHATSAPP_TEMPLATE_NAME ?? '').trim() || DEFAULT_TEMPLATE_NAME;
  const defaultTemplateLanguage =
    (process.env.WHATSAPP_TEMPLATE_LANG ?? '').trim() || DEFAULT_TEMPLATE_LANG;

  const hasAccessToken = accessToken.length > 0;
  const hasPhoneNumberId = phoneNumberId.length > 0;
  const hasBusinessAccountId = wabaId.length > 0;
  const hasAppSecret = appSecret.length > 0;
  const hasVerifyToken = verifyToken.length > 0;

  const missingSecrets: string[] = [];
  if (!hasAccessToken) missingSecrets.push('WHATSAPP_ACCESS_TOKEN');
  if (!hasPhoneNumberId) missingSecrets.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!hasBusinessAccountId) missingSecrets.push('WHATSAPP_BUSINESS_ACCOUNT_ID');
  if (!hasAppSecret) missingSecrets.push('WHATSAPP_APP_SECRET');
  if (!hasVerifyToken) missingSecrets.push('WHATSAPP_VERIFY_TOKEN');

  const resolvedOrigin = normalizeAppOrigin(origin);
  const webhookCallbackUrl = resolvedOrigin
    ? `${resolvedOrigin}/api/whatsapp/webhook`
    : '/api/whatsapp/webhook';

  return {
    configured:
      hasAccessToken &&
      hasPhoneNumberId &&
      hasAppSecret &&
      hasVerifyToken,
    readyToSend: hasAccessToken && hasPhoneNumberId,
    webhookVerifyReady: hasVerifyToken,
    webhookSignatureProtected: hasAppSecret,
    apiVersion,
    defaultTemplateName,
    defaultTemplateLanguage,
    hasAccessToken,
    hasPhoneNumberId,
    hasBusinessAccountId,
    hasAppSecret,
    hasVerifyToken,
    maskedPhoneNumberId: maskIdentifier(phoneNumberId),
    maskedBusinessAccountId: maskIdentifier(wabaId),
    webhookCallbackUrl,
    missingSecrets,
  };
}

/**
 * Normalisasi nomor WhatsApp Wali Santri Indonesia ke format digit E.164 tanpa '+' (mis. 6281234567890)
 * sesuai spesifikasi field `to` pada Meta WhatsApp Cloud API.
 */
export function normalizeIndonesianWhatsAppE164(
  rawPhone: string | null | undefined
): { ok: true; e164Digits: string } | { ok: false; error: string } {
  const cleaned = String(rawPhone ?? '').replace(/\D/g, '');
  if (!cleaned) {
    return { ok: false, error: 'Nomor WhatsApp wali santri masih kosong.' };
  }

  let normalized = cleaned;
  if (normalized.startsWith('0062')) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  }

  if (!normalized.startsWith('628')) {
    return {
      ok: false,
      error:
        'Nomor WhatsApp tidak valid (harus diawali 08 atau 628 dengan 10–15 digit).',
    };
  }

  if (normalized.length < 11 || normalized.length > 15) {
    return {
      ok: false,
      error:
        'Panjang nomor WhatsApp tidak valid (harus 10–15 digit nomor Indonesia).',
    };
  }

  return { ok: true, e164Digits: normalized };
}

export function formatRupiahServer(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
}

export function formatTanggalIndonesiaServer(
  isoDate: string | null | undefined
): string {
  if (!isoDate) return '-';
  const dateOnly = isoDate.slice(0, 10);
  const parsed = new Date(`${dateOnly}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Kunci idempotency deterministik untuk mencegah pengiriman ganda untuk tagihan,
 * tipe pengingat, dan tanggal yang sama pada hari berjalan.
 */
export function buildWhatsAppReminderIdempotencyKey(params: {
  tunggakanId: number;
  tipePesan: 'informasi_bulanan' | 'pengingat_otomatis';
  dateIso?: string;
  retryToken?: string;
}): string {
  const day = (params.dateIso || new Date().toISOString()).slice(0, 10);
  const suffix = params.retryToken ? `:retry_${params.retryToken}` : '';
  return `wa_v1:${params.tunggakanId}:${params.tipePesan}:${day}${suffix}`;
}

function sanitizeTemplateParam(val: string | null | undefined, fallback = '-'): string {
  const clean = String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!clean) return fallback;
  return clean.slice(0, 200);
}

/**
 * Susun payload Template Message kategori Utility sesuai Meta WhatsApp Cloud API:
 * {{1}} Nama Wali Santri
 * {{2}} Nama Santri & Kelas
 * {{3}} Jenis Tagihan
 * {{4}} Nominal Sisa Tunggakan
 * {{5}} Tanggal Jatuh Tempo
 */
export function buildReminderTemplatePayload(input: {
  templateName?: string;
  templateLanguage?: string;
  toDigits: string;
  namaWali?: string | null;
  namaSantri: string;
  kelas: string;
  jenisTagihan: string;
  nominalTagihan: number;
  batasPembayaran: string;
  tipePesan: 'informasi_bulanan' | 'pengingat_otomatis';
}): WhatsAppTemplateComponentsResult {
  const templateName =
    (input.templateName ?? '').trim() || DEFAULT_TEMPLATE_NAME;
  const templateLanguage =
    (input.templateLanguage ?? '').trim() || DEFAULT_TEMPLATE_LANG;

  const p1Wali = sanitizeTemplateParam(input.namaWali, 'Bapak/Ibu Wali Santri');
  const p2SantriKelas = sanitizeTemplateParam(
    `${input.namaSantri} (${input.kelas || '-'})`
  );
  const p3Jenis = sanitizeTemplateParam(input.jenisTagihan, 'Tagihan Pondok');
  const p4Nominal = formatRupiahServer(Number(input.nominalTagihan || 0));
  const p5JatuhTempo = formatTanggalIndonesiaServer(input.batasPembayaran);

  const parameters = [p1Wali, p2SantriKelas, p3Jenis, p4Nominal, p5JatuhTempo];

  const introLabel =
    input.tipePesan === 'pengingat_otomatis'
      ? 'Pengingat Jatuh Tempo Pembayaran Pondok'
      : 'Informasi Tagihan Administrasi Santri';

  const previewText =
    `[${introLabel}] Assalamu'alaikum ${p1Wali}. ` +
    `Disampaikan informasi tagihan ananda ${p2SantriKelas} untuk ${p3Jenis} ` +
    `dengan sisa tunggakan sebesar ${p4Nominal} dan batas pembayaran ${p5JatuhTempo}. ` +
    `Mohon konfirmasi pembayaran melalui portal RANIA Pondok Pesantren Ulumul Qur'an.`;

  return {
    templateName,
    templateLanguage,
    parameters,
    previewText,
    graphPayload: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.toDigits,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLanguage },
        components: [
          {
            type: 'body',
            parameters: parameters.map((text) => ({
              type: 'text',
              text,
            })),
          },
        ],
      },
    },
  };
}

/**
 * Verifikasi HMAC-SHA256 `X-Hub-Signature-256` dari Meta Webhook atas payload mentah.
 */
export function verifyMetaWebhookSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !appSecret.trim()) return false;
  const trimmedSig = signatureHeader.trim();
  if (!trimmedSig.startsWith('sha256=')) return false;
  const receivedHex = trimmedSig.slice(7).trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHex)) return false;

  const expectedHex = crypto
    .createHmac('sha256', appSecret.trim())
    .update(rawBody)
    .digest('hex');

  try {
    const a = Buffer.from(receivedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyMetaChallengeToken(
  providedToken: string | undefined,
  configuredVerifyToken: string
): boolean {
  const a = (providedToken ?? '').trim();
  const b = configuredVerifyToken.trim();
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Ekstrak status pengiriman resmi (`sent`, `delivered`, `read`, `failed`) dari payload Webhook Meta.
 */
export function extractWebhookStatusUpdates(
  payload: unknown
): WebhookStatusUpdate[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as { entry?: unknown };
  if (!Array.isArray(root.entry)) return [];

  const updates: WebhookStatusUpdate[] = [];
  for (const entryItem of root.entry) {
    if (!entryItem || typeof entryItem !== 'object') continue;
    const changes = (entryItem as { changes?: unknown }).changes;
    if (!Array.isArray(changes)) continue;

    for (const change of changes) {
      if (!change || typeof change !== 'object') continue;
      const value = (change as { value?: unknown }).value;
      if (!value || typeof value !== 'object') continue;
      const statuses = (value as { statuses?: unknown }).statuses;
      if (!Array.isArray(statuses)) continue;

      for (const st of statuses) {
        if (!st || typeof st !== 'object') continue;
        const item = st as {
          id?: unknown;
          status?: unknown;
          timestamp?: unknown;
          recipient_id?: unknown;
          errors?: unknown;
        };
        const metaMessageId =
          typeof item.id === 'string' ? item.id.trim() : '';
        const rawStatus =
          typeof item.status === 'string'
            ? item.status.trim().toLowerCase()
            : '';

        if (
          !metaMessageId ||
          (rawStatus !== 'sent' &&
            rawStatus !== 'delivered' &&
            rawStatus !== 'read' &&
            rawStatus !== 'failed')
        ) {
          continue;
        }

        const unixSec = Number(item.timestamp);
        const timestampIso =
          Number.isFinite(unixSec) && unixSec > 0
            ? new Date(unixSec * 1000).toISOString()
            : new Date().toISOString();

        let errorCode: string | null = null;
        let errorMessage: string | null = null;
        if (Array.isArray(item.errors) && item.errors.length > 0) {
          const firstErr = item.errors[0] as {
            code?: unknown;
            title?: unknown;
            message?: unknown;
            error_data?: { details?: unknown };
          };
          if (firstErr?.code !== undefined && firstErr?.code !== null) {
            errorCode = String(firstErr.code);
          }
          const parts = [
            typeof firstErr?.title === 'string' ? firstErr.title : '',
            typeof firstErr?.message === 'string' ? firstErr.message : '',
            typeof firstErr?.error_data?.details === 'string'
              ? firstErr.error_data.details
              : '',
          ]
            .map((p) => p.trim())
            .filter(Boolean);
          if (parts.length > 0) {
            errorMessage = `${errorCode ? `[Meta #${errorCode}] ` : ''}${Array.from(new Set(parts)).join(' — ')}`;
          } else if (errorCode) {
            errorMessage = `Meta WhatsApp Error #${errorCode}`;
          }
        }

        updates.push({
          metaMessageId,
          status: rawStatus,
          timestampIso,
          recipientId:
            typeof item.recipient_id === 'string'
              ? item.recipient_id.trim()
              : null,
          errorCode,
          errorMessage,
        });
      }
    }
  }

  return updates;
}

const DELIVERY_STATUS_RANK: Record<WhatsAppDeliveryStatus, number> = {
  legacy: 0,
  queued: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 5,
};

export function resolveNextDeliveryStatus(
  current: WhatsAppDeliveryStatus | string | null | undefined,
  incoming: 'sent' | 'delivered' | 'read' | 'failed'
): WhatsAppDeliveryStatus {
  if (incoming === 'failed') return 'failed';
  const curKey = (current || 'queued') as WhatsAppDeliveryStatus;
  const curRank = DELIVERY_STATUS_RANK[curKey] ?? 0;
  const nextRank = DELIVERY_STATUS_RANK[incoming];
  if (curKey === 'failed') return 'failed';
  return nextRank >= curRank ? incoming : curKey;
}

export async function sendWhatsAppTemplateMessage(
  graphPayload: WhatsAppTemplateComponentsResult['graphPayload']
): Promise<
  | { ok: true; metaMessageId: string }
  | { ok: false; errorCode: string | null; errorMessage: string; retryable: boolean }
> {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const apiVersion =
    (process.env.WHATSAPP_API_VERSION ?? '').trim() || DEFAULT_API_VERSION;

  if (!accessToken || !phoneNumberId) {
    return {
      ok: false,
      errorCode: 'MISSING_SECRETS',
      errorMessage:
        'Konfigurasi WHATSAPP_ACCESS_TOKEN dan WHATSAPP_PHONE_NUMBER_ID belum terpasang di server.',
      retryable: true,
    };
  }

  const endpoint = `https://graph.facebook.com/${encodeURIComponent(
    apiVersion
  )}/${encodeURIComponent(phoneNumberId)}/messages`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(graphPayload),
    });

    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string; message_status?: string }>;
      error?: {
        code?: number | string;
        message?: string;
        error_data?: { details?: string };
      };
    };

    if (!response.ok) {
      const codeStr =
        data.error?.code !== undefined ? String(data.error.code) : String(response.status);
      const detail = data.error?.error_data?.details
        ? ` (${data.error.error_data.details})`
        : '';
      const msg = data.error?.message || `Meta Graph API HTTP ${response.status}`;
      const retryable = response.status === 429 || response.status >= 500;
      return {
        ok: false,
        errorCode: codeStr,
        errorMessage: `[Meta #${codeStr}] ${msg}${detail}`,
        retryable,
      };
    }

    const wamid = data.messages?.[0]?.id?.trim() ?? '';
    if (!wamid) {
      return {
        ok: false,
        errorCode: 'MISSING_WAMID',
        errorMessage:
          'Meta Cloud API merespons sukses namun tidak mengembalikan ID pesan (wamid).',
        retryable: false,
      };
    }

    return { ok: true, metaMessageId: wamid };
  } catch (err) {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage:
        err instanceof Error
          ? `Gagal menghubungi Meta Graph API: ${err.message}`
          : 'Gagal menghubungi Meta Graph API.',
      retryable: true,
    };
  }
}

export async function fetchMetaPhoneNumberHealth(): Promise<{
  ok: boolean;
  displayPhoneNumber?: string;
  verifiedName?: string;
  qualityRating?: string;
  status?: string;
  error?: string;
}> {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim();
  const apiVersion =
    (process.env.WHATSAPP_API_VERSION ?? '').trim() || DEFAULT_API_VERSION;

  if (!accessToken || !phoneNumberId) {
    return {
      ok: false,
      error:
        'WHATSAPP_ACCESS_TOKEN atau WHATSAPP_PHONE_NUMBER_ID belum diatur di secret server.',
    };
  }

  const endpoint = `https://graph.facebook.com/${encodeURIComponent(
    apiVersion
  )}/${encodeURIComponent(
    phoneNumberId
  )}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`;

  try {
    const response = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const data = (await response.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      code_verification_status?: string;
      error?: { code?: number; message?: string };
    };
    if (!response.ok) {
      return {
        ok: false,
        error:
          data.error?.message ??
          `Gagal memeriksa nomor Meta (${response.status}).`,
      };
    }
    return {
      ok: true,
      displayPhoneNumber: data.display_phone_number,
      verifiedName: data.verified_name,
      qualityRating: data.quality_rating,
      status: data.code_verification_status || 'CONNECTED',
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Koneksi ke Meta Graph API gagal.',
    };
  }
}
