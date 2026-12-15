import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  MessageSquareText,
  PhoneCall,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Webhook,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../components/ui/ToastProvider';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  LogPengirimanRow,
  WhatsAppDeliveryStatus,
  WhatsAppIntegrationStatus,
} from '../../types/sipondok';
import {
  formatTanggalIndonesia,
  formatWaktuIndonesia,
} from '../../utils/sipondokLogic';

export function PengaturanWhatsappPage() {
  const { showToast } = useToast();
  const [status, setStatus] = useState<WhatsAppIntegrationStatus | null>(null);
  const [logs, setLogs] = useState<LogPengirimanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingLive, setCheckingLive] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [processingQueue, setProcessingQueue] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [templateName, setTemplateName] = useState('pengingat_tagihan_santri');
  const [templateLanguage, setTemplateLanguage] = useState('id');
  const [catatanKepatuhan, setCatatanKepatuhan] = useState(
    'Pengiriman hanya ditujukan kepada Wali Santri yang telah menyetujui penerimaan informasi administrasi resmi pesantren melalui WhatsApp.'
  );
  const [batchSize, setBatchSize] = useState(10);

  async function getToken(): Promise<string> {
    if (!supabase) {
      throw new Error('Konfigurasi klien Supabase belum lengkap.');
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Sesi Admin tidak ditemukan. Silakan login ulang.');
    }
    return session.access_token;
  }

  const loadData = useCallback(async (liveCheck = false) => {
    if (liveCheck) {
      setCheckingLive(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    try {
      const token = await getToken();
      const [statRes, logRes] = await Promise.all([
        supabaseServerApi.getWhatsAppStatus(token, liveCheck),
        supabaseServerApi
          .getWhatsAppLogs(token, { limit: 30 })
          .catch(() => ({ logs: [] })),
      ]);
      setStatus(statRes);
      setLogs(logRes.logs);
      setTemplateName(statRes.settings.template_name);
      setTemplateLanguage(statRes.settings.template_language);
      setCatatanKepatuhan(statRes.settings.catatan_kepatuhan);
      setBatchSize(statRes.settings.batch_size);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat status integrasi WhatsApp Cloud API.'
      );
    } finally {
      setLoading(false);
      setCheckingLive(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSavingSettings(true);
    try {
      const token = await getToken();
      const updated = await supabaseServerApi.updateWhatsAppSettings(token, {
        template_name: templateName.trim(),
        template_language: templateLanguage.trim(),
        catatan_kepatuhan: catatanKepatuhan.trim(),
        batch_size: Number(batchSize),
      });
      setStatus((prev) => (prev ? { ...prev, settings: updated } : prev));
      showToast({
        variant: 'success',
        title: 'Konfigurasi Template Disimpan',
        message: `Template ${updated.template_name} (${updated.template_language}) berhasil diperbarui.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan konfigurasi template WhatsApp.';
      setErrorMsg(msg);
      showToast({
        variant: 'error',
        title: 'Gagal Menyimpan',
        message: msg,
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleProcessQueue() {
    setErrorMsg('');
    setProcessingQueue(true);
    try {
      const token = await getToken();
      const res = await supabaseServerApi.processWhatsAppQueue(token, {
        limit: batchSize,
      });
      showToast({
        variant: res.failedCount > 0 ? 'info' : 'success',
        title: 'Antrean Diproses',
        message: `${res.sentCount} diterima Meta (sent), ${res.failedCount} gagal, ${res.remainingQueued} masih di antrean.`,
      });
      await loadData(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memproses antrean WhatsApp.';
      setErrorMsg(msg);
      showToast({
        variant: 'error',
        title: 'Antrean Belum Dapat Dikirim',
        message: msg,
      });
    } finally {
      setProcessingQueue(false);
    }
  }

  async function handleRetry(logId: number) {
    setErrorMsg('');
    setRetryingId(logId);
    try {
      const token = await getToken();
      const res = await supabaseServerApi.retryWhatsAppLog(token, logId);
      showToast({
        variant: res.dispatched ? 'success' : 'info',
        title: res.dispatched ? 'Kirim Ulang Diproses' : 'Masuk Antrean Ulang',
        message:
          res.message ||
          (res.metaMessageId
            ? `Pesan dikirim ke Meta (${res.metaMessageId}).`
            : 'Pesan siap di antrean.'),
      });
      await loadData(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim ulang pesan.'
      );
    } finally {
      setRetryingId(null);
    }
  }

  async function copyWebhookUrl() {
    if (!status) return;
    const fullUrl = status.webhookCallbackUrl.startsWith('http')
      ? status.webhookCallbackUrl
      : `${window.location.origin}${status.webhookCallbackUrl}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast({
        variant: 'success',
        title: 'URL Webhook Disalin',
        message: fullUrl,
      });
    } catch {
      showToast({
        variant: 'info',
        title: 'Salin Manual',
        message: fullUrl,
      });
    }
  }

  function renderDeliveryLabel(log: LogPengirimanRow) {
    const ds: WhatsAppDeliveryStatus =
      log.delivery_status ??
      (log.status_kirim === 'gagal'
        ? 'failed'
        : log.status_kirim === 'antrean'
          ? 'queued'
          : 'legacy');
    if (ds === 'read') {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-[#123D32] dark:text-[#9ED8BE]">
          <CheckCheck className="h-3.5 w-3.5" />
          <span>Dibaca</span>
        </span>
      );
    }
    if (ds === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-[#123D32] dark:text-[#C6A66B]">
          <CheckCheck className="h-3.5 w-3.5" />
          <span>Delivered</span>
        </span>
      );
    }
    if (ds === 'sent') {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-[#194B3C] dark:text-[#C6A66B]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Sent</span>
        </span>
      );
    }
    if (ds === 'queued') {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-[#9A742E] dark:text-[#E5C98B]">
          <Clock className="h-3.5 w-3.5" />
          <span>Antrean</span>
        </span>
      );
    }
    if (ds === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-[#762F3B] dark:text-[#E89AA6]">
          <XCircle className="h-3.5 w-3.5" />
          <span>Gagal</span>
        </span>
      );
    }
    return (
      <span className="font-semibold text-[#5A5C52] dark:text-[#C9C2B0]">
        Riwayat Lama
      </span>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* Header Status Koneksi WhatsApp Cloud API */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#F8F5ED] shadow-xs">
                <MessageSquareText
                  className="h-5 w-5 text-[#C6A66B]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#762F3B] dark:text-[#E89AA6]">
                  Integrasi Resmi Meta
                </p>
                <h2 className="text-base font-bold text-[#252822] dark:text-[#F8F5ED]">
                  WhatsApp Business Platform Cloud API
                </h2>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Pantau kesiapan kredensial server, keamanan webhook Meta, antrean pesan massal, dan konfigurasi template Utility.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loading || checkingLive}
                onClick={() => void loadData(false)}
                className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#123D32] dark:text-[#C6A66B] ${
                    loading ? 'animate-spin' : ''
                  }`}
                />
                <span>Muat Ulang Status</span>
              </button>

              <button
                type="button"
                disabled={
                  loading || checkingLive || !status?.readyToSend
                }
                onClick={() => void loadData(true)}
                className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
              >
                <PhoneCall
                  className={`h-3.5 w-3.5 ${checkingLive ? 'animate-pulse' : ''}`}
                />
                <span>
                  {checkingLive
                    ? 'Memeriksa ke Meta...'
                    : 'Uji Koneksi Nomor Meta'}
                </span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FDF5F6] px-4 py-3 text-xs font-medium text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status?.migrationRequired && (
            <div className="rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] p-4 text-xs space-y-1.5 dark:bg-[#2A1418]">
              <p className="flex items-center gap-1.5 font-bold text-[#762F3B] dark:text-[#E89AA6]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Migrasi Database WhatsApp Cloud API Belum Dijalankan</span>
              </p>
              <p className="text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
                Jalankan file{' '}
                <code className="font-mono font-semibold">
                  supabase/migrations/202612150003_whatsapp_cloud_api_queue_and_webhook.sql
                </code>{' '}
                di SQL Editor Supabase agar kolom antrean,{' '}
                <code className="font-mono">meta_message_id</code>, idempotency,
                dan tabel <code className="font-mono">pengaturan_whatsapp</code>{' '}
                aktif tanpa menghapus data lama.
              </p>
            </div>
          )}

          {status && (
            <>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <div className="luxury-surface-soft rounded-xl p-4">
                  <p className="flex items-center gap-1.5 font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <KeyRound className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Kredensial Cloud API</span>
                  </p>
                  {status.readyToSend ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Token &amp; Phone ID Siap</span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#9A742E] dark:text-[#E5C98B]">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Menunggu Secret Meta</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                    Phone ID: {status.maskedPhoneNumberId || 'Belum diatur'} ·{' '}
                    {status.apiVersion}
                  </p>
                </div>

                <div className="luxury-surface-soft rounded-xl p-4">
                  <p className="flex items-center gap-1.5 font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <Webhook className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Keamanan Webhook Meta</span>
                  </p>
                  {status.webhookVerifyReady &&
                  status.webhookSignatureProtected ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>Verify Token &amp; HMAC Aktif</span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 font-bold text-[#9A742E] dark:text-[#E5C98B]">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Secret Webhook Belum Lengkap</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                    Verify Token:{' '}
                    {status.hasVerifyToken ? 'Terpasang' : 'Belum'} · App
                    Secret: {status.hasAppSecret ? 'Terpasang' : 'Belum'}
                  </p>
                </div>

                <div className="luxury-surface-soft rounded-xl p-4">
                  <p className="flex items-center gap-1.5 font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <Clock className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Status Antrean &amp; Terkirim</span>
                  </p>
                  <p className="mt-2 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#FFFDF8]">
                    {status.stats.queued} Antrean ·{' '}
                    {status.stats.sent +
                      status.stats.delivered +
                      status.stats.read}{' '}
                    Cloud API
                  </p>
                  <p className="mt-1 text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                    Delivered: {status.stats.delivered} · Dibaca:{' '}
                    {status.stats.read}
                  </p>
                </div>

                <div className="luxury-surface-soft rounded-xl p-4">
                  <p className="flex items-center gap-1.5 font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <XCircle className="h-3.5 w-3.5 text-[#762F3B]" />
                    <span>Pesan Gagal</span>
                  </p>
                  <p className="mt-2 text-sm font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                    {status.stats.failed} Pesan Gagal
                  </p>
                  <p className="mt-1 text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                    Riwayat lama pra-Cloud API: {status.stats.legacy}
                  </p>
                </div>
              </div>

              {status.liveHealth && (
                <div
                  className={`rounded-xl border p-4 text-xs ${
                    status.liveHealth.ok
                      ? 'border-[#123D32]/30 bg-[#F2ECE0]/70 text-[#123D32] dark:bg-[#0B261F] dark:text-[#9ED8BE]'
                      : 'border-[#762F3B]/40 bg-[#FDF5F6] text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]'
                  }`}
                >
                  {status.liveHealth.ok ? (
                    <p className="font-semibold">
                      Koneksi Meta Graph API Berhasil — Nomor:{' '}
                      <strong className="tabular-nums">
                        {status.liveHealth.displayPhoneNumber || '-'}
                      </strong>{' '}
                      · Nama Terverifikasi:{' '}
                      <strong>
                        {status.liveHealth.verifiedName || '-'}
                      </strong>{' '}
                      · Kualitas:{' '}
                      <strong>
                        {status.liveHealth.qualityRating || 'NORMAL'}
                      </strong>
                    </p>
                  ) : (
                    <p className="font-semibold">
                      Pemeriksaan Nomor Meta Gagal: {status.liveHealth.error}
                    </p>
                  )}
                </div>
              )}

              {/* Callback URL & Reassurance Nomor Admin */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="luxury-surface-soft rounded-xl p-4 space-y-2.5 text-xs">
                  <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
                    Endpoint Webhook Meta (Callback URL)
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded-lg border border-[#E5DCCB] bg-[#FFFDF8] px-3 py-2 font-mono text-[11px] text-[#252822] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#E5DCCB]">
                      {status.webhookCallbackUrl.startsWith('http')
                        ? status.webhookCallbackUrl
                        : `${typeof window !== 'undefined' ? window.location.origin : ''}${status.webhookCallbackUrl}`}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyWebhookUrl()}
                      className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 font-semibold"
                    >
                      <Copy className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>Salin</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
                    Langganan field wajib di Meta App Dashboard → WhatsApp →
                    Configuration: <strong className="font-mono">messages</strong>
                    . Event status{' '}
                    <code className="font-mono">sent</code>,{' '}
                    <code className="font-mono">delivered</code>,{' '}
                    <code className="font-mono">read</code>, dan{' '}
                    <code className="font-mono">failed</code> diverifikasi dengan{' '}
                    <code className="font-mono">X-Hub-Signature-256</code>.
                  </p>
                </div>

                <div className="luxury-surface-soft rounded-xl p-4 space-y-2 text-xs">
                  <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
                    Perlindungan Nomor WhatsApp Admin Aktif
                  </p>
                  <p className="text-[11px] text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
                    Nomor WhatsApp Admin yang saat ini digunakan pada HP pondok{' '}
                    <strong className="text-[#252822] dark:text-[#FFFDF8]">
                      tidak perlu dihapus atau dimigrasikan
                    </strong>{' '}
                    sebelum ada konfirmasi resmi dari pihak pondok. Untuk
                    aktivasi Cloud API, disarankan memakai nomor khusus layanan
                    informasi pondok atau{' '}
                    <strong className="text-[#252822] dark:text-[#FFFDF8]">
                      WhatsApp Coexistence
                    </strong>{' '}
                    bila memenuhi syarat Meta.
                  </p>
                  {status.missingSecrets.length > 0 && (
                    <p className="text-[11px] text-[#8C6D32] font-semibold dark:text-[#E5C98B]">
                      Secret server belum diisi:{' '}
                      <span className="font-mono">
                        {status.missingSecrets.join(', ')}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Form Pengaturan Template Utility & Kepatuhan */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] px-4 sm:px-6 py-4 dark:border-[#C6A66B]/20">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
            Template Kategori Utility
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
            Konfigurasi Template &amp; Antrean Pengiriman
          </h3>
          <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
            Pengingat tagihan di luar jendela 24 jam wajib menggunakan template kategori{' '}
            <strong>Utility</strong> yang telah disetujui di Meta WhatsApp Manager.
          </p>
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="p-4 sm:p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="wa-tpl-name"
                className="block font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
              >
                Nama Template Meta
              </label>
              <input
                id="wa-tpl-name"
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="pengingat_tagihan_santri"
                className="luxury-input px-3 py-2 font-mono text-xs"
                required
              />
            </div>

            <div>
              <label
                htmlFor="wa-tpl-lang"
                className="block font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
              >
                Kode Bahasa Template
              </label>
              <input
                id="wa-tpl-lang"
                type="text"
                value={templateLanguage}
                onChange={(e) => setTemplateLanguage(e.target.value)}
                placeholder="id"
                className="luxury-input px-3 py-2 font-mono text-xs"
                required
              />
            </div>

            <div>
              <label
                htmlFor="wa-batch-size"
                className="block font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
              >
                Ukuran Batch Antrean (1–25)
              </label>
              <input
                id="wa-batch-size"
                type="number"
                min={1}
                max={25}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="luxury-input px-3 py-2 tabular-nums text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="wa-optin-note"
              className="block font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
            >
              Pernyataan Kepatuhan &amp; Persetujuan Penerima (Opt-In)
            </label>
            <textarea
              id="wa-optin-note"
              rows={2}
              value={catatanKepatuhan}
              onChange={(e) => setCatatanKepatuhan(e.target.value)}
              className="luxury-input px-3 py-2 text-xs"
              required
            />
          </div>

          <div className="luxury-surface-soft rounded-xl p-4 space-y-1.5">
            <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
              Pemetaan 5 Variabel Template Body di Meta WhatsApp Manager
            </p>
            <p className="text-[11px] text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
              <code className="font-mono font-semibold">{'{{1}}'}</code> Nama
              Wali Santri ·{' '}
              <code className="font-mono font-semibold">{'{{2}}'}</code> Nama
              Santri &amp; Kelas ·{' '}
              <code className="font-mono font-semibold">{'{{3}}'}</code> Jenis
              Tagihan ·{' '}
              <code className="font-mono font-semibold">{'{{4}}'}</code> Nominal
              Tunggakan ·{' '}
              <code className="font-mono font-semibold">{'{{5}}'}</code> Tanggal
              Jatuh Tempo
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {savingSettings
                  ? 'Menyimpan...'
                  : 'Simpan Konfigurasi Template'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Monitor Antrean & Riwayat Pengiriman Terbaru */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 dark:border-[#C6A66B]/20">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
              Antrean &amp; Log Webhook
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
              Riwayat Pengiriman WhatsApp Cloud API Terbaru
            </h3>
          </div>

          {status && status.stats.queued > 0 && (
            <button
              type="button"
              disabled={processingQueue || !status.readyToSend}
              onClick={() => void handleProcessQueue()}
              className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {processingQueue
                  ? 'Memproses...'
                  : `Proses Antrean (${status.stats.queued})`}
              </span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                <th className="px-5 py-3">Waktu &amp; ID Meta</th>
                <th className="px-4 py-3">Santri &amp; Tagihan</th>
                <th className="px-4 py-3">Nomor Tujuan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-6 text-center text-[#5A5C52] dark:text-[#C9C2B0]"
                  >
                    Belum ada riwayat pengiriman WhatsApp Cloud API.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const ts =
                    log.read_at ||
                    log.delivered_at ||
                    log.sent_at ||
                    log.failed_at;
                  const timeStr = ts ? formatWaktuIndonesia(ts) : '';
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-[#F2ECE0]/45 dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3 tabular-nums text-[#5A5C52] dark:text-[#C9C2B0]">
                        <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                          {formatTanggalIndonesia(log.dikirim_pada)}
                          {timeStr ? ` · ${timeStr}` : ''}
                        </p>
                        {log.meta_message_id && (
                          <p className="max-w-[170px] truncate font-mono text-[10px]">
                            {log.meta_message_id}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {log.nama_santri}{' '}
                          <span className="font-normal text-[#5A5C52] dark:text-[#C9C2B0]">
                            ({log.kelas || log.nomor_induk})
                          </span>
                        </p>
                        <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                          {log.jenis_tagihan}
                        </p>
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-[#252822] dark:text-[#FFFDF8]">
                        {log.no_wa_tujuan}
                      </td>
                      <td className="px-4 py-3">
                        <div>{renderDeliveryLabel(log)}</div>
                        {log.catatan_error && (
                          <p className="mt-0.5 max-w-xs text-[#762F3B] dark:text-[#E89AA6]">
                            {log.catatan_error}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {(log.delivery_status === 'failed' ||
                          log.status_kirim === 'gagal') && (
                          <button
                            type="button"
                            disabled={retryingId === log.id}
                            onClick={() => void handleRetry(log.id)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-[#C6A66B] ${
                                retryingId === log.id ? 'animate-spin' : ''
                              }`}
                            />
                            <span>Kirim Ulang</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
