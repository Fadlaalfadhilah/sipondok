import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  FileImage,
  ReceiptText,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  PembayaranRow,
  RekeningBsiSetting,
  TunggakanRow,
  WaliAnakSummary,
  WaliRoute,
} from '../../types/sipondok';
import {
  computeBillStateAfterVerifiedPayment,
  formatRibuanInput,
  formatRupiah,
  formatTanggalIndonesia,
  getStatusVerifikasiLabel,
  isPastDueDate,
  parseRibuanInput,
  validatePaymentNominalAgainstRemaining,
} from '../../utils/sipondokLogic';

interface WaliTunggakanPageProps {
  onBack: (route: WaliRoute) => void;
}

const PAGE_SIZE = 5;
const HISTORY_PAGE_SIZE = 5;

function statusVerifikasiBadgeClass(status: PembayaranRow['status_verifikasi']) {
  if (status === 'sah') {
    return 'border-[#194B3C]/30 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#98E2C6]';
  }
  if (status === 'menunggu_verifikasi') {
    return 'border-[#C6A66B]/55 bg-[#C6A66B]/18 text-[#8C6D32] dark:text-[#C6A66B]';
  }
  return 'border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/25 dark:text-[#E89AA6]';
}

export function WaliTunggakanPage({ onBack }: WaliTunggakanPageProps) {
  const {
    getWaliAnak,
    getWaliTunggakan,
    getWaliPembayaran,
    getPaymentSettings,
    submitWaliPembayaran,
    getPembayaranProofUrl,
    selectedWaliSantriId,
    setSelectedWaliSantriId,
  } = useSipondokData();
  const { showToast } = useToast();
  const shouldReduceMotion = useReducedMotion();

  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);
  const [tunggakanAnak, setTunggakanAnak] = useState<TunggakanRow[]>([]);
  const [pembayaranAnak, setPembayaranAnak] = useState<PembayaranRow[]>([]);
  const [rekeningBsi, setRekeningBsi] = useState<RekeningBsiSetting | null>(
    null
  );
  const [childFilterId, setChildFilterId] = useState<number | 'semua'>(
    selectedWaliSantriId ?? 'semua'
  );
  const [selectedTunggakan, setSelectedTunggakan] =
    useState<TunggakanRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'semua' | 'belum-lunas' | 'lunas'
  >('semua');
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  // State Modal Pengajuan Pembayaran
  const [payTarget, setPayTarget] = useState<TunggakanRow | null>(null);
  const [payMetode, setPayMetode] = useState<'Transfer BSI' | 'Tunai'>(
    'Transfer BSI'
  );
  const [payNominalInput, setPayNominalInput] = useState('');
  const [payTanggal, setPayTanggal] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [payCatatan, setPayCatatan] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [payError, setPayError] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // State Modal Pratinjau Bukti Transfer Terkirim
  const [proofViewerTx, setProofViewerTx] = useState<PembayaranRow | null>(
    null
  );
  const [proofViewerUrl, setProofViewerUrl] = useState<string | null>(null);
  const [proofViewerLoading, setProofViewerLoading] = useState(false);
  const [proofViewerError, setProofViewerError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [anakRows, rows, payRows, bsiSetting] = await Promise.all([
        getWaliAnak(),
        getWaliTunggakan(),
        getWaliPembayaran(),
        getPaymentSettings().catch(() => null),
      ]);
      setAnakList(anakRows);
      setTunggakanAnak(rows);
      setPembayaranAnak(payRows);
      if (bsiSetting) {
        setRekeningBsi(bsiSetting);
      }
      if (
        selectedWaliSantriId &&
        anakRows.some((a) => a.id === selectedWaliSantriId)
      ) {
        setChildFilterId(selectedWaliSantriId);
      } else {
        setChildFilterId('semua');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat rincian tunggakan anak.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    getWaliAnak,
    getWaliTunggakan,
    getWaliPembayaran,
    getPaymentSettings,
    selectedWaliSantriId,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  const pendingByTunggakan = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of pembayaranAnak) {
      if (p.status_verifikasi === 'menunggu_verifikasi' && p.tunggakan_id) {
        map.set(
          p.tunggakan_id,
          (map.get(p.tunggakan_id) ?? 0) + Number(p.nominal || 0)
        );
      }
    }
    return map;
  }, [pembayaranAnak]);

  function openPayModal(t: TunggakanRow) {
    const pendingSum = pendingByTunggakan.get(t.id) ?? 0;
    const sisa = Math.max(0, Number(t.sisa_nominal));
    const available = Math.max(0, sisa - pendingSum);
    setPayTarget(t);
    setPayMetode('Transfer BSI');
    setPayNominalInput(available > 0 ? formatRibuanInput(available) : '');
    setPayTanggal(new Date().toISOString().slice(0, 10));
    setPayCatatan('');
    setProofFile(null);
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofPreviewUrl(null);
    setPayError('');
  }

  function handleSelectProofFile(e: ChangeEvent<HTMLInputElement>) {
    setPayError('');
    const file = e.target.files?.[0] ?? null;
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(null);
    }
    if (!file) {
      setProofFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProofFile(null);
      setPayError('Ukuran file bukti transfer maksimal 5 MB.');
      return;
    }
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];
    if (!allowed.includes(file.type)) {
      setProofFile(null);
      setPayError(
        'Format file harus berupa JPG, PNG, WEBP, atau PDF.'
      );
      return;
    }
    setProofFile(file);
    if (file.type.startsWith('image/')) {
      setProofPreviewUrl(URL.createObjectURL(file));
    }
  }

  const parsedPayNominal = parseRibuanInput(payNominalInput);
  const payTargetPending = payTarget
    ? pendingByTunggakan.get(payTarget.id) ?? 0
    : 0;
  const payTargetValidation = payTarget
    ? validatePaymentNominalAgainstRemaining({
        nominal: parsedPayNominal,
        sisaNominal: Number(payTarget.sisa_nominal),
        pendingNominal: payTargetPending,
      })
    : null;
  const payTargetSimulation =
    payTarget && payTargetValidation?.ok
      ? computeBillStateAfterVerifiedPayment({
          nominalTagihan: Number(payTarget.nominal_tagihan),
          sisaNominal: Number(payTarget.sisa_nominal),
          nominalBayar: parsedPayNominal,
        })
      : null;

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setPayError('');

    const validation = validatePaymentNominalAgainstRemaining({
      nominal: parsedPayNominal,
      sisaNominal: Number(payTarget.sisa_nominal),
      pendingNominal: payTargetPending,
    });
    if (!validation.ok) {
      setPayError(validation.error ?? 'Nominal pembayaran tidak valid.');
      return;
    }

    if (payMetode === 'Transfer BSI' && !proofFile) {
      setPayError(
        'Harap unggah foto atau PDF bukti transfer BSI sebelum mengirim.'
      );
      return;
    }

    setSubmittingPay(true);
    try {
      const created = await submitWaliPembayaran({
        santri_id: payTarget.santri_id,
        tunggakan_id: payTarget.id,
        metode_pembayaran: payMetode,
        nominal: parsedPayNominal,
        tanggal_bayar: payTanggal,
        catatan_wali: payCatatan.trim() || undefined,
        proofFile,
      });

      showToast({
        variant: 'success',
        title: 'Pengajuan Pembayaran Terkirim',
        message: `Referensi ${created.nomor_kuitansi} sebesar ${formatRupiah(Number(created.nominal))} berstatus Menunggu Verifikasi Admin.`,
      });
      setPayTarget(null);
      await loadData();
    } catch (err) {
      setPayError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim pengajuan pembayaran.'
      );
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleOpenProofViewer(tx: PembayaranRow) {
    setProofViewerTx(tx);
    setProofViewerUrl(null);
    setProofViewerError('');
    setProofViewerLoading(true);
    try {
      const signed = await getPembayaranProofUrl(tx.id);
      setProofViewerUrl(signed);
    } catch (err) {
      setProofViewerError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat file bukti transfer.'
      );
    } finally {
      setProofViewerLoading(false);
    }
  }

  const term = query.trim().toLowerCase();
  const filtered = tunggakanAnak.filter((t) => {
    const matchChild =
      childFilterId === 'semua' || t.santri_id === childFilterId;
    const matchQ =
      !term ||
      t.nama_santri.toLowerCase().includes(term) ||
      t.jenis_tagihan.toLowerCase().includes(term) ||
      t.keterangan.toLowerCase().includes(term);
    const isPaid = t.status_lunas === 'lunas' || Number(t.sisa_nominal) <= 0;
    const matchF =
      statusFilter === 'semua'
        ? true
        : statusFilter === 'lunas'
          ? isPaid
          : !isPaid;
    return matchChild && matchQ && matchF;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const filteredHistory = pembayaranAnak.filter((p) => {
    const matchChild =
      childFilterId === 'semua' || p.santri_id === childFilterId;
    const matchQ =
      !term ||
      p.nama_santri.toLowerCase().includes(term) ||
      p.jenis_pembayaran.toLowerCase().includes(term) ||
      p.nomor_kuitansi.toLowerCase().includes(term);
    return matchChild && matchQ;
  });
  const totalHistoryPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / HISTORY_PAGE_SIZE)
  );
  const currentHistoryPage = Math.min(historyPage, totalHistoryPages);
  const paginatedHistory = filteredHistory.slice(
    (currentHistoryPage - 1) * HISTORY_PAGE_SIZE,
    currentHistoryPage * HISTORY_PAGE_SIZE
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBack('wali-dashboard')}
          className="luxury-btn-outline inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
        >
          <ArrowLeft className="h-4 w-4 text-[#C6A66B]" />
          <span>Kembali ke Beranda Wali</span>
        </button>

        {anakList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setChildFilterId('semua');
                setPage(1);
                setHistoryPage(1);
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                childFilterId === 'semua'
                  ? 'bg-[#123D32] text-[#FFFDF8] border border-[#C6A66B]/45 shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                  : 'luxury-btn-outline'
              }`}
            >
              Semua Putra
            </button>
            {anakList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setChildFilterId(a.id);
                  setSelectedWaliSantriId(a.id);
                  setPage(1);
                  setHistoryPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                  childFilterId === a.id
                    ? 'bg-[#123D32] text-[#FFFDF8] border border-[#C6A66B]/45 shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                    : 'luxury-btn-outline'
                }`}
              >
                {a.nama_santri}
              </button>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/10 px-4 py-3 text-xs text-[#762F3B] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/25 dark:text-[#E89AA6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Info Rekening BSI Resmi yang Dikelola Admin */}
      {rekeningBsi && (
        <section
          aria-label="Informasi rekening resmi Transfer BSI"
          className="rounded-2xl border border-[#C6A66B]/35 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] p-4 text-white shadow-md sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#0B261F]/60">
                <Building2 className="h-5 w-5 text-[#C6A66B]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                  Rekening Pembayaran Resmi Pondok
                </p>
                <p className="mt-0.5 text-sm font-bold text-white">
                  {rekeningBsi.nama_bank} ·{' '}
                  <span className="tabular-nums text-[#C6A66B]">
                    {rekeningBsi.nomor_rekening}
                  </span>
                </p>
                <p className="text-xs text-white/80">
                  a.n. <strong className="text-white">{rekeningBsi.atas_nama}</strong>
                  {rekeningBsi.keterangan ? ` · ${rekeningBsi.keterangan}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(rekeningBsi.nomor_rekening);
                showToast({
                  variant: 'success',
                  title: 'Nomor Rekening Disalin',
                  message: `Nomor rekening ${rekeningBsi.nomor_rekening} siap ditempel di aplikasi mobile banking.`,
                });
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#C6A66B]/50 bg-[#0B261F]/60 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0B261F]"
            >
              <Copy className="h-3.5 w-3.5 text-[#C6A66B]" />
              <span>Salin No. Rekening</span>
            </button>
          </div>
        </section>
      )}

      {/* Daftar Tagihan Putra */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-border/60 p-5 sm:p-6 space-y-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#C6A66B]">
              Administrasi Kewajiban Putra
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-foreground">
              Rincian Tunggakan &amp; Pembayaran Tagihan
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Anda dapat membayar penuh maupun bertahap (maksimal sebesar sisa tagihan) melalui Transfer BSI atau Tunai. Status menjadi Lunas setelah diverifikasi Admin.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 min-w-0 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
                aria-hidden="true"
              />
              <label htmlFor="cari-wali-tunggakan" className="sr-only">
                Cari tagihan
              </label>
              <input
                id="cari-wali-tunggakan"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  setHistoryPage(1);
                }}
                placeholder="Cari jenis tagihan atau nama putra..."
                className="luxury-input py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] p-1 w-full sm:w-auto">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'belum-lunas', label: 'Belum Lunas' },
                  { id: 'lunas', label: 'Lunas' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(item.id);
                    setPage(1);
                  }}
                  className={`flex-1 sm:flex-initial whitespace-nowrap rounded-lg px-3 py-1.5 text-center text-xs font-bold transition-all ${
                    statusFilter === item.id
                      ? 'bg-[#123D32] text-[#FFFDF8] shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="luxury-skeleton h-16 rounded-xl" />
            ))}
          </div>
        ) : anakList.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-bold text-foreground">
              Akun wali Anda belum terhubung ke data santri di database.
            </p>
            <p className="text-xs text-muted-foreground">
              Silakan hubungkan akun menggunakan Nomor Induk Santri dan Kode Verifikasi Pondok dari menu Beranda Wali.
            </p>
            <button
              type="button"
              onClick={() => onBack('wali-dashboard')}
              className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <span>Hubungkan Data Santri</span>
            </button>
          </div>
        ) : paginated.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Tidak ada tunggakan pada filter ini"
            description="Alhamdulillah, seluruh kewajiban administrasi yang sesuai pencarian sudah terpenuhi."
          />
        ) : (
          <div className="divide-y divide-border/50">
            {paginated.map((t) => {
              const sisa = Number(t.sisa_nominal);
              const nominalTagihan = Number(t.nominal_tagihan);
              const sudahDibayar = Math.max(0, nominalTagihan - sisa);
              const overdue = isPastDueDate(t);
              const pendingTotal = pendingByTunggakan.get(t.id) ?? 0;
              const isPaid = t.status_lunas === 'lunas' || sisa <= 0;

              return (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F2ECE0]/60 dark:hover:bg-[#16473A]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-primary">
                      {t.nama_santri} ·{' '}
                      <span className="tabular-nums">{t.nomor_induk}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-foreground">
                      {t.jenis_tagihan}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.keterangan}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      Total tagihan {formatRupiah(nominalTagihan)} · Sudah dibayar{' '}
                      {formatRupiah(sudahDibayar)} · Batas bayar{' '}
                      {formatTanggalIndonesia(t.batas_pembayaran)}
                    </p>
                    {pendingTotal > 0 && !isPaid && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#C6A66B]/45 bg-[#C6A66B]/15 px-2 py-0.5 text-[11px] font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                        <Clock className="h-3 w-3" />
                        <span>
                          Sedang menunggu verifikasi Admin:{' '}
                          {formatRupiah(pendingTotal)}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:items-end justify-between gap-2 shrink-0 pt-1 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="text-lg font-bold text-foreground tabular-nums">
                        {isPaid ? 'Rp0' : formatRupiah(sisa)}
                      </p>
                      {isPaid ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#123D32] dark:text-[#98E2C6]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Lunas</span>
                        </p>
                      ) : overdue ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Belum Lunas (Lewat Batas)</span>
                        </p>
                      ) : (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {t.status_lunas === 'sebagian'
                              ? 'Belum Lunas (Terbayar Sebagian)'
                              : 'Belum Lunas'}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isPaid && (
                        <button
                          type="button"
                          onClick={() => openPayModal(t)}
                          className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Bayar Tagihan</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedTunggakan(t)}
                        className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Detail</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <DataPagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </section>

      {/* Riwayat Pembayaran & Status Verifikasi */}
      {anakList.length > 0 && (
        <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
          <div className="border-b border-border/60 p-5 sm:p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#C6A66B]">
              Arsip &amp; Status Verifikasi
            </p>
            <h2 className="mt-0.5 text-base font-bold text-foreground">
              Riwayat Pembayaran Putra
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Menampilkan seluruh pengajuan dan pembayaran resmi beserta status verifikasi Admin pondok.
            </p>
          </div>

          {paginatedHistory.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="Belum ada riwayat pembayaran"
              description="Pengajuan pembayaran maupun pembayaran tunai yang tercatat akan muncul lengkap di sini."
            />
          ) : (
            <div className="divide-y divide-border/50">
              {paginatedHistory.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusVerifikasiBadgeClass(
                          p.status_verifikasi
                        )}`}
                      >
                        {p.status_verifikasi === 'sah' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : p.status_verifikasi === 'menunggu_verifikasi' ? (
                          <Clock className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        <span>
                          {getStatusVerifikasiLabel(p.status_verifikasi)}
                        </span>
                      </span>
                      <span className="text-xs font-bold text-primary tabular-nums">
                        {p.nomor_kuitansi}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-foreground">
                      {p.nama_santri} · {p.jenis_pembayaran}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {p.metode_pembayaran} ·{' '}
                      {formatTanggalIndonesia(p.tanggal_bayar)}
                      {p.catatan_wali ? ` · Catatan: ${p.catatan_wali}` : ''}
                    </p>
                    {p.status_verifikasi === 'ditolak' && p.alasan_penolakan && (
                      <p className="text-xs font-semibold text-[#762F3B] dark:text-[#E89AA6]">
                        Alasan penolakan: {p.alasan_penolakan}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <p className="text-base font-bold text-primary tabular-nums">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                    {p.bukti_transfer && (
                      <button
                        type="button"
                        onClick={() => void handleOpenProofViewer(p)}
                        className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold"
                      >
                        <FileImage className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Lihat Bukti</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <DataPagination
            page={currentHistoryPage}
            pageSize={HISTORY_PAGE_SIZE}
            totalItems={filteredHistory.length}
            onPageChange={setHistoryPage}
          />
        </section>
      )}

      {/* Modal Detail Tagihan */}
      <ModalDrawer
        open={selectedTunggakan !== null}
        onClose={() => setSelectedTunggakan(null)}
        title="Detail Tagihan & Panduan Pembayaran"
        subtitle={
          selectedTunggakan
            ? `${selectedTunggakan.nama_santri} (${selectedTunggakan.nomor_induk})`
            : undefined
        }
        variant="modal"
      >
        {selectedTunggakan &&
          (() => {
            const total = Number(selectedTunggakan.nominal_tagihan);
            const sisa = Number(selectedTunggakan.sisa_nominal);
            const dibayar = Math.max(0, total - sisa);
            const persen =
              total > 0 ? Math.min(100, Math.round((dibayar / total) * 100)) : 0;

            return (
              <div className="space-y-4">
                <div className="luxury-surface-soft rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        {selectedTunggakan.jenis_tagihan}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {selectedTunggakan.keterangan}
                      </p>
                    </div>
                    <span className="text-base font-bold text-primary tabular-nums">
                      {sisa === 0 ? 'Rp0' : formatRupiah(sisa)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Progres Pelunasan</span>
                      <span className="font-bold tabular-nums">{persen}%</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      <motion.div
                        initial={
                          shouldReduceMotion ? { width: `${persen}%` } : { width: '0%' }
                        }
                        animate={{ width: `${persen}%` }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
                        }
                        className="h-full bg-gradient-to-r from-[#123D32] via-[#194B3C] to-[#C6A66B]"
                      />
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-border/50 text-xs">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">
                      Total Tagihan
                    </dt>
                    <dd className="font-bold text-foreground tabular-nums">
                      {formatRupiah(total)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">
                      Sudah Dibayar (Sah)
                    </dt>
                    <dd className="font-bold text-[#123D32] dark:text-[#98E2C6] tabular-nums">
                      {formatRupiah(dibayar)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">
                      Sisa Tagihan
                    </dt>
                    <dd className="font-bold text-[#762F3B] dark:text-[#E89AA6] tabular-nums">
                      {formatRupiah(sisa)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted-foreground">
                      Batas Pembayaran
                    </dt>
                    <dd className="tabular-nums text-foreground">
                      {formatTanggalIndonesia(
                        selectedTunggakan.batas_pembayaran
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="rounded-2xl border border-[#C6A66B]/35 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] p-4 text-xs text-white shadow-md">
                  <p className="font-bold text-[#C6A66B]">
                    Cara Pembayaran Administrasi
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-white/85">
                    <li>
                      <strong>Transfer BSI:</strong> Transfer ke{' '}
                      <span className="font-bold tabular-nums text-white">
                        {rekeningBsi?.nomor_rekening ?? '7123456789'}
                      </span>{' '}
                      ({rekeningBsi?.atas_nama ?? "Pondok Pesantren Ulumul Qur'an Putra"}), lalu unggah bukti transfer pada form pembayaran.
                    </li>
                    <li>
                      <strong>Pembayaran Tunai:</strong> Dapat dilakukan di Kantor Administrasi Pondok atau diajukan untuk pencatatan kasir.
                    </li>
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-4">
                  {sisa > 0 && selectedTunggakan.status_lunas !== 'lunas' && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedTunggakan;
                        setSelectedTunggakan(null);
                        openPayModal(target);
                      }}
                      className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Bayar Tagihan Ini</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedTunggakan(null)}
                    className="luxury-btn-outline rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            );
          })()}
      </ModalDrawer>

      {/* Modal Ajukan Pembayaran + Upload Bukti Transfer */}
      <ModalDrawer
        open={payTarget !== null}
        onClose={() => {
          if (!submittingPay) setPayTarget(null);
        }}
        title="Ajukan Pembayaran Tagihan"
        subtitle={
          payTarget
            ? `${payTarget.nama_santri} (${payTarget.nomor_induk}) · ${payTarget.jenis_tagihan}`
            : undefined
        }
        variant="modal"
      >
        {payTarget && (
          <form onSubmit={handleSubmitPayment} className="space-y-4 text-xs">
            <div className="luxury-surface-soft rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  Sisa Tagihan Saat Ini
                </span>
                <span className="text-sm font-bold text-[#762F3B] dark:text-[#E89AA6] tabular-nums">
                  {formatRupiah(Number(payTarget.sisa_nominal))}
                </span>
              </div>
              {payTargetPending > 0 && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#8C6D32] dark:text-[#C6A66B]">
                    Menunggu Verifikasi Admin
                  </span>
                  <span className="font-bold tabular-nums text-[#8C6D32] dark:text-[#C6A66B]">
                    {formatRupiah(payTargetPending)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[11px] border-t border-border/50 pt-1.5">
                <span className="text-muted-foreground">
                  Maksimal Dapat Dibayar Saat Ini
                </span>
                <span className="font-bold tabular-nums text-foreground">
                  {formatRupiah(
                    Math.max(
                      0,
                      Number(payTarget.sisa_nominal) - payTargetPending
                    )
                  )}
                </span>
              </div>
            </div>

            {payError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/10 px-3.5 py-2.5 text-xs text-[#762F3B] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/25 dark:text-[#E89AA6]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{payError}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block font-semibold text-foreground">
                Metode Pembayaran
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['Transfer BSI', 'Tunai'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPayMetode(m);
                      setPayError('');
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                      payMetode === m
                        ? 'border-[#C6A66B]/60 bg-[#123D32] text-[#FFFDF8] shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                        : 'border-[#E5DCCB] bg-[#F2ECE0] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] text-foreground hover:bg-[#E5DCCB]/70 dark:hover:bg-[#16473A]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {payMetode === 'Transfer BSI' && rekeningBsi && (
              <div className="rounded-2xl border border-[#C6A66B]/35 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] p-3.5 text-white shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                  Tujuan Transfer ({rekeningBsi.nama_bank})
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold tabular-nums">
                      {rekeningBsi.nomor_rekening}
                    </p>
                    <p className="text-[11px] text-white/80">
                      a.n. {rekeningBsi.atas_nama}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        rekeningBsi.nomor_rekening
                      );
                      showToast({
                        variant: 'success',
                        title: 'Disalin',
                        message: 'Nomor rekening BSI disalin.',
                      });
                    }}
                    className="rounded-lg border border-[#C6A66B]/50 bg-[#0B261F]/60 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0B261F]"
                  >
                    Salin
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="wali-pay-nominal"
                    className="font-semibold text-foreground"
                  >
                    Nominal Pembayaran (Rp)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const maxAvail = Math.max(
                        0,
                        Number(payTarget.sisa_nominal) - payTargetPending
                      );
                      setPayNominalInput(
                        maxAvail > 0 ? formatRibuanInput(maxAvail) : ''
                      );
                    }}
                    className="text-[11px] font-bold text-primary underline"
                  >
                    Isi Sisa Penuh
                  </button>
                </div>
                <input
                  id="wali-pay-nominal"
                  type="text"
                  inputMode="numeric"
                  required
                  value={payNominalInput}
                  onChange={(e) => {
                    setPayNominalInput(formatRibuanInput(e.target.value));
                    setPayError('');
                  }}
                  placeholder="Contoh: 1.150.000"
                  className="luxury-input px-3 py-2 text-sm font-bold tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="wali-pay-tanggal"
                  className="mb-1.5 block font-semibold text-foreground"
                >
                  Tanggal Transfer / Bayar
                </label>
                <input
                  id="wali-pay-tanggal"
                  type="date"
                  required
                  value={payTanggal}
                  onChange={(e) => setPayTanggal(e.target.value)}
                  className="luxury-input px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            {payNominalInput && payTargetValidation && !payTargetValidation.ok && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/10 px-3 py-2 text-[11px] font-semibold text-[#762F3B] dark:text-[#E89AA6]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{payTargetValidation.error}</span>
              </div>
            )}

            {payTargetSimulation?.ok && (
              <div className="rounded-xl border border-[#194B3C]/30 bg-[#194B3C]/10 px-3 py-2 text-[11px] text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#98E2C6]">
                Estimasi setelah diverifikasi Admin: sisa tagihan menjadi{' '}
                <strong className="tabular-nums">
                  {formatRupiah(payTargetSimulation.sisaBaru ?? 0)}
                </strong>{' '}
                (
                <strong>
                  {payTargetSimulation.statusLunas === 'lunas'
                    ? 'Lunas'
                    : 'Belum Lunas — Pembayaran Sebagian'}
                </strong>
                ).
              </div>
            )}

            <div>
              <label
                htmlFor="wali-pay-proof"
                className="mb-1.5 block font-semibold text-foreground"
              >
                Unggah Bukti Transfer{' '}
                {payMetode === 'Transfer BSI' ? '(Wajib)' : '(Opsional)'}
              </label>
              <label
                htmlFor="wali-pay-proof"
                className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C6A66B]/55 bg-[#F2ECE0]/70 dark:bg-[#16473A]/70 px-4 py-4 text-center transition-colors hover:bg-[#F2ECE0] dark:hover:bg-[#16473A]"
              >
                <Upload className="h-5 w-5 text-[#C6A66B]" />
                <span className="font-semibold text-foreground">
                  {proofFile
                    ? `${proofFile.name} (${Math.round(proofFile.size / 1024)} KB)`
                    : 'Klik untuk pilih foto / PDF bukti transfer (maks. 5 MB)'}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Format didukung: JPG, PNG, WEBP, PDF
                </span>
                <input
                  id="wali-pay-proof"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleSelectProofFile}
                  className="sr-only"
                />
              </label>
              {proofPreviewUrl && (
                <div className="mt-2 overflow-hidden rounded-xl border border-border/60">
                  <img
                    src={proofPreviewUrl}
                    alt="Pratinjau bukti transfer"
                    className="max-h-48 w-full object-contain bg-black/5 dark:bg-white/5"
                  />
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="wali-pay-catatan"
                className="mb-1.5 block font-semibold text-foreground"
              >
                Catatan Tambahan (Opsional)
              </label>
              <input
                id="wali-pay-catatan"
                type="text"
                maxLength={250}
                value={payCatatan}
                onChange={(e) => setPayCatatan(e.target.value)}
                placeholder="Contoh: Transfer dari BSI a.n. Ibu Siti, cicilan tahap 1"
                className="luxury-input px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-4">
              <button
                type="button"
                disabled={submittingPay}
                onClick={() => setPayTarget(null)}
                className="luxury-btn-outline rounded-xl px-4 py-2 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={
                  submittingPay ||
                  !payTargetValidation?.ok ||
                  (payMetode === 'Transfer BSI' && !proofFile)
                }
                className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submittingPay
                    ? 'Mengirim Pembayaran...'
                    : 'Kirim untuk Verifikasi Admin'}
                </span>
              </button>
            </div>
          </form>
        )}
      </ModalDrawer>

      {/* Modal Pratinjau Bukti Transfer */}
      <ModalDrawer
        open={proofViewerTx !== null}
        onClose={() => setProofViewerTx(null)}
        title="Bukti Pembayaran"
        subtitle={
          proofViewerTx
            ? `${proofViewerTx.nomor_kuitansi} · ${formatRupiah(Number(proofViewerTx.nominal))}`
            : undefined
        }
        variant="modal"
      >
        <div className="space-y-4 text-xs">
          {proofViewerLoading && (
            <div className="luxury-skeleton h-52 rounded-xl" />
          )}
          {proofViewerError && (
            <div className="rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/10 p-3 text-[#762F3B] dark:text-[#E89AA6]">
              {proofViewerError}
            </div>
          )}
          {proofViewerUrl &&
            (proofViewerTx?.bukti_transfer?.toLowerCase().endsWith('.pdf') ? (
              <iframe
                src={proofViewerUrl}
                title="Bukti transfer PDF"
                className="h-96 w-full rounded-xl border border-border/60"
              />
            ) : (
              <img
                src={proofViewerUrl}
                alt="Bukti transfer santri"
                className="max-h-[420px] w-full rounded-xl border border-border/60 object-contain bg-black/5 dark:bg-white/5"
              />
            ))}
          <div className="flex justify-end border-t border-border/60 pt-3">
            <button
              type="button"
              onClick={() => setProofViewerTx(null)}
              className="luxury-btn-emerald rounded-xl px-4 py-2 font-bold"
            >
              Tutup
            </button>
          </div>
        </div>
      </ModalDrawer>
    </div>
  );
}
