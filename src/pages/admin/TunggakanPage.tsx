import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  JenisTagihan,
  LogPengirimanRow,
  SantriRow,
  TunggakanRow,
  WhatsAppDeliveryStatus,
  WhatsAppIntegrationStatus,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  formatRupiah,
  formatTanggalIndonesia,
  formatWaktuIndonesia,
  isPastDueDate,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';

type FilterStatus = 'semua' | 'belum-lunas' | 'lewat-batas' | 'lunas';
type LogFilterStatus =
  | 'all'
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

const JENIS_TAGIHAN_LIST: JenisTagihan[] = [
  'Pembayaran 4 Bulanan',
  'Daftar Ulang Tahunan',
  'Kegiatan Panggung',
  'Ujian',
  'Lainnya',
];

const PAGE_SIZE = 6;

export function TunggakanPage() {
  const {
    listTunggakan,
    listSantri,
    listTunggakanLogs,
    createTunggakan,
    openSantriDetail,
    navigateWithIntent,
  } = useSipondokData();
  const { showToast } = useToast();
  const shouldReduceMotion = useReducedMotion();

  const [daftarTunggakan, setDaftarTunggakan] = useState<TunggakanRow[]>([]);
  const [daftarSantri, setDaftarSantri] = useState<SantriRow[]>([]);
  const [daftarLogs, setDaftarLogs] = useState<LogPengirimanRow[]>([]);
  const [selectedTunggakan, setSelectedTunggakan] =
    useState<TunggakanRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('semua');
  const [logFilter, setLogFilter] = useState<LogFilterStatus>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sending, setSending] = useState(false);
  const [processingQueue, setProcessingQueue] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState<number | null>(null);
  const [actionError, setActionError] = useState('');

  // Status integrasi & antrean WhatsApp Cloud API
  const [waStatus, setWaStatus] = useState<WhatsAppIntegrationStatus | null>(
    null
  );
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendTargetIds, setSendTargetIds] = useState<number[]>([]);
  const [sendTipePesan, setSendTipePesan] = useState<
    'informasi_bulanan' | 'pengingat_otomatis'
  >('informasi_bulanan');
  const [optInConfirmed, setOptInConfirmed] = useState(false);
  const [queueProgressNote, setQueueProgressNote] = useState('');

  // Form tambah tagihan baru
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [santriId, setSantriId] = useState('');
  const [jenisTagihan, setJenisTagihan] = useState<JenisTagihan>(
    JENIS_TAGIHAN_LIST[0]
  );
  const [keterangan, setKeterangan] = useState('');
  const [nominalInput, setNominalInput] = useState('');
  const [batasPembayaran, setBatasPembayaran] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [creating, setCreating] = useState(false);

  async function getAdminToken(): Promise<string | null> {
    if (!supabase) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const token = await getAdminToken();
      const [tRows, sRows, lRows, waStat, waLogs] = await Promise.all([
        listTunggakan(),
        listSantri('', ''),
        listTunggakanLogs(),
        token
          ? supabaseServerApi.getWhatsAppStatus(token).catch(() => null)
          : Promise.resolve(null),
        token
          ? supabaseServerApi
              .getWhatsAppLogs(token, { limit: 100 })
              .catch(() => null)
          : Promise.resolve(null),
      ]);
      setDaftarTunggakan(tRows);
      setDaftarSantri(sRows);
      setDaftarLogs(waLogs?.logs ?? lRows);
      if (waStat) {
        setWaStatus(waStat);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data tunggakan.'
      );
    } finally {
      setLoading(false);
    }
  }, [listTunggakan, listSantri, listTunggakanLogs]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Dengarkan perubahan status pengiriman secara real-time saat webhook Meta memperbarui database
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client
      .channel('sipondok-wa-delivery-logs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'log_pengiriman_tunggakan' },
        () => {
          void loadAll();
        }
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [loadAll]);

  const kelasOptions = extractSortedKelasOptions([
    ...daftarSantri,
    ...daftarTunggakan,
  ]);
  const term = query.trim().toLowerCase();
  const normalizedKelasFilter = kelasFilter.trim().toLowerCase();
  const filtered = daftarTunggakan.filter((t) => {
    const matchKelas =
      !normalizedKelasFilter ||
      String(t.kelas ?? '').trim().toLowerCase() === normalizedKelasFilter;
    const matchQuery =
      !term ||
      t.nama_santri.toLowerCase().includes(term) ||
      t.nomor_induk.toLowerCase().includes(term) ||
      String(t.kelas ?? '').toLowerCase().includes(term) ||
      (t.nama_wali ?? '').toLowerCase().includes(term) ||
      t.jenis_tagihan.toLowerCase().includes(term);

    const sisa = Number(t.sisa_nominal);
    const overdue = isPastDueDate(t);
    const matchFilter =
      filter === 'belum-lunas'
        ? t.status_lunas !== 'lunas' && sisa > 0
        : filter === 'lewat-batas'
          ? overdue
          : filter === 'lunas'
            ? t.status_lunas === 'lunas' || sisa <= 0
            : true;

    return matchKelas && matchQuery && matchFilter;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const unpaidIds = filtered
    .filter((t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0)
    .map((t) => t.id);

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAllUnpaid() {
    if (selectedIds.length === unpaidIds.length && unpaidIds.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(unpaidIds);
    }
  }

  function openWhatsAppSendModal(
    targetIds: number[],
    tipe: 'informasi_bulanan' | 'pengingat_otomatis'
  ) {
    setActionError('');
    if (targetIds.length === 0) {
      setActionError(
        'Pilih minimal satu santri bertunggakan untuk dikirim pengingat WhatsApp.'
      );
      return;
    }
    setSendTargetIds(targetIds);
    setSendTipePesan(tipe);
    setQueueProgressNote('');
    setSendModalOpen(true);
  }

  function handleSendSelected() {
    openWhatsAppSendModal(selectedIds, 'informasi_bulanan');
  }

  function handleAutoReminder() {
    setActionError('');
    const overdueIds = daftarTunggakan
      .filter((t) => isPastDueDate(t))
      .map((t) => t.id);

    if (overdueIds.length === 0) {
      showToast({
        variant: 'info',
        title: 'Tidak Ada Tagihan Jatuh Tempo',
        message: 'Belum ada tagihan yang melewati batas pembayaran hari ini.',
      });
      return;
    }

    openWhatsAppSendModal(overdueIds, 'pengingat_otomatis');
  }

  async function handleConfirmQueueAndSend() {
    setActionError('');
    if (!optInConfirmed) {
      setActionError(
        'Centang pernyataan persetujuan penerima (opt-in Wali Santri) terlebih dahulu.'
      );
      return;
    }

    const token = await getAdminToken();
    if (!token) {
      setActionError(
        'Sesi Admin tidak valid. Silakan login ulang terlebih dahulu.'
      );
      return;
    }

    setSending(true);
    setQueueProgressNote('Memasukkan daftar penerima ke antrean database...');
    try {
      const enqueueRes = await supabaseServerApi.enqueueWhatsAppReminders(
        token,
        {
          tunggakan_ids: sendTargetIds,
          tipe_pesan: sendTipePesan,
          opt_in_confirmed: true,
        }
      );

      if (!enqueueRes.readyToSend) {
        setSendModalOpen(false);
        setSelectedIds([]);
        showToast({
          variant: 'info',
          title: `Masuk Antrean (${enqueueRes.queuedCount} pesan)`,
          message:
            enqueueRes.queuedCount > 0
              ? `${enqueueRes.queuedCount} pesan masuk antrean. Lengkapi secret Meta Cloud API di Pengaturan WhatsApp agar pesan dapat dikirim.`
              : `0 pesan baru masuk antrean (${enqueueRes.invalidContactCount} nomor invalid, ${enqueueRes.skippedDuplicateCount} duplikat hari ini).`,
        });
        await loadAll();
        return;
      }

      let totalSent = 0;
      let totalFailed = 0;
      let remaining = enqueueRes.queuedCount;
      let safetyIterations = 0;

      while (remaining > 0 && safetyIterations < 30) {
        safetyIterations += 1;
        setQueueProgressNote(
          `Mengirim via Meta WhatsApp Cloud API... (${totalSent + totalFailed} selesai, ${remaining} tersisa di antrean)`
        );
        const batchRes = await supabaseServerApi.processWhatsAppQueue(token, {
          batch_id: enqueueRes.batchId,
          limit: waStatus?.settings.batch_size ?? 10,
        });
        totalSent += batchRes.sentCount;
        totalFailed += batchRes.failedCount;
        remaining = batchRes.remainingQueued;
        if (batchRes.processedCount === 0) break;
      }

      setSendModalOpen(false);
      setSelectedIds([]);
      const summaryParts = [
        `${totalSent} diterima Meta (sent)`,
        totalFailed + enqueueRes.invalidContactCount > 0
          ? `${totalFailed + enqueueRes.invalidContactCount} gagal`
          : null,
        enqueueRes.skippedDuplicateCount > 0
          ? `${enqueueRes.skippedDuplicateCount} dilewati (duplikat hari ini)`
          : null,
      ]
        .filter(Boolean)
        .join(', ');

      showToast({
        variant: totalFailed > 0 ? 'info' : 'success',
        title: 'Pengiriman WhatsApp Cloud API Diproses',
        message:
          summaryParts ||
          'Antrean diproses. Pantau status delivered/read melalui Webhook Meta.',
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses antrean WhatsApp Cloud API.'
      );
    } finally {
      setSending(false);
      setQueueProgressNote('');
    }
  }

  async function handleProcessPendingQueue() {
    setActionError('');
    const token = await getAdminToken();
    if (!token) return;
    setProcessingQueue(true);
    try {
      let totalSent = 0;
      let totalFailed = 0;
      let remaining = waStatus?.stats.queued ?? 1;
      let guard = 0;
      while (remaining > 0 && guard < 25) {
        guard += 1;
        const res = await supabaseServerApi.processWhatsAppQueue(token, {
          limit: waStatus?.settings.batch_size ?? 10,
        });
        totalSent += res.sentCount;
        totalFailed += res.failedCount;
        remaining = res.remainingQueued;
        if (res.processedCount === 0) break;
      }
      showToast({
        variant: totalFailed > 0 ? 'info' : 'success',
        title: 'Antrean WhatsApp Diproses',
        message: `${totalSent} terkirim ke Meta, ${totalFailed} gagal, ${remaining} tersisa.`,
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memproses antrean WhatsApp.'
      );
    } finally {
      setProcessingQueue(false);
    }
  }

  async function handleRetryLog(logId: number) {
    setActionError('');
    const token = await getAdminToken();
    if (!token) return;
    setRetryingLogId(logId);
    try {
      const res = await supabaseServerApi.retryWhatsAppLog(token, logId);
      showToast({
        variant: res.dispatched ? 'success' : 'info',
        title: res.dispatched ? 'Kirim Ulang Diproses' : 'Masuk Antrean Ulang',
        message:
          res.message ||
          (res.metaMessageId
            ? `Pesan dikirim ulang ke Meta (${res.metaMessageId}).`
            : 'Permintaan kirim ulang tercatat.'),
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal mengirim ulang pesan.'
      );
    } finally {
      setRetryingLogId(null);
    }
  }

  async function handleCreateTunggakan(e: FormEvent) {
    e.preventDefault();
    setActionError('');

    const parsedSantriId = Number(santriId);
    const parsedNominal = Number(nominalInput.replace(/\D/g, ''));

    if (!parsedSantriId || !keterangan.trim() || parsedNominal <= 0) {
      setActionError(
        'Lengkapi santri, keterangan tagihan, nominal (> Rp0), dan batas pembayaran.'
      );
      return;
    }

    setCreating(true);
    try {
      await createTunggakan({
        santri_id: parsedSantriId,
        jenis_tagihan: jenisTagihan,
        keterangan: keterangan.trim(),
        nominal_tagihan: parsedNominal,
        batas_pembayaran: batasPembayaran,
      });
      setKeterangan('');
      setNominalInput('');
      setShowCreateForm(false);
      showToast({
        variant: 'success',
        title: 'Tagihan Tunggakan Disimpan',
        message: `Tagihan ${jenisTagihan} sebesar ${formatRupiah(parsedNominal)} ditambahkan.`,
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan tagihan baru.'
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#762F3B]/45 bg-[#FFFDF8] px-4 py-3 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Daftar Tunggakan & Aksi Pengiriman */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-4 dark:border-[#C6A66B]/20">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Penagihan &amp; Pemberitahuan
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Daftar Tunggakan &amp; Penyampaian Informasi
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Kelola tagihan santri, kirim informasi massal ke wali santri, dan pantau status kontak WhatsApp.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => navigateWithIntent('pengaturan-whatsapp')}
                className="luxury-btn-outline inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <Settings2 className="h-3.5 w-3.5 text-[#C6A66B] shrink-0" />
                <span>
                  {waStatus?.readyToSend
                    ? 'Cloud API Siap'
                    : 'Pengaturan WhatsApp'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="luxury-btn-outline inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5 text-[#C6A66B] shrink-0" />
                <span>
                  {showCreateForm ? 'Tutup Form Tagihan' : 'Tambah Tagihan'}
                </span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={handleAutoReminder}
                className="luxury-btn-burgundy inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span>Pengingat Jatuh Tempo</span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={handleSendSelected}
                className="luxury-btn-emerald inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {sending
                    ? 'Memproses...'
                    : `Kirim WhatsApp (${selectedIds.length})`}
                </span>
              </button>
            </div>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateTunggakan}
              className="luxury-surface-soft rounded-xl p-4 space-y-3"
            >
              <p className="text-xs font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Tambah Tagihan Tunggakan Baru
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="sm:col-span-2 lg:col-span-2">
                  <SantriClassSelector
                    idPrefix="tg"
                    santriList={daftarSantri}
                    value={santriId}
                    onChange={setSantriId}
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="tg-jenis"
                    className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
                  >
                    Jenis Tagihan
                  </label>
                  <select
                    id="tg-jenis"
                    value={jenisTagihan}
                    onChange={(e) =>
                      setJenisTagihan(e.target.value as JenisTagihan)
                    }
                    className="luxury-input px-3 py-2 text-xs"
                  >
                    {JENIS_TAGIHAN_LIST.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tg-nominal"
                    className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
                  >
                    Nominal (Rp)
                  </label>
                  <input
                    id="tg-nominal"
                    type="text"
                    inputMode="numeric"
                    value={nominalInput}
                    onChange={(e) => setNominalInput(e.target.value)}
                    placeholder="800000"
                    className="luxury-input px-3 py-2 text-xs tabular-nums font-bold"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tg-batas"
                    className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
                  >
                    Batas Pembayaran
                  </label>
                  <input
                    id="tg-batas"
                    type="date"
                    value={batasPembayaran}
                    onChange={(e) => setBatasPembayaran(e.target.value)}
                    className="luxury-input px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="tg-ket"
                    className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
                  >
                    Keterangan Tagihan
                  </label>
                  <input
                    id="tg-ket"
                    type="text"
                    value={keterangan}
                    onChange={(e) => setKeterangan(e.target.value)}
                    placeholder="Contoh: Syahriah 4 Bulanan Periode Genap 2026"
                    className="luxury-input px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating || !santriId}
                  className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                >
                  {creating ? 'Menyimpan...' : 'Simpan Tagihan'}
                </button>
              </div>
            </form>
          )}

          {/* Pencarian & Segmented Filter */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
              <select
                aria-label="Filter kelas santri"
                value={kelasFilter}
                onChange={(e) => {
                  setKelasFilter(e.target.value);
                  setPage(1);
                }}
                className="luxury-input w-full sm:w-44 py-2 px-3 text-xs font-semibold shrink-0"
              >
                <option value="">Semua Kelas</option>
                {kelasOptions.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
                  aria-hidden="true"
                />
                <label htmlFor="cari-tunggakan" className="sr-only">
                  Cari tunggakan santri
                </label>
                <input
                  id="cari-tunggakan"
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    kelasFilter
                      ? `Cari santri di ${kelasFilter}...`
                      : 'Pilih kelas dahulu atau cari NIS, nama santri...'
                  }
                  className="luxury-input py-2 pl-9 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
                {(
                  [
                    { id: 'semua', label: 'Semua' },
                    { id: 'belum-lunas', label: 'Belum Lunas' },
                    { id: 'lewat-batas', label: 'Lewat Batas' },
                    { id: 'lunas', label: 'Lunas' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFilter(tab.id);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                      filter === tab.id
                        ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                        : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {unpaidIds.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllUnpaid}
                  className="self-start sm:self-center text-xs font-bold text-[#123D32] hover:underline dark:text-[#C6A66B] whitespace-nowrap"
                >
                  {selectedIds.length === unpaidIds.length
                    ? 'Batalkan pilihan'
                    : `Pilih semua (${unpaidIds.length})`}
                </button>
              )}
            </div>
          </div>

          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2.5 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="luxury-skeleton h-28 rounded-xl" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="Tidak ada tagihan pada kategori ini"
              description="Ubah kata kunci pencarian atau pilih kategori filter lainnya."
            />
          ) : (
            paginated.map((t) => {
              const sisa = Number(t.sisa_nominal);
              const overdue = isPastDueDate(t);
              const checked = selectedIds.includes(t.id);

              return (
                <div key={t.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    {t.status_lunas !== 'lunas' && sisa > 0 && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(t.id)}
                        aria-label={`Pilih tunggakan ${t.nama_santri}`}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[#C6A66B] accent-[#123D32]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openSantriDetail(t.santri_id)}
                            className="text-left text-sm font-bold text-[#252822] hover:text-[#123D32] dark:text-[#FFFDF8] dark:hover:text-[#C6A66B]"
                          >
                            {t.nama_santri}
                          </button>
                          <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0] break-words">
                            <span className="tabular-nums">{t.nomor_induk}</span>
                            {' · '}
                            <span className="font-semibold text-[#123D32] dark:text-[#C6A66B]">
                              {t.kelas}
                            </span>
                            {' · '}
                            <span>{t.nama_wali ?? '-'}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              t.status_lunas === 'lunas' || sisa === 0
                                ? 'text-[#123D32] dark:text-[#C6A66B]'
                                : 'text-[#762F3B] dark:text-[#E89AA6]'
                            }`}
                          >
                            {t.status_lunas === 'lunas' || sisa === 0
                              ? 'Lunas'
                              : formatRupiah(sisa)}
                          </p>
                          <p className="text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                            dari {formatRupiah(Number(t.nominal_tagihan))}
                          </p>
                        </div>
                      </div>

                      <div className="luxury-surface-soft mt-2 rounded-xl px-3 py-2 text-xs">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                          {t.keterangan}
                        </p>
                        <p
                          className={`mt-1 tabular-nums ${
                            overdue
                              ? 'text-[#762F3B] font-bold dark:text-[#E89AA6]'
                              : 'text-[#5A5C52] dark:text-[#C9C2B0]'
                          }`}
                        >
                          Batas: {formatTanggalIndonesia(t.batas_pembayaran)}
                          {overdue && ' (Terlewat)'}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {t.status_pengiriman === 'terkirim' && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#123D32] dark:text-[#C6A66B]">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Terkirim</span>
                            </span>
                          )}
                          {t.status_pengiriman === 'antrean' && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#9A742E] dark:text-[#E5C98B]">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>Dalam Antrean</span>
                            </span>
                          )}
                          {t.status_pengiriman === 'belum_dikirim' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A5C52] dark:text-[#C9C2B0]">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>Belum Dikirim</span>
                            </span>
                          )}
                          {t.status_pengiriman === 'gagal_kontak' && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>Gagal Kontak</span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {t.status_lunas !== 'lunas' && sisa > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppSendModal(
                                  [t.id],
                                  overdue
                                    ? 'pengingat_otomatis'
                                    : 'informasi_bulanan'
                                )
                              }
                              className="luxury-btn-emerald inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold"
                            >
                              <Send className="h-3 w-3" />
                              <span>Kirim WA</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedTunggakan(t)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                <th className="w-10 px-5 py-3.5">
                  <span className="sr-only">Pilih</span>
                </th>
                <th className="px-4 py-3.5">Santri &amp; Wali</th>
                <th className="px-4 py-3.5">Tagihan &amp; Batas Bayar</th>
                <th className="px-4 py-3.5 text-right">Sisa Tunggakan</th>
                <th className="px-4 py-3.5">Status Pengiriman</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {loading ? (
                <TableRowsSkeleton rows={5} columns={6} />
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={BellRing}
                      title="Tidak ada tagihan pada kategori ini"
                      description="Ubah kata kunci pencarian atau pilih kategori filter lainnya."
                    />
                  </td>
                </tr>
              ) : (
                paginated.map((t) => {
                  const sisa = Number(t.sisa_nominal);
                  const overdue = isPastDueDate(t);
                  const checked = selectedIds.includes(t.id);

                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5">
                        {t.status_lunas !== 'lunas' && sisa > 0 && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(t.id)}
                            aria-label={`Pilih tunggakan ${t.nama_santri}`}
                            className="h-4 w-4 rounded border-[#C6A66B] accent-[#123D32]"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => openSantriDetail(t.santri_id)}
                          className="text-left font-bold text-[#252822] hover:text-[#123D32] hover:underline dark:text-[#FFFDF8] dark:hover:text-[#C6A66B]"
                        >
                          {t.nama_santri}
                        </button>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          <span className="tabular-nums">{t.nomor_induk}</span>
                          {' · '}
                          <span className="font-semibold text-[#123D32] dark:text-[#C6A66B]">
                            {t.kelas}
                          </span>
                          {' · '}
                          <span>{t.nama_wali ?? '-'}</span>
                          {' · '}
                          <span className="tabular-nums">
                            {t.no_wa_wali ?? '-'}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {t.keterangan}
                        </p>
                        <p
                          className={`text-xs tabular-nums ${
                            overdue
                              ? 'text-[#762F3B] font-bold dark:text-[#E89AA6]'
                              : 'text-[#5A5C52] dark:text-[#C9C2B0]'
                          }`}
                        >
                          Batas: {formatTanggalIndonesia(t.batas_pembayaran)}
                          {overdue && ' (Terlewat)'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p
                          className={`font-bold tabular-nums ${
                            t.status_lunas === 'lunas' || sisa === 0
                              ? 'text-[#123D32] dark:text-[#C6A66B]'
                              : 'text-[#762F3B] dark:text-[#E89AA6]'
                          }`}
                        >
                          {t.status_lunas === 'lunas' || sisa === 0
                            ? 'Lunas'
                            : formatRupiah(sisa)}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          dari {formatRupiah(Number(t.nominal_tagihan))}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        {t.status_pengiriman === 'terkirim' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#C6A66B]">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Terkirim
                              {t.terakhir_dikirim
                                ? ` (${formatTanggalIndonesia(t.terakhir_dikirim)})`
                                : ''}
                            </span>
                          </span>
                        )}
                        {t.status_pengiriman === 'antrean' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A742E] dark:text-[#E5C98B]">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Dalam Antrean</span>
                          </span>
                        )}
                        {t.status_pengiriman === 'belum_dikirim' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A5C52] dark:text-[#C9C2B0]">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Belum Dikirim</span>
                          </span>
                        )}
                        {t.status_pengiriman === 'gagal_kontak' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Gagal Kontak / Pengiriman</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {t.status_lunas !== 'lunas' && sisa > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppSendModal(
                                  [t.id],
                                  overdue
                                    ? 'pengingat_otomatis'
                                    : 'informasi_bulanan'
                                )
                              }
                              className="luxury-btn-emerald inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                            >
                              <Send className="h-3 w-3" />
                              <span>Kirim WA</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedTunggakan(t)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <DataPagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filtered.length}
          onPageChange={setPage}
        />

        <div className="border-t border-[#E5DCCB] bg-[#F2ECE0]/70 px-4 sm:px-5 py-3 flex items-start sm:items-center gap-2 text-xs text-[#5A5C52] dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/70 dark:text-[#C9C2B0]">
          <AlertTriangle className="mt-0.5 sm:mt-0 h-4 w-4 shrink-0 text-[#C6A66B]" />
          <span>
            Kontak wali yang tidak valid ditandai{' '}
            <strong className="font-bold text-[#252822] dark:text-[#FFFDF8]">
              Gagal Kontak
            </strong>{' '}
            agar staf dapat memperbaikinya di menu Data Santri.
          </span>
        </div>
      </section>

      {/* Ringkasan Log Pengiriman Terakhir */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] px-4 sm:px-6 py-4 space-y-3 dark:border-[#C6A66B]/20">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                WhatsApp Business Cloud API
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Riwayat Pengiriman, Status Webhook &amp; Pesan Gagal
              </h3>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Memantau antrean pengiriman, ID pesan Meta (wamid), pembaruan webhook (sent, delivered, read, failed), serta kirim ulang.
              </p>
            </div>

            {waStatus && waStatus.stats.queued > 0 && (
              <button
                type="button"
                disabled={processingQueue || !waStatus.readyToSend}
                onClick={() => void handleProcessPendingQueue()}
                className="luxury-btn-emerald inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50 self-start lg:self-auto"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${processingQueue ? 'animate-spin' : ''}`}
                />
                <span>
                  {processingQueue
                    ? 'Memproses Antrean...'
                    : `Proses Antrean (${waStatus.stats.queued})`}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'queued', label: 'Antrean' },
                { id: 'sent', label: 'Sent' },
                { id: 'delivered', label: 'Delivered' },
                { id: 'read', label: 'Dibaca' },
                { id: 'failed', label: 'Gagal' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLogFilter(item.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  logFilter === item.id
                    ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                    : 'bg-[#F2ECE0] text-[#5A5C52] hover:text-[#123D32] dark:bg-[#0B261F] dark:text-[#C9C2B0]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const visibleLogs = daftarLogs
            .filter((log) => {
              if (logFilter === 'all') return true;
              const ds: WhatsAppDeliveryStatus =
                log.delivery_status ??
                (log.status_kirim === 'gagal'
                  ? 'failed'
                  : log.status_kirim === 'antrean'
                    ? 'queued'
                    : 'legacy');
              return ds === logFilter;
            })
            .slice(0, 15);

          function renderLogStatusBadge(log: LogPengirimanRow) {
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
                  <span>Dibaca (Read)</span>
                </span>
              );
            }
            if (ds === 'delivered') {
              return (
                <span className="inline-flex items-center gap-1 font-bold text-[#123D32] dark:text-[#C6A66B]">
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Terkirim ke HP (Delivered)</span>
                </span>
              );
            }
            if (ds === 'sent') {
              return (
                <span className="inline-flex items-center gap-1 font-bold text-[#194B3C] dark:text-[#C6A66B]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Diterima Meta (Sent)</span>
                </span>
              );
            }
            if (ds === 'queued') {
              return (
                <span className="inline-flex items-center gap-1 font-bold text-[#9A742E] dark:text-[#E5C98B]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Dalam Antrean</span>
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
              <span className="inline-flex items-center gap-1 font-semibold text-[#5A5C52] dark:text-[#C9C2B0]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Terkirim (Riwayat Lama)</span>
              </span>
            );
          }

          return (
            <>
              {/* Mobile Log Cards (< md) */}
              <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                {visibleLogs.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    Belum ada riwayat pengiriman informasi WhatsApp pada filter ini.
                  </p>
                ) : (
                  visibleLogs.map((log) => (
                    <div key={log.id} className="p-4 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                            {log.nama_santri}{' '}
                            <span className="tabular-nums font-normal text-[#5A5C52] dark:text-[#C9C2B0]">
                              ({log.nomor_induk}
                              {log.kelas ? ` · ${log.kelas}` : ''})
                            </span>
                          </p>
                          <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                            {log.jenis_tagihan} ·{' '}
                            {log.tipe_pesan === 'pengingat_otomatis'
                              ? 'Pengingat Jatuh Tempo'
                              : 'Informasi Bulanan'}
                          </p>
                        </div>
                        <div className="shrink-0">{renderLogStatusBadge(log)}</div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#5A5C52] dark:text-[#C9C2B0]">
                        <span className="tabular-nums">{log.no_wa_tujuan}</span>
                        <span className="tabular-nums">
                          {formatTanggalIndonesia(log.dikirim_pada)}
                        </span>
                      </div>
                      {log.meta_message_id && (
                        <p className="text-[11px] font-mono text-[#5A5C52] truncate dark:text-[#C9C2B0]">
                          ID Meta: {log.meta_message_id}
                        </p>
                      )}
                      {log.catatan_error && (
                        <p className="text-[#762F3B] dark:text-[#E89AA6]">
                          {log.catatan_error}
                        </p>
                      )}
                      {(log.delivery_status === 'failed' ||
                        log.status_kirim === 'gagal') && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={retryingLogId === log.id}
                            onClick={() => void handleRetryLog(log.id)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${retryingLogId === log.id ? 'animate-spin' : ''}`}
                            />
                            <span>Kirim Ulang</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                      <th className="px-5 py-3.5">Waktu &amp; ID Pesan</th>
                      <th className="px-4 py-3.5">Santri &amp; Tagihan</th>
                      <th className="px-4 py-3.5">Tujuan WA &amp; Template</th>
                      <th className="px-4 py-3.5">Status Webhook</th>
                      <th className="px-5 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                    {visibleLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-6 text-center text-[#5A5C52] dark:text-[#C9C2B0]"
                        >
                          Belum ada riwayat pengiriman WhatsApp pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      visibleLogs.map((log) => {
                        const statusTime =
                          log.read_at ||
                          log.delivered_at ||
                          log.sent_at ||
                          log.failed_at;
                        const waktuLabel = statusTime
                          ? formatWaktuIndonesia(statusTime)
                          : '';
                        return (
                          <tr
                            key={log.id}
                            className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                          >
                            <td className="px-5 py-3.5 text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                              <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                                {formatTanggalIndonesia(log.dikirim_pada)}
                                {waktuLabel ? ` · ${waktuLabel}` : ''}
                              </p>
                              {log.meta_message_id && (
                                <p
                                  title={log.meta_message_id}
                                  className="mt-0.5 max-w-[180px] truncate font-mono text-[10px] text-[#5A5C52] dark:text-[#C9C2B0]"
                                >
                                  {log.meta_message_id}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                                {log.nama_santri}{' '}
                                <span className="tabular-nums font-normal text-[#5A5C52] dark:text-[#C9C2B0]">
                                  ({log.nomor_induk}
                                  {log.kelas ? ` · ${log.kelas}` : ''})
                                </span>
                              </p>
                              <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                                {log.jenis_tagihan}
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="tabular-nums font-semibold text-[#252822] dark:text-[#FFFDF8]">
                                {log.no_wa_tujuan}
                              </p>
                              <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                                {log.template_name ||
                                  (log.tipe_pesan === 'pengingat_otomatis'
                                    ? 'Pengingat Jatuh Tempo'
                                    : 'Informasi Bulanan')}
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <div>{renderLogStatusBadge(log)}</div>
                              {log.catatan_error && (
                                <p className="mt-0.5 max-w-xs text-[#762F3B] dark:text-[#E89AA6]">
                                  {log.catatan_error}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              {(log.delivery_status === 'failed' ||
                                log.status_kirim === 'gagal') && (
                                <button
                                  type="button"
                                  disabled={retryingLogId === log.id}
                                  onClick={() => void handleRetryLog(log.id)}
                                  className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`h-3 w-3 text-[#C6A66B] ${
                                      retryingLogId === log.id
                                        ? 'animate-spin'
                                        : ''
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
            </>
          );
        })()}
      </section>

      <ModalDrawer
        open={selectedTunggakan !== null}
        onClose={() => setSelectedTunggakan(null)}
        title="Detail Tagihan Tunggakan"
        subtitle={
          selectedTunggakan
            ? `${selectedTunggakan.nama_santri} (${selectedTunggakan.nomor_induk}) · ${selectedTunggakan.kelas}`
            : undefined
        }
        variant="modal"
      >
        {selectedTunggakan &&
          (() => {
            const total = Number(selectedTunggakan.nominal_tagihan);
            const sisa = Number(selectedTunggakan.sisa_nominal);
            const terbayar = Math.max(0, total - sisa);
            const pct =
              total > 0 ? Math.min(100, Math.round((terbayar / total) * 100)) : 0;
            const relatedLog = daftarLogs.find(
              (l) => l.tunggakan_id === selectedTunggakan.id
            );

            return (
              <div className="space-y-4 text-xs">
                <div className="luxury-surface-soft rounded-xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#123D32] dark:text-[#FFFDF8]">
                        {selectedTunggakan.jenis_tagihan}
                      </p>
                      <p className="mt-0.5 text-[#5A5C52] dark:text-[#C9C2B0]">
                        {selectedTunggakan.keterangan}
                      </p>
                    </div>
                    <span
                      className={`rounded-md px-2 py-1 font-bold whitespace-nowrap ${
                        sisa <= 0
                          ? 'border border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:bg-[#194B3C]/60 dark:text-[#C6A66B]'
                          : isPastDueDate(selectedTunggakan)
                            ? 'border border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:bg-[#762F3B]/25 dark:text-[#E89AA6]'
                            : 'border border-[#C6A66B]/45 bg-[#C6A66B]/18 text-[#8C6D32] dark:text-[#C6A66B]'
                      }`}
                    >
                      {sisa <= 0
                        ? 'Lunas'
                        : isPastDueDate(selectedTunggakan)
                          ? 'Lewat Batas'
                          : selectedTunggakan.status_lunas === 'sebagian'
                            ? 'Sebagian'
                            : 'Belum Lunas'}
                    </span>
                  </div>

                  <div className="pt-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[#5A5C52] mb-1.5 dark:text-[#C9C2B0]">
                      <span>Progres Pembayaran</span>
                      <span className="tabular-nums font-bold text-[#123D32] dark:text-[#C6A66B]">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5DCCB] dark:bg-[#0B261F]">
                      <motion.div
                        initial={shouldReduceMotion ? false : { width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{
                          duration: shouldReduceMotion ? 0 : 0.6,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="h-full rounded-full bg-gradient-to-r from-[#123D32] via-[#194B3C] to-[#C6A66B]"
                      />
                    </div>
                  </div>
                </div>

                <dl className="luxury-card grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Total Tagihan
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                      {formatRupiah(total)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Sisa Belum Lunas
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                      {formatRupiah(sisa)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Batas Pembayaran
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                      {formatTanggalIndonesia(
                        selectedTunggakan.batas_pembayaran
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Wali &amp; Nomor WA
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#252822] dark:text-[#FFFDF8]">
                      {selectedTunggakan.nama_wali ?? '-'} (
                      <span className="tabular-nums">
                        {selectedTunggakan.no_wa_wali ?? '-'}
                      </span>
                      )
                    </dd>
                  </div>
                </dl>

                {relatedLog && (
                  <div className="luxury-surface-soft rounded-xl p-3.5">
                    <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
                      Catatan Pengiriman WA Terakhir (
                      {formatTanggalIndonesia(relatedLog.dikirim_pada)})
                    </p>
                    <p className="mt-1 text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
                      {relatedLog.isi_pesan}
                    </p>
                    {relatedLog.catatan_error && (
                      <p className="mt-1 text-[#762F3B] font-bold dark:text-[#E89AA6]">
                        Catatan: {relatedLog.catatan_error}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTunggakan(null)}
                    className="luxury-btn-outline rounded-xl px-3.5 py-2 font-semibold"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedTunggakan.santri_id;
                      setSelectedTunggakan(null);
                      openSantriDetail(id);
                    }}
                    className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold"
                  >
                    <User className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Profil Santri</span>
                  </button>
                  {sisa > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const t = selectedTunggakan;
                        setSelectedTunggakan(null);
                        navigateWithIntent('pembayaran', {
                          santriId: t.santri_id,
                          tunggakanId: t.id,
                        });
                      }}
                      className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Catat Pembayaran Tagihan Ini</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
      </ModalDrawer>

      <ModalDrawer
        open={sendModalOpen}
        onClose={() => {
          if (!sending) setSendModalOpen(false);
        }}
        title="Kirim Pengingat WhatsApp Cloud API Resmi"
        subtitle="Pengiriman langsung dari server menggunakan Template Utility resmi Meta tanpa WhatsApp Web atau tautan wa.me."
        variant="modal"
      >
        {(() => {
          const targetBills = daftarTunggakan.filter((b) =>
            sendTargetIds.includes(b.id)
          );
          const validRecipients = targetBills.filter((b) =>
            isValidWhatsAppContact(b.no_wa_wali ?? '')
          );
          const invalidRecipients = targetBills.filter(
            (b) => !isValidWhatsAppContact(b.no_wa_wali ?? '')
          );
          const sample = validRecipients[0] ?? targetBills[0];
          const templateName =
            waStatus?.settings.template_name || 'pengingat_tagihan_santri';
          const templateLang = waStatus?.settings.template_language || 'id';

          return (
            <div className="space-y-4 text-xs">
              {waStatus && !waStatus.readyToSend && (
                <div className="rounded-xl border border-[#C6A66B]/60 bg-[#FFFDF8] p-3.5 space-y-2 dark:bg-[#192822]">
                  <p className="flex items-center gap-1.5 font-bold text-[#8C6D32] dark:text-[#E5C98B]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Kredensial Meta Cloud API Belum Terkonfigurasi</span>
                  </p>
                  <p className="text-[#5A5C52] leading-relaxed dark:text-[#C9C2B0]">
                    Pesan tetap dapat dimasukkan ke antrean database agar tercatat rapi, tetapi belum akan dikirim ke WhatsApp sebelum secret{' '}
                    <code className="font-mono font-semibold">
                      WHATSAPP_ACCESS_TOKEN
                    </code>{' '}
                    dan{' '}
                    <code className="font-mono font-semibold">
                      WHATSAPP_PHONE_NUMBER_ID
                    </code>{' '}
                    dipasang.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSendModalOpen(false);
                      navigateWithIntent('pengaturan-whatsapp');
                    }}
                    className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold"
                  >
                    <Settings2 className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Buka Pengaturan WhatsApp</span>
                  </button>
                </div>
              )}

              <div className="luxury-surface-soft rounded-xl p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Total Tagihan Dipilih
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#FFFDF8]">
                    {targetBills.length} tagihan
                  </p>
                </div>
                <div>
                  <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Nomor WhatsApp Valid
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#9ED8BE]">
                    {validRecipients.length} wali santri
                  </p>
                </div>
                <div>
                  <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Nomor Tidak Valid
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                    {invalidRecipients.length} kontak
                  </p>
                </div>
              </div>

              {sample && (
                <div className="luxury-card rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#123D32] dark:text-[#C6A66B]">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      <span>Pratinjau Template Utility Meta</span>
                    </span>
                    <span className="rounded-md bg-[#F2ECE0] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#123D32] dark:bg-[#0B261F] dark:text-[#C6A66B]">
                      {templateName} ({templateLang})
                    </span>
                  </div>
                  <p className="rounded-lg border border-[#E5DCCB] bg-[#FFFDF8] p-3 leading-relaxed text-[#252822] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#E5DCCB]">
                    [{sendTipePesan === 'pengingat_otomatis'
                      ? 'Pengingat Jatuh Tempo Pembayaran Pondok'
                      : 'Informasi Tagihan Administrasi Santri'}] Assalamu&apos;alaikum{' '}
                    <strong>{sample.nama_wali || 'Bapak/Ibu Wali Santri'}</strong>.
                    Disampaikan informasi tagihan ananda{' '}
                    <strong>
                      {sample.nama_santri} ({sample.kelas})
                    </strong>{' '}
                    untuk <strong>{sample.jenis_tagihan}</strong> dengan sisa
                    tunggakan sebesar{' '}
                    <strong className="tabular-nums">
                      {formatRupiah(Number(sample.sisa_nominal))}
                    </strong>{' '}
                    dan batas pembayaran{' '}
                    <strong className="tabular-nums">
                      {formatTanggalIndonesia(sample.batas_pembayaran)}
                    </strong>
                    . Mohon konfirmasi pembayaran melalui portal RANIA Pondok
                    Pesantren Ulumul Qur&apos;an.
                  </p>
                </div>
              )}

              <label className="flex items-start gap-2.5 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0]/60 p-3.5 cursor-pointer dark:border-[#C6A66B]/25 dark:bg-[#0B261F]">
                <input
                  type="checkbox"
                  checked={optInConfirmed}
                  onChange={(e) => setOptInConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C6A66B] accent-[#123D32]"
                />
                <span className="leading-relaxed text-[#252822] dark:text-[#E5DCCB]">
                  <strong className="inline-flex items-center gap-1 font-bold text-[#123D32] dark:text-[#C6A66B]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Konfirmasi Kepatuhan Penerima (Opt-In):
                  </strong>{' '}
                  {waStatus?.settings.catatan_kepatuhan ||
                    'Pengiriman hanya ditujukan kepada Wali Santri yang telah menyetujui penerimaan informasi administrasi resmi pesantren melalui WhatsApp.'}
                </span>
              </label>

              {queueProgressNote && (
                <div className="rounded-xl border border-[#123D32]/25 bg-[#F2ECE0] px-3.5 py-2.5 font-semibold text-[#123D32] dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  {queueProgressNote}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2.5 text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setSendModalOpen(false)}
                  className="luxury-btn-outline rounded-xl px-4 py-2 font-semibold disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={sending || !optInConfirmed}
                  onClick={() => void handleConfirmQueueAndSend()}
                  className="luxury-btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {sending
                      ? 'Memproses Antrean...'
                      : waStatus?.readyToSend
                        ? `Antrekan & Kirim (${targetBills.length})`
                        : `Masukkan Antrean (${targetBills.length})`}
                  </span>
                </button>
              </div>
            </div>
          );
        })()}
      </ModalDrawer>
    </div>
  );
}
